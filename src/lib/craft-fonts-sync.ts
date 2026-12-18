export interface CloudFontInfo {
  name: string;
  size: number;
  source: 'public' | 'cloud';
  url: string;
}

export interface FontSyncResult {
  total: number;
  added: number;
  fonts: CloudFontInfo[];
}

let inFlightFontSync: Promise<FontSyncResult> | null = null;

function openWordCraftFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open('wordcraft', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('fonts')) {
        db.createObjectStore('fonts');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB nicht verfuegbar'));
  });
}

function idbGetAllKeys(store: IDBObjectStore): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const req = store.getAllKeys();
    req.onsuccess = () => resolve((req.result || []).map(String));
    req.onerror = () => reject(req.error);
  });
}

function idbPutBatch(
  db: IDBDatabase,
  entries: Array<{ name: string; bytes: Uint8Array }>
): Promise<number> {
  if (entries.length === 0) return Promise.resolve(0);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite');
    const store = tx.objectStore('fonts');
    for (const entry of entries) {
      store.put(entry.bytes, entry.name);
    }
    tx.oncomplete = () => resolve(entries.length);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB Schreibfehler'));
  });
}

function idbDelete(store: IDBObjectStore, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function runCloudFontsSync(): Promise<FontSyncResult> {
  const res = await fetch('/api/fonts', { cache: 'no-store' });
  if (!res.ok) return { total: 0, added: 0, fonts: [] };
  const json = await res.json();
  const fonts: CloudFontInfo[] = json.fonts || [];
  if (fonts.length === 0 || typeof window === 'undefined' || !('indexedDB' in window)) {
    return { total: fonts.length, added: 0, fonts };
  }

  const db = await openWordCraftFontDb();
  try {
    const readTx = db.transaction('fonts', 'readonly');
    const existingKeys = new Set(await idbGetAllKeys(readTx.objectStore('fonts')));
    const missing = fonts.filter((f) => !existingKeys.has(f.name));

    if (missing.length === 0) {
      return { total: fonts.length, added: 0, fonts };
    }

    // Fehlende Schriftarten parallel (max. 4 gleichzeitig) laden und gebuendelt speichern
    const CONCURRENCY = 4;
    let cursor = 0;
    const downloaded: Array<{ name: string; bytes: Uint8Array }> = [];

    const worker = async () => {
      while (cursor < missing.length) {
        const font = missing[cursor++];
        try {
          const fRes = await fetch(font.url, { cache: 'force-cache' });
          if (!fRes.ok) continue;
          const bytes = new Uint8Array(await fRes.arrayBuffer());
          downloaded.push({ name: font.name, bytes });
        } catch {
          // Einzelne Schriftart ueberspringen
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, missing.length) }, () => worker())
    );

    const added = await idbPutBatch(db, downloaded);
    return { total: fonts.length, added, fonts };
  } finally {
    db.close();
  }
}

/**
 * Synchronisiert alle Cloud-Schriftarten (/api/fonts) parallel vor dem Start von WordCraft
 * direkt in WordCrafts Same-Origin-IndexedDB ("wordcraft" -> ObjectStore "fonts").
 * Mehrfach-Aufrufe (z. B. Hintergrund-Preloader + Editor) teilen sich dasselbe Promise.
 */
export async function syncCloudFontsToWordCraftIdb(): Promise<FontSyncResult> {
  if (!inFlightFontSync) {
    inFlightFontSync = runCloudFontsSync().finally(() => {
      inFlightFontSync = null;
    });
  }
  return inFlightFontSync;
}

export async function removeFontFromWordCraftIdb(name: string): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openWordCraftFontDb();
  try {
    const tx = db.transaction('fonts', 'readwrite');
    await idbDelete(tx.objectStore('fonts'), name);
  } finally {
    db.close();
  }
}
