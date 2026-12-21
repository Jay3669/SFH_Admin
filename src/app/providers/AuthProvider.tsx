import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { SessionExpiredDialog } from '../../components/dialogs/SessionExpiredDialog'
import { appConfig } from '../../config/app.config'
import {
  accessTokenKey,
  accessTokenTypeKey,
  signIn as authenticate,
} from '../../services/auth/authService'
import {
  apiRequest,
  handleAccessTokenExpiration,
  sessionExpiredEvent,
} from '../../services/api/apiClient'
import { apiEndpoints } from '../../services/api/apiEndpoints'
import {
  getAuthSessionId,
  getOrStartAuthSession,
  invalidateAuthSession,
  readTokenExpiration,
  startAuthSession,
} from '../../services/auth/authSession'
import {
  readSessionValue,
  removeSessionValue,
  writeSessionValue,
} from '../../services/storage/sessionStorage'
import { toAuthUser, type AuthUser } from '../../types/auth.types'
import { routes } from '../router/routes'
import { AuthContext, type AuthState } from './AuthContext'

type SessionExpiredDetail = { token?: unknown; sessionId?: unknown }
function readCachedUser(): AuthUser | null {
  if (!readSessionValue(accessTokenKey)) return null
  const cachedUser = readSessionValue(appConfig.authUserStorageKey)
  if (!cachedUser) return null

  try {
    return toAuthUser(JSON.parse(cachedUser))
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(readCachedUser)
  const userRef = useRef(user)
  const [authState, setAuthState] = useState<AuthState>(
    () => readCachedUser() ? 'AUTHENTICATED' : 'UNAUTHENTICATED',
  )
  const authReady = true
  const authStateRef = useRef(authState)
  const expirationTimerRef = useRef<number | null>(null)
  const logoutRequestRef = useRef<Promise<void>>(Promise.resolve())
  const scheduleExpirationRef = useRef<(token: string, sessionId: string) => void>(() => {})

  const transitionTo = useCallback((nextState: AuthState) => {
    authStateRef.current = nextState
    setAuthState(nextState)
  }, [])

  const clearExpirationTimer = useCallback(() => {
    if (expirationTimerRef.current !== null) {
      window.clearTimeout(expirationTimerRef.current)
      expirationTimerRef.current = null
    }
  }, [])

  const scheduleExpirationCheck = useCallback((token: string, sessionId: string) => {
    clearExpirationTimer()
    const expiresAt = readTokenExpiration(token)
    if (expiresAt === null) return

    const delay = Math.max(0, expiresAt - Date.now())
    const maximumDelay = 2_147_000_000
    expirationTimerRef.current = window.setTimeout(() => {
      if (getAuthSessionId() !== sessionId ||
        readSessionValue(accessTokenKey) !== token) return
      if (delay > maximumDelay) {
        scheduleExpirationRef.current(token, sessionId)
      } else {
        void handleAccessTokenExpiration(token, sessionId)
      }
    }, Math.min(delay, maximumDelay))
  }, [clearExpirationTimer])

  useEffect(() => {
    scheduleExpirationRef.current = scheduleExpirationCheck
  }, [scheduleExpirationCheck])

  const clearAuthentication = useCallback(() => {
    clearExpirationTimer()
    invalidateAuthSession()
    removeSessionValue(accessTokenKey)
    removeSessionValue(accessTokenTypeKey)
    removeSessionValue(appConfig.authUserStorageKey)
    queryClient.clear()
    userRef.current = null
    setUser(null)
  }, [clearExpirationTimer, queryClient])

  const updatePushSubscriptionStatus = useCallback((userId: string, isSubscribed: boolean) => {
    const currentUser = userRef.current
    if (
      !currentUser ||
      currentUser.id !== userId ||
      currentUser.isSubscribed === isSubscribed ||
      authStateRef.current !== 'AUTHENTICATED'
    ) return

    const updatedUser = { ...currentUser, isSubscribed }
    userRef.current = updatedUser
    writeSessionValue(appConfig.authUserStorageKey, JSON.stringify(updatedUser))
    setUser(updatedUser)
  }, [])

  useEffect(() => {
    function handleSessionExpired(event: Event) {
      const detail = (event as CustomEvent<SessionExpiredDetail>).detail
      const currentToken = readSessionValue(accessTokenKey)
      if (
        typeof detail?.token !== 'string' ||
        typeof detail.sessionId !== 'string' ||
        detail.token !== currentToken ||
        detail.sessionId !== getAuthSessionId() ||
        !['AUTHENTICATING', 'AUTHENTICATED'].includes(authStateRef.current)
      ) {
        return
      }

      transitionTo('SESSION_EXPIRED')
      clearExpirationTimer()
      removeSessionValue(accessTokenKey)
      removeSessionValue(accessTokenTypeKey)
    }

    window.addEventListener(sessionExpiredEvent, handleSessionExpired)
    return () => {
      window.removeEventListener(sessionExpiredEvent, handleSessionExpired)
    }
  }, [clearExpirationTimer, scheduleExpirationCheck, transitionTo])

  useEffect(() => {
    const token = readSessionValue(accessTokenKey)
    if (!token) return

    const sessionId = getOrStartAuthSession()
    scheduleExpirationCheck(token, sessionId)
    const cachedUser = readCachedUser()
    if (!cachedUser) {
      clearExpirationTimer()
      invalidateAuthSession()
      removeSessionValue(accessTokenKey)
      removeSessionValue(accessTokenTypeKey)
      removeSessionValue(appConfig.authUserStorageKey)
      queryClient.clear()
      return
    }
  }, [clearExpirationTimer, queryClient, scheduleExpirationCheck])

  useEffect(() => () => clearExpirationTimer(), [clearExpirationTimer])

  const signIn = useCallback(async (identifier: string, password: string) => {
    await logoutRequestRef.current
    transitionTo('AUTHENTICATING')
    try {
      const result = await authenticate(identifier, password)
      const sessionId = startAuthSession()
      writeSessionValue(accessTokenKey, result.accessToken)
      writeSessionValue(accessTokenTypeKey, result.tokenType)
      writeSessionValue(appConfig.authUserStorageKey, JSON.stringify(result.user))
      userRef.current = result.user
      setUser(result.user)
      scheduleExpirationCheck(result.accessToken, sessionId)
      transitionTo('AUTHENTICATED')
      return result.user
    } catch (error) {
      invalidateAuthSession()
      removeSessionValue(accessTokenKey)
      removeSessionValue(accessTokenTypeKey)
      removeSessionValue(appConfig.authUserStorageKey)
      userRef.current = null
      setUser(null)
      transitionTo('UNAUTHENTICATED')
      throw error
    }
  }, [scheduleExpirationCheck, transitionTo])

  const signOut = useCallback(() => {
    transitionTo('LOGGING_OUT')
    const token = readSessionValue(accessTokenKey)
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined
    const logoutRequest = apiRequest(apiEndpoints.auth.logout, { method: 'POST', headers })
      .then(() => undefined)
      .catch((error: unknown) => {
        console.error('Logout request failed.', error)
      })
    logoutRequestRef.current = logoutRequest
    clearAuthentication()
    transitionTo('UNAUTHENTICATED')
    navigate(routes.login, { replace: true })
  }, [clearAuthentication, navigate, transitionTo])

  const handleExpiredLogin = useCallback(() => {
    transitionTo('LOGGING_OUT')
    const token = readSessionValue(accessTokenKey)
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined
    const logoutRequest = apiRequest(apiEndpoints.auth.logout, { method: 'POST', headers })
      .then(() => undefined)
      .catch((error: unknown) => {
        console.error('Logout request failed after session expiration.', error)
      })
    logoutRequestRef.current = logoutRequest
    clearAuthentication()
    transitionTo('UNAUTHENTICATED')
    navigate(routes.login, { replace: true })
  }, [clearAuthentication, navigate, transitionTo])

  const value = useMemo(
    () => ({
      user,
      authReady,
      authState,
      signIn,
      signOut,
      updatePushSubscriptionStatus,
    }),
    [authReady, authState, signIn, signOut, updatePushSubscriptionStatus, user],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      {authState === 'SESSION_EXPIRED' && <SessionExpiredDialog onLogin={handleExpiredLogin} />}
    </AuthContext.Provider>
  )
}
