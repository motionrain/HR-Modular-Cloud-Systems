import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

interface LinkMeta {
  url: string;
  title: string;
  description: string;
  image: string | null;
  siteName: string;
}

const PREVIEW_CACHE = new Map<string, { expires: number; data: LinkMeta }>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h === '0.0.0.0') return true;
  return false;
}

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function pickMeta(html: string, keys: string[]): string {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const m1 = html.match(re1);
    if (m1?.[1]) return decodeHtml(m1[1]);
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i'
    );
    const m2 = html.match(re2);
    if (m2?.[1]) return decodeHtml(m2[1]);
  }
  return '';
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const rawUrl = (searchParams.get('url') || '').trim();
  if (!rawUrl) return NextResponse.json({ error: 'URL fehlt' }, { status: 400 });

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Ungueltige URL' }, { status: 400 });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return NextResponse.json({ error: 'Nur HTTP/HTTPS erlaubt' }, { status: 400 });
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return NextResponse.json({ error: 'Lokale Adressen sind gesperrt' }, { status: 403 });
  }

  const cached = PREVIEW_CACHE.get(parsed.href);
  if (cached && cached.expires > Date.now()) {
    return NextResponse.json({ preview: cached.data });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(parsed.href, {
      signal: controller.signal,
      headers: { 'User-Agent': 'HR-Modular-Cloud-LinkPreview/1.0' },
      redirect: 'follow',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('text/html')) {
      return NextResponse.json({ preview: null });
    }

    const html = (await res.text()).slice(0, 130_000);
    const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
    const title = pickMeta(html, ['og:title', 'twitter:title']) || decodeHtml(titleTag) || parsed.hostname;
    const description = pickMeta(html, ['og:description', 'twitter:description', 'description']).slice(0, 220);
    const siteName = pickMeta(html, ['og:site_name']) || parsed.hostname.replace(/^www\./, '');
    let image = pickMeta(html, ['og:image', 'twitter:image']) || null;
    if (image && !/^https?:\/\//i.test(image)) {
      try {
        image = new URL(image, parsed.origin).href;
      } catch {
        image = null;
      }
    }

    const data: LinkMeta = { url: parsed.href, title, description, image, siteName };
    if (PREVIEW_CACHE.size > 200) PREVIEW_CACHE.clear();
    PREVIEW_CACHE.set(parsed.href, { expires: Date.now() + CACHE_TTL_MS, data });
    return NextResponse.json({ preview: data });
  } catch {
    return NextResponse.json({ preview: null });
  } finally {
    clearTimeout(timeout);
  }
}
