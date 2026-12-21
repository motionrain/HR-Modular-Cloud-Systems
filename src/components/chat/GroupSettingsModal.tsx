'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  Users,
  UserPlus,
  UserMinus,
  LogOut,
  Trash2,
  Save,
  Search,
  Crown,
} from 'lucide-react';
import { ChatChannel, PublicUser } from '@/types';
import { getInitials, isUserOnline } from '@/lib/format';
import { ChatUserItem, GROUP_ICON_PRESETS } from '@/components/chat/NewChannelModal';
import { DiscordEmoji } from '@/components/chat/DiscordEmoji';

export interface GroupMemberDetail {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  status: string;
  lastSeenAt?: string | null;
  isLoggedIn?: boolean;
}

interface GroupSettingsModalProps {
  channel: ChatChannel & {
    displayName: string;
    memberDetails?: GroupMemberDetail[];
  };
  currentUser: PublicUser;
  allUsers: ChatUserItem[];
  onOpenUserProfile?: (member: GroupMemberDetail) => void;
  onUpdated: () => Promise<void>;
  onLeftOrDeleted: () => Promise<void>;
  onClose: () => void;
}

export function GroupSettingsModal({
  channel,
  currentUser,
  allUsers,
  onOpenUserProfile,
  onUpdated,
  onLeftOrDeleted,
  onClose,
}: GroupSettingsModalProps) {
  const isAdmin = currentUser.role === 'admin';
  const isCreator = channel.createdBy === currentUser._id;
  const canManageMeta = isAdmin || isCreator;

  const [name, setName] = useState(channel.name || '');
  const [description, setDescription] = useState(channel.description || '');
  const [groupIcon, setGroupIcon] = useState(channel.groupIcon || '👥');
  const [addSearch, setAddSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const memberIds = useMemo(() => new Set(channel.members || []), [channel.members]);

  const currentMembers: GroupMemberDetail[] = useMemo(() => {
    if (channel.memberDetails && channel.memberDetails.length > 0) {
      return channel.memberDetails;
    }
    const list: GroupMemberDetail[] = [];
    for (const mid of channel.members || []) {
      if (mid === currentUser._id) {
        list.push({
          _id: currentUser._id,
          username: currentUser.username,
          displayName: currentUser.profile.displayName || currentUser.username,
          avatarUrl: currentUser.profile.avatarUrl || null,
          status: currentUser.profile.status || 'online',
          isLoggedIn: true,
        });
      } else {
        const u = allUsers.find((x) => x._id === mid);
        if (u) {
          list.push({
            _id: u._id,
            username: u.username,
            displayName: u.displayName,
            avatarUrl: u.avatarUrl,
            status: u.status,
            lastSeenAt: u.lastSeenAt,
            isLoggedIn: u.isLoggedIn,
          });
        }
      }
    }
    return list;
  }, [channel.memberDetails, channel.members, currentUser, allUsers]);

  const availableToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return allUsers
      .filter((u) => !memberIds.has(u._id))
      .filter(
        (u) =>
          !q ||
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'de'));
  }, [allUsers, memberIds, addSearch]);

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          groupIcon,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Speichern fehlgeschlagen.' });
        return;
      }
      setMsg({ type: 'ok', text: 'Gruppen-Einstellungen gespeichert.' });
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (uid: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addMemberIds: [uid] }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Mitglied konnte nicht hinzugefügt werden.' });
        return;
      }
      setMsg({ type: 'ok', text: 'Mitglied zur Gruppe hinzugefügt.' });
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (m: GroupMemberDetail) => {
    if (!window.confirm(`${m.displayName} wirklich aus der Gruppe entfernen?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ removeMemberId: m._id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Entfernen fehlgeschlagen.' });
        return;
      }
      setMsg({ type: 'ok', text: `${m.displayName} wurde entfernt.` });
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!window.confirm(`Gruppe „${channel.name}“ wirklich verlassen?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leave: true }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setMsg({ type: 'err', text: json.error || 'Verlassen fehlgeschlagen.' });
        return;
      }
      await onLeftOrDeleted();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm(`Gruppe „${channel.name}“ inklusive aller Nachrichten für alle löschen?`)) {
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channel._id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setMsg({ type: 'err', text: json.error || 'Löschen fehlgeschlagen.' });
        return;
      }
      await onLeftOrDeleted();
      onClose();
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
        className="w-full max-w-lg max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2B2E35] border-t sm:border border-[#B8B8B8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        <div className="sm:hidden flex justify-center pt-2 pb-0.5">
          <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
        </div>

        {/* Kopf */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#BDBDBD] dark:border-[#424752] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="hr-emoji h-10 w-10 rounded-xl bg-[#1473e6]/15 flex items-center justify-center text-xl shrink-0">
              <DiscordEmoji emoji={groupIcon} className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base truncate">{channel.name}</h3>
              <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A8B2]">
                Privater Gruppen-Chat • {currentMembers.length}{' '}
                {currentMembers.length === 1 ? 'Mitglied' : 'Mitglieder'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1">
          {msg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
                msg.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-800 dark:text-rose-200'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* 1. Gruppenname, Symbol & Beschreibung (Ersteller / Admin) */}
          {canManageMeta && (
            <form
              onSubmit={handleSaveMeta}
              className="rounded-2xl bg-white/75 dark:bg-[#22252C] border border-[#C8C8C8] dark:border-[#3E434E] p-3.5 space-y-3"
            >
              <div className="text-xs font-extrabold text-[#333] dark:text-[#E5E7EB]">
                Gruppe anpassen
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {GROUP_ICON_PRESETS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setGroupIcon(em)}
                    className={`hr-emoji h-8 w-8 rounded-lg text-base flex items-center justify-center border transition ${
                      groupIcon === em
                        ? 'bg-[#1473e6]/20 border-[#1473e6]'
                        : 'bg-white dark:bg-[#1B1E23] border-[#C6C6C6] dark:border-[#424752]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Gruppenname..."
                  className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-white dark:bg-[#1B1E23] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]"
                />
                <input
                  type="text"
                  maxLength={160}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Kurze Beschreibung (optional)..."
                  className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-white dark:bg-[#1B1E23] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Änderungen speichern</span>
              </button>
            </form>
          )}

          {/* 2. Aktuelle Mitglieder */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>Mitglieder ({currentMembers.length})</span>
            </div>
            <div className="divide-y divide-[#D4D4D4] dark:divide-[#3A3F4A] border border-[#C4C4C4] dark:border-[#424752] rounded-2xl bg-white/75 dark:bg-[#22252C] overflow-hidden">
              {currentMembers.map((m) => {
                const online = isUserOnline(m.lastSeenAt, m.status, m.isLoggedIn);
                const isGroupOwner = m._id === channel.createdBy;
                const isSelf = m._id === currentUser._id;
                const canKick = canManageMeta && !isSelf && (!isGroupOwner || isAdmin);
                return (
                  <div
                    key={m._id}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenUserProfile) {
                          onClose();
                          onOpenUserProfile(m);
                        }
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition flex-1"
                    >
                      <div className="relative shrink-0">
                        {m.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.avatarUrl}
                            alt={m.displayName}
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-[#2E3238] text-white text-xs font-bold flex items-center justify-center">
                            {getInitials(m.displayName)}
                          </div>
                        )}
                        <span
                          className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-white dark:ring-[#22252C] ${
                            online ? 'bg-emerald-500' : 'bg-neutral-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold truncate flex items-center gap-1.5">
                          <span>{m.displayName}</span>
                          {isSelf && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-bold">
                              Du
                            </span>
                          )}
                          {isGroupOwner && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                              <Crown className="h-2.5 w-2.5" /> Gründer
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#666] dark:text-[#9CA3AF] truncate">
                          @{m.username}
                        </div>
                      </div>
                    </button>

                    {canKick && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveMember(m)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 px-2.5 py-1.5 text-[11px] font-bold shrink-0"
                        title="Aus Gruppe entfernen"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Entfernen</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Weitere Mitglieder einladen */}
          {availableToAdd.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] flex items-center gap-1.5">
                <UserPlus className="h-3.5 w-3.5 text-[#1473e6]" />
                <span>Mitglied hinzufügen</span>
              </div>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Name suchen zum Einladen..."
                  className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#484D58] bg-white dark:bg-[#202329] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#3A3F4A] border border-[#C4C4C4] dark:border-[#424752] rounded-2xl bg-white/75 dark:bg-[#22252C]">
                {availableToAdd.map((u) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {u.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={u.avatarUrl}
                          alt={u.displayName}
                          className="h-8 w-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-[#363B44] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(u.displayName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{u.displayName}</div>
                        <div className="text-[10.5px] text-[#666] dark:text-[#9CA3AF] truncate">
                          @{u.username}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAddMember(u._id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6]/15 hover:bg-[#1473e6] text-[#1473e6] hover:text-white dark:text-[#93C5FD] px-2.5 py-1.5 text-[11px] font-bold transition shrink-0"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Hinzufügen</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Verlassen / Loeschen */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#3E434E]">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLeaveGroup()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 px-3.5 py-2 text-xs font-bold"
            >
              <LogOut className="h-4 w-4" />
              <span>Gruppe verlassen</span>
            </button>

            {canManageMeta && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteGroup()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-700 hover:text-white dark:text-rose-300 px-3.5 py-2 text-xs font-bold transition"
              >
                <Trash2 className="h-4 w-4" />
                <span>Gruppe löschen</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
