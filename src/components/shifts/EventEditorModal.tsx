'use client';

import React, { useState } from 'react';
import {
  X, Plus, Trash2, Calendar as CalIcon, ArrowUp, ArrowDown,
  Sparkles, Check, AlertCircle, Copy, MapPin, Clock,
} from 'lucide-react';
import { CalendarColor, ShiftEventArea, ShiftEventRecord, ShiftEventStatus } from '@/types';
import {
  COLOR_SWATCH_PRESETS,
  EVENT_AREA_PRESETS,
  EVENT_COLOR_PRESETS,
  formatDateYmd,
} from '@/lib/shifts';

interface DraftArea {
  id: string;
  name: string;
  colorHex: string;
  description: string;
  existingShiftCount?: number;
}

export function EventEditorModal({
  mode,
  event,
  shiftCountByArea,
  onSaved,
  onClose,
}: {
  mode: 'create' | 'edit' | 'duplicate';
  event?: ShiftEventRecord | null;
  shiftCountByArea?: Record<string, number>;
  onSaved: (savedEvent: ShiftEventRecord) => Promise<void>;
  onClose: () => void;
}) {
  const todayStr = formatDateYmd(new Date());

  const [title, setTitle] = useState(
    mode === 'duplicate' && event
      ? `${event.title} (Kopie)`
      : event?.title || ''
  );
  const [startDate, setStartDate] = useState(
    mode === 'duplicate' ? todayStr : event?.startDate || todayStr
  );
  const [endDate, setEndDate] = useState(
    mode === 'duplicate' ? todayStr : event?.endDate || event?.startDate || todayStr
  );
  const [startTime, setStartTime] = useState(event?.startTime || '10:00');
  const [endTime, setEndTime] = useState(event?.endTime || '18:00');
  const [allDay, setAllDay] = useState(event?.allDay || false);
  const [location, setLocation] = useState(event?.location || '');
  const [description, setDescription] = useState(event?.description || '');
  const [color, setColor] = useState<CalendarColor>(event?.color || 'emerald');
  const [colorHex, setColorHex] = useState(event?.colorHex || '#16a34a');
  const [status, setStatus] = useState<ShiftEventStatus>(
    mode === 'edit' && event ? event.status : 'open'
  );
  const [syncToCalendar, setSyncToCalendar] = useState(
    event ? event.syncToCalendar !== false : true
  );

  const [areas, setAreas] = useState<DraftArea[]>(() => {
    if (event && event.areas && event.areas.length > 0) {
      return event.areas.map((a) => ({
        id: mode === 'edit' ? a.id : `tmp_${Math.random().toString(36).slice(2, 10)}`,
        name: a.name,
        colorHex: a.colorHex || '#1473e6',
        description: a.description || '',
        existingShiftCount: mode === 'edit' ? (shiftCountByArea?.[a.id] || 0) : 0,
      }));
    }
    return [];
  });

  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaColor, setNewAreaColor] = useState('#1473e6');
  const [newAreaDesc, setNewAreaDesc] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPreset = (presetName: string) =>
    areas.some((a) => a.name.trim().toLowerCase() === presetName.toLowerCase());

  const togglePreset = (preset: { name: string; colorHex: string; description: string }) => {
    if (hasPreset(preset.name)) {
      const target = areas.find(
        (a) => a.name.trim().toLowerCase() === preset.name.toLowerCase()
      );
      if (target && (target.existingShiftCount || 0) > 0) {
        if (
          !window.confirm(
            `Der Bereich „${target.name}“ hat bereits ${target.existingShiftCount} Schicht(en). Wirklich entfernen?`
          )
        ) {
          return;
        }
      }
      setAreas((prev) =>
        prev.filter((a) => a.name.trim().toLowerCase() !== preset.name.toLowerCase())
      );
    } else {
      setAreas((prev) => [
        ...prev,
        {
          id: `area_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: preset.name,
          colorHex: preset.colorHex,
          description: preset.description,
          existingShiftCount: 0,
        },
      ]);
    }
  };

  const addAllCommonPresets = () => {
    setAreas((prev) => {
      const next = [...prev];
      for (const p of EVENT_AREA_PRESETS) {
        if (!next.some((a) => a.name.trim().toLowerCase() === p.name.toLowerCase())) {
          next.push({
            id: `area_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: p.name,
            colorHex: p.colorHex,
            description: p.description,
            existingShiftCount: 0,
          });
        }
      }
      return next;
    });
  };

  const handleAddCustomArea = () => {
    const trimmed = newAreaName.trim();
    if (!trimmed) return;
    if (areas.some((a) => a.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError(`Bereich „${trimmed}“ existiert bereits in diesem Event.`);
      return;
    }
    setError(null);
    setAreas((prev) => [
      ...prev,
      {
        id: `area_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        colorHex: newAreaColor,
        description: newAreaDesc.trim(),
        existingShiftCount: 0,
      },
    ]);
    setNewAreaName('');
    setNewAreaDesc('');
    const nextColorIdx = (areas.length + 1) % COLOR_SWATCH_PRESETS.length;
    setNewAreaColor(COLOR_SWATCH_PRESETS[nextColorIdx]);
  };

  const moveArea = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= areas.length) return;
    setAreas((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
  };

  const removeArea = (idx: number) => {
    const area = areas[idx];
    if ((area.existingShiftCount || 0) > 0) {
      if (
        !window.confirm(
          `Achtung: Im Bereich „${area.name}“ sind bereits ${area.existingShiftCount} Schicht(en) angelegt. Beim Speichern werden diese Schichten mit gelöscht. Fortfahren?`
        )
      ) {
        return;
      }
    }
    setAreas((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateAreaField = (idx: number, patch: Partial<DraftArea>) => {
    setAreas((prev) => prev.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Bitte einen Event-Namen eingeben (z. B. Ponyfest).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const cleanAreas: ShiftEventArea[] = areas
        .filter((a) => a.name.trim().length > 0)
        .map((a, idx) => ({
          id: a.id,
          name: a.name.trim(),
          colorHex: a.colorHex,
          description: a.description.trim(),
          order: idx,
        }));

      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        startDate,
        endDate: endDate >= startDate ? endDate : startDate,
        startTime,
        endTime,
        allDay,
        color,
        colorHex,
        status,
        syncToCalendar,
        areas: cleanAreas,
      };

      if (mode === 'duplicate' && event) {
        payload.duplicateFromEventId = event._id;
      }

      const url =
        mode === 'edit' && event
          ? `/api/shift-events/${encodeURIComponent(event._id)}`
          : '/api/shift-events';
      const method = mode === 'edit' && event ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Event konnte nicht gespeichert werden.');
        return;
      }
      await onSaved(json.event);
      onClose();
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#A8A8A8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#25282D] border-b border-[#BDBDBD] dark:border-[#444850] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: colorHex }}
            >
              {mode === 'duplicate' ? <Copy className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
                {mode === 'edit'
                  ? `Event bearbeiten: ${event?.title}`
                  : mode === 'duplicate'
                  ? `Event duplizieren (Vorlage: ${event?.title})`
                  : 'Neues Event mit Bereichen anlegen'}
              </h3>
              <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">
                Sofort für alle Mitglieder sichtbar • Bereiche &amp; Schichten jederzeit erweiterbar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'duplicate' && (
            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200 px-3.5 py-2.5 text-xs">
              Alle Bereiche und die gesamte Schicht-Struktur werden automatisch auf das neue Startdatum übertragen (ohne alte Helfer-Einträge).
            </div>
          )}

          {/* Basisdaten */}
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold mb-1">Event-Name *</label>
              <input
                type="text"
                required
                autoFocus
                placeholder="z. B. Ponyfest 2026, Sommerfest, Weihnachtsreiten..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Startdatum *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStartDate(val);
                    if (!endDate || endDate < val) setEndDate(val);
                  }}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Enddatum (auch mehrtägig)</label>
                <input
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> Beginn
                </label>
                <input
                  type="time"
                  disabled={allDay}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> Ende
                </label>
                <input
                  type="time"
                  disabled={allDay}
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs font-medium disabled:opacity-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> Ort
                </label>
                <input
                  type="text"
                  placeholder="z. B. Ponyhof Karsau / Vereinsgelände"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Event-Farbe (auch im Kalender)</label>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {EVENT_COLOR_PRESETS.map((cp) => (
                    <button
                      key={cp.color}
                      type="button"
                      onClick={() => {
                        setColor(cp.color);
                        setColorHex(cp.hex);
                      }}
                      title={cp.label}
                      className={`h-7 w-7 rounded-full transition flex items-center justify-center ${
                        color === cp.color ? 'ring-2 ring-offset-2 ring-[#1473e6] scale-105' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: cp.hex }}
                    >
                      {color === cp.color && <Check className="h-3.5 w-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-emerald-800 dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={syncToCalendar}
                  onChange={(e) => setSyncToCalendar(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <CalIcon className="h-3.5 w-3.5" />
                <span>Automatisch im Team-Kalender eintragen &amp; synchron halten</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Ganztägig im Kalender</span>
              </label>

              {mode === 'edit' && (
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <span>Status:</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ShiftEventStatus)}
                    className="rounded-lg border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="open">Offen (Helfer können sich eintragen)</option>
                    <option value="completed">Abgeschlossen</option>
                  </select>
                </label>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Beschreibung / Infos für Helfer</label>
              <textarea
                rows={2}
                placeholder="z. B. Treffpunkt 15 Min. vor Schichtbeginn an der Kasse, feste Schuhe beim Pony führen..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
              />
            </div>
          </div>

          {/* Bereiche / Stationen */}
          <div className="rounded-2xl bg-[#E3E3E3] dark:bg-[#25282D] border border-[#C0C0C0] dark:border-[#444850] p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2]">
                  Bereiche / Stationen festlegen ({areas.length})
                </h4>
                <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">
                  Klicke auf Vorlagen oder erstelle beliebig viele eigene Bereiche (z. B. Kasse, Pony führen, Springer, Aufbau...)
                </p>
              </div>
              <button
                type="button"
                onClick={addAllCommonPresets}
                className="text-[11px] font-bold text-[#1473e6] hover:underline"
              >
                + Alle Standard-Bereiche übernehmen
              </button>
            </div>

            {/* 1-Klick Vorlagen-Chips */}
            <div className="flex flex-wrap gap-1.5">
              {EVENT_AREA_PRESETS.map((preset) => {
                const active = hasPreset(preset.name);
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => togglePreset(preset)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                      active
                        ? 'text-white border-transparent shadow-sm'
                        : 'bg-white dark:bg-[#31353D] text-[#2B2B2B] dark:text-[#E5E5E5] border-[#B8B8B8] dark:border-[#525660] hover:border-[#1473e6]'
                    }`}
                    style={active ? { backgroundColor: preset.colorHex } : undefined}
                  >
                    {!active && (
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: preset.colorHex }}
                      />
                    )}
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Eigenen Bereich frei hinzufügen */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <input
                type="text"
                placeholder="Eigenen Bereich eingeben (z. B. Parkplatz, Tombola, Fotograf)..."
                value={newAreaName}
                onChange={(e) => setNewAreaName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomArea();
                  }
                }}
                className="sm:col-span-5 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
              />
              <input
                type="text"
                placeholder="Kurzer Hinweis (optional)"
                value={newAreaDesc}
                onChange={(e) => setNewAreaDesc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomArea();
                  }
                }}
                className="sm:col-span-4 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
              />
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <input
                  type="color"
                  value={newAreaColor}
                  onChange={(e) => setNewAreaColor(e.target.value)}
                  className="h-9 w-9 rounded-lg border border-[#A8A8A8] dark:border-[#525660] cursor-pointer bg-transparent shrink-0"
                  title="Farbe wählen"
                />
                <button
                  type="button"
                  onClick={handleAddCustomArea}
                  disabled={!newAreaName.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-3 py-2 text-xs font-bold transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Hinzufügen</span>
                </button>
              </div>
            </div>

            {/* Aktuelle Bereichsliste */}
            {areas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#A8A8A8] dark:border-[#525660] p-4 text-center text-xs text-[#606060] dark:text-[#A3A3A3]">
                Noch keine Bereiche ausgewählt. Klicke oben auf die Vorlagen (z. B. Kasse, Pony führen, Springer) oder lege einen eigenen Bereich an.
              </div>
            ) : (
              <div className="space-y-2">
                {areas.map((area, idx) => (
                  <div
                    key={area.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl bg-white dark:bg-[#1E2126] border border-[#C6C6C6] dark:border-[#444850] px-2.5 py-2"
                  >
                    <input
                      type="color"
                      value={area.colorHex}
                      onChange={(e) => updateAreaField(idx, { colorHex: e.target.value })}
                      className="h-7 w-7 rounded border-0 cursor-pointer bg-transparent shrink-0"
                    />
                    <input
                      type="text"
                      value={area.name}
                      onChange={(e) => updateAreaField(idx, { name: e.target.value })}
                      className="flex-1 min-w-[130px] rounded-lg border border-transparent hover:border-[#C0C0C0] focus:border-[#1473e6] bg-transparent px-2 py-1 text-xs font-bold outline-none"
                    />
                    <input
                      type="text"
                      value={area.description}
                      placeholder="Hinweis..."
                      onChange={(e) => updateAreaField(idx, { description: e.target.value })}
                      className="flex-1 min-w-[130px] rounded-lg border border-transparent hover:border-[#C0C0C0] focus:border-[#1473e6] bg-transparent px-2 py-1 text-[11px] text-[#555555] dark:text-[#A3A3A3] outline-none"
                    />
                    {(area.existingShiftCount || 0) > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6E6E6] dark:bg-[#32363E] text-[#444] dark:text-[#CCC] shrink-0">
                        {area.existingShiftCount} Schicht(en)
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveArea(idx, -1)}
                        className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30"
                        title="Nach oben"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === areas.length - 1}
                        onClick={() => moveArea(idx, 1)}
                        className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30"
                        title="Nach unten"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeArea(idx)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/15"
                        title="Bereich entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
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
              disabled={saving}
              className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-5 py-2 text-xs shadow-sm transition"
            >
              {saving
                ? 'Speichert...'
                : mode === 'edit'
                ? 'Änderungen speichern'
                : mode === 'duplicate'
                ? 'Event & Schichten duplizieren'
                : 'Event anlegen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
