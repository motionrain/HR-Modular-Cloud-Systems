import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { CalendarEventRecord } from '@/types';
import { buildTaskCalendarEvents } from '@/lib/task-calendar';

const createEventSchema = z.object({
  title: z.string().min(1, 'Titel erforderlich').max(140),
  description: z.string().max(2000).optional().default(''),
  location: z.string().max(160).optional().default(''),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  allDay: z.boolean().default(false),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).default('blue'),
  category: z.string().max(60).optional().default('Team'),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { calendarEvents, taskCards, taskBoards, users } = await getCollections();
    const [rawEvents, cards, boards, activeUsers] = await Promise.all([
      calendarEvents.find({}).sort({ startDate: 1 }).limit(600).toArray(),
      taskCards.find({}).sort({ updatedAt: -1 }).limit(500).toArray(),
      taskBoards.find({}).toArray(),
      users.find({ active: true }).toArray(),
    ]);

    const taskEvents = buildTaskCalendarEvents({
      cards,
      boards,
      users: activeUsers,
      includeWithoutDueDate: true,
    });

    const events = [...rawEvents, ...taskEvents].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );

    const taskBoardMeta = boards.map((b) => ({
      _id: b._id,
      name: b.name,
      columns: b.columns || [],
    }));

    return NextResponse.json(
      { events, taskBoards: taskBoardMeta },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/calendar error:', err);
    return NextResponse.json({ error: 'Kalender konnte nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Termindaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const startIso = new Date(d.startDate).toISOString();
    const endIso = new Date(d.endDate).toISOString();
    const now = new Date().toISOString();

    const record: CalendarEventRecord = {
      _id: crypto.randomUUID(),
      title: d.title.trim(),
      description: d.description.trim(),
      location: d.location.trim(),
      startDate: startIso,
      endDate: endIso < startIso ? startIso : endIso,
      allDay: d.allDay,
      color: d.color,
      category: d.category.trim() || 'Team',
      createdBy: user._id,
      createdByName: user.profile.displayName || user.username,
      createdAt: now,
      updatedAt: now,
    };

    const { calendarEvents } = await getCollections();
    await calendarEvents.insertOne(record);
    publishRealtimeEvent({ topic: 'calendar', action: 'created', actorId: user._id, eventId: record._id });
    return NextResponse.json({ event: record }, { status: 201 });
  } catch (err) {
    console.error('POST /api/calendar error:', err);
    return NextResponse.json({ error: 'Termin konnte nicht erstellt werden' }, { status: 500 });
  }
}
