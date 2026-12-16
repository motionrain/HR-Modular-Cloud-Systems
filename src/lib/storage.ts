import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { getCollections } from '@/lib/db';
import { GLOBAL_FOLDER_OWNER_ID } from '@/lib/global-folder';
import { ADMIN_VAULT_OWNER_ID } from '@/lib/admin-vault';

export const BASE_STORAGE = path.resolve(process.cwd(), process.env.STORAGE_DIR || './storage');
export const FILES_DIR = path.join(BASE_STORAGE, 'files');
export const AVATARS_DIR = path.join(BASE_STORAGE, 'avatars');
export const MAIL_BLOBS_DIR = path.join(BASE_STORAGE, 'mail-blobs');
export const BACKUPS_DIR = process.env.BACKUP_DIR
  ? path.resolve(process.cwd(), process.env.BACKUP_DIR)
  : path.join(BASE_STORAGE, 'backups');

export async function ensureStorageDirs() {
  await fs.mkdir(FILES_DIR, { recursive: true });
  await fs.mkdir(AVATARS_DIR, { recursive: true });
  await fs.mkdir(MAIL_BLOBS_DIR, { recursive: true });
  await fs.mkdir(BACKUPS_DIR, { recursive: true });
}

export function sanitizeStorageKey(key: string): string {
  const cleaned = path.basename(key);
  if (!cleaned || cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    throw new Error('Ungueltiger Dateischluessel');
  }
  return cleaned;
}

export function getFileDiskPath(storageKey: string): string {
  return path.join(FILES_DIR, sanitizeStorageKey(storageKey));
}

export function getAvatarDiskPath(filename: string): string {
  return path.join(AVATARS_DIR, sanitizeStorageKey(filename));
}

export function getMailBlobDiskPath(storageKey: string): string {
  return path.join(MAIL_BLOBS_DIR, sanitizeStorageKey(storageKey));
}

export async function saveMailBlobBuffer(buffer: Buffer): Promise<string> {
  await ensureStorageDirs();
  const storageKey = `${crypto.randomUUID()}.blob`;
  await fs.writeFile(getMailBlobDiskPath(storageKey), buffer);
  return storageKey;
}

export async function readMailBlobBuffer(storageKey: string): Promise<Buffer> {
  return fs.readFile(getMailBlobDiskPath(storageKey));
}

export async function saveFileBuffer(buffer: Buffer): Promise<string> {
  await ensureStorageDirs();
  const storageKey = `${crypto.randomUUID()}.bin`;
  await fs.writeFile(getFileDiskPath(storageKey), buffer);
  return storageKey;
}

export async function deleteFileFromDisk(storageKey?: string) {
  if (!storageKey) return;
  try {
    await fs.unlink(getFileDiskPath(storageKey));
  } catch {
    // Bereits geloescht
  }
}

export function gbToBytes(gb: number): number {
  if (gb < 0) return -1;
  return Math.round(gb * 1024 * 1024 * 1024);
}

export function formatBytes(bytes: number): string {
  if (bytes < 0) return 'Unbegrenzt';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export async function recalculateUserUsage(userId: string): Promise<number> {
  if (userId === GLOBAL_FOLDER_OWNER_ID || userId === ADMIN_VAULT_OWNER_ID) return 0;
  const { nodes, users } = await getCollections();
  const agg = await nodes
    .aggregate<{ total: number }>([
      { $match: { ownerId: userId, type: 'file' } },
      { $group: { _id: null, total: { $sum: '$size' } } },
    ])
    .toArray();
  const usedBytes = agg[0]?.total || 0;
  await users.updateOne({ _id: userId }, { $set: { usedBytes, updatedAt: new Date().toISOString() } });
  return usedBytes;
}

export async function checkQuotaAllowed(
  userId: string,
  additionalBytes: number
): Promise<{ allowed: boolean; usedBytes: number; quotaBytes: number }> {
  if (userId === GLOBAL_FOLDER_OWNER_ID || userId === ADMIN_VAULT_OWNER_ID) {
    return { allowed: true, usedBytes: 0, quotaBytes: -1 };
  }
  const { users } = await getCollections();
  const user = await users.findOne({ _id: userId });
  if (!user) return { allowed: false, usedBytes: 0, quotaBytes: 0 };
  const usedBytes = await recalculateUserUsage(userId);
  if (user.quotaBytes < 0) {
    return { allowed: true, usedBytes, quotaBytes: -1 };
  }
  return {
    allowed: usedBytes + additionalBytes <= user.quotaBytes,
    usedBytes,
    quotaBytes: user.quotaBytes,
  };
}
