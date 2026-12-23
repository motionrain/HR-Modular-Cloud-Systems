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
  Lock,
  Users,
  Ghost,
  Volume2,
  VolumeX,
  Sparkles,
  User as UserIcon,
  Lock as LockIcon,
} from 'lucide-react';
import { AvatarEffectSupporterSettings, NotificationSoundPreset, PublicUser, UserAvatarEffectConfig, UserFontSize, UserStatusType } from '@/types';
import {
  NOTIFICATION_SOUND_PRESETS,
  playTestSound,
  setActiveSoundPrefs,
  SOUND_VOLUME_LEVELS,
} from '@/lib/sound';
import { applyUserTypography, USER_FONT_PRESETS, USER_FONT_SIZES } from '@/lib/fonts';
import { formatBytesClient, getQuotaPercent } from '@/lib/format';
import { canAccessAdminPanel, getRoleLabel } from '@/lib/roles';
import { normalizeAvatarEffectConfig } from '@/lib/avatar-effects';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { AvatarEffectStudioCard } from '@/components/profile/AvatarEffectStudioCard';
import { ProfileBannerEffect } from '@/components/profile/ProfileBannerEffect';

export interface ProfileModuleProps {
  user: PublicUser;
  lockTheme?: boolean;
  canUseAvatarEffects?: boolean;
  onUserChange: (u: PublicUser) => void;
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS: Array<{ id: UserStatusType; label: string; dot: string }> = [
  { id: 'online', label: 'Online', dot: 'bg-emerald-500' },
  { id: 'away', label: 'Abwesend', dot: 'bg-amber-400' },
  { id: 'dnd', label: 'Nicht stoeren', dot: 'bg-rose-500' },
  { id: 'invisible', label: 'Unsichtbar', dot: 'bg-slate-400' },
];

export function ProfileModule({ user, lockTheme = false, canUseAvatarEffects, onUserChange, onRefresh }: ProfileModuleProps) {
  const [displayName, setDisplayName] = useState(user.profile.displayName || '');
  const [email, setEmail] = useState(user.profile.email || '');
  const [phone, setPhone] = useState(user.profile.phone || '');
  const [location, setLocation] = useState(user.profile.location || '');
  const [website, setWebsite] = useState(user.profile.website || '');
  const [bio, setBio] = useState(user.profile.bio || '');
  const [status, setStatus] = useState<UserStatusType>(user.profile.status || 'online');
  const [statusMessage, setStatusMessage] = useState(user.profile.statusMessage || '');
  const [theme, setTheme] = useState<'light' | 'dark'>(user.profile.theme || 'dark');
  const [fontFamily, setFontFamily] = useState<string>(user.profile.fontFamily || 'system');
  const [fontSize, setFontSize] = useState<UserFontSize>(user.profile.fontSize || 'normal');
  const [avatarEffect, setAvatarEffect] = useState<UserAvatarEffectConfig>(() =>
    normalizeAvatarEffectConfig(user.profile.avatarEffect)
  );
  const [serverCanUseFx, setServerCanUseFx] = useState<boolean>(
    canUseAvatarEffects ?? (canAccessAdminPanel(user.role) || Boolean(user.permissions?.canUseAvatarEffects))
  );
  const [supporterSettings, setSupporterSettings] = useState<AvatarEffectSupporterSettings | null>(null);
  const [profileTab, setProfileTab] = useState<'general' | 'studio'>('general');
  const [savingFx, setSavingFx] = useState<boolean>(false);
  const [requestingUnlock, setRequestingUnlock] = useState<boolean>(false);
  const [unlockRequested, setUnlockRequested] = useState<boolean>(false);
  const [cloudFonts, setCloudFonts] = useState<Array<{ name: string; url: string }>>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    user.profile.notificationSoundEnabled !== false
  );
  const [soundPreset, setSoundPreset] = useState<NotificationSoundPreset>(
    user.profile.notificationSoundPreset || 'chime'
  );
  const [soundVolume, setSoundVolume] = useState<number>(
    user.profile.notificationSoundVolume ?? 0.65
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [myChildren, setMyChildren] = useState<Array<{ _id: string; displayName: string; username: string }>>([]);
  const [myParents, setMyParents] = useState<Array<{ _id: string; displayName: string; username: string }>>([]);

  const isChildAccount = Boolean(user.isChild) || (user.parentUserIds || []).length > 0 || myParents.length > 0;
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const loadFamily = useCallback(async () => {
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setMyChildren(json.myChildren || []);
      setMyParents(json.myParents || []);
      if (typeof json.canUseAvatarEffects === 'boolean') setServerCanUseFx(json.canUseAvatarEffects);
      if (json.supporterSettings) setSupporterSettings(json.supporterSettings as AvatarEffectSupporterSettings);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadFamily();
    fetch('/api/fonts', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { fonts: [] }))
      .then((j) => setCloudFonts(Array.isArray(j.fonts) ? j.fonts : []))
      .catch(() => {});
  }, [loadFamily]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const effectiveCanUseAvatarEffects = Boolean(
    canUseAvatarEffects || serverCanUseFx || user.permissions?.canUseAvatarEffects
  );
  const showStyleStudioTab =
    effectiveCanUseAvatarEffects || Boolean(supporterSettings?.enabled);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem('hr_cloud_profile_tab_v1');
      if (saved === 'studio' || saved === 'general') {
        setProfileTab(saved);
      }
    } catch {
      // ignorieren
    }
  }, []);

  const switchProfileTab = (next: 'general' | 'studio') => {
    setProfileTab(next);
    try {
      window.sessionStorage.setItem('hr_cloud_profile_tab_v1', next);
    } catch {
      // ignorieren
    }
  };

  const handleRequestUnlock = async (note: string) => {
    setRequestingUnlock(true);
    try {
      const res = await fetch('/api/admin/supporter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Anfrage konnte nicht gesendet werden.');
        return;
      }
      setUnlockRequested(true);
      showToast('ok', json.message || 'Freischaltungs-Anfrage wurde an den Admin gesendet!');
    } catch {
      showToast('err', 'Netzwerkfehler beim Senden der Anfrage.');
    } finally {
      setRequestingUnlock(false);
    }
  };

  const handleQuickSaveAvatarEffect = async (nextFx: UserAvatarEffectConfig) => {
    setAvatarEffect(nextFx);
    setSavingFx(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarEffect: nextFx }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Effekt konnte nicht gespeichert werden.');
        return;
      }
      onUserChange(json.user);
      showToast('ok', 'Admin-Profil-Effekt aktiviert und überall in der Cloud sichtbar!');
    } catch {
      showToast('err', 'Netzwerkfehler beim Speichern des Effekts.');
    } finally {
      setSavingFx(false);
    }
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
          ...(lockTheme ? {} : { theme, fontFamily }),
          ...(canUseAvatarEffects || serverCanUseFx ? { avatarEffect } : {}),
          fontSize,
          notificationSoundEnabled: soundEnabled,
          notificationSoundPreset: soundPreset,
          notificationSoundVolume: soundVolume,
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
          <div className="relative rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden flex flex-col items-center text-center pb-6">
            {/* Live Profil-Banner oben auf deiner eigenen Karte */}
            {(effectiveCanUseAvatarEffects || profileTab === 'studio' ? avatarEffect : user.profile.avatarEffect)?.bannerEffect &&
              (effectiveCanUseAvatarEffects || profileTab === 'studio' ? avatarEffect : user.profile.avatarEffect)?.bannerEffect !== 'none' && (
                <div className="relative w-full h-24 shrink-0 overflow-hidden mb-[-48px]">
                  <ProfileBannerEffect
                    effect={effectiveCanUseAvatarEffects || profileTab === 'studio' ? avatarEffect : user.profile.avatarEffect}
                  />
                </div>
              )}
            <div className="relative z-10 mt-6 mb-4 p-2">
              <UserAvatar
                avatarUrl={user.profile.avatarUrl}
                displayName={displayName || user.username}
                size="2xl"
                effect={effectiveCanUseAvatarEffects || profileTab === 'studio' ? avatarEffect : user.profile.avatarEffect}
                showStatusDot
                status={status}
                online={status !== 'invisible'}
                ringBgClass="ring-[#EDEDED] dark:ring-[#323232]"
                fallbackBgClass="bg-brand-600 text-white"
              />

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
                className="absolute bottom-1 left-1 z-40 h-9 w-9 rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shadow-lg border-2 border-white dark:border-slate-900 transition"
                title="Neues Avatar-Bild hochladen"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const nameSt = getStyledNameProps(
                effectiveCanUseAvatarEffects ? avatarEffect : user.profile.avatarEffect
              );
              return (
                <h2
                  className={`font-bold text-lg text-[#1E1E1E] dark:text-[#F2F2F2] ${nameSt.className}`}
                  style={nameSt.style}
                >
                  {displayName || user.username}
                </h2>
              );
            })()}
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              @{user.username} • {getRoleLabel(user.role)}
            </p>

            {statusMessage && (
              <div className="mt-2.5 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 text-xs font-medium">
                {statusMessage}
              </div>
            )}

            <div className="flex items-center gap-2 mt-5 w-full px-6">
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

        {/* RECHTE SPALTE: Tab-Leiste (Profildaten | Style Studio) */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {showStyleStudioTab && (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#E0E0E0] dark:bg-[#242830] border border-[#BDBDBD] dark:border-[#424752] p-1">
              <button
                type="button"
                onClick={() => switchProfileTab('general')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
                  profileTab === 'general'
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#333] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <UserIcon className="h-4 w-4" />
                <span>Profildaten &amp; Sicherheit</span>
              </button>
              <button
                type="button"
                onClick={() => switchProfileTab('studio')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
                  profileTab === 'studio'
                    ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-white shadow-sm'
                    : 'text-[#333] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>Style Studio &amp; Effekte</span>
                {!effectiveCanUseAvatarEffects && (
                  <LockIcon className="h-3.5 w-3.5 opacity-80" />
                )}
              </button>
            </div>
          )}

          {/* TAB 2: STYLE STUDIO & EFFEKTE */}
          {showStyleStudioTab && profileTab === 'studio' ? (
            <AvatarEffectStudioCard
              avatarUrl={user.profile.avatarUrl}
              displayName={displayName || user.username}
              status={status}
              value={avatarEffect}
              onChange={setAvatarEffect}
              onQuickSave={handleQuickSaveAvatarEffect}
              saving={savingFx}
              unlocked={effectiveCanUseAvatarEffects}
              supporterSettings={supporterSettings}
              onRequestUnlock={handleRequestUnlock}
              requestingUnlock={requestingUnlock}
              unlockRequested={unlockRequested}
            />
          ) : (
          <>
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

            {/* Design (respektiert Theme-Schutz aus der Rollen-Matrix) */}
            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-2">
                Erscheinungsbild {lockTheme ? '(vom System-Admin fixiert)' : '(dauerhaft gespeichert)'}
              </label>
              {lockTheme ? (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
                  <Lock className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    Design &amp; Schriftart sind für deine Rolle zentral festgelegt und können nicht verändert werden. (Die Schriftgröße unten für bessere Lesbarkeit bleibt frei wählbar.)
                  </span>
                </div>
              ) : (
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
              )}
            </div>

            {/* Schriftart & Schriftgroesse (persoenlich & dauerhaft gespeichert) */}
            <div className="space-y-3 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-2">
                  Schriftgröße (für die gesamte Cloud &amp; Chat)
                </label>
                <div className="flex flex-wrap gap-2">
                  {USER_FONT_SIZES.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => {
                        setFontSize(sz.id);
                        applyUserTypography(fontFamily, sz.id);
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        fontSize === sz.id
                          ? 'border-[#1473e6] bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD]'
                          : 'border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]/60'
                      }`}
                    >
                      {sz.label} <span className="opacity-70 font-normal">({sz.pxHint})</span>
                    </button>
                  ))}
                </div>
              </div>

              {!lockTheme && (
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC] mb-2">
                  Schriftart auswählen (Live-Vorschau)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {USER_FONT_PRESETS.map((preset) => {
                    const active = fontFamily === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setFontFamily(preset.id);
                          applyUserTypography(preset.id, fontSize);
                        }}
                        className={`text-left rounded-xl border p-3 transition ${
                          active
                            ? 'border-[#1473e6] bg-[#1473e6]/15 shadow-sm'
                            : 'border-[#B8B8B8] dark:border-[#4A4A4A] bg-white/70 dark:bg-[#262626] hover:border-[#1473e6]/60'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{preset.label}</div>
                        <div
                          className="text-sm mt-1 truncate"
                          style={{ fontFamily: preset.cssFamily }}
                        >
                          {preset.sample}
                        </div>
                        <div className="text-[10px] opacity-70 mt-0.5 truncate">{preset.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {cloudFonts.length > 0 && (
                  <div className="mt-2.5">
                    <label className="block text-[11px] font-semibold text-[#555] dark:text-[#AAA] mb-1">
                      Oder eigene Cloud-Schrift verwenden ({cloudFonts.length} verfügbar):
                    </label>
                    <select
                      value={fontFamily.startsWith('cloud:') ? fontFamily : ''}
                      onChange={(e) => {
                        const val = e.target.value || 'system';
                        setFontFamily(val);
                        applyUserTypography(val, fontSize);
                      }}
                      className="w-full sm:w-72 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] text-[#1E1E1E] dark:text-[#F2F2F2] px-3 py-2 text-xs font-semibold"
                    >
                      <option value="">— Standard-Schriftart oben nutzen —</option>
                      {cloudFonts.map((cf) => (
                        <option key={cf.name} value={`cloud:${cf.name}`}>
                          {cf.name.replace(/\.(ttf|otf|ttc)$/i, '')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Benachrichtigungstoene (dauerhaft gespeichert + Live-Vorschau) */}
            <div className="space-y-3 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A4A] dark:text-[#CCCCCC]">
                    Benachrichtigungstöne (Chat, Event-Einteilungen &amp; Glocke)
                  </label>
                  <p className="text-[11px] text-[#666666] dark:text-[#A3A3A3]">
                    Tipp: Im Status „Nicht stören“ werden Töne automatisch stummgeschaltet.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      setActiveSoundPrefs({ enabled: next, preset: soundPreset, volume: soundVolume });
                      if (next && soundPreset !== 'mute') {
                        playTestSound(soundPreset, soundVolume, 'notification');
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      soundEnabled && soundPreset !== 'mute'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                        : 'border-[#B0B0B0] dark:border-[#505050] text-[#555] dark:text-[#AAA]'
                    }`}
                  >
                    {soundEnabled && soundPreset !== 'mute' ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                    <span>{soundEnabled && soundPreset !== 'mute' ? 'Töne AN' : 'Töne AUS'}</span>
                  </button>

                  {soundEnabled && soundPreset !== 'mute' && (
                    <button
                      type="button"
                      onClick={() => playTestSound(soundPreset, soundVolume, 'notification')}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-bold shadow-sm transition"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Testen</span>
                    </button>
                  )}
                </div>
              </div>

              {soundEnabled && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#555] dark:text-[#AAA]">
                      Lautstärke:
                    </span>
                    {SOUND_VOLUME_LEVELS.map((lvl) => {
                      const active = Math.abs(soundVolume - lvl.value) < 0.08;
                      return (
                        <button
                          key={lvl.label}
                          type="button"
                          onClick={() => {
                            setSoundVolume(lvl.value);
                            setActiveSoundPrefs({ volume: lvl.value });
                            if (soundPreset !== 'mute') {
                              playTestSound(soundPreset, lvl.value, 'chat');
                            }
                          }}
                          className={`rounded-xl border px-3 py-1 text-xs font-bold transition ${
                            active
                              ? 'border-[#1473e6] bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD]'
                              : 'border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]/60'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {NOTIFICATION_SOUND_PRESETS.map((preset) => {
                      const active = soundPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSoundPreset(preset.id);
                            setActiveSoundPrefs({
                              enabled: preset.id !== 'mute',
                              preset: preset.id,
                              volume: soundVolume,
                            });
                            if (preset.id !== 'mute') {
                              playTestSound(preset.id, soundVolume, 'notification');
                            }
                          }}
                          className={`text-left rounded-xl border p-3 transition ${
                            active
                              ? 'border-[#1473e6] bg-[#1473e6]/15 shadow-sm'
                              : 'border-[#B8B8B8] dark:border-[#4A4A4A] bg-white/70 dark:bg-[#262626] hover:border-[#1473e6]/60'
                          }`}
                        >
                          <div className="text-xs font-extrabold flex items-center gap-1.5">
                            <span className="hr-emoji text-base leading-none">{preset.emoji}</span>
                            <span>{preset.label}</span>
                          </div>
                          <div className="text-[10.5px] opacity-75 mt-1">{preset.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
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

          {/* Schreibgeschuetzte Familien-Uebersicht (Verwaltung nur durch Administrator im Admin-Center) */}
          {(isChildAccount || myChildren.length > 0) && (
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold">Familie &amp; Eltern-Kind-Zuordnung</h2>
                </div>
                <span className="text-[11px] font-semibold text-[#666666] dark:text-[#A3A3A3]">
                  Verwaltung nur durch den Administrator
                </span>
              </div>

              {isChildAccount ? (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
                  <Ghost className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    Kind-Konto aktiv —{' '}
                    {myParents.length > 0
                      ? `Elternteile: ${myParents.map((p) => p.displayName).join(', ')}`
                      : 'Noch kein Elternteil durch den Administrator zugewiesen'}
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                    Du bist als Elternteil fuer folgende Kinderkonten hinterlegt und erhaeltst Freigabe-Nachrichten bei Buchungen im Pony- und Schichtplan:
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {myChildren.map((c) => (
                      <span
                        key={c._id}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40"
                      >
                        <Users className="h-3.5 w-3.5 text-amber-500" />
                        {c.displayName} (@{c.username})
                      </span>
                    ))}
                  </div>
                </div>
              )}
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
          </>
          )}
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
