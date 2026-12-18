import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getPluginById, listCraftAssetUrls } from '@/lib/plugins';

export const dynamic = 'force-dynamic';

interface CachedManifest {
  expiresAt: number;
  apps: Array<{
    app: 'wordcraft' | 'gridcraft' | 'deckcraft';
    prefix: string;
    urls: string[];
    totalBytes: number;
  }>;
  urls: string[];
  appPrefixes: string[];
  totalBytes: number;
}

declare global {
  // eslint-disable-next-line no-var
  var _hrCraftPreloadManifestCache: CachedManifest | undefined;
}

async function buildCraftManifest(): Promise<CachedManifest> {
  const now = Date.now();
  if (global._hrCraftPreloadManifestCache && global._hrCraftPreloadManifestCache.expiresAt > now) {
    return global._hrCraftPreloadManifestCache;
  }

  const [wcPlugin, gcPlugin, dcPlugin, wcAssets, gcAssets, dcAssets] = await Promise.all([
    getPluginById('wordcraft-web'),
    getPluginById('gridcraft-web'),
    getPluginById('deckcraft-web'),
    listCraftAssetUrls('wordcraft'),
    listCraftAssetUrls('gridcraft'),
    listCraftAssetUrls('deckcraft'),
  ]);

  const candidates = [
    { enabled: wcPlugin ? wcPlugin.enabled : true, data: wcAssets },
    { enabled: gcPlugin ? gcPlugin.enabled : true, data: gcAssets },
    { enabled: dcPlugin ? dcPlugin.enabled : true, data: dcAssets },
  ];

  const apps: CachedManifest['apps'] = [];
  const urls: string[] = [];
  const appPrefixes: string[] = [];
  let totalBytes = 0;

  for (const item of candidates) {
    if (!item.enabled || !item.data.installed || item.data.urls.length === 0) continue;
    apps.push({
      app: item.data.app,
      prefix: item.data.prefix,
      urls: item.data.urls,
      totalBytes: item.data.totalBytes,
    });
    urls.push(...item.data.urls);
    appPrefixes.push(item.data.prefix);
    totalBytes += item.data.totalBytes;
  }

  const manifest: CachedManifest = {
    expiresAt: now + 60_000,
    apps,
    urls,
    appPrefixes,
    totalBytes,
  };
  global._hrCraftPreloadManifestCache = manifest;
  return manifest;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const canUseOffice = user.role === 'admin' || Boolean(user.permissions?.canUseOffice);
    if (!canUseOffice) {
      return NextResponse.json(
        { enabled: false, apps: [], urls: [], appPrefixes: [], totalBytes: 0 },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const manifest = await buildCraftManifest();
    return NextResponse.json(
      {
        enabled: true,
        apps: manifest.apps,
        urls: manifest.urls,
        appPrefixes: manifest.appPrefixes,
        totalBytes: manifest.totalBytes,
      },
      { headers: { 'Cache-Control': 'private, max-age=60' } }
    );
  } catch (err) {
    console.error('GET /api/craft/preload-manifest error:', err);
    return NextResponse.json(
      { error: 'Preload-Manifest konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}
