import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleRank } from '@/lib/roles';
import { formatDateYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }

    const todayStr = formatDateYmd(new Date());
    const { users, userAbsences } = await getCollections();
    const [list, absences] = await Promise.all([
      users.find({ active: true }).toArray(),
      userAbsences.find({ endDate: { $gte: todayStr } }).sort({ startDate: 1 }).toArray(),
    ]);

    list.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return (a.profile.displayName || a.username).localeCompare(
        b.profile.displayName || b.username,
        'de'
      );
    });

    return NextResponse.json(
      {
        today: todayStr,
        absences,
        members: list.map((u) => {
          const userAbs = absences.filter((ab) => ab.userId === u._id);
          const activeNow =
            userAbs.find((ab) => ab.startDate <= todayStr && ab.endDate >= todayStr) || null;
          return {
            _id: u._id,
            username: u.username,
            role: u.role,
            displayName: u.profile.displayName || u.username,
            email: u.profile.email || '',
            phone: u.profile.phone || '',
            location: u.profile.location || '',
            website: u.profile.website || '',
            bio: u.profile.bio || '',
            avatarUrl: u.profile.avatarUrl || null,
            status: u.profile.status || 'online',
            statusMessage: u.profile.statusMessage || '',
            lastSeenAt: u.lastSeenAt || null,
            isLoggedIn: Boolean(u.isLoggedIn),
            createdAt: u.createdAt,
            activeAbsence: activeNow,
            upcomingAbsences: userAbs,
          };
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/team/users error:', err);
    return NextResponse.json({ error: 'Benutzer-Uebersicht konnte nicht geladen werden' }, { status: 500 });
  }
}
