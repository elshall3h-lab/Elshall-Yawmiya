const CACHE = 'yawmiyat-elshall-v21';
const ASSETS = ['./', 'index.html', 'styles.css', 'src/core.js', 'src/voice.js', 'src/drive.js', 'src/app.js',
  'manifest.webmanifest', 'icons/icon-192.png?v=21', 'icons/icon-512.png?v=21', 'icons/icon-180.png?v=21',
  'fonts/cairo-arabic-400-normal.woff2', 'fonts/cairo-arabic-600-normal.woff2',
  'fonts/cairo-arabic-700-normal.woff2', 'fonts/cairo-arabic-800-normal.woff2',
  'fonts/cairo-latin-400-normal.woff2', 'fonts/cairo-latin-600-normal.woff2',
  'fonts/cairo-latin-700-normal.woff2', 'fonts/cairo-latin-800-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    )); /* لا تفعيل صامت: التحديث ينتظر ضغطة «تحديث» في الشاشة */
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
/* شبكة-أولًا لكل شيء: النسخة الجديدة تصل فورًا ولا تختلط ملفات نسختين،
   وأوفلاين يرجع لكاش آخر نسخة كاملة. كل نجاح يحدّث الكاش. */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request)
    .then(r => { if (r.ok) { const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }))
      .then(hit => hit || caches.open(CACHE).then(c => c.match('index.html')))));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
