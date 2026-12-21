'use client';

import React, { useState } from 'react';
import {
  ArrowDown, ArrowUp, CheckCircle2, Edit3, Lock, Plus, Trash2, X,
} from 'lucide-react';
import { PonyHorseRecord } from '@/types';
import { isFooterHorse } from '@/lib/pony';
import { COLOR_SWATCH_PRESETS } from '@/lib/shifts';

interface Props {
  horses: PonyHorseRecord[];
  titleLabel?: string;
  entitySingular?: string;
  entityPlural?: string;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function PonyHorsesModal({
  horses,
  titleLabel = 'Pferde / Ponys verwalten',
  entitySingular = 'Pferd / Pony',
  entityPlural = 'Pferde / Ponys',
  onChanged,
  onClose,
}: Props) {
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [colorHex, setColorHex] = useState('#1473e6');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const regularHorses = horses.filter((h) => !isFooterHorse(h));
  const footerHorses = horses.filter((h) => isFooterHorse(h));

  const startEdit = (h: PonyHorseRecord) => {
    setEditId(h._id);
    setName(h.name);
    setSubtitle(h.subtitle || '');
    setColorHex(h.colorHex || '#1473e6');
    setMsg(null);
  };

  const resetForm = () => {
    setEditId(null);
    setName('');
    setSubtitle('');
    setColorHex('#1473e6');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/pony/horses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editId || undefined,
          name: name.trim(),
          subtitle: subtitle.trim(),
          colorHex,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: json.error || 'Speichern fehlgeschlagen.' });
        return;
      }
      setMsg({
        ok: true,
        text: editId
          ? `Pferd / Zeile „${name.trim()}“ aktualisiert.`
          : `Neues Pferd „${name.trim()}“ über der Fütterung hinzugefügt.`,
      });
      resetForm();
      await onChanged();
    } catch {
      setMsg({ ok: false, text: 'Netzwerkfehler.' });
    } finally {
      setSaving(false);
    }
  };

  const handleMoveOrder = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= regularHorses.length) return;
    const copy = [...regularHorses];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);

    await fetch('/api/pony/horses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: copy.map((h) => h._id) }),
    });
    await onChanged();
  };

  const handleDelete = async (h: PonyHorseRecord) => {
    if (isFooterHorse(h)) return;
    if (
      !window.confirm(
        `„${h.name}“ wirklich aus dem Einteilungsplan entfernen? Alle Einträge in dieser Zeile werden ebenfalls gelöscht.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/pony/horses?id=${encodeURIComponent(h._id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (editId === h._id) resetForm();
      setMsg({ ok: true, text: `„${h.name}“ entfernt.` });
      await onChanged();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div>
            <h3 className="font-bold text-sm">{titleLabel}</h3>
            <p className="text-[11px] text-[#666666] dark:text-[#969696]">
              Neue Pferde werden immer über der festen Fußzeile „Fütterung“ eingefügt
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {msg && (
            <div
              className={`rounded-lg px-3 py-2 border flex items-center gap-2 ${
                msg.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 text-rose-800 dark:text-rose-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{msg.text}</span>
            </div>
          )}

          {/* Regulaere Pferde / Ponys */}
          <div className="space-y-2">
            <div className="font-bold uppercase tracking-wider text-[10px] text-[#555555] dark:text-[#A3A3A3]">
              {entityPlural} ({regularHorses.length})
            </div>
            {regularHorses.map((h, idx) => (
              <div
                key={h._id}
                className="rounded-xl bg-[#E2E2E2] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-4 w-4 rounded-full shrink-0"
                    style={{ backgroundColor: h.colorHex }}
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{h.name}</div>
                    {h.subtitle && (
                      <div className="text-[11px] text-[#666666] dark:text-[#969696] truncate">
                        {h.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMoveOrder(idx, -1)}
                    className="p-1.5 rounded border border-[#B0B0B0] dark:border-[#4E4E4E] disabled:opacity-30"
                    title="Nach oben"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === regularHorses.length - 1}
                    onClick={() => void handleMoveOrder(idx, 1)}
                    className="p-1.5 rounded border border-[#B0B0B0] dark:border-[#4E4E4E] disabled:opacity-30"
                    title="Nach unten"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(h)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#4E4E4E] hover:border-[#1473e6] px-2.5 py-1.5 font-semibold"
                  >
                    <Edit3 className="h-3 w-3" /> Umbenennen
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(h)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                    title="Entfernen"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Feste Fusszeile Fuetterung */}
          {footerHorses.length > 0 && (
            <div className="space-y-2">
              <div className="font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-300">
                Feste Fußzeile (bleibt immer ganz unten)
              </div>
              {footerHorses.map((fh) => (
                <div
                  key={fh._id}
                  className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-4 w-4 rounded-full shrink-0"
                      style={{ backgroundColor: fh.colorHex }}
                    />
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm flex items-center gap-1.5">
                        <span>{fh.name}</span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" /> Immer ganz unten
                        </span>
                      </div>
                      {fh.subtitle && (
                        <div className="text-[11px] opacity-75 truncate">{fh.subtitle}</div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(fh)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 hover:border-amber-500 px-2.5 py-1.5 font-semibold shrink-0"
                  >
                    <Edit3 className="h-3 w-3" /> Anpassen
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Formular: Neues Pferd hinzufuegen oder bearbeiten */}
          <form
            onSubmit={handleSave}
            className="rounded-xl bg-[#E4E4E4] dark:bg-[#262626] border border-[#C0C0C0] dark:border-[#444444] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">
                {editId ? `${entitySingular} bearbeiten` : `${entitySingular} hinzufügen`}
              </div>
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-rose-500 hover:underline"
                >
                  Abbrechen
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="z. B. Lotti, Gusti, Max..."
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-3 py-1.5 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Kurzer Hinweis (optional)</label>
                <input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="z. B. Box 3 / Spezialfutter"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold mr-1">Farbe:</span>
                {COLOR_SWATCH_PRESETS.slice(0, 8).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorHex(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      colorHex === hex ? 'border-white scale-110 shadow' : 'border-transparent opacity-80'
                    }`}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-4 py-2"
              >
                <Plus className="h-4 w-4" />
                {saving ? 'Speichert...' : editId ? 'Speichern' : 'Hinzufügen'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
