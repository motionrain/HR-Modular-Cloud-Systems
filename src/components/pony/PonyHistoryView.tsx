'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Clock, Edit3,
  FileSpreadsheet, History, Printer, RefreshCw, Search,
} from 'lucide-react';
import { PonyAssignmentRecord, PonyHorseRecord, PublicUser } from '@/types';
import {
  formatCareActivitiesText, formatYmdShortDe, getWeekParityInfo,
  PONY_ABSENCE_LABELS, PONY_CARE_ACTIVITY_MAP,
} from '@/lib/pony';
import { addDaysToYmd, formatDateYmd, parseYmd } from '@/lib/shifts';
import { PonyCareDocModal } from '@/components/pony/PonyCareDocModal';

interface HistoryMember {
  _id: string;
  username: string;
  displayName: string;
  role: string;
}

interface HorseHistoryStat {
  horseId: string;
  horseName: string;
  colorHex: string;
  total: number;
  documented: number;
  lastDate: string | null;
  lastCarer: string | null;
}

interface HistoryStats {
  totalEntries: number;
  documentedCount: number;
  missingDocCount: number;
  absentCount: number;
  perHorse: HorseHistoryStat[];
  perUser: Array<{ userId: string; displayName: string; total: number; documented: number }>;
}

type PeriodPreset = '14d' | '30d' | 'month' | 'year' | 'all' | 'custom';

export function PonyHistoryView({ user }: { user: PublicUser }) {
  const todayStr = useMemo(() => formatDateYmd(new Date()), []);

  const [preset, setPreset] = useState<PeriodPreset>('30d');
  const [fromDate, setFromDate] = useState<string>(() => addDaysToYmd(formatDateYmd(new Date()), -30));
  const [toDate, setToDate] = useState<string>(() => addDaysToYmd(formatDateYmd(new Date()), 7));
  const [horseFilter, setHorseFilter] = useState<string>('all');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');

  const [entries, setEntries] = useState<PonyAssignmentRecord[]>([]);
  const [horses, setHorses] = useState<PonyHorseRecord[]>([]);
  const [members, setMembers] = useState<HistoryMember[]>([]);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [docModalEntry, setDocModalEntry] = useState<PonyAssignmentRecord | null>(null);

  const applyPreset = (p: PeriodPreset) => {
    setPreset(p);
    const now = new Date();
    const today = formatDateYmd(now);
    if (p === '14d') {
      setFromDate(addDaysToYmd(today, -14));
      setToDate(addDaysToYmd(today, 3));
    } else if (p === '30d') {
      setFromDate(addDaysToYmd(today, -30));
      setToDate(addDaysToYmd(today, 7));
    } else if (p === 'month') {
      const first = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const last = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      setFromDate(first);
      setToDate(last);
    } else if (p === 'year') {
      setFromDate(`${now.getFullYear()}-01-01`);
      setToDate(`${now.getFullYear()}-12-31`);
    } else if (p === 'all') {
      setFromDate('');
      setToDate('');
    }
  };

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams({
      horseId: horseFilter,
      userId: userFilter,
      status: statusFilter,
    });
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    if (search.trim()) params.set('q', search.trim());
    return params;
  }, [fromDate, horseFilter, search, statusFilter, toDate, userFilter]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = buildQueryParams();
      params.set('_t', String(Date.now()));
      const res = await fetch(`/api/pony/history?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Historie konnte nicht geladen werden.');
        return;
      }
      setEntries(json.entries || []);
      setHorses(json.horses || []);
      setMembers(json.members || []);
      setStats(json.stats || null);
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleExportCsv = () => {
    const params = buildQueryParams();
    window.location.href = `/api/pony/history/export?${params.toString()}`;
  };

  const handlePrintReport = () => {
    const w = window.open('', '_blank', 'width=1020,height=780');
    if (!w) return;

    const rangeLabel =
      fromDate && toDate
        ? `${formatYmdShortDe(fromDate)} bis ${formatYmdShortDe(toDate)}`
        : 'Gesamter Zeitraum';

    const rowsHtml = entries
      .map((e) => {
        const wd = parseYmd(e.date).toLocaleDateString('de-DE', { weekday: 'short' });
        const carer =
          e.careLoggedByName ||
          (e.isAbsent && e.replacementUserDisplayName
            ? `${e.replacementUserDisplayName} (Vertretung fuer ${e.userDisplayName})`
            : e.userDisplayName);
        const acts = formatCareActivitiesText(e.careActivities) || (e.careCompleted ? 'Erledigt' : '—');
        const statusTxt = e.careCompleted
          ? 'Dokumentiert'
          : e.isAbsent && !e.replacementUserId
          ? `Abwesend (${e.absenceReason ? PONY_ABSENCE_LABELS[e.absenceReason] : 'Ausfall'})`
          : 'Offen';
        return `<tr>
          <td style="white-space:nowrap">${wd}, ${formatYmdShortDe(e.date)}</td>
          <td><strong>${e.horseName}</strong></td>
          <td>${carer}</td>
          <td>${acts}</td>
          <td>${e.careNote || e.note || '—'}</td>
          <td>${statusTxt}</td>
        </tr>`;
      })
      .join('');

    w.document.write(`<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Pony-Pflege-Historie & Log</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 24px; font-size: 12px; }
  h1 { margin: 0 0 4px; font-size: 19px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 700; }
  @media print { button { display: none; } }
</style></head><body>
<div style="display:flex;justify-content:space-between;align-items:center">
  <div>
    <h1>Pony- &amp; Pferde-Pflege-Historie (Stall-Logbuch)</h1>
    <div>Zeitraum: ${rangeLabel} • Erstellt am ${new Date().toLocaleString('de-DE')} von ${user.profile.displayName || user.username}</div>
  </div>
  <button onclick="window.print()" style="padding:8px 14px;background:#1473e6;color:#fff;border:0;border-radius:6px;font-weight:bold;cursor:pointer">Drucken / Als PDF speichern</button>
</div>
<table>
  <thead>
    <tr><th>Datum</th><th>Pony</th><th>Pfleger / Benutzer</th><th>Erledigte Arbeiten</th><th>Doku / Notiz</th><th>Status</th></tr>
  </thead>
  <tbody>${rowsHtml || '<tr><td colspan="6">Keine Eintraege im Zeitraum.</td></tr>'}</tbody>
</table>
</body></html>`);
    w.document.close();
  };

  return (
    <div className="w-full space-y-4">
      {/* Kopfzeile + Export-Buttons */}
      <div className="rounded-2xl bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <History className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold">
                Pony-Pflege-Historie &amp; Stall-Logbuch
              </h2>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40">
                Nur Admin &amp; Manager
              </span>
            </div>
            <p className="text-xs text-[#555555] dark:text-[#A3A3A3]">
              Vollstaendiger Nachweis, welches Pony an welchem Tag von wem gepflegt wurde und welche Arbeiten erledigt wurden
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold shadow-sm"
          >
            <FileSpreadsheet className="h-4 w-4" /> CSV Export (Excel / GridCraft)
          </button>
          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3.5 py-2 text-xs font-bold"
          >
            <Printer className="h-4 w-4 text-[#1473e6]" /> Drucken / PDF
          </button>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="p-2 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]"
            title="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 px-4 py-2.5 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* 4 KPI-Karten */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            Eintraege im Zeitraum
          </div>
          <div className="text-2xl font-extrabold mt-1">{stats?.totalEntries ?? 0}</div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Dokumentiert &amp; Erledigt</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {stats?.documentedCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Ohne Doku (bis heute)</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {stats?.missingDocCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Abwesenheiten / Vertretungen</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {stats?.absentCount ?? 0}
          </div>
        </div>
      </div>

      {/* Pro-Pony Schnelluebersicht (Letzte dokumentierte Pflege pro Pony) */}
      {stats && stats.perHorse.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {stats.perHorse.map((ph) => (
            <button
              key={ph.horseId}
              type="button"
              onClick={() => setHorseFilter(horseFilter === ph.horseId ? 'all' : ph.horseId)}
              style={{ borderLeft: `4px solid ${ph.colorHex}` }}
              className={`text-left rounded-xl p-3 border transition shadow-sm ${
                horseFilter === ph.horseId
                  ? 'bg-[#1473e6]/15 border-[#1473e6]'
                  : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A] hover:border-[#1473e6]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-extrabold text-sm truncate">{ph.horseName}</span>
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  {ph.documented}/{ph.total}
                </span>
              </div>
              <div className="text-[11px] text-[#555555] dark:text-[#A8B0BA] mt-1 truncate">
                {ph.lastDate
                  ? `Zuletzt: ${formatYmdShortDe(ph.lastDate)} (${ph.lastCarer})`
                  : 'Noch keine Doku'}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Filterleiste */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 space-y-3 shadow-sm text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['14d', 'Letzte 14 Tage'],
                ['30d', 'Letzte 30 Tage'],
                ['month', 'Dieser Monat'],
                ['year', 'Dieses Jahr'],
                ['all', 'Alle Eintraege'],
              ] as Array<[PeriodPreset, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`px-2.5 py-1 rounded-lg font-bold border transition ${
                  preset === id
                    ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                    : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4E4E4E]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 font-semibold">
              <span>Von:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-1 font-semibold">
              <span>Bis:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setPreset('custom');
                  setToDate(e.target.value);
                }}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nach Pony, Benutzer, Arbeit oder Notiz suchen..."
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] pl-8 pr-3 py-1.5 outline-none focus:border-[#1473e6]"
            />
          </div>

          <select
            value={horseFilter}
            onChange={(e) => setHorseFilter(e.target.value)}
            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
          >
            <option value="all">Alle Ponys / Pferde</option>
            {horses.map((h) => (
              <option key={h._id} value={h._id}>
                {h.name}
              </option>
            ))}
          </select>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
          >
            <option value="all">Alle Benutzer</option>
            {members.map((m) => (
              <option key={m._id} value={m._id}>
                {m.displayName} (@{m.username})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
          >
            <option value="all">Alle Status</option>
            <option value="documented">Nur dokumentiert (Erledigt)</option>
            <option value="issue">Nur Auffaelligkeiten / Vorfaelle</option>
            <option value="pending_doc">Noch ohne Doku</option>
            <option value="absent">Abwesend / Vertreten</option>
          </select>
        </div>
      </div>

      {/* Historie-Tabelle */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-xs text-[#666666] dark:text-[#969696]">
              Lade Pflege-Historie...
            </div>
          ) : entries.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <ClipboardCheck className="h-10 w-10 mx-auto text-[#888888] opacity-50" />
              <p className="text-sm font-bold">Keine Eintraege fuer diesen Filter gefunden.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#B8B8B8] dark:border-[#444444] text-[10px] font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3A3A3]">
                <tr>
                  <th className="py-2.5 px-3">Datum &amp; Woche</th>
                  <th className="py-2.5 px-3">Pony / Pferd</th>
                  <th className="py-2.5 px-3">Pfleger / Benutzer</th>
                  <th className="py-2.5 px-3">Erledigte Arbeiten (Doku)</th>
                  <th className="py-2.5 px-3">Notiz / Besonderheiten</th>
                  <th className="py-2.5 px-3">Status &amp; Zeitstempel</th>
                  <th className="py-2.5 px-3 text-right">Doku</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#404040]">
                {entries.map((e) => {
                  const parity = getWeekParityInfo(e.date);
                  const wd = parseYmd(e.date).toLocaleDateString('de-DE', { weekday: 'short' });
                  const horseColor = horses.find((h) => h._id === e.horseId)?.colorHex || '#1473e6';
                  const isPastUndoc =
                    !e.careCompleted && e.date <= todayStr && !(e.isAbsent && !e.replacementUserId);

                  return (
                    <tr
                      key={e._id}
                      className="hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition align-top"
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-bold">
                          {wd}, {formatYmdShortDe(e.date)}
                        </div>
                        <div className="text-[10px] opacity-70">{parity.shortLabel}</div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 font-extrabold text-xs px-2 py-0.5 rounded-md text-white"
                          style={{ backgroundColor: horseColor }}
                        >
                          {e.horseName}
                        </span>

                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-bold">{e.userDisplayName}</div>
                        {e.isAbsent && e.replacementUserDisplayName && (
                          <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            Vertreten durch: {e.replacementUserDisplayName}
                          </div>
                        )}
                        {e.isAbsent && !e.replacementUserDisplayName && (
                          <div className="text-[11px] font-bold text-rose-500">
                            Ausfall ({e.absenceReason ? PONY_ABSENCE_LABELS[e.absenceReason] : 'Abwesend'})
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 max-w-[280px]">
                        {e.careActivities && e.careActivities.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {e.careActivities.map((ak) => {
                              const meta = PONY_CARE_ACTIVITY_MAP[ak];
                              return (
                                <span
                                  key={ak}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/35"
                                >
                                  <span>{meta?.emoji || '✓'}</span>
                                  <span>{meta?.label || ak}</span>
                                </span>
                              );
                            })}
                          </div>
                        ) : e.careCompleted ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Als erledigt markiert
                          </span>
                        ) : (
                          <span className="text-[11px] opacity-55 italic">Noch nicht dokumentiert</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 max-w-[260px] space-y-1">
                        {e.careHasIssue && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                            <AlertTriangle className="h-3 w-3" /> Besonderheit / Vorfall
                          </span>
                        )}
                        {e.careNote ? (
                          <div className={`text-xs font-medium ${e.careHasIssue ? 'text-rose-700 dark:text-rose-300 font-bold' : 'text-[#1E1E1E] dark:text-[#F0F0F0]'}`}>
                            „{e.careNote}“
                          </div>
                        ) : e.note ? (
                          <div className="text-[11px] opacity-75">{e.note}</div>
                        ) : (
                          <span className="opacity-45">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {e.careCompleted ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                              <CheckCircle2 className="h-3 w-3" /> Dokumentiert
                            </span>
                            {e.careLoggedAt && (
                              <div className="text-[10px] opacity-75">
                                {new Date(e.careLoggedAt).toLocaleString('de-DE', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}
                                {e.careLoggedByName ? ` • ${e.careLoggedByName}` : ''}
                              </div>
                            )}
                          </div>
                        ) : isPastUndoc ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                            <Clock className="h-3 w-3" /> Keine Doku
                          </span>
                        ) : e.isAbsent && !e.replacementUserId ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300">
                            Ausfall
                          </span>
                        ) : (
                          <span className="text-[10px] opacity-70 font-semibold">Geplant</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDocModalEntry(e)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-emerald-500 px-2.5 py-1 text-[11px] font-semibold"
                          title="Pflege-Dokumentation einsehen oder bearbeiten"
                        >
                          <Edit3 className="h-3 w-3" /> Doku
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {docModalEntry && (
        <PonyCareDocModal
          entry={docModalEntry}
          onSaved={() => {
            setDocModalEntry(null);
            void loadHistory();
          }}
          onClose={() => setDocModalEntry(null)}
        />
      )}
    </div>
  );
}
