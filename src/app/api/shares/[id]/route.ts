import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { shares } = await getCollections();
    const share = await shares.findOne({ _id: id });
    if (!share) return NextResponse.json({ error: 'Freigabe nicht gefunden' }, { status: 404 });

    if (share.ownerId !== user._id && user.role !== 'admin') {
      return NextResponse.json({ error: 'Keine Berechtigung' }, { status: 403 });
    }

    await shares.deleteOne({ _id: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/shares/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
