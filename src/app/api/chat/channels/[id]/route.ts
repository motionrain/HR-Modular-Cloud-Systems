import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { recordActivity } from '@/lib/activity';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { sendWebPushToUsers } from '@/lib/web-push';

const patchChannelSchema = z.object({
  name: z.string().min(2, 'Name muss mindestens 2 Zeichen haben').max(50).optional(),
  description: z.string().max(160).optional(),
  groupIcon: z.string().max(12).optional(),
  categoryId: z.string().nullable().optional(),
  clearMessages: z.boolean().optional(),
  keepPinned: z.boolean().optional().default(true),
  addMemberIds: z.array(z.string().min(1)).max(50).optional(),
  removeMemberId: z.string().min(1).optional(),
  leave: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { channels, users, messages } = await getCollections();
    const channel = await channels.findOne({ _id: id });
    if (!channel) {
      return NextResponse.json({ error: 'Gruppe nicht gefunden' }, { status: 404 });
    }

    const isPrivateGroup = Boolean(channel.isGroup) || (!channel.isDirect && !channel.isPublic);
    const isPublicTeamChannel = !channel.isDirect && !isPrivateGroup && Boolean(channel.isPublic);

    // Oeffentlichen Team-Kanal bearbeiten (Umbenennen, Beschreibung, Kategorie, Saeubern)
    if (isPublicTeamChannel) {
      const eff = await getEffectivePermissionsForUser(user);
      const canEditTeamChannel = eff.capabilities.canManageGlobalChannels || eff.capabilities.canClearChannels;
      if (!canEditTeamChannel) {
        return NextResponse.json(
          { error: 'Keine Berechtigung zum Bearbeiten von Team-Kanälen.' },
          { status: 403 }
        );
      }
      const body = await req.json();
      const parsed = patchChannelSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Ungültige Kanaldaten' },
          { status: 400 }
        );
      }
      const d = parsed.data;

      // Kanal saeubern (ueber Rollen-Matrix canClearChannels)
      if (d.clearMessages) {
        if (!eff.capabilities.canClearChannels) {
          return NextResponse.json(
            { error: 'Deine Rolle hat keine Berechtigung, einen Text-Kanal zu säubern.' },
            { status: 403 }
          );
        }
        const deleteFilter: Record<string, unknown> = { channelId: channel._id };
        if (d.keepPinned !== false) {
          deleteFilter.pinned = { $ne: true };
        }
        const delRes = await messages.deleteMany(deleteFilter);
        const deletedCount = delRes.deletedCount || 0;

        await recordActivity({
          action: 'chat_channel_cleared',
          actor: user,
          details: `Team-Kanal #${channel.name} gesäubert (${deletedCount} Nachricht${deletedCount === 1 ? '' : 'en'} entfernt${d.keepPinned !== false ? ', angepinnte behalten' : ', komplett geleert'}).`,
        });

        publishRealtimeEvent({
          topic: 'chat',
          action: 'channel_cleared',
          actorId: user._id,
          channelId: channel._id,
        });
        return NextResponse.json({ ok: true, cleared: true, deletedCount });
      }

      if (!eff.capabilities.canManageGlobalChannels) {
        return NextResponse.json(
          { error: 'Deine Rolle darf globale Team-Kanäle nicht umbenennen oder verschieben.' },
          { status: 403 }
        );
      }
      const setPublic: Record<string, unknown> = {};
      if (d.name !== undefined) {
        const cleanName = d.name.trim().replace(/^#+/, '');
        if (cleanName.length < 2) {
          return NextResponse.json(
            { error: 'Der Kanalname muss mindestens 2 Zeichen haben.' },
            { status: 400 }
          );
        }
        if (cleanName.toLowerCase() !== channel.name.toLowerCase()) {
          const dup = await channels.findOne({
            _id: { $ne: channel._id },
            isDirect: false,
            isPublic: true,
            name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
          });
          if (dup) {
            return NextResponse.json(
              { error: `Ein Team-Kanal mit dem Namen „#${cleanName}“ existiert bereits.` },
              { status: 409 }
            );
          }
        }
        setPublic.name = cleanName;
      }
      if (d.description !== undefined) setPublic.description = d.description.trim();
      if (d.categoryId !== undefined) setPublic.categoryId = d.categoryId?.trim() || null;

      if (Object.keys(setPublic).length > 0) {
        await channels.updateOne({ _id: channel._id }, { $set: setPublic });
      }
      publishRealtimeEvent({
        topic: 'chat',
        action: 'channel_updated',
        actorId: user._id,
        channelId: channel._id,
      });
      const updated = await channels.findOne({ _id: channel._id });
      return NextResponse.json({ ok: true, channel: updated });
    }

    if (!isPrivateGroup) {
      return NextResponse.json(
        { error: 'Direktnachrichten können hier nicht bearbeitet werden.' },
        { status: 400 }
      );
    }

    const isAdmin = user.role === 'admin';
    const isCreator = channel.createdBy === user._id;
    const isMember = channel.members.includes(user._id);
    if (!isAdmin && !isMember) {
      return NextResponse.json({ error: 'Kein Zugriff auf diese Gruppe' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchChannelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültige Gruppendaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;
    const prevMembers = Array.from(new Set(channel.members || []));

    // 1. Gruppe verlassen (fuer jedes Mitglied moeglich)
    if (d.leave) {
      const remaining = prevMembers.filter((mid) => mid !== user._id);
      if (remaining.length === 0) {
        await Promise.all([
          messages.deleteMany({ channelId: channel._id }),
          channels.deleteOne({ _id: channel._id }),
        ]);
        publishRealtimeEvent({
          topic: 'chat',
          action: 'channel_deleted',
          actorId: user._id,
          channelId: channel._id,
          targetUserIds: prevMembers,
        });
        return NextResponse.json({ ok: true, deleted: true });
      }

      const nextCreator = channel.createdBy === user._id ? remaining[0] : channel.createdBy;
      await channels.updateOne(
        { _id: channel._id },
        { $set: { members: remaining, createdBy: nextCreator } }
      );
      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId: channel._id,
        senderId: user._id,
        senderUsername: user.username,
        senderDisplayName: actorName,
        senderAvatarUrl: user.profile.avatarUrl || null,
        senderRole: user.role,
        content: `👋 **${actorName}** hat die Gruppe verlassen.`,
        reactions: [],
        pinned: false,
        createdAt: now,
      });

      publishRealtimeEvent({
        topic: 'chat',
        action: 'channel_updated',
        actorId: user._id,
        channelId: channel._id,
        targetUserIds: prevMembers,
      });
      return NextResponse.json({ ok: true, left: true });
    }

    const setFields: Record<string, unknown> = {};
    let nextMembers = [...prevMembers];

    // 2. Name / Beschreibung / Icon aendern (Ersteller oder Admin)
    if (d.name !== undefined || d.description !== undefined || d.groupIcon !== undefined) {
      if (!isAdmin && !isCreator) {
        return NextResponse.json(
          { error: 'Nur der Gruppen-Ersteller oder ein Admin darf Name und Symbol ändern.' },
          { status: 403 }
        );
      }
      if (d.name !== undefined) setFields.name = d.name.trim();
      if (d.description !== undefined) setFields.description = d.description.trim();
      if (d.groupIcon !== undefined) setFields.groupIcon = d.groupIcon.trim() || '👥';
    }

    // 3. Neue Mitglieder einladen (jedes Gruppenmitglied oder Admin)
    const newlyAddedUsers: Array<{ _id: string; name: string }> = [];
    if (d.addMemberIds && d.addMemberIds.length > 0) {
      const candidates = Array.from(
        new Set(d.addMemberIds.filter((mid) => mid && !nextMembers.includes(mid)))
      );
      if (candidates.length > 0) {
        const docs = await users.find({ _id: { $in: candidates }, active: true }).toArray();
        for (const doc of docs) {
          nextMembers.push(doc._id);
          newlyAddedUsers.push({
            _id: doc._id,
            name: doc.profile.displayName || doc.username,
          });
        }
        setFields.members = nextMembers;
      }
    }

    // 4. Mitglied entfernen (Ersteller oder Admin)
    let removedUserName: string | null = null;
    if (d.removeMemberId) {
      if (!isAdmin && !isCreator) {
        return NextResponse.json(
          { error: 'Nur der Gruppen-Ersteller oder ein Admin darf Mitglieder entfernen.' },
          { status: 403 }
        );
      }
      if (d.removeMemberId === channel.createdBy && !isAdmin) {
        return NextResponse.json(
          { error: 'Der Gruppen-Ersteller kann sich nicht hier entfernen – nutze „Gruppe verlassen“.' },
          { status: 400 }
        );
      }
      if (nextMembers.includes(d.removeMemberId)) {
        const target = await users.findOne({ _id: d.removeMemberId });
        removedUserName = target ? target.profile.displayName || target.username : 'Ein Mitglied';
        nextMembers = nextMembers.filter((mid) => mid !== d.removeMemberId);
        if (nextMembers.length === 0) {
          return NextResponse.json(
            { error: 'Mindestens ein Mitglied muss in der Gruppe bleiben. Lösche die Gruppe stattdessen.' },
            { status: 400 }
          );
        }
        setFields.members = nextMembers;
        if (channel.createdBy === d.removeMemberId) {
          setFields.createdBy = nextMembers[0];
        }
      }
    }

    if (Object.keys(setFields).length > 0) {
      await channels.updateOne({ _id: channel._id }, { $set: setFields });
    }

    const effectiveName = (setFields.name as string) || channel.name;
    const effectiveIcon = (setFields.groupIcon as string) || channel.groupIcon || '👥';

    if (newlyAddedUsers.length > 0) {
      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId: channel._id,
        senderId: user._id,
        senderUsername: user.username,
        senderDisplayName: actorName,
        senderAvatarUrl: user.profile.avatarUrl || null,
        senderRole: user.role,
        content: `➕ **${actorName}** hat **${newlyAddedUsers.map((x) => x.name).join(', ')}** zur Gruppe hinzugefügt.`,
        reactions: [],
        pinned: false,
        createdAt: now,
      });

      void sendWebPushToUsers(
        newlyAddedUsers.map((x) => x._id),
        {
          title: `Zur Gruppe hinzugefügt: ${effectiveIcon} ${effectiveName}`,
          body: `${actorName} hat dich in die Gruppe „${effectiveName}“ eingeladen.`,
          tag: `hr-chat-${channel._id}`,
          urgency: 'normal',
          data: {
            targetModule: 'chat',
            targetChannelId: channel._id,
          },
        }
      );
    }

    if (removedUserName) {
      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId: channel._id,
        senderId: user._id,
        senderUsername: user.username,
        senderDisplayName: actorName,
        senderAvatarUrl: user.profile.avatarUrl || null,
        senderRole: user.role,
        content: `➖ **${actorName}** hat **${removedUserName}** aus der Gruppe entfernt.`,
        reactions: [],
        pinned: false,
        createdAt: now,
      });
    }

    const allAffected = Array.from(new Set([...prevMembers, ...nextMembers]));
    publishRealtimeEvent({
      topic: 'chat',
      action: 'channel_updated',
      actorId: user._id,
      channelId: channel._id,
      targetUserIds: allAffected,
    });

    const updated = await channels.findOne({ _id: channel._id });
    return NextResponse.json({ ok: true, channel: updated });
  } catch (err) {
    console.error('PATCH /api/chat/channels/[id] error:', err);
    return NextResponse.json(
      { error: 'Gruppe konnte nicht aktualisiert werden' },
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
    const { channels, messages } = await getCollections();
    const channel = await channels.findOne({ _id: id });
    if (!channel) {
      return NextResponse.json({ error: 'Kanal nicht gefunden' }, { status: 404 });
    }

    const isPrivateGroup = Boolean(channel.isGroup) || (!channel.isDirect && !channel.isPublic);
    if (!channel.isDirect && !isPrivateGroup && channel.name.toLowerCase() === 'allgemein') {
      return NextResponse.json(
        { error: 'Der Standard-Kanal #Allgemein kann nicht gelöscht werden.' },
        { status: 400 }
      );
    }

    const delEff = await getEffectivePermissionsForUser(user);
    const isPublicGlobal = !channel.isDirect && !isPrivateGroup && Boolean(channel.isPublic);
    const allowed = isPublicGlobal
      ? delEff.capabilities.canDeleteGlobalChannels
      : user.role === 'admin' ||
        channel.createdBy === user._id ||
        (channel.isDirect && channel.members.includes(user._id));

    if (!allowed) {
      return NextResponse.json(
        { error: 'Keine Berechtigung zum Löschen dieses Kanals' },
        { status: 403 }
      );
    }

    await Promise.all([
      messages.deleteMany({ channelId: channel._id }),
      channels.deleteOne({ _id: channel._id }),
    ]);

    publishRealtimeEvent({
      topic: 'chat',
      action: 'channel_deleted',
      actorId: user._id,
      channelId: channel._id,
      targetUserIds: !channel.isPublic ? channel.members : null,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/chat/channels/[id] error:', err);
    return NextResponse.json({ error: 'Kanal konnte nicht gelöscht werden' }, { status: 500 });
  }
}
