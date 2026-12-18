/* HR Modular Cloud Systems — Service Worker v53 (PWA + Web Push + Craft WASM/Fonts Cache) */
const SW_VERSION = 'hr-cloud-sw-v53';
const CRAFT_CACHE_NAME = 'hr-cloud-craft-cache-v1';

const CRAFT_PREFIXES = ['/wordcraft/', '/gridcraft/', '/deckcraft/'];
const CRAFT_STATIC_EXT_RE = /\.(wasm|js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|otf|ttc|json|bin|data)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('hr-cloud-craft-cache-') && k !== CRAFT_CACHE_NAME)
            .map((k) => caches.delete(k))
        );
      } catch {
        // Cache-Bereinigung optional
      }
      await self.clients.claim();
    })()
  );
});

function isCraftHtmlPath(pathname) {
  return CRAFT_PREFIXES.some(
    (prefix) => pathname === `${prefix}index.html` || pathname === prefix
  );
}

function isCraftStaticAssetPath(pathname) {
  if (CRAFT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return CRAFT_STATIC_EXT_RE.test(pathname);
  }
  if (pathname.startsWith('/fonts/')) {
    return /\.(ttf|otf|ttc|woff2?)$/i.test(pathname);
  }
  if (pathname.startsWith('/api/fonts/') && pathname.length > '/api/fonts/'.length) {
    return true;
  }
  return false;
}

async function handleCacheFirst(request, cacheKeyUrl) {
  const cache = await caches.open(CRAFT_CACHE_NAME);
  const cached = await cache.match(cacheKeyUrl);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok && response.status === 200) {
    void cache.put(cacheKeyUrl, response.clone()).catch(() => {});
  }
  return response;
}

async function handleStaleWhileRevalidate(request, cacheKeyUrl) {
  const cache = await caches.open(CRAFT_CACHE_NAME);
  const cached = await cache.match(cacheKeyUrl);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok && response.status === 200) {
        void cache.put(cacheKeyUrl, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return fetch(request);
}

// Selektives Caching NUR fuer statische Craft-Office-Bundles & Schriftarten.
// Alle dynamischen API-Routen, SSE-Streams & Next.js-Seiten laufen unveraendert direkt durch.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  const pathname = url.pathname;

  if (isCraftHtmlPath(pathname)) {
    const normalizedPath = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
    const cacheKey = new URL(normalizedPath, self.location.origin).href;
    event.respondWith(handleStaleWhileRevalidate(req, cacheKey));
    return;
  }

  if (isCraftStaticAssetPath(pathname)) {
    const cacheKey = new URL(pathname, self.location.origin).href;
    event.respondWith(handleCacheFirst(req, cacheKey));
  }
});

// Hintergrund-Vorladen (Preload) von Craft-Bundles + Bereinigung alter Hash-Dateien
async function precacheCraftAssets(urls, appPrefixes) {
  if (!Array.isArray(urls) || urls.length === 0) return;

  const cache = await caches.open(CRAFT_CACHE_NAME);
  const normalizedTargetSet = new Set();
  const pendingUrls = [];

  for (const raw of urls) {
    if (typeof raw !== 'string' || !raw.startsWith('/')) continue;
    const fullUrl = new URL(raw, self.location.origin).href;
    normalizedTargetSet.add(fullUrl);
    const existing = await cache.match(fullUrl);
    if (!existing) {
      pendingUrls.push(fullUrl);
    }
  }

  // Sanfte Parallelitaet (max. 3 gleichzeitig), damit Cloud & Chat fluessig bleiben
  const CONCURRENCY = 3;
  let cursor = 0;
  async function worker() {
    while (cursor < pendingUrls.length) {
      const target = pendingUrls[cursor++];
      try {
        const res = await fetch(target, { credentials: 'same-origin', cache: 'no-cache' });
        if (res && res.ok && res.status === 200) {
          await cache.put(target, res.clone());
        }
      } catch {
        // Einzelne fehlgeschlagene Vorlade-Datei leise ueberspringen
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pendingUrls.length) }, () => worker()));

  // Veraltete Dateien (z. B. alte .wasm-Hashes nach einem Craft-Update) automatisch bereinigen
  if (Array.isArray(appPrefixes) && appPrefixes.length > 0) {
    try {
      const existingRequests = await cache.keys();
      for (const req of existingRequests) {
        const u = new URL(req.url);
        const belongsToManagedApp = appPrefixes.some(
          (prefix) => typeof prefix === 'string' && u.pathname.startsWith(prefix)
        );
        if (belongsToManagedApp && !normalizedTargetSet.has(u.href)) {
          await cache.delete(req);
        }
      }
    } catch {
      // Bereinigung optional
    }
  }
}

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'HR_PRECACHE_CRAFT_ASSETS') {
    event.waitUntil(precacheCraftAssets(msg.urls || [], msg.appPrefixes || []));
  }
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
