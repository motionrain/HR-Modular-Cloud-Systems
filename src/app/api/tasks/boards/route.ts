import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { publishRealtimeEvent } from '@/lib/realtime';
import { TaskBoardRecord } from '@/types';

const createBoardSchema = z.object({
  name: z.string().min(2, 'Board-Name erforderlich').max(80),
  description: z.string().max(240).optional().default(''),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { taskBoards, taskCards, users } = await getCollections();
    const [boards, cards, allUsers] = await Promise.all([
      taskBoards.find({}).sort({ createdAt: 1 }).toArray(),
      taskCards.find({}).sort({ order: 1, createdAt: 1 }).toArray(),
      users.find({ active: true }).sort({ username: 1 }).toArray(),
    ]);

    return NextResponse.json({
      boards,
      cards,
      members: allUsers.map((u) => ({
        _id: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        avatarUrl: u.profile.avatarUrl,
      })),
    });
  } catch (err) {
    console.error('GET /api/tasks/boards error:', err);
    return NextResponse.json({ error: 'Aufgaben-Boards konnten nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createBoardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltiger Board-Name' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const board: TaskBoardRecord = {
      _id: crypto.randomUUID(),
      name: parsed.data.name.trim(),
      description: parsed.data.description.trim(),
      columns: [
        { id: 'todo', title: 'Offen', color: '#64748b', order: 0 },
        { id: 'in_progress', title: 'In Arbeit', color: '#1473e6', order: 1 },
        { id: 'review', title: 'Pruefung', color: '#d97706', order: 2 },
        { id: 'done', title: 'Erledigt', color: '#16a34a', order: 3 },
      ],
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    };

    const { taskBoards } = await getCollections();
    await taskBoards.insertOne(board);
    publishRealtimeEvent({ topic: 'tasks', action: 'board_created', actorId: user._id });
    return NextResponse.json({ board }, { status: 201 });
  } catch (err) {
    console.error('POST /api/tasks/boards error:', err);
    return NextResponse.json({ error: 'Board konnte nicht erstellt werden' }, { status: 500 });
  }
}
