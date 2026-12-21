import crypto from 'crypto';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { sendWebPushToUsers } from '@/lib/web-push';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import {
  ModuleId,
  NotificationType,
  ShiftRecord,
  UserAbsenceReason,
  UserNotificationRecord,
  UserRecord,
} from '@/types';

export async function createNotifications(
  items: Array<{
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    targetModule?: ModuleId | null;
    targetEventId?: string | null;
    targetChannelId?: string | null;
    actorName?: string | null;
  }>
): Promise<void> {
  if (items.length === 0) return;
  try {
    const { userNotifications } = await getCollections();
    const now = new Date().toISOString();
    const docs: UserNotificationRecord[] = items.map((it) => ({
      _id: crypto.randomUUID(),
      userId: it.userId,
      type: it.type,
      title: it.title.trim().slice(0, 140),
      body: it.body.trim().slice(0, 400),
      read: false,
      targetModule: it.targetModule ?? null,
      targetEventId: it.targetEventId ?? null,
      targetChannelId: it.targetChannelId ?? null,
      actorName: it.actorName ?? null,
      createdAt: now,
      readAt: null,
    }));
    await userNotifications.insertMany(docs);
    publishRealtimeEvent({
      topic: 'notifications',
      action: 'created',
      targetUserIds: Array.from(new Set(docs.map((d) => d.userId))),
    });

    // Echtes Web Push an geschlossene Smartphones (non-blocking)
    for (const doc of docs) {
      void sendWebPushToUsers([doc.userId], {
        title: doc.title,
        body: doc.body,
        tag: `hr-notif-${doc._id}`,
        urgency: doc.type === 'shift_absence' || doc.type === 'absence_request' || doc.type === 'chat_moderation' || (doc.type === 'deploy_status' && /FEHLGESCHLAGEN|ROLLBACK|FEHLER/i.test(doc.title)) ? 'high' : 'normal',
        data: {
          targetModule: doc.targetModule || 'shifts',
          targetEventId: doc.targetEventId || null,
          targetChannelId: doc.targetChannelId || null,
        },
      });
    }
  } catch (err) {
    console.error('createNotifications error:', err);
  }
}

export async function notifyShiftAssignments(params: {
  shift: Pick<
    ShiftRecord,
    '_id' | 'eventId' | 'eventTitle' | 'areaName' | 'title' | 'date' | 'startTime' | 'endTime' | 'roleSlots' | 'fixedAssignment'
  >;
  recipientUserIds: string[];
  actor: Pick<UserRecord, '_id' | 'username' | 'profile'>;
  reasonPrefix?: string;
}): Promise<void> {
  const uniqueIds = Array.from(
    new Set(params.recipientUserIds.filter((uid) => Boolean(uid) && uid !== params.actor._id))
  );
  if (uniqueIds.length === 0) return;

  const actorName = params.actor.profile?.displayName || params.actor.username;
  const eventLabel = params.shift.eventTitle || 'Eventplaner';
  const areaLabel = params.shift.areaName || params.shift.title;
  const dateDe = formatYmdShortDe(params.shift.date);
  const timeStr = `${params.shift.startTime}–${params.shift.endTime} Uhr`;
  const fixedTxt = params.shift.fixedAssignment ? ' (Feste Zuteilung)' : '';

  const payload = uniqueIds.map((uid) => {
    const userSlots = (params.shift.roleSlots || [])
      .filter((sl) => (sl.assigneeIds || []).includes(uid))
      .map((sl) => sl.label);
    const slotTxt = userSlots.length > 0 ? ` • ${userSlots.join(', ')}` : '';
    return {
      userId: uid,
      type: 'shift_assigned' as NotificationType,
      title: params.reasonPrefix
        ? `${params.reasonPrefix}: ${eventLabel}`
        : `Neue Einteilung: ${eventLabel}`,
      body: `${actorName} hat dich für ${areaLabel}${slotTxt} am ${dateDe} (${timeStr}) eingeteilt${fixedTxt}.`,
      targetModule: 'shifts' as ModuleId,
      targetEventId: params.shift.eventId || null,
      actorName,
    };
  });

  await createNotifications(payload);
}

export async function notifyPlannersOfShiftAbsence(params: {
  shift: Pick<
    ShiftRecord,
    '_id' | 'eventId' | 'eventTitle' | 'areaName' | 'title' | 'date' | 'startTime' | 'endTime'
  >;
  absentUser: Pick<UserRecord, '_id' | 'username' | 'profile'>;
  reason: UserAbsenceReason;
  slotLabel?: string | null;
  note?: string;
}): Promise<void> {
  try {
    const { users } = await getCollections();
    const planners = await users
      .find({
        active: true,
        role: { $in: ['admin', 'manager', 'verwaltung'] },
        _id: { $ne: params.absentUser._id },
      })
      .toArray();
    if (planners.length === 0) return;

    const memberName = params.absentUser.profile?.displayName || params.absentUser.username;
    const reasonLabel = USER_ABSENCE_REASON_LABELS[params.reason] || params.reason;
    const eventLabel = params.shift.eventTitle || 'Eventplaner';
    const areaLabel = params.shift.areaName || params.shift.title;
    const slotTxt = params.slotLabel ? ` (${params.slotLabel})` : '';
    const dateDe = formatYmdShortDe(params.shift.date);
    const noteTxt = params.note?.trim() ? ` Hinweis: „${params.note.trim()}“` : '';

    await createNotifications(
      planners.map((p) => ({
        userId: p._id,
        type: 'shift_absence' as NotificationType,
        title: `Vertretung gesucht: ${eventLabel}`,
        body: `${memberName} hat sich abwesend gemeldet (${reasonLabel}) für ${areaLabel}${slotTxt} am ${dateDe} (${params.shift.startTime}–${params.shift.endTime} Uhr). Ein Platz wurde zur Vertretung freigegeben.${noteTxt}`,
        targetModule: 'shifts' as ModuleId,
        targetEventId: params.shift.eventId || null,
        actorName: memberName,
      }))
    );
  } catch (err) {
    console.error('notifyPlannersOfShiftAbsence error:', err);
  }
}

export async function markChatChannelRead(userId: string, channelId: string): Promise<void> {
  try {
    const { chatReadStates } = await getCollections();
    const now = new Date().toISOString();
    const docId = `${userId}:${channelId}`;
    await chatReadStates.updateOne(
      { _id: docId },
      {
        $set: {
          _id: docId,
          userId,
          channelId,
          lastReadAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    console.error('markChatChannelRead error:', err);
  }
}

export interface UnreadChatChannelSummary {
  channelId: string;
  channelName: string;
  isDirect: boolean;
  unreadCount: number;
  lastSenderName: string;
  lastMessagePreview: string;
  lastMessageAt: string;
}

export async function getUnreadChatSummary(
  user: Pick<UserRecord, '_id' | 'role' | 'permissions' | 'createdAt'>
): Promise<{
  channels: UnreadChatChannelSummary[];
  unreadByChannelId: Record<string, number>;
  totalUnread: number;
}> {
  if (user.role !== 'admin' && !user.permissions?.canUseChat) {
    return { channels: [], unreadByChannelId: {}, totalUnread: 0 };
  }

  const { channels, messages, chatReadStates, users } = await getCollections();

  const [visibleChannels, readStates] = await Promise.all([
    channels
      .find({ $or: [{ isPublic: true }, { members: user._id }] })
      .toArray(),
    chatReadStates.find({ userId: user._id }).toArray(),
  ]);

  if (visibleChannels.length === 0) {
    return { channels: [], unreadByChannelId: {}, totalUnread: 0 };
  }

  const readMap = new Map(readStates.map((r) => [r.channelId, r.lastReadAt]));
  const channelIds = visibleChannels.map((c) => c._id);

  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const defaultBaseline =
    user.createdAt && user.createdAt > sevenDaysAgoIso ? user.createdAt : sevenDaysAgoIso;

  let minCutoff = defaultBaseline;
  for (const ch of visibleChannels) {
    const lr = readMap.get(ch._id) || defaultBaseline;
    if (lr < minCutoff) minCutoff = lr;
  }

  const recentMessages = await messages
    .find({
      channelId: { $in: channelIds },
      senderId: { $ne: user._id },
      createdAt: { $gt: minCutoff },
    })
    .sort({ createdAt: -1 })
    .limit(1000)
    .toArray();

  if (recentMessages.length === 0) {
    return { channels: [], unreadByChannelId: {}, totalUnread: 0 };
  }

  const peerIds = Array.from(
    new Set(
      visibleChannels
        .filter((c) => c.isDirect)
        .map((c) => c.members.find((m) => m !== user._id) || user._id)
    )
  );
  const peerDocs =
    peerIds.length > 0 ? await users.find({ _id: { $in: peerIds } }).toArray() : [];
  const peerMap = new Map(peerDocs.map((u) => [u._id, u.profile.displayName || u.username]));

  const channelMap = new Map(visibleChannels.map((c) => [c._id, c]));
  const aggMap = new Map<string, UnreadChatChannelSummary>();
  const unreadByChannelId: Record<string, number> = {};
  let totalUnread = 0;

  for (const msg of recentMessages) {
    const ch = channelMap.get(msg.channelId);
    if (!ch) continue;
    const cutoff = readMap.get(ch._id) || defaultBaseline;
    if (msg.createdAt <= cutoff) continue;

    unreadByChannelId[ch._id] = (unreadByChannelId[ch._id] || 0) + 1;
    totalUnread += 1;

    if (!aggMap.has(ch._id)) {
      const peerId = ch.isDirect ? ch.members.find((m) => m !== user._id) || user._id : null;
      const isGroupCh = Boolean(ch.isGroup) || (!ch.isDirect && !ch.isPublic);
      const chName = ch.isDirect
        ? peerMap.get(peerId || '') || ch.name
        : isGroupCh
        ? `${ch.groupIcon || '👥'} ${ch.name}`
        : `#${ch.name}`;
      const preview =
        msg.content?.trim() ||
        (msg.gifUrl ? '🎞️ GIF' : msg.attachedNodeName ? `📎 ${msg.attachedNodeName}` : 'Neue Nachricht');
      aggMap.set(ch._id, {
        channelId: ch._id,
        channelName: chName,
        isDirect: Boolean(ch.isDirect),
        unreadCount: 1,
        lastSenderName: msg.senderDisplayName || msg.senderUsername,
        lastMessagePreview: preview.slice(0, 110),
        lastMessageAt: msg.createdAt,
      });
    } else {
      aggMap.get(ch._id)!.unreadCount += 1;
    }
  }

  const summaries = Array.from(aggMap.values()).sort((a, b) =>
    b.lastMessageAt.localeCompare(a.lastMessageAt)
  );

  return { channels: summaries, unreadByChannelId, totalUnread };
}

export async function notifyAdminsOfAbsenceRequest(params: {
  requester: Pick<UserRecord, '_id' | 'username' | 'profile'>;
  reason: UserAbsenceReason;
  startDate: string;
  endDate: string;
  note?: string;
  affectedPonyCount: number;
  proposedReplacementName?: string | null;
}): Promise<void> {
  try {
    const { users } = await getCollections();
    const admins = await users
      .find({
        active: true,
        role: 'admin',
      })
      .toArray();
    if (admins.length === 0) return;

    const requesterName = params.requester.profile?.displayName || params.requester.username;
    const reasonLabel = USER_ABSENCE_REASON_LABELS[params.reason] || params.reason;
    const periodLabel =
      params.startDate === params.endDate
        ? `am ${formatYmdShortDe(params.startDate)}`
        : `vom ${formatYmdShortDe(params.startDate)} bis ${formatYmdShortDe(params.endDate)}`;
    const dutyHint =
      params.affectedPonyCount > 0
        ? ` (${params.affectedPonyCount} Pony-Termin${params.affectedPonyCount > 1 ? 'e' : ''} betroffen)`
        : '';
    const replHint = params.proposedReplacementName
      ? ` • Vorschlag Vertretung: ${params.proposedReplacementName}`
      : ' • Vertretung noch einplanen';
    const noteHint = params.note?.trim() ? ` — Hinweis: „${params.note.trim()}“` : '';

    await createNotifications(
      admins.map((admin) => ({
        userId: admin._id,
        type: 'absence_request' as NotificationType,
        title: `${reasonLabel}-Antrag von ${requesterName}`,
        body: `${requesterName} möchte ${periodLabel} ${reasonLabel} nehmen${dutyHint}${replHint}${noteHint}. Bitte im Pony-Plan mit Vertretung prüfen & genehmigen.`,
        targetModule: 'pony' as ModuleId,
        actorName: requesterName,
      }))
    );
  } catch (err) {
    console.error('notifyAdminsOfAbsenceRequest error:', err);
  }
}

export async function notifyAbsenceDecision(params: {
  requesterUserId: string;
  requesterName: string;
  adminName: string;
  reason: UserAbsenceReason;
  startDate: string;
  endDate: string;
  approved: boolean;
  replacementUserId?: string | null;
  replacementName?: string | null;
  rejectionReason?: string | null;
  affectedPonyCount?: number;
}): Promise<void> {
  try {
    const reasonLabel = USER_ABSENCE_REASON_LABELS[params.reason] || params.reason;
    const periodLabel =
      params.startDate === params.endDate
        ? `am ${formatYmdShortDe(params.startDate)}`
        : `vom ${formatYmdShortDe(params.startDate)} bis ${formatYmdShortDe(params.endDate)}`;

    const items: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      body: string;
      targetModule?: ModuleId | null;
      actorName?: string | null;
    }> = [];

    if (params.approved) {
      const replTxt = params.replacementName
        ? ` Eingeplante Vertretung: ${params.replacementName}.`
        : '';
      items.push({
        userId: params.requesterUserId,
        type: 'absence_approved',
        title: `${reasonLabel} genehmigt (${periodLabel})`,
        body: `${params.adminName} hat deinen Antrag auf ${reasonLabel} ${periodLabel} genehmigt.${replTxt}`,
        targetModule: 'pony',
        actorName: params.adminName,
      });

      if (params.replacementUserId && params.replacementUserId !== params.requesterUserId) {
        const dutyTxt =
          params.affectedPonyCount && params.affectedPonyCount > 0
            ? ` (${params.affectedPonyCount} Pony-Termin${params.affectedPonyCount > 1 ? 'e' : ''} übernommen)`
            : '';
        items.push({
          userId: params.replacementUserId,
          type: 'absence_approved',
          title: `Vertretung eingeplant: ${params.requesterName}`,
          body: `${params.adminName} hat dich als Vertretung für ${params.requesterName} (${reasonLabel} ${periodLabel}) eingeplant${dutyTxt}.`,
          targetModule: 'pony',
          actorName: params.adminName,
        });
      }
    } else {
      const whyTxt = params.rejectionReason?.trim()
        ? ` Grund: „${params.rejectionReason.trim()}“`
        : '';
      items.push({
        userId: params.requesterUserId,
        type: 'absence_rejected',
        title: `${reasonLabel}-Antrag abgelehnt`,
        body: `${params.adminName} hat deinen Antrag auf ${reasonLabel} ${periodLabel} leider abgelehnt.${whyTxt}`,
        targetModule: 'pony',
        actorName: params.adminName,
      });
    }

    await createNotifications(items);
  } catch (err) {
    console.error('notifyAbsenceDecision error:', err);
  }
}
