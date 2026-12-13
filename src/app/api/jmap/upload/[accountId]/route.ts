import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { authenticateJmapRequest, buildJmapCorsHeaders } from '@/lib/jmap';
import { getCollections } from '@/lib/db';
import { saveMailBlobBuffer } from '@/lib/storage';

export const dynamic = 'force-dynamic';
const MAX_JMAP_BLOB_BYTES = 25 * 1024 * 1024;

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildJmapCorsHeaders(req) });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ accountId: string }> }
) {
  const cors = buildJmapCorsHeaders(req);
  try {
    const user = await authenticateJmapRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401, headers: cors });
    }

    const { accountId } = await context.params;
    const rawBuf = Buffer.from(await req.arrayBuffer());
    if (rawBuf.length === 0) {
      return NextResponse.json({ error: 'Leerer Upload' }, { status: 400, headers: cors });
    }
    if (rawBuf.length > MAX_JMAP_BLOB_BYTES) {
      return NextResponse.json({ error: 'Datei groesser als 25 MB' }, { status: 413, headers: cors });
    }

    const contentType = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
    const { searchParams } = new URL(req.url);
    const name = searchParams.get('name') || `upload.${contentType.split('/')[1] || 'bin'}`;

    const storageKey = await saveMailBlobBuffer(rawBuf);
    const blobId = `blob_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();

    const { mailBlobs } = await getCollections();
    await mailBlobs.insertOne({
      _id: blobId,
      ownerId: user._id,
      name,
      mimeType: contentType,
      size: rawBuf.length,
      storageKey,
      createdAt: now,
    });

    return NextResponse.json(
      {
        accountId: accountId || user._id,
        blobId,
        type: contentType,
        size: rawBuf.length,
      },
      { status: 201, headers: cors }
    );
  } catch (err) {
    console.error('POST /api/jmap/upload error:', err);
    return NextResponse.json({ error: 'JMAP-Blob-Upload fehlgeschlagen' }, { status: 500, headers: cors });
  }
}
