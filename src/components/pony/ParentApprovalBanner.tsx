'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check, Edit3, Ghost, HandHeart, RefreshCw, Trash2, X,
} from 'lucide-react';
import { PonyHorseRecord, PonyTaskKind, PublicUser } from '@/types';
import { formatYmdShortDe, PONY_TASK_META } from '@/lib/pony';

interface PendingApprovalItem {
  id: string;
  kind: 'pony' | 'shift';
  itemId: string;
  seriesId?: string | null;
  childUserId: string;
  childDisplayName: string;
  isMyChild: boolean;
  title: string;
  subtitle: string;
  date: string;
  horseId?: string;
  taskKind?: string;
  note?: string;
  createdAt: string;
}

interface ShiftOption {
  _id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
}

export function ParentApprovalBanner({
  currentUser,
  onActionDone,
}: {
  currentUser: PublicUser;
  onActionDone?: () => void;
}) {
  const [items, setItems] = useState<PendingApprovalItem[]>([]);
  const [horses, setHorses] = useState<PonyHorseRecord[]>([]);
  const [availableShifts, setAvailableShifts] = useState<ShiftOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inline-Edit State (fuer „Aendern“ direkt in der Benachrichtigung)
  const [editingItem, setEditingItem] = useState<PendingApprovalItem | null>(null);
  const [editHorseId, setEditHorseId] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editTaskKind, setEditTaskKind] = useState<PonyTaskKind>('misten_bewegen');
  const [editNote, setEditNote] = useState<string>('');
  const [editTargetShiftId, setEditTargetShiftId] = useState<string>('');

  const loadApprovals = useCallback(async () => {
    try {
      const res = await fetch('/api/parent-approvals', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.items || []);
      setHorses(json.horses || []);
      setAvailableShifts(json.availableShifts || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadApprovals();
    const timer = setInterval(() => void loadApprovals(), 30_000);
    const handler = () => void loadApprovals();
    window.addEventListener('hr-parent-approvals-changed', handler);
    return () => {
      clearInterval(timer);
      window.removeEventListener('hr-parent-approvals-changed', handler);
    };
  }, [loadApprovals, currentUser._id]);

  const startInlineEdit = (item: PendingApprovalItem) => {
    setEditingItem(item);
    if (item.kind === 'pony') {
      setEditHorseId(item.horseId || horses[0]?._id || '');
      setEditDate(item.date);
      setEditTaskKind((item.taskKind as PonyTaskKind) || 'misten_bewegen');
      setEditNote(item.note || '');
    } else {
      const altShift = availableShifts.find((s) => s._id !== item.itemId) || availableShifts[0];
      setEditTargetShiftId(altShift?._id || item.itemId);
    }
  };

  const runAction = async (
    item: PendingApprovalItem,
    action: 'approve' | 'takeover' | 'delete' | 'edit_pony' | 'move_shift',
    scope: 'single' | 'series' = 'single'
  ) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        kind: item.kind,
        itemId: item.itemId,
        childUserId: item.childUserId,
        action,
        scope,
      };
      if (action === 'edit_pony') {
        payload.horseId = editHorseId;
        payload.date = editDate;
        payload.taskKind = editTaskKind;
        payload.note = editNote;
      } else if (action === 'move_shift') {
        payload.targetShiftId = editTargetShiftId;
      }

      const res = await fetch('/api/parent-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || 'Aktion fehlgeschlagen.');
        return;
      }

      setEditingItem(null);
      const labelMap: Record<string, string> = {
        approve:
          scope === 'series'
            ? `Serie von ${item.childDisplayName} bestaetigt!`
            : `Termin von ${item.childDisplayName} bestaetigt!`,
        takeover: `Termin von ${item.childDisplayName} selbst uebernommen!`,
        delete: `Geistereintrag von ${item.childDisplayName} geloescht.`,
        edit_pony: `Pony-Termin von ${item.childDisplayName} geaendert & bestaetigt!`,
        move_shift: `Schicht von ${item.childDisplayName} geaendert & bestaetigt!`,
      };
      setFeedback(labelMap[action] || 'Gespeichert.');
      setTimeout(() => setFeedback(null), 4000);

      await loadApprovals();
      window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
      if (onActionDone) onActionDone();
    } finally {
      setBusyId(null);
    }
  };

  if (items.length === 0 && !feedback) return null;

  return (
    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/55 border-2 border-amber-500/80 p-3.5 space-y-2.5 shadow-md shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 dark:text-amber-200">
          <span className="h-7 w-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Ghost className="h-4 w-4" />
          </span>
          <div>
            <span>
              Eltern-Freigabe erforderlich ({items.length} Geistereintrag{items.length > 1 ? 'e' : ''})
            </span>
            <span className="block text-[11px] font-medium opacity-85">
              Kinder-Eintraege warten als Geistereintrag auf Bestaetigung, Aenderung, Uebernahme oder Loeschung
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadApprovals()}
          className="p-1.5 rounded-lg border border-amber-500/40 hover:bg-amber-500/15 text-amber-900 dark:text-amber-200"
          title="Aktualisieren"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold">
          {feedback}
        </div>
      )}

      <div className="space-y-2">
        {items.map((item) => {
          const isBusy = busyId === item.id;
          const isEditingThis = editingItem?.id === item.id;

          return (
            <div
              key={item.id}
              className="rounded-xl bg-white dark:bg-[#22262C] border border-dashed border-amber-500 p-3 space-y-2.5 shadow-sm"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Ghost className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-sm text-[#1E1E1E] dark:text-white">
                        {item.childDisplayName}
                      </span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40">
                        Geistereintrag • Wartet auf Eltern
                      </span>
                      {!item.isMyChild && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                          Verwaltungs-Sicht
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-xs text-[#1473e6] dark:text-[#60A5FA] mt-0.5">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD]">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                {/* 4 Eltern-Aktionen: Bestaetigen, Aendern, Uebernehmen, Loeschen */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runAction(item, 'approve', 'single')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-2.5 py-1.5 font-bold shadow-sm"
                  >
                    <Check className="h-3.5 w-3.5" /> Bestaetigen
                  </button>

                  {item.kind === 'pony' && item.seriesId && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runAction(item, 'approve', 'series')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-2.5 py-1.5 font-bold"
                      title="Alle Termine dieser Wiederholungs-Serie auf einmal bestaetigen"
                    >
                      <Check className="h-3.5 w-3.5" /> Ganze Serie
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      isEditingThis ? setEditingItem(null) : startInlineEdit(item)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#F2F2F2] dark:bg-[#32363E] hover:border-[#1473e6] px-2.5 py-1.5 font-semibold"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#1473e6]" /> Aendern
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runAction(item, 'takeover', 'single')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-2.5 py-1.5 font-bold"
                    title="Termin selbst anstelle des Kindes uebernehmen"
                  >
                    <HandHeart className="h-3.5 w-3.5" /> Uebernehmen
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runAction(item, 'delete', 'single')}
                    className="inline-flex items-center gap-1 rounded-lg text-rose-600 hover:bg-rose-500/15 border border-rose-500/40 px-2.5 py-1.5 font-bold"
                    title="Eintrag ablehnen / loeschen"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Loeschen
                  </button>
                </div>
              </div>

              {/* Inline-Aenderungsformular fuer Eltern */}
              {isEditingThis && (
                <div className="pt-2.5 border-t border-[#D4D4D4] dark:border-[#3E444E] flex flex-wrap items-end gap-2.5 text-xs">
                  {item.kind === 'pony' ? (
                    <>
                      <div>
                        <label className="block font-semibold mb-1">Pferd / Pony</label>
                        <select
                          value={editHorseId}
                          onChange={(e) => setEditHorseId(e.target.value)}
                          className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5 font-semibold"
                        >
                          {horses.map((h) => (
                            <option key={h._id} value={h._id}>
                              {h.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Datum</label>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Aufgabe</label>
                        <select
                          value={editTaskKind}
                          onChange={(e) => setEditTaskKind(e.target.value as PonyTaskKind)}
                          className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                        >
                          {(Object.keys(PONY_TASK_META) as PonyTaskKind[]).map((tk) => (
                            <option key={tk} value={tk}>
                              {PONY_TASK_META[tk].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex-1 min-w-[150px]">
                        <label className="block font-semibold mb-1">Notiz</label>
                        <input
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Notiz..."
                          className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(item, 'edit_pony')}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 font-bold"
                      >
                        Aendern &amp; Bestaetigen
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="flex-1 min-w-[240px]">
                        <label className="block font-semibold mb-1">
                          Auf andere Schicht umbuchen:
                        </label>
                        <select
                          value={editTargetShiftId}
                          onChange={(e) => setEditTargetShiftId(e.target.value)}
                          className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5 font-semibold"
                        >
                          {availableShifts.map((s) => (
                            <option key={s._id} value={s._id}>
                              {formatYmdShortDe(s.date)} • {s.startTime}–{s.endTime} • {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !editTargetShiftId}
                        onClick={() => void runAction(item, 'move_shift')}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 font-bold"
                      >
                        Schicht aendern &amp; Bestaetigen
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="p-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#525252]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
