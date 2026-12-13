import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Aktuelles Passwort erforderlich'),
  newPassword: z.string().min(6, 'Neues Passwort muss mindestens 6 Zeichen lang sein').max(128),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Eingabe' },
        { status: 400 }
      );
    }

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Das aktuelle Passwort ist nicht korrekt.' }, { status: 400 });
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { passwordHash: newHash, updatedAt: new Date().toISOString() } }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/profile/password error:', err);
    return NextResponse.json({ error: 'Passwort konnte nicht geaendert werden' }, { status: 500 });
  }
}
