import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import fsp from 'fs/promises';
import { getCurrentUser } from '@/lib/auth';
import { recordActivity } from '@/lib/activity';
import { getBackupDiskPath, isValidBackupFilename } from '@/lib/backup';
import { nodeStreamToWeb } from '@/lib/access';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json({ error: 'Nur Administratoren duerfen Backups herunterladen.' }, { status: 403 });
    }

    const { filename } = await context.params;
    const decoded = decodeURIComponent(filename);
    if (!isValidBackupFilename(decoded)) {
      return NextResponse.json({ error: 'Ungueltiger Dateiname.' }, { status: 400 });
    }

    const diskPath = getBackupDiskPath(decoded);
    const stat = await fsp.stat(diskPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ error: 'Backup-Datei nicht gefunden.' }, { status: 404 });
    }

    const stream = fs.createReadStream(diskPath);
    return new NextResponse(nodeStreamToWeb(stream), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(stat.size),
        'Content-Disposition': `attachment; filename="${decoded}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('GET /api/admin/backups/[filename] error:', err);
    return NextResponse.json({ error: 'Download fehlgeschlagen.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json({ error: 'Nur Administratoren duerfen Backups loeschen.' }, { status: 403 });
    }

    const { filename } = await context.params;
    const decoded = decodeURIComponent(filename);
    if (!isValidBackupFilename(decoded)) {
      return NextResponse.json({ error: 'Ungueltiger Dateiname.' }, { status: 400 });
    }

    const diskPath = getBackupDiskPath(decoded);
    const stat = await fsp.stat(diskPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ error: 'Backup-Datei nicht gefunden.' }, { status: 404 });
    }

    await fsp.unlink(diskPath);
    await recordActivity({
      action: 'backup_deleted',
      actor: user,
      details: `Backup-Archiv geloescht: ${decoded}.`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/admin/backups/[filename] error:', err);
    return NextResponse.json({ error: 'Backup konnte nicht geloescht werden.' }, { status: 500 });
  }
}
