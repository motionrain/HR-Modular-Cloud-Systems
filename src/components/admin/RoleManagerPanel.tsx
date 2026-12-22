'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Edit3,
  EyeOff,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AdminSectionId,
  CustomRoleDefinition,
  ModuleId,
  PublicUser,
  RoleCapabilities,
  RoleManagerSettings,
  SystemRolePolicy,
  SystemRoleStyleConfig,
  UserRole,
} from '@/types';
import {
  ALL_ROLES,
  CONFIGURABLE_ADMIN_TABS,
  CONFIGURABLE_HIDEABLE_MODULES,
  CUSTOM_ROLE_PRESETS,
  DEFAULT_SYSTEM_ROLE_POLICIES,
  DEFAULT_SYSTEM_ROLE_STYLES,
  DEVELOPER_ONLY_ADMIN_TABS,
  getNormalizedPolicyForRole,
  getRoleBadgeStyle,
  normalizeRoleHex,
  ROLE_CAPABILITY_GROUPS,
  ROLE_COLOR_PRESETS,
  ROLE_META,
} from '@/lib/roles';

const ROLE_AWARD_EMOJIS: Array<{ emoji: string; label: string }> = [
  { emoji: '🏆', label: 'Pokal' },
  { emoji: '🥇', label: 'Goldmedaille' },
  { emoji: '🥈', label: 'Silbermedaille' },
  { emoji: '🥉', label: 'Bronzemedaille' },
  { emoji: '🏅', label: 'Sportmedaille' },
  { emoji: '🎖️', label: 'Ehrenmedaille' },
  { emoji: '⭐', label: 'Stern' },
  { emoji: '👑', label: 'Krone' },
  { emoji: '🐴', label: 'Pony / Pferd' },
  { emoji: '🦄', label: 'Einhorn' },
  { emoji: '🛡️', label: 'Schutz / Mod' },
  { emoji: '💶', label: 'Kasse / Finanzen' },
  { emoji: '🔥', label: 'Feuer' },
  { emoji: '🍀', label: 'Kleeblatt' },
  { emoji: '🎉', label: 'Event' },
  { emoji: '✨', label: 'Funkeln' },
];

const NON_ADMIN_ROLES: UserRole[] = ['vorstand', 'vorstand2', 'manager', 'verwaltung', 'user'];

interface RoleManagerPanelProps {
  users: PublicUser[];
  roleSettings: RoleManagerSettings | null;
  onChanged: () => Promise<void>;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

function buildInitialPolicies(settings: RoleManagerSettings | null): Record<UserRole, SystemRolePolicy> {
  return {
    admin: getNormalizedPolicyForRole('admin', settings),
    vorstand: getNormalizedPolicyForRole('vorstand', settings),
    vorstand2: getNormalizedPolicyForRole('vorstand2', settings),
    manager: getNormalizedPolicyForRole('manager', settings),
    verwaltung: getNormalizedPolicyForRole('verwaltung', settings),
    user: getNormalizedPolicyForRole('user', settings),
  };
}

function countEnabledCaps(caps?: Partial<RoleCapabilities> | null): number {
  if (!caps) return 0;
  return Object.values(caps).filter((v) => v === true).length;
}

export function RoleManagerPanel({
  users,
  roleSettings,
  onChanged,
  onToast,
}: RoleManagerPanelProps) {
  const [subTab, setSubTab] = useState<'matrix' | 'custom' | 'styles'>('matrix');

  // 1. System-Rollennamen & Farben (alle 6 Hauptrollen)
  const [sysDraft, setSysDraft] = useState<Record<UserRole, SystemRoleStyleConfig>>({
    admin: { ...DEFAULT_SYSTEM_ROLE_STYLES.admin },
    vorstand: { ...DEFAULT_SYSTEM_ROLE_STYLES.vorstand },
    vorstand2: { ...DEFAULT_SYSTEM_ROLE_STYLES.vorstand2 },
    manager: { ...DEFAULT_SYSTEM_ROLE_STYLES.manager },
    verwaltung: { ...DEFAULT_SYSTEM_ROLE_STYLES.verwaltung },
    user: { ...DEFAULT_SYSTEM_ROLE_STYLES.user },
  });
  const [savingSystem, setSavingSystem] = useState(false);

  // 2. Rechte- & Sichtbarkeits-Matrix fuer die 5 Nicht-Entwickler-Hauptrollen
  const [policiesDraft, setPoliciesDraft] = useState<Record<UserRole, SystemRolePolicy>>(() =>
    buildInitialPolicies(roleSettings)
  );
  const [selectedMatrixRole, setSelectedMatrixRole] = useState<UserRole>('vorstand');
  const [savingPolicies, setSavingPolicies] = useState(false);

  // 3. Neue Zusatz-Rolle anlegen (mit vollem 23-Rechte-Baukasten)
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#7C3AED');
  const [newDesc, setNewDesc] = useState('');
  const [newShowInChat, setNewShowInChat] = useState(true);
  const [newCaps, setNewCaps] = useState<Partial<RoleCapabilities>>({});
  const [newMemberIds, setNewMemberIds] = useState<string[]>([]);
  const [creatingRole, setCreatingRole] = useState(false);

  // Bestehende Zusatz-Rolle bearbeiten
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#1473E6');
  const [editDesc, setEditDesc] = useState('');
  const [editShowInChat, setEditShowInChat] = useState(true);
  const [editCaps, setEditCaps] = useState<Partial<RoleCapabilities>>({});
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);

  // Mitglieder-Zuweisung direkt auf Rollenkarte
  const [openMembersRoleId, setOpenMembersRoleId] = useState<string | null>(null);
  const [memberDraftIds, setMemberDraftIds] = useState<string[]>([]);
  const [savingMembers, setSavingMembers] = useState(false);

  useEffect(() => {
    if (!roleSettings) return;
    setSysDraft({
      admin: { ...(roleSettings.systemRoles.admin || DEFAULT_SYSTEM_ROLE_STYLES.admin) },
      vorstand: { ...(roleSettings.systemRoles.vorstand || DEFAULT_SYSTEM_ROLE_STYLES.vorstand) },
      vorstand2: { ...(roleSettings.systemRoles.vorstand2 || DEFAULT_SYSTEM_ROLE_STYLES.vorstand2) },
      manager: { ...(roleSettings.systemRoles.manager || DEFAULT_SYSTEM_ROLE_STYLES.manager) },
      verwaltung: { ...(roleSettings.systemRoles.verwaltung || DEFAULT_SYSTEM_ROLE_STYLES.verwaltung) },
      user: { ...(roleSettings.systemRoles.user || DEFAULT_SYSTEM_ROLE_STYLES.user) },
    });
    setPoliciesDraft(buildInitialPolicies(roleSettings));
  }, [roleSettings]);

  const activePolicy = policiesDraft[selectedMatrixRole] || DEFAULT_SYSTEM_ROLE_POLICIES.user;

  const updatePolicyForRole = (
    role: UserRole,
    updater: (cur: SystemRolePolicy) => SystemRolePolicy
  ) => {
    if (role === 'admin') return;
    setPoliciesDraft((prev) => ({
      ...prev,
      [role]: updater(prev[role] || DEFAULT_SYSTEM_ROLE_POLICIES[role]),
    }));
  };

  const toggleMatrixCapability = (role: UserRole, key: keyof RoleCapabilities) => {
    updatePolicyForRole(role, (cur) => ({
      ...cur,
      capabilities: {
        ...cur.capabilities,
        [key]: !cur.capabilities[key],
      },
    }));
  };

  const toggleMatrixHiddenAdminTab = (role: UserRole, tabId: AdminSectionId) => {
    if (DEVELOPER_ONLY_ADMIN_TABS.includes(tabId)) return;
    updatePolicyForRole(role, (cur) => {
      const exists = cur.hiddenAdminTabs.includes(tabId);
      const next = exists
        ? cur.hiddenAdminTabs.filter((id) => id !== tabId)
        : [...cur.hiddenAdminTabs, tabId];
      return { ...cur, hiddenAdminTabs: next };
    });
  };

  const toggleMatrixHiddenModule = (role: UserRole, modId: ModuleId) => {
    updatePolicyForRole(role, (cur) => {
      const exists = cur.hiddenModules.includes(modId);
      const next = exists
        ? cur.hiddenModules.filter((id) => id !== modId)
        : [...cur.hiddenModules, modId];
      return { ...cur, hiddenModules: next };
    });
  };

  const handleSavePolicies = async () => {
    setSavingPolicies(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_role_policies',
          rolePolicies: policiesDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Rechte-Matrix konnte nicht gespeichert werden.');
        return;
      }
      onToast('ok', 'Rechte- & Sichtbarkeits-Matrix für alle Rollen gespeichert!');
      await onChanged();
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern der Matrix.');
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleResetPolicies = async () => {
    if (!window.confirm('Alle Rollen-Berechtigungen, Admin-Tab-Filter und Theme-Sperren auf sichere Standardwerte zurücksetzen?')) {
      return;
    }
    setSavingPolicies(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_role_policies' }),
      });
      if (res.ok) {
        onToast('ok', 'Rechte-Matrix auf sichere Standardwerte zurückgesetzt.');
        await onChanged();
      }
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleSaveSystemStyles = async () => {
    setSavingSystem(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_system_roles',
          systemRoles: sysDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Systemrollen konnten nicht gespeichert werden.');
        return;
      }
      onToast('ok', 'Namen und Farben der 6 Hauptrollen gespeichert.');
      await onChanged();
    } finally {
      setSavingSystem(false);
    }
  };

  const handleResetSystemStyles = async () => {
    setSavingSystem(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_system_roles' }),
      });
      if (res.ok) {
        onToast('ok', 'Farben & Namen der Hauptrollen zurückgesetzt.');
        await onChanged();
      }
    } finally {
      setSavingSystem(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      onToast('err', 'Bitte einen Namen für die Zusatzrolle eingeben.');
      return;
    }
    setCreatingRole(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_custom_role',
          name: newName.trim(),
          colorHex: normalizeRoleHex(newColor, '#7C3AED'),
          description: newDesc.trim(),
          showInChat: newShowInChat,
          canManageShifts: Boolean(newCaps.canManageShifts),
          canManagePonyPlan: Boolean(newCaps.canManagePonyPlan),
          capabilities: newCaps,
          memberIds: newMemberIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Zusatzrolle konnte nicht erstellt werden.');
        return;
      }
      setNewName('');
      setNewDesc('');
      setNewCaps({});
      setNewMemberIds([]);
      onToast('ok', `Zusatzrolle „${newName.trim()}“ angelegt.`);
      await onChanged();
    } finally {
      setCreatingRole(false);
    }
  };

  const startEditCustom = (cr: CustomRoleDefinition) => {
    setEditingRoleId(cr.id);
    setEditName(cr.name);
    setEditColor(cr.colorHex);
    setEditDesc(cr.description || '');
    setEditShowInChat(cr.showInChat !== false);
    const merged: Partial<RoleCapabilities> = { ...(cr.capabilities || {}) };
    if (cr.canManageShifts) merged.canManageShifts = true;
    if (cr.canManagePonyPlan) merged.canManagePonyPlan = true;
    setEditCaps(merged);
  };

  const handleSaveCustomEdit = async (id: string) => {
    if (!editName.trim()) return;
    setSavingRoleId(id);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_custom_role',
          id,
          name: editName.trim(),
          colorHex: normalizeRoleHex(editColor, '#1473E6'),
          description: editDesc.trim(),
          showInChat: editShowInChat,
          canManageShifts: Boolean(editCaps.canManageShifts),
          canManagePonyPlan: Boolean(editCaps.canManagePonyPlan),
          capabilities: editCaps,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Änderung konnte nicht gespeichert werden.');
        return;
      }
      setEditingRoleId(null);
      onToast('ok', `Zusatzrolle „${editName.trim()}“ aktualisiert.`);
      await onChanged();
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleDeleteCustom = async (cr: CustomRoleDefinition) => {
    if (!window.confirm(`Zusatzrolle „${cr.name}“ dauerhaft löschen?`)) return;
    const res = await fetch('/api/admin/roles', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_custom_role', id: cr.id }),
    });
    if (res.ok) {
      onToast('ok', `Zusatzrolle „${cr.name}“ entfernt.`);
      await onChanged();
    }
  };

  const handleSaveMembers = async (roleId: string) => {
    setSavingMembers(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_role_members',
          roleId,
          memberIds: memberDraftIds,
        }),
      });
      if (res.ok) {
        setOpenMembersRoleId(null);
        onToast('ok', 'Rollen-Mitglieder aktualisiert.');
        await onChanged();
      }
    } finally {
      setSavingMembers(false);
    }
  };

  const customRoles = roleSettings?.customRoles || [];

  return (
    <div className="space-y-4 text-xs">
      {/* Sub-Navigation innerhalb des Rollenmanagers */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E4E6EC] dark:bg-[#232730] border border-[#BDBDBD] dark:border-[#3F4552] p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('matrix')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              subTab === 'matrix'
                ? 'bg-[#1473e6] text-white shadow-sm'
                : 'bg-white dark:bg-[#2E333E] hover:bg-[#F4F6FA] dark:hover:bg-[#383E4B]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Rechte- &amp; Admin-Matrix (6 Hauptrollen)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('custom')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              subTab === 'custom'
                ? 'bg-[#1473e6] text-white shadow-sm'
                : 'bg-white dark:bg-[#2E333E] hover:bg-[#F4F6FA] dark:hover:bg-[#383E4B]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Eigene Zusatzrollen ({customRoles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('styles')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              subTab === 'styles'
                ? 'bg-[#1473e6] text-white shadow-sm'
                : 'bg-white dark:bg-[#2E333E] hover:bg-[#F4F6FA] dark:hover:bg-[#383E4B]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Namen &amp; Farben</span>
          </button>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 px-2">
          <Crown className="h-3.5 w-3.5" />
          <span>Entwickler-Admin ist immer unantastbar</span>
        </div>
      </div>

      {/* ====================================================================
          TAB 1: RECHTE- & SICHTBARKEITS-MATRIX FUER ALLE HAUPTROLLEN
         ==================================================================== */}
      {subTab === 'matrix' && (
        <div className="space-y-4">
          {/* Rollen-Auswahlleiste (1. Vorstand, 2. Vorstand, Manager, Verwaltung, Benutzer) */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#444A56] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#141414] dark:text-white flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-[#1473e6]" />
                  <span>Hauptrolle gezielt konfigurieren</span>
                </h3>
                <p className="text-[11px] text-[#555] dark:text-[#A3ACB8] mt-0.5">
                  Wähle eine der 5 Rollen, blende einzelne Admin-Tabs oder Module aus, fixiere das Theme und schalte exakte Einzelrechte frei.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingPolicies}
                  onClick={() => void handleResetPolicies()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#20242B] px-3 py-1.5 text-xs font-bold hover:border-amber-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Standard
                </button>
                <button
                  type="button"
                  disabled={savingPolicies}
                  onClick={() => void handleSavePolicies()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold px-4 py-1.5 text-xs shadow-sm transition"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingPolicies ? 'Speichert...' : 'Matrix speichern'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {NON_ADMIN_ROLES.map((r) => {
                const styleCfg = sysDraft[r] || DEFAULT_SYSTEM_ROLE_STYLES[r];
                const pol = policiesDraft[r] || DEFAULT_SYSTEM_ROLE_POLICIES[r];
                const active = selectedMatrixRole === r;
                const userCount = users.filter((u) => u.role === r).length;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedMatrixRole(r)}
                    className={`rounded-xl border-2 p-2.5 text-left transition ${
                      active
                        ? 'border-[#1473e6] bg-[#1473e6]/12 shadow-sm'
                        : 'border-[#C4C4C4] dark:border-[#404652] bg-white dark:bg-[#20242B] hover:border-[#1473e6]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        style={getRoleBadgeStyle(styleCfg.colorHex)}
                        className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full border truncate"
                      >
                        {styleCfg.label}
                      </span>
                      <span className="text-[10px] font-bold opacity-65">{userCount}</span>
                    </div>
                    <div className="mt-1.5 text-[10.5px] opacity-80 flex items-center justify-between">
                      <span>{countEnabledCaps(pol.capabilities)} Rechte</span>
                      {pol.lockTheme && (
                        <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                          <Lock className="h-2.5 w-2.5" /> Theme
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Matrix-Detailkarte fuer die ausgewaehlte Hauptrolle */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#444A56] p-4 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#CCCCCC] dark:border-[#3E4450]">
              <div className="flex items-center gap-2">
                <span
                  style={getRoleBadgeStyle(
                    (sysDraft[selectedMatrixRole] || DEFAULT_SYSTEM_ROLE_STYLES[selectedMatrixRole]).colorHex
                  )}
                  className="text-xs font-extrabold px-3 py-1 rounded-full border shadow-sm"
                >
                  {(sysDraft[selectedMatrixRole] || DEFAULT_SYSTEM_ROLE_STYLES[selectedMatrixRole]).label}
                </span>
                <span className="text-xs opacity-75">
                  {ROLE_META[selectedMatrixRole].shortDesc}
                </span>
              </div>
            </div>

            {/* A. Theme-Schutz & Technik-Tresor Hinweis */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <label className="rounded-xl bg-white dark:bg-[#20242B] border-2 border-amber-500/45 p-3.5 flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activePolicy.lockTheme}
                  onChange={() =>
                    updatePolicyForRole(selectedMatrixRole, (cur) => ({
                      ...cur,
                      lockTheme: !cur.lockTheme,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-amber-600 shrink-0"
                />
                <div>
                  <div className="font-extrabold text-xs flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                    <span>Design &amp; Theme fixieren (darf Theme nicht verändern)</span>
                  </div>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Blendet den Hell-/Dunkel-Schalter in der Kopfleiste &amp; im Menü aus und sperrt Theme- und Schriftart-Änderungen im Profil serverseitig. (Die Sehhilfe A+ bleibt nutzbar.)
                  </p>
                </div>
              </label>

              <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/40 p-3.5 flex items-start gap-2.5">
                <Crown className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                <div className="text-[11px]">
                  <div className="font-extrabold text-indigo-900 dark:text-indigo-200">
                    Entwickler-Technik-Tresor (immer gesperrt für diese Rolle)
                  </div>
                  <p className="opacity-85 mt-0.5">
                    <strong>Rollenmanager, Menü &amp; Texte, Backup &amp; Restore, System-Updates &amp; Auto-Deploy, Handy &amp; LAN, GIF-APIs und Beleg-OCR</strong> sind immer unsichtbar und per API blockiert.
                  </p>
                </div>
              </div>
            </div>

            {/* B. Gezieltes Ein-/Ausblenden einzelner Admin-Tabs/Sektionen */}
            <div className="space-y-2">
              <div className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#555] dark:text-[#9CA3AF] flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5 text-[#1473e6]" />
                <span>Admin-Bereich: Sichtbare Unterbereiche für diese Rolle (angehakt = sichtbar)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {CONFIGURABLE_ADMIN_TABS.map((t) => {
                  const isVisible = !activePolicy.hiddenAdminTabs.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`rounded-xl border p-2.5 flex items-start gap-2 cursor-pointer transition ${
                        isVisible
                          ? 'bg-emerald-500/10 border-emerald-500/45'
                          : 'bg-white/60 dark:bg-[#1C2026] border-[#C4C4C4] dark:border-[#3D424E] opacity-75'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={() => toggleMatrixHiddenAdminTab(selectedMatrixRole, t.id)}
                        className="mt-0.5 h-4 w-4 accent-emerald-600 shrink-0"
                      />
                      <div>
                        <div className="font-bold text-xs">{t.label}</div>
                        <div className="text-[10.5px] opacity-75">{t.desc}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* C. Sichtbare Hauptmodule (Navigation, Dashboard & Handy-Leiste) */}
            <div className="space-y-2">
              <div className="font-extrabold uppercase tracking-wider text-[10.5px] text-[#555] dark:text-[#9CA3AF] flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                <span>Sichtbare Hauptmodule für diese Rolle (abwählen = komplett ausblenden)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CONFIGURABLE_HIDEABLE_MODULES.map((m) => {
                  const isVisible = !activePolicy.hiddenModules.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMatrixHiddenModule(selectedMatrixRole, m.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        isVisible
                          ? 'bg-[#1473e6]/15 border-[#1473e6]/50 text-[#1473e6] dark:text-[#93C5FD]'
                          : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300 line-through opacity-80'
                      }`}
                    >
                      {isVisible ? <Check className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* D. 23 Einzelfunktionen in 4 thematischen Gruppen */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {ROLE_CAPABILITY_GROUPS.map((grp) => (
                <div
                  key={grp.id}
                  className="rounded-xl bg-white dark:bg-[#20242B] border border-[#C6C6C6] dark:border-[#3C424E] p-3.5 space-y-2"
                >
                  <div className="font-extrabold text-xs text-[#1473e6] dark:text-[#60A5FA] uppercase tracking-wide pb-1 border-b border-[#E2E2E2] dark:border-[#323844]">
                    {grp.title}
                  </div>
                  <div className="space-y-1.5">
                    {grp.items.map((item) => {
                      const checked = Boolean(activePolicy.capabilities[item.key]);
                      return (
                        <label
                          key={item.key}
                          className="flex items-start gap-2.5 p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMatrixCapability(selectedMatrixRole, item.key)}
                            className="mt-0.5 h-4 w-4 accent-[#1473e6] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-xs leading-tight">{item.label}</div>
                            <div className="text-[10.5px] opacity-70 leading-snug">{item.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={savingPolicies}
                onClick={() => void handleSavePolicies()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold px-5 py-2.5 text-xs shadow-md transition"
              >
                <Save className="h-4 w-4" />
                <span>{savingPolicies ? 'Speichert...' : 'Alle Matrix-Änderungen speichern'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: EIGENE ZUSATZROLLEN (MIT 23-RECHTE-BAUKASTEN)
         ==================================================================== */}
      {subTab === 'custom' && (
        <div className="space-y-4">
          {/* Neue Zusatzrolle anlegen */}
          <form
            onSubmit={handleCreateCustomRole}
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#444A56] p-4 space-y-4"
          >
            <div>
              <h3 className="text-sm font-extrabold text-[#141414] dark:text-white flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-[#1473e6]" />
                <span>Eigene Zusatzrolle mit Einzelrechten anlegen</span>
              </h3>
              <p className="text-[11px] opacity-75 mt-0.5">
                Zusatzrollen wirken additiv zur Hauptrolle — so kannst du z. B. einem normalen Benutzer gezielt nur „Chat-Moderator“ oder „Kassenwart“ geben.
              </p>
            </div>

            {/* Schnell-Vorlagen */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold opacity-70 mr-1">Vorlagen:</span>
              {CUSTOM_ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setNewName(preset.name);
                    setNewColor(preset.colorHex);
                    setNewDesc(preset.description);
                    setNewShowInChat(preset.showInChat);
                    setNewCaps({ ...(preset.capabilities || {}) });
                  }}
                  style={getRoleBadgeStyle(preset.colorHex)}
                  className="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full border shadow-sm hover:opacity-90 transition"
                >
                  + {preset.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">Rollenname (auch mit Emoji) *</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="z. B. 🛡️ Chat-Moderator oder 💶 Kassenwart"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#20242B] px-3 py-2 text-xs font-bold outline-none focus:border-[#1473e6]"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {ROLE_AWARD_EMOJIS.slice(0, 10).map((em) => (
                    <button
                      key={em.emoji}
                      type="button"
                      onClick={() => setNewName((prev) => `${em.emoji} ${prev.trim()}`.trim())}
                      title={em.label}
                      className="h-6 w-6 rounded bg-white dark:bg-[#20242B] border border-[#C6C6C6] dark:border-[#444A56] text-xs hover:scale-110 transition"
                    >
                      {em.emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Beschreibung</label>
                <input
                  type="text"
                  maxLength={200}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Kurzbeschreibung der Aufgaben..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#20242B] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
                <label className="inline-flex items-center gap-2 mt-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newShowInChat}
                    onChange={(e) => setNewShowInChat(e.target.checked)}
                    className="h-4 w-4 accent-[#1473e6]"
                  />
                  <span>Rollen-Badge im Team-Chat anzeigen</span>
                </label>
              </div>

              <div>
                <label className="block font-bold mb-1">Badge-Farbe</label>
                <div className="flex flex-wrap gap-1">
                  {ROLE_COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setNewColor(c.hex)}
                      title={c.name}
                      style={{ backgroundColor: c.hex }}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        newColor.toUpperCase() === c.hex.toUpperCase()
                          ? 'border-white ring-2 ring-[#1473e6] scale-110'
                          : 'border-black/20'
                      }`}
                    />
                  ))}
                </div>
                {newName.trim() && (
                  <div className="mt-2">
                    <span
                      style={getRoleBadgeStyle(newColor)}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border shadow-sm"
                    >
                      {newName}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 23-Rechte-Baukasten fuer neue Zusatzrolle */}
            <div className="space-y-2">
              <div className="font-extrabold text-xs">
                Berechtigungen dieser Zusatzrolle ({countEnabledCaps(newCaps)} aktiv):
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {ROLE_CAPABILITY_GROUPS.map((grp) => (
                  <div
                    key={grp.id}
                    className="rounded-xl bg-white dark:bg-[#20242B] border border-[#C6C6C6] dark:border-[#3C424E] p-3 space-y-1"
                  >
                    <div className="font-extrabold text-[10.5px] uppercase tracking-wider text-[#1473e6] dark:text-[#60A5FA] mb-1">
                      {grp.title}
                    </div>
                    {grp.items.map((it) => (
                      <label key={it.key} className="flex items-start gap-2 py-0.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(newCaps[it.key])}
                          onChange={() =>
                            setNewCaps((prev) => ({ ...prev, [it.key]: !prev[it.key] }))
                          }
                          className="mt-0.5 h-3.5 w-3.5 accent-[#1473e6] shrink-0"
                        />
                        <span className="text-[11px] font-semibold leading-snug">{it.label}</span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingRole || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-extrabold px-5 py-2 text-xs shadow-sm transition"
              >
                <Plus className="h-4 w-4" />
                <span>{creatingRole ? 'Erstellt...' : 'Zusatzrolle anlegen'}</span>
              </button>
            </div>
          </form>

          {/* Bestehende Zusatzrollen */}
          <div className="space-y-2.5">
            {customRoles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#B0B0B0] dark:border-[#484D5A] p-8 text-center opacity-75">
                Noch keine eigenen Zusatzrollen angelegt. Nutze oben eine Vorlage (z. B. Chat-Moderator oder Kassenwart) oder erstelle eine eigene Rolle.
              </div>
            ) : (
              customRoles.map((cr) => {
                const isEditing = editingRoleId === cr.id;
                const assignedUsers = users.filter((u) => (u.customRoleIds || []).includes(cr.id));
                const enabledCount = countEnabledCaps(cr.capabilities);

                return (
                  <div
                    key={cr.id}
                    className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#444A56] p-4 space-y-3"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="rounded-xl border border-[#1473e6] bg-white dark:bg-[#20242B] px-3 py-1.5 text-xs font-bold outline-none"
                          />
                          <input
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            placeholder="Beschreibung..."
                            className="rounded-xl border border-[#A8A8A8] dark:border-[#505662] bg-white dark:bg-[#20242B] px-3 py-1.5 text-xs outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-1">
                            {ROLE_COLOR_PRESETS.slice(0, 10).map((c) => (
                              <button
                                key={c.hex}
                                type="button"
                                onClick={() => setEditColor(c.hex)}
                                style={{ backgroundColor: c.hex }}
                                className={`h-5 w-5 rounded-full border ${
                                  editColor.toUpperCase() === c.hex.toUpperCase()
                                    ? 'ring-2 ring-[#1473e6] border-white'
                                    : 'border-black/20'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editShowInChat}
                            onChange={(e) => setEditShowInChat(e.target.checked)}
                            className="h-4 w-4 accent-[#1473e6]"
                          />
                          <span>Badge im Team-Chat anzeigen</span>
                        </label>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                          {ROLE_CAPABILITY_GROUPS.map((grp) => (
                            <div
                              key={grp.id}
                              className="rounded-xl bg-white dark:bg-[#20242B] border border-[#C6C6C6] dark:border-[#3C424E] p-3 space-y-1"
                            >
                              <div className="font-extrabold text-[10.5px] uppercase tracking-wider text-[#1473e6] dark:text-[#60A5FA]">
                                {grp.title}
                              </div>
                              {grp.items.map((it) => (
                                <label key={it.key} className="flex items-start gap-2 py-0.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(editCaps[it.key])}
                                    onChange={() =>
                                      setEditCaps((prev) => ({ ...prev, [it.key]: !prev[it.key] }))
                                    }
                                    className="mt-0.5 h-3.5 w-3.5 accent-[#1473e6] shrink-0"
                                  />
                                  <span className="text-[11px] font-semibold">{it.label}</span>
                                </label>
                              ))}
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRoleId(null)}
                            className="rounded-xl border border-[#A8A8A8] dark:border-[#505662] px-3 py-1.5 font-bold"
                          >
                            Abbrechen
                          </button>
                          <button
                            type="button"
                            disabled={savingRoleId === cr.id}
                            onClick={() => void handleSaveCustomEdit(cr.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-1.5"
                          >
                            <Check className="h-3.5 w-3.5" /> Speichern
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                style={getRoleBadgeStyle(cr.colorHex)}
                                className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-extrabold border shadow-sm"
                              >
                                {cr.name}
                              </span>
                              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-black/8 dark:bg-white/10">
                                {assignedUsers.length} Mitglieder
                              </span>
                              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD]">
                                {enabledCount} Sonderrechte
                              </span>
                            </div>
                            {cr.description && (
                              <p className="text-[11px] opacity-75">{cr.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (openMembersRoleId === cr.id) {
                                  setOpenMembersRoleId(null);
                                } else {
                                  setOpenMembersRoleId(cr.id);
                                  setMemberDraftIds(assignedUsers.map((u) => u._id));
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#20242B] px-2.5 py-1.5 font-bold hover:border-[#1473e6]"
                            >
                              <Users className="h-3.5 w-3.5" /> Mitglieder
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCustom(cr)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1.5 font-bold"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Rechte
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCustom(cr)}
                              className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/15"
                              title="Rolle löschen"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Aktive Sonderrechte als kompakte Pills */}
                        {enabledCount > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {ROLE_CAPABILITY_GROUPS.flatMap((g) => g.items)
                              .filter((it) => Boolean(cr.capabilities?.[it.key]))
                              .map((it) => (
                                <span
                                  key={it.key}
                                  className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-white dark:bg-[#20242B] border border-[#CCCCCC] dark:border-[#3E4452]"
                                >
                                  ✓ {it.label}
                                </span>
                              ))}
                          </div>
                        )}

                        {/* Mitglieder-Zuweisung aufklappbar */}
                        {openMembersRoleId === cr.id && (
                          <div className="rounded-xl bg-white dark:bg-[#20242B] border border-[#C2C2C2] dark:border-[#3E4452] p-3 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">
                                Mitglieder für „{cr.name}“ auswählen:
                              </span>
                              <button
                                type="button"
                                onClick={() => setOpenMembersRoleId(null)}
                                className="p-1 rounded hover:bg-black/10"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-52 overflow-y-auto">
                              {users.map((u) => {
                                const checked = memberDraftIds.includes(u._id);
                                return (
                                  <label
                                    key={u._id}
                                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 cursor-pointer text-[11px] ${
                                      checked
                                        ? 'border-[#1473e6] bg-[#1473e6]/10 font-bold'
                                        : 'border-[#D0D0D0] dark:border-[#3A404D]'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setMemberDraftIds((prev) =>
                                          prev.includes(u._id)
                                            ? prev.filter((id) => id !== u._id)
                                            : [...prev, u._id]
                                        )
                                      }
                                      className="h-3.5 w-3.5 accent-[#1473e6]"
                                    />
                                    <span className="truncate">
                                      {u.profile.displayName || u.username}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={savingMembers}
                                onClick={() => void handleSaveMembers(cr.id)}
                                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-1.5 text-xs"
                              >
                                {savingMembers ? 'Speichert...' : 'Zuweisung speichern'}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: NAMEN & FARBEN DER 6 HAUPTROLLEN
         ==================================================================== */}
      {subTab === 'styles' && (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#444A56] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#141414] dark:text-white">
                Anzeigenamen &amp; Badge-Farben der 6 Hauptrollen
              </h3>
              <p className="text-[11px] opacity-75">
                Passe die Namen frei an euren Verein oder Betrieb an (z. B. „Entwickler“, „1. Vorstand“, „2. Vorstand“, „Abteilungsleitung“).
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={savingSystem}
                onClick={() => void handleResetSystemStyles()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#20242B] px-3 py-1.5 text-xs font-bold"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Standard
              </button>
              <button
                type="button"
                disabled={savingSystem}
                onClick={() => void handleSaveSystemStyles()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white font-extrabold px-4 py-1.5 text-xs shadow-sm"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingSystem ? 'Speichert...' : 'Speichern'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_ROLES.map((r) => {
              const cfg = sysDraft[r] || DEFAULT_SYSTEM_ROLE_STYLES[r];
              return (
                <div
                  key={r}
                  className="rounded-xl bg-white dark:bg-[#20242B] border border-[#C6C6C6] dark:border-[#3E4452] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono uppercase opacity-65">
                      Intern: {r} (Rang {ROLE_META[r].rank})
                    </span>
                    <span
                      style={getRoleBadgeStyle(cfg.colorHex)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border shadow-sm"
                    >
                      {r === 'admin' && <Crown className="h-3 w-3" />}
                      {cfg.label}
                    </span>
                  </div>

                  <input
                    type="text"
                    maxLength={40}
                    value={cfg.label}
                    onChange={(e) =>
                      setSysDraft((prev) => ({
                        ...prev,
                        [r]: { ...prev[r], label: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#4A505E] bg-[#F7F8FA] dark:bg-[#171A20] px-2.5 py-1.5 text-xs font-bold outline-none focus:border-[#1473e6]"
                  />

                  <div className="flex flex-wrap gap-1">
                    {ROLE_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() =>
                          setSysDraft((prev) => ({
                            ...prev,
                            [r]: { ...prev[r], colorHex: c.hex },
                          }))
                        }
                        title={c.name}
                        style={{ backgroundColor: c.hex }}
                        className={`h-5 w-5 rounded-full border ${
                          cfg.colorHex.toUpperCase() === c.hex.toUpperCase()
                            ? 'ring-2 ring-[#1473e6] border-white scale-110'
                            : 'border-black/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
