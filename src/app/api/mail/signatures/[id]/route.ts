import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';

export const dynamic = 'force-dynamic';

const patchSignatureSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  html: z.string().max(400_000).optional(),
  accountId: z.string().trim().min(1).optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSignatureSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Signaturdaten' }, { status: 400 });
    }

    const { mailSignatures } = await getCollections();
    const existing = await mailSignatures.findOne({ _id: id, ownerId: user._id });
    if (!existing) {
      return NextResponse.json({ error: 'Signatur nicht gefunden' }, { status: 404 });
    }

    const nextAccountId = parsed.data.accountId ?? existing.accountId;
    if (parsed.data.isDefault === true) {
      await mailSignatures.updateMany(
        { ownerId: user._id, accountId: nextAccountId, _id: { $ne: id } },
        { $set: { isDefault: false } }
      );
    }

    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    await mailSignatures.updateOne({ _id: id, ownerId: user._id }, { $set: updates });
    const updated = await mailSignatures.findOne({ _id: id, ownerId: user._id });
    return NextResponse.json({ signature: updated });
  } catch (err) {
    console.error('PATCH /api/mail/signatures/[id] error:', err);
    return NextResponse.json({ error: 'Signatur konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { mailSignatures } = await getCollections();
    const res = await mailSignatures.deleteOne({ _id: id, ownerId: user._id });
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: 'Signatur nicht gefunden' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/mail/signatures/[id] error:', err);
    return NextResponse.json({ error: 'Signatur konnte nicht geloescht werden.' }, { status: 500 });
  }
}
