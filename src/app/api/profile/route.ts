import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { recordActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const updateProfileSchema = z.object({
  displayName: z.string().min(1, 'Anzeigename darf nicht leer sein').max(80).optional(),
  email: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  bio: z.string().max(500).optional(),
  website: z.string().max(160).optional(),
  location: z.string().max(80).optional(),
  status: z.enum(['online', 'away', 'dnd', 'invisible']).optional(),
  statusMessage: z.string().max(120).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  language: z.enum(['de', 'en']).optional(),
  childUserIds: z.array(z.string()).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { users } = await getCollections();
  const activeUsers = await users.find({ active: true }).sort({ username: 1 }).toArray();

  const myChildren = activeUsers
    .filter((u) => (u.parentUserIds || []).includes(user._id))
    .map((u) => ({
      _id: u._id,
      username: u.username,
      displayName: u.profile.displayName || u.username,
      avatarUrl: u.profile.avatarUrl || null,
    }));

  const myParents = activeUsers
    .filter((u) => (user.parentUserIds || []).includes(u._id))
    .map((u) => ({
      _id: u._id,
      username: u.username,
      displayName: u.profile.displayName || u.username,
      avatarUrl: u.profile.avatarUrl || null,
    }));

  return NextResponse.json(
    {
      user: sanitizeUser(user),
      myChildren,
      myParents,
      allMembers: activeUsers.map((u) => ({
        _id: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        role: u.role,
        avatarUrl: u.profile.avatarUrl || null,
        parentUserIds: u.parentUserIds || [],
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Profildaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const setFields: Record<string, unknown> = {
      updatedAt: now,
    };

    if (d.displayName !== undefined) setFields['profile.displayName'] = d.displayName.trim();
    if (d.email !== undefined) setFields['profile.email'] = d.email.trim();
    if (d.phone !== undefined) setFields['profile.phone'] = d.phone.trim();
    if (d.bio !== undefined) setFields['profile.bio'] = d.bio.trim();
    if (d.website !== undefined) setFields['profile.website'] = d.website.trim();
    if (d.location !== undefined) setFields['profile.location'] = d.location.trim();
    if (d.status !== undefined) setFields['profile.status'] = d.status;
    if (d.statusMessage !== undefined) setFields['profile.statusMessage'] = d.statusMessage.trim();
    if (d.theme !== undefined) setFields['profile.theme'] = d.theme;
    if (d.language !== undefined) setFields['profile.language'] = d.language;

    const { users } = await getCollections();
    await users.updateOne({ _id: user._id }, { $set: setFields });

    // Eltern-Kind-Verknuepfung aktualisieren, falls uebergeben
    if (d.childUserIds !== undefined) {
      const cleanChildIds = Array.from(
        new Set(d.childUserIds.filter((cid) => cid && cid !== user._id))
      );
      // 1. Bei Kindern, die nicht mehr in der Liste sind, diesen Elternteil entfernen
      await users.updateMany(
        { parentUserIds: user._id, _id: { $nin: cleanChildIds } },
        { $pull: { parentUserIds: user._id }, $set: { updatedAt: now } }
      );
      // 2. Bei ausgewaehlten Kindern diesen Elternteil hinzufuegen
      if (cleanChildIds.length > 0) {
        await users.updateMany(
          { _id: { $in: cleanChildIds } },
          { $addToSet: { parentUserIds: user._id }, $set: { updatedAt: now } }
        );
      }

      await recordActivity({
        action: 'user_updated',
        actor: user,
        details: `Eltern-Kind-Zuordnung im Profil von @${user.username} aktualisiert (${cleanChildIds.length} Kind(er) verknuepft).`,
      });
    }

    const updated = await users.findOne({ _id: user._id });
    return NextResponse.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('PATCH /api/profile error:', err);
    return NextResponse.json({ error: 'Profil konnte nicht gespeichert werden' }, { status: 500 });
  }
}
