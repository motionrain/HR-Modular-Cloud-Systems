import { getCollections } from '@/lib/db';
import { CloudNode, GlobalFolderSettings } from '@/types';

export const GLOBAL_FOLDER_ROOT_ID = 'hr_global_folder_root';
export const GLOBAL_FOLDER_OWNER_ID = 'system_global';

export function isGlobalNode(node?: Pick<CloudNode, '_id' | 'isGlobal' | 'ownerId' | 'ancestors'> | null): boolean {
  if (!node) return false;
  return (
    Boolean(node.isGlobal) ||
    node._id === GLOBAL_FOLDER_ROOT_ID ||
    node.ownerId === GLOBAL_FOLDER_OWNER_ID ||
    (node.ancestors || []).includes(GLOBAL_FOLDER_ROOT_ID)
  );
}

export async function getGlobalFolderSettings(): Promise<GlobalFolderSettings> {
  const { systemSettings } = await getCollections();
  const existing = await systemSettings.findOne({ _id: 'global_folder' });
  if (existing) return existing;

  return {
    _id: 'global_folder',
    enabled: false,
    folderName: 'Globaler Ordner',
    description: 'Gemeinsamer Team-Ordner fuer alle Benutzer der Cloud.',
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureGlobalFolderRoot(settings?: GlobalFolderSettings): Promise<CloudNode> {
  const cfg = settings || (await getGlobalFolderSettings());
  const { nodes } = await getCollections();
  const existing = await nodes.findOne({ _id: GLOBAL_FOLDER_ROOT_ID });
  const now = new Date().toISOString();

  if (existing) {
    if (existing.name !== cfg.folderName || !existing.isGlobal) {
      await nodes.updateOne(
        { _id: GLOBAL_FOLDER_ROOT_ID },
        { $set: { name: cfg.folderName, isGlobal: true, ownerId: GLOBAL_FOLDER_OWNER_ID, updatedAt: now } }
      );
      return { ...existing, name: cfg.folderName, isGlobal: true, ownerId: GLOBAL_FOLDER_OWNER_ID, updatedAt: now };
    }
    return existing;
  }

  const rootNode: CloudNode = {
    _id: GLOBAL_FOLDER_ROOT_ID,
    name: cfg.folderName || 'Globaler Ordner',
    type: 'folder',
    ownerId: GLOBAL_FOLDER_OWNER_ID,
    parentId: null,
    ancestors: [],
    mimeType: 'inode/directory',
    size: 0,
    version: 1,
    isGlobal: true,
    createdAt: now,
    updatedAt: now,
  };

  await nodes.insertOne(rootNode);
  return rootNode;
}
