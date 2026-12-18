import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { messages } = await getCollections();
    const msg = await messages.findOne({ _id: id });
    if (!msg) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

    if (msg.senderId !== user._id && user.role !== 'admin') {
      return NextResponse.json({ error: 'Du kannst nur eigene Nachrichten loeschen' }, { status: 403 });
    }

    await messages.deleteOne({ _id: msg._id });
    publishRealtimeEvent({ topic: 'chat', action: 'message_deleted', actorId: user._id, channelId: msg.channelId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/chat/messages/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
