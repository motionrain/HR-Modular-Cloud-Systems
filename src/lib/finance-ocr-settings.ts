import { execFile } from 'child_process';
import { promisify } from 'util';
import { getDb } from '@/lib/db';
import { decryptMailSecret, encryptMailSecret } from '@/lib/mail-crypto';
import {
  FinanceOcrMode,
  FinanceOcrSettingsPublic,
  FinanceVisionProvider,
} from '@/types';

const execFileAsync = promisify(execFile);

export const FINANCE_OCR_SETTINGS_DOC_ID = 'finance_ocr_settings';

export interface StoredFinanceOcrDoc {
  _id: 'finance_ocr_settings';
  mode?: FinanceOcrMode;
  autoScanOnCapture?: boolean;
  visionProvider?: FinanceVisionProvider;
  visionModel?: string;
  visionBaseUrl?: string;
  apiKeyEncrypted?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface LocalOcrBinaryStatus {
  tesseractAvailable: boolean;
  tesseractVersion: string | null;
  pdftotextAvailable: boolean;
  pdftoppmAvailable: boolean;
}

export interface EffectiveFinanceOcrRuntimeConfig {
  mode: FinanceOcrMode;
  autoScanOnCapture: boolean;
  visionProvider: FinanceVisionProvider;
  visionModel: string;
  visionBaseUrl: string;
  apiKey: string | null;
  hasDbKey: boolean;
  hasEnvKey: boolean;
  maskedKey: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export function defaultModelForProvider(provider: FinanceVisionProvider): string {
  if (provider === 'gemini') return 'gemini-2.5-flash';
  if (provider === 'openai') return 'gpt-4o-mini';
  return '';
}

export function defaultBaseUrlForProvider(provider: FinanceVisionProvider): string {
  if (provider === 'gemini') return 'https://generativelanguage.googleapis.com/v1beta';
  if (provider === 'openai') return 'https://api.openai.com/v1';
  return '';
}

function maskSecretKey(raw: string | null): string | null {
  if (!raw || raw.length < 6) return raw ? '••••••' : null;
  return `${raw.slice(0, 4)}••••${raw.slice(-4)}`;
}

function getEnvKeyForProvider(provider: FinanceVisionProvider): string | null {
  if (provider === 'gemini') {
    const val = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
    return val || null;
  }
  if (provider === 'openai') {
    const val = (process.env.OPENAI_API_KEY || '').trim();
    return val || null;
  }
  return null;
}

const BINARY_PROBE_TTL_MS = 10 * 60 * 1000; // 10 Minuten Cache auf dem Server

declare global {
  // eslint-disable-next-line no-var
  var _hrOcrBinaryProbeCache: { data: LocalOcrBinaryStatus; ts: number } | undefined;
}

export async function probeLocalOcrBinaries(forceRefresh = false): Promise<LocalOcrBinaryStatus> {
  const now = Date.now();
  if (
    !forceRefresh &&
    global._hrOcrBinaryProbeCache &&
    now - global._hrOcrBinaryProbeCache.ts < BINARY_PROBE_TTL_MS
  ) {
    return global._hrOcrBinaryProbeCache.data;
  }

  const checkCmd = async (bin: string, args: string[]): Promise<{ ok: boolean; firstLine: string | null }> => {
    try {
      const res = await execFileAsync(bin, args, { timeout: 3500 });
      const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
      const firstLine = out.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || null;
      return { ok: true, firstLine };
    } catch {
      return { ok: false, firstLine: null };
    }
  };

  const [tess, pdfTxt, pdfPpm] = await Promise.all([
    checkCmd('tesseract', ['--version']),
    checkCmd('pdftotext', ['-v']),
    checkCmd('pdftoppm', ['-v']),
  ]);

  const status: LocalOcrBinaryStatus = {
    tesseractAvailable: tess.ok,
    tesseractVersion: tess.firstLine ? tess.firstLine.slice(0, 60) : null,
    pdftotextAvailable: pdfTxt.ok,
    pdftoppmAvailable: pdfPpm.ok,
  };

  global._hrOcrBinaryProbeCache = { data: status, ts: now };
  return status;
}

export async function getFinanceOcrRuntimeConfig(): Promise<EffectiveFinanceOcrRuntimeConfig> {
  let doc: StoredFinanceOcrDoc | null = null;
  try {
    const db = await getDb();
    const col = db.collection<StoredFinanceOcrDoc>('system_settings');
    doc = await col.findOne({ _id: FINANCE_OCR_SETTINGS_DOC_ID });
  } catch (err) {
    console.error('getFinanceOcrRuntimeConfig error:', err);
  }

  const mode: FinanceOcrMode =
    doc?.mode === 'local' || doc?.mode === 'vision' || doc?.mode === 'hybrid'
      ? doc.mode
      : 'hybrid';

  const autoScanOnCapture = doc?.autoScanOnCapture !== false;

  const visionProvider: FinanceVisionProvider =
    doc?.visionProvider === 'gemini' ||
    doc?.visionProvider === 'openai' ||
    doc?.visionProvider === 'none'
      ? doc.visionProvider
      : process.env.GEMINI_API_KEY
      ? 'gemini'
      : process.env.OPENAI_API_KEY
      ? 'openai'
      : 'none';

  const visionModel =
    (doc?.visionModel || '').trim() || defaultModelForProvider(visionProvider);
  const visionBaseUrl =
    (doc?.visionBaseUrl || '').trim() || defaultBaseUrlForProvider(visionProvider);

  let dbKey: string | null = null;
  if (doc?.apiKeyEncrypted) {
    try {
      dbKey = decryptMailSecret(doc.apiKeyEncrypted).trim() || null;
    } catch {
      dbKey = null;
    }
  }
  const envKey = getEnvKeyForProvider(visionProvider);
  const effectiveKey = dbKey || envKey;

  return {
    mode,
    autoScanOnCapture,
    visionProvider,
    visionModel,
    visionBaseUrl,
    apiKey: effectiveKey,
    hasDbKey: Boolean(dbKey),
    hasEnvKey: Boolean(envKey),
    maskedKey: maskSecretKey(effectiveKey),
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || null,
  };
}

export async function getFinanceOcrPublicSettings(
  forceRefreshBinaries = false
): Promise<FinanceOcrSettingsPublic> {
  const [runtime, binaries] = await Promise.all([
    getFinanceOcrRuntimeConfig(),
    probeLocalOcrBinaries(forceRefreshBinaries),
  ]);

  return {
    mode: runtime.mode,
    autoScanOnCapture: runtime.autoScanOnCapture,
    visionProvider: runtime.visionProvider,
    visionModel: runtime.visionModel,
    visionBaseUrl: runtime.visionBaseUrl,
    hasDbKey: runtime.hasDbKey,
    hasEnvKey: runtime.hasEnvKey,
    hasEffectiveKey: Boolean(runtime.apiKey) || isLocalOpenAiBaseUrl(runtime.visionBaseUrl),
    maskedKey: runtime.maskedKey,
    tesseractAvailable: binaries.tesseractAvailable,
    tesseractVersion: binaries.tesseractVersion,
    pdftotextAvailable: binaries.pdftotextAvailable,
    pdftoppmAvailable: binaries.pdftoppmAvailable,
    updatedAt: runtime.updatedAt,
    updatedBy: runtime.updatedBy,
  };
}

/** Lokale Ollama/vLLM Endpunkte benoetigen oft keinen API-Key */
export function isLocalOpenAiBaseUrl(url: string): boolean {
  const u = (url || '').trim().toLowerCase();
  return (
    u.startsWith('http://127.0.0.1') ||
    u.startsWith('http://localhost') ||
    u.startsWith('http://192.168.') ||
    u.startsWith('http://10.')
  );
}

export async function saveFinanceOcrSettings(
  input: {
    mode?: FinanceOcrMode;
    autoScanOnCapture?: boolean;
    visionProvider?: FinanceVisionProvider;
    visionModel?: string;
    visionBaseUrl?: string;
    apiKey?: string | null;
    clearApiKey?: boolean;
  },
  actorName: string
): Promise<FinanceOcrSettingsPublic> {
  const db = await getDb();
  const col = db.collection<StoredFinanceOcrDoc>('system_settings');
  const existing = await col.findOne({ _id: FINANCE_OCR_SETTINGS_DOC_ID });

  const nextProvider: FinanceVisionProvider =
    input.visionProvider ?? existing?.visionProvider ?? 'none';

  let nextEncrypted = existing?.apiKeyEncrypted ?? null;
  if (input.clearApiKey) {
    nextEncrypted = null;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim().length > 0) {
    nextEncrypted = encryptMailSecret(input.apiKey.trim());
  }

  const nextModel =
    typeof input.visionModel === 'string' && input.visionModel.trim()
      ? input.visionModel.trim().slice(0, 120)
      : existing?.visionProvider === nextProvider && existing?.visionModel
      ? existing.visionModel
      : defaultModelForProvider(nextProvider);

  const nextBaseUrl =
    typeof input.visionBaseUrl === 'string' && input.visionBaseUrl.trim()
      ? input.visionBaseUrl.trim().replace(/\/+$/, '').slice(0, 240)
      : existing?.visionProvider === nextProvider && existing?.visionBaseUrl
      ? existing.visionBaseUrl
      : defaultBaseUrlForProvider(nextProvider);

  const now = new Date().toISOString();

  await col.updateOne(
    { _id: FINANCE_OCR_SETTINGS_DOC_ID },
    {
      $set: {
        mode: input.mode ?? existing?.mode ?? 'hybrid',
        autoScanOnCapture:
          typeof input.autoScanOnCapture === 'boolean'
            ? input.autoScanOnCapture
            : existing?.autoScanOnCapture !== false,
        visionProvider: nextProvider,
        visionModel: nextModel,
        visionBaseUrl: nextBaseUrl,
        apiKeyEncrypted: nextEncrypted,
        updatedAt: now,
        updatedBy: actorName,
      },
    },
    { upsert: true }
  );

  return getFinanceOcrPublicSettings();
}
