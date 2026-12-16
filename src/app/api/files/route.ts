import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  getBreadcrumbs,
  getNodeAccess,
  hasAtLeastPermission,
  sanitizeFileName,
} from '@/lib/access';
import { CloudNode } from '@/types';
import { ensureGlobalFolderRoot, getGlobalFolderSettings, GLOBAL_FOLDER_OWNER_ID, GLOBAL_FOLDER_ROOT_ID, isGlobalNode } from '@/lib/global-folder';
import {
  ADMIN_VAULT_OWNER_ID,
  ADMIN_VAULT_ROOT_ID,
  ensureAdminVaultStructure,
  isAdminVaultNode,
} from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';

const createFolderSchema = z.object({
  name: z.string().min(1, 'Ordnername erforderlich').max(120),
  parentId: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const view = searchParams.get('view') || 'my';
    const parentId = searchParams.get('parentId') || null;
    const query = (searchParams.get('q') || '').trim();

    const { nodes, shares, users } = await getCollections();

    // Ansicht: Admin-Tresor ('admin-vault') — strikt nur role === 'admin'
    if (view === 'admin-vault') {
      if (user.role !== 'admin') {
        return NextResponse.json(
          { error: 'Nur Administratoren haben Zugriff auf den Admin-Tresor.' },
          { status: 403 }
        );
      }
      const { root: vaultRoot } = await ensureAdminVaultStructure();
      const targetFolderId = parentId || vaultRoot._id;

      let currentFolder: CloudNode = vaultRoot;
      if (targetFolderId !== vaultRoot._id) {
        const access = await getNodeAccess(user._id, user.role, targetFolderId);
        if (!access.node || !access.permission || access.node.type !== 'folder' || !isAdminVaultNode(access.node)) {
          return NextResponse.json({ error: 'Ordner im Admin-Tresor nicht gefunden' }, { status: 404 });
        }
        currentFolder = access.node;
      }

      const vFilter: Record<string, unknown> = { parentId: currentFolder._id };
      if (query) {
        vFilter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      }

      const list = await nodes.find(vFilter).toArray();
      list.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'de');
      });

      const enriched = list.map((item) => ({
        ...item,
        isAdminVault: true,
      }));

      const rawBreadcrumbs =
        currentFolder._id === vaultRoot._id
          ? []
          : (await getBreadcrumbs(currentFolder, vaultRoot._id)).filter((b) => b._id !== vaultRoot._id);

      return NextResponse.json({
        nodes: enriched,
        breadcrumbs: rawBreadcrumbs,
        currentPermission: 'owner',
        adminVault: {
          rootId: vaultRoot._id,
          folderName: vaultRoot.name,
        },
      });
    }

    // Ansicht: Globaler Ordner ('global')
    if (view === 'global') {
      const cfg = await getGlobalFolderSettings();
      if (!cfg.enabled && user.role !== 'admin') {
        return NextResponse.json({ error: 'Der Globale Ordner ist nicht freigeschaltet.' }, { status: 403 });
      }
      const rootNode = await ensureGlobalFolderRoot(cfg);
      const canWrite = canWriteGlobalFolder(user.role, user.permissions);
      const targetFolderId = parentId || rootNode._id;

      let currentFolder: CloudNode = rootNode;
      if (targetFolderId !== rootNode._id) {
        const access = await getNodeAccess(user._id, user.role, targetFolderId);
        if (!access.node || !access.permission || access.node.type !== 'folder' || !isGlobalNode(access.node)) {
          return NextResponse.json({ error: 'Ordner im Globalen Ordner nicht gefunden' }, { status: 404 });
        }
        currentFolder = access.node;
      }

      const gFilter: Record<string, unknown> = { parentId: currentFolder._id };
      if (query) {
        gFilter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      }

      const list = await nodes.find(gFilter).toArray();
      list.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'de');
      });

      const enriched = list.map((item) => ({
        ...item,
        isGlobal: true,
        sharedRole: (canWrite ? 'edit' : 'download') as 'edit' | 'download',
      }));

      const rawBreadcrumbs =
        currentFolder._id === rootNode._id
          ? []
          : (await getBreadcrumbs(currentFolder, rootNode._id)).filter((b) => b._id !== rootNode._id);

      return NextResponse.json({
        nodes: enriched,
        breadcrumbs: rawBreadcrumbs,
        currentPermission: canWrite ? 'edit' : 'download',
        globalFolder: {
          enabled: cfg.enabled,
          folderName: cfg.folderName,
          description: cfg.description,
          rootId: rootNode._id,
          canWrite,
        },
      });
    }

    // Ansicht: Zuletzt geaendert
    if (view === 'recent') {
      const filter: Record<string, unknown> = { ownerId: user._id, type: 'file' };
      if (query) {
        filter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      }
      const recentFiles = await nodes
        .find(filter)
        .sort({ updatedAt: -1 })
        .limit(40)
        .toArray();
      return NextResponse.json({ nodes: recentFiles, breadcrumbs: [], currentPermission: 'owner' });
    }

    // Ansicht: Mit mir geteilt
    if (view === 'shared') {
      if (!parentId) {
        const now = Date.now();
        const incomingShares = await shares
          .find({ type: 'internal', targetUserId: user._id })
          .sort({ createdAt: -1 })
          .toArray();

        const validShares = incomingShares.filter(
          (s) => !s.expiresAt || new Date(s.expiresAt).getTime() >= now
        );

        const nodeIds = validShares.map((s) => s.nodeId);
        const sharedNodes =
          nodeIds.length > 0
            ? await nodes.find({ _id: { $in: nodeIds } }).toArray()
            : [];

        const shareMap = new Map(validShares.map((s) => [s.nodeId, s]));
        const ownerIds = Array.from(new Set(sharedNodes.map((n) => n.ownerId)));
        const owners =
          ownerIds.length > 0
            ? await users.find({ _id: { $in: ownerIds } }).toArray()
            : [];
        const ownerMap = new Map(
          owners.map((o) => [o._id, o.profile.displayName || o.username])
        );

        let enriched: CloudNode[] = sharedNodes.map((n) => ({
          ...n,
          ownerName: ownerMap.get(n.ownerId) || shareMap.get(n._id)?.ownerUsername || 'Unbekannt',
          sharedRole: shareMap.get(n._id)?.permission || 'view',
        }));

        if (query) {
          const low = query.toLowerCase();
          enriched = enriched.filter((n) => n.name.toLowerCase().includes(low));
        }

        enriched.sort((a, b) => {
          if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
          return a.name.localeCompare(b.name, 'de');
        });

        return NextResponse.json({ nodes: enriched, breadcrumbs: [], currentPermission: 'view' });
      }

      // Navigation innerhalb eines geteilten Ordners
      const { node: parentNode, permission } = await getNodeAccess(user._id, user.role, parentId);
      if (!parentNode || !permission || parentNode.type !== 'folder') {
        return NextResponse.json({ error: 'Kein Zugriff auf diesen Ordner' }, { status: 403 });
      }

      const childFilter: Record<string, unknown> = { parentId: parentNode._id };
      if (query) {
        childFilter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      }

      const children = await nodes.find(childFilter).toArray();
      children.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'de');
      });

      const enrichedChildren = children.map((c) => ({
        ...c,
        sharedRole: permission === 'owner' ? undefined : permission,
      }));

      // Finde den obersten geteilten Ancestor fuer saubere Breadcrumbs
      const candidateIds = [parentNode._id, ...(parentNode.ancestors || [])];
      const rootShare = await shares.findOne({
        type: 'internal',
        targetUserId: user._id,
        nodeId: { $in: candidateIds },
      });

      const breadcrumbs = await getBreadcrumbs(parentNode, rootShare?.nodeId || parentNode._id);
      return NextResponse.json({
        nodes: enrichedChildren,
        breadcrumbs,
        currentPermission: permission,
      });
    }

    // Standard-Ansicht: Eigene Dateien ('my')
    if (query && !parentId) {
      const matched = await nodes
        .find({
          ownerId: user._id,
          name: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
        })
        .toArray();
      matched.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'de');
      });
      return NextResponse.json({ nodes: matched, breadcrumbs: [], currentPermission: 'owner' });
    }

    let currentFolder: CloudNode | null = null;
    if (parentId) {
      const access = await getNodeAccess(user._id, user.role, parentId);
      if (!access.node || !access.permission || access.node.type !== 'folder') {
        return NextResponse.json({ error: 'Ordner nicht gefunden oder kein Zugriff' }, { status: 404 });
      }
      currentFolder = access.node;
    }

    const filter: Record<string, unknown> = parentId
      ? { parentId }
      : { ownerId: user._id, parentId: null };

    if (query) {
      filter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const list = await nodes.find(filter).toArray();
    list.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'de');
    });

    const breadcrumbs = await getBreadcrumbs(currentFolder);
    return NextResponse.json({
      nodes: list,
      breadcrumbs,
      currentPermission: 'owner',
    });
  } catch (err) {
    console.error('GET /api/files error:', err);
    return NextResponse.json({ error: 'Fehler beim Laden der Dateien' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    const body = await req.json();
    const parsed = createFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltiger Ordnername' }, { status: 400 });
    }

    const cleanName = sanitizeFileName(parsed.data.name);
    if (!cleanName) {
      return NextResponse.json({ error: 'Ordnername darf nicht leer sein' }, { status: 400 });
    }

    const { nodes } = await getCollections();
    const parentId = parsed.data.parentId || null;
    let ancestors: string[] = [];
    let ownerId = user._id;
    let isGlobal = false;
    let isAdminVault = false;

    if (parentId === ADMIN_VAULT_ROOT_ID) {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen Ordner im Admin-Tresor erstellen.' }, { status: 403 });
      }
      const { root: vaultRoot } = await ensureAdminVaultStructure();
      ancestors = [vaultRoot._id];
      ownerId = ADMIN_VAULT_OWNER_ID;
      isAdminVault = true;
    } else if (parentId === GLOBAL_FOLDER_ROOT_ID) {
      const cfg = await getGlobalFolderSettings();
      if (!cfg.enabled && user.role !== 'admin') {
        return NextResponse.json({ error: 'Der Globale Ordner ist nicht freigeschaltet.' }, { status: 403 });
      }
      if (!canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Schreibberechtigung im Globalen Ordner.' }, { status: 403 });
      }
      const rootNode = await ensureGlobalFolderRoot(cfg);
      ancestors = [rootNode._id];
      ownerId = GLOBAL_FOLDER_OWNER_ID;
      isGlobal = true;
    } else if (parentId) {
      const access = await getNodeAccess(user._id, user.role, parentId);
      if (!access.node || access.node.type !== 'folder' || !hasAtLeastPermission(access.permission, 'edit')) {
        return NextResponse.json({ error: 'Keine Schreibberechtigung in diesem Ordner' }, { status: 403 });
      }
      isAdminVault = isAdminVaultNode(access.node);
      if (isAdminVault && user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen im Admin-Tresor schreiben.' }, { status: 403 });
      }
      isGlobal = !isAdminVault && isGlobalNode(access.node);
      if (isGlobal && !canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Schreibberechtigung im Globalen Ordner.' }, { status: 403 });
      }
      if (!isGlobal && user.role !== 'admin' && !user.permissions.canUpload) {
        return NextResponse.json({ error: 'Keine Berechtigung zum Erstellen von Ordnern' }, { status: 403 });
      }
      ancestors = [...(access.node.ancestors || []), access.node._id];
      ownerId = isAdminVault ? ADMIN_VAULT_OWNER_ID : isGlobal ? GLOBAL_FOLDER_OWNER_ID : access.node.ownerId;
    } else if (user.role !== 'admin' && !user.permissions.canUpload) {
      return NextResponse.json({ error: 'Keine Berechtigung zum Erstellen von Ordnern' }, { status: 403 });
    }

    const existing = await nodes.findOne({
      ownerId,
      parentId,
      name: cleanName,
      type: 'folder',
    });
    if (existing) {
      return NextResponse.json({ error: 'Ein Ordner mit diesem Namen existiert bereits.' }, { status: 409 });
    }

    const now = new Date().toISOString();
    const newFolder: CloudNode = {
      _id: crypto.randomUUID(),
      name: cleanName,
      type: 'folder',
      ownerId,
      parentId,
      ancestors,
      mimeType: 'inode/directory',
      size: 0,
      version: 1,
      ...(isGlobal ? { isGlobal: true } : {}),
      ...(isAdminVault ? { isAdminVault: true } : {}),
      createdAt: now,
      updatedAt: now,
    };

    await nodes.insertOne(newFolder);
    return NextResponse.json({ node: newFolder }, { status: 201 });
  } catch (err) {
    console.error('POST /api/files error:', err);
    return NextResponse.json({ error: 'Ordner konnte nicht erstellt werden' }, { status: 500 });
  }
}
