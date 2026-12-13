import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getCurrentUser } from '@/lib/auth';

const PUBLIC_FONTS_DIR = path.resolve(process.cwd(), 'public', 'fonts');
const STORAGE_FONTS_DIR = path.resolve(
  process.cwd(),
  process.env.STORAGE_DIR || './storage',
  'fonts'
);

const FONT_MIME: Record<string, string> = {
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ttc': 'font/collection',
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { filename } = await context.params;
  const safeName = path.basename(filename);
  const ext = path.extname(safeName).toLowerCase();
  const contentType = FONT_MIME[ext];
  if (!contentType) {
    return NextResponse.json({ error: 'Ungueltiger Dateityp' }, { status: 400 });
  }

  for (const dir of [STORAGE_FONTS_DIR, PUBLIC_FONTS_DIR]) {
    try {
      const data = await fs.readFile(path.join(dir, safeName));
      return new NextResponse(new Uint8Array(data), {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=604800',
        },
      });
    } catch {
      // naechsten Ordner pruefen
    }
  }

  return NextResponse.json({ error: 'Schriftart nicht gefunden' }, { status: 404 });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { filename } = await context.params;
  const safeName = path.basename(filename);
  try {
    await fs.unlink(path.join(STORAGE_FONTS_DIR, safeName));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Nur hochgeladene Cloud-Schriften koennen hier geloescht werden.' },
      { status: 404 }
    );
  }
}
