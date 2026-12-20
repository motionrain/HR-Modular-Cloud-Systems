import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleRank } from '@/lib/roles';
import { canUserManageShiftsEffective, getRoleManagerSettings } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { isFooterHorse } from '@/lib/pony';
import {
  addDaysToYmd,
  buildEventCalendarDates,
  computeDurationMinutes,
  formatDateYmd,
  LEGACY_COLOR_HEX,
  normalizeHexColor,
  parseYmd,
} from '@/lib/shifts';
import {
  CalendarEventRecord,
  ShiftEventArea,
  ShiftEventRecord,
  ShiftRecord,
  ShiftRoleSlot,
  ShiftRoleSlotTemplate,
} from '@/types';

export const dynamic = 'force-dynamic';

const slotTemplateSchema = z.object({
  label: z.string().min(1).max(60),
  maxHelpers: z.number().int().min(0).max(50).optional().default(1),
});

const areaInputSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  name: z.string().min(1, 'Bereichsname erforderlich').max(80),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#1473e6'),
  description: z.string().max(240).optional().default(''),
  fixedAssignment: z.boolean().optional().default(false),
  defaultSlots: z.array(slotTemplateSchema).max(40).optional().default([]),
  order: z.number().int().min(0).max(500).optional(),
});

const createEventSchema = z.object({
  title: z.string().min(1, 'Event-Name erforderlich').max(140),
  description: z.string().max(3000).optional().default(''),
  location: z.string().max(160).optional().default(''),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Startdatum im Format JJJJ-MM-TT erforderlich'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional().default('10:00'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().default('18:00'),
  allDay: z.boolean().optional().default(false),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional().default('emerald'),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  status: z.enum(['draft', 'open', 'completed']).optional().default('draft'),
  syncToCalendar: z.boolean().optional().default(true),
  areas: z.array(areaInputSchema).optional().default([]),
  duplicateFromEventId: z.string().nullable().optional(),
});

function normalizeDefaultSlots(raw?: Array<{ label: string; maxHelpers?: number }>): ShiftRoleSlotTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: ShiftRoleSlotTemplate[] = [];
  for (const item of raw) {
    const label = String(item.label || '').trim().slice(0, 60);
    if (!label) continue;
    const mh = typeof item.maxHelpers === 'number' && item.maxHelpers >= 0 ? Math.min(50, Math.round(item.maxHelpers)) : 1;
    out.push({ label, maxHelpers: mh });
  }
  return out;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { shiftEvents, shifts, users, userAbsences, ponyHorses } = await getCollections();
    const roleSettings = await getRoleManagerSettings();
    const canManage = await canUserManageShiftsEffective(user, roleSettings);
    const todayStr = formatDateYmd(new Date());

    const [allEventsList, allShiftsList, activeUsers, activeUserAbsences, rawHorses] = await Promise.all([
      shiftEvents.find({}).sort({ startDate: 1, createdAt: -1 }).limit(500).toArray(),
      shifts.find({}).sort({ date: 1, startTime: 1 }).limit(6000).toArray(),
      users.find({ active: true }).toArray(),
      userAbsences.find({ endDate: { $gte: todayStr }, approvalStatus: { $nin: ['pending', 'rejected'] } }).sort({ startDate: 1 }).toArray(),
      ponyHorses.find({ active: true }).sort({ order: 1, createdAt: 1 }).toArray(),
    ]);

    // Entwuerfe (status === 'draft') nur fuer Admin/Verwaltung/Manager; alte/verwaiste Test-Schichten ohne Event nur fuer Admins!
    const isAdmin = user.role === 'admin';
    const validEventIds = new Set(allEventsList.map((ev) => ev._id));
    const draftEventIds = new Set(
      allEventsList.filter((ev) => ev.status === 'draft').map((ev) => ev._id)
    );
    const visibleEvents = canManage
      ? allEventsList
      : allEventsList.filter((ev) => ev.status !== 'draft');
    const visibleShifts = isAdmin
      ? allShiftsList
      : allShiftsList.filter(
          (s) =>
            Boolean(s.eventId) &&
            validEventIds.has(s.eventId!) &&
            (canManage || !draftEventIds.has(s.eventId!))
        );

    activeUsers.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return (a.profile.displayName || a.username).localeCompare(b.profile.displayName || b.username, 'de');
    });

    const normalizedEvents = visibleEvents.map((ev) => ({
      ...ev,
      areas: [...(ev.areas || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    }));

    const horses = rawHorses
      .filter((h) => !isFooterHorse(h))
      .map((h) => ({
        _id: h._id,
        name: h.name,
        colorHex: h.colorHex || '#9333ea',
      }));

    return NextResponse.json(
      {
        events: normalizedEvents,
        shifts: visibleShifts,
        userAbsences: activeUserAbsences,
        horses,
        canManage,
        isAdmin: user.role === 'admin',
        roleSettings,
        members: activeUsers.map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          role: u.role,
          customRoleIds: u.customRoleIds || [],
          avatarUrl: u.profile.avatarUrl || null,
          phone: canManage ? (u.profile.phone || '') : '',
          isChild: Boolean(u.isChild) || (u.parentUserIds || []).length > 0,
        })),
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/shift-events error:', err);
    return NextResponse.json({ error: 'Eventplaner konnte nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager, Verwaltung oder berechtigte Rollen duerfen Events anlegen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Event-Daten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { shiftEvents, shifts, calendarEvents } = await getCollections();
    const now = new Date().toISOString();
    const createdByName = user.profile.displayName || user.username;
    const eventId = crypto.randomUUID();
    const endDate = d.endDate && d.endDate >= d.startDate ? d.endDate : d.startDate;
    const colorHex = normalizeHexColor(d.colorHex || LEGACY_COLOR_HEX[d.color], d.color);

    let normalizedAreas: ShiftEventArea[] = (d.areas || []).map((a, idx) => ({
      id: (a.id || crypto.randomUUID()).trim(),
      name: a.name.trim(),
      colorHex: normalizeHexColor(a.colorHex, d.color),
      description: (a.description || '').trim(),
      fixedAssignment: Boolean(a.fixedAssignment),
      defaultSlots: normalizeDefaultSlots(a.defaultSlots),
      order: typeof a.order === 'number' ? a.order : idx,
    }));

    let sourceEvent: ShiftEventRecord | null = null;
    const oldAreaToNewArea = new Map<string, ShiftEventArea>();
    if (d.duplicateFromEventId) {
      sourceEvent = await shiftEvents.findOne({ _id: d.duplicateFromEventId });
      if (sourceEvent && normalizedAreas.length === 0) {
        normalizedAreas = (sourceEvent.areas || []).map((a, idx) => {
          const cloned: ShiftEventArea = {
            id: crypto.randomUUID(),
            name: a.name,
            colorHex: a.colorHex,
            description: a.description || '',
            fixedAssignment: Boolean(a.fixedAssignment),
            defaultSlots: normalizeDefaultSlots(a.defaultSlots),
            order: idx,
          };
          oldAreaToNewArea.set(a.id, cloned);
          return cloned;
        });
      } else if (sourceEvent) {
        for (const oldArea of sourceEvent.areas || []) {
          const match = normalizedAreas.find(
            (na) => na.name.toLowerCase() === oldArea.name.toLowerCase()
          );
          if (match) oldAreaToNewArea.set(oldArea.id, match);
        }
      }
    }

    // Im Entwurfsmodus ('draft') wird das Event NOCH NICHT in den Team-Kalender eingetragen — erst bei Veroeffentlichung!
    let calendarEventId: string | null = null;
    if (d.syncToCalendar && d.status !== 'draft') {
      const { startIso, endIso } = buildEventCalendarDates({
        startDate: d.startDate,
        endDate,
        startTime: d.startTime,
        endTime: d.endTime,
        allDay: d.allDay,
      });

      const areaNames = normalizedAreas.map((a) => a.name).join(', ');
      const calDescParts = [
        d.description.trim(),
        areaNames ? `Bereiche: ${areaNames}` : '',
        'Schichten & Mitglieder-Einteilung direkt im Eventplaner verfuegbar.',
      ].filter(Boolean);

      calendarEventId = crypto.randomUUID();
      const calRecord: CalendarEventRecord = {
        _id: calendarEventId,
        title: d.title.trim(),
        description: calDescParts.join('\n\n'),
        location: d.location.trim(),
        startDate: startIso,
        endDate: endIso,
        allDay: d.allDay,
        color: d.color,
        category: 'Event',
        sourceShiftEventId: eventId,
        createdBy: user._id,
        createdByName,
        createdAt: now,
        updatedAt: now,
      };
      await calendarEvents.insertOne(calRecord);
    }

    const record: ShiftEventRecord = {
      _id: eventId,
      title: d.title.trim(),
      description: d.description.trim(),
      location: d.location.trim(),
      startDate: d.startDate,
      endDate,
      startTime: d.startTime,
      endTime: d.endTime,
      allDay: d.allDay,
      color: d.color,
      colorHex,
      status: d.status,
      areas: normalizedAreas,
      syncToCalendar: d.syncToCalendar,
      calendarEventId,
      createdBy: user._id,
      createdByName,
      createdAt: now,
      updatedAt: now,
    };

    await shiftEvents.insertOne(record);

    let createdShiftsCount = 0;
    if (sourceEvent) {
      const oldShifts = await shifts.find({ eventId: sourceEvent._id }).toArray();
      if (oldShifts.length > 0) {
        const dayDelta = Math.round(
          (parseYmd(d.startDate).getTime() - parseYmd(sourceEvent.startDate).getTime()) / 86_400_000
        );
        const clonedShifts: ShiftRecord[] = [];
        for (const os of oldShifts) {
          const targetArea = os.areaId ? oldAreaToNewArea.get(os.areaId) : undefined;
          const nextDate = addDaysToYmd(os.date, dayDelta);
          const clonedSlots: ShiftRoleSlot[] = (os.roleSlots || []).map((sl) => ({
            id: crypto.randomUUID(),
            label: sl.label,
            maxHelpers: typeof sl.maxHelpers === 'number' ? sl.maxHelpers : 1,
            assigneeIds: [],
          }));
          clonedShifts.push({
            _id: crypto.randomUUID(),
            seriesId: null,
            eventId,
            eventTitle: record.title,
            areaId: targetArea ? targetArea.id : (normalizedAreas[0]?.id || null),
            areaName: targetArea ? targetArea.name : (os.areaName || normalizedAreas[0]?.name || 'Allgemein'),
            maxHelpers: typeof os.maxHelpers === 'number' ? os.maxHelpers : 2,
            fixedAssignment:
              typeof os.fixedAssignment === 'boolean'
                ? os.fixedAssignment
                : Boolean(targetArea?.fixedAssignment),
            roleSlots: clonedSlots.length > 0 ? clonedSlots : undefined,
            guestAssignees: [],
            absentAssignees: [],
            title: os.title,
            shiftType: 'event',
            categoryId: null,
            categoryName: targetArea ? targetArea.name : (os.areaName || 'Event'),
            colorHex: targetArea ? targetArea.colorHex : (os.colorHex || colorHex),
            description: os.description || '',
            location: record.location || os.location || '',
            date: nextDate,
            startTime: os.startTime,
            endTime: os.endTime,
            durationMinutes: os.durationMinutes || computeDurationMinutes(os.startTime, os.endTime),
            columnSlot: 0,
            assigneeIds: [],
            pendingAssigneeIds: [],
            color: record.color,
            recurrence: 'none',
            recurrenceEndDate: null,
            createdBy: user._id,
            createdByName,
            createdAt: now,
            updatedAt: now,
          });
        }
        if (clonedShifts.length > 0) {
          await shifts.insertMany(clonedShifts);
          createdShiftsCount = clonedShifts.length;
        }
      }
    }

    await recordActivity({
      action: 'shift_event_created',
      actor: user,
      details:
        record.status === 'draft'
          ? `Event-Entwurf „${record.title}“ (${record.startDate}) mit ${record.areas.length} Bereichen vorgeplant (noch nicht veroeffentlicht).`
          : `Event „${record.title}“ (${record.startDate}${record.endDate !== record.startDate ? ` bis ${record.endDate}` : ''}) mit ${record.areas.length} Bereichen angelegt${record.syncToCalendar ? ' und in den Team-Kalender uebernommen' : ''}.`,
    });

    publishRealtimeEvent({ topic: 'shifts', action: 'event_created', actorId: user._id, eventId: record._id });
    if (record.calendarEventId) {
      publishRealtimeEvent({ topic: 'calendar', action: 'created', actorId: user._id, eventId: record._id });
    }
    return NextResponse.json(
      { event: record, createdShiftsCount },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('POST /api/shift-events error:', err);
    return NextResponse.json({ error: 'Event konnte nicht erstellt werden.' }, { status: 500 });
  }
}
