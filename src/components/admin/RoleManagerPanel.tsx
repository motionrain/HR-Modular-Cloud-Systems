'use client';

import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Crown,
  Edit3,
  MessageSquare,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CustomRoleDefinition,
  PublicUser,
  RoleManagerSettings,
  SystemRoleStyleConfig,
  UserRole,
} from '@/types';
import {
  ALL_ROLES,
  CUSTOM_ROLE_PRESETS,
  DEFAULT_SYSTEM_ROLE_STYLES,
  getRoleBadgeStyle,
  normalizeRoleHex,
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
  { emoji: '🌟', label: 'Glitzerstern' },
  { emoji: '👑', label: 'Krone' },
  { emoji: '🐴', label: 'Pony / Pferd' },
  { emoji: '🦄', label: 'Einhorn' },
  { emoji: '🥕', label: 'Karotte' },
  { emoji: '❤️', label: 'Herz' },
  { emoji: '🔥', label: 'Feuer' },
  { emoji: '🍀', label: 'Kleeblatt' },
  { emoji: '🎉', label: 'Party' },
  { emoji: '✨', label: 'Funkeln' },
  { emoji: '💎', label: 'Diamant' },
];

interface RoleManagerPanelProps {
  users: PublicUser[];
  roleSettings: RoleManagerSettings | null;
  onChanged: () => Promise<void>;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function RoleManagerPanel({
  users,
  roleSettings,
  onChanged,
  onToast,
}: RoleManagerPanelProps) {
  const [sysDraft, setSysDraft] = useState<Record<UserRole, SystemRoleStyleConfig>>({
    admin: { ...DEFAULT_SYSTEM_ROLE_STYLES.admin },
    manager: { ...DEFAULT_SYSTEM_ROLE_STYLES.manager },
    verwaltung: { ...DEFAULT_SYSTEM_ROLE_STYLES.verwaltung },
    user: { ...DEFAULT_SYSTEM_ROLE_STYLES.user },
  });
  const [savingSystem, setSavingSystem] = useState(false);

  // Neue Rolle anlegen
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#DB2777');
  const [newDesc, setNewDesc] = useState('');
  const [newShowInChat, setNewShowInChat] = useState(true);
  const [newCanShifts, setNewCanShifts] = useState(false);
  const [newCanPony, setNewCanPony] = useState(false);
  const [newMemberIds, setNewMemberIds] = useState<string[]>([]);
  const [creatingRole, setCreatingRole] = useState(false);

  // Bestehende Rolle bearbeiten
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#1473E6');
  const [editDesc, setEditDesc] = useState('');
  const [editShowInChat, setEditShowInChat] = useState(true);
  const [editCanShifts, setEditCanShifts] = useState(false);
  const [editCanPony, setEditCanPony] = useState(false);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);

  // Mitglieder-Zuweisung direkt auf Rollenkarte
  const [openMembersRoleId, setOpenMembersRoleId] = useState<string | null>(null);
  const [memberDraftIds, setMemberDraftIds] = useState<string[]>([]);
  const [savingMembers, setSavingMembers] = useState(false);

  useEffect(() => {
    if (!roleSettings) return;
    setSysDraft({
      admin: { ...roleSettings.systemRoles.admin },
      manager: { ...roleSettings.systemRoles.manager },
      verwaltung: { ...roleSettings.systemRoles.verwaltung },
      user: { ...roleSettings.systemRoles.user },
    });
  }, [roleSettings]);

  const customRoles = roleSettings?.customRoles || [];
  const activeUsers = users.filter((u) => u.active);

  const handleSaveSystemRoles = async () => {
    setSavingSystem(true);
    try {
      const normalized = {
        admin: {
          label: sysDraft.admin.label.trim() || 'Admin',
          colorHex: normalizeRoleHex(sysDraft.admin.colorHex, DEFAULT_SYSTEM_ROLE_STYLES.admin.colorHex),
        },
        manager: {
          label: sysDraft.manager.label.trim() || 'Manager',
          colorHex: normalizeRoleHex(sysDraft.manager.colorHex, DEFAULT_SYSTEM_ROLE_STYLES.manager.colorHex),
        },
        verwaltung: {
          label: sysDraft.verwaltung.label.trim() || 'Verwaltung',
          colorHex: normalizeRoleHex(
            sysDraft.verwaltung.colorHex,
            DEFAULT_SYSTEM_ROLE_STYLES.verwaltung.colorHex
          ),
        },
        user: {
          label: sysDraft.user.label.trim() || 'Benutzer',
          colorHex: normalizeRoleHex(sysDraft.user.colorHex, DEFAULT_SYSTEM_ROLE_STYLES.user.colorHex),
        },
      };

      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_system_roles', systemRoles: normalized }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'System-Rollen konnten nicht gespeichert werden.');
        return;
      }
      onToast('ok', 'System-Rollenfarben & Namen mit Kontrast-Garantie gespeichert!');
      await onChanged();
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSavingSystem(false);
    }
  };

  const handleResetSystemRoles = async () => {
    setSavingSystem(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_system_roles' }),
      });
      if (!res.ok) {
        onToast('err', 'Zuruecksetzen fehlgeschlagen.');
        return;
      }
      onToast('ok', 'Standardfarben wiederhergestellt.');
      await onChanged();
    } finally {
      setSavingSystem(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 1) {
      onToast('err', 'Bitte mindestens 1 Zeichen oder Emoji eingeben.');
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
          colorHex: normalizeRoleHex(newColor, '#1473E6'),
          description: newDesc.trim(),
          showInChat: newShowInChat,
          canManageShifts: newCanShifts,
          canManagePonyPlan: newCanPony,
          memberIds: newMemberIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Rolle konnte nicht angelegt werden.');
        return;
      }
      setNewName('');
      setNewDesc('');
      setNewMemberIds([]);
      setNewCanShifts(false);
      setNewCanPony(false);
      setNewShowInChat(true);
      onToast('ok', `Neue Zusatz-Rolle „${newName.trim()}“ angelegt!`);
      await onChanged();
    } catch {
      onToast('err', 'Netzwerkfehler beim Anlegen der Rolle.');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleQuickAddPreset = async (preset: (typeof CUSTOM_ROLE_PRESETS)[number]) => {
    if (customRoles.some((r) => r.name.toLowerCase() === preset.name.toLowerCase())) {
      onToast('err', `Die Rolle „${preset.name}“ gibt es bereits.`);
      return;
    }
    setCreatingRole(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_custom_role',
          ...preset,
          memberIds: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Vorlage konnte nicht angelegt werden.');
        return;
      }
      onToast('ok', `Vorlage „${preset.name}“ hinzugefuegt — weise jetzt einfach Mitglieder zu!`);
      await onChanged();
    } finally {
      setCreatingRole(false);
    }
  };

  const startEditRole = (role: CustomRoleDefinition) => {
    setEditingRoleId(role.id);
    setEditName(role.name);
    setEditColor(role.colorHex);
    setEditDesc(role.description);
    setEditShowInChat(role.showInChat);
    setEditCanShifts(role.canManageShifts);
    setEditCanPony(role.canManagePonyPlan);
  };

  const handleSaveEditRole = async (roleId: string) => {
    if (editName.trim().length < 1) {
      onToast('err', 'Bitte mindestens 1 Zeichen oder Emoji eingeben.');
      return;
    }
    setSavingRoleId(roleId);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_custom_role',
          id: roleId,
          name: editName.trim(),
          colorHex: normalizeRoleHex(editColor, '#1473E6'),
          description: editDesc.trim(),
          showInChat: editShowInChat,
          canManageShifts: editCanShifts,
          canManagePonyPlan: editCanPony,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Aenderungen konnten nicht gespeichert werden.');
        return;
      }
      setEditingRoleId(null);
      onToast('ok', `Rolle „${editName.trim()}“ aktualisiert.`);
      await onChanged();
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleDeleteRole = async (role: CustomRoleDefinition) => {
    if (
      !window.confirm(
        `Zusatz-Rolle „${role.name}“ wirklich loeschen? Sie wird automatisch bei allen Benutzern entfernt.`
      )
    ) {
      return;
    }
    setSavingRoleId(role.id);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_custom_role', id: role.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Loeschen fehlgeschlagen.');
        return;
      }
      if (editingRoleId === role.id) setEditingRoleId(null);
      if (openMembersRoleId === role.id) setOpenMembersRoleId(null);
      onToast('ok', `Rolle „${role.name}“ geloescht.`);
      await onChanged();
    } finally {
      setSavingRoleId(null);
    }
  };

  const openMembersEditor = (roleId: string) => {
    if (openMembersRoleId === roleId) {
      setOpenMembersRoleId(null);
      return;
    }
    const assigned = users
      .filter((u) => (u.customRoleIds || []).includes(roleId))
      .map((u) => u._id);
    setMemberDraftIds(assigned);
    setOpenMembersRoleId(roleId);
  };

  const handleSaveRoleMembers = async (roleId: string) => {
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
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Mitglieder-Zuweisung fehlgeschlagen.');
        return;
      }
      setOpenMembersRoleId(null);
      onToast('ok', `Mitglieder-Zuweisung gespeichert (${memberDraftIds.length} Personen).`);
      await onChanged();
    } finally {
      setSavingMembers(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ====================================================================
          SEKTION 1: SYSTEM-ROLLENFARBEN & KONTRAST-GARANTIE
         ==================================================================== */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center shrink-0">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold">
                System-Rollenfarben &amp; Kontrast-Garantie
              </h2>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
                Waehle fuer jede System-Rolle deine Wunschfarbe. Die Schriftfarbe (Weiss oder Dunkel) wird automatisch fuer maximale Lesbarkeit berechnet.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingSystem}
              onClick={() => void handleResetSystemRoles()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Standard
            </button>
            <button
              type="button"
              disabled={savingSystem}
              onClick={() => void handleSaveSystemRoles()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              <Save className="h-4 w-4" />
              {savingSystem ? 'Speichert...' : 'System-Farben speichern'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ALL_ROLES.map((r) => {
            const cfg = sysDraft[r];
            const style = getRoleBadgeStyle(cfg.colorHex);
            const count = users.filter((u) => u.role === r).length;
            return (
              <div
                key={r}
                className="rounded-xl bg-white dark:bg-[#262930] border border-[#C8C8C8] dark:border-[#424854] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      style={style}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold border shadow-sm"
                    >
                      {r === 'admin' && <Crown className="h-3 w-3" />}
                      {cfg.label || ROLE_META[r].label}
                    </span>
                    <span className="text-[11px] opacity-65">({count} Konten)</span>
                  </div>
                  <span className="text-[10.5px] font-mono opacity-60">{cfg.colorHex}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cfg.label}
                    maxLength={40}
                    onChange={(e) =>
                      setSysDraft((prev) => ({
                        ...prev,
                        [r]: { ...prev[r], label: e.target.value },
                      }))
                    }
                    className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2.5 py-1.5 text-xs font-bold outline-none focus:border-[#1473e6]"
                    placeholder={ROLE_META[r].label}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={normalizeRoleHex(cfg.colorHex, DEFAULT_SYSTEM_ROLE_STYLES[r].colorHex)}
                      onChange={(e) =>
                        setSysDraft((prev) => ({
                          ...prev,
                          [r]: { ...prev[r], colorHex: e.target.value.toUpperCase() },
                        }))
                      }
                      className="h-8 w-10 rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={cfg.colorHex}
                      maxLength={7}
                      onChange={(e) =>
                        setSysDraft((prev) => ({
                          ...prev,
                          [r]: { ...prev[r], colorHex: e.target.value.toUpperCase() },
                        }))
                      }
                      className="flex-1 min-w-0 rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#1473e6]"
                    />
                  </div>
                </div>

                {/* Farb-Palette Schnellauswahl */}
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_COLOR_PRESETS.map((preset) => {
                    const active = normalizeRoleHex(cfg.colorHex) === preset.hex;
                    return (
                      <button
                        key={`${r}_${preset.hex}`}
                        type="button"
                        onClick={() =>
                          setSysDraft((prev) => ({
                            ...prev,
                            [r]: { ...prev[r], colorHex: preset.hex },
                          }))
                        }
                        title={preset.name}
                        style={{ backgroundColor: preset.hex }}
                        className={`h-5 w-5 rounded-full border-2 transition ${
                          active ? 'border-white ring-2 ring-[#1473e6] scale-110' : 'border-black/20 hover:scale-110'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          SEKTION 2: EIGENE ZUSATZ-ROLLEN ANLEGEN (EVENTS, CHAT, PONY-PLAN)
         ==================================================================== */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-pink-500/15 text-pink-500 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold">
                Eigene Zusatz-Rollen ({customRoles.length}) — z. B. Event-Team, Ponyführer, Vorstand
              </h2>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
                Zusatz-Rollen koennen Nutzern mehrfach zugewiesen werden, erscheinen auf Wunsch als farbige Badges im <strong>Team-Chat</strong>, ermoeglichen <strong>1-Klick-Einteilung im Eventplaner</strong> und koennen optional Event-/Pony-Planungsrechte vergeben.
              </p>
            </div>
          </div>
        </div>

        {/* 1-Klick-Vorlagen fuer typische Vereins-/Ponyhof-Rollen */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
            Schnell-Vorlagen (1 Klick zum Anlegen):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_ROLE_PRESETS.map((preset) => {
              const exists = customRoles.some(
                (r) => r.name.toLowerCase() === preset.name.toLowerCase()
              );
              return (
                <button
                  key={preset.name}
                  type="button"
                  disabled={exists || creatingRole}
                  onClick={() => void handleQuickAddPreset(preset)}
                  style={exists ? undefined : getRoleBadgeStyle(preset.colorHex)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${
                    exists
                      ? 'bg-black/10 dark:bg-white/10 text-[#666666] dark:text-[#999999] border-transparent opacity-60 cursor-default'
                      : 'shadow-sm hover:opacity-90 active:scale-95'
                  }`}
                >
                  {exists ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Formular: Eigene Rolle frei erstellen */}
        <form
          onSubmit={handleCreateCustomRole}
          className="rounded-xl bg-white dark:bg-[#262930] border border-[#C8C8C8] dark:border-[#424854] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#444444] dark:text-[#CCCCCC] flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-[#1473e6]" /> Neue eigene Rolle erstellen
            </span>
            {newName.trim() && (
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold opacity-70">Vorschau:</span>
                <span
                  style={getRoleBadgeStyle(newColor)}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold border shadow-sm"
                >
                  {newName.trim()}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold opacity-80 block mb-1">Rollenname *</label>
              <input
                type="text"
                required
                maxLength={40}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="z. B. 🏆, 🥇, ⭐, Pony-Profi, 1..."
                className="w-full rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-3 py-2 text-xs font-semibold outline-none focus:border-[#1473e6]"
              />
            </div>

            <div className="md:col-span-5">
              <label className="text-[11px] font-bold opacity-80 block mb-1">Beschreibung (optional)</label>
              <input
                type="text"
                maxLength={200}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Wofuer ist diese Rolle gedacht?"
                className="w-full rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
              />
            </div>

            <div className="md:col-span-3">
              <label className="text-[11px] font-bold opacity-80 block mb-1">Rollenfarbe</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={normalizeRoleHex(newColor, '#DB2777')}
                  onChange={(e) => setNewColor(e.target.value.toUpperCase())}
                  className="h-8 w-10 rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-transparent cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value.toUpperCase())}
                  className="flex-1 min-w-0 rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2 py-2 text-xs font-mono outline-none focus:border-[#1473e6]"
                />
              </div>
            </div>
          </div>

          {/* Schnellauswahl: Emojis & Auszeichnungen (1 Klick fuer Pokale, Medaillen, Sterne, Ponys) */}
          <div className="space-y-1">
            <div className="text-[10.5px] font-bold opacity-75">
              Auszeichnungs- &amp; Kinder-Emojis (1 Klick fuegt das Emoji ein — auch als einzelnes Zeichen moeglich):
            </div>
            <div className="flex flex-wrap gap-1">
              {ROLE_AWARD_EMOJIS.map((item) => (
                <button
                  key={`create_em_${item.emoji}`}
                  type="button"
                  onClick={() =>
                    setNewName((prev) => {
                      const trimmed = prev.trim();
                      return trimmed ? `${prev}${item.emoji}` : item.emoji;
                    })
                  }
                  title={item.label}
                  className="h-8 w-8 rounded-lg border border-[#CCCCCC] dark:border-[#424854] bg-[#F7F7F7] dark:bg-[#1E2126] hover:border-[#1473e6] hover:scale-105 text-base flex items-center justify-center transition"
                >
                  {item.emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ROLE_COLOR_PRESETS.map((p) => (
              <button
                key={`new_${p.hex}`}
                type="button"
                onClick={() => setNewColor(p.hex)}
                title={p.name}
                style={{ backgroundColor: p.hex }}
                className={`h-5 w-5 rounded-full border-2 transition ${
                  normalizeRoleHex(newColor) === p.hex
                    ? 'border-white ring-2 ring-[#1473e6] scale-110'
                    : 'border-black/20 hover:scale-110'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <label className="flex items-center gap-2 rounded-lg border border-[#CCCCCC] dark:border-[#424854] px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newShowInChat}
                onChange={(e) => setNewShowInChat(e.target.checked)}
              />
              <span className="font-semibold">Als Badge im Team-Chat zeigen</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-[#CCCCCC] dark:border-[#424854] px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newCanShifts}
                onChange={(e) => setNewCanShifts(e.target.checked)}
              />
              <span className="font-semibold">Darf Events / Schichten planen</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-[#CCCCCC] dark:border-[#424854] px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newCanPony}
                onChange={(e) => setNewCanPony(e.target.checked)}
              />
              <span className="font-semibold">Darf Pony-Plan verwalten</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingRole}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              <Plus className="h-4 w-4" />
              {creatingRole ? 'Erstelle...' : 'Rolle anlegen'}
            </button>
          </div>
        </form>

        {/* Liste aller angelegten Zusatz-Rollen */}
        {customRoles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#B0B0B0] dark:border-[#4A505C] p-6 text-center text-xs opacity-75">
            Noch keine eigenen Zusatz-Rollen angelegt. Nutze oben eine 1-Klick-Vorlage (z. B. <strong>Event-Team</strong> oder <strong>Ponyführer</strong>) oder erstelle deine eigene Rolle!
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {customRoles.map((role) => {
              const assignedUsers = users.filter((u) => (u.customRoleIds || []).includes(role.id));
              const isEditing = editingRoleId === role.id;
              const isMembersOpen = openMembersRoleId === role.id;
              const busy = savingRoleId === role.id;

              return (
                <div
                  key={role.id}
                  className="rounded-xl bg-white dark:bg-[#262930] border border-[#C8C8C8] dark:border-[#424854] p-4 space-y-3 shadow-sm"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={getRoleBadgeStyle(editColor)}
                          className="px-3 py-1 rounded-full text-xs font-extrabold border"
                        >
                          {editName || role.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingRoleId(null)}
                          className="p-1 rounded-lg hover:bg-black/10"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editName}
                          maxLength={40}
                          onChange={(e) => setEditName(e.target.value)}
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2.5 py-1.5 text-xs font-bold"
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={normalizeRoleHex(editColor, role.colorHex)}
                            onChange={(e) => setEditColor(e.target.value.toUpperCase())}
                            className="h-8 w-10 rounded-lg border cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={editColor}
                            maxLength={7}
                            onChange={(e) => setEditColor(e.target.value.toUpperCase())}
                            className="flex-1 rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2 py-1.5 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {ROLE_AWARD_EMOJIS.map((item) => (
                          <button
                            key={`edit_em_${role.id}_${item.emoji}`}
                            type="button"
                            onClick={() => setEditName((prev) => `${prev}${item.emoji}`)}
                            title={item.label}
                            className="h-7 w-7 rounded-md border border-[#CCCCCC] dark:border-[#424854] bg-[#F7F7F7] dark:bg-[#1E2126] hover:border-[#1473e6] text-sm flex items-center justify-center transition"
                          >
                            {item.emoji}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {ROLE_COLOR_PRESETS.map((p) => (
                          <button
                            key={`ed_${role.id}_${p.hex}`}
                            type="button"
                            onClick={() => setEditColor(p.hex)}
                            style={{ backgroundColor: p.hex }}
                            className={`h-5 w-5 rounded-full border-2 ${
                              normalizeRoleHex(editColor) === p.hex
                                ? 'border-white ring-2 ring-[#1473e6]'
                                : 'border-black/20'
                            }`}
                          />
                        ))}
                      </div>

                      <input
                        type="text"
                        value={editDesc}
                        maxLength={200}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Beschreibung..."
                        className="w-full rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] bg-[#F7F7F7] dark:bg-[#1E2126] px-2.5 py-1.5 text-xs"
                      />

                      <div className="space-y-1.5 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editShowInChat}
                            onChange={(e) => setEditShowInChat(e.target.checked)}
                          />
                          <span>Badge im Team-Chat anzeigen</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editCanShifts}
                            onChange={(e) => setEditCanShifts(e.target.checked)}
                          />
                          <span>Darf Events / Schichten im Eventplaner verwalten</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editCanPony}
                            onChange={(e) => setEditCanPony(e.target.checked)}
                          />
                          <span>Darf Pony-Plan verwalten</span>
                        </label>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingRoleId(null)}
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] px-3 py-1.5 text-xs font-semibold"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveEditRole(role.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] text-white px-3.5 py-1.5 text-xs font-extrabold"
                        >
                          <Save className="h-3.5 w-3.5" /> Speichern
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              style={getRoleBadgeStyle(role.colorHex)}
                              className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold border shadow-sm"
                            >
                              {role.name}
                            </span>
                            <span className="text-[11px] font-semibold opacity-70">
                              {assignedUsers.length} Mitglied{assignedUsers.length === 1 ? '' : 'er'}
                            </span>
                          </div>
                          {role.description && (
                            <p className="text-xs text-[#5A5A5A] dark:text-[#B0B7C3] leading-snug">
                              {role.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditRole(role)}
                            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                            title="Rolle bearbeiten"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteRole(role)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                            title="Rolle loeschen"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Berechtigungs-Chips */}
                      <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
                        {role.showInChat && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            <MessageSquare className="h-3 w-3" /> Chat-Badge
                          </span>
                        )}
                        {role.canManageShifts && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            <Calendar className="h-3 w-3" /> Eventplaner verwalten
                          </span>
                        )}
                        {role.canManagePonyPlan && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            <Shield className="h-3 w-3" /> Pony-Plan verwalten
                          </span>
                        )}
                      </div>

                      {/* Zugewiesene Mitglieder + Button zum schnellen Zuweisen */}
                      <div className="pt-2 border-t border-[#E0E0E0] dark:border-[#3A3F4A] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1 min-w-0">
                            {assignedUsers.length === 0 ? (
                              <span className="text-[11px] opacity-60 italic">
                                Noch keine Mitglieder zugewiesen
                              </span>
                            ) : (
                              assignedUsers.map((u) => (
                                <span
                                  key={`${role.id}_${u._id}`}
                                  className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10"
                                >
                                  {u.profile.displayName || u.username}
                                </span>
                              ))
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openMembersEditor(role.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#1473e6]/60 bg-[#1473e6]/10 hover:bg-[#1473e6] hover:text-white text-[#1473e6] dark:text-[#60A5FA] px-2.5 py-1 text-[11px] font-extrabold shrink-0 transition"
                          >
                            <Users className="h-3.5 w-3.5" />
                            {isMembersOpen ? 'Schliessen' : 'Mitglieder'}
                          </button>
                        </div>

                        {isMembersOpen && (
                          <div className="rounded-xl bg-[#F4F5F7] dark:bg-[#1E2126] border border-[#CCCCCC] dark:border-[#3D434F] p-3 space-y-2.5">
                            <div className="text-[11px] font-bold opacity-80">
                              Klicke Benutzer an, um sie der Rolle „{role.name}“ zuzuweisen:
                            </div>
                            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                              {activeUsers.map((u) => {
                                const selected = memberDraftIds.includes(u._id);
                                return (
                                  <button
                                    key={`pick_${role.id}_${u._id}`}
                                    type="button"
                                    onClick={() =>
                                      setMemberDraftIds((prev) =>
                                        prev.includes(u._id)
                                          ? prev.filter((id) => id !== u._id)
                                          : [...prev, u._id]
                                      )
                                    }
                                    style={selected ? getRoleBadgeStyle(role.colorHex) : undefined}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                                      selected
                                        ? 'shadow-sm'
                                        : 'bg-white dark:bg-[#2A2E36] border-[#C4C4C4] dark:border-[#444A54]'
                                    }`}
                                  >
                                    {u.profile.displayName || u.username}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setOpenMembersRoleId(null)}
                                className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505C] px-3 py-1 text-xs font-semibold"
                              >
                                Abbrechen
                              </button>
                              <button
                                type="button"
                                disabled={savingMembers}
                                onClick={() => void handleSaveRoleMembers(role.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] text-white px-3 py-1 text-xs font-extrabold"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {savingMembers ? 'Speichert...' : 'Zuweisung speichern'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
