'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Clock, Edit3,
  FileSpreadsheet, History, Printer, RefreshCw, Search,
} from 'lucide-react';
import { PonyAssignmentRecord, PonyHorseRecord, PublicUser } from '@/types';
import {
  formatCareActivitiesGrouped,
  formatYmdShortDe,
  getWeekParityInfo,
  PONY_ABSENCE_LABELS,
  PONY_CARE_MOOD_MAP,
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
  issueCount?: number;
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

  // Klare, ruhige, hochkontrastreiche Druck- & PDF-Ansicht (NICHT bunt ueberladen!)
  const handlePrintReport = () => {
    const w = window.open('', '_blank', 'width=1160,height=820');
    if (!w) return;

    const esc = (str: string) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rangeLabel =
      fromDate && toDate
        ? `${formatYmdShortDe(fromDate)} – ${formatYmdShortDe(toDate)}`
        : 'Gesamter Zeitraum';

    const issueTotal = entries.filter((x) => x.careHasIssue).length;
    const docTotal = entries.filter((x) => x.careCompleted).length;
    const missingTotal = entries.filter(
      (x) => !x.careCompleted && x.date <= todayStr && !(x.isAbsent && !x.replacementUserId)
    ).length;

    const rowsHtml = entries
      .map((e, idx) => {
        const parity = getWeekParityInfo(e.date);
        const wd = parseYmd(e.date).toLocaleDateString('de-DE', { weekday: 'short' });
        const horseColor = horses.find((h) => h._id === e.horseId)?.colorHex || '#334155';
        const isUnreplacedAbsence = Boolean(e.isAbsent && !e.replacementUserId);
        const isPastUndoc = !e.careCompleted && e.date <= todayStr && !isUnreplacedAbsence;
        const isIssue = Boolean(e.careHasIssue);

        // Pfleger (exakt derselbe wie in der Historie-Uebersicht)
        let carerHtml = `<strong>${esc(e.userDisplayName)}</strong>`;
        if (e.isAbsent && e.replacementUserDisplayName) {
          carerHtml += `<div class="sub">↳ Vertr.: ${esc(e.replacementUserDisplayName)}</div>`;
        } else if (isUnreplacedAbsence) {
          const rTxt = e.absenceReason ? PONY_ABSENCE_LABELS[e.absenceReason] : 'Abwesend';
          carerHtml += `<div class="sub-err">✖ Ausfall (${esc(rTxt)})</div>`;
        }

        // Arbeiten als sauberer, kompakter Klartext (keine bunten Pill-Bloecke!)
        const groupedActs = formatCareActivitiesGrouped(e.careActivities);
        const actsHtml = groupedActs
          ? esc(groupedActs)
          : e.careCompleted
          ? 'Als erledigt markiert'
          : '<span class="muted">—</span>';

        // Stimmung (ruhig, klar lesbar)
        const moodMeta = e.careMood ? PONY_CARE_MOOD_MAP[e.careMood] : null;
        const moodBad = e.careMood === 'nicht_gut' || e.careMood === 'unzufrieden';
        const moodHtml = moodMeta
          ? `<span class="${moodBad ? 'mood-warn' : ''}">${moodMeta.emoji} ${esc(moodMeta.label)}</span>`
          : '<span class="muted">—</span>';

        // Notiz / Vorfall (nur echte Vorfaelle werden ruhig in Rot hervorgehoben!)
        let noteHtml = '<span class="muted">—</span>';
        if (isIssue) {
          noteHtml = `<span class="issue-tag">⚠ VORFALL:</span> <strong class="issue-text">${esc(e.careNote || e.note || 'Besonderheit gemeldet')}</strong>`;
        } else if (e.careNote) {
          noteHtml = esc(e.careNote);
        } else if (e.note) {
          noteHtml = `<span class="muted">${esc(e.note)}</span>`;
        }

        // Status & Zeitstempel (schlicht & kompakt)
        let statusHtml = '<span class="muted">Geplant</span>';
        if (e.careCompleted) {
          const ts = e.careLoggedAt
            ? new Date(e.careLoggedAt).toLocaleString('de-DE', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';
          const by = e.careLoggedByName ? ` · ${esc(e.careLoggedByName)}` : '';
          statusHtml =
            (isIssue
              ? '<strong class="issue-text">⚠ Vorfall</strong>'
              : '<strong>✓ Erledigt</strong>') +
            (ts ? `<div class="sub">${esc(ts)}${by}</div>` : '');
        } else if (isPastUndoc) {
          statusHtml = '<span class="warn-text">Offen</span>';
        } else if (isUnreplacedAbsence) {
          statusHtml = '<strong class="issue-text">✖ Ausfall</strong>';
        }

        const rowClass = isIssue
          ? 'row-issue'
          : isUnreplacedAbsence
          ? 'row-absent'
          : idx % 2 === 1
          ? 'row-alt'
          : '';

        return `<tr class="${rowClass}">
          <td class="nowrap"><strong>${esc(wd)}, ${esc(formatYmdShortDe(e.date))}</strong><div class="sub">KW ${parity.kw} (${parity.code})</div></td>
          <td class="nowrap"><span class="dot" style="background:${esc(horseColor)}"></span><strong>${esc(e.horseName)}</strong></td>
          <td class="nowrap">${carerHtml}</td>
          <td>${actsHtml}</td>
          <td class="nowrap">${moodHtml}</td>
          <td>${noteHtml}</td>
          <td class="nowrap">${statusHtml}</td>
        </tr>`;
      })
      .join('');

    w.document.write(`<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Stall-Logbuch &amp; Pflege-Historie</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color: #111827; padding: 18px; font-size: 10px; line-height: 1.35; margin: 0; background: #ffffff; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1f2937; padding-bottom: 8px; margin-bottom: 10px; }
  h1 { margin: 0; font-size: 16px; letter-spacing: -0.01em; color: #111827; }
  .meta { color: #4b5563; font-size: 10px; margin-top: 2px; }
  .summary { display: flex; gap: 16px; font-size: 10.5px; color: #374151; margin-bottom: 10px; padding: 5px 10px; background: #f9fafb; border: 1px solid #d1d5db; border-radius: 4px; }
  .summary strong { color: #111827; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #d1d5db; border-right: 1px solid #e5e7eb; padding: 4px 7px; text-align: left; vertical-align: top; }
  th:last-child, td:last-child { border-right: 0; }
  th { background: #f3f4f6; border-top: 1px solid #9ca3af; border-bottom: 1.5px solid #4b5563; font-weight: 700; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.03em; color: #1f2937; }
  tr { break-inside: avoid; }
  .row-alt { background: #fafafa; }
  .row-issue { background: #fef2f2 !important; box-shadow: inset 3px 0 0 #b91c1c; }
  .row-absent { background: #fff5f5 !important; }
  .nowrap { white-space: nowrap; }
  .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }
  .sub { font-size: 8.5px; color: #6b7280; margin-top: 1px; }
  .sub-err { font-size: 8.5px; color: #b91c1c; font-weight: 700; margin-top: 1px; }
  .muted { color: #9ca3af; }
  .issue-tag { font-weight: 800; color: #b91c1c; }
  .issue-text { color: #991b1b; }
  .warn-text { color: #92400e; font-weight: 600; }
  .mood-warn { color: #b45309; font-weight: 700; }
  .print-btn { padding: 7px 14px; background: #1f2937; color: #fff; border: 0; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 11px; }
  .footer-spacer td { border: 0 !important; height: 28px; padding: 0 !important; background: transparent !important; }
  .print-footer { margin-top: 18px; padding-top: 6px; border-top: 1px solid #cbd5e1; text-align: center; font-size: 8.8px; color: #4b5563; letter-spacing: 0.01em; background: #ffffff; }
  .print-footer strong { color: #1f2937; }
  @media print {
    body { padding: 0; }
    .no-print { display: none !important; }
    .print-footer { position: fixed; bottom: 0; left: 0; right: 0; margin-top: 0; padding: 5px 0 1px; background: #ffffff; }
  }
</style></head><body>
<div class="head">
  <div>
    <h1>Pony- &amp; Pferde-Pflege-Historie (Stall-Logbuch)</h1>
    <div class="meta">Zeitraum: <strong>${esc(rangeLabel)}</strong> · Erstellt am ${esc(new Date().toLocaleString('de-DE'))} von ${esc(user.profile.displayName || user.username)}</div>
  </div>
  <button class="print-btn no-print" onclick="window.print()">Drucken / Als PDF speichern</button>
</div>

<div class="summary">
  <span>Einträge: <strong>${entries.length}</strong></span>
  <span>Erledigt &amp; Dokumentiert: <strong>${docTotal}</strong></span>
  <span>Offen (bis heute): <strong>${missingTotal}</strong></span>
  <span>Vorfälle / Besonderheiten: <strong class="${issueTotal > 0 ? 'issue-text' : ''}">${issueTotal}</strong></span>
</div>

<table>
  <thead>
    <tr>
      <th style="width:11%">Datum</th>
      <th style="width:10%">Pony</th>
      <th style="width:13%">Pfleger</th>
      <th style="width:27%">Erledigte Arbeiten</th>
      <th style="width:11%">Stimmung</th>
      <th style="width:18%">Notiz / Vorfall</th>
      <th style="width:10%">Status</th>
    </tr>
  </thead>
  <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;padding:14px">Keine Einträge im ausgewählten Zeitraum.</td></tr>'}</tbody>
  <tfoot><tr class="footer-spacer"><td colspan="7"></td></tr></tfoot>
</table>

<div class="print-footer">
  <strong>HR Modular Cloud System &copy; Hans Richter</strong> &nbsp;&ndash;&nbsp; Support E-Mail: hgr3dsm@googlemail.com / hgr3d@mail.de &nbsp;&ndash;&nbsp; Mobile: 0176 867 269 49 &nbsp;&middot;&nbsp; Kontaktieren Sie mich für Verbesserungsvorschläge
</div>
</body></html>`);
    w.document.close();
  };

  return (
    <div className="w-full space-y-3.5">
      {/* Kopfzeile + Export-Buttons */}
      <div className="rounded-2xl bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <History className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold">
                Pony-Pflege-Historie &amp; Stall-Logbuch
              </h2>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40">
                Nur Admin &amp; Manager
              </span>
            </div>
            <p className="text-xs text-[#555555] dark:text-[#A3A3A3]">
              Kompakte Übersicht aller Pflege-Dokus, Stimmungen &amp; Vorfälle mit sauberem PDF- &amp; CSV-Export
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-bold shadow-sm"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Export
          </button>
          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3 py-1.5 text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5 text-[#1473e6]" /> Drucken / PDF
          </button>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="p-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]"
            title="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 px-4 py-2 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Kompakte KPI-Leiste + Pro-Pony Schnellfilter */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">Einträge</div>
          <div className="text-xl font-extrabold">{stats?.totalEntries ?? 0}</div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Dokumentiert</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {stats?.documentedCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Ohne Doku (bis heute)</span>
            <Clock className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
            {stats?.missingDocCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Vorfälle / Ausfälle</span>
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
          </div>
          <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400">
            {stats?.issueCount ?? 0} / {stats?.absentCount ?? 0}
          </div>
        </div>
      </div>

      {/* Pro-Pony Schnellfilter */}
      {stats && stats.perHorse.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {stats.perHorse.map((ph) => (
            <button
              key={ph.horseId}
              type="button"
              onClick={() => setHorseFilter(horseFilter === ph.horseId ? 'all' : ph.horseId)}
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 border text-xs transition ${
                horseFilter === ph.horseId
                  ? 'bg-[#1473e6]/15 border-[#1473e6] font-extrabold'
                  : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A] hover:border-[#1473e6]'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: ph.colorHex }}
              />
              <span className="font-bold">{ph.horseName}</span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                {ph.documented}/{ph.total}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Filterleiste */}
      <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['14d', '14 Tage'],
                ['30d', '30 Tage'],
                ['month', 'Monat'],
                ['year', 'Jahr'],
                ['all', 'Alle'],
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
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suchen (Pony, Pfleger, Arbeit, Stimmung, Notiz)..."
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] pl-8 pr-3 py-1.5 outline-none focus:border-[#1473e6]"
            />
          </div>

          <select
            value={horseFilter}
            onChange={(e) => setHorseFilter(e.target.value)}
            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
          >
            <option value="all">Alle Ponys &amp; Fütterung</option>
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
                {m.displayName}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
          >
            <option value="all">Alle Status</option>
            <option value="documented">Dokumentiert</option>
            <option value="issue">Nur Vorfälle / Besonderheiten</option>
            <option value="pending_doc">Noch ohne Doku</option>
            <option value="absent">Abwesend / Vertreten</option>
          </select>
        </div>
      </div>

      {/* Kompakte, klar lesbare Historie-Tabelle */}
      <div className="rounded-xl bg-[#EDEDED] dark:bg-[#2C2F36] border border-[#B8B8B8] dark:border-[#464C56] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#666666] dark:text-[#969696]">
              Lade Pflege-Historie...
            </div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <ClipboardCheck className="h-9 w-9 mx-auto text-[#888888] opacity-50" />
              <p className="text-sm font-bold">Keine Einträge für diesen Filter gefunden.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#DFDFDF] dark:bg-[#23262C] border-b border-[#B8B8B8] dark:border-[#444A54] text-[10px] font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3ABB5]">
                <tr>
                  <th className="py-2 px-2.5">Datum</th>
                  <th className="py-2 px-2.5">Pony</th>
                  <th className="py-2 px-2.5">Pfleger</th>
                  <th className="py-2 px-2.5">Erledigte Arbeiten</th>
                  <th className="py-2 px-2.5">Stimmung</th>
                  <th className="py-2 px-2.5">Notiz / Vorfall</th>
                  <th className="py-2 px-2.5">Status</th>
                  <th className="py-2 px-2.5 text-right">Doku</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#3B404A]">
                {entries.map((e) => {
                  const parity = getWeekParityInfo(e.date);
                  const wd = parseYmd(e.date).toLocaleDateString('de-DE', { weekday: 'short' });
                  const horseColor = horses.find((h) => h._id === e.horseId)?.colorHex || '#1473e6';
                  const isUnreplacedAbsence = Boolean(e.isAbsent && !e.replacementUserId);
                  const isPastUndoc = !e.careCompleted && e.date <= todayStr && !isUnreplacedAbsence;
                  const groupedActs = formatCareActivitiesGrouped(e.careActivities);
                  const moodMeta = e.careMood ? PONY_CARE_MOOD_MAP[e.careMood] : null;

                  return (
                    <tr
                      key={e._id}
                      className={`transition align-middle ${
                        e.careHasIssue
                          ? 'bg-rose-500/10 hover:bg-rose-500/15 border-l-4 border-l-rose-600'
                          : isUnreplacedAbsence
                          ? 'bg-rose-500/[0.05] hover:bg-rose-500/10 border-l-4 border-l-rose-400'
                          : 'hover:bg-[#E2E2E2] dark:hover:bg-[#353A44]'
                      }`}
                    >
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="font-bold text-[#1A1A1A] dark:text-[#F3F4F6]">
                          {wd}, {formatYmdShortDe(e.date)}
                        </div>
                        <div className="text-[10px] opacity-65">KW {parity.kw} ({parity.code})</div>
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1A1A1A] dark:text-white">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: horseColor }}
                          />
                          <span>{e.horseName}</span>
                        </span>
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="font-semibold text-[#1E1E1E] dark:text-[#EFEFEF]">
                          {e.userDisplayName}
                        </div>
                        {e.isAbsent && e.replacementUserDisplayName && (
                          <div className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                            ↳ Vertr.: {e.replacementUserDisplayName}
                          </div>
                        )}
                        {isUnreplacedAbsence && (
                          <div className="text-[10.5px] font-bold text-rose-500">
                            Ausfall ({e.absenceReason ? PONY_ABSENCE_LABELS[e.absenceReason] : 'Abwesend'})
                          </div>
                        )}
                      </td>

                      <td className="py-1.5 px-2.5 max-w-[320px]">
                        {groupedActs ? (
                          <div className="text-xs text-[#242424] dark:text-[#E2E6EC] leading-snug">
                            {groupedActs}
                          </div>
                        ) : e.careCompleted ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Erledigt
                          </span>
                        ) : (
                          <span className="text-[11px] opacity-45">—</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        {moodMeta ? (
                          <span className={`inline-flex items-center gap-1 font-bold text-xs ${moodMeta.textCls}`}>
                            <span>{moodMeta.emoji}</span>
                            <span>{moodMeta.shortLabel}</span>
                          </span>
                        ) : (
                          <span className="opacity-40">—</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2.5 max-w-[240px]">
                        {e.careHasIssue ? (
                          <div className="text-xs leading-snug">
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-600 dark:text-rose-400 mr-1">
                              <AlertTriangle className="h-3 w-3 shrink-0" /> VORFALL:
                            </span>
                            <span className="font-bold text-rose-700 dark:text-rose-200">
                              {e.careNote || e.note || 'Besonderheit'}
                            </span>
                          </div>
                        ) : e.careNote ? (
                          <div className="text-xs text-[#333333] dark:text-[#D5DBE3] truncate" title={e.careNote}>
                            {e.careNote}
                          </div>
                        ) : e.note ? (
                          <div className="text-[11px] opacity-70 truncate" title={e.note}>
                            {e.note}
                          </div>
                        ) : (
                          <span className="opacity-40">—</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        {e.careCompleted ? (
                          <div>
                            <span
                              className={`font-bold ${
                                e.careHasIssue
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {e.careHasIssue ? '⚠ Vorfall' : '✓ Erledigt'}
                            </span>
                            {e.careLoggedAt && (
                              <div className="text-[10px] opacity-65">
                                {new Date(e.careLoggedAt).toLocaleString('de-DE', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                                {e.careLoggedByName ? ` · ${e.careLoggedByName}` : ''}
                              </div>
                            )}
                          </div>
                        ) : isPastUndoc ? (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">Offen</span>
                        ) : isUnreplacedAbsence ? (
                          <span className="text-rose-600 dark:text-rose-400 font-bold">Ausfall</span>
                        ) : (
                          <span className="opacity-60">Geplant</span>
                        )}
                      </td>

                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDocModalEntry(e)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#505662] hover:border-emerald-500 px-2 py-1 text-[11px] font-semibold"
                          title="Pflege-Doku bearbeiten"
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
