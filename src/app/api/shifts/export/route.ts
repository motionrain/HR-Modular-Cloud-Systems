import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { buildIcsFile } from '@/lib/ics';
import { CalendarEventRecord } from '@/types';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const mineOnly = searchParams.get('mine') === '1';

  const { shifts, users } = await getCollections();
  const filter = mineOnly ? { assigneeIds: user._id } : {};
  const [list, allUsers] = await Promise.all([
    shifts.find(filter).sort({ date: 1, startTime: 1 }).toArray(),
    users.find({}).toArray(),
  ]);

  const userMap = new Map(allUsers.map((u) => [u._id, u.profile.displayName || u.username]));

  const events: CalendarEventRecord[] = list.map((s) => {
    const start = new Date(`${s.date}T${s.startTime}:00`);
    const end = new Date(start.getTime() + (s.durationMinutes || 480) * 60_000);
    const names = (s.assigneeIds || []).map((id) => userMap.get(id)).filter(Boolean).join(', ');
    const descParts = [s.description, names ? `Eingeteilt: ${names}` : ''].filter(Boolean);
    return {
      _id: s._id,
      title: `[Schicht] ${s.title}`,
      description: descParts.join('\n'),
      location: s.location,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      allDay: false,
      color: s.color,
      category: s.shiftType,
      createdBy: s.createdBy,
      createdByName: s.createdByName,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  });

  const ics = buildIcsFile(
    events,
    mineOnly ? `Meine Schichten (${user.profile.displayName || user.username})` : 'HR Team-Schichtplan'
  );

  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${mineOnly ? 'Meine-Schichten.ics' : 'HR-Schichtplan.ics'}"`,
      'Cache-Control': 'no-store',
    },
  });
}
