import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import {
  getPublicGifSettings,
  saveGifSettings,
  testGifProviderConnection,
} from '@/lib/gif-settings';

export const dynamic = 'force-dynamic';

const providerPatchSchema = z.object({
  enabled: z.boolean().optional(),
  apiKey: z.string().max(400).optional(),
  clearApiKey: z.boolean().optional(),
  customBaseUrl: z.string().max(300).optional(),
});

const saveSettingsSchema = z.object({
  defaultProvider: z.enum(['auto', 'klipy', 'giphy', 'humorapi', 'tenor']).optional(),
  contentFilter: z.enum(['strict', 'medium', 'off']).optional(),
  includeCloudAndBuiltin: z.boolean().optional(),
  providers: z
    .object({
      klipy: providerPatchSchema.optional(),
      giphy: providerPatchSchema.optional(),
      humorapi: providerPatchSchema.optional(),
      tenor: providerPatchSchema.optional(),
    })
    .optional(),
});

const testConnectionSchema = z.object({
  providerId: z.enum(['klipy', 'giphy', 'humorapi', 'tenor']),
  apiKey: z.string().max(400).optional(),
  customBaseUrl: z.string().max(300).optional(),
  contentFilter: z.enum(['strict', 'medium', 'off']).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen GIF-API-Einstellungen verwalten.' },
        { status: 403 }
      );
    }

    const settings = await getPublicGifSettings();
    return NextResponse.json(settings, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('GET /api/admin/gif-settings error:', err);
    return NextResponse.json(
      { error: 'GIF-Einstellungen konnten nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen GIF-API-Einstellungen aendern.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = saveSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige GIF-Einstellungen.' },
        { status: 400 }
      );
    }

    const updated = await saveGifSettings(parsed.data, user.username);
    const activeNames = updated.providers
      .filter((p) => p.enabled && p.hasEffectiveKey)
      .map((p) => p.name);

    await recordActivity({
      action: 'gif_settings_updated',
      actor: user,
      details: `GIF-API-Einstellungen gespeichert (Aktiv: ${
        activeNames.length > 0 ? activeNames.join(', ') : 'nur lokale Stall-/Cloud-GIFs'
      }, Jugendschutz: ${updated.contentFilter}).`,
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error('PATCH /api/admin/gif-settings error:', err);
    return NextResponse.json(
      { error: 'GIF-Einstellungen konnten nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen GIF-APIs testen.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = testConnectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Test-Parameter.' },
        { status: 400 }
      );
    }

    const result = await testGifProviderConnection({
      providerId: parsed.data.providerId,
      overrideApiKey: parsed.data.apiKey,
      overrideBaseUrl: parsed.data.customBaseUrl,
      contentFilter: parsed.data.contentFilter,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('POST /api/admin/gif-settings error:', err);
    return NextResponse.json(
      { ok: false, count: 0, latencyMs: 0, sampleUrls: [], message: 'Test fehlgeschlagen.' },
      { status: 500 }
    );
  }
}
