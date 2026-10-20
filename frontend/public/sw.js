/* Application shell only: never cache authenticated API responses or document bodies. */
const CACHE = 'coedit-shell-v2';
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const response = await fetch('/', { cache: 'reload' });
  if (!response.ok) throw Error('Application shell unavailable');
  const html = await response.clone().text();
  const assets = [...new Set(html.match(/\/assets\/[^"'\s<>]+\.(?:js|css)/g) || [])];
  await cache.addAll([...assets, '/favicon.svg']);
  await cache.put('/', response);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(k => k.startsWith('coedit-shell-') && k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  if (request.mode === 'navigate') event.respondWith(fetch(request).then(async response => {
    if (response.ok) await (await caches.open(CACHE)).put('/', response.clone());
    return response;
  }).catch(async () => (await caches.match('/')) || Response.error()));
  else if (['script', 'style', 'image', 'font'].includes(request.destination)) event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});
