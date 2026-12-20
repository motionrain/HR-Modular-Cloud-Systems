'use client';

import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight,
  ClipboardCheck, Ghost, HandHeart, Plus, Repeat, UserMinus,
} from 'lucide-react';
import { PonyAssignmentRecord, PonyHorseRecord, PublicUser } from '@/types';
import {
  formatCareActivitiesText, getWeekParityInfo, isFooterHorse,
  PONY_ABSENCE_LABELS, PONY_CARE_MOOD_MAP, PONY_RECURRENCE_BADGE_META,
} from '@/lib/pony';
import { formatDateYmd, parseYmd } from '@/lib/shifts';

const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

interface Props {
  user: PublicUser;
  canManage: boolean;
  todayYmd: string;
  selectedDate: string;
  onSelectDate: (ymd: string) => void;
  weekDays: Date[];
  onStepWeek: (dir: -1 | 1) => void;
  onJumpToday: () => void;
  horses: PonyHorseRecord[];
  allAssignments: PonyAssignmentRecord[];
  cellMap: Map<string, PonyAssignmentRecord[]>;
  myChildIds: string[];
  onOpenCreate: (horseId: string, dateYmd: string) => void;
  onOpenEdit: (entry: PonyAssignmentRecord) => void;
  onOpenCareDoc: (entry: PonyAssignmentRecord) => void;
  onOpenAbsenceForEntry: (entry: PonyAssignmentRecord) => void;
  onTakeover: (entry: PonyAssignmentRecord) => Promise<void>;
  onParentApprove: (entry: PonyAssignmentRecord) => Promise<void>;
}

export function PonyMobileView({
  user,
  canManage,
  todayYmd,
  selectedDate,
  onSelectDate,
  weekDays,
  onStepWeek,
  onJumpToday,
  horses,
  allAssignments,
  cellMap,
  myChildIds,
  onOpenCreate,
  onOpenEdit,
  onOpenCareDoc,
  onOpenAbsenceForEntry,
  onTakeover,
  onParentApprove,
}: Props) {
  const parity = getWeekParityInfo(weekDays[0]);
  const weekTouchRef = useRef<{ x: number; y: number } | null>(null);

  const handleWeekStripTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    weekTouchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleWeekStripTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = weekTouchRef.current;
    weekTouchRef.current = null;
    if (!st || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - st.x;
    const dy = e.changedTouches[0].clientY - st.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      onStepWeek(dx < 0 ? 1 : -1);
    }
  };
  const isA = parity.code === 'A';

  // Heutige eigene Ponys fuer die grosse Kinder-Schnellkarte ganz oben
  const myTodayDuties = useMemo(() => {
    return allAssignments.filter((a) => {
      if (a.date !== todayYmd) return false;
      if (a.approvalStatus === 'pending_parent') return false;
      if (a.isAbsent && a.replacementUserId) return a.replacementUserId === user._id;
      return !a.isAbsent && a.userId === user._id;
    });
  }, [allAssignments, todayYmd, user._id]);

  // Punkt-Indikatoren pro Tag im 7-Tage-Streifen
  const dayBadges = useMemo(() => {
    const mine = new Set<string>();
    const needHelp = new Set<string>();
    for (const a of allAssignments) {
      if (a.userId === user._id || a.replacementUserId === user._id) {
        mine.add(a.date);
      }
      if (a.isAbsent && !a.replacementUserId) {
        needHelp.add(a.date);
      }
    }
    return { mine, needHelp };
  }, [allAssignments, user._id]);

  const selectedDateLabel = parseYmd(selectedDate).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  });
  const selectedIsToday = selectedDate === todayYmd;

  return (
    <div className="space-y-3.5">
      {/* 1. GROSSE KINDERFREUNDLICHE "MEIN HEUTIGES PONY" SCHNELL-KARTE */}
      {myTodayDuties.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 shadow-md space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Dein Einsatz heute
              </div>
              <div className="text-lg font-extrabold leading-tight mt-0.5">
                Hallo {user.profile.displayName || user.username}! 🐴
              </div>
            </div>
            <span className="text-xs font-extrabold bg-white/20 px-2.5 py-1 rounded-full shrink-0">
              Heute
            </span>
          </div>

          <div className="space-y-2">
            {myTodayDuties.map((duty) => (
              <div
                key={duty._id}
                className="rounded-xl bg-black/20 border border-white/20 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-base">
                    Pony: {duty.horseName}
                  </div>
                  {duty.careCompleted ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-emerald-400 text-emerald-950 px-2.5 py-0.5 rounded-full">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Erledigt!
                    </span>
                  ) : (
                    <span className="text-xs font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                      Noch offen
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCareDoc(duty)}
                    className={`w-full rounded-xl py-3 px-4 font-extrabold text-sm flex items-center justify-center gap-2 shadow transition active:scale-[0.98] ${
                      duty.careCompleted
                        ? 'bg-white/20 hover:bg-white/30 text-white'
                        : 'bg-white text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    <ClipboardCheck className="h-5 w-5 shrink-0" />
                    <span>
                      {duty.careCompleted
                        ? 'Pflege-Doku ansehen / aendern'
                        : 'Fertig? Pflege-Doku eintragen'}
                    </span>
                  </button>

                  {!duty.isAbsent && !duty.careCompleted && (
                    <button
                      type="button"
                      onClick={() => onOpenAbsenceForEntry(duty)}
                      className="w-full rounded-xl py-2 px-3 bg-rose-600/85 hover:bg-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <UserMinus className="h-4 w-4 shrink-0" />
                      <span>Ich kann heute nicht (Ersatz suchen)</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. WOCHEN-LEISTE (Woche A Blau / Woche B Violett) + 7 GROSSE TAGES-BUTTONS (Wischen = Woche wechseln) */}
      <div
        data-no-page-swipe="true"
        onTouchStart={handleWeekStripTouchStart}
        onTouchEnd={handleWeekStripTouchEnd}
        className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
          isA
            ? 'border-sky-500/75 bg-[#EDEDED] dark:bg-[#2A2E35]'
            : 'border-violet-500/75 bg-[#EDEDED] dark:bg-[#2E2A36]'
        }`}
      >
        <div
          className={`px-3 py-2 flex items-center justify-between gap-2 text-white ${
            isA
              ? 'bg-gradient-to-r from-[#1473e6] to-[#0284c7]'
              : 'bg-gradient-to-r from-[#6d28d9] to-[#9333ea]'
          }`}
        >
          <button
            type="button"
            onClick={() => onStepWeek(-1)}
            className="p-2 rounded-xl bg-white/15 active:bg-white/25"
            aria-label="Vorherige Woche"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="text-center min-w-0">
            <div className="font-extrabold text-sm leading-tight truncate">
              {parity.label}
            </div>
            <div className="text-[11px] text-white/85 font-semibold">
              {weekDays[0].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} –{' '}
              {weekDays[6].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </div>
          </div>

          <div className="flex items-center gap-1">
            {!selectedIsToday && (
              <button
                type="button"
                onClick={onJumpToday}
                className="px-2.5 py-1.5 rounded-xl bg-white/20 text-xs font-extrabold"
              >
                Heute
              </button>
            )}
            <button
              type="button"
              onClick={() => onStepWeek(1)}
              className="p-2 rounded-xl bg-white/15 active:bg-white/25"
              aria-label="Naechste Woche"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 7 grosse, leicht tippbare Tages-Kacheln */}
        <div className="grid grid-cols-7 gap-1 p-2">
          {weekDays.map((day, idx) => {
            const ymd = formatDateYmd(day);
            const isSelected = ymd === selectedDate;
            const isToday = ymd === todayYmd;
            const hasMine = dayBadges.mine.has(ymd);
            const hasNeed = dayBadges.needHelp.has(ymd);

            return (
              <button
                key={ymd}
                type="button"
                onClick={() => onSelectDate(ymd)}
                className={`rounded-xl py-2 px-1 flex flex-col items-center justify-center gap-0.5 transition min-h-[58px] border-2 ${
                  isSelected
                    ? isA
                      ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-md scale-[1.02]'
                      : 'bg-[#7c3aed] text-white border-[#7c3aed] shadow-md scale-[1.02]'
                    : isToday
                    ? 'bg-sky-500/15 border-sky-500 text-[#1473e6] dark:text-[#60A5FA]'
                    : 'bg-white dark:bg-[#22262C] border-transparent text-[#242424] dark:text-[#E2E6EC]'
                }`}
              >
                <span className="text-xs font-bold">{WEEKDAYS_SHORT[idx]}</span>
                <span className="text-base font-extrabold leading-none">{day.getDate()}.</span>
                <div className="flex items-center gap-0.5 h-2 mt-0.5">
                  {hasMine && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-[#1473e6]'
                      }`}
                    />
                  )}
                  {hasNeed && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Aktueller Tag Ueberschrift */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-extrabold text-[#141414] dark:text-white">
          {selectedDateLabel}
          {selectedIsToday && (
            <span className="ml-2 text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#1473e6] text-white">
              Heute
            </span>
          )}
        </h2>
        <span className="text-xs font-semibold text-[#4A4A4A] dark:text-[#C4CBD4]">
          Wischen: Seite wechseln
        </span>
      </div>

      {/* 3. PONY-KARTEN FUER DEN GEWAEHLTEN TAG (EINE KARTE PRO PONY) */}
      <div className="space-y-3">
        {horses.map((horse) => {
          const cellItems = cellMap.get(`${horse._id}|${selectedDate}`) || [];
          const hasAnyIssue = cellItems.some((i) => i.careHasIssue);
          const allDone =
            cellItems.length > 0 && cellItems.every((i) => i.careCompleted && !i.isAbsent);
          const anyNeedsReplacement = cellItems.some((i) => i.isAbsent && !i.replacementUserId);
          const userAlreadyBooked = cellItems.some(
            (i) => i.userId === user._id || i.replacementUserId === user._id
          );

          const isFooter = isFooterHorse(horse);
          return (
            <div
              key={horse._id}
              style={{ borderLeft: `6px solid ${horse.colorHex}` }}
              className={`rounded-2xl border shadow-sm overflow-hidden ${
                isFooter
                  ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-500/50 mt-2'
                  : 'bg-[#EDEDED] dark:bg-[#2F333A] border-[#BDBDBD] dark:border-[#464D58]'
              }`}
            >
              {/* Pony-Kopfzeile */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                  isFooter
                    ? 'bg-amber-500/15 dark:bg-amber-950/45 border-amber-500/35'
                    : 'bg-[#E3E3E3] dark:bg-[#262A30] border-[#CCCCCC] dark:border-[#3E444E]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isFooter ? (
                    <span className="text-lg leading-none" aria-hidden="true">🌾</span>
                  ) : (
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: horse.colorHex }}
                    />
                  )}
                  <h3 className="text-lg font-extrabold text-[#141414] dark:text-white truncate">
                    {horse.name}
                  </h3>
                </div>

                {hasAnyIssue ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-amber-600 text-white shrink-0">
                    <AlertTriangle className="h-3.5 w-3.5" /> Besonderheit
                  </span>
                ) : anyNeedsReplacement ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-rose-600 text-white shrink-0">
                    Ersatz gesucht!
                  </span>
                ) : allDone ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-600 text-white shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Versorgt
                  </span>
                ) : cellItems.length === 0 ? (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-black/10 dark:bg-white/10 text-[#555555] dark:text-[#BDBDBD] shrink-0">
                    Noch frei
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] shrink-0">
                    {cellItems.length} eingeteilt
                  </span>
                )}
              </div>

              {/* Eingeteilte Personen fuer dieses Pony */}
              <div className="p-3 space-y-2.5">
                {cellItems.map((item) => {
                  const isMine =
                    item.userId === user._id || item.replacementUserId === user._id;
                  const isGhostPending = item.approvalStatus === 'pending_parent';
                  const isUncertain = Boolean(item.isUncertain) && !item.isAbsent;
                  const isMyChildsEntry = myChildIds.includes(item.userId);
                  const needsReplacement = item.isAbsent && !item.replacementUserId;
                  const hasReplacement = item.isAbsent && Boolean(item.replacementUserId);
                  const isEffectiveCarer =
                    item.isAbsent && item.replacementUserId
                      ? item.replacementUserId === user._id
                      : !item.isAbsent && item.userId === user._id;
                  const canDoc =
                    canManage || (!needsReplacement && !isGhostPending && isEffectiveCarer);
                  const recBadge =
                    item.recurrence !== 'none'
                      ? PONY_RECURRENCE_BADGE_META[item.recurrence]
                      : null;

                  return (
                    <div
                      key={item._id}
                      onClick={() => onOpenEdit(item)}
                      className={`rounded-xl p-3 border-2 space-y-2.5 transition active:scale-[0.99] ${
                        isGhostPending
                          ? 'border-dashed border-amber-500 bg-amber-500/10'
                          : item.careHasIssue
                          ? 'bg-amber-500/15 border-amber-500'
                          : needsReplacement
                          ? 'bg-rose-500/15 border-rose-500'
                          : hasReplacement
                          ? 'bg-emerald-500/15 border-emerald-500/80'
                          : isUncertain
                          ? 'bg-orange-500/15 dark:bg-orange-500/20 border-orange-500'
                          : item.careCompleted
                          ? 'bg-emerald-500/10 border-emerald-500/70'
                          : isMine
                          ? 'bg-[#1473e6]/15 border-[#1473e6]'
                          : 'bg-white dark:bg-[#22262C] border-[#C4C4C4] dark:border-[#464D58]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          {isGhostPending && (
                            <Ghost className="h-4 w-4 text-amber-500 shrink-0" />
                          )}
                          <span
                            className={`text-base font-extrabold truncate ${
                              needsReplacement
                                ? 'line-through opacity-75 text-[#141414] dark:text-white'
                                : isUncertain
                                ? 'text-orange-700 dark:text-orange-200'
                                : 'text-[#141414] dark:text-white'
                            }`}
                          >
                            {item.userDisplayName}
                          </span>
                          {isUncertain && (
                            <span
                              title="Noch unsicher – Termin noch nicht fest zugesagt"
                              className="inline-flex items-center justify-center h-5 min-w-[20px] px-1 rounded-full bg-orange-500 text-white text-xs font-black leading-none shrink-0 shadow-sm"
                            >
                              ?
                            </span>
                          )}
                          {recBadge && (
                            <span
                              title={recBadge.title}
                              style={{ backgroundColor: recBadge.colorHex }}
                              className="inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-md text-white shadow-sm shrink-0"
                            >
                              <Repeat className="h-3 w-3 shrink-0" />
                              <span>{recBadge.shortLabel}</span>
                            </span>
                          )}
                        </div>

                        {canDoc && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenCareDoc(item);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold shadow-sm shrink-0 min-h-[40px] ${
                              item.careHasIssue
                                ? 'bg-amber-600 text-white'
                                : item.careCompleted
                                ? 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/50'
                                : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {item.careHasIssue ? (
                              <>
                                <AlertTriangle className="h-4 w-4" /> Info
                              </>
                            ) : item.careCompleted ? (
                              <>
                                {item.careMood && PONY_CARE_MOOD_MAP[item.careMood] ? (
                                  <span>{PONY_CARE_MOOD_MAP[item.careMood].emoji}</span>
                                ) : (
                                  <CheckCircle2 className="h-4 w-4" />
                                )}{' '}
                                Erledigt
                              </>
                            ) : (
                              <>
                                <ClipboardCheck className="h-4 w-4" /> Doku
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Erledigte Arbeiten & Notiz kompakt anzeigen */}
                      {item.careCompleted && (
                        <div className="text-xs text-[#333333] dark:text-[#D5DBE3] space-y-1">
                          {item.careActivities && item.careActivities.length > 0 && (
                            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              ✓ {formatCareActivitiesText(item.careActivities)}
                            </div>
                          )}
                          {item.careNote && (
                            <div
                              className={`rounded-lg px-2.5 py-1.5 text-xs ${
                                item.careHasIssue
                                  ? 'bg-rose-600/15 text-rose-700 dark:text-rose-200 font-bold border border-rose-500/40'
                                  : 'bg-black/5 dark:bg-white/5 italic'
                              }`}
                            >
                              {item.careHasIssue ? '⚠️ ' : '📝 '}„{item.careNote}“
                            </div>
                          )}
                        </div>
                      )}

                      {/* Geistereintrag Eltern-Freigabe */}
                      {isGhostPending && (
                        <div className="pt-2 border-t border-dashed border-amber-500/40 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                            👻 Wartet auf Eltern-Freigabe
                          </span>
                          {(isMyChildsEntry || canManage) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onParentApprove(item);
                              }}
                              className="rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1"
                            >
                              <Check className="h-4 w-4" /> Bestaetigen
                            </button>
                          )}
                        </div>
                      )}

                      {/* Abwesenheit -> grosser Vertreten-Button */}
                      {needsReplacement && (
                        <div className="pt-2 border-t border-rose-500/35 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-rose-600 dark:text-rose-300">
                            Fällt aus ({item.absenceReason ? PONY_ABSENCE_LABELS[item.absenceReason] : 'Abwesend'})
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onTakeover(item);
                            }}
                            className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm min-h-[40px]"
                          >
                            <HandHeart className="h-4 w-4" /> Ich springe ein!
                          </button>
                        </div>
                      )}

                      {hasReplacement && (
                        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          🔄 Vertretung: {item.replacementUserDisplayName}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Grosser freundlicher "+ Mich eintragen"-Button direkt auf der Pony-Karte */}
                {(!userAlreadyBooked || canManage) && (
                  <button
                    type="button"
                    onClick={() => onOpenCreate(horse._id, selectedDate)}
                    className="w-full rounded-xl py-2.5 px-3 border-2 border-dashed border-[#A8A8A8] dark:border-[#525A66] hover:border-[#1473e6] bg-white/60 dark:bg-[#22262C]/70 text-xs font-extrabold text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center gap-1.5 min-h-[44px] active:scale-[0.98] transition"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isFooter
                        ? canManage
                          ? 'Jemanden für Fütterung eintragen'
                          : 'Mich für Fütterung eintragen'
                        : canManage
                        ? `Jemanden bei ${horse.name} eintragen`
                        : `Mich bei ${horse.name} eintragen`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
