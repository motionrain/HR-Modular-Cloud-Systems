import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess } from '@/lib/access';
import { isGlobalNode } from '@/lib/global-folder';
import { ChatMessage, ChatReplySnapshot } from '@/types';
import { getRoleManagerSettings, resolveUserCustomRoles } from '@/lib/role-manager';
import { markChatChannelRead } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { sendWebPushToUsers } from '@/lib/web-push';
import { formatMuteUntilDe, getEffectiveChatMuteStatus } from '@/lib/chat-moderation';

const sendMessageSchema = z.object({
  content: z.string().max(4000).optional().default(''),
  gifUrl: z.string().max(1200).nullable().optional(),
  gifTitle: z.string().max(160).nullable().optional(),
  attachedNodeId: z.string().nullable().optional(),
  autoShareFile: z.boolean().optional().default(true),
  replyToMessageId: z.string().nullable().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const { id } = await context.params;
    const { channels, messages, users, nodes } = await getCollections();
    const channel = await channels.findOne({ _id: id });
    if (!channel) {
      return NextResponse.json({ error: 'Kanal nicht gefunden' }, { status: 404 });
    }

    const canAccess = channel.isPublic || channel.members.includes(user._id);
    if (!canAccess) {
      return NextResponse.json({ error: 'Kein Zugriff auf diesen Kanal' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const limit = Math.min(200, Math.max(20, Number(searchParams.get('limit') || 100)));

    const [list, pinnedRaw] = await Promise.all([
      messages.find({ channelId: channel._id }).sort({ createdAt: -1 }).limit(limit).toArray(),
      messages.find({ channelId: channel._id, pinned: true }).sort({ pinnedAt: -1, createdAt: -1 }).limit(50).toArray(),
    ]);

    list.reverse();

    const allCombined = [...list, ...pinnedRaw];
    const senderIds = Array.from(new Set(allCombined.map((m) => m.senderId)));
    const attachedIds = Array.from(
      new Set(allCombined.map((m) => m.attachedNodeId).filter((v): v is string => Boolean(v)))
    );

    const [senderDocs, nodeDocs, roleSettings] = await Promise.all([
      senderIds.length > 0 ? users.find({ _id: { $in: senderIds } }).toArray() : Promise.resolve([]),
      attachedIds.length > 0 ? nodes.find({ _id: { $in: attachedIds } }).toArray() : Promise.resolve([]),
      getRoleManagerSettings(),
    ]);

    const senderMap = new Map(senderDocs.map((u) => [u._id, u]));
    const nodeMap = new Map(nodeDocs.map((n) => [n._id, n]));

    const enrich = (m: ChatMessage): ChatMessage => {
      const u = senderMap.get(m.senderId);
      const n = m.attachedNodeId ? nodeMap.get(m.attachedNodeId) : undefined;
      return {
        ...m,
        senderDisplayName: u ? u.profile.displayName || u.username : m.senderDisplayName,
        senderAvatarUrl: u ? u.profile.avatarUrl || null : m.senderAvatarUrl,
        senderAvatarEffect: u ? u.profile.avatarEffect || null : m.senderAvatarEffect || null,
        senderRole: u ? u.role : m.senderRole,
        senderRoleLabel: u
          ? roleSettings.systemRoles[u.role]?.label
          : m.senderRole
          ? roleSettings.systemRoles[m.senderRole]?.label
          : undefined,
        senderRoleColor: u
          ? roleSettings.systemRoles[u.role]?.colorHex || null
          : m.senderRole
          ? roleSettings.systemRoles[m.senderRole]?.colorHex || null
          : null,
        senderCustomRoles: u
          ? resolveUserCustomRoles(u, roleSettings)
              .filter((cr) => cr.showInChat)
              .map((cr) => ({ id: cr.id, name: cr.name, colorHex: cr.colorHex }))
          : m.senderCustomRoles || [],
        senderIsChild: u ? Boolean(u.isChild || (u.parentUserIds && u.parentUserIds.length > 0)) : Boolean(m.senderIsChild),
        attachedNodeName: n ? n.name : m.attachedNodeName,
        attachedNodeMimeType: n ? n.mimeType : m.attachedNodeMimeType || null,
        attachedNodeSize: n ? n.size : m.attachedNodeSize ?? null,
        attachedNodeVersion: n ? n.version : m.attachedNodeVersion ?? 1,
        reactions: m.reactions || [],
        pinned: Boolean(m.pinned),
      };
    };

    await markChatChannelRead(user._id, channel._id);

    return NextResponse.json({
      messages: list.map(enrich),
      pinnedMessages: pinnedRaw.map(enrich),
    });
  } catch (err) {
    console.error('GET /api/chat/channels/[id]/messages error:', err);
    return NextResponse.json({ error: 'Nachrichten konnten nicht geladen werden' }, { status: 500 });
  }
}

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
    const muteStatus = getEffectiveChatMuteStatus(user);
    if (muteStatus.isMuted) {
      return NextResponse.json(
        {
          error: `Du bist derzeit im Chat stummgeschaltet (${formatMuteUntilDe(muteStatus.mutedUntil)})${muteStatus.reason ? ` — Grund: „${muteStatus.reason}“` : ''}.`,
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { channels, messages, shares, users } = await getCollections();
    const channel = await channels.findOne({ _id: id });
    if (!channel) {
      return NextResponse.json({ error: 'Kanal nicht gefunden' }, { status: 404 });
    }

    const canAccess = channel.isPublic || channel.members.includes(user._id);
    if (!canAccess) {
      return NextResponse.json({ error: 'Kein Zugriff auf diesen Kanal' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Nachricht' }, { status: 400 });
    }

    const content = parsed.data.content.trim();
    const rawGifUrl = (parsed.data.gifUrl || '').trim();
    const gifUrl =
      rawGifUrl && (rawGifUrl.startsWith('/api/') || /^https?:\/\//i.test(rawGifUrl))
        ? rawGifUrl
        : null;
    const gifTitle = gifUrl ? (parsed.data.gifTitle || 'GIF').trim().slice(0, 140) : null;
    const attachedNodeId = parsed.data.attachedNodeId || null;
    const replyToMessageId = parsed.data.replyToMessageId || null;

    if (!content && !attachedNodeId && !gifUrl) {
      return NextResponse.json({ error: 'Nachricht darf nicht leer sein' }, { status: 400 });
    }

    let attachedNodeName: string | null = null;
    let attachedNodeMimeType: string | null = null;
    let attachedNodeSize: number | null = null;
    let attachedNodeVersion: number | null = null;
    let replyTo: ChatReplySnapshot | null = null;
    const now = new Date().toISOString();

    if (replyToMessageId) {
      const orig = await messages.findOne({ _id: replyToMessageId, channelId: channel._id });
      if (orig) {
        replyTo = {
          messageId: orig._id,
          senderDisplayName: orig.senderDisplayName || orig.senderUsername,
          contentPreview: (orig.content || '').slice(0, 140),
          attachedNodeName: orig.attachedNodeName || null,
          hasGif: Boolean(orig.gifUrl),
        };
      }
    }

    if (attachedNodeId) {
      const { node, permission } = await getNodeAccess(user._id, user.role, attachedNodeId);
      if (!node || !permission) {
        return NextResponse.json({ error: 'Angehaengte Cloud-Datei nicht gefunden oder kein Zugriff' }, { status: 404 });
      }

      attachedNodeName = node.name;
      attachedNodeMimeType = node.mimeType || 'application/octet-stream';
      attachedNodeSize = node.size || 0;
      attachedNodeVersion = node.version || 1;

      const isOwnerOrAdmin = node.ownerId === user._id || user.role === 'admin';
      const canShare = user.role === 'admin' || user.permissions.canShareInternal;
      if (parsed.data.autoShareFile && !isGlobalNode(node) && isOwnerOrAdmin && canShare) {
        const recipients = !channel.isPublic
          ? await users
              .find({
                _id: { $in: channel.members.filter((m) => m !== node.ownerId) },
                active: true,
              })
              .toArray()
          : await users
              .find({ _id: { $ne: node.ownerId }, active: true })
              .toArray();

        for (const rec of recipients) {
          const exists = await shares.findOne({
            nodeId: node._id,
            type: 'internal',
            targetUserId: rec._id,
          });
          if (!exists) {
            await shares.insertOne({
              _id: crypto.randomUUID(),
              nodeId: node._id,
              nodeName: node.name,
              nodeType: node.type,
              ownerId: node.ownerId,
              ownerUsername: user.username,
              type: 'internal',
              targetUserId: rec._id,
              targetUsername: rec.profile.displayName
                ? `${rec.profile.displayName} (@${rec.username})`
                : rec.username,
              permission: 'download',
              expiresAt: null,
              createdAt: now,
            });
          }
        }
      }
    }

    const roleSettings = await getRoleManagerSettings();
    const senderCustomRoles = resolveUserCustomRoles(user, roleSettings)
      .filter((cr) => cr.showInChat)
      .map((cr) => ({ id: cr.id, name: cr.name, colorHex: cr.colorHex }));

    const msg: ChatMessage = {
      _id: crypto.randomUUID(),
      channelId: channel._id,
      senderId: user._id,
      senderUsername: user.username,
      senderDisplayName: user.profile.displayName || user.username,
      senderAvatarUrl: user.profile.avatarUrl || null,
      senderAvatarEffect: user.profile.avatarEffect || null,
      senderRole: user.role,
      senderRoleLabel: roleSettings.systemRoles[user.role]?.label,
      senderRoleColor: roleSettings.systemRoles[user.role]?.colorHex || null,
      senderCustomRoles,
      senderIsChild: Boolean(user.isChild || (user.parentUserIds && user.parentUserIds.length > 0)),
      content,
      gifUrl,
      gifTitle,
      attachedNodeId,
      attachedNodeName,
      attachedNodeMimeType,
      attachedNodeSize,
      attachedNodeVersion,
      replyTo,
      reactions: [],
      pinned: false,
      createdAt: now,
    };

    await messages.insertOne(msg);
    await markChatChannelRead(user._id, channel._id);
    const recipients = !channel.isPublic ? channel.members : null;
    publishRealtimeEvent({
      topic: 'chat',
      action: 'message_created',
      actorId: user._id,
      channelId: channel._id,
      targetUserIds: recipients,
      message: msg,
    });
    publishRealtimeEvent({
      topic: 'notifications',
      action: 'chat_unread',
      actorId: user._id,
      channelId: channel._id,
      targetUserIds: !channel.isPublic
        ? channel.members.filter((uid) => uid !== user._id)
        : null,
    });
    // Echtes Web Push an geschlossene Smartphones aller Empfaenger (non-blocking)
    void (async () => {
      try {
        let pushRecipients: string[] = [];
        if (!channel.isPublic) {
          pushRecipients = channel.members.filter((uid) => uid !== user._id);
        } else {
          const allChatUsers = await users
            .find(
              {
                _id: { $ne: user._id },
                active: true,
                $or: [{ role: 'admin' }, { 'permissions.canUseChat': true }],
              },
              { projection: { _id: 1 } }
            )
            .toArray();
          pushRecipients = allChatUsers.map((u) => u._id);
        }
        if (pushRecipients.length === 0) return;

        const preview =
          content ||
          (gifUrl ? '🎞️ Hat ein GIF gesendet' : attachedNodeName ? `📎 ${attachedNodeName}` : 'Neue Nachricht');
        const isGroupCh = Boolean(channel.isGroup) || (!channel.isDirect && !channel.isPublic);
        const pushTitle = channel.isDirect
          ? `Chat von ${msg.senderDisplayName}`
          : isGroupCh
          ? `${channel.groupIcon || '👥'} ${channel.name} • ${msg.senderDisplayName}`
          : `#${channel.name} • ${msg.senderDisplayName}`;

        await sendWebPushToUsers(pushRecipients, {
          title: pushTitle,
          body: preview.slice(0, 220),
          tag: `hr-chat-${channel._id}`,
          urgency: 'normal',
          data: {
            targetModule: 'chat',
            targetChannelId: channel._id,
          },
        });
      } catch (pushErr) {
        console.error('Chat WebPush error:', pushErr);
      }
    })();

    return NextResponse.json({ message: msg }, { status: 201 });
  } catch (err) {
    console.error('POST /api/chat/channels/[id]/messages error:', err);
    return NextResponse.json({ error: 'Nachricht konnte nicht gesendet werden' }, { status: 500 });
  }
}
