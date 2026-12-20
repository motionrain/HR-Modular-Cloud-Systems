import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleRank } from '@/lib/roles';
import { canUserManagePonyPlanEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import {
  buildDefaultPonyHorses,
  buildFooterFeedingRow,
  expandPonyAssignmentDates,
  formatYmdShortDe,
  PONY_FOOTER_HORSE_ID,
  sortPonyHorses,
  USER_ABSENCE_REASON_LABELS,
} from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';
import { notifyParentsDirectChat } from '@/lib/parent-notify';
import { PonyAssignmentRecord, PonyHorseRecord, UserAbsenceAffectedDuty } from '@/types';

export const dynamic = 'force-dynamic';

const createAssignmentSchema = z.object({
  horseId: z.string().min(1, 'Bitte ein Pferd / Pony auswaehlen'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT erforderlich'),
  userId: z.string().optional(),
  taskKind: z
    .enum(['misten_bewegen', 'misten', 'bewegen', 'fuettern', 'pflege'])
    .default('misten_bewegen'),
  note: z.string().max(300).optional().default(''),
  recurrence: z.enum(['none', 'weekly_all', 'weekly_a', 'weekly_b']).default('none'),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  weeksCount: z.number().int().min(1).max(52).optional().default(8),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  isUncertain: z.boolean().optional().default(false),
});

async function getOrSeedHorses(): Promise<PonyHorseRecord[]> {
  const { ponyHorses } = await getCollections();
  const count = await ponyHorses.countDocuments();
  if (count === 0) {
    const defaults = buildDefaultPonyHorses();
    await ponyHorses.insertMany(defaults);
    return sortPonyHorses(defaults);
  }

  // Feste Fusszeile "Fuetterung" automatisch sicherstellen, falls noch nicht vorhanden
  const existingFooter = await ponyHorses.findOne({
    $or: [{ _id: PONY_FOOTER_HORSE_ID }, { isFooter: true }],
  });
  if (!existingFooter) {
    await ponyHorses.insertOne(buildFooterFeedingRow());
  }

  const all = await ponyHorses.find({ active: true }).sort({ order: 1, createdAt: 1 }).toArray();
  return sortPonyHorses(all);
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    const horses = await getOrSeedHorses();
    const { ponyAssignments, users, userAbsences } = await getCollections();

    const rangeFilter: Record<string, unknown> = {};
    if (from || to) {
      const dateCond: Record<string, string> = {};
      if (from) dateCond.$gte = from;
      if (to) dateCond.$lte = to;
      rangeFilter.date = dateCond;
    }

    const todayStr = formatDateYmd(new Date());

    const [assignments, openAbsences, activeUsers, userAbsenceList] = await Promise.all([
      ponyAssignments.find(rangeFilter).sort({ date: 1, createdAt: 1 }).limit(4000).toArray(),
      ponyAssignments
        .find({
          isAbsent: true,
          date: { $gte: todayStr },
          $or: [{ replacementUserId: null }, { replacementUserId: { $exists: false } }],
        })
        .sort({ date: 1, createdAt: 1 })
        .limit(500)
        .toArray(),
      users.find({ active: true }).toArray(),
      userAbsences.find({ endDate: { $gte: todayStr } }).sort({ startDate: 1, createdAt: -1 }).toArray(),
    ]);

    const approvedAbsences = userAbsenceList.filter(
      (ab) => !ab.approvalStatus || ab.approvalStatus === 'approved'
    );
    const isAdminUser = user.role === 'admin';
    const rawPendingOrOwn = userAbsenceList.filter((ab) => {
      if (ab.approvalStatus === 'pending') return isAdminUser || ab.userId === user._id;
      if (ab.approvalStatus === 'rejected') return ab.userId === user._id;
      return false;
    });

    const pendingOnly = rawPendingOrOwn.filter((ab) => ab.approvalStatus === 'pending');
    const pendingDutiesById = new Map<string, UserAbsenceAffectedDuty[]>();
    if (pendingOnly.length > 0) {
      const pUserIds = Array.from(new Set(pendingOnly.map((p) => p.userId)));
      const pMin = pendingOnly.reduce((m, p) => (p.startDate < m ? p.startDate : m), pendingOnly[0].startDate);
      const pMax = pendingOnly.reduce((m, p) => (p.endDate > m ? p.endDate : m), pendingOnly[0].endDate);
      const pDuties = await ponyAssignments
        .find({
          userId: { $in: pUserIds },
          date: { $gte: pMin, $lte: pMax },
        })
        .sort({ date: 1 })
        .toArray();
      for (const p of pendingOnly) {
        pendingDutiesById.set(
          p._id,
          pDuties
            .filter((d) => d.userId === p.userId && d.date >= p.startDate && d.date <= p.endDate)
            .map((d) => ({
              _id: d._id,
              date: d.date,
              horseId: d.horseId,
              horseName: d.horseName,
              replacementUserId: d.replacementUserId || null,
              replacementUserDisplayName: d.replacementUserDisplayName || null,
            }))
        );
      }
    }

    const pendingAbsences = rawPendingOrOwn.map((ab) =>
      pendingDutiesById.has(ab._id)
        ? { ...ab, affectedDuties: pendingDutiesById.get(ab._id) }
        : ab
    );

    activeUsers.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return (a.profile.displayName || a.username).localeCompare(
        b.profile.displayName || b.username,
        'de'
      );
    });

    const canManageUser = await canUserManagePonyPlanEffective(user);

    return NextResponse.json(
      {
        horses,
        assignments,
        openAbsences,
        userAbsences: approvedAbsences,
        pendingAbsences,
        canManage: canManageUser,
        isCurrentUserChild:
          !canManageUser &&
          (Boolean(user.isChild) || (user.parentUserIds || []).length > 0),
        myParentNames: activeUsers
          .filter((u) => (user.parentUserIds || []).includes(u._id))
          .map((u) => u.profile.displayName || u.username),
        members: activeUsers.map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          role: u.role,
          avatarUrl: u.profile.avatarUrl || null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/pony error:', err);
    return NextResponse.json(
      { error: 'Pony-Einteilungsplan konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Einteilungsdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const isManager = await canUserManagePonyPlanEffective(user);
    const targetUserId = d.userId && d.userId.trim() ? d.userId.trim() : user._id;

    const { ponyHorses, ponyAssignments, users, userAbsences } = await getCollections();
    const [horse, targetUser] = await Promise.all([
      ponyHorses.findOne({ _id: d.horseId }),
      users.findOne({ _id: targetUserId, active: true }),
    ]);

    if (!horse) {
      return NextResponse.json({ error: 'Gewaehltes Pony / Pferd nicht gefunden.' }, { status: 404 });
    }
    if (!targetUser) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden.' }, { status: 404 });
    }

    const isParentOfTarget = (targetUser.parentUserIds || []).includes(user._id);

    // Normale Benutzer duerfen sich nur selbst (oder ihre zugewiesenen Kinder) eintragen!
    if (!isManager && !isParentOfTarget && targetUserId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur dich selbst im Pony-Einteilungsplan eintragen.' },
        { status: 403 }
      );
    }

    const dates = expandPonyAssignmentDates({
      startDate: d.date,
      recurrence: d.recurrence,
      weekdays: d.weekdays,
      weeksCount: d.weeksCount,
      endDate: d.endDate,
    });

    // Pruefen, ob der Benutzer in dem angegebenen Zeitraum abwesend / krank gemeldet ist
    const minDate = dates[0];
    const maxDate = dates[dates.length - 1];
    const blockingAbsences = await userAbsences
      .find({
        userId: targetUser._id,
        startDate: { $lte: maxDate },
        endDate: { $gte: minDate },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      })
      .toArray();

    const blockedDates = new Set<string>();
    for (const dt of dates) {
      if (blockingAbsences.some((ab) => ab.startDate <= dt && ab.endDate >= dt)) {
        blockedDates.add(dt);
      }
    }

    if (blockedDates.size === dates.length) {
      const ab = blockingAbsences[0];
      const reasonTxt = USER_ABSENCE_REASON_LABELS[ab.reason] || 'Abwesend';
      return NextResponse.json(
        {
          error: `${targetUser.profile.displayName || targetUser.username} ist vom ${formatYmdShortDe(ab.startDate)} bis ${formatYmdShortDe(ab.endDate)} (${reasonTxt}) abwesend und fuer die Einplanung nicht verfuegbar.`,
        },
        { status: 409 }
      );
    }

    const allowedDates = dates.filter((dt) => !blockedDates.has(dt));

    const existingSame = await ponyAssignments
      .find({
        horseId: horse._id,
        userId: targetUser._id,
        date: { $in: allowedDates },
      })
      .toArray();
    const existingDates = new Set(existingSame.map((x) => x.date));

    const newDates = allowedDates.filter((dt) => !existingDates.has(dt));
    if (newDates.length === 0) {
      return NextResponse.json(
        { error: 'Fuer diesen Tag / Zeitraum bist du bei diesem Pony bereits eingetragen.' },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const seriesId = newDates.length > 1 ? crypto.randomUUID() : null;
    const targetDisplayName = targetUser.profile.displayName || targetUser.username;
    const actorDisplayName = user.profile.displayName || user.username;

    const requiresParentApproval =
      targetUser._id === user._id &&
      !isManager &&
      (Boolean(targetUser.isChild) || (targetUser.parentUserIds || []).length > 0);

    const docs: PonyAssignmentRecord[] = newDates.map((dt) => ({
      _id: crypto.randomUUID(),
      seriesId,
      horseId: horse._id,
      horseName: horse.name,
      date: dt,
      userId: targetUser._id,
      userDisplayName: targetDisplayName,
      username: targetUser.username,
      taskKind: d.taskKind,
      note: d.note.trim(),
      recurrence: d.recurrence,
      isUncertain: Boolean(d.isUncertain),
      approvalStatus: requiresParentApproval ? 'pending_parent' : 'approved',
      approvedBy: requiresParentApproval ? null : user._id,
      approvedByName: requiresParentApproval ? null : actorDisplayName,
      approvedAt: requiresParentApproval ? null : now,
      isAbsent: false,
      absenceReason: null,
      absenceNote: null,
      absentAt: null,
      replacementUserId: null,
      replacementUserDisplayName: null,
      replacementUsername: null,
      replacedAt: null,
      createdBy: user._id,
      createdByName: actorDisplayName,
      createdAt: now,
      updatedAt: now,
    }));

    await ponyAssignments.insertMany(docs);

    await recordActivity({
      action: 'pony_created',
      actor: user,
      targetUserId: targetUser._id,
      targetUsername: targetUser.username,
      details:
        docs.length > 1
          ? `${targetDisplayName} fuer ${horse.name} (${docs.length} Termine ab ${d.date}) eingetragen.`
          : `${targetDisplayName} fuer ${horse.name} am ${d.date} eingetragen.`,
    });

    if (requiresParentApproval) {
      const datePreview =
        docs.length > 1
          ? `${docs.length} Termine ab ${formatYmdShortDe(docs[0].date)}`
          : `am ${formatYmdShortDe(docs[0].date)}`;
      await notifyParentsDirectChat({
        child: targetUser,
        text: `👻 Eltern-Bestaetigung im Pony-Plan erforderlich: **${targetDisplayName}** hat sich ${datePreview} bei **${horse.name}** eingetragen (Geistereintrag). Bitte oben in der Cloud bestaetigen, aendern, uebernehmen oder loeschen.`,
      });
    }

    publishRealtimeEvent({ topic: 'pony', action: 'created', actorId: user._id });
    if (requiresParentApproval) {
      publishRealtimeEvent({ topic: 'approvals', action: 'created', actorId: user._id });
      if ((targetUser.parentUserIds || []).length > 0) {
        publishRealtimeEvent({ topic: 'chat', action: 'parent_notify', actorId: user._id, targetUserIds: targetUser.parentUserIds || null });
        publishRealtimeEvent({ topic: 'notifications', action: 'chat_unread', actorId: user._id, targetUserIds: targetUser.parentUserIds || null });
      }
    }
    return NextResponse.json(
      { assignments: docs, count: docs.length, pendingParent: requiresParentApproval },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/pony error:', err);
    return NextResponse.json(
      { error: 'Eintragung konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
