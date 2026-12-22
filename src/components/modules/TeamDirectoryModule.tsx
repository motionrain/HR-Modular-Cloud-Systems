'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail, Phone, MapPin, Globe, MessageSquare, Crown, RefreshCw,
  Search, XCircle, AlertTriangle, UserMinus, Trash2, Users,
} from 'lucide-react';
import { PublicUser, RoleManagerSettings, UserAbsenceRecord, UserAvatarEffectConfig, UserRole } from '@/types';
import { formatRelativeLastSeen, isUserOnline } from '@/lib/format';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { canManagePonyPlan, getRoleBadgeStyle, getSystemRoleVisual } from '@/lib/roles';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { IconTeam } from '@/components/icons/HRIcons';
import { UserAbsenceModal } from '@/components/pony/UserAbsenceModal';
import { ProfileBannerEffect } from '@/components/profile/ProfileBannerEffect';

interface TeamMember {
  _id: string;
  username: string;
  role: UserRole;
  customRoleIds?: string[];
  displayName: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  bio: string;
  avatarUrl: string | null;
  avatarEffect?: UserAvatarEffectConfig | null;
  status: string;
  statusMessage: string;
  lastSeenAt: string | null;
  isLoggedIn: boolean;
  isChild?: boolean;
  parents?: Array<{ _id: string; username: string; displayName: string }>;
  children?: Array<{ _id: string; username: string; displayName: string }>;
  activeAbsence?: UserAbsenceRecord | null;
  upcomingAbsences?: UserAbsenceRecord[];
}

export function TeamDirectoryModule({
  currentUser,
  searchQuery,
  onOpenChat,
}: {
  currentUser: PublicUser;
  searchQuery: string;
  onOpenChat: () => void;
}) {
  const canManage = canManagePonyPlan(currentUser.role);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [absences, setAbsences] = useState<UserAbsenceRecord[]>([]);
  const [todayStr, setTodayStr] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [localFilter, setLocalFilter] = useState('');
  const [onlyAbsent, setOnlyAbsent] = useState(false);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [roleSettings, setRoleSettings] = useState<RoleManagerSettings | null>(null);
  const [startingDmId, setStartingDmId] = useState<string | null>(null);
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/team/users', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setMembers(json.members || []);
        setAbsences(json.absences || []);
        setTodayStr(json.today || '');
        if (json.roleSettings) setRoleSettings(json.roleSettings as RoleManagerSettings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
    const handler = () => void loadMembers();
    window.addEventListener('hr-absences-changed', handler);
    return () => window.removeEventListener('hr-absences-changed', handler);
  }, [loadMembers]);

  const handleMessageMember = async (memberId: string) => {
    setStartingDmId(memberId);
    try {
      await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'direct', targetUserId: memberId }),
      });
      onOpenChat();
    } finally {
      setStartingDmId(null);
    }
  };

  const handleEndAbsence = async (ab: UserAbsenceRecord) => {
    const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadMembers();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hr-absences-changed'));
      }
    }
  };

  const q = (localFilter || searchQuery).trim().toLowerCase();
  const filtered = members.filter((m) => {
    if (onlyAbsent && !m.activeAbsence && !(m.upcomingAbsences && m.upcomingAbsences.length > 0)) {
      return false;
    }
    if (selectedRoleFilter !== 'all' && !(m.customRoleIds || []).includes(selectedRoleFilter)) {
      return false;
    }
    if (!q) return true;
    return (
      m.displayName.toLowerCase().includes(q) ||
      m.username.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.location.toLowerCase().includes(q) ||
      (m.parents || []).some((p) => p.displayName.toLowerCase().includes(q)) ||
      (m.children || []).some((c) => c.displayName.toLowerCase().includes(q))
    );
  });

  const onlineCount = members.filter((m) =>
    isUserOnline(m.lastSeenAt, m.status, m.isLoggedIn)
  ).length;
  const absentNowCount = members.filter((m) => Boolean(m.activeAbsence)).length;

  return (
    <div className="w-full space-y-4">
      {/* Kopfleiste */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconTeam className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">Benutzer-Uebersicht</h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              {members.length} Mitglieder • {onlineCount} gerade online
              {absentNowCount > 0 && (
                <span className="text-rose-500 font-bold">
                  {' '}• {absentNowCount} aktuell abwesend (nicht verfuegbar)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyAbsent((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold border transition ${
              onlyAbsent
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-[#F2F2F2] dark:bg-[#3B3B3B] border-[#B0B0B0] dark:border-[#505050]'
            }`}
          >
            <XCircle className="h-3.5 w-3.5 text-rose-500" />
            <span>Abwesend ({absences.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAbsenceModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold shadow-sm"
          >
            <UserMinus className="h-3.5 w-3.5" />
            <span>Abwesend melden</span>
          </button>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="Mitglied suchen..."
              className="rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#262626] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
            />
          </div>
          <button
            onClick={() => void loadMembers()}
            className="p-2 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Rollen-Filter-Chips (wenn eigene Zusatz-Rollen vorhanden) */}
      {(roleSettings?.customRoles || []).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <button
            type="button"
            onClick={() => setSelectedRoleFilter('all')}
            className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
              selectedRoleFilter === 'all'
                ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A]'
            }`}
          >
            Alle Rollen
          </button>
          {(roleSettings?.customRoles || []).map((cr) => {
            const active = selectedRoleFilter === cr.id;
            return (
              <button
                key={cr.id}
                type="button"
                onClick={() => setSelectedRoleFilter(active ? 'all' : cr.id)}
                style={active ? getRoleBadgeStyle(cr.colorHex) : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border transition ${
                  active
                    ? 'shadow-sm'
                    : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: active ? 'currentColor' : cr.colorHex }}
                />
                <span>{cr.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Uebersicht der abwesenden Mitglieder */}
      {absences.length > 0 && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500/70 p-3.5 space-y-2 shadow-sm">
          <div className="text-xs font-extrabold text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            <span>
              Abwesende Mitglieder ({absences.length}) — im angegebenen Zeitraum nicht fuer die Einplanung verfuegbar:
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {absences.map((ab) => {
              const isCurrent = todayStr ? ab.startDate <= todayStr && ab.endDate >= todayStr : true;
              const canRemove = canManage || ab.userId === currentUser._id;
              return (
                <div
                  key={ab._id}
                  className="rounded-lg bg-white dark:bg-[#23262B] border border-rose-400 dark:border-rose-700 px-3 py-1.5 flex items-center gap-2.5 text-xs shadow-sm"
                >
                  <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                  <div>
                    <span className="font-bold">{ab.userDisplayName}</span>{' '}
                    <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-rose-600 text-white">
                      {USER_ABSENCE_REASON_LABELS[ab.reason]}
                    </span>{' '}
                    <span className="text-[11px] opacity-80">
                      ({formatYmdShortDe(ab.startDate)} – {formatYmdShortDe(ab.endDate)})
                      {isCurrent ? ' • Aktuell' : ''}
                    </span>
                  </div>
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => void handleEndAbsence(ab)}
                      className="p-1 rounded text-rose-500 hover:bg-rose-500/15"
                      title="Abwesenheit aufheben"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-[#555555]">Lade Mitglieder...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
          {filtered.map((member) => {
            const abs = member.activeAbsence || null;
            const isUnavailable = Boolean(abs);
            const online = isUserOnline(member.lastSeenAt, member.status, member.isLoggedIn);

            const dotCls = isUnavailable
              ? 'bg-rose-600'
              : online
              ? member.status === 'away'
                ? 'bg-amber-400'
                : member.status === 'dnd'
                ? 'bg-rose-500'
                : 'bg-emerald-500'
              : 'bg-neutral-500';

            const presenceText = isUnavailable && abs
              ? `Nicht verfuegbar • ${USER_ABSENCE_REASON_LABELS[abs.reason]} bis ${formatYmdShortDe(abs.endDate)}`
              : online
              ? member.status === 'away'
                ? 'Abwesend'
                : member.status === 'dnd'
                ? 'Nicht stoeren'
                : 'Online'
              : member.lastSeenAt
              ? `Offline • Zuletzt ${formatRelativeLastSeen(member.lastSeenAt)}`
              : 'Offline • Noch nie angemeldet';

            const sysVisual = getSystemRoleVisual(member.role, roleSettings);
            const memberCustomRoles = (roleSettings?.customRoles || []).filter((cr) =>
              (member.customRoleIds || []).includes(cr.id)
            );
            const isSelf = member._id === currentUser._id;
            const hasBannerEffect = Boolean(
              member.avatarEffect?.bannerEffect && member.avatarEffect.bannerEffect !== 'none'
            );
            const hasCardBgEffect = Boolean(
              hasBannerEffect && member.avatarEffect?.bannerApplyToCard
            );
            const nameStyle = getStyledNameProps(member.avatarEffect);
            const shortStatusLabel = isUnavailable
              ? 'Abwesend'
              : online
              ? member.status === 'away'
                ? 'Abwesend'
                : member.status === 'dnd'
                ? 'Nicht stören'
                : 'Online'
              : 'Offline';

            const identityHeader = (
              <>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3
                    className={`font-bold text-sm truncate ${nameStyle.className} ${
                      isUnavailable ? 'text-rose-700 dark:text-rose-300' : ''
                    }`}
                    style={nameStyle.style}
                  >
                    {member.displayName}
                  </h3>
                  <span
                    style={sysVisual.style}
                    className="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full border shadow-sm"
                  >
                    {member.role === 'admin' && <Crown className="h-2.5 w-2.5" />}
                    {sysVisual.label}
                  </span>
                  {memberCustomRoles.map((cr) => (
                    <span
                      key={`${member._id}_${cr.id}`}
                      style={getRoleBadgeStyle(cr.colorHex)}
                      className="inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full border shadow-sm"
                    >
                      {cr.name}
                    </span>
                  ))}
                  {member.isChild && (
                    <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                      Kind
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#5C5C5C] dark:text-[#A0A0A0] truncate">
                  @{member.username}
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    isUnavailable
                      ? 'text-rose-600 dark:text-rose-300'
                      : online
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[#666666] dark:text-[#9A9A9A]'
                  }`}
                >
                  {presenceText}
                </div>
                {abs?.note && (
                  <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-300 font-medium truncate">
                    „{abs.note}“
                  </div>
                )}
                {!abs && member.statusMessage && (
                  <div className="mt-1 text-[11px] text-[#1473e6] dark:text-[#60A5FA] font-medium truncate">
                    „{member.statusMessage}“
                  </div>
                )}
              </>
            );

            return (
              <div
                key={member._id}
                className={`relative rounded-xl shadow-sm flex flex-col justify-between overflow-hidden transition ${
                  isUnavailable
                    ? 'bg-rose-500/10 dark:bg-rose-950/35 border-2 border-rose-500'
                    : 'bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
              >
                {/* Optionaler dezenter animierter Hintergrund ueber die gesamte Kachel */}
                {hasCardBgEffect && (
                  <ProfileBannerEffect
                    effect={member.avatarEffect}
                    accentColor={sysVisual.colorHex}
                    subtle
                  />
                )}

                {/* Animierter Profil-Banner oben (wie in der Benutzer-Ansicht im Chat) */}
                {hasBannerEffect && (
                  <div className="relative z-10 h-20 w-full shrink-0 overflow-hidden border-b border-black/10 dark:border-white/10">
                    <ProfileBannerEffect
                      effect={member.avatarEffect}
                      accentColor={sysVisual.colorHex}
                    />
                    {isUnavailable && abs && (
                      <div className="relative z-20 m-2 rounded-lg bg-rose-600/95 text-white px-2.5 py-1 text-[11px] font-extrabold flex items-center justify-between gap-1.5 shadow-sm backdrop-blur-sm">
                        <span className="flex items-center gap-1.5 truncate">
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Nicht verfuegbar ({USER_ABSENCE_REASON_LABELS[abs.reason]})
                          </span>
                        </span>
                        <span className="text-[10px] font-bold shrink-0">
                          bis {formatYmdShortDe(abs.endDate)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div
                  className={`relative z-10 flex-1 flex flex-col justify-between gap-3 ${
                    hasBannerEffect ? 'px-4 pb-4' : 'p-4'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Roter Nicht-Verfuegbar-Banner mit X-Icon (ohne Profil-Banner) */}
                    {!hasBannerEffect && isUnavailable && abs && (
                      <div className="rounded-lg bg-rose-600 text-white px-2.5 py-1.5 text-[11px] font-extrabold flex items-center justify-between gap-1.5 shadow-sm">
                        <span className="flex items-center gap-1.5 truncate">
                          <XCircle className="h-4 w-4 shrink-0" />
                          <span>
                            Nicht verfuegbar ({USER_ABSENCE_REASON_LABELS[abs.reason]})
                          </span>
                        </span>
                        <span className="text-[10px] font-bold shrink-0">
                          bis {formatYmdShortDe(abs.endDate)}
                        </span>
                      </div>
                    )}

                    {hasBannerEffect ? (
                      <div className="space-y-2">
                        <div className="-mt-7 flex items-end justify-between gap-2 pl-1">
                          <div className="relative shrink-0">
                            <UserAvatar
                              avatarUrl={member.avatarUrl}
                              displayName={member.displayName}
                              size="xl"
                              effect={member.avatarEffect}
                              showStatusDot
                              status={member.status || 'online'}
                              online={online}
                              isAbsent={isUnavailable}
                              ringBgClass="ring-[#EDEDED] dark:ring-[#323232]"
                              fallbackBgClass={isUnavailable ? 'bg-rose-700 text-white' : 'bg-[#2E3238] text-white'}
                            />
                          </div>
                          <span
                            className={`mb-0.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-bold border backdrop-blur-sm shrink-0 ${
                              isUnavailable
                                ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                                : online
                                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                : 'bg-black/5 dark:bg-white/10 border-black/10 dark:border-white/15 text-[#555] dark:text-[#B5BAC1]'
                            }`}
                            title={presenceText}
                          >
                            <span className={`h-2 w-2 rounded-full ${dotCls}`} />
                            <span>{shortStatusLabel}</span>
                          </span>
                        </div>
                        <div className="min-w-0">{identityHeader}</div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          avatarUrl={member.avatarUrl}
                          displayName={member.displayName}
                          size="xl"
                          effect={member.avatarEffect}
                          showStatusDot
                          status={member.status || 'online'}
                          online={online}
                          isAbsent={isUnavailable}
                          ringBgClass="ring-[#EDEDED] dark:ring-[#323232]"
                          fallbackBgClass={isUnavailable ? 'bg-rose-700 text-white' : 'bg-[#2E3238] text-white'}
                        />
                        <div className="min-w-0 flex-1">{identityHeader}</div>
                      </div>
                    )}

                    {/* Eltern-Anzeige bei Kinderkonten (sofort sichtbar in der Benutzer-Uebersicht) */}
                    {member.isChild && (
                      <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-2 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
                        <Users className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        <div className="min-w-0 leading-snug">
                          <span className="font-bold">Eltern: </span>
                          {member.parents && member.parents.length > 0 ? (
                            <span className="font-semibold">
                              {member.parents.map((p) => p.displayName).join(', ')}
                            </span>
                          ) : (
                            <span className="italic opacity-80">Noch nicht zugewiesen</span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Kinder-Anzeige bei Elternteilen */}
                    {!member.isChild && member.children && member.children.length > 0 && (
                      <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2">
                        <Users className="h-3.5 w-3.5 text-sky-500 shrink-0 mt-0.5" />
                        <div className="min-w-0 leading-snug">
                          <span className="font-bold">Kinder: </span>
                          <span className="font-semibold">
                            {member.children.map((c) => c.displayName).join(', ')}
                          </span>
                        </div>
                      </div>
                    )}

                    {member.bio && (
                      <p className="text-xs text-[#444444] dark:text-[#CCCCCC] bg-[#E3E3E3]/90 dark:bg-[#2A2A2A]/85 backdrop-blur-[2px] rounded-lg p-2.5 line-clamp-2">
                        {member.bio}
                      </p>
                    )}

                    <div className="space-y-1 text-xs text-[#4A4A4A] dark:text-[#BDBDBD]">
                      {member.email && (
                        <div className="flex items-center gap-2 truncate">
                          <Mail className="h-3.5 w-3.5 text-[#666666] shrink-0" />
                          <a href={`mailto:${member.email}`} className="hover:text-[#1473e6] truncate">
                            {member.email}
                          </a>
                        </div>
                      )}
                      {member.phone && (
                        <div className="flex items-center gap-2 truncate">
                          <Phone className="h-3.5 w-3.5 text-[#666666] shrink-0" />
                          <span>{member.phone}</span>
                        </div>
                      )}
                      {member.location && (
                        <div className="flex items-center gap-2 truncate">
                          <MapPin className="h-3.5 w-3.5 text-[#666666] shrink-0" />
                          <span>{member.location}</span>
                        </div>
                      )}
                      {member.website && (
                        <div className="flex items-center gap-2 truncate">
                          <Globe className="h-3.5 w-3.5 text-[#666666] shrink-0" />
                          <span className="truncate">{member.website}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {!isSelf && (
                    <button
                      disabled={startingDmId === member._id}
                      onClick={() => void handleMessageMember(member._id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#F4F4F4]/95 dark:bg-[#3A3A3A]/90 backdrop-blur-[2px] hover:bg-[#1473e6] hover:text-white hover:border-[#1473e6] py-1.5 text-xs font-semibold transition"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {startingDmId === member._id ? 'Oeffne Chat...' : 'Direktnachricht senden'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {absenceModalOpen && (
        <UserAbsenceModal
          user={currentUser}
          onChanged={() => void loadMembers()}
          onClose={() => setAbsenceModalOpen(false)}
        />
      )}
    </div>
  );
}
