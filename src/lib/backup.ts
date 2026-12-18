import path from 'path';
import fsp from 'fs/promises';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import {
  AVATARS_DIR,
  BACKUPS_DIR,
  ensureStorageDirs,
  FILES_DIR,
  MAIL_BLOBS_DIR,
  sanitizeStorageKey,
} from '@/lib/storage';
import {
  parseZipBuffer,
  readSingleEntryFromZipFile,
  writeZipToFile,
  ZipInputEntry,
} from '@/lib/zip';
import { CloudBackupItem, CloudBackupManifest } from '@/types';

/** Alle 28 MongoDB-Collections der HR Modular Cloud */
export const BACKUP_COLLECTION_NAMES = [
  'users',
  'nodes',
  'shares',
  'chat_channels',
  'chat_messages',
  'plugin_states',
  'calendar_events',
  'task_boards',
  'task_cards',
  'activity_logs',
  'system_settings',
  'shifts',
  'shift_events',
  'shift_categories',
  'mail_messages',
  'mail_accounts',
  'mail_blobs',
  'mail_identities',
  'mail_signatures',
  'finance_accounts',
  'finance_cost_centers',
  'finance_entries',
  'pony_horses',
  'pony_assignments',
  'user_absences',
  'user_notifications',
  'chat_read_states',
  'push_subscriptions',
] as const;

const STORAGE_SUBDIRS: Array<{ zipPrefix: string; diskDir: string }> = [
  { zipPrefix: 'storage/files', diskDir: FILES_DIR },
  { zipPrefix: 'storage/avatars', diskDir: AVATARS_DIR },
  { zipPrefix: 'storage/mail-blobs', diskDir: MAIL_BLOBS_DIR },
];

export function isValidBackupFilename(name: string): boolean {
  return /^[a-zA-Z0-9._-]+\.zip$/.test(name) && !name.includes('..');
}

export function getBackupDiskPath(filename: string): string {
  if (!isValidBackupFilename(filename)) {
    throw new Error('Ungueltiger Backup-Dateiname');
  }
  return path.join(BACKUPS_DIR, path.basename(filename));
}

function formatStampForFilename(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

export async function getDatabaseOverviewStats(): Promise<{
  collectionCounts: Record<string, number>;
  totalDocuments: number;
  storageFileCount: number;
  storageBytes: number;
}> {
  await ensureStorageDirs();
  const db = await getDb();
  const collectionCounts: Record<string, number> = {};
  let totalDocuments = 0;

  await Promise.all(
    BACKUP_COLLECTION_NAMES.map(async (colName) => {
      const count = await db.collection(colName).countDocuments();
      collectionCounts[colName] = count;
      totalDocuments += count;
    })
  );

  let storageFileCount = 0;
  let storageBytes = 0;
  for (const sub of STORAGE_SUBDIRS) {
    try {
      const files = await fsp.readdir(sub.diskDir);
      for (const fn of files) {
        const fp = path.join(sub.diskDir, fn);
        const st = await fsp.stat(fp);
        if (st.isFile()) {
          storageFileCount += 1;
          storageBytes += st.size;
        }
      }
    } catch {
      // Verzeichnis leer oder noch nicht vorhanden
    }
  }

  return { collectionCounts, totalDocuments, storageFileCount, storageBytes };
}

export async function createCloudBackup(options: {
  createdBy: string;
  reason: 'manual' | 'scheduled' | 'pre_restore';
  includeStorage: boolean;
  note?: string;
  maxKeep?: number;
}): Promise<CloudBackupItem> {
  await ensureStorageDirs();
  const db = await getDb();
  const now = new Date();
  const createdAt = now.toISOString();

  const entries: ZipInputEntry[] = [];
  const collectionsSummary: Record<string, number> = {};
  let totalDocuments = 0;
  const sha = crypto.createHash('sha256');

  for (const colName of BACKUP_COLLECTION_NAMES) {
    const docs = await db.collection(colName).find({}).toArray();
    const jsonBuf = Buffer.from(JSON.stringify(docs), 'utf-8');
    collectionsSummary[colName] = docs.length;
    totalDocuments += docs.length;
    sha.update(colName);
    sha.update(jsonBuf);

    entries.push({
      name: `db/${colName}.json`,
      data: jsonBuf,
      mtime: now,
    });
  }

  let storageFileCount = 0;
  let storageBytes = 0;
  if (options.includeStorage) {
    for (const sub of STORAGE_SUBDIRS) {
      try {
        const files = await fsp.readdir(sub.diskDir);
        for (const fn of files) {
          const safeKey = sanitizeStorageKey(fn);
          const full = path.join(sub.diskDir, safeKey);
          const st = await fsp.stat(full);
          if (!st.isFile()) continue;
          storageFileCount += 1;
          storageBytes += st.size;
          entries.push({
            name: `${sub.zipPrefix}/${safeKey}`,
            filePath: full,
            store: /\.(png|jpe?g|webp|gif|pdf|zip|docx|xlsx|pptx|mp4|mp3)$/i.test(safeKey),
            mtime: st.mtime,
          });
        }
      } catch {
        // Unterordner ueberspringen falls leer
      }
    }
  }

  const manifest: CloudBackupManifest = {
    formatVersion: 1,
    appName: 'HR Modular Cloud Systems',
    appVersion: '1.30.0',
    createdAt,
    createdBy: options.createdBy,
    reason: options.reason,
    note: options.note?.trim() || undefined,
    includeStorage: options.includeStorage,
    collections: collectionsSummary,
    totalDocuments,
    storageFileCount,
    storageBytes,
    dbSha256: sha.digest('hex'),
  };

  entries.unshift({
    name: 'manifest.json',
    data: JSON.stringify(manifest, null, 2),
    mtime: now,
  });

  const prefix =
    options.reason === 'pre_restore'
      ? 'pre-restore'
      : options.reason === 'scheduled'
      ? 'hr-cloud-auto'
      : options.includeStorage
      ? 'hr-cloud-vollbackup'
      : 'hr-cloud-db-backup';

  const filename = `${prefix}_${formatStampForFilename(now)}.zip`;
  const targetPath = getBackupDiskPath(filename);

  const written = await writeZipToFile(targetPath, entries);

  if (options.reason === 'scheduled') {
    await pruneOldBackups('hr-cloud-auto_', options.maxKeep ?? 14);
  }

  return {
    filename,
    sizeBytes: written.bytes,
    createdAt,
    manifest,
  };
}

export async function pruneOldBackups(prefix: string, keepCount: number): Promise<number> {
  if (keepCount < 1) return 0;
  try {
    const names = (await fsp.readdir(BACKUPS_DIR))
      .filter((f) => f.startsWith(prefix) && f.endsWith('.zip'))
      .sort()
      .reverse();
    let deleted = 0;
    for (const oldName of names.slice(keepCount)) {
      try {
        await fsp.unlink(path.join(BACKUPS_DIR, oldName));
        deleted += 1;
      } catch {
        // ignorieren
      }
    }
    return deleted;
  } catch {
    return 0;
  }
}

export async function listCloudBackups(): Promise<{
  backups: CloudBackupItem[];
  totalBackupBytes: number;
  latestBackupAt: string | null;
  hoursSinceLastBackup: number | null;
  healthStatus: 'ok' | 'warning' | 'critical';
  backupDir: string;
}> {
  await ensureStorageDirs();
  const names = (await fsp.readdir(BACKUPS_DIR)).filter((f) => isValidBackupFilename(f));

  const items: CloudBackupItem[] = [];
  let totalBackupBytes = 0;

  for (const filename of names) {
    const full = path.join(BACKUPS_DIR, filename);
    try {
      const st = await fsp.stat(full);
      if (!st.isFile()) continue;
      totalBackupBytes += st.size;

      let manifest: CloudBackupManifest | null = null;
      try {
        const mBuf = await readSingleEntryFromZipFile(full, 'manifest.json');
        if (mBuf) {
          manifest = JSON.parse(mBuf.toString('utf-8')) as CloudBackupManifest;
        }
      } catch {
        manifest = null;
      }

      items.push({
        filename,
        sizeBytes: st.size,
        createdAt: manifest?.createdAt || st.mtime.toISOString(),
        manifest,
      });
    } catch {
      // Datei ueberspringen
    }
  }

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const latestBackupAt = items[0]?.createdAt || null;
  const hoursSinceLastBackup = latestBackupAt
    ? Math.max(0, Math.round(((Date.now() - new Date(latestBackupAt).getTime()) / 3_600_000) * 10) / 10)
    : null;

  let healthStatus: 'ok' | 'warning' | 'critical' = 'critical';
  if (hoursSinceLastBackup !== null) {
    if (hoursSinceLastBackup <= 48) healthStatus = 'ok';
    else if (hoursSinceLastBackup <= 168) healthStatus = 'warning';
    else healthStatus = 'critical';
  }

  return {
    backups: items,
    totalBackupBytes,
    latestBackupAt,
    hoursSinceLastBackup,
    healthStatus,
    backupDir: BACKUPS_DIR,
  };
}

export async function restoreCloudBackupFromBuffer(options: {
  zipBuffer: Buffer;
  actorName: string;
  restoreStorage: boolean;
}): Promise<{
  restoredCollections: number;
  restoredDocuments: number;
  restoredFiles: number;
  safetyBackupFilename: string;
  manifest: CloudBackupManifest;
}> {
  await ensureStorageDirs();

  const entries = parseZipBuffer(options.zipBuffer);
  const manifestEntry = entries.get('manifest.json');
  if (!manifestEntry) {
    throw new Error('Ungueltiges Backup-Archiv: manifest.json fehlt.');
  }

  let manifest: CloudBackupManifest;
  try {
    manifest = JSON.parse(manifestEntry.data.toString('utf-8')) as CloudBackupManifest;
  } catch {
    throw new Error('manifest.json im Backup-Archiv ist beschaedigt.');
  }

  if (manifest.formatVersion !== 1 || !manifest.collections) {
    throw new Error('Nicht unterstuetztes Backup-Format.');
  }

  const parsedCollections = new Map<string, Record<string, unknown>[]>();
  const sha = crypto.createHash('sha256');

  for (const colName of BACKUP_COLLECTION_NAMES) {
    const colEntry = entries.get(`db/${colName}.json`);
    if (colEntry) {
      sha.update(colName);
      sha.update(colEntry.data);
      const parsed = JSON.parse(colEntry.data.toString('utf-8'));
      if (!Array.isArray(parsed)) {
        throw new Error(`Collection db/${colName}.json hat kein gueltiges Array-Format.`);
      }
      parsedCollections.set(colName, parsed as Record<string, unknown>[]);
    }
  }

  if (manifest.dbSha256 && parsedCollections.size === BACKUP_COLLECTION_NAMES.length) {
    const computedHash = sha.digest('hex');
    if (computedHash !== manifest.dbSha256) {
      throw new Error('Integritaetspruefung fehlgeschlagen (SHA-256 stimmt nicht ueberein).');
    }
  }

  const usersArr = parsedCollections.get('users') || [];
  if (usersArr.length === 0) {
    throw new Error('Backup enthaelt keine Benutzerkonten — Wiederherstellung sicherheitshalber abgebrochen.');
  }

  const safetyBackup = await createCloudBackup({
    createdBy: options.actorName,
    reason: 'pre_restore',
    includeStorage: options.restoreStorage && manifest.includeStorage,
    note: `Automatische Sicherung vor Wiederherstellung von Stand ${manifest.createdAt}`,
  });

  const db = await getDb();
  let restoredCollections = 0;
  let restoredDocuments = 0;

  for (const [colName, docs] of parsedCollections.entries()) {
    const col = db.collection(colName);
    await col.deleteMany({});
    if (docs.length > 0) {
      const CHUNK = 500;
      for (let i = 0; i < docs.length; i += CHUNK) {
        await col.insertMany(docs.slice(i, i + CHUNK) as never[]);
      }
    }
    restoredCollections += 1;
    restoredDocuments += docs.length;
  }

  let restoredFiles = 0;
  if (options.restoreStorage && manifest.includeStorage) {
    for (const [entryName, entry] of entries.entries()) {
      if (entry.isDirectory) continue;
      for (const sub of STORAGE_SUBDIRS) {
        const prefix = `${sub.zipPrefix}/`;
        if (entryName.startsWith(prefix)) {
          const fileName = sanitizeStorageKey(entryName.slice(prefix.length));
          await fsp.writeFile(path.join(sub.diskDir, fileName), entry.data);
          restoredFiles += 1;
          break;
        }
      }
    }
  }

  return {
    restoredCollections,
    restoredDocuments,
    restoredFiles,
    safetyBackupFilename: safetyBackup.filename,
    manifest,
  };
}
