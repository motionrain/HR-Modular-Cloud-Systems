'use client';

import React, { useState } from 'react';
import { X, Palette, Plus, Trash2, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { ShiftCategoryRecord } from '@/types';
import { COLOR_SWATCH_PRESETS, hexToRgba } from '@/lib/shifts';

export function ShiftCategoriesModal({
  categories,
  onChanged,
  onClose,
}: {
  categories: ShiftCategoryRecord[];
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#1473e6');
  const [editLocation, setEditLocation] = useState('');
  const [editStart, setEditStart] = useState('08:00');
  const [editEnd, setEditEnd] = useState('16:00');

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#0891b2');
  const [newLocation, setNewLocation] = useState('');
  const [newStart, setNewStart] = useState('09:00');
  const [newEnd, setNewEnd] = useState('17:00');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const startEdit = (cat: ShiftCategoryRecord) => {
    setEditingId(cat._id);
    setEditName(cat.name);
    setEditColor(cat.colorHex);
    setEditLocation(cat.defaultLocation || '');
    setEditStart(cat.defaultStartTime || '08:00');
    setEditEnd(cat.defaultEndTime || '16:00');
    setMsg(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shifts/categories', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name: editName.trim(),
          colorHex: editColor,
          defaultLocation: editLocation.trim(),
          defaultStartTime: editStart,
          defaultEndTime: editEnd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Speichern fehlgeschlagen' });
        return;
      }
      setEditingId(null);
      setMsg({ type: 'ok', text: `„${editName.trim()}“ gespeichert (alle verknuepften Schichten aktualisiert).` });
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shifts/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          colorHex: newColor,
          defaultLocation: newLocation.trim(),
          defaultStartTime: newStart,
          defaultEndTime: newEnd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Anlegen fehlgeschlagen' });
        return;
      }
      setNewName('');
      setNewLocation('');
      setMsg({ type: 'ok', text: `Neue Farbe/Taetigkeit „${json.category.name}“ hinzugefuegt.` });
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat: ShiftCategoryRecord) => {
    if (!window.confirm(`Farbe / Taetigkeit „${cat.name}“ loeschen? Bestehende Schichten behalten ihre Farbe.`)) {
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/shifts/categories?id=${encodeURIComponent(cat._id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Loeschen fehlgeschlagen' });
        return;
      }
      if (editingId === cat._id) setEditingId(null);
      setMsg({ type: 'ok', text: `„${cat.name}“ wurde entfernt.` });
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-[#1473e6]" />
            <div>
              <h3 className="font-bold text-sm">Haupteinstellung: Farben &amp; Taetigkeiten / Orte</h3>
              <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                Jede Farbe steht fuer eine Taetigkeit oder einen Einsatzort und umrandet die Schicht-Kachel farbig.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {msg && (
            <div
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 border font-medium ${
                msg.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 text-rose-800 dark:text-rose-200'
              }`}
            >
              {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              <span>{msg.text}</span>
            </div>
          )}

          {/* Vorhandene Farben / Taetigkeiten */}
          <div className="space-y-2">
            <div className="font-bold uppercase tracking-wider text-[10px] text-[#666666] dark:text-[#969696]">
              Aktive Farben &amp; Taetigkeiten ({categories.length})
            </div>

            <div className="space-y-2">
              {categories.map((cat) => {
                const isEditing = editingId === cat._id;
                if (isEditing) {
                  return (
                    <div
                      key={cat._id}
                      className="rounded-xl p-3.5 border-2 bg-[#F6F6F6] dark:bg-[#262626] space-y-3"
                      style={{ borderColor: editColor }}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-4">
                          <label className="block font-semibold mb-1">Name (Taetigkeit / Ort) *</label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block font-semibold mb-1">Standard-Ort (optional)</label>
                          <input
                            type="text"
                            value={editLocation}
                            onChange={(e) => setEditLocation(e.target.value)}
                            placeholder="z. B. Ponyhof"
                            className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold mb-1">Von</label>
                          <input type="time" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2 py-1.5" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold mb-1">Bis</label>
                          <input type="time" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2 py-1.5" />
                        </div>
                        <div className="sm:col-span-1">
                          <label className="block font-semibold mb-1">Farbe</label>
                          <input
                            type="color"
                            value={editColor}
                            onChange={(e) => setEditColor(e.target.value)}
                            className="h-8 w-full rounded cursor-pointer border border-[#A8A8A8]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {COLOR_SWATCH_PRESETS.map((sw) => (
                            <button
                              key={sw}
                              type="button"
                              onClick={() => setEditColor(sw)}
                              className={`h-5 w-5 rounded-full transition ${editColor.toLowerCase() === sw ? 'ring-2 ring-offset-2 ring-white scale-110' : ''}`}
                              style={{ backgroundColor: sw }}
                            />
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-[#A8A8A8] px-3 py-1">
                            Abbrechen
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveEdit(cat._id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold px-3 py-1"
                          >
                            <Save className="h-3.5 w-3.5" /> Speichern
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={cat._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border-2 transition"
                    style={{
                      borderColor: cat.colorHex,
                      backgroundColor: hexToRgba(cat.colorHex, 0.1),
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-6 w-6 rounded-full shrink-0 border border-white/40 shadow"
                        style={{ backgroundColor: cat.colorHex }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#1E1E1E] dark:text-[#F4F4F4] truncate">
                          {cat.name}
                        </div>
                        <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD]">
                          Standardzeit: {cat.defaultStartTime}–{cat.defaultEndTime}
                          {cat.defaultLocation ? ` • Ort: ${cat.defaultLocation}` : ''}
                          {' • '}
                          <span className="font-mono">{cat.colorHex}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        className="rounded-lg border border-[#A8A8A8] dark:border-[#555555] bg-[#EDEDED] dark:bg-[#2A2A2A] hover:border-[#1473e6] px-2.5 py-1 font-semibold"
                      >
                        Bearbeiten
                      </button>
                      {categories.length > 1 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(cat)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                          title="Kategorie loeschen"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Neue Farbe / Taetigkeit anlegen */}
          <form
            onSubmit={handleAdd}
            className="rounded-xl bg-[#E2E2E2] dark:bg-[#282828] border border-[#BDBDBD] dark:border-[#444444] p-4 space-y-3"
          >
            <div className="font-bold text-sm flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#1473e6]" /> Neue Farbe / Taetigkeit hinzufuegen
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-4">
                <label className="block font-semibold mb-1">Name (Taetigkeit / Ort) *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="z. B. Pony Fuehren, Kasse, Werkstatt..."
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold mb-1">Standard-Ort (optional)</label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="z. B. Reitplatz"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Von</label>
                <input type="time" value={newStart} onChange={(e) => setNewStart(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2 py-1.5" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Bis</label>
                <input type="time" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2 py-1.5" />
              </div>
              <div className="sm:col-span-1">
                <label className="block font-semibold mb-1">Farbe</label>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="h-8 w-full rounded cursor-pointer border border-[#A8A8A8]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {COLOR_SWATCH_PRESETS.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => setNewColor(sw)}
                    className={`h-5 w-5 rounded-full transition ${newColor.toLowerCase() === sw ? 'ring-2 ring-offset-2 ring-white scale-110' : ''}`}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-semibold px-4 py-1.5"
              >
                <Plus className="h-3.5 w-3.5" /> Farbe &amp; Taetigkeit anlegen
              </button>
            </div>
          </form>
        </div>

        <div className="px-5 py-3 bg-[#DFDFDF] dark:bg-[#262626] border-t border-[#BDBDBD] dark:border-[#444444] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#2E3238] hover:bg-[#1F2328] text-white text-xs font-semibold px-4 py-1.5"
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}
