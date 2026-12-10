// Rota service worker: makes the app installable and lets it open offline.
// Pages: network first, fall back to the cached shell. Built assets:
// cache first; icons and art: network first. Supabase calls are
// never cached, so data is always live.
const CACHE = 'rota-v4'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.ico', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/brand/rota-round.webp', '/brand/rota-icon.webp', '/art-welcome.svg', '/art-banner.svg']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Built files have a hash in their name, so a cached copy is always right
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
    return
  }

  // Icons, art and the manifest keep their names, so ask the network first
  // (a new logo shows up straight away) and only use the cache offline
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
        }
        return res
      })
      .catch(() => caches.match(req)),
  )
})

// Push reminders: show the notification the Rota push sender sent
self.addEventListener('push', (e) => {
  let msg = { title: 'Rota', body: '', tag: 'rota', url: '/' }
  try {
    msg = { ...msg, ...e.data.json() }
  } catch {
    if (e.data) msg.body = e.data.text()
  }
  // The morning reminder also puts today's count on the home screen icon
  const badge = typeof msg.badge === 'number' && self.navigator.setAppBadge ? self.navigator.setAppBadge(msg.badge).catch(() => {}) : null
  e.waitUntil(
    Promise.all([badge, self.registration.showNotification(msg.title, {
      body: msg.body,
      tag: msg.tag,
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      data: { url: msg.url || '/' },
    })]),
  )
})

// Tapping a notification opens Rota (or brings the open tab forward)
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin)
      if (open) return open.focus().then((c) => c && 'navigate' in c ? c.navigate(url) : c)
      return self.clients.openWindow(url)
    }),
  )
})
