import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ChatChannel } from '@/types';
import { getUnreadChatSummary } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';

const createChannelSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('channel'),
    name: z.string().min(2, 'Kanalname muss mindestens 2 Zeichen haben').max(50),
    description: z.string().max(160).optional().default(''),
  }),
  z.object({
    mode: z.literal('direct'),
    targetUserId: z.string().min(1, 'Zielbenutzer erforderlich'),
  }),
]);

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const { channels, users, messages } = await getCollections();

    const [visibleChannels, allActiveUsers] = await Promise.all([
      channels
        .find({
          $or: [{ isPublic: true }, { members: user._id }],
        })
        .sort({ isDirect: 1, createdAt: 1 })
        .toArray(),
      users
        .find({ active: true })
        .sort({ username: 1 })
        .toArray(),
    ]);

    const userMap = new Map(allActiveUsers.map((u) => [u._id, u]));

    // Letzte Nachricht pro Kanal fuer Vorschau ermitteln
    const channelIds = visibleChannels.map((c) => c._id);
    const lastMessagesAgg =
      channelIds.length > 0
        ? await messages
            .aggregate<{
              _id: string;
              lastContent: string;
              lastGifUrl?: string | null;
              lastAttachedName?: string | null;
              lastAt: string;
              lastSender: string;
              messageCount: number;
            }>([
              { $match: { channelId: { $in: channelIds } } },
              { $sort: { createdAt: -1 } },
              {
                $group: {
                  _id: '$channelId',
                  lastContent: { $first: '$content' },
                  lastGifUrl: { $first: '$gifUrl' },
                  lastAttachedName: { $first: '$attachedNodeName' },
                  lastAt: { $first: '$createdAt' },
                  lastSender: { $first: '$senderDisplayName' },
                  messageCount: { $sum: 1 },
                },
              },
            ])
            .toArray()
        : [];

    const lastMap = new Map(lastMessagesAgg.map((m) => [m._id, m]));
    const unreadSummary = await getUnreadChatSummary(user);

    const enrichedChannels = visibleChannels.map((ch) => {
      const meta = lastMap.get(ch._id);
      if (ch.isDirect) {
        const peerId = ch.members.find((m) => m !== user._id) || user._id;
        const peer = userMap.get(peerId);
        return {
          ...ch,
          displayName: peer?.profile.displayName || peer?.username || ch.name,
          peerUsername: peer?.username || '',
          peerAvatarUrl: peer?.profile.avatarUrl || null,
          peerStatus: peer?.profile.status || 'invisible',
          peerStatusMessage: peer?.profile.statusMessage || '',
          peerLastSeenAt: peer?.lastSeenAt || null,
          peerIsLoggedIn: Boolean(peer?.isLoggedIn),
          lastMessage: meta?.lastContent || (meta?.lastGifUrl ? '🎞️ GIF' : meta?.lastAttachedName ? `📎 ${meta.lastAttachedName}` : ''),
          lastMessageAt: meta?.lastAt || ch.createdAt,
          lastSender: meta?.lastSender || '',
          messageCount: meta?.messageCount || 0,
          unreadCount: unreadSummary.unreadByChannelId[ch._id] || 0,
        };
      }
      return {
        ...ch,
        displayName: ch.name,
        lastMessage: meta?.lastContent || (meta?.lastGifUrl ? '🎞️ GIF' : meta?.lastAttachedName ? `📎 ${meta.lastAttachedName}` : ''),
        lastMessageAt: meta?.lastAt || ch.createdAt,
        lastSender: meta?.lastSender || '',
        messageCount: meta?.messageCount || 0,
        unreadCount: unreadSummary.unreadByChannelId[ch._id] || 0,
      };
    });

    const directory = allActiveUsers
      .filter((u) => u._id !== user._id)
      .map((u) => ({
        _id: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        avatarUrl: u.profile.avatarUrl,
        status: u.profile.status || 'online',
        statusMessage: u.profile.statusMessage || '',
        lastSeenAt: u.lastSeenAt || null,
        isLoggedIn: Boolean(u.isLoggedIn),
        role: u.role,
      }));

    return NextResponse.json({
      channels: enrichedChannels,
      users: directory,
    });
  } catch (err) {
    console.error('GET /api/chat/channels error:', err);
    return NextResponse.json({ error: 'Chat-Kanaele konnten nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createChannelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Kanaldaten' },
        { status: 400 }
      );
    }

    const { channels, users } = await getCollections();
    const now = new Date().toISOString();

    if (parsed.data.mode === 'direct') {
      const targetId = parsed.data.targetUserId;
      if (targetId === user._id) {
        return NextResponse.json({ error: 'Du kannst keinen 1:1-Chat mit dir selbst starten.' }, { status: 400 });
      }
      const targetUser = await users.findOne({ _id: targetId, active: true });
      if (!targetUser) {
        return NextResponse.json({ error: 'Benutzer nicht gefunden.' }, { status: 404 });
      }

      const memberPair = [user._id, targetUser._id].sort();
      const existingDm = await channels.findOne({
        isDirect: true,
        members: { $all: memberPair, $size: 2 },
      });

      if (existingDm) {
        return NextResponse.json({ channel: existingDm, existing: true });
      }

      const dmChannel: ChatChannel = {
        _id: crypto.randomUUID(),
        name: `${user.username} & ${targetUser.username}`,
        description: 'Direktnachricht',
        isDirect: true,
        members: memberPair,
        isPublic: false,
        createdBy: user._id,
        createdAt: now,
      };
      await channels.insertOne(dmChannel);
      publishRealtimeEvent({ topic: 'chat', action: 'channel_created', actorId: user._id, channelId: dmChannel._id, targetUserIds: memberPair });
      return NextResponse.json({ channel: dmChannel }, { status: 201 });
    }

    // Neuer oeffentlicher Team-Kanal
    if (user.role !== 'admin' && !user.permissions.canCreateChannels) {
      return NextResponse.json(
        { error: 'Du hast keine Berechtigung, neue Team-Kanaele anzulegen.' },
        { status: 403 }
      );
    }

    const cleanName = parsed.data.name.trim().replace(/^#+/, '');
    const duplicate = await channels.findOne({
      isDirect: false,
      name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (duplicate) {
      return NextResponse.json({ error: `Ein Kanal mit dem Namen „#${cleanName}“ existiert bereits.` }, { status: 409 });
    }

    const newChannel: ChatChannel = {
      _id: crypto.randomUUID(),
      name: cleanName,
      description: parsed.data.description.trim(),
      isDirect: false,
      members: [],
      isPublic: true,
      createdBy: user._id,
      createdAt: now,
    };

    await channels.insertOne(newChannel);
    publishRealtimeEvent({ topic: 'chat', action: 'channel_created', actorId: user._id, channelId: newChannel._id });
    return NextResponse.json({ channel: newChannel }, { status: 201 });
  } catch (err) {
    console.error('POST /api/chat/channels error:', err);
    return NextResponse.json({ error: 'Kanal konnte nicht erstellt werden' }, { status: 500 });
  }
}
