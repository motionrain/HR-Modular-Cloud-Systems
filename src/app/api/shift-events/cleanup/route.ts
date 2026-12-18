import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatDateYmd } from '@/lib/shifts';
import { ShiftEventRecord } from '@/types';

export const dynamic = 'force-dynamic';

const cleanupSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('legacy_shifts'),
  }),
  z.object({
    mode: z.literal('past_events'),
  }),
  z.object({
    mode: z.literal('event_ids'),
    eventIds: z.array(z.string().min(1)).min(1).max(200),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren dürfen Statistik-Daten und Events bereinigen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = cleanupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültige Bereinigungs-Anfrage' },
        { status: 400 }
      );
    }

    const { shiftEvents, shifts, calendarEvents } = await getCollections();
    const d = parsed.data;

    if (d.mode === 'legacy_shifts') {
      const existingEventIds = (
        await shiftEvents.find({}, { projection: { _id: 1 } }).toArray()
      ).map((e) => e._id);

      const res = await shifts.deleteMany({
        $or: [
          { eventId: { $exists: false } },
          { eventId: null },
          { eventId: '' },
          ...(existingEventIds.length > 0 ? [{ eventId: { $nin: existingEventIds } }] : []),
        ],
      });

      await recordActivity({
        action: 'shift_deleted',
        actor: user,
        details: `${res.deletedCount} alte/verwaiste Test-Schichten ohne Event-Zuordnung endgültig gelöscht.`,
      });

      publishRealtimeEvent({ topic: 'shifts', action: 'legacy_cleaned', actorId: user._id });
      return NextResponse.json({ ok: true, deletedShifts: res.deletedCount, deletedEvents: 0 });
    }

    let targetEvents: ShiftEventRecord[] = [];
    if (d.mode === 'past_events') {
      const todayStr = formatDateYmd(new Date());
      const allEvents = await shiftEvents.find({}).toArray();
      targetEvents = allEvents.filter((ev) => {
        if (ev.status === 'draft') return false;
        const endD = ev.endDate || ev.startDate;
        return ev.status === 'completed' || endD < todayStr;
      });
    } else {
      targetEvents = await shiftEvents.find({ _id: { $in: d.eventIds } }).toArray();
    }

    if (targetEvents.length === 0) {
      return NextResponse.json({ ok: true, deletedEvents: 0, deletedShifts: 0 });
    }

    const ids = targetEvents.map((e) => e._id);
    const calIds = targetEvents
      .map((e) => e.calendarEventId)
      .filter((cid): cid is string => Boolean(cid));

    const [shiftRes, eventRes] = await Promise.all([
      shifts.deleteMany({ eventId: { $in: ids } }),
      shiftEvents.deleteMany({ _id: { $in: ids } }),
    ]);

    if (calIds.length > 0) {
      await calendarEvents.deleteMany({ _id: { $in: calIds } });
    }
    await calendarEvents.deleteMany({ sourceShiftEventId: { $in: ids } });

    await recordActivity({
      action: 'shift_event_deleted',
      actor: user,
      details: `${eventRes.deletedCount} Event(s) inkl. ${shiftRes.deletedCount} Schichten über die Statistik-Bereinigung gelöscht.`,
    });

    publishRealtimeEvent({ topic: 'shifts', action: 'events_cleaned', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'deleted', actorId: user._id });

    return NextResponse.json({
      ok: true,
      deletedEvents: eventRes.deletedCount,
      deletedShifts: shiftRes.deletedCount,
    });
  } catch (err) {
    console.error('POST /api/shift-events/cleanup error:', err);
    return NextResponse.json(
      { error: 'Bereinigung konnte nicht ausgeführt werden.' },
      { status: 500 }
    );
  }
}
