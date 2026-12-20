// Offline support: network first for pages and scripts, cache as a fallback.
const CACHE = 'uaim-drum-v10';
const CORE = ['/', '/index.html', '/css/style.css?v=10', '/js/app.js?v=10', '/js/audio.js', '/js/kits.js', '/js/music.js', '/js/songs.js', '/js/chart.js', '/js/game.js', '/js/input.js', '/js/kitview.js', '/js/art.js', '/favicon.svg', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cl = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cl)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('/'))));
});
