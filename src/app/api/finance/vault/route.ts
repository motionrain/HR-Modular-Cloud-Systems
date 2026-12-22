import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { getCollections } from '@/lib/db';
import { sanitizeFileName } from '@/lib/access';
import { saveFileBuffer } from '@/lib/storage';
import { recordActivity } from '@/lib/activity';
import {
  ADMIN_VAULT_DOCUMENTS_FOLDER,
  ADMIN_VAULT_OWNER_ID,
  ADMIN_VAULT_ROOT_ID,
  AdminVaultCategory,
  buildVaultRelativeFolderPath,
  ensureAdminVaultStructure,
  ensureAdminVaultTargetFolder,
} from '@/lib/admin-vault';
import { CloudNode } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canUseFinanceVault) {
      return NextResponse.json(
        { error: 'Nur Administratoren haben Zugriff auf den Admin-Tresor.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const yearFilter = (searchParams.get('year') || 'all').trim();
    const categoryFilter = (searchParams.get('category') || 'all').trim();
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    await ensureAdminVaultStructure();
    const { nodes, financeEntries } = await getCollections();

    const allVaultNodes = await nodes
      .find({
        $or: [
          { isAdminVault: true },
          { ownerId: ADMIN_VAULT_OWNER_ID },
          { ancestors: ADMIN_VAULT_ROOT_ID },
        ],
      })
      .toArray();

    const folderById = new Map<string, CloudNode>();
    for (const n of allVaultNodes) {
      if (n.type === 'folder') folderById.set(n._id, n);
    }

    const fileNodes = allVaultNodes
      .filter((n) => n.type === 'file')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const fileIds = fileNodes.map((f) => f._id);
    const linkedEntries =
      fileIds.length > 0
        ? await financeEntries.find({ attachmentNodeId: { $in: fileIds } }).toArray()
        : [];
    const entryByNodeId = new Map(
      linkedEntries.map((e) => [
        e.attachmentNodeId!,
        {
          _id: e._id,
          receiptNumber: e.receiptNumber,
          title: e.title,
          amountGross: e.amountGross,
          date: e.date,
          type: e.type,
          status: e.status,
        },
      ])
    );

    const items = fileNodes
      .map((node) => {
        const folderPath = buildVaultRelativeFolderPath(node, folderById);
        const category: AdminVaultCategory = folderPath.startsWith(ADMIN_VAULT_DOCUMENTS_FOLDER)
          ? 'document'
          : 'receipt';
        const linkedEntry = entryByNodeId.get(node._id) || null;
        const yearMatch =
          folderPath.match(/\b(20\d{2})\b/)?.[1] ||
          node.name.match(/\b(20\d{2})\b/)?.[1] ||
          node.createdAt.slice(0, 4);

        return {
          node,
          folderPath,
          category,
          year: yearMatch,
          linkedEntry,
        };
      })
      .filter((item) => {
        if (yearFilter !== 'all' && item.year !== yearFilter) return false;
        if (categoryFilter === 'receipt' && item.category !== 'receipt') return false;
        if (categoryFilter === 'document' && item.category !== 'document') return false;
        if (q) {
          const hay = `${item.node.name} ${item.folderPath} ${item.linkedEntry?.receiptNumber || ''} ${item.linkedEntry?.title || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    const stats = {
      totalFiles: items.length,
      totalBytes: items.reduce((s, it) => s + (it.node.size || 0), 0),
      linkedCount: items.filter((it) => Boolean(it.linkedEntry)).length,
      unlinkedCount: items.filter((it) => !it.linkedEntry && it.category === 'receipt').length,
      receiptCount: items.filter((it) => it.category === 'receipt').length,
      documentCount: items.filter((it) => it.category === 'document').length,
    };

    return NextResponse.json(
      { items, stats },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/finance/vault error:', err);
    return NextResponse.json(
      { error: 'Admin-Tresor konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canUseFinanceVault) {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Belege im Admin-Tresor ablegen.' },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Keine gueltige Belegdatei uebermittelt.' }, { status: 400 });
    }
    if (file.size > 35 * 1024 * 1024) {
      return NextResponse.json({ error: 'Datei ueberschreitet das Limit von 35 MB.' }, { status: 413 });
    }

    const rawCategory = String(formData.get('category') || 'receipt').trim();
    const category: AdminVaultCategory = rawCategory === 'document' ? 'document' : 'receipt';
    const rawDate = String(formData.get('date') || '').trim();
    const dateYmd = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const rawTitle = String(formData.get('title') || '').trim();
    const entryId = String(formData.get('entryId') || '').trim() || null;

    const { folder, folderPath } = await ensureAdminVaultTargetFolder(category, dateYmd);

    const origName = sanitizeFileName(file.name || 'Beleg.pdf');
    const extMatch = origName.match(/(\.[a-z0-9]{2,5})$/i);
    const ext = extMatch
      ? extMatch[1].toLowerCase()
      : file.type === 'application/pdf'
      ? '.pdf'
      : '.jpg';

    let finalName = origName;
    if (rawTitle) {
      const cleanTitle = sanitizeFileName(rawTitle).replace(/\s+/g, '_').slice(0, 80);
      finalName = `${dateYmd}_${cleanTitle}${ext}`;
    } else if (!/^\d{4}-\d{2}-\d{2}_/.test(origName)) {
      const prefix = category === 'receipt' ? 'Beleg' : 'Dokument';
      finalName = `${dateYmd}_${prefix}_${origName.replace(/\.[^.]+$/, '').slice(0, 50)}${ext}`;
    }

    const { nodes, financeEntries } = await getCollections();
    const duplicate = await nodes.findOne({
      parentId: folder._id,
      ownerId: ADMIN_VAULT_OWNER_ID,
      name: finalName,
      type: 'file',
    });
    if (duplicate) {
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
      finalName = finalName.replace(/(\.[^.]+)$/, `_${stamp}$1`);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const storageKey = await saveFileBuffer(buffer);
    const now = new Date().toISOString();

    const newNode: CloudNode = {
      _id: crypto.randomUUID(),
      name: finalName,
      type: 'file',
      ownerId: ADMIN_VAULT_OWNER_ID,
      parentId: folder._id,
      ancestors: [...(folder.ancestors || []), folder._id],
      mimeType: file.type || (ext === '.pdf' ? 'application/pdf' : 'image/jpeg'),
      size: buffer.length,
      storageKey,
      version: 1,
      isAdminVault: true,
      createdAt: now,
      updatedAt: now,
    };

    await nodes.insertOne(newNode);

    let linkedEntryId: string | null = null;
    if (entryId) {
      const targetEntry = await financeEntries.findOne({ _id: entryId });
      if (targetEntry) {
        await financeEntries.updateOne(
          { _id: entryId },
          {
            $set: {
              attachmentNodeId: newNode._id,
              attachmentNodeName: newNode.name,
              attachmentIsAdminVault: true,
              updatedAt: now,
            },
          }
        );
        linkedEntryId = entryId;
      }
    }

    await recordActivity({
      action: 'finance_vault_upload',
      actor: user,
      details: `${category === 'receipt' ? 'Finanzbeleg' : 'Vereinsdokument'} „${newNode.name}“ im Admin-Tresor (${folderPath}) gespeichert.`,
    });

    return NextResponse.json(
      { node: newNode, folderPath, linkedEntryId },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/finance/vault error:', err);
    return NextResponse.json(
      { error: 'Beleg konnte nicht im Admin-Tresor gespeichert werden.' },
      { status: 500 }
    );
  }
}
