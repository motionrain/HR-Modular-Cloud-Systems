import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManagePonyPlanEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatYmdShortDe } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';
import { notifyParentsDirectChat } from '@/lib/parent-notify';

export const dynamic = 'force-dynamic';

const bulkTakeoverSchema = z.object({
  absentUserId: z.string().min(1, 'Abwesender Benutzer fehlt'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  horseId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = bulkTakeoverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Anfrage' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.absentUserId === user._id) {
      return NextResponse.json(
        { error: 'Du kannst nicht deine eigene Abwesenheit vertreten — hebe stattdessen deine Abwesenheit auf.' },
        { status: 400 }
      );
    }

    const todayStr = formatDateYmd(new Date());
    const minFrom = d.startDate && d.startDate > todayStr ? d.startDate : todayStr;
    const dateFilter: Record<string, string> = { $gte: minFrom };
    if (d.endDate) dateFilter.$lte = d.endDate;

    const { ponyAssignments, userAbsences } = await getCollections();

    const query: Record<string, unknown> = {
      userId: d.absentUserId,
      isAbsent: true,
      date: dateFilter,
      $or: [{ replacementUserId: null }, { replacementUserId: { $exists: false } }],
    };
    if (d.horseId) {
      query.horseId = d.horseId;
    }

    const openList = await ponyAssignments.find(query).sort({ date: 1 }).toArray();
    if (openList.length === 0) {
      return NextResponse.json(
        { error: 'Fuer diesen Zeitraum sind keine offenen Vertretungen mehr vorhanden.' },
        { status: 404 }
      );
    }

    // Pruefen, ob der einspringende Benutzer an einzelnen Tagen selbst abwesend ist
    const firstDate = openList[0].date;
    const lastDate = openList[openList.length - 1].date;
    const myAbsences = await userAbsences
      .find({
        userId: user._id,
        startDate: { $lte: lastDate },
        endDate: { $gte: firstDate },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      })
      .toArray();

    const eligible = openList.filter(
      (item) => !myAbsences.some((ab) => ab.startDate <= item.date && ab.endDate >= item.date)
    );
    const skippedCount = openList.length - eligible.length;

    if (eligible.length === 0) {
      return NextResponse.json(
        {
          error:
            'Du bist im gesamten Zeitraum selbst abwesend gemeldet und kannst diese Vertretung nicht uebernehmen.',
        },
        { status: 409 }
      );
    }

    const isManager = (await canUserManagePonyPlanEffective(user));
    const isChildTakeover =
      !isManager && (Boolean(user.isChild) || (user.parentUserIds || []).length > 0);
    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;
    const eligibleIds = eligible.map((x) => x._id);

    await ponyAssignments.updateMany(
      { _id: { $in: eligibleIds } },
      {
        $set: {
          isAbsent: true,
          replacementUserId: user._id,
          replacementUserDisplayName: actorName,
          replacementUsername: user.username,
          replacedAt: now,
          approvalStatus: isChildTakeover ? 'pending_parent' : 'approved',
          updatedAt: now,
        },
      }
    );

    const absentUserName = eligible[0].userDisplayName;
    const horseNames = Array.from(new Set(eligible.map((x) => x.horseName)));
    const takenFrom = eligible[0].date;
    const takenTo = eligible[eligible.length - 1].date;

    await recordActivity({
      action: 'pony_takeover',
      actor: user,
      targetUserId: d.absentUserId,
      targetUsername: eligible[0].username,
      details: isChildTakeover
        ? `${actorName} moechte ${eligible.length} Vertretung(en) fuer ${absentUserName} (${formatYmdShortDe(takenFrom)} – ${formatYmdShortDe(takenTo)}) uebernehmen (Geistereintrag — wartet auf Eltern).`
        : `${actorName} uebernimmt komplette Zeitraum-Vertretung fuer ${absentUserName} (${eligible.length} Termine, ${formatYmdShortDe(takenFrom)} – ${formatYmdShortDe(takenTo)}).`,
    });

    if (isChildTakeover) {
      await notifyParentsDirectChat({
        child: user,
        text: `👻 Eltern-Bestaetigung im Pony-Plan erforderlich: **${actorName}** moechte fuer **${absentUserName}** den gesamten Zeitraum (${formatYmdShortDe(takenFrom)} – ${formatYmdShortDe(takenTo)}, ${eligible.length} Termine bei ${horseNames.join(', ')}) als Vertretung uebernehmen. Bitte oben in der Cloud bestaetigen oder ablehnen.`,
      });
    }

    publishRealtimeEvent({ topic: 'pony', action: 'takeover_range', actorId: user._id });
    if (isChildTakeover) publishRealtimeEvent({ topic: 'approvals', action: 'created', actorId: user._id });
    return NextResponse.json({
      ok: true,
      updatedCount: eligible.length,
      skippedCount,
      pendingParent: isChildTakeover,
      absentUserName,
      horseNames,
      dateFrom: takenFrom,
      dateTo: takenTo,
    });
  } catch (err) {
    console.error('POST /api/pony/takeover-range error:', err);
    return NextResponse.json(
      { error: 'Zeitraum-Vertretung konnte nicht uebernommen werden.' },
      { status: 500 }
    );
  }
}
