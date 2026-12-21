'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Terminal,
} from 'lucide-react';
import { DeployMonitorLiveStatus } from '@/types';

interface ChannelOption {
  _id: string;
  name: string;
  isPublic: boolean;
}

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function AutoDeployMonitorCard({ onToast }: Props) {
  const [status, setStatus] = useState<DeployMonitorLiveStatus | null>(null);
  const [channels, setChannels] = useState<ChannelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logsOpen, setLogsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Settings form state
  const [enabled, setEnabled] = useState(true);
  const [notifyAdminsPush, setNotifyAdminsPush] = useState(true);
  const [notifyOnStart, setNotifyOnStart] = useState(true);
  const [notifyOnSuccess, setNotifyOnSuccess] = useState(true);
  const [notifyOnError, setNotifyOnError] = useState(true);
  const [chatChannelId, setChatChannelId] = useState<string>('');
  const [formHydrated, setFormHydrated] = useState(false);

  const [saving, setSaving] = useState(false);
  const [clearingFail, setClearingFail] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedErr, setCopiedErr] = useState(false);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/admin/deploy-status', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.status) {
        const st: DeployMonitorLiveStatus = json.status;
        setStatus(st);
        if (!formHydrated) {
          setEnabled(st.settings.enabled);
          setNotifyAdminsPush(st.settings.notifyAdminsPush);
          setNotifyOnStart(st.settings.notifyOnStart);
          setNotifyOnSuccess(st.settings.notifyOnSuccess);
          setNotifyOnError(st.settings.notifyOnError);
          setChatChannelId(st.settings.chatChannelId || '');
          setFormHydrated(true);
        }
      }
      if (Array.isArray(json?.channels)) {
        setChannels(json.channels);
      }
    } catch {
      // Stiller Hintergrund-Fehler
    } finally {
      if (!silent) setLoading(false);
    }
  }, [formHydrated]);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  // Live-Auto-Refresh: alle 4s waehrend ein Build laeuft, sonst alle 15s (wenn aktiv)
  useEffect(() => {
    if (!autoRefresh) return;
    const intervalMs = status?.state === 'running' ? 4000 : 15000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadStatus(true);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoRefresh, status?.state, loadStatus]);

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/deploy-status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_settings',
          enabled,
          notifyAdminsPush,
          notifyOnStart,
          notifyOnSuccess,
          notifyOnError,
          chatChannelId: chatChannelId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      if (json.status) setStatus(json.status);
      onToast('ok', 'Auto-Deploy Benachrichtigungen gespeichert.');
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearFailedSha = async () => {
    if (
      !window.confirm(
        'Fehlgeschlagenen Commit-Marker (.hr-deploy-failed-sha) zurücksetzen? Beim nächsten Timer-Lauf versucht der NUC denselben Commit erneut zu bauen.'
      )
    ) {
      return;
    }
    setClearingFail(true);
    try {
      const res = await fetch('/api/admin/deploy-status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_failed_sha' }),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.status) setStatus(json.status);
        onToast('ok', 'Fehler-Marker zurückgesetzt.');
      } else {
        onToast('err', json.error || 'Zurücksetzen fehlgeschlagen.');
      }
    } finally {
      setClearingFail(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      const res = await fetch('/api/admin/deploy-status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test_notification' }),
      });
      if (res.ok) {
        onToast('ok', 'Test-Benachrichtigung an Admins (und ggf. Chat-Kanal) gesendet!');
      } else {
        const json = await res.json().catch(() => ({}));
        onToast('err', json.error || 'Test-Meldung fehlgeschlagen.');
      }
    } finally {
      setTesting(false);
    }
  };

  const copyErrors = () => {
    if (!status?.errorLines || status.errorLines.length === 0) return;
    navigator.clipboard?.writeText(status.errorLines.join('\n')).catch(() => {});
    setCopiedErr(true);
    window.setTimeout(() => setCopiedErr(false), 2200);
  };

  const state = status?.state || 'idle';
  const active = status?.activeDeploy || null;

  return (
    <div
      className={`rounded-2xl border-2 p-4 shadow-sm space-y-3 transition ${
        state === 'running'
          ? 'bg-sky-500/10 border-sky-500/60'
          : state === 'failed'
          ? 'bg-rose-500/10 border-rose-500/60'
          : 'bg-[#EDEDED] dark:bg-[#2B303A] border-[#B8B8B8] dark:border-[#464D5B]'
      }`}
    >
      {/* Kopfzeile mit Live-Status-Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
              state === 'running'
                ? 'bg-sky-600 text-white'
                : state === 'failed'
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {state === 'running' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : state === 'failed' ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <Activity className="h-5 w-5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#141414] dark:text-white">
                NUC Auto-Deploy Live-Monitor
              </h3>
              {state === 'running' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 text-white px-2.5 py-0.5 text-[10.5px] font-black uppercase tracking-wide animate-pulse">
                  Deployment läuft
                </span>
              ) : state === 'failed' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2.5 py-0.5 text-[10.5px] font-black uppercase tracking-wide">
                  Letzter Build fehlgeschlagen
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                  <CheckCircle2 className="h-3 w-3" /> Bereit &amp; synchron
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#555555] dark:text-[#A3ACB9] mt-0.5 truncate">
              {status?.installed?.installedSha ? (
                <>
                  Live-Commit:{' '}
                  <strong className="font-mono">{status.installed.installedSha.slice(0, 7)}</strong>
                  {status.installed.installedVersion ? ` (v${status.installed.installedVersion})` : ''}
                  {status.installed.installedAt
                    ? ` • installiert ${new Date(status.installed.installedAt).toLocaleString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                </>
              ) : (
                'Überwacht auto-deploy.sh, .hr-deploy.info & systemd-Logs automatisch auf diesem Server'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              autoRefresh
                ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                : 'bg-white dark:bg-[#22262E] border-[#B8B8B8] dark:border-[#464D5B] opacity-75'
            }`}
            title="Aktualisiert den Deploy-Status automatisch im Hintergrund"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-neutral-400'
              }`}
            />
            <span>Live {autoRefresh ? 'An' : 'Aus'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              settingsOpen
                ? 'bg-[#1473e6] text-white border-[#1473e6]'
                : 'bg-white dark:bg-[#22262E] border-[#B8B8B8] dark:border-[#464D5B] hover:border-[#1473e6]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Alarme</span>
          </button>

          <button
            type="button"
            onClick={() => setLogsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              logsOpen
                ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                : 'bg-white dark:bg-[#22262E] border-[#B8B8B8] dark:border-[#464D5B] hover:border-[#1473e6]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Logs</span>
            {logsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStatus(false)}
            className="p-1.5 rounded-xl border border-[#B8B8B8] dark:border-[#464D5B] bg-white dark:bg-[#22262E] hover:border-[#1473e6]"
            title="Status & Logs jetzt aktualisieren"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* AKTIVES DEPLOYMENT DETAILS */}
      {state === 'running' && (
        <div className="rounded-xl bg-white/90 dark:bg-[#1A2230] border border-sky-500/45 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase opacity-65">Aktueller Schritt</div>
            <div className="font-extrabold text-sky-700 dark:text-sky-300 mt-0.5">
              {active?.phase || 'Build läuft...'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase opacity-65">Commit</div>
            <div className="font-mono font-bold truncate mt-0.5" title={active?.target || ''}>
              {active?.target || 'Prüfe Stand...'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase opacity-65">Auslöser</div>
            <div className="font-semibold truncate mt-0.5">{active?.trigger || 'systemd-Timer'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase opacity-65">Laufzeit / PID</div>
            <div className="font-mono font-bold mt-0.5">
              {formatDuration(active?.elapsedSeconds ?? null)}
              {active?.pid ? ` (PID ${active.pid})` : ''}
            </div>
          </div>
        </div>
      )}

      {/* FEHLGESCHLAGENER COMMIT & EXTRAHIERTE FEHLERZEILEN */}
      {state === 'failed' && status?.failedSha && (
        <div className="rounded-xl bg-rose-950/90 text-rose-100 border border-rose-500/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-extrabold text-xs flex items-center gap-1.5 text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>
                Commit <code className="px-1.5 py-0.5 rounded bg-black/40">{status.failedSha.slice(0, 7)}</code>{' '}
                ist beim Build abgebrochen (Live-Cloud läuft geschützt weiter)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {status.errorLines.length > 0 && (
                <button
                  type="button"
                  onClick={copyErrors}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold"
                >
                  {copiedErr ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedErr ? 'Kopiert!' : 'Fehler kopieren'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={clearingFail}
                onClick={() => void handleClearFailedSha()}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{clearingFail ? 'Setzt zurück...' : 'Marker zurücksetzen'}</span>
              </button>
            </div>
          </div>

          {status.errorLines.length > 0 ? (
            <pre className="rounded-lg bg-black/55 border border-rose-500/30 p-2.5 text-[11px] font-mono text-rose-200 overflow-x-auto max-h-48 whitespace-pre-wrap break-words leading-relaxed">
              {status.errorLines.join('\n')}
            </pre>
          ) : (
            <p className="text-[11px] text-rose-200/85">
              Öffne oben „Logs“, um die vollständige Build-Ausgabe zu sehen.
            </p>
          )}
        </div>
      )}

      {/* BENACHRICHTIGUNGS-EINSTELLUNGEN (PUSH & CHAT-KANAL) */}
      {settingsOpen && (
        <div className="rounded-xl bg-white dark:bg-[#1E222B] border border-[#C2C2C2] dark:border-[#3E4452] p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-extrabold flex items-center gap-1.5 text-[#141414] dark:text-white">
              <Bell className="h-4 w-4 text-[#1473e6]" />
              <span>Automatische Benachrichtigungen (ohne Extra-Dateien auf dem NUC)</span>
            </div>
            <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#1473e6]"
              />
              <span>Überwachung aktiv</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider opacity-70">
                Wann benachrichtigen?
              </div>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnStart}
                  onChange={(e) => setNotifyOnStart(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Beim Start eines neuen Updates</span>
              </label>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnSuccess}
                  onChange={(e) => setNotifyOnSuccess(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>Bei erfolgreichem Abschluss (Live)</span>
              </label>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnError}
                  onChange={(e) => setNotifyOnError(e.target.checked)}
                  className="h-4 w-4 accent-rose-600"
                />
                <span>Bei Build-Fehler (inkl. exakter Fehlerzeilen)</span>
              </label>
            </div>

            <div className="space-y-2">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider opacity-70">
                Wohin senden?
              </div>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyAdminsPush}
                  onChange={(e) => setNotifyAdminsPush(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Glocke &amp; Handy Web-Push an alle Admins</span>
              </label>

              <div>
                <label className="block text-[11px] font-bold mb-1 flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5 text-[#1473e6]" />
                  <span>Zusätzlich in Team-Chat posten (optional):</span>
                </label>
                <select
                  value={chatChannelId}
                  onChange={(e) => setChatChannelId(e.target.value)}
                  className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#4A505E] bg-[#F8F8F8] dark:bg-[#14171D] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">— Nicht in den Chat posten —</option>
                  {channels.map((ch) => (
                    <option key={ch._id} value={ch._id}>
                      {ch.isPublic ? `#${ch.name}` : `🔒 ${ch.name}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCDCDC] dark:border-[#343A46]">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#4B5262] bg-[#F4F4F4] dark:bg-[#262B36] hover:border-[#1473e6] px-3 py-1.5 text-xs font-bold transition"
            >
              <Send className="h-3.5 w-3.5 text-[#1473e6]" />
              <span>{testing ? 'Sendet...' : 'Test-Meldung senden'}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSettings()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-4 py-1.5 text-xs font-extrabold shadow-sm transition"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Speichert...' : 'Speichern'}</span>
            </button>
          </div>
        </div>
      )}

      {/* LIVE SYSTEMD LOGS */}
      {logsOpen && (
        <div className="rounded-xl bg-[#14171D] text-[#D8DEE9] border border-[#343B48] overflow-hidden">
          <div className="px-3 py-2 bg-[#1D222B] border-b border-[#343B48] flex items-center justify-between text-[11px]">
            <span className="font-mono font-bold flex items-center gap-1.5 text-sky-300">
              <Terminal className="h-3.5 w-3.5" />
              journalctl -u {status?.serviceName || 'hr-cloud-deploy.service'}
            </span>
            <span className="opacity-70">
              Service: {status?.timerServiceState || 'unbekannt'}
            </span>
          </div>
          {status?.logsAvailable && status.recentLogs.length > 0 ? (
            <pre className="p-3 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-72 whitespace-pre-wrap break-words">
              {status.recentLogs.join('\n')}
            </pre>
          ) : (
            <div className="p-4 text-xs text-amber-300">
              {status?.logsHint || 'Noch keine Log-Einträge vorhanden.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
