import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess, hasAtLeastPermission, sanitizeFileName } from '@/lib/access';
import {
  checkQuotaAllowed,
  deleteFileFromDisk,
  formatBytes,
  recalculateUserUsage,
  saveFileBuffer,
} from '@/lib/storage';
import { CloudNode } from '@/types';
import { ensureGlobalFolderRoot, getGlobalFolderSettings, GLOBAL_FOLDER_OWNER_ID, GLOBAL_FOLDER_ROOT_ID, isGlobalNode } from '@/lib/global-folder';
import { ADMIN_VAULT_OWNER_ID, ADMIN_VAULT_ROOT_ID, ensureAdminVaultStructure, isAdminVaultNode } from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    const formData = await req.formData();
    const rawParentId = formData.get('parentId');
    const parentId = typeof rawParentId === 'string' && rawParentId.trim() !== '' ? rawParentId.trim() : null;

    const uploadedEntries = formData.getAll('files');
    const fileItems = uploadedEntries.filter((item): item is File => item instanceof File && item.size >= 0);

    if (fileItems.length === 0) {
      return NextResponse.json({ error: 'Keine Dateien im Upload gefunden.' }, { status: 400 });
    }

    let ancestors: string[] = [];
    let targetOwnerId = user._id;
    let isGlobal = false;
    let isAdminVault = false;

    if (parentId === ADMIN_VAULT_ROOT_ID) {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen in den Admin-Tresor hochladen.' }, { status: 403 });
      }
      const { root: vaultRoot } = await ensureAdminVaultStructure();
      ancestors = [vaultRoot._id];
      targetOwnerId = ADMIN_VAULT_OWNER_ID;
      isAdminVault = true;
    } else if (parentId === GLOBAL_FOLDER_ROOT_ID) {
      const cfg = await getGlobalFolderSettings();
      if (!cfg.enabled && user.role !== 'admin') {
        return NextResponse.json({ error: 'Der Globale Ordner ist nicht freigeschaltet.' }, { status: 403 });
      }
      if (!canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Upload-Berechtigung im Globalen Ordner.' }, { status: 403 });
      }
      const rootNode = await ensureGlobalFolderRoot(cfg);
      ancestors = [rootNode._id];
      targetOwnerId = GLOBAL_FOLDER_OWNER_ID;
      isGlobal = true;
    } else if (parentId) {
      const access = await getNodeAccess(user._id, user.role, parentId);
      if (!access.node || access.node.type !== 'folder' || !hasAtLeastPermission(access.permission, 'edit')) {
        return NextResponse.json({ error: 'Keine Schreibrechte im Zielordner.' }, { status: 403 });
      }
      isAdminVault = isAdminVaultNode(access.node);
      if (isAdminVault && user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen in den Admin-Tresor hochladen.' }, { status: 403 });
      }
      isGlobal = !isAdminVault && isGlobalNode(access.node);
      if (isGlobal && !canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Upload-Berechtigung im Globalen Ordner.' }, { status: 403 });
      }
      if (!isGlobal && user.role !== 'admin' && !user.permissions.canUpload) {
        return NextResponse.json({ error: 'Dein Konto hat keine Upload-Berechtigung.' }, { status: 403 });
      }
      ancestors = [...(access.node.ancestors || []), access.node._id];
      targetOwnerId = isAdminVault ? ADMIN_VAULT_OWNER_ID : isGlobal ? GLOBAL_FOLDER_OWNER_ID : access.node.ownerId;
    } else if (user.role !== 'admin' && !user.permissions.canUpload) {
      return NextResponse.json({ error: 'Dein Konto hat keine Upload-Berechtigung.' }, { status: 403 });
    }

    // Gesamtgroesse fuer harte Quota-Pruefung berechnen
    const totalIncomingBytes = fileItems.reduce((sum, f) => sum + f.size, 0);
    const quotaCheck = await checkQuotaAllowed(targetOwnerId, totalIncomingBytes);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `Speicherlimit ueberschritten! Belegt: ${formatBytes(quotaCheck.usedBytes)} / Limit: ${formatBytes(quotaCheck.quotaBytes)}. Upload benoetigt ${formatBytes(totalIncomingBytes)}.`,
        },
        { status: 413 }
      );
    }

    const { nodes } = await getCollections();
    const savedNodes: CloudNode[] = [];
    const now = new Date().toISOString();

    for (const file of fileItems) {
      const cleanName = sanitizeFileName(file.name || 'unbenannt');
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const storageKey = await saveFileBuffer(buffer);
      const mimeType = file.type || 'application/octet-stream';

      // Pruefen ob Datei mit gleichem Namen im selben Ordner existiert -> Version erhoehen
      const existing = await nodes.findOne({
        ownerId: targetOwnerId,
        parentId,
        name: cleanName,
        type: 'file',
      });

      if (existing) {
        const oldStorageKey = existing.storageKey;
        const nextVersion = (existing.version || 1) + 1;
        await nodes.updateOne(
          { _id: existing._id },
          {
            $set: {
              size: buffer.length,
              mimeType,
              storageKey,
              version: nextVersion,
              updatedAt: now,
            },
          }
        );
        await deleteFileFromDisk(oldStorageKey);
        savedNodes.push({
          ...existing,
          size: buffer.length,
          mimeType,
          storageKey,
          version: nextVersion,
          updatedAt: now,
        });
      } else {
        const newNode: CloudNode = {
          _id: crypto.randomUUID(),
          name: cleanName,
          type: 'file',
          ownerId: targetOwnerId,
          parentId,
          ancestors,
          mimeType,
          size: buffer.length,
          storageKey,
          version: 1,
          ...(isGlobal ? { isGlobal: true } : {}),
          ...(isAdminVault ? { isAdminVault: true } : {}),
          createdAt: now,
          updatedAt: now,
        };
        await nodes.insertOne(newNode);
        savedNodes.push(newNode);
      }
    }

    const usedBytes = await recalculateUserUsage(targetOwnerId);
    return NextResponse.json({ nodes: savedNodes, usedBytes }, { status: 201 });
  } catch (err) {
    console.error('POST /api/files/upload error:', err);
    return NextResponse.json({ error: 'Upload fehlgeschlagen.' }, { status: 500 });
  }
}
