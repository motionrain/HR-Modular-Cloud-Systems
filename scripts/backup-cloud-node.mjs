#!/usr/bin/env node
/**
 * HR Modular Cloud Systems - Automatisches Hybrid-Backup (Node.js CLI)
 * Erstellt ein konsistentes Vollbackup (alle 24 MongoDB-Collections + storage/)
 * im identischen Format wie das Admin-Center (1-Klick-Restore kompatibel!).
 *
 * Verwendung:
 *   node scripts/backup-cloud-node.mjs
 *   node scripts/backup-cloud-node.mjs --keep=14 --copy-to="D:\Backups\HR-Cloud"
 *   node scripts/backup-cloud-node.mjs --db-only
 */
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { MongoClient } from 'mongodb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(PROJECT_ROOT, '.env.local'));
loadEnvFile(path.join(PROJECT_ROOT, '.env'));

const args = process.argv.slice(2);
const dbOnly = args.includes('--db-only');
const keepArg = args.find((a) => a.startsWith('--keep='));
const copyArg = args.find((a) => a.startsWith('--copy-to='));
const keepCount = Math.max(1, parseInt(keepArg ? keepArg.split('=')[1] : process.env.BACKUP_KEEP || '14', 10) || 14);
const copyTarget = (copyArg ? copyArg.slice('--copy-to='.length) : process.env.BACKUP_COPY_DIR || '').trim();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hr_modular_cloud';
const BASE_STORAGE = path.resolve(PROJECT_ROOT, process.env.STORAGE_DIR || './storage');
const BACKUPS_DIR = process.env.BACKUP_DIR
  ? path.resolve(PROJECT_ROOT, process.env.BACKUP_DIR)
  : path.join(BASE_STORAGE, 'backups');

const COLLECTIONS = [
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
];

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dateToDos(d) {
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | (Math.floor(d.getSeconds() / 2) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

async function writeZip(outputPath, entries) {
  const fh = await fsp.open(outputPath, 'w');
  const central = [];
  let offset = 0;
  try {
    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.name, 'utf-8');
      const rawData = entry.filePath
        ? await fsp.readFile(entry.filePath)
        : typeof entry.data === 'string'
        ? Buffer.from(entry.data, 'utf-8')
        : entry.data || Buffer.alloc(0);
      const mtime = entry.mtime || new Date();
      const useStore = Boolean(entry.store) || rawData.length === 0;
      const payload = useStore ? rawData : zlib.deflateRawSync(rawData, { level: 6 });
      const method = useStore ? 0 : 8;
      const crc = crc32(rawData);
      const { dosTime, dosDate } = dateToDos(mtime);

      const lh = Buffer.alloc(30 + nameBuf.length);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(0x0800, 6);
      lh.writeUInt16LE(method, 8);
      lh.writeUInt16LE(dosTime, 10);
      lh.writeUInt16LE(dosDate, 12);
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(payload.length >>> 0, 18);
      lh.writeUInt32LE(rawData.length >>> 0, 22);
      lh.writeUInt16LE(nameBuf.length, 26);
      lh.writeUInt16LE(0, 28);
      nameBuf.copy(lh, 30);

      const ch = Buffer.alloc(46 + nameBuf.length);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(0x0800, 8);
      ch.writeUInt16LE(method, 10);
      ch.writeUInt16LE(dosTime, 12);
      ch.writeUInt16LE(dosDate, 14);
      ch.writeUInt32LE(crc, 16);
      ch.writeUInt32LE(payload.length >>> 0, 20);
      ch.writeUInt32LE(rawData.length >>> 0, 24);
      ch.writeUInt16LE(nameBuf.length, 28);
      ch.writeUInt32LE(offset >>> 0, 42);
      nameBuf.copy(ch, 46);

      await fh.write(lh);
      if (payload.length > 0) await fh.write(payload);
      central.push(ch);
      offset += lh.length + payload.length;
    }

    const cdOffset = offset;
    let cdSize = 0;
    for (const ch of central) {
      await fh.write(ch);
      cdSize += ch.length;
    }

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(central.length & 0xffff, 8);
    eocd.writeUInt16LE(central.length & 0xffff, 10);
    eocd.writeUInt32LE(cdSize >>> 0, 12);
    eocd.writeUInt32LE(cdOffset >>> 0, 16);
    await fh.write(eocd);
    return offset + cdSize + eocd.length;
  } finally {
    await fh.close();
  }
}

async function pruneDir(dirPath, prefix, keep) {
  const names = (await fsp.readdir(dirPath))
    .filter((f) => f.startsWith(prefix) && f.endsWith('.zip'))
    .sort()
    .reverse();
  let removed = 0;
  for (const old of names.slice(keep)) {
    try {
      await fsp.unlink(path.join(dirPath, old));
      removed += 1;
    } catch {
      // ignore
    }
  }
  return removed;
}

async function main() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}`;

  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  await client.connect();

  try {
    const db = client.db();
    const entries = [];
    const colSummary = {};
    let totalDocs = 0;
    const sha = crypto.createHash('sha256');

    for (const colName of COLLECTIONS) {
      const docs = await db.collection(colName).find({}).toArray();
      const buf = Buffer.from(JSON.stringify(docs), 'utf-8');
      colSummary[colName] = docs.length;
      totalDocs += docs.length;
      sha.update(colName);
      sha.update(buf);
      entries.push({ name: `db/${colName}.json`, data: buf, mtime: now });
    }

    let storageFileCount = 0;
    let storageBytes = 0;
    if (!dbOnly) {
      const subdirs = [
        { prefix: 'storage/files', dir: path.join(BASE_STORAGE, 'files') },
        { prefix: 'storage/avatars', dir: path.join(BASE_STORAGE, 'avatars') },
        { prefix: 'storage/mail-blobs', dir: path.join(BASE_STORAGE, 'mail-blobs') },
      ];
      for (const sub of subdirs) {
        if (!fs.existsSync(sub.dir)) continue;
        const files = await fsp.readdir(sub.dir);
        for (const fn of files) {
          const full = path.join(sub.dir, fn);
          const st = await fsp.stat(full);
          if (!st.isFile()) continue;
          storageFileCount += 1;
          storageBytes += st.size;
          entries.push({
            name: `${sub.prefix}/${fn}`,
            filePath: full,
            store: /\.(png|jpe?g|webp|gif|pdf|zip|docx|xlsx|pptx|mp4|mp3)$/i.test(fn),
            mtime: st.mtime,
          });
        }
      }
    }

    const manifest = {
      formatVersion: 1,
      appName: 'HR Modular Cloud Systems',
      appVersion: '1.30.0',
      createdAt: now.toISOString(),
      createdBy: 'Automatik-Backup (CLI)',
      reason: 'scheduled',
      note: copyTarget ? `Auto-Backup + Kopie nach ${copyTarget}` : 'Geplantes Automatik-Backup',
      includeStorage: !dbOnly,
      collections: colSummary,
      totalDocuments: totalDocs,
      storageFileCount,
      storageBytes,
      dbSha256: sha.digest('hex'),
    };

    entries.unshift({
      name: 'manifest.json',
      data: JSON.stringify(manifest, null, 2),
      mtime: now,
    });

    const filename = `hr-cloud-auto_${stamp}.zip`;
    const outPath = path.join(BACKUPS_DIR, filename);
    const bytes = await writeZip(outPath, entries);
    const prunedLocal = await pruneDir(BACKUPS_DIR, 'hr-cloud-auto_', keepCount);

    console.log(`[OK] Backup erstellt: ${outPath}`);
    console.log(`     Inhalt: ${totalDocs} DB-Dokumente (24 Collections), ${storageFileCount} Dateien (${(bytes / (1024 * 1024)).toFixed(2)} MB)`);
    if (prunedLocal > 0) console.log(`     Rotation: ${prunedLocal} aeltere lokale Backups entfernt (behalte ${keepCount}).`);

    if (copyTarget) {
      await fsp.mkdir(copyTarget, { recursive: true });
      const extPath = path.join(copyTarget, filename);
      await fsp.copyFile(outPath, extPath);
      const prunedExt = await pruneDir(copyTarget, 'hr-cloud-auto_', keepCount);
      console.log(`[OK] Externe Kopie gespeichert: ${extPath}${prunedExt > 0 ? ` (${prunedExt} alte entfernt)` : ''}`);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('[FEHLER] Backup fehlgeschlagen:', err?.message || err);
  process.exit(1);
});
