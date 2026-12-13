'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Puzzle,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Play,
  Terminal,
  FileText,
  ExternalLink,
  Power,
  Code2,
  Cpu,
  AlertCircle,
} from 'lucide-react';
import { PluginManifest, PublicUser } from '@/types';

export interface PluginsModuleProps {
  user: PublicUser;
}

interface PluginWithHealth extends PluginManifest {
  serviceUrl: string | null;
  manifestPath: string;
  health?: {
    online: boolean;
    statusCode?: number;
    latencyMs: number;
    serviceUrl: string | null;
    details?: string;
  };
}

interface CloudFileOption {
  _id: string;
  name: string;
  size: number;
  mimeType: string;
}

const RUNTIME_STYLES: Record<string, { label: string; badge: string }> = {
  wopi: {
    label: 'Office / Extern',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  python: {
    label: 'Python 3 Microservice',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  java: {
    label: 'Java JDK Microservice',
    badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  },
  nextjs: {
    label: 'Next.js / TypeScript',
    badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  },
  webhook: {
    label: 'Webhook / HTTP',
    badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  },
};

export function PluginsModule({ user }: PluginsModuleProps) {
  const [plugins, setPlugins] = useState<PluginWithHealth[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<CloudFileOption[]>([]);
  const [selectedFileId, setSelectedFileId] = useState('');

  const [testingPluginId, setTestingPluginId] = useState<string | null>(null);
  const [testOutput, setTestOutput] = useState<{
    pluginName: string;
    ok: boolean;
    data: unknown;
  } | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, fRes] = await Promise.all([
        fetch('/api/plugins?health=1', { cache: 'no-store' }),
        fetch('/api/chat/files', { cache: 'no-store' }),
      ]);
      if (pRes.ok) {
        const pJson = await pRes.json();
        setPlugins(pJson.plugins || []);
        setCanManage(Boolean(pJson.canManage));
      }
      if (fRes.ok) {
        const fJson = await fRes.json();
        const fList: CloudFileOption[] = fJson.files || [];
        setFiles(fList);
        if (fList.length > 0) {
          setSelectedFileId((prev) => prev || fList[0]._id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleTogglePlugin = async (plugin: PluginWithHealth) => {
    const res = await fetch(`/api/plugins/${encodeURIComponent(plugin.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !plugin.enabled }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Statuswechsel fehlgeschlagen');
      return;
    }
    showToast(
      'ok',
      `Plugin „${plugin.name}“ wurde ${plugin.enabled ? 'deaktiviert' : 'aktiviert'}.`
    );
    await loadAll();
  };

  const handleInvokePlugin = async (plugin: PluginWithHealth) => {
    if (plugin.id === 'wordcraft-web') {
      const url = selectedFileId ? `/wordcraft/${encodeURIComponent(selectedFileId)}` : '/wordcraft';
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (plugin.id === 'gridcraft-web') {
      const url = selectedFileId ? `/gridcraft/${encodeURIComponent(selectedFileId)}` : '/gridcraft';
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (plugin.id === 'deckcraft-web') {
      const url = selectedFileId ? `/deckcraft/${encodeURIComponent(selectedFileId)}` : '/deckcraft';
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (plugin.id === 'mailcraft-web') {
      window.open('/mailcraft', '_blank', 'noopener,noreferrer');
      return;
    }
    if (plugin.runtime === 'wopi') {
      if (!selectedFileId) {
        showToast('err', 'Bitte zuerst eine Datei auswaehlen.');
        return;
      }
      window.open(`/office/${encodeURIComponent(selectedFileId)}`, '_blank', 'noopener,noreferrer');
      return;
    }

    const action =
      plugin.runtime === 'python'
        ? 'analyze'
        : plugin.runtime === 'java'
        ? 'audit'
        : 'ping';

    setTestingPluginId(plugin.id);
    setTestOutput(null);
    try {
      const res = await fetch(`/api/plugins/${encodeURIComponent(plugin.id)}/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          nodeId: selectedFileId || undefined,
        }),
      });
      const json = await res.json();
      setTestOutput({
        pluginName: plugin.name,
        ok: res.ok,
        data: json,
      });
    } catch {
      setTestOutput({
        pluginName: plugin.name,
        ok: false,
        data: { error: 'Netzwerkfehler beim Plugin-Aufruf' },
      });
    } finally {
      setTestingPluginId(null);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-2.5">
            <Puzzle className="h-6 w-6 text-brand-600" />
            Modulare Plugin-Engine
          </h1>
          <p className="text-sm text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
            Verwalte Craft-Office-Apps (WordCraft, GridCraft, DeckCraft), Python- & Java-Erweiterungen ueber das{' '}
            <code className="text-xs bg-[#DFDFDF] dark:bg-[#383838] px-1.5 py-0.5 rounded">
              ./plugins/*/manifest.json
            </code>{' '}
            System.
          </p>
        </div>

        <button
          onClick={() => void loadAll()}
          className="self-start sm:self-center inline-flex items-center gap-2 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F4F4F4] dark:bg-[#383838] hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] px-4 py-2 text-sm font-medium transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Status &amp; Manifeste neu pruefen
        </button>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Test-Datei Auswahl fuer Live-Plugin-Aufrufe */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileText className="h-5 w-5 text-brand-600 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-[#1E1E1E] dark:text-[#F2F2F2]">
              Ziel-Datei fuer Plugin-Aktionen &amp; Office-Test
            </div>
            <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Waehle eine hochgeladene Cloud-Datei, um sie in WordCraft, GridCraft, DeckCraft zu oeffnen oder an Python/Java zu senden.
            </div>
          </div>
        </div>

        <select
          value={selectedFileId}
          onChange={(e) => setSelectedFileId(e.target.value)}
          className="sm:w-72 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-brand-600"
        >
          {files.length === 0 ? (
            <option value="">Keine Cloud-Dateien vorhanden</option>
          ) : (
            files.map((f) => (
              <option key={f._id} value={f._id}>
                {f.name}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Plugin-Karten */}
      {loading ? (
        <div className="p-12 text-center text-sm text-[#5A5A5A] dark:text-[#A3A3A3]">
          Scanne ./plugins Verzeichnis &amp; pruefe Microservices...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
          {plugins.map((plugin) => {
            const rt = RUNTIME_STYLES[plugin.runtime] || RUNTIME_STYLES.webhook;
            const online = Boolean(plugin.health?.online);

            return (
              <div
                key={plugin.id}
                className={`rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border p-5 shadow-sm flex flex-col justify-between gap-4 transition ${
                  plugin.enabled
                    ? 'border-[#BDBDBD] dark:border-[#464646]'
                    : 'border-slate-200/60 dark:border-slate-800/60 opacity-75'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${rt.badge}`}>
                          {rt.label}
                        </span>
                        <span className="text-[11px] text-[#666666] dark:text-[#969696] font-mono">v{plugin.version}</span>
                      </div>
                      <h3 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
                        {plugin.name}
                      </h3>
                      <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1 leading-relaxed">
                        {plugin.description}
                      </p>
                    </div>

                    {canManage && (
                      <button
                        onClick={() => void handleTogglePlugin(plugin)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition shrink-0 ${
                          plugin.enabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                            : 'bg-slate-100 border-slate-200 text-[#5A5A5A] dark:text-[#A3A3A3] dark:bg-slate-800 dark:border-slate-700'
                        }`}
                        title={plugin.enabled ? 'Deaktivieren' : 'Aktivieren'}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {plugin.enabled ? 'Aktiv' : 'Aus'}
                      </button>
                    )}
                  </div>

                  {/* Capabilities */}
                  <div className="flex flex-wrap gap-1.5">
                    {plugin.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-[#DFDFDF] dark:bg-[#383838] text-[#4A4A4A] dark:text-[#CCCCCC]"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>

                  {/* Health Bar */}
                  <div className="rounded-xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {online ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-amber-500 shrink-0" />
                      )}
                      <span className="truncate text-[#2E2E2E] dark:text-[#E0E0E0]">
                        {plugin.health?.details || 'Unbekannter Status'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#666666] dark:text-[#969696] shrink-0">
                      {plugin.serviceUrl ? `${plugin.health?.latencyMs ?? 0} ms` : 'Lokal'}
                    </span>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#D0D0D0] dark:border-[#444444]">
                  <span className="text-[11px] font-mono text-[#666666] dark:text-[#969696] truncate">
                    {plugin.serviceUrl || plugin.manifestPath}
                  </span>

                  <button
                    disabled={!plugin.enabled || testingPluginId === plugin.id}
                    onClick={() => void handleInvokePlugin(plugin)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2 transition shrink-0"
                  >
                    {plugin.id === 'wordcraft-web' || plugin.id === 'gridcraft-web' || plugin.id === 'deckcraft-web' || plugin.id === 'mailcraft-web' ? (
                      <>
                        <ExternalLink className="h-3.5 w-3.5" />
                        {plugin.id === 'wordcraft-web' ? 'In WordCraft oeffnen' : plugin.id === 'gridcraft-web' ? 'In GridCraft oeffnen' : plugin.id === 'deckcraft-web' ? 'In DeckCraft oeffnen' : 'MailCraft oeffnen'}
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        {testingPluginId === plugin.id ? 'Laeuft...' : 'Live testen'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Test Ergebnis */}
      {testOutput && (
        <div className="rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 p-5 shadow-lg space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Cpu className="h-4 w-4 text-brand-400" />
              <span>Antwort von {testOutput.pluginName}</span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] ${
                  testOutput.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {testOutput.ok ? 'OK' : 'FEHLER'}
              </span>
            </div>
            <button
              onClick={() => setTestOutput(null)}
              className="text-xs text-[#666666] dark:text-[#969696] hover:text-white"
            >
              Schliessen
            </button>
          </div>
          <pre className="text-xs font-mono overflow-x-auto text-emerald-200 max-h-80">
            {JSON.stringify(testOutput.data, null, 2)}
          </pre>
        </div>
      )}

      {/* Entwickler- & Start-Anleitung fuer Craft Office Suite, Python & Java */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
          <Terminal className="h-5 w-5 text-brand-600" />
          <h3>Craft Office Suite &amp; Plugin-Dienste starten</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl bg-slate-950 text-slate-200 p-4 font-mono space-y-1.5">
            <div className="text-sky-400 font-semibold"># 1. Craft Office Suite (WASM)</div>
            <div>install-craft-suite.bat / .sh</div>
            <div className="text-[#5A5A5A] dark:text-[#A3A3A3] pt-1">WordCraft, GridCraft &amp; DeckCraft im Browser</div>
          </div>

          <div className="rounded-xl bg-slate-950 text-slate-200 p-4 font-mono space-y-1.5">
            <div className="text-amber-400 font-semibold"># 2. Python-Plugin (ohne pip)</div>
            <div>python3 plugins/python-file-analyzer/service.py</div>
            <div className="text-[#5A5A5A] dark:text-[#A3A3A3] pt-1">Port: 8101 (Hash, Text- &amp; Dateianalyse)</div>
          </div>

          <div className="rounded-xl bg-slate-950 text-slate-200 p-4 font-mono space-y-1.5">
            <div className="text-orange-400 font-semibold"># 3. Java-Plugin (JDK 11+)</div>
            <div>java plugins/java-enterprise-bridge/PluginServer.java</div>
            <div className="text-[#5A5A5A] dark:text-[#A3A3A3] pt-1">Port: 8102 (SHA-512 Audit &amp; JVM Bridge)</div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#5A5A5A] dark:text-[#A3A3A3] pt-1">
          <Code2 className="h-4 w-4 text-brand-600 shrink-0" />
          <span>
            Neues eigenes Modul einbinden: Einfach einen neuen Unterordner in{' '}
            <code>./plugins/&lt;mein-plugin&gt;/manifest.json</code> erstellen – der Plugin-Hub erkennt es sofort.
            Angemeldet als <strong>@{user.username}</strong> ({user.role}).
          </span>
        </div>
      </div>
    </div>
  );
}
