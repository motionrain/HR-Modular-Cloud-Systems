import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManageShiftsEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { notifyShiftAssignments } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { buildEventCalendarDates, LEGACY_COLOR_HEX, normalizeHexColor } from '@/lib/shifts';
import { CalendarEventRecord, ShiftEventArea } from '@/types';

export const dynamic = 'force-dynamic';

const slotTemplateSchema = z.object({
  label: z.string().min(1).max(60),
  maxHelpers: z.number().int().min(0).max(50).optional().default(1),
});

const areaInputSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  name: z.string().min(1).max(80),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#1473e6'),
  description: z.string().max(240).optional().default(''),
  fixedAssignment: z.boolean().optional().default(false),
  defaultSlots: z.array(slotTemplateSchema).max(40).optional().default([]),
  order: z.number().int().min(0).max(500).optional(),
});

const patchEventSchema = z.object({
  title: z.string().min(1).max(140).optional(),
  description: z.string().max(3000).optional(),
  location: z.string().max(160).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  allDay: z.boolean().optional(),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  status: z.enum(['draft', 'open', 'completed']).optional(),
  syncToCalendar: z.boolean().optional(),
  areas: z.array(areaInputSchema).optional(),
  /** Schnell-Umschalter fuer einen einzelnen Bereich: Frei eintragen vs. Gesperrt (Admin/Manager/Verwaltung) */
  toggleAreaFixed: z
    .object({
      areaId: z.string().min(1),
      fixedAssignment: z.boolean(),
    })
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager, Verwaltung oder berechtigte Rollen duerfen Events bearbeiten.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { shiftEvents, shifts, calendarEvents } = await getCollections();
    const existing = await shiftEvents.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Event nicht gefunden' }, { status: 404 });

    const body = await req.json();
    const parsed = patchEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Event-Daten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();

    // Schnell-Umschalter direkt an einer Bereichs-Karte (Frei eintragen <-> Gesperrt durch Admin/Leitung)
    if (d.toggleAreaFixed) {
      const { areaId, fixedAssignment } = d.toggleAreaFixed;
      const updatedAreas = (existing.areas || []).map((a) =>
        a.id === areaId ? { ...a, fixedAssignment } : a
      );
      const targetArea = updatedAreas.find((a) => a.id === areaId);
      await shiftEvents.updateOne(
        { _id: id },
        { $set: { areas: updatedAreas, updatedAt: now } }
      );
      await shifts.updateMany(
        { eventId: id, areaId },
        { $set: { fixedAssignment, updatedAt: now } }
      );
      await recordActivity({
        action: 'shift_event_updated',
        actor: user,
        details: `Bereich „${targetArea?.name || areaId}“ im Event „${existing.title}“ auf ${
          fixedAssignment ? 'Gesperrt (feste Zuteilung)' : 'Frei eintragen'
        } umgestellt.`,
      });
      const updated = await shiftEvents.findOne({ _id: id });
      publishRealtimeEvent({ topic: 'shifts', action: 'area_toggled', actorId: user._id, eventId: id });
      return NextResponse.json({ event: updated }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const nextTitle = d.title !== undefined ? d.title.trim() : existing.title;
    const nextDescription = d.description !== undefined ? d.description.trim() : existing.description;
    const nextLocation = d.location !== undefined ? d.location.trim() : existing.location;
    const nextStartDate = d.startDate ?? existing.startDate;
    const rawEndDate = d.endDate ?? existing.endDate;
    const nextEndDate = rawEndDate >= nextStartDate ? rawEndDate : nextStartDate;
    const nextStartTime = d.startTime ?? existing.startTime;
    const nextEndTime = d.endTime ?? existing.endTime;
    const nextAllDay = d.allDay ?? existing.allDay;
    const nextColor = d.color ?? existing.color;
    const nextColorHex = normalizeHexColor(
      d.colorHex || (d.color ? LEGACY_COLOR_HEX[d.color] : existing.colorHex),
      nextColor
    );
    const nextStatus = d.status ?? existing.status;
    const nextSync = d.syncToCalendar ?? existing.syncToCalendar;
    const justPublished = existing.status === 'draft' && nextStatus === 'open';

    let nextAreas: ShiftEventArea[] = existing.areas || [];
    if (d.areas !== undefined) {
      const oldAreaMap = new Map((existing.areas || []).map((a) => [a.id, a]));
      nextAreas = d.areas.map((a, idx) => ({
        id: (a.id || crypto.randomUUID()).trim(),
        name: a.name.trim(),
        colorHex: normalizeHexColor(a.colorHex, nextColor),
        description: (a.description || '').trim(),
        fixedAssignment: Boolean(a.fixedAssignment),
        defaultSlots: (a.defaultSlots || [])
          .filter((sl) => sl.label.trim().length > 0)
          .map((sl) => ({
            label: sl.label.trim().slice(0, 60),
            maxHelpers: typeof sl.maxHelpers === 'number' && sl.maxHelpers >= 0 ? sl.maxHelpers : 1,
          })),
        order: typeof a.order === 'number' ? a.order : idx,
      }));

      const keepAreaIds = new Set(nextAreas.map((a) => a.id));
      const removedAreaIds = (existing.areas || [])
        .map((a) => a.id)
        .filter((aid) => !keepAreaIds.has(aid));
      if (removedAreaIds.length > 0) {
        await shifts.deleteMany({ eventId: id, areaId: { $in: removedAreaIds } });
      }
      for (const area of nextAreas) {
        const oldArea = oldAreaMap.get(area.id);
        const shiftSet: Record<string, unknown> = {
          areaName: area.name,
          categoryName: area.name,
          colorHex: area.colorHex,
          updatedAt: now,
        };
        if (oldArea && Boolean(oldArea.fixedAssignment) !== Boolean(area.fixedAssignment)) {
          shiftSet.fixedAssignment = Boolean(area.fixedAssignment);
        }
        await shifts.updateMany({ eventId: id, areaId: area.id }, { $set: shiftSet });
      }
    }

    if (nextTitle !== existing.title || nextLocation !== existing.location) {
      await shifts.updateMany(
        { eventId: id },
        { $set: { eventTitle: nextTitle, location: nextLocation, updatedAt: now } }
      );
    }

    let nextCalendarEventId: string | null = existing.calendarEventId || null;
    if (nextSync && nextStatus !== 'draft') {
      const { startIso, endIso } = buildEventCalendarDates({
        startDate: nextStartDate,
        endDate: nextEndDate,
        startTime: nextStartTime,
        endTime: nextEndTime,
        allDay: nextAllDay,
      });
      const areaNames = nextAreas.map((a) => a.name).join(', ');
      const calDescParts = [
        nextDescription,
        areaNames ? `Bereiche: ${areaNames}` : '',
        'Schichten & Mitglieder-Einteilung direkt im Eventplaner verfuegbar.',
      ].filter(Boolean);

      const existingCal = nextCalendarEventId
        ? await calendarEvents.findOne({ _id: nextCalendarEventId })
        : await calendarEvents.findOne({ sourceShiftEventId: id });

      if (existingCal) {
        nextCalendarEventId = existingCal._id;
        await calendarEvents.updateOne(
          { _id: existingCal._id },
          {
            $set: {
              title: nextTitle,
              description: calDescParts.join('\n\n'),
              location: nextLocation,
              startDate: startIso,
              endDate: endIso,
              allDay: nextAllDay,
              color: nextColor,
              category: 'Event',
              sourceShiftEventId: id,
              updatedAt: now,
            },
          }
        );
      } else {
        nextCalendarEventId = crypto.randomUUID();
        const calRecord: CalendarEventRecord = {
          _id: nextCalendarEventId,
          title: nextTitle,
          description: calDescParts.join('\n\n'),
          location: nextLocation,
          startDate: startIso,
          endDate: endIso,
          allDay: nextAllDay,
          color: nextColor,
          category: 'Event',
          sourceShiftEventId: id,
          createdBy: user._id,
          createdByName: user.profile.displayName || user.username,
          createdAt: now,
          updatedAt: now,
        };
        await calendarEvents.insertOne(calRecord);
      }
    } else if (nextCalendarEventId) {
      await calendarEvents.deleteOne({ _id: nextCalendarEventId });
      await calendarEvents.deleteMany({ sourceShiftEventId: id });
      nextCalendarEventId = null;
    }

    await shiftEvents.updateOne(
      { _id: id },
      {
        $set: {
          title: nextTitle,
          description: nextDescription,
          location: nextLocation,
          startDate: nextStartDate,
          endDate: nextEndDate,
          startTime: nextStartTime,
          endTime: nextEndTime,
          allDay: nextAllDay,
          color: nextColor,
          colorHex: nextColorHex,
          status: nextStatus,
          areas: nextAreas,
          syncToCalendar: nextSync,
          calendarEventId: nextCalendarEventId,
          updatedAt: now,
        },
      }
    );

    let notifiedMembersCount = 0;
    if (justPublished) {
      const eventShifts = await shifts.find({ eventId: id }).toArray();
      const notifiedSet = new Set<string>();
      for (const s of eventShifts) {
        const recipients = (s.assigneeIds || []).filter((uid) => uid !== user._id);
        if (recipients.length > 0) {
          await notifyShiftAssignments({
            shift: { ...s, eventTitle: nextTitle },
            recipientUserIds: recipients,
            actor: user,
            reasonPrefix: 'Event veröffentlicht',
          });
          recipients.forEach((uid) => notifiedSet.add(uid));
        }
      }
      notifiedMembersCount = notifiedSet.size;

      await recordActivity({
        action: 'shift_event_published',
        actor: user,
        details: `Event „${nextTitle}“ wurde fuer alle Mitglieder veroeffentlicht${nextSync ? ' und in den Team-Kalender uebernommen' : ''}${notifiedMembersCount > 0 ? ` (${notifiedMembersCount} eingeteilte Mitglieder benachrichtigt)` : ''}.`,
      });
    } else {
      await recordActivity({
        action: 'shift_event_updated',
        actor: user,
        details: `Event „${nextTitle}“ aktualisiert (${nextAreas.length} Bereiche, Status: ${nextStatus}).`,
      });
    }

    const updated = await shiftEvents.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'shifts', action: justPublished ? 'event_published' : 'event_updated', actorId: user._id, eventId: id });
    publishRealtimeEvent({ topic: 'calendar', action: 'updated', actorId: user._id, eventId: id });
    return NextResponse.json(
      { event: updated, justPublished, notifiedMembersCount },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('PATCH /api/shift-events/[id] error:', err);
    return NextResponse.json({ error: 'Event konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager, Verwaltung oder berechtigte Rollen duerfen Events loeschen.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { shiftEvents, shifts, calendarEvents } = await getCollections();
    const existing = await shiftEvents.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Event nicht gefunden' }, { status: 404 });

    const shiftRes = await shifts.deleteMany({ eventId: id });
    if (existing.calendarEventId) {
      await calendarEvents.deleteOne({ _id: existing.calendarEventId });
    }
    await calendarEvents.deleteMany({ sourceShiftEventId: id });
    await shiftEvents.deleteOne({ _id: id });

    await recordActivity({
      action: 'shift_event_deleted',
      actor: user,
      details: `Event „${existing.title}“ inkl. ${shiftRes.deletedCount} Schichten geloescht.`,
    });

    publishRealtimeEvent({ topic: 'shifts', action: 'event_deleted', actorId: user._id, eventId: id });
    publishRealtimeEvent({ topic: 'calendar', action: 'deleted', actorId: user._id, eventId: id });
    return NextResponse.json({ ok: true, deletedShifts: shiftRes.deletedCount });
  } catch (err) {
    console.error('DELETE /api/shift-events/[id] error:', err);
    return NextResponse.json({ error: 'Event konnte nicht geloescht werden.' }, { status: 500 });
  }
}
