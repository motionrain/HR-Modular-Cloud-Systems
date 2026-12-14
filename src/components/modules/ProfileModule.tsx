'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Trash2,
  Save,
  KeyRound,
  UserCog,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  ShieldCheck,
  Users,
  Ghost,
} from 'lucide-react';
import { PublicUser, UserStatusType } from '@/types';
import { formatBytesClient, getInitials, getQuotaPercent } from '@/lib/format';
import { getRoleLabel } from '@/lib/roles';

export interface ProfileModuleProps {
  user: PublicUser;
  onUserChange: (u: PublicUser) => void;
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS: Array<{ id: UserStatusType; label: string; dot: string }> = [
  { id: 'online', label: 'Online', dot: 'bg-emerald-500' },
  { id: 'away', label: 'Abwesend', dot: 'bg-amber-400' },
  { id: 'dnd', label: 'Nicht stoeren', dot: 'bg-rose-500' },
  { id: 'invisible', label: 'Unsichtbar', dot: 'bg-slate-400' },
];

export function ProfileModule({ user, onUserChange, onRefresh }: ProfileModuleProps) {
  const [displayName, setDisplayName] = useState(user.profile.displayName || '');
  const [email, setEmail] = useState(user.profile.email || '');
  const [phone, setPhone] = useState(user.profile.phone || '');
  const [location, setLocation] = useState(user.profile.location || '');
  const [website, setWebsite] = useState(user.profile.website || '');
  const [bio, setBio] = useState(user.profile.bio || '');
  const [status, setStatus] = useState<UserStatusType>(user.profile.status || 'online');
  const [statusMessage, setStatusMessage] = useState(user.profile.statusMessage || '');
  const [theme, setTheme] = useState<'light' | 'dark'>(user.profile.theme || 'dark');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [childUserIds, setChildUserIds] = useState<string[]>([]);
  const [myParents, setMyParents] = useState<Array<{ _id: string; displayName: string; username: string }>>([]);
  const [allMembers, setAllMembers] = useState<
    Array<{
      _id: string;
      username: string;
      displayName: string;
      role: string;
      parentUserIds: string[];
      hasChildren?: boolean;
    }>
  >([]);
  const [familyLoaded, setFamilyLoaded] = useState(false);
  const [savingFamily, setSavingFamily] = useState(false);

  const isChildAccount = Boolean(user.isChild) || (user.parentUserIds || []).length > 0 || myParents.length > 0;
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const loadFamily = useCallback(async () => {
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setChildUserIds((json.myChildren || []).map((c: { _id: string }) => c._id));
      setMyParents(json.myParents || []);
      setAllMembers(json.allMembers || []);
    } catch {
      // ignore
    } finally {
      setFamilyLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadFamily();
  }, [loadFamily]);

  const handleSaveFamily = async () => {
    setSavingFamily(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ childUserIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast('ok', 'Eltern-Kind-Zuordnung gespeichert.');
        await loadFamily();
      } else {
        showToast('err', json.error || 'Eltern-Kind-Zuordnung konnte nicht gespeichert werden.');
      }
    } finally {
      setSavingFamily(false);
    }
  };

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName,
          email,
          phone,
          location,
          website,
          bio,
          status,
          statusMessage,
          theme,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Profil konnte nicht gespeichert werden');
        return;
      }
      onUserChange(json.user);
      showToast('ok', 'Dein Profil wurde gespeichert.');
      await onRefresh();
    } catch {
      showToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Avatar-Upload fehlgeschlagen');
        return;
      }
      onUserChange(json.user);
      showToast('ok', 'Profilbild erfolgreich aktualisiert.');
    } catch {
      showToast('err', 'Avatar konnte nicht hochgeladen werden.');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    const res = await fetch('/api/profile/avatar', { method: 'DELETE' });
    const json = await res.json();
    if (res.ok) {
      onUserChange(json.user);
      showToast('ok', 'Profilbild entfernt.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('err', 'Die beiden neuen Passwoerter stimmen nicht ueberein.');
      return;
    }
    if (newPassword.length < 6) {
      showToast('err', 'Das neue Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Passwortwechsel fehlgeschlagen');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('ok', 'Dein Passwort wurde erfolgreich geaendert.');
    } catch {
      showToast('err', 'Netzwerkfehler beim Passwortwechsel.');
    } finally {
      setSavingPassword(false);
    }
  };

  const quotaPct = getQuotaPercent(user.usedBytes, user.quotaBytes);

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-2.5">
          <UserCog className="h-6 w-6 text-brand-600" />
          Persoenliche Einstellungen &amp; Profil
        </h1>
        <p className="text-sm text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
          Gestalte dein Profil mit Avatar, Online-Status, Kontaktdaten und aendere dein Passwort.
        </p>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LINKE SPALTE: Avatar, Status-Vorschau & Speicher */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-5">
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-6 shadow-sm flex flex-col items-center text-center">
            <div className="relative mb-4">
              {user.profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.profile.avatarUrl}
                  alt={displayName}
                  className="h-28 w-28 rounded-full object-cover border-4 border-brand-100 dark:border-slate-800 shadow-md"
                />
              ) : (
                <div className="h-28 w-28 rounded-full bg-brand-600 text-white text-3xl font-bold flex items-center justify-center border-4 border-brand-100 dark:border-slate-800 shadow-md">
                  {getInitials(displayName || user.username)}
                </div>
              )}

              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && void handleAvatarUpload(e.target.files[0])}
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shadow-lg border-2 border-white dark:border-slate-900 transition"
                title="Neues Avatar-Bild hochladen"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            <h2 className="font-bold text-lg text-[#1E1E1E] dark:text-[#F2F2F2]">
              {displayName || user.username}
            </h2>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              @{user.username} • {getRoleLabel(user.role)}
            </p>

            {statusMessage && (
              <div className="mt-2.5 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 text-xs font-medium">
                {statusMessage}
              </div>
            )}

            <div className="flex items-center gap-2 mt-5 w-full">
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="flex-1 rounded-xl border border-[#B0B0B0] dark:border-[#505050] hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] py-2 text-xs font-semibold transition"
              >
                {uploadingAvatar ? 'Laedt hoch...' : 'Bild aendern'}
              </button>
              {user.profile.avatarUrl && (
                <button
                  type="button"
                  onClick={() => void handleRemoveAvatar()}
                  className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Avatar entfernen"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Speicher-Uebersicht */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
              <span className="flex items-center gap-1.5">
                <HardDrive className="h-4 w-4 text-brand-600" />
                Dein Kontingent
              </span>
              <span>{user.quotaBytes < 0 ? 'Unbegrenzt' : `${quotaPct}%`}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#C8C8C8] dark:bg-[#444444] overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-600"
                style={{ width: user.quotaBytes < 0 ? '14%' : `${Math.max(quotaPct, 3)}%` }}
              />
            </div>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              <strong>{formatBytesClient(user.usedBytes)}</strong> verwendet von{' '}
              <strong>{formatBytesClient(user.quotaBytes)}</strong>.
            </p>
          </div>

          {/* Deine Berechtigungen */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3]">
              <ShieldCheck className="h-4 w-4 text-brand-600" />
              Aktive Konto-Rechte
            </div>
            <div className="flex flex-wrap gap-1.5">
              {user.permissions.canUpload && <PermBadge label="Upload" />}
              {user.permissions.canShareInternal && <PermBadge label="Intern teilen" />}
              {user.permissions.canSharePublic && <PermBadge label="Oeffentl. Links" />}
              {user.permissions.canUseChat && <PermBadge label="Team-Chat" />}
              {user.permissions.canUseOffice && <PermBadge label="Office" />}
              {user.role === 'admin' && <PermBadge label="Admin-Vollzugriff" accent />}
            </div>
            {isChildAccount && myParents.length > 0 && (
              <div className="mt-2 pt-2.5 border-t border-[#CCCCCC] dark:border-[#444444]">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                  <Ghost className="h-3.5 w-3.5 shrink-0" />
                  <span>Eltern-Freigabe aktiv ({myParents.map((p) => p.displayName).join(', ')})</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RECHTE SPALTE: Profilformular + Passwortwechsel */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* Profildaten */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-6 shadow-sm space-y-5"
          >
            <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] text-base border-b border-[#D0D0D0] dark:border-[#444444] pb-3">
              Profildaten &amp; Online-Status
            </h3>

            {/* Online-Status Auswahl */}
            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-2">
                Online-Status
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatus(opt.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2 px-3 text-xs font-medium transition ${
                      status === opt.id
                        ? 'border-brand-600 bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300'
                        : 'border-[#B0B0B0] dark:border-[#505050] hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A]'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${opt.dot}`} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Anzeigename
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Statusmeldung
                </label>
                <input
                  type="text"
                  value={statusMessage}
                  onChange={(e) => setStatusMessage(e.target.value)}
                  placeholder="z. B. Im Homeoffice, Im Termin..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  E-Mail
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Telefon
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+49 ..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Standort / Abteilung
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="z. B. Rheinfelden"
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Website
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                Ueber mich (Bio)
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Kurze Beschreibung fuer dein Profil..."
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>

            {/* Design */}
            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-2">
                Erscheinungsbild (dauerhaft gespeichert)
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                    theme === 'light'
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-[#B0B0B0] dark:border-[#505050]'
                  }`}
                >
                  <Sun className="h-4 w-4" /> Helles Design
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                    theme === 'dark'
                      ? 'border-brand-600 bg-brand-900/40 text-brand-300'
                      : 'border-[#B0B0B0] dark:border-[#505050]'
                  }`}
                >
                  <Moon className="h-4 w-4" /> Dunkles Design
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm shadow-sm transition"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? 'Speichert...' : 'Profil speichern'}
              </button>
            </div>
          </form>

          {/* Eltern-Kind-Verknuepfung: fuer Kinderkonten komplett ausgeblendet! */}
          {familyLoaded && !isChildAccount && (
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold">Familie &amp; Eltern-Kind-Freigabe (Ponyplan &amp; Schichtplan)</h2>
                </div>
                {childUserIds.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                    {childUserIds.length} Kind{childUserIds.length > 1 ? 'er' : ''} zugewiesen
                  </span>
                )}
              </div>

              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] leading-relaxed">
                Wenn du hier deine Kinder auswaehlst (z. B. Mutter <strong>Sarah</strong> waehlt Tochter <strong>Valentina</strong>), erscheinen Buchungen deiner Kinder im Ponyplan &amp; Schichtplan als <strong>Geistereintrag</strong> und du erhaeltst sofort eine Benachrichtigung zum Bestaetigen, Aendern, Uebernehmen oder Loeschen. Bei ausgewaehlten Kindern wird diese Option automatisch ausgeblendet.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {allMembers
                  .filter((m) => m._id !== user._id && m.role === 'user' && (!m.hasChildren || childUserIds.includes(m._id)))
                  .map((m) => {
                    const selected = childUserIds.includes(m._id);
                    return (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() =>
                          setChildUserIds((prev) =>
                            prev.includes(m._id) ? prev.filter((id) => id !== m._id) : [...prev, m._id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          selected
                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                            : 'bg-white dark:bg-[#262626] border-[#B0B0B0] dark:border-[#505050] hover:border-amber-500'
                        }`}
                      >
                        {selected ? '✓ Kind: ' : '+ '}
                        {m.displayName} (@{m.username})
                      </button>
                    );
                  })}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={savingFamily}
                  onClick={() => void handleSaveFamily()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold px-4 py-2 text-xs shadow-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingFamily ? 'Speichert...' : 'Eltern-Kind-Zuordnung speichern'}
                </button>
              </div>
            </div>
          )}

      {/* Passwort aendern */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-6 shadow-sm space-y-4"
          >
            <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] text-base flex items-center gap-2 border-b border-[#D0D0D0] dark:border-[#444444] pb-3">
              <KeyRound className="h-4 w-4 text-brand-600" />
              Sicherheit: Passwort aendern
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Aktuelles Passwort
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Neues Passwort
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-1">
                  Bestaetigen
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-brand-600 hover:bg-slate-800 dark:hover:bg-brand-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 text-sm transition"
              >
                <KeyRound className="h-4 w-4" />
                {savingPassword ? 'Aktualisiert...' : 'Passwort aktualisieren'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function PermBadge({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <span
      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
        accent
          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {label}
    </span>
  );
}
