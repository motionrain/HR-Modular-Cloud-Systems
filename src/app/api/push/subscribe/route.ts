import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  detectDeviceLabel,
  getVapidPublicKey,
  sendWebPushToSubscription,
} from '@/lib/web-push';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const subscribeSchema = z.object({
  endpoint: z.string().url('Ungueltiger Push-Endpoint').max(2048),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(6).max(256),
  }),
  deviceLabel: z.string().max(80).optional(),
  sendTest: z.boolean().optional().default(false),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().max(2048).optional(),
  all: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    // Erst Collections (inkl. DB-Initialisierung), dann VAPID-Schluessel laden
    const { pushSubscriptions } = await getCollections();
    const [publicKey, subs] = await Promise.all([
      getVapidPublicKey(),
      pushSubscriptions.find({ userId: user._id }).sort({ updatedAt: -1 }).toArray(),
    ]);

    return NextResponse.json(
      {
        publicKey,
        subscribedCount: subs.length,
        subscriptions: subs.map((s) => ({
          _id: s._id,
          endpoint: s.endpoint,
          deviceLabel: s.deviceLabel,
          updatedAt: s.updatedAt,
          lastSuccessAt: s.lastSuccessAt || null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unbekannter Serverfehler';
    console.error('GET /api/push/subscribe error:', err);
    return NextResponse.json(
      { error: `Push-Konfiguration fehlgeschlagen: ${detail}` },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Push-Daten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const ua = req.headers.get('user-agent') || '';
    const deviceLabel = (d.deviceLabel || '').trim() || detectDeviceLabel(ua);
    const now = new Date().toISOString();
    const { pushSubscriptions } = await getCollections();

    const existing = await pushSubscriptions.findOne({ endpoint: d.endpoint });
    const subId = existing?._id || crypto.randomUUID();

    await pushSubscriptions.updateOne(
      { endpoint: d.endpoint },
      {
        $set: {
          userId: user._id,
          endpoint: d.endpoint,
          keys: {
            p256dh: d.keys.p256dh,
            auth: d.keys.auth,
          },
          userAgent: ua.slice(0, 300),
          deviceLabel,
          updatedAt: now,
        },
        $setOnInsert: {
          _id: subId,
          createdAt: now,
          lastSuccessAt: null,
        },
      },
      { upsert: true }
    );

    let testResult: { ok: boolean; error?: string } | null = null;
    if (d.sendTest) {
      testResult = await sendWebPushToSubscription(
        { _id: subId, endpoint: d.endpoint, keys: d.keys },
        {
          title: 'Hintergrund-Push ist aktiv! 🔔',
          body: `Du erhältst ab sofort auch bei geschlossener App Mitteilungen auf ${deviceLabel}.`,
          tag: 'hr-push-test',
          forceShow: true,
          urgency: 'high',
          data: { targetModule: 'shifts' },
        }
      );
    }

    const subscribedCount = await pushSubscriptions.countDocuments({ userId: user._id });

    return NextResponse.json(
      {
        ok: true,
        subscribedCount,
        deviceLabel,
        testResult,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unbekannter Serverfehler';
    console.error('POST /api/push/subscribe error:', err);
    return NextResponse.json(
      { error: `Push-Abo konnte nicht gespeichert werden: ${detail}` },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const parsed = unsubscribeSchema.safeParse(body);
    const d = parsed.success ? parsed.data : { endpoint: undefined, all: false };

    const { pushSubscriptions } = await getCollections();
    if (d.all) {
      await pushSubscriptions.deleteMany({ userId: user._id });
    } else if (d.endpoint) {
      await pushSubscriptions.deleteOne({ userId: user._id, endpoint: d.endpoint });
    }

    const subscribedCount = await pushSubscriptions.countDocuments({ userId: user._id });
    return NextResponse.json({ ok: true, subscribedCount });
  } catch (err) {
    console.error('DELETE /api/push/subscribe error:', err);
    return NextResponse.json(
      { error: 'Push-Abo konnte nicht entfernt werden.' },
      { status: 500 }
    );
  }
}
