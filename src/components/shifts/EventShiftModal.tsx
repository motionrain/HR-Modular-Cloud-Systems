'use client';

import React, { useMemo, useState } from 'react';
import {
  X, Zap, Clock, Users, Check, AlertCircle, Trash2, Search, Calendar as CalIcon,
  ListChecks, Plus, ArrowUp, ArrowDown, Lock, Unlock, UserPlus,
} from 'lucide-react';
import {
  ShiftEventRecord,
  ShiftGuestAssignee,
  ShiftRecord,
  ShiftRoleSlot,
  UserAbsenceRecord,
} from '@/types';
import {
  computeDurationMinutes,
  enumerateDatesBetween,
  formatMinutesAsHours,
  formatYmdWeekdayDe,
  minutesToTime,
  SLOT_TEMPLATE_GROUPS,
  timeToMinutes,
} from '@/lib/shifts';
import { findAbsenceForUserOnDate, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { EventHorseOption } from '@/components/shifts/EventEditorModal';

export interface EventMemberItem {
  _id: string;
  username: string;
  displayName: string;
  role: string;
  customRoleIds?: string[];
  avatarUrl: string | null;
  phone?: string;
  isChild?: boolean;
}

interface DraftRoleSlot {
  id: string;
  label: string;
  maxHelpers: number;
  assigneeIds: string[];
}

interface DraftGuest {
  id: string;
  name: string;
  note: string;
  slotId: string | null;
}

function makeTempId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function EventShiftModal({
  event,
  initialMode = 'single',
  initialAreaId,
  editingShift,
  members,
  horses = [],
  userAbsences,
  isAdmin,
  onSaved,
  onClose,
}: {
  event: ShiftEventRecord;
  initialMode?: 'single' | 'generate';
  initialAreaId?: string | null;
  editingShift?: ShiftRecord | null;
  members: EventMemberItem[];
  horses?: EventHorseOption[];
  userAbsences: UserAbsenceRecord[];
  isAdmin: boolean;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const isEditing = Boolean(editingShift);
  const [tab, setTab] = useState<'single' | 'generate'>(isEditing ? 'single' : initialMode);

  const eventDates = useMemo(
    () => enumerateDatesBetween(event.startDate, event.endDate || event.startDate),
    [event.startDate, event.endDate]
  );

  const defaultAreaId =
    editingShift?.areaId || initialAreaId || event.areas[0]?.id || '';
  const initialAreaObj = event.areas.find((a) => a.id === defaultAreaId) || null;

  // Einzelne Schicht
  const [areaId, setAreaId] = useState<string>(defaultAreaId);
  const [title, setTitle] = useState<string>(editingShift?.title || '');
  const [date, setDate] = useState<string>(editingShift?.date || event.startDate);
  const [startTime, setStartTime] = useState<string>(
    editingShift?.startTime || event.startTime || '10:00'
  );
  const [endTime, setEndTime] = useState<string>(editingShift?.endTime || '12:00');
  const [maxHelpers, setMaxHelpers] = useState<number>(
    typeof editingShift?.maxHelpers === 'number' ? editingShift.maxHelpers : 2
  );
  const [fixedAssignment, setFixedAssignment] = useState<boolean>(() => {
    if (editingShift && typeof editingShift.fixedAssignment === 'boolean') {
      return editingShift.fixedAssignment;
    }
    return Boolean(initialAreaObj?.fixedAssignment);
  });
  const [description, setDescription] = useState<string>(editingShift?.description || '');
  const [assigneeIds, setAssigneeIds] = useState<string[]>(editingShift?.assigneeIds || []);
  const [memberSearch, setMemberSearch] = useState('');

  // Externe Personen (nur Admin!)
  const [guests, setGuests] = useState<DraftGuest[]>(() =>
    (editingShift?.guestAssignees || []).map((g: ShiftGuestAssignee) => ({
      id: g.id,
      name: g.name,
      note: g.note || '',
      slotId: g.slotId || null,
    }))
  );
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestNote, setNewGuestNote] = useState('');
  const [newGuestSlotId, setNewGuestSlotId] = useState<string>('');

  // Optionale Unter-Einteilung / Posten
  const [useRoleSlots, setUseRoleSlots] = useState<boolean>(() => {
    if (editingShift) {
      return Boolean(editingShift.roleSlots && editingShift.roleSlots.length > 0);
    }
    return Boolean(initialAreaObj?.defaultSlots && initialAreaObj.defaultSlots.length > 0);
  });
  const [roleSlots, setRoleSlots] = useState<DraftRoleSlot[]>(() => {
    if (editingShift && editingShift.roleSlots && editingShift.roleSlots.length > 0) {
      return editingShift.roleSlots.map((sl) => ({
        id: sl.id,
        label: sl.label,
        maxHelpers: typeof sl.maxHelpers === 'number' ? sl.maxHelpers : 1,
        assigneeIds: [...(sl.assigneeIds || [])],
      }));
    }
    if (!editingShift && initialAreaObj?.defaultSlots && initialAreaObj.defaultSlots.length > 0) {
      return initialAreaObj.defaultSlots.map((ts) => ({
        id: makeTempId('slot'),
        label: ts.label,
        maxHelpers: typeof ts.maxHelpers === 'number' ? ts.maxHelpers : 1,
        assigneeIds: [],
      }));
    }
    return [];
  });
  const [newSlotLabel, setNewSlotLabel] = useState('');
  const [newSlotCap, setNewSlotCap] = useState(1);

  // Zeitblock-Generator
  const [genAreaIds, setGenAreaIds] = useState<string[]>(() =>
    initialAreaId ? [initialAreaId] : event.areas.map((a) => a.id)
  );
  const [genDate, setGenDate] = useState<string>(event.startDate);
  const [genStart, setGenStart] = useState<string>(event.startTime || '10:00');
  const [genEnd, setGenEnd] = useState<string>(event.endTime || '18:00');
  const [genDuration, setGenDuration] = useState<number>(120);
  const [genMaxHelpers, setGenMaxHelpers] = useState<number>(2);
  const [genPrefix, setGenPrefix] = useState<string>('');
  const [genFixedMode, setGenFixedMode] = useState<'area' | 'free' | 'fixed'>('area');

  const [genUseRoleSlots, setGenUseRoleSlots] = useState<boolean>(() =>
    Boolean(initialAreaId && initialAreaObj?.defaultSlots && initialAreaObj.defaultSlots.length > 0)
  );
  const [genRoleSlots, setGenRoleSlots] = useState<Array<{ label: string; maxHelpers: number }>>(() =>
    initialAreaId && initialAreaObj?.defaultSlots && initialAreaObj.defaultSlots.length > 0
      ? initialAreaObj.defaultSlots.map((ts) => ({
          label: ts.label,
          maxHelpers: typeof ts.maxHelpers === 'number' ? ts.maxHelpers : 1,
        }))
      : []
  );
  const [genNewSlotLabel, setGenNewSlotLabel] = useState('');
  const [genNewSlotCap, setGenNewSlotCap] = useState(1);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedArea = event.areas.find((a) => a.id === areaId) || null;
  const memberMap = useMemo(() => new Map(members.map((m) => [m._id, m])), [members]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const previewSlots = useMemo(() => {
    const s = timeToMinutes(genStart);
    const e = timeToMinutes(genEnd);
    if (e <= s || genDuration < 30) return [];
    const list: Array<{ start: string; end: string }> = [];
    let cur = s;
    while (cur < e && list.length < 24) {
      const next = Math.min(e, cur + genDuration);
      if (next - cur < 15) break;
      list.push({ start: minutesToTime(cur), end: minutesToTime(next) });
      cur = next;
    }
    return list;
  }, [genStart, genEnd, genDuration]);

  const handleAreaSelectChange = (nextAreaId: string) => {
    setAreaId(nextAreaId);
    if (!isEditing) {
      const nextArea = event.areas.find((a) => a.id === nextAreaId);
      if (nextArea) {
        setFixedAssignment(Boolean(nextArea.fixedAssignment));
        if (nextArea.defaultSlots && nextArea.defaultSlots.length > 0 && roleSlots.length === 0) {
          setUseRoleSlots(true);
          setRoleSlots(
            nextArea.defaultSlots.map((ts) => ({
              id: makeTempId('slot'),
              label: ts.label,
              maxHelpers: typeof ts.maxHelpers === 'number' ? ts.maxHelpers : 1,
              assigneeIds: [],
            }))
          );
        }
      }
    }
  };

  const toggleAssignee = (uid: string) => {
    setAssigneeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleGenArea = (aid: string) => {
    setGenAreaIds((prev) =>
      prev.includes(aid) ? prev.filter((id) => id !== aid) : [...prev, aid]
    );
  };

  const handleAddGuest = (forcedSlotId?: string | null) => {
    const clean = newGuestName.trim();
    if (!clean) return;
    const targetSlot =
      forcedSlotId !== undefined
        ? forcedSlotId
        : useRoleSlots
        ? newGuestSlotId || roleSlots[0]?.id || null
        : null;
    setGuests((prev) => [
      ...prev,
      {
        id: makeTempId('guest'),
        name: clean,
        note: newGuestNote.trim(),
        slotId: targetSlot,
      },
    ]);
    setNewGuestName('');
    setNewGuestNote('');
  };

  const removeGuest = (gid: string) => {
    setGuests((prev) => prev.filter((g) => g.id !== gid));
  };

  // Single-shift slot helpers
  const addSingleSlot = (label: string, cap: number) => {
    const clean = label.trim().slice(0, 60);
    if (!clean) return;
    setRoleSlots((prev) => {
      if (prev.some((s) => s.label.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, { id: makeTempId('slot'), label: clean, maxHelpers: cap, assigneeIds: [] }];
    });
  };

  const applySingleSlotTemplates = (items: Array<{ label: string; maxHelpers: number }>) => {
    setRoleSlots((prev) => {
      const next = [...prev];
      for (const it of items) {
        if (!next.some((s) => s.label.toLowerCase() === it.label.toLowerCase())) {
          next.push({
            id: makeTempId('slot'),
            label: it.label,
            maxHelpers: it.maxHelpers,
            assigneeIds: [],
          });
        }
      }
      return next;
    });
  };

  const moveSingleSlot = (idx: number, dir: -1 | 1) => {
    const t = idx + dir;
    if (t < 0 || t >= roleSlots.length) return;
    setRoleSlots((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[t];
      copy[t] = tmp;
      return copy;
    });
  };

  const assignMemberToSlot = (slotIdx: number, uid: string) => {
    if (!uid) return;
    setRoleSlots((prev) =>
      prev.map((sl, i) =>
        i === slotIdx
          ? { ...sl, assigneeIds: Array.from(new Set([...sl.assigneeIds, uid])) }
          : sl
      )
    );
  };

  const removeMemberFromSlot = (slotIdx: number, uid: string) => {
    setRoleSlots((prev) =>
      prev.map((sl, i) =>
        i === slotIdx
          ? { ...sl, assigneeIds: sl.assigneeIds.filter((id) => id !== uid) }
          : sl
      )
    );
  };

  // Generator slot helpers
  const addGenSlot = (label: string, cap: number) => {
    const clean = label.trim().slice(0, 60);
    if (!clean) return;
    setGenRoleSlots((prev) => {
      if (prev.some((s) => s.label.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, { label: clean, maxHelpers: cap }];
    });
  };

  const applyGenSlotTemplates = (items: Array<{ label: string; maxHelpers: number }>) => {
    setGenRoleSlots((prev) => {
      const next = [...prev];
      for (const it of items) {
        if (!next.some((s) => s.label.toLowerCase() === it.label.toLowerCase())) {
          next.push({ label: it.label, maxHelpers: it.maxHelpers });
        }
      }
      return next;
    });
  };

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaId && event.areas.length > 0) {
      setError('Bitte einen Bereich auswählen.');
      return;
    }
    const cleanSlots: ShiftRoleSlot[] = useRoleSlots
      ? roleSlots
          .filter((sl) => sl.label.trim().length > 0)
          .map((sl) => ({
            id: sl.id,
            label: sl.label.trim(),
            maxHelpers: sl.maxHelpers,
            assigneeIds: Array.from(new Set(sl.assigneeIds)),
          }))
      : [];

    if (useRoleSlots && cleanSlots.length === 0) {
      setError('Bitte mindestens einen Posten hinzufügen oder die Unter-Einteilung deaktivieren.');
      return;
    }

    const validSlotIds = new Set(cleanSlots.map((s) => s.id));
    const cleanGuests = guests
      .filter((g) => g.name.trim().length > 0)
      .map((g) => ({
        id: g.id,
        name: g.name.trim(),
        note: g.note.trim(),
        slotId: cleanSlots.length > 0 ? (g.slotId && validSlotIds.has(g.slotId) ? g.slotId : cleanSlots[0].id) : null,
      }));

    setSaving(true);
    setError(null);
    try {
      const resolvedTitle = title.trim() || selectedArea?.name || 'Schicht';
      if (editingShift) {
        const bodyPayload: Record<string, unknown> = {
          action: 'update',
          eventId: event._id,
          eventTitle: event.title,
          areaId: areaId || null,
          areaName: selectedArea?.name || null,
          title: resolvedTitle,
          date,
          startTime,
          endTime,
          maxHelpers,
          fixedAssignment,
          roleSlots: cleanSlots,
          description: description.trim(),
          assigneeIds: cleanSlots.length > 0 ? undefined : assigneeIds,
        };
        if (isAdmin) {
          bodyPayload.guestAssignees = cleanGuests;
        }
        const res = await fetch(`/api/shifts/${encodeURIComponent(editingShift._id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Schicht konnte nicht gespeichert werden.');
          return;
        }
      } else {
        const bodyPayload: Record<string, unknown> = {
          eventId: event._id,
          eventTitle: event.title,
          areaId: areaId || null,
          areaName: selectedArea?.name || null,
          title: resolvedTitle,
          shiftType: 'event',
          color: event.color,
          colorHex: selectedArea?.colorHex || event.colorHex,
          date,
          startTime,
          endTime,
          maxHelpers,
          fixedAssignment,
          roleSlots: cleanSlots.length > 0 ? cleanSlots : undefined,
          description: description.trim(),
          location: event.location,
          assigneeIds: cleanSlots.length > 0 ? [] : assigneeIds,
          recurrence: 'none',
        };
        if (isAdmin && cleanGuests.length > 0) {
          bodyPayload.guestAssignees = cleanGuests;
        }
        const res = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Schicht konnte nicht angelegt werden.');
          return;
        }
      }
      await onSaved();
      onClose();
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (genAreaIds.length === 0) {
      setError('Bitte mindestens einen Bereich auswählen.');
      return;
    }
    if (previewSlots.length === 0) {
      setError('Bitte einen gültigen Zeitraum wählen (Endzeit nach Startzeit).');
      return;
    }
    const cleanGenSlots = genUseRoleSlots
      ? genRoleSlots
          .filter((sl) => sl.label.trim().length > 0)
          .map((sl) => ({ label: sl.label.trim(), maxHelpers: sl.maxHelpers }))
      : [];

    if (genUseRoleSlots && cleanGenSlots.length === 0) {
      setError('Bitte mindestens einen Posten hinzufügen oder die Unter-Einteilung deaktivieren.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/shift-events/${encodeURIComponent(event._id)}/generate-shifts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            areaIds: genAreaIds,
            date: genDate,
            startTime: genStart,
            endTime: genEnd,
            slotDurationMinutes: genDuration,
            maxHelpers: genMaxHelpers,
            roleSlots: cleanGenSlots,
            useAreaDefaultSlots: !genUseRoleSlots,
            fixedAssignmentOverride:
              genFixedMode === 'area' ? null : genFixedMode === 'fixed',
            titlePrefix: genPrefix.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Zeitblöcke konnten nicht erstellt werden.');
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Netzwerkfehler beim Erzeugen der Schichten.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShift = async () => {
    if (!editingShift) return;
    if (!window.confirm(`Schicht „${editingShift.title}“ (${editingShift.startTime}–${editingShift.endTime}) wirklich löschen?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(editingShift._id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await onSaved();
        onClose();
      } else {
        const json = await res.json().catch(() => ({}));
        setError(json.error || 'Löschen fehlgeschlagen.');
      }
    } finally {
      setSaving(false);
    }
  };

  const singleDuration = computeDurationMinutes(startTime, endTime);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#A8A8A8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#25282D] border-b border-[#BDBDBD] dark:border-[#444850] shrink-0">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-[#1E1E1E] dark:text-[#F2F2F2]">
              {isEditing ? 'Schicht bearbeiten' : `Schichten für „${event.title}“ anlegen`}
            </h3>
            <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">
              Frei eintragen oder gesperrt (feste Zuteilung) • Mit optionaler Posten-Auswahl
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch (nur beim Neuanlegen) */}
        {!isEditing && (
          <div className="px-4 sm:px-5 pt-3 bg-[#E6E6E6] dark:bg-[#292C32] border-b border-[#C8C8C8] dark:border-[#40444C] flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('single');
                setError(null);
              }}
              className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                tab === 'single'
                  ? 'border-[#1473e6] text-[#1473e6] bg-[#EDEDED] dark:bg-[#2F3238]'
                  : 'border-transparent text-[#555555] dark:text-[#A3A3A3] hover:text-[#1E1E1E]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Einzelne Schicht</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('generate');
                setError(null);
              }}
              className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                tab === 'generate'
                  ? 'border-[#1473e6] text-[#1473e6] bg-[#EDEDED] dark:bg-[#2F3238]'
                  : 'border-transparent text-[#555555] dark:text-[#A3A3A3] hover:text-[#1E1E1E]'
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>Zeitblöcke automatisch erzeugen</span>
            </button>
          </div>
        )}

        {/* Content */}
        {tab === 'single' ? (
          <form onSubmit={handleSaveSingle} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-3 py-2 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Bereich / Tätigkeit *</label>
                <select
                  value={areaId}
                  onChange={(e) => handleAreaSelectChange(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] text-[#1E1E1E] dark:text-[#F2F2F2] px-3 py-2 text-xs font-semibold"
                >
                  {event.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  Schicht-Bezeichnung (optional)
                </label>
                <input
                  type="text"
                  placeholder={selectedArea ? `z. B. ${selectedArea.name} – Schicht 1` : 'z. B. Frühschicht, Aufbau Zelt...'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>
            </div>

            {/* Einteilungs-Modus: Frei eintragen vs. Gesperrt (feste Zuteilung) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFixedAssignment(false)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  !fixedAssignment
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 shadow-sm'
                    : 'bg-white dark:bg-[#23262B] border-[#BDBDBD] dark:border-[#4A4E57]'
                }`}
              >
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Frei eintragen</span>
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Mitglieder können sich selbst ein- und austragen (z. B. Kasse, Springer)
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFixedAssignment(true)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  fixedAssignment
                    ? 'bg-amber-500/15 border-amber-500 text-amber-900 dark:text-amber-200 shadow-sm'
                    : 'bg-white dark:bg-[#23262B] border-[#BDBDBD] dark:border-[#4A4E57]'
                }`}
              >
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Gesperrt (Feste Zuteilung)</span>
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Zuteilung durch Admin/Manager/Verwaltung; Platz wird nur bei Krank/Urlaub frei
                </div>
              </button>
            </div>

            {/* Datum + Zeiten */}
            <div>
              <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                <CalIcon className="h-3.5 w-3.5" /> Datum &amp; Uhrzeit *
              </label>
              {eventDates.length > 1 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {eventDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDate(d)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        date === d
                          ? 'bg-[#1473e6] text-white border-[#1473e6]'
                          : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                      }`}
                    >
                      {formatYmdWeekdayDe(d)}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0">Von</span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0">Bis</span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                  />
                </div>
              </div>
              <div className="text-[11px] text-[#555555] dark:text-[#A3A3A3] mt-1">
                Dauer: <strong>{formatMinutesAsHours(singleDuration)}</strong>
              </div>
            </div>

            {/* OPTIONALE UNTER-EINTEILUNG / POSTEN */}
            <div className="rounded-2xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#BDBDBD] dark:border-[#444850] p-3.5 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useRoleSlots}
                  onChange={(e) => setUseRoleSlots(e.target.checked)}
                  className="h-4 w-4 mt-0.5 accent-[#1473e6]"
                />
                <div>
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <ListChecks className="h-4 w-4 text-indigo-500" />
                    <span>Optionale Unter-Einteilung / Posten festlegen</span>
                  </div>
                  <p className="text-[11px] text-[#555] dark:text-[#A3A3A3]">
                    Für einzelne Ponys (Hummel, Lotti...) oder konkrete Aufgaben (Pommes, Grill, Ausgabe).
                  </p>
                </div>
              </label>

              {useRoleSlots && (
                <div className="space-y-3 pt-1 border-t border-[#CCCCCC] dark:border-[#3E424A]">
                  <div className="flex flex-wrap gap-1.5">
                    {horses.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          applySingleSlotTemplates(
                            horses.map((h) => ({ label: h.name, maxHelpers: 1 }))
                          )
                        }
                        className="rounded-lg bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/35 text-purple-800 dark:text-purple-200 px-2.5 py-1 text-[11px] font-bold"
                      >
                        + Alle Pferde aus Pony-Plan ({horses.length})
                      </button>
                    )}
                    {SLOT_TEMPLATE_GROUPS.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => applySingleSlotTemplates(grp.slots)}
                        className="rounded-lg bg-sky-600/10 hover:bg-sky-600/20 border border-sky-500/30 text-sky-800 dark:text-sky-200 px-2.5 py-1 text-[11px] font-bold"
                      >
                        + {grp.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Posten eingeben (z. B. Hummel, Pommes, Grill)..."
                      value={newSlotLabel}
                      onChange={(e) => setNewSlotLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSingleSlot(newSlotLabel, newSlotCap);
                          setNewSlotLabel('');
                        }
                      }}
                      className="flex-1 min-w-[170px] rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] px-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                    />
                    <select
                      value={newSlotCap}
                      onChange={(e) => setNewSlotCap(Number(e.target.value))}
                      className="rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] text-[#1E1E1E] dark:text-[#F2F2F2] px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value={1}>1 Mitglied</option>
                      <option value={2}>2 Mitglieder</option>
                      <option value={3}>3 Mitglieder</option>
                      <option value={4}>4 Mitglieder</option>
                      <option value={0}>Unbegrenzt</option>
                    </select>
                    <button
                      type="button"
                      disabled={!newSlotLabel.trim()}
                      onClick={() => {
                        addSingleSlot(newSlotLabel, newSlotCap);
                        setNewSlotLabel('');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Posten</span>
                    </button>
                  </div>

                  {roleSlots.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#B0B0B0] dark:border-[#525660] p-3 text-center text-xs text-[#666] dark:text-[#AAA]">
                      Noch keine Posten angelegt – nutze eine Vorlage oder gib eigene Posten ein.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {roleSlots.map((sl, idx) => (
                        <div
                          key={sl.id}
                          className="rounded-xl bg-white dark:bg-[#1E2126] border border-[#C6C6C6] dark:border-[#444850] p-2.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={sl.label}
                              onChange={(e) =>
                                setRoleSlots((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, label: e.target.value } : item
                                  )
                                )
                              }
                              className="flex-1 min-w-[130px] rounded-lg border border-transparent hover:border-[#C0C0C0] focus:border-[#1473e6] bg-transparent px-2 py-1 text-xs font-bold outline-none"
                            />
                            <select
                              value={sl.maxHelpers}
                              onChange={(e) =>
                                setRoleSlots((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, maxHelpers: Number(e.target.value) }
                                      : item
                                  )
                                )
                              }
                              className="rounded-lg border border-[#C0C0C0] dark:border-[#4A4E57] bg-white dark:bg-[#2A2E36] text-[#1E1E1E] dark:text-[#F2F2F2] px-2 py-1 text-[11px] font-bold"
                            >
                              <option value={1}>1 Mitglied</option>
                              <option value={2}>2 Mitglieder</option>
                              <option value={3}>3 Mitglieder</option>
                              <option value={4}>4 Mitglieder</option>
                              <option value={0}>Unbegrenzt</option>
                            </select>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSingleSlot(idx, -1)}
                              className="p-1 rounded hover:bg-black/10 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === roleSlots.length - 1}
                              onClick={() => moveSingleSlot(idx, 1)}
                              className="p-1 rounded hover:bg-black/10 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRoleSlots((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 rounded text-rose-600 hover:bg-rose-500/15"
                              title="Posten entfernen"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Direkte Mitglieder-Zuweisung für diesen Posten */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {sl.assigneeIds.map((uid) => (
                              <span
                                key={uid}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1473e6]/15 border border-[#1473e6]/40 text-[#1473e6] dark:text-[#93C5FD] px-2 py-0.5 text-[11px] font-bold"
                              >
                                <span>{memberMap.get(uid)?.displayName || 'Unbekannt'}</span>
                                <button
                                  type="button"
                                  onClick={() => removeMemberFromSlot(idx, uid)}
                                  className="hover:text-rose-500 font-extrabold"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                            {guests
                              .filter((g) => g.slotId === sl.id)
                              .map((g) => (
                                <span
                                  key={g.id}
                                  className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 border border-violet-500/40 text-violet-800 dark:text-violet-200 px-2 py-0.5 text-[11px] font-bold"
                                >
                                  <span>
                                    {g.name} <span className="opacity-75">(Extern)</span>
                                  </span>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => removeGuest(g.id)}
                                      className="hover:text-rose-500 font-extrabold"
                                    >
                                      ×
                                    </button>
                                  )}
                                </span>
                              ))}
                            <select
                              value=""
                              onChange={(e) => assignMemberToSlot(idx, e.target.value)}
                              className="rounded-lg border border-dashed border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-2.5 py-1 text-[11px] font-semibold text-[#1E1E1E] dark:text-[#F2F2F2] outline-none focus:border-[#1473e6]"
                            >
                              <option value="">+ Mitglied zuteilen...</option>
                              {members
                                .filter((m) => !sl.assigneeIds.includes(m._id))
                                .map((m) => {
                                  const abs = findAbsenceForUserOnDate(userAbsences, m._id, date);
                                  return (
                                    <option key={m._id} value={m._id}>
                                      {m.displayName}
                                      {abs ? ` (${USER_ABSENCE_REASON_LABELS[abs.reason]})` : ''}
                                    </option>
                                  );
                                })}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Normale Mitgliederzahl & Zuweisung (nur wenn KEINE Posten aktiv sind) */}
            {!useRoleSlots && (
              <>
                <div>
                  <label className="block text-xs font-bold mb-1.5 flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> Benötigte Mitglieder für diese Schicht
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 4, 6, 0].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setMaxHelpers(num)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          maxHelpers === num
                            ? 'bg-[#1473e6] text-white border-[#1473e6]'
                            : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                        }`}
                      >
                        {num === 0 ? 'Unbegrenzt' : num === 1 ? '1 Mitglied' : `${num} Mitglieder`}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={maxHelpers}
                      onChange={(e) =>
                        setMaxHelpers(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                      }
                      className="w-20 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-2.5 py-1.5 text-xs font-bold text-center"
                    />
                  </div>
                </div>

                {/* Mitglieder direkt zuteilen */}
                <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#C0C0C0] dark:border-[#444850] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      Mitglieder direkt zuteilen ({assigneeIds.length} ausgewählt)
                    </span>
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#777]" />
                      <input
                        type="text"
                        placeholder="Suchen..."
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        className="rounded-lg border border-[#B8B8B8] dark:border-[#525660] bg-white dark:bg-[#1E2126] pl-7 pr-2.5 py-1 text-xs w-40 outline-none"
                      />
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                    {filteredMembers.map((m) => {
                      const checked = assigneeIds.includes(m._id);
                      const abs = findAbsenceForUserOnDate(userAbsences, m._id, date);
                      return (
                        <button
                          key={m._id}
                          type="button"
                          onClick={() => toggleAssignee(m._id)}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs border transition ${
                            checked
                              ? 'bg-[#1473e6]/15 border-[#1473e6] font-bold text-[#1473e6] dark:text-[#93C5FD]'
                              : 'bg-white dark:bg-[#1E2126] border-[#C8C8C8] dark:border-[#444850]'
                          }`}
                        >
                          <span className="truncate">
                            {m.displayName}
                            {abs && (
                              <span className="ml-1 text-[10px] text-rose-600 dark:text-rose-400">
                                ({USER_ABSENCE_REASON_LABELS[abs.reason]})
                              </span>
                            )}
                          </span>
                          {checked && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* NUR ADMIN: Externe Personen ohne Benutzerkonto hinzufügen */}
            {isAdmin && (
              <div className="rounded-2xl bg-violet-500/10 border border-violet-500/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                    <UserPlus className="h-4 w-4" />
                    <span>Externe Personen ohne Benutzerkonto (nur Admin)</span>
                  </div>
                  {guests.length > 0 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-600 text-white">
                      {guests.length} eingetragen
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Name der Person (z. B. Oma Sabine, Eltern Max)..."
                    value={newGuestName}
                    onChange={(e) => setNewGuestName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddGuest();
                      }
                    }}
                    className="flex-1 min-w-[160px] rounded-xl border border-violet-500/40 bg-white dark:bg-[#1E2126] px-3 py-1.5 text-xs outline-none focus:border-violet-500"
                  />
                  {useRoleSlots && roleSlots.length > 0 && (
                    <select
                      value={newGuestSlotId || roleSlots[0]?.id || ''}
                      onChange={(e) => setNewGuestSlotId(e.target.value)}
                      className="rounded-xl border border-violet-500/40 bg-white dark:bg-[#1E2126] text-[#1E1E1E] dark:text-[#F2F2F2] px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {roleSlots.map((sl) => (
                        <option key={sl.id} value={sl.id}>
                          Posten: {sl.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    placeholder="Notiz (optional)"
                    value={newGuestNote}
                    onChange={(e) => setNewGuestNote(e.target.value)}
                    className="w-36 rounded-xl border border-violet-500/40 bg-white dark:bg-[#1E2126] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newGuestName.trim()}
                    onClick={() => handleAddGuest()}
                    className="inline-flex items-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Hinzufügen</span>
                  </button>
                </div>

                {guests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {guests.map((g) => {
                      const slotName = g.slotId
                        ? roleSlots.find((sl) => sl.id === g.slotId)?.label
                        : null;
                      return (
                        <span
                          key={g.id}
                          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#1E2126] border border-violet-500/40 px-2.5 py-1 text-[11px] font-bold text-violet-900 dark:text-violet-200"
                        >
                          <span>{g.name}</span>
                          {slotName && <span className="text-[10px] opacity-80">• {slotName}</span>}
                          {g.note && <span className="text-[10px] opacity-70">({g.note})</span>}
                          <button
                            type="button"
                            onClick={() => removeGuest(g.id)}
                            className="text-rose-600 hover:text-rose-500 ml-0.5 font-extrabold"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">Hinweis / Aufgabe (optional)</label>
              <input
                type="text"
                placeholder="z. B. Wechselgeld abholen, Einweisung durch Leitung..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444850]">
              <div>
                {isEditing && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDeleteShift()}
                    className="inline-flex items-center gap-1 rounded-xl text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 px-3 py-2 text-xs font-bold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Löschen</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3A3E46] px-4 py-2 text-xs font-semibold"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-5 py-2 text-xs shadow-sm"
                >
                  {saving ? 'Speichert...' : isEditing ? 'Schicht speichern' : 'Schicht anlegen'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* TAB 2: ZEITBLÖCKE AUTOMATISCH ERZEUGEN */
          <form onSubmit={handleGenerate} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-3 py-2 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold">Für welche Bereiche Schichten erzeugen?</label>
                <button
                  type="button"
                  onClick={() =>
                    setGenAreaIds(
                      genAreaIds.length === event.areas.length ? [] : event.areas.map((a) => a.id)
                    )
                  }
                  className="text-[11px] font-bold text-[#1473e6] hover:underline"
                >
                  {genAreaIds.length === event.areas.length ? 'Keine auswählen' : 'Alle auswählen'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {event.areas.map((a) => {
                  const active = genAreaIds.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleGenArea(a.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                        active
                          ? 'text-white border-transparent shadow-sm'
                          : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                      }`}
                      style={active ? { backgroundColor: a.colorHex } : undefined}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      <span>{a.name}</span>
                      {a.fixedAssignment && <Lock className="h-3 w-3 opacity-80" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Datum</label>
                <input
                  type="date"
                  required
                  value={genDate}
                  onChange={(e) => setGenDate(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Von Uhrzeit</label>
                <input
                  type="time"
                  required
                  value={genStart}
                  onChange={(e) => setGenStart(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Bis Uhrzeit</label>
                <input
                  type="time"
                  required
                  value={genEnd}
                  onChange={(e) => setGenEnd(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1.5">Dauer pro Schicht</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { min: 60, label: '1 Std.' },
                    { min: 90, label: '1,5 Std.' },
                    { min: 120, label: '2 Std.' },
                    { min: 180, label: '3 Std.' },
                    { min: 240, label: '4 Std.' },
                  ].map((opt) => (
                    <button
                      key={opt.min}
                      type="button"
                      onClick={() => setGenDuration(opt.min)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                        genDuration === opt.min
                          ? 'bg-[#1473e6] text-white border-[#1473e6]'
                          : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5">Eintragungs-Regel</label>
                <select
                  value={genFixedMode}
                  onChange={(e) => setGenFixedMode(e.target.value as 'area' | 'free' | 'fixed')}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] text-[#1E1E1E] dark:text-[#F2F2F2] px-3 py-2 text-xs font-semibold"
                >
                  <option value="area">Vom jeweiligen Bereich übernehmen</option>
                  <option value="free">Alle als „Frei eintragen“</option>
                  <option value="fixed">Alle als „Gesperrt (Feste Zuteilung)“</option>
                </select>
              </div>
            </div>

            {/* Optionale Posten für alle Zeitblöcke */}
            <div className="rounded-2xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#BDBDBD] dark:border-[#444850] p-3.5 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={genUseRoleSlots}
                  onChange={(e) => setGenUseRoleSlots(e.target.checked)}
                  className="h-4 w-4 mt-0.5 accent-[#1473e6]"
                />
                <div>
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <ListChecks className="h-4 w-4 text-indigo-500" />
                    <span>Unter-Einteilung / Posten für jeden Zeitblock anlegen (optional)</span>
                  </div>
                  <p className="text-[11px] text-[#555] dark:text-[#A3A3A3]">
                    z. B. für Pony führen (alle Pferde) oder Küche (Pommes, Grill, Ausgabe).
                  </p>
                </div>
              </label>

              {genUseRoleSlots && (
                <div className="space-y-2.5 pt-1 border-t border-[#CCCCCC] dark:border-[#3E424A]">
                  <div className="flex flex-wrap gap-1.5">
                    {horses.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          applyGenSlotTemplates(
                            horses.map((h) => ({ label: h.name, maxHelpers: 1 }))
                          )
                        }
                        className="rounded-lg bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/35 text-purple-800 dark:text-purple-200 px-2.5 py-1 text-[11px] font-bold"
                      >
                        + Alle Pferde aus Pony-Plan ({horses.length})
                      </button>
                    )}
                    {SLOT_TEMPLATE_GROUPS.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => applyGenSlotTemplates(grp.slots)}
                        className="rounded-lg bg-sky-600/10 hover:bg-sky-600/20 border border-sky-500/30 text-sky-800 dark:text-sky-200 px-2.5 py-1 text-[11px] font-bold"
                      >
                        + {grp.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Posten eingeben (z. B. Hummel, Pommes, Grill)..."
                      value={genNewSlotLabel}
                      onChange={(e) => setGenNewSlotLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addGenSlot(genNewSlotLabel, genNewSlotCap);
                          setGenNewSlotLabel('');
                        }
                      }}
                      className="flex-1 min-w-[160px] rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] px-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                    />
                    <select
                      value={genNewSlotCap}
                      onChange={(e) => setGenNewSlotCap(Number(e.target.value))}
                      className="rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] text-[#1E1E1E] dark:text-[#F2F2F2] px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value={1}>1 Mitglied</option>
                      <option value={2}>2 Mitglieder</option>
                      <option value={3}>3 Mitglieder</option>
                      <option value={0}>Unbegrenzt</option>
                    </select>
                    <button
                      type="button"
                      disabled={!genNewSlotLabel.trim()}
                      onClick={() => {
                        addGenSlot(genNewSlotLabel, genNewSlotCap);
                        setGenNewSlotLabel('');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Posten</span>
                    </button>
                  </div>

                  {genRoleSlots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {genRoleSlots.map((sl, idx) => (
                        <span
                          key={`${sl.label}_${idx}`}
                          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#1E2126] border border-[#C6C6C6] dark:border-[#4A4E57] px-2.5 py-1 text-[11px] font-bold"
                        >
                          <span>{sl.label}</span>
                          <span className="text-[10px] text-[#666] dark:text-[#AAA]">
                            ({sl.maxHelpers === 0 ? '∞' : `${sl.maxHelpers}×`})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setGenRoleSlots((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-600 hover:text-rose-500 ml-0.5 font-extrabold"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!genUseRoleSlots && (
                <div>
                  <label className="block text-xs font-bold mb-1.5">Mitglieder pro Schicht</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 0].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setGenMaxHelpers(num)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                          genMaxHelpers === num
                            ? 'bg-[#1473e6] text-white border-[#1473e6]'
                            : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                        }`}
                      >
                        {num === 0 ? 'Unbegrenzt' : num}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className={genUseRoleSlots ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-bold mb-1.5">Eigener Name-Zusatz (optional)</label>
                <input
                  type="text"
                  placeholder="leer = Bereichsname – Schicht 1, 2..."
                  value={genPrefix}
                  onChange={(e) => setGenPrefix(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#C0C0C0] dark:border-[#444850] p-3.5 space-y-2">
              <div className="text-xs font-extrabold">
                Vorschau: {previewSlots.length} Zeitblöcke × {genAreaIds.length} Bereich(e) ={' '}
                <span className="text-[#1473e6]">
                  {previewSlots.length * genAreaIds.length} Schichten
                </span>
              </div>
              {previewSlots.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {previewSlots.map((sl, i) => (
                    <span
                      key={i}
                      className="rounded-lg bg-white dark:bg-[#1E2126] border border-[#C8C8C8] dark:border-[#444850] px-2.5 py-1 text-[11px] font-bold"
                    >
                      {sl.start} – {sl.end} Uhr
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-rose-600">Kein gültiger Zeitbereich.</div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444850]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3A3E46] px-4 py-2 text-xs font-semibold"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={saving || previewSlots.length === 0 || genAreaIds.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-5 py-2 text-xs shadow-sm"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  {saving
                    ? 'Erzeugt...'
                    : `${previewSlots.length * genAreaIds.length} Schichten anlegen`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
