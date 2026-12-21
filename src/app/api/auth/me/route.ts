import { NextResponse } from 'next/server';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getSystemSummary } from '@/lib/summary';
import { ensureUpdateSchedulerStarted } from '@/lib/github-updater';
import { ensureDeployMonitorStarted } from '@/lib/deploy-monitor';

export async function GET() {
  try {
    ensureUpdateSchedulerStarted();
    ensureDeployMonitorStarted();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const summary = await getSystemSummary(user._id);
    return NextResponse.json({
      user: sanitizeUser(user),
      summary,
    });
  } catch (err) {
    console.error('Auth ME error:', err);
    return NextResponse.json({ error: 'Serverfehler' }, { status: 500 });
  }
}
