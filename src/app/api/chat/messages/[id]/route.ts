import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatMuteUntilDe, getEffectiveChatMuteStatus } from '@/lib/chat-moderation';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';

const editMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Nachricht darf nicht leer sein.')
    .max(4000, 'Nachricht darf maximal 4000 Zeichen lang sein.'),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const muteStatus = getEffectiveChatMuteStatus(user);
    if (muteStatus.isMuted) {
      return NextResponse.json(
        {
          error: `Du bist derzeit im Chat stummgeschaltet (${formatMuteUntilDe(muteStatus.mutedUntil)}) und kannst keine Nachrichten bearbeiten.`,
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = editMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültiger Nachrichtentext' },
        { status: 400 }
      );
    }

    const { messages, channels } = await getCollections();
    const msg = await messages.findOne({ _id: id });
    if (!msg) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

    // Strikte Regel: Nur der eigene Absender darf seinen Text nachtraeglich bearbeiten
    if (msg.senderId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur deine eigenen Nachrichten bearbeiten.' },
        { status: 403 }
      );
    }

    const editedAt = new Date().toISOString();
    await messages.updateOne(
      { _id: msg._id },
      {
        $set: {
          content: parsed.data.content,
          editedAt,
        },
      }
    );

    const updated = await messages.findOne({ _id: msg._id });
    const ch = await channels.findOne({ _id: msg.channelId });
    const targetUserIds = ch && !ch.isPublic ? ch.members : null;

    publishRealtimeEvent({
      topic: 'chat',
      action: 'message_edited',
      actorId: user._id,
      channelId: msg.channelId,
      targetUserIds,
      message: updated,
    });

    return NextResponse.json({ ok: true, message: updated });
  } catch (err) {
    console.error('PATCH /api/chat/messages/[id] error:', err);
    return NextResponse.json(
      { error: 'Nachricht konnte nicht bearbeitet werden.' },
      { status: 500 }
    );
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
    const { messages } = await getCollections();
    const msg = await messages.findOne({ _id: id });
    if (!msg) return NextResponse.json({ error: 'Nachricht nicht gefunden' }, { status: 404 });

    const delEff = await getEffectivePermissionsForUser(user);
    if (msg.senderId !== user._id && !delEff.capabilities.canModerateChat) {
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
