// Pages, sons et données déjà ouverts restent disponibles hors connexion.
// VERSION change dès qu'un fichier publié change : les anciens sons ne sont jamais mélangés aux nouveaux repères.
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

/** Mémoire pleine : la page s'affiche quand même, elle n'est simplement pas gardée. */
function keep(event, cache, response) {
  if (response.status !== 200) return
  // page d'accueil renvoyée à la place d'un son ou d'une page manquante : ne jamais la garder
  if (LASTING.test(event.request.url) && response.headers.get('content-type')?.includes('text/html')) return
  event.waitUntil(cache.put(event.request, response.clone()).catch((error) => console.warn('Non gardé hors connexion', error)))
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
