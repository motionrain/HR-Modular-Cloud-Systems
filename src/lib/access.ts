import fs from 'fs';
import { createZipBuffer, ZipInputEntry } from '@/lib/zip';
import { getCollections } from '@/lib/db';
import { deleteFileFromDisk, getFileDiskPath, recalculateUserUsage } from '@/lib/storage';
import { CloudNode, SharePermission } from '@/types';
import { getGlobalFolderSettings, isGlobalNode } from '@/lib/global-folder';
import { isAdminVaultNode } from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';

export type EffectivePermission = 'owner' | SharePermission | null;

const PERMISSION_RANK: Record<Exclude<EffectivePermission, null>, number> = {
  view: 1,
  download: 2,
  edit: 3,
  owner: 4,
};

export function hasAtLeastPermission(
  current: EffectivePermission,
  required: Exclude<EffectivePermission, null>
): boolean {
  if (!current) return false;
  return PERMISSION_RANK[current] >= PERMISSION_RANK[required];
}

export async function getNodeAccess(
  userId: string,
  userRole: string,
  nodeId: string
): Promise<{ node: CloudNode | null; permission: EffectivePermission }> {
  const { nodes, shares, users } = await getCollections();
  const node = await nodes.findOne({ _id: nodeId });
  if (!node) return { node: null, permission: null };

  // Harter Admin-Tresor: STRIKT nur fuer role === 'admin' (Manager, Verwaltung & User = kein Zugriff)
  if (isAdminVaultNode(node)) {
    if (userRole !== 'admin') {
      return { node: null, permission: null };
    }
    return { node, permission: 'owner' };
  }

  // Globaler Ordner: Sichtbar fuer alle Benutzer (sobald aktiviert);
  // Schreibrechte fuer Admin, Manager, Verwaltung oder explizit freigeschaltete Benutzer!
  if (isGlobalNode(node)) {
    const cfg = await getGlobalFolderSettings();
    if (!cfg.enabled && userRole !== 'admin') {
      return { node, permission: null };
    }
    if (userRole === 'admin') {
      return { node, permission: 'owner' };
    }
    if (canWriteGlobalFolder(userRole)) {
      return { node, permission: 'edit' };
    }
    const dbUser = await users.findOne({ _id: userId });
    if (dbUser && canWriteGlobalFolder(dbUser.role, dbUser.permissions)) {
      return { node, permission: 'edit' };
    }
    return { node, permission: 'download' };
  }

  if (node.ownerId === userId || userRole === 'admin') {
    return { node, permission: 'owner' };
  }

  const candidateIds = [node._id, ...(node.ancestors || [])];
  const matchingShares = await shares
    .find({
      type: 'internal',
      targetUserId: userId,
      nodeId: { $in: candidateIds },
    })
    .toArray();

  if (matchingShares.length === 0) {
    return { node, permission: null };
  }

  const now = Date.now();
  let best: EffectivePermission = null;

  for (const share of matchingShares) {
    if (share.expiresAt && new Date(share.expiresAt).getTime() < now) continue;
    if (!best || PERMISSION_RANK[share.permission] > PERMISSION_RANK[best]) {
      best = share.permission;
    }
  }

  return { node, permission: best };
}

export async function getBreadcrumbs(
  node: CloudNode | null,
  stopAtAncestorId?: string | null
): Promise<Array<{ _id: string; name: string }>> {
  if (!node) return [];
  const { nodes } = await getCollections();
  const ancestorIds = [...(node.ancestors || [])];

  let trimmedIds = ancestorIds;
  if (stopAtAncestorId) {
    const idx = ancestorIds.indexOf(stopAtAncestorId);
    if (idx >= 0) {
      trimmedIds = ancestorIds.slice(idx);
    }
  }

  const parents =
    trimmedIds.length > 0
      ? await nodes.find({ _id: { $in: trimmedIds } }).toArray()
      : [];

  const map = new Map(parents.map((p) => [p._id, p.name]));
  const trail = trimmedIds
    .filter((id) => map.has(id))
    .map((id) => ({ _id: id, name: map.get(id)! }));

  trail.push({ _id: node._id, name: node.name });
  return trail;
}

export async function deleteNodeRecursive(node: CloudNode): Promise<void> {
  const { nodes, shares } = await getCollections();

  if (node.type === 'file') {
    await deleteFileFromDisk(node.storageKey);
    await nodes.deleteOne({ _id: node._id });
    await shares.deleteMany({ nodeId: node._id });
    await recalculateUserUsage(node.ownerId);
    return;
  }

  const descendants = await nodes.find({ ancestors: node._id }).toArray();
  const allIds = [node._id, ...descendants.map((d) => d._id)];

  for (const d of descendants) {
    if (d.type === 'file' && d.storageKey) {
      await deleteFileFromDisk(d.storageKey);
    }
  }

  await nodes.deleteMany({ _id: { $in: allIds } });
  await shares.deleteMany({ nodeId: { $in: allIds } });
  await recalculateUserUsage(node.ownerId);
}

export function nodeStreamToWeb(stream: NodeJS.ReadableStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on('data', (chunk: Buffer | string) => {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        controller.enqueue(new Uint8Array(buf));
      });
      stream.on('end', () => {
        controller.close();
      });
      stream.on('error', (err) => {
        controller.error(err);
      });
    },
    cancel() {
      if ('destroy' in stream && typeof stream.destroy === 'function') {
        stream.destroy();
      }
    },
  });
}

export async function createFolderZipWebStream(folder: CloudNode): Promise<ReadableStream<Uint8Array>> {
  const { nodes } = await getCollections();
  const descendants = await nodes.find({ ancestors: folder._id }).toArray();

  const byId = new Map<string, CloudNode>();
  byId.set(folder._id, folder);
  for (const d of descendants) {
    byId.set(d._id, d);
  }

  const getRelativeZipPath = (item: CloudNode): string => {
    const parts: string[] = [item.name];
    let currentParent = item.parentId;
    while (currentParent && currentParent !== folder._id) {
      const parentNode = byId.get(currentParent);
      if (!parentNode) break;
      parts.unshift(parentNode.name);
      currentParent = parentNode.parentId;
    }
    return parts.join('/');
  };

  const entries: ZipInputEntry[] = [];

  const foldersOnly = descendants.filter((d) => d.type === 'folder');
  for (const sub of foldersOnly) {
    entries.push({ name: `${getRelativeZipPath(sub)}/`, data: Buffer.alloc(0), store: true });
  }

  const filesOnly = descendants.filter((d) => d.type === 'file' && d.storageKey);
  for (const file of filesOnly) {
    try {
      const diskPath = getFileDiskPath(file.storageKey!);
      if (fs.existsSync(diskPath)) {
        entries.push({ name: getRelativeZipPath(file), filePath: diskPath });
      }
    } catch {
      // Datei ueberspringen falls auf Disk nicht mehr vorhanden
    }
  }

  if (descendants.length === 0) {
    entries.push({ name: `${folder.name}/`, data: Buffer.alloc(0), store: true });
  }

  const zipBuf = createZipBuffer(entries);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(zipBuf));
      controller.close();
    },
  });
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}
