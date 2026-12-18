'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FolderArchive,
  HardDrive,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { CloudBackupItem } from '@/types';
import { formatBytesClient, formatRelativeLastSeen } from '@/lib/format';

interface BackupOverviewResponse {
  backups: CloudBackupItem[];
  totalBackupBytes: number;
  latestBackupAt: string | null;
  hoursSinceLastBackup: number | null;
  healthStatus: 'ok' | 'warning' | 'critical';
  backupDir: string;
  dbStats: {
    collectionCounts: Record<string, number>;
    totalDocuments: number;
    storageFileCount: number;
    storageBytes: number;
  };
}

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
  onRestored: () => Promise<void>;
}

export function BackupCenterPanel({ onToast, onRestored }: Props) {
  const [data, setData] = useState<BackupOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingMode, setCreatingMode] = useState<'full' | 'db' | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [note, setNote] = useState('');
  const [restoreStorage, setRestoreStorage] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/backups', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Backups konnten nicht geladen werden.');
        return;
      }
      setData(json as BackupOverviewResponse);
    } catch {
      onToast('err', 'Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleCreateBackup = async (includeStorage: boolean) => {
    setCreatingMode(includeStorage ? 'full' : 'db');
    try {
      const res = await fetch('/api/admin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeStorage, note: note.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Backup fehlgeschlagen.');
        return;
      }
      setNote('');
      onToast(
        'ok',
        `${includeStorage ? 'Vollbackup' : 'Datenbank-Backup'} erstellt: ${json.backup?.filename}`
      );
      await loadBackups();
    } catch {
      onToast('err', 'Netzwerkfehler beim Erstellen des Backups.');
    } finally {
      setCreatingMode(null);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    if (!window.confirm(`Backup-Archiv "${filename}" wirklich dauerhaft vom Server loeschen?`)) {
      return;
    }
    const res = await fetch(`/api/admin/backups/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      onToast('err', json.error || 'Loeschen fehlgeschlagen.');
      return;
    }
    onToast('ok', `Backup "${filename}" geloescht.`);
    await loadBackups();
  };

  const handleRestoreServerBackup = async (item: CloudBackupItem) => {
    const confirmMsg =
      `ACHTUNG: Wiederherstellung aus "${item.filename}"!\n\n` +
      `Alle aktuellen Datenbank-Eintraege${
        restoreStorage && item.manifest?.includeStorage ? ' und gespeicherten Cloud-Dateien' : ''
      } werden durch diesen Backup-Stand ersetzt.\n\n` +
      `Vor dem Ueberschreiben legt die Cloud automatisch ein Sicherheits-Backup (pre-restore_*.zip) des aktuellen Standes an.\n\n` +
      `Wirklich fortfahren?`;
    if (!window.confirm(confirmMsg)) return;

    setRestoring(true);
    try {
      const res = await fetch('/api/admin/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: item.filename, restoreStorage }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Wiederherstellung fehlgeschlagen.');
        return;
      }
      onToast(
        'ok',
        `Wiederherstellung erfolgreich (${json.restoredDocuments} Dokumente, ${json.restoredFiles} Dateien). Vorab-Sicherung: ${json.safetyBackupFilename}`
      );
      await Promise.all([loadBackups(), onRestored()]);
    } catch {
      onToast('err', 'Netzwerkfehler bei der Wiederherstellung.');
    } finally {
      setRestoring(false);
    }
  };

  const handleUploadAndRestore = async (file: File) => {
    const confirmMsg =
      `ACHTUNG: Backup-Datei "${file.name}" hochladen und sofort wiederherstellen?\n\n` +
      `Die Cloud prueft zuerst Manifest & SHA-256-Pruefsumme und legt vor dem Ueberschreiben automatisch ein Sicherheits-Backup an.\n\n` +
      `Wirklich fortfahren?`;
    if (!window.confirm(confirmMsg)) return;

    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('restoreStorage', String(restoreStorage));
      const res = await fetch('/api/admin/backups/restore', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Upload-Wiederherstellung fehlgeschlagen.');
        return;
      }
      onToast(
        'ok',
        `Backup "${file.name}" wiederhergestellt (${json.restoredDocuments} Dokumente, ${json.restoredFiles} Dateien).`
      );
      await Promise.all([loadBackups(), onRestored()]);
    } catch {
      onToast('err', 'Fehler beim Hochladen oder Wiederherstellen.');
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const health = data?.healthStatus || 'critical';

  return (
    <div className="space-y-4">
      {/* Status-Banner (48h-Ueberwachung) */}
      <div
        className={`rounded-2xl border-2 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm ${
          health === 'ok'
            ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-900 dark:text-emerald-200'
            : health === 'warning'
            ? 'bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200'
            : 'bg-rose-500/15 border-rose-500 text-rose-950 dark:text-rose-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {health === 'ok' ? (
            <ShieldCheck className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-6 w-6 text-rose-500 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-extrabold text-sm">
              {health === 'ok'
                ? 'Backup-Status: Aktuell & Geschuetzt'
                : data?.latestBackupAt
                ? `Backup-Warnung: Letzte Sicherung vor ueber 48 Stunden (${data.hoursSinceLastBackup} Std.)`
                : 'Noch kein Cloud-Backup vorhanden!'}
            </div>
            <div className="text-xs opacity-90 mt-0.5">
              {data?.latestBackupAt
                ? `Letztes Backup: ${new Date(data.latestBackupAt).toLocaleString('de-DE')} (${formatRelativeLastSeen(data.latestBackupAt)}) • Zielordner: ${data.backupDir}`
                : 'Erstelle jetzt dein erstes Vollbackup oder richte das automatische Nacht-Backup ueber backup-cloud.bat / backup-cloud.sh ein.'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadBackups()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-current/25 px-3 py-1.5 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Pruefen
        </button>
      </div>

      {/* 4 Kennzahlen */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
            <span>Datenbank-Umfang</span>
            <Database className="h-4 w-4 text-[#1473e6]" />
          </div>
          <div className="text-xl font-extrabold">
            {data?.dbStats.totalDocuments ?? 0} Eintraege
          </div>
          <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Alle 24 MongoDB-Collections
          </div>
        </div>

        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
            <span>Cloud-Dateien (Storage)</span>
            <HardDrive className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-xl font-extrabold">
            {formatBytesClient(data?.dbStats.storageBytes ?? 0)}
          </div>
          <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            {data?.dbStats.storageFileCount ?? 0} Dateien, Avatare &amp; Mail-Blobs
          </div>
        </div>

        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
            <span>Gespeicherte Backups</span>
            <FolderArchive className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-xl font-extrabold">
            {data?.backups.length ?? 0} Archive
          </div>
          <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Gesamt: {formatBytesClient(data?.totalBackupBytes ?? 0)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
            <span>Sicherheit beim Restore</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
            SHA-256 &amp; Vorab-Snapshot
          </div>
          <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Auto-Sicherung vor jedem Restore
          </div>
        </div>
      </div>

      {/* Aktions-Bereich: Backup erstellen & ZIP hochladen */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Archive className="h-4 w-4 text-[#1473e6]" />
            <span>Neues Backup jetzt erstellen</span>
          </div>
          <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Sichert alle 24 Collections (Benutzer, Pony-Plan, Pflege-Historie, Eventplaner, Finanzen, Chat, Mail, Kalender, Aufgaben) konsistent als ZIP-Archiv.
          </p>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Optionale Notiz (z. B. Vor Update v30 oder Stand vor Ponyfest)..."
            className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={creatingMode !== null || restoring}
              onClick={() => void handleCreateBackup(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2 text-xs font-bold shadow-sm"
            >
              <FolderArchive className="h-4 w-4" />
              {creatingMode === 'full' ? 'Erstelle Vollbackup...' : 'Vollbackup (DB + Dateien)'}
            </button>
            <button
              type="button"
              disabled={creatingMode !== null || restoring}
              onClick={() => void handleCreateBackup(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] hover:border-[#1473e6] disabled:opacity-60 px-4 py-2 text-xs font-bold"
            >
              <Database className="h-4 w-4 text-[#1473e6]" />
              {creatingMode === 'db' ? 'Sichere Datenbank...' : 'Schnell-Backup (nur DB)'}
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Upload className="h-4 w-4 text-amber-500" />
            <span>Externes Backup-ZIP wiederherstellen</span>
          </div>
          <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Lade eine heruntergeladene <code className="font-mono">.zip</code>-Sicherung hoch (z. B. nach Server-Umzug oder von USB-Platte). Vor dem Ueberschreiben wird der aktuelle Stand automatisch als <code className="font-mono">pre-restore_*.zip</code> gesichert.
          </p>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={restoreStorage}
              onChange={(e) => setRestoreStorage(e.target.checked)}
            />
            <span>Falls im Archiv enthalten, auch Cloud-Dateien, Avatare &amp; Mail-Anhaenge wiederherstellen</span>
          </label>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadAndRestore(f);
              }}
            />
            <button
              type="button"
              disabled={restoring || creatingMode !== null}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-bold shadow-sm"
            >
              <RotateCcw className={`h-4 w-4 ${restoring ? 'animate-spin' : ''}`} />
              {restoring ? 'Stelle Backup wieder her...' : 'ZIP-Backup auswaehlen & wiederherstellen'}
            </button>
          </div>
        </div>
      </div>

      {/* Liste vorhandener Backups */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
        <div className="px-4 py-3 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444] flex items-center justify-between gap-2">
          <div className="font-bold text-xs uppercase tracking-wider text-[#444444] dark:text-[#CCCCCC]">
            Vorhandene Sicherungen auf dem Server ({data?.backups.length ?? 0})
          </div>
          <span className="text-[11px] text-[#666666] dark:text-[#969696]">
            Kompatibel mit backup-cloud.bat &amp; backup-cloud.sh
          </span>
        </div>

        {loading && !data ? (
          <div className="p-8 text-center text-xs text-[#666666]">Lade Sicherungen...</div>
        ) : !data || data.backups.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#666666] dark:text-[#969696]">
            Noch keine Backup-Archive im Ordner vorhanden.
          </div>
        ) : (
          <>
            {/* MOBILE BACKUP-KARTEN (< md) */}
            <div className="md:hidden divide-y divide-[#D4D4D4] dark:divide-[#40444D]">
              {data.backups.map((b) => {
                const m = b.manifest;
                const reasonLabel =
                  m?.reason === 'scheduled'
                    ? 'Automatik'
                    : m?.reason === 'pre_restore'
                    ? 'Vorab-Schutz'
                    : 'Manuell';
                return (
                  <div key={`mob_${b.filename}`} className="p-3.5 space-y-2.5 bg-[#F4F4F4] dark:bg-[#2B2E35]">
                    <div className="font-bold font-mono text-xs break-all text-[#181818] dark:text-[#F2F2F2]">
                      {b.filename}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]">
                        {reasonLabel}
                      </span>
                      {m && (
                        <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-black/10 dark:bg-white/10">
                          {m.includeStorage ? 'DB + Dateien' : 'Nur DB'}
                        </span>
                      )}
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        {formatBytesClient(b.sizeBytes)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5A5A5A] dark:text-[#A8AEB8] flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>
                        {new Date(b.createdAt).toLocaleString('de-DE', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                      {m && (
                        <span>
                          • {m.totalDocuments} DB-Einträge
                          {m.includeStorage ? ` · ${m.storageFileCount} Dateien` : ''}
                        </span>
                      )}
                    </div>
                    {m?.note && (
                      <div className="text-[11px] italic opacity-80">„{m.note}“</div>
                    )}
                    <div className="flex items-center gap-1.5 pt-1">
                      <a
                        href={`/api/admin/backups/${encodeURIComponent(b.filename)}`}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2E3238] hover:bg-[#1E2228] text-white px-3 py-2 text-xs font-bold"
                      >
                        <Download className="h-3.5 w-3.5" /> Laden
                      </a>
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={() => void handleRestoreServerBackup(b)}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300 px-3 py-2 text-xs font-bold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBackup(b.filename)}
                        className="min-h-[40px] w-[42px] inline-flex items-center justify-center rounded-xl bg-rose-500/12 border border-rose-500/40 text-rose-600 dark:text-rose-400 shrink-0"
                        title="Backup löschen"
                        aria-label="Backup löschen"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP BACKUP-TABELLE (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#E6E6E6] dark:bg-[#2A2A2A] border-b border-[#CCCCCC] dark:border-[#444444] text-[10px] font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3A3A3]">
                <tr>
                  <th className="py-2.5 px-4">Archiv / Typ</th>
                  <th className="py-2.5 px-4">Erstellt</th>
                  <th className="py-2.5 px-4">Inhalt</th>
                  <th className="py-2.5 px-4">Groesse</th>
                  <th className="py-2.5 px-4 text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#404040]">
                {data.backups.map((b) => {
                  const m = b.manifest;
                  const reasonLabel =
                    m?.reason === 'scheduled'
                      ? 'Automatik'
                      : m?.reason === 'pre_restore'
                      ? 'Vorab-Schutz'
                      : 'Manuell';
                  return (
                    <tr key={b.filename} className="hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition">
                      <td className="py-2.5 px-4">
                        <div className="font-bold font-mono text-[11.5px]">{b.filename}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]">
                            {reasonLabel}
                          </span>
                          {m && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                              {m.includeStorage ? 'DB + Dateien' : 'Nur DB'}
                            </span>
                          )}
                          {m?.note && (
                            <span className="text-[11px] opacity-80 italic">„{m.note}“</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-semibold">
                          {new Date(b.createdAt).toLocaleString('de-DE', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </div>
                        <div className="text-[10.5px] opacity-70">
                          {m?.createdBy ? `von ${m.createdBy}` : formatRelativeLastSeen(b.createdAt)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {m ? (
                          <div>
                            <span className="font-semibold">{m.totalDocuments}</span> DB-Eintraege
                            {m.includeStorage && (
                              <span className="opacity-80"> · {m.storageFileCount} Dateien</span>
                            )}
                          </div>
                        ) : (
                          <span className="opacity-60">ZIP-Archiv</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                        {formatBytesClient(b.sizeBytes)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`/api/admin/backups/${encodeURIComponent(b.filename)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white px-2.5 py-1.5 text-[11px] font-semibold"
                            title="Backup herunterladen"
                          >
                            <Download className="h-3.5 w-3.5" /> Laden
                          </a>
                          <button
                            type="button"
                            disabled={restoring}
                            onClick={() => void handleRestoreServerBackup(b)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/60 text-amber-700 dark:text-amber-300 hover:bg-amber-600 hover:text-white px-2.5 py-1.5 text-[11px] font-semibold"
                            title="Diesen Stand wiederherstellen"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteBackup(b.filename)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                            title="Backup loeschen"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Sicherheits- & 3-2-1-Hinweis */}
      <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-4 text-xs text-sky-950 dark:text-sky-200 flex items-start gap-3">
        <Info className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <div className="font-bold">Wichtiger Sicherheitshinweis (3-2-1-Backup-Regel &amp; .env.local):</div>
          <p>
            Aus Sicherheitsgruenden ist deine Datei <code className="font-mono font-bold">.env.local</code> (JWT- &amp; Mail-Verschluesselungsschluessel) bewusst <strong>nicht</strong> im herunterladbaren Backup-ZIP enthalten. Bitte verwahre eine Kopie deiner <code className="font-mono">.env.local</code> getrennt im Passwort-Manager. Fuer vollautomatische Nacht-Backups auf eine zweite Festplatte oder USB-Platte nutze <code className="font-mono font-bold">backup-cloud.bat</code> (Windows) bzw. <code className="font-mono font-bold">backup-cloud.sh</code> (Linux).
          </p>
        </div>
      </div>
    </div>
  );
}
