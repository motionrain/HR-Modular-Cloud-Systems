import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { buildIcsFile } from '@/lib/ics';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get('eventId');
    const { calendarEvents } = await getCollections();

    if (eventId) {
      const ev = await calendarEvents.findOne({ _id: eventId });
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

    const allEvents = await calendarEvents.find({}).sort({ startDate: 1 }).toArray();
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
