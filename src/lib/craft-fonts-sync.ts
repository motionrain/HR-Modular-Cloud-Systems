export interface CloudFontInfo {
  name: string;
  size: number;
  source: 'public' | 'cloud';
  url: string;
}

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

function idbPut(store: IDBObjectStore, value: Uint8Array, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbDelete(store: IDBObjectStore, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Synchronisiert alle Cloud-Schriftarten (/api/fonts) vor dem Start von WordCraft
 * direkt in WordCrafts Same-Origin-IndexedDB ("wordcraft" -> ObjectStore "fonts").
 * WordCraft laedt sie beim Hochfahren automatisch fuer den gesamten Browser!
 */
export async function syncCloudFontsToWordCraftIdb(): Promise<{
  total: number;
  added: number;
  fonts: CloudFontInfo[];
}> {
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

    let added = 0;
    for (const font of fonts) {
      if (existingKeys.has(font.name)) continue;
      const fRes = await fetch(font.url, { cache: 'force-cache' });
      if (!fRes.ok) continue;
      const bytes = new Uint8Array(await fRes.arrayBuffer());
      const writeTx = db.transaction('fonts', 'readwrite');
      await idbPut(writeTx.objectStore('fonts'), bytes, font.name);
      added += 1;
    }
    return { total: fonts.length, added, fonts };
  } finally {
    db.close();
  }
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
