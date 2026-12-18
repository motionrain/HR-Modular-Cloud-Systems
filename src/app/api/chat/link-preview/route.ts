import { NextRequest, NextResponse } from 'next/server';
import dns from 'dns/promises';
import net from 'net';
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
const MAX_REDIRECTS = 3;

function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (clean === '::1' || clean === '::' || clean === '0.0.0.0') return true;
  if (clean.startsWith('::ffff:')) {
    return isPrivateIpAddress(clean.slice(7));
  }
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / Reserved
    return false;
  }
  if (net.isIPv6(clean)) {
    if (
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe8') ||
      clean.startsWith('fe9') ||
      clean.startsWith('fea') ||
      clean.startsWith('feb') ||
      clean.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) {
    return true;
  }
  if (net.isIP(h)) return isPrivateIpAddress(h);
  return false;
}

async function isUrlSafeToFetch(target: URL): Promise<boolean> {
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return false;
  if (isPrivateOrBlockedHost(target.hostname)) return false;

  if (!net.isIP(target.hostname.replace(/^\[|\]$/g, ''))) {
    try {
      const records = await dns.lookup(target.hostname, { all: true });
      if (!records || records.length === 0) return false;
      for (const rec of records) {
        if (isPrivateIpAddress(rec.address)) return false;
      }
    } catch {
      return false;
    }
  }
  return true;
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

  let currentUrl: URL;
  try {
    currentUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Ungueltige URL' }, { status: 400 });
  }

  if (!(await isUrlSafeToFetch(currentUrl))) {
    return NextResponse.json({ error: 'Lokale oder nicht erlaubte Adressen sind gesperrt' }, { status: 403 });
  }

  const cached = PREVIEW_CACHE.get(currentUrl.href);
  if (cached && cached.expires > Date.now()) {
    return NextResponse.json({ preview: cached.data });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const attempt = await fetch(currentUrl.href, {
        signal: controller.signal,
        headers: { 'User-Agent': 'HR-Modular-Cloud-LinkPreview/1.0' },
        redirect: 'manual',
      });

      if (attempt.status >= 300 && attempt.status < 400) {
        const loc = attempt.headers.get('location');
        if (!loc || hop === MAX_REDIRECTS) {
          return NextResponse.json({ preview: null });
        }
        const nextUrl = new URL(loc, currentUrl.href);
        if (!(await isUrlSafeToFetch(nextUrl))) {
          return NextResponse.json({ error: 'Weiterleitung auf lokale Adresse blockiert' }, { status: 403 });
        }
        currentUrl = nextUrl;
        continue;
      }

      res = attempt;
      break;
    }

    if (!res) return NextResponse.json({ preview: null });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('text/html')) {
      return NextResponse.json({ preview: null });
    }

    const html = (await res.text()).slice(0, 130_000);
    const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
    const title = pickMeta(html, ['og:title', 'twitter:title']) || decodeHtml(titleTag) || currentUrl.hostname;
    const description = pickMeta(html, ['og:description', 'twitter:description', 'description']).slice(0, 220);
    const siteName = pickMeta(html, ['og:site_name']) || currentUrl.hostname.replace(/^www\./, '');
    let image = pickMeta(html, ['og:image', 'twitter:image']) || null;
    if (image && !/^https?:\/\//i.test(image)) {
      try {
        image = new URL(image, currentUrl.origin).href;
      } catch {
        image = null;
      }
    }

    const data: LinkMeta = { url: currentUrl.href, title, description, image, siteName };
    if (PREVIEW_CACHE.size > 200) PREVIEW_CACHE.clear();
    PREVIEW_CACHE.set(currentUrl.href, { expires: Date.now() + CACHE_TTL_MS, data });
    return NextResponse.json({ preview: data });
  } catch {
    return NextResponse.json({ preview: null });
  } finally {
    clearTimeout(timeout);
  }
}
