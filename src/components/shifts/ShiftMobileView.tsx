'use client';

import React, { useMemo } from 'react';
import {
  Calendar as CalIcon, Check, Clock, Ghost, MapPin, Plus, UserMinus, UserPlus,
} from 'lucide-react';
import { ShiftRecord } from '@/types';
import { formatDateYmd, hexToRgba, parseYmd } from '@/lib/shifts';

interface ShiftMember {
  _id: string;
  username: string;
  displayName: string;
}

interface Props {
  weeks: Date[][];
  shifts: ShiftRecord[];
  currentUserId: string;
  canManage: boolean;
  memberMap: Map<string, ShiftMember>;
  resolveVisual: (s: ShiftRecord) => { hex: string; label: string };
  joiningShift: boolean;
  onSelectShift: (s: ShiftRecord) => void;
  onJoinOrLeave: (s: ShiftRecord, action: 'join' | 'leave') => void;
  onCreateAtDate: (dateYmd: string) => void;
}

export function ShiftMobileView({
  weeks,
  shifts,
  currentUserId,
  canManage,
  memberMap,
  resolveVisual,
  joiningShift,
  onSelectShift,
  onJoinOrLeave,
  onCreateAtDate,
}: Props) {
  const todayYmd = formatDateYmd(new Date());

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ShiftRecord[]>();
    for (const s of shifts) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [shifts]);

  const firstDayYmd = weeks[0]?.[0] ? formatDateYmd(weeks[0][0]) : todayYmd;

  if (groupedByDate.length === 0) {
    return (
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F333A] border border-[#B8B8B8] dark:border-[#4A4A4A] p-8 text-center space-y-3">
        <CalIcon className="h-10 w-10 mx-auto text-[#1473e6] opacity-70" />
        <div className="text-base font-extrabold">Keine Schichten oder Events in diesem Zeitraum</div>
        <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
          Wechsle oben den Zeitraum (z. B. 2 Wochen oder Monat), um kommende Termine wie das Ponyfest zu sehen.
        </p>
        {canManage && (
          <button
            type="button"
            onClick={() => onCreateAtDate(firstDayYmd)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] text-white px-4 py-2.5 text-sm font-bold shadow-sm"
          >
            <Plus className="h-4 w-4" /> Erste Schicht anlegen
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupedByDate.map(([ymd, dayShifts]) => {
        const dObj = parseYmd(ymd);
        const isToday = ymd === todayYmd;
        const dayTitle = dObj.toLocaleDateString('de-DE', {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });

        return (
          <div key={ymd} className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#1E1E1E] dark:text-white">
                  {dayTitle}
                </span>
                {isToday && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#1473e6] text-white">
                    Heute
                  </span>
                )}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => onCreateAtDate(ymd)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1473e6] dark:text-[#60A5FA]"
                >
                  <Plus className="h-3.5 w-3.5" /> Neu
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {dayShifts.map((shift) => {
                const vis = resolveVisual(shift);
                const pendingSet = new Set(shift.pendingAssigneeIds || []);
                const isJoined = (shift.assigneeIds || []).includes(currentUserId);
                const isSelfPending = pendingSet.has(currentUserId);
                const assigned = (shift.assigneeIds || [])
                  .map((id) => memberMap.get(id))
                  .filter((m): m is ShiftMember => Boolean(m));

                return (
                  <div
                    key={shift._id}
                    onClick={() => onSelectShift(shift)}
                    style={{
                      borderLeft: `6px solid ${vis.hex}`,
                      backgroundColor: hexToRgba(vis.hex, 0.08),
                    }}
                    className="rounded-2xl border border-[#B8B8B8] dark:border-[#464D58] p-4 shadow-sm space-y-3 cursor-pointer active:scale-[0.99] transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className="inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md text-white mb-1"
                          style={{ backgroundColor: vis.hex }}
                        >
                          {vis.label}
                        </span>
                        <h3 className="text-base font-extrabold text-[#141414] dark:text-white leading-snug">
                          {shift.title}
                        </h3>
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-xl bg-black/10 dark:bg-white/10 px-2.5 py-1.5 text-xs font-extrabold shrink-0">
                        <Clock className="h-3.5 w-3.5 text-[#1473e6]" />
                        <span>
                          {shift.startTime}–{shift.endTime}
                        </span>
                      </div>
                    </div>

                    {shift.location && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4A4A4A] dark:text-[#C4CBD4]">
                        <MapPin className="h-3.5 w-3.5 text-[#1473e6] shrink-0" />
                        <span>{shift.location}</span>
                      </div>
                    )}

                    {/* Eingeteilte Helfer */}
                    <div className="flex flex-wrap gap-1.5">
                      {assigned.length === 0 ? (
                        <span className="text-xs italic opacity-70">
                          Noch keine Helfer eingetragen — hilf gerne mit!
                        </span>
                      ) : (
                        assigned.map((m) => {
                          const isGhost = pendingSet.has(m._id);
                          return (
                            <span
                              key={m._id}
                              className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg ${
                                isGhost
                                  ? 'border border-dashed border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                  : m._id === currentUserId
                                  ? 'bg-[#1473e6] text-white'
                                  : 'bg-white dark:bg-[#23272D] border border-[#C2C2C2] dark:border-[#4A505A]'
                              }`}
                            >
                              {isGhost && <Ghost className="h-3.5 w-3.5 text-amber-500" />}
                              <span>{m.displayName}</span>
                            </span>
                          );
                        })
                      )}
                    </div>

                    {/* Grosser Daumen-Button zum Beitreten / Austragen */}
                    <div className="pt-1">
                      {isJoined ? (
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-2 rounded-xl ${
                              isSelfPending
                                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-dashed border-amber-500'
                                : 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                            }`}
                          >
                            {isSelfPending ? (
                              <>
                                <Ghost className="h-4 w-4" /> Wartet auf Eltern
                              </>
                            ) : (
                              <>
                                <Check className="h-4 w-4" /> Du bist dabei!
                              </>
                            )}
                          </span>

                          <button
                            type="button"
                            disabled={joiningShift}
                            onClick={(e) => {
                              e.stopPropagation();
                              onJoinOrLeave(shift, 'leave');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/50 text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white px-3 py-2 text-xs font-bold min-h-[40px]"
                          >
                            <UserMinus className="h-4 w-4" /> Austragen
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={joiningShift}
                          onClick={(e) => {
                            e.stopPropagation();
                            onJoinOrLeave(shift, 'join');
                          }}
                          className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 px-4 text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm min-h-[44px]"
                        >
                          <UserPlus className="h-4 w-4" /> Ich helfe mit (Beitreten)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
