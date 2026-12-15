// HR Modular Cloud Systems - Service Worker (PWA App-Installation)
const CACHE_NAME = 'hr-modular-cloud-v31';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache
          .addAll(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'])
          .catch(() => undefined)
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // API-Aufrufe, Auth & Uploads niemals aus dem Cache bedienen
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(
            '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HR Modular Cloud – Offline</title><style>body{font-family:system-ui,sans-serif;background:#1f242b;color:#f3f4f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}.card{max-width:360px;background:#2e3238;border:1px solid #4a515c;border-radius:16px;padding:24px}h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#cbd5e1;line-height:1.5;margin:0 0 16px}button{background:#1473e6;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:700;font-size:14px;cursor:pointer}</style></head><body><div class="card"><h1>Keine Verbindung zur Cloud</h1><p>Dein Handy ist gerade nicht im WLAN oder der Cloud-Server ist nicht erreichbar.</p><button onclick="location.reload()">Erneut versuchen</button></div></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          )
      )
    );
    return;
  }

  // Statische Icons/Manifest aus Cache oder Netzwerk
  if (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/icon-') ||
    url.pathname === '/apple-touch-icon.png'
  ) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});
