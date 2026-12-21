import { authenticatedApiRequest, unsupportedApiOperation } from '../api/apiClient'
import { apiEndpoints } from '../api/apiEndpoints'

type ApiResponse<T> = {
  success: boolean
  message: string
  data?: T
  pagination?: { page: number; limit: number; total: number; totalPages: number }
}
type BackendList<T> = {
  users?: T[]
  pagination?: { page: number; limit: number; total: number; pages: number }
}

function queryString(query: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) params.set(key, String(value))
  })
  return params.toString()
}

function toBackendUserFields(input: Record<string, unknown>) {
  const fieldMap: Record<string, string> = {
    firstName: 'first_name',
    lastName: 'last_name',
    phoneNumber: 'phone_number',
    profilePictureUrl: 'profile_picture_url',
    isVerified: 'is_verified',
  }
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [fieldMap[key] ?? key, value]),
  )
}

export async function listUsers(query: Record<string, string | number | undefined> = {}) {
  const search = queryString(query)
  const response = await authenticatedApiRequest<ApiResponse<BackendList<unknown>>>(
    `${apiEndpoints.users}${search ? `?${search}` : ''}`,
  )
  const payload = response.data
  return {
    ...response,
    data: payload?.users ?? [],
    pagination: payload?.pagination && {
      page: payload.pagination.page,
      limit: payload.pagination.limit,
      total: payload.pagination.total,
      totalPages: payload.pagination.pages,
    },
  }
}

export function getUser(id: string) {
  return authenticatedApiRequest<ApiResponse<unknown>>(
    `${apiEndpoints.users.replace('/getAllUsers', `/getUserById/${encodeURIComponent(id)}`)}`,
  )
}

export function updateUser(id: string, input: Record<string, unknown>) {
  return authenticatedApiRequest<ApiResponse<unknown>>(
    `${apiEndpoints.users.replace('/getAllUsers', `/updateUser/${encodeURIComponent(id)}`)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toBackendUserFields(input)),
    },
  )
}

export function deactivateUser(id: string) {
  return updateUser(id, { status: 'inactive' })
}

export function setUserPermission(_id: string, _permissionId: string, _granted: boolean): never {
  void _id
  void _permissionId
  void _granted
  return unsupportedApiOperation('Per-user permission assignments are not implemented by the backend.')
}

export function listStaff(query: Record<string, string | number | undefined> = {}) {
  if (Object.keys(query).length > 0) {
    return unsupportedApiOperation('The backend staff directory does not support list filters.')
  }
  return authenticatedApiRequest<ApiResponse<unknown[]>>(apiEndpoints.staff)
}

export function createStaff(_input: Record<string, unknown>): never {
  void _input
  return unsupportedApiOperation('The backend registration route is not a staff-management create endpoint.')
}

export function updateStaff(id: string, input: Record<string, unknown>) {
  return updateUser(id, input)
}

export function deactivateStaff(id: string) {
  return deactivateUser(id)
}

export function listCustomers(_query: Record<string, string | number | undefined> = {}): never {
  void _query
  return unsupportedApiOperation('Customer management is not implemented by the backend.')
}

export function getCustomer(_id: string): never {
  void _id
  return unsupportedApiOperation('Customer management is not implemented by the backend.')
}

export function createCustomer(_input: Record<string, unknown>): never {
  void _input
  return unsupportedApiOperation('Customer management is not implemented by the backend.')
}

export function updateCustomer(_id: string, _input: Record<string, unknown>): never {
  void _id
  void _input
  return unsupportedApiOperation('Customer management is not implemented by the backend.')
}

export function deactivateCustomer(_id: string): never {
  void _id
  return unsupportedApiOperation('Customer management is not implemented by the backend.')
}

export function getRolesPermissions() {
  return authenticatedApiRequest<ApiResponse<unknown[]>>(apiEndpoints.permissions)
}

export function setRolePermission(_roleId: string, _permissionId: string, _enabled: boolean): never {
  void _roleId
  void _permissionId
  void _enabled
  return unsupportedApiOperation('Role permission updates are not implemented by the backend.')
}
