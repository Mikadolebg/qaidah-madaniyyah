// Pages, sounds and data that were already opened stay available offline.
// VERSION changes whenever a published file changes, so old sounds never mix with new timings.
const VERSION = '__VERSION__'
const SHELL = __SHELL__
const CACHE = `qaidah-${VERSION}`
const LASTING = /\/(pages|audio|icons|assets)\//

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  const clean = async () => {
    const old = (await caches.keys()).filter((key) => key.startsWith('qaidah-') && key !== CACHE)
    await Promise.all(old.map((key) => caches.delete(key)))
    await self.clients.claim()
  }
  event.waitUntil(clean())
})

/** Storage full: the page still shows, it is just not kept. */
function keep(event, cache, response) {
  if (response.status !== 200) return
  // home page returned instead of a missing sound or page: never keep it
  if (LASTING.test(event.request.url) && response.headers.get('content-type')?.includes('text/html')) return
  event.waitUntil(cache.put(event.request, response.clone()).catch((error) => console.warn('Not cached for offline use', error)))
}

async function cacheFirst(event) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(event.request)
  if (hit) return hit
  const response = await fetch(event.request)
  keep(event, cache, response)
  return response
}

async function networkFirst(event) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(event.request)
    keep(event, cache, response)
    return response
  } catch (error) {
    const hit = await cache.match(event.request, { ignoreSearch: true })
    if (hit) return hit
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return
  if (new URL(request.url).origin !== self.location.origin) return
  event.respondWith(LASTING.test(request.url) ? cacheFirst(event) : networkFirst(event))
})
