import fs from 'fs/promises';
import path from 'path';
import { getCollections } from '@/lib/db';
import { PluginManifest } from '@/types';

const PLUGINS_DIR = path.resolve(process.cwd(), 'plugins');
const WORDCRAFT_PUBLIC_DIR = path.resolve(process.cwd(), 'public', 'wordcraft');
const GRIDCRAFT_PUBLIC_DIR = path.resolve(process.cwd(), 'public', 'gridcraft');
const DECKCRAFT_PUBLIC_DIR = path.resolve(process.cwd(), 'public', 'deckcraft');
const MAILCRAFT_PUBLIC_DIR = path.resolve(process.cwd(), 'public', 'mailcraft');

export interface ResolvedPlugin extends PluginManifest {
  serviceUrl: string | null;
  manifestPath: string;
}

export interface PluginHealthResult {
  online: boolean;
  statusCode?: number;
  latencyMs: number;
  serviceUrl: string | null;
  details?: string;
}

export const WORDCRAFT_EXTENSIONS = new Set([
  'docx', 'doc', 'odt', 'rtf', 'md', 'txt', 'html', 'htm', 'tex',
]);

export const GRIDCRAFT_EXTENSIONS = new Set([
  'xlsx', 'xlsm', 'xls', 'xlsb', 'ods', 'csv', 'tsv', 'slk', 'scjson',
]);

export const DECKCRAFT_EXTENSIONS = new Set([
  'pptx', 'deckcraft',
]);

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isWordCraftFile(filename: string): boolean {
  return WORDCRAFT_EXTENSIONS.has(getFileExtension(filename));
}

export function isGridCraftFile(filename: string): boolean {
  return GRIDCRAFT_EXTENSIONS.has(getFileExtension(filename));
}

export function isDeckCraftFile(filename: string): boolean {
  return DECKCRAFT_EXTENSIONS.has(getFileExtension(filename));
}

async function inspectStaticWasmBundle(dirPath: string): Promise<{
  installed: boolean;
  hasIndex: boolean;
  wasmFile: string | null;
  wasmSizeBytes: number;
  files: string[];
}> {
  try {
    const entries = await fs.readdir(dirPath);
    const hasIndex = entries.includes('index.html');
    const wasmFile = entries.find((f) => f.endsWith('.wasm')) || null;
    let wasmSizeBytes = 0;
    if (wasmFile) {
      const stat = await fs.stat(path.join(dirPath, wasmFile));
      wasmSizeBytes = stat.size;
    }
    return {
      installed: hasIndex && Boolean(wasmFile),
      hasIndex,
      wasmFile,
      wasmSizeBytes,
      files: entries.filter((f) => f !== 'README.txt'),
    };
  } catch {
    return {
      installed: false,
      hasIndex: false,
      wasmFile: null,
      wasmSizeBytes: 0,
      files: [],
    };
  }
}

export async function inspectWordCraftBundle() {
  return inspectStaticWasmBundle(WORDCRAFT_PUBLIC_DIR);
}

export async function inspectGridCraftBundle() {
  return inspectStaticWasmBundle(GRIDCRAFT_PUBLIC_DIR);
}

export async function inspectDeckCraftBundle() {
  return inspectStaticWasmBundle(DECKCRAFT_PUBLIC_DIR);
}

export async function inspectMailCraftBundle() {
  return inspectStaticWasmBundle(MAILCRAFT_PUBLIC_DIR);
}

const CRAFT_PRELOAD_EXT_RE = /\.(html|wasm|js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|otf|json|bin|data)$/i;

async function walkCraftAssetUrls(
  baseDir: string,
  relDir: string,
  urlPrefix: string,
  depth: number,
  out: Array<{ url: string; size: number }>
): Promise<void> {
  if (depth > 3) return;
  let entries: Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }> = [];
  try {
    entries = await fs.readdir(path.join(baseDir, relDir), { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'README.txt') continue;
    const childRel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await walkCraftAssetUrls(baseDir, childRel, urlPrefix, depth + 1, out);
    } else if (entry.isFile() && CRAFT_PRELOAD_EXT_RE.test(entry.name) && !entry.name.endsWith('.map')) {
      try {
        const st = await fs.stat(path.join(baseDir, childRel));
        const encoded = childRel
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        out.push({
          url: `${urlPrefix}/${encoded}`,
          size: st.size,
        });
      } catch {
        // ueberspringen
      }
    }
  }
}

export async function listCraftAssetUrls(app: 'wordcraft' | 'gridcraft' | 'deckcraft'): Promise<{
  app: 'wordcraft' | 'gridcraft' | 'deckcraft';
  prefix: string;
  installed: boolean;
  urls: string[];
  totalBytes: number;
}> {
  const dirMap = {
    wordcraft: { dir: WORDCRAFT_PUBLIC_DIR, prefix: '/wordcraft' },
    gridcraft: { dir: GRIDCRAFT_PUBLIC_DIR, prefix: '/gridcraft' },
    deckcraft: { dir: DECKCRAFT_PUBLIC_DIR, prefix: '/deckcraft' },
  };
  const cfg = dirMap[app];
  const bundle = await inspectStaticWasmBundle(cfg.dir);
  if (!bundle.installed) {
    return { app, prefix: `${cfg.prefix}/`, installed: false, urls: [], totalBytes: 0 };
  }
  const items: Array<{ url: string; size: number }> = [];
  await walkCraftAssetUrls(cfg.dir, '', cfg.prefix, 0, items);
  items.sort((a, b) => a.url.localeCompare(b.url));
  const totalBytes = items.reduce((sum, it) => sum + it.size, 0);
  return {
    app,
    prefix: `${cfg.prefix}/`,
    installed: items.length > 0,
    urls: items.map((it) => it.url),
    totalBytes,
  };
}


export function resolvePluginServiceUrl(manifest: PluginManifest): string | null {
  if (manifest.serviceUrlEnv && process.env[manifest.serviceUrlEnv]) {
    return process.env[manifest.serviceUrlEnv]!.replace(/\/+$/, '');
  }
  if (manifest.defaultServiceUrl) {
    return manifest.defaultServiceUrl.replace(/\/+$/, '');
  }
  return null;
}

export async function discoverPlugins(): Promise<ResolvedPlugin[]> {
  const plugins: ResolvedPlugin[] = [];
  let entries: Array<{ name: string; isDirectory: () => boolean }> = [];

  try {
    entries = await fs.readdir(PLUGINS_DIR, { withFileTypes: true });
  } catch {
    return [];
  }

  const { pluginStates } = await getCollections();
  const states = await pluginStates.find({}).toArray();
  const stateMap = new Map(states.map((s) => [s._id, s.enabled]));

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === 'collabora-office') continue;

    const manifestPath = path.join(PLUGINS_DIR, entry.name, 'manifest.json');
    try {
      const raw = await fs.readFile(manifestPath, 'utf-8');
      const parsed = JSON.parse(raw) as PluginManifest;
      if (!parsed.id || !parsed.name) continue;

      const enabled = stateMap.has(parsed.id) ? Boolean(stateMap.get(parsed.id)) : Boolean(parsed.enabled);
      plugins.push({
        ...parsed,
        enabled,
        serviceUrl: resolvePluginServiceUrl(parsed),
        manifestPath: `plugins/${entry.name}/manifest.json`,
      });
    } catch {
      // Ungueltiges manifest.json ueberspringen
    }
  }

  plugins.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return plugins;
}

export async function getPluginById(id: string): Promise<ResolvedPlugin | null> {
  const list = await discoverPlugins();
  return list.find((p) => p.id === id) || null;
}

export async function checkPluginHealth(plugin: ResolvedPlugin): Promise<PluginHealthResult> {
  const craftApps: Record<string, { fn: () => ReturnType<typeof inspectStaticWasmBundle>; url: string; folder: string }> = {
    'wordcraft-web': { fn: inspectWordCraftBundle, url: '/wordcraft/index.html', folder: 'public/wordcraft/' },
    'gridcraft-web': { fn: inspectGridCraftBundle, url: '/gridcraft/index.html', folder: 'public/gridcraft/' },
    'deckcraft-web': { fn: inspectDeckCraftBundle, url: '/deckcraft/index.html', folder: 'public/deckcraft/' },
    'mailcraft-web': { fn: inspectMailCraftBundle, url: '/mailcraft/index.html', folder: 'public/mailcraft/' },
  };

  if (craftApps[plugin.id]) {
    const cfg = craftApps[plugin.id];
    const bundle = await cfg.fn();
    if (bundle.installed) {
      const mb = (bundle.wasmSizeBytes / (1024 * 1024)).toFixed(1);
      return {
        online: true,
        statusCode: 200,
        latencyMs: 1,
        serviceUrl: cfg.url,
        details: `WASM-Bundle bereit (${bundle.wasmFile}, ${mb} MB)`,
      };
    }
    return {
      online: false,
      latencyMs: 0,
      serviceUrl: cfg.url,
      details: `Fehlt in ${cfg.folder} – starte install-craft-suite.bat / .sh`,
    };
  }

  if (plugin.runtime === 'nextjs') {
    return {
      online: true,
      statusCode: 200,
      latencyMs: 1,
      serviceUrl: null,
      details: 'Integriertes Next.js-Modul (aktiv im Kernprozess)',
    };
  }

  if (!plugin.serviceUrl) {
    return {
      online: false,
      latencyMs: 0,
      serviceUrl: null,
      details: 'Keine Service-URL konfiguriert',
    };
  }

  const endpoint = plugin.healthEndpoint || '/health';
  const targetUrl = `${plugin.serviceUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    const latencyMs = Date.now() - start;
    let details = `HTTP ${res.status}`;
    try {
      const text = await res.text();
      if (text.trim().startsWith('{')) {
        const json = JSON.parse(text);
        if (json.service || json.status) {
          details = `${json.service || plugin.name}: ${json.status || 'ok'}`;
        }
      }
    } catch {
      // ignorieren
    }

    return {
      online: res.ok,
      statusCode: res.status,
      latencyMs,
      serviceUrl: plugin.serviceUrl,
      details,
    };
  } catch (err) {
    return {
      online: false,
      latencyMs: Date.now() - start,
      serviceUrl: plugin.serviceUrl,
      details:
        err instanceof Error && err.name === 'AbortError'
          ? 'Zeitueberschreitung (Service nicht gestartet)'
          : 'Dienst nicht erreichbar (offline)',
    };
  } finally {
    clearTimeout(timeout);
  }
}
