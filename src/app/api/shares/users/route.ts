import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { users } = await getCollections();
    const list = await users
      .find({ active: true, _id: { $ne: user._id } })
      .sort({ username: 1 })
      .toArray();

    return NextResponse.json({
      users: list.map((u) => ({
        _id: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        avatarUrl: u.profile.avatarUrl,
      })),
    });
  } catch (err) {
    console.error('GET /api/shares/users error:', err);
    return NextResponse.json({ error: 'Benutzerliste konnte nicht geladen werden' }, { status: 500 });
  }
}
