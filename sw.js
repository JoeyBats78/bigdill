// Bump VERSION on every release. The big food files are cached by js/foods.worker.js, not here.
const VERSION = 'v8', CACHE = 'bigdill-' + VERSION;
const FILES = ['./', 'app.css', 'js/app.js', 'js/art.js', 'js/plates.js', 'js/recipes.js', 'js/kitchen.js', 'js/walmart.js', 'js/mine.js', 'js/store.js', 'js/nutrition.js', 'js/foods.worker.js', 'data/manifest.json', 'data/recipes.json', 'fonts/fredoka.woff2', 'fonts/nunito.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'icons/192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('bigdill-v') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.gz')) return;
  // One release at a time: the cached set, then the network.
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? c.match('./') : r))).then(r => r || fetch(e.request)));
});
