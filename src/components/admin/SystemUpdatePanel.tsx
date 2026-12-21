'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  SystemUpdateBackupMode,
  SystemUpdateCheckResult,
  SystemUpdateRunState,
  SystemUpdateSettingsPublic,
  SystemUpdateSourceMode,
} from '@/types';
import { AutoDeployMonitorCard } from '@/components/admin/AutoDeployMonitorCard';

interface UpdatesOverviewResponse {
  settings: SystemUpdateSettingsPublic;
  lastCheckResult: SystemUpdateCheckResult | null;
  runState: SystemUpdateRunState;
  localPackage: { name: string; version: string };
  isGitRepo: boolean;
  platform: string;
  protectedPaths: string[];
}

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

function parseRepoInput(raw: string): { owner: string; repo: string } | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return { owner: parts[0], repo: parts[1] };
  }
  return null;
}

export function SystemUpdatePanel({ onToast }: Props) {
  const [data, setData] = useState<UpdatesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [syncingBase, setSyncingBase] = useState(false);
  const [startingUpdate, setStartingUpdate] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  // Formular-State
  const [repoOwner, setRepoOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [sourceMode, setSourceMode] = useState<SystemUpdateSourceMode>('branch');
  const [branch, setBranch] = useState('main');
  const [tokenInput, setTokenInput] = useState('');
  const [dailyCheckEnabled, setDailyCheckEnabled] = useState(false);
  const [dailyCheckTime, setDailyCheckTime] = useState('03:30');
  const [autoInstallEnabled, setAutoInstallEnabled] = useState(false);
  const [autoRestartAfterUpdate, setAutoRestartAfterUpdate] = useState(true);
  const [backupBeforeUpdate, setBackupBeforeUpdate] = useState<SystemUpdateBackupMode>('db');
  const [extraProtectedText, setExtraProtectedText] = useState('');

  const initializedFormRef = useRef(false);
  const logBoxRef = useRef<HTMLDivElement | null>(null);

  const hydrateForm = useCallback((s: SystemUpdateSettingsPublic) => {
    setRepoOwner(s.repoOwner || '');
    setRepoName(s.repoName || '');
    setSourceMode(s.sourceMode || 'branch');
    setBranch(s.branch || 'main');
    setDailyCheckEnabled(Boolean(s.dailyCheckEnabled));
    setDailyCheckTime(s.dailyCheckTime || '03:30');
    setAutoInstallEnabled(Boolean(s.autoInstallEnabled));
    setAutoRestartAfterUpdate(s.autoRestartAfterUpdate !== false);
    setBackupBeforeUpdate(s.backupBeforeUpdate || 'db');
    setExtraProtectedText((s.extraProtectedPaths || []).join(', '));
  }, []);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/admin/updates', { cache: 'no-store' });
        if (!res.ok) {
          if (!silent) {
            const j = await res.json().catch(() => ({}));
            onToast('err', j.error || 'Update-Status konnte nicht geladen werden.');
          }
          return;
        }
        const json = (await res.json()) as UpdatesOverviewResponse;
        setData(json);
        if (!initializedFormRef.current) {
          hydrateForm(json.settings);
          initializedFormRef.current = true;
        }
        if (reconnecting && json.runState.status === 'idle') {
          setReconnecting(false);
          onToast('ok', `Cloud erfolgreich mit Version v${json.localPackage.version} neu gestartet!`);
        }
      } catch {
        // Waehrend des Neustarts ist der Server fuer einige Sekunden kurz weg
        if (data?.runState.status === 'restarting' || data?.runState.status === 'running') {
          setReconnecting(true);
        } else if (!silent) {
          onToast('err', 'Server nicht erreichbar.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [data?.runState.status, hydrateForm, onToast, reconnecting]
  );

  useEffect(() => {
    void loadOverview(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live-Polling solange ein Update laeuft oder der Server neu startet
  const isJobActive =
    data?.runState.status === 'running' ||
    data?.runState.status === 'restarting' ||
    reconnecting;

  useEffect(() => {
    if (!isJobActive) return;
    const timer = setInterval(() => {
      void loadOverview(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [isJobActive, loadOverview]);

  // Automatisches Mitscrollen im Live-Terminal
  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [data?.runState.logs.length]);

  const handleOwnerOrUrlChange = (val: string) => {
    if (val.includes('github.com/') || val.includes('/')) {
      const parsed = parseRepoInput(val);
      if (parsed) {
        setRepoOwner(parsed.owner);
        setRepoName(parsed.repo);
        return;
      }
    }
    setRepoOwner(val);
  };

  const handleSaveSettings = async (ev?: React.FormEvent, clearToken = false) => {
    if (ev) ev.preventDefault();
    setSaving(true);
    try {
      const extraProtectedPaths = extraProtectedText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/admin/updates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoOwner: repoOwner.trim(),
          repoName: repoName.trim(),
          sourceMode,
          branch: branch.trim() || 'main',
          githubToken: tokenInput.trim() || undefined,
          clearToken,
          dailyCheckEnabled,
          dailyCheckTime,
          autoInstallEnabled: dailyCheckEnabled ? autoInstallEnabled : false,
          autoRestartAfterUpdate,
          backupBeforeUpdate,
          extraProtectedPaths,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setTokenInput('');
      hydrateForm(json.settings);
      setData((prev) => (prev ? { ...prev, settings: json.settings } : prev));
      onToast(
        'ok',
        clearToken
          ? 'GitHub-Token entfernt und Einstellungen gespeichert.'
          : 'GitHub-Updater Einstellungen gespeichert.'
      );
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/admin/updates/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check' }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Update-Pruefung fehlgeschlagen.');
        return;
      }
      const cr = json.checkResult as SystemUpdateCheckResult;
      setData((prev) =>
        prev
          ? {
              ...prev,
              settings: json.settings || prev.settings,
              lastCheckResult: cr,
            }
          : prev
      );
      if (cr.status === 'error') {
        onToast('err', cr.errorMessage || 'GitHub-Pruefung fehlgeschlagen.');
      } else if (cr.updateAvailable) {
        onToast(
          'ok',
          `Neue Version auf GitHub gefunden: ${cr.remoteTag || cr.remoteSha?.slice(0, 7) || cr.remoteVersion}`
        );
      } else {
        onToast('ok', `Deine Cloud ist auf dem neuesten Stand (v${cr.localVersion}).`);
      }
    } catch {
      onToast('err', 'Verbindungsfehler bei der Update-Pruefung.');
    } finally {
      setChecking(false);
    }
  };

  const handleMarkSynced = async () => {
    setSyncingBase(true);
    try {
      const res = await fetch('/api/admin/updates/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-synced' }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Basis-Abgleich fehlgeschlagen.');
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              settings: json.settings || prev.settings,
              lastCheckResult: json.checkResult,
            }
          : prev
      );
      onToast('ok', 'Aktueller Ordner als Basis-Stand uebernommen — zukuenftige GitHub-Updates werden sauber erkannt.');
    } catch {
      onToast('err', 'Netzwerkfehler beim Abgleich.');
    } finally {
      setSyncingBase(false);
    }
  };

  const handleInstallUpdate = async (forceInstall = false) => {
    const label =
      data?.lastCheckResult?.remoteTag ||
      data?.lastCheckResult?.remoteSha?.slice(0, 7) ||
      branch;
    const ok = window.confirm(
      `GitHub-Update (${repoOwner}/${repoName} @ ${label}) jetzt herunterladen, bauen und installieren?\n\n` +
        `• .env.local, Caddyfile und storage/ (Dateien, Admin-Tresor & Backups) bleiben unberuehrt.\n` +
        `• Vorher wird automatisch ein Sicherheits-Backup erstellt.\n` +
        `• Bei einem Build-Fehler erfolgt ein automatisches Rollback.`
    );
    if (!ok) return;

    setStartingUpdate(true);
    try {
      const res = await fetch('/api/admin/updates/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceInstall }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Update konnte nicht gestartet werden.');
        return;
      }
      setData((prev) => (prev ? { ...prev, runState: json.runState } : prev));
      onToast('ok', 'System-Update gestartet — Live-Fortschritt wird unten angezeigt.');
    } catch {
      onToast('err', 'Netzwerkfehler beim Starten des Updates.');
    } finally {
      setStartingUpdate(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-10 text-center text-xs text-[#666666]">
        Lade GitHub-Updater...
      </div>
    );
  }

  const s = data?.settings;
  const check = data?.lastCheckResult;
  const run = data?.runState;
  const isConfigured = Boolean(s?.repoOwner && s?.repoName);

  return (
    <div className="space-y-4 text-xs">
      {/* 0. LIVE NUC AUTO-DEPLOY MONITOR (systemd auto-deploy.sh + Push/Chat-Alarme) */}
      <AutoDeployMonitorCard onToast={onToast} />

      {/* 1. STATUS-BANNER & SCHNELLAKTIONEN */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                check?.status === 'update_available'
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : check?.status === 'up_to_date'
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]'
              }`}
            >
              <Cloud className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1E1E1E] dark:text-[#F2F2F2] flex flex-wrap items-center gap-2">
                GitHub System-Updater
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#2E3238] text-white dark:bg-[#1473e6]">
                  Lokal: v{data?.localPackage.version || '1.0.0'}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[#444444] dark:text-[#CCCCCC]">
                  {data?.isGitRepo ? 'Git-Ordner' : 'Entpackter Ordner (ZIP-Modus)'}
                </span>
              </h2>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
                Prueft dein GitHub-Repository manuell oder 1x taeglich automatisch, sichert vorher die Datenbank und aktualisiert die Cloud inklusive Build &amp; Rollback-Schutz.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={checking || !isConfigured || isJobActive}
              onClick={() => void handleCheckNow()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#555555] bg-white dark:bg-[#262626] hover:border-[#1473e6] disabled:opacity-50 px-3.5 py-2 font-bold transition"
            >
              <RefreshCw className={`h-4 w-4 text-[#1473e6] ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Pruefe GitHub...' : 'Jetzt nach Updates suchen'}</span>
            </button>

            <button
              type="button"
              disabled={startingUpdate || !isConfigured || isJobActive}
              onClick={() => void handleInstallUpdate(!check?.updateAvailable)}
              className={`inline-flex items-center gap-1.5 rounded-lg disabled:opacity-50 text-white px-4 py-2 font-bold shadow-sm transition ${
                check?.updateAvailable
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#1473e6] hover:bg-[#0d66d0]'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>
                {startingUpdate
                  ? 'Startet...'
                  : check?.updateAvailable
                  ? 'Update jetzt installieren'
                  : 'Neuesten Stand erzwingen'}
              </span>
            </button>
          </div>
        </div>

        {/* Ergebnis der letzten Pruefung */}
        {check && (
          <div
            className={`rounded-xl p-3.5 border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
              check.status === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                : check.status === 'up_to_date'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : check.status === 'first_sync'
                ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-950 dark:text-sky-200'
                : 'bg-amber-50 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {check.status === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              ) : check.status === 'up_to_date' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold">
                  {check.status === 'error'
                    ? 'GitHub-Pruefung fehlgeschlagen'
                    : check.status === 'up_to_date'
                    ? `Deine HR Modular Cloud ist aktuell (${check.installedTag || check.installedSha?.slice(0, 7) || `v${check.localVersion}`})`
                    : check.status === 'first_sync'
                    ? `GitHub-Stand gefunden: ${check.remoteTag || check.remoteSha?.slice(0, 7) || ''}${check.remoteVersion ? ` (v${check.remoteVersion})` : ''}`
                    : `Neues Update verfuegbar: ${check.remoteTag || check.remoteSha?.slice(0, 7) || ''}${check.remoteVersion ? ` (v${check.remoteVersion})` : ''}`}
                </div>
                <div className="text-[11px] opacity-90">
                  {check.status === 'error'
                    ? check.errorMessage
                    : check.status === 'first_sync'
                    ? 'Da dein Ordner entpackt wurde (kein Git-Clone), kennt der Updater noch keinen Basis-Commit. Wenn lokal bereits der aktuelle GitHub-Stand laeuft, klicke rechts auf „Als aktuell markieren“ — oder installiere direkt von GitHub.'
                    : `${check.releaseTitle || ''} • Geprueft am ${new Date(check.checkedAt).toLocaleString('de-DE')}`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {check.status === 'first_sync' && (
                <button
                  type="button"
                  disabled={syncingBase}
                  onClick={() => void handleMarkSynced()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1E2126] text-white px-3 py-1.5 font-bold text-[11px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {syncingBase ? 'Speichert...' : 'Aktuellen Stand als Basis uebernehmen'}
                </button>
              )}
              {check.remoteHtmlUrl && (
                <a
                  href={check.remoteHtmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-current/30 px-2.5 py-1.5 font-semibold text-[11px] hover:bg-black/5"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Auf GitHub oeffnen
                </a>
              )}
            </div>
          </div>
        )}

        {/* 4 kompakte Status-Karten */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3">
            <div className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#9E9E9E]">
              Installierter Stand
            </div>
            <div className="font-extrabold text-sm mt-0.5 truncate">
              v{data?.localPackage.version || '1.0.0'}
              {s?.installedTag
                ? ` • ${s.installedTag}`
                : s?.installedSha
                ? ` • ${s.installedSha.slice(0, 7)}`
                : ''}
            </div>
            <div className="text-[10px] text-[#666666] dark:text-[#969696] mt-0.5">
              {s?.installedAt
                ? `Stand: ${new Date(s.installedAt).toLocaleDateString('de-DE')}`
                : 'Noch kein GitHub-Sync'}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3">
            <div className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#9E9E9E]">
              GitHub-Quelle
            </div>
            <div className="font-bold text-xs mt-1 truncate">
              {isConfigured ? `${s?.repoOwner}/${s?.repoName}` : 'Nicht konfiguriert'}
            </div>
            <div className="text-[10px] text-[#666666] dark:text-[#969696] mt-0.5">
              {s?.sourceMode === 'release' ? 'GitHub Releases' : `Branch: ${s?.branch || 'main'}`}
              {s?.hasToken ? ' • Privates Token aktiv' : ' • Oeffentlich'}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3">
            <div className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#9E9E9E]">
              Taeglicher Auto-Updater
            </div>
            <div className="font-extrabold text-xs mt-1 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#1473e6]" />
              {s?.dailyCheckEnabled
                ? `Taeglich ${s.dailyCheckTime} Uhr`
                : 'Deaktiviert'}
            </div>
            <div className="text-[10px] text-[#666666] dark:text-[#969696] mt-0.5">
              {s?.dailyCheckEnabled
                ? s.autoInstallEnabled
                  ? 'Prueft & installiert automatisch'
                  : 'Prueft nur (manuelles Update)'
                : 'Nur manuelle Pruefung'}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3">
            <div className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#9E9E9E]">
              Schutz &amp; Rollback
            </div>
            <div className="font-bold text-xs mt-1 text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Aktiv
            </div>
            <div className="text-[10px] text-[#666666] dark:text-[#969696] mt-0.5">
              .env.local, Caddyfile &amp; storage/ geschuetzt
            </div>
          </div>
        </div>
      </div>

      {/* 2. LIVE UPDATE-FORTSCHRITT & TERMINAL-LOG */}
      {run && (run.status !== 'idle' || run.logs.length > 0 || reconnecting) && (
        <div className="rounded-2xl bg-[#181B20] border border-[#3A404B] text-[#E6EDF3] p-4 shadow-md space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-xs">
              <Terminal className="h-4 w-4 text-[#60A5FA]" />
              <span>
                {reconnecting
                  ? 'Cloud startet mit der neuen Version neu — verbinde automatisch wieder...'
                  : `Update-Verlauf: ${run.stage}`}
              </span>
            </div>
            <span
              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                run.status === 'running' || run.status === 'restarting' || reconnecting
                  ? 'bg-sky-500/25 text-sky-300'
                  : run.status === 'succeeded'
                  ? 'bg-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/25 text-rose-300'
              }`}
            >
              {reconnecting
                ? 'Neustart...'
                : run.status === 'running'
                ? `${run.progress}%`
                : run.status === 'restarting'
                ? 'Neustart'
                : run.status === 'succeeded'
                ? 'Fertig'
                : run.rolledBack
                ? 'Rollback OK'
                : 'Fehler'}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-[#2B313B] overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                run.status === 'failed'
                  ? 'bg-rose-500'
                  : run.status === 'succeeded' || run.status === 'restarting'
                  ? 'bg-emerald-500'
                  : 'bg-[#1473e6]'
              }`}
              style={{ width: `${Math.max(5, run.progress)}%` }}
            />
          </div>

          <div
            ref={logBoxRef}
            className="max-h-56 overflow-y-auto rounded-xl bg-[#0D1014] border border-[#2C313A] p-3 font-mono text-[11px] leading-relaxed space-y-0.5 text-[#C9D1D9]"
          >
            {run.logs.map((line, idx) => (
              <div
                key={idx}
                className={
                  line.includes('FEHLER')
                    ? 'text-rose-400 font-bold'
                    : line.includes('erfolgreich') || line.includes('Rollback erfolgreich')
                    ? 'text-emerald-400'
                    : ''
                }
              >
                {line}
              </div>
            ))}
          </div>

          {run.status === 'succeeded' && !run.restartScheduled && (
            <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>
                Update wurde gebaut. Starte die Cloud jetzt neu, damit die neue Version aktiv wird.
              </span>
            </div>
          )}
        </div>
      )}

      {/* 3. KONFIGURATION: GITHUB-QUELLE & TAEGLICHER AUTO-UPDATER */}
      <form
        onSubmit={(ev) => void handleSaveSettings(ev, false)}
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Linke Karte: GitHub Repository & Token */}
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3.5">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#1473e6]" />
            1. GitHub-Repository verbinden
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold mb-1">GitHub-Benutzer / Organisation *</label>
              <input
                type="text"
                value={repoOwner}
                onChange={(e) => handleOwnerOrUrlChange(e.target.value)}
                placeholder="z. B. motionrain (oder Repo-URL einfuegen)"
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Repository-Name *</label>
              <input
                type="text"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="z. B. hr-modular-cloud-systems"
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold mb-1">Update-Quelle</label>
              <select
                value={sourceMode}
                onChange={(e) => setSourceMode(e.target.value as SystemUpdateSourceMode)}
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 font-semibold"
              >
                <option value="branch">GitHub Branch (empfohlen)</option>
                <option value="release">GitHub Releases (nur stabile Tags)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Branch-Name</label>
              <input
                type="text"
                disabled={sourceMode === 'release'}
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] disabled:opacity-50 px-3 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold mb-1 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                GitHub Access Token (optional, nur fuer private Repos)
              </span>
              {s?.hasToken && (
                <button
                  type="button"
                  onClick={() => void handleSaveSettings(undefined, true)}
                  className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-semibold"
                >
                  <Trash2 className="h-3 w-3" /> Token loeschen ({s.tokenHint})
                </button>
              )}
            </label>
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={
                s?.hasToken
                  ? `Verschluesselt gespeichert (${s.tokenHint}) — leer lassen zum Beibehalten`
                  : 'ghp_... oder github_pat_... (Read-only Contents)'
              }
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
            />
            <p className="text-[10px] text-[#666666] dark:text-[#969696] mt-1">
              Wird mit AES-256-GCM verschluesselt in MongoDB gespeichert. Fuer oeffentliche Repositories leer lassen.
            </p>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Zusaetzlich geschuetzte Dateien / Ordner (kommagetrennt)
            </label>
            <input
              type="text"
              value={extraProtectedText}
              onChange={(e) => setExtraProtectedText(e.target.value)}
              placeholder="z. B. start-cloud-mit-caddy.bat, custom-logo.png"
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
            />
            <p className="text-[10px] text-[#666666] dark:text-[#969696] mt-1">
              Immer geschuetzt: <code>.env.local</code>, <code>Caddyfile</code>, <code>storage/</code> (inkl. Admin-Tresor &amp; Backups), <code>node_modules/</code>.
            </p>
          </div>
        </div>

        {/* Rechte Karte: Taeglicher Auto-Updater & Sicherheit */}
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-col justify-between space-y-3.5">
          <div className="space-y-3.5">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-500" />
              2. Taegliche Pruefung &amp; Auto-Installation
            </h3>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] cursor-pointer">
              <input
                type="checkbox"
                checked={dailyCheckEnabled}
                onChange={(e) => {
                  setDailyCheckEnabled(e.target.checked);
                  if (!e.target.checked) setAutoInstallEnabled(false);
                }}
                className="mt-0.5"
              />
              <div className="flex-1">
                <div className="font-bold text-xs">Einmal taeglich automatisch auf GitHub pruefen</div>
                <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                  Prueft jeden Tag zur gewaehlten Uhrzeit im Hintergrund, ob eine neue Version bereitsteht.
                </div>
              </div>
              <input
                type="time"
                disabled={!dailyCheckEnabled}
                value={dailyCheckTime}
                onChange={(e) => setDailyCheckTime(e.target.value)}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#F5F5F5] dark:bg-[#1E1E1E] disabled:opacity-45 px-2 py-1 font-bold text-xs"
              />
            </label>

            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border transition ${
                dailyCheckEnabled
                  ? 'bg-amber-500/10 border-amber-500/40 cursor-pointer'
                  : 'bg-black/5 dark:bg-white/5 border-[#CCCCCC] dark:border-[#444444] opacity-55 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!dailyCheckEnabled}
                checked={dailyCheckEnabled && autoInstallEnabled}
                onChange={(e) => setAutoInstallEnabled(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <div className="font-bold text-xs text-amber-900 dark:text-amber-200">
                  Neue Versionen automatisch herunterladen &amp; installieren
                </div>
                <div className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                  Erstellt zuerst automatisch das Sicherheits-Backup, baut die neue Version und startet die Cloud neu. Bitte lokale Aenderungen vorher immer auf GitHub pushen!
                </div>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="font-semibold mb-1 flex items-center gap-1">
                  <Archive className="h-3.5 w-3.5 text-emerald-600" />
                  Pre-Update Backup
                </label>
                <select
                  value={backupBeforeUpdate}
                  onChange={(e) => setBackupBeforeUpdate(e.target.value as SystemUpdateBackupMode)}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 font-semibold"
                >
                  <option value="db">Datenbank-Backup (schnell, empfohlen)</option>
                  <option value="full">Vollbackup (DB + alle Dateien)</option>
                  <option value="none">Kein automatisches Backup</option>
                </select>
              </div>

              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRestartAfterUpdate}
                  onChange={(e) => setAutoRestartAfterUpdate(e.target.checked)}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-[11px]">Auto-Neustart nach Build</div>
                  <div className="text-[10px] text-[#666666] dark:text-[#969696]">
                    Fuer <code>start-cloud-auto-update.bat</code> (Windows) &amp; <code>systemd</code> (Linux).
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
            <span className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] flex items-center gap-1">
              <Info className="h-3.5 w-3.5 text-[#1473e6]" />
              {s?.lastScheduledDate
                ? `Letzter geplanter Lauf: ${s.lastScheduledDate}`
                : 'Noch kein automatischer Tageslauf'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2 font-bold shadow-sm"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Speichert...' : 'Einstellungen speichern'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 4. LETZTE GITHUB-COMMITS / RELEASE NOTES */}
      {check && (check.commits.length > 0 || check.releaseNotes) && (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-2.5">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#1473e6]" />
            {check.releaseNotes
              ? `Release-Hinweise: ${check.releaseTitle || check.remoteTag}`
              : `Letzte Aenderungen auf GitHub (${s?.branch || 'main'})`}
          </h3>

          {check.releaseNotes ? (
            <pre className="whitespace-pre-wrap rounded-xl bg-white dark:bg-[#242424] border border-[#CCCCCC] dark:border-[#444444] p-3 text-xs font-sans leading-relaxed max-h-56 overflow-y-auto">
              {check.releaseNotes}
            </pre>
          ) : (
            <div className="divide-y divide-[#D4D4D4] dark:divide-[#424242] rounded-xl bg-white dark:bg-[#242424] border border-[#CCCCCC] dark:border-[#444444] overflow-hidden">
              {check.commits.map((c) => {
                const isInstalled = s?.installedSha === c.sha;
                return (
                  <div
                    key={c.sha}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] truncate">
                        {c.message}
                      </div>
                      <div className="text-[10px] text-[#666666] dark:text-[#9E9E9E]">
                        {c.author} • {new Date(c.date).toLocaleString('de-DE')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isInstalled && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                          Installiert
                        </span>
                      )}
                      <code className="px-2 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[11px]">
                        {c.shortSha}
                      </code>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
