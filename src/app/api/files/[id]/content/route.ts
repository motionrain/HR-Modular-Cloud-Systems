import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess, hasAtLeastPermission } from '@/lib/access';
import {
  checkQuotaAllowed,
  deleteFileFromDisk,
  recalculateUserUsage,
  saveFileBuffer,
} from '@/lib/storage';

const saveContentSchema = z.object({
  content: z.string().max(2_000_000, 'Textdatei zu gross fuer Browser-Editor (max. 2 MB)'),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { node, permission } = await getNodeAccess(user._id, user.role, id);
    if (!node || node.type !== 'file' || !hasAtLeastPermission(permission, 'edit')) {
      return NextResponse.json({ error: 'Keine Schreibberechtigung fuer diese Datei' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = saveContentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltiger Dateiinhalt' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(parsed.data.content, 'utf-8');
    const delta = Math.max(0, buffer.length - (node.size || 0));
    const quota = await checkQuotaAllowed(node.ownerId, delta);
    if (!quota.allowed) {
      return NextResponse.json({ error: 'Speicherlimit erreicht' }, { status: 413 });
    }

    const newStorageKey = await saveFileBuffer(buffer);
    const oldStorageKey = node.storageKey;
    const now = new Date().toISOString();
    const nextVersion = (node.version || 1) + 1;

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
    await recalculateUserUsage(node.ownerId);

    const updated = await nodes.findOne({ _id: node._id });
    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('PUT /api/files/[id]/content error:', err);
    return NextResponse.json({ error: 'Textdatei konnte nicht gespeichert werden' }, { status: 500 });
  }
}
