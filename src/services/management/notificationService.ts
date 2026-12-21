import { authenticatedApiRequest, unsupportedApiRequest } from '../api/apiClient'
import { apiEndpoints } from '../api/apiEndpoints'

type ApiResponse<T> = { success: boolean; message: string; data?: T }
type BackendNotification = {
  id: string | number
  title: string
  body: string
  data?: { action_url?: string | null } | null
  is_read: boolean
  read_at: string | null
  created_at: string
}

export async function listNotifications(query: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) search.set(key, String(value))
  })
  const suffix = search.size ? `?${search.toString()}` : ''
  const response = await authenticatedApiRequest<ApiResponse<{
    notifications: BackendNotification[]
    unreadCount: number
    pagination?: { page: number; limit: number; total: number; pages: number }
  }>>(`${apiEndpoints.notifications}${suffix}`, { suppressNotification: true })
  if (!response.data || !Array.isArray(response.data.notifications) || typeof response.data.unreadCount !== 'number') {
    throw new Error('The server returned an invalid notifications response.')
  }
  return {
    ...response,
    data: response.data.notifications,
    unreadCount: response.data.unreadCount,
    pagination: response.data.pagination,
  }
}

export function getNotification(_id: string): Promise<ApiResponse<BackendNotification>> {
  void _id
  return unsupportedApiRequest('The backend does not expose notification detail lookup.')
}

export function markNotificationRead(id: string) {
  return authenticatedApiRequest<ApiResponse<BackendNotification>>(
    `${apiEndpoints.notifications}/${encodeURIComponent(id)}/read`,
    { method: 'PATCH', suppressNotification: true },
  )
}

export function markNotificationUnread(_id: string): Promise<ApiResponse<BackendNotification>> {
  void _id
  return unsupportedApiRequest('The backend does not support marking notifications unread.')
}

export function markAllNotificationsRead(): Promise<ApiResponse<Record<string, never>>> {
  return unsupportedApiRequest('The backend does not support marking all notifications read.')
}

export function deleteReadNotifications(): Promise<ApiResponse<Record<string, never>>> {
  return unsupportedApiRequest('The backend does not support deleting notifications.')
}
