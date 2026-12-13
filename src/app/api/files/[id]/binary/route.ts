import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess, hasAtLeastPermission } from '@/lib/access';
import {
  checkQuotaAllowed,
  deleteFileFromDisk,
  formatBytes,
  recalculateUserUsage,
  saveFileBuffer,
} from '@/lib/storage';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const isAutoSave = searchParams.get('autosave') === '1';

    const { node, permission } = await getNodeAccess(user._id, user.role, id);
    if (!node || node.type !== 'file' || !hasAtLeastPermission(permission, 'edit')) {
      return NextResponse.json({ error: 'Keine Schreibberechtigung fuer diese Datei.' }, { status: 403 });
    }

    const arrayBuffer = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Leere Datei kann nicht gespeichert werden.' }, { status: 400 });
    }

    const delta = Math.max(0, buffer.length - (node.size || 0));
    const quota = await checkQuotaAllowed(node.ownerId, delta);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Speicherlimit erreicht (${formatBytes(quota.usedBytes)} / ${formatBytes(quota.quotaBytes)}).`,
        },
        { status: 413 }
      );
    }

    const newStorageKey = await saveFileBuffer(buffer);
    const oldStorageKey = node.storageKey;
    const now = new Date().toISOString();
    // AutoSave schreibt nahtlos in die aktive Version; manuelles Speichern zaehlt die Version hoch
    const nextVersion = isAutoSave ? (node.version || 1) : (node.version || 1) + 1;

    const { nodes } = await getCollections();
    await nodes.updateOne(
      { _id: node._id },
      {
        $set: {
          storageKey: newStorageKey,
          size: buffer.length,
          version: nextVersion,
          updatedAt: now,
        },
      }
    );

    await deleteFileFromDisk(oldStorageKey);
    const usedBytes = await recalculateUserUsage(node.ownerId);
    const updated = await nodes.findOne({ _id: node._id });

    return NextResponse.json({ node: updated, usedBytes, autosave: isAutoSave });
  } catch (err) {
    console.error('PUT /api/files/[id]/binary error:', err);
    return NextResponse.json({ error: 'Binaeres Speichern fehlgeschlagen.' }, { status: 500 });
  }
}
