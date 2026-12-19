const CACHE = 'yawmiyat-elshall-v8';
const ASSETS = ['./', 'index.html', 'styles.css', 'src/core.js', 'src/app.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'fonts/cairo-arabic-400-normal.woff2', 'fonts/cairo-arabic-600-normal.woff2',
  'fonts/cairo-arabic-700-normal.woff2', 'fonts/cairo-arabic-800-normal.woff2',
  'fonts/cairo-latin-400-normal.woff2', 'fonts/cairo-latin-600-normal.woff2',
  'fonts/cairo-latin-700-normal.woff2', 'fonts/cairo-latin-800-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => e.respondWith(
  caches.match(e.request).then(hit => hit || fetch(e.request))));
