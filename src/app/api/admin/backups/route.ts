import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import {
  createCloudBackup,
  getDatabaseOverviewStats,
  listCloudBackups,
} from '@/lib/backup';

export const dynamic = 'force-dynamic';

const createBackupSchema = z.object({
  includeStorage: z.boolean().optional().default(true),
  note: z.string().max(240).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren haben Zugriff auf das Backup-Center.' },
        { status: 403 }
      );
    }

    const [listing, dbStats] = await Promise.all([
      listCloudBackups(),
      getDatabaseOverviewStats(),
    ]);

    return NextResponse.json(
      {
        ...listing,
        dbStats,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/admin/backups error:', err);
    return NextResponse.json(
      { error: 'Backup-Uebersicht konnte nicht geladen werden.' },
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
        { error: 'Nur Administratoren duerfen Backups erstellen.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = createBackupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Backup-Parameter' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const backup = await createCloudBackup({
      createdBy: actorName,
      reason: 'manual',
      includeStorage: parsed.data.includeStorage,
      note: parsed.data.note,
    });

    await recordActivity({
      action: 'backup_created',
      actor: user,
      details: `${parsed.data.includeStorage ? 'Vollbackup (DB + Dateien)' : 'Datenbank-Backup'} erstellt: ${backup.filename} (${backup.manifest?.totalDocuments ?? 0} Dokumente).`,
    });

    return NextResponse.json({ backup }, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/backups error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Backup konnte nicht erstellt werden.' },
      { status: 500 }
    );
  }
}
