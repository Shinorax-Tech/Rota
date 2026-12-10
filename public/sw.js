// Rota service worker: makes the app installable and lets it open offline.
// Pages: the saved copy opens straight away while a fresh one is fetched; if
// Rota was updated, open pages are told so they can switch to the new
// version. Built assets: cache first; icons and art: network first.
// Supabase calls are never cached, so data is always live.
const CACHE = 'rota-v5'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.ico', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/brand/rota-round.webp', '/brand/rota-icon.webp', '/art-welcome.svg', '/art-banner.svg']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL).then(() => c.match('/')))
      .then((page) => page && page.text().then(saveAssets))
      .then(() => self.skipWaiting()),
  )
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
    e.respondWith(openPage(e))
    return
  }

  // Built files have a hash in their name, so a cached copy is always right
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      // ignoreVary: a file saved ahead of time was fetched without the Origin header a page sends
      caches.match(req, { ignoreVary: true }).then(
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
      .catch(() => caches.match(req, { ignoreVary: true })),
  )
})

/** Keeps the files a page needs to start (its scripts and styles), so it opens offline */
async function saveAssets(html) {
  const cache = await caches.open(CACHE)
  const urls = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) ?? [])]
  await Promise.all(urls.map(async (u) => (await cache.match(u, { ignoreVary: true })) || cache.add(u).catch(() => {})))
}

/** Opens the saved page at once (instant start, works offline) and refreshes it behind the scenes */
async function openPage(e) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match('/')
  const fresh = fetch(e.request, { cache: 'no-store' }).then(async (res) => {
    if (!res.ok || res.redirected) return res
    const text = await res.clone().text()
    const before = saved ? await saved.clone().text() : null
    await cache.put('/', res.clone())
    await saveAssets(text)
    // A new version was deployed: tell the open pages (see main.tsx)
    if (before !== null && before !== text) {
      const list = await self.clients.matchAll({ type: 'window' })
      list.forEach((c) => c.postMessage({ type: 'rota:update' }))
    }
    return res
  })
  if (saved) {
    e.waitUntil(fresh.catch(() => {}))
    return saved
  }
  return fresh.catch(() => Response.error())
}

// The page lists the files it has downloaded (some before this worker was running),
// so they are kept for opening offline too
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'rota:keep' || !Array.isArray(e.data.urls)) return
  const html = e.data.urls.filter((u) => typeof u === 'string' && u.startsWith('/assets/')).join(' ')
  e.waitUntil(saveAssets(html))
})

// Push reminders: show the notification the Rota push sender sent
self.addEventListener('push', (e) => {
  let msg = { title: 'Rota', body: '', tag: 'rota', url: '/' }
  try {
    msg = { ...msg, ...e.data.json() }
  } catch {
    if (e.data) msg.body = e.data.text()
  }
  e.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      tag: msg.tag,
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      data: { url: msg.url || '/' },
    }),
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
