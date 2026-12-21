'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  FolderOpen,
  Hash,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ChatCategory, ChatChannel } from '@/types';

interface Props {
  categories: ChatCategory[];
  publicChannels: Array<ChatChannel & { displayName: string }>;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function ChatCategoryManagerModal({
  categories,
  publicChannels,
  onChanged,
  onClose,
}: Props) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (txt: string) => {
    setNotice(txt);
    window.setTimeout(() => setNotice((cur) => (cur === txt ? null : cur)), 3200);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chat/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kategorie konnte nicht angelegt werden.');
        return;
      }
      setNewName('');
      showNotice(`Kategorie „${json.category?.name || newName.trim()}“ erstellt.`);
      await onChanged();
    } catch {
      setError('Netzwerkfehler beim Erstellen.');
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (id: string) => {
    if (editName.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chat/categories', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name: editName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Umbenennen fehlgeschlagen.');
        return;
      }
      setEditingId(null);
      setEditName('');
      showNotice('Kategorie umbenannt.');
      await onChanged();
    } catch {
      setError('Netzwerkfehler.');
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= categories.length) return;
    const copy = [...categories];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setBusy(true);
    setError(null);
    try {
      await fetch('/api/chat/categories', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: copy.map((c) => c.id) }),
      });
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat: ChatCategory) => {
    if (
      !window.confirm(
        `Kategorie „${cat.name}“ löschen?\nAlle enthaltenen Team-Kanäle bleiben erhalten und erscheinen oben ohne Kategorie.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/categories?id=${encodeURIComponent(cat.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || 'Löschen fehlgeschlagen.');
        return;
      }
      showNotice(`Kategorie „${cat.name}“ entfernt.`);
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleAssignChannelCategory = async (channelId: string, nextCategoryId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channelId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: nextCategoryId || null }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || 'Zuordnung fehlgeschlagen.');
        return;
      }
      showNotice('Kanal-Kategorie aktualisiert.');
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2B2E35] border-t sm:border border-[#B8B8B8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#E0E0E0] dark:bg-[#22252B] border-b border-[#BDBDBD] dark:border-[#3E434E] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center">
              <FolderOpen className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-[#1E1E1E] dark:text-white">
                Kanal-Kategorien verwalten (wie Discord)
              </h3>
              <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A8B2]">
                Kategorien anlegen, sortieren &amp; Team-Kanäle zuordnen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-800 dark:text-rose-200 px-3 py-2 font-semibold">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/50 text-emerald-800 dark:text-emerald-200 px-3 py-2 font-semibold flex items-center gap-1.5">
              <Check className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-1.5">
            <label className="block font-extrabold uppercase tracking-wider text-[10.5px] text-[#5A5A5A] dark:text-[#949BA4]">
              Neue Kategorie erstellen
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                minLength={2}
                maxLength={48}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="z. B. Stall & Ponys, Events, Technik & Cloud..."
                className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]"
              />
              <button
                type="submit"
                disabled={busy || newName.trim().length < 2}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white font-extrabold px-4 py-2 text-xs shadow-sm shrink-0"
              >
                <Plus className="h-4 w-4" /> Anlegen
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <div className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#5A5A5A] dark:text-[#949BA4]">
              Kategorien ({categories.length})
            </div>

            {categories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#B0B0B0] dark:border-[#464B55] p-4 text-center opacity-75">
                Noch keine Kategorien angelegt. Erstelle oben deine erste Kategorie (z. B. „Stallbetrieb“ oder „Organisation“).
              </div>
            ) : (
              <div className="space-y-1.5">
                {categories.map((cat, idx) => {
                  const isEditing = editingId === cat.id;
                  const countInCat = publicChannels.filter((c) => c.categoryId === cat.id).length;

                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-white dark:bg-[#202329] border border-[#C2C2C2] dark:border-[#3E434E] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleRename(cat.id);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            className="flex-1 rounded-lg border border-[#1473e6] bg-[#F8F8F8] dark:bg-[#171A1F] px-2.5 py-1 text-xs font-bold outline-none"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRename(cat.id)}
                            className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-[#A8A8A8] dark:border-[#4A505E] px-2 py-1 text-[11px]"
                          >
                            Abbrechen
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <FolderOpen className="h-4 w-4 text-[#1473e6] shrink-0" />
                            <span className="font-extrabold text-xs uppercase tracking-wide truncate">
                              {cat.name}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 opacity-75 shrink-0">
                              {countInCat} {countInCat === 1 ? 'Kanal' : 'Kanäle'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busy || idx === 0}
                              onClick={() => void handleMove(idx, -1)}
                              className="p-1.5 rounded-lg border border-[#BDBDBD] dark:border-[#464B55] disabled:opacity-30"
                              title="Nach oben"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy || idx === categories.length - 1}
                              onClick={() => void handleMove(idx, 1)}
                              className="p-1.5 rounded-lg border border-[#BDBDBD] dark:border-[#464B55] disabled:opacity-30"
                              title="Nach unten"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(cat.id);
                                setEditName(cat.name);
                              }}
                              className="p-1.5 rounded-lg border border-[#BDBDBD] dark:border-[#464B55] hover:border-[#1473e6]"
                              title="Umbenennen"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(cat)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                              title="Kategorie entfernen"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {publicChannels.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-[#CCCCCC] dark:border-[#3E434E]">
              <div className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#5A5A5A] dark:text-[#949BA4]">
                Team-Kanäle zuordnen ({publicChannels.length})
              </div>
              <div className="space-y-1.5">
                {publicChannels.map((ch) => (
                  <div
                    key={ch._id}
                    className="rounded-xl bg-white dark:bg-[#202329] border border-[#C2C2C2] dark:border-[#3E434E] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 font-bold text-xs">
                      <Hash className="h-3.5 w-3.5 opacity-60 shrink-0" />
                      <span className="truncate">{ch.displayName}</span>
                    </div>
                    <select
                      disabled={busy}
                      value={ch.categoryId || ''}
                      onChange={(e) => void handleAssignChannelCategory(ch._id, e.target.value)}
                      className="rounded-lg border border-[#B0B0B0] dark:border-[#4B505D] bg-[#F5F5F5] dark:bg-[#171A1F] px-2.5 py-1 text-xs font-semibold min-w-[170px]"
                    >
                      <option value="">— Ohne Kategorie (oben) —</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
