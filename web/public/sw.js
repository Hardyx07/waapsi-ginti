// App-shell cache so the app opens with weak or no venue internet.
// API calls are never cached.
const CACHE = 'waapsi-ginti-v2';
// The app's root, e.g. "/" or "/waapsi-ginti/".
const ROOT = new URL(self.registration.scope).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([ROOT, `${ROOT}manifest.webmanifest`, `${ROOT}icon.svg`])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // Pages: network first, fall back to the cached shell. Assets: cache first.
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((res) => {
      caches.open(CACHE).then((c) => c.put(ROOT, res.clone()));
      return res;
    }).catch(() => caches.match(ROOT)));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
    return res;
  })));
});
