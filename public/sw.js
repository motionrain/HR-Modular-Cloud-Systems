/* HR Modular Cloud Systems — Service Worker (PWA + Smartphone-Benachrichtigungen) */
const SW_VERSION = 'hr-cloud-sw-v42';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Standard-Browser-Fetch beibehalten
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'HR_NOTIFICATION_CLICK',
            targetModule: data.targetModule || null,
            targetEventId: data.targetEventId || null,
            targetChannelId: data.targetChannelId || null,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    const title = payload.title || 'HR Modular Cloud';
    const options = {
      body: payload.body || '',
      icon: '/icon.svg',
      badge: '/icon.svg',
      vibrate: [180, 80, 180],
      data: payload.data || {},
      tag: payload.tag || 'hr-cloud-push',
      renotify: true,
    };
    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    // ignorieren
  }
});
