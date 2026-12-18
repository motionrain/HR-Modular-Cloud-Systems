import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManagePonyPlanEffective } from '@/lib/role-manager';
import { publishRealtimeEvent } from '@/lib/realtime';
import { recordActivity } from '@/lib/activity';
import { formatYmdShortDe } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

const approvalActionSchema = z.object({
  kind: z.enum(['pony', 'shift']),
  itemId: z.string().min(1),
  childUserId: z.string().min(1),
  action: z.enum(['approve', 'takeover', 'delete', 'edit_pony', 'move_shift']),
  scope: z.enum(['single', 'series']).optional().default('single'),
  // Optional fields for edit_pony
  horseId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  taskKind: z.enum(['misten_bewegen', 'misten', 'bewegen', 'fuettern', 'pflege']).optional(),
  note: z.string().max(300).optional(),
  // Optional field for move_shift
  targetShiftId: z.string().optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { users, ponyAssignments, shifts, ponyHorses } = await getCollections();
    const isAdminOrMgr = await canUserManagePonyPlanEffective(user);

    const myChildren = await users
      .find({ active: true, parentUserIds: user._id })
      .toArray();
    const myChildIds = new Set(myChildren.map((c) => c._id));

    // Wenn der Benutzer weder Elternteil eines Kindes noch Admin/Manager/Verwaltung ist,
    // gibt es keine offenen Kinder-Bestaetigungen fuer ihn.
    if (myChildIds.size === 0 && !isAdminOrMgr) {
      return NextResponse.json(
        { items: [], horses: [], availableShifts: [], myChildren: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const allChildUsers = isAdminOrMgr
      ? await users
          .find({
            active: true,
            $or: [{ isChild: true }, { 'parentUserIds.0': { $exists: true } }],
          })
          .toArray()
      : myChildren;
    const childMap = new Map(allChildUsers.map((c) => [c._id, c]));
    const allowedChildIds = Array.from(childMap.keys());

    if (allowedChildIds.length === 0) {
      return NextResponse.json(
        { items: [], horses: [], availableShifts: [], myChildren: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const todayStr = formatDateYmd(new Date());

    const [pendingPonyList, pendingShiftList, horses, upcomingShifts] = await Promise.all([
      ponyAssignments
        .find({
          approvalStatus: 'pending_parent',
          $or: [
            { userId: { $in: allowedChildIds } },
            { replacementUserId: { $in: allowedChildIds } },
          ],
        })
        .sort({ date: 1, createdAt: 1 })
        .limit(200)
        .toArray(),
      shifts
        .find({
          pendingAssigneeIds: { $in: allowedChildIds },
        })
        .sort({ date: 1, startTime: 1 })
        .limit(200)
        .toArray(),
      ponyHorses.find({ active: true }).sort({ order: 1 }).toArray(),
      shifts
        .find({ date: { $gte: todayStr } })
        .sort({ date: 1, startTime: 1 })
        .limit(120)
        .toArray(),
    ]);

    const items: Array<{
      id: string;
      kind: 'pony' | 'shift';
      itemId: string;
      seriesId?: string | null;
      childUserId: string;
      childDisplayName: string;
      isMyChild: boolean;
      title: string;
      subtitle: string;
      date: string;
      horseId?: string;
      taskKind?: string;
      note?: string;
      createdAt: string;
    }> = [];

    for (const p of pendingPonyList) {
      const isPendingRep = Boolean(p.isAbsent && p.replacementUserId && childMap.has(p.replacementUserId));
      const cId = isPendingRep && p.replacementUserId ? p.replacementUserId : p.userId;
      const cName = isPendingRep && p.replacementUserDisplayName ? p.replacementUserDisplayName : p.userDisplayName;
      items.push({
        id: `pony_${p._id}`,
        kind: 'pony',
        itemId: p._id,
        seriesId: p.seriesId || null,
        childUserId: cId,
        childDisplayName: cName,
        isMyChild: myChildIds.has(cId),
        title: isPendingRep ? `Pony-Plan (Vertretung): ${p.horseName}` : `Pony-Plan: ${p.horseName}`,
        subtitle: `${formatYmdShortDe(p.date)}${p.recurrence !== 'none' ? ' • Wiederkehrende Serie' : ''}${p.note ? ` • „${p.note}“` : ''}`,
        date: p.date,
        horseId: p.horseId,
        taskKind: p.taskKind,
        note: p.note,
        createdAt: p.createdAt,
      });
    }

    for (const s of pendingShiftList) {
      for (const pid of s.pendingAssigneeIds || []) {
        if (!childMap.has(pid)) continue;
        const cUser = childMap.get(pid)!;
        const cName = cUser.profile.displayName || cUser.username;
        const childSlotLabels = (s.roleSlots || [])
          .filter((sl) => (sl.assigneeIds || []).includes(pid))
          .map((sl) => sl.label);
        const slotPart = childSlotLabels.length > 0 ? ` (${childSlotLabels.join(', ')})` : '';
        items.push({
          id: `shift_${s._id}_${pid}`,
          kind: 'shift',
          itemId: s._id,
          seriesId: s.seriesId || null,
          childUserId: pid,
          childDisplayName: cName,
          isMyChild: myChildIds.has(pid),
          title: s.eventTitle
            ? `Event: ${s.eventTitle} • ${s.areaName || s.title}${slotPart}`
            : `Schichtplan: ${s.title}${slotPart}`,
          subtitle: `${formatYmdShortDe(s.date)} • ${s.startTime}–${s.endTime} Uhr${s.location ? ` • ${s.location}` : ''}`,
          date: s.date,
          createdAt: s.updatedAt || s.createdAt,
        });
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date) || b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json(
      {
        items,
        horses,
        availableShifts: upcomingShifts.map((s) => ({
          _id: s._id,
          title: s.title,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          location: s.location,
        })),
        myChildren: myChildren.map((c) => ({
          _id: c._id,
          username: c.username,
          displayName: c.profile.displayName || c.username,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/parent-approvals error:', err);
    return NextResponse.json({ error: 'Eltern-Freigaben konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = approvalActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Anfrage' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { users, ponyAssignments, ponyHorses, shifts } = await getCollections();
    const childUser = await users.findOne({ _id: d.childUserId });
    if (!childUser) {
      return NextResponse.json({ error: 'Kind-Benutzer nicht gefunden.' }, { status: 404 });
    }

    const isParent = (childUser.parentUserIds || []).includes(user._id);
    const isAdminOrMgr = await canUserManagePonyPlanEffective(user);
    if (!isParent && !isAdminOrMgr) {
      return NextResponse.json(
        { error: 'Nur zugewiesene Eltern oder Verwaltung duerfen diesen Eintrag freigeben.' },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;
    const childName = childUser.profile.displayName || childUser.username;

    // =========================================================================
    // FALL A: PONY-EINTEILUNGSPLAN
    // =========================================================================
    if (d.kind === 'pony') {
      const entry = await ponyAssignments.findOne({ _id: d.itemId });
      if (!entry) return NextResponse.json({ error: 'Pony-Eintrag nicht gefunden.' }, { status: 404 });

      if (d.action === 'approve') {
        if (d.scope === 'series' && entry.seriesId) {
          const res = await ponyAssignments.updateMany(
            { seriesId: entry.seriesId, userId: entry.userId, approvalStatus: 'pending_parent' },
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
            targetUserId: childUser._id,
            targetUsername: childUser.username,
            details: `${actorName} hat ${res.modifiedCount} Pony-Termine von ${childName} (${entry.horseName}) bestaetigt.`,
          });
          publishRealtimeEvent({ topic: 'pony', action: 'approved', actorId: user._id });
          publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
          return NextResponse.json({ ok: true, count: res.modifiedCount });
        }

        await ponyAssignments.updateOne(
          { _id: entry._id },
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
          targetUserId: childUser._id,
          targetUsername: childUser.username,
          details: `${actorName} hat den Pony-Termin von ${childName} (${entry.horseName} am ${entry.date}) bestaetigt.`,
        });
        publishRealtimeEvent({ topic: 'pony', action: 'approved', actorId: user._id });
        publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
        return NextResponse.json({ ok: true, count: 1 });
      }

      if (d.action === 'takeover') {
        await ponyAssignments.updateOne(
          { _id: entry._id },
          {
            $set: {
              userId: user._id,
              userDisplayName: actorName,
              username: user.username,
              approvalStatus: 'approved',
              approvedBy: user._id,
              approvedByName: actorName,
              approvedAt: now,
              note: entry.note
                ? `${entry.note} (Uebernommen von ${actorName})`
                : `Uebernommen von ${actorName} fuer ${childName}`,
              updatedAt: now,
            },
          }
        );
        await recordActivity({
          action: 'parent_approved',
          actor: user,
          targetUserId: childUser._id,
          targetUsername: childUser.username,
          details: `${actorName} hat den Pony-Termin von ${childName} (${entry.horseName} am ${entry.date}) selbst uebernommen.`,
        });
        publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
      }

      if (d.action === 'edit_pony') {
        const updates: Record<string, unknown> = {
          approvalStatus: 'approved',
          approvedBy: user._id,
          approvedByName: actorName,
          approvedAt: now,
          updatedAt: now,
        };
        if (d.date) updates.date = d.date;
        if (d.taskKind) updates.taskKind = d.taskKind;
        if (d.note !== undefined) updates.note = d.note.trim();
        if (d.horseId) {
          const h = await ponyHorses.findOne({ _id: d.horseId });
          if (h) {
            updates.horseId = h._id;
            updates.horseName = h.name;
          }
        }
        await ponyAssignments.updateOne({ _id: entry._id }, { $set: updates });
        await recordActivity({
          action: 'parent_approved',
          actor: user,
          targetUserId: childUser._id,
          targetUsername: childUser.username,
          details: `${actorName} hat den Pony-Termin von ${childName} geaendert und bestaetigt.`,
        });
        publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
      }

      if (d.action === 'delete') {
        if (d.scope === 'series' && entry.seriesId) {
          const res = await ponyAssignments.deleteMany({
            seriesId: entry.seriesId,
            userId: entry.userId,
          });
          await recordActivity({
            action: 'parent_rejected',
            actor: user,
            targetUserId: childUser._id,
            targetUsername: childUser.username,
            details: `${actorName} hat die Pony-Serie (${res.deletedCount} Termine) von ${childName} geloescht.`,
          });
          return NextResponse.json({ ok: true, count: res.deletedCount });
        }

        if (entry.isAbsent && entry.replacementUserId === childUser._id) {
          await ponyAssignments.updateOne(
            { _id: entry._id },
            {
              $set: {
                replacementUserId: null,
                replacementUserDisplayName: null,
                replacementUsername: null,
                replacedAt: null,
                approvalStatus: 'approved',
                updatedAt: now,
              },
            }
          );
        } else {
          await ponyAssignments.deleteOne({ _id: entry._id });
        }
        await recordActivity({
          action: 'parent_rejected',
          actor: user,
          targetUserId: childUser._id,
          targetUsername: childUser.username,
          details: `${actorName} hat den Pony-Termin von ${childName} (${entry.horseName} am ${entry.date}) abgelehnt/geloescht.`,
        });
        publishRealtimeEvent({ topic: 'pony', action: 'approved', actorId: user._id });
        publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
        return NextResponse.json({ ok: true, count: 1 });
      }
    }

    // =========================================================================
    // FALL B: SCHICHTPLANER
    // =========================================================================
    const shift = await shifts.findOne({ _id: d.itemId });
    if (!shift) return NextResponse.json({ error: 'Schicht nicht gefunden.' }, { status: 404 });

    if (d.action === 'approve') {
      await shifts.updateOne(
        { _id: shift._id },
        {
          $pull: { pendingAssigneeIds: childUser._id },
          $addToSet: { assigneeIds: childUser._id },
          $set: { updatedAt: now },
        }
      );
      await recordActivity({
        action: 'parent_approved',
        actor: user,
        targetUserId: childUser._id,
        targetUsername: childUser.username,
        details: `${actorName} hat die Schichtteilnahme von ${childName} („${shift.title}“ am ${shift.date}) bestaetigt.`,
      });
      publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'takeover') {
      if (Array.isArray(shift.roleSlots) && shift.roleSlots.length > 0) {
        const updatedSlots = shift.roleSlots.map((sl) => {
          const hadChild = (sl.assigneeIds || []).includes(childUser._id);
          const cleaned = (sl.assigneeIds || []).filter((uid) => uid !== childUser._id);
          return hadChild
            ? { ...sl, assigneeIds: Array.from(new Set([...cleaned, user._id])) }
            : sl;
        });
        const nextAssignees = Array.from(new Set(updatedSlots.flatMap((sl) => sl.assigneeIds || [])));
        await shifts.updateOne(
          { _id: shift._id },
          {
            $set: {
              roleSlots: updatedSlots,
              assigneeIds: nextAssignees,
              pendingAssigneeIds: (shift.pendingAssigneeIds || []).filter((uid) => uid !== childUser._id),
              updatedAt: now,
            },
          }
        );
      } else {
        await shifts.updateOne(
          { _id: shift._id },
          {
            $pull: { assigneeIds: childUser._id, pendingAssigneeIds: childUser._id },
            $set: { updatedAt: now },
          }
        );
        await shifts.updateOne(
          { _id: shift._id },
          { $addToSet: { assigneeIds: user._id } }
        );
      }
      await recordActivity({
        action: 'parent_approved',
        actor: user,
        targetUserId: childUser._id,
        targetUsername: childUser.username,
        details: `${actorName} hat die Schicht „${shift.title}“ (${shift.date}) von ${childName} selbst uebernommen.`,
      });
      publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'move_shift') {
      if (!d.targetShiftId) {
        return NextResponse.json({ error: 'Bitte eine Ziel-Schicht auswaehlen.' }, { status: 400 });
      }
      const targetShift = await shifts.findOne({ _id: d.targetShiftId });
      if (!targetShift) {
        return NextResponse.json({ error: 'Ziel-Schicht nicht gefunden.' }, { status: 404 });
      }
      if (Array.isArray(shift.roleSlots) && shift.roleSlots.length > 0) {
        const cleanedSlots = shift.roleSlots.map((sl) => ({
          ...sl,
          assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== childUser._id),
        }));
        await shifts.updateOne(
          { _id: shift._id },
          {
            $set: {
              roleSlots: cleanedSlots,
              assigneeIds: Array.from(new Set(cleanedSlots.flatMap((sl) => sl.assigneeIds || []))),
              pendingAssigneeIds: (shift.pendingAssigneeIds || []).filter((uid) => uid !== childUser._id),
              updatedAt: now,
            },
          }
        );
      } else {
        await shifts.updateOne(
          { _id: shift._id },
          {
            $pull: { assigneeIds: childUser._id, pendingAssigneeIds: childUser._id },
            $set: { updatedAt: now },
          }
        );
      }
      await shifts.updateOne(
        { _id: targetShift._id },
        {
          $addToSet: { assigneeIds: childUser._id },
          $pull: { pendingAssigneeIds: childUser._id },
          $set: { updatedAt: now },
        }
      );
      await recordActivity({
        action: 'parent_approved',
        actor: user,
        targetUserId: childUser._id,
        targetUsername: childUser.username,
        details: `${actorName} hat ${childName} von „${shift.title}“ auf „${targetShift.title}“ (${targetShift.date}) umgebucht und bestaetigt.`,
      });
      publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
    }

    if (d.action === 'delete') {
      if (Array.isArray(shift.roleSlots) && shift.roleSlots.length > 0) {
        const cleanedSlots = shift.roleSlots.map((sl) => ({
          ...sl,
          assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== childUser._id),
        }));
        await shifts.updateOne(
          { _id: shift._id },
          {
            $set: {
              roleSlots: cleanedSlots,
              assigneeIds: Array.from(new Set(cleanedSlots.flatMap((sl) => sl.assigneeIds || []))),
              pendingAssigneeIds: (shift.pendingAssigneeIds || []).filter((uid) => uid !== childUser._id),
              updatedAt: now,
            },
          }
        );
      } else {
        await shifts.updateOne(
          { _id: shift._id },
          {
            $pull: { assigneeIds: childUser._id, pendingAssigneeIds: childUser._id },
            $set: { updatedAt: now },
          }
        );
      }
      await recordActivity({
        action: 'parent_rejected',
        actor: user,
        targetUserId: childUser._id,
        targetUsername: childUser.username,
        details: `${actorName} hat die Schichtteilnahme von ${childName} („${shift.title}“ am ${shift.date}) entfernt.`,
      });
      publishRealtimeEvent({ topic: d.kind === 'pony' ? 'pony' : 'shifts', action: 'approved', actorId: user._id });
      publishRealtimeEvent({ topic: 'approvals', action: 'resolved', actorId: user._id });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unbekannte Aktion' }, { status: 400 });
  } catch (err) {
    console.error('POST /api/parent-approvals error:', err);
    return NextResponse.json({ error: 'Eltern-Aktion fehlgeschlagen.' }, { status: 500 });
  }
}
