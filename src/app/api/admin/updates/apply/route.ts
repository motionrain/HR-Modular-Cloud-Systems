import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { startSystemUpdateJob } from '@/lib/github-updater';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen System-Updates installieren.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const forceInstall = Boolean(body?.forceInstall);

    const res = await startSystemUpdateJob({
      actor: user,
      triggeredBy: user.profile.displayName || user.username,
      isScheduled: false,
      forceInstall,
    });

    if (!res.started) {
      return NextResponse.json(
        { error: res.reason || 'Update konnte nicht gestartet werden.', runState: res.runState },
        { status: 409 }
      );
    }

    return NextResponse.json({ started: true, runState: res.runState }, { status: 202 });
  } catch (err) {
    console.error('POST /api/admin/updates/apply error:', err);
    return NextResponse.json(
      { error: 'System-Update konnte nicht gestartet werden.' },
      { status: 500 }
    );
  }
}
