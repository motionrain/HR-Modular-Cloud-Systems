import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canManagePonyPlan } from '@/lib/roles';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatDateYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { userAbsences, ponyAssignments } = await getCollections();
    const existing = await userAbsences.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Abwesenheit nicht gefunden' }, { status: 404 });
    }

    const isManager = canManagePonyPlan(user.role);
    if (!isManager && existing.userId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur deine eigene Abwesenheit aufheben.' },
        { status: 403 }
      );
    }

    await userAbsences.deleteOne({ _id: id });

    // Offene (noch nicht vertretene) Abwesenheiten im Ponyplan fuer diesen Zeitraum wieder aufheben
    const todayStr = formatDateYmd(new Date());
    const restoreFrom = existing.startDate > todayStr ? existing.startDate : todayStr;
    if (restoreFrom <= existing.endDate) {
      await ponyAssignments.updateMany(
        {
          userId: existing.userId,
          date: { $gte: restoreFrom, $lte: existing.endDate },
          isAbsent: true,
          $or: [{ replacementUserId: null }, { replacementUserId: { $exists: false } }],
        },
        {
          $set: {
            isAbsent: false,
            absenceReason: null,
            absenceNote: null,
            absentAt: null,
            updatedAt: new Date().toISOString(),
          },
        }
      );
    }

    await recordActivity({
      action: 'absence_deleted',
      actor: user,
      targetUserId: existing.userId,
      targetUsername: existing.username,
      details: `Abwesenheit von ${existing.userDisplayName} (${existing.startDate} bis ${existing.endDate}) beendet/aufgehoben.`,
    });

    publishRealtimeEvent({ topic: 'absences', action: 'deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'pony', action: 'absence_deleted', actorId: user._id });
    publishRealtimeEvent({ topic: 'shifts', action: 'absence_deleted', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/absences/[id] error:', err);
    return NextResponse.json(
      { error: 'Abwesenheit konnte nicht aufgehoben werden.' },
      { status: 500 }
    );
  }
}
