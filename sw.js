const C = 'sharper-v7';
const SHELL = ['./', 'index.html', 'app.js', 'extras.js', 'pillars.js', 'config.js', 'manifest.webmanifest', 'assets/sharper-training-logo-horizontal-dark.svg', 'assets/sharper-training-logo-stacked-dark.svg', 'assets/sharper-training-mark-dark.svg', 'assets/icon-512.png', 'assets/icon-180.png', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co')) return; // data always goes to the network
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
