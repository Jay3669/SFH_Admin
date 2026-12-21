import { apiEndpoints } from '../api/apiEndpoints'
import { apiRequest, unsupportedApiOperation } from '../api/apiClient'
import type { AuthResponse } from '../../types/auth.types'
import { toAuthUser } from '../../types/auth.types'
import { appConfig } from '../../config/app.config'

export const accessTokenKey = appConfig.accessTokenStorageKey
export const accessTokenTypeKey = appConfig.accessTokenTypeStorageKey

export async function signIn(identifier: string, password: string) {
  const result = await apiRequest<AuthResponse>(apiEndpoints.auth.login, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim(), password }),
  })

  const user = toAuthUser(result.data?.user)
  const accessToken = result.data?.token
  if (typeof accessToken !== 'string' || !accessToken || !user) {
    throw new Error('The server returned an invalid login response.')
  }

  return {
    accessToken,
    tokenType: 'Bearer' as const,
    user,
  }
}

export function forgotPassword(email: string) {
  return apiRequest(apiEndpoints.auth.forgotPassword, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
}

export function verifyResetToken(email: string, code: string) {
  void email
  void code
  return Promise.reject(new Error('Reset-token verification is not implemented by the backend.'))
}

export function resetPassword(email: string, code: string, newPassword: string) {
  void email
  void code
  void newPassword
  return Promise.reject(new Error('Password reset completion is not implemented by the backend.'))
}

export function updateProfile(input: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string }) {
  void input
  return Promise.reject(new Error('Self-service profile updates are not implemented by the backend.'))
}

export function changePassword(currentPassword: string, newPassword: string) {
  void currentPassword
  void newPassword
  return unsupportedApiOperation('Password changes are not implemented by the backend.')
}
