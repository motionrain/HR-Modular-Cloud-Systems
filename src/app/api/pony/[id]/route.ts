import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManagePonyPlanEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { ALL_PONY_CARE_ACTIVITY_KEYS, formatCareActivitiesText, formatYmdShortDe, PONY_ABSENCE_LABELS, PONY_CARE_MOOD_MAP, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { notifyParentsDirectChat } from '@/lib/parent-notify';

export const dynamic = 'force-dynamic';

const patchAssignmentSchema = z.object({
  action: z
    .enum(['edit', 'move', 'absent', 'cancel_absent', 'takeover', 'cancel_takeover', 'parent_approve', 'parent_takeover', 'document', 'confirm_certain'])
    .optional()
    .default('edit'),
  scope: z.enum(['single', 'series']).optional().default('single'),
  horseId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  userId: z.string().optional(),
  taskKind: z
    .enum(['misten_bewegen', 'misten', 'bewegen', 'fuettern', 'pflege'])
    .optional(),
  note: z.string().max(300).optional(),
  isUncertain: z.boolean().optional(),
  absenceReason: z.enum(['krankheit', 'urlaub', 'frei', 'schule_arbeit', 'sonstiges']).optional(),
  absenceNote: z.string().max(300).optional(),
  notifyChat: z.boolean().optional().default(true),
  careCompleted: z.boolean().optional(),
  careActivities: z
    .array(
      z.string().refine(
        (k) => (ALL_PONY_CARE_ACTIVITY_KEYS as string[]).includes(k),
        { message: 'Ungueltige Aktivitaet' }
      )
    )
    .optional(),
  careMood: z
    .enum(['sehr_gut', 'gut', 'mittel', 'nicht_gut', 'unzufrieden'])
    .nullable()
    .optional(),
  careNote: z.string().max(400).optional(),
  careHasIssue: z.boolean().optional().default(false),
  notifyChatOnIssue: z.boolean().optional().default(true),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Aenderungsdaten' }, { status: 400 });
    }

    const { ponyAssignments, ponyHorses, users, userAbsences, channels, messages } = await getCollections();
    const existing = await ponyAssignments.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Eintrag nicht gefunden' }, { status: 404 });
    }

    const d = parsed.data;
    const childRecord = await users.findOne({ _id: existing.userId });
    const isParentOfEntry = Boolean(childRecord && (childRecord.parentUserIds || []).includes(user._id));
    const isManager = (await canUserManagePonyPlanEffective(user));
    const isOwner = existing.userId === user._id;
    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;

    // 1. Admin/Manager/Verwaltung Drag & Drop Verschiebung
    if (d.action === 'move') {
      if (!isManager) {
        return NextResponse.json(
          { error: 'Nur Admin, Manager oder Verwaltung duerfen Eintraege per Drag & Drop verschieben.' },
          { status: 403 }
        );
      }

      const nextHorseId = d.horseId || existing.horseId;
      const nextDate = d.date || existing.date;
      const conflictAbs = await userAbsences.findOne({
        userId: existing.userId,
        startDate: { $lte: nextDate },
        endDate: { $gte: nextDate },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      });
      if (conflictAbs) {
        return NextResponse.json(
          {
            error: `${existing.userDisplayName} ist vom ${formatYmdShortDe(conflictAbs.startDate)} bis ${formatYmdShortDe(conflictAbs.endDate)} (${USER_ABSENCE_REASON_LABELS[conflictAbs.reason]}) abwesend und an diesem Tag nicht verfuegbar.`,
          },
          { status: 409 }
        );
      }

      const horse = await ponyHorses.findOne({ _id: nextHorseId });
      if (!horse) {
        return NextResponse.json({ error: 'Ziel-Pferd nicht gefunden.' }, { status: 404 });
      }

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            horseId: horse._id,
            horseName: horse.name,
            date: nextDate,
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: 'pony_updated',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: `${existing.userDisplayName} verschoben nach ${horse.name} (${nextDate}).`,
      });

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 2. Abwesend melden (Krankheit / Ausfall -> Ersatz gesucht!)
    if (d.action === 'absent') {
      if (!isOwner && !isManager) {
        return NextResponse.json(
          { error: 'Du kannst nur deine eigenen Termine abwesend melden.' },
          { status: 403 }
        );
      }

      const reason = d.absenceReason || 'krankheit';
      const absNote = (d.absenceNote || '').trim();

      if (user.role !== 'admin' && (reason === 'urlaub' || reason === 'frei')) {
        return NextResponse.json(
          {
            error:
              'Urlaub und Frei muessen als Antrag ueber „Abwesend melden“ gestellt werden, damit der Admin benachrichtigt wird und eine Vertretung einplanen kann.',
          },
          { status: 400 }
        );
      }

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            isAbsent: true,
            absenceReason: reason,
            absenceNote: absNote || null,
            absentAt: now,
            replacementUserId: null,
            replacementUserDisplayName: null,
            replacementUsername: null,
            replacedAt: null,
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: 'pony_absence',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: `Abwesenheit gemeldet: ${existing.userDisplayName} fuer ${existing.horseName} am ${existing.date} (${PONY_ABSENCE_LABELS[reason]}).`,
      });

      // Optional automatische Benachrichtigung im oeffentlichen Team-Chat ("Allgemein"), damit schnell Ersatz gefunden wird
      if (d.notifyChat) {
        try {
          const generalChannel = await channels.findOne({ isPublic: true });
          if (generalChannel) {
            const dateFormatted = new Date(`${existing.date}T12:00:00`).toLocaleDateString('de-DE', {
              weekday: 'short',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            });
            await messages.insertOne({
              _id: crypto.randomUUID(),
              channelId: generalChannel._id,
              senderId: user._id,
              senderUsername: user.username,
              senderDisplayName: actorName,
              senderAvatarUrl: user.profile.avatarUrl || null,
              content:
                `🐴 Ersatz gesucht (${PONY_ABSENCE_LABELS[reason]}): ${existing.userDisplayName} faellt am ${dateFormatted} bei **${existing.horseName}** aus.` +
                (absNote ? ` Hinweis: „${absNote}“` : '') +
                ` — Wer kann im Pony-Einteilungsplan die Vertretung uebernehmen?`,
              createdAt: now,
            });
          }
        } catch {
          // Chat-Hinweis ist optional und darf Speichern nicht blockieren
        }
      }

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 3. Abwesenheit zuruecknehmen (wieder gesund / doch Zeit)
    if (d.action === 'cancel_absent') {
      if (!isOwner && !isManager) {
        return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
      }

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            isAbsent: false,
            absenceReason: null,
            absenceNote: null,
            absentAt: null,
            replacementUserId: null,
            replacementUserDisplayName: null,
            replacementUsername: null,
            replacedAt: null,
            updatedAt: now,
          },
        }
      );

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 4. Vertretung uebernehmen (jeder angemeldete Benutzer kann einspringen!)
    if (d.action === 'takeover') {
      const selfAbs = await userAbsences.findOne({
        userId: user._id,
        startDate: { $lte: existing.date },
        endDate: { $gte: existing.date },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      });
      if (selfAbs) {
        return NextResponse.json(
          {
            error: `Du bist selbst vom ${formatYmdShortDe(selfAbs.startDate)} bis ${formatYmdShortDe(selfAbs.endDate)} (${USER_ABSENCE_REASON_LABELS[selfAbs.reason]}) abwesend gemeldet.`,
          },
          { status: 409 }
        );
      }
      const isChildTakeover =
        !isManager && (Boolean(user.isChild) || (user.parentUserIds || []).length > 0);

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            isAbsent: true,
            replacementUserId: user._id,
            replacementUserDisplayName: actorName,
            replacementUsername: user.username,
            replacedAt: now,
            approvalStatus: isChildTakeover ? 'pending_parent' : 'approved',
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: 'pony_takeover',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: isChildTakeover
          ? `${actorName} moechte als Vertretung fuer ${existing.userDisplayName} bei ${existing.horseName} am ${existing.date} einspringen (Geistereintrag — wartet auf Eltern).`
          : `${actorName} uebernimmt Vertretung fuer ${existing.userDisplayName} bei ${existing.horseName} am ${existing.date}.`,
      });

      if (isChildTakeover) {
        await notifyParentsDirectChat({
          child: user,
          text: `👻 Eltern-Bestaetigung im Pony-Plan erforderlich: **${actorName}** moechte am ${formatYmdShortDe(existing.date)} als Vertretung bei **${existing.horseName}** einspringen. Bitte oben in der Cloud bestaetigen oder ablehnen.`,
        });
      }

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'takeover', actorId: user._id });
      if (isChildTakeover) publishRealtimeEvent({ topic: 'approvals', action: 'created', actorId: user._id });
      return NextResponse.json({ assignment: updated, pendingParent: isChildTakeover });
    }

    // 5. Vertretung wieder freigeben
    if (d.action === 'cancel_takeover') {
      if (existing.replacementUserId !== user._id && !isManager) {
        return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
      }

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            replacementUserId: null,
            replacementUserDisplayName: null,
            replacementUsername: null,
            replacedAt: null,
            updatedAt: now,
          },
        }
      );

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 5b. Eltern-Bestaetigung (Geistereintrag -> offiziell bestaetigt)
    if (d.action === 'parent_approve') {
      if (!isParentOfEntry && !isManager) {
        return NextResponse.json(
          { error: 'Nur zugewiesene Eltern oder Verwaltung duerfen diesen Eintrag bestaetigen.' },
          { status: 403 }
        );
      }
      if (d.scope === 'series' && existing.seriesId) {
        const res = await ponyAssignments.updateMany(
          { seriesId: existing.seriesId, userId: existing.userId, approvalStatus: 'pending_parent' },
          {
            $set: {
              approvalStatus: 'approved',
              approvedBy: user._id,
              approvedByName: actorName,
              approvedAt: now,
              updatedAt: now,
            },
          }
        );
        await recordActivity({
          action: 'parent_approved',
          actor: user,
          targetUserId: existing.userId,
          targetUsername: existing.username,
          details: `${actorName} hat ${res.modifiedCount} Pony-Termine von ${existing.userDisplayName} (${existing.horseName}) bestaetigt.`,
        });
        const updated = await ponyAssignments.findOne({ _id: id });
        publishRealtimeEvent({ topic: 'pony', action: 'approved', actorId: user._id });
        publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
        return NextResponse.json({ assignment: updated, count: res.modifiedCount });
      }

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            approvalStatus: 'approved',
            approvedBy: user._id,
            approvedByName: actorName,
            approvedAt: now,
            updatedAt: now,
          },
        }
      );
      await recordActivity({
        action: 'parent_approved',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: `${actorName} hat den Pony-Termin von ${existing.userDisplayName} (${existing.horseName} am ${existing.date}) bestaetigt.`,
      });
      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ assignment: updated, count: 1 });
    }

    // 5c. Eltern uebernehmen den Termin des Kindes komplett auf sich selbst
    if (d.action === 'parent_takeover') {
      if (!isParentOfEntry && !isManager) {
        return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
      }
      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            userId: user._id,
            userDisplayName: actorName,
            username: user.username,
            approvalStatus: 'approved',
            approvedBy: user._id,
            approvedByName: actorName,
            approvedAt: now,
            note: existing.note
              ? `${existing.note} (Uebernommen von ${actorName})`
              : `Uebernommen von ${actorName} fuer ${existing.userDisplayName}`,
            updatedAt: now,
          },
        }
      );
      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 5d. Schlichte Pflege-Dokumentation — STRIKT nur eigene Schicht (oder Admin / Manager / Verwaltung)!
    if (d.action === 'document') {
      const isEffectiveCarer =
        existing.isAbsent && existing.replacementUserId
          ? existing.replacementUserId === user._id
          : !existing.isAbsent && existing.userId === user._id;

      if (!isEffectiveCarer && !isManager) {
        return NextResponse.json(
          {
            error:
              'Du darfst nur deine eigenen Pflege-Dokus eintragen (fuer fremde Eintraege nur Admin, Manager oder Verwaltung).',
          },
          { status: 403 }
        );
      }

      if (!isManager && existing.approvalStatus === 'pending_parent') {
        return NextResponse.json(
          { error: 'Dieser Geistereintrag muss zuerst von deinen Eltern bestaetigt werden.' },
          { status: 409 }
        );
      }

      const cleanActivities = Array.from(new Set(d.careActivities || [])) as import('@/types').PonyCareActivityKey[];
      const cleanCareNote = (d.careNote || '').trim();
      const cleanMood = d.careMood ?? null;
      const hasIssue = Boolean(d.careHasIssue);
      const completed =
        d.careCompleted !== undefined
          ? d.careCompleted
          : cleanActivities.length > 0 || cleanCareNote.length > 0 || hasIssue || Boolean(cleanMood);

      await ponyAssignments.updateOne(
        { _id: id },
        {
          $set: {
            careCompleted: completed,
            careActivities: cleanActivities,
            careMood: completed ? cleanMood : null,
            careNote: cleanCareNote || null,
            careHasIssue: completed ? hasIssue : false,
            careLoggedAt: completed ? now : null,
            careLoggedBy: completed ? user._id : null,
            careLoggedByName: completed ? actorName : null,
            updatedAt: now,
          },
        }
      );

      const actList = formatCareActivitiesText(cleanActivities);
      const moodTxt = cleanMood && PONY_CARE_MOOD_MAP[cleanMood] ? ` [Stimmung: ${PONY_CARE_MOOD_MAP[cleanMood].label}]` : '';
      await recordActivity({
        action: 'pony_documented',
        actor: user,
        targetUserId: existing.userId,
        targetUsername: existing.username,
        details: completed
          ? `${hasIssue ? '[AUFFAELLIGKEIT] ' : ''}Pflege-Doku fuer ${existing.horseName} (${existing.date}) von ${actorName}: ${actList || 'Erledigt'}${moodTxt}${cleanCareNote ? ` — „${cleanCareNote}“` : ''}`
          : `Pflege-Doku fuer ${existing.horseName} (${existing.date}) zurueckgesetzt.`,
      });

      if (completed && hasIssue && d.notifyChatOnIssue) {
        try {
          const generalChannel = await channels.findOne({ isPublic: true });
          if (generalChannel) {
            await messages.insertOne({
              _id: crypto.randomUUID(),
              channelId: generalChannel._id,
              senderId: user._id,
              senderUsername: user.username,
              senderDisplayName: actorName,
              senderAvatarUrl: user.profile.avatarUrl || null,
              content:
                `⚠️ Besonderheit / Vorfall bei **${existing.horseName}** (${formatYmdShortDe(existing.date)}, gemeldet von ${actorName}): ` +
                (cleanCareNote ? `„${cleanCareNote}“` : 'Bitte im Pony-Plan nachschauen!'),
              createdAt: now,
            });
          }
        } catch {
          // Optionaler Chat-Hinweis
        }
      }

      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
    }

    // 5e. Unsicheren Termin als sicher bestaetigen (Einzeltermin oder komplette Serie)
    if (d.action === 'confirm_certain') {
      if (!isOwner && !isParentOfEntry && !isManager) {
        return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
      }
      if (d.scope === 'series' && existing.seriesId) {
        const res = await ponyAssignments.updateMany(
          { seriesId: existing.seriesId, userId: existing.userId, date: { $gte: existing.date } },
          { $set: { isUncertain: false, updatedAt: now } }
        );
        await recordActivity({
          action: 'pony_updated',
          actor: user,
          details: `${existing.userDisplayName} bei ${existing.horseName} (${res.modifiedCount || 1} Termine) als sicher bestaetigt.`,
        });
        const updated = await ponyAssignments.findOne({ _id: id });
        publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
        return NextResponse.json({ assignment: updated, count: res.modifiedCount || 1 });
      }
      await ponyAssignments.updateOne(
        { _id: id },
        { $set: { isUncertain: false, updatedAt: now } }
      );
      await recordActivity({
        action: 'pony_updated',
        actor: user,
        details: `${existing.userDisplayName} bei ${existing.horseName} am ${existing.date} als sicher bestaetigt.`,
      });
      const updated = await ponyAssignments.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated, count: 1 });
    }

    // 6. Standard-Bearbeitung (Aufgabe / Notiz / Eltern- oder Admin-Umplanung)
    if (!isOwner && !isParentOfEntry && !isManager) {
      return NextResponse.json(
        { error: 'Du kannst nur deine eigenen Eintraege (oder die deiner Kinder) bearbeiten.' },
        { status: 403 }
      );
    }

    const updates: Record<string, unknown> = { updatedAt: now };
    if (d.taskKind !== undefined) updates.taskKind = d.taskKind;
    if (d.note !== undefined) updates.note = d.note.trim();
    if (d.isUncertain !== undefined) updates.isUncertain = Boolean(d.isUncertain);

    if ((isParentOfEntry || isManager) && existing.approvalStatus === 'pending_parent') {
      updates.approvalStatus = 'approved';
      updates.approvedBy = user._id;
      updates.approvedByName = actorName;
      updates.approvedAt = now;
    }

    if (isManager || isParentOfEntry) {
      if (d.date !== undefined) updates.date = d.date;
      if (d.horseId !== undefined) {
        const h = await ponyHorses.findOne({ _id: d.horseId });
        if (h) {
          updates.horseId = h._id;
          updates.horseName = h.name;
        }
      }
      if (d.userId !== undefined) {
        const tu = await users.findOne({ _id: d.userId, active: true });
        if (tu) {
          updates.userId = tu._id;
          updates.userDisplayName = tu.profile.displayName || tu.username;
          updates.username = tu.username;
        }
      }
    }

    await ponyAssignments.updateOne({ _id: id }, { $set: updates });
    await recordActivity({
      action: 'pony_updated',
      actor: user,
      details: `Pony-Einteilung fuer ${existing.horseName} am ${existing.date} aktualisiert.`,
    });

    const updated = await ponyAssignments.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'pony', action: 'updated', actorId: user._id });
      return NextResponse.json({ assignment: updated });
  } catch (err) {
    console.error('PATCH /api/pony/[id] error:', err);
    return NextResponse.json(
      { error: 'Eintrag konnte nicht aktualisiert werden.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') === 'series' ? 'series' : 'single';

    const { ponyAssignments, users } = await getCollections();
    const existing = await ponyAssignments.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Eintrag nicht gefunden' }, { status: 404 });
    }

    const childRecord = await users.findOne({ _id: existing.userId });
    const isParentOfEntry = Boolean(childRecord && (childRecord.parentUserIds || []).includes(user._id));
    const isManager = (await canUserManagePonyPlanEffective(user));
    if (!isManager && !isParentOfEntry && existing.userId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur deine eigenen Eintraege (oder die deiner Kinder) entfernen.' },
        { status: 403 }
      );
    }

    if (scope === 'series' && existing.seriesId) {
      const res = await ponyAssignments.deleteMany({
        seriesId: existing.seriesId,
        date: { $gte: existing.date },
      });
      await recordActivity({
        action: 'pony_deleted',
        actor: user,
        details: `Wiederkehrende Pony-Einteilung (${res.deletedCount} Termine) von ${existing.userDisplayName} bei ${existing.horseName} entfernt.`,
      });
      publishRealtimeEvent({ topic: 'pony', action: 'deleted', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    await ponyAssignments.deleteOne({ _id: id });
    await recordActivity({
      action: 'pony_deleted',
      actor: user,
      details: `Eintrag von ${existing.userDisplayName} bei ${existing.horseName} am ${existing.date} entfernt.`,
    });
    publishRealtimeEvent({ topic: 'pony', action: 'deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
    return NextResponse.json({ ok: true, deletedCount: 1 });
  } catch (err) {
    console.error('DELETE /api/pony/[id] error:', err);
    return NextResponse.json(
      { error: 'Eintrag konnte nicht entfernt werden.' },
      { status: 500 }
    );
  }
}
