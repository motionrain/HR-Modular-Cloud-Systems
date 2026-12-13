import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getCollections } from '@/lib/db';
import { createSessionToken, sanitizeUser, setSessionCookie } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';

const loginSchema = z.object({
  username: z.string().min(1, 'Benutzername erforderlich'),
  password: z.string().min(1, 'Passwort erforderlich'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Bitte Benutzername und Passwort eingeben.' }, { status: 400 });
    }

    const username = parsed.data.username.trim().toLowerCase();
    const { users } = await getCollections();
    const user = await users.findOne({ username });

    if (!user || !user.active) {
      return NextResponse.json({ error: 'Ungueltige Zugangsdaten oder Konto gesperrt.' }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Ungueltige Zugangsdaten.' }, { status: 401 });
    }

    const now = new Date().toISOString();
    await users.updateOne(
      { _id: user._id },
      { $set: { lastSeenAt: now, lastLoginAt: now, isLoggedIn: true } }
    );
    user.lastSeenAt = now;
    user.lastLoginAt = now;
    user.isLoggedIn = true;

    await recordActivity({
      action: 'login',
      actor: user,
      details: `${user.profile.displayName || user.username} (@${user.username}) hat sich angemeldet.`,
    });

    const token = await createSessionToken(user);
    await setSessionCookie(token);

    return NextResponse.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'Datenbankverbindung fehlgeschlagen. Laeuft MongoDB?' },
      { status: 500 }
    );
  }
}
