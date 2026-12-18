import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManageShiftsEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { computeDurationMinutes, minutesToTime, timeToMinutes } from '@/lib/shifts';
import { ShiftRecord, ShiftRoleSlot } from '@/types';

export const dynamic = 'force-dynamic';

const slotTemplateSchema = z.object({
  label: z.string().min(1).max(60),
  maxHelpers: z.number().int().min(0).max(50).optional().default(1),
});

const generateSchema = z.object({
  areaIds: z.array(z.string().min(1)).min(1, 'Mindestens einen Bereich auswaehlen'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT erforderlich'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotDurationMinutes: z.number().int().min(30).max(720),
  maxHelpers: z.number().int().min(0).max(100).default(2),
  roleSlots: z.array(slotTemplateSchema).max(40).optional().default([]),
  useAreaDefaultSlots: z.boolean().optional().default(false),
  fixedAssignmentOverride: z.boolean().nullable().optional(),
  titlePrefix: z.string().max(80).optional().default(''),
  description: z.string().max(1000).optional().default(''),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager, Verwaltung oder berechtigte Rollen duerfen Schichten erzeugen.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { shiftEvents, shifts } = await getCollections();
    const event = await shiftEvents.findOne({ _id: id });
    if (!event) return NextResponse.json({ error: 'Event nicht gefunden' }, { status: 404 });

    const body = await req.json();
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Parameter' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const startMin = timeToMinutes(d.startTime);
    const endMin = timeToMinutes(d.endTime);
    if (endMin <= startMin) {
      return NextResponse.json(
        { error: 'Die Endzeit muss nach der Startzeit liegen.' },
        { status: 400 }
      );
    }

    const slots: Array<{ startTime: string; endTime: string }> = [];
    let cur = startMin;
    while (cur < endMin && slots.length < 24) {
      const next = Math.min(endMin, cur + d.slotDurationMinutes);
      if (next - cur < 15) break;
      slots.push({
        startTime: minutesToTime(cur),
        endTime: minutesToTime(next),
      });
      cur = next;
    }

    if (slots.length === 0) {
      return NextResponse.json({ error: 'Keine gueltigen Zeitbloecke im gewaehlten Zeitraum.' }, { status: 400 });
    }

    const areaMap = new Map((event.areas || []).map((a) => [a.id, a]));
    const selectedAreas = d.areaIds.map((aid) => areaMap.get(aid)).filter((a): a is NonNullable<typeof a> => Boolean(a));
    if (selectedAreas.length === 0) {
      return NextResponse.json({ error: 'Kein gueltiger Bereich ausgewaehlt.' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const createdByName = user.profile.displayName || user.username;
    const docs: ShiftRecord[] = [];

    for (const area of selectedAreas) {
      const templateSlots =
        d.roleSlots && d.roleSlots.length > 0
          ? d.roleSlots
          : d.useAreaDefaultSlots && area.defaultSlots && area.defaultSlots.length > 0
          ? area.defaultSlots
          : [];

      slots.forEach((slot, idx) => {
        const prefix = d.titlePrefix.trim();
        const title = prefix
          ? `${prefix} (Schicht ${idx + 1})`
          : `${area.name} – Schicht ${idx + 1}`;

        const roleSlots: ShiftRoleSlot[] | undefined =
          templateSlots.length > 0
            ? templateSlots
                .filter((ts) => ts.label.trim().length > 0)
                .map((ts) => ({
                  id: crypto.randomUUID(),
                  label: ts.label.trim().slice(0, 60),
                  maxHelpers: typeof ts.maxHelpers === 'number' && ts.maxHelpers >= 0 ? ts.maxHelpers : 1,
                  assigneeIds: [],
                }))
            : undefined;

        const computedMaxHelpers =
          roleSlots && roleSlots.length > 0
            ? roleSlots.some((rs) => rs.maxHelpers === 0)
              ? 0
              : roleSlots.reduce((sum, rs) => sum + rs.maxHelpers, 0)
            : d.maxHelpers;

        docs.push({
          _id: crypto.randomUUID(),
          seriesId: null,
          eventId: event._id,
          eventTitle: event.title,
          areaId: area.id,
          areaName: area.name,
          maxHelpers: computedMaxHelpers,
          fixedAssignment:
            typeof d.fixedAssignmentOverride === 'boolean'
              ? d.fixedAssignmentOverride
              : Boolean(area.fixedAssignment),
          roleSlots,
          guestAssignees: [],
          absentAssignees: [],
          title,
          shiftType: 'event',
          categoryId: null,
          categoryName: area.name,
          colorHex: area.colorHex,
          description: d.description.trim() || area.description || '',
          location: event.location || '',
          date: d.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          durationMinutes: computeDurationMinutes(slot.startTime, slot.endTime),
          columnSlot: 0,
          assigneeIds: [],
          pendingAssigneeIds: [],
          color: event.color,
          recurrence: 'none',
          recurrenceEndDate: null,
          createdBy: user._id,
          createdByName,
          createdAt: now,
          updatedAt: now,
        });
      });
    }

    await shifts.insertMany(docs);

    await recordActivity({
      action: 'shift_created',
      actor: user,
      details: `${docs.length} Schichten fuer Event „${event.title}“ am ${d.date} (${selectedAreas.map((a) => a.name).join(', ')}) erzeugt.`,
    });

    publishRealtimeEvent({ topic: 'shifts', action: 'generated', actorId: user._id, eventId: event._id });
    return NextResponse.json(
      { shifts: docs, count: docs.length },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('POST /api/shift-events/[id]/generate-shifts error:', err);
    return NextResponse.json({ error: 'Zeitbloecke konnten nicht erstellt werden.' }, { status: 500 });
  }
}
