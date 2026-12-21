import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ensureUpdateSchedulerStarted } from '@/lib/github-updater';
import { ensureDeployMonitorStarted } from '@/lib/deploy-monitor';

export async function POST() {
  ensureUpdateSchedulerStarted();
  ensureDeployMonitorStarted();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });

  const now = new Date().toISOString();
  const { users } = await getCollections();
  await users.updateOne(
    { _id: user._id },
    { $set: { lastSeenAt: now, isLoggedIn: true } }
  );

  return NextResponse.json({ ok: true, lastSeenAt: now });
}
