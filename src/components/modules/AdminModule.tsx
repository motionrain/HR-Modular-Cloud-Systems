'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Shield, UserPlus, Users, HardDrive, FolderOpen, Search, Edit3, Trash2,
  Lock, Unlock, RefreshCw, CheckCircle2, AlertCircle, Crown, Activity, Clock, Info, Globe, Save, Archive, Smartphone, Puzzle, Sparkles, Palette, Download, SlidersHorizontal, Heart,
} from 'lucide-react';
import { ActivityLogRecord, AvatarEffectSupporterSettings, GlobalFolderSettings, PublicUser, RoleManagerSettings, UserRole } from '@/types';
import {
  formatBytesClient, formatRelativeLastSeen, getInitials, getQuotaPercent, isUserOnline,
} from '@/lib/format';
import {
  getRoleBadgeStyle, getRoleLabel, getSystemRoleVisual, resolveEffectivePermissions,
} from '@/lib/roles';
import { UserEditorModal } from '@/components/admin/UserEditorModal';
import { BackupCenterPanel } from '@/components/admin/BackupCenterPanel';
import { LanPwaPanel } from '@/components/admin/LanPwaPanel';
import { PluginsModule } from '@/components/modules/PluginsModule';
import { GifSettingsPanel } from '@/components/admin/GifSettingsPanel';
import { RoleManagerPanel } from '@/components/admin/RoleManagerPanel';
import { SystemUpdatePanel } from '@/components/admin/SystemUpdatePanel';
import { WorkspaceMenuEditorPanel } from '@/components/admin/WorkspaceMenuEditorPanel';
import { FinanceOcrSettingsPanel } from '@/components/admin/FinanceOcrSettingsPanel';

export interface AdminModuleProps {
  currentUser: PublicUser;
  onRefresh: () => Promise<void>;
}

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  adminCount: number;
  totalUsedBytes: number;
  totalFiles: number;
  totalFolders: number;
}

interface PresenceItem {
  _id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  avatarUrl: string | null;
  status: string;
  statusMessage: string;
  lastSeenAt: string | null;
  lastLoginAt: string | null;
  isLoggedIn: boolean;
}

const ACTION_BADGE: Record<string, { label: string; cls: string }> = {
  login: { label: 'Login', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  logout: { label: 'Logout', cls: 'bg-[#DFDFDF] text-[#444444] dark:bg-[#3A3A3A] dark:text-[#CCCCCC]' },
  user_created: { label: 'Angelegt', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  user_updated: { label: 'Bearbeitet', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  user_locked: { label: 'Gesperrt', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  user_unlocked: { label: 'Entsperrt', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  user_deleted: { label: 'Geloescht', cls: 'bg-rose-200 text-rose-900 dark:bg-rose-950/80 dark:text-rose-200' },
  global_folder_updated: { label: 'Globaler Ordner', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  shift_created: { label: 'Schicht geplant', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  shift_updated: { label: 'Schicht geaendert', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  shift_deleted: { label: 'Schicht geloescht', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  backup_created: { label: 'Backup erstellt', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  backup_restored: { label: 'Restore ausgefuehrt', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  backup_deleted: { label: 'Backup geloescht', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  gif_settings_updated: { label: 'GIF-APIs geaendert', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300' },
  roles_updated: { label: 'Rollen geaendert', cls: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300' },
  finance_vault_upload: { label: 'Tresor-Beleg', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  finance_vault_export: { label: 'Tresor-Export', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  system_update_checked: { label: 'Update geprueft', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  system_update_installed: { label: 'Update installiert', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  system_update_failed: { label: 'Update Fehler', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  system_update_settings_updated: { label: 'Updater konfiguriert', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  workspace_branding_updated: { label: 'Menü & Texte', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  finance_ocr_settings_updated: { label: 'Beleg-OCR', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300' },
  chat_channel_cleared: { label: 'Kanal gesäubert', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  chat_user_muted: { label: 'Chat Stumm', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  chat_user_unmuted: { label: 'Chat Entstummt', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  chat_user_warned: { label: 'Verwarnung', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' },
};

export function AdminModule({ currentUser, onRefresh }: AdminModuleProps) {
  type AdminTabId = 'users' | 'workspace' | 'ocr' | 'roles' | 'logs' | 'backups' | 'updates' | 'lan' | 'gifs' | 'plugins';
  const [tab, setTab] = useState<AdminTabId>('users');
  const adminTabHydratedRef = React.useRef(false);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [presence, setPresence] = useState<PresenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [globalFolder, setGlobalFolder] = useState<GlobalFolderSettings | null>(null);
  const [globalItemCount, setGlobalItemCount] = useState<number>(0);
  const [globalNameInput, setGlobalNameInput] = useState<string>('Globaler Ordner');
  const [savingGlobal, setSavingGlobal] = useState<boolean>(false);
  const [roleSettings, setRoleSettings] = useState<RoleManagerSettings | null>(null);
  const [supporterCfg, setSupporterCfg] = useState<AvatarEffectSupporterSettings | null>(null);
  const [supporterOpen, setSupporterOpen] = useState<boolean>(false);
  const [savingSupporter, setSavingSupporter] = useState<boolean>(false);
  const [togglingFxUserId, setTogglingFxUserId] = useState<string | null>(null);

  const effPerms = resolveEffectivePermissions(currentUser, roleSettings);
  const isFullAdmin = effPerms.isDeveloperAdmin;
  const canSeeUsersTab = effPerms.allowedAdminTabs.includes('users');
  const canSeeLogsTab = effPerms.allowedAdminTabs.includes('logs');
  const canSeeGlobalFolderCard = effPerms.allowedAdminTabs.includes('global_folder');
  const canSeePluginsTab = effPerms.allowedAdminTabs.includes('plugins');
  const canCreateUsers = effPerms.capabilities.canCreateUsers;
  const canEditUsers = effPerms.capabilities.canEditUsers;
  const canLockUsers = effPerms.capabilities.canLockUsers;
  const canDeleteUsers = effPerms.capabilities.canDeleteUsers;

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, uRes, lRes, gRes, sRes] = await Promise.all([
        fetch('/api/admin/roles', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/logs', { cache: 'no-store' }),
        fetch('/api/admin/global-folder', { cache: 'no-store' }),
        fetch('/api/admin/supporter', { cache: 'no-store' }),
      ]);
      if (uRes.ok) {
        const uJson = await uRes.json();
        setUsers(uJson.users || []);
        setStats(uJson.stats || null);
      }

      if (lRes.ok) {
        const lJson = await lRes.json();
        setLogs(lJson.logs || []);
        setPresence(lJson.presence || []);
      }
      if (gRes.ok) {
        const gJson = await gRes.json();
        if (gJson.settings) {
          setGlobalFolder(gJson.settings);
          setGlobalNameInput(gJson.settings.folderName || 'Globaler Ordner');
          setGlobalItemCount(gJson.itemCount || 0);
        }
      }
      if (rRes.ok) {
        const rJson = await rRes.json();
        if (rJson.settings) {
          setRoleSettings(rJson.settings as RoleManagerSettings);
        }
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        if (sJson.settings) {
          setSupporterCfg(sJson.settings as AvatarEffectSupporterSettings);
        }
      }
    } catch {
      showToast('err', 'Verbindungsfehler zum Server.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Aktiven Admin-Tab beim Reload (F5) aus URL (?tab=...) oder sessionStorage wiederherstellen
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const validTabs: AdminTabId[] = [
      'users', 'workspace', 'ocr', 'roles', 'logs', 'backups', 'updates', 'lan', 'gifs', 'plugins',
    ];
    const urlTab = new URLSearchParams(window.location.search).get('tab') as AdminTabId | null;
    let savedTab: AdminTabId | null = null;
    try {
      savedTab = window.sessionStorage.getItem('hr_cloud_admin_tab_v1') as AdminTabId | null;
    } catch {
      savedTab = null;
    }
    const chosen =
      urlTab && validTabs.includes(urlTab)
        ? urlTab
        : savedTab && validTabs.includes(savedTab)
        ? savedTab
        : null;
    if (chosen) {
      setTab(chosen);
    }
    adminTabHydratedRef.current = true;
  }, []);

  // Aktiven Admin-Tab in URL (?module=admin&tab=...) & sessionStorage sichern
  useEffect(() => {
    if (!adminTabHydratedRef.current || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem('hr_cloud_admin_tab_v1', tab);
      const url = new URL(window.location.href);
      if (url.searchParams.get('module') === 'admin') {
        url.searchParams.set('tab', tab);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
      }
    } catch {
      // ignorieren
    }
  }, [tab]);

  useEffect(() => {
    if (!roleSettings && !isFullAdmin) return;
    const devOnlyTabs: AdminTabId[] = ['workspace', 'ocr', 'roles', 'backups', 'updates', 'lan', 'gifs'];
    if (!isFullAdmin && devOnlyTabs.includes(tab)) {
      if (canSeeUsersTab) setTab('users');
      else if (canSeeLogsTab) setTab('logs');
      else if (canSeePluginsTab) setTab('plugins');
      return;
    }
    if (tab === 'users' && !canSeeUsersTab) {
      if (canSeeLogsTab) setTab('logs');
      else if (canSeePluginsTab) setTab('plugins');
    } else if (tab === 'logs' && !canSeeLogsTab) {
      if (canSeeUsersTab) setTab('users');
      else if (canSeePluginsTab) setTab('plugins');
    } else if (tab === 'plugins' && !canSeePluginsTab) {
      if (canSeeUsersTab) setTab('users');
      else if (canSeeLogsTab) setTab('logs');
    }
  }, [tab, canSeeUsersTab, canSeeLogsTab, canSeePluginsTab, roleSettings, isFullAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpdateGlobalFolder = async (updates: { enabled?: boolean; folderName?: string }) => {
    setSavingGlobal(true);
    try {
      const res = await fetch('/api/admin/global-folder', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Globaler Ordner konnte nicht gespeichert werden.');
        return;
      }
      setGlobalFolder(json.settings);
      setGlobalNameInput(json.settings.folderName || 'Globaler Ordner');
      showToast(
        'ok',
        json.settings.enabled
          ? `Globaler Ordner „${json.settings.folderName}“ ist fuer alle Benutzer freigeschaltet.`
          : 'Globaler Ordner wurde deaktiviert.'
      );
      await loadAll();
    } catch {
      showToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleToggleUserAvatarFx = async (target: PublicUser) => {
    const nextVal = !Boolean(target.permissions?.canUseAvatarEffects);
    setTogglingFxUserId(target._id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canUseAvatarEffects: nextVal }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Effekt-Freischaltung fehlgeschlagen');
        return;
      }
      showToast(
        'ok',
        nextVal
          ? `✨ Style Studio für @${target.username} freigeschaltet (Benutzer wurde benachrichtigt)!`
          : `Style Studio VIP-Freischaltung für @${target.username} entfernt.`
      );
      await loadAll();
    } finally {
      setTogglingFxUserId(null);
    }
  };

  const handleSaveSupporter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supporterCfg) return;
    setSavingSupporter(true);
    try {
      const res = await fetch('/api/admin/supporter', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(supporterCfg),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'PayPal-Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setSupporterCfg(json.settings as AvatarEffectSupporterSettings);
      showToast('ok', 'PayPal-Unterstützer & Style-Studio Einstellungen gespeichert!');
    } finally {
      setSavingSupporter(false);
    }
  };

  const handleToggleActive = async (target: PublicUser) => {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(target._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !target.active }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Statuswechsel fehlgeschlagen');
      return;
    }
    showToast(
      'ok',
      target.active
        ? `Benutzer @${target.username} wurde gesperrt.`
        : `Benutzer @${target.username} wurde wieder entsperrt.`
    );
    await loadAll();
  };

  const handleDeleteUser = async (target: PublicUser) => {
    const ok = window.confirm(
      `Benutzer „@${target.username}“ sowie alle zugehoerigen Dateien und Freigaben endgueltig loeschen?`
    );
    if (!ok) return;

    const res = await fetch(`/api/admin/users/${encodeURIComponent(target._id)}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Loeschen fehlgeschlagen');
      return;
    }
    showToast('ok', `Benutzer @${target.username} wurde entfernt.`);
    await Promise.all([loadAll(), onRefresh()]);
  };

  const filteredUsers = users.filter((u) => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      (u.profile.displayName || '').toLowerCase().includes(q) ||
      (u.profile.email || '').toLowerCase().includes(q) ||
      getRoleLabel(u.role).toLowerCase().includes(q)
    );
  });

  const onlineNowCount = users.filter((u) =>
    isUserOnline(u.lastSeenAt, u.profile.status, u.isLoggedIn)
  ).length;

  return (
    <div className="w-full space-y-5">
      {/* Kopfzeile — Kompakt auf dem Smartphone, ausfuehrlich am Desktop */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-2">
            <Shield className="h-5 w-5 sm:h-6 sm:w-6 text-[#1473e6] shrink-0" />
            <span className="truncate">
              {isFullAdmin
                ? 'Admin-Center'
                : `Admin-Panel (${getRoleLabel(currentUser.role)})`}
            </span>
          </h1>
          <p className="hidden sm:block text-xs sm:text-sm text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
            {isFullAdmin
              ? 'Benutzer, Rollen, Quotas, Backups, Updates & Aktivitätsprotokoll verwalten.'
              : 'Eingeschränkter Zugriff: Benutzer sperren/entsperren sowie Online- & Aktivitäts-Log prüfen.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateUsers && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white font-bold px-4 py-2 text-xs sm:text-sm shadow-sm transition"
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              <span>Neuer Benutzer</span>
            </button>
          )}
          {isFullAdmin && (
            <button
              type="button"
              onClick={() => setTab('backups')}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-600/15 hover:bg-emerald-600 hover:text-white text-emerald-800 dark:text-emerald-300 text-xs font-bold px-3 py-2 transition"
            >
              <Archive className="h-4 w-4 shrink-0" />
              <span>Backups</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="min-h-[42px] w-[42px] inline-flex items-center justify-center rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#EDEDED] dark:bg-[#2F333B] hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D] text-[#4A4A4A] dark:text-[#CCCCCC]"
            title="Aktualisieren"
            aria-label="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Hinweis-Banner fuer Manager / Verwaltung */}
      {!isFullAdmin && (
        <div className="flex items-start gap-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 px-4 py-3 text-xs text-sky-900 dark:text-sky-200">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-500" />
          <span>
            Du bist als <strong>{getRoleLabel(currentUser.role, roleSettings)}</strong> angemeldet. Du siehst genau die Funktionen, die in der Rollen-Matrix freigeschaltet sind — System-Technik (Updates, Backups, Design, Rollen-Matrix) und Entwickler-Konten bleiben geschützt.
          </span>
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* System-Karten */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <AdminStatCard
          icon={Users}
          label="Benutzerkonten"
          value={`${stats?.totalUsers ?? users.length}`}
          sub={`${onlineNowCount} aktuell online • ${stats?.activeUsers ?? 0} freigegeben`}
        />
        <AdminStatCard
          icon={Crown}
          label="Administratoren"
          value={`${stats?.adminCount ?? 1}`}
          sub="Mit Vollzugriff"
        />
        <AdminStatCard
          icon={HardDrive}
          label="Gesamt-Speicher belegt"
          value={formatBytesClient(stats?.totalUsedBytes ?? 0)}
          sub="Ueber alle Benutzer"
        />
        <AdminStatCard
          icon={FolderOpen}
          label="Objekte in der Cloud"
          value={`${stats?.totalFiles ?? 0} Dateien`}
          sub={`${stats?.totalFolders ?? 0} Ordner`}
        />
      </div>

      {/* Globaler Ordner Steuerung (ueber Matrix ein-/ausblendbar) */}
      {globalFolder && canSeeGlobalFolderCard && (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${globalFolder.enabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[#D8D8D8] dark:bg-[#262626] text-[#666666]'}`}>
              <Globe className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
                  Globaler Team-Ordner: {globalFolder.folderName}
                </h2>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${globalFolder.enabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-[#DFDFDF] text-[#555555] dark:bg-[#3A3A3A] dark:text-[#AAAAAA]'}`}>
                  {globalFolder.enabled ? `Freigeschaltet (${globalItemCount} Objekte)` : 'Deaktiviert'}
                </span>
              </div>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
                Alle Benutzer koennen einsehen &amp; herunterladen. Hochladen &amp; Dokumente erstellen: <strong>Admin, Manager, Verwaltung</strong> sowie gezielt freigeschaltete Benutzer (Recht „Globaler Ordner“).
              </p>
            </div>
          </div>

          {isFullAdmin && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
              <input
                type="text"
                value={globalNameInput}
                onChange={(e) => setGlobalNameInput(e.target.value)}
                placeholder="Ordnername..."
                className="rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-xs w-full sm:w-44 outline-none focus:border-[#1473e6] min-h-[40px]"
              />
              {globalNameInput.trim() && globalNameInput.trim() !== globalFolder.folderName && (
                <button
                  type="button"
                  disabled={savingGlobal}
                  onClick={() => void handleUpdateGlobalFolder({ folderName: globalNameInput.trim() })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" /> Name speichern
                </button>
              )}
              <button
                type="button"
                disabled={savingGlobal}
                onClick={() => void handleUpdateGlobalFolder({ enabled: !globalFolder.enabled, folderName: globalNameInput.trim() || 'Globaler Ordner' })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-sm transition ${
                  globalFolder.enabled
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {savingGlobal
                  ? 'Speichert...'
                  : globalFolder.enabled
                  ? 'Deaktivieren'
                  : 'Globalen Ordner freischalten'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab-Umschalter: Benutzerkonten vs Online- & Aktivitaets-Log */}
      <div data-no-page-swipe="true" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap border-b border-[#BDBDBD] dark:border-[#464646] pb-2.5">
        {canSeeUsersTab && (
        <button
          onClick={() => setTab('users')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
            tab === 'users'
              ? 'bg-[#2E3238] text-white dark:bg-[#1473e6]'
              : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
          }`}
        >
          <Users className="h-4 w-4" />
          Benutzerkonten ({users.length})
        </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'roles'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Palette className="h-4 w-4" />
            Rollenmanager ({(roleSettings?.customRoles || []).length})
          </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('workspace')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'workspace'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Menü &amp; Texte
          </button>
        )}
        {canSeeLogsTab && (
        <button
          onClick={() => setTab('logs')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
            tab === 'logs'
              ? 'bg-[#2E3238] text-white dark:bg-[#1473e6]'
              : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
          }`}
        >
          <Activity className="h-4 w-4" />
          Online- &amp; Aktivitaets-Log ({logs.length})
        </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('backups')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'backups'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Archive className="h-4 w-4" />
            Backup &amp; Restore
          </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('updates')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'updates'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Download className="h-4 w-4" />
            System-Updates
          </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('lan')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'lan'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            Handy &amp; LAN-Freigabe
          </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('gifs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'gifs'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            GIF-APIs
          </button>
        )}
        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setTab('ocr')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
              tab === 'ocr'
                ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Beleg-OCR
          </button>
        )}
        {canSeePluginsTab && (
        <button
          type="button"
          onClick={() => setTab('plugins')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
            tab === 'plugins'
              ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
              : 'bg-[#E2E2E2] dark:bg-[#2C2C2C] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A]'
          }`}
        >
          <Puzzle className="h-4 w-4" />
          Plugins
        </button>
        )}
      </div>

      {tab === 'workspace' && isFullAdmin ? (
        <WorkspaceMenuEditorPanel onToast={showToast} />
      ) : tab === 'ocr' && isFullAdmin ? (
        <FinanceOcrSettingsPanel onToast={showToast} />
      ) : tab === 'roles' && isFullAdmin ? (
        <RoleManagerPanel
          users={users}
          roleSettings={roleSettings}
          onChanged={async () => {
            await Promise.all([loadAll(), onRefresh()]);
          }}
          onToast={showToast}
        />
      ) : tab === 'gifs' && isFullAdmin ? (
        <GifSettingsPanel onToast={showToast} />
      ) : tab === 'plugins' && canSeePluginsTab ? (
        <PluginsModule user={currentUser} />
      ) : tab === 'lan' && isFullAdmin ? (
        <LanPwaPanel onToast={showToast} />
      ) : tab === 'backups' && isFullAdmin ? (
        <BackupCenterPanel
          onToast={showToast}
          onRestored={async () => {
            await Promise.all([loadAll(), onRefresh()]);
          }}
        />
      ) : tab === 'updates' && isFullAdmin ? (
        <SystemUpdatePanel onToast={showToast} />
      ) : tab === 'users' && canSeeUsersTab ? (
        <div className="space-y-4">
          {/* PAYPAL-UNTERSTÜTZER & STYLE-STUDIO FREISCHALTUNG (NUR ENTWICKLER-ADMIN) */}
          {isFullAdmin && supporterCfg && (
            <div className="rounded-2xl bg-gradient-to-r from-[#232732] via-[#262535] to-[#1E2430] text-white border border-pink-500/40 shadow-sm overflow-hidden">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-pink-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow">
                    <Heart className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-extrabold">
                        Style Studio VIP &amp; PayPal-Spenden-Freischaltung
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                          supporterCfg.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                            : 'bg-white/10 text-white/70 border-white/15'
                        }`}
                      >
                        {supporterCfg.enabled ? 'PayPal-Box AKTIV' : 'Nur manuelle Freischaltung'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#B4BECE] truncate">
                      Schalte beliebige Benutzer unten per 1-Klick-Button „✨ VIP“ frei oder aktiviere deinen PayPal.me-Spendenlink.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSupporterOpen((v) => !v)}
                  className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-1.5 text-xs font-bold shrink-0 transition"
                >
                  {supporterOpen ? 'Ausblenden' : 'PayPal-Link einrichten'}
                </button>
              </div>

              {supporterOpen && (
                <form
                  onSubmit={handleSaveSupporter}
                  className="px-4 pb-4 pt-3 border-t border-white/15 space-y-3 text-xs"
                >
                  <label className="inline-flex items-center gap-2 font-bold text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supporterCfg.enabled}
                      onChange={(e) =>
                        setSupporterCfg({ ...supporterCfg, enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <span>
                      Tab „Style Studio &amp; Effekte“ inkl. PayPal-Spendenbox für normale Benutzer sichtbar machen
                    </span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                        Dein PayPal.me oder PayPal-Spendenlink (https://...)
                      </label>
                      <input
                        type="url"
                        value={supporterCfg.paypalUrl}
                        onChange={(e) =>
                          setSupporterCfg({ ...supporterCfg, paypalUrl: e.target.value })
                        }
                        placeholder="https://paypal.me/deinname"
                        className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/40 outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                        Spenden-Richtwert (optional)
                      </label>
                      <input
                        type="text"
                        value={supporterCfg.suggestedAmount}
                        onChange={(e) =>
                          setSupporterCfg({ ...supporterCfg, suggestedAmount: e.target.value })
                        }
                        placeholder="z. B. 5 €"
                        className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/40 outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                      Überschrift der Unterstützer-Box
                    </label>
                    <input
                      type="text"
                      value={supporterCfg.headline}
                      onChange={(e) =>
                        setSupporterCfg({ ...supporterCfg, headline: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                      Hinweistext für Mitglieder
                    </label>
                    <textarea
                      rows={2}
                      value={supporterCfg.description}
                      onChange={(e) =>
                        setSupporterCfg({ ...supporterCfg, description: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="submit"
                      disabled={savingSupporter}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 text-xs font-extrabold shadow-sm transition"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingSupporter ? 'Speichert...' : 'PayPal-Einstellungen speichern'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#D0D0D0] dark:border-[#444444] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-[#666666] dark:text-[#969696] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Benutzer filtern (Name, @handle, Rolle)..."
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>
            <span className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              {filteredUsers.length} von {users.length} Konten angezeigt
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-[#5A5A5A] dark:text-[#A3A3A3]">Lade Benutzerkonten...</div>
          ) : (
            <>
              {/* MOBILE TOUCH-KARTEN FUER BENUTZERKONTEN (< md) */}
              <div className="md:hidden divide-y divide-[#D0D0D0] dark:divide-[#42464E]">
                {filteredUsers.map((u) => {
                  const pct = getQuotaPercent(u.usedBytes, u.quotaBytes);
                  const isSelf = u._id === currentUser._id;
                  const online = isUserOnline(u.lastSeenAt, u.profile.status, u.isLoggedIn);
                  const sysVisual = getSystemRoleVisual(u.role, roleSettings);
                  const userCustomRoles = (roleSettings?.customRoles || []).filter((cr) =>
                    (u.customRoleIds || []).includes(cr.id)
                  );
                  const canTargetThis = effPerms.canTargetUser(u.role, u._id);
                  const canEditThis = isFullAdmin || (canEditUsers && canTargetThis);
                  const canLockThis = (isFullAdmin || canLockUsers) && canTargetThis;
                  const canDeleteThis = !isSelf && (isFullAdmin || (canDeleteUsers && canTargetThis));

                  return (
                    <div key={u._id} className="p-3.5 space-y-2.5 bg-[#F4F4F4] dark:bg-[#2B2E35]">
                      {/* Kopf: Avatar + Name + Online/Gesperrt */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            {u.profile.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={u.profile.avatarUrl}
                                alt={u.username}
                                className="h-11 w-11 rounded-full object-cover border border-[#B0B0B0] dark:border-[#505050]"
                              />
                            ) : (
                              <div className="h-11 w-11 rounded-full bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD] text-xs font-extrabold flex items-center justify-center">
                                {getInitials(u.profile.displayName || u.username)}
                              </div>
                            )}
                            <span
                              className={`h-3 w-3 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ring-[#F4F4F4] dark:ring-[#2B2E35] ${
                                online ? 'bg-emerald-500' : 'bg-neutral-500'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-[#181818] dark:text-[#F5F5F5] flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{u.profile.displayName || u.username}</span>
                              {isSelf && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-bold">
                                  Du
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#5A5A5A] dark:text-[#A3A8B2] truncate">
                              @{u.username}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {!u.active ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35">
                              <Lock className="h-3 w-3" /> Gesperrt
                            </span>
                          ) : online ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                              Online
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#666] dark:text-[#9FA5B0]">
                              {u.lastSeenAt ? formatRelativeLastSeen(u.lastSeenAt) : 'Nie online'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Rollen & Kind/Eltern Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          style={sysVisual.style}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border shadow-sm"
                        >
                          {u.role === 'admin' && <Crown className="h-3 w-3" />}
                          {sysVisual.label}
                        </span>
                        {userCustomRoles.map((cr) => (
                          <span
                            key={`mob_${u._id}_${cr.id}`}
                            style={getRoleBadgeStyle(cr.colorHex)}
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border shadow-sm"
                          >
                            {cr.name}
                          </span>
                        ))}
                        {(Boolean(u.isChild) || (u.parentUserIds || []).length > 0) && (
                          <span className="inline-flex items-center text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                            {(u.parentUserIds || []).length > 0
                              ? `Kind • Eltern: ${(u.parentUserIds || [])
                                  .map((pid) => users.find((x) => x._id === pid)?.profile.displayName || 'Elternteil')
                                  .join(', ')}`
                              : 'Kind-Konto'}
                          </span>
                        )}
                      </div>

                      {/* Speicher-Balken */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[#555] dark:text-[#B0B6BF]">
                          <span>
                            Speicher: <strong>{formatBytesClient(u.usedBytes)}</strong> / {formatBytesClient(u.quotaBytes)}
                          </span>
                          <span className="font-bold">{u.quotaBytes < 0 ? '∞' : `${pct}%`}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#D0D0D0] dark:bg-[#404550] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              u.quotaBytes < 0 ? 'bg-emerald-500' : pct > 90 ? 'bg-rose-500' : 'bg-[#1473e6]'
                            }`}
                            style={{ width: u.quotaBytes < 0 ? '15%' : `${Math.max(pct, 3)}%` }}
                          />
                        </div>
                      </div>

                      {/* Große Touch-Aktionen */}
                      <div className="flex items-center gap-1.5 pt-1">
                        {canEditThis && u.role !== 'admin' && (
                          <button
                            type="button"
                            disabled={togglingFxUserId === u._id}
                            onClick={() => void handleToggleUserAvatarFx(u)}
                            className={`min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-bold px-2.5 py-2 transition ${
                              u.permissions?.canUseAvatarEffects
                                ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                                : 'border-[#B8B8B8] dark:border-[#4E535E] bg-white dark:bg-[#22252B] text-[#333] dark:text-[#DDD]'
                            }`}
                            title="Style Studio VIP-Effekte umschalten"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{u.permissions?.canUseAvatarEffects ? 'VIP ✓' : 'VIP'}</span>
                          </button>
                        )}
                        {canEditThis && (
                          <button
                            type="button"
                            onClick={() => setEditingUser(u)}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-bold px-3 py-2 shadow-sm"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Bearbeiten</span>
                          </button>
                        )}
                        {canLockThis && (
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(u)}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B8B8B8] dark:border-[#4E535E] bg-white dark:bg-[#22252B] text-xs font-bold px-3 py-2"
                          >
                            {u.active ? (
                              <>
                                <Lock className="h-3.5 w-3.5 text-amber-500" />
                                <span>Sperren</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5 text-emerald-500" />
                                <span>Entsperren</span>
                              </>
                            )}
                          </button>
                        )}
                        {canDeleteThis && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u)}
                            className="min-h-[40px] w-[42px] inline-flex items-center justify-center rounded-xl bg-rose-500/12 border border-rose-500/40 text-rose-600 dark:text-rose-400 shrink-0"
                            title="Benutzer löschen"
                            aria-label="Benutzer löschen"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TABELLE (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D0D0D0] dark:border-[#444444] text-[11px] font-semibold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                    <th className="py-3 px-4">Benutzer</th>
                    <th className="py-3 px-4">Rolle</th>
                    <th className="py-3 px-4">Online / Zuletzt gesehen</th>
                    <th className="py-3 px-4">Konto</th>
                    <th className="py-3 px-4">Speicher-Quota</th>
                    <th className="py-3 px-4 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#424242] text-sm">
                  {filteredUsers.map((u) => {
                    const pct = getQuotaPercent(u.usedBytes, u.quotaBytes);
                    const isSelf = u._id === currentUser._id;
                    const online = isUserOnline(u.lastSeenAt, u.profile.status, u.isLoggedIn);
                    const sysVisual = getSystemRoleVisual(u.role, roleSettings);
                    const userCustomRoles = (roleSettings?.customRoles || []).filter((cr) =>
                      (u.customRoleIds || []).includes(cr.id)
                    );
                    const canTargetThis = effPerms.canTargetUser(u.role, u._id);
                  const canEditThis = isFullAdmin || (canEditUsers && canTargetThis);
                  const canLockThis = (isFullAdmin || canLockUsers) && canTargetThis;
                  const canDeleteThis = !isSelf && (isFullAdmin || (canDeleteUsers && canTargetThis));

                    return (
                      <tr key={u._id} className="hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {u.profile.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={u.profile.avatarUrl}
                                alt={u.username}
                                className="h-9 w-9 rounded-full object-cover border border-[#B0B0B0] dark:border-[#505050]"
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center">
                                {getInitials(u.profile.displayName || u.username)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-1.5">
                                <span className="truncate">{u.profile.displayName || u.username}</span>
                                {isSelf && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#DFDFDF] dark:bg-[#383838] text-[#5A5A5A] dark:text-[#A3A3A3]">
                                    Du
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] truncate">
                                @{u.username}
                                {u.profile.email ? ` • ${u.profile.email}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              style={sysVisual.style}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border shadow-sm"
                            >
                              {u.role === 'admin' && <Crown className="h-3 w-3" />}
                              {sysVisual.label}
                            </span>
                            {userCustomRoles.map((cr) => (
                              <span
                                key={`${u._id}_${cr.id}`}
                                style={getRoleBadgeStyle(cr.colorHex)}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border shadow-sm"
                              >
                                {cr.name}
                              </span>
                            ))}
                          </div>
                          {(Boolean(u.isChild) || (u.parentUserIds || []).length > 0) && (
                            <span className="ml-1.5 inline-flex items-center text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                              {(u.parentUserIds || []).length > 0
                                ? `Kind • Eltern: ${(u.parentUserIds || [])
                                    .map((pid) => users.find((x) => x._id === pid)?.profile.displayName || 'Elternteil')
                                    .join(', ')}`
                                : 'Kind-Konto • Kein Elternteil'}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {online ? (
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                              Online
                            </div>
                          ) : (
                            <div>
                              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] dark:text-[#A0A0A0]">
                                <span className="h-2 w-2 rounded-full bg-neutral-500" />
                                Offline
                              </div>
                              <div
                                className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5"
                                title={u.lastSeenAt ? new Date(u.lastSeenAt).toLocaleString('de-DE') : ''}
                              >
                                {u.lastSeenAt ? `Zuletzt ${formatRelativeLastSeen(u.lastSeenAt)}` : 'Noch nie angemeldet'}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {u.active ? (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              Freigegeben
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              <Lock className="h-3 w-3" /> Gesperrt
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 min-w-[180px]">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-medium text-[#2E2E2E] dark:text-[#E0E0E0]">
                              {formatBytesClient(u.usedBytes)} / {formatBytesClient(u.quotaBytes)}
                            </span>
                            <span className="text-[#666666] dark:text-[#969696]">
                              {u.quotaBytes < 0 ? '∞' : `${pct}%`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#C8C8C8] dark:bg-[#444444] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                u.quotaBytes < 0 ? 'bg-emerald-500' : pct > 90 ? 'bg-rose-500' : 'bg-brand-600'
                              }`}
                              style={{ width: u.quotaBytes < 0 ? '15%' : `${Math.max(pct, 3)}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1">
                            {canEditThis && u.role !== 'admin' && (
                              <button
                                type="button"
                                disabled={togglingFxUserId === u._id}
                                onClick={() => void handleToggleUserAvatarFx(u)}
                                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                  u.permissions?.canUseAvatarEffects
                                    ? 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/40 hover:bg-pink-500/25'
                                    : 'bg-transparent text-[#555] dark:text-[#AAA] border-transparent hover:bg-black/8 dark:hover:bg-white/10'
                                }`}
                                title={
                                  u.permissions?.canUseAvatarEffects
                                    ? 'Style Studio VIP-Effekte für diesen Benutzer sind AKTIV (klicken zum Deaktivieren)'
                                    : 'Style Studio VIP-Effekte (Pferde, Einhorn, Banner) für diesen Benutzer mit 1 Klick freischalten'
                                }
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span className="hidden lg:inline">
                                  {u.permissions?.canUseAvatarEffects ? 'VIP AN' : 'VIP'}
                                </span>
                              </button>
                            )}
                            {canEditThis && (
                              <button
                                onClick={() => setEditingUser(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/30"
                                title="Bearbeiten (Name, Passwort, Rolle, Quota, Rechte)"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Bearbeiten</span>
                              </button>
                            )}

                            {canLockThis && (
                              <button
                                onClick={() => void handleToggleActive(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#4A4A4A] dark:text-[#CCCCCC] hover:bg-[#D2D2D2] dark:hover:bg-[#464646]"
                                title={u.active ? 'Benutzer sperren' : 'Benutzer entsperren'}
                              >
                                {u.active ? (
                                  <>
                                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                                    <span className="hidden md:inline">Sperren</span>
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="h-3.5 w-3.5 text-emerald-500" />
                                    <span className="hidden md:inline">Entsperren</span>
                                  </>
                                )}
                              </button>
                            )}

                            {canDeleteThis && (
                              <button
                                onClick={() => void handleDeleteUser(u)}
                                className="p-1.5 rounded-lg text-[#5A5A5A] dark:text-[#A3A3A3] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                                title="Benutzer loeschen"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
        </div>
      ) : (
        /* ONLINE- & AKTIVITAETS-LOG */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Links: Wer war zuletzt Online? */}
          <div className="xl:col-span-5 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#1473e6]" />
              Zuletzt Online (alle Benutzer)
            </h2>
            <div className="divide-y divide-[#D4D4D4] dark:divide-[#424242]">
              {presence.map((p) => {
                const online = isUserOnline(p.lastSeenAt, p.status, p.isLoggedIn);
                const sysVisual = getSystemRoleVisual(p.role, roleSettings);
                return (
                  <div key={p._id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          online ? 'bg-emerald-500 animate-pulse' : 'bg-neutral-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1.5">
                          <span>{p.displayName}</span>
                          <span
                            style={sysVisual.style}
                            className="text-[10px] font-extrabold px-2 py-0.5 rounded-full border"
                          >
                            {sysVisual.label}
                          </span>
                          {!p.active && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              Gesperrt
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#666666] dark:text-[#969696]">@{p.username}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-xs font-semibold ${online ? 'text-emerald-500' : 'text-[#5A5A5A] dark:text-[#CCCCCC]'}`}>
                        {online ? 'Jetzt online' : formatRelativeLastSeen(p.lastSeenAt)}
                      </div>
                      {p.lastSeenAt && (
                        <div className="text-[10px] text-[#666666] dark:text-[#969696]">
                          {new Date(p.lastSeenAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rechts: Chronologisches Protokoll */}
          <div className="xl:col-span-7 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#1473e6]" />
              Aktivitaets- &amp; Sicherheits-Log (neueste zuerst)
            </h2>
            {logs.length === 0 ? (
              <p className="text-xs text-[#666666] dark:text-[#969696] py-6 text-center">
                Noch keine Eintraege protokolliert. Ab dem naechsten Login oder einer Sperrung erscheinen alle Ereignisse hier.
              </p>
            ) : (
              <div className="divide-y divide-[#D4D4D4] dark:divide-[#424242] max-h-[560px] overflow-y-auto pr-1">
                {logs.map((entry) => {
                  const badge = ACTION_BADGE[entry.action] || {
                    label: entry.action,
                    cls: 'bg-[#DFDFDF] text-[#333333]',
                  };
                  return (
                    <div key={entry._id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0]">
                            {entry.actorDisplayName} (@{entry.actorUsername})
                          </span>
                          <span className="text-[10px] text-[#666666] dark:text-[#969696]">
                            [{getRoleLabel(entry.actorRole, roleSettings)}]
                          </span>
                        </div>
                        <p className="text-[#4A4A4A] dark:text-[#CCCCCC]">{entry.details}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-medium text-[#4A4A4A] dark:text-[#CCCCCC]">
                          {formatRelativeLastSeen(entry.createdAt)}
                        </div>
                        <div className="text-[10px] text-[#666666] dark:text-[#969696]">
                          {new Date(entry.createdAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {canCreateUsers && createOpen && (
        <UserEditorModal
          mode="create"
          allUsers={users}
          roleSettings={roleSettings}
          currentUser={currentUser}
          onClose={() => setCreateOpen(false)}
          onSaved={async () => {
            showToast('ok', 'Neues Benutzerkonto erfolgreich angelegt.');
            await Promise.all([loadAll(), onRefresh()]);
          }}
        />
      )}

      {(isFullAdmin || canEditUsers) && editingUser && (
        <UserEditorModal
          mode="edit"
          initialUser={editingUser}
          allUsers={users}
          roleSettings={roleSettings}
          currentUser={currentUser}
          onClose={() => setEditingUser(null)}
          onSaved={async () => {
            showToast('ok', `Benutzer @${editingUser.username} wurde aktualisiert.`);
            await Promise.all([loadAll(), onRefresh()]);
          }}
        />
      )}
    </div>
  );
}

function AdminStatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3 sm:p-4 shadow-sm">
      <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
        <span className="truncate font-semibold">{label}</span>
        <Icon className="h-4 w-4 text-[#1473e6] shrink-0" />
      </div>
      <div className="text-base sm:text-xl font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2] truncate">{value}</div>
      <div className="text-[11px] sm:text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5 line-clamp-2">{sub}</div>
    </div>
  );
}
