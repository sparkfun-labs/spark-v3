/* Spark service worker: the app opens without network, with the last data seen.
 * - pages: network first, the cached app shell when offline (the app is one page)
 * - /assets/*: built files with a hash in their name, cached once and kept
 * - GET /api/* (public data, no admin token): network first, the last answer when offline
 * Bump VERSION to drop every cache on the next visit.
 */
const VERSION = 'v1'
const SHELL = `spark-shell-${VERSION}`
const ASSETS = `spark-assets-${VERSION}`
const DATA = `spark-data-${VERSION}`
const KEEP = [SHELL, ASSETS, DATA]

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('spark-') && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** Keeps a cache from growing without end: the oldest entries go first */
async function trim(name, max) {
  const c = await caches.open(name)
  const keys = await c.keys()
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k)
}

async function networkFirst(req, cacheName, fallback) {
  const c = await caches.open(cacheName)
  try {
    const res = await fetch(req)
    if (res.ok) {
      await c.put(fallback ?? req, res.clone())
      if (cacheName === DATA) trim(DATA, 80)
    }
    return res
  } catch (err) {
    const hit = await c.match(fallback ?? req)
    if (hit) return hit
    throw err
  }
}

async function cacheFirst(req) {
  const c = await caches.open(ASSETS)
  const hit = await c.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) {
    await c.put(req, res.clone())
    trim(ASSETS, 120)
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Pages: every route is the same app shell
  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, SHELL, '/'))
    return
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(cacheFirst(req))
    return
  }
  // Public data only: never the admin pages or a request carrying a token
  if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/admin') && !req.headers.has('authorization')) {
    e.respondWith(networkFirst(req, DATA))
  }
})
