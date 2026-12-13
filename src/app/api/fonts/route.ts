import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getCurrentUser } from '@/lib/auth';
import { sanitizeFileName } from '@/lib/access';

const PUBLIC_FONTS_DIR = path.resolve(process.cwd(), 'public', 'fonts');
const STORAGE_FONTS_DIR = path.resolve(
  process.cwd(),
  process.env.STORAGE_DIR || './storage',
  'fonts'
);
const FONT_EXT_RE = /\.(ttf|otf|ttc)$/i;
const MAX_FONT_BYTES = 32 * 1024 * 1024; // 32 MB pro Schriftdatei

interface FontEntry {
  name: string;
  size: number;
  source: 'public' | 'cloud';
  url: string;
}

async function scanFontDir(dir: string, source: 'public' | 'cloud'): Promise<FontEntry[]> {
  try {
    const names = await fs.readdir(dir);
    const out: FontEntry[] = [];
    for (const name of names) {
      if (!FONT_EXT_RE.test(name)) continue;
      try {
        const stat = await fs.stat(path.join(dir, name));
        if (!stat.isFile()) continue;
        out.push({
          name,
          size: stat.size,
          source,
          url: `/api/fonts/${encodeURIComponent(name)}`,
        });
      } catch {
        // ueberspringen
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const [pubFonts, cloudFonts] = await Promise.all([
    scanFontDir(PUBLIC_FONTS_DIR, 'public'),
    scanFontDir(STORAGE_FONTS_DIR, 'cloud'),
  ]);

  const byName = new Map<string, FontEntry>();
  for (const f of pubFonts) byName.set(f.name.toLowerCase(), f);
  for (const f of cloudFonts) byName.set(f.name.toLowerCase(), f);

  const fonts = Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return NextResponse.json({ fonts });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const formData = await req.formData();
    const rawFiles = formData.getAll('fonts');
    const files = rawFiles.filter((f): f is File => f instanceof File && f.size > 0);

    if (files.length === 0) {
      return NextResponse.json({ error: 'Keine Schriftart-Dateien (.ttf/.otf/.ttc) uebermittelt.' }, { status: 400 });
    }

    await fs.mkdir(STORAGE_FONTS_DIR, { recursive: true });
    const uploaded: FontEntry[] = [];

    for (const file of files) {
      const cleanName = sanitizeFileName(file.name);
      if (!FONT_EXT_RE.test(cleanName)) {
        return NextResponse.json(
          { error: `„${file.name}“ ist keine unterstuetzte Schriftart (.ttf, .otf oder .ttc).` },
          { status: 400 }
        );
      }
      if (file.size > MAX_FONT_BYTES) {
        return NextResponse.json(
          { error: `„${file.name}“ ist groesser als 32 MB.` },
          { status: 413 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(path.join(STORAGE_FONTS_DIR, cleanName), buf);
      uploaded.push({
        name: cleanName,
        size: buf.length,
        source: 'cloud',
        url: `/api/fonts/${encodeURIComponent(cleanName)}`,
      });
    }

    return NextResponse.json({ uploaded }, { status: 201 });
  } catch (err) {
    console.error('POST /api/fonts error:', err);
    return NextResponse.json({ error: 'Schriftarten konnten nicht gespeichert werden.' }, { status: 500 });
  }
}
