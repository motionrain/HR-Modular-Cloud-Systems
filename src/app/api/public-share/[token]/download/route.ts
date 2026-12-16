import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { cookies } from 'next/headers';
import { getCollections } from '@/lib/db';
import { createFolderZipWebStream, nodeStreamToWeb } from '@/lib/access';
import { getFileDiskPath } from '@/lib/storage';
import { isAdminVaultNode } from '@/lib/admin-vault';

function getUnlockCookieName(token: string) {
  return `hr_pub_${token.slice(0, 12)}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const { searchParams } = new URL(req.url);
    const childId = searchParams.get('nodeId');
    const inline = searchParams.get('inline') === '1';

    const { shares, nodes } = await getCollections();
    const share = await shares.findOne({ token, type: 'public' });
    if (!share) {
      return NextResponse.json({ error: 'Link ungueltig' }, { status: 404 });
    }
    if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: 'Link abgelaufen' }, { status: 410 });
    }

    if (share.passwordHash) {
      const cookieStore = await cookies();
      if (cookieStore.get(getUnlockCookieName(token))?.value !== '1') {
        return NextResponse.json({ error: 'Passwort erforderlich' }, { status: 401 });
      }
    }

    if (!inline && share.permission === 'view') {
      return NextResponse.json({ error: 'Dieser Link erlaubt nur die Ansicht.' }, { status: 403 });
    }

    const rootNode = await nodes.findOne({ _id: share.nodeId });
    if (!rootNode || isAdminVaultNode(rootNode)) {
      return NextResponse.json({ error: 'Datei nicht mehr vorhanden' }, { status: 404 });
    }

    let targetNode = rootNode;
    if (childId && childId !== rootNode._id) {
      const child = await nodes.findOne({ _id: childId, ancestors: rootNode._id });
      if (!child) {
        return NextResponse.json({ error: 'Unterdatei nicht im geteilten Ordner' }, { status: 403 });
      }
      targetNode = child;
    }

    if (targetNode.type === 'folder') {
      const zipStream = await createFolderZipWebStream(targetNode);
      const safeZipName = encodeURIComponent(`${targetNode.name}.zip`);
      return new NextResponse(zipStream, {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename*=UTF-8''${safeZipName}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (!targetNode.storageKey) {
      return NextResponse.json({ error: 'Datei fehlt' }, { status: 404 });
    }

    const diskPath = getFileDiskPath(targetNode.storageKey);
    if (!fs.existsSync(diskPath)) {
      return NextResponse.json({ error: 'Datei fehlt auf dem Datentraeger' }, { status: 404 });
    }

    const stat = fs.statSync(diskPath);
    const stream = nodeStreamToWeb(fs.createReadStream(diskPath));
    const encodedName = encodeURIComponent(targetNode.name);

    return new NextResponse(stream, {
      headers: {
        'Content-Type': targetNode.mimeType || 'application/octet-stream',
        'Content-Length': String(stat.size),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodedName}`,
      },
    });
  } catch (err) {
    console.error('GET /api/public-share/[token]/download error:', err);
    return NextResponse.json({ error: 'Download fehlgeschlagen' }, { status: 500 });
  }
}
