'use client';

import React, { useId } from 'react';
import { UserAvatarEffectConfig } from '@/types';
import { getInitials } from '@/lib/format';
import { normalizeAvatarEffectConfig } from '@/lib/avatar-effects';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface UserAvatarProps {
  avatarUrl?: string | null;
  displayName: string;
  size?: UserAvatarSize;
  shape?: 'circle' | 'rounded';
  effect?: UserAvatarEffectConfig | null;
  showStatusDot?: boolean;
  status?: string;
  online?: boolean;
  isAbsent?: boolean;
  ringBgClass?: string;
  fallbackBgClass?: string;
  fallbackStyle?: React.CSSProperties;
  className?: string;
}

const SIZE_MAP: Record<
  UserAvatarSize,
  { box: string; text: string; dot: string; dotOffset: string; crown: string; isCompact: boolean }
> = {
  xs: { box: 'h-7 w-7', text: 'text-[10px]', dot: 'h-2 w-2', dotOffset: '-bottom-0.5 -right-0.5', crown: 'h-3 w-4 -top-2', isCompact: true },
  sm: { box: 'h-8 w-8', text: 'text-[11px]', dot: 'h-2.5 w-2.5', dotOffset: '-bottom-0.5 -right-0.5', crown: 'h-3.5 w-5 -top-2.5', isCompact: true },
  md: { box: 'h-9 w-9', text: 'text-xs', dot: 'h-3 w-3', dotOffset: '-bottom-0.5 -right-0.5', crown: 'h-4 w-5 -top-2.5', isCompact: true },
  lg: { box: 'h-10 w-10', text: 'text-xs', dot: 'h-3 w-3', dotOffset: '-bottom-0.5 -right-0.5', crown: 'h-4 w-6 -top-3', isCompact: false },
  xl: { box: 'h-12 w-12', text: 'text-sm', dot: 'h-3.5 w-3.5', dotOffset: '-bottom-0.5 -right-0.5', crown: 'h-5 w-7 -top-3.5', isCompact: false },
  '2xl': { box: 'h-24 w-24 sm:h-28 sm:w-28', text: 'text-3xl', dot: 'h-5 w-5 sm:h-6 sm:w-6', dotOffset: 'bottom-0.5 right-0.5', crown: 'h-8 w-11 -top-6', isCompact: false },
};

const STATUS_DOT_BG: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  dnd: 'bg-rose-500',
  invisible: 'bg-neutral-500',
};

const STATUS_HEX: Record<string, string> = {
  online: '#10b981',
  away: '#fbbf24',
  dnd: '#f43f5e',
  invisible: '#737373',
};

// 10 dichte reine 0/1-Kolonnen fuer den straemenden Binaercode-Regen im Avatar
const AVATAR_BINARY_COLUMNS: Array<{
  left: string;
  chars: string[];
  cls: string;
  delay: string;
  dur: string;
  opacity: number;
}> = [
  { left: '2%', chars: ['1', '0', '1', '1', '0', '0', '1', '0', '1'], cls: 'hr-fx-bin-a', delay: '0s', dur: '1.75s', opacity: 0.92 },
  { left: '12%', chars: ['0', '1', '0', '0', '1', '1', '0', '1', '0'], cls: 'hr-fx-bin-b', delay: '-0.8s', dur: '2.25s', opacity: 0.72 },
  { left: '22%', chars: ['1', '1', '0', '1', '0', '1', '1', '0', '1'], cls: 'hr-fx-bin-c', delay: '-0.3s', dur: '1.55s', opacity: 0.56 },
  { left: '33%', chars: ['0', '0', '1', '0', '1', '0', '0', '1', '1'], cls: 'hr-fx-bin-d', delay: '-1.2s', dur: '2.4s', opacity: 0.42 },
  { left: '44%', chars: ['1', '0', '1', '0', '0', '1', '1', '0', '0'], cls: 'hr-fx-bin-a', delay: '-0.5s', dur: '2.05s', opacity: 0.36 },
  { left: '55%', chars: ['0', '1', '1', '0', '1', '0', '1', '1', '0'], cls: 'hr-fx-bin-b', delay: '-1.5s', dur: '1.85s', opacity: 0.38 },
  { left: '66%', chars: ['1', '0', '0', '1', '1', '0', '0', '1', '0'], cls: 'hr-fx-bin-c', delay: '-0.2s', dur: '2.35s', opacity: 0.5 },
  { left: '76%', chars: ['0', '1', '0', '1', '0', '1', '0', '0', '1'], cls: 'hr-fx-bin-d', delay: '-0.95s', dur: '1.65s', opacity: 0.72 },
  { left: '86%', chars: ['1', '1', '0', '0', '1', '0', '1', '0', '1'], cls: 'hr-fx-bin-a', delay: '-1.4s', dur: '2.0s', opacity: 0.9 },
  { left: '94%', chars: ['0', '1', '1', '1', '0', '1', '0', '1', '0'], cls: 'hr-fx-bin-b', delay: '-0.6s', dur: '1.45s', opacity: 0.85 },
];

export function getStyledNameProps(effect?: UserAvatarEffectConfig | null): {
  className: string;
  style?: React.CSSProperties;
} {
  if (!effect || !effect.nameEffect || effect.nameEffect === 'none') {
    return { className: '' };
  }
  const cfg = normalizeAvatarEffectConfig(effect);
  const c1 = cfg.color;
  const c2 = cfg.secondaryColor || cfg.color;

  if (cfg.nameEffect === 'gradient') {
    return {
      className: 'hr-name-gradient',
      style: {
        backgroundImage: `linear-gradient(90deg, ${c1}, ${c2}, ${c1})`,
      },
    };
  }
  if (cfg.nameEffect === 'glow') {
    return {
      className: '',
      style: {
        textShadow: `0 0 8px ${c1}AA, 0 0 16px ${c2}66`,
      },
    };
  }
  return { className: '' };
}

export function UserAvatar({
  avatarUrl,
  displayName,
  size = 'md',
  shape = 'circle',
  effect,
  showStatusDot = false,
  status = 'online',
  online = true,
  isAbsent = false,
  ringBgClass = 'ring-[#E2E2E2] dark:ring-[#23262C]',
  fallbackBgClass = 'bg-[#2E3238] text-white',
  fallbackStyle,
  className = '',
}: UserAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const sz = SIZE_MAP[size];
  const cfg = effect ? normalizeAvatarEffectConfig(effect) : null;
  const fx = cfg?.effect || 'none';
  const c1 = cfg?.color || '#FF4500';
  const c2 = cfg?.secondaryColor || '#FDE047';
  const intensity = cfg?.intensity || 'normal';
  const glowScale = intensity === 'subtle' ? 0.58 : intensity === 'intense' ? 1.32 : 1;
  const radiusCls = shape === 'rounded' ? 'rounded-xl' : 'rounded-full';

  const effectiveStatusEffect = online && !isAbsent ? cfg?.statusEffect || 'solid' : 'solid';
  const dotBg = isAbsent
    ? 'bg-rose-600'
    : online
    ? STATUS_DOT_BG[status] || 'bg-emerald-500'
    : 'bg-neutral-500';
  const dotHex = isAbsent
    ? '#e11d48'
    : online
    ? STATUS_HEX[status] || '#10b981'
    : '#737373';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sz.box} ${className}`}
    >
      {/* ================================================================
          1. REALISTISCHE MEHRSCHICHTIGE FLAMMEN + GLUT-FUNKEN
         ================================================================ */}
      {fx === 'flames' && (
        <>
          {/* Weiche Hitzeglut-Aura hinter dem Bild */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[7px] rounded-full hr-fx-heat-glow"
            style={{
              background: `radial-gradient(circle at 50% 62%, ${c2}AA 0%, ${c1}CC 46%, ${c1}44 72%, transparent 86%)`,
              filter: `blur(${Math.round(5 * glowScale)}px)`,
              opacity: Math.min(1, 0.9 * glowScale),
            }}
          />

          {/* 3 unabhaengig lodernde SVG-Flammen-Schichten (Hinten, Mitte, Heisser Kern) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 140 150"
            className="pointer-events-none absolute -left-[26%] -right-[26%] -top-[42%] -bottom-[18%] w-[152%] h-[160%] overflow-visible"
            style={{ filter: `drop-shadow(0 0 ${Math.round(5 * glowScale)}px ${c1})` }}
          >
            <defs>
              <linearGradient id={`flBack_${uid}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor={c1} stopOpacity="1" />
                <stop offset="55%" stopColor={c1} stopOpacity="0.88" />
                <stop offset="92%" stopColor={c2} stopOpacity="0.45" />
                <stop offset="100%" stopColor={c2} stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`flMid_${uid}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor={c1} stopOpacity="0.98" />
                <stop offset="48%" stopColor={c2} stopOpacity="0.95" />
                <stop offset="88%" stopColor="#FFFFFF" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={`flCore_${uid}`} cx="50%" cy="62%" r="48%">
                <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="84%" stopColor="#FFFFFF" stopOpacity="0.85" />
                <stop offset="94%" stopColor={c2} stopOpacity="0.9" />
                <stop offset="100%" stopColor={c1} stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Aeussere hochzüngelnde Flammenwand */}
            <path
              className="hr-fx-fire-back"
              fill={`url(#flBack_${uid})`}
              d="M70 4 C76 22 65 27 77 42 C85 31 90 19 88 12 C100 26 95 41 106 47 C115 38 119 28 116 20 C128 36 125 58 118 70 C131 82 128 106 113 118 C103 132 87 139 70 139 C53 139 37 132 27 118 C12 106 9 82 22 70 C15 58 12 36 24 20 C21 28 25 38 34 47 C45 41 40 26 52 12 C50 19 55 31 63 42 C75 27 64 22 70 4 Z"
            />

            {/* Mittlere schnelle zuckende Zungen */}
            <path
              className="hr-fx-fire-mid"
              fill={`url(#flMid_${uid})`}
              d="M70 18 C75 31 84 26 83 41 C93 33 102 25 101 44 C112 52 118 65 113 79 C121 90 116 111 102 121 C92 131 81 134 70 134 C59 134 48 131 38 121 C24 111 19 90 27 79 C22 65 28 52 39 44 C38 25 47 33 57 41 C56 26 65 31 70 18 Z"
            />

            {/* Heisser weisser Feuerkranz direkt am Avatar-Rand */}
            <circle cx="70" cy="86" r="52" fill={`url(#flCore_${uid})`} className="hr-fx-fire-core" />
          </svg>

          {/* Scharfer glutheisser Innenrand */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2.5px] rounded-full hr-fx-fire-core z-10"
            style={{
              boxShadow: `0 0 ${Math.round(8 * glowScale)}px ${c2}, inset 0 0 6px ${c1}`,
              border: `1.5px solid ${c2}`,
            }}
          />

          {/* Zusaetzliche kleine Flammenzungen oben vorne fuer Tiefe */}
          {!sz.isCompact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 left-[22%] h-2 w-2 rounded-full hr-fx-ember-a z-30"
                style={{ backgroundColor: '#FFFFFF', boxShadow: `0 0 6px ${c2}, 0 0 12px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 right-[20%] h-1.5 w-1.5 rounded-full hr-fx-ember-b z-30"
                style={{ backgroundColor: c2, boxShadow: `0 0 7px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 h-1.5 w-1.5 rounded-full hr-fx-ember-c z-30"
                style={{ backgroundColor: '#FFFFFF', boxShadow: `0 0 8px ${c2}, 0 0 14px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-[8%] h-1 w-1 rounded-full hr-fx-ember-d z-30"
                style={{ backgroundColor: c2, boxShadow: `0 0 6px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 right-[8%] h-1 w-1 rounded-full hr-fx-ember-e z-30"
                style={{ backgroundColor: c1, boxShadow: `0 0 6px ${c2}` }}
              />
            </>
          )}
        </>
      )}

      {/* ================================================================
          2. REALISTISCHE VERZWEIGTE TESLA-BLITZE (Doppel-Stroke-Plasma)
         ================================================================ */}
      {fx === 'lightning' && (
        <>
          {/* Pulsierende Hochspannungs-Corona */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4px] rounded-full hr-fx-electric-ring"
            style={{
              boxShadow: `0 0 ${Math.round(14 * glowScale)}px ${c1}, 0 0 ${Math.round(22 * glowScale)}px ${c1}66, inset 0 0 8px ${c2}`,
              border: `2px solid ${c1}`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 140 140"
            className="pointer-events-none absolute -inset-[26%] w-[152%] h-[152%] overflow-visible z-20"
          >
            {/* Cluster 1: Oben rechts Hauptblitz + 2 Gabeln */}
            <g className="hr-fx-bolt-1" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M74 6 L81 19 L72 24 L84 37 L77 45 M81 19 L93 21 M84 37 L96 34"
                stroke={c1}
                strokeWidth="5.2"
                opacity="0.55"
                style={{ filter: `blur(2px)` }}
              />
              <path
                d="M74 6 L81 19 L72 24 L84 37 L77 45"
                stroke={c2}
                strokeWidth="2.1"
              />
              <path d="M81 19 L93 21 M84 37 L96 34" stroke={c2} strokeWidth="1.2" />
            </g>

            {/* Cluster 2: Rechts unten Entladung */}
            <g className="hr-fx-bolt-2" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M132 76 L118 82 L123 91 L107 98 L98 94 M118 82 L119 69 M107 98 L108 111"
                stroke={c1}
                strokeWidth="4.8"
                opacity="0.55"
                style={{ filter: `blur(2px)` }}
              />
              <path
                d="M132 76 L118 82 L123 91 L107 98 L98 94"
                stroke="#FFFFFF"
                strokeWidth="1.9"
              />
              <path d="M118 82 L119 69 M107 98 L108 111" stroke={c2} strokeWidth="1.1" />
            </g>

            {/* Cluster 3: Links oben Doppelbogen */}
            <g className="hr-fx-bolt-3" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M12 42 L26 48 L21 57 L36 62 L44 57 M26 48 L28 34 M21 57 L12 64"
                stroke={c1}
                strokeWidth="4.8"
                opacity="0.55"
                style={{ filter: `blur(2px)` }}
              />
              <path
                d="M12 42 L26 48 L21 57 L36 62 L44 57"
                stroke={c2}
                strokeWidth="2.0"
              />
              <path d="M26 48 L28 34 M21 57 L12 64" stroke="#FFFFFF" strokeWidth="1.1" />
            </g>

            {/* Cluster 4: Unten links Gabelblitz + kleiner Lichtbogen oben */}
            <g className="hr-fx-bolt-4" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M36 128 L46 115 L39 108 L52 96 L60 100 M46 115 L58 118"
                stroke={c1}
                strokeWidth="4.8"
                opacity="0.55"
                style={{ filter: `blur(2px)` }}
              />
              <path d="M36 128 L46 115 L39 108 L52 96 L60 100" stroke="#FFFFFF" strokeWidth="1.8" />
              <path d="M46 115 L58 118" stroke={c2} strokeWidth="1.1" />
              <path d="M42 22 L54 15 L63 23 L74 14" stroke={c1} strokeWidth="3.5" opacity="0.5" />
              <path d="M42 22 L54 15 L63 23 L74 14" stroke={c2} strokeWidth="1.5" />
            </g>
          </svg>
        </>
      )}

      {/* ================================================================
          3. DICHTER BINÄRCODE-REGEN (Nur echte 0 & 1 Kolonnen!)
         ================================================================ */}
      {fx === 'matrix' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3.5px] rounded-full"
            style={{
              border: `2px solid ${c1}`,
              boxShadow: `0 0 ${Math.round(14 * glowScale)}px ${c1}DD, inset 0 0 8px ${c1}66`,
            }}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-[4px] ${radiusCls} overflow-hidden z-20`}
          >
            {(sz.isCompact ? AVATAR_BINARY_COLUMNS.filter((_, idx) => idx % 2 === 0) : AVATAR_BINARY_COLUMNS).map(
              (col, ci) => (
                <span
                  key={`bcol_${ci}`}
                  className={`absolute top-0 flex flex-col items-center font-mono font-black leading-[1.0] ${col.cls}`}
                  style={{
                    left: col.left,
                    animationDelay: col.delay,
                    animationDuration: col.dur,
                    opacity: Math.min(1, col.opacity * glowScale),
                    fontSize: sz.isCompact ? '6.5px' : size === '2xl' ? '10.5px' : '7.5px',
                  }}
                >
                  {col.chars.map((digit, di) => {
                    const isLead = di === col.chars.length - 1;
                    const isTail = di < 2;
                    return (
                      <span
                        key={di}
                        style={{
                          color: isLead ? '#FFFFFF' : di >= col.chars.length - 3 ? c2 : c1,
                          opacity: isLead ? 1 : isTail ? 0.35 : 0.85,
                          textShadow: isLead
                            ? `0 0 6px #FFFFFF, 0 0 10px ${c1}`
                            : `0 0 4px ${c1}`,
                        }}
                      >
                        {digit}
                      </span>
                    );
                  })}
                </span>
              )
            )}
          </span>
        </>
      )}

      {/* ================================================================
          4. RUNEN-RAD & MYSTIK (Favorit — unveraendert erhalten!)
         ================================================================ */}
      {fx === 'rune_ring' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              border: `1.5px solid ${c1}BB`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}99, inset 0 0 6px ${c2}66`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 140 140"
            className="pointer-events-none absolute -inset-[20%] w-[140%] h-[140%] hr-fx-spin-slow z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 3px ${c1})` }}
          >
            <defs>
              <path
                id={`rn_${uid}`}
                d="M 70, 70 m -56, 0 a 56,56 0 1,1 112,0 a 56,56 0 1,1 -112,0"
              />
            </defs>
            <circle cx="70" cy="70" r="62" fill="none" stroke={c2} strokeWidth="1" strokeDasharray="3 5" opacity="0.65" />
            <text
              fill={c2}
              fontSize="11"
              fontWeight="800"
              letterSpacing="5.5"
              opacity={intensity === 'subtle' ? 0.72 : 0.95}
            >
              <textPath href={`#rn_${uid}`}>
                ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ ᛏ ᛒ ᛖ ᛗ ᛚ ᛜ ᛞ ᛟ
              </textPath>
            </text>
          </svg>
        </>
      )}

      {/* ================================================================
          5. NEU: VEGVISIR / NORDISCHER RUNEN-KOMPASS
         ================================================================ */}
      {fx === 'nordic_compass' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3.5px] rounded-full"
            style={{
              border: `1.5px solid ${c1}CC`,
              boxShadow: `0 0 ${Math.round(13 * glowScale)}px ${c1}AA, inset 0 0 8px ${c2}55`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 140 140"
            className="pointer-events-none absolute -inset-[22%] w-[144%] h-[144%] hr-fx-spin-vslow z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 3px ${c1})` }}
          >
            <circle cx="70" cy="70" r="64" fill="none" stroke={c1} strokeWidth="1.2" opacity="0.7" />
            <circle cx="70" cy="70" r="56" fill="none" stroke={c2} strokeWidth="1.1" strokeDasharray="4 4" opacity="0.75" />
            {/* 8 stilisierte Vegvisir-Kompass-Speichen mit Kreuzspitzen */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 70 70)`}>
                <line x1="70" y1="16" x2="70" y2="2" stroke={c1} strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M65 8 L70 2 L75 8 M66 13 L74 13"
                  fill="none"
                  stroke={c2}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}
          </svg>
        </>
      )}

      {/* ================================================================
          6. NEU: SCHWARZES LOCH (Ereignishorizont & Akkretionsscheibe)
         ================================================================ */}
      {fx === 'black_hole' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[6px] rounded-full hr-fx-spin-med"
            style={{
              background: `conic-gradient(from 0deg, ${c1}, ${c2}, #00000000, ${c1}, #FFFFFF88, ${c2}, ${c1})`,
              filter: `blur(${Math.round(3 * glowScale)}px)`,
              opacity: 0.9,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[26%] rounded-full hr-fx-blackhole-disk z-20"
            style={{
              border: `3.5px solid ${c1}`,
              boxShadow: `0 0 14px ${c1}, inset 0 0 10px ${c2}`,
              borderTopColor: '#FFFFFF',
              borderBottomColor: c2,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2px] rounded-full z-10"
            style={{
              border: '2px solid #090A0F',
              boxShadow: `0 0 8px ${c2}`,
            }}
          />
        </>
      )}

      {/* ================================================================
          7. NEU: PLASMA-PORTAL (Gegenläufiger Sprungtor-Wirbel)
         ================================================================ */}
      {fx === 'plasma_vortex' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4.5px] rounded-full hr-fx-spin-fast"
            style={{
              background: `conic-gradient(from 0deg, ${c1}, transparent 22%, ${c2} 42%, transparent 65%, ${c1} 88%, transparent)`,
              filter: `blur(1.5px)`,
              boxShadow: `0 0 ${Math.round(14 * glowScale)}px ${c1}`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 130 130"
            className="pointer-events-none absolute -inset-[18%] w-[136%] h-[136%] hr-fx-spin-rev-fast z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 4px ${c2})` }}
          >
            <circle cx="65" cy="65" r="56" fill="none" stroke={c1} strokeWidth="2.8" strokeDasharray="20 12 8 10" strokeLinecap="round" />
            <circle cx="65" cy="65" r="50" fill="none" stroke={c2} strokeWidth="1.8" strokeDasharray="10 18 24 8" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* ================================================================
          8. NEU: SONNENFINSTERNIS (Totale Korona & Diamantring-Blitz)
         ================================================================ */}
      {fx === 'solar_eclipse' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[6px] rounded-full hr-fx-spin-slow"
            style={{
              background: `conic-gradient(from 0deg, ${c1}AA, transparent 15%, ${c1}CC 28%, transparent 45%, ${c2}DD 60%, transparent 74%, ${c1}AA)`,
              filter: `blur(${Math.round(3.5 * glowScale)}px)`,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2.5px] rounded-full z-10"
            style={{
              border: `2px solid ${c1}`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}, inset 0 0 6px #00000099`,
            }}
          />
          {/* Diamantring-Flare oben rechts */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -right-1 z-30 h-3.5 w-3.5 rounded-full hr-fx-eclipse-flare"
            style={{
              background: `radial-gradient(circle, #FFFFFF 0%, ${c2} 45%, ${c1} 75%, transparent 100%)`,
              boxShadow: `0 0 12px #FFFFFF, 0 0 20px ${c1}`,
            }}
          />
        </>
      )}

      {/* ================================================================
          9. NEU: HEX-KRAFTFELD (Sci-Fi Wabenschild)
         ================================================================ */}
      {fx === 'cyber_hex' && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[16%] w-[132%] h-[132%] hr-fx-spin-slow z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 4px ${c1})` }}
          >
            <polygon
              points="60,4 109,32 109,88 60,116 11,88 11,32"
              fill="none"
              stroke={c1}
              strokeWidth="2.4"
              strokeDasharray="18 7"
            />
            <polygon
              points="60,11 102,36 102,84 60,109 18,84 18,36"
              fill="none"
              stroke={c2}
              strokeWidth="1.2"
              opacity="0.8"
            />
          </svg>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-[2px] ${radiusCls} overflow-hidden z-20`}
          >
            <span
              className="absolute inset-x-0 h-2 hr-fx-hex-scan"
              style={{
                background: `linear-gradient(180deg, transparent, ${c2}CC, transparent)`,
                boxShadow: `0 0 8px ${c1}`,
              }}
            />
          </span>
        </>
      )}

      {/* ================================================================
          10. NEU: BLÜTEN- & FUNKEN-STURM (Sakura / Herbst / Kristall)
         ================================================================ */}
      {fx === 'sakura_petals' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              border: `1.5px solid ${c1}BB`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}88`,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1 left-[12%] h-2 w-3 rounded-full hr-fx-petal-a z-30"
            style={{ backgroundColor: c2, boxShadow: `0 0 6px ${c1}` }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1 right-[15%] h-2.5 w-2 rounded-full hr-fx-petal-b z-30"
            style={{ backgroundColor: c1, boxShadow: `0 0 6px ${c2}` }}
          />
          {!sz.isCompact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[12%] left-[48%] h-2 w-2.5 rounded-full hr-fx-petal-c z-30"
                style={{ backgroundColor: c2, boxShadow: `0 0 5px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[22%] right-[6%] h-1.5 w-2 rounded-full hr-fx-petal-a z-30"
                style={{ backgroundColor: '#FFFFFF', boxShadow: `0 0 6px ${c1}` }}
              />
            </>
          )}
        </>
      )}

      {/* ================================================================
          WEITERE BESTEHENDE EFFEKTE (Aurora, Cyber-Radar, Crown, Orbit, Frost, Neon)
         ================================================================ */}
      {fx === 'aurora' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[3.5px] rounded-full hr-fx-spin-med"
          style={{
            background: `conic-gradient(from 0deg, ${c1}, ${c2}, #38BDF8, #F472B6, ${c1})`,
            boxShadow: `0 0 ${Math.round(14 * glowScale)}px ${c1}99`,
          }}
        />
      )}

      {fx === 'cyber_radar' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4px] rounded-full hr-fx-spin-fast"
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, transparent 250deg, ${c1} 330deg, ${c2} 360deg)`,
              boxShadow: `0 0 ${Math.round(10 * glowScale)}px ${c1}88`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[12%] w-[124%] h-[124%] hr-fx-spin-rev z-20"
          >
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke={c2}
              strokeWidth="2.2"
              strokeDasharray="10 8 3 8"
              opacity="0.9"
            />
          </svg>
        </>
      )}

      {fx === 'royal_crown' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              background: `linear-gradient(135deg, ${c1}, ${c2}, ${c1})`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}AA`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 48 32"
            className={`pointer-events-none absolute left-1/2 z-30 hr-fx-crown ${sz.crown}`}
            style={{ filter: `drop-shadow(0 2px 4px ${c1}CC)` }}
          >
            <path
              d="M4 26 L8 9 L18 17 L24 4 L30 17 L40 9 L44 26 Z"
              fill={c1}
              stroke={c2}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="4" r="2.6" fill={c2} />
            <circle cx="8" cy="9" r="2.2" fill={c2} />
            <circle cx="40" cy="9" r="2.2" fill={c2} />
          </svg>
          {!sz.isCompact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 rounded-full hr-fx-sparkle-a z-30"
                style={{ backgroundColor: c2, boxShadow: `0 0 8px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 -left-1 h-1.5 w-1.5 rounded-full hr-fx-sparkle-b z-30"
                style={{ backgroundColor: '#ffffff', boxShadow: `0 0 8px ${c2}` }}
              />
            </>
          )}
        </>
      )}

      {fx === 'galaxy_orbit' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              border: `1.5px solid ${c1}88`,
              boxShadow: `0 0 ${Math.round(10 * glowScale)}px ${c1}66`,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[6px] rounded-full hr-fx-spin-fast z-20"
          >
            <span
              className="absolute top-0 left-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: c2, boxShadow: `0 0 10px ${c1}, 0 0 4px #ffffff` }}
            />
            <span
              className="absolute bottom-0 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full"
              style={{ backgroundColor: c1, boxShadow: `0 0 8px ${c2}` }}
            />
          </span>
        </>
      )}

      {fx === 'frost' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3.5px] rounded-full hr-fx-frost"
            style={{
              background: `linear-gradient(135deg, ${c2}, ${c1}, #ffffff, ${c1})`,
              boxShadow: `0 0 ${Math.round(13 * glowScale)}px ${c1}BB`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[14%] w-[128%] h-[128%] hr-fx-spin-slow z-20"
          >
            <g stroke={c2} strokeWidth="2" strokeLinecap="round" opacity="0.88">
              <path d="M60 2 L60 12 M56 7 L64 7" />
              <path d="M60 108 L60 118 M56 113 L64 113" />
              <path d="M2 60 L12 60 M7 56 L7 64" />
              <path d="M108 60 L118 60 M113 56 L113 64" />
              <path d="M18 18 L25 25" />
              <path d="M102 18 L95 25" />
              <path d="M18 102 L25 95" />
              <path d="M102 102 L95 95" />
            </g>
          </svg>
        </>
      )}

      {fx === 'neon_pulse' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              border: `2px solid ${c1}`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}CC`,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full hr-fx-neon-wave-a"
            style={{ border: `2px solid ${c2}` }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full hr-fx-neon-wave-b"
            style={{ border: `2px solid ${c1}` }}
          />
        </>
      )}

      {/* ================================================================
          NEU (v73): 6 PFERDE-, PONY- & EINHORN-EFFEKTE
         ================================================================ */}
      {fx === 'unicorn_horn' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4px] rounded-full hr-fx-spin-med"
            style={{
              background: `conic-gradient(from 0deg, ${c1}, #FDE047, #34D399, ${c2}, #C084FC, ${c1})`,
              boxShadow: `0 0 ${Math.round(14 * glowScale)}px ${c1}BB, 0 0 ${Math.round(20 * glowScale)}px ${c2}88`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 64 46"
            className={`pointer-events-none absolute left-1/2 z-30 hr-fx-unicorn ${
              size === '2xl'
                ? 'h-12 w-16 -top-9'
                : size === 'xl'
                ? 'h-7 w-10 -top-5'
                : size === 'lg'
                ? 'h-6 w-8 -top-4'
                : 'h-4 w-6 -top-3'
            }`}
            style={{ filter: `drop-shadow(0 0 5px ${c1})` }}
          >
            <defs>
              <linearGradient id={`uni_${uid}`} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor={c1} />
                <stop offset="50%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor={c2} />
              </linearGradient>
            </defs>
            <path d="M12 42 L18 22 L26 38 Z" fill="#FFFFFF" stroke={c1} strokeWidth="2" strokeLinejoin="round" />
            <path d="M16 38 L19 28 L23 37 Z" fill={c1} opacity="0.65" />
            <path d="M52 42 L46 22 L38 38 Z" fill="#FFFFFF" stroke={c2} strokeWidth="2" strokeLinejoin="round" />
            <path d="M48 38 L45 28 L41 37 Z" fill={c2} opacity="0.65" />
            <path d="M32 2 L24 38 L40 38 Z" fill={`url(#uni_${uid})`} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M27 28 L38 24 M28.5 20 L36.5 17 M30 12 L34.5 10" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
            <circle cx="32" cy="3" r="2.6" fill="#FFFFFF" />
          </svg>
          {!sz.isCompact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 -left-1.5 h-2 w-2 rounded-full hr-fx-sparkle-a z-30"
                style={{ backgroundColor: '#FEF08A', boxShadow: `0 0 8px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 -right-1.5 h-2 w-2 rounded-full hr-fx-sparkle-b z-30"
                style={{ backgroundColor: '#FFFFFF', boxShadow: `0 0 8px ${c2}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 -left-2 h-1.5 w-1.5 rounded-full hr-fx-sparkle-b z-30"
                style={{ backgroundColor: c2, boxShadow: `0 0 8px ${c1}` }}
              />
            </>
          )}
        </>
      )}

      {fx === 'golden_horseshoe' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              boxShadow: `0 0 ${Math.round(13 * glowScale)}px ${c1}BB, inset 0 0 6px ${c2}77`,
              border: `1.5px solid ${c1}99`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[16%] w-[132%] h-[132%] hr-fx-horseshoe z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 ${Math.round(5 * glowScale)}px ${c1})` }}
          >
            <defs>
              <linearGradient id={`hs_${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={c2} />
                <stop offset="50%" stopColor={c1} />
                <stop offset="100%" stopColor={c2} />
              </linearGradient>
            </defs>
            <path
              d="M 24 22 C 8 42 8 82 28 100 C 46 116 74 116 92 100 C 112 82 112 42 96 22"
              fill="none"
              stroke={`url(#hs_${uid})`}
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <g fill="#1E1B18" opacity="0.72">
              <circle cx="17" cy="52" r="1.7" />
              <circle cx="19" cy="70" r="1.7" />
              <circle cx="29" cy="90" r="1.7" />
              <circle cx="91" cy="90" r="1.7" />
              <circle cx="101" cy="70" r="1.7" />
              <circle cx="103" cy="52" r="1.7" />
            </g>
            <circle cx="24" cy="22" r="3" fill="#FFFFFF" className="hr-fx-sparkle-a" />
            <circle cx="96" cy="22" r="3" fill={c2} className="hr-fx-sparkle-b" />
          </svg>
        </>
      )}

      {fx === 'pegasus_wings' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full"
            style={{
              background: `linear-gradient(135deg, ${c1}, ${c2}, ${c1})`,
              boxShadow: `0 0 ${Math.round(13 * glowScale)}px ${c1}CC`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 60 80"
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -left-[46%] w-[56%] h-[88%] z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 5px ${c2})` }}
          >
            <g className="hr-fx-wing-left">
              <path
                d="M56 44 C42 20 20 8 4 14 C14 26 18 32 10 38 C22 42 26 48 16 54 C30 56 36 60 28 66 C42 64 52 56 56 44 Z"
                fill={c1}
                stroke={c2}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M52 44 C36 30 22 24 12 24 M50 48 C36 42 24 42 16 44" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.85" fill="none" />
            </g>
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 60 80"
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -right-[46%] w-[56%] h-[88%] z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 5px ${c2})` }}
          >
            <g className="hr-fx-wing-right">
              <path
                d="M4 44 C18 20 40 8 56 14 C46 26 42 32 50 38 C38 42 34 48 44 54 C30 56 24 60 32 66 C18 64 8 56 4 44 Z"
                fill={c1}
                stroke={c2}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M8 44 C24 30 38 24 48 24 M10 48 C24 42 36 42 44 44" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.85" fill="none" />
            </g>
          </svg>
        </>
      )}

      {fx === 'galloping_hooves' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3.5px] rounded-full"
            style={{
              border: `2px solid ${c1}`,
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}AA, inset 0 0 6px ${c2}66`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 140 140"
            className="pointer-events-none absolute -inset-[20%] w-[140%] h-[140%] hr-fx-spin-slow z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 3px ${c1})` }}
          >
            <circle cx="70" cy="70" r="61" fill="none" stroke={c2} strokeWidth="1.2" strokeDasharray="2 7" opacity="0.7" />
            {[0, 60, 120, 180, 240, 300].map((deg, idx) => (
              <g key={deg} transform={`rotate(${deg} 70 70)`}>
                <path
                  d="M66 13 C66 6 74 6 74 13"
                  fill="none"
                  stroke={idx % 2 === 0 ? c2 : c1}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <circle cx="70" cy="14" r="1.4" fill="#FFFFFF" opacity="0.85" />
              </g>
            ))}
          </svg>
        </>
      )}

      {fx === 'western_lasso' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4px] rounded-full"
            style={{
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}AA`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 130 130"
            className="pointer-events-none absolute -inset-[16%] w-[132%] h-[132%] hr-fx-spin-med z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 3px ${c1})` }}
          >
            <circle cx="65" cy="65" r="56" fill="none" stroke={c1} strokeWidth="4.5" />
            <circle cx="65" cy="65" r="56" fill="none" stroke={c2} strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round" />
            <circle cx="65" cy="9" r="5" fill={c1} stroke={c2} strokeWidth="1.8" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={`pointer-events-none absolute -top-1.5 -right-1.5 z-30 hr-fx-sparkle-a ${
              size === '2xl' ? 'h-7 w-7' : size === 'xl' ? 'h-5 w-5' : 'h-3.5 w-3.5'
            }`}
            style={{ filter: `drop-shadow(0 0 5px ${c1})` }}
          >
            <path
              d="M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z"
              fill={c2}
              stroke={c1}
              strokeWidth="1.4"
            />
          </svg>
        </>
      )}

      {fx === 'tournament_rosette' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4px] rounded-full"
            style={{
              background: `conic-gradient(from 0deg, ${c1}, ${c2}, ${c1}, ${c2}, ${c1})`,
              boxShadow: `0 0 ${Math.round(13 * glowScale)}px ${c1}BB`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 130 130"
            className="pointer-events-none absolute -inset-[16%] w-[132%] h-[132%] z-20 overflow-visible"
            style={{ filter: `drop-shadow(0 0 4px ${c2})` }}
          >
            <circle cx="65" cy="65" r="56" fill="none" stroke={c2} strokeWidth="2.5" strokeDasharray="7 4" />
            <g className="hr-fx-rosette">
              <path d="M22 94 L12 122 L24 116 L32 124 L36 98 Z" fill={c1} stroke={c2} strokeWidth="1.4" />
              <path d="M32 98 L40 124 L47 116 L56 122 L44 92 Z" fill={c1} stroke={c2} strokeWidth="1.4" />
              <circle cx="32" cy="94" r="10" fill={c1} stroke={c2} strokeWidth="2.4" />
              <circle cx="32" cy="94" r="4.5" fill={c2} />
            </g>
          </svg>
        </>
      )}

      {/* ================================================================
          EIGENTLICHES PROFILBILD ODER INITIALEN
         ================================================================ */}
      <div
        className={`relative z-10 h-full w-full ${radiusCls} overflow-hidden flex items-center justify-center ${
          fx !== 'none' ? 'ring-2 ring-black/25 dark:ring-black/50' : ''
        }`}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={displayName}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            style={fallbackStyle}
            className={`h-full w-full font-extrabold flex items-center justify-center ${sz.text} ${fallbackBgClass}`}
          >
            {getInitials(displayName)}
          </div>
        )}
      </div>

      {/* ================================================================
          ANIMIERTE STATUS-LEUCHTE (LED)
         ================================================================ */}
      {showStatusDot && (
        <span
          className={`absolute z-30 ${sz.dotOffset} ${sz.dot} rounded-full ring-2 ${ringBgClass} ${
            effectiveStatusEffect === 'rainbow' ? 'hr-status-rainbow' : dotBg
          } ${
            effectiveStatusEffect === 'blink'
              ? 'hr-status-blink'
              : effectiveStatusEffect === 'pulse'
              ? 'hr-status-pulse'
              : effectiveStatusEffect === 'strobe'
              ? 'hr-status-strobe'
              : ''
          }`}
          style={
            effectiveStatusEffect !== 'solid' && effectiveStatusEffect !== 'rainbow'
              ? { boxShadow: `0 0 8px ${dotHex}` }
              : undefined
          }
        >
          {effectiveStatusEffect === 'ping' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full hr-status-ping-ring"
              style={{ backgroundColor: dotHex }}
            />
          )}
        </span>
      )}
    </div>
  );
}
