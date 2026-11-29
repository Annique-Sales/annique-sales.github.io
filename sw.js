// Network first so updates arrive, cache when offline. Bump nothing on release.
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'core.js', 'help.js', 'pdf.js', 'app.js', 'help/manual.pdf', 'logo.png', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  ...['today', 'edit', 'order', 'preview', 'check', 'supply', 'stock', 'more'].map(n => `help/${n}.png`)];
self.addEventListener('install', e => e.waitUntil(caches.open('anique').then(c => c.addAll(FILES)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open('anique').then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
