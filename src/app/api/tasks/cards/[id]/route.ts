import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { publishRealtimeEvent } from '@/lib/realtime';

const updateCardSchema = z.object({
  columnId: z.string().min(1).optional(),
  title: z.string().min(1).max(180).optional(),
  description: z.string().max(4000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  labels: z.array(z.string().max(30)).optional(),
  dueDate: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional(),
  checklist: z.array(z.object({ id: z.string(), text: z.string(), done: z.boolean() })).optional(),
  order: z.number().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { taskCards } = await getCollections();
    const existing = await taskCards.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Karte nicht gefunden' }, { status: 404 });

    const body = await req.json();
    const parsed = updateCardSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Ungueltige Aenderungen' }, { status: 400 });

    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    if (typeof parsed.data.title === 'string') updates.title = parsed.data.title.trim();
    if (typeof parsed.data.description === 'string') updates.description = parsed.data.description.trim();

    await taskCards.updateOne({ _id: id }, { $set: updates });
    const updated = await taskCards.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'tasks', action: 'card_updated', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'task_updated', actorId: user._id });
    return NextResponse.json({ card: updated });
  } catch (err) {
    console.error('PATCH /api/tasks/cards/[id] error:', err);
    return NextResponse.json({ error: 'Karte konnte nicht gespeichert werden' }, { status: 500 });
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
    const { taskCards } = await getCollections();
    const existing = await taskCards.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Karte nicht gefunden' }, { status: 404 });
    const eff = await getEffectivePermissionsForUser(user);
    if (existing.createdBy !== user._id && !eff.capabilities.canManageTasks) {
      return NextResponse.json(
        { error: 'Nur der Ersteller oder Admin/Manager/Verwaltung darf diese Aufgabe loeschen.' },
        { status: 403 }
      );
    }
    await taskCards.deleteOne({ _id: id });
    publishRealtimeEvent({ topic: 'tasks', action: 'card_deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'task_deleted', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/tasks/cards/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
