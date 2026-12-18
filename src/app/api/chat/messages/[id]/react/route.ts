import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { ChatReaction } from '@/types';

const reactSchema = z.object({
  emoji: z.string().min(1).max(16),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = reactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltiges Emoji' }, { status: 400 });
    }
    const emoji = parsed.data.emoji.trim();

    const { id } = await context.params;
    const { messages, channels } = await getCollections();
    const msg = await messages.findOne({ _id: id });
    if (!msg) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

    const channel = await channels.findOne({ _id: msg.channelId });
    if (!channel || (!channel.isPublic && !channel.members.includes(user._id))) {
      return NextResponse.json({ error: 'Kein Zugriff auf diesen Kanal' }, { status: 403 });
    }

    const current: ChatReaction[] = Array.isArray(msg.reactions)
      ? msg.reactions.map((r) => ({ emoji: r.emoji, userIds: [...(r.userIds || [])] }))
      : [];

    const existing = current.find((r) => r.emoji === emoji);
    if (existing) {
      if (existing.userIds.includes(user._id)) {
        existing.userIds = existing.userIds.filter((uid) => uid !== user._id);
      } else {
        existing.userIds.push(user._id);
      }
    } else {
      current.push({ emoji, userIds: [user._id] });
    }

    const cleaned = current.filter((r) => r.userIds.length > 0);
    await messages.updateOne({ _id: msg._id }, { $set: { reactions: cleaned } });

    publishRealtimeEvent({ topic: 'chat', action: 'message_reacted', actorId: user._id, channelId: msg.channelId, targetUserIds: !channel.isPublic ? channel.members : null });
    return NextResponse.json({ reactions: cleaned });
  } catch (err) {
    console.error('POST /api/chat/messages/[id]/react error:', err);
    return NextResponse.json({ error: 'Reaktion konnte nicht gespeichert werden' }, { status: 500 });
  }
}
