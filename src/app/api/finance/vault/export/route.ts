import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { getCollections } from '@/lib/db';
import { getFileDiskPath } from '@/lib/storage';
import { createZipBuffer, ZipInputEntry } from '@/lib/zip';
import { recordActivity } from '@/lib/activity';
import {
  ADMIN_VAULT_DOCUMENTS_FOLDER,
  ADMIN_VAULT_OWNER_ID,
  ADMIN_VAULT_ROOT_ID,
  buildVaultRelativeFolderPath,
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
        { error: 'Nur Administratoren duerfen den Admin-Tresor exportieren.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const yearFilter = (searchParams.get('year') || 'all').trim();
    const categoryFilter = (searchParams.get('category') || 'all').trim();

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

    const fileNodes = allVaultNodes.filter((n) => n.type === 'file' && n.storageKey);
    const linkedEntries =
      fileNodes.length > 0
        ? await financeEntries
            .find({ attachmentNodeId: { $in: fileNodes.map((f) => f._id) } })
            .toArray()
        : [];
    const entryByNodeId = new Map(linkedEntries.map((e) => [e.attachmentNodeId!, e]));

    const zipEntries: ZipInputEntry[] = [];
    const csvRows: string[] = [
      'Beleg-Nr.;Datum;Typ;Titel;Betrag_EUR;Kategorie;Ordner;Dateiname',
    ];

    for (const file of fileNodes) {
      const folderPath = buildVaultRelativeFolderPath(file, folderById);
      const isDoc = folderPath.startsWith(ADMIN_VAULT_DOCUMENTS_FOLDER);
      if (categoryFilter === 'receipt' && isDoc) continue;
      if (categoryFilter === 'document' && !isDoc) continue;

      const fileYear =
        folderPath.match(/\b(20\d{2})\b/)?.[1] ||
        file.name.match(/\b(20\d{2})\b/)?.[1] ||
        file.createdAt.slice(0, 4);
      if (yearFilter !== 'all' && fileYear !== yearFilter) continue;

      const diskPath = getFileDiskPath(file.storageKey!);
      if (!fs.existsSync(diskPath)) continue;

      const zipSubPath = `${folderPath.replace(/\s*\/\s*/g, '/')}/${file.name}`;
      zipEntries.push({ name: zipSubPath, filePath: diskPath });

      const entry = entryByNodeId.get(file._id);
      const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
      csvRows.push(
        [
          esc(entry?.receiptNumber || '-'),
          esc(entry?.date || file.createdAt.slice(0, 10)),
          esc(
            entry
              ? entry.type === 'income'
                ? 'Einnahme'
                : 'Ausgabe'
              : isDoc
              ? 'Dokument'
              : 'Ohne Buchung'
          ),
          esc(entry?.title || file.name),
          esc(entry ? entry.amountGross.toFixed(2).replace('.', ',') : ''),
          esc(entry?.categoryName || (isDoc ? 'Dokumente' : 'Finanzbelege')),
          esc(folderPath),
          esc(file.name),
        ].join(';')
      );
    }

    const csvContent = '\uFEFF' + csvRows.join('\r\n');
    zipEntries.unshift({
      name: `Beleg-Index_${yearFilter}.csv`,
      data: Buffer.from(csvContent, 'utf-8'),
    });

    const zipBuf = createZipBuffer(zipEntries);
    const filename = `Admin-Tresor_${yearFilter}_${new Date().toISOString().slice(0, 10)}.zip`;

    await recordActivity({
      action: 'finance_vault_export',
      actor: user,
      details: `Admin-Tresor Export (${yearFilter}, ${Math.max(0, zipEntries.length - 1)} Dateien) als ZIP heruntergeladen.`,
    });

    return new NextResponse(new Uint8Array(zipBuf), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('GET /api/finance/vault/export error:', err);
    return NextResponse.json({ error: 'ZIP-Export fehlgeschlagen.' }, { status: 500 });
  }
}
