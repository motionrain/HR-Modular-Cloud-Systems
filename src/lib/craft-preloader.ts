'use client';

import { syncCloudFontsToWordCraftIdb } from '@/lib/craft-fonts-sync';

const CRAFT_CACHE_NAME = 'hr-cloud-craft-cache-v1';
const SESSION_KEY = 'hr_craft_preloaded_v53';

interface NetworkInfoLike {
  saveData?: boolean;
  effectiveType?: string;
  type?: string;
}

function shouldAllowHeavyWasmPreload(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

  const conn = (navigator as Navigator & { connection?: NetworkInfoLike }).connection;
  if (conn) {
    if (conn.saveData) return false;
    const eff = (conn.effectiveType || '').toLowerCase();
    if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return false;
    // Auf schmalen Smartphones im reinen Mobilfunknetz kein grosses WASM-Vorladen im Hintergrund
    if (conn.type === 'cellular' && window.innerWidth < 768) return false;
  }

  return true;
}

async function fallbackCachePut(urls: string[]): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window) || !window.isSecureContext) return;
  try {
    const cache = await window.caches.open(CRAFT_CACHE_NAME);
    const pending: string[] = [];
    for (const raw of urls) {
      if (!raw.startsWith('/')) continue;
      const fullUrl = new URL(raw, window.location.origin).href;
      const hit = await cache.match(fullUrl);
      if (!hit) pending.push(fullUrl);
    }
    const CONCURRENCY = 3;
    let idx = 0;
    const worker = async () => {
      while (idx < pending.length) {
        const target = pending[idx++];
        try {
          const res = await fetch(target, { credentials: 'same-origin' });
          if (res.ok && res.status === 200) {
            await cache.put(target, res.clone());
          }
        } catch {
          // still ignorieren
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, () => worker()));
  } catch {
    // Cache Storage nicht verfuegbar
  }
}

let startedInMemory = false;

/**
 * Laedt WordCraft, GridCraft, DeckCraft (WASM + JS) sowie Cloud-Schriften still im Leerlauf vor,
 * damit Dokumente beim Oeffnen direkt aus dem lokalen Browser-Cache starten.
 */
export function scheduleCraftBackgroundPreload(canUseOffice: boolean): () => void {
  if (!canUseOffice || typeof window === 'undefined') return () => {};
  if (startedInMemory) return () => {};

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
      startedInMemory = true;
      return () => {};
    }
  } catch {
    // sessionStorage optional
  }

  let cancelled = false;
  let idleHandle: number | null = null;

  const runPreload = async () => {
    if (cancelled || startedInMemory) return;
    if (document.visibilityState === 'hidden') return;
    if (!shouldAllowHeavyWasmPreload()) return;

    startedInMemory = true;
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignorieren
    }

    try {
      // 1. Schriftarten still in WordCraft-IndexedDB vorab synchronisieren
      const fontPromise = syncCloudFontsToWordCraftIdb().catch(() => null);

      // 2. Liste der aktiven Craft-Bundles vom Server abrufen
      const res = await fetch('/api/craft/preload-manifest', { cache: 'default' });
      if (!res.ok || cancelled) {
        await fontPromise;
        return;
      }
      const json = (await res.json()) as {
        enabled?: boolean;
        urls?: string[];
        appPrefixes?: string[];
      };
      const urls = Array.isArray(json.urls) ? json.urls : [];
      const appPrefixes = Array.isArray(json.appPrefixes) ? json.appPrefixes : [];

      if (json.enabled && urls.length > 0 && !cancelled) {
        let dispatchedToSw = false;
        if ('serviceWorker' in navigator && window.isSecureContext) {
          try {
            const reg =
              (await navigator.serviceWorker.getRegistration('/')) ||
              (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
            const targetSw = navigator.serviceWorker.controller || reg.active || reg.waiting;
            if (targetSw) {
              targetSw.postMessage({
                type: 'HR_PRECACHE_CRAFT_ASSETS',
                urls,
                appPrefixes,
              });
              dispatchedToSw = true;
            }
          } catch {
            // Fallback auf direkten Cache-Write
          }
        }
        if (!dispatchedToSw) {
          await fallbackCachePut(urls);
        }
      }

      await fontPromise;
    } catch {
      // Hintergrund-Vorladen darf niemals sichtbare Fehler werfen
    }
  };

  // Erst 3,5 Sekunden warten, damit Login, Pony-Plan & Chat volle Prioritaet haben
  const timer = window.setTimeout(() => {
    if (cancelled) return;
    const winIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof winIdle.requestIdleCallback === 'function') {
      idleHandle = winIdle.requestIdleCallback(() => void runPreload(), { timeout: 6000 });
    } else {
      void runPreload();
    }
  }, 3500);

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    if (idleHandle !== null) {
      const winIdle = window as Window & { cancelIdleCallback?: (id: number) => void };
      winIdle.cancelIdleCallback?.(idleHandle);
    }
  };
}
