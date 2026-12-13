import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import { authenticateJmapRequest, buildJmapCorsHeaders } from '@/lib/jmap';
import { getCollections } from '@/lib/db';
import { getNodeAccess } from '@/lib/access';
import { getFileDiskPath, readMailBlobBuffer } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildJmapCorsHeaders(req) });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ blobId: string }> }
) {
  const cors = buildJmapCorsHeaders(req);
  try {
    const user = await authenticateJmapRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401, headers: cors });
    }

    const { blobId } = await context.params;
    const { searchParams } = new URL(req.url);
    const requestedName = searchParams.get('name');
    const requestedType = searchParams.get('type');

    const { mailBlobs } = await getCollections();
    const blobRec = await mailBlobs.findOne({ _id: blobId, ownerId: user._id });

    if (blobRec) {
      const buf = await readMailBlobBuffer(blobRec.storageKey);
      const fileName = requestedName || blobRec.name || 'anhang.bin';
      const mimeType = requestedType || blobRec.mimeType || 'application/octet-stream';
      const safeHeaderName = encodeURIComponent(fileName);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          ...cors,
          'Content-Type': mimeType,
          'Content-Disposition': `inline; filename*=UTF-8''${safeHeaderName}`,
        },
      });
    }

    // Fallback: Cloud-Datei-Node
    const { node, permission } = await getNodeAccess(user._id, user.role, blobId);
    if (node && permission && node.type === 'file' && node.storageKey) {
      const buf = await fs.readFile(getFileDiskPath(node.storageKey));
      const fileName = requestedName || node.name;
      const mimeType = requestedType || node.mimeType || 'application/octet-stream';
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          ...cors,
          'Content-Type': mimeType,
          'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        },
      });
    }

    return NextResponse.json({ error: 'Blob nicht gefunden' }, { status: 404, headers: cors });
  } catch (err) {
    console.error('GET /api/jmap/download error:', err);
    return NextResponse.json({ error: 'Download fehlgeschlagen' }, { status: 500, headers: cors });
  }
}
