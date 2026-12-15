import { getDb } from '@/lib/db';
import { decryptMailSecret, encryptMailSecret } from '@/lib/mail-crypto';
import {
  GifContentFilterLevel,
  GifProviderId,
  GifProviderPublicConfig,
  GifSettingsPublicResponse,
} from '@/types';

export const GIF_SETTINGS_DOC_ID = 'gif_providers';

export interface StoredGifProviderEntry {
  enabled: boolean;
  apiKeyEncrypted?: string | null;
  customBaseUrl?: string | null;
}

export interface GifProviderSettingsDoc {
  _id: 'gif_providers';
  defaultProvider: 'auto' | GifProviderId;
  contentFilter: GifContentFilterLevel;
  includeCloudAndBuiltin: boolean;
  providers: Partial<Record<GifProviderId, StoredGifProviderEntry>>;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface ChatGifItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  source: GifProviderId | 'cloud' | 'builtin';
}

export interface ProviderCatalogMeta {
  id: GifProviderId;
  name: string;
  description: string;
  docsUrl: string;
  keyPortalUrl: string;
  envVarName: string;
  defaultBaseUrl: string;
  supportsCustomBaseUrl?: boolean;
  recommended?: boolean;
  deprecatedNote?: string;
}

export const GIF_PROVIDER_CATALOG: ProviderCatalogMeta[] = [
  {
    id: 'klipy',
    name: 'KLIPY',
    description:
      'Direkter, dauerhaft kostenloser Tenor-Nachfolger (wie bei Discord) mit deutscher Suche, Trending-GIFs & Jugendschutzfilter.',
    docsUrl: 'https://docs.klipy.com/v2/search',
    keyPortalUrl: 'https://partner.klipy.com/',
    envVarName: 'KLIPY_API_KEY',
    defaultBaseUrl: 'https://api.klipy.com',
    recommended: true,
  },
  {
    id: 'giphy',
    name: 'GIPHY',
    description:
      'Weltweit groesste GIF-Bibliothek mit kostenlosem API-Key, deutscher Suche und strengem Kinder-Filter (Rating G).',
    docsUrl: 'https://developers.giphy.com/docs/api/',
    keyPortalUrl: 'https://developers.giphy.com/dashboard/',
    envVarName: 'GIPHY_API_KEY',
    defaultBaseUrl: 'https://api.giphy.com',
    recommended: true,
  },
  {
    id: 'humorapi',
    name: 'HumorAPI',
    description:
      'Reaktions-GIF-Suche nach Stichwoertern als zusaetzliche Quelle fuer lustige Chat-Antworten.',
    docsUrl: 'https://humorapi.com/gif-search-api/',
    keyPortalUrl: 'https://humorapi.com/',
    envVarName: 'HUMOR_API_KEY',
    defaultBaseUrl: 'https://api.humorapi.com',
  },
  {
    id: 'tenor',
    name: 'Tenor / Kompatibler Endpunkt',
    description:
      'Optional fuer eigene Tenor-v2-kompatible Proxys oder benutzerdefinierte GIF-Server (Basis-URL frei anpassbar).',
    docsUrl: 'https://developers.google.com/tenor/guides/endpoints',
    keyPortalUrl: 'https://partner.klipy.com/',
    envVarName: 'TENOR_API_KEY',
    defaultBaseUrl: 'https://tenor.googleapis.com/v2',
    supportsCustomBaseUrl: true,
    deprecatedNote:
      'Hinweis: Die offizielle Google Tenor API wurde am 30.06.2026 abgeschaltet — fuer neue Keys bitte KLIPY oder GIPHY nutzen.',
  },
];

export const GIF_PROVIDER_IDS: GifProviderId[] = ['klipy', 'giphy', 'humorapi', 'tenor'];

function getEnvKeyForProvider(id: GifProviderId): string {
  const meta = GIF_PROVIDER_CATALOG.find((p) => p.id === id);
  if (!meta) return '';
  return (process.env[meta.envVarName] || '').trim();
}

function maskSecretKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 3)}••••••${trimmed.slice(-4)}`;
}

function safeDecryptKey(encrypted?: string | null): string {
  if (!encrypted) return '';
  try {
    return decryptMailSecret(encrypted).trim();
  } catch {
    return '';
  }
}

export async function getGifSettingsDoc(): Promise<GifProviderSettingsDoc> {
  const db = await getDb();
  const col = db.collection<GifProviderSettingsDoc>('system_settings');
  const existing = await col.findOne({ _id: GIF_SETTINGS_DOC_ID });
  if (existing) {
    return {
      _id: GIF_SETTINGS_DOC_ID,
      defaultProvider: existing.defaultProvider || 'auto',
      contentFilter: existing.contentFilter || 'strict',
      includeCloudAndBuiltin: existing.includeCloudAndBuiltin !== false,
      providers: existing.providers || {},
      updatedAt: existing.updatedAt || new Date().toISOString(),
      updatedBy: existing.updatedBy || null,
    };
  }
  return {
    _id: GIF_SETTINGS_DOC_ID,
    defaultProvider: 'auto',
    contentFilter: 'strict',
    includeCloudAndBuiltin: true,
    providers: {},
    updatedAt: '',
    updatedBy: null,
  };
}

export async function getPublicGifSettings(): Promise<GifSettingsPublicResponse> {
  const doc = await getGifSettingsDoc();

  const providers: GifProviderPublicConfig[] = GIF_PROVIDER_CATALOG.map((meta) => {
    const stored = doc.providers?.[meta.id];
    const dbKey = safeDecryptKey(stored?.apiKeyEncrypted);
    const envKey = getEnvKeyForProvider(meta.id);
    const effectiveKey = dbKey || envKey;
    const enabled = stored ? Boolean(stored.enabled) : Boolean(envKey);

    return {
      id: meta.id,
      name: meta.name,
      description: meta.description,
      docsUrl: meta.docsUrl,
      keyPortalUrl: meta.keyPortalUrl,
      envVarName: meta.envVarName,
      enabled,
      hasDbKey: Boolean(dbKey),
      hasEnvKey: Boolean(envKey),
      hasEffectiveKey: Boolean(effectiveKey),
      maskedKey: effectiveKey ? maskSecretKey(effectiveKey) : null,
      customBaseUrl: (stored?.customBaseUrl || '').trim() || meta.defaultBaseUrl,
      supportsCustomBaseUrl: meta.supportsCustomBaseUrl,
      recommended: meta.recommended,
      deprecatedNote: meta.deprecatedNote,
    };
  });

  return {
    defaultProvider: doc.defaultProvider,
    contentFilter: doc.contentFilter,
    includeCloudAndBuiltin: doc.includeCloudAndBuiltin,
    providers,
    updatedAt: doc.updatedAt || null,
    updatedBy: doc.updatedBy || null,
  };
}

export interface SaveGifSettingsInput {
  defaultProvider?: 'auto' | GifProviderId;
  contentFilter?: GifContentFilterLevel;
  includeCloudAndBuiltin?: boolean;
  providers?: Partial<
    Record<
      GifProviderId,
      {
        enabled?: boolean;
        apiKey?: string;
        clearApiKey?: boolean;
        customBaseUrl?: string;
      }
    >
  >;
}

export async function saveGifSettings(
  input: SaveGifSettingsInput,
  actorUsername: string
): Promise<GifSettingsPublicResponse> {
  const current = await getGifSettingsDoc();
  const nextProviders: Partial<Record<GifProviderId, StoredGifProviderEntry>> = {
    ...(current.providers || {}),
  };

  if (input.providers) {
    for (const id of GIF_PROVIDER_IDS) {
      const patch = input.providers[id];
      if (!patch) continue;
      const prev = nextProviders[id];
      let apiKeyEncrypted = prev?.apiKeyEncrypted ?? null;

      if (patch.clearApiKey) {
        apiKeyEncrypted = null;
      } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim().length > 0) {
        apiKeyEncrypted = encryptMailSecret(patch.apiKey.trim());
      }

      const rawBase =
        typeof patch.customBaseUrl === 'string'
          ? patch.customBaseUrl.trim().replace(/\/+$/, '')
          : prev?.customBaseUrl ?? null;

      const safeBase =
        rawBase && /^https?:\/\//i.test(rawBase) ? rawBase : null;

      const hasKeyNow = Boolean(apiKeyEncrypted) || Boolean(getEnvKeyForProvider(id));
      const enabled =
        typeof patch.enabled === 'boolean'
          ? patch.enabled
          : prev
          ? prev.enabled
          : hasKeyNow;

      nextProviders[id] = {
        enabled,
        apiKeyEncrypted,
        customBaseUrl: safeBase,
      };
    }
  }

  const nextDoc: GifProviderSettingsDoc = {
    _id: GIF_SETTINGS_DOC_ID,
    defaultProvider: input.defaultProvider ?? current.defaultProvider,
    contentFilter: input.contentFilter ?? current.contentFilter,
    includeCloudAndBuiltin:
      typeof input.includeCloudAndBuiltin === 'boolean'
        ? input.includeCloudAndBuiltin
        : current.includeCloudAndBuiltin,
    providers: nextProviders,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUsername,
  };

  const db = await getDb();
  const col = db.collection<GifProviderSettingsDoc>('system_settings');
  await col.updateOne({ _id: GIF_SETTINGS_DOC_ID }, { $set: nextDoc }, { upsert: true });

  return getPublicGifSettings();
}

export interface ResolvedGifProvider {
  id: GifProviderId;
  name: string;
  apiKey: string;
  baseUrl: string;
}

export async function resolveActiveGifProviders(): Promise<{
  doc: GifProviderSettingsDoc;
  activeProviders: ResolvedGifProvider[];
}> {
  const doc = await getGifSettingsDoc();
  const activeProviders: ResolvedGifProvider[] = [];

  for (const meta of GIF_PROVIDER_CATALOG) {
    const stored = doc.providers?.[meta.id];
    const dbKey = safeDecryptKey(stored?.apiKeyEncrypted);
    const envKey = getEnvKeyForProvider(meta.id);
    const apiKey = dbKey || envKey;
    const enabled = stored ? Boolean(stored.enabled) : Boolean(envKey);
    if (!enabled || !apiKey) continue;

    activeProviders.push({
      id: meta.id,
      name: meta.name,
      apiKey,
      baseUrl: (stored?.customBaseUrl || '').trim() || meta.defaultBaseUrl,
    });
  }

  // Bevorzugten Hauptanbieter an Position 0 sortieren
  if (doc.defaultProvider !== 'auto') {
    activeProviders.sort((a, b) => {
      if (a.id === doc.defaultProvider) return -1;
      if (b.id === doc.defaultProvider) return 1;
      return 0;
    });
  }

  return { doc, activeProviders };
}

function mapKlipyOrTenorFilter(level: GifContentFilterLevel): string {
  if (level === 'strict') return 'high';
  if (level === 'medium') return 'medium';
  return 'off';
}

function mapGiphyRating(level: GifContentFilterLevel): string {
  if (level === 'strict') return 'g';
  if (level === 'medium') return 'pg';
  return 'pg-13';
}

function parseTenorLikeResults(
  json: unknown,
  source: GifProviderId
): ChatGifItem[] {
  const results = Array.isArray((json as { results?: unknown[] })?.results)
    ? ((json as { results: Record<string, unknown>[] }).results)
    : [];
  const items: ChatGifItem[] = [];
  for (const r of results) {
    const mf = (r.media_formats || {}) as Record<string, { url?: string } | undefined>;
    const fullUrl = mf.gif?.url || mf.mediumgif?.url || mf.tinygif?.url;
    const prevUrl = mf.tinygif?.url || mf.mediumgif?.url || fullUrl;
    if (fullUrl) {
      items.push({
        id: `${source}_${String(r.id || items.length)}`,
        title: String(r.content_description || r.title || 'GIF'),
        url: fullUrl,
        previewUrl: prevUrl || fullUrl,
        source,
      });
    }
  }
  return items;
}

function parseKlipyV1Results(json: unknown): ChatGifItem[] {
  const outerData = (json as { data?: { data?: Record<string, unknown>[] } })?.data;
  const rows = Array.isArray(outerData?.data) ? outerData.data : [];
  const items: ChatGifItem[] = [];
  for (const r of rows) {
    const files = (r.file || r.files || {}) as Record<
      string,
      { gif?: { url?: string }; webp?: { url?: string } } | undefined
    >;
    const fullUrl =
      files.hd?.gif?.url ||
      files.md?.gif?.url ||
      files.sm?.gif?.url ||
      files.xs?.gif?.url ||
      files.md?.webp?.url;
    const prevUrl =
      files.sm?.gif?.url ||
      files.xs?.gif?.url ||
      files.sm?.webp?.url ||
      fullUrl;
    if (fullUrl) {
      items.push({
        id: `klipy_${String(r.id || r.slug || items.length)}`,
        title: String(r.title || 'GIF'),
        url: fullUrl,
        previewUrl: prevUrl || fullUrl,
        source: 'klipy',
      });
    }
  }
  return items;
}

export async function fetchGifsFromProvider(options: {
  provider: ResolvedGifProvider;
  query: string;
  contentFilter: GifContentFilterLevel;
  limit?: number;
  customerId?: string;
}): Promise<{ items: ChatGifItem[]; error?: string }> {
  const { provider, contentFilter } = options;
  const q = options.query.trim();
  const limit = Math.min(30, Math.max(6, options.limit ?? 24));
  const base = provider.baseUrl.replace(/\/+$/, '');

  try {
    if (provider.id === 'klipy') {
      const cf = mapKlipyOrTenorFilter(contentFilter);
      const v2Endpoint = q
        ? `${base}/v2/search?key=${encodeURIComponent(provider.apiKey)}&q=${encodeURIComponent(q)}&country=DE&locale=de_DE&contentfilter=${cf}&media_filter=gif,tinygif,mediumgif&limit=${limit}`
        : `${base}/v2/featured?key=${encodeURIComponent(provider.apiKey)}&country=DE&locale=de_DE&contentfilter=${cf}&media_filter=gif,tinygif,mediumgif&limit=${limit}`;

      const resV2 = await fetch(v2Endpoint, { signal: AbortSignal.timeout(6000) });
      if (resV2.ok) {
        const json = await resV2.json();
        const items = parseTenorLikeResults(json, 'klipy');
        if (items.length > 0 || q) {
          return { items };
        }
      }

      // Fallback auf KLIPY v1 Endpunkt (fuer aeltere/v1 App-Keys)
      const cid = encodeURIComponent(options.customerId || 'hr_modular_cloud');
      const v1Endpoint = q
        ? `${base}/api/v1/${encodeURIComponent(provider.apiKey)}/gifs/search?page=1&per_page=${limit}&q=${encodeURIComponent(q)}&customer_id=${cid}&locale=de&content_filter=${cf}`
        : `${base}/api/v1/${encodeURIComponent(provider.apiKey)}/gifs/trending?page=1&per_page=${limit}&customer_id=${cid}&locale=de&content_filter=${cf}`;

      const resV1 = await fetch(v1Endpoint, { signal: AbortSignal.timeout(6000) });
      if (!resV1.ok) {
        return {
          items: [],
          error: `KLIPY HTTP ${resV2.status} / v1 HTTP ${resV1.status} (API-Key pruefen)`,
        };
      }
      const jsonV1 = await resV1.json();
      return { items: parseKlipyV1Results(jsonV1) };
    }

    if (provider.id === 'giphy') {
      const rating = mapGiphyRating(contentFilter);
      const endpoint = q
        ? `${base}/v1/gifs/search?api_key=${encodeURIComponent(provider.apiKey)}&q=${encodeURIComponent(q)}&limit=${limit}&rating=${rating}&lang=de`
        : `${base}/v1/gifs/trending?api_key=${encodeURIComponent(provider.apiKey)}&limit=${limit}&rating=${rating}`;

      const res = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) {
        return { items: [], error: `GIPHY HTTP ${res.status} (API-Key oder Limit pruefen)` };
      }
      const json = await res.json();
      const rows = Array.isArray(json.data) ? (json.data as Record<string, unknown>[]) : [];
      const items: ChatGifItem[] = [];
      for (const r of rows) {
        const imgs = (r.images || {}) as Record<string, { url?: string } | undefined>;
        const fullUrl = imgs.downsized?.url || imgs.fixed_height?.url || imgs.original?.url;
        const prevUrl =
          imgs.fixed_width_small?.url || imgs.fixed_width?.url || imgs.downsized?.url || fullUrl;
        if (fullUrl) {
          items.push({
            id: `giphy_${String(r.id || items.length)}`,
            title: String(r.title || 'GIF'),
            url: fullUrl,
            previewUrl: prevUrl || fullUrl,
            source: 'giphy',
          });
        }
      }
      return { items };
    }

    if (provider.id === 'humorapi') {
      const searchWord = q || 'happy';
      const num = Math.min(10, limit);
      const endpoint = `${base}/gif/search?query=${encodeURIComponent(searchWord)}&number=${num}&api-key=${encodeURIComponent(provider.apiKey)}`;
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) {
        return { items: [], error: `HumorAPI HTTP ${res.status} (API-Key oder Tageskontingent pruefen)` };
      }
      const json = await res.json();
      const imgs = Array.isArray(json.images) ? (json.images as Array<{ url?: string }>) : [];
      const items: ChatGifItem[] = imgs
        .filter((im) => typeof im.url === 'string' && /^https?:\/\//i.test(im.url))
        .map((im, idx) => ({
          id: `humorapi_${idx}_${searchWord}`,
          title: `${searchWord} GIF`,
          url: im.url as string,
          previewUrl: im.url as string,
          source: 'humorapi',
        }));
      return { items };
    }

    if (provider.id === 'tenor') {
      const cf = mapKlipyOrTenorFilter(contentFilter);
      const endpoint = q
        ? `${base}/search?q=${encodeURIComponent(q)}&key=${encodeURIComponent(provider.apiKey)}&limit=${limit}&locale=de_DE&contentfilter=${cf}&media_filter=gif,tinygif`
        : `${base}/featured?key=${encodeURIComponent(provider.apiKey)}&limit=${limit}&locale=de_DE&contentfilter=${cf}&media_filter=gif,tinygif`;

      const res = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) {
        return {
          items: [],
          error: `Tenor-Endpunkt HTTP ${res.status} (Hinweis: Offizielle Tenor API wurde am 30.06.2026 eingestellt)`,
        };
      }
      const json = await res.json();
      return { items: parseTenorLikeResults(json, 'tenor') };
    }

    return { items: [], error: 'Unbekannter Anbieter' };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : 'Verbindungsfehler zum GIF-Anbieter',
    };
  }
}

export async function testGifProviderConnection(options: {
  providerId: GifProviderId;
  overrideApiKey?: string;
  overrideBaseUrl?: string;
  contentFilter?: GifContentFilterLevel;
}): Promise<{
  ok: boolean;
  count: number;
  latencyMs: number;
  sampleUrls: string[];
  message: string;
}> {
  const meta = GIF_PROVIDER_CATALOG.find((p) => p.id === options.providerId);
  if (!meta) {
    return { ok: false, count: 0, latencyMs: 0, sampleUrls: [], message: 'Unbekannter Anbieter.' };
  }

  const doc = await getGifSettingsDoc();
  const stored = doc.providers?.[options.providerId];
  const effectiveKey =
    (options.overrideApiKey || '').trim() ||
    safeDecryptKey(stored?.apiKeyEncrypted) ||
    getEnvKeyForProvider(options.providerId);

  if (!effectiveKey) {
    return {
      ok: false,
      count: 0,
      latencyMs: 0,
      sampleUrls: [],
      message: `Kein API-Key fuer ${meta.name} eingegeben oder gespeichert.`,
    };
  }

  const rawBase = (options.overrideBaseUrl || '').trim().replace(/\/+$/, '');
  const baseUrl =
    (rawBase && /^https?:\/\//i.test(rawBase) ? rawBase : '') ||
    (stored?.customBaseUrl || '').trim() ||
    meta.defaultBaseUrl;

  const t0 = Date.now();
  const res = await fetchGifsFromProvider({
    provider: { id: meta.id, name: meta.name, apiKey: effectiveKey, baseUrl },
    query: 'pony',
    contentFilter: options.contentFilter || doc.contentFilter || 'strict',
    limit: 6,
  });
  const latencyMs = Date.now() - t0;

  if (res.error) {
    return {
      ok: false,
      count: 0,
      latencyMs,
      sampleUrls: [],
      message: res.error,
    };
  }

  if (res.items.length === 0) {
    return {
      ok: false,
      count: 0,
      latencyMs,
      sampleUrls: [],
      message: `${meta.name} antwortete ohne Treffer (Key oder Basis-URL pruefen).`,
    };
  }

  return {
    ok: true,
    count: res.items.length,
    latencyMs,
    sampleUrls: res.items.slice(0, 3).map((i) => i.previewUrl),
    message: `${meta.name} erfolgreich verbunden (${res.items.length} Test-GIFs in ${latencyMs} ms).`,
  };
}
