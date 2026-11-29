// ════════════════════════════════════════════════════════════════
// Service worker – "Game World" app (PWA)
//  • pages and data ALWAYS come from the server (no stale characters from cache)
//  • without internet, offline.html is shown instead of the browser error
//  • /api, /books (rulebook) and /ws (live connection) are left entirely to the browser
// ════════════════════════════════════════════════════════════════
const CACHE = 'hs-shell-v1';
const SHELL = ['/offline.html', '/icons/icon-192.png', '/icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;       // page navigations only
  const url = new URL(req.url);
  if (url.origin !== location.origin || /^\/(api|books|ws)(\/|$)/.test(url.pathname)) return;
  e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
});
