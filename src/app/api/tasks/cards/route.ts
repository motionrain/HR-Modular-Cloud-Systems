import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { TaskCardRecord } from '@/types';

const createCardSchema = z.object({
  boardId: z.string().min(1),
  columnId: z.string().min(1),
  title: z.string().min(1, 'Aufgabentitel erforderlich').max(180),
  description: z.string().max(4000).optional().default(''),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  labels: z.array(z.string().max(30)).optional().default([]),
  dueDate: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional().default([]),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Aufgabendaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { taskCards } = await getCollections();
    const count = await taskCards.countDocuments({ boardId: d.boardId, columnId: d.columnId });
    const now = new Date().toISOString();

    const card: TaskCardRecord = {
      _id: crypto.randomUUID(),
      boardId: d.boardId,
      columnId: d.columnId,
      title: d.title.trim(),
      description: d.description.trim(),
      priority: d.priority,
      labels: d.labels.filter(Boolean),
      dueDate: d.dueDate || null,
      assigneeIds: d.assigneeIds,
      checklist: [],
      order: count,
      createdBy: user._id,
      createdByName: user.profile.displayName || user.username,
      createdAt: now,
      updatedAt: now,
    };

    await taskCards.insertOne(card);
    publishRealtimeEvent({ topic: 'tasks', action: 'card_created', actorId: user._id });
    publishRealtimeEvent({ topic: 'calendar', action: 'task_created', actorId: user._id });
    return NextResponse.json({ card }, { status: 201 });
  } catch (err) {
    console.error('POST /api/tasks/cards error:', err);
    return NextResponse.json({ error: 'Aufgabe konnte nicht erstellt werden' }, { status: 500 });
  }
}
