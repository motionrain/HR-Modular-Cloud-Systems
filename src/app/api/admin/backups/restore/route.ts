import { NextRequest, NextResponse } from 'next/server';
import fsp from 'fs/promises';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import {
  getBackupDiskPath,
  isValidBackupFilename,
  restoreCloudBackupFromBuffer,
} from '@/lib/backup';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Backups wiederherstellen.' },
        { status: 403 }
      );
    }

    const contentType = req.headers.get('content-type') || '';
    let zipBuffer: Buffer;
    let sourceLabel = 'Hochgeladene ZIP-Datei';
    let restoreStorage = true;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      const rsField = form.get('restoreStorage');
      if (rsField === 'false') restoreStorage = false;

      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Bitte eine Backup-ZIP-Datei auswaehlen.' }, { status: 400 });
      }
      if (!file.name.toLowerCase().endsWith('.zip')) {
        return NextResponse.json({ error: 'Nur .zip Backup-Archive sind erlaubt.' }, { status: 400 });
      }
      sourceLabel = file.name;
      zipBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await req.json().catch(() => null);
      const filename = typeof body?.filename === 'string' ? body.filename : '';
      if (typeof body?.restoreStorage === 'boolean') {
        restoreStorage = body.restoreStorage;
      }
      if (!isValidBackupFilename(filename)) {
        return NextResponse.json({ error: 'Ungueltiger Backup-Dateiname.' }, { status: 400 });
      }
      const diskPath = getBackupDiskPath(filename);
      zipBuffer = await fsp.readFile(diskPath);
      sourceLabel = filename;
    }

    const actorName = user.profile.displayName || user.username;
    const result = await restoreCloudBackupFromBuffer({
      zipBuffer,
      actorName,
      restoreStorage,
    });

    await recordActivity({
      action: 'backup_restored',
      actor: user,
      details: `Backup "${sourceLabel}" wiederhergestellt (${result.restoredCollections} Collections, ${result.restoredDocuments} Dokumente, ${result.restoredFiles} Dateien). Vorab-Sicherung: ${result.safetyBackupFilename}.`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error('POST /api/admin/backups/restore error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Wiederherstellung fehlgeschlagen.' },
      { status: 400 }
    );
  }
}
