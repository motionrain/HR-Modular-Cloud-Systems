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

const MIME_MAP: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  xls: 'application/vnd.ms-excel',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  deckcraft: 'application/octet-stream',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  rtf: 'application/rtf',
  pdf: 'application/pdf',
  png: 'image/png',
  csv: 'text/csv; charset=utf-8',
  tsv: 'text/tab-separated-values; charset=utf-8',
  html: 'text/html; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  tex: 'application/x-tex',
  json: 'application/json; charset=utf-8',
  scjson: 'application/json; charset=utf-8',
};

function guessMime(name: string): string {
  const ext = name.toLowerCase().split('.').pop() || '';
  return MIME_MAP[ext] || 'application/octet-stream';
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    // Schreibpruefung erfolgt zielabhaengig (Globaler Ordner vs. Privat)

    const { searchParams } = new URL(req.url);
    const rawName = searchParams.get('name') || 'Book.xlsx';
    const parentIdParam = searchParams.get('parentId');
    const parentId =
      parentIdParam && parentIdParam !== 'null' && parentIdParam.trim() !== ''
        ? parentIdParam.trim()
        : null;

    const cleanName = sanitizeFileName(rawName);
    if (!cleanName) return NextResponse.json({ error: 'Ungueltiger Dateiname' }, { status: 400 });

    const buffer = Buffer.from(await req.arrayBuffer());
    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Keine Dateidaten uebermittelt' }, { status: 400 });
    }

    let ancestors: string[] = [];
    let targetOwnerId = user._id;
    let isGlobal = false;
    let isAdminVault = false;

    if (parentId === ADMIN_VAULT_ROOT_ID) {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen im Admin-Tresor speichern.' }, { status: 403 });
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
        return NextResponse.json({ error: 'Keine Schreibrechte im Globalen Ordner' }, { status: 403 });
      }
      const rootNode = await ensureGlobalFolderRoot(cfg);
      ancestors = [rootNode._id];
      targetOwnerId = GLOBAL_FOLDER_OWNER_ID;
      isGlobal = true;
    } else if (parentId) {
      const access = await getNodeAccess(user._id, user.role, parentId);
      if (!access.node || access.node.type !== 'folder' || !hasAtLeastPermission(access.permission, 'edit')) {
        return NextResponse.json({ error: 'Keine Schreibrechte im Zielordner' }, { status: 403 });
      }
      isAdminVault = isAdminVaultNode(access.node);
      if (isAdminVault && user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen im Admin-Tresor speichern.' }, { status: 403 });
      }
      isGlobal = !isAdminVault && isGlobalNode(access.node);
      if (isGlobal && !canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Schreibrechte im Globalen Ordner' }, { status: 403 });
      }
      if (!isGlobal && user.role !== 'admin' && !user.permissions.canUpload) {
        return NextResponse.json({ error: 'Keine Schreibberechtigung.' }, { status: 403 });
      }
      ancestors = [...(access.node.ancestors || []), access.node._id];
      targetOwnerId = isAdminVault ? ADMIN_VAULT_OWNER_ID : isGlobal ? GLOBAL_FOLDER_OWNER_ID : access.node.ownerId;
    } else if (user.role !== 'admin' && !user.permissions.canUpload) {
      return NextResponse.json({ error: 'Keine Schreibberechtigung.' }, { status: 403 });
    }

    const { nodes } = await getCollections();
    const existing = await nodes.findOne({
      ownerId: targetOwnerId,
      parentId,
      name: cleanName,
      type: 'file',
    });

    const delta = existing ? Math.max(0, buffer.length - (existing.size || 0)) : buffer.length;
    const quota = await checkQuotaAllowed(targetOwnerId, delta);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Speicherlimit ueberschritten (${formatBytes(quota.usedBytes)} / ${formatBytes(quota.quotaBytes)}).`,
        },
        { status: 413 }
      );
    }

    const storageKey = await saveFileBuffer(buffer);
    const now = new Date().toISOString();
    const mimeType = guessMime(cleanName);

    if (existing) {
      const oldKey = existing.storageKey;
      const nextVersion = (existing.version || 1) + 1;
      await nodes.updateOne(
        { _id: existing._id },
        {
          $set: { size: buffer.length, mimeType, storageKey, version: nextVersion, updatedAt: now },
        }
      );
      await deleteFileFromDisk(oldKey);
      const usedBytes = await recalculateUserUsage(targetOwnerId);
      const updated = await nodes.findOne({ _id: existing._id });
      return NextResponse.json({ node: updated, usedBytes, replaced: true });
    }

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
    const usedBytes = await recalculateUserUsage(targetOwnerId);
    return NextResponse.json({ node: newNode, usedBytes, replaced: false }, { status: 201 });
  } catch (err) {
    console.error('POST /api/files/save-binary error:', err);
    return NextResponse.json({ error: 'Datei konnte nicht gespeichert werden.' }, { status: 500 });
  }
}
