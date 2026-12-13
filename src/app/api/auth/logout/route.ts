import { NextResponse } from 'next/server';
import { clearSessionCookie, getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { recordActivity } from '@/lib/activity';

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (user) {
      const now = new Date().toISOString();
      const { users } = await getCollections();
      await users.updateOne(
        { _id: user._id },
        { $set: { lastSeenAt: now, isLoggedIn: false } }
      );
      await recordActivity({
        action: 'logout',
        actor: user,
        details: `${user.profile.displayName || user.username} (@${user.username}) hat sich abgemeldet.`,
      });
    }
  } catch {
    // Session trotzdem leeren
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
