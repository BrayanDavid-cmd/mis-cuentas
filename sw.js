// Primero la red (para recibir actualizaciones); sin internet, la copia guardada.
const CACHE = 'cuentas-v11';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'logic.js', 'store.js', 'ui.js', 'deudas.js', 'resumen.js', 'ajustes.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copia));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
});

self.addEventListener('push', e => {
  const { titulo = 'Mis cuentas', texto = '' } = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(titulo, { body: texto, icon: 'icon-192.png' }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' })
    .then(abiertas => abiertas[0] ? abiertas[0].focus() : self.clients.openWindow('./')));
});
