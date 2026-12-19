const cacheName = 'learn-workspace-00bc20e235c1982b'
const files = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './manifest.webmanifest',
  './192.png',
  './512.png',
  './180.png',
]
const assets = new Set(files.map((path) => new URL(path, self.registration.scope).href))
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })))),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('learn-workspace-') && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !assets.has(event.request.url)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(event.request)) || fetch(event.request)),
  )
})
