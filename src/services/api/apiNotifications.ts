export type ApiResponseNotification = {
  statusCode: number
  message: string
}

type ApiResponseNotificationListener = (notification: ApiResponseNotification) => void

const listeners = new Set<ApiResponseNotificationListener>()
let latestNotification: (ApiResponseNotification & { createdAt: number }) | null = null

export function dispatchApiResponseNotification(statusCode: number, message: string) {
  const notification = { statusCode, message, createdAt: Date.now() }
  latestNotification = notification
  listeners.forEach((listener) => listener(notification))
}

export function subscribeToApiResponseNotifications(listener: ApiResponseNotificationListener) {
  listeners.add(listener)
  if (latestNotification && Date.now() - latestNotification.createdAt < 5000) {
    listener(latestNotification)
  }
  return () => {
    listeners.delete(listener)
  }
}
