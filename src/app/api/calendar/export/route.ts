import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { buildIcsFile } from '@/lib/ics';
import { buildTaskCalendarEvents } from '@/lib/task-calendar';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get('eventId');
    const { calendarEvents, taskCards, taskBoards, users } = await getCollections();

    if (eventId) {
      let ev = await calendarEvents.findOne({ _id: eventId });
      if (!ev && eventId.startsWith('task_')) {
        const cardId = eventId.slice(5);
        const card = await taskCards.findOne({ _id: cardId });
        if (card) {
          const [boards, activeUsers] = await Promise.all([
            taskBoards.find({ _id: card.boardId }).toArray(),
            users.find({ active: true }).toArray(),
          ]);
          const built = buildTaskCalendarEvents({
            cards: [card],
            boards,
            users: activeUsers,
            includeWithoutDueDate: true,
          });
          ev = built[0] || null;
        }
      }
      if (!ev) return NextResponse.json({ error: 'Termin nicht gefunden' }, { status: 404 });
      const ics = buildIcsFile([ev], ev.title);
      const safeName = encodeURIComponent(`${ev.title.replace(/[^a-zA-Z0-9äöüÄÖÜß _-]/g, '_')}.ics`);
      return new NextResponse(ics, {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename*=UTF-8''${safeName}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const [rawEvents, cards, boards, activeUsers] = await Promise.all([
      calendarEvents.find({}).sort({ startDate: 1 }).toArray(),
      taskCards.find({}).toArray(),
      taskBoards.find({}).toArray(),
      users.find({ active: true }).toArray(),
    ]);
    const taskEvents = buildTaskCalendarEvents({
      cards,
      boards,
      users: activeUsers,
      includeWithoutDueDate: false,
    }).map((ev) => ({ ...ev, title: `[Aufgabe] ${ev.title}` }));
    const allEvents = [...rawEvents, ...taskEvents].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
    const ics = buildIcsFile(allEvents, 'HR Modular Cloud Team-Kalender');
    return new NextResponse(ics, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="HR-Team-Kalender.ics"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('GET /api/calendar/export error:', err);
    return NextResponse.json({ error: 'ICS-Export fehlgeschlagen' }, { status: 500 });
  }
}
