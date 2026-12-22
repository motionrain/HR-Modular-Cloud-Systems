import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { analyzeFinanceDocument } from '@/lib/finance-ocr';
import { getFinanceOcrPublicSettings } from '@/lib/finance-ocr-settings';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canUseFinanceVault) {
      return NextResponse.json(
        { error: 'Beleg-OCR ist nur fuer Administratoren im Admin-Tresor verfuegbar.' },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Keine Belegdatei uebermittelt.' }, { status: 400 });
    }
    if (file.size > 20 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Datei ist zu gross fuer die Texterkennung (max. 20 MB).' },
        { status: 413 }
      );
    }

    const rawForce = String(formData.get('forceEngine') || 'auto').trim();
    const forceEngine: 'auto' | 'local' | 'vision' =
      rawForce === 'local' || rawForce === 'vision' ? rawForce : 'auto';

    const buffer = Buffer.from(await file.arrayBuffer());
    const [extracted, settings] = await Promise.all([
      analyzeFinanceDocument({
        buffer,
        mimeType: file.type || 'image/jpeg',
        filename: file.name || 'beleg.jpg',
        forceEngine,
      }),
      getFinanceOcrPublicSettings(),
    ]);

    return NextResponse.json(
      { extracted, settings },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('POST /api/finance/ocr error:', err);
    return NextResponse.json(
      { error: 'Beleg konnte nicht automatisch ausgelesen werden.' },
      { status: 500 }
    );
  }
}
