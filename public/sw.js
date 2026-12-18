/* HR Modular Cloud Systems — Service Worker v49 (PWA + Echtes Web Push + Neues Icon-Set) */
const SW_VERSION = 'hr-cloud-sw-v49';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Netzwerk-Pass-Through (PWA-Installierbarkeit ohne veraltete API-Caches)
self.addEventListener('fetch', () => {
  // Standard-Fetch unveraendert durchreichen
});

function buildTargetUrl(data) {
  const params = new URLSearchParams();
  if (data && data.targetModule) params.set('module', String(data.targetModule));
  if (data && data.targetEventId) params.set('eventId', String(data.targetEventId));
  if (data && data.targetChannelId) params.set('channelId', String(data.targetChannelId));
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

// Echter Web-Push-Empfang (auch wenn App/Browser komplett geschlossen ist!)
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'HR Modular Cloud', body: event.data.text() };
    }
  }

  const title = payload.title || 'HR Modular Cloud';
  const body = payload.body || 'Neue Benachrichtigung';
  const data = payload.data || {};
  const forceShow = Boolean(payload.forceShow);
  const tag = payload.tag || 'hr-cloud-push';

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      // Wenn der Benutzer die App gerade aktiv im Vordergrund sieht,
      // kein doppeltes System-Banner einblenden (SSE + In-App-Ton uebernehmen bereits).
      const hasFocusedVisibleClient = clientsList.some(
        (c) => c.visibilityState === 'visible' && c.focused
      );
      if (hasFocusedVisibleClient && !forceShow) {
        return;
      }

      if (typeof self.navigator !== 'undefined' && typeof self.navigator.setAppBadge === 'function') {
        try {
          if (typeof payload.badgeCount === 'number' && payload.badgeCount > 0) {
            await self.navigator.setAppBadge(payload.badgeCount);
          } else {
            await self.navigator.setAppBadge();
          }
        } catch {
          // App-Badge ggf. nicht unterstuetzt
        }
      }

      await self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png?v=49',
        badge: '/icon-192.png?v=49',
        vibrate: [180, 80, 180],
        tag,
        renotify: true,
        data,
      });
    })()
  );
});

// Tipp auf Benachrichtigung am Sperrbildschirm oder in der Statusleiste
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'HR_NOTIFICATION_CLICK',
            targetModule: data.targetModule || null,
            targetEventId: data.targetEventId || null,
            targetChannelId: data.targetChannelId || null,
          });
          return;
        }
      }

      // App war komplett geschlossen -> direkt mit Ziel-Modul/Chat/Event oeffnen
      if (self.clients.openWindow) {
        const targetUrl = buildTargetUrl(data);
        return self.clients.openWindow(targetUrl);
      }
    })()
  );
});
