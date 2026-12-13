import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { pushImapFlagChange } from '@/lib/jmap';

const patchMailSchema = z.object({
  read: z.boolean().optional(),
  starred: z.boolean().optional(),
  folder: z.enum(['inbox', 'sent', 'drafts', 'trash']).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const parsed = patchMailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ungueltige Aenderung' }, { status: 400 });
  }

  const { mailMessages } = await getCollections();
  const existing = await mailMessages.findOne({ _id: id, ownerId: user._id });
  if (!existing) {
    return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });
  }

  await mailMessages.updateOne({ _id: id, ownerId: user._id }, { $set: parsed.data });

  // Status auch zum externen IMAP-Server synchronisieren
  void pushImapFlagChange(user._id, existing, {
    read: parsed.data.read,
    starred: parsed.data.starred,
    deleted: parsed.data.folder === 'trash' ? true : undefined,
  });

  const updated = await mailMessages.findOne({ _id: id, ownerId: user._id });
  return NextResponse.json({ message: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const permanent = searchParams.get('permanent') === '1';

  const { mailMessages } = await getCollections();
  const existing = await mailMessages.findOne({ _id: id, ownerId: user._id });
  if (!existing) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

  if (permanent || existing.folder === 'trash') {
    await mailMessages.deleteOne({ _id: id, ownerId: user._id });
  } else {
    await mailMessages.updateOne({ _id: id, ownerId: user._id }, { $set: { folder: 'trash' } });
  }
  void pushImapFlagChange(user._id, existing, { deleted: true });
  return NextResponse.json({ ok: true });
}
