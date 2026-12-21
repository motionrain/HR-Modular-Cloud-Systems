import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { canManageFinance } from '@/lib/roles';
import {
  getFinanceOcrPublicSettings,
  saveFinanceOcrSettings,
} from '@/lib/finance-ocr-settings';
import { testFinanceVisionConnection } from '@/lib/finance-ocr';
import { recordActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const putOcrSettingsSchema = z.object({
  mode: z.enum(['hybrid', 'local', 'vision']).optional(),
  autoScanOnCapture: z.boolean().optional(),
  visionProvider: z.enum(['none', 'gemini', 'openai']).optional(),
  visionModel: z.string().max(120).optional(),
  visionBaseUrl: z.string().max(240).optional(),
  apiKey: z.string().max(400).nullable().optional(),
  clearApiKey: z.boolean().optional().default(false),
  testConnection: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!canManageFinance(user.role)) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';
    const settings = await getFinanceOcrPublicSettings(forceRefresh);
    return NextResponse.json(
      { settings, canEdit: user.role === 'admin' },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/admin/finance-ocr error:', err);
    return NextResponse.json(
      { error: 'Beleg-OCR Einstellungen konnten nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen die Beleg-OCR Einstellungen aendern.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = putOcrSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige OCR-Einstellungen' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const actorName = user.profile.displayName || user.username;

    if (d.testConnection) {
      const testResult = await testFinanceVisionConnection();
      return NextResponse.json({ testResult });
    }

    const settings = await saveFinanceOcrSettings(
      {
        mode: d.mode,
        autoScanOnCapture: d.autoScanOnCapture,
        visionProvider: d.visionProvider,
        visionModel: d.visionModel,
        visionBaseUrl: d.visionBaseUrl,
        apiKey: d.apiKey,
        clearApiKey: d.clearApiKey,
      },
      actorName
    );

    await recordActivity({
      action: 'finance_ocr_settings_updated',
      actor: user,
      details: `Beleg-OCR aktualisiert (Modus: ${settings.mode}, Vision: ${settings.visionProvider}${settings.visionModel ? ` / ${settings.visionModel}` : ''}).`,
    });

    return NextResponse.json({ settings });
  } catch (err) {
    console.error('PUT /api/admin/finance-ocr error:', err);
    return NextResponse.json(
      { error: 'Beleg-OCR Einstellungen konnten nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
