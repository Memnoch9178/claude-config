/* Service worker minimal : rend l'application installable sans jamais mettre
 * en cache la page `/`, qui contient le jeton du pont injecté par le serveur.
 * Les navigations restent réseau ; les autres requêtes passent sans cache. */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  if (event.request.mode === 'navigate') return
  event.respondWith(fetch(event.request))
})
