'use client';

import React, { useEffect, useState } from 'react';
import { canAccessAdminPanel, canManageFinance, getRoleLabel } from '@/lib/roles';
import {
  LogOut,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  ChevronDown,
  UserMinus,
  XCircle,
} from 'lucide-react';
import { ModuleId, PublicUser, SystemSummary, UserAbsenceRecord } from '@/types';
import { formatBytesClient, getInitials, getQuotaPercent } from '@/lib/format';
import { DashboardView } from '@/components/DashboardView';
import { FilesModule } from '@/components/modules/FilesModule';
import { TeamDirectoryModule } from '@/components/modules/TeamDirectoryModule';
import { CalendarModule } from '@/components/modules/CalendarModule';
import { ShiftsModule } from '@/components/modules/ShiftsModule';
import { PonyPlanModule } from '@/components/modules/PonyPlanModule';
import { FinanceModule } from '@/components/modules/FinanceModule';
import { MailModule } from '@/components/modules/MailModule';
import { TasksModule } from '@/components/modules/TasksModule';
import { ChatModule } from '@/components/modules/ChatModule';
import { ProfileModule } from '@/components/modules/ProfileModule';
import { AdminModule } from '@/components/modules/AdminModule';
import { PluginsModule } from '@/components/modules/PluginsModule';
import { ManualModule } from '@/components/modules/ManualModule';
import { UserAbsenceModal } from '@/components/pony/UserAbsenceModal';
import { ParentApprovalBanner } from '@/components/pony/ParentApprovalBanner';
import {
  HRBrandLogo,
  IconDashboard,
  IconFiles,
  IconTeam,
  IconCalendar,
  IconPony,
  IconShifts,
  IconFinance,
  IconKanban,
  IconChat,
  IconMail,
  IconManual,
  IconPlugins,
  IconAdmin,
  IconProfile,
  IconStorage,
} from '@/components/icons/HRIcons';

interface CloudShellProps {
  user: PublicUser;
  summary: SystemSummary | null;
  onUserChange: (u: PublicUser) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const STATUS_COLORS: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  dnd: 'bg-rose-500',
  invisible: 'bg-neutral-400',
};

export function CloudShell({
  user,
  summary,
  onUserChange,
  onRefresh,
  onLogout,
}: CloudShellProps) {
  const [activeModule, setActiveModule] = useState<ModuleId>('pony');
  const [homeTab, setHomeTab] = useState<'pony' | 'dashboard'>('pony');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [myActiveAbsence, setMyActiveAbsence] = useState<UserAbsenceRecord | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');

  const isAdmin = user.role === 'admin';
  const hasAdminPanel = canAccessAdminPanel(user.role);
  const hasFinanceAccess = canManageFinance(user.role);
  const isDark = (user.profile.theme || 'dark') === 'dark';

  // Live-Praesenz Heartbeat alle 60 Sekunden solange Browser-Tab sichtbar
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === 'visible') {
        void fetch('/api/auth/heartbeat', { method: 'POST' });
      }
    };
    ping();
    const timer = setInterval(ping, 60_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
    };
  }, []);
  const loadMyAbsence = React.useCallback(async () => {
    try {
      const res = await fetch('/api/absences', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const todayStr = json.today || new Date().toISOString().slice(0, 10);
      const list: UserAbsenceRecord[] = json.absences || [];
      const mine =
        list.find(
          (ab) => ab.userId === user._id && ab.startDate <= todayStr && ab.endDate >= todayStr
        ) || null;
      setMyActiveAbsence(mine);
    } catch {
      // ignore
    }
  }, [user._id]);

  useEffect(() => {
    void loadMyAbsence();
    const handler = () => void loadMyAbsence();
    window.addEventListener('hr-absences-changed', handler);
    return () => window.removeEventListener('hr-absences-changed', handler);
  }, [loadMyAbsence]);

  const quotaPct = getQuotaPercent(user.usedBytes, user.quotaBytes);

  const navItems: Array<{
    id: ModuleId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    { id: 'pony', label: 'Start (Pony-Plan)', icon: IconPony, visible: true },
    { id: 'dashboard', label: 'Dashboard', icon: IconDashboard, visible: true },
    { id: 'files', label: 'Dateien', icon: IconFiles, visible: true },
    { id: 'tasks', label: 'Aufgaben', icon: IconKanban, visible: true },
    { id: 'calendar', label: 'Kalender', icon: IconCalendar, visible: true },
    { id: 'shifts', label: 'Schichtplaner', icon: IconShifts, visible: true },
    { id: 'finance', label: 'Finanzen', icon: IconFinance, visible: hasFinanceAccess },
    { id: 'mail', label: 'Mail', icon: IconMail, visible: true },
    { id: 'team', label: 'Benutzer', icon: IconTeam, visible: true },
    { id: 'chat', label: 'Chat', icon: IconChat, visible: user.permissions.canUseChat || isAdmin },
    { id: 'manual', label: 'Anleitung', icon: IconManual, visible: true },
    { id: 'plugins', label: 'Plugins', icon: IconPlugins, visible: true },
    { id: 'admin', label: 'Admin', icon: IconAdmin, visible: hasAdminPanel },
    { id: 'profile', label: 'Mein Profil', icon: IconProfile, visible: true },
  ];

  const toggleTheme = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    onUserChange({
      ...user,
      profile: { ...user.profile, theme: nextTheme },
    });
    void fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: nextTheme }),
    });
  };

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#D6D6D6] dark:bg-[#262626] text-[#242424] dark:text-[#E5E5E5]">
      {/* PHOTOSHOP LIGHT-GRAY TOP APPLICATION BAR */}
      <header className="h-13 py-2 sticky top-0 z-30 bg-[#C8C8C8] dark:bg-[#1F1F1F] border-b border-[#A8A8A8] dark:border-[#3D3D3D] shadow-sm flex items-center justify-between px-3 lg:px-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-1.5 rounded-md hover:bg-[#B8B8B8] dark:hover:bg-[#333333] text-[#2B2B2B] dark:text-[#DCDCDC] transition"
            title="Werkzeugleiste umschalten"
          >
            {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <button
            onClick={() => {
              setHomeTab('pony');
              setActiveModule('pony');
            }}
            className="flex items-center gap-2.5 pr-2"
          >
            <HRBrandLogo className="h-8 w-8 shrink-0" />
            <div className="hidden sm:flex flex-col text-left leading-tight">
              <span className="text-sm font-bold tracking-tight text-[#1E1E1E] dark:text-[#F2F2F2]">
                HR Modular Cloud
              </span>
              <span className="text-[10px] font-medium text-[#525252] dark:text-[#999999]">
                Studio Edition
              </span>
            </div>
          </button>

          {/* Horizontale Modul-Tabs */}
          <nav className="hidden xl:flex items-center gap-1 ml-2">
            {navItems
              .filter((item) => item.visible && item.id !== 'profile')
              .map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'pony') setHomeTab('pony');
                      if (item.id === 'dashboard') setHomeTab('dashboard');
                      setActiveModule(item.id);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-semibold transition ${
                      active
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-[#B8B8B8] dark:hover:bg-[#333333]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        {/* Rechte Seite: Suche, Theme, Benutzer-Menue */}
        <div className="flex items-center gap-2">
          <div className="relative hidden md:block w-56 lg:w-64">
            <Search className="h-3.5 w-3.5 text-[#555555] dark:text-[#999999] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Suchen..."
              className="w-full rounded-md bg-[#E6E6E6] dark:bg-[#2E2E2E] placeholder:text-[#666666] dark:placeholder:text-[#8E8E8E] text-[#1E1E1E] dark:text-[#F0F0F0] text-xs pl-8 pr-3 py-1.5 border border-[#A8A8A8] dark:border-[#464646] focus:border-[#1473e6] focus:bg-white dark:focus:bg-[#242424] focus:outline-none transition"
            />
          </div>

          <button
            type="button"
            onClick={() => setAbsenceModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold border transition ${
              myActiveAbsence
                ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                : 'border-[#A8A8A8] dark:border-[#4A4A4A] bg-[#DCDCDC] dark:bg-[#2D2D2D] hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 text-[#2B2B2B] dark:text-[#E5E5E5]'
            }`}
            title="Krankheit, Urlaub oder Abwesenheit melden"
          >
            {myActiveAbsence ? (
              <>
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Abwesend</span>
              </>
            ) : (
              <>
                <UserMinus className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                <span className="hidden sm:inline">Abwesend melden</span>
              </>
            )}
          </button>

          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-md border border-[#A8A8A8] dark:border-[#444444] bg-[#DCDCDC] dark:bg-[#2D2D2D] hover:bg-[#EAEAEA] dark:hover:bg-[#3A3A3A] text-[#333333] dark:text-[#DCDCDC] transition"
            title={isDark ? 'Photoshop Light Gray' : 'Photoshop Dark Gray'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="relative">
            <button
              onClick={() => setUserMenuOpen((v) => !v)}
              className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md hover:bg-[#B8B8B8] dark:hover:bg-[#333333] transition"
            >
              <div className="relative">
                {user.profile.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.profile.avatarUrl}
                    alt={user.profile.displayName}
                    className="h-7 w-7 rounded-md object-cover border border-[#8E8E8E]"
                  />
                ) : (
                  <div className="h-7 w-7 rounded-md bg-[#2E3238] text-white text-[11px] font-bold flex items-center justify-center">
                    {getInitials(user.profile.displayName || user.username)}
                  </div>
                )}
                <span
                  className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-[#C8C8C8] dark:ring-[#1F1F1F] ${
                    STATUS_COLORS[user.profile.status] || 'bg-emerald-500'
                  }`}
                />
              </div>
              <span className="hidden sm:inline text-xs font-semibold max-w-[120px] truncate text-[#1E1E1E] dark:text-[#EEEEEE]">
                {user.profile.displayName || user.username}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#555555] dark:text-[#AAAAAA]" />
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-[#EDEDED] dark:bg-[#2F2F2F] text-[#222222] dark:text-[#EAEAEA] shadow-2xl border border-[#A8A8A8] dark:border-[#4A4A4A] py-1.5 z-50">
                  <div className="px-3.5 py-2 border-b border-[#CCCCCC] dark:border-[#444444]">
                    <div className="font-semibold text-xs truncate">
                      {user.profile.displayName || user.username}
                    </div>
                    <div className="text-[11px] text-[#5C5C5C] dark:text-[#A3A3A3] truncate">
                      @{user.username} • {getRoleLabel(user.role)}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setAbsenceModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5"
                  >
                    <UserMinus className="h-4 w-4 shrink-0" />
                    Abwesend melden (Krank / Urlaub)
                  </button>

                  <button
                    onClick={() => {
                      setActiveModule('profile');
                      setUserMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                  >
                    <IconProfile className="h-4 w-4 text-[#555555] dark:text-[#AAAAAA]" />
                    Profil &amp; Passwort
                  </button>

                  {hasAdminPanel && (
                    <button
                      onClick={() => {
                        setActiveModule('admin');
                        setUserMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                    >
                      <IconAdmin className="h-4 w-4 text-[#555555] dark:text-[#AAAAAA]" />
                      Admin-Center &amp; Quotas
                    </button>
                  )}

                  <div className="my-1 border-t border-[#CCCCCC] dark:border-[#444444]" />
                  <button
                    onClick={onLogout}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 flex items-center gap-2.5"
                  >
                    <LogOut className="h-4 w-4" />
                    Abmelden
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* BODY: PHOTOSHOP LIGHT-GRAY PANEL SIDEBAR + CANVAS */}
      <div className="flex flex-1 min-h-0">
        {sidebarOpen && (
          <aside className="w-56 shrink-0 bg-[#E2E2E2] dark:bg-[#2C2C2C] border-r border-[#B4B4B4] dark:border-[#424242] flex flex-col justify-between p-2.5">
            <div className="space-y-0.5">
              <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#8E8E8E]">
                Arbeitsbereich
              </div>
              {navItems
                .filter((item) => item.visible)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                      if (item.id === 'pony') setHomeTab('pony');
                      if (item.id === 'dashboard') setHomeTab('dashboard');
                      setActiveModule(item.id);
                    }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold transition ${
                        active
                          ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                          : 'text-[#333333] dark:text-[#D0D0D0] hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>

            {/* Speicher-Panel im Photoshop-Stil */}
            <div className="mt-4 rounded-xl bg-[#D6D6D6] dark:bg-[#242424] border border-[#B8B8B8] dark:border-[#404040] p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#2A2A2A] dark:text-[#E0E0E0] mb-1.5">
                <span className="flex items-center gap-1.5">
                  <IconStorage className="h-3.5 w-3.5 text-[#1473e6]" />
                  Speicher
                </span>
                <span>{user.quotaBytes < 0 ? '∞' : `${quotaPct}%`}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#B8B8B8] dark:bg-[#3F3F3F] overflow-hidden mb-1.5">
                <div
                  className={`h-full rounded-full transition-all ${
                    quotaPct > 90
                      ? 'bg-rose-600'
                      : quotaPct > 75
                      ? 'bg-amber-600'
                      : 'bg-[#1473e6]'
                  }`}
                  style={{ width: user.quotaBytes < 0 ? '14%' : `${Math.max(quotaPct, 3)}%` }}
                />
              </div>
              <div className="text-[10px] text-[#555555] dark:text-[#9E9E9E]">
                {formatBytesClient(user.usedBytes)} / {formatBytesClient(user.quotaBytes)}
              </div>
            </div>
          </aside>
        )}

        <main className="flex-1 min-w-0 min-h-0 p-3 sm:p-4 overflow-y-auto flex flex-col gap-3">
          <ParentApprovalBanner currentUser={user} />
          {(activeModule === 'pony' || activeModule === 'dashboard') && (
            <div className="w-full space-y-3">
              {/* Startseiten-Tab-Umschalter: Pony-Einteilungsplan (Standard) | Dashboard */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B8B8B8] dark:border-[#424242] pb-2">
                <div className="inline-flex rounded-xl bg-[#C8C8C8] dark:bg-[#1E1E1E] p-1 border border-[#A8A8A8] dark:border-[#3E3E3E] shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setHomeTab('pony');
                      setActiveModule('pony');
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                      (activeModule === 'pony' || homeTab === 'pony') && activeModule !== 'dashboard'
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <IconPony className="h-4 w-4" />
                    <span>Pony-Einteilungsplan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHomeTab('dashboard');
                      setActiveModule('dashboard');
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                      activeModule === 'dashboard'
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <IconDashboard className="h-4 w-4" />
                    <span>Dashboard</span>
                  </button>
                </div>

                <span className="text-[11px] text-[#555555] dark:text-[#9E9E9E] hidden sm:inline">
                  Startseite • Schnellwechsel zwischen Pony-Einteilungsplan &amp; Dashboard
                </span>
              </div>

              {activeModule === 'dashboard' ? (
                <DashboardView
                  user={user}
                  summary={summary}
                  onNavigate={(mod) => {
                    if (mod === 'pony') setHomeTab('pony');
                    setActiveModule(mod);
                  }}
                  onRefresh={onRefresh}
                />
              ) : (
                <PonyPlanModule user={user} />
              )}
            </div>
          )}
          {activeModule === 'files' && (
            <FilesModule user={user} searchQuery={globalSearch} onQuotaRefresh={onRefresh} />
          )}
          {activeModule === 'team' && (
            <TeamDirectoryModule
              currentUser={user}
              searchQuery={globalSearch}
              onOpenChat={() => setActiveModule('chat')}
            />
          )}
          {activeModule === 'calendar' && <CalendarModule user={user} />}
          {activeModule === 'shifts' && <ShiftsModule user={user} />}
          {activeModule === 'finance' && hasFinanceAccess && <FinanceModule user={user} />}
          {activeModule === 'mail' && <MailModule user={user} />}
          {activeModule === 'tasks' && <TasksModule user={user} />}
          {activeModule === 'chat' && <ChatModule user={user} />}
          {activeModule === 'profile' && (
            <ProfileModule user={user} onUserChange={onUserChange} onRefresh={onRefresh} />
          )}
          {activeModule === 'admin' && hasAdminPanel && (
            <AdminModule currentUser={user} onRefresh={onRefresh} />
          )}
          {activeModule === 'manual' && <ManualModule user={user} />}
          {activeModule === 'plugins' && <PluginsModule user={user} />}
        </main>
      </div>

      {absenceModalOpen && (
        <UserAbsenceModal
          user={user}
          onChanged={() => void loadMyAbsence()}
          onClose={() => setAbsenceModalOpen(false)}
        />
      )}
    </div>
  );
}
