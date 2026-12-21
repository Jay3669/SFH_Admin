import { apiEndpoints } from '../api/apiEndpoints'
import { apiRequest, authenticatedApiRequest } from '../api/apiClient'

type ApiResponse<T> = {
  success: boolean
  message: string
  data?: T
}

type PushSubscriptionStatus = {
  active: boolean
  activeCount: number
  isSubscribed: boolean
}

export type PushSubscriptionPayload = {
  endpoint: string
  expirationTime: number | null
  keys: {
    p256dh: string
    auth: string
  }
}

export async function getVapidPublicKey(): Promise<string> {
  const response = await apiRequest<ApiResponse<{ publicKey: string }>>(
    apiEndpoints.pushNotifications.vapidPublicKey,
    { suppressNotification: true },
  )
  if (typeof response.data?.publicKey !== 'string' || !response.data.publicKey) {
    throw new Error('The server did not provide a push notification public key.')
  }
  return response.data.publicKey
}

export async function getPushSubscriptionStatus(endpoint: string): Promise<PushSubscriptionStatus> {
  const response = await authenticatedApiRequest<ApiResponse<PushSubscriptionStatus>>(
    apiEndpoints.pushNotifications.status,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
      suppressNotification: true,
    },
  )
  if (
    typeof response.data?.active !== 'boolean' ||
    typeof response.data.activeCount !== 'number' ||
    typeof response.data.isSubscribed !== 'boolean'
  ) {
    throw new Error('The server returned an invalid push subscription status.')
  }
  return response.data
}

export async function savePushSubscription(subscription: PushSubscriptionPayload): Promise<void> {
  await authenticatedApiRequest<ApiResponse<Record<string, never>>>(
    apiEndpoints.pushNotifications.subscribe,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription),
      suppressNotification: true,
    },
  )
}

export async function revokePushSubscription(
  endpoint: string,
  token: string,
  unsubscribeBrowser = true,
): Promise<void> {
  try {
    await apiRequest<ApiResponse<Record<string, never>>>(
      apiEndpoints.pushNotifications.unsubscribe,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ endpoint }),
        suppressNotification: true,
      },
    )
  } finally {
    if (unsubscribeBrowser && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription?.endpoint === endpoint) await subscription.unsubscribe()
    }
  }
}

