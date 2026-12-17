'use client';

import React, { useMemo, useState } from 'react';
import { X, Printer, FileSpreadsheet, CheckCircle2, Users, Calendar as CalIcon } from 'lucide-react';
import { ShiftEventRecord, ShiftRecord } from '@/types';
import {
  enumerateDatesBetween,
  formatEventDateRangeDe,
  formatMinutesAsHours,
  formatYmdWeekdayDe,
  getShiftSlotStats,
  getUserSlotLabels,
} from '@/lib/shifts';
import { EventMemberItem } from '@/components/shifts/EventShiftModal';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes('"') || s.includes(';') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function EventPrintModal({
  event,
  shifts,
  members,
  canManage,
  onClose,
}: {
  event: ShiftEventRecord;
  shifts: ShiftRecord[];
  members: EventMemberItem[];
  canManage: boolean;
  onClose: () => void;
}) {
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [includeByArea, setIncludeByArea] = useState(true);
  const [includeBlankLines, setIncludeBlankLines] = useState(true);
  const [includeHelperSummary, setIncludeHelperSummary] = useState(true);
  const [includePhones, setIncludePhones] = useState(false);

  const memberMap = useMemo(() => new Map(members.map((m) => [m._id, m])), [members]);

  const availableDates = useMemo(() => {
    const set = new Set<string>(enumerateDatesBetween(event.startDate, event.endDate));
    for (const s of shifts) set.add(s.date);
    return Array.from(set).sort();
  }, [event.startDate, event.endDate, shifts]);

  const filteredShifts = useMemo(() => {
    const base =
      selectedDate === 'all' ? shifts : shifts.filter((s) => s.date === selectedDate);
    return [...base].sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
    );
  }, [shifts, selectedDate]);

  const groupedAreas = useMemo(() => {
    const areas = [...(event.areas || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const list = areas.map((area) => ({
      id: area.id,
      name: area.name,
      colorHex: area.colorHex,
      description: area.description || '',
      shifts: filteredShifts.filter((s) => s.areaId === area.id),
    }));
    const knownIds = new Set(areas.map((a) => a.id));
    const unassigned = filteredShifts.filter((s) => !s.areaId || !knownIds.has(s.areaId));
    if (unassigned.length > 0) {
      list.push({
        id: '__other__',
        name: 'Weitere Schichten',
        colorHex: '#64748b',
        description: '',
        shifts: unassigned,
      });
    }
    return list.filter((g) => g.shifts.length > 0 || selectedDate === 'all');
  }, [event.areas, filteredShifts, selectedDate]);

  const helperOverview = useMemo(() => {
    const byUser = new Map<
      string,
      {
        userId: string;
        name: string;
        phone: string;
        totalMinutes: number;
        entries: Array<{
          date: string;
          startTime: string;
          endTime: string;
          areaName: string;
          slotLabels: string[];
          title: string;
          pending: boolean;
        }>;
      }
    >();

    for (const s of filteredShifts) {
      const pendingSet = new Set(s.pendingAssigneeIds || []);
      for (const uid of s.assigneeIds || []) {
        const m = memberMap.get(uid);
        const rec = byUser.get(uid) || {
          userId: uid,
          name: m?.displayName || 'Unbekannt',
          phone: m?.phone || '',
          totalMinutes: 0,
          entries: [],
        };
        rec.totalMinutes += s.durationMinutes || 0;
        rec.entries.push({
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          areaName: s.areaName || s.categoryName || 'Bereich',
          slotLabels: getUserSlotLabels(s, uid),
          title: s.title,
          pending: pendingSet.has(uid),
        });
        byUser.set(uid, rec);
      }
    }

    return Array.from(byUser.values())
      .map((u) => ({
        ...u,
        entries: u.entries.sort(
          (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [filteredShifts, memberMap]);

  const stats = useMemo(() => {
    let totalRequired = 0;
    let totalFilled = 0;
    let openSpots = 0;
    for (const s of filteredShifts) {
      const st = getShiftSlotStats(s);
      totalFilled += st.filled;
      totalRequired += st.capacity;
      openSpots += st.openSpots;
    }
    return {
      shiftsCount: filteredShifts.length,
      totalFilled,
      totalRequired,
      openSpots,
      uniqueHelpers: helperOverview.length,
    };
  }, [filteredShifts, helperOverview]);

  const handlePrint = () => {
    const printDate = new Date().toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const isMultiDay = availableDates.length > 1 && selectedDate === 'all';

    let areaBlocksHtml = '';
    if (includeByArea) {
      for (const area of groupedAreas) {
        let rowsHtml = '';
        if (area.shifts.length === 0) {
          rowsHtml = `<tr><td colspan="4" class="muted">Keine Schichten in diesem Bereich angelegt.</td></tr>`;
        } else {
          for (const s of area.shifts) {
            const pendingSet = new Set(s.pendingAssigneeIds || []);
            const st = getShiftSlotStats(s);
            const slots = Array.isArray(s.roleSlots) ? s.roleSlots : [];

            let helpersCellHtml = '';
            if (slots.length > 0) {
              const slotLines = slots.map((sl) => {
                const slAssignees = (sl.assigneeIds || []).map((uid) => {
                  const m = memberMap.get(uid);
                  const name = m?.displayName || 'Unbekannt';
                  const phoneTxt = includePhones && canManage && m?.phone ? ` (${m.phone})` : '';
                  const pendingTag = pendingSet.has(uid)
                    ? ' <span class="pending">[Eltern-OK offen]</span>'
                    : '';
                  return `<span class="helper-pill">${escapeHtml(name + phoneTxt)}${pendingTag}</span>`;
                });
                const slMax = typeof sl.maxHelpers === 'number' ? sl.maxHelpers : 1;
                const slOpen = slMax > 0 ? Math.max(0, slMax - slAssignees.length) : 0;
                if (includeBlankLines && slOpen > 0) {
                  for (let k = 0; k < slOpen; k++) {
                    slAssignees.push(`<span class="blank-line">__________________</span>`);
                  }
                } else if (slAssignees.length === 0 && !includeBlankLines) {
                  slAssignees.push(`<span class="muted">Offen</span>`);
                }
                return `<div class="slot-row"><strong class="slot-label">${escapeHtml(sl.label)}:</strong> ${slAssignees.join(' ')}</div>`;
              });
              helpersCellHtml = slotLines.join('');
            } else {
              const assignees = (s.assigneeIds || []).map((uid) => {
                const m = memberMap.get(uid);
                const name = m?.displayName || 'Unbekannt';
                const phoneTxt = includePhones && canManage && m?.phone ? ` (${m.phone})` : '';
                const pendingTag = pendingSet.has(uid)
                  ? ' <span class="pending">[Eltern-OK offen]</span>'
                  : '';
                return `<span class="helper-pill">${escapeHtml(name + phoneTxt)}${pendingTag}</span>`;
              });
              if (includeBlankLines && st.openSpots > 0) {
                for (let k = 0; k < st.openSpots; k++) {
                  assignees.push(`<span class="blank-line">______________________</span>`);
                }
              } else if (assignees.length === 0 && !includeBlankLines) {
                assignees.push(`<span class="muted">Noch offen</span>`);
              }
              helpersCellHtml = assignees.join(' ');
            }

            const capacityLabel =
              st.capacity > 0
                ? `${st.filled} / ${st.capacity}`
                : `${st.filled} (offen)`;
            const capacityCls = st.isFull ? 'cap-full' : 'cap-open';

            const showSubTitle =
              s.title && s.title.trim().toLowerCase() !== area.name.trim().toLowerCase();

            rowsHtml += `
              <tr>
                <td class="col-time">
                  ${isMultiDay ? `<div class="date-tag">${escapeHtml(formatYmdWeekdayDe(s.date))}</div>` : ''}
                  <strong>${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)}</strong>
                </td>
                <td class="col-shift">
                  <div class="shift-name">${escapeHtml(showSubTitle ? s.title : area.name)}</div>
                  ${s.description ? `<div class="shift-note">${escapeHtml(s.description)}</div>` : ''}
                </td>
                <td class="col-cap"><span class="cap-badge ${capacityCls}">${escapeHtml(capacityLabel)}</span></td>
                <td class="col-helpers">${helpersCellHtml}</td>
              </tr>
            `;
          }
        }

        areaBlocksHtml += `
          <section class="area-card">
            <div class="area-header" style="border-left: 6px solid ${escapeHtml(area.colorHex)};">
              <div>
                <span class="area-title">${escapeHtml(area.name)}</span>
                ${area.description ? `<span class="area-desc"> — ${escapeHtml(area.description)}</span>` : ''}
              </div>
              <span class="area-count">${area.shifts.length} Schicht(en)</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="width: 17%;">Zeit</th>
                  <th style="width: 21%;">Schicht / Aufgabe</th>
                  <th style="width: 11%;">Besetzt</th>
                  <th style="width: 51%;">Eingeteilte Helfer / Posten</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </section>
        `;
      }
    }

    let helperSummaryHtml = '';
    if (includeHelperSummary && helperOverview.length > 0) {
      const hRows = helperOverview
        .map((h) => {
          const shiftItems = h.entries
            .map((e) => {
              const dt = isMultiDay ? `${formatYmdWeekdayDe(e.date)} ` : '';
              const slotTxt = e.slotLabels.length > 0 ? ` (${escapeHtml(e.slotLabels.join(', '))})` : '';
              return `${dt}${e.startTime}–${e.endTime} <strong>${escapeHtml(e.areaName)}</strong>${slotTxt}${e.pending ? ' <em>(Eltern-OK offen)</em>' : ''}`;
            })
            .join('<br/>');
          return `
            <tr>
              <td><strong>${escapeHtml(h.name)}</strong>${includePhones && canManage && h.phone ? `<div class="muted">${escapeHtml(h.phone)}</div>` : ''}</td>
              <td style="text-align:center;">${h.entries.length}</td>
              <td style="text-align:center;">${escapeHtml(formatMinutesAsHours(h.totalMinutes))}</td>
              <td>${shiftItems}</td>
            </tr>
          `;
        })
        .join('');

      helperSummaryHtml = `
        <section class="summary-section">
          <h2>Helfer-Übersicht A–Z (${helperOverview.length} Helfer)</h2>
          <table>
            <thead>
              <tr>
                <th style="width: 24%;">Helfer</th>
                <th style="width: 10%; text-align:center;">Schichten</th>
                <th style="width: 12%; text-align:center;">Stunden</th>
                <th style="width: 54%;">Einsätze (Zeit, Bereich &amp; Posten)</th>
              </tr>
            </thead>
            <tbody>${hRows}</tbody>
          </table>
        </section>
      `;
    }

    const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<title>Einsatzplan – ${escapeHtml(event.title)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    color: #18181b;
    font-size: 11px;
    line-height: 1.4;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .doc-header {
    border-bottom: 2.5px solid ${escapeHtml(event.colorHex || '#16a34a')};
    padding-bottom: 10px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }
  .doc-title { font-size: 20px; font-weight: 800; margin: 0 0 4px 0; }
  .doc-meta { font-size: 11.5px; color: #3f3f46; }
  .doc-desc { margin-top: 6px; font-size: 11px; color: #52525b; background: #f4f4f5; padding: 6px 8px; border-radius: 6px; }
  .kpi-box {
    text-align: right;
    font-size: 11px;
    background: #f4f4f5;
    padding: 7px 10px;
    border-radius: 8px;
    white-space: nowrap;
  }
  .area-card {
    margin-bottom: 14px;
    break-inside: avoid;
    border: 1px solid #d4d4d8;
    border-radius: 8px;
    overflow: hidden;
  }
  .area-header {
    background: #f4f4f5;
    padding: 7px 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid #d4d4d8;
  }
  .area-title { font-size: 13px; font-weight: 800; }
  .area-desc { font-size: 10.5px; color: #52525b; }
  .area-count { font-size: 10.5px; font-weight: 700; color: #52525b; }
  table { width: 100%; border-collapse: collapse; }
  th {
    text-align: left;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #52525b;
    background: #fafafa;
    padding: 5px 8px;
    border-bottom: 1px solid #e4e4e7;
  }
  td {
    padding: 6px 8px;
    border-bottom: 1px solid #e4e4e7;
    vertical-align: top;
  }
  tr:last-child td { border-bottom: none; }
  .date-tag { font-size: 9.5px; color: #52525b; font-weight: 600; }
  .shift-name { font-weight: 700; }
  .shift-note { font-size: 10px; color: #52525b; margin-top: 2px; }
  .slot-row { margin-bottom: 4px; }
  .slot-row:last-child { margin-bottom: 0; }
  .slot-label { display: inline-block; min-width: 78px; color: #27272a; }
  .cap-badge {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
  }
  .cap-full { background: #dcfce7; color: #166534; }
  .cap-open { background: #fef3c7; color: #92400e; }
  .helper-pill {
    display: inline-block;
    background: #eef2ff;
    border: 1px solid #c7d2fe;
    color: #1e1b4b;
    padding: 2px 7px;
    border-radius: 5px;
    font-weight: 600;
    margin: 1px 4px 2px 0;
  }
  .pending { color: #b45309; font-weight: 700; font-size: 9.5px; }
  .blank-line {
    display: inline-block;
    color: #71717a;
    margin: 2px 6px 2px 0;
    font-family: monospace;
  }
  .muted { color: #71717a; font-style: italic; }
  .summary-section { margin-top: 18px; page-break-before: auto; }
  .summary-section h2 { font-size: 14px; margin: 0 0 8px 0; border-bottom: 1.5px solid #27272a; padding-bottom: 4px; }
  .summary-section table { border: 1px solid #d4d4d8; }
  .doc-footer {
    margin-top: 16px;
    padding-top: 8px;
    border-top: 1px solid #d4d4d8;
    font-size: 9.5px;
    color: #71717a;
    display: flex;
    justify-content: space-between;
  }
</style>
</head>
<body>
  <header class="doc-header">
    <div>
      <h1 class="doc-title">Einsatz- &amp; Schichtplan: ${escapeHtml(event.title)}</h1>
      <div class="doc-meta">
        <strong>Datum:</strong> ${escapeHtml(selectedDate === 'all' ? formatEventDateRangeDe(event.startDate, event.endDate) : formatYmdWeekdayDe(selectedDate))}
        ${!event.allDay ? ` &nbsp;•&nbsp; <strong>Event-Zeit:</strong> ${escapeHtml(event.startTime)} – ${escapeHtml(event.endTime)} Uhr` : ''}
        ${event.location ? ` &nbsp;•&nbsp; <strong>Ort:</strong> ${escapeHtml(event.location)}` : ''}
      </div>
      ${event.description ? `<div class="doc-desc">${escapeHtml(event.description)}</div>` : ''}
    </div>
    <div class="kpi-box">
      <div><strong>${stats.shiftsCount}</strong> Schichten</div>
      <div><strong>${stats.totalFilled}</strong>${stats.totalRequired > 0 ? ` / ${stats.totalRequired}` : ''} besetzt</div>
      <div><strong>${stats.uniqueHelpers}</strong> Helfer aktiv</div>
    </div>
  </header>

  ${areaBlocksHtml}
  ${helperSummaryHtml}

  <footer class="doc-footer">
    <span>HR Modular Cloud • Event- &amp; Schichtplaner</span>
    <span>Stand / Gedruckt am: ${escapeHtml(printDate)}</span>
  </footer>
</body>
</html>`;

    // Drucken ueber verstecktes iframe (kein Popup-Blocker!)
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(() => {
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          }, 1500);
        }
      }, 200);
    }
  };

  const handleDownloadCsv = () => {
    const header = [
      'Event',
      'Bereich',
      'Posten / Einteilung',
      'Datum',
      'Von',
      'Bis',
      'Schicht',
      'Besetzt',
      'Bedarf',
      'Eingeteilte Helfer',
      'Eltern-OK offen',
      'Hinweis',
    ];
    const rows = [header.map(escapeCsvCell).join(';')];
    for (const area of groupedAreas) {
      for (const s of area.shifts) {
        const pendingSet = new Set(s.pendingAssigneeIds || []);
        const slots = Array.isArray(s.roleSlots) ? s.roleSlots : [];
        if (slots.length > 0) {
          for (const sl of slots) {
            const confirmedNames = (sl.assigneeIds || [])
              .filter((uid) => !pendingSet.has(uid))
              .map((uid) => memberMap.get(uid)?.displayName || 'Unbekannt');
            const pendingNames = (sl.assigneeIds || [])
              .filter((uid) => pendingSet.has(uid))
              .map((uid) => memberMap.get(uid)?.displayName || 'Unbekannt');
            const slMax = typeof sl.maxHelpers === 'number' ? sl.maxHelpers : 1;
            rows.push(
              [
                event.title,
                area.name,
                sl.label,
                formatYmdWeekdayDe(s.date),
                s.startTime,
                s.endTime,
                s.title,
                (sl.assigneeIds || []).length,
                slMax > 0 ? slMax : 'Unbegrenzt',
                confirmedNames.join(', '),
                pendingNames.join(', '),
                s.description || '',
              ]
                .map(escapeCsvCell)
                .join(';')
            );
          }
        } else {
          const confirmedNames = (s.assigneeIds || [])
            .filter((uid) => !pendingSet.has(uid))
            .map((uid) => memberMap.get(uid)?.displayName || 'Unbekannt');
          const pendingNames = (s.assigneeIds || [])
            .filter((uid) => pendingSet.has(uid))
            .map((uid) => memberMap.get(uid)?.displayName || 'Unbekannt');
          const maxH = typeof s.maxHelpers === 'number' ? s.maxHelpers : 0;
          rows.push(
            [
              event.title,
              area.name,
              '',
              formatYmdWeekdayDe(s.date),
              s.startTime,
              s.endTime,
              s.title,
              (s.assigneeIds || []).length,
              maxH > 0 ? maxH : 'Unbegrenzt',
              confirmedNames.join(', '),
              pendingNames.join(', '),
              s.description || '',
            ]
              .map(escapeCsvCell)
              .join(';')
          );
        }
      }
    }
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Einsatzplan_${event.title.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#A8A8A8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#25282D] border-b border-[#BDBDBD] dark:border-[#444850] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6] text-white flex items-center justify-center">
              <Printer className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                Druckliste &amp; Einsatzplan: {event.title}
              </h3>
              <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">
                Inkl. aller Posten (z. B. Pferd, Pommes, Grill) • Perfekt zum Aushängen oder als Excel-CSV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Optionen */}
        <div className="px-4 sm:px-5 py-3 bg-[#E3E3E3] dark:bg-[#26292F] border-b border-[#C8C8C8] dark:border-[#444850] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeByArea}
                onChange={(e) => setIncludeByArea(e.target.checked)}
                className="h-4 w-4 accent-[#1473e6]"
              />
              <span>Einsatzplan nach Bereichen</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeBlankLines}
                onChange={(e) => setIncludeBlankLines(e.target.checked)}
                className="h-4 w-4 accent-[#1473e6]"
              />
              <span>Schreiblinien für offene Plätze</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeHelperSummary}
                onChange={(e) => setIncludeHelperSummary(e.target.checked)}
                className="h-4 w-4 accent-[#1473e6]"
              />
              <span>Helfer-Übersicht A–Z</span>
            </label>
            {canManage && (
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePhones}
                  onChange={(e) => setIncludePhones(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Telefonnummern mitdrucken</span>
              </label>
            )}
          </div>

          {availableDates.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#555555] dark:text-[#A3A3A3] mr-1 flex items-center gap-1">
                <CalIcon className="h-3.5 w-3.5" /> Tag:
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  selectedDate === 'all'
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'bg-white dark:bg-[#1E2126] border-[#B8B8B8] dark:border-[#525660]'
                }`}
              >
                Alle Tage
              </button>
              {availableDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    selectedDate === d
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-white dark:bg-[#1E2126] border-[#B8B8B8] dark:border-[#525660]'
                  }`}
                >
                  {formatYmdWeekdayDe(d)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Druckvorschau */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#DCDCDC] dark:bg-[#1E2025]">
          <div className="mx-auto max-w-3xl rounded-xl bg-white text-[#18181b] shadow-lg p-5 sm:p-6 space-y-5">
            <div
              className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b-2"
              style={{ borderColor: event.colorHex || '#16a34a' }}
            >
              <div>
                <h2 className="text-lg font-extrabold">{event.title}</h2>
                <div className="text-xs text-zinc-600 mt-0.5">
                  {selectedDate === 'all'
                    ? formatEventDateRangeDe(event.startDate, event.endDate)
                    : formatYmdWeekdayDe(selectedDate)}
                  {!event.allDay && ` • ${event.startTime}–${event.endTime} Uhr`}
                  {event.location && ` • ${event.location}`}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs bg-zinc-100 rounded-lg px-3 py-1.5 font-semibold">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {stats.totalFilled}
                  {stats.totalRequired > 0 ? `/${stats.totalRequired}` : ''} besetzt
                </span>
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-sky-600" />
                  {stats.uniqueHelpers} Helfer
                </span>
              </div>
            </div>

            {includeByArea && (
              <div className="space-y-4">
                {groupedAreas.map((area) => (
                  <div
                    key={area.id}
                    className="rounded-lg border border-zinc-300 overflow-hidden"
                  >
                    <div
                      className="bg-zinc-100 px-3 py-2 flex items-center justify-between border-b border-zinc-300"
                      style={{ borderLeft: `5px solid ${area.colorHex}` }}
                    >
                      <span className="font-extrabold text-xs sm:text-sm">{area.name}</span>
                      <span className="text-[11px] font-semibold text-zinc-600">
                        {area.shifts.length} Schicht(en)
                      </span>
                    </div>
                    {area.shifts.length === 0 ? (
                      <div className="p-3 text-xs text-zinc-500 italic">
                        Keine Schichten in diesem Bereich.
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-200">
                        {area.shifts.map((s) => {
                          const pendingSet = new Set(s.pendingAssigneeIds || []);
                          const st = getShiftSlotStats(s);
                          const slots = Array.isArray(s.roleSlots) ? s.roleSlots : [];
                          return (
                            <div
                              key={s._id}
                              className="px-3 py-2 grid grid-cols-12 gap-2 items-start text-xs"
                            >
                              <div className="col-span-4 sm:col-span-3 font-bold">
                                {availableDates.length > 1 && selectedDate === 'all' && (
                                  <div className="text-[10px] text-zinc-500 font-semibold">
                                    {formatYmdWeekdayDe(s.date)}
                                  </div>
                                )}
                                {s.startTime}–{s.endTime}
                              </div>
                              <div className="col-span-8 sm:col-span-3">
                                <div className="font-semibold">{s.title}</div>
                                <div className="text-[10px] text-zinc-500">
                                  {st.capacity > 0
                                    ? `${st.filled} / ${st.capacity} Plätze`
                                    : `${st.filled} Helfer (offen)`}
                                </div>
                              </div>
                              <div className="col-span-12 sm:col-span-6 space-y-1">
                                {slots.length > 0 ? (
                                  slots.map((sl) => {
                                    const slMax = typeof sl.maxHelpers === 'number' ? sl.maxHelpers : 1;
                                    const slOpen = slMax > 0 ? Math.max(0, slMax - (sl.assigneeIds || []).length) : 0;
                                    return (
                                      <div key={sl.id} className="flex flex-wrap items-center gap-1">
                                        <span className="font-bold text-[11px] text-zinc-800 min-w-[72px]">
                                          {sl.label}:
                                        </span>
                                        {(sl.assigneeIds || []).map((uid) => {
                                          const m = memberMap.get(uid);
                                          const isPend = pendingSet.has(uid);
                                          return (
                                            <span
                                              key={uid}
                                              className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-950"
                                            >
                                              <span>{m?.displayName || 'Unbekannt'}</span>
                                              {includePhones && canManage && m?.phone && (
                                                <span className="text-zinc-500 font-normal">({m.phone})</span>
                                              )}
                                              {isPend && (
                                                <span className="text-amber-700 text-[10px]">[Eltern-OK]</span>
                                              )}
                                            </span>
                                          );
                                        })}
                                        {includeBlankLines &&
                                          Array.from({ length: slOpen }).map((_, idx) => (
                                            <span
                                              key={`blank_${idx}`}
                                              className="inline-block text-[11px] text-zinc-400 font-mono"
                                            >
                                              ______________
                                            </span>
                                          ))}
                                        {(sl.assigneeIds || []).length === 0 && !includeBlankLines && (
                                          <span className="text-[11px] text-zinc-400 italic">Offen</span>
                                        )}
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="flex flex-wrap gap-1">
                                    {(s.assigneeIds || []).map((uid) => {
                                      const m = memberMap.get(uid);
                                      const isPend = pendingSet.has(uid);
                                      return (
                                        <span
                                          key={uid}
                                          className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-950"
                                        >
                                          <span>{m?.displayName || 'Unbekannt'}</span>
                                          {includePhones && canManage && m?.phone && (
                                            <span className="text-zinc-500 font-normal">({m.phone})</span>
                                          )}
                                          {isPend && (
                                            <span className="text-amber-700 text-[10px]">[Eltern-OK]</span>
                                          )}
                                        </span>
                                      );
                                    })}
                                    {includeBlankLines &&
                                      Array.from({ length: st.openSpots }).map((_, idx) => (
                                        <span
                                          key={`blank_${idx}`}
                                          className="inline-block text-[11px] text-zinc-400 font-mono"
                                        >
                                          ________________
                                        </span>
                                      ))}
                                    {st.filled === 0 && !includeBlankLines && (
                                      <span className="text-[11px] text-zinc-400 italic">Noch offen</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {includeHelperSummary && helperOverview.length > 0 && (
              <div className="space-y-2 pt-2">
                <h3 className="text-sm font-extrabold border-b border-zinc-800 pb-1">
                  Helfer-Übersicht A–Z ({helperOverview.length} Helfer)
                </h3>
                <div className="divide-y divide-zinc-200 border border-zinc-300 rounded-lg">
                  {helperOverview.map((h) => (
                    <div key={h.userId} className="px-3 py-2 flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div className="min-w-[160px]">
                        <div className="font-bold">{h.name}</div>
                        <div className="text-[10px] text-zinc-500">
                          {h.entries.length} Schicht(en) • {formatMinutesAsHours(h.totalMinutes)}
                          {includePhones && canManage && h.phone ? ` • ${h.phone}` : ''}
                        </div>
                      </div>
                      <div className="flex-1 flex flex-wrap gap-1.5">
                        {h.entries.map((e, i) => (
                          <span
                            key={i}
                            className="rounded bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[11px]"
                          >
                            {availableDates.length > 1 && selectedDate === 'all' ? `${formatYmdWeekdayDe(e.date)} ` : ''}
                            {e.startTime}–{e.endTime} <strong>{e.areaName}</strong>
                            {e.slotLabels.length > 0 && (
                              <span className="text-indigo-800 font-semibold">
                                {' '}
                                ({e.slotLabels.join(', ')})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#DFDFDF] dark:bg-[#25282D] border-t border-[#BDBDBD] dark:border-[#444850] shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#32363E] hover:bg-[#F5F5F5] px-3.5 py-2 text-xs font-bold transition"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>Als CSV (Excel) exportieren</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3A3E46] px-4 py-2 text-xs font-semibold"
            >
              Schließen
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!includeByArea && !includeHelperSummary}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-5 py-2 text-xs shadow-sm transition"
            >
              <Printer className="h-4 w-4" />
              <span>Jetzt drucken / Als PDF speichern</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
