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
  const eventId = searchParams.get('eventId');

  const { shifts, shiftEvents, users } = await getCollections();
  const filter: Record<string, unknown> = {};
  if (mineOnly) filter.assigneeIds = user._id;
  if (eventId) filter.eventId = eventId;

  const [list, allUsers, targetEvent] = await Promise.all([
    shifts.find(filter).sort({ date: 1, startTime: 1 }).toArray(),
    users.find({}).toArray(),
    eventId ? shiftEvents.findOne({ _id: eventId }) : Promise.resolve(null),
  ]);

  const userMap = new Map(allUsers.map((u) => [u._id, u.profile.displayName || u.username]));

  const events: CalendarEventRecord[] = list.map((s) => {
    const start = new Date(`${s.date}T${s.startTime}:00`);
    const end = new Date(start.getTime() + (s.durationMinutes || 120) * 60_000);
    const slots = Array.isArray(s.roleSlots) ? s.roleSlots : [];
    const mySlots = slots
      .filter((sl) => (sl.assigneeIds || []).includes(user._id))
      .map((sl) => sl.label);

    const names = (s.assigneeIds || []).map((id) => userMap.get(id)).filter(Boolean).join(', ');
    const slotBreakdown =
      slots.length > 0
        ? slots
            .map((sl) => {
              const sNames = (sl.assigneeIds || [])
                .map((id) => userMap.get(id))
                .filter(Boolean)
                .join(', ');
              return `- ${sl.label}: ${sNames || 'Noch offen'}`;
            })
            .join('\n')
        : '';

    const prefix = s.eventTitle
      ? `[${s.eventTitle}${s.areaName ? ` • ${s.areaName}` : ''}${mineOnly && mySlots.length > 0 ? ` • ${mySlots.join(', ')}` : ''}]`
      : '[Schicht]';

    const descParts = [
      s.eventTitle ? `Event: ${s.eventTitle}` : '',
      s.areaName ? `Bereich: ${s.areaName}` : '',
      mineOnly && mySlots.length > 0 ? `Mein Posten: ${mySlots.join(', ')}` : '',
      s.description,
      slotBreakdown ? `Einteilung:\n${slotBreakdown}` : names ? `Helfer: ${names}` : 'Noch keine Helfer eingetragen',
    ].filter(Boolean);

    return {
      _id: s._id,
      title: `${prefix} ${s.title}`,
      description: descParts.join('\n'),
      location: s.location,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      allDay: false,
      color: s.color,
      category: s.areaName || s.shiftType,
      createdBy: s.createdBy,
      createdByName: s.createdByName,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  });

  const calTitle = targetEvent
    ? `Schichtplan: ${targetEvent.title}`
    : mineOnly
    ? `Meine Schichten (${user.profile.displayName || user.username})`
    : 'HR Event- & Schichtplan';

  const safeFile = targetEvent
    ? encodeURIComponent(`Schichtplan_${targetEvent.title.replace(/[^a-zA-Z0-9äöüÄÖÜß _-]/g, '_')}.ics`)
    : mineOnly
    ? 'Meine-Schichten.ics'
    : 'HR-Eventplan.ics';

  const ics = buildIcsFile(events, calTitle);

  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename*=UTF-8''${safeFile}`,
      'Cache-Control': 'no-store',
    },
  });
}
