import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import {
  notifyAbsenceDecision,
  notifyPlannersOfShiftAbsence,
} from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

const reviewAbsenceSchema = z.object({
  action: z.enum(['approve', 'reject']),
  replacementUserId: z.string().nullable().optional(),
  rejectionReason: z.string().max(300).optional().default(''),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canApproveAbsences) {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Urlaubs- oder Frei-Antraege genehmigen oder ablehnen.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = reviewAbsenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Genehmigungsdaten' },
        { status: 400 }
      );
    }

    const { userAbsences, ponyAssignments, shifts, users, channels, messages } = await getCollections();
    const existing = await userAbsences.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Abwesenheitsantrag nicht gefunden.' }, { status: 404 });
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const adminName = user.profile.displayName || user.username;
    const reasonLabel = USER_ABSENCE_REASON_LABELS[existing.reason] || existing.reason;
    const periodLabel =
      existing.startDate === existing.endDate
        ? `am ${formatYmdShortDe(existing.startDate)}`
        : `vom ${formatYmdShortDe(existing.startDate)} bis ${formatYmdShortDe(existing.endDate)}`;

    // ABLEHNEN
    if (d.action === 'reject') {
      const rejReason = (d.rejectionReason || '').trim();
      await userAbsences.updateOne(
        { _id: id },
        {
          $set: {
            approvalStatus: 'rejected',
            rejectedBy: user._id,
            rejectedByName: adminName,
            rejectedAt: now,
            rejectionReason: rejReason || null,
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: 'absence_rejected',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: `${reasonLabel}-Antrag von ${existing.userDisplayName} (${periodLabel}) abgelehnt${rejReason ? `: „${rejReason}“` : ''}.`,
      });

      await notifyAbsenceDecision({
        requesterUserId: existing.userId,
        requesterName: existing.userDisplayName,
        adminName,
        reason: existing.reason,
        startDate: existing.startDate,
        endDate: existing.endDate,
        approved: false,
        rejectionReason: rejReason || null,
      });

      const updated = await userAbsences.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'absences', action: 'rejected', actorId: user._id });
      publishRealtimeEvent({ topic: 'pony', action: 'absence_rejected', actorId: user._id });
      return NextResponse.json({ absence: updated });
    }

    // GENEHMIGEN (nur wenn Vertretung eingeplant ist!)
    const affectedDuties = await ponyAssignments
      .find({
        userId: existing.userId,
        date: { $gte: existing.startDate, $lte: existing.endDate },
      })
      .sort({ date: 1 })
      .toArray();

    const uncoveredDuties = affectedDuties.filter((dt) => !dt.replacementUserId);
    const chosenReplacementId =
      d.replacementUserId !== undefined
        ? d.replacementUserId?.trim() || null
        : existing.replacementUserId || null;

    // Harte Regel: Fuer Urlaub / Frei muss eine Vertretung eingeplant sein
    if (!chosenReplacementId && !(affectedDuties.length > 0 && uncoveredDuties.length === 0)) {
      return NextResponse.json(
        {
          error:
            'Urlaub / Frei kann erst genehmigt werden, wenn eine Vertretung ausgewaehlt und eingeplant ist.',
        },
        { status: 400 }
      );
    }

    let replacementUser = null;
    if (chosenReplacementId) {
      if (chosenReplacementId === existing.userId) {
        return NextResponse.json(
          { error: 'Die antragstellende Person kann nicht ihre eigene Vertretung sein.' },
          { status: 400 }
        );
      }
      replacementUser = await users.findOne({ _id: chosenReplacementId, active: true });
      if (!replacementUser) {
        return NextResponse.json(
          { error: 'Die ausgewaehlte Vertretung wurde nicht gefunden.' },
          { status: 404 }
        );
      }
      const replConflict = await userAbsences.findOne({
        _id: { $ne: id },
        userId: replacementUser._id,
        startDate: { $lte: existing.endDate },
        endDate: { $gte: existing.startDate },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      });
      if (replConflict) {
        return NextResponse.json(
          {
            error: `${replacementUser.profile.displayName || replacementUser.username} ist vom ${formatYmdShortDe(replConflict.startDate)} bis ${formatYmdShortDe(replConflict.endDate)} selbst abwesend.`,
          },
          { status: 409 }
        );
      }
    }

    const replacementName = replacementUser
      ? replacementUser.profile.displayName || replacementUser.username
      : existing.replacementUserDisplayName || null;

    await userAbsences.updateOne(
      { _id: id },
      {
        $set: {
          approvalStatus: 'approved',
          replacementUserId: replacementUser ? replacementUser._id : existing.replacementUserId || null,
          replacementUserDisplayName: replacementName,
          replacementUsername: replacementUser ? replacementUser.username : existing.replacementUsername || null,
          approvedBy: user._id,
          approvedByName: adminName,
          approvedAt: now,
          rejectedBy: null,
          rejectedByName: null,
          rejectedAt: null,
          rejectionReason: null,
          updatedAt: now,
        },
      }
    );

    // Betroffene Pony-Termine als abwesend markieren und Vertretung direkt zuweisen
    let affectedPonyCount = 0;
    if (existing.markPonyDutiesAbsent !== false && affectedDuties.length > 0) {
      if (replacementUser) {
        const res = await ponyAssignments.updateMany(
          {
            userId: existing.userId,
            date: { $gte: existing.startDate, $lte: existing.endDate },
            $or: [{ replacementUserId: null }, { replacementUserId: { $exists: false } }],
          },
          {
            $set: {
              isAbsent: true,
              absenceReason: existing.reason,
              absenceNote: existing.note || null,
              absentAt: now,
              replacementUserId: replacementUser._id,
              replacementUserDisplayName: replacementName,
              replacementUsername: replacementUser.username,
              replacedAt: now,
              updatedAt: now,
            },
          }
        );
        affectedPonyCount = res.modifiedCount || 0;
      } else {
        affectedPonyCount = affectedDuties.length;
      }
    }

    await recordActivity({
      action: 'absence_approved',
      actor: user,
      targetUserId: existing.userId,
      targetUsername: existing.username,
      details: `${reasonLabel}-Antrag von ${existing.userDisplayName} (${periodLabel}) genehmigt${replacementName ? ` • Vertretung: ${replacementName}` : ''}.`,
    });

    await notifyAbsenceDecision({
      requesterUserId: existing.userId,
      requesterName: existing.userDisplayName,
      adminName,
      reason: existing.reason,
      startDate: existing.startDate,
      endDate: existing.endDate,
      approved: true,
      replacementUserId: replacementUser ? replacementUser._id : null,
      replacementName,
      affectedPonyCount,
    });

    if (existing.notifyChat !== false) {
      try {
        const generalChannel = await channels.findOne({ isPublic: true });
        if (generalChannel) {
          const replPart = replacementName
            ? ` • Vertretung: **${replacementName}**${affectedPonyCount > 0 ? ` (${affectedPonyCount} Pony-Termin${affectedPonyCount > 1 ? 'e' : ''})` : ''}`
            : '';
          const notePart = existing.note ? ` — Hinweis: „${existing.note}“` : '';
          await messages.insertOne({
            _id: crypto.randomUUID(),
            channelId: generalChannel._id,
            senderId: user._id,
            senderUsername: user.username,
            senderDisplayName: adminName,
            senderAvatarUrl: user.profile.avatarUrl || null,
            content: `✅ ${reasonLabel} genehmigt: **${existing.userDisplayName}** ist ${periodLabel} nicht da${replPart}${notePart}.`,
            createdAt: now,
          });
        }
      } catch {
        // Optionaler Chat-Post
      }
    }

    // Event-Schichten im Zeitraum pruefen & Planer informieren
    const targetUserDoc = await users.findOne({ _id: existing.userId });
    if (targetUserDoc) {
      const affectedShifts = await shifts
        .find({
          assigneeIds: existing.userId,
          date: { $gte: existing.startDate, $lte: existing.endDate },
        })
        .toArray();
      for (const s of affectedShifts) {
        const slotLabels = (s.roleSlots || [])
          .filter((sl) => (sl.assigneeIds || []).includes(existing.userId))
          .map((sl) => sl.label);
        await notifyPlannersOfShiftAbsence({
          shift: s,
          absentUser: targetUserDoc,
          reason: existing.reason,
          slotLabel: slotLabels.length > 0 ? slotLabels.join(', ') : null,
          note: existing.note,
        });
      }
    }

    const updated = await userAbsences.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'absences', action: 'approved', actorId: user._id });
    publishRealtimeEvent({ topic: 'pony', action: 'absence_approved', actorId: user._id });
    publishRealtimeEvent({ topic: 'shifts', action: 'absence', actorId: user._id });
    publishRealtimeEvent({ topic: 'chat', action: 'absence_approved', actorId: user._id });

    return NextResponse.json({ absence: updated, affectedPonyCount });
  } catch (err) {
    console.error('PATCH /api/absences/[id] error:', err);
    return NextResponse.json(
      { error: 'Antrag konnte nicht bearbeitet werden.' },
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
    const { userAbsences, ponyAssignments } = await getCollections();
    const existing = await userAbsences.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Abwesenheit nicht gefunden' }, { status: 404 });
    }

    const delEff = await getEffectivePermissionsForUser(user);
    const isManager = delEff.capabilities.canManagePonyPlan;
    if (!isManager && existing.userId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur deine eigene Abwesenheit aufheben.' },
        { status: 403 }
      );
    }

    const wasApproved = !existing.approvalStatus || existing.approvalStatus === 'approved';
    await userAbsences.deleteOne({ _id: id });

    // Nur bei genehmigten Abwesenheiten offene Pony-Termine wiederherstellen
    if (wasApproved) {
      const todayStr = formatDateYmd(new Date());
      const restoreFrom = existing.startDate > todayStr ? existing.startDate : todayStr;
      if (restoreFrom <= existing.endDate) {
        await ponyAssignments.updateMany(
          {
            userId: existing.userId,
            date: { $gte: restoreFrom, $lte: existing.endDate },
            isAbsent: true,
            $or: [{ replacementUserId: null }, { replacementUserId: { $exists: false } }],
          },
          {
            $set: {
              isAbsent: false,
              absenceReason: null,
              absenceNote: null,
              absentAt: null,
              updatedAt: new Date().toISOString(),
            },
          }
        );
      }
    }

    await recordActivity({
      action: 'absence_deleted',
      actor: user,
      targetUserId: existing.userId,
      targetUsername: existing.username,
      details: `Abwesenheit/Antrag von ${existing.userDisplayName} (${existing.startDate} bis ${existing.endDate}) entfernt.`,
    });

    publishRealtimeEvent({ topic: 'absences', action: 'deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'pony', action: 'absence_deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'shifts', action: 'absence_deleted', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/absences/[id] error:', err);
    return NextResponse.json(
      { error: 'Abwesenheit konnte nicht aufgehoben werden.' },
      { status: 500 }
    );
  }
}
