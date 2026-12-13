import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { getCurrentUser } from '@/lib/auth';
import {
  createFolderZipWebStream,
  getNodeAccess,
  hasAtLeastPermission,
  nodeStreamToWeb,
} from '@/lib/access';
import { getFileDiskPath } from '@/lib/storage';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const inline = searchParams.get('inline') === '1';

    const { node, permission } = await getNodeAccess(user._id, user.role, id);
    if (!node || !permission) {
      return NextResponse.json({ error: 'Datei nicht gefunden oder kein Zugriff' }, { status: 404 });
    }

    // Bei reiner Lesefreigabe ('view') nur Inline-Vorschau erlauben, keinen Download
    if (!inline && !hasAtLeastPermission(permission, 'download')) {
      return NextResponse.json(
        { error: 'Diese Freigabe erlaubt nur die Vorschau (kein Download).' },
        { status: 403 }
      );
    }

    if (node.type === 'folder') {
      const zipStream = await createFolderZipWebStream(node);
      const safeZipName = encodeURIComponent(`${node.name}.zip`);
      return new NextResponse(zipStream, {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename*=UTF-8''${safeZipName}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (!node.storageKey) {
      return NextResponse.json({ error: 'Dateispeicher nicht gefunden' }, { status: 404 });
    }

    const diskPath = getFileDiskPath(node.storageKey);
    if (!fs.existsSync(diskPath)) {
      return NextResponse.json({ error: 'Datei fehlt auf dem Datentraeger' }, { status: 404 });
    }

    const stat = fs.statSync(diskPath);
    const fileStream = nodeStreamToWeb(fs.createReadStream(diskPath));
    const encodedName = encodeURIComponent(node.name);
    const disposition = inline ? 'inline' : 'attachment';

    return new NextResponse(fileStream, {
      headers: {
        'Content-Type': node.mimeType || 'application/octet-stream',
        'Content-Length': String(stat.size),
        'Content-Disposition': `${disposition}; filename*=UTF-8''${encodedName}`,
        'Cache-Control': 'no-store, must-revalidate',
      },
    });
  } catch (err) {
    console.error('GET /api/files/[id]/download error:', err);
    return NextResponse.json({ error: 'Download fehlgeschlagen' }, { status: 500 });
  }
}
