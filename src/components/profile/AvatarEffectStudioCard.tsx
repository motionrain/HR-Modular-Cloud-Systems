'use client';

import React, { useState } from 'react';
import {
  Check,
  Crown,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  AvatarEffectIntensity,
  AvatarEffectType,
  NameStyleEffectType,
  ProfileBannerEffectType,
  StatusLightEffectType,
  UserAvatarEffectConfig,
} from '@/types';
import {
  AVATAR_EFFECT_PRESETS,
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
}

export function AvatarEffectStudioCard({
  avatarUrl,
  displayName,
  status,
  value,
  onChange,
  onQuickSave,
  saving = false,
}: Props) {
  const [darkStage, setDarkStage] = useState(true);
  const cfg = normalizeAvatarEffectConfig(value);
  const currentPreset =
    AVATAR_EFFECT_PRESETS.find((p) => p.id === cfg.effect) || AVATAR_EFFECT_PRESETS[0];
  const styledName = getStyledNameProps(cfg);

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
    <div className="rounded-2xl bg-gradient-to-br from-[#232732] via-[#1D212B] to-[#171A22] text-[#F2F4F8] border-2 border-indigo-500/50 p-5 shadow-lg space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                Admin-Style Studio V2 (16 Effekte &amp; Profil-Hintergrund)
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/25 text-indigo-200 border border-indigo-400/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                <Crown className="h-3 w-3 text-amber-300" /> Admin-Exklusiv
              </span>
            </div>
            <p className="text-xs text-[#A8B2C2] mt-0.5">
              Realistische Flammen &amp; Gabel-Blitze, echter Binärcode-Regen (0/1), Runen-Rad, 6 brandneue Effekte sowie animierte Hintergründe beim Klick auf dein Profil.
            </p>
          </div>
        </div>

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
      </div>

      {/* LIVE-VORSCHAU BUEHNE: Profilkarte mit Banner + Chat-Avatar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        {/* Echte Profilkarten-Vorschau inkl. Banner-Hintergrund */}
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
          <div className="relative px-4 -mt-10 pb-4 flex items-end justify-between gap-3">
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
                    ADMIN
                  </span>
                </div>
                <div className="text-[11px] opacity-75 truncate">
                  Profil-Vorschau (beim Klick im Chat)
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
              {darkStage ? 'Hell testen' : 'Dunkel testen'}
            </button>
          </div>
        </div>

        {/* Grosse Einzel- & Chat-Vorschau */}
        <div
          className={`xl:col-span-5 rounded-2xl border p-4 flex items-center justify-center gap-5 transition ${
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
                <div className="text-[10.5px] opacity-70 truncate">Hallo Team!</div>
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
          className="rounded-full bg-sky-600/25 hover:bg-sky-600/40 border border-amber-400/50 text-amber-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          ᛟ Runen-Meister
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'nordic_compass',
              color: '#F59E0B',
              secondaryColor: '#38BDF8',
              statusEffect: 'ping',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'rune_magic',
              bannerApplyToCard: false,
            })
          }
          className="rounded-full bg-amber-600/25 hover:bg-amber-600/40 border border-sky-400/50 text-amber-100 px-2.5 py-1 text-[11px] font-bold transition"
        >
          ᛉ Vegvisir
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
              effect: 'lightning',
              color: '#06B6D4',
              secondaryColor: '#E0F2FE',
              statusEffect: 'strobe',
              nameEffect: 'glow',
              intensity: 'intense',
              bannerEffect: 'thunder_storm',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-400/50 text-cyan-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          ⚡ Gewittergott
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
          01 Binär-Sturm
        </button>
        <button
          type="button"
          onClick={() =>
            applyCombo({
              effect: 'black_hole',
              color: '#F97316',
              secondaryColor: '#A855F7',
              statusEffect: 'pulse',
              nameEffect: 'gradient',
              intensity: 'normal',
              bannerEffect: 'starfield',
              bannerApplyToCard: true,
            })
          }
          className="rounded-full bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/50 text-violet-200 px-2.5 py-1 text-[11px] font-bold transition"
        >
          🕳️ Schwarzes Loch
        </button>
      </div>

      {/* 1. AVATAR-RAHMEN EFFEKT WAEHLEN (16 animierte Effekte + Standard) */}
      <div className="space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#9CA7B8] flex items-center gap-1.5">
          <Zap className="h-3.5 w-3.5 text-amber-400" />
          <span>1. Animierter Profilbild-Effekt (16 Effekte)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {AVATAR_EFFECT_PRESETS.map((preset) => {
            const active = cfg.effect === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectEffect(preset.id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-[#38BDF8] bg-[#1473e6]/25 ring-1 ring-[#38BDF8] shadow-sm'
                    : preset.isNew
                    ? 'border-amber-400/35 bg-amber-500/[0.06] hover:bg-white/10'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[10px] font-extrabold ${
                      preset.isNew ? 'text-amber-300' : 'text-white/90'
                    }`}
                  >
                    {preset.badge}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-[#38BDF8]" />}
                </div>
                <div className="text-xs font-bold text-white mt-1 truncate">{preset.label}</div>
                <div className="text-[10px] text-[#9CA7B8] mt-0.5 line-clamp-2 leading-snug">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. PROFIL-HINTERGRUND (BANNER BEIM KLICK AUF DEN ADMIN) */}
      <div className="rounded-xl bg-white/5 border border-indigo-400/35 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>2. Profil-Hintergrund (wenn man auf dein Profil klickt)</span>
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
            <span>Dezent auf ganze Profilkarte legen</span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {PROFILE_BANNER_EFFECT_OPTIONS.map((opt) => {
            const active = (cfg.bannerEffect || 'none') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onChange({ ...cfg, bannerEffect: opt.id as ProfileBannerEffectType })
                }
                className={`relative rounded-xl border overflow-hidden text-left transition ${
                  active
                    ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/60 shadow-md'
                    : 'border-white/15 hover:border-white/40'
                }`}
              >
                <div className="relative h-10 w-full overflow-hidden">
                  <ProfileBannerEffect
                    effect={{
                      ...cfg,
                      bannerEffect: opt.id,
                    }}
                    accentColor={cfg.color}
                  />
                  {active && (
                    <span className="absolute top-1 right-1 h-4 w-4 rounded-full bg-[#1473e6] text-white flex items-center justify-center shadow">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <div className="px-2 py-1.5 bg-[#12161E]">
                  <div className="text-[10.5px] font-extrabold text-white truncate">
                    {opt.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. FARBEN & STAERKE */}
      <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9CA7B8] flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-pink-400" />
            <span>3. Effekt-Farben &amp; Stärke (für Rahmen &amp; Hintergrund)</span>
          </div>

          <div className="flex items-center gap-1">
            {INTENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onChange({ ...cfg, intensity: opt.id as AvatarEffectIntensity })
                }
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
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

        <div className="flex flex-wrap gap-1.5">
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
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  match
                    ? 'border-white bg-white/15 text-white shadow-sm'
                    : 'border-white/15 bg-black/25 text-[#CBD5E1] hover:border-white/40'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/30"
                  style={{
                    background: `linear-gradient(135deg, ${pal.color}, ${pal.secondary})`,
                  }}
                />
                <span>{pal.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#D0D8E4]">
            <span>Hauptfarbe:</span>
            <input
              type="color"
              value={cfg.color}
              onChange={(e) => onChange({ ...cfg, color: e.target.value.toUpperCase() })}
              className="h-7 w-10 rounded cursor-pointer border border-white/25 bg-transparent"
            />
            <span className="font-mono text-[11px] opacity-75">{cfg.color}</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#D0D8E4]">
            <span>Akzent- / Funkenfarbe:</span>
            <input
              type="color"
              value={cfg.secondaryColor || cfg.color}
              onChange={(e) =>
                onChange({ ...cfg, secondaryColor: e.target.value.toUpperCase() })
              }
              className="h-7 w-10 rounded cursor-pointer border border-white/25 bg-transparent"
            />
            <span className="font-mono text-[11px] opacity-75">
              {cfg.secondaryColor || cfg.color}
            </span>
          </label>
        </div>
      </div>

      {/* 4. STATUS-LEUCHTE & NAMENS-SCHIMMER */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9CA7B8]">
            4. Status-Leuchte (Online-LED)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {STATUS_LIGHT_OPTIONS.map((opt) => {
              const active = cfg.statusEffect === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...cfg, statusEffect: opt.id as StatusLightEffectType })
                  }
                  className={`rounded-xl border p-2 text-left transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-black/20 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10px] opacity-75">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9CA7B8]">
            5. Namens-Schimmer (Chat &amp; Profil)
          </div>
          <div className="space-y-1.5">
            {NAME_EFFECT_OPTIONS.map((opt) => {
              const active = (cfg.nameEffect || 'none') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...cfg, nameEffect: opt.id as NameStyleEffectType })
                  }
                  className={`w-full rounded-xl border p-2.5 text-left transition flex items-center justify-between gap-2 ${
                    active
                      ? 'border-[#38BDF8] bg-[#1473e6]/25 text-white'
                      : 'border-white/10 bg-black/20 text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[10px] opacity-75">{opt.desc}</div>
                  </div>
                  {active && <Check className="h-4 w-4 text-[#38BDF8] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
