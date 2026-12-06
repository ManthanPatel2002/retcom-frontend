// Nakshatra AI service worker: shows Web Push notifications (price alerts, paper risk alerts,
// new advisor picks) and opens the app on click. No caching, no fetch handler.
'use strict'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

function safePath(u) {
  // Only same-origin paths like "/alerts"; never "//host" or absolute URLs.
  return typeof u === 'string' && /^\/(?![/\\])[A-Za-z0-9/_\-?=&.]{0,120}$/.test(u) ? u : '/'
}

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    d = {}
  }
  const title = typeof d.title === 'string' ? d.title.slice(0, 80) : 'Nakshatra AI'
  const body = typeof d.body === 'string' ? d.body.slice(0, 200) : ''
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/favicon.svg',
      tag: typeof d.tag === 'string' && d.tag ? d.tag.slice(0, 40) : undefined,
      data: { url: safePath(d.url) },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(safePath(e.notification.data && e.notification.data.url), self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          c.navigate(url)
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
