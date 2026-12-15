'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  GifContentFilterLevel,
  GifProviderId,
  GifSettingsPublicResponse,
} from '@/types';

interface ProviderDraft {
  enabled: boolean;
  apiKeyInput: string;
  clearApiKey: boolean;
  customBaseUrl: string;
  showKey: boolean;
}

interface TestResult {
  ok: boolean;
  count: number;
  latencyMs: number;
  sampleUrls: string[];
  message: string;
}

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function GifSettingsPanel({ onToast }: Props) {
  const [data, setData] = useState<GifSettingsPublicResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [defaultProvider, setDefaultProvider] = useState<'auto' | GifProviderId>('auto');
  const [contentFilter, setContentFilter] = useState<GifContentFilterLevel>('strict');
  const [includeCloudAndBuiltin, setIncludeCloudAndBuiltin] = useState(true);
  const [drafts, setDrafts] = useState<Record<GifProviderId, ProviderDraft>>({
    klipy: { enabled: false, apiKeyInput: '', clearApiKey: false, customBaseUrl: '', showKey: false },
    giphy: { enabled: false, apiKeyInput: '', clearApiKey: false, customBaseUrl: '', showKey: false },
    humorapi: { enabled: false, apiKeyInput: '', clearApiKey: false, customBaseUrl: '', showKey: false },
    tenor: { enabled: false, apiKeyInput: '', clearApiKey: false, customBaseUrl: '', showKey: false },
  });

  const [testingId, setTestingId] = useState<GifProviderId | null>(null);
  const [testResults, setTestResults] = useState<Partial<Record<GifProviderId, TestResult>>>({});

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/gif-settings', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'GIF-Einstellungen konnten nicht geladen werden.');
        return;
      }
      const typed = json as GifSettingsPublicResponse;
      setData(typed);
      setDefaultProvider(typed.defaultProvider);
      setContentFilter(typed.contentFilter);
      setIncludeCloudAndBuiltin(typed.includeCloudAndBuiltin);

      setDrafts((prev) => {
        const next = { ...prev };
        for (const p of typed.providers) {
          next[p.id] = {
            enabled: p.enabled,
            apiKeyInput: '',
            clearApiKey: false,
            customBaseUrl: p.customBaseUrl,
            showKey: false,
          };
        }
        return next;
      });
    } catch {
      onToast('err', 'Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateDraft = (id: GifProviderId, patch: Partial<ProviderDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const providersPayload: Record<
        string,
        { enabled: boolean; apiKey?: string; clearApiKey?: boolean; customBaseUrl?: string }
      > = {};

      for (const id of ['klipy', 'giphy', 'humorapi', 'tenor'] as GifProviderId[]) {
        const d = drafts[id];
        const newKey = d.apiKeyInput.trim();
        providersPayload[id] = {
          enabled: newKey ? true : d.enabled,
          ...(newKey ? { apiKey: newKey } : {}),
          ...(d.clearApiKey ? { clearApiKey: true } : {}),
          ...(d.customBaseUrl.trim() ? { customBaseUrl: d.customBaseUrl.trim() } : {}),
        };
      }

      const res = await fetch('/api/admin/gif-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultProvider,
          contentFilter,
          includeCloudAndBuiltin,
          providers: providersPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Speichern fehlgeschlagen.');
        return;
      }

      const typed = json as GifSettingsPublicResponse;
      setData(typed);
      setDefaultProvider(typed.defaultProvider);
      setContentFilter(typed.contentFilter);
      setIncludeCloudAndBuiltin(typed.includeCloudAndBuiltin);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const p of typed.providers) {
          next[p.id] = {
            ...next[p.id],
            enabled: p.enabled,
            apiKeyInput: '',
            clearApiKey: false,
            customBaseUrl: p.customBaseUrl,
            showKey: false,
          };
        }
        return next;
      });
      onToast('ok', 'GIF-API-Keys & Einstellungen verschluesselt gespeichert — sofort im Chat aktiv!');
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async (id: GifProviderId) => {
    setTestingId(id);
    try {
      const d = drafts[id];
      const res = await fetch('/api/admin/gif-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: id,
          apiKey: d.apiKeyInput.trim() || undefined,
          customBaseUrl: d.customBaseUrl.trim() || undefined,
          contentFilter,
        }),
      });
      const json = (await res.json()) as TestResult;
      setTestResults((prev) => ({ ...prev, [id]: json }));
      if (json.ok) {
        onToast('ok', json.message);
      } else {
        onToast('err', json.message || 'Verbindungstest fehlgeschlagen.');
      }
    } catch {
      onToast('err', 'Verbindungstest fehlgeschlagen.');
    } finally {
      setTestingId(null);
    }
  };

  const activeCount = (data?.providers || []).filter((p) => p.enabled && p.hasEffectiveKey).length;

  return (
    <div className="space-y-4">
      {/* Kopf-Karte */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-extrabold">
                GIF-Anbieter &amp; API-Keys fuer den Team-Chat
              </h2>
              <span
                className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                  activeCount > 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {activeCount > 0
                  ? `${activeCount} externe API${activeCount > 1 ? 's' : ''} aktiv`
                  : 'Aktuell nur lokale Stall- & Cloud-GIFs'}
              </span>
            </div>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
              Hinterlege hier bequem API-Keys fuer KLIPY, GIPHY oder HumorAPI — AES-256 verschluesselt gespeichert, ohne Bearbeiten der <code className="font-mono">.env.local</code> und ohne Server-Neustart.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Neu laden
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Speichert...' : 'Alle Einstellungen speichern'}
          </button>
        </div>
      </div>

      {/* Globale Steuerung: Standard-Anbieter & Jugendschutz */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1.5">
          <label className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#555555] dark:text-[#B0B7C3] block">
            Bevorzugter Hauptanbieter
          </label>
          <select
            value={defaultProvider}
            onChange={(e) => setDefaultProvider(e.target.value as 'auto' | GifProviderId)}
            className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-xs font-bold"
          >
            <option value="auto">Automatisch (KLIPY → GIPHY → weitere)</option>
            <option value="klipy">KLIPY bevorzugen</option>
            <option value="giphy">GIPHY bevorzugen</option>
            <option value="humorapi">HumorAPI bevorzugen</option>
            <option value="tenor">Tenor / Kompatibler Endpunkt</option>
          </select>
          <p className="text-[11px] opacity-75">
            Bei mehreren aktiven APIs koennen Nutzer im Chat-GIF-Menue auch per Tab direkt wechseln.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#555555] dark:text-[#B0B7C3] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Jugendschutz-Filter (Kinder-Modus)
          </label>
          <select
            value={contentFilter}
            onChange={(e) => setContentFilter(e.target.value as GifContentFilterLevel)}
            className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-xs font-bold"
          >
            <option value="strict">Streng / Kinderfreundlich (Empfohlen fuer Ponyhof)</option>
            <option value="medium">Mittel (Familienfreundlich / PG)</option>
            <option value="off">Locker / Standard (PG-13 / Aus)</option>
          </select>
          <p className="text-[11px] opacity-75">
            Gilt automatisch fuer alle externen GIF-Suchen im Team-Chat.
          </p>
        </div>

        <div className="space-y-2 flex flex-col justify-between">
          <div>
            <div className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#555555] dark:text-[#B0B7C3] mb-1.5">
              Lokale Stall- &amp; Cloud-GIFs
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-white/70 dark:bg-[#242424] border border-[#C4C4C4] dark:border-[#464646] p-2.5">
              <input
                type="checkbox"
                checked={includeCloudAndBuiltin}
                onChange={(e) => setIncludeCloudAndBuiltin(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-[11.5px] leading-snug">
                <strong>„Stall &amp; Cloud“-Tab</strong> im GIF-Picker anzeigen (24 animierte Pony-/Team-Sticker + hochgeladene <code className="font-mono">.gif</code>-Dateien)
              </span>
            </label>
          </div>
          {data?.updatedAt && (
            <div className="text-[10.5px] opacity-65">
              Zuletzt geaendert: {new Date(data.updatedAt).toLocaleString('de-DE')}
              {data.updatedBy ? ` (${data.updatedBy})` : ''}
            </div>
          )}
        </div>
      </div>

      {/* Einzelne Anbieter-Karten */}
      {loading && !data ? (
        <div className="p-8 text-center text-xs opacity-70">Lade GIF-Anbieter...</div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {(data?.providers || []).map((prov) => {
            const d = drafts[prov.id];
            const testRes = testResults[prov.id];
            const isTesting = testingId === prov.id;
            const willHaveKey =
              Boolean(d.apiKeyInput.trim()) ||
              (!d.clearApiKey && prov.hasDbKey) ||
              prov.hasEnvKey;

            return (
              <div
                key={prov.id}
                className={`rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 p-4 shadow-sm space-y-3 transition ${
                  d.enabled && willHaveKey
                    ? 'border-emerald-500/60'
                    : 'border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
              >
                {/* Anbieter-Kopf */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-sm">{prov.name}</h3>
                      {prov.recommended && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]">
                          Empfohlen
                        </span>
                      )}
                      {prov.hasDbKey && !d.clearApiKey ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Key gespeichert ({prov.maskedKey})
                        </span>
                      ) : prov.hasEnvKey ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          Via .env.local ({prov.maskedKey})
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10">
                          Kein Key hinterlegt
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5A5A5A] dark:text-[#B0B7C3] mt-1 leading-relaxed">
                      {prov.description}
                    </p>
                  </div>

                  {/* Aktiviert Toggle */}
                  <button
                    type="button"
                    onClick={() => updateDraft(prov.id, { enabled: !d.enabled })}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                      d.enabled
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white dark:bg-[#242424] border-[#A8A8A8] dark:border-[#525252] opacity-75'
                    }`}
                  >
                    {d.enabled ? 'Aktiv' : 'Aus'}
                  </button>
                </div>

                {prov.deprecatedNote && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                    <span>{prov.deprecatedNote}</span>
                  </div>
                )}

                {/* API-Key Eingabefeld */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label className="font-bold flex items-center gap-1">
                      <KeyRound className="h-3.5 w-3.5 text-[#1473e6]" />
                      API-Key
                    </label>
                    <a
                      href={prov.keyPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                    >
                      Kostenlosen Key holen <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={d.showKey ? 'text' : 'password'}
                        value={d.apiKeyInput}
                        autoComplete="new-password"
                        onChange={(e) =>
                          updateDraft(prov.id, {
                            apiKeyInput: e.target.value,
                            clearApiKey: false,
                            enabled: e.target.value.trim() ? true : d.enabled,
                          })
                        }
                        placeholder={
                          prov.hasEffectiveKey && !d.clearApiKey
                            ? `Aktueller Key (${prov.maskedKey}) — leer lassen zum Behalten`
                            : `${prov.name} API-Key hier einfuegen...`
                        }
                        className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#22262C] pl-3 pr-9 py-2 text-xs font-mono outline-none focus:border-[#1473e6]"
                      />
                      <button
                        type="button"
                        onClick={() => updateDraft(prov.id, { showKey: !d.showKey })}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        title={d.showKey ? 'Verbergen' : 'Anzeigen'}
                      >
                        {d.showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isTesting || !willHaveKey}
                      onClick={() => void handleTestProvider(prov.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#1473e6]/60 bg-[#1473e6]/10 hover:bg-[#1473e6] hover:text-white disabled:opacity-45 text-[#1473e6] dark:text-[#60A5FA] px-3 py-2 text-xs font-extrabold shrink-0 transition"
                      title="Verbindung live mit diesem Key testen"
                    >
                      <Zap className={`h-3.5 w-3.5 ${isTesting ? 'animate-pulse' : ''}`} />
                      {isTesting ? 'Pruefe...' : 'Testen'}
                    </button>

                    {prov.hasDbKey && !d.clearApiKey && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(prov.id, {
                            clearApiKey: true,
                            apiKeyInput: '',
                            enabled: prov.hasEnvKey ? d.enabled : false,
                          })
                        }
                        className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/15 shrink-0"
                        title="Gespeicherten API-Key zum Loeschen vormerken"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {d.clearApiKey && (
                    <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      Key wird beim naechsten Klick auf „Speichern“ entfernt.
                    </div>
                  )}
                </div>

                {/* Optionale benutzerdefinierte Basis-URL (z. B. fuer Tenor-kompatiblen Proxy) */}
                {prov.supportsCustomBaseUrl && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold opacity-80 block">
                      API Basis-URL (Tenor v2 kompatibel)
                    </label>
                    <input
                      type="url"
                      value={d.customBaseUrl}
                      onChange={(e) => updateDraft(prov.id, { customBaseUrl: e.target.value })}
                      placeholder="https://api.klipy.com/v2 oder eigener Proxy"
                      className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#22262C] px-3 py-1.5 text-xs font-mono outline-none focus:border-[#1473e6]"
                    />
                  </div>
                )}

                {/* Live-Testergebnis + Mini-Vorschau */}
                {testRes && (
                  <div
                    className={`rounded-xl p-2.5 text-xs border space-y-2 ${
                      testRes.ok
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-500/10 border-rose-500/50 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      {testRes.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
                      )}
                      <span>{testRes.message}</span>
                    </div>
                    {testRes.ok && testRes.sampleUrls.length > 0 && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {testRes.sampleUrls.map((u, idx) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={`${prov.id}_sample_${idx}`}
                            src={u}
                            alt="Test-GIF"
                            className="h-16 w-full object-cover rounded-lg border border-black/15"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
