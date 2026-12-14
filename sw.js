// Change VERSION à chaque mise en ligne pour que les téléphones récupèrent la nouvelle version.
const VERSION = 'v2';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'logique.js', 'manifest.webmanifest', 'icone-180.png', 'icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request)));
});
