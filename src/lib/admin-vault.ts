import crypto from 'crypto';
import { getCollections } from '@/lib/db';
import { CloudNode } from '@/types';

export const ADMIN_VAULT_ROOT_ID = 'hr_admin_vault_root';
export const ADMIN_VAULT_OWNER_ID = 'system_admin_vault';
export const ADMIN_VAULT_ROOT_NAME = 'Admin-Tresor';
export const ADMIN_VAULT_RECEIPTS_FOLDER = 'Finanzbelege';
export const ADMIN_VAULT_DOCUMENTS_FOLDER = 'Dokumente';

export type AdminVaultCategory = 'receipt' | 'document';

export function isAdminVaultNode(
  node?: Pick<CloudNode, '_id' | 'isAdminVault' | 'ownerId' | 'ancestors'> | null
): boolean {
  if (!node) return false;
  return (
    Boolean(node.isAdminVault) ||
    node._id === ADMIN_VAULT_ROOT_ID ||
    node.ownerId === ADMIN_VAULT_OWNER_ID ||
    (node.ancestors || []).includes(ADMIN_VAULT_ROOT_ID)
  );
}

export async function ensureAdminVaultRoot(): Promise<CloudNode> {
  const { nodes } = await getCollections();
  const existing = await nodes.findOne({ _id: ADMIN_VAULT_ROOT_ID });
  const now = new Date().toISOString();

  if (existing) {
    if (!existing.isAdminVault || existing.ownerId !== ADMIN_VAULT_OWNER_ID) {
      await nodes.updateOne(
        { _id: ADMIN_VAULT_ROOT_ID },
        {
          $set: {
            name: existing.name || ADMIN_VAULT_ROOT_NAME,
            isAdminVault: true,
            ownerId: ADMIN_VAULT_OWNER_ID,
            updatedAt: now,
          },
        }
      );
      return {
        ...existing,
        name: existing.name || ADMIN_VAULT_ROOT_NAME,
        isAdminVault: true,
        ownerId: ADMIN_VAULT_OWNER_ID,
        updatedAt: now,
      };
    }
    return existing;
  }

  const rootNode: CloudNode = {
    _id: ADMIN_VAULT_ROOT_ID,
    name: ADMIN_VAULT_ROOT_NAME,
    type: 'folder',
    ownerId: ADMIN_VAULT_OWNER_ID,
    parentId: null,
    ancestors: [],
    mimeType: 'inode/directory',
    size: 0,
    version: 1,
    isAdminVault: true,
    createdAt: now,
    updatedAt: now,
  };

  await nodes.insertOne(rootNode);
  return rootNode;
}

async function ensureChildVaultFolder(parent: CloudNode, folderName: string): Promise<CloudNode> {
  const { nodes } = await getCollections();
  const existing = await nodes.findOne({
    parentId: parent._id,
    name: folderName,
    type: 'folder',
    ownerId: ADMIN_VAULT_OWNER_ID,
  });

  if (existing) {
    if (!existing.isAdminVault) {
      await nodes.updateOne({ _id: existing._id }, { $set: { isAdminVault: true } });
      return { ...existing, isAdminVault: true };
    }
    return existing;
  }

  const now = new Date().toISOString();
  const folder: CloudNode = {
    _id: crypto.randomUUID(),
    name: folderName,
    type: 'folder',
    ownerId: ADMIN_VAULT_OWNER_ID,
    parentId: parent._id,
    ancestors: [...(parent.ancestors || []), parent._id],
    mimeType: 'inode/directory',
    size: 0,
    version: 1,
    isAdminVault: true,
    createdAt: now,
    updatedAt: now,
  };

  await nodes.insertOne(folder);
  return folder;
}

/** Stellt Root + Standard-Ordner (Finanzbelege & Dokumente) sicher */
export async function ensureAdminVaultStructure(): Promise<{
  root: CloudNode;
  receiptsFolder: CloudNode;
  documentsFolder: CloudNode;
}> {
  const root = await ensureAdminVaultRoot();
  const receiptsFolder = await ensureChildVaultFolder(root, ADMIN_VAULT_RECEIPTS_FOLDER);
  const documentsFolder = await ensureChildVaultFolder(root, ADMIN_VAULT_DOCUMENTS_FOLDER);
  return { root, receiptsFolder, documentsFolder };
}

/**
 * Liefert den passenden Jahres-/Monats-Zielordner im Admin-Tresor:
 * - category === 'receipt'  -> Admin-Tresor / Finanzbelege / JJJJ / JJJJ-MM
 * - category === 'document' -> Admin-Tresor / Dokumente / JJJJ
 */
export async function ensureAdminVaultTargetFolder(
  category: AdminVaultCategory,
  dateYmd: string
): Promise<{ folder: CloudNode; folderPath: string }> {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateYmd)
    ? dateYmd
    : new Date().toISOString().slice(0, 10);
  const year = safeDate.slice(0, 4);
  const yearMonth = safeDate.slice(0, 7);

  const { receiptsFolder, documentsFolder } = await ensureAdminVaultStructure();

  if (category === 'receipt') {
    const yearFolder = await ensureChildVaultFolder(receiptsFolder, year);
    const monthFolder = await ensureChildVaultFolder(yearFolder, yearMonth);
    return {
      folder: monthFolder,
      folderPath: `${ADMIN_VAULT_RECEIPTS_FOLDER} / ${year} / ${yearMonth}`,
    };
  }

  const yearFolder = await ensureChildVaultFolder(documentsFolder, year);
  return {
    folder: yearFolder,
    folderPath: `${ADMIN_VAULT_DOCUMENTS_FOLDER} / ${year}`,
  };
}

/** Ermittelt den relativen Ordnerpfad (ohne 'Admin-Tresor') fuer eine Tresor-Datei */
export function buildVaultRelativeFolderPath(
  fileNode: CloudNode,
  folderById: Map<string, CloudNode>
): string {
  const parts: string[] = [];
  for (const ancId of fileNode.ancestors || []) {
    if (ancId === ADMIN_VAULT_ROOT_ID) continue;
    const f = folderById.get(ancId);
    if (f) parts.push(f.name);
  }
  return parts.join(' / ') || ADMIN_VAULT_ROOT_NAME;
}
