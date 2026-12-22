'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  MessageSquare,
  Users,
  UserPlus,
  Mail,
  Phone,
  MapPin,
  Globe,
  Calendar,
  Crown,
  AlertTriangle,
  ExternalLink,
  Clock,
  Sparkles,
  VolumeX,
  Volume2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ChatWarningRecord, UserAbsenceReason, UserAvatarEffectConfig, UserRole } from '@/types';
import { formatRelativeLastSeen, isUserOnline } from '@/lib/format';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { ProfileBannerEffect } from '@/components/profile/ProfileBannerEffect';
import { getRoleBadgeStyle } from '@/lib/roles';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { formatMuteUntilDe, MUTE_DURATION_PRESETS } from '@/lib/chat-moderation';

export interface ChatProfileSeed {
  _id: string;
  username?: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarEffect?: UserAvatarEffectConfig | null;
  role?: UserRole;
  roleLabel?: string;
  roleColor?: string | null;
  status?: string;
  statusMessage?: string;
  lastSeenAt?: string | null;
  isLoggedIn?: boolean;
}

interface FullChatUserProfile {
  _id: string;
  username: string;
  active: boolean;
  isSelf: boolean;
  canModerate?: boolean;
  chatMuted?: boolean;
  chatMutedUntil?: string | null;
  chatMuteReason?: string | null;
  chatMutedByName?: string | null;
  chatWarnings?: ChatWarningRecord[];
  displayName: string;
  avatarUrl: string | null;
  avatarEffect?: UserAvatarEffectConfig | null;
  role: UserRole;
  roleLabel: string;
  roleColor: string;
  customRoles: Array<{ id: string; name: string; colorHex: string }>;
  isChild: boolean;
  parents: string[];
  children: string[];
  status: string;
  statusMessage: string;
  lastSeenAt: string | null;
  isLoggedIn: boolean;
  createdAt: string;
  bio: string;
  location: string;
  email: string;
  phone: string;
  website: string;
  activeAbsence: {
    reason: UserAbsenceReason;
    startDate: string;
    endDate: string;
    note: string;
  } | null;
  sharedGroups: Array<{
    _id: string;
    name: string;
    groupIcon: string;
    memberCount: number;
  }>;
}

interface ChatUserProfileModalProps {
  userId: string;
  seed?: ChatProfileSeed | null;
  currentUserId: string;
  onStartPrivateChat: (targetUserId: string) => Promise<void>;
  onCreateGroupWithUser: (targetUserId: string) => void;
  onMentionUser?: (handle: string) => void;
  onOpenSharedGroup?: (channelId: string) => void;
  onModerationChanged?: () => void;
  onClose: () => void;
}

const STATUS_DOT: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  dnd: 'bg-rose-500',
  invisible: 'bg-neutral-500',
};

const STATUS_TEXT: Record<string, string> = {
  online: 'Online',
  away: 'Abwesend',
  dnd: 'Nicht stören',
  invisible: 'Offline',
};

function normalizeWebsiteHref(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function ChatUserProfileModal({
  userId,
  seed,
  currentUserId,
  onStartPrivateChat,
  onCreateGroupWithUser,
  onMentionUser,
  onOpenSharedGroup,
  onModerationChanged,
  onClose,
}: ChatUserProfileModalProps) {
  const [profile, setProfile] = useState<FullChatUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modNotice, setModNotice] = useState<string | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [muteDuration, setMuteDuration] = useState<number>(60);
  const [muteReason, setMuteReason] = useState<string>('');
  const [warnReason, setWarnReason] = useState<string>('');
  const [busyDm, setBusyDm] = useState(false);
  const [avatarZoomOpen, setAvatarZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/chat/users/${encodeURIComponent(userId)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Profil konnte nicht geladen werden.');
        if (active) setProfile(json.profile || null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Ladefehler');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (avatarZoomOpen) setAvatarZoomOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [avatarZoomOpen, onClose]);

  const displayName = profile?.displayName || seed?.displayName || 'Benutzer';
  const username = profile?.username || seed?.username || '';
  const avatarUrl = profile ? profile.avatarUrl : seed?.avatarUrl || null;
  const avatarEffect = profile ? profile.avatarEffect || null : seed?.avatarEffect || null;
  const accentColor = profile?.roleColor || seed?.roleColor || '#1473e6';
  const isSelf = profile ? profile.isSelf : userId === currentUserId;
  const status = profile?.status || seed?.status || 'invisible';
  const statusMessage = profile?.statusMessage ?? seed?.statusMessage ?? '';
  const lastSeenAt = profile ? profile.lastSeenAt : seed?.lastSeenAt || null;
  const isLoggedIn = profile ? profile.isLoggedIn : Boolean(seed?.isLoggedIn);
  const online = isUserOnline(lastSeenAt, status, isLoggedIn);
  const statusLabel = online ? STATUS_TEXT[status] || 'Online' : 'Offline';

  const refreshProfile = async () => {
    try {
      const res = await fetch(`/api/chat/users/${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.profile) setProfile(json.profile);
      }
    } catch {
      // ignorieren
    }
  };

  const handleModerationAction = async (payload: Record<string, unknown>, successText: string) => {
    setModBusy(true);
    setError(null);
    setModNotice(null);
    try {
      const res = await fetch('/api/chat/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Moderationsaktion fehlgeschlagen.');
        return;
      }
      setModNotice(successText);
      await refreshProfile();
      onModerationChanged?.();
    } catch {
      setError('Netzwerkfehler bei der Moderation.');
    } finally {
      setModBusy(false);
    }
  };

  const handleStartDmClick = async () => {
    setBusyDm(true);
    try {
      await onStartPrivateChat(userId);
      onClose();
    } finally {
      setBusyDm(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl bg-[#F0F1F4] dark:bg-[#23262D] border-t sm:border border-[#BDBDBD] dark:border-[#3F4450] shadow-2xl flex flex-col overflow-hidden pb-safe"
        >
          {/* Optionaler dezenter animierter Hintergrund ueber die gesamte Profilkarte */}
          {avatarEffect?.bannerApplyToCard &&
            avatarEffect.bannerEffect &&
            avatarEffect.bannerEffect !== 'none' && (
              <ProfileBannerEffect effect={avatarEffect} accentColor={accentColor} subtle />
            )}

          {/* DISCORD-STYLE ANIMIERTER PROFIL-BANNER + SCHLIESSEN-BUTTON */}
          <div
            className={`relative shrink-0 overflow-hidden ${
              avatarEffect?.bannerEffect && avatarEffect.bannerEffect !== 'none'
                ? 'h-28 sm:h-32'
                : 'h-24 sm:h-28'
            }`}
          >
            <ProfileBannerEffect effect={avatarEffect} accentColor={accentColor} />
            <div className="relative z-10 sm:hidden flex justify-center pt-2">
              <span className="h-1 w-10 rounded-full bg-white/55" />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="absolute z-20 top-3 right-3 h-8 w-8 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur-sm transition"
              aria-label="Profil schließen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* GROSSES PROFILBILD (halb ueber den Banner gelegt, klickbar fuer Grossansicht!) */}
          <div className="relative z-10 px-5 -mt-12 sm:-mt-14 flex items-end justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => avatarUrl && setAvatarZoomOpen(true)}
              disabled={!avatarUrl}
              className={`relative rounded-full ring-[5px] ring-[#F0F1F4] dark:ring-[#23262D] shadow-xl shrink-0 ${
                avatarUrl ? 'cursor-zoom-in group' : 'cursor-default'
              }`}
              title={avatarUrl ? 'Profilbild vergrößern' : displayName}
            >
              <UserAvatar
                avatarUrl={avatarUrl}
                displayName={displayName}
                size="2xl"
                effect={avatarEffect}
                showStatusDot
                status={status}
                online={online}
                isAbsent={Boolean(profile?.activeAbsence)}
                ringBgClass="ring-[#F0F1F4] dark:ring-[#23262D]"
                fallbackStyle={{ backgroundColor: accentColor }}
                fallbackBgClass="text-white"
              />
            </button>

            {/* Kompakter Online-Status-Badge rechts neben dem Avatar */}
            <div className="pb-1.5 flex items-center gap-1.5 flex-wrap justify-end">
              {profile?.activeAbsence ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 px-2.5 py-1 text-[11px] font-extrabold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Abwesend</span>
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                    online
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'bg-black/5 dark:bg-white/10 border-black/10 dark:border-white/15 text-[#555] dark:text-[#B5BAC1]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      online ? STATUS_DOT[status] || 'bg-emerald-500' : 'bg-neutral-500'
                    }`}
                  />
                  <span>{statusLabel}</span>
                </span>
              )}
            </div>
          </div>

          {/* SCROLLBARER INHALT */}
          <div className="relative z-10 flex-1 overflow-y-auto px-5 pt-3 pb-5 space-y-4">
            {/* Name, Handle & Status-Spruch */}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                {(() => {
                  const nst = getStyledNameProps(avatarEffect);
                  return (
                    <h2
                      className={`text-xl font-extrabold text-[#141414] dark:text-white leading-tight ${nst.className}`}
                      style={nst.style}
                    >
                      {displayName}
                    </h2>
                  );
                })()}
                {isSelf && (
                  <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD]">
                    Du
                  </span>
                )}
              </div>
              {username && (
                <div className="text-xs font-semibold text-[#5A5A5A] dark:text-[#9CA3AF] mt-0.5">
                  @{username}
                  {!online && lastSeenAt && (
                    <span> • Zuletzt online {formatRelativeLastSeen(lastSeenAt)}</span>
                  )}
                </div>
              )}
              {statusMessage && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#1B1E23] border border-[#D4D4DC] dark:border-[#383D47] px-3 py-1.5 text-xs font-medium text-[#2A2A2A] dark:text-[#E2E6EC]">
                  <Sparkles className="h-3.5 w-3.5 text-[#1473e6] shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}
            </div>

            {/* HAUPT-AKTIONEN (wie bei Discord: Privater Chat & Gruppe erstellen) */}
            {!isSelf && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyDm}
                    onClick={() => void handleStartDmClick()}
                    className="min-h-[44px] rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm px-3.5 py-2.5 shadow-sm flex items-center justify-center gap-2 transition"
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span>{busyDm ? 'Öffnet...' : 'Privater Chat'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreateGroupWithUser(userId);
                    }}
                    className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-xs sm:text-sm px-3.5 py-2.5 shadow-sm flex items-center justify-center gap-2 transition"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Gruppe erstellen</span>
                  </button>
                </div>

                {onMentionUser && (
                  <button
                    type="button"
                    onClick={() => {
                      const handle = displayName.replace(/\s+/g, '') || username;
                      onMentionUser(handle);
                      onClose();
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-[#C2C2C2] dark:border-[#424752] bg-white/80 dark:bg-[#1B1E23] hover:border-[#1473e6] text-xs font-bold text-[#2E3238] dark:text-[#DCE0E8] px-3 py-2 transition"
                  >
                    @{displayName.replace(/\s+/g, '') || username} im Chat erwähnen
                  </button>
                )}
              </div>
            )}

            {/* AKTIVE CHAT-STUMMSCHALTUNG STATUS */}
            {profile?.chatMuted && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                <VolumeX className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold">
                    Im Chat stummgeschaltet ({formatMuteUntilDe(profile.chatMutedUntil)})
                  </div>
                  {profile.chatMuteReason && (
                    <div className="opacity-90 mt-0.5">Grund: „{profile.chatMuteReason}“</div>
                  )}
                </div>
              </div>
            )}

            {modNotice && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {modNotice}
              </div>
            )}

            {/* ADMIN-MODERATION: STUMMSCHALTEN & VERWARNEN (NUR FUER ADMINS) */}
            {profile?.canModerate && (
              <div className="rounded-2xl bg-[#E4E6EC] dark:bg-[#1C2028] border border-amber-500/45 p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                    Admin-Moderation (Chat)
                  </span>
                  {(profile.chatWarnings?.length || 0) > 0 && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/40">
                      {profile.chatWarnings?.length} Verwarnung{(profile.chatWarnings?.length || 0) === 1 ? '' : 'en'}
                    </span>
                  )}
                </div>

                {/* Stummschalten / Aufheben */}
                <div className="space-y-2 rounded-xl bg-white/80 dark:bg-[#232730] border border-[#CCCCCC] dark:border-[#363B46] p-2.5">
                  <div className="font-bold flex items-center gap-1.5">
                    {profile.chatMuted ? (
                      <Volume2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-rose-500" />
                    )}
                    <span>{profile.chatMuted ? 'Stummschaltung aktiv' : 'Benutzer stummschalten'}</span>
                  </div>

                  {profile.chatMuted ? (
                    <button
                      type="button"
                      disabled={modBusy}
                      onClick={() =>
                        void handleModerationAction(
                          { action: 'unmute', targetUserId: userId },
                          `${displayName} wurde wieder freigeschaltet.`
                        )
                      }
                      className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold py-2 px-3 text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Stummschaltung aufheben</span>
                    </button>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1">
                        {MUTE_DURATION_PRESETS.map((p) => (
                          <button
                            key={p.minutes}
                            type="button"
                            onClick={() => setMuteDuration(p.minutes)}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition ${
                              muteDuration === p.minutes
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'bg-white dark:bg-[#1B1E24] border-[#C0C0C0] dark:border-[#424752]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        maxLength={250}
                        value={muteReason}
                        onChange={(e) => setMuteReason(e.target.value)}
                        placeholder="Grund für Stummschaltung (optional)..."
                        className="w-full rounded-lg border border-[#BDBDBD] dark:border-[#464B55] bg-white dark:bg-[#191C22] px-2.5 py-1.5 text-xs outline-none focus:border-rose-500"
                      />
                      <button
                        type="button"
                        disabled={modBusy}
                        onClick={() => {
                          void handleModerationAction(
                            {
                              action: 'mute',
                              targetUserId: userId,
                              durationMinutes: muteDuration,
                              reason: muteReason.trim(),
                            },
                            `${displayName} wurde im Chat stummgeschaltet.`
                          );
                          setMuteReason('');
                        }}
                        className="w-full rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold py-2 px-3 text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <VolumeX className="h-3.5 w-3.5" />
                        <span>Stummschalten</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Verwarnen */}
                <div className="space-y-2 rounded-xl bg-white/80 dark:bg-[#232730] border border-[#CCCCCC] dark:border-[#363B46] p-2.5">
                  <div className="font-bold flex items-center gap-1.5 text-orange-700 dark:text-orange-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-orange-500" />
                    <span>Verwarnung aussprechen</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={300}
                      value={warnReason}
                      onChange={(e) => setWarnReason(e.target.value)}
                      placeholder="Grund der Verwarnung (z. B. Umgangston, Spam)..."
                      className="flex-1 rounded-lg border border-[#BDBDBD] dark:border-[#464B55] bg-white dark:bg-[#191C22] px-2.5 py-1.5 text-xs outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      disabled={modBusy || warnReason.trim().length < 2}
                      onClick={() => {
                        const r = warnReason.trim();
                        void handleModerationAction(
                          { action: 'warn', targetUserId: userId, reason: r },
                          `Verwarnung an ${displayName} gesendet.`
                        );
                        setWarnReason('');
                      }}
                      className="rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-45 text-white font-extrabold px-3 py-1.5 text-xs shrink-0 transition"
                    >
                      Verwarnen
                    </button>
                  </div>

                  {profile.chatWarnings && profile.chatWarnings.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-[#D8D8D8] dark:border-[#353A44]">
                      {profile.chatWarnings.slice(0, 5).map((w) => (
                        <div
                          key={w.id}
                          className="flex items-start justify-between gap-2 rounded-lg bg-orange-500/10 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-orange-950 dark:text-orange-100 break-words">
                              „{w.reason}“
                            </div>
                            <div className="text-[10px] opacity-70">
                              von {w.issuedByName} •{' '}
                              {new Date(w.createdAt).toLocaleDateString('de-DE')}
                              {w.acknowledgedAt ? ' • Quittiert' : ' • Ungelesen'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={modBusy}
                            onClick={() =>
                              void handleModerationAction(
                                { action: 'clear_warning', targetUserId: userId, warningId: w.id },
                                'Verwarnung entfernt.'
                              )
                            }
                            className="p-1 rounded text-rose-500 hover:bg-rose-500/15 shrink-0"
                            title="Verwarnung löschen"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* AKTIVE ABWESENHEITS-MELDUNG */}
            {profile?.activeAbsence && (
              <div className="rounded-2xl bg-rose-500/12 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                <div>
                  <div className="font-extrabold">
                    Aktuell abwesend ({USER_ABSENCE_REASON_LABELS[profile.activeAbsence.reason] || profile.activeAbsence.reason})
                  </div>
                  <div className="opacity-90 mt-0.5">
                    {formatYmdShortDe(profile.activeAbsence.startDate)} bis{' '}
                    {formatYmdShortDe(profile.activeAbsence.endDate)}
                    {profile.activeAbsence.note ? ` — „${profile.activeAbsence.note}“` : ''}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            {loading && !profile ? (
              <div className="py-6 text-center text-xs opacity-65">Lade Profilinformationen...</div>
            ) : profile ? (
              <>
                {/* ROLLEN & FAMILIE */}
                <div className="rounded-2xl bg-white/85 dark:bg-[#1B1E23] border border-[#D4D4DC] dark:border-[#363B44] p-3.5 space-y-2.5">
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#666666] dark:text-[#949BA4]">
                    Rollen
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      style={getRoleBadgeStyle(profile.roleColor)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold border shadow-sm"
                    >
                      {profile.role === 'admin' && <Crown className="h-3 w-3" />}
                      {profile.roleLabel}
                    </span>
                    {profile.isChild && (
                      <span
                        style={getRoleBadgeStyle('#D97706')}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold border shadow-sm"
                      >
                        Kind
                      </span>
                    )}
                    {profile.customRoles.map((cr) => (
                      <span
                        key={cr.id}
                        style={getRoleBadgeStyle(cr.colorHex)}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold border shadow-sm"
                      >
                        {cr.name}
                      </span>
                    ))}
                  </div>

                  {profile.parents.length > 0 && (
                    <div className="text-xs text-[#555555] dark:text-[#B5BAC1] pt-1 border-t border-[#E4E4E8] dark:border-[#2E333C]">
                      <strong>Eltern:</strong> {profile.parents.join(', ')}
                    </div>
                  )}
                  {profile.children.length > 0 && (
                    <div className="text-xs text-[#555555] dark:text-[#B5BAC1] pt-1 border-t border-[#E4E4E8] dark:border-[#2E333C]">
                      <strong>Kinder:</strong> {profile.children.join(', ')}
                    </div>
                  )}
                </div>

                {/* UEBER MICH & DETAILS */}
                <div className="rounded-2xl bg-white/85 dark:bg-[#1B1E23] border border-[#D4D4DC] dark:border-[#363B44] p-3.5 space-y-3">
                  {profile.bio && (
                    <div>
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#666666] dark:text-[#949BA4] mb-1">
                        Über mich
                      </div>
                      <p className="text-xs sm:text-sm text-[#242424] dark:text-[#E5E7EB] whitespace-pre-wrap leading-relaxed">
                        {profile.bio}
                      </p>
                    </div>
                  )}

                  <div className="space-y-2 text-xs">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#666666] dark:text-[#949BA4]">
                      Informationen
                    </div>

                    {profile.createdAt && (
                      <div className="flex items-center gap-2.5 text-[#333] dark:text-[#D5D9E0]">
                        <Calendar className="h-4 w-4 text-[#1473e6] shrink-0" />
                        <span>
                          Mitglied seit{' '}
                          <strong>
                            {new Date(profile.createdAt).toLocaleDateString('de-DE', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </strong>
                        </span>
                      </div>
                    )}

                    {profile.location && (
                      <div className="flex items-center gap-2.5 text-[#333] dark:text-[#D5D9E0]">
                        <MapPin className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="truncate">{profile.location}</span>
                      </div>
                    )}

                    {profile.email && (
                      <a
                        href={`mailto:${profile.email}`}
                        className="flex items-center gap-2.5 text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                      >
                        <Mail className="h-4 w-4 shrink-0" />
                        <span className="truncate">{profile.email}</span>
                      </a>
                    )}

                    {profile.phone && (
                      <a
                        href={`tel:${profile.phone.replace(/\s+/g, '')}`}
                        className="flex items-center gap-2.5 text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                      >
                        <Phone className="h-4 w-4 shrink-0" />
                        <span className="truncate">{profile.phone}</span>
                      </a>
                    )}

                    {profile.website && (
                      <a
                        href={normalizeWebsiteHref(profile.website)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                      >
                        <Globe className="h-4 w-4 shrink-0" />
                        <span className="truncate">{profile.website}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}

                    {lastSeenAt && (
                      <div className="flex items-center gap-2.5 text-[#555] dark:text-[#9CA3AF]">
                        <Clock className="h-4 w-4 shrink-0" />
                        <span>
                          {online
                            ? 'Gerade aktiv im Chat / in der Cloud'
                            : `Zuletzt aktiv ${formatRelativeLastSeen(lastSeenAt)}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* GEMEINSAME GRUPPEN */}
                {!isSelf && profile.sharedGroups.length > 0 && (
                  <div className="rounded-2xl bg-white/85 dark:bg-[#1B1E23] border border-[#D4D4DC] dark:border-[#363B44] p-3.5 space-y-2">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#666666] dark:text-[#949BA4] flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      <span>Gemeinsame Gruppen ({profile.sharedGroups.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.sharedGroups.map((g) => (
                        <button
                          key={g._id}
                          type="button"
                          onClick={() => {
                            onOpenSharedGroup?.(g._id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8EEF6] dark:bg-[#262B35] hover:bg-[#1473e6] hover:text-white border border-[#C6D2E2] dark:border-[#3D4452] px-2.5 py-1.5 text-xs font-bold transition"
                        >
                          <span className="hr-emoji text-sm leading-none">{g.groupIcon}</span>
                          <span>{g.name}</span>
                          <span className="opacity-70 text-[10px]">({g.memberCount})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* VOLLBILD-LIGHTBOX FUERS PROFILBILD */}
      {avatarZoomOpen && avatarUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAvatarZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setAvatarZoomOpen(false)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            aria-label="Großansicht schließen"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatarUrl}
            alt={displayName}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-[90vw] rounded-3xl object-contain shadow-2xl border-2 border-white/20"
          />
        </div>
      )}
    </>
  );
}
