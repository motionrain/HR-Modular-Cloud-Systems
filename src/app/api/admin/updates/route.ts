import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import {
  DEFAULT_PROTECTED_PATHS,
  ensureUpdateSchedulerStarted,
  getLocalPackageVersion,
  getSystemUpdateSettings,
  getUpdateRunState,
  isGitWorkingCopy,
  saveSystemUpdateSettings,
} from '@/lib/github-updater';

export const dynamic = 'force-dynamic';

const saveSettingsSchema = z.object({
  repoOwner: z.string().max(100),
  repoName: z.string().max(120),
  sourceMode: z.enum(['branch', 'release']).default('branch'),
  branch: z.string().min(1).max(80).default('main'),
  githubToken: z.string().max(300).optional(),
  clearToken: z.boolean().optional().default(false),
  dailyCheckEnabled: z.boolean().default(false),
  dailyCheckTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Uhrzeit im Format HH:MM erforderlich').default('03:30'),
  autoInstallEnabled: z.boolean().default(false),
  autoRestartAfterUpdate: z.boolean().default(true),
  backupBeforeUpdate: z.enum(['db', 'full', 'none']).default('db'),
  extraProtectedPaths: z.array(z.string().max(120)).max(30).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren haben Zugriff auf die System-Updates.' },
        { status: 403 }
      );
    }

    ensureUpdateSchedulerStarted();
    const [{ settings, lastCheckResult }, localPkg] = await Promise.all([
      getSystemUpdateSettings(),
      Promise.resolve(getLocalPackageVersion()),
    ]);

    return NextResponse.json(
      {
        settings,
        lastCheckResult,
        runState: getUpdateRunState(),
        localPackage: localPkg,
        isGitRepo: isGitWorkingCopy(),
        platform: process.platform,
        protectedPaths: DEFAULT_PROTECTED_PATHS,
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/admin/updates error:', err);
    return NextResponse.json(
      { error: 'Update-Status konnte nicht geladen werden.' },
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
        { error: 'Nur Administratoren duerfen Update-Einstellungen aendern.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = saveSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Update-Einstellungen' },
        { status: 400 }
      );
    }

    const saved = await saveSystemUpdateSettings(
      parsed.data,
      user.profile.displayName || user.username
    );

    await recordActivity({
      action: 'system_update_settings_updated',
      actor: user,
      details: `GitHub-Updater konfiguriert (${saved.repoOwner || '—'}/${saved.repoName || '—'}, Modus: ${saved.sourceMode}, Taeglich: ${saved.dailyCheckEnabled ? `${saved.dailyCheckTime}${saved.autoInstallEnabled ? ' + Auto-Install' : ' (nur pruefen)'}` : 'Aus'}).`,
    });

    return NextResponse.json({ settings: saved });
  } catch (err) {
    console.error('PUT /api/admin/updates error:', err);
    return NextResponse.json(
      { error: 'Einstellungen konnten nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
