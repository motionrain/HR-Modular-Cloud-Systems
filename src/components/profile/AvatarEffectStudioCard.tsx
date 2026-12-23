'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Lock,
  Palette,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  AvatarEffectIntensity,
  AvatarEffectSupporterSettings,
  AvatarEffectType,
  NameStyleEffectType,
  ProfileBannerEffectType,
  StatusLightEffectType,
  UserAvatarEffectConfig,
} from '@/types';
import {
  AVATAR_EFFECT_CATEGORIES,
  AVATAR_EFFECT_PRESETS,
  AvatarEffectCategory,
  DEFAULT_AVATAR_EFFECT,
  INTENSITY_OPTIONS,
  NAME_EFFECT_OPTIONS,
  normalizeAvatarEffectConfig,
  PROFILE_BANNER_EFFECT_OPTIONS,
  STATUS_LIGHT_OPTIONS,
} from '@/lib/avatar-effects';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { ProfileBannerEffect } from '@/components/profile/ProfileBannerEffect';

interface Props {
  avatarUrl?: string | null;
  displayName: string;
  status: string;
  value: UserAvatarEffectConfig;
  onChange: (next: UserAvatarEffectConfig) => void;
  onQuickSave: (next: UserAvatarEffectConfig) => Promise<void>;
  saving?: boolean;
  unlocked?: boolean;
  supporterSettings?: AvatarEffectSupporterSettings | null;
  onRequestUnlock?: (note: string) => Promise<void>;
  requestingUnlock?: boolean;
  unlockRequested?: boolean;
}

export function AvatarEffectStudioCard({
  avatarUrl,
  displayName,
  status,
  value,
  onChange,
  onQuickSave,
  saving = false,
  unlocked = true,
  supporterSettings = null,
  onRequestUnlock,
  requestingUnlock = false,
  unlockRequested = false,
}: Props) {
  const [darkStage, setDarkStage] = useState(true);
  const [category, setCategory] = useState<AvatarEffectCategory>('all');
  const [donationNote, setDonationNote] = useState('');

  const cfg = normalizeAvatarEffectConfig(value);
  const currentPreset =
    AVATAR_EFFECT_PRESETS.find((p) => p.id === cfg.effect) || AVATAR_EFFECT_PRESETS[0];
  const styledName = getStyledNameProps(cfg);

  const visiblePresets = useMemo(() => {
    if (category === 'all') return AVATAR_EFFECT_PRESETS;
    return AVATAR_EFFECT_PRESETS.filter(
      (p) => p.id === 'none' || p.category === category
    );
  }, [category]);

  const selectEffect = (effectId: AvatarEffectType) => {
    const preset = AVATAR_EFFECT_PRESETS.find((p) => p.id === effectId) || AVATAR_EFFECT_PRESETS[0];
    onChange({
      ...cfg,
      effect: effectId,
      color: preset.defaultColor,
      secondaryColor: preset.defaultSecondary,
    });
  };

  const applyCombo = (combo: UserAvatarEffectConfig) => {
    onChange(combo);
  };

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#232732] via-[#1D212B] to-[#171A22] text-[#F2F4F8] border-2 border-indigo-500/50 p-4 sm:p-5 shadow-lg space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-pink-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                Style Studio V3 (22 Effekte &amp; 12 Profil-Banner)
              </h3>
              {unlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                  <Crown className="h-3 w-3 text-amber-300" /> Freigeschaltet
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                  <Lock className="h-3 w-3" /> Vorschau-Modus
                </span>
              )}
            </div>
            <p className="text-xs text-[#A8B2C2] mt-0.5">
              {unlocked
                ? 'Inkl. 6 neuer Pferde-, Pony- & Einhorn-Effekte + 3 neuer Stall- & Einhorn-Banner — überall im Chat, Profil & Team-Verzeichnis sichtbar.'
                : 'Probiere alle 22 Effekte & 12 Profil-Hintergründe direkt live an deinem eigenen Profilbild aus!'}
            </p>
          </div>
        </div>

        {unlocked && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_AVATAR_EFFECT })}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold px-3 py-2 text-[#D5DCE6] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Zurücksetzen
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onQuickSave(cfg)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold px-4 py-2 shadow-md transition"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Speichert...' : 'Effekte speichern'}</span>
            </button>
          </div>
        )}
      </div>

      {/* UNTERSTÜTZER / PAYPAL-FREISCHALTUNGSBOX */}
      {!unlocked && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/15 via-pink-500/15 to-sky-500/15 border border-amber-400/50 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="h-9 w-9 rounded-xl bg-amber-500/25 text-amber-300 flex items-center justify-center shrink-0">
                <Heart className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white">
                  {supporterSettings?.enabled
                    ? supporterSettings.headline
                    : 'Style Studio freischalten lassen'}
                </div>
                <p className="text-xs text-[#D5DCE6] mt-0.5 leading-relaxed">
                  {supporterSettings?.enabled
                    ? supporterSettings.description
                    : 'Du kannst alle Effekte unten kostenlos an deinem Profilbild testen. Für das dauerhafte Aktivieren schaltet der Admin dein Konto gerne persönlich frei!'}
                </p>
              </div>
            </div>

            {supporterSettings?.enabled && supporterSettings.paypalUrl && (
              <a
                href={supporterSettings.paypalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0070BA] hover:bg-[#005EA6] text-white text-xs font-extrabold px-4 py-2.5 shadow-md shrink-0 transition"
              >
                <Heart className="h-3.5 w-3.5" />
                <span>
                  Per PayPal unterstützen
                  {supporterSettings.suggestedAmount ? ` (${supporterSettings.suggestedAmount})` : ''}
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {supporterSettings?.enabled && onRequestUnlock && (
            <div className="pt-2 border-t border-white/15 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {unlockRequested ? (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>
                    Deine Freischaltungs-Anfrage wurde an den Admin gesendet! Sobald dein Konto freigeschaltet ist, erhältst du eine Nachricht an der 🔔 Glocke.
                  </span>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={donationNote}
                    onChange={(e) => setDonationNote(e.target.value)}
                    placeholder="Optional: Dein PayPal-Name oder kurzer Hinweis..."
                    maxLength={180}
                    className="flex-1 rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/50 outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={requestingUnlock}
                    onClick={() => void onRequestUnlock(donationNote)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold px-4 py-2 shadow-sm shrink-0 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {requestingUnlock
                        ? 'Wird gesendet...'
                        : 'Ich habe gespendet → Freischaltung anfragen'}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* LIVE-VORSCHAU BUEHNE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        <div
          className={`xl:col-span-7 relative rounded-2xl border overflow-hidden transition ${
            darkStage
              ? 'bg-[#181C24] border-white/15 text-white'
              : 'bg-[#F3F4F6] border-black/15 text-[#1A1D23]'
          }`}
        >
          {cfg.bannerApplyToCard && cfg.bannerEffect && cfg.bannerEffect !== 'none' && (
            <ProfileBannerEffect effect={cfg} subtle />
          )}
          <div className="relative h-24 w-full overflow-hidden">
            <ProfileBannerEffect effect={cfg} accentColor={cfg.color} />
          </div>
          <div className="relative px-4 -mt-10 pb-3.5 flex items-end justify-between gap-3">
            <div className="flex items-end gap-3.5 min-w-0">
              <div className="p-1.5 rounded-full">
                <UserAvatar
                  avatarUrl={avatarUrl}
                  displayName={displayName}
                  size="xl"
                  effect={cfg}
                  showStatusDot
                  status={status || 'online'}
                  online
                  ringBgClass={darkStage ? 'ring-[#181C24]' : 'ring-[#F3F4F6]'}
                />
              </div>
              <div className="pb-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`font-extrabold text-sm sm:text-base truncate ${styledName.className}`}
                    style={styledName.style}
                  >
                    {displayName}
                  </span>
                  <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-600 text-white shrink-0">
                    {unlocked ? 'VIP' : 'VORSCHAU'}
                  </span>
                </div>
                <div className="text-[11px] opacity-75 truncate">
                  {currentPreset.label} — {currentPreset.description}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDarkStage((v) => !v)}
              className={`rounded-xl border px-2.5 py-1 text-[10.5px] font-bold shrink-0 transition ${
                darkStage
                  ? 'border-white/25 bg-black/35 hover:bg-black/50 text-white'
                  : 'border-black/20 bg-white/80 hover:bg-white text-[#1A1D23]'
              }`}
            >
              {darkStage ? 'Hell' : 'Dunkel'}
            </button>
          </div>
        </div>

        <div
          className={`xl:col-span-5 rounded-2xl border p-3.5 flex items-center justify-center gap-5 transition ${
            darkStage
              ? 'bg-[#12151C] border-white/10 text-white'
              : 'bg-[#F3F4F6] border-black/15 text-[#1A1D23]'
          }`}
        >
          <div className="p-3">
            <UserAvatar
              avatarUrl={avatarUrl}
              displayName={displayName}
              size="2xl"
              effect={cfg}
              showStatusDot
              status={status || 'online'}
              online
              ringBgClass={darkStage ? 'ring-[#12151C]' : 'ring-[#F3F4F6]'}
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">
              Im Chat-Verlauf
            </div>
            <div className="flex items-center gap-2">
              <UserAvatar
                avatarUrl={avatarUrl}
                displayName={displayName}
                size="lg"
                effect={cfg}
                showStatusDot
                status={status || 'online'}
                online
                ringBgClass={darkStage ? 'ring-[#12151C]' : 'ring-[#F3F4F6]'}
              />
              <div className="min-w-0">
                <div
                  className={`font-extrabold text-xs truncate ${styledName.className}`}
                  style={styledName.style}
                >
                  {displayName}
                </div>
                <div className="text-[10.5px] opacity-70 truncate">Hallo Team! 🐴</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SCHNELL-KOMBIS */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-[#9CA7B8] mr-1">Komplett-Sets:</span>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'unicorn_horn',
              color: '#EC4899',
              secondaryColor: '#38BDF8',
              statusEffect: 'rainbow',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'unicorn_magic',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-pink-600/25 hover:bg-pink-600/40 border border-pink-400/50 text-pink-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🦄 Einhorn-Traum
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'golden_horseshoe',
              color: '#F59E0B',
              secondaryColor: '#FEF08A',
              statusEffect: 'pulse',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'golden_horseshoes',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/50 text-amber-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🧲 Glücks-Pony
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'pegasus_wings',
              color: '#E0F2FE',
              secondaryColor: '#F59E0B',
              statusEffect: 'pulse',
              nameEffect: 'glow',
              intensity: 'normal',
              bannerEffect: 'horse_meadow',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-sky-600/25 hover:bg-sky-600/40 border border-sky-300/50 text-sky-100 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🪽 Pegasus
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'tournament_rosette',
              color: '#E11D48',
              secondaryColor: '#FACC15',
              statusEffect: 'ping',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'golden_horseshoes',
              bannerApplyToCard: false,
            })
          }
          className="rounded-full bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/50 text-rose-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🎀 Champion
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'rune_ring',
              color: '#38BDF8',
              secondaryColor: '#F59E0B',
              statusEffect: 'pulse',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'rune_magic',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-indigo-600/25 hover:bg-indigo-600/40 border border-amber-400/50 text-amber-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          ᛟ Runen-Meister
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'flames',
              color: '#FF4500',
              secondaryColor: '#FDE047',
              statusEffect: 'ping',
              nameEffect: 'gradient',
              intensity: 'intense',
              bannerEffect: 'fire_embers',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-orange-600/25 hover:bg-orange-600/40 border border-orange-400/50 text-orange-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🔥 Inferno
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'matrix',
              color: '#22C55E',
              secondaryColor: '#BBF7D0',
              statusEffect: 'blink',
              nameEffect: 'glow',
              intensity: 'intense',
              bannerEffect: 'binary_rain',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          01 Binär
        </button>
      </div>

      {/* 1. KOMPAKTE AVATAR-EFFEKTE MIT KATEGORIE-FILTERN */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9CA7B8] flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            <span>1. Profilbild-Effekt ({AVATAR_EFFECT_PRESETS.length - 1} Effekte)</span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {AVATAR_EFFECT_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-extrabold border transition ${
                    active
                      ? 'bg-[#1473e6] text-white border-[#38BDF8]'
                      : 'bg-white/5 border-white/10 text-[#B5C0D0] hover:bg-white/10'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5">
          {visiblePresets.map((preset) => {
            const active = cfg.effect === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => selectEffect(preset.id)}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-[#38BDF8] bg-[#1473e6]/30 ring-1 ring-[#38BDF8] shadow-sm'
                    : preset.isNew
                    ? 'border-pink-400/40 bg-pink-500/[0.08] hover:bg-white/10'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[9.5px] font-extrabold truncate ${
                      preset.isNew ? 'text-pink-300' : 'text-white/85'
                    }`}
                  >
                    {preset.badge}
                  </span>
                  {active && <Check className="h-3 w-3 text-[#38BDF8] shrink-0" />}
                </div>
                <div className="text-[11.5px] font-bold text-white mt-0.5 truncate">
                  {preset.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. KOMPAKTE PROFIL-HINTERGRÜNDE */}
      <div className="rounded-xl bg-white/5 border border-indigo-400/30 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>2. Profil-Hintergrund (Chat, Profil &amp; Team-Kachel)</span>
          </div>
          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-sky-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.bannerApplyToCard)}
              onChange={(e) =>
                onChange({ ...cfg, bannerApplyToCard: e.target.checked })
              }
              className="h-4 w-4 accent-sky-500"
            />
            <span>Dezent auf ganze Karte legen</span>
          </label>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-1.5">
          {PROFILE_BANNER_EFFECT_OPTIONS.map((opt) => {
            const active = (cfg.bannerEffect || 'none') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.description}
                onClick={() =>
                  onChange({ ...cfg, bannerEffect: opt.id as ProfileBannerEffectType })
                }
                className={`relative rounded-xl border overflow-hidden text-left transition ${
                  active
                    ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/60 shadow-md'
                    : opt.isNew
                    ? 'border-pink-400/45 hover:border-pink-300'
                    : 'border-white/15 hover:border-white/40'
                }`}
              >
                <div className="relative h-8 w-full overflow-hidden">
                  <ProfileBannerEffect
                    effect={{
                      ...cfg,
                      bannerEffect: opt.id,
                    }}
                    accentColor={cfg.color}
                  />
                  {active && (
                    <span className="absolute top-1 right-1 h-3.5 w-3.5 rounded-full bg-[#1473e6] text-white flex items-center justify-center shadow">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="px-1.5 py-1 bg-[#12161E]">
                  <div className="text-[10px] font-extrabold text-white truncate">
                    {opt.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. FARBEN, STÄRKE, STATUS-LEUCHTE & NAMENS-SCHIMMER */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-5 rounded-xl bg-white/5 border border-white/10 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9CA7B8] flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-pink-400" />
              <span>3. Farben &amp; Stärke</span>
            </div>
            <div className="flex items-center gap-1">
              {INTENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...cfg, intensity: opt.id as AvatarEffectIntensity })
                  }
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold border transition ${
                    cfg.intensity === opt.id
                      ? 'bg-[#1473e6] text-white border-[#38BDF8]'
                      : 'bg-white/5 border-white/15 text-[#B5C0D0] hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {currentPreset.palettes.map((pal) => {
              const match =
                cfg.color.toUpperCase() === pal.color.toUpperCase() &&
                (cfg.secondaryColor || '').toUpperCase() === pal.secondary.toUpperCase();
              return (
                <button
                  key={pal.name}
                  type="button"
                  onClick={() =>
                    onChange({ ...cfg, color: pal.color, secondaryColor: pal.secondary })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold transition ${
                    match
                      ? 'border-white bg-white/15 text-white shadow-sm'
                      : 'border-white/15 bg-black/25 text-[#CBD5E1] hover:border-white/40'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/30"
                    style={{
                      background: `linear-gradient(135deg, ${pal.color}, ${pal.secondary})`,
                    }}
                  />
                  <span>{pal.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D0D8E4]">
              <span>Haupt:</span>
              <input
                type="color"
                value={cfg.color}
                onChange={(e) => onChange({ ...cfg, color: e.target.value.toUpperCase() })}
                className="h-6 w-8 rounded cursor-pointer border border-white/25 bg-transparent"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D0D8E4]">
              <span>Akzent:</span>
              <input
                type="color"
                value={cfg.secondaryColor || cfg.color}
                onChange={(e) =>
                  onChange({ ...cfg, secondaryColor: e.target.value.toUpperCase() })
                }
                className="h-6 w-8 rounded cursor-pointer border border-white/25 bg-transparent"
              />
            </label>
          </div>
        </div>

        <div className="xl:col-span-4 rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9CA7B8]">
            4. Status-Leuchte (LED)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STATUS_LIGHT_OPTIONS.map((opt) => {
              const active = cfg.statusEffect === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.desc}
                  onClick={() =>
                    onChange({ ...cfg, statusEffect: opt.id as StatusLightEffectType })
                  }
                  className={`rounded-lg border px-2 py-1.5 text-left transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-black/20 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <div className="text-[11px] font-bold truncate">{opt.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-3 rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9CA7B8]">
            5. Namens-Schimmer
          </div>
          <div className="space-y-1.5">
            {NAME_EFFECT_OPTIONS.map((opt) => {
              const active = (cfg.nameEffect || 'none') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.desc}
                  onClick={() =>
                    onChange({ ...cfg, nameEffect: opt.id as NameStyleEffectType })
                  }
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-left transition flex items-center justify-between gap-2 ${
                    active
                      ? 'border-[#38BDF8] bg-[#1473e6]/25 text-white'
                      : 'border-white/10 bg-black/20 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <span className="text-[11px] font-bold">{opt.label}</span>
                  {active && <Check className="h-3.5 w-3.5 text-[#38BDF8] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
