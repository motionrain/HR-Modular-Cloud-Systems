'use client';

import React, { useEffect, useRef, useState } from 'react';
import { getRoleLabel, resolveEffectivePermissions } from '@/lib/roles';
import {
  LogOut,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  UserMinus,
  XCircle,
  LayoutGrid,
  Download,
  Smartphone,
  Eye,
} from 'lucide-react';
import { ModuleId, PublicUser, RoleManagerSettings, SystemSummary, UserAbsenceRecord, WorkspaceCustomizationConfig } from '@/types';
import { formatBytesClient, getQuotaPercent } from '@/lib/format';
import { DashboardView } from '@/components/DashboardView';
import { FilesModule } from '@/components/modules/FilesModule';
import { TeamDirectoryModule } from '@/components/modules/TeamDirectoryModule';
import { CalendarModule } from '@/components/modules/CalendarModule';
import { ShiftsModule } from '@/components/modules/ShiftsModule';
import { PonyPlanModule } from '@/components/modules/PonyPlanModule';
import { HorseSkillBoardModule } from '@/components/modules/HorseSkillBoardModule';
import { FinanceModule } from '@/components/modules/FinanceModule';
import { MailModule } from '@/components/modules/MailModule';
import { TasksModule } from '@/components/modules/TasksModule';
import { ChatModule } from '@/components/modules/ChatModule';
import { ProfileModule } from '@/components/modules/ProfileModule';
import { AdminModule } from '@/components/modules/AdminModule';
import { ManualModule } from '@/components/modules/ManualModule';
import { UserAbsenceModal } from '@/components/pony/UserAbsenceModal';
import { ParentApprovalBanner } from '@/components/pony/ParentApprovalBanner';
import { PwaInstallGuideModal, usePwaInstall } from '@/components/PwaInstallManager';
import { NotificationBell } from '@/components/NotificationBell';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { PushPermissionModal } from '@/components/PushPermissionModal';
import { applyUserTypography } from '@/lib/fonts';
import { setActiveSoundPrefs } from '@/lib/sound';
import { scheduleCraftBackgroundPreload } from '@/lib/craft-preloader';
import { DEFAULT_WORKSPACE_CONFIG, getMenuConfigForModule, WORKSPACE_CONFIG_CHANGED_EVENT } from '@/lib/workspace-config';
import {
  ClientRealtimeEvent,
  emitClientRealtimeEvent,
  REALTIME_BROADCAST_CHANNEL,
  subscribeRealtimeTopics,
} from '@/lib/realtime-client';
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
  IconAdmin,
  IconProfile,
  IconHorseSkills,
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
  finance: 'Finanzen',
  mail: 'Cloud-Mail',
  team: 'Mitglieder',
  chat: 'Team-Chat',
  manual: 'Anleitung',
  plugins: 'Plugins',
  admin: 'Admin',
  profile: 'Profil',
  'horse-skills': 'Horse Skill Board',
};

const TEXT_SCALE_KEY = 'hr_cloud_large_text_v1';
const LAST_MODULE_STORAGE_KEY = 'hr_cloud_last_module_v1';
const VALID_MODULE_IDS: ModuleId[] = [
  'dashboard', 'pony', 'files', 'team', 'calendar', 'shifts',
  'finance', 'tasks', 'chat', 'mail', 'profile', 'admin', 'manual', 'plugins', 'horse-skills',
];

const INSTALL_DISMISSED_KEY = 'hr_cloud_pwa_banner_dismissed_v1';

/** Prueft, ob ein Touch innerhalb eines horizontal scrollbaren Bereichs oder Formularfelds gestartet wurde */
function isTouchInsideHorizontalScrollOrInput(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== boundary) {
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') {
      return true;
    }
    if (el.dataset?.noPageSwipe === 'true') {
      return true;
    }
    const style = window.getComputedStyle(el);
    const ox = style.overflowX;
    if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 8) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function CloudShell({
  user,
  summary,
  onUserChange,
  onRefresh,
  onLogout,
}: CloudShellProps) {
  const [activeModule, setActiveModule] = useState<ModuleId>('pony');
  const [pendingShiftEventId, setPendingShiftEventId] = useState<string | null>(null);
  const [pendingChatChannelId, setPendingChatChannelId] = useState<string | null>(null);
  const [pendingTaskTarget, setPendingTaskTarget] = useState<{ boardId: string; cardId: string } | null>(null);
  const [homeTab, setHomeTab] = useState<'pony' | 'dashboard'>('pony');
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [myActiveAbsence, setMyActiveAbsence] = useState<UserAbsenceRecord | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [installBannerDismissed, setInstallBannerDismissed] = useState(true);
  const [largeTextMode, setLargeTextMode] = useState(false);
  const [workspaceConfig, setWorkspaceConfig] = useState<WorkspaceCustomizationConfig>(
    DEFAULT_WORKSPACE_CONFIG
  );
  const [roleSettings, setRoleSettings] = useState<RoleManagerSettings | null>(null);
  const initialDefaultAppliedRef = useRef(false);

  // Seitwaerts-Wischen fuer Handy-Seitenwechsel
  const [swipeDirAnim, setSwipeDirAnim] = useState<'left' | 'right' | null>(null);
  const [swipePreview, setSwipePreview] = useState<{ direction: 'prev' | 'next'; label: string } | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const touchStateRef = useRef<{
    x: number;
    y: number;
    t: number;
    blocked: boolean;
  } | null>(null);

  const pwa = usePwaInstall();

  const effPerms = resolveEffectivePermissions(user, roleSettings);
  const isAdmin = effPerms.isDeveloperAdmin;
  const hasAdminPanel = effPerms.canAccessAdminPanel;
  const hasFinanceAccess = effPerms.isModuleAllowed('finance');
  const canEditTheme = effPerms.canEditTheme;
  const canChat = (user.permissions.canUseChat || isAdmin) && effPerms.isModuleAllowed('chat');
  const canUseOffice = user.permissions.canUseOffice || isAdmin;

  // Craft Office Suite (WordCraft / GridCraft / DeckCraft + Schriften) still im Leerlauf vorladen
  useEffect(() => {
    return scheduleCraftBackgroundPreload(canUseOffice);
  }, [canUseOffice]);

  // Rollen- & Rechte-Matrix laden & live synchronisieren
  useEffect(() => {
    let active = true;
    const loadRoles = async () => {
      try {
        const res = await fetch('/api/admin/roles', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (active && json?.settings) {
          setRoleSettings(json.settings as RoleManagerSettings);
        }
      } catch {
        // Fallback auf sichere Standard-Matrix
      }
    };
    void loadRoles();
    const onRolesChanged = () => void loadRoles();
    window.addEventListener('hr-roles-changed', onRolesChanged);
    return () => {
      active = false;
      window.removeEventListener('hr-roles-changed', onRolesChanged);
    };
  }, []);

  // Interaktive Menue-, Ueberschriften- & Branding-Konfiguration laden & live synchronisieren
  useEffect(() => {
    let active = true;
    const loadWorkspace = async () => {
      try {
        const res = await fetch('/api/admin/workspace', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (active && json?.config) {
          const cfg: WorkspaceCustomizationConfig = json.config;
          setWorkspaceConfig(cfg);
          if (!initialDefaultAppliedRef.current) {
            initialDefaultAppliedRef.current = true;
            let hasSavedOrUrlModule = false;
            if (typeof window !== 'undefined') {
              const urlMod = new URLSearchParams(window.location.search).get('module') as ModuleId | null;
              let sessMod: ModuleId | null = null;
              try {
                sessMod = window.sessionStorage.getItem(LAST_MODULE_STORAGE_KEY) as ModuleId | null;
              } catch {
                sessMod = null;
              }
              hasSavedOrUrlModule =
                Boolean(urlMod && VALID_MODULE_IDS.includes(urlMod)) ||
                Boolean(sessMod && VALID_MODULE_IDS.includes(sessMod));
            }
            if (!hasSavedOrUrlModule && cfg.defaultModule) {
              setActiveModule(cfg.defaultModule);
              if (cfg.defaultModule === 'pony' || cfg.defaultModule === 'dashboard') {
                setHomeTab(cfg.defaultModule);
              }
              try {
                window.sessionStorage.setItem(LAST_MODULE_STORAGE_KEY, cfg.defaultModule);
                const url = new URL(window.location.href);
                url.searchParams.set('module', cfg.defaultModule);
                window.history.replaceState({ module: cfg.defaultModule }, '', `${url.pathname}${url.search}`);
              } catch {
                // ignorieren
              }
            }
          }
        }
      } catch {
        // Fallback auf Standard-Menue
      }
    };
    void loadWorkspace();

    const onLocalChange = (ev: Event) => {
      const detail = (ev as CustomEvent<WorkspaceCustomizationConfig>).detail;
      if (detail) setWorkspaceConfig(detail);
      else void loadWorkspace();
    };
    window.addEventListener(WORKSPACE_CONFIG_CHANGED_EVENT, onLocalChange);
    const unsubWs = subscribeRealtimeTopics(['workspace'], () => void loadWorkspace(), 180);
    return () => {
      active = false;
      window.removeEventListener(WORKSPACE_CONFIG_CHANGED_EVENT, onLocalChange);
      unsubWs();
    };
  }, []);
  const isDark = (user.profile.theme || 'dark') === 'dark';

  // Sehhilfe ("Grosse Schrift") + PWA-Banner-Status synchronisieren
  useEffect(() => {
    try {
      const profileSize = user.profile.fontSize;
      const savedLarge =
        profileSize === 'xlarge' ||
        (!profileSize && window.localStorage.getItem(TEXT_SCALE_KEY) === '1');
      setLargeTextMode(savedLarge);
      applyUserTypography(
        user.profile.fontFamily,
        profileSize || (savedLarge ? 'xlarge' : 'normal')
      );
      const dismissed = window.localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
      setInstallBannerDismissed(dismissed);
    } catch {
      setInstallBannerDismissed(false);
    }
  }, [user.profile.fontFamily, user.profile.fontSize]);

  const toggleLargeText = () => {
    const next = !largeTextMode;
    const nextSize = next ? 'xlarge' : 'normal';
    setLargeTextMode(next);
    applyUserTypography(user.profile.fontFamily, nextSize);
    onUserChange({
      ...user,
      profile: { ...user.profile, fontSize: nextSize },
    });
    try {
      window.localStorage.setItem(TEXT_SCALE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    void fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fontSize: nextSize }),
    });
  };

  const dismissInstallBanner = () => {
    setInstallBannerDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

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
    const unsubRealtime = subscribeRealtimeTopics(['absences'], handler, 200);
    return () => {
      window.removeEventListener('hr-absences-changed', handler);
      unsubRealtime();
    };
  }, [loadMyAbsence]);

  // Zentrale Echtzeit-Synchronisierung (1 SSE-Verbindung fuer alle Module + Tab-Abgleich)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    let es: EventSource | null = null;
    let hasConnectedOnce = false;
    let hiddenSince: number | null = null;
    let bc: BroadcastChannel | null = null;

    const connect = () => {
      try {
        es = new EventSource('/api/realtime/stream');
        es.addEventListener('connected', () => {
          if (hasConnectedOnce) {
            // Nach Reconnect (z. B. Handy WLAN <-> 5G) einmalig alle aktiven Ansichten abgleichen
            emitClientRealtimeEvent({ topic: 'all', isReconnect: true, ts: Date.now() }, false);
          }
          hasConnectedOnce = true;
        });
        es.addEventListener('update', (msgEvent) => {
          try {
            const parsed = JSON.parse((msgEvent as MessageEvent).data) as ClientRealtimeEvent;
            if (parsed && parsed.topic) {
              emitClientRealtimeEvent(parsed, true);
            }
          } catch {
            // ignorieren
          }
        });
      } catch {
        // Fallback-Intervalle in den Modulen uebernehmen automatisch
      }
    };

    connect();

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(REALTIME_BROADCAST_CHANNEL);
        bc.onmessage = (ev) => {
          if (ev.data && ev.data.topic) {
            emitClientRealtimeEvent(ev.data as ClientRealtimeEvent, false);
          }
        };
      } catch {
        bc = null;
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSince = Date.now();
      } else if (document.visibilityState === 'visible') {
        if (hiddenSince !== null && Date.now() - hiddenSince > 8_000) {
          emitClientRealtimeEvent({ topic: 'all', isReconnect: true, ts: Date.now() }, false);
        }
        hiddenSince = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (es) es.close();
      if (bc) bc.close();
    };
  }, [user._id]);

  const quotaPct = getQuotaPercent(user.usedBytes, user.quotaBytes);

  const syncBrowserRoute = React.useCallback(
    (id: ModuleId, mode: 'push' | 'replace' = 'push', keepSubParams = false) => {
      if (typeof window === 'undefined') return;
      try {
        window.sessionStorage.setItem(LAST_MODULE_STORAGE_KEY, id);
      } catch {
        // ignorieren
      }
      try {
        const url = new URL(window.location.href);
        const prevMod = url.searchParams.get('module');
        url.searchParams.set('module', id);
        if (!keepSubParams && prevMod !== id) {
          url.searchParams.delete('tab');
          url.searchParams.delete('channelId');
          url.searchParams.delete('eventId');
        }
        const nextUrl = `${url.pathname}${url.search}`;
        const curUrl = `${window.location.pathname}${window.location.search}`;
        if (mode === 'push' && nextUrl !== curUrl) {
          window.history.pushState({ module: id }, '', nextUrl);
        } else if (nextUrl !== curUrl) {
          window.history.replaceState({ module: id }, '', nextUrl);
        }
      } catch {
        // ignorieren
      }
    },
    []
  );

  const navigateTo = React.useCallback(
    (id: ModuleId, anim?: 'left' | 'right') => {
      if (id === 'pony') setHomeTab('pony');
      if (id === 'dashboard') setHomeTab('dashboard');
      setSwipeDirAnim(anim || null);
      setActiveModule(id);
      setMobileMenuOpen(false);
      setUserMenuOpen(false);
      syncBrowserRoute(id, 'push', false);
      if (mainRef.current) {
        mainRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [syncBrowserRoute]
  );

  const handleBellNavigate = React.useCallback(
    ({
      module,
      eventId,
      channelId,
    }: {
      module: ModuleId;
      eventId?: string | null;
      channelId?: string | null;
    }) => {
      if (eventId) setPendingShiftEventId(eventId);
      if (channelId) setPendingChatChannelId(channelId);
      navigateTo(module);
    },
    [navigateTo]
  );

  // Aktuelle Seite beim Aktualisieren (F5 / Strg+F5), Deep-Link & Browser-Zurueck beibehalten
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlMod = params.get('module') as ModuleId | null;
    const targetEv = params.get('eventId');
    const targetCh = params.get('channelId');

    if (targetEv) setPendingShiftEventId(targetEv);
    if (targetCh) setPendingChatChannelId(targetCh);

    let restoredMod: ModuleId | null = null;
    if (urlMod && VALID_MODULE_IDS.includes(urlMod)) {
      restoredMod = urlMod;
    } else {
      try {
        const saved = window.sessionStorage.getItem(LAST_MODULE_STORAGE_KEY) as ModuleId | null;
        if (saved && VALID_MODULE_IDS.includes(saved)) {
          restoredMod = saved;
        }
      } catch {
        // ignorieren
      }
    }

    if (restoredMod) {
      initialDefaultAppliedRef.current = true;
      if (restoredMod === 'pony' || restoredMod === 'dashboard') {
        setHomeTab(restoredMod);
      }
      setActiveModule(restoredMod);
      syncBrowserRoute(restoredMod, 'replace', true);
    }

    const onPopState = () => {
      const p = new URLSearchParams(window.location.search);
      const popMod = p.get('module') as ModuleId | null;
      if (popMod && VALID_MODULE_IDS.includes(popMod)) {
        if (popMod === 'pony' || popMod === 'dashboard') setHomeTab(popMod);
        setActiveModule(popMod);
        try {
          window.sessionStorage.setItem(LAST_MODULE_STORAGE_KEY, popMod);
        } catch {
          // ignorieren
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [syncBrowserRoute]);

  // Sicherheits-Redirect: Falls ein Benutzer eine fuer seine Rolle gesperrte Seite per URL aufruft
  useEffect(() => {
    if (!roleSettings && user.role !== 'admin') return;
    if (!effPerms.isModuleAllowed(activeModule)) {
      const fallback: ModuleId = effPerms.isModuleAllowed(workspaceConfig.defaultModule || 'pony')
        ? workspaceConfig.defaultModule || 'pony'
        : effPerms.isModuleAllowed('pony')
        ? 'pony'
        : effPerms.isModuleAllowed('dashboard')
        ? 'dashboard'
        : 'profile';
      setActiveModule(fallback);
      syncBrowserRoute(fallback, 'replace', false);
    }
  }, [activeModule, effPerms, roleSettings, syncBrowserRoute, user.role, workspaceConfig.defaultModule]);

  const baseNavMeta: Array<{
    id: ModuleId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    roleVisible: boolean;
    tileAccent: string;
  }> = [
    { id: 'pony', label: 'Start (Pony-Plan)', shortLabel: 'Ponys', icon: IconPony, roleVisible: true, tileAccent: 'bg-amber-500/15 text-amber-500 border-amber-500/40' },
    { id: 'shifts', label: 'Eventplaner', shortLabel: 'Events', icon: IconShifts, roleVisible: true, tileAccent: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40' },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: IconDashboard, roleVisible: true, tileAccent: 'bg-sky-500/15 text-sky-500 border-sky-500/40' },
    { id: 'calendar', label: 'Kalender', shortLabel: 'Termine', icon: IconCalendar, roleVisible: true, tileAccent: 'bg-violet-500/15 text-violet-500 border-violet-500/40' },
    { id: 'chat', label: 'Chat', shortLabel: 'Chat', icon: IconChat, roleVisible: canChat, tileAccent: 'bg-indigo-500/15 text-indigo-500 border-indigo-500/40' },
    { id: 'files', label: 'Dateien', shortLabel: 'Dateien', icon: IconFiles, roleVisible: true, tileAccent: 'bg-blue-500/15 text-blue-500 border-blue-500/40' },
    { id: 'tasks', label: 'Aufgaben', shortLabel: 'Aufgaben', icon: IconKanban, roleVisible: true, tileAccent: 'bg-teal-500/15 text-teal-500 border-teal-500/40' },
    { id: 'mail', label: 'Mail', shortLabel: 'Mail', icon: IconMail, roleVisible: true, tileAccent: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/40' },
    { id: 'finance', label: 'Finanzen', shortLabel: 'Finanzen', icon: IconFinance, roleVisible: hasFinanceAccess, tileAccent: 'bg-emerald-600/15 text-emerald-500 border-emerald-500/40' },
    { id: 'team', label: 'Benutzer', shortLabel: 'Team', icon: IconTeam, roleVisible: true, tileAccent: 'bg-sky-600/15 text-sky-500 border-sky-500/40' },
    { id: 'manual', label: 'Anleitung', shortLabel: 'Hilfe', icon: IconManual, roleVisible: true, tileAccent: 'bg-slate-500/15 text-slate-400 border-slate-500/40' },
    { id: 'admin', label: 'Admin', shortLabel: 'Admin', icon: IconAdmin, roleVisible: hasAdminPanel, tileAccent: 'bg-rose-500/15 text-rose-400 border-rose-500/40' },
    { id: 'profile', label: 'Mein Profil', shortLabel: 'Profil', icon: IconProfile, roleVisible: true, tileAccent: 'bg-blue-500/15 text-blue-400 border-blue-500/40' },
    { id: 'horse-skills', label: 'Horse Skill Board', shortLabel: 'Skill Board', icon: IconHorseSkills, roleVisible: true, tileAccent: 'bg-violet-500/15 text-violet-400 border-violet-500/40' },
  ];

  const baseNavMap = new Map(baseNavMeta.map((b) => [b.id, b]));
  const navItems: Array<{
    id: ModuleId;
    label: string;
    shortLabel: string;
    mobileTitle: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    pinToMobileBar: boolean;
    tileAccent: string;
  }> = workspaceConfig.menuItems
    .map((cfgItem) => {
      const base = baseNavMap.get(cfgItem.id);
      if (!base) return null;
      return {
        id: base.id,
        label: cfgItem.label || base.label,
        shortLabel: cfgItem.shortLabel || base.shortLabel,
        mobileTitle: cfgItem.mobileTitle || MOBILE_MODULE_TITLES[base.id] || base.label,
        icon: base.icon,
        visible: base.roleVisible && cfgItem.visible && effPerms.isModuleAllowed(base.id),
        pinToMobileBar: cfgItem.pinToMobileBar,
        tileAccent: base.tileAccent,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const pinnedPrimaryIds = navItems
    .filter((item) => item.visible && item.pinToMobileBar)
    .map((item) => item.id)
    .slice(0, 4);
  const mobileBottomPrimaryIds: ModuleId[] =
    pinnedPrimaryIds.length > 0
      ? pinnedPrimaryIds
      : navItems
          .filter((item) => item.visible && item.id !== 'admin' && item.id !== 'profile')
          .map((item) => item.id)
          .slice(0, 4);

  const mobileBottomItems = mobileBottomPrimaryIds
    .map((id) => navItems.find((item) => item.id === id))
    .filter((item): item is (typeof navItems)[number] => Boolean(item && item.visible));

  const currentPrimaryIdx = mobileBottomPrimaryIds.indexOf(activeModule);
  const isInMoreMenu = currentPrimaryIdx === -1;

  // Touch-Gesten: Seitwaerts wischen fuer naechste / vorherige Seite (nur auf Mobil/Tablet < 1024px)
  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (window.innerWidth >= 1024 || e.touches.length !== 1) {
      touchStateRef.current = null;
      return;
    }
    const t = e.touches[0];
    const blocked = isTouchInsideHorizontalScrollOrInput(e.target, mainRef.current);
    touchStateRef.current = { x: t.clientX, y: t.clientY, t: Date.now(), blocked };
    setSwipePreview(null);
  };

  const handleMainTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const st = touchStateRef.current;
    if (!st || st.blocked || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;

    // Wenn Nutzer klar vertikal scrollt, Swipe sofort abbrechen
    if (Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx)) {
      st.blocked = true;
      setSwipePreview(null);
      return;
    }

    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      // Von einer "Mehr"-Unterseite nach rechts wischen fuehrt direkt zurueck zum Pony-Plan
      if (currentPrimaryIdx === -1) {
        if (dx > 0) {
          setSwipePreview({ direction: 'prev', label: MOBILE_MODULE_TITLES[mobileBottomPrimaryIds[0]] });
        } else {
          setSwipePreview(null);
        }
        return;
      }

      if (dx < 0 && currentPrimaryIdx < mobileBottomPrimaryIds.length - 1) {
        const nextId = mobileBottomPrimaryIds[currentPrimaryIdx + 1];
        setSwipePreview({ direction: 'next', label: MOBILE_MODULE_TITLES[nextId] });
      } else if (dx > 0 && currentPrimaryIdx > 0) {
        const prevId = mobileBottomPrimaryIds[currentPrimaryIdx - 1];
        setSwipePreview({ direction: 'prev', label: MOBILE_MODULE_TITLES[prevId] });
      } else {
        setSwipePreview(null);
      }
    }
  };

  const handleMainTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const st = touchStateRef.current;
    touchStateRef.current = null;
    setSwipePreview(null);
    if (!st || st.blocked || e.changedTouches.length !== 1) return;

    const dx = e.changedTouches[0].clientX - st.x;
    const dy = e.changedTouches[0].clientY - st.y;
    const dt = Date.now() - st.t;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    const isSwipe = (absDx >= 64 || (absDx >= 42 && dt < 260)) && absDx > absDy * 1.4;
    if (!isSwipe) return;

    if (currentPrimaryIdx === -1) {
      if (dx > 0) navigateTo(mobileBottomPrimaryIds[0], 'left');
      return;
    }

    if (dx < 0 && currentPrimaryIdx < mobileBottomPrimaryIds.length - 1) {
      navigateTo(mobileBottomPrimaryIds[currentPrimaryIdx + 1], 'right');
    } else if (dx > 0 && currentPrimaryIdx > 0) {
      navigateTo(mobileBottomPrimaryIds[currentPrimaryIdx - 1], 'left');
    }
  };

  const toggleTheme = () => {
    if (!canEditTheme) return;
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
      {/* TOP APPLICATION BAR — Ueberlappungsfrei auf Smartphone, iPad/Tablet & Desktop */}
      <header className="pt-safe sticky top-0 z-30 bg-[#C8C8C8] dark:bg-[#1C1E22] border-b border-[#A8A8A8] dark:border-[#3A3E46] shadow-sm shrink-0">
        <div className="h-12 sm:h-14 flex items-center justify-between px-2.5 sm:px-3 lg:px-4 gap-2">
          {/* LINKE SEITE: Sidebar-Schalter + Logo + Titel (shrink-0, niemals gequetscht) */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            {/* Desktop Sidebar-Schalter (>= lg) */}
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((v) => !v)}
              className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-[#B8B8B8] dark:hover:bg-[#333333] text-[#2B2B2B] dark:text-[#DCDCDC] transition shrink-0"
              title="Werkzeugleiste umschalten"
              aria-label="Werkzeugleiste umschalten"
            >
              {desktopSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigateTo(workspaceConfig.defaultModule || 'pony')}
              className="flex items-center gap-2 pr-0.5 min-w-0"
            >
              <HRBrandLogo className="h-8 w-8 sm:h-8 sm:w-8 shrink-0 rounded-lg shadow-sm" />
              <div className="flex flex-col text-left leading-tight min-w-0">
                <span className="text-[15px] sm:text-sm font-extrabold tracking-tight text-[#141414] dark:text-white truncate max-w-[140px] sm:max-w-[175px]">
                  <span className="md:hidden">
                    {getMenuConfigForModule(workspaceConfig, activeModule).mobileTitle}
                  </span>
                  <span className="hidden md:inline">
                    {workspaceConfig.texts.appName}
                  </span>
                </span>
                <span className="text-[10px] font-medium text-[#525252] dark:text-[#999999] hidden lg:inline truncate">
                  {workspaceConfig.texts.appSubtitle}
                </span>
              </div>
            </button>
          </div>

          {/* MITTLERE HORIZONTALE DESKTOP-NAVIGATION (>= xl):
              flex-1 + min-w-0 + overflow-x-auto verhindert mathematisch JEDE Ueberlappung! */}
          <nav
            data-no-page-swipe="true"
            aria-label="Hauptnavigation"
            className="hidden xl:flex flex-1 min-w-0 items-center gap-1 overflow-x-auto no-scrollbar px-1"
          >
            {navItems
              .filter((item) => item.visible && item.id !== 'profile')
              .map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    title={item.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 2xl:px-3 py-1.5 rounded-lg text-xs 2xl:text-[13px] font-semibold whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-[#B8B8B8] dark:hover:bg-[#333333]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="2xl:hidden">{item.shortLabel}</span>
                    <span className="hidden 2xl:inline">{item.label}</span>
                  </button>
                );
              })}
          </nav>

          {/* RECHTE SEITE: Schlank, sauber ausgerichtet, niemals abgeschnitten */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <div className="relative hidden md:block w-36 lg:w-44 xl:w-44 2xl:w-56">
              <Search className="h-3.5 w-3.5 text-[#555555] dark:text-[#999999] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Suchen..."
                className="w-full rounded-lg bg-[#E6E6E6] dark:bg-[#2E2E2E] placeholder:text-[#666666] dark:placeholder:text-[#8E8E8E] text-[#1E1E1E] dark:text-[#F0F0F0] text-xs pl-8 pr-2.5 py-1.5 border border-[#A8A8A8] dark:border-[#464646] focus:border-[#1473e6] focus:bg-white dark:focus:bg-[#242424] focus:outline-none transition"
              />
            </div>

            {/* Sehhilfe: Schriftgroesse & Kontrast 1-Tipp-Schalter (A+ / A−) */}
            <button
              type="button"
              onClick={toggleLargeText}
              className={`inline-flex items-center justify-center px-2 sm:px-2.5 h-9 rounded-lg text-xs font-extrabold border shrink-0 transition ${
                largeTextMode
                  ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                  : 'border-[#A8A8A8] dark:border-[#4A4E58] bg-[#DCDCDC] dark:bg-[#2B2E36] text-[#1E1E1E] dark:text-[#F0F0F0]'
              }`}
              title={largeTextMode ? 'Normale Schriftgroesse' : 'Grosse Schrift & hoher Kontrast (Sehhilfe)'}
              aria-label="Schriftgroesse umschalten"
            >
              <span className="text-sm leading-none">A{largeTextMode ? '−' : '+'}</span>
            </button>

            {/* Abwesend melden — kompakt auf Handy/iPad/Laptop, voller Text auf grossen Monitoren */}
            <button
              type="button"
              onClick={() => setAbsenceModalOpen(true)}
              className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 h-9 rounded-lg text-xs font-bold border shrink-0 transition ${
                myActiveAbsence
                  ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                  : 'border-[#A8A8A8] dark:border-[#4A4E58] bg-[#DCDCDC] dark:bg-[#2B2E36] hover:border-rose-500 text-[#2B2B2B] dark:text-[#E5E5E5]'
              }`}
              title="Krankheit, Urlaub oder Abwesenheit melden"
              aria-label="Abwesend melden"
            >
              {myActiveAbsence ? (
                <>
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span className="hidden md:inline">Abwesend</span>
                </>
              ) : (
                <>
                  <UserMinus className="h-4 w-4 text-rose-500 shrink-0" />
                  <span className="hidden 2xl:inline">Abwesend melden</span>
                </>
              )}
            </button>

            {/* Hell/Dunkel-Button ab Tablet/Desktop (nur wenn Design fuer diese Rolle nicht fixiert) */}
            {canEditTheme && (
              <button
                type="button"
                onClick={toggleTheme}
                className="hidden sm:flex p-1.5 h-9 w-9 rounded-lg border border-[#A8A8A8] dark:border-[#444444] bg-[#DCDCDC] dark:bg-[#2D2D2D] hover:bg-[#EAEAEA] dark:hover:bg-[#3A3A3A] text-[#333333] dark:text-[#DCDCDC] transition items-center justify-center shrink-0"
                title={isDark ? 'Helles Design' : 'Dunkles Design'}
                aria-label="Design umschalten"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}

            <NotificationBell
              userId={user._id}
              soundEnabled={user.profile.notificationSoundEnabled !== false}
              soundPreset={user.profile.notificationSoundPreset || 'chime'}
              soundVolume={user.profile.notificationSoundVolume ?? 0.65}
              isDnd={user.profile.status === 'dnd'}
              onToggleSound={() => {
                const currentlyActive =
                  user.profile.notificationSoundEnabled !== false &&
                  user.profile.notificationSoundPreset !== 'mute';
                const nextEnabled = !currentlyActive;
                const nextPreset =
                  nextEnabled && user.profile.notificationSoundPreset === 'mute'
                    ? 'chime'
                    : user.profile.notificationSoundPreset || 'chime';
                setActiveSoundPrefs({ enabled: nextEnabled, preset: nextPreset });
                onUserChange({
                  ...user,
                  profile: {
                    ...user.profile,
                    notificationSoundEnabled: nextEnabled,
                    notificationSoundPreset: nextPreset,
                  },
                });
                void fetch('/api/profile', {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    notificationSoundEnabled: nextEnabled,
                    notificationSoundPreset: nextPreset,
                  }),
                });
              }}
              onNavigate={handleBellNavigate}
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 pl-1 pr-1 md:pr-2 py-1 rounded-lg hover:bg-[#B8B8B8] dark:hover:bg-[#333333] transition shrink-0"
                aria-label="Benutzer-Menue oeffnen"
              >
                <UserAvatar
                  avatarUrl={user.profile.avatarUrl}
                  displayName={user.profile.displayName || user.username}
                  size="sm"
                  effect={user.profile.avatarEffect}
                  showStatusDot
                  status={user.profile.status || 'online'}
                  online={user.profile.status !== 'invisible'}
                  isAbsent={Boolean(myActiveAbsence)}
                  ringBgClass="ring-[#C8C8C8] dark:ring-[#1C1E22]"
                />
                {(() => {
                  const st = getStyledNameProps(user.profile.avatarEffect);
                  return (
                    <span
                      className={`hidden md:inline text-xs font-semibold max-w-[92px] 2xl:max-w-[130px] truncate text-[#1E1E1E] dark:text-[#EEEEEE] ${st.className}`}
                      style={st.style}
                    >
                      {user.profile.displayName || user.username}
                    </span>
                  );
                })()}
                <ChevronDown className="h-3.5 w-3.5 text-[#555555] dark:text-[#AAAAAA] hidden md:inline shrink-0" />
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
                        @{user.username} • {getRoleLabel(user.role, roleSettings)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={toggleLargeText}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2.5">
                        <Eye className="h-4 w-4 text-[#1473e6]" />
                        Grosse Schrift (Sehhilfe)
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                          largeTextMode ? 'bg-[#1473e6] text-white' : 'bg-black/10 dark:bg-white/15'
                        }`}
                      >
                        {largeTextMode ? 'AN' : 'AUS'}
                      </span>
                    </button>

                    {canEditTheme && (
                      <button
                        type="button"
                        onClick={() => {
                          toggleTheme();
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                      >
                        {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-500" />}
                        {isDark ? 'Helles Design aktivieren' : 'Dunkles Design aktivieren'}
                      </button>
                    )}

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
                      Profil, Schriftart &amp; Passwort
                    </button>

                    {hasAdminPanel && (
                      <button
                        type="button"
                        onClick={() => navigateTo('admin')}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-[#DCDCDC] dark:hover:bg-[#3C3C3C] flex items-center gap-2.5"
                      >
                        <IconAdmin className="h-4 w-4 text-[#555555] dark:text-[#AAAAAA]" />
                        Admin-Center &amp; Backups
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

        {/* IPAD / TABLET NAVIGATION-LEISTE (768px - 1023px):
            Saubere horizontale Browser-Menueleiste ohne Ueberlappung */}
        <nav
          data-no-page-swipe="true"
          aria-label="Tablet-Navigation"
          className="hidden md:flex lg:hidden items-center gap-1 overflow-x-auto no-scrollbar px-3 py-1.5 border-t border-[#B2B2B2] dark:border-[#32363E] bg-[#D2D2D2]/85 dark:bg-[#22252B]"
        >
          {navItems
            .filter((item) => item.visible && item.id !== 'profile')
            .map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#1473e6] text-white shadow-sm'
                      : 'text-[#2B2B2B] dark:text-[#D5D9E0] hover:bg-black/10 dark:hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </nav>

        {/* Dezente Wisch-Seiten-Punkte nur am Smartphone (< md) */}
        {currentPrimaryIdx !== -1 && (
          <div className="md:hidden flex items-center justify-center gap-1.5 pb-1.5 -mt-0.5">
            {mobileBottomPrimaryIds.map((id, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id, idx > currentPrimaryIdx ? 'right' : 'left')}
                aria-label={MOBILE_MODULE_TITLES[id]}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentPrimaryIdx
                    ? 'w-5 bg-[#1473e6]'
                    : 'w-1.5 bg-[#888888]/50 dark:bg-white/25'
                }`}
              />
            ))}
          </div>
        )}
      </header>

      {/* BODY: DESKTOP SIDEBAR (nur >= lg!) + HAUPTBEREICH MIT WISCHGESTE */}
      <div className="flex flex-1 min-h-0 relative">
        {desktopSidebarOpen && (
          <aside className="hidden lg:flex w-56 shrink-0 bg-[#E2E2E2] dark:bg-[#2C2C2C] border-r border-[#B4B4B4] dark:border-[#424242] flex-col justify-between p-2.5 overflow-y-auto">
            <div className="space-y-0.5">
              <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#8E8E8E]">
                {workspaceConfig.texts.sidebarHeader}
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

        {/* Visuelle Wisch-Vorschau-Pille waehrend des Seitwaerts-Wischens */}
        {swipePreview && (
          <div
            className={`md:hidden pointer-events-none fixed top-1/2 -translate-y-1/2 z-40 rounded-2xl bg-[#1473e6] text-white px-3.5 py-2.5 text-sm font-extrabold shadow-2xl flex items-center gap-1.5 ${
              swipePreview.direction === 'prev' ? 'left-3' : 'right-3'
            }`}
          >
            {swipePreview.direction === 'prev' && <ChevronLeft className="h-5 w-5" />}
            <span>{swipePreview.label}</span>
            {swipePreview.direction === 'next' && <ChevronRight className="h-5 w-5" />}
          </div>
        )}

        <main
          ref={mainRef}
          onTouchStart={handleMainTouchStart}
          onTouchMove={handleMainTouchMove}
          onTouchEnd={handleMainTouchEnd}
          className="flex-1 min-w-0 min-h-0 p-2 sm:p-4 overflow-y-auto flex flex-col gap-2.5 sm:gap-3"
        >
          {/* Kompaktes PWA-Banner (dauerhaft ausblendbar) */}
          {!pwa.isInstalled && !installBannerDismissed && (pwa.isMobile || pwa.canNativeInstall) && (
            <div className="rounded-xl bg-[#1473e6]/15 border border-[#1473e6]/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Smartphone className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA] shrink-0" />
                <span className="font-bold truncate">Als App installieren</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void pwa.triggerInstall()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] text-white px-2.5 py-1 font-extrabold text-xs shadow-sm"
                >
                  <Download className="h-3.5 w-3.5" /> Laden
                </button>
                <button
                  type="button"
                  onClick={dismissInstallBanner}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                  title="Nicht mehr anzeigen"
                  aria-label="Banner schliessen"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          <ParentApprovalBanner currentUser={user} />

          <div
            key={activeModule}
            className={`w-full flex-1 min-h-0 flex flex-col gap-3 ${
              swipeDirAnim === 'right'
                ? 'hr-swipe-in-right'
                : swipeDirAnim === 'left'
                ? 'hr-swipe-in-left'
                : ''
            }`}
          >
            {(activeModule === 'pony' || activeModule === 'dashboard') && (
              <div className="w-full space-y-2.5 sm:space-y-3">
                {/* Startseiten-Tab-Umschalter: nur auf Desktop/Tablet (>= md) und wenn beide sichtbar sind */}
                {getMenuConfigForModule(workspaceConfig, 'pony').visible &&
                  getMenuConfigForModule(workspaceConfig, 'dashboard').visible && (
                    <div className="hidden md:flex flex-wrap items-center justify-between gap-2 border-b border-[#B8B8B8] dark:border-[#424242] pb-2">
                      <div className="inline-flex rounded-xl bg-[#C8C8C8] dark:bg-[#1E1E1E] p-1 border border-[#A8A8A8] dark:border-[#3E3E3E] shadow-sm">
                        <button
                          type="button"
                          onClick={() => navigateTo('pony')}
                          className={`inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                            (activeModule === 'pony' || homeTab === 'pony') && activeModule !== 'dashboard'
                              ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                              : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <IconPony className="h-4 w-4 shrink-0" />
                          <span>{getMenuConfigForModule(workspaceConfig, 'pony').mobileTitle}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo('dashboard')}
                          className={`inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                            activeModule === 'dashboard'
                              ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                              : 'text-[#333333] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <IconDashboard className="h-4 w-4 shrink-0" />
                          <span>{getMenuConfigForModule(workspaceConfig, 'dashboard').mobileTitle}</span>
                        </button>
                      </div>

                      <span className="text-[11px] text-[#555555] dark:text-[#9E9E9E]">
                        {workspaceConfig.texts.startPageSwitchHint}
                      </span>
                    </div>
                  )}

                {activeModule === 'dashboard' ? (
                  <DashboardView
                    user={user}
                    summary={summary}
                    workspaceConfig={workspaceConfig}
                    roleSettings={roleSettings}
                    onNavigate={navigateTo}
                    onRefresh={onRefresh}
                  />
                ) : (
                  <PonyPlanModule user={user} workspaceConfig={workspaceConfig} />
                )}
              </div>
            )}

            {activeModule === 'files' && (
              <FilesModule user={user} searchQuery={globalSearch} onQuotaRefresh={onRefresh} uploadButtonLabel={workspaceConfig.texts.filesUploadBtn} />
            )}
            {activeModule === 'team' && (
              <TeamDirectoryModule
                currentUser={user}
                searchQuery={globalSearch}
                onOpenChat={() => navigateTo('chat')}
              />
            )}
            {activeModule === 'calendar' && (
              <CalendarModule
                user={user}
                onOpenShiftEvent={(shiftEventId) => {
                  setPendingShiftEventId(shiftEventId);
                  navigateTo('shifts');
                }}
                onOpenTaskCard={(boardId, cardId) => {
                  setPendingTaskTarget({ boardId, cardId });
                  navigateTo('tasks');
                }}
              />
            )}
            {activeModule === 'shifts' && (
              <ShiftsModule
                user={user}
                initialEventId={pendingShiftEventId}
                onClearInitialEventId={() => setPendingShiftEventId(null)}
              />
            )}
            {activeModule === 'finance' && hasFinanceAccess && <FinanceModule user={user} roleSettings={roleSettings} />}
            {activeModule === 'mail' && <MailModule user={user} />}
            {activeModule === 'tasks' && (
              <TasksModule
                user={user}
                initialTaskTarget={pendingTaskTarget}
                onClearInitialTaskTarget={() => setPendingTaskTarget(null)}
              />
            )}
            {activeModule === 'chat' && canChat && (
              <ChatModule
                user={user}
                roleSettings={roleSettings}
                initialChannelId={pendingChatChannelId}
                onClearInitialChannelId={() => setPendingChatChannelId(null)}
              />
            )}
            {activeModule === 'profile' && (
              <ProfileModule user={user} lockTheme={effPerms.lockTheme} canUseAvatarEffects={hasAdminPanel || Boolean(user.permissions?.canUseAvatarEffects)} onUserChange={onUserChange} onRefresh={onRefresh} />
            )}
            {activeModule === 'admin' && hasAdminPanel && (
              <AdminModule currentUser={user} onRefresh={async () => { window.dispatchEvent(new Event('hr-roles-changed')); await onRefresh(); }} />
            )}
            {activeModule === 'manual' && <ManualModule user={user} onNavigate={navigateTo} />}
            {activeModule === 'horse-skills' && <HorseSkillBoardModule user={user} workspaceConfig={workspaceConfig} />}
          </div>
        </main>
      </div>

      {/* ====================================================================
          MOBILE UNTERE APP-NAVIGATIONSLEISTE (groessere, kontrastreiche Buttons)
         ==================================================================== */}
      <nav className="md:hidden shrink-0 bg-[#C8C8C8] dark:bg-[#1A1C20] border-t border-[#A8A8A8] dark:border-[#3A3E46] px-1.5 pt-1.5 pb-safe z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.18)]">
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  navigateTo(
                    item.id,
                    currentPrimaryIdx !== -1 && idx !== currentPrimaryIdx
                      ? idx > currentPrimaryIdx
                        ? 'right'
                        : 'left'
                      : undefined
                  )
                }
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition min-h-[54px] ${
                  active
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#1E1E1E] dark:text-[#DCE0E8] active:bg-black/10 dark:active:bg-white/10'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="text-xs font-extrabold leading-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition min-h-[54px] ${
              mobileMenuOpen || isInMoreMenu
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'text-[#1E1E1E] dark:text-[#DCE0E8] active:bg-black/10 dark:active:bg-white/10'
            }`}
          >
            <LayoutGrid className="h-5 w-5 shrink-0" />
            <span className="text-xs font-extrabold leading-tight">Mehr</span>
          </button>
        </div>
      </nav>

      {/* ====================================================================
          MOBILE "MEHR"-APP-STARTER SHEET (Grosse Kacheln + Sehhilfe-Schalter)
         ==================================================================== */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex flex-col justify-end">
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          <div className="rounded-t-3xl bg-[#EDEDED] dark:bg-[#24272D] border-t-2 border-[#B0B0B0] dark:border-[#444A54] shadow-2xl max-h-[84dvh] flex flex-col overflow-hidden pb-safe">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#CCCCCC] dark:border-[#3A3F48]">
              <div className="flex items-center gap-2.5">
                <HRBrandLogo className="h-7 w-7" />
                <div>
                  <div className="font-extrabold text-base">Alle Bereiche</div>
                  <div className="text-xs text-[#5A5A5A] dark:text-[#B0B7C3]">
                    Hallo {user.profile.displayName || user.username} • {getRoleLabel(user.role, roleSettings)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-black/10 dark:bg-white/10"
                aria-label="Menue schliessen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Schnellaktionen: Abwesend + Grosse Schrift */}
              <div className="grid grid-cols-1 gap-2">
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

                <button
                  type="button"
                  onClick={toggleLargeText}
                  className={`w-full rounded-2xl px-4 py-3 font-extrabold text-sm flex items-center justify-between border-2 transition ${
                    largeTextMode
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-white dark:bg-[#2E323A] border-[#C8C8C8] dark:border-[#424852]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-5 w-5" />
                    Grosse Schrift &amp; klarer Kontrast
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-black/15">
                    {largeTextMode ? 'EIN' : 'AUS'}
                  </span>
                </button>

                {!pwa.isInstalled && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void pwa.triggerInstall();
                    }}
                    className="w-full rounded-2xl bg-[#2E3238] dark:bg-[#1473e6]/20 border-2 border-[#1473e6] text-white dark:text-[#93C5FD] px-4 py-3 font-extrabold text-sm flex items-center justify-center gap-2"
                  >
                    <Download className="h-5 w-5" />
                    <span>Als App auf dem Handy installieren</span>
                  </button>
                )}
              </div>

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
                        className={`rounded-2xl p-3 border-2 flex flex-col items-center justify-center gap-2 text-center transition min-h-[90px] ${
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

      <PushPermissionModal
        userId={user._id}
        displayName={user.profile.displayName || user.username}
      />
    </div>
  );
}
