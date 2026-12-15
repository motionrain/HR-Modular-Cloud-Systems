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
  LayoutGrid,
  Download,
  Smartphone,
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
import { PwaInstallGuideModal, usePwaInstall } from '@/components/PwaInstallManager';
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

const MOBILE_MODULE_TITLES: Record<ModuleId, string> = {
  pony: 'Pony-Plan',
  dashboard: 'Dashboard',
  files: 'Dateien',
  tasks: 'Aufgaben',
  calendar: 'Termine',
  shifts: 'Eventplaner',
  finance: 'Vereins-Finanzen',
  mail: 'Cloud-Mail',
  team: 'Mitglieder',
  chat: 'Team-Chat',
  manual: 'Anleitung',
  plugins: 'Plugins',
  admin: 'Admin-Center',
  profile: 'Mein Profil',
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
  // Desktop-Sidebar (nur >= lg sichtbar) + separater Mobile-Drawer / App-Menue
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [myActiveAbsence, setMyActiveAbsence] = useState<UserAbsenceRecord | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const pwa = usePwaInstall();

  const isAdmin = user.role === 'admin';
  const hasAdminPanel = canAccessAdminPanel(user.role);
  const hasFinanceAccess = canManageFinance(user.role);
  const canChat = user.permissions.canUseChat || isAdmin;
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

  const navigateTo = (id: ModuleId) => {
    if (id === 'pony') setHomeTab('pony');
    if (id === 'dashboard') setHomeTab('dashboard');
    setActiveModule(id);
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  };

  const navItems: Array<{
    id: ModuleId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    tileAccent: string;
  }> = [
    { id: 'pony', label: 'Start (Pony-Plan)', shortLabel: 'Ponys', icon: IconPony, visible: true, tileAccent: 'bg-amber-500/15 text-amber-500 border-amber-500/40' },
    { id: 'shifts', label: 'Eventplaner', shortLabel: 'Events', icon: IconShifts, visible: true, tileAccent: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40' },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: IconDashboard, visible: true, tileAccent: 'bg-sky-500/15 text-sky-500 border-sky-500/40' },
    { id: 'calendar', label: 'Kalender', shortLabel: 'Termine', icon: IconCalendar, visible: true, tileAccent: 'bg-violet-500/15 text-violet-500 border-violet-500/40' },
    { id: 'chat', label: 'Chat', shortLabel: 'Chat', icon: IconChat, visible: canChat, tileAccent: 'bg-indigo-500/15 text-indigo-500 border-indigo-500/40' },
    { id: 'files', label: 'Dateien', shortLabel: 'Dateien', icon: IconFiles, visible: true, tileAccent: 'bg-blue-500/15 text-blue-500 border-blue-500/40' },
    { id: 'tasks', label: 'Aufgaben', shortLabel: 'Aufgaben', icon: IconKanban, visible: true, tileAccent: 'bg-teal-500/15 text-teal-500 border-teal-500/40' },
    { id: 'mail', label: 'Mail', shortLabel: 'Mail', icon: IconMail, visible: true, tileAccent: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/40' },
    { id: 'finance', label: 'Finanzen', shortLabel: 'Finanzen', icon: IconFinance, visible: hasFinanceAccess, tileAccent: 'bg-emerald-600/15 text-emerald-500 border-emerald-500/40' },
    { id: 'team', label: 'Benutzer', shortLabel: 'Team', icon: IconTeam, visible: true, tileAccent: 'bg-sky-600/15 text-sky-500 border-sky-500/40' },
    { id: 'manual', label: 'Anleitung', shortLabel: 'Hilfe', icon: IconManual, visible: true, tileAccent: 'bg-slate-500/15 text-slate-400 border-slate-500/40' },
    { id: 'plugins', label: 'Plugins', shortLabel: 'Plugins', icon: IconPlugins, visible: true, tileAccent: 'bg-purple-500/15 text-purple-400 border-purple-500/40' },
    { id: 'admin', label: 'Admin', shortLabel: 'Admin', icon: IconAdmin, visible: hasAdminPanel, tileAccent: 'bg-rose-500/15 text-rose-400 border-rose-500/40' },
    { id: 'profile', label: 'Mein Profil', shortLabel: 'Profil', icon: IconProfile, visible: true, tileAccent: 'bg-blue-500/15 text-blue-400 border-blue-500/40' },
  ];

  // Die 4 wichtigsten Schnell-Tabs in der unteren Handy-App-Leiste (+ 5. Button "Mehr")
  const mobileBottomPrimaryIds: ModuleId[] = canChat
    ? ['pony', 'shifts', 'chat', 'calendar']
    : ['pony', 'shifts', 'calendar', 'files'];

  const mobileBottomItems = mobileBottomPrimaryIds
    .map((id) => navItems.find((item) => item.id === id))
    .filter((item): item is (typeof navItems)[number] => Boolean(item && item.visible));

  const isInMoreMenu = !mobileBottomPrimaryIds.includes(activeModule);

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
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-[#D6D6D6] dark:bg-[#262626] text-[#242424] dark:text-[#E5E5E5]">
      {/* TOP APPLICATION BAR (Desktop Studio-Bar / Mobile schlanke App-Leiste) */}
      <header className="pt-safe sticky top-0 z-30 bg-[#C8C8C8] dark:bg-[#1F1F1F] border-b border-[#A8A8A8] dark:border-[#3D3D3D] shadow-sm shrink-0">
        <div className="h-13 py-1.5 sm:py-2 flex items-center justify-between px-2.5 sm:px-3 lg:px-4 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Desktop Sidebar-Schalter */}
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((v) => !v)}
              className="hidden lg:inline-flex p-1.5 rounded-md hover:bg-[#B8B8B8] dark:hover:bg-[#333333] text-[#2B2B2B] dark:text-[#DCDCDC] transition"
              title="Werkzeugleiste umschalten"
            >
              {desktopSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('pony')}
              className="flex items-center gap-2 pr-1 min-w-0"
            >
              <HRBrandLogo className="h-8 w-8 shrink-0" />
              <div className="flex flex-col text-left leading-tight min-w-0">
                <span className="text-sm font-extrabold tracking-tight text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
                  <span className="lg:hidden">{MOBILE_MODULE_TITLES[activeModule]}</span>
                  <span className="hidden lg:inline">HR Modular Cloud</span>
                </span>
                <span className="text-[10px] font-medium text-[#525252] dark:text-[#999999] hidden sm:inline">
                  Studio Edition
                </span>
              </div>
            </button>

            {/* Horizontale Desktop Modul-Tabs */}
            <nav className="hidden xl:flex items-center gap-1 ml-2">
              {navItems
                .filter((item) => item.visible && item.id !== 'profile')
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigateTo(item.id)}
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

          {/* Rechte Seite: Suche (Desktop), Abwesend melden, Theme, Benutzer-Menue */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="relative hidden md:block w-52 lg:w-64">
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition min-h-[36px] ${
                myActiveAbsence
                  ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                  : 'border-[#A8A8A8] dark:border-[#4A4A4A] bg-[#DCDCDC] dark:bg-[#2D2D2D] hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 text-[#2B2B2B] dark:text-[#E5E5E5]'
              }`}
              title="Krankheit, Urlaub oder Abwesenheit melden"
            >
              {myActiveAbsence ? (
                <>
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>Abwesend</span>
                </>
              ) : (
                <>
                  <UserMinus className="h-4 w-4 text-rose-500 shrink-0" />
                  <span className="hidden sm:inline">Abwesend melden</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 sm:p-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#444444] bg-[#DCDCDC] dark:bg-[#2D2D2D] hover:bg-[#EAEAEA] dark:hover:bg-[#3A3A3A] text-[#333333] dark:text-[#DCDCDC] transition min-h-[36px] min-w-[36px] flex items-center justify-center"
              title={isDark ? 'Helles Design' : 'Dunkles Design'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 sm:gap-2 pl-1 pr-1.5 sm:pr-2 py-1 rounded-lg hover:bg-[#B8B8B8] dark:hover:bg-[#333333] transition"
              >
                <div className="relative">
                  {user.profile.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.profile.avatarUrl}
                      alt={user.profile.displayName}
                      className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg object-cover border border-[#8E8E8E]"
                    />
                  ) : (
                    <div className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg bg-[#2E3238] text-white text-xs font-bold flex items-center justify-center">
                      {getInitials(user.profile.displayName || user.username)}
                    </div>
                  )}
                  <span
                    className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-[#C8C8C8] dark:ring-[#1F1F1F] ${
                      myActiveAbsence
                        ? 'bg-rose-600'
                        : STATUS_COLORS[user.profile.status] || 'bg-emerald-500'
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
                  <div className="absolute right-0 mt-1.5 w-64 rounded-2xl bg-[#EDEDED] dark:bg-[#2F2F2F] text-[#222222] dark:text-[#EAEAEA] shadow-2xl border border-[#A8A8A8] dark:border-[#4A4A4A] py-1.5 z-50">
                    <div className="px-4 py-2.5 border-b border-[#CCCCCC] dark:border-[#444444]">
                      <div className="font-bold text-sm truncate">
                        {user.profile.displayName || user.username}
                      </div>
                      <div className="text-xs text-[#5C5C5C] dark:text-[#A3A3A3] truncate">
                        @{user.username} • {getRoleLabel(user.role)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setAbsenceModalOpen(true);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5"
                    >
                      <UserMinus className="h-4 w-4 shrink-0" />
                      Abwesend melden (Krank / Urlaub)
                    </button>

                    {!pwa.isInstalled && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          void pwa.triggerInstall();
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#1473e6] dark:text-[#60A5FA] hover:bg-[#1473e6]/10 flex items-center gap-2.5"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        Als App installieren
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => navigateTo('profile')}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                    >
                      <IconProfile className="h-4 w-4 text-[#555555] dark:text-[#AAAAAA]" />
                      Profil &amp; Passwort
                    </button>

                    {hasAdminPanel && (
                      <button
                        type="button"
                        onClick={() => navigateTo('admin')}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                      >
                        <IconAdmin className="h-4 w-4 text-[#555555] dark:text-[#AAAAAA]" />
                        Admin-Center &amp; Quotas
                      </button>
                    )}

                    <div className="my-1 border-t border-[#CCCCCC] dark:border-[#444444]" />
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 flex items-center gap-2.5"
                    >
                      <LogOut className="h-4 w-4" />
                      Abmelden
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* BODY: DESKTOP SIDEBAR (nur >= lg!) + HAUPTBEREICH */}
      <div className="flex flex-1 min-h-0">
        {desktopSidebarOpen && (
          <aside className="hidden lg:flex w-56 shrink-0 bg-[#E2E2E2] dark:bg-[#2C2C2C] border-r border-[#B4B4B4] dark:border-[#424242] flex-col justify-between p-2.5 overflow-y-auto">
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
                      onClick={() => navigateTo(item.id)}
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

        <main className="flex-1 min-w-0 min-h-0 p-2.5 sm:p-4 overflow-y-auto flex flex-col gap-3">
          {!pwa.isInstalled && !installBannerDismissed && (pwa.isMobile || pwa.canNativeInstall) && (
            <div className="rounded-xl bg-[#1473e6]/15 border border-[#1473e6]/50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA] shrink-0" />
                <span className="font-bold truncate">
                  HR Cloud als App auf dem Startbildschirm speichern
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void pwa.triggerInstall()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1 font-extrabold text-[11px] shadow-sm"
                >
                  <Download className="h-3.5 w-3.5" /> Installieren
                </button>
                <button
                  type="button"
                  onClick={() => setInstallBannerDismissed(true)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                  title="Ausblenden"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          <ParentApprovalBanner currentUser={user} />

          {(activeModule === 'pony' || activeModule === 'dashboard') && (
            <div className="w-full space-y-3">
              {/* Startseiten-Tab-Umschalter: Pony-Einteilungsplan (Standard) | Dashboard */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B8B8B8] dark:border-[#424242] pb-2">
                <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl bg-[#C8C8C8] dark:bg-[#1E1E1E] p-1 border border-[#A8A8A8] dark:border-[#3E3E3E] shadow-sm">
                  <button
                    type="button"
                    onClick={() => navigateTo('pony')}
                    className={`inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                      (activeModule === 'pony' || homeTab === 'pony') && activeModule !== 'dashboard'
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <IconPony className="h-4 w-4 shrink-0" />
                    <span>Pony-Plan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('dashboard')}
                    className={`inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 sm:py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                      activeModule === 'dashboard'
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <IconDashboard className="h-4 w-4 shrink-0" />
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
                  onNavigate={navigateTo}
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
              onOpenChat={() => navigateTo('chat')}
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

      {/* ====================================================================
          MOBILE UNTERE APP-NAVIGATIONSLEISTE (nur Handy/Tablet < lg)
          Grosse, kindgerechte Daumen-Buttons fuer Stall & Events!
         ==================================================================== */}
      <nav className="lg:hidden shrink-0 bg-[#C8C8C8] dark:bg-[#1A1C20] border-t border-[#A8A8A8] dark:border-[#3A3E46] px-1.5 pt-1.5 pb-safe z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.18)]">
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition min-h-[52px] ${
                  active
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#2C2C2C] dark:text-[#C8CDD5] active:bg-black/10 dark:active:bg-white/10'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="text-[11px] font-extrabold leading-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition min-h-[52px] ${
              mobileMenuOpen || isInMoreMenu
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'text-[#2C2C2C] dark:text-[#C8CDD5] active:bg-black/10 dark:active:bg-white/10'
            }`}
          >
            <LayoutGrid className="h-5 w-5 shrink-0" />
            <span className="text-[11px] font-extrabold leading-tight">Mehr</span>
          </button>
        </div>
      </nav>

      {/* ====================================================================
          MOBILE "MEHR"-APP-STARTER SHEET (Grosse Kacheln fuer Kinder & Eltern)
         ==================================================================== */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex flex-col justify-end">
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          <div className="rounded-t-3xl bg-[#EDEDED] dark:bg-[#24272D] border-t-2 border-[#B0B0B0] dark:border-[#444A54] shadow-2xl max-h-[82dvh] flex flex-col overflow-hidden pb-safe">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#CCCCCC] dark:border-[#3A3F48]">
              <div className="flex items-center gap-2.5">
                <HRBrandLogo className="h-7 w-7" />
                <div>
                  <div className="font-extrabold text-sm">Alle Bereiche</div>
                  <div className="text-[11px] text-[#5A5A5A] dark:text-[#9CA3AF]">
                    Hallo {user.profile.displayName || user.username} • {getRoleLabel(user.role)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-black/10 dark:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Schnellaktion: Abwesend melden */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAbsenceModalOpen(true);
                }}
                className="w-full rounded-2xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-3.5 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-md"
              >
                <UserMinus className="h-5 w-5" />
                <span>
                  {myActiveAbsence
                    ? 'Meine Abwesenheit verwalten (Aktiv)'
                    : 'Krank / Urlaub / Abwesend melden'}
                </span>
              </button>

              {/* Schnellaktion: Als App installieren (PWA) */}
              {!pwa.isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void pwa.triggerInstall();
                  }}
                  className="w-full rounded-2xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-3 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-md"
                >
                  <Download className="h-5 w-5" />
                  <span>Als App auf dem Handy installieren</span>
                </button>
              )}

              {/* Grosse App-Kacheln */}
              <div className="grid grid-cols-3 gap-2.5">
                {navItems
                  .filter((item) => item.visible)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = activeModule === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`rounded-2xl p-3 border-2 flex flex-col items-center justify-center gap-2 text-center transition min-h-[86px] ${
                          active
                            ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-md'
                            : 'bg-white dark:bg-[#2E323A] border-[#C8C8C8] dark:border-[#424852] active:scale-[0.98]'
                        }`}
                      >
                        <div
                          className={`h-10 w-10 rounded-xl flex items-center justify-center border ${
                            active
                              ? 'bg-white/20 text-white border-white/30'
                              : item.tileAccent
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="text-xs font-extrabold leading-tight line-clamp-1">
                          {item.shortLabel}
                        </span>
                      </button>
                    );
                  })}
              </div>

              {/* Kompakter Speicherbalken */}
              <div className="rounded-xl bg-[#DFDFDF] dark:bg-[#1E2126] border border-[#C0C0C0] dark:border-[#3A3F48] p-3">
                <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <IconStorage className="h-3.5 w-3.5 text-[#1473e6]" />
                    Speicherplatz
                  </span>
                  <span>
                    {formatBytesClient(user.usedBytes)} / {formatBytesClient(user.quotaBytes)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#BDBDBD] dark:bg-[#3A3E46] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1473e6]"
                    style={{ width: user.quotaBytes < 0 ? '14%' : `${Math.max(quotaPct, 3)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {absenceModalOpen && (
        <UserAbsenceModal
          user={user}
          onChanged={() => void loadMyAbsence()}
          onClose={() => setAbsenceModalOpen(false)}
        />
      )}

      {pwa.guideOpen && (
        <PwaInstallGuideModal
          isIos={pwa.isIos}
          isSecureOrigin={pwa.isSecureOrigin}
          currentOrigin={pwa.currentOrigin}
          onClose={() => pwa.setGuideOpen(false)}
        />
      )}
    </div>
  );
}
