self.addEventListener('push', event => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { title: 'FleetFlow', body: event.data?.text() || 'You have a new update.' }
  }
  event.waitUntil(self.registration.showNotification(payload.title || 'FleetFlow', {
    body: payload.body || 'You have a new update.',
    data: { url: payload.url || '/notifications' },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = event.notification.data?.url || '/notifications'
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
    const existing = windowClients.find(client => new URL(client.url).origin === self.location.origin)
    if (existing) {
      existing.navigate(url)
      return existing.focus()
    }
    return clients.openWindow(url)
  }))
})
