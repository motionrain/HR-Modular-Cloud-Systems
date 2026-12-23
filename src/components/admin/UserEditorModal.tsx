'use client';

import React, { useState } from 'react';
import {
  X,
  UserPlus,
  UserCog,
  HardDrive,
  Shield,
  KeyRound,
  Infinity as InfinityIcon,
  Users,
  Sparkles,
} from 'lucide-react';
import {
  ADMIN_PERMISSIONS,
  DEFAULT_USER_PERMISSIONS,
  PublicUser,
  RoleManagerSettings,
  UserPermissions,
  UserRole,
} from '@/types';
import {
  ALL_ROLES,
  getRoleBadgeStyle,
  getSystemRoleVisual,
  ROLE_META,
  resolveEffectivePermissions,
} from '@/lib/roles';

interface UserEditorModalProps {
  mode: 'create' | 'edit';
  initialUser?: PublicUser;
  allUsers?: PublicUser[];
  roleSettings?: RoleManagerSettings | null;
  currentUser?: PublicUser | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const PERMISSION_LABELS: Array<{ key: keyof UserPermissions; label: string; desc: string }> = [
  { key: 'canUpload', label: 'Dateien hochladen & Ordner erstellen', desc: 'Schreibzugriff auf eigene Ablage' },
  { key: 'canShareInternal', label: 'Intern an Benutzer teilen', desc: 'Freigaben innerhalb der Cloud' },
  { key: 'canSharePublic', label: 'Oeffentliche Freigabelinks', desc: 'Externe Links erstellen duerfen' },
  { key: 'canUseChat', label: 'Internen Team-Chat nutzen', desc: 'Nachrichten lesen & schreiben' },
  { key: 'canCreateChannels', label: 'Private Gruppen / Chat-Kanäle (Legacy)', desc: 'Globale Team-Kanäle werden ab v64 zentral über die Rollen-Matrix gesteuert' },
  { key: 'canUseOffice', label: 'Craft Office Suite (Word, Grid, Deck)', desc: 'Dokumente direkt im Browser bearbeiten' },
  { key: 'canManagePlugins', label: 'Plugins verwalten', desc: 'Module aktivieren & pruefen' },
  { key: 'canEditGlobalFolder', label: 'Globaler Ordner: Hochladen & Bearbeiten', desc: 'Darf im Globalen Ordner Dateien hochladen, erstellen & aendern (Standard fuer Benutzer: nur Einsehen)' },
  { key: 'canUseAvatarEffects', label: '✨ Style Studio & Profil-Effekte (VIP)', desc: 'Schaltet alle 22 Avatar-Effekte (Pferde, Einhorn, Runen, Flammen) & 12 Profil-Banner für dieses Konto frei' },
];

const QUOTA_PRESETS_GB = [5, 10, 25, 50, 100, 250, 500];

export function UserEditorModal({
  mode,
  initialUser,
  allUsers = [],
  roleSettings = null,
  currentUser = null,
  onClose,
  onSaved,
}: UserEditorModalProps) {
  const initialGb =
    initialUser && initialUser.quotaBytes >= 0
      ? Number((initialUser.quotaBytes / (1024 * 1024 * 1024)).toFixed(2))
      : 10;

  const [username, setUsername] = useState(initialUser?.username || '');
  const [displayName, setDisplayName] = useState(initialUser?.profile.displayName || '');
  const [email, setEmail] = useState(initialUser?.profile.email || '');
  const [password, setPassword] = useState('');
  const actorEff = currentUser ? resolveEffectivePermissions(currentUser, roleSettings) : null;
  const selectableRoles = actorEff ? ALL_ROLES.filter((r) => actorEff.canAssignRole(r) || (mode === 'edit' && initialUser?.role === r)) : ALL_ROLES;
  const [role, setRole] = useState<UserRole>(initialUser?.role || 'user');
  const [active, setActive] = useState<boolean>(initialUser ? initialUser.active : true);
  const [unlimited, setUnlimited] = useState<boolean>(
    initialUser ? initialUser.quotaBytes < 0 : false
  );
  const [quotaGb, setQuotaGb] = useState<string>(String(initialGb || 10));
  const [isChild, setIsChild] = useState<boolean>(Boolean(initialUser?.isChild) || (initialUser?.parentUserIds || []).length > 0);
  const [parentUserIds, setParentUserIds] = useState<string[]>(initialUser?.parentUserIds || []);
  const [customRoleIds, setCustomRoleIds] = useState<string[]>(initialUser?.customRoleIds || []);
  const [permissions, setPermissions] = useState<UserPermissions>(
    { ...DEFAULT_USER_PERMISSIONS, ...(initialUser?.permissions || {}) }
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'admin') {
      setPermissions({ ...ADMIN_PERMISSIONS });
    }
  };

  const togglePerm = (key: keyof UserPermissions) => {
    if (role === 'admin') return;
    if (key === 'canEditGlobalFolder' && (role === 'vorstand' || role === 'vorstand2' || role === 'manager' || role === 'verwaltung')) return;
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedGb = Number(quotaGb.replace(',', '.'));
    if (!unlimited && (Number.isNaN(parsedGb) || parsedGb < 0.1)) {
      setError('Bitte ein gueltiges numerisches Speicherlimit in GB (ab 0.1 GB) eingeben oder Unbegrenzt waehlen.');
      return;
    }

    setSaving(true);
    try {
      const url =
        mode === 'create'
          ? '/api/admin/users'
          : `/api/admin/users/${encodeURIComponent(initialUser!._id)}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const payload =
        mode === 'create'
          ? {
              username,
              password,
              displayName,
              email,
              role,
              unlimited,
              quotaGb: unlimited ? 10 : parsedGb,
              isChild: isChild || parentUserIds.length > 0,
              parentUserIds,
              customRoleIds,
              permissions,
            }
          : {
              displayName,
              email,
              role,
              active,
              unlimited,
              quotaGb: unlimited ? undefined : parsedGb,
              newPassword: password || '',
              isChild: isChild || parentUserIds.length > 0,
              parentUserIds: isChild || parentUserIds.length > 0 ? parentUserIds : [],
              customRoleIds,
              permissions,
            };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Speichern fehlgeschlagen');
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[94dvh] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[#EDEDED] dark:bg-[#2F3239] border-t sm:border border-[#B8B8B8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe">
        <div className="sm:hidden flex justify-center pt-2 pb-0.5">
          <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
        </div>
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-[#BDBDBD] dark:border-[#464646] shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center">
              {mode === 'create' ? <UserPlus className="h-5 w-5" /> : <UserCog className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
                {mode === 'create'
                  ? 'Neues Benutzerkonto anlegen'
                  : `Benutzer bearbeiten: @${initialUser?.username}`}
              </h3>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                Rolle, numerisches Speicherlimit (GB / Unbegrenzt) &amp; Rechte festlegen
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D] text-[#5A5A5A] dark:text-[#A3A3A3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs p-3.5">
              {error}
            </div>
          )}

          {/* Stammdaten */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                Benutzername *
              </label>
              <input
                type="text"
                required
                disabled={mode === 'edit'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="z. B. max.muster"
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] disabled:opacity-60 px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                Anzeigename
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="z. B. Max Mustermann"
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                E-Mail-Adresse
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.de"
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1 flex items-center gap-1">
                <KeyRound className="h-3.5 w-3.5 text-brand-600" />
                {mode === 'create' ? 'Start-Passwort *' : 'Neues Passwort (optional)'}
              </label>
              <input
                type="password"
                required={mode === 'create'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'create' ? 'Mindestens 6 Zeichen' : 'Leer lassen = unveraendert'}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>
          </div>

          {/* Rolle & Konto-Status */}
          <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
              <Shield className="h-4 w-4 text-brand-600" />
              System-Rolle &amp; Status
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {selectableRoles.map((r) => {
                const meta = ROLE_META[r];
                const visual = getSystemRoleVisual(r, roleSettings);
                const selected = role === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleChange(r)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-900/30 ring-1 ring-brand-600'
                        : 'border-[#B0B0B0] dark:border-[#505050] bg-[#F4F4F4] dark:bg-[#383838] hover:border-brand-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{visual.label}</span>
                      <span
                        style={visual.style}
                        className="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full border shadow-sm"
                      >
                        {visual.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] mt-1 leading-snug">
                      {meta.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'edit' && (
              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-brand-600"
                />
                <span className="text-sm font-medium text-[#2E2E2E] dark:text-[#E0E0E0]">
                  Konto aktiv (deaktivieren sperrt sofort den Login)
                </span>
              </label>
            )}
          </div>

          {/* Eigene Zusatz-Rollen (Event-Team, Ponyfuehrer, Vorstand, etc.) */}
          {(roleSettings?.customRoles || []).length > 0 && (
            <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
                  <Sparkles className="h-4 w-4 text-pink-500" />
                  Zusatz-Rollen ({customRoleIds.length} gewaehlt)
                </div>
                <span className="text-[11px] opacity-70">Mehrfachauswahl moeglich</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(roleSettings?.customRoles || []).map((cr) => {
                  const selected = customRoleIds.includes(cr.id);
                  return (
                    <button
                      key={cr.id}
                      type="button"
                      onClick={() =>
                        setCustomRoleIds((prev) =>
                          prev.includes(cr.id) ? prev.filter((id) => id !== cr.id) : [...prev, cr.id]
                        )
                      }
                      style={selected ? getRoleBadgeStyle(cr.colorHex) : undefined}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${
                        selected
                          ? 'shadow-sm'
                          : 'bg-[#F4F4F4] dark:bg-[#383838] border-[#B0B0B0] dark:border-[#505050]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: selected ? 'currentColor' : cr.colorHex }}
                      />
                      <span>{cr.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Speicherlimit (Numerisch GB oder Unbegrenzt) */}
          <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
                <HardDrive className="h-4 w-4 text-brand-600" />
                Speicher-Limit (Quota)
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-brand-700 dark:text-brand-300">
                <input
                  type="checkbox"
                  checked={unlimited}
                  onChange={(e) => setUnlimited(e.target.checked)}
                  className="h-4 w-4 rounded accent-brand-600"
                />
                <InfinityIcon className="h-4 w-4" />
                Unbegrenzt
              </label>
            </div>

            {!unlimited ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    max="100000"
                    value={quotaGb}
                    onChange={(e) => setQuotaGb(e.target.value)}
                    className="w-40 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-[#EDEDED] dark:bg-[#323232] px-3.5 py-2 text-sm font-semibold outline-none focus:border-brand-600"
                  />
                  <span className="text-sm font-semibold text-[#4A4A4A] dark:text-[#CCCCCC]">
                    GB maximaler Speicherplatz
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUOTA_PRESETS_GB.map((gb) => (
                    <button
                      key={gb}
                      type="button"
                      onClick={() => setQuotaGb(String(gb))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        Number(quotaGb) === gb
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B0B0B0] dark:border-[#505050] hover:border-brand-500'
                      }`}
                    >
                      {gb} GB
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Dieser Benutzer hat kein Speicherlimit und kann unbegrenzt Dateien hochladen.
              </p>
            )}
          </div>

          {/* Eltern-Kind-Zuordnung (Freigabe-Pflicht bei Ponyplan & Schichtplan) */}
          <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
                <Users className="h-4 w-4 text-amber-500" />
                Eltern-Kind-Zuordnung (Optional fuer Kinderkonten)
              </div>
              {(isChild || parentUserIds.length > 0) && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  Kind-Konto ({parentUserIds.length} Elternteil{parentUserIds.length === 1 ? '' : 'e'})
                </span>
              )}
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={isChild}
                onChange={(e) => {
                  const next = e.target.checked;
                  setIsChild(next);
                  if (!next) setParentUserIds([]);
                }}
                className="h-4 w-4 rounded accent-amber-500"
              />
              <span className="text-xs font-bold text-[#1E1E1E] dark:text-[#F0F0F0]">
                Als Kind-Konto fuehren (Buchungen im Ponyplan &amp; Schichtplan werden Geistereintraege zur Eltern-Bestaetigung)
              </span>
            </label>

            <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] leading-relaxed">
              Waehle hier die Eltern fuer dieses Kind aus (z. B. Mutter <strong>Sarah</strong> fuer Tochter <strong>Valentina</strong>). Etwaige alte Fehlzuordnungen werden beim Speichern automatisch bereinigt.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {allUsers
                .filter((u) => u._id !== initialUser?._id)
                .map((u) => {
                  const selected = parentUserIds.includes(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => {
                        setParentUserIds((prev) => {
                          const next = prev.includes(u._id)
                            ? prev.filter((id) => id !== u._id)
                            : [...prev, u._id];
                          if (next.length > 0) setIsChild(true);
                          return next;
                        });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                        selected
                          ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                          : 'bg-[#F4F4F4] dark:bg-[#363636] border-[#B0B0B0] dark:border-[#505050] hover:border-amber-500'
                      }`}
                    >
                      {selected ? '✓ Elternteil: ' : ''}
                      {u.profile.displayName || u.username} (@{u.username})
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Einzelberechtigungen */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
                Einzelberechtigungen
              </h4>
              {role === 'admin' && (
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                  Administratoren besitzen automatisch alle Rechte
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition ${
                    permissions[item.key]
                      ? 'border-brand-200 dark:border-brand-800 bg-brand-50/40 dark:bg-brand-950/20'
                      : 'border-[#BDBDBD] dark:border-[#464646] bg-[#EDEDED] dark:bg-[#323232]'
                  } ${role === 'admin' ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={item.key === 'canEditGlobalFolder' && (role === 'admin' || role === 'vorstand' || role === 'vorstand2' || role === 'manager' || role === 'verwaltung') ? true : Boolean(permissions[item.key])}
                    disabled={role === 'admin' || (item.key === 'canEditGlobalFolder' && (role === 'vorstand' || role === 'vorstand2' || role === 'manager' || role === 'verwaltung'))}
                    onChange={() => togglePerm(item.key)}
                    className="h-4 w-4 mt-0.5 rounded accent-brand-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#242424] dark:text-[#ECECEC]">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#BDBDBD] dark:border-[#464646]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#A8A8A8] dark:border-[#525252] px-4 py-2 text-sm font-medium"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold px-5 py-2 text-sm shadow-sm transition"
            >
              {saving
                ? 'Speichert...'
                : mode === 'create'
                ? 'Benutzer anlegen'
                : 'Aenderungen speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
