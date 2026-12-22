import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleRank } from '@/lib/roles';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { formatCareActivitiesText, PONY_CARE_MOOD_MAP, PONY_TASK_META, sortPonyHorses } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canViewPonyHistory) {
      return NextResponse.json(
        { error: 'Zugriff verweigert: Die Pony-Historie ist nur fuer Administrator und Manager sichtbar.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const from = (searchParams.get('from') || '').trim();
    const to = (searchParams.get('to') || '').trim();
    const horseId = searchParams.get('horseId') || 'all';
    const userId = searchParams.get('userId') || 'all';
    const status = searchParams.get('status') || 'all'; // all | documented | pending_doc | absent
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const { ponyAssignments, ponyHorses, users } = await getCollections();
    const todayStr = formatDateYmd(new Date());

    const mongoFilter: Record<string, unknown> = {};
    if (from || to) {
      const dateCond: Record<string, string> = {};
      if (from) dateCond.$gte = from;
      if (to) dateCond.$lte = to;
      mongoFilter.date = dateCond;
    }
    if (horseId !== 'all') {
      mongoFilter.horseId = horseId;
    }
    if (userId !== 'all') {
      mongoFilter.$or = [
        { userId },
        { replacementUserId: userId },
        { careLoggedBy: userId },
      ];
    }

    const [rawEntries, horses, activeUsers] = await Promise.all([
      ponyAssignments
        .find(mongoFilter)
        .sort({ date: -1, careLoggedAt: -1, createdAt: -1 })
        .limit(3000)
        .toArray(),
      ponyHorses.find({ active: true }).sort({ order: 1, createdAt: 1 }).toArray().then(sortPonyHorses),
      users.find({ active: true }).toArray(),
    ]);

    activeUsers.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return (a.profile.displayName || a.username).localeCompare(
        b.profile.displayName || b.username,
        'de'
      );
    });

    const filtered = rawEntries.filter((e) => {
      if (status === 'documented' && !e.careCompleted) return false;
      if (status === 'pending_doc' && (e.careCompleted || (e.isAbsent && !e.replacementUserId))) {
        return false;
      }
      if (status === 'absent' && !e.isAbsent) return false;
      if (status === 'issue' && !e.careHasIssue) return false;

      if (q) {
        const actsText = formatCareActivitiesText(e.careActivities);
        const moodLabel = e.careMood ? PONY_CARE_MOOD_MAP[e.careMood]?.label || '' : '';
        const taskLabel = PONY_TASK_META[e.taskKind]?.label || '';
        const hay = `${e.horseName} ${e.userDisplayName} ${e.replacementUserDisplayName || ''} ${e.careLoggedByName || ''} ${e.careNote || ''} ${e.note || ''} ${actsText} ${moodLabel} ${taskLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Statistiken fuer Admin & Manager berechnen
    let documentedCount = 0;
    let missingDocCount = 0;
    let absentCount = 0;
    let issueCount = 0;

    const perHorseMap = new Map<
      string,
      {
        horseId: string;
        horseName: string;
        colorHex: string;
        total: number;
        documented: number;
        lastDate: string | null;
        lastCarer: string | null;
      }
    >();

    for (const h of horses) {
      perHorseMap.set(h._id, {
        horseId: h._id,
        horseName: h.name,
        colorHex: h.colorHex,
        total: 0,
        documented: 0,
        lastDate: null,
        lastCarer: null,
      });
    }

    const perUserMap = new Map<
      string,
      { userId: string; displayName: string; total: number; documented: number }
    >();

    for (const e of filtered) {
      if (e.careCompleted) documentedCount += 1;
      if (e.careHasIssue) issueCount += 1;
      if (e.isAbsent) absentCount += 1;
      if (!e.careCompleted && e.date <= todayStr && !(e.isAbsent && !e.replacementUserId)) {
        missingDocCount += 1;
      }

      const effectiveCarerId =
        e.isAbsent && e.replacementUserId ? e.replacementUserId : e.userId;
      const effectiveCarerName =
        e.isAbsent && e.replacementUserDisplayName
          ? e.replacementUserDisplayName
          : e.userDisplayName;

      const hRec = perHorseMap.get(e.horseId) || {
        horseId: e.horseId,
        horseName: e.horseName,
        colorHex: '#1473e6',
        total: 0,
        documented: 0,
        lastDate: null,
        lastCarer: null,
      };
      hRec.total += 1;
      if (e.careCompleted) {
        hRec.documented += 1;
        if (!hRec.lastDate || e.date > hRec.lastDate) {
          hRec.lastDate = e.date;
          hRec.lastCarer = effectiveCarerName;
        }
      }
      perHorseMap.set(e.horseId, hRec);

      if (!(e.isAbsent && !e.replacementUserId)) {
        const uRec = perUserMap.get(effectiveCarerId) || {
          userId: effectiveCarerId,
          displayName: effectiveCarerName,
          total: 0,
          documented: 0,
        };
        uRec.total += 1;
        if (e.careCompleted) uRec.documented += 1;
        perUserMap.set(effectiveCarerId, uRec);
      }
    }

    return NextResponse.json(
      {
        entries: filtered,
        horses,
        members: activeUsers.map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          role: u.role,
        })),
        stats: {
          totalEntries: filtered.length,
          documentedCount,
          missingDocCount,
          absentCount,
          issueCount,
          perHorse: Array.from(perHorseMap.values()),
          perUser: Array.from(perUserMap.values()).sort(
            (a, b) => b.documented - a.documented || b.total - a.total
          ),
        },
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/pony/history error:', err);
    return NextResponse.json(
      { error: 'Pony-Historie konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}
