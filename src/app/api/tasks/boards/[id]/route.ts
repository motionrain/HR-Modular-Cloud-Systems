import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { publishRealtimeEvent } from '@/lib/realtime';

const patchBoardSchema = z.object({
  addColumnTitle: z.string().min(1).max(60).optional(),
  addColumnColor: z.string().max(20).optional(),
  removeColumnId: z.string().optional(),
  name: z.string().min(2).max(80).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { taskBoards, taskCards } = await getCollections();
    const board = await taskBoards.findOne({ _id: id });
    if (!board) return NextResponse.json({ error: 'Board nicht gefunden' }, { status: 404 });

    const body = await req.json();
    const parsed = patchBoardSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Ungueltige Aenderung' }, { status: 400 });

    let columns = [...board.columns];
    let name = board.name;
    if (parsed.data.name) name = parsed.data.name.trim();

    if (parsed.data.addColumnTitle) {
      columns.push({
        id: `col_${crypto.randomUUID().slice(0, 8)}`,
        title: parsed.data.addColumnTitle.trim(),
        color: parsed.data.addColumnColor || '#475569',
        order: columns.length,
      });
    }

    if (parsed.data.removeColumnId) {
      if (columns.length <= 1) {
        return NextResponse.json({ error: 'Ein Board braucht mindestens eine Spalte.' }, { status: 400 });
      }
      const targetId = parsed.data.removeColumnId;
      columns = columns.filter((c) => c.id !== targetId);
      await taskCards.updateMany(
        { boardId: id, columnId: targetId },
        { $set: { columnId: columns[0].id, updatedAt: new Date().toISOString() } }
      );
    }

    await taskBoards.updateOne(
      { _id: id },
      { $set: { name, columns, updatedAt: new Date().toISOString() } }
    );
    const updated = await taskBoards.findOne({ _id: id });
    publishRealtimeEvent({ topic: 'tasks', action: 'board_updated', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'task_board_updated', actorId: user._id });
    return NextResponse.json({ board: updated });
  } catch (err) {
    console.error('PATCH /api/tasks/boards/[id] error:', err);
    return NextResponse.json({ error: 'Board konnte nicht aktualisiert werden' }, { status: 500 });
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
    const { taskBoards, taskCards } = await getCollections();
    const existing = await taskBoards.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Board nicht gefunden' }, { status: 404 });
    const eff = await getEffectivePermissionsForUser(user);
    if (existing.createdBy !== user._id && !eff.capabilities.canManageTasks) {
      return NextResponse.json(
        { error: 'Nur der Ersteller oder Admin/Manager/Verwaltung darf ein Board loeschen.' },
        { status: 403 }
      );
    }
    const total = await taskBoards.countDocuments();
    if (total <= 1) {
      return NextResponse.json({ error: 'Das letzte Board kann nicht geloescht werden.' }, { status: 400 });
    }

    await Promise.all([taskCards.deleteMany({ boardId: id }), taskBoards.deleteOne({ _id: id })]);
    publishRealtimeEvent({ topic: 'tasks', action: 'board_deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'task_board_deleted', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/tasks/boards/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
