import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getSupporterSettings, saveSupporterSettings } from '@/lib/avatar-supporter-server';
import { createNotifications } from '@/lib/notifications';
import { recordActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const putSupporterSchema = z.object({
  enabled: z.boolean().optional(),
  paypalUrl: z.string().max(260).optional(),
  suggestedAmount: z.string().max(32).optional(),
  headline: z.string().max(120).optional(),
  description: z.string().max(480).optional(),
});

const requestUnlockSchema = z.object({
  note: z.string().max(240).optional().default(''),
});

const lastUnlockRequestAt = new Map<string, number>();

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const settings = await getSupporterSettings();
    return NextResponse.json(
      { settings, canEdit: user.role === 'admin' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/admin/supporter error:', err);
    return NextResponse.json({ error: 'Einstellungen konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur der Entwickler-Admin darf die PayPal-Unterstützer-Einstellungen ändern.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = putSupporterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültige Eingaben' },
        { status: 400 }
      );
    }

    const rawUrl = (parsed.data.paypalUrl || '').trim();
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
      return NextResponse.json(
        { error: 'Bitte eine gültige PayPal-Adresse mit https:// eingeben (z. B. https://paypal.me/deinname).' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const settings = await saveSupporterSettings(parsed.data, actorName);

    await recordActivity({
      action: 'user_updated',
      actor: user,
      details: `Style-Studio PayPal-Unterstützer-Box ${settings.enabled ? 'aktiviert' : 'deaktiviert'}${settings.suggestedAmount ? ` (Richtwert: ${settings.suggestedAmount})` : ''}.`,
    });

    return NextResponse.json({ settings });
  } catch (err) {
    console.error('PUT /api/admin/supporter error:', err);
    return NextResponse.json({ error: 'Speichern fehlgeschlagen.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const settings = await getSupporterSettings();
    if (!settings.enabled) {
      return NextResponse.json(
        { error: 'Spenden-Freischaltungsanfragen sind derzeit nicht aktiviert.' },
        { status: 400 }
      );
    }

    const nowMs = Date.now();
    const prevMs = lastUnlockRequestAt.get(user._id) || 0;
    if (nowMs - prevMs < 10 * 60 * 1000) {
      return NextResponse.json(
        { error: 'Deine Anfrage wurde bereits an den Admin gesendet. Bitte warte kurz auf die Freischaltung.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = requestUnlockSchema.safeParse(body);
    const note = parsed.success ? parsed.data.note.trim() : '';

    const { users } = await getCollections();
    const admins = await users.find({ active: true, role: 'admin' }).toArray();
    const actorName = user.profile.displayName || user.username;

    if (admins.length > 0) {
      await createNotifications(
        admins.map((adm) => ({
          userId: adm._id,
          type: 'system' as const,
          title: `✨ Style-Studio Freischaltung angefragt: ${actorName}`,
          body: `${actorName} (@${user.username}) hat nach einer PayPal-Unterstützung um Freischaltung der Profil-Effekte gebeten.${note ? ` Hinweis: „${note}“` : ''} Du kannst das Konto unter Admin → Benutzer mit 1 Klick freischalten.`,
          targetModule: 'admin' as const,
          actorName,
        }))
      );
    }

    lastUnlockRequestAt.set(user._id, nowMs);

    await recordActivity({
      action: 'user_updated',
      actor: user,
      details: `Style-Studio VIP-Freischaltung nach PayPal-Spende angefragt${note ? ` (${note})` : ''}.`,
    });

    return NextResponse.json({
      ok: true,
      message: 'Vielen Dank! Der Admin wurde sofort benachrichtigt und schaltet dir das Style Studio in Kürze frei.',
    });
  } catch (err) {
    console.error('POST /api/admin/supporter error:', err);
    return NextResponse.json({ error: 'Anfrage konnte nicht gesendet werden.' }, { status: 500 });
  }
}
