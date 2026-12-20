import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  ensureGlobalFolderRoot,
  getGlobalFolderSettings,
  GLOBAL_FOLDER_OWNER_ID,
  GLOBAL_FOLDER_ROOT_ID,
} from '@/lib/global-folder';
import {
  ADMIN_VAULT_OWNER_ID,
  ADMIN_VAULT_ROOT_ID,
  ensureAdminVaultStructure,
} from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';
import { CloudNode } from '@/types';

export const dynamic = 'force-dynamic';

export interface FolderTreeEntry {
  _id: string | null;
  name: string;
  parentId: string | null;
  ancestors: string[];
  depth: number;
  isRoot?: boolean;
}

function buildSortedTree(
  allFolders: CloudNode[],
  rootParentId: string | null,
  rootLabel: string
): FolderTreeEntry[] {
  const byParent = new Map<string, CloudNode[]>();
  const keyOf = (pid: string | null) => (pid === null ? '__NULL__' : pid);

  for (const f of allFolders) {
    const k = keyOf(f.parentId);
    const arr = byParent.get(k) || [];
    arr.push(f);
    byParent.set(k, arr);
  }

  for (const arr of byParent.values()) {
    arr.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  const out: FolderTreeEntry[] = [
    {
      _id: rootParentId,
      name: rootLabel,
      parentId: null,
      ancestors: [],
      depth: 0,
      isRoot: true,
    },
  ];

  const walk = (pid: string | null, depth: number) => {
    const children = byParent.get(keyOf(pid)) || [];
    for (const child of children) {
      out.push({
        _id: child._id,
        name: child.name,
        parentId: child.parentId,
        ancestors: child.ancestors || [],
        depth,
      });
      walk(child._id, depth + 1);
    }
  };

  walk(rootParentId, 1);
  return out;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') || 'my';
    const { nodes, shares } = await getCollections();

    if (scope === 'admin-vault') {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Kein Zugriff auf den Admin-Tresor' }, { status: 403 });
      }
      const { root } = await ensureAdminVaultStructure();
      const list = await nodes
        .find({ ownerId: ADMIN_VAULT_OWNER_ID, type: 'folder', _id: { $ne: ADMIN_VAULT_ROOT_ID } })
        .toArray();
      return NextResponse.json({
        folders: buildSortedTree(list, root._id, root.name || 'Admin-Tresor'),
      });
    }

    if (scope === 'global') {
      const cfg = await getGlobalFolderSettings();
      if (!cfg.enabled && user.role !== 'admin') {
        return NextResponse.json({ error: 'Globaler Ordner nicht aktiv' }, { status: 403 });
      }
      if (!canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Schreibrechte im Globalen Ordner' }, { status: 403 });
      }
      const root = await ensureGlobalFolderRoot(cfg);
      const list = await nodes
        .find({ ownerId: GLOBAL_FOLDER_OWNER_ID, type: 'folder', _id: { $ne: GLOBAL_FOLDER_ROOT_ID } })
        .toArray();
      return NextResponse.json({
        folders: buildSortedTree(list, root._id, cfg.folderName || 'Globaler Ordner'),
      });
    }

    if (scope === 'shared') {
      const now = Date.now();
      const editShares = await shares
        .find({ type: 'internal', targetUserId: user._id, permission: 'edit' })
        .toArray();
      const validIds = editShares
        .filter((s) => !s.expiresAt || new Date(s.expiresAt).getTime() >= now)
        .map((s) => s.nodeId);

      if (validIds.length === 0) {
        return NextResponse.json({ folders: [] });
      }

      const rootFolders = await nodes
        .find({ _id: { $in: validIds }, type: 'folder' })
        .toArray();
      const descFolders = await nodes
        .find({ ancestors: { $in: rootFolders.map((f) => f._id) }, type: 'folder' })
        .toArray();

      const out: FolderTreeEntry[] = [];
      for (const rf of rootFolders.sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
        const sub = descFolders.filter((d) => (d.ancestors || []).includes(rf._id));
        const subTree = buildSortedTree(sub, rf._id, rf.name);
        out.push(...subTree);
      }
      return NextResponse.json({ folders: out });
    }

    // Standard: Meine Dateien ('my')
    const myFolders = await nodes
      .find({ ownerId: user._id, type: 'folder' })
      .toArray();

    return NextResponse.json({
      folders: buildSortedTree(myFolders, null, 'Meine Dateien (Hauptordner)'),
    });
  } catch (err) {
    console.error('GET /api/files/folders error:', err);
    return NextResponse.json({ error: 'Ordnerliste konnte nicht geladen werden' }, { status: 500 });
  }
}
