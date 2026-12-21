'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  FinanceOcrMode,
  FinanceOcrSettingsPublic,
  FinanceVisionProvider,
} from '@/types';

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const MODE_CARDS: Array<{
  id: FinanceOcrMode;
  title: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'hybrid',
    title: 'Hybrid (Empfohlen)',
    badge: 'Optimal',
    desc: 'Digitale PDFs sofort lokal via pdftotext; Fotos & Bons über KI-Vision (falls aktiv) mit automatischem lokalem Tesseract-Fallback.',
  },
  {
    id: 'local',
    title: 'Nur Lokal (100 % Offline)',
    badge: '0 € / Offline',
    desc: 'Kein Beleg verlässt jemals deinen NUC. Nutzt ausschließlich pdftotext & Tesseract OCR auf deinem Linux-Server.',
  },
  {
    id: 'vision',
    title: 'KI-Vision bevorzugt',
    badge: 'Max. Genauigkeit',
    desc: 'Liest selbst schiefe Handyfotos, blasse Thermobons und mehrspaltige Rechnungen direkt über deinen eigenen API-Key aus.',
  },
];

const PROVIDER_DEFAULTS: Record<
  FinanceVisionProvider,
  { label: string; model: string; baseUrl: string; hint: string }
> = {
  none: {
    label: 'Kein externer KI-Dienst (nur lokal)',
    model: '',
    baseUrl: '',
    hint: 'Es werden keine Belege an externe APIs gesendet.',
  },
  gemini: {
    label: 'Google Gemini (Flash Vision — sehr günstig / Free-Tier)',
    model: 'gemini-2.5-flash',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    hint: 'Verarbeitet sowohl Fotos (JPG/PNG) als auch PDF-Rechnungen direkt in einem Schritt.',
  },
  openai: {
    label: 'OpenAI-kompatibel (OpenAI / OpenRouter / lokales Ollama)',
    model: 'gpt-4o-mini',
    baseUrl: 'https://api.openai.com/v1',
    hint: 'Funktioniert mit OpenAI, OpenRouter oder auch einem lokalen Ollama Vision-Server (z. B. http://127.0.0.1:11434/v1).',
  },
};

export function FinanceOcrSettingsPanel({ onToast }: Props) {
  const [settings, setSettings] = useState<FinanceOcrSettingsPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const [mode, setMode] = useState<FinanceOcrMode>('hybrid');
  const [autoScan, setAutoScan] = useState(true);
  const [provider, setProvider] = useState<FinanceVisionProvider>('none');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const loadSettings = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    try {
      const res = await fetch(
        forceRefresh ? '/api/admin/finance-ocr?refresh=1' : '/api/admin/finance-ocr',
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Beleg-OCR Einstellungen konnten nicht geladen werden.');
        return;
      }
      const s: FinanceOcrSettingsPublic = json.settings;
      setSettings(s);
      setMode(s.mode);
      setAutoScan(s.autoScanOnCapture);
      setProvider(s.visionProvider);
      setModel(s.visionModel || '');
      setBaseUrl(s.visionBaseUrl || '');
      setApiKeyInput('');
    } catch {
      onToast('err', 'Verbindungsfehler beim Laden der OCR-Einstellungen.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleProviderChange = (next: FinanceVisionProvider) => {
    setProvider(next);
    const def = PROVIDER_DEFAULTS[next];
    setModel(def.model);
    setBaseUrl(def.baseUrl);
    setTestFeedback(null);
  };

  const handleSave = async (clearApiKey = false) => {
    setSaving(true);
    setTestFeedback(null);
    try {
      const res = await fetch('/api/admin/finance-ocr', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          autoScanOnCapture: autoScan,
          visionProvider: provider,
          visionModel: model.trim(),
          visionBaseUrl: baseUrl.trim(),
          apiKey: apiKeyInput.trim() ? apiKeyInput.trim() : undefined,
          clearApiKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Speichern fehlgeschlagen.');
        return;
      }
      setSettings(json.settings);
      setApiKeyInput('');
      onToast(
        'ok',
        clearApiKey
          ? 'Gespeicherter Vision API-Key wurde entfernt.'
          : 'Beleg-OCR Einstellungen erfolgreich gespeichert!'
      );
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestVision = async () => {
    setTesting(true);
    setTestFeedback(null);
    try {
      // Falls neuer Key getippt wurde, zuerst speichern
      if (apiKeyInput.trim()) {
        await handleSave(false);
      }
      const res = await fetch('/api/admin/finance-ocr', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testConnection: true }),
      });
      const json = await res.json();
      if (json.testResult) {
        setTestFeedback(json.testResult);
      } else {
        setTestFeedback({ ok: false, message: json.error || 'Verbindungstest fehlgeschlagen.' });
      }
    } catch {
      setTestFeedback({ ok: false, message: 'Netzwerkfehler beim Verbindungstest.' });
    } finally {
      setTesting(false);
    }
  };

  const aptCommand = 'sudo apt update && sudo apt install -y tesseract-ocr tesseract-ocr-deu poppler-utils';

  const copyAptCommand = () => {
    navigator.clipboard?.writeText(aptCommand).catch(() => {});
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 2500);
  };

  if (loading && !settings) {
    return (
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#B8B8B8] dark:border-[#4A4A4A] p-10 text-center text-xs flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[#1473e6]" />
        <span>Prüfe lokale OCR-Tools &amp; Einstellungen...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Kopfzeile */}
      <div className="rounded-2xl bg-[#E6ECF5] dark:bg-[#1E2532] border-2 border-[#1473e6]/50 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#1473e6] to-[#7c3aed] text-white flex items-center justify-center shrink-0 shadow">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#141414] dark:text-white">
              Finanzen Beleg-OCR &amp; Automatische Buchungserkennung
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#A4B0C2]">
              Liest Kassenbons &amp; Rechnungen automatisch aus und lernt Lieferanten-Kategorien aus deinen bisherigen Buchungen.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSettings(true)}
            className="p-2 rounded-xl border border-[#A8A8A8] dark:border-[#4B5568] bg-white dark:bg-[#252D3D] hover:border-[#1473e6]"
            title="Server-Status neu prüfen"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-sm transition"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Speichert...' : 'Speichern'}</span>
          </button>
        </div>
      </div>

      {/* Live-Status der lokalen Linux-Tools auf dem NUC */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
            <Cpu className="h-4 w-4 text-emerald-500" />
            Lokaler Server-Status (100 % offline auf deinem NUC)
          </h3>
          <span className="text-[11px] font-semibold opacity-75">
            Lieferanten-Lernautomatik: immer aktiv
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div
            className={`rounded-xl border p-3 flex items-start gap-2.5 ${
              settings?.tesseractAvailable
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : 'bg-amber-500/10 border-amber-500/40'
            }`}
          >
            {settings?.tesseractAvailable ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-extrabold">Tesseract OCR</div>
              <div className="text-[11px] opacity-80 truncate">
                {settings?.tesseractAvailable
                  ? settings.tesseractVersion || 'Installiert & bereit'
                  : 'Noch nicht installiert'}
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl border p-3 flex items-start gap-2.5 ${
              settings?.pdftotextAvailable
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : 'bg-amber-500/10 border-amber-500/40'
            }`}
          >
            {settings?.pdftotextAvailable ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-extrabold">PDF-Text (pdftotext)</div>
              <div className="text-[11px] opacity-80">
                {settings?.pdftotextAvailable
                  ? 'Digitale PDF-Rechnungen sofort lesbar'
                  : 'poppler-utils fehlt'}
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl border p-3 flex items-start gap-2.5 ${
              settings?.pdftoppmAvailable
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : 'bg-amber-500/10 border-amber-500/40'
            }`}
          >
            {settings?.pdftoppmAvailable ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-extrabold">PDF-Raster (pdftoppm)</div>
              <div className="text-[11px] opacity-80">
                {settings?.pdftoppmAvailable
                  ? 'Gescannte PDFs werden erkannt'
                  : 'poppler-utils fehlt'}
              </div>
            </div>
          </div>
        </div>

        {(!settings?.tesseractAvailable || !settings?.pdftotextAvailable) && (
          <div className="rounded-xl bg-[#1E222A] text-[#E5E7EB] border border-[#3A4150] p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5 text-amber-300">
                <Terminal className="h-3.5 w-3.5" />
                Einmalige Installation auf dem Linux-NUC (10 Sekunden):
              </span>
              <button
                type="button"
                onClick={copyAptCommand}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold"
              >
                {copiedCmd ? <Check className="h-3 w-3 text-emerald-400" /> : null}
                <span>{copiedCmd ? 'Kopiert!' : 'Kopieren'}</span>
              </button>
            </div>
            <code className="block font-mono text-[11px] text-sky-300 break-all">
              {aptCommand}
            </code>
          </div>
        )}
      </div>

      {/* Betriebsmodus & Auto-Scan */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#333] dark:text-[#D5DCE6]">
          Erkennungs-Modus wählen
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {MODE_CARDS.map((card) => {
            const active = mode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setMode(card.id)}
                className={`rounded-xl border-2 p-3 text-left transition flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'bg-[#1473e6]/15 border-[#1473e6] shadow-sm'
                    : 'bg-white dark:bg-[#20242C] border-[#C4C4C4] dark:border-[#3D4452] hover:border-[#1473e6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#141414] dark:text-white">
                    {card.title}
                  </span>
                  <span
                    className={`text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                      active
                        ? 'bg-[#1473e6] text-white'
                        : 'bg-black/10 dark:bg-white/10 text-[#555] dark:text-[#B5BDCB]'
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>
                <p className="text-[11px] text-[#555] dark:text-[#A3ACB9] leading-snug">
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2.5 pt-1 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={autoScan}
            onChange={(e) => setAutoScan(e.target.checked)}
            className="h-4 w-4 accent-[#1473e6]"
          />
          <span>
            Belege direkt nach dem Fotografieren / Auswählen automatisch auslesen (spart 1 Klick)
          </span>
        </label>
      </div>

      {/* Optionale Vision-KI Konfiguration */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
            <Zap className="h-4 w-4 text-violet-500" />
            Optionale Vision-KI (für schiefe Bons &amp; höchste Genauigkeit)
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> AES-256-GCM verschlüsselt gespeichert
          </span>
        </div>

        <div>
          <label className="block font-bold mb-1">Vision-Anbieter</label>
          <select
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as FinanceVisionProvider)}
            className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#1B1F27] px-3 py-2 text-xs font-bold"
          >
            {(Object.keys(PROVIDER_DEFAULTS) as FinanceVisionProvider[]).map((pid) => (
              <option key={pid} value={pid}>
                {PROVIDER_DEFAULTS[pid].label}
              </option>
            ))}
          </select>
          <p className="text-[11px] opacity-75 mt-1">{PROVIDER_DEFAULTS[provider].hint}</p>
        </div>

        {provider !== 'none' && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">
                  API-Key{' '}
                  {settings?.hasEffectiveKey ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      (Aktiv: {settings.maskedKey || 'gespeichert'}
                      {settings.hasEnvKey && !settings.hasDbKey ? ' via .env' : ''})
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-300 font-semibold">
                      (noch nicht hinterlegt)
                    </span>
                  )}
                </label>
                <div className="relative flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={
                        settings?.hasDbKey
                          ? 'Neuen API-Key eingeben zum Überschreiben...'
                          : provider === 'gemini'
                          ? 'AIza...'
                          : 'sk-... (bei lokalem Ollama leer lassen)'
                      }
                      className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#1B1F27] pl-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100"
                      aria-label="Key anzeigen"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {settings?.hasDbKey && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(true)}
                      className="p-2 rounded-xl border border-rose-500/50 text-rose-500 hover:bg-rose-600 hover:text-white transition"
                      title="Gespeicherten API-Key löschen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Modell-Name</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={PROVIDER_DEFAULTS[provider].model}
                  className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#1B1F27] px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">API Base-URL (optional für Ollama / OpenRouter)</label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={PROVIDER_DEFAULTS[provider].baseUrl}
                className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#1B1F27] px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={testing || saving}
                onClick={() => void handleTestVision()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm transition"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                <span>{testing ? 'Teste Verbindung...' : 'Vision-Verbindung testen'}</span>
              </button>

              {testFeedback && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                    testFeedback.ok
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {testFeedback.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{testFeedback.message}</span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
