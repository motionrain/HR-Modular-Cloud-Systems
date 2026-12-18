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

// Einfacher In-Memory Brute-Force-Schutz (10 Fehlversuche pro 15 Minuten)
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

interface RateEntry {
  count: number;
  resetAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var _hrLoginRateMap: Map<string, RateEntry> | undefined;
}

function getRateMap(): Map<string, RateEntry> {
  if (!global._hrLoginRateMap) {
    global._hrLoginRateMap = new Map<string, RateEntry>();
  }
  return global._hrLoginRateMap;
}

function getClientIp(req: NextRequest): string {
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

function checkRateLimit(keys: string[]): { blocked: boolean; retryAfterSec: number } {
  const map = getRateMap();
  const now = Date.now();
  if (map.size > 2000) {
    for (const [k, v] of map.entries()) {
      if (v.resetAt <= now) map.delete(k);
    }
  }
  let maxRetry = 0;
  for (const key of keys) {
    const entry = map.get(key);
    if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
      maxRetry = Math.max(maxRetry, Math.ceil((entry.resetAt - now) / 1000));
    }
  }
  return { blocked: maxRetry > 0, retryAfterSec: maxRetry };
}

function recordFailedAttempt(keys: string[]): void {
  const map = getRateMap();
  const now = Date.now();
  for (const key of keys) {
    const entry = map.get(key);
    if (!entry || entry.resetAt <= now) {
      map.set(key, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count += 1;
    }
  }
}

function clearAttempts(keys: string[]): void {
  const map = getRateMap();
  for (const key of keys) {
    map.delete(key);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Bitte Benutzername und Passwort eingeben.' }, { status: 400 });
    }

    const username = parsed.data.username.trim().toLowerCase();
    const clientIp = getClientIp(req);
    const rateKeys = [`ip:${clientIp}`, `user:${clientIp}:${username}`];
    const limit = checkRateLimit(rateKeys);
    if (limit.blocked) {
      const mins = Math.max(1, Math.ceil(limit.retryAfterSec / 60));
      return NextResponse.json(
        {
          error: `Zu viele fehlgeschlagene Anmeldeversuche. Bitte warte ca. ${mins} Minute(n) und versuche es erneut.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const { users } = await getCollections();
    const user = await users.findOne({ username });

    if (!user || !user.active) {
      recordFailedAttempt(rateKeys);
      return NextResponse.json({ error: 'Ungueltige Zugangsdaten oder Konto gesperrt.' }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      recordFailedAttempt(rateKeys);
      return NextResponse.json({ error: 'Ungueltige Zugangsdaten.' }, { status: 401 });
    }

    clearAttempts(rateKeys);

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
