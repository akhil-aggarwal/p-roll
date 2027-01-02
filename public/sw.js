// Lets P-ROLL open without internet, and shows notifications.
const CACHE = 'p-roll-1', PAGE = '/';
const keep = url => (url.origin === location.origin && (url.pathname.startsWith('/_next/static/') || /\.(png|webmanifest)$/.test(url.pathname))) || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(PAGE, { cache: 'reload' }))).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // The page: newest from the internet, or the saved copy when there is none or it is very slow.
  if (e.request.mode === 'navigate' && url.origin === location.origin && url.pathname === '/') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), saved = await c.match(PAGE);
      const fresh = fetch(e.request).then(r => { if (r.ok && !r.redirected) c.put(PAGE, r.clone()); return r; });
      if (!saved) return fresh;
      const slow = new Promise(ok => setTimeout(() => ok(saved), 6000));
      return Promise.race([fresh.catch(() => saved), slow]);
    })());
    return;
  }
  // Files with a fixed name for each version: saved once.
  if (keep(url)) e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(e.request);
    if (saved) return saved;
    const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r;
  })());
});

// The page sends the files it is using, so they are all saved, and files of old versions are removed.
self.addEventListener('message', e => {
  if (!Array.isArray(e.data?.files)) return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), list = [...new Set(e.data.files)].filter(u => keep(new URL(u)));
    await Promise.all(list.map(async u => { if (!await c.match(u)) { try { const r = await fetch(u, new URL(u).origin === location.origin ? {} : { mode: 'no-cors' }); if (r.ok || r.type === 'opaque') await c.put(u, r); } catch { /* next time */ } } }));
    const old = (await c.keys()).filter(r => r.url.includes('/_next/static/') && !list.includes(r.url));
    if (old.length > 60) await Promise.all(old.map(r => c.delete(r)));
  })());
});

self.addEventListener('push', e => {
  let m = {}; try { const x = e.data.json(); m = x.data || x.notification || {}; } catch { /* shown without details */ }
  e.waitUntil(self.registration.showNotification(m.title || 'P-ROLL', { body: m.body || 'Something is waiting for you.', icon: '/icon-192.png', data: { url: '/?go=alerts' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { const w = list[0]; if (!w) return clients.openWindow('/?go=alerts'); w.postMessage({ go: 'alerts' }); return w.focus(); }));
});
