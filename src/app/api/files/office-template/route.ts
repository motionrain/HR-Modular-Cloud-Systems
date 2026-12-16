import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess, hasAtLeastPermission, sanitizeFileName } from '@/lib/access';
import {
  checkQuotaAllowed,
  formatBytes,
  recalculateUserUsage,
  saveFileBuffer,
} from '@/lib/storage';
import {
  CREATABLE_DOC_FORMATS,
  CreatableDocFormat,
  createDocumentBuffer,
} from '@/lib/odf-templates';
import { CloudNode } from '@/types';
import { ensureGlobalFolderRoot, getGlobalFolderSettings, GLOBAL_FOLDER_OWNER_ID, GLOBAL_FOLDER_ROOT_ID, isGlobalNode } from '@/lib/global-folder';
import { ADMIN_VAULT_OWNER_ID, ADMIN_VAULT_ROOT_ID, ensureAdminVaultStructure, isAdminVaultNode } from '@/lib/admin-vault';
import { canWriteGlobalFolder } from '@/lib/roles';

const createDocSchema = z.object({
  name: z.string().min(1, 'Dateiname erforderlich').max(140),
  format: z.enum(['docx', 'xlsx', 'pptx', 'odt', 'ods', 'txt', 'md']),
  parentId: z.string().nullable().optional(),
  initialContent: z.string().max(250000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    // Pruefung ob Schreiben erlaubt ist folgt nach Auswertung des Zielordners (Globaler Ordner vs. Privat)

    const body = await req.json();
    const parsed = createDocSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Dokumentdaten' },
        { status: 400 }
      );
    }

    const format: CreatableDocFormat = parsed.data.format;
    const formatMeta = CREATABLE_DOC_FORMATS[format];

    if (formatMeta.isOffice && user.role !== 'admin' && !user.permissions.canUseOffice) {
      return NextResponse.json({ error: 'Dein Konto hat keine Office-Berechtigung.' }, { status: 403 });
    }

    const parentId = parsed.data.parentId || null;
    let cleanBase = sanitizeFileName(parsed.data.name)
      .replace(/\.(docx|xlsx|pptx|odt|ods|txt|md)$/i, '')
      .trim();
    if (!cleanBase) cleanBase = formatMeta.defaultBaseName;

    const finalFileName = `${cleanBase}${formatMeta.extension}`;

    let ancestors: string[] = [];
    let targetOwnerId = user._id;
    let isGlobal = false;
    let isAdminVault = false;

    if (parentId === ADMIN_VAULT_ROOT_ID) {
      if (user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur Administratoren duerfen im Admin-Tresor Dokumente erstellen.' }, { status: 403 });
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
        return NextResponse.json({ error: 'Keine Berechtigung zum Erstellen im Globalen Ordner.' }, { status: 403 });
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
        return NextResponse.json({ error: 'Nur Administratoren duerfen im Admin-Tresor Dokumente erstellen.' }, { status: 403 });
      }
      isGlobal = !isAdminVault && isGlobalNode(access.node);
      if (isGlobal && !canWriteGlobalFolder(user.role, user.permissions)) {
        return NextResponse.json({ error: 'Keine Berechtigung zum Erstellen im Globalen Ordner.' }, { status: 403 });
      }
      if (!isGlobal && user.role !== 'admin' && !user.permissions.canUpload) {
        return NextResponse.json({ error: 'Keine Schreibberechtigung in der Datei-Ablage.' }, { status: 403 });
      }
      ancestors = [...(access.node.ancestors || []), access.node._id];
      targetOwnerId = isAdminVault ? ADMIN_VAULT_OWNER_ID : isGlobal ? GLOBAL_FOLDER_OWNER_ID : access.node.ownerId;
    } else if (user.role !== 'admin' && !user.permissions.canUpload) {
      return NextResponse.json({ error: 'Keine Schreibberechtigung in der Datei-Ablage.' }, { status: 403 });
    }

    const { nodes } = await getCollections();
    const existing = await nodes.findOne({
      ownerId: targetOwnerId,
      parentId,
      name: finalFileName,
      type: 'file',
    });

    if (existing) {
      return NextResponse.json(
        { error: `Eine Datei mit dem Namen „${finalFileName}“ existiert in diesem Ordner bereits.` },
        { status: 409 }
      );
    }

    const creator = user.profile.displayName || user.username;
    const docBuffer = await createDocumentBuffer(format, cleanBase, creator, parsed.data.initialContent);

    const quotaCheck = await checkQuotaAllowed(targetOwnerId, docBuffer.length);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `Speicherlimit erreicht! Belegt: ${formatBytes(quotaCheck.usedBytes)} / Limit: ${formatBytes(quotaCheck.quotaBytes)}.`,
        },
        { status: 413 }
      );
    }

    const storageKey = await saveFileBuffer(docBuffer);
    const now = new Date().toISOString();

    const newNode: CloudNode = {
      _id: crypto.randomUUID(),
      name: finalFileName,
      type: 'file',
      ownerId: targetOwnerId,
      parentId,
      ancestors,
      mimeType: formatMeta.mimeType,
      size: docBuffer.length,
      storageKey,
      version: 1,
      ...(isGlobal ? { isGlobal: true } : {}),
      ...(isAdminVault ? { isAdminVault: true } : {}),
      createdAt: now,
      updatedAt: now,
    };

    await nodes.insertOne(newNode);
    const usedBytes = await recalculateUserUsage(targetOwnerId);

    return NextResponse.json(
      {
        node: newNode,
        isOffice: formatMeta.isOffice,
        supportsWordCraft: formatMeta.supportsWordCraft,
        supportsGridCraft: formatMeta.supportsGridCraft,
        supportsDeckCraft: formatMeta.supportsDeckCraft,
        wordcraftUrl: formatMeta.supportsWordCraft ? `/wordcraft/${encodeURIComponent(newNode._id)}` : null,
        gridcraftUrl: formatMeta.supportsGridCraft ? `/gridcraft/${encodeURIComponent(newNode._id)}` : null,
        deckcraftUrl: formatMeta.supportsDeckCraft ? `/deckcraft/${encodeURIComponent(newNode._id)}` : null,
        usedBytes,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/files/office-template error:', err);
    return NextResponse.json({ error: 'Dokument konnte nicht erstellt werden.' }, { status: 500 });
  }
}
