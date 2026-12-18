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
} from 'lucide-react';
import { UserAbsenceReason, UserRole } from '@/types';
import { formatRelativeLastSeen, getInitials, isUserOnline } from '@/lib/format';
import { getRoleBadgeStyle } from '@/lib/roles';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';

export interface ChatProfileSeed {
  _id: string;
  username?: string;
  displayName: string;
  avatarUrl?: string | null;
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
  displayName: string;
  avatarUrl: string | null;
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
  onClose,
}: ChatUserProfileModalProps) {
  const [profile, setProfile] = useState<FullChatUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
  const accentColor = profile?.roleColor || seed?.roleColor || '#1473e6';
  const isSelf = profile ? profile.isSelf : userId === currentUserId;
  const status = profile?.status || seed?.status || 'invisible';
  const statusMessage = profile?.statusMessage ?? seed?.statusMessage ?? '';
  const lastSeenAt = profile ? profile.lastSeenAt : seed?.lastSeenAt || null;
  const isLoggedIn = profile ? profile.isLoggedIn : Boolean(seed?.isLoggedIn);
  const online = isUserOnline(lastSeenAt, status, isLoggedIn);
  const statusLabel = online ? STATUS_TEXT[status] || 'Online' : 'Offline';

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
          className="w-full max-w-md max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl bg-[#F0F1F4] dark:bg-[#23262D] border-t sm:border border-[#BDBDBD] dark:border-[#3F4450] shadow-2xl flex flex-col overflow-hidden pb-safe"
        >
          {/* DISCORD-STYLE FARB-BANNER + SCHLIESSEN-BUTTON */}
          <div
            className="relative h-24 sm:h-28 shrink-0"
            style={{
              background: `linear-gradient(135deg, ${accentColor} 0%, #1473e6 55%, #111827 100%)`,
            }}
          >
            <div className="sm:hidden flex justify-center pt-2">
              <span className="h-1 w-10 rounded-full bg-white/55" />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3 right-3 h-8 w-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition"
              aria-label="Profil schließen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* GROSSES PROFILBILD (halb ueber den Banner gelegt, klickbar fuer Grossansicht!) */}
          <div className="px-5 -mt-12 sm:-mt-14 flex items-end justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => avatarUrl && setAvatarZoomOpen(true)}
              disabled={!avatarUrl}
              className={`relative rounded-full ring-[5px] ring-[#F0F1F4] dark:ring-[#23262D] shadow-xl shrink-0 ${
                avatarUrl ? 'cursor-zoom-in group' : 'cursor-default'
              }`}
              title={avatarUrl ? 'Profilbild vergrößern' : displayName}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-24 w-24 sm:h-28 sm:w-28 rounded-full object-cover group-hover:brightness-105 transition"
                />
              ) : (
                <div
                  className="h-24 w-24 sm:h-28 sm:w-28 rounded-full text-white text-3xl font-extrabold flex items-center justify-center"
                  style={{ backgroundColor: accentColor }}
                >
                  {getInitials(displayName)}
                </div>
              )}
              <span
                className={`h-6 w-6 rounded-full absolute bottom-1 right-1 ring-4 ring-[#F0F1F4] dark:ring-[#23262D] ${
                  profile?.activeAbsence
                    ? 'bg-rose-600'
                    : online
                    ? STATUS_DOT[status] || 'bg-emerald-500'
                    : 'bg-neutral-500'
                }`}
                title={profile?.activeAbsence ? 'Aktuell abwesend gemeldet' : statusLabel}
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
          <div className="flex-1 overflow-y-auto px-5 pt-3 pb-5 space-y-4">
            {/* Name, Handle & Status-Spruch */}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-extrabold text-[#141414] dark:text-white leading-tight">
                  {displayName}
                </h2>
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
