import fs from 'fs';
import { createZipBuffer, ZipInputEntry } from '@/lib/zip';
import { getCollections } from '@/lib/db';
import { deleteFileFromDisk, getFileDiskPath, recalculateUserUsage } from '@/lib/storage';
import { CloudNode, SharePermission, UserPermissions } from '@/types';
import {
  ensureGlobalFolderRoot,
  getGlobalFolderSettings,
  GLOBAL_FOLDER_OWNER_ID,
  GLOBAL_FOLDER_ROOT_ID,
  isGlobalNode,
} from '@/lib/global-folder';
import {
  ADMIN_VAULT_OWNER_ID,
  ADMIN_VAULT_ROOT_ID,
  ensureAdminVaultStructure,
  isAdminVaultNode,
} from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';

export type EffectivePermission = 'owner' | SharePermission | null;

const PERMISSION_RANK: Record<Exclude<EffectivePermission, null>, number> = {
  view: 1,
  download: 2,
  edit: 3,
  owner: 4,
};

const ALREADY_COMPRESSED_EXT = /\.(jpe?g|png|webp|gif|avif|heic|mp4|mov|webm|mkv|avi|mp3|m4a|aac|ogg|zip|gz|tgz|bz2|xz|7z|rar|pdf|docx|xlsx|pptx|odt|ods|odp)$/i;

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
  const { buffer } = await createMultiNodesZipBuffer([folder]);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(buffer));
      controller.close();
    },
  });
}

function makeUniqueZipPath(
  rawPath: string,
  usedPaths: Set<string>,
  isDir: boolean
): string {
  const clean = rawPath.replace(/\/+$/, '');
  const candidate = isDir ? `${clean}/` : clean;
  if (!usedPaths.has(candidate.toLowerCase())) {
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  }

  const lastSlash = clean.lastIndexOf('/');
  const dirPart = lastSlash >= 0 ? clean.slice(0, lastSlash + 1) : '';
  const baseName = lastSlash >= 0 ? clean.slice(lastSlash + 1) : clean;
  const dotIdx = !isDir ? baseName.lastIndexOf('.') : -1;
  const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const ext = dotIdx > 0 ? baseName.slice(dotIdx) : '';

  let counter = 2;
  while (counter < 10000) {
    const next = isDir
      ? `${dirPart}${stem} (${counter})/`
      : `${dirPart}${stem} (${counter})${ext}`;
    if (!usedPaths.has(next.toLowerCase())) {
      usedPaths.add(next.toLowerCase());
      return next;
    }
    counter += 1;
  }
  return candidate;
}

/**
 * Packt beliebig viele ausgewaehlte Dateien und/oder Ordner rekursiv in ein ZIP-Archiv.
 * Vermeidet Duplikate, wenn sowohl ein Ordner als auch eine Datei darin markiert wurden.
 */
export async function createMultiNodesZipBuffer(
  selectedNodes: CloudNode[],
  maxTotalBytes = 512 * 1024 * 1024
): Promise<{ buffer: Buffer; fileCount: number; folderCount: number; totalBytes: number }> {
  const { nodes } = await getCollections();
  const selectedIds = new Set(selectedNodes.map((n) => n._id));

  // Top-Level-Nodes bestimmen (Nodes ueberspringen, deren uebergeordneter Ordner ebenfalls ausgewaehlt ist)
  const topNodes = selectedNodes.filter(
    (n) => !(n.ancestors || []).some((ancId) => selectedIds.has(ancId))
  );

  const entries: ZipInputEntry[] = [];
  const usedPaths = new Set<string>();
  let fileCount = 0;
  let folderCount = 0;
  let totalBytes = 0;

  const pushFile = (zipPath: string, fileNode: CloudNode) => {
    if (!fileNode.storageKey) return;
    try {
      const diskPath = getFileDiskPath(fileNode.storageKey);
      if (!fs.existsSync(diskPath)) return;
      const st = fs.statSync(diskPath);
      totalBytes += st.size;
      if (totalBytes > maxTotalBytes) {
        throw new Error(
          `ZIP-Limit ueberschritten (max. ${Math.round(maxTotalBytes / (1024 * 1024))} MB pro Auswahl).`
        );
      }
      const uniquePath = makeUniqueZipPath(zipPath, usedPaths, false);
      entries.push({
        name: uniquePath,
        filePath: diskPath,
        store: ALREADY_COMPRESSED_EXT.test(fileNode.name),
        mtime: st.mtime,
      });
      fileCount += 1;
    } catch (err) {
      if (err instanceof Error && err.message.includes('ZIP-Limit')) {
        throw err;
      }
    }
  };

  // Wenn genau ein einzelner Ordner ausgewaehlt ist, direkte Inhalte ins ZIP (identisch zu Einzelordner-ZIP)
  const isSingleFolder = topNodes.length === 1 && topNodes[0].type === 'folder';

  for (const item of topNodes) {
    if (item.type === 'file') {
      pushFile(item.name, item);
      continue;
    }

    folderCount += 1;
    const descendants = await nodes.find({ ancestors: item._id }).toArray();
    const byId = new Map<string, CloudNode>();
    byId.set(item._id, item);
    for (const d of descendants) {
      byId.set(d._id, d);
    }

    const rootPrefix = isSingleFolder
      ? ''
      : makeUniqueZipPath(item.name, usedPaths, true);

    if (!isSingleFolder && descendants.length === 0) {
      entries.push({ name: rootPrefix, data: Buffer.alloc(0), store: true });
      continue;
    }

    if (isSingleFolder && descendants.length === 0) {
      entries.push({
        name: makeUniqueZipPath(item.name, usedPaths, true),
        data: Buffer.alloc(0),
        store: true,
      });
      continue;
    }

    const getRelPath = (desc: CloudNode): string => {
      const parts: string[] = [desc.name];
      let cur = desc.parentId;
      while (cur && cur !== item._id) {
        const parentNode = byId.get(cur);
        if (!parentNode) break;
        parts.unshift(parentNode.name);
        cur = parentNode.parentId;
      }
      return `${rootPrefix}${parts.join('/')}`;
    };

    for (const sub of descendants.filter((d) => d.type === 'folder')) {
      folderCount += 1;
      const dirPath = makeUniqueZipPath(getRelPath(sub), usedPaths, true);
      entries.push({ name: dirPath, data: Buffer.alloc(0), store: true });
    }

    for (const file of descendants.filter((d) => d.type === 'file')) {
      pushFile(getRelPath(file), file);
    }
  }

  const buffer = createZipBuffer(entries);
  return { buffer, fileCount, folderCount, totalBytes };
}

async function resolveUniqueNameInParent(
  ownerId: string,
  parentId: string | null,
  desiredName: string,
  type: 'file' | 'folder',
  excludeNodeId: string
): Promise<string> {
  const { nodes } = await getCollections();
  const existing = await nodes
    .find({ ownerId, parentId, type, _id: { $ne: excludeNodeId } })
    .project<{ name: string }>({ name: 1 })
    .toArray();
  const taken = new Set(existing.map((e) => e.name.toLowerCase()));
  if (!taken.has(desiredName.toLowerCase())) return desiredName;

  const dotIdx = type === 'file' ? desiredName.lastIndexOf('.') : -1;
  const stem = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
  const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';

  let idx = 2;
  while (idx < 1000) {
    const candidate = `${stem} (${idx})${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
    idx += 1;
  }
  return `${stem} (${Date.now()})${ext}`;
}

/**
 * Verschiebt eine Datei oder einen Ordner inkl. aller Unterelemente sicher in einen Zielordner.
 * Unterstuetzt Meine Dateien (null), Globaler Ordner, Admin-Tresor und geteilte Ordner mit Edit-Recht.
 */
export async function moveNodeToTarget(params: {
  userId: string;
  userRole: string;
  userPermissions?: UserPermissions;
  node: CloudNode;
  targetParentId: string | null;
}): Promise<{ ok: boolean; moved: boolean; error?: string; renamedTo?: string }> {
  const { userId, userRole, userPermissions, node, targetParentId } = params;

  if (node._id === GLOBAL_FOLDER_ROOT_ID || node._id === ADMIN_VAULT_ROOT_ID) {
    return { ok: false, moved: false, error: 'System-Root-Ordner koennen nicht verschoben werden.' };
  }

  if (node.parentId === targetParentId) {
    return { ok: true, moved: false };
  }

  if (targetParentId === node._id) {
    return { ok: false, moved: false, error: 'Ein Ordner kann nicht in sich selbst verschoben werden.' };
  }

  let newAncestors: string[] = [];
  let newOwnerId = node.ownerId;
  let newIsGlobal = false;
  let newIsAdminVault = false;

  if (targetParentId === ADMIN_VAULT_ROOT_ID) {
    if (userRole !== 'admin') {
      return { ok: false, moved: false, error: 'Nur Administratoren duerfen in den Admin-Tresor verschieben.' };
    }
    const { root } = await ensureAdminVaultStructure();
    newAncestors = [root._id];
    newOwnerId = ADMIN_VAULT_OWNER_ID;
    newIsAdminVault = true;
  } else if (targetParentId === GLOBAL_FOLDER_ROOT_ID) {
    const cfg = await getGlobalFolderSettings();
    if (!cfg.enabled && userRole !== 'admin') {
      return { ok: false, moved: false, error: 'Der Globale Ordner ist nicht freigeschaltet.' };
    }
    if (!canWriteGlobalFolder(userRole, userPermissions)) {
      return { ok: false, moved: false, error: 'Keine Schreibrechte im Globalen Ordner.' };
    }
    const root = await ensureGlobalFolderRoot(cfg);
    newAncestors = [root._id];
    newOwnerId = GLOBAL_FOLDER_OWNER_ID;
    newIsGlobal = true;
  } else if (targetParentId === null) {
    // Verschieben ins persoenliche Root ("Meine Dateien")
    if (isAdminVaultNode(node) && userRole !== 'admin') {
      return { ok: false, moved: false, error: 'Keine Berechtigung fuer den Admin-Tresor.' };
    }
    if (node.ownerId !== userId && userRole !== 'admin' && !isGlobalNode(node)) {
      return {
        ok: false,
        moved: false,
        error: 'Fremde geteilte Dateien koennen nicht direkt in das eigene Root verschoben werden.',
      };
    }
    newAncestors = [];
    newOwnerId = userId;
    newIsGlobal = false;
    newIsAdminVault = false;
  } else {
    const targetAccess = await getNodeAccess(userId, userRole, targetParentId);
    if (
      !targetAccess.node ||
      targetAccess.node.type !== 'folder' ||
      !hasAtLeastPermission(targetAccess.permission, 'edit')
    ) {
      return { ok: false, moved: false, error: 'Zielordner ungueltig oder keine Schreibrechte.' };
    }
    if ((targetAccess.node.ancestors || []).includes(node._id)) {
      return {
        ok: false,
        moved: false,
        error: `„${node.name}“ kann nicht in einen eigenen Unterordner verschoben werden.`,
      };
    }
    newIsAdminVault = isAdminVaultNode(targetAccess.node);
    if (newIsAdminVault && userRole !== 'admin') {
      return { ok: false, moved: false, error: 'Nur Administratoren duerfen in den Admin-Tresor verschieben.' };
    }
    newIsGlobal = !newIsAdminVault && isGlobalNode(targetAccess.node);
    if (newIsGlobal && !canWriteGlobalFolder(userRole, userPermissions)) {
      return { ok: false, moved: false, error: 'Keine Schreibrechte im Globalen Ordner.' };
    }
    newAncestors = [...(targetAccess.node.ancestors || []), targetAccess.node._id];
    newOwnerId = newIsAdminVault
      ? ADMIN_VAULT_OWNER_ID
      : newIsGlobal
      ? GLOBAL_FOLDER_OWNER_ID
      : targetAccess.node.ownerId;
  }

  const { nodes, shares } = await getCollections();
  const now = new Date().toISOString();
  const safeName = await resolveUniqueNameInParent(
    newOwnerId,
    targetParentId,
    node.name,
    node.type,
    node._id
  );
  const wasRenamed = safeName !== node.name;

  const oldOwnerId = node.ownerId;
  const newPrefix = [...newAncestors, node._id];

  const updateFields: Record<string, unknown> = {
    parentId: targetParentId,
    ancestors: newAncestors,
    ownerId: newOwnerId,
    name: safeName,
    updatedAt: now,
    isGlobal: newIsGlobal,
    isAdminVault: newIsAdminVault,
  };

  await nodes.updateOne({ _id: node._id }, { $set: updateFields });

  if (wasRenamed) {
    await shares.updateMany({ nodeId: node._id }, { $set: { nodeName: safeName } });
  }

  if (node.type === 'folder') {
    const descendants = await nodes.find({ ancestors: node._id }).toArray();
    for (const desc of descendants) {
      const idx = (desc.ancestors || []).indexOf(node._id);
      const tail = idx >= 0 ? desc.ancestors.slice(idx + 1) : [];
      await nodes.updateOne(
        { _id: desc._id },
        {
          $set: {
            ancestors: [...newPrefix, ...tail],
            ownerId: newOwnerId,
            isGlobal: newIsGlobal,
            isAdminVault: newIsAdminVault,
            updatedAt: now,
          },
        }
      );
    }
  }

  if (oldOwnerId !== newOwnerId) {
    await recalculateUserUsage(oldOwnerId);
    await recalculateUserUsage(newOwnerId);
  }

  return { ok: true, moved: true, ...(wasRenamed ? { renamedTo: safeName } : {}) };
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}
