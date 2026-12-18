import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManageShiftsEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { notifyPlannersOfShiftAbsence, notifyShiftAssignments } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import {
  computeDurationMinutes,
  getShiftSlotStats,
  getShiftUserAbsence,
  getSlotOccupancy,
  normalizeHexColor,
} from '@/lib/shifts';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { notifyParentsDirectChat } from '@/lib/parent-notify';
import {
  ShiftAbsenceEntry,
  ShiftGuestAssignee,
  ShiftRoleSlot,
  UserAbsenceRecord,
} from '@/types';

export const dynamic = 'force-dynamic';

const roleSlotSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  label: z.string().min(1).max(60),
  maxHelpers: z.number().int().min(0).max(50).optional().default(1),
  assigneeIds: z.array(z.string()).optional().default([]),
});

const guestAssigneeSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  name: z.string().min(1).max(80),
  note: z.string().max(160).optional().default(''),
  slotId: z.string().nullable().optional(),
  addedBy: z.string().optional(),
  addedAt: z.string().optional(),
});

const patchShiftSchema = z.object({
  action: z
    .enum(['update', 'join', 'leave', 'report_absence', 'cancel_absence'])
    .optional()
    .default('update'),
  slotId: z.string().nullable().optional(),
  absenceReason: z.enum(['krankheit', 'urlaub', 'sonstiges']).optional().default('krankheit'),
  absenceNote: z.string().max(240).optional().default(''),
  alsoCreateGlobalAbsence: z.boolean().optional().default(false),
  targetUserId: z.string().optional(),
  eventId: z.string().nullable().optional(),
  eventTitle: z.string().max(140).nullable().optional(),
  areaId: z.string().nullable().optional(),
  areaName: z.string().max(80).nullable().optional(),
  maxHelpers: z.number().int().min(0).max(100).optional(),
  fixedAssignment: z.boolean().optional(),
  roleSlots: z.array(roleSlotSchema).max(40).optional(),
  guestAssignees: z.array(guestAssigneeSchema).max(50).optional(),
  title: z.string().min(1).max(140).optional(),
  shiftType: z.enum(['frueh', 'spaet', 'nacht', 'ganztag', 'event', 'bereitschaft', 'custom']).optional(),
  categoryId: z.string().nullable().optional(),
  categoryName: z.string().max(80).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  description: z.string().max(3000).optional(),
  location: z.string().max(160).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  columnSlot: z.union([z.literal(0), z.literal(1)]).optional(),
  assigneeIds: z.array(z.string()).optional(),
  pendingAssigneeIds: z.array(z.string()).optional(),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional(),
  scope: z.enum(['single', 'series']).optional().default('single'),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { shifts, shiftCategories, shiftEvents, userAbsences } = await getCollections();
    const existing = await shifts.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Schicht nicht gefunden' }, { status: 404 });

    const parentEvent = existing.eventId
      ? await shiftEvents.findOne({ _id: existing.eventId })
      : null;
    const canManage = await canUserManageShiftsEffective(user);

    if (parentEvent?.status === 'draft' && !canManage) {
      return NextResponse.json(
        { error: 'Dieses Event ist noch im Entwurfsmodus und noch nicht veroeffentlicht.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = patchShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Aenderung' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const existingSlots = Array.isArray(existing.roleSlots) ? existing.roleSlots : [];
    const dayGlobalAbsences = await userAbsences
      .find({ startDate: { $lte: existing.date }, endDate: { $gte: existing.date } })
      .toArray();

    // 1. SELBST-BEITRITT / VERTRETUNG UEBERNEHMEN
    if (d.action === 'join') {
      if (parentEvent?.status === 'completed') {
        return NextResponse.json(
          { error: 'Dieses Event ist bereits abgeschlossen.' },
          { status: 409 }
        );
      }

      const absOnDay = dayGlobalAbsences.find((a) => a.userId === user._id);
      if (absOnDay) {
        return NextResponse.json(
          {
            error: `Du bist vom ${formatYmdShortDe(absOnDay.startDate)} bis ${formatYmdShortDe(absOnDay.endDate)} (${USER_ABSENCE_REASON_LABELS[absOnDay.reason]}) abwesend gemeldet und kannst keiner Schicht beitreten.`,
          },
          { status: 409 }
        );
      }

      const isFixed = Boolean(existing.fixedAssignment);
      const isChild =
        (Boolean(user.isChild) || (user.parentUserIds || []).length > 0) && !canManage;

      let chosenSlotLabel: string | null = null;
      let nextAssignees: string[];
      let nextRoleSlots: ShiftRoleSlot[] | undefined;

      if (existingSlots.length > 0) {
        if (!d.slotId) {
          return NextResponse.json(
            { error: 'Bitte waehle zuerst einen konkreten Posten / ein Pony aus.' },
            { status: 400 }
          );
        }
        const targetSlot = existingSlots.find((sl) => sl.id === d.slotId);
        if (!targetSlot) {
          return NextResponse.json({ error: 'Ausgewaehlter Posten nicht gefunden.' }, { status: 404 });
        }

        const occ = getSlotOccupancy(existing, targetSlot, dayGlobalAbsences);
        const alreadyActiveInSlot = occ.activeMembers.includes(user._id);

        if (isFixed && !alreadyActiveInSlot && !occ.hasFreedAbsenceSpot) {
          return NextResponse.json(
            {
              error: `Der Posten „${targetSlot.label}“ ist gesperrt (feste Zuteilung durch Admin/Manager/Verwaltung). Ein Eintragen ist nur moeglich, wenn ein Platz durch Krank-/Urlaubsmeldung frei wird.`,
            },
            { status: 403 }
          );
        }

        if (!alreadyActiveInSlot && occ.isFull) {
          return NextResponse.json(
            { error: `Der Posten „${targetSlot.label}“ ist bereits voll besetzt (${occ.capacity}/${occ.capacity}).` },
            { status: 409 }
          );
        }

        chosenSlotLabel = targetSlot.label;
        nextRoleSlots = existingSlots.map((sl) =>
          sl.id === targetSlot.id
            ? { ...sl, assigneeIds: Array.from(new Set([...(sl.assigneeIds || []), user._id])) }
            : sl
        );
        nextAssignees = Array.from(new Set(nextRoleSlots.flatMap((sl) => sl.assigneeIds || [])));
      } else {
        const st = getShiftSlotStats(existing, dayGlobalAbsences);
        const userCurrentlyAbsent = Boolean(
          getShiftUserAbsence(existing, user._id, null, dayGlobalAbsences)
        );
        const alreadyActive = (existing.assigneeIds || []).includes(user._id) && !userCurrentlyAbsent;

        if (isFixed && !alreadyActive && !st.hasFreedAbsenceSpot) {
          return NextResponse.json(
            {
              error: 'Diese Schicht ist gesperrt (feste Zuteilung durch Admin/Manager/Verwaltung). Ein Eintragen ist nur moeglich, wenn ein Platz durch Krank-/Urlaubsmeldung frei wird.',
            },
            { status: 403 }
          );
        }

        if (!alreadyActive && st.isFull) {
          return NextResponse.json(
            { error: `Diese Schicht ist bereits voll besetzt (${st.capacity}/${st.capacity} Plaetze).` },
            { status: 409 }
          );
        }
        nextAssignees = Array.from(new Set([...(existing.assigneeIds || []), user._id]));
      }

      const cleanedAbsences = (existing.absentAssignees || []).filter(
        (a) => !(a.userId === user._id && (!d.slotId || !a.slotId || a.slotId === d.slotId))
      );

      const nextPending = isChild
        ? Array.from(new Set([...(existing.pendingAssigneeIds || []), user._id]))
        : (existing.pendingAssigneeIds || []).filter((uid) => uid !== user._id);

      const setPayload: Record<string, unknown> = {
        assigneeIds: nextAssignees,
        pendingAssigneeIds: nextPending,
        absentAssignees: cleanedAbsences,
        updatedAt: now,
      };
      if (nextRoleSlots) setPayload.roleSlots = nextRoleSlots;

      // Atomare Optimistic-Concurrency-Pruefung verhindert Doppelbelegung des letzten freien Platzes
      const updateRes = await shifts.updateOne(
        { _id: existing._id, updatedAt: existing.updatedAt },
        { $set: setPayload }
      );
      if (updateRes.matchedCount === 0) {
        return NextResponse.json(
          { error: 'Die Schicht wurde gerade von jemand anderem geaendert. Bitte kurz aktualisieren und erneut versuchen.' },
          { status: 409 }
        );
      }

      const slotSuffix = chosenSlotLabel ? ` (${chosenSlotLabel})` : '';
      await recordActivity({
        action: 'shift_joined',
        actor: user,
        details: isChild
          ? `${user.profile.displayName || user.username} ist der Schicht „${existing.title}${slotSuffix}“ (${existing.date}) als Geistereintrag beigetreten (wartet auf Eltern-Bestaetigung).`
          : `${user.profile.displayName || user.username} hat die Schicht „${existing.title}${slotSuffix}“ (${existing.date}, ${existing.startTime}–${existing.endTime}) uebernommen.`,
      });

      if (isChild) {
        const ctxLabel = existing.eventTitle
          ? `${existing.eventTitle} (${existing.areaName || existing.title}${chosenSlotLabel ? ` • ${chosenSlotLabel}` : ''})`
          : `${existing.title}${slotSuffix}`;
        await notifyParentsDirectChat({
          child: user,
          text:
            `👻 Eltern-Bestaetigung im Eventplaner erforderlich: **${user.profile.displayName || user.username}** moechte am ${formatYmdShortDe(existing.date)} (${existing.startTime}–${existing.endTime} Uhr) die Schicht **„${ctxLabel}“** uebernehmen. Bitte oben in der Cloud bestaetigen, aendern, uebernehmen oder loeschen.`,
        });
      }

      const updated = await shifts.findOne({ _id: existing._id });
      publishRealtimeEvent({ topic: 'shifts', action: 'joined', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
      if (isChild) {
        publishRealtimeEvent({ topic: 'approvals', action: 'created', actorId: user._id });
        if ((user.parentUserIds || []).length > 0) {
          publishRealtimeEvent({ topic: 'chat', action: 'parent_notify', actorId: user._id, targetUserIds: user.parentUserIds || null });
          publishRealtimeEvent({ topic: 'notifications', action: 'chat_unread', actorId: user._id, targetUserIds: user.parentUserIds || null });
        }
      }
      return NextResponse.json(
        { shift: updated, pendingParent: isChild, slotLabel: chosenSlotLabel },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 2. SELBST-AUSTRAGEN (bei fester Zuteilung GESPERRT!)
    if (d.action === 'leave') {
      if (existing.fixedAssignment) {
        return NextResponse.json(
          {
            error:
              'Bei fester Zuteilung kannst du dich nicht einfach austragen. Bitte nutze „Krank / Urlaub melden“, damit dein Platz fuer eine Vertretung freigegeben wird.',
          },
          { status: 403 }
        );
      }

      let nextAssignees: string[];
      let nextRoleSlots: ShiftRoleSlot[] | undefined;
      let leftSlotLabel: string | null = null;

      if (existingSlots.length > 0) {
        if (d.slotId) {
          const targetSlot = existingSlots.find((sl) => sl.id === d.slotId);
          leftSlotLabel = targetSlot?.label || null;
          nextRoleSlots = existingSlots.map((sl) =>
            sl.id === d.slotId
              ? { ...sl, assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== user._id) }
              : sl
          );
        } else {
          nextRoleSlots = existingSlots.map((sl) => ({
            ...sl,
            assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== user._id),
          }));
        }
        nextAssignees = Array.from(new Set(nextRoleSlots.flatMap((sl) => sl.assigneeIds || [])));
      } else {
        nextAssignees = (existing.assigneeIds || []).filter((uid) => uid !== user._id);
      }

      const stillInShift = nextAssignees.includes(user._id);
      const nextPending = stillInShift
        ? (existing.pendingAssigneeIds || [])
        : (existing.pendingAssigneeIds || []).filter((uid) => uid !== user._id);
      const nextAbsences = (existing.absentAssignees || []).filter(
        (a) => !(a.userId === user._id && (!d.slotId || !a.slotId || a.slotId === d.slotId))
      );

      const setPayload: Record<string, unknown> = {
        assigneeIds: nextAssignees,
        pendingAssigneeIds: nextPending,
        absentAssignees: nextAbsences,
        updatedAt: now,
      };
      if (nextRoleSlots) setPayload.roleSlots = nextRoleSlots;

      await shifts.updateOne({ _id: existing._id }, { $set: setPayload });

      await recordActivity({
        action: 'shift_left',
        actor: user,
        details: `${user.profile.displayName || user.username} hat sich aus der Schicht „${existing.title}${leftSlotLabel ? ` (${leftSlotLabel})` : ''}“ (${existing.date}) ausgetragen.`,
      });

      const updated = await shifts.findOne({ _id: existing._id });
      publishRealtimeEvent({ topic: 'shifts', action: 'left', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'updated', actorId: user._id });
      return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // 3. KRANK / URLAUB MELDEN (gibt Vertretungsplatz frei!)
    if (d.action === 'report_absence') {
      const targetUid = canManage && d.targetUserId ? d.targetUserId : user._id;
      const isAssigned = (existing.assigneeIds || []).includes(targetUid);
      if (!isAssigned) {
        return NextResponse.json(
          { error: 'Du bist in dieser Schicht nicht eingeteilt.' },
          { status: 400 }
        );
      }

      const matchedSlot = d.slotId ? existingSlots.find((sl) => sl.id === d.slotId) : null;
      const nextAbsences: ShiftAbsenceEntry[] = [
        ...(existing.absentAssignees || []).filter(
          (a) => !(a.userId === targetUid && (a.slotId || null) === (d.slotId || null))
        ),
        {
          userId: targetUid,
          slotId: d.slotId || null,
          reason: d.absenceReason,
          note: d.absenceNote.trim(),
          absentAt: now,
        },
      ];

      await shifts.updateOne(
        { _id: existing._id },
        { $set: { absentAssignees: nextAbsences, updatedAt: now } }
      );

      if (d.alsoCreateGlobalAbsence && targetUid === user._id) {
        const alreadyGlobal = await userAbsences.findOne({
          userId: user._id,
          startDate: { $lte: existing.date },
          endDate: { $gte: existing.date },
        });
        if (!alreadyGlobal) {
          const absDoc: UserAbsenceRecord = {
            _id: crypto.randomUUID(),
            userId: user._id,
            userDisplayName: user.profile.displayName || user.username,
            username: user.username,
            reason: d.absenceReason,
            note: d.absenceNote.trim(),
            startDate: existing.date,
            endDate: existing.date,
            createdBy: user._id,
            createdByName: user.profile.displayName || user.username,
            createdAt: now,
            updatedAt: now,
          };
          await userAbsences.insertOne(absDoc);
        }
      }

      await recordActivity({
        action: 'shift_absence_reported',
        actor: user,
        details: `${user.profile.displayName || user.username} hat sich abwesend gemeldet (${USER_ABSENCE_REASON_LABELS[d.absenceReason]}) fuer „${existing.eventTitle || existing.title}“ – ${existing.areaName || existing.title}${matchedSlot ? ` (${matchedSlot.label})` : ''} am ${existing.date}. Vertretungsplatz freigegeben.`,
      });

      await notifyPlannersOfShiftAbsence({
        shift: existing,
        absentUser: user,
        reason: d.absenceReason,
        slotLabel: matchedSlot?.label || null,
        note: d.absenceNote,
      });

      const updated = await shifts.findOne({ _id: existing._id });
      publishRealtimeEvent({ topic: 'shifts', action: 'absence', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
      if (d.alsoCreateGlobalAbsence) {
        publishRealtimeEvent({ topic: 'absences', action: 'created', actorId: user._id });
      }
      return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // 4. ABWESENHEITSMELDUNG ZURUECKNEHMEN
    if (d.action === 'cancel_absence') {
      const targetUid = canManage && d.targetUserId ? d.targetUserId : user._id;
      const nextAbsences = (existing.absentAssignees || []).filter(
        (a) => !(a.userId === targetUid && (!d.slotId || (a.slotId || null) === d.slotId))
      );
      await shifts.updateOne(
        { _id: existing._id },
        { $set: { absentAssignees: nextAbsences, updatedAt: now } }
      );
      const updated = await shifts.findOne({ _id: existing._id });
      publishRealtimeEvent({ topic: 'shifts', action: 'absence_canceled', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
      return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // 5. STRUKTURELLE BEARBEITUNG (Admin, Manager, Verwaltung)
    if (!canManage) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager oder Verwaltung duerfen Schichten bearbeiten.' },
        { status: 403 }
      );
    }

    const prevAssigneeSet = new Set(existing.assigneeIds || []);
    const nextStart = d.startTime ?? existing.startTime;
    const nextEnd = d.endTime ?? existing.endTime;
    const updates: Record<string, unknown> = {
      updatedAt: now,
      durationMinutes: computeDurationMinutes(nextStart, nextEnd),
    };

    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.maxHelpers !== undefined) updates.maxHelpers = d.maxHelpers;
    if (d.fixedAssignment !== undefined) updates.fixedAssignment = Boolean(d.fixedAssignment);
    if (d.eventId !== undefined) updates.eventId = d.eventId;
    if (d.eventTitle !== undefined) updates.eventTitle = d.eventTitle;
    if (d.areaId !== undefined) {
      updates.areaId = d.areaId;
      const targetEvId = d.eventId !== undefined ? d.eventId : existing.eventId;
      if (targetEvId && d.areaId) {
        const ev = await shiftEvents.findOne({ _id: targetEvId });
        const matchedArea = (ev?.areas || []).find((a) => a.id === d.areaId);
        if (matchedArea) {
          updates.areaName = matchedArea.name;
          updates.categoryName = matchedArea.name;
          updates.colorHex = matchedArea.colorHex;
        }
      }
    }
    if (d.areaName !== undefined && updates.areaName === undefined) {
      updates.areaName = d.areaName;
    }
    if (d.shiftType !== undefined) updates.shiftType = d.shiftType;
    if (d.description !== undefined) updates.description = d.description.trim();
    if (d.location !== undefined) updates.location = d.location.trim();
    if (d.startTime !== undefined) updates.startTime = d.startTime;
    if (d.endTime !== undefined) updates.endTime = d.endTime;
    if (d.columnSlot !== undefined) updates.columnSlot = d.columnSlot;

    // Externe Personen (ohne Benutzerkonto): STRIKT nur durch Admin!
    if (d.guestAssignees !== undefined) {
      if (user.role !== 'admin') {
        const prevJson = JSON.stringify(
          (existing.guestAssignees || []).map((g) => ({
            id: g.id,
            name: g.name,
            note: g.note || '',
            slotId: g.slotId || null,
          }))
        );
        const nextJson = JSON.stringify(
          d.guestAssignees.map((g) => ({
            id: g.id || '',
            name: g.name.trim(),
            note: (g.note || '').trim(),
            slotId: g.slotId || null,
          }))
        );
        if (prevJson !== nextJson) {
          return NextResponse.json(
            { error: 'Nur Administratoren duerfen externe Personen ohne Benutzerkonto hinzufuegen oder entfernen.' },
            { status: 403 }
          );
        }
      } else {
        updates.guestAssignees = d.guestAssignees
          .filter((g) => g.name.trim().length > 0)
          .map(
            (g): ShiftGuestAssignee => ({
              id: (g.id || crypto.randomUUID()).trim(),
              name: g.name.trim().slice(0, 80),
              note: (g.note || '').trim().slice(0, 160),
              slotId: g.slotId || null,
              addedBy: g.addedBy || user._id,
              addedAt: g.addedAt || now,
            })
          );
      }
    }

    let nextAssigneeList: string[] | null = null;

    if (d.roleSlots !== undefined) {
      const normalizedSlots: ShiftRoleSlot[] = d.roleSlots
        .filter((sl) => sl.label.trim().length > 0)
        .map((sl) => ({
          id: (sl.id || crypto.randomUUID()).trim(),
          label: sl.label.trim().slice(0, 60),
          maxHelpers: typeof sl.maxHelpers === 'number' && sl.maxHelpers >= 0 ? sl.maxHelpers : 1,
          assigneeIds: Array.from(new Set(sl.assigneeIds || [])),
        }));

      if (normalizedSlots.length > 0) {
        const unionIds = Array.from(new Set(normalizedSlots.flatMap((sl) => sl.assigneeIds)));
        nextAssigneeList = unionIds;
        updates.roleSlots = normalizedSlots;
        updates.assigneeIds = unionIds;
        updates.maxHelpers = normalizedSlots.some((sl) => sl.maxHelpers === 0)
          ? 0
          : normalizedSlots.reduce((sum, sl) => sum + sl.maxHelpers, 0);
        updates.pendingAssigneeIds = (existing.pendingAssigneeIds || []).filter((pid) =>
          unionIds.includes(pid)
        );
      } else {
        updates.roleSlots = [];
      }
    }

    if (d.assigneeIds !== undefined && updates.assigneeIds === undefined) {
      const uniqueIds = Array.from(new Set(d.assigneeIds));
      nextAssigneeList = uniqueIds;
      updates.assigneeIds = uniqueIds;
      updates.pendingAssigneeIds = (existing.pendingAssigneeIds || []).filter(
        (pid) => uniqueIds.includes(pid) && !(d.assigneeIds || []).includes(pid)
      );
    }
    if (d.pendingAssigneeIds !== undefined) {
      updates.pendingAssigneeIds = Array.from(new Set(d.pendingAssigneeIds));
    }
    if (d.color !== undefined) updates.color = d.color;

    if (d.categoryId !== undefined) {
      updates.categoryId = d.categoryId;
      if (d.categoryId) {
        const cat = await shiftCategories.findOne({ _id: d.categoryId });
        if (cat) {
          updates.categoryName = cat.name;
          updates.colorHex = cat.colorHex;
        }
      } else if (d.categoryName !== undefined) {
        updates.categoryName = d.categoryName;
      }
    }
    if (d.colorHex !== undefined && d.colorHex !== null) {
      updates.colorHex = normalizeHexColor(d.colorHex, d.color || existing.color);
    }

    if (d.scope === 'series' && existing.seriesId) {
      await shifts.updateMany({ seriesId: existing.seriesId }, { $set: updates });
      await recordActivity({
        action: 'shift_updated',
        actor: user,
        details: `Schichtserie „${(updates.title as string) || existing.title}“ aktualisiert.`,
      });
    } else {
      if (d.date !== undefined) updates.date = d.date;
      await shifts.updateOne({ _id: existing._id }, { $set: updates });
      await recordActivity({
        action: 'shift_updated',
        actor: user,
        details: `Schicht „${(updates.title as string) || existing.title}“ (${(updates.date as string) || existing.date}) aktualisiert.`,
      });
    }

    const updated = await shifts.findOne({ _id: existing._id });

    if (updated && nextAssigneeList && parentEvent?.status !== 'draft') {
      const newlyAdded = nextAssigneeList.filter((uid) => !prevAssigneeSet.has(uid));
      if (newlyAdded.length > 0) {
        await notifyShiftAssignments({
          shift: updated,
          recipientUserIds: newlyAdded,
          actor: user,
        });
      }
    }

    publishRealtimeEvent({ topic: 'shifts', action: 'updated', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
    return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('PATCH /api/shifts/[id] error:', err);
    return NextResponse.json({ error: 'Schicht konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager oder Verwaltung duerfen Schichten loeschen.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') === 'series' ? 'series' : 'single';

    const { shifts } = await getCollections();
    const existing = await shifts.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Schicht nicht gefunden' }, { status: 404 });

    if (scope === 'series' && existing.seriesId) {
      const res = await shifts.deleteMany({ seriesId: existing.seriesId });
      await recordActivity({
        action: 'shift_deleted',
        actor: user,
        details: `Schichtserie „${existing.title}“ (${res.deletedCount} Termine) geloescht.`,
      });
      publishRealtimeEvent({ topic: 'shifts', action: 'deleted', actorId: user._id, eventId: existing.eventId || null });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    await shifts.deleteOne({ _id: existing._id });
    await recordActivity({
      action: 'shift_deleted',
      actor: user,
      details: `Schicht „${existing.title}“ am ${existing.date} geloescht.`,
    });
    publishRealtimeEvent({ topic: 'shifts', action: 'deleted', actorId: user._id, eventId: existing.eventId || null, shiftId: existing._id });
    return NextResponse.json({ ok: true, deletedCount: 1 });
  } catch (err) {
    console.error('DELETE /api/shifts/[id] error:', err);
    return NextResponse.json({ error: 'Schicht konnte nicht geloescht werden.' }, { status: 500 });
  }
}
