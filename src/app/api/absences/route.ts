import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import {
  notifyAbsenceDecision,
  notifyAdminsOfAbsenceRequest,
  notifyPlannersOfShiftAbsence,
} from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { sendWebPushToUsers } from '@/lib/web-push';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';
import { UserAbsenceAffectedDuty, UserAbsenceRecord } from '@/types';

export const dynamic = 'force-dynamic';

const createAbsenceSchema = z.object({
  userId: z.string().optional(),
  reason: z.enum(['krankheit', 'urlaub', 'frei', 'sonstiges']).default('krankheit'),
  note: z.string().max(300).optional().default(''),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Startdatum im Format JJJJ-MM-TT erforderlich'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enddatum im Format JJJJ-MM-TT erforderlich'),
  markPonyDutiesAbsent: z.boolean().optional().default(true),
  notifyChat: z.boolean().optional().default(true),
  replacementUserId: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const includePast = searchParams.get('includePast') === '1';
    const todayStr = formatDateYmd(new Date());

    const { userAbsences, ponyAssignments } = await getCollections();
    const dateFilter = includePast ? {} : { endDate: { $gte: todayStr } };
    const eff = await getEffectivePermissionsForUser(user);
    const isAdmin = eff.capabilities.canApproveAbsences;

    const list = await userAbsences
      .find(dateFilter)
      .sort({ startDate: 1, endDate: 1, createdAt: -1 })
      .limit(500)
      .toArray();

    // Sichtbarkeit:
    // - Genehmigte Abwesenheiten sehen alle
    // - Offene (pending) Antraege sehen Admins (alle) und der Antragsteller selbst
    // - Abgelehnte (rejected) Antraege sieht nur der Antragsteller selbst (bzw. Admin bei includePast)
    const visibleList = list.filter((ab) => {
      const st = ab.approvalStatus || 'approved';
      if (st === 'approved') return true;
      if (st === 'pending') return isAdmin || ab.userId === user._id;
      if (st === 'rejected') return ab.userId === user._id || (isAdmin && includePast);
      return false;
    });

    // Fuer offene Antraege die betroffenen Pony-Termine anreichern
    const pendingItems = visibleList.filter((ab) => ab.approvalStatus === 'pending');
    const dutiesByAbsenceId = new Map<string, UserAbsenceAffectedDuty[]>();

    if (pendingItems.length > 0) {
      const pendingUserIds = Array.from(new Set(pendingItems.map((p) => p.userId)));
      const minStart = pendingItems.reduce((m, p) => (p.startDate < m ? p.startDate : m), pendingItems[0].startDate);
      const maxEnd = pendingItems.reduce((m, p) => (p.endDate > m ? p.endDate : m), pendingItems[0].endDate);

      const candidateDuties = await ponyAssignments
        .find({
          userId: { $in: pendingUserIds },
          date: { $gte: minStart, $lte: maxEnd },
        })
        .sort({ date: 1 })
        .toArray();

      for (const p of pendingItems) {
        const matched = candidateDuties
          .filter((d) => d.userId === p.userId && d.date >= p.startDate && d.date <= p.endDate)
          .map((d) => ({
            _id: d._id,
            date: d.date,
            horseId: d.horseId,
            horseName: d.horseName,
            replacementUserId: d.replacementUserId || null,
            replacementUserDisplayName: d.replacementUserDisplayName || null,
          }));
        dutiesByAbsenceId.set(p._id, matched);
      }
    }

    const enriched = visibleList.map((ab) =>
      dutiesByAbsenceId.has(ab._id)
        ? { ...ab, affectedDuties: dutiesByAbsenceId.get(ab._id) }
        : ab
    );

    return NextResponse.json(
      { absences: enriched, today: todayStr },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/absences error:', err);
    return NextResponse.json(
      { error: 'Abwesenheitsliste konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createAbsenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Abwesenheitsdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.endDate < d.startDate) {
      return NextResponse.json(
        { error: 'Das Enddatum darf nicht vor dem Startdatum liegen.' },
        { status: 400 }
      );
    }

    const eff = await getEffectivePermissionsForUser(user);
    const isAdmin = eff.capabilities.canApproveAbsences;
    const isManager = eff.capabilities.canManagePonyPlan;
    const targetUserId = d.userId && d.userId.trim() ? d.userId.trim() : user._id;

    if (!isManager && targetUserId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur dich selbst abwesend melden.' },
        { status: 403 }
      );
    }

    const { userAbsences, ponyAssignments, shifts, users, channels, messages } = await getCollections();
    const targetUser = await users.findOne({ _id: targetUserId, active: true });
    if (!targetUser) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const targetDisplayName = targetUser.profile.displayName || targetUser.username;
    const actorDisplayName = user.profile.displayName || user.username;

    // Optionale (oder vom Admin direkt ausgewaehlte) Vertretung pruefen
    let replacementUser: typeof targetUser | null = null;
    const cleanReplId = d.replacementUserId?.trim() || null;
    if (cleanReplId) {
      if (cleanReplId === targetUser._id) {
        return NextResponse.json(
          { error: 'Die abwesende Person kann nicht als eigene Vertretung eingetragen werden.' },
          { status: 400 }
        );
      }
      replacementUser = await users.findOne({ _id: cleanReplId, active: true });
      if (!replacementUser) {
        return NextResponse.json(
          { error: 'Die ausgewaehlte Vertretung wurde nicht gefunden.' },
          { status: 404 }
        );
      }
      const replConflict = await userAbsences.findOne({
        userId: replacementUser._id,
        startDate: { $lte: d.endDate },
        endDate: { $gte: d.startDate },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      });
      if (replConflict) {
        return NextResponse.json(
          {
            error: `${replacementUser.profile.displayName || replacementUser.username} ist in diesem Zeitraum selbst abwesend (${USER_ABSENCE_REASON_LABELS[replConflict.reason]}).`,
          },
          { status: 409 }
        );
      }
    }

    const isVacationOrFree = d.reason === 'urlaub' || d.reason === 'frei';
    // Urlaub / Frei erfordert IMMER Admin-Zustimmung UND eingeplante Vertretung.
    // Nur wenn ein Admin direkt beim Anlegen bereits eine Vertretung festlegt, wird sofort genehmigt.
    const isPendingApproval = isVacationOrFree && !(isAdmin && Boolean(replacementUser));

    const periodLabel =
      d.startDate === d.endDate
        ? `am ${formatYmdShortDe(d.startDate)}`
        : `vom ${formatYmdShortDe(d.startDate)} bis ${formatYmdShortDe(d.endDate)}`;
    const reasonLabel = USER_ABSENCE_REASON_LABELS[d.reason];
    const replacementDisplayName = replacementUser
      ? replacementUser.profile.displayName || replacementUser.username
      : null;

    const doc: UserAbsenceRecord = {
      _id: crypto.randomUUID(),
      userId: targetUser._id,
      userDisplayName: targetDisplayName,
      username: targetUser.username,
      reason: d.reason,
      note: d.note.trim(),
      startDate: d.startDate,
      endDate: d.endDate,
      approvalStatus: isPendingApproval ? 'pending' : 'approved',
      replacementUserId: replacementUser ? replacementUser._id : null,
      replacementUserDisplayName: replacementDisplayName,
      replacementUsername: replacementUser ? replacementUser.username : null,
      markPonyDutiesAbsent: d.markPonyDutiesAbsent,
      notifyChat: d.notifyChat,
      approvedBy: isPendingApproval ? null : user._id,
      approvedByName: isPendingApproval ? null : actorDisplayName,
      approvedAt: isPendingApproval ? null : now,
      rejectedBy: null,
      rejectedByName: null,
      rejectedAt: null,
      rejectionReason: null,
      createdBy: user._id,
      createdByName: actorDisplayName,
      createdAt: now,
      updatedAt: now,
    };

    await userAbsences.insertOne(doc);

    // FALL 1: Urlaub / Frei wartet auf Admin-Genehmigung + Vertretung
    if (isPendingApproval) {
      const affectedDuties = await ponyAssignments
        .find({
          userId: targetUser._id,
          date: { $gte: d.startDate, $lte: d.endDate },
        })
        .sort({ date: 1 })
        .toArray();

      await recordActivity({
        action: 'absence_requested',
        actor: user,
        targetUserId: targetUser._id,
        targetUsername: targetUser.username,
        details: `${reasonLabel}-Antrag gestellt: ${targetDisplayName} ${periodLabel} (wartet auf Admin-Genehmigung & Vertretung${replacementDisplayName ? `, Vorschlag: ${replacementDisplayName}` : ''}).`,
      });

      await notifyAdminsOfAbsenceRequest({
        requester: targetUser,
        reason: d.reason,
        startDate: d.startDate,
        endDate: d.endDate,
        note: d.note,
        affectedPonyCount: affectedDuties.length,
        proposedReplacementName: replacementDisplayName,
      });

      publishRealtimeEvent({ topic: 'absences', action: 'requested', actorId: user._id });
      publishRealtimeEvent({ topic: 'pony', action: 'absence_requested', actorId: user._id });

      return NextResponse.json(
        {
          absence: {
            ...doc,
            affectedDuties: affectedDuties.map((item) => ({
              _id: item._id,
              date: item.date,
              horseId: item.horseId,
              horseName: item.horseName,
              replacementUserId: item.replacementUserId || null,
              replacementUserDisplayName: item.replacementUserDisplayName || null,
            })),
          },
          pendingApproval: true,
          affectedPonyCount: affectedDuties.length,
          affectedShiftCount: 0,
        },
        { status: 201 }
      );
    }

    // FALL 2: Sofort genehmigt (Krankheit / Sonstiges, oder Admin mit direkt eingeplanter Vertretung)
    let affectedPonyCount = 0;
    if (d.markPonyDutiesAbsent) {
      const updateSet: Record<string, unknown> = {
        isAbsent: true,
        absenceReason: d.reason,
        absenceNote: d.note.trim() || null,
        absentAt: now,
        replacementUserId: replacementUser ? replacementUser._id : null,
        replacementUserDisplayName: replacementDisplayName,
        replacementUsername: replacementUser ? replacementUser.username : null,
        replacedAt: replacementUser ? now : null,
        updatedAt: now,
      };
      const res = await ponyAssignments.updateMany(
        {
          userId: targetUser._id,
          date: { $gte: d.startDate, $lte: d.endDate },
          $or: [
            { isAbsent: { $ne: true } },
            { replacementUserId: null },
            { replacementUserId: { $exists: false } },
          ],
        },
        { $set: updateSet }
      );
      affectedPonyCount = res.modifiedCount || 0;
    }

    await recordActivity({
      action: isVacationOrFree ? 'absence_approved' : 'absence_created',
      actor: user,
      targetUserId: targetUser._id,
      targetUsername: targetUser.username,
      details: replacementDisplayName
        ? `Abwesenheit eingetragen & genehmigt: ${targetDisplayName} (${reasonLabel}) ${periodLabel} • Vertretung: ${replacementDisplayName}.`
        : `Abwesenheit eingetragen: ${targetDisplayName} (${reasonLabel}) ${periodLabel}.`,
    });

    if (isVacationOrFree && replacementUser) {
      await notifyAbsenceDecision({
        requesterUserId: targetUser._id,
        requesterName: targetDisplayName,
        adminName: actorDisplayName,
        reason: d.reason,
        startDate: d.startDate,
        endDate: d.endDate,
        approved: true,
        replacementUserId: replacementUser._id,
        replacementName: replacementDisplayName,
        affectedPonyCount,
      });
    }

    if (d.notifyChat) {
      try {
        const generalChannel = await channels.findOne({ isPublic: true });
        if (generalChannel) {
          const extraPony = replacementDisplayName
            ? ` (Vertretung eingeplant: **${replacementDisplayName}**${affectedPonyCount > 0 ? `, ${affectedPonyCount} Pony-Termin${affectedPonyCount > 1 ? 'e' : ''}` : ''})`
            : affectedPonyCount > 0
            ? ` (${affectedPonyCount} Pony-Einteilung${affectedPonyCount > 1 ? 'en' : ''} sucht jetzt Ersatz im Pony-Plan!)`
            : '';
          const notePart = d.note.trim() ? ` — Hinweis: „${d.note.trim()}“` : '';
          await messages.insertOne({
            _id: crypto.randomUUID(),
            channelId: generalChannel._id,
            senderId: user._id,
            senderUsername: user.username,
            senderDisplayName: actorDisplayName,
            senderAvatarUrl: user.profile.avatarUrl || null,
            content: `🚫 Abwesenheit (${reasonLabel}): **${targetDisplayName}** ist ${periodLabel} nicht verfuegbar${notePart}.${extraPony}`,
            createdAt: now,
          });
        }
      } catch {
        // Optionaler Chat-Post
      }
    }

    // Betroffene Event-Schichten im Zeitraum pruefen & Leitung benachrichtigen
    const affectedShifts = await shifts
      .find({
        assigneeIds: targetUser._id,
        date: { $gte: d.startDate, $lte: d.endDate },
      })
      .toArray();
    for (const s of affectedShifts) {
      const slotLabels = (s.roleSlots || [])
        .filter((sl) => (sl.assigneeIds || []).includes(targetUser._id))
        .map((sl) => sl.label);
      await notifyPlannersOfShiftAbsence({
        shift: s,
        absentUser: targetUser,
        reason: d.reason,
        slotLabel: slotLabels.length > 0 ? slotLabels.join(', ') : null,
        note: d.note,
      });
    }

    publishRealtimeEvent({ topic: 'absences', action: 'created', actorId: user._id });
    publishRealtimeEvent({ topic: 'pony', action: 'absence', actorId: user._id });
    publishRealtimeEvent({ topic: 'shifts', action: 'absence', actorId: user._id });
    if (d.notifyChat) {
      publishRealtimeEvent({ topic: 'chat', action: 'absence_notice', actorId: user._id });
      publishRealtimeEvent({ topic: 'notifications', action: 'chat_unread', actorId: user._id });
      void (async () => {
        try {
          const allOtherUsers = await users
            .find({ _id: { $ne: user._id }, active: true }, { projection: { _id: 1 } })
            .toArray();
          const extraPony = replacementDisplayName
            ? ` (Vertretung: ${replacementDisplayName})`
            : affectedPonyCount > 0
            ? ` (${affectedPonyCount} Pony-Dienst${affectedPonyCount > 1 ? 'e' : ''} sucht Ersatz!)`
            : '';
          await sendWebPushToUsers(
            allOtherUsers.map((u) => u._id),
            {
              title: `Abwesenheit (${reasonLabel}): ${targetDisplayName}`,
              body: `${targetDisplayName} ist ${periodLabel} abwesend${extraPony}`,
              tag: `hr-absence-${doc._id}`,
              urgency: affectedPonyCount > 0 && !replacementDisplayName ? 'high' : 'normal',
              data: { targetModule: affectedPonyCount > 0 ? 'pony' : 'chat' },
            }
          );
        } catch {
          // ignorieren
        }
      })();
    }

    return NextResponse.json(
      {
        absence: doc,
        pendingApproval: false,
        affectedPonyCount,
        affectedShiftCount: affectedShifts.length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/absences error:', err);
    return NextResponse.json(
      { error: 'Abwesenheit konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
