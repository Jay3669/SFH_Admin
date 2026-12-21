import { envConfig } from '../../config/env.config'
import { appConfig } from '../../config/app.config'
import { apiEndpoints } from './apiEndpoints'
import { getAuthSessionId, getOrStartAuthSession } from '../auth/authSession'
import { readSessionValue } from '../storage/sessionStorage'
import { HTTP_STATUS } from '../../config/httpStatus'
import { dispatchApiResponseNotification } from './apiNotifications'

export const sessionExpiredEvent = 'sfh:session-expired'

const API_REQUEST_TIMEOUT_MS = 30_000
const API_LOADER_MIN_DURATION_MS = 3_000
const authRequestsWithoutLoader = new Set([
  apiEndpoints.auth.login,
  apiEndpoints.auth.logout,
].map((path) => path.toLowerCase()))
let activeApiRequestCount = 0
let apiLoaderVisible = false
let apiLoaderStartedAt = 0
let hideApiLoaderTimeout: ReturnType<typeof setTimeout> | null = null
const apiRequestSubscribers = new Set<() => void>()

function notifyApiRequestSubscribers() {
  apiRequestSubscribers.forEach((subscriber) => subscriber())
}

export function getApiLoaderVisible() {
  return apiLoaderVisible
}

export function subscribeToApiRequests(subscriber: () => void) {
  apiRequestSubscribers.add(subscriber)
  return () => apiRequestSubscribers.delete(subscriber)
}

function beginApiLoading() {
  if (hideApiLoaderTimeout !== null) {
    clearTimeout(hideApiLoaderTimeout)
    hideApiLoaderTimeout = null
  }
  if (activeApiRequestCount === 0 && !apiLoaderVisible) {
    apiLoaderVisible = true
    apiLoaderStartedAt = Date.now()
    notifyApiRequestSubscribers()
  }
  activeApiRequestCount += 1
}

function finishApiLoading() {
  activeApiRequestCount = Math.max(0, activeApiRequestCount - 1)
  if (activeApiRequestCount > 0 || !apiLoaderVisible) return

  const remainingDuration = Math.max(
    0,
    API_LOADER_MIN_DURATION_MS - (Date.now() - apiLoaderStartedAt),
  )
  if (remainingDuration === 0) {
    apiLoaderVisible = false
    notifyApiRequestSubscribers()
    return
  }

  hideApiLoaderTimeout = setTimeout(() => {
    hideApiLoaderTimeout = null
    if (activeApiRequestCount === 0 && apiLoaderVisible) {
      apiLoaderVisible = false
      notifyApiRequestSubscribers()
    }
  }, remainingDuration)
}

export class ApiError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
    this.name = 'ApiError'
  }
}

export type ApiRequestOptions = RequestInit & {
  suppressNotification?: boolean
}

export function unsupportedApiOperation(message: string): never {
  throw new ApiError(message, HTTP_STATUS.NOT_IMPLEMENTED, 'BACKEND_ENDPOINT_UNAVAILABLE')
}

export function unsupportedApiRequest<T>(message: string): Promise<T> {
  return Promise.reject(new ApiError(message, HTTP_STATUS.NOT_IMPLEMENTED, 'BACKEND_ENDPOINT_UNAVAILABLE'))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function authErrorCode(payload: Record<string, unknown>) {
  const errors = payload.data
  if (isRecord(errors) && typeof errors.code === 'string') return errors.code
  return undefined
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { suppressNotification = false, ...requestOptions } = options
  const requestPath = path.split(/[?#]/, 1)[0].toLowerCase()
  const isLoginPage = typeof window !== 'undefined' && window.location.pathname === '/'
  const showApiLoader = !authRequestsWithoutLoader.has(requestPath) && !isLoginPage
  if (showApiLoader) beginApiLoading()

  const controller = new AbortController()
  const externalSignal = requestOptions.signal
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, API_REQUEST_TIMEOUT_MS)
  const abortFromCaller = () => controller.abort(externalSignal?.reason)
  if (externalSignal?.aborted) abortFromCaller()
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    let response: Response
    try {
      response = await fetch(`${envConfig.apiBaseUrl}${path}`, {
        ...requestOptions,
        cache: requestOptions.cache ?? 'no-store',
        signal: controller.signal,
        credentials: requestOptions.credentials ?? 'include',
      })
    } catch (error) {
      if (timedOut) {
        throw new ApiError('The request timed out after 30 seconds.', undefined, 'REQUEST_TIMEOUT')
      }
      if (controller.signal.aborted) {
        throw new ApiError('The request was cancelled.', undefined, 'REQUEST_ABORTED')
      }
      if (error instanceof TypeError) {
        throw new ApiError('Could not reach the server. Check your connection and API configuration.')
      }
      throw error
    }

    if (response.status === HTTP_STATUS.NO_CONTENT) return undefined as T

    let result: unknown
    try {
      result = await response.json()
    } catch {
      if (timedOut) {
        throw new ApiError('The request timed out after 30 seconds.', undefined, 'REQUEST_TIMEOUT')
      }
      if (controller.signal.aborted) {
        throw new ApiError('The request was cancelled.', undefined, 'REQUEST_ABORTED')
      }
      const message = 'The server returned an invalid response.'
      if (!suppressNotification) dispatchApiResponseNotification(response.status, message)
      throw new ApiError(message, response.status)
    }

    if (!isRecord(result)) {
      const message = 'The server returned an invalid response.'
      if (!suppressNotification) dispatchApiResponseNotification(response.status, message)
      throw new ApiError(message, response.status)
    }

    if (!response.ok) {
      const message = typeof result.message === 'string'
        ? result.message
        : 'The request could not be completed.'
      if (!suppressNotification) dispatchApiResponseNotification(response.status, message)
      throw new ApiError(
        message,
        response.status,
        authErrorCode(result),
      )
    }

    if (typeof result.message === 'string') {
      if (!suppressNotification) dispatchApiResponseNotification(response.status, result.message)
    }
    return result as T
  } finally {
    clearTimeout(timeoutId)
    externalSignal?.removeEventListener('abort', abortFromCaller)
    if (showApiLoader) finishApiLoading()
  }
}

function dispatchSessionExpired(token: string, sessionId: string) {
  if (
    typeof window !== 'undefined' &&
    getAuthSessionId() === sessionId &&
    readSessionValue(appConfig.accessTokenStorageKey) === token
  ) {
    window.dispatchEvent(new CustomEvent(sessionExpiredEvent, {
      detail: { token, sessionId },
    }))
  }
}

function requestWithToken<T>(path: string, options: ApiRequestOptions, token: string) {
  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return apiRequest<T>(path, { ...options, headers })
}

async function requestBlobWithToken(path: string, token: string): Promise<Blob> {
  const headers = new Headers()
  headers.set('Authorization', `Bearer ${token}`)
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS)
  beginApiLoading()
  try {
    const response = await fetch(`${envConfig.apiBaseUrl}${path}`, {
      headers,
      signal: controller.signal,
      credentials: 'include',
    })
    if (!response.ok) {
      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        const message = 'The server could not download this file.'
        dispatchApiResponseNotification(response.status, message)
        throw new ApiError(message, response.status)
      }
      if (!isRecord(payload)) {
        const message = 'The server returned an invalid response.'
        dispatchApiResponseNotification(response.status, message)
        throw new ApiError(message, response.status)
      }
      const message = typeof payload.message === 'string'
        ? payload.message
        : 'The file could not be downloaded.'
      dispatchApiResponseNotification(response.status, message)
      throw new ApiError(message, response.status, authErrorCode(payload))
    }
    return await response.blob()
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError('The file download timed out after 30 seconds.', undefined, 'REQUEST_TIMEOUT')
    }
    if (error instanceof TypeError) {
      throw new ApiError('Could not reach the server. Check your connection and API configuration.')
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
    finishApiLoading()
  }
}

export async function authenticatedApiBlobRequest(path: string): Promise<Blob> {
  const token = readSessionValue(appConfig.accessTokenStorageKey)
  if (!token) {
    throw new ApiError('Your session has expired. Please sign in again.', HTTP_STATUS.UNAUTHORIZED)
  }
  const sessionId = getOrStartAuthSession()

  try {
    return await requestBlobWithToken(path, token)
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS.UNAUTHORIZED) dispatchSessionExpired(token, sessionId)
    throw error
  }
}

export async function handleAccessTokenExpiration(token: string, sessionId: string) {
  if (
    getAuthSessionId() !== sessionId ||
    readSessionValue(appConfig.accessTokenStorageKey) !== token
  ) {
    return
  }
  dispatchSessionExpired(token, sessionId)
}

export async function authenticatedApiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const token = readSessionValue(appConfig.accessTokenStorageKey)
  if (!token) {
    throw new ApiError('Your session has expired. Please sign in again.', HTTP_STATUS.UNAUTHORIZED)
  }
  const sessionId = getOrStartAuthSession()

  try {
    return await requestWithToken<T>(path, options, token)
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS.UNAUTHORIZED) dispatchSessionExpired(token, sessionId)
    throw error
  }
}
