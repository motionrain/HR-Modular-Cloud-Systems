import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { publishRealtimeEvent } from '@/lib/realtime';

const updateEventSchema = z.object({
  title: z.string().min(1).max(140).optional(),
  description: z.string().max(2000).optional(),
  location: z.string().max(160).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  allDay: z.boolean().optional(),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional(),
  category: z.string().max(60).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { calendarEvents } = await getCollections();
    const existing = await calendarEvents.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Termin nicht gefunden' }, { status: 404 });

    const eff = await getEffectivePermissionsForUser(user);
    const isStaff = eff.capabilities.canManageCalendar;
    if (existing.sourceShiftEventId && !isStaff) {
      return NextResponse.json(
        { error: 'Verknuepfte Eventplaner-Termine duerfen nur durch Admin, Manager oder Verwaltung bearbeitet werden.' },
        { status: 403 }
      );
    }
    if (existing.createdBy !== user._id && !isStaff) {
      return NextResponse.json(
        { error: 'Nur der Ersteller oder Admin/Manager/Verwaltung darf diesen Termin bearbeiten.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updateEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Termindaten' }, { status: 400 });
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.description !== undefined) updates.description = d.description.trim();
    if (d.location !== undefined) updates.location = d.location.trim();
    if (d.startDate !== undefined) updates.startDate = new Date(d.startDate).toISOString();
    if (d.endDate !== undefined) updates.endDate = new Date(d.endDate).toISOString();
    if (d.allDay !== undefined) updates.allDay = d.allDay;
    if (d.color !== undefined) updates.color = d.color;
    if (d.category !== undefined) updates.category = d.category.trim();

    await calendarEvents.updateOne({ _id: id }, { $set: updates });
    const updated = await calendarEvents.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'calendar', action: 'updated', actorId: user._id, eventId: id });
    return NextResponse.json({ event: updated });
  } catch (err) {
    console.error('PATCH /api/calendar/[id] error:', err);
    return NextResponse.json({ error: 'Aktualisierung fehlgeschlagen' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { calendarEvents } = await getCollections();
    const existing = await calendarEvents.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Termin nicht gefunden' }, { status: 404 });

    const eff = await getEffectivePermissionsForUser(user);
    if (existing.createdBy !== user._id && !eff.capabilities.canManageCalendar) {
      return NextResponse.json(
        { error: 'Nur der Ersteller oder ein Administrator darf diesen Termin loeschen.' },
        { status: 403 }
      );
    }

    await calendarEvents.deleteOne({ _id: id });
    publishRealtimeEvent({ topic: 'calendar', action: 'deleted', actorId: user._id, eventId: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/calendar/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
