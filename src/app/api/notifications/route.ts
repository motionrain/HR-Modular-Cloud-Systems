import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getUnreadChatSummary, markChatChannelRead } from '@/lib/notifications';
import { ensureDeployMonitorStarted } from '@/lib/deploy-monitor';

export const dynamic = 'force-dynamic';

const markReadSchema = z.object({
  action: z.enum(['mark_one', 'mark_all', 'mark_chat_channel', 'mark_all_chat', 'clear_read']),
  notificationId: z.string().optional(),
  channelId: z.string().optional(),
});

export async function GET() {
  try {
    ensureDeployMonitorStarted();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { userNotifications } = await getCollections();
    const [notifications, unreadNotificationCount, chatSummary] = await Promise.all([
      userNotifications
        .find({ userId: user._id })
        .sort({ read: 1, createdAt: -1 })
        .limit(40)
        .toArray(),
      userNotifications.countDocuments({ userId: user._id, read: false }),
      getUnreadChatSummary(user),
    ]);

    const totalBadgeCount = unreadNotificationCount + chatSummary.totalUnread;

    return NextResponse.json(
      {
        notifications,
        unreadNotificationCount,
        unreadChatChannels: chatSummary.channels,
        unreadChatTotal: chatSummary.totalUnread,
        totalBadgeCount,
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/notifications error:', err);
    return NextResponse.json(
      { error: 'Benachrichtigungen konnten nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = markReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Aktion' }, { status: 400 });
    }

    const d = parsed.data;
    const { userNotifications, channels } = await getCollections();
    const now = new Date().toISOString();

    if (d.action === 'mark_one' && d.notificationId) {
      await userNotifications.updateOne(
        { _id: d.notificationId, userId: user._id },
        { $set: { read: true, readAt: now } }
      );
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'mark_chat_channel' && d.channelId) {
      await markChatChannelRead(user._id, d.channelId);
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'mark_all_chat') {
      const visibleChannels = await channels
        .find({ $or: [{ isPublic: true }, { members: user._id }] })
        .toArray();
      await Promise.all(visibleChannels.map((ch) => markChatChannelRead(user._id, ch._id)));
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'mark_all') {
      await userNotifications.updateMany(
        { userId: user._id, read: false },
        { $set: { read: true, readAt: now } }
      );
      const visibleChannels = await channels
        .find({ $or: [{ isPublic: true }, { members: user._id }] })
        .toArray();
      await Promise.all(visibleChannels.map((ch) => markChatChannelRead(user._id, ch._id)));
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'clear_read') {
      await userNotifications.deleteMany({ userId: user._id, read: true });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/notifications error:', err);
    return NextResponse.json(
      { error: 'Benachrichtigung konnte nicht aktualisiert werden.' },
      { status: 500 }
    );
  }
}
