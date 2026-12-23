self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload
  try {
    payload = event.data.json()
  } catch {
    payload = { title: 'Surya Food Hub', body: event.data.text() }
  }

  const options = {
    body: payload.body || 'You have a new update.',
    icon: payload.icon || '/favicon.svg',
    badge: '/favicon.svg',
    tag: payload.tag || `sfh-notification-${Date.now()}`,
    renotify: payload.data?.is_reminder === true,
    data: payload.data || {},
  }

  event.waitUntil((async () => {
    await self.registration.showNotification(payload.title || 'Surya Food Hub', options)
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    clients.forEach((client) => client.postMessage({
      type: 'SFH_PUSH_RECEIVED',
      notificationId: payload.data?.notification_id || null,
    }))
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const data = event.notification.data || {}
    let target
    try {
      target = new URL(data.action_url || '/', self.location.origin)
      if (target.origin !== self.location.origin) target = new URL('/', self.location.origin)
    } catch {
      target = new URL('/', self.location.origin)
    }

    const notificationId = data.notification_id || null
    if (notificationId) target.searchParams.set('_notificationId', notificationId)
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin)
    if (existing) {
      if (existing.url !== target.href && 'navigate' in existing) await existing.navigate(target.href)
      await existing.focus()
      return
    }

    await self.clients.openWindow(target.href)
  })())
})
