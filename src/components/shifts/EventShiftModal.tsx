'use client';

import React, { useMemo, useState } from 'react';
import {
  X, Zap, Clock, Users, Check, AlertCircle, Trash2, Search, Calendar as CalIcon,
} from 'lucide-react';
import { ShiftEventRecord, ShiftRecord, UserAbsenceRecord } from '@/types';
import {
  computeDurationMinutes,
  enumerateDatesBetween,
  formatMinutesAsHours,
  formatYmdWeekdayDe,
  minutesToTime,
  timeToMinutes,
} from '@/lib/shifts';
import { findAbsenceForUserOnDate, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';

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

export function EventShiftModal({
  event,
  initialMode = 'single',
  initialAreaId,
  editingShift,
  members,
  userAbsences,
  onSaved,
  onClose,
}: {
  event: ShiftEventRecord;
  initialMode?: 'single' | 'generate';
  initialAreaId?: string | null;
  editingShift?: ShiftRecord | null;
  members: EventMemberItem[];
  userAbsences: UserAbsenceRecord[];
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

  // Einzelne Schicht
  const [areaId, setAreaId] = useState<string>(defaultAreaId);
  const [title, setTitle] = useState<string>(editingShift?.title || '');
  const [date, setDate] = useState<string>(editingShift?.date || event.startDate);
  const [startTime, setStartTime] = useState<string>(
    editingShift?.startTime || event.startTime || '10:00'
  );
  const [endTime, setEndTime] = useState<string>(
    editingShift?.endTime || '12:00'
  );
  const [maxHelpers, setMaxHelpers] = useState<number>(
    typeof editingShift?.maxHelpers === 'number' ? editingShift.maxHelpers : 2
  );
  const [description, setDescription] = useState<string>(editingShift?.description || '');
  const [assigneeIds, setAssigneeIds] = useState<string[]>(editingShift?.assigneeIds || []);
  const [memberSearch, setMemberSearch] = useState('');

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

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedArea = event.areas.find((a) => a.id === areaId) || null;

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

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaId && event.areas.length > 0) {
      setError('Bitte einen Bereich auswählen.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const resolvedTitle = title.trim() || selectedArea?.name || 'Schicht';
      if (editingShift) {
        const res = await fetch(`/api/shifts/${encodeURIComponent(editingShift._id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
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
            description: description.trim(),
            assigneeIds,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Schicht konnte nicht gespeichert werden.');
          return;
        }
      } else {
        const res = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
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
            description: description.trim(),
            location: event.location,
            assigneeIds,
            recurrence: 'none',
          }),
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
              Einzelne Wunsch-Schicht anlegen oder Zeitblöcke automatisch erzeugen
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
                <label className="block text-xs font-bold mb-1">Bereich / Station *</label>
                <select
                  value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-semibold"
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
                  placeholder={selectedArea ? `z. B. ${selectedArea.name} – Frühschicht` : 'z. B. Frühschicht, Aufbau Zelt, Springer...'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>
            </div>

            {/* Datum + Schnellwahl Event-Tage */}
            <div>
              <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                <CalIcon className="h-3.5 w-3.5" /> Datum *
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

            {/* Benötigte Helfer */}
            <div>
              <label className="block text-xs font-bold mb-1.5 flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> Benötigte Helfer für diese Schicht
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
                    {num === 0 ? 'Unbegrenzt' : `${num} Helfer`}
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={maxHelpers}
                  onChange={(e) => setMaxHelpers(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className="w-20 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-2.5 py-1.5 text-xs font-bold text-center"
                />
              </div>
              <p className="text-[10px] text-[#606060] dark:text-[#A3A3A3] mt-1">
                Tipp: „Unbegrenzt (0)“ eignet sich ideal für Aufbau-Helfer, Abbau-Helfer oder flexible Springer.
              </p>
            </div>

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

            {/* Helfer direkt einteilen */}
            <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#C0C0C0] dark:border-[#444850] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  Helfer direkt zuweisen ({assigneeIds.length} ausgewählt)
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
          <form onSubmit={handleGenerate} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-3 py-2 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Bereiche auswählen */}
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
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Datum + Zeiten */}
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

            {/* Schichtdauer */}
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
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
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

            {/* Helfer pro Schicht */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1.5">Helfer pro Schicht</label>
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
              <div>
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

            {/* Live-Vorschau */}
            <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#C0C0C0] dark:border-[#444850] p-3.5 space-y-2">
              <div className="text-xs font-extrabold">
                Vorschau: {previewSlots.length} Zeitblöcke × {genAreaIds.length} Bereich(e) ={' '}
                <span className="text-[#1473e6]">{previewSlots.length * genAreaIds.length} Schichten</span>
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
