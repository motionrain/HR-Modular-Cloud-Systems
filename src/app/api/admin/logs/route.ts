import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(currentUser);
    if (!eff.canAccessAdminPanel || !eff.allowedAdminTabs.includes('logs')) {
      return NextResponse.json({ error: 'Keine Berechtigung fuer Aktivitaets-Logs.' }, { status: 403 });
    }

    const { activityLogs, users } = await getCollections();
    const [logs, allUsers] = await Promise.all([
      activityLogs.find({}).sort({ createdAt: -1 }).limit(150).toArray(),
      users.find({}).toArray(),
    ]);

    const presence = allUsers
      .map((u) => ({
        _id: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        role: u.role,
        active: u.active,
        avatarUrl: u.profile.avatarUrl || null,
        status: u.profile.status || 'online',
        statusMessage: u.profile.statusMessage || '',
        lastSeenAt: u.lastSeenAt || null,
        lastLoginAt: u.lastLoginAt || null,
        isLoggedIn: Boolean(u.isLoggedIn),
      }))
      .sort((a, b) => {
        const ta = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
        const tb = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
        return tb - ta;
      });

    return NextResponse.json({ logs, presence });
  } catch (err) {
    console.error('GET /api/admin/logs error:', err);
    return NextResponse.json({ error: 'Aktivitaets-Log konnte nicht geladen werden.' }, { status: 500 });
  }
}
