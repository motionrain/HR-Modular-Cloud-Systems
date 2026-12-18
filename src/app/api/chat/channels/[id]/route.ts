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
    const { channels, messages } = await getCollections();
    const channel = await channels.findOne({ _id: id });
    if (!channel) {
      return NextResponse.json({ error: 'Kanal nicht gefunden' }, { status: 404 });
    }

    if (!channel.isDirect && channel.name.toLowerCase() === 'allgemein') {
      return NextResponse.json(
        { error: 'Der Standard-Kanal #Allgemein kann nicht geloescht werden.' },
        { status: 400 }
      );
    }

    const allowed =
      user.role === 'admin' ||
      channel.createdBy === user._id ||
      (channel.isDirect && channel.members.includes(user._id));

    if (!allowed) {
      return NextResponse.json({ error: 'Keine Berechtigung zum Loeschen dieses Kanals' }, { status: 403 });
    }

    await Promise.all([
      messages.deleteMany({ channelId: channel._id }),
      channels.deleteOne({ _id: channel._id }),
    ]);

    publishRealtimeEvent({ topic: 'chat', action: 'channel_deleted', actorId: user._id, channelId: channel._id, targetUserIds: channel.isDirect ? channel.members : null });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/chat/channels/[id] error:', err);
    return NextResponse.json({ error: 'Kanal konnte nicht geloescht werden' }, { status: 500 });
  }
}
