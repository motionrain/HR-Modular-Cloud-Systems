'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eraser,
  Hash,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ChatCategory, ChatChannel, PublicUser } from '@/types';

interface Props {
  channel: ChatChannel & { displayName: string; messageCount?: number };
  categories: ChatCategory[];
  currentUser: PublicUser;
  canManageGlobalChannels?: boolean;
  canClearChannels?: boolean;
  canDeleteGlobalChannels?: boolean;
  onUpdated: () => Promise<void>;
  onCleared: (deletedCount: number) => Promise<void>;
  onDeleted: () => Promise<void>;
  onClose: () => void;
}

export function ChannelSettingsModal({
  channel,
  categories,
  currentUser,
  canManageGlobalChannels = true,
  canClearChannels,
  canDeleteGlobalChannels,
  onUpdated,
  onCleared,
  onDeleted,
  onClose,
}: Props) {
  const isAdmin = canClearChannels ?? currentUser.role === 'admin';
  const canDeleteThisGlobal = canDeleteGlobalChannels ?? currentUser.role === 'admin';
  const isDefaultGeneral = channel.name.toLowerCase() === 'allgemein';

  const [name, setName] = useState(channel.name);
  const [description, setDescription] = useState(channel.description || '');
  const [categoryId, setCategoryId] = useState<string>(channel.categoryId || '');
  const [keepPinned, setKeepPinned] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Der Kanalname muss mindestens 2 Zeichen haben.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          categoryId: categoryId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kanal konnte nicht gespeichert werden.');
        return;
      }
      setNotice('Kanal-Einstellungen gespeichert.');
      await onUpdated();
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearChannel = async () => {
    if (!isAdmin) return;
    const msg = keepPinned
      ? `Alle normalen Nachrichten in #${channel.name} dauerhaft löschen? (Angepinnte Nachrichten bleiben erhalten.)`
      : `Wirklich ALLE Nachrichten in #${channel.name} – inklusive angepinnter Nachrichten – unwiderruflich löschen?`;
    if (!window.confirm(msg)) return;

    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clearMessages: true,
          keepPinned,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kanal konnte nicht gesäubert werden.');
        return;
      }
      await onCleared(Number(json.deletedCount || 0));
      onClose();
    } catch {
      setError('Netzwerkfehler beim Säubern.');
    } finally {
      setClearing(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (isDefaultGeneral) return;
    if (
      !window.confirm(
        `Team-Kanal #${channel.name} inklusive aller Nachrichten dauerhaft löschen?`
      )
    ) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kanal konnte nicht gelöscht werden.');
        return;
      }
      await onDeleted();
      onClose();
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2B2E35] border-t sm:border border-[#B8B8B8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#E0E0E0] dark:bg-[#22252B] border-b border-[#BDBDBD] dark:border-[#3E434E] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Hash className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm text-[#1E1E1E] dark:text-white truncate">
                Kanal #{channel.name} verwalten
              </h3>
              <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A8B2]">
                Umbenennen, Kategorie zuweisen{isAdmin ? ' & Verlauf säubern' : ''}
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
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

          {/* 1. Umbenennen & Kategorie */}
          {canManageGlobalChannels && (
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block font-bold mb-1">Kanalname *</label>
              <div className="relative">
                <Hash className="h-4 w-4 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] pl-9 pr-3 py-2 text-sm font-bold outline-none focus:border-[#1473e6]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Beschreibung / Thema (optional)</label>
              <input
                type="text"
                maxLength={160}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Worum geht es in diesem Kanal?"
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Kategorie</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]"
              >
                <option value="">— Ohne Kategorie (oben) —</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-extrabold px-4 py-2 text-xs shadow-sm transition"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Speichert...' : 'Änderungen speichern'}</span>
            </button>
          </form>
          )}

          {/* 2. Kanal saeubern (nur Admin) */}
          {isAdmin && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/45 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Eraser className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-extrabold text-xs text-amber-900 dark:text-amber-200">
                    Text-Kanal säubern (Admin)
                  </h4>
                  <p className="text-[11px] opacity-85 mt-0.5">
                    Leert den Chatverlauf dieses Kanals (aktuell {channel.messageCount ?? 0} Nachricht
                    {channel.messageCount === 1 ? '' : 'en'}). Der Kanal selbst bleibt bestehen.
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepPinned}
                  onChange={(e) => setKeepPinned(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                <span>Angepinnte Nachrichten beim Säubern behalten</span>
              </label>

              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearChannel()}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-extrabold px-4 py-2 text-xs shadow-sm transition"
              >
                <Eraser className="h-4 w-4" />
                <span>
                  {clearing
                    ? 'Säubert Kanal...'
                    : keepPinned
                    ? 'Kanal säubern (Angepinnte behalten)'
                    : 'Kompletten Kanal vollständig leeren'}
                </span>
              </button>
            </div>
          )}

          {/* 3. Kanal loeschen (nicht fuer #Allgemein) */}
          {!isDefaultGeneral && canDeleteThisGlobal && (
            <div className="pt-3 border-t border-[#CCCCCC] dark:border-[#3E434E] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-300 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Kanal dauerhaft entfernen</span>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteChannel()}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold px-3 py-1.5 text-xs transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{deleting ? 'Löscht...' : 'Kanal löschen'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
