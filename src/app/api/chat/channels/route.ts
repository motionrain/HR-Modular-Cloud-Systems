import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ChatChannel } from '@/types';
import { getUnreadChatSummary, markChatChannelRead } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { sendWebPushToUsers } from '@/lib/web-push';
import { getChatCategories } from '@/lib/chat-categories';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { getEffectiveChatMuteStatus } from '@/lib/chat-moderation';

const createChannelSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('channel'),
    name: z.string().min(2, 'Kanalname muss mindestens 2 Zeichen haben').max(50),
    description: z.string().max(160).optional().default(''),
    categoryId: z.string().nullable().optional().default(null),
  }),
  z.object({
    mode: z.literal('direct'),
    targetUserId: z.string().min(1, 'Zielbenutzer erforderlich'),
  }),
  z.object({
    mode: z.literal('group'),
    name: z.string().min(2, 'Gruppenname muss mindestens 2 Zeichen haben').max(50),
    description: z.string().max(160).optional().default(''),
    groupIcon: z.string().max(12).optional().default('👥'),
    memberIds: z
      .array(z.string().min(1))
      .min(1, 'Bitte wähle mindestens ein weiteres Mitglied aus.')
      .max(60),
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

    const [visibleChannels, allActiveUsers, categories, eff] = await Promise.all([
      channels
        .find({
          $or: [{ isPublic: true }, { members: user._id }],
        })
        .sort({ isDirect: 1, order: 1, createdAt: 1 })
        .toArray(),
      users
        .find({ active: true })
        .sort({ username: 1 })
        .toArray(),
      getChatCategories(),
      getEffectivePermissionsForUser(user),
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
      const isPrivateGroup = Boolean(ch.isGroup) || (!ch.isDirect && !ch.isPublic);

      if (ch.isDirect) {
        const peerId = ch.members.find((m) => m !== user._id) || user._id;
        const peer = userMap.get(peerId);
        return {
          ...ch,
          isGroup: false,
          displayName: peer?.profile.displayName || peer?.username || ch.name,
          peerUsername: peer?.username || '',
          peerAvatarUrl: peer?.profile.avatarUrl || null,
          peerAvatarEffect: peer?.profile.avatarEffect || null,
          peerStatus: peer?.profile.status || 'invisible',
          peerStatusMessage: peer?.profile.statusMessage || '',
          peerLastSeenAt: peer?.lastSeenAt || null,
          peerIsLoggedIn: Boolean(peer?.isLoggedIn),
          lastMessage:
            meta?.lastContent ||
            (meta?.lastGifUrl
              ? '🎞️ GIF'
              : meta?.lastAttachedName
              ? `📎 ${meta.lastAttachedName}`
              : ''),
          lastMessageAt: meta?.lastAt || ch.createdAt,
          lastSender: meta?.lastSender || '',
          messageCount: meta?.messageCount || 0,
          unreadCount: unreadSummary.unreadByChannelId[ch._id] || 0,
        };
      }

      if (isPrivateGroup) {
        const memberDetails = (ch.members || [])
          .map((mid) => userMap.get(mid))
          .filter((u): u is NonNullable<typeof u> => Boolean(u))
          .map((u) => ({
            _id: u._id,
            username: u.username,
            displayName: u.profile.displayName || u.username,
            avatarUrl: u.profile.avatarUrl || null,
            avatarEffect: u.profile.avatarEffect || null,
            status: u.profile.status || 'online',
            lastSeenAt: u.lastSeenAt || null,
            isLoggedIn: Boolean(u.isLoggedIn),
          }));

        return {
          ...ch,
          isGroup: true,
          groupIcon: ch.groupIcon || '👥',
          displayName: ch.name,
          memberCount: memberDetails.length || (ch.members || []).length,
          memberDetails,
          lastMessage:
            meta?.lastContent ||
            (meta?.lastGifUrl
              ? '🎞️ GIF'
              : meta?.lastAttachedName
              ? `📎 ${meta.lastAttachedName}`
              : ''),
          lastMessageAt: meta?.lastAt || ch.createdAt,
          lastSender: meta?.lastSender || '',
          messageCount: meta?.messageCount || 0,
          unreadCount: unreadSummary.unreadByChannelId[ch._id] || 0,
        };
      }

      return {
        ...ch,
        isGroup: false,
        displayName: ch.name,
        lastMessage:
          meta?.lastContent ||
          (meta?.lastGifUrl
            ? '🎞️ GIF'
            : meta?.lastAttachedName
            ? `📎 ${meta.lastAttachedName}`
            : ''),
        lastMessageAt: meta?.lastAt || ch.createdAt,
        lastSender: meta?.lastSender || '',
        messageCount: meta?.messageCount || 0,
        unreadCount: unreadSummary.unreadByChannelId[ch._id] || 0,
      };
    });

    const directory = allActiveUsers
      .filter((u) => u._id !== user._id)
      .map((u) => {
        const muteSt = getEffectiveChatMuteStatus(u);
        return {
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          avatarUrl: u.profile.avatarUrl,
          avatarEffect: u.profile.avatarEffect || null,
          status: u.profile.status || 'online',
          statusMessage: u.profile.statusMessage || '',
          lastSeenAt: u.lastSeenAt || null,
          isLoggedIn: Boolean(u.isLoggedIn),
          role: u.role,
          chatMuted: muteSt.isMuted,
          chatMutedUntil: muteSt.mutedUntil,
          warningCount: eff.capabilities.canModerateChat ? (u.chatWarnings || []).length : 0,
        };
      });

    const myMute = getEffectiveChatMuteStatus(user);
    const myModeration = {
      isMuted: myMute.isMuted,
      mutedUntil: myMute.mutedUntil,
      muteReason: myMute.reason,
      mutedByName: myMute.mutedByName,
      warnings: Array.isArray(user.chatWarnings) ? user.chatWarnings : [],
    };

    return NextResponse.json({
      channels: enrichedChannels,
      users: directory,
      categories,
      myModeration,
      chatCapabilities: {
        canCreatePrivateGroups: eff.capabilities.canCreatePrivateGroups,
        canManageGlobalChannels: eff.capabilities.canManageGlobalChannels,
        canDeleteGlobalChannels: eff.capabilities.canDeleteGlobalChannels,
        canClearChannels: eff.capabilities.canClearChannels,
        canModerateChat: eff.capabilities.canModerateChat,
      },
    });
  } catch (err) {
    console.error('GET /api/chat/channels error:', err);
    return NextResponse.json(
      { error: 'Chat-Kanäle konnten nicht geladen werden' },
      { status: 500 }
    );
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
        { error: parsed.error.issues[0]?.message || 'Ungültige Kanaldaten' },
        { status: 400 }
      );
    }

    const { channels, users, messages } = await getCollections();
    const now = new Date().toISOString();

    if (parsed.data.mode === 'direct') {
      const targetId = parsed.data.targetUserId;
      if (targetId === user._id) {
        return NextResponse.json(
          { error: 'Du kannst keinen 1:1-Chat mit dir selbst starten.' },
          { status: 400 }
        );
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
        isGroup: false,
        members: memberPair,
        isPublic: false,
        createdBy: user._id,
        createdAt: now,
      };
      await channels.insertOne(dmChannel);
      publishRealtimeEvent({
        topic: 'chat',
        action: 'channel_created',
        actorId: user._id,
        channelId: dmChannel._id,
        targetUserIds: memberPair,
      });
      return NextResponse.json({ channel: dmChannel }, { status: 201 });
    }

    const postEff = await getEffectivePermissionsForUser(user);
    // Neuer privater Gruppen-Chat
    if (parsed.data.mode === 'group') {
      if (!postEff.capabilities.canCreatePrivateGroups) {
        return NextResponse.json(
          { error: 'Deine Rolle darf derzeit keine privaten Gruppen erstellen.' },
          { status: 403 }
        );
      }
      const cleanName = parsed.data.name.trim();
      const cleanIcon = (parsed.data.groupIcon || '👥').trim() || '👥';
      const requestedOthers = Array.from(
        new Set(parsed.data.memberIds.filter((id) => id && id !== user._id))
      );

      if (requestedOthers.length === 0) {
        return NextResponse.json(
          { error: 'Bitte wähle mindestens ein weiteres Mitglied für die Gruppe aus.' },
          { status: 400 }
        );
      }

      const validUsers = await users
        .find({ _id: { $in: requestedOthers }, active: true })
        .toArray();
      if (validUsers.length === 0) {
        return NextResponse.json(
          { error: 'Keine gültigen aktiven Mitglieder ausgewählt.' },
          { status: 400 }
        );
      }

      const allMemberIds = Array.from(new Set([user._id, ...validUsers.map((u) => u._id)]));
      const groupChannel: ChatChannel = {
        _id: crypto.randomUUID(),
        name: cleanName,
        description: parsed.data.description.trim(),
        isDirect: false,
        isGroup: true,
        groupIcon: cleanIcon,
        members: allMemberIds,
        isPublic: false,
        createdBy: user._id,
        createdAt: now,
      };

      await channels.insertOne(groupChannel);

      // Kurze Begruessungsnachricht, damit die Gruppe sofort mit Vorschau erscheint
      const creatorName = user.profile.displayName || user.username;
      const invitedNames = validUsers.map((u) => u.profile.displayName || u.username);
      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId: groupChannel._id,
        senderId: user._id,
        senderUsername: user.username,
        senderDisplayName: creatorName,
        senderAvatarUrl: user.profile.avatarUrl || null,
        senderRole: user.role,
        content: `${cleanIcon} **${creatorName}** hat die Gruppe **„${cleanName}“** erstellt (${invitedNames.join(', ')}).`,
        reactions: [],
        pinned: false,
        createdAt: now,
      });
      await markChatChannelRead(user._id, groupChannel._id);

      const otherIds = validUsers.map((u) => u._id);
      publishRealtimeEvent({
        topic: 'chat',
        action: 'channel_created',
        actorId: user._id,
        channelId: groupChannel._id,
        targetUserIds: allMemberIds,
      });
      publishRealtimeEvent({
        topic: 'notifications',
        action: 'chat_unread',
        actorId: user._id,
        channelId: groupChannel._id,
        targetUserIds: otherIds,
      });

      void sendWebPushToUsers(otherIds, {
        title: `Neue Gruppe: ${cleanIcon} ${cleanName}`,
        body: `${creatorName} hat dich zur Gruppe „${cleanName}“ hinzugefügt.`,
        tag: `hr-chat-${groupChannel._id}`,
        urgency: 'normal',
        data: {
          targetModule: 'chat',
          targetChannelId: groupChannel._id,
        },
      });

      return NextResponse.json({ channel: groupChannel }, { status: 201 });
    }

    // Neuer globaler oeffentlicher Team-Kanal (strikt ueber Rollen-Matrix!)
    if (!postEff.capabilities.canManageGlobalChannels) {
      return NextResponse.json(
        { error: 'Normale Benutzer dürfen keine globalen Team-Kanäle anlegen. Nutze stattdessen „Deine Privaten Gruppen“.' },
        { status: 403 }
      );
    }

    const cleanName = parsed.data.name.trim().replace(/^#+/, '');
    const duplicate = await channels.findOne({
      isDirect: false,
      isPublic: true,
      name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Ein Kanal mit dem Namen „#${cleanName}“ existiert bereits.` },
        { status: 409 }
      );
    }

    const newChannel: ChatChannel = {
      _id: crypto.randomUUID(),
      name: cleanName,
      description: parsed.data.description.trim(),
      isDirect: false,
      isGroup: false,
      categoryId: parsed.data.categoryId?.trim() || null,
      members: [],
      isPublic: true,
      createdBy: user._id,
      createdAt: now,
    };

    await channels.insertOne(newChannel);
    publishRealtimeEvent({
      topic: 'chat',
      action: 'channel_created',
      actorId: user._id,
      channelId: newChannel._id,
    });
    return NextResponse.json({ channel: newChannel }, { status: 201 });
  } catch (err) {
    console.error('POST /api/chat/channels error:', err);
    return NextResponse.json({ error: 'Kanal konnte nicht erstellt werden' }, { status: 500 });
  }
}
