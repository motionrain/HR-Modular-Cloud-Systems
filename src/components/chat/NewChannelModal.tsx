'use client';

import React, { useMemo, useState } from 'react';
import { X, Hash, MessageSquarePlus, Users, UserPlus, Check, Search } from 'lucide-react';
import { ChatCategory, UserAvatarEffectConfig } from '@/types';
import { getInitials, isUserOnline } from '@/lib/format';
import { DiscordEmoji } from '@/components/chat/DiscordEmoji';

export interface ChatUserItem {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarEffect?: UserAvatarEffectConfig | null;
  status: string;
  statusMessage: string;
  lastSeenAt?: string | null;
  isLoggedIn?: boolean;
  role: string;
  chatMuted?: boolean;
  chatMutedUntil?: string | null;
  warningCount?: number;
}

export const GROUP_ICON_PRESETS = ['👥', '🐴', '⭐', '🔥', '🎉', '💬', '🌿', '🏆', '❤️', '🎮'];

interface NewChannelModalProps {
  initialMode: 'channel' | 'group' | 'direct';
  initialSelectedMemberIds?: string[];
  initialCategoryId?: string | null;
  categories?: ChatCategory[];
  canCreateChannels: boolean;
  canCreatePrivateGroups?: boolean;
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
  initialSelectedMemberIds,
  initialCategoryId = null,
  categories = [],
  canCreateChannels,
  canCreatePrivateGroups = true,
  users,
  onCreated,
  onClose,
}: NewChannelModalProps) {
  const [mode, setMode] = useState<'channel' | 'group' | 'direct'>(
    initialMode === 'channel' && !canCreateChannels ? (canCreatePrivateGroups ? 'group' : 'direct') : initialMode === 'group' && !canCreatePrivateGroups ? 'direct' : initialMode
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>(initialCategoryId || '');
  const [groupIcon, setGroupIcon] = useState<string>('🐴');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    Array.from(new Set((initialSelectedMemberIds || []).filter(Boolean)))
  );
  const [memberSearch, setMemberSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const sorted = [...users].sort((a, b) => {
      const oa = isUserOnline(a.lastSeenAt, a.status, a.isLoggedIn) ? 0 : 1;
      const ob = isUserOnline(b.lastSeenAt, b.status, b.isLoggedIn) ? 0 : 1;
      if (oa !== ob) return oa - ob;
      return a.displayName.localeCompare(b.displayName, 'de');
    });
    if (!q) return sorted;
    return sorted.filter(
      (u) => u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  }, [users, memberSearch]);

  const toggleMember = (uid: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'channel',
          name: name.trim(),
          description: description.trim(),
          categoryId: categoryId || null,
        }),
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

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Bitte gib einen Gruppennamen ein.');
      return;
    }
    if (selectedMemberIds.length === 0) {
      setError('Bitte wähle mindestens ein Mitglied aus.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'group',
          name: name.trim(),
          description: description.trim(),
          groupIcon,
          memberIds: selectedMemberIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gruppe konnte nicht erstellt werden');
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
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2B2E35] border-t sm:border border-[#B8B8B8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        <div className="sm:hidden flex justify-center pt-2 pb-0.5">
          <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
        </div>

        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#BDBDBD] dark:border-[#424752] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center">
              <MessageSquarePlus className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2] text-sm">
                Neue Unterhaltung starten
              </h3>
              <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A8B2]">
                Gruppe gründen, direkt schreiben{canCreateChannels ? ' oder Team-Kanal anlegen' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-[#5A5A5A] dark:text-[#A3A3A3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-[#BDBDBD] dark:border-[#424752] px-3 sm:px-5 pt-2 gap-1 shrink-0 overflow-x-auto no-scrollbar">
          {canCreatePrivateGroups && (
          <button
            type="button"
            onClick={() => {
              setMode('group');
              setError(null);
            }}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition ${
              mode === 'group'
                ? 'border-[#1473e6] text-[#1473e6] dark:text-[#60A5FA]'
                : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Private Gruppe</span>
          </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMode('direct');
              setError(null);
            }}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition ${
              mode === 'direct'
                ? 'border-[#1473e6] text-[#1473e6] dark:text-[#60A5FA]'
                : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Direkt (1:1)</span>
          </button>
          {canCreateChannels && (
            <button
              type="button"
              onClick={() => {
                setMode('channel');
                setError(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition ${
                mode === 'channel'
                  ? 'border-[#1473e6] text-[#1473e6] dark:text-[#60A5FA]'
                  : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3]'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span>Team-Kanal</span>
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold p-3">
              {error}
            </div>
          )}

          {mode === 'group' ? (
            <form onSubmit={handleCreateGroup} className="space-y-3.5">
              {/* Gruppen-Symbol (Emoji) */}
              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1.5">
                  Gruppen-Symbol
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {GROUP_ICON_PRESETS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setGroupIcon(em)}
                      className={`h-9 w-9 rounded-xl flex items-center justify-center border transition ${
                        groupIcon === em
                          ? 'bg-[#1473e6]/20 border-[#1473e6] scale-105 shadow-sm'
                          : 'bg-white dark:bg-[#202329] border-[#C4C4C4] dark:border-[#424752] hover:border-[#1473e6]/60'
                      }`}
                    >
                      <DiscordEmoji emoji={em} className="h-5 w-5" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Gruppenname *
                </label>
                <div className="relative">
                  <span className="hr-emoji text-base absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    {groupIcon}
                  </span>
                  <input
                    type="text"
                    required
                    autoFocus
                    minLength={2}
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="z. B. Jugend-Gruppe, Ausritt Samstag..."
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] pl-10 pr-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Beschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="z. B. Treffpunkt & Absprachen fürs Wochenende"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#1473e6]"
                />
              </div>

              {/* Mitglieder auswaehlen */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC]">
                    Mitglieder auswählen *
                  </label>
                  <span className="text-[11px] font-extrabold text-[#1473e6] dark:text-[#60A5FA]">
                    {selectedMemberIds.length} ausgewählt
                  </span>
                </div>

                {selectedMemberIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMemberIds.map((uid) => {
                      const u = users.find((x) => x._id === uid);
                      if (!u) return null;
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => toggleMember(uid)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#1473e6]/15 border border-[#1473e6]/40 text-[#1473e6] dark:text-[#93C5FD] px-2.5 py-1 text-[11px] font-bold"
                        >
                          <span>{u.displayName}</span>
                          <X className="h-3 w-3" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Mitglied suchen..."
                    className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#484D58] bg-white dark:bg-[#202329] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#3A3F4A] border border-[#BDBDBD] dark:border-[#464B55] rounded-xl bg-white/70 dark:bg-[#202329]">
                  {filteredUsers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#666] dark:text-[#9CA3AF]">
                      Keine passenden Mitglieder gefunden.
                    </div>
                  ) : (
                    filteredUsers.map((u) => {
                      const selected = selectedMemberIds.includes(u._id);
                      const online = isUserOnline(u.lastSeenAt, u.status, u.isLoggedIn);
                      return (
                        <button
                          key={u._id}
                          type="button"
                          onClick={() => toggleMember(u._id)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition ${
                            selected
                              ? 'bg-[#1473e6]/12 dark:bg-[#1473e6]/20'
                              : 'hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              {u.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={u.avatarUrl}
                                  alt={u.displayName}
                                  className="h-8 w-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="h-8 w-8 rounded-full bg-[#2E3238] text-white text-[11px] font-bold flex items-center justify-center">
                                  {getInitials(u.displayName)}
                                </div>
                              )}
                              <span
                                className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-white dark:ring-[#202329] ${
                                  online
                                    ? STATUS_DOT[u.status] || 'bg-emerald-500'
                                    : 'bg-neutral-500'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold truncate">
                                {u.displayName}
                              </div>
                              <div className="text-[11px] text-[#666] dark:text-[#9CA3AF] truncate">
                                @{u.username}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`h-5 w-5 rounded-md flex items-center justify-center border shrink-0 transition ${
                              selected
                                ? 'bg-[#1473e6] border-[#1473e6] text-white'
                                : 'border-[#A8A8A8] dark:border-[#555B66]'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving || !name.trim() || selectedMemberIds.length === 0}
                className="w-full min-h-[44px] rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-extrabold py-2.5 text-sm shadow-sm transition"
              >
                {saving
                  ? 'Erstellt Gruppe...'
                  : `Gruppe erstellen (${selectedMemberIds.length + 1} Personen)`}
              </button>
            </form>
          ) : mode === 'channel' ? (
            <form onSubmit={handleCreateChannel} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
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
                    placeholder="z. B. Projekte, Technik, Stall"
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] pl-9 pr-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Beschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Worum geht es in diesem öffentlichen Team-Kanal?"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                />
              </div>

              {categories.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                    Kategorie (optional)
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#202329] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]"
                  >
                    <option value="">— Ohne Kategorie (oben unter Team-Kanäle) —</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-extrabold py-2.5 text-sm shadow-sm transition"
              >
                {saving ? 'Erstellt...' : 'Öffentlichen Team-Kanal anlegen'}
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Person suchen..."
                  className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#484D58] bg-white dark:bg-[#202329] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#3A3F4A] border border-[#BDBDBD] dark:border-[#464B55] rounded-xl bg-white/70 dark:bg-[#202329]">
                {filteredUsers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                    Keine weiteren Benutzer gefunden.
                  </div>
                ) : (
                  filteredUsers.map((u) => {
                    const online = isUserOnline(u.lastSeenAt, u.status, u.isLoggedIn);
                    return (
                      <button
                        key={u._id}
                        type="button"
                        disabled={saving}
                        onClick={() => void handleStartDirect(u._id)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-black/5 dark:hover:bg-white/5 transition text-left"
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
                              <div className="h-9 w-9 rounded-full bg-[#2E3238] text-white text-xs font-bold flex items-center justify-center">
                                {getInitials(u.displayName)}
                              </div>
                            )}
                            <span
                              className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-white dark:ring-[#202329] ${
                                online
                                  ? STATUS_DOT[u.status] || 'bg-emerald-500'
                                  : 'bg-neutral-500'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">{u.displayName}</div>
                            <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] truncate">
                              @{u.username}
                              {u.statusMessage ? ` • ${u.statusMessage}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#1473e6] dark:text-[#60A5FA] shrink-0">
                          Chat
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
