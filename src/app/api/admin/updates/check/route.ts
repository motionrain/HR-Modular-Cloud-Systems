import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import {
  checkForGitHubUpdates,
  getSystemUpdateSettings,
  markCurrentStateAsSynced,
} from '@/lib/github-updater';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen nach Updates suchen.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === 'string' ? body.action : 'check';

    if (action === 'mark-synced') {
      const result = await markCurrentStateAsSynced(
        user.profile.displayName || user.username
      );
      if (result.status === 'error') {
        return NextResponse.json(
          { error: result.errorMessage || 'Abgleich fehlgeschlagen.', checkResult: result },
          { status: 400 }
        );
      }
      await recordActivity({
        action: 'system_update_checked',
        actor: user,
        details: `Aktueller lokaler Ordner als Basis-Stand (${result.remoteTag || result.remoteSha?.slice(0, 7) || 'OK'}) uebernommen.`,
      });
      const { settings } = await getSystemUpdateSettings();
      return NextResponse.json({ checkResult: result, settings });
    }

    const result = await checkForGitHubUpdates('manual');
    await recordActivity({
      action: 'system_update_checked',
      actor: user,
      details:
        result.status === 'error'
          ? `Manuelle Update-Pruefung fehlgeschlagen: ${result.errorMessage}`
          : result.updateAvailable
          ? `Update-Pruefung: Neue Version verfuegbar (${result.remoteTag || result.remoteSha?.slice(0, 7) || result.remoteVersion}).`
          : `Update-Pruefung: System ist aktuell (${result.localVersion}).`,
    });

    const { settings } = await getSystemUpdateSettings();
    return NextResponse.json({ checkResult: result, settings });
  } catch (err) {
    console.error('POST /api/admin/updates/check error:', err);
    return NextResponse.json(
      { error: 'Update-Pruefung fehlgeschlagen.' },
      { status: 500 }
    );
  }
}
