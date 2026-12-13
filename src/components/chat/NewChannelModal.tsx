'use client';

import React, { useState } from 'react';
import { X, Hash, MessageSquarePlus, Users } from 'lucide-react';
import { getInitials, isUserOnline } from '@/lib/format';

export interface ChatUserItem {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  status: string;
  statusMessage: string;
  lastSeenAt?: string | null;
  isLoggedIn?: boolean;
  role: string;
}

interface NewChannelModalProps {
  initialMode: 'channel' | 'direct';
  canCreateChannels: boolean;
  users: ChatUserItem[];
  onCreated: (channelId: string) => Promise<void>;
  onClose: () => void;
}

const STATUS_DOT: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  dnd: 'bg-rose-500',
  invisible: 'bg-slate-400',
};

export function NewChannelModal({
  initialMode,
  canCreateChannels,
  users,
  onCreated,
  onClose,
}: NewChannelModalProps) {
  const [mode, setMode] = useState<'channel' | 'direct'>(
    initialMode === 'channel' && !canCreateChannels ? 'direct' : initialMode
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'channel', name: name.trim(), description: description.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kanal konnte nicht erstellt werden');
        return;
      }
      await onCreated(json.channel._id);
      onClose();
    } catch {
      setError('Netzwerkfehler.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartDirect = async (targetUserId: string) => {
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'direct', targetUserId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Direktnachricht konnte nicht gestartet werden');
        return;
      }
      await onCreated(json.channel._id);
      onClose();
    } catch {
      setError('Netzwerkfehler.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#BDBDBD] dark:border-[#464646]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center">
              <MessageSquarePlus className="h-4 w-4" />
            </div>
            <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] text-sm">
              Neue Unterhaltung starten
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D] text-[#5A5A5A] dark:text-[#A3A3A3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-[#BDBDBD] dark:border-[#464646] px-5 pt-2 gap-2">
          {canCreateChannels && (
            <button
              onClick={() => setMode('channel')}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition ${
                mode === 'channel'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3]'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              Team-Kanal
            </button>
          )}
          <button
            onClick={() => setMode('direct')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition ${
              mode === 'direct'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Direktnachricht (1:1)
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs p-3">
              {error}
            </div>
          )}

          {mode === 'channel' ? (
            <form onSubmit={handleCreateChannel} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Kanalname *
                </label>
                <div className="relative">
                  <Hash className="h-4 w-4 text-[#666666] dark:text-[#969696] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoFocus
                    minLength={2}
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="z. B. Projekte, Technik, Werkstatt"
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3 py-2 text-sm outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Beschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Worum geht es in diesem Kanal?"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition"
              >
                {saving ? 'Erstellt...' : 'Kanal anlegen'}
              </button>
            </form>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#424242] border border-[#BDBDBD] dark:border-[#464646] rounded-xl">
              {users.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                  Noch keine weiteren Benutzer im System. Lege im Admin-Center weitere Konten an.
                </div>
              ) : (
                users.map((u) => (
                  <button
                    key={u._id}
                    disabled={saving}
                    onClick={() => void handleStartDirect(u._id)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        {u.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={u.avatarUrl}
                            alt={u.displayName}
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center">
                            {getInitials(u.displayName)}
                          </div>
                        )}
                        <span
                          className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-white dark:ring-slate-900 ${
                            STATUS_DOT[u.status] || 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{u.displayName}</div>
                        <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] truncate">
                          @{u.username}
                          {u.statusMessage ? ` • ${u.statusMessage}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-brand-600 shrink-0">Chat</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
