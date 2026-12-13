import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getCollections } from '@/lib/db';
import { PublicUser, UserRecord } from '@/types';

const COOKIE_NAME = 'hr_cloud_session';

function getSecretKey() {
  const secret =
    process.env.JWT_SECRET ||
    'dev-fallback-secret-bitte-in-env-local-ersetzen-123456';
  return new TextEncoder().encode(secret);
}

export function sanitizeUser(user: UserRecord): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function createSessionToken(user: UserRecord): Promise<string> {
  return new SignJWT({
    sub: user._id,
    username: user.username,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && (process.env.APP_URL || '').startsWith('https'),
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser(): Promise<UserRecord | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = payload.sub;
    if (!userId) return null;

    const { users } = await getCollections();
    const user = await users.findOne({ _id: userId });
    if (!user || !user.active) return null;

    // Live-Praesenz aktualisieren (gedrosselt auf max. 1x pro Minute)
    const nowMs = Date.now();
    const lastMs = user.lastSeenAt ? new Date(user.lastSeenAt).getTime() : 0;
    if (!user.isLoggedIn || Number.isNaN(lastMs) || nowMs - lastMs > 60_000) {
      const nowIso = new Date(nowMs).toISOString();
      user.lastSeenAt = nowIso;
      user.isLoggedIn = true;
      void users.updateOne(
        { _id: user._id },
        { $set: { lastSeenAt: nowIso, isLoggedIn: true } }
      );
    }

    return user;
  } catch {
    return null;
  }
}
