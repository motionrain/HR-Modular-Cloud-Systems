'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Repeat, MapPin, GripHorizontal, Ghost, UserPlus, Check } from 'lucide-react';
import { ShiftRecord } from '@/types';
import {
  formatDateYmd,
  getIsoWeekNumber,
  hexToRgba,
  minutesToTime,
  snapMinutesToStep,
  TIMELINE_END_HOUR,
  TIMELINE_END_MIN,
  TIMELINE_START_HOUR,
  TIMELINE_START_MIN,
  TIMELINE_STEP_MIN,
  timeToMinutes,
} from '@/lib/shifts';

export interface TimelineMember {
  _id: string;
  username: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
}

interface ActiveInteraction {
  shift: ShiftRecord;
  mode: 'move' | 'resize-top' | 'resize-bottom';
  originClientX: number;
  originClientY: number;
  grabOffsetMin: number;
  origDurationMin: number;
  targetDate: string;
  targetSlot: 0 | 1;
  previewStartMin: number;
  previewEndMin: number;
  moved: boolean;
}

const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const TOTAL_SLOTS = (TIMELINE_END_MIN - TIMELINE_START_MIN) / TIMELINE_STEP_MIN; // 30 Slots (07:00 - 22:00)

function getVisualMinutesRange(s: ShiftRecord): {
  rawStart: number;
  rawEnd: number;
  visStart: number;
  visEnd: number;
  startsBeforeGrid: boolean;
  endsAfterGrid: boolean;
} {
  const rawStart = timeToMinutes(s.startTime);
  const dur = s.durationMinutes && s.durationMinutes > 0 ? s.durationMinutes : 60;
  const rawEnd = rawStart + dur;

  const visStart = Math.max(TIMELINE_START_MIN, Math.min(TIMELINE_END_MIN - TIMELINE_STEP_MIN, rawStart));
  const visEnd = Math.max(visStart + TIMELINE_STEP_MIN, Math.min(TIMELINE_END_MIN, rawEnd));

  return {
    rawStart,
    rawEnd,
    visStart,
    visEnd,
    startsBeforeGrid: rawStart < TIMELINE_START_MIN,
    endsAfterGrid: rawEnd > TIMELINE_END_MIN,
  };
}

function assignDaySlots(dayShifts: ShiftRecord[]): Array<{ shift: ShiftRecord; slot: 0 | 1 }> {
  const sorted = [...dayShifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const placed: Array<{ shift: ShiftRecord; slot: 0 | 1; start: number; end: number }> = [];

  for (const s of sorted) {
    const r = getVisualMinutesRange(s);
    let slot: 0 | 1;
    if (s.columnSlot === 0 || s.columnSlot === 1) {
      slot = s.columnSlot;
    } else {
      const collidesSlot0 = placed.some(
        (p) => p.slot === 0 && p.start < r.visEnd && p.end > r.visStart
      );
      slot = collidesSlot0 ? 1 : 0;
    }
    placed.push({ shift: s, slot, start: r.visStart, end: r.visEnd });
  }

  return placed.map(({ shift, slot }) => ({ shift, slot }));
}

export function ShiftTimelineGrid({
  weeks,
  shiftsByDate,
  todayYmd,
  currentUserId,
  canManage,
  compact = false,
  memberMap,
  resolveVisual,
  onClickShift,
  onCreateAt,
  onCommitChange,
  onQuickJoinShift,
}: {
  weeks: Date[][];
  shiftsByDate: Map<string, ShiftRecord[]>;
  todayYmd: string;
  currentUserId: string;
  canManage: boolean;
  compact?: boolean;
  memberMap: Map<string, TimelineMember>;
  resolveVisual: (s: ShiftRecord) => { hex: string; label: string };
  onClickShift: (s: ShiftRecord) => void;
  onCreateAt: (dateYmd: string, startTime?: string, columnSlot?: 0 | 1) => void;
  onCommitChange: (
    shiftId: string,
    patch: { date: string; startTime: string; endTime: string; columnSlot: 0 | 1 }
  ) => Promise<void>;
  onQuickJoinShift?: (s: ShiftRecord) => void;
}) {
  // Grosszuegige Zeilenhoehe fuer beste Lesbarkeit (auch bei 2/4/6 Wochen!)
  const slotHeightPx = compact ? 25 : 30; // 50px/h bzw. 60px/h
  const gridHeightPx = TOTAL_SLOTS * slotHeightPx;

  const [interaction, setInteraction] = useState<ActiveInteraction | null>(null);
  const interactionRef = useRef<ActiveInteraction | null>(null);
  const onClickShiftRef = useRef(onClickShift);
  const onCommitChangeRef = useRef(onCommitChange);
  const slotHeightRef = useRef(slotHeightPx);

  useEffect(() => {
    interactionRef.current = interaction;
  }, [interaction]);
  useEffect(() => {
    onClickShiftRef.current = onClickShift;
    onCommitChangeRef.current = onCommitChange;
    slotHeightRef.current = slotHeightPx;
  }, [onClickShift, onCommitChange, slotHeightPx]);

  const [nowMin, setNowMin] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  const hours = useMemo(() => {
    const arr: number[] = [];
    for (let h = TIMELINE_START_HOUR; h <= TIMELINE_END_HOUR; h++) arr.push(h);
    return arr;
  }, []);

  const halfHourSlots = useMemo(() => {
    const arr: number[] = [];
    for (let i = 0; i < TOTAL_SLOTS; i++) arr.push(TIMELINE_START_MIN + i * TIMELINE_STEP_MIN);
    return arr;
  }, []);

  const isInteracting = Boolean(interaction);

  useEffect(() => {
    if (!isInteracting) return;

    const findLaneUnderPointer = (clientX: number, clientY: number) => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        if (el instanceof HTMLElement && el.dataset.shiftDate && el.dataset.shiftSlot !== undefined) {
          return {
            el,
            date: el.dataset.shiftDate,
            slot: (el.dataset.shiftSlot === '1' ? 1 : 0) as 0 | 1,
          };
        }
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const cur = interactionRef.current;
      if (!cur) return;

      const dist = Math.hypot(e.clientX - cur.originClientX, e.clientY - cur.originClientY);
      const moved = cur.moved || dist >= 5;
      if (!moved) return;

      const pxPerSlot = slotHeightRef.current;
      const lane = findLaneUnderPointer(e.clientX, e.clientY);

      if (cur.mode === 'move') {
        const nextDate = lane ? lane.date : cur.targetDate;
        const nextSlot = lane ? lane.slot : cur.targetSlot;
        let nextStart: number;

        if (lane) {
          const rect = lane.el.getBoundingClientRect();
          const relY = e.clientY - rect.top;
          const rawMinAtCursor = TIMELINE_START_MIN + (relY / pxPerSlot) * TIMELINE_STEP_MIN;
          const desiredStart = rawMinAtCursor - cur.grabOffsetMin;
          const maxStart = Math.max(TIMELINE_START_MIN, TIMELINE_END_MIN - cur.origDurationMin);
          nextStart = snapMinutesToStep(desiredStart, TIMELINE_STEP_MIN, TIMELINE_START_MIN, maxStart);
        } else {
          const deltaMin = ((e.clientY - cur.originClientY) / pxPerSlot) * TIMELINE_STEP_MIN;
          const baseStart = Math.max(TIMELINE_START_MIN, timeToMinutes(cur.shift.startTime));
          const maxStart = Math.max(TIMELINE_START_MIN, TIMELINE_END_MIN - cur.origDurationMin);
          nextStart = snapMinutesToStep(baseStart + deltaMin, TIMELINE_STEP_MIN, TIMELINE_START_MIN, maxStart);
        }

        const nextEnd = Math.min(TIMELINE_END_MIN, nextStart + cur.origDurationMin);
        const updated: ActiveInteraction = {
          ...cur,
          moved: true,
          targetDate: nextDate,
          targetSlot: nextSlot,
          previewStartMin: nextStart,
          previewEndMin: Math.max(nextStart + TIMELINE_STEP_MIN, nextEnd),
        };
        interactionRef.current = updated;
        setInteraction(updated);
      } else if (cur.mode === 'resize-bottom') {
        const laneEl = document.querySelector(
          `[data-shift-date="${cur.targetDate}"][data-shift-slot="${cur.targetSlot}"]`
        ) as HTMLElement | null;
        let nextEnd = cur.previewEndMin;
        if (laneEl) {
          const rect = laneEl.getBoundingClientRect();
          const relY = e.clientY - rect.top;
          const rawMin = TIMELINE_START_MIN + (relY / pxPerSlot) * TIMELINE_STEP_MIN;
          nextEnd = snapMinutesToStep(
            rawMin,
            TIMELINE_STEP_MIN,
            cur.previewStartMin + TIMELINE_STEP_MIN,
            TIMELINE_END_MIN
          );
        }
        const updated: ActiveInteraction = { ...cur, moved: true, previewEndMin: nextEnd };
        interactionRef.current = updated;
        setInteraction(updated);
      } else if (cur.mode === 'resize-top') {
        const laneEl = document.querySelector(
          `[data-shift-date="${cur.targetDate}"][data-shift-slot="${cur.targetSlot}"]`
        ) as HTMLElement | null;
        let nextStart = cur.previewStartMin;
        if (laneEl) {
          const rect = laneEl.getBoundingClientRect();
          const relY = e.clientY - rect.top;
          const rawMin = TIMELINE_START_MIN + (relY / pxPerSlot) * TIMELINE_STEP_MIN;
          nextStart = snapMinutesToStep(
            rawMin,
            TIMELINE_STEP_MIN,
            TIMELINE_START_MIN,
            cur.previewEndMin - TIMELINE_STEP_MIN
          );
        }
        const updated: ActiveInteraction = { ...cur, moved: true, previewStartMin: nextStart };
        interactionRef.current = updated;
        setInteraction(updated);
      }
    };

    const handlePointerUp = () => {
      const cur = interactionRef.current;
      interactionRef.current = null;
      setInteraction(null);
      if (!cur) return;

      if (!cur.moved) {
        onClickShiftRef.current(cur.shift);
        return;
      }

      const newStartStr = minutesToTime(cur.previewStartMin);
      const newEndStr = minutesToTime(cur.previewEndMin);
      const origSlot = cur.shift.columnSlot === 1 ? 1 : 0;

      const changed =
        cur.targetDate !== cur.shift.date ||
        newStartStr !== cur.shift.startTime ||
        newEndStr !== cur.shift.endTime ||
        cur.targetSlot !== origSlot;

      if (changed) {
        void onCommitChangeRef.current(cur.shift._id, {
          date: cur.targetDate,
          startTime: newStartStr,
          endTime: newEndStr,
          columnSlot: cur.targetSlot,
        });
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isInteracting]);

  const beginInteraction = (
    e: React.PointerEvent,
    shift: ShiftRecord,
    slot: 0 | 1,
    mode: 'move' | 'resize-top' | 'resize-bottom'
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    if (!canManage) {
      onClickShift(shift);
      return;
    }

    const vis = getVisualMinutesRange(shift);
    const durMin = Math.max(TIMELINE_STEP_MIN, vis.visEnd - vis.visStart);

    let grabOffsetMin = 0;
    if (mode === 'move') {
      const cardRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const offsetPx = Math.max(0, e.clientY - cardRect.top);
      grabOffsetMin = Math.min(durMin - TIMELINE_STEP_MIN, (offsetPx / slotHeightPx) * TIMELINE_STEP_MIN);
    }

    const next: ActiveInteraction = {
      shift,
      mode,
      originClientX: e.clientX,
      originClientY: e.clientY,
      grabOffsetMin,
      origDurationMin: durMin,
      targetDate: shift.date,
      targetSlot: slot,
      previewStartMin: vis.visStart,
      previewEndMin: vis.visEnd,
      moved: false,
    };
    interactionRef.current = next;
    setInteraction(next);
  };

  return (
    <div className={`flex-1 min-h-0 overflow-y-auto space-y-5 pr-1 ${interaction?.moved ? 'select-none' : ''}`}>
      {weeks.map((weekDays, wIdx) => {
        const kw = getIsoWeekNumber(weekDays[0]);
        const weekRangeLabel = `${weekDays[0].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – ${weekDays[6].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

        return (
          <div
            key={`${formatDateYmd(weekDays[0])}_${wIdx}`}
            className="rounded-xl bg-[#EDEDED] dark:bg-[#2B2B2B] border border-[#B0B0B0] dark:border-[#525252] shadow-sm overflow-hidden flex flex-col"
          >
            {/* Wochen-Banner */}
            {weeks.length > 1 && (
              <div className="px-4 py-2 bg-[#2E3238] text-[#F5F5F5] border-b border-[#4A5058] flex items-center justify-between text-xs font-bold">
                <span>
                  Woche {wIdx + 1} von {weeks.length} • KW {kw} ({weekRangeLabel})
                </span>
                <span className="text-[11px] font-normal text-[#C2C8D0]">
                  07:00 – 22:00 Uhr • 2 Spalten pro Tag • 30-Min-Raster
                </span>
              </div>
            )}

            <div className="overflow-x-auto">
              <div className="min-w-[1040px]">
                {/* KOPFZEILE: Zeit-Spalte (74px) + 7 Tage */}
                <div className="grid grid-cols-[74px_repeat(7,minmax(0,1fr))] bg-[#DFDFDF] dark:bg-[#232323] border-b-2 border-[#A4A4A4] dark:border-[#5C5C5C] sticky top-0 z-20">
                  <div className="px-2 py-2 border-r-[3px] border-[#6E6E6E] dark:border-[#9E9E9E] flex flex-col justify-center items-center text-[11px] font-extrabold text-[#333333] dark:text-[#E0E0E0]">
                    <span>KW {kw}</span>
                    <span className="text-[10px] font-medium text-[#666666] dark:text-[#A8A8A8]">Uhrzeit</span>
                  </div>

                  {weekDays.map((day, dIdx) => {
                    const ymd = formatDateYmd(day);
                    const isToday = ymd === todayYmd;
                    const count = (shiftsByDate.get(ymd) || []).length;
                    return (
                      <div
                        key={ymd}
                        className={`border-r-[3px] last:border-r-0 border-[#6E6E6E] dark:border-[#9E9E9E] ${
                          isToday
                            ? 'bg-[#DCEBFB] dark:bg-[#1E3552]'
                            : dIdx % 2 === 1
                            ? 'bg-black/[0.04] dark:bg-black/25'
                            : 'bg-white/25 dark:bg-white/[0.03]'
                        }`}
                      >
                        <div className="px-2.5 py-1.5 flex items-center justify-between gap-1">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <span className="text-xs font-bold uppercase text-[#555555] dark:text-[#BDBDBD]">
                              {WEEKDAYS_SHORT[dIdx]}
                            </span>
                            <span
                              className={`text-sm font-extrabold ${
                                isToday ? 'text-[#1473e6] dark:text-[#60A5FA]' : 'text-[#1E1E1E] dark:text-[#F5F5F5]'
                              }`}
                            >
                              {day.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                            </span>
                            {count > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-black/15 dark:bg-white/15">
                                {count}
                              </span>
                            )}
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => onCreateAt(ymd)}
                              className="p-0.5 rounded hover:bg-[#1473e6] hover:text-white text-[#444444] dark:text-[#DDDDDD] transition"
                              title={`Schicht am ${ymd} planen`}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 border-t border-[#C4C4C4] dark:border-[#424242] text-[9px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#A0A0A0]">
                          <div className="text-center py-0.5 border-r border-dashed border-[#C6C6C6]/70 dark:border-[#3E3E3E]">
                            Spalte 1
                          </div>
                          <div className="text-center py-0.5">Spalte 2</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* ZEITRASTER-KOERPER (07:00 bis 22:00 Uhr) */}
                <div
                  className="grid grid-cols-[74px_repeat(7,minmax(0,1fr))] relative"
                  style={{ height: `${gridHeightPx}px` }}
                >
                  {/* Durchgehende Stunden-Linien (hell & deutlich) und Halbstunden-Linien (fein gestrichelt) */}
                  <div className="pointer-events-none absolute inset-0 z-0">
                    {halfHourSlots.map((minVal, idx) => {
                      const isFullHour = minVal % 60 === 0;
                      const topPx = idx * slotHeightPx;
                      return (
                        <div
                          key={minVal}
                          style={{ top: `${topPx}px` }}
                          className={
                            isFullHour
                              ? 'absolute left-[74px] right-0 border-t-[1.5px] border-[#909090] dark:border-[#7A7A7A]'
                              : 'absolute left-[74px] right-0 border-t border-dashed border-[#CFCFCF] dark:border-[#414141]'
                          }
                        />
                      );
                    })}
                    <div
                      style={{ top: `${gridHeightPx - 1}px` }}
                      className="absolute left-[74px] right-0 border-t-[1.5px] border-[#909090] dark:border-[#7A7A7A]"
                    />
                  </div>

                  {/* Linke Zeitskala (07:00 - 22:00, groesser, heller & niemals oben abgeschnitten!) */}
                  <div className="relative z-10 border-r-[3px] border-[#6E6E6E] dark:border-[#9E9E9E] bg-[#E2E2E2] dark:bg-[#222222]">
                    {hours.map((h) => {
                      const topPx = ((h * 60 - TIMELINE_START_MIN) / TIMELINE_STEP_MIN) * slotHeightPx;
                      const isFirst = h === TIMELINE_START_HOUR;
                      const isLast = h === TIMELINE_END_HOUR;
                      const labelTop = isFirst ? 3 : isLast ? topPx - 16 : topPx - 7;
                      return (
                        <div
                          key={h}
                          style={{ top: `${labelTop}px` }}
                          className="absolute right-2.5 left-1 text-right text-xs font-extrabold tabular-nums text-[#1E1E1E] dark:text-[#F0F0F0] leading-none"
                        >
                          {String(h).padStart(2, '0')}:00
                        </div>
                      );
                    })}
                    {hours.slice(0, -1).map((h) => {
                      const topPx =
                        ((h * 60 + 30 - TIMELINE_START_MIN) / TIMELINE_STEP_MIN) * slotHeightPx;
                      return (
                        <div
                          key={`${h}_30`}
                          style={{ top: `${topPx - 5}px` }}
                          className="absolute right-2.5 text-right text-[10px] font-semibold tabular-nums text-[#777777] dark:text-[#8E8E8E] leading-none"
                        >
                          :30
                        </div>
                      );
                    })}
                  </div>

                  {/* 7 Tages-Spalten, je 2 parallele Spalten (Slot 0 & Slot 1) */}
                  {weekDays.map((day, dIdx) => {
                    const ymd = formatDateYmd(day);
                    const isToday = ymd === todayYmd;
                    const dayShifts = shiftsByDate.get(ymd) || [];
                    const slotted = assignDaySlots(dayShifts);

                    const showNowLine =
                      isToday && nowMin >= TIMELINE_START_MIN && nowMin <= TIMELINE_END_MIN;
                    const nowTopPx =
                      ((nowMin - TIMELINE_START_MIN) / TIMELINE_STEP_MIN) * slotHeightPx;

                    return (
                      <div
                        key={ymd}
                        className={`relative z-10 grid grid-cols-2 border-r-[3px] last:border-r-0 border-[#6E6E6E] dark:border-[#9E9E9E] ${
                          isToday
                            ? 'bg-[#1473e6]/[0.08]'
                            : dIdx % 2 === 1
                            ? 'bg-black/[0.03] dark:bg-black/[0.16]'
                            : 'bg-white/20 dark:bg-white/[0.025]'
                        }`}
                      >
                        {showNowLine && (
                          <div
                            style={{ top: `${nowTopPx}px` }}
                            className="pointer-events-none absolute left-0 right-0 z-30 flex items-center"
                          >
                            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 -ml-1 shadow" />
                            <div className="flex-1 h-[2px] bg-rose-500/90" />
                          </div>
                        )}

                        {([0, 1] as const).map((slotIdx) => {
                          const slotShifts = slotted.filter((x) => x.slot === slotIdx);
                          const isPreviewInThisLane =
                            Boolean(interaction?.moved) &&
                            interaction?.targetDate === ymd &&
                            interaction?.targetSlot === slotIdx;

                          return (
                            <div
                              key={slotIdx}
                              data-shift-date={ymd}
                              data-shift-slot={slotIdx}
                              onClick={(e) => {
                                if (!canManage) return;
                                if (e.target !== e.currentTarget) return;
                                const rect = e.currentTarget.getBoundingClientRect();
                                const relY = e.clientY - rect.top;
                                const clickedMin = snapMinutesToStep(
                                  TIMELINE_START_MIN + (relY / slotHeightPx) * TIMELINE_STEP_MIN,
                                  TIMELINE_STEP_MIN,
                                  TIMELINE_START_MIN,
                                  TIMELINE_END_MIN - TIMELINE_STEP_MIN
                                );
                                onCreateAt(ymd, minutesToTime(clickedMin), slotIdx);
                              }}
                              className={`relative h-full transition-colors ${
                                slotIdx === 0
                                  ? 'border-r border-dashed border-[#C6C6C6]/65 dark:border-[#404040]'
                                  : ''
                              } ${
                                isPreviewInThisLane
                                  ? 'bg-[#1473e6]/12'
                                  : canManage
                                  ? 'hover:bg-[#1473e6]/[0.05] cursor-cell'
                                  : ''
                              }`}
                            >
                              {slotShifts.map(({ shift }) => {
                                const isBeingDragged =
                                  interaction?.moved && interaction.shift._id === shift._id;
                                const vis = resolveVisual(shift);
                                const rng = getVisualMinutesRange(shift);
                                const topPx =
                                  ((rng.visStart - TIMELINE_START_MIN) / TIMELINE_STEP_MIN) *
                                  slotHeightPx;
                                const heightPx = Math.max(
                                  slotHeightPx - 2,
                                  ((rng.visEnd - rng.visStart) / TIMELINE_STEP_MIN) * slotHeightPx - 2
                                );
                                const pendingSet = new Set(shift.pendingAssigneeIds || []);
                                const assigned = (shift.assigneeIds || [])
                                  .map((id) => memberMap.get(id))
                                  .filter((m): m is TimelineMember => Boolean(m));
                                const isSelfJoined = (shift.assigneeIds || []).includes(currentUserId);
                                const isSelfPending = pendingSet.has(currentUserId);
                                const showCategoryBadge = heightPx >= 64;
                                const showLocation = heightPx >= 92 && Boolean(shift.location);
                                const showAssignees = heightPx >= 42 && assigned.length > 0;

                                return (
                                  <div
                                    key={shift._id}
                                    onPointerDown={(e) => beginInteraction(e, shift, slotIdx, 'move')}
                                    style={{
                                      top: `${topPx + 1}px`,
                                      height: `${heightPx}px`,
                                      borderColor: vis.hex,
                                      backgroundColor: hexToRgba(vis.hex, 0.22),
                                      boxShadow: `0 2px 6px ${hexToRgba(vis.hex, 0.26)}`,
                                    }}
                                    title={`${shift.startTime}–${shift.endTime} ${shift.title} [${vis.label}]${assigned.length ? `\nEingeteilt: ${assigned.map((m) => m.displayName).join(', ')}` : ''}${shift.location ? `\nOrt: ${shift.location}` : ''}${shift.description ? `\n${shift.description}` : ''}`}
                                    className={`group absolute left-[2px] right-[2px] rounded-lg border-2 overflow-hidden flex flex-col justify-between transition-opacity ${
                                      canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                    } ${isBeingDragged ? 'opacity-25 z-10' : 'z-20 hover:z-30 hover:brightness-110'}`}
                                  >
                                    {/* Oberer Resize-Handle */}
                                    {canManage && (
                                      <div
                                        onPointerDown={(e) =>
                                          beginInteraction(e, shift, slotIdx, 'resize-top')
                                        }
                                        title="Obere Kante ziehen, um Startzeit im 30-Min-Raster zu aendern"
                                        className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize z-30 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/20 dark:bg-white/20 transition"
                                      >
                                        <span className="w-6 h-0.5 rounded-full bg-white" />
                                      </div>
                                    )}

                                    <div className="px-1.5 py-1 min-h-0 flex-1 overflow-hidden flex flex-col gap-0.5">
                                      <div className="flex items-center justify-between gap-1 leading-none">
                                        <span
                                          className="text-[11px] font-extrabold tabular-nums truncate"
                                          style={{ color: vis.hex }}
                                        >
                                          {rng.startsBeforeGrid ? '↑' : ''}
                                          {shift.startTime}–{shift.endTime}
                                        </span>
                                        {shift.seriesId && (
                                          <Repeat className="h-3 w-3 shrink-0 opacity-80" />
                                        )}
                                      </div>

                                      <div className="text-xs font-bold leading-tight text-[#1E1E1E] dark:text-[#FFFFFF] truncate">
                                        {shift.title}
                                      </div>

                                      {showCategoryBadge && (
                                        <div className="flex items-center gap-1 flex-wrap">
                                          <span
                                            className="text-[9px] font-bold px-1.5 py-0.5 rounded text-white truncate max-w-full leading-none"
                                            style={{ backgroundColor: vis.hex }}
                                          >
                                            {vis.label}
                                          </span>
                                        </div>
                                      )}

                                      {showLocation && (
                                        <div className="flex items-center gap-0.5 text-[10px] text-[#3A3A3A] dark:text-[#DCDCDC] truncate">
                                          <MapPin className="h-3 w-3 shrink-0" />
                                          <span className="truncate">{shift.location}</span>
                                        </div>
                                      )}

                                      {/* Gut lesbare Benutzer-Tags (inkl. Geistereintrag-Kennzeichnung fuer Kinder) */}
                                      {showAssignees && (
                                        <div className="flex flex-wrap gap-1 mt-auto pt-1">
                                          {assigned.slice(0, 4).map((m) => {
                                            const isGhost = pendingSet.has(m._id);
                                            return (
                                              <span
                                                key={m._id}
                                                title={
                                                  isGhost
                                                    ? `${m.displayName} (Geistereintrag — wartet auf Bestaetigung der Eltern)`
                                                    : m.displayName
                                                }
                                                className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold px-2 py-0.5 rounded-md shadow-sm truncate max-w-full leading-tight ${
                                                  isGhost
                                                    ? 'border border-dashed border-amber-400 bg-amber-500/25 text-amber-950 dark:text-amber-200'
                                                    : m._id === currentUserId
                                                    ? 'bg-[#1473e6] text-white ring-1 ring-white/40'
                                                    : 'bg-[#1E2228]/90 text-white dark:bg-white/90 dark:text-[#1A1D21]'
                                                }`}
                                              >
                                                {isGhost && <Ghost className="h-3 w-3 text-amber-400 shrink-0" />}
                                                <span className="truncate">{m.displayName}</span>
                                              </span>
                                            );
                                          })}
                                          {assigned.length > 4 && (
                                            <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-md bg-black/30 text-white">
                                              +{assigned.length - 4}
                                            </span>
                                          )}
                                        </div>
                                      )}

                                      {/* 1-Klick Selbst-Beitritt für Benutzer direkt auf der Schicht-Kachel */}
                                      {!canManage && onQuickJoinShift && heightPx >= 68 && (
                                        <div className="pt-1">
                                          {isSelfJoined ? (
                                            <span
                                              className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded ${
                                                isSelfPending
                                                  ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-dashed border-amber-400'
                                                  : 'bg-emerald-600 text-white'
                                              }`}
                                            >
                                              {isSelfPending ? (
                                                <>
                                                  <Ghost className="h-2.5 w-2.5" /> Wartet auf Eltern
                                                </>
                                              ) : (
                                                <>
                                                  <Check className="h-2.5 w-2.5" /> Eingeteilt
                                                </>
                                              )}
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onPointerDown={(e) => e.stopPropagation()}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onQuickJoinShift(shift);
                                              }}
                                              className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 text-[10px] font-extrabold shadow-sm"
                                            >
                                              <UserPlus className="h-2.5 w-2.5" /> Beitreten
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Unterer Resize-Handle */}
                                    {canManage && (
                                      <div
                                        onPointerDown={(e) =>
                                          beginInteraction(e, shift, slotIdx, 'resize-bottom')
                                        }
                                        title="Untere Kante ziehen, um Endzeit im 30-Min-Raster zu aendern"
                                        className="h-2.5 w-full cursor-ns-resize z-30 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/20 dark:bg-white/20 transition shrink-0"
                                      >
                                        <GripHorizontal className="h-2.5 w-3.5 text-white" />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Live Snap-Vorschau beim Ziehen / Groesse aendern */}
                              {isPreviewInThisLane && interaction && (() => {
                                const vis = resolveVisual(interaction.shift);
                                const topPx =
                                  ((interaction.previewStartMin - TIMELINE_START_MIN) /
                                    TIMELINE_STEP_MIN) *
                                  slotHeightPx;
                                const heightPx = Math.max(
                                  slotHeightPx - 2,
                                  ((interaction.previewEndMin - interaction.previewStartMin) /
                                    TIMELINE_STEP_MIN) *
                                    slotHeightPx -
                                    2
                                );
                                return (
                                  <div
                                    style={{
                                      top: `${topPx + 1}px`,
                                      height: `${heightPx}px`,
                                      borderColor: vis.hex,
                                      backgroundColor: hexToRgba(vis.hex, 0.36),
                                    }}
                                    className="pointer-events-none absolute left-[2px] right-[2px] z-40 rounded-lg border-2 border-dashed shadow-xl p-1.5 flex flex-col justify-between"
                                  >
                                    <div>
                                      <div
                                        className="inline-block text-[11px] font-extrabold px-1.5 py-0.5 rounded text-white tabular-nums shadow"
                                        style={{ backgroundColor: vis.hex }}
                                      >
                                        {minutesToTime(interaction.previewStartMin)}–
                                        {minutesToTime(interaction.previewEndMin)}
                                      </div>
                                      <div className="text-xs font-bold text-[#1E1E1E] dark:text-white truncate mt-0.5">
                                        {interaction.shift.title}
                                      </div>
                                    </div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                                      Spalte {slotIdx + 1} • 30-Min-Raster
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
