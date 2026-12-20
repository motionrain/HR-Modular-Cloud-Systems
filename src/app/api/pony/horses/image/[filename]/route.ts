import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getAvatarDiskPath } from '@/lib/storage';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    if (!filename.startsWith('horse-')) {
      return NextResponse.json({ error: 'Ungueltiger Bildpfad' }, { status: 400 });
    }
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return NextResponse.json({ error: 'Ungueltiger Dateityp' }, { status: 400 });
    }

    const diskPath = getAvatarDiskPath(filename);
    const data = await fs.readFile(diskPath);

    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Pferdebild nicht gefunden' }, { status: 404 });
  }
}
