'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Mail, Phone, MapPin, Globe, MessageSquare, Crown, RefreshCw, Search } from 'lucide-react';
import { PublicUser, UserRole } from '@/types';
import { formatRelativeLastSeen, getInitials, isUserOnline } from '@/lib/format';
import { ROLE_META } from '@/lib/roles';
import { IconTeam } from '@/components/icons/HRIcons';

interface TeamMember {
  _id: string;
  username: string;
  role: UserRole;
  displayName: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  bio: string;
  avatarUrl: string | null;
  status: string;
  statusMessage: string;
  lastSeenAt: string | null;
  isLoggedIn: boolean;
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
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [localFilter, setLocalFilter] = useState('');
  const [startingDmId, setStartingDmId] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/team/users', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setMembers(json.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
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

  const q = (localFilter || searchQuery).trim().toLowerCase();
  const filtered = members.filter((m) => {
    if (!q) return true;
    return (
      m.displayName.toLowerCase().includes(q) ||
      m.username.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.location.toLowerCase().includes(q)
    );
  });

  const onlineCount = members.filter((m) =>
    isUserOnline(m.lastSeenAt, m.status, m.isLoggedIn)
  ).length;

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconTeam className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">Benutzer-Uebersicht</h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              {members.length} freigegebene Mitglieder • {onlineCount} gerade online
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

      {loading ? (
        <div className="p-12 text-center text-xs text-[#555555]">Lade Mitglieder...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
          {filtered.map((member) => {
            const online = isUserOnline(member.lastSeenAt, member.status, member.isLoggedIn);
            const dotCls = online
              ? member.status === 'away'
                ? 'bg-amber-400'
                : member.status === 'dnd'
                ? 'bg-rose-500'
                : 'bg-emerald-500'
              : 'bg-neutral-500';
            const presenceText = online
              ? member.status === 'away'
                ? 'Abwesend'
                : member.status === 'dnd'
                ? 'Nicht stoeren'
                : 'Online'
              : member.lastSeenAt
              ? `Offline • Zuletzt ${formatRelativeLastSeen(member.lastSeenAt)}`
              : 'Offline • Noch nie angemeldet';
            const roleMeta = ROLE_META[member.role] || ROLE_META.user;
            const isSelf = member._id === currentUser._id;

            return (
              <div
                key={member._id}
                className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      {member.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.avatarUrl}
                          alt={member.displayName}
                          className="h-12 w-12 rounded-lg object-cover border border-[#9E9E9E]"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-lg bg-[#2E3238] text-white text-sm font-bold flex items-center justify-center">
                          {getInitials(member.displayName)}
                        </div>
                      )}
                      <span
                        className={`h-3 w-3 rounded-full absolute -bottom-1 -right-1 ring-2 ring-[#EDEDED] dark:ring-[#323232] ${dotCls}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-sm truncate">{member.displayName}</h3>
                        <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${roleMeta.badgeClass}`}>
                          {member.role === 'admin' && <Crown className="h-2.5 w-2.5" />}
                          {roleMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C5C5C] dark:text-[#A0A0A0] truncate">
                        @{member.username}
                      </div>
                      <div
                        className={`text-[11px] font-medium mt-0.5 ${
                          online ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#666666] dark:text-[#9A9A9A]'
                        }`}
                      >
                        {presenceText}
                      </div>
                      {member.statusMessage && (
                        <div className="mt-1 text-[11px] text-[#1473e6] dark:text-[#60A5FA] font-medium truncate">
                          „{member.statusMessage}“
                        </div>
                      )}
                    </div>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-[#444444] dark:text-[#CCCCCC] bg-[#E3E3E3] dark:bg-[#2A2A2A] rounded-lg p-2.5 line-clamp-2">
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
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#F4F4F4] dark:bg-[#3A3A3A] hover:bg-[#1473e6] hover:text-white hover:border-[#1473e6] py-1.5 text-xs font-semibold transition"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {startingDmId === member._id ? 'Oeffne Chat...' : 'Direktnachricht senden'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
