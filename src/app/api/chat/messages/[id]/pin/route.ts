import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const { id } = await context.params;
    const { messages, channels } = await getCollections();
    const msg = await messages.findOne({ _id: id });
    if (!msg) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

    const channel = await channels.findOne({ _id: msg.channelId });
    if (!channel || (!channel.isPublic && !channel.members.includes(user._id))) {
      return NextResponse.json({ error: 'Kein Zugriff auf diesen Kanal' }, { status: 403 });
    }

    const nextPinned = !Boolean(msg.pinned);
    const update = nextPinned
      ? {
          pinned: true,
          pinnedAt: new Date().toISOString(),
          pinnedBy: user._id,
          pinnedByName: user.profile.displayName || user.username,
        }
      : {
          pinned: false,
          pinnedAt: null,
          pinnedBy: null,
          pinnedByName: null,
        };

    await messages.updateOne({ _id: msg._id }, { $set: update });
    publishRealtimeEvent({ topic: 'chat', action: 'message_pinned', actorId: user._id, channelId: msg.channelId, targetUserIds: !channel.isPublic ? channel.members : null });
    return NextResponse.json(update);
  } catch (err) {
    console.error('POST /api/chat/messages/[id]/pin error:', err);
    return NextResponse.json({ error: 'Anpinnen fehlgeschlagen' }, { status: 500 });
  }
}
