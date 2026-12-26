/* My Desk service worker: offline app shell and phone notifications.
   Bump CACHE when you publish a new version so devices pick it up. */
const CACHE = 'mydesk-2.5';
const SHELL = ['./', 'index.html', 'book.html', 'stocks.html', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('mydesk-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/supabase\.co$/.test(url.hostname)) return;                 // your data: always live, never cached here
  const isPage = req.mode === 'navigate' || (url.origin === location.origin && /(\/|\.html|config\.js)$/.test(url.pathname));
  if (isPage){                                                      // network first, so updates arrive; cache when offline
    const book = (/(book|stocks)\.html$/.exec(url.pathname) || [])[0];   // My Book and Stock Lab are kept under their own names
    const key = book ? book : req.mode === 'navigate' ? 'index.html' : req;
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok){ const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return r; })
      .catch(() => caches.match(key, { ignoreSearch: true }).then(r => r || (book ? r : caches.match('./')))));
    return;
  }
  if (url.origin === location.origin || /cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.hostname)){
    e.respondWith(caches.match(req).then(hit => {                   // fast from cache, refreshed in the background
      const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'My Desk', {
    body: d.body || '', tag: d.tag || 'mydesk', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { c.navigate(target).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
