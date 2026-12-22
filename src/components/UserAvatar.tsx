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
  const c1 = cfg?.color || '#FF4D00';
  const c2 = cfg?.secondaryColor || '#FACC15';
  const intensity = cfg?.intensity || 'normal';
  const glowScale = intensity === 'subtle' ? 0.55 : intensity === 'intense' ? 1.35 : 1;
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
      {fx === 'flames' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[5px] rounded-full hr-fx-flame"
            style={{
              background: `conic-gradient(from 0deg, ${c1}, ${c2}, ${c1}, #ffffff66, ${c2}, ${c1})`,
              filter: `blur(${Math.round(3.5 * glowScale)}px)`,
              opacity: Math.min(1, 0.85 * glowScale),
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[22%] w-[144%] h-[144%] hr-fx-flame overflow-visible"
          >
            <defs>
              <linearGradient id={`fl_${uid}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor={c1} stopOpacity="0.95" />
                <stop offset="60%" stopColor={c2} stopOpacity="0.88" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <path
              d="M60 4 C68 20 82 14 84 30 C98 28 106 42 100 56 C114 66 108 86 94 94 C88 108 72 114 60 112 C48 114 32 108 26 94 C12 86 6 66 20 56 C14 42 22 28 36 30 C38 14 52 20 60 4 Z"
              fill={`url(#fl_${uid})`}
              opacity={intensity === 'subtle' ? 0.55 : 0.82}
            />
          </svg>
          {!sz.isCompact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 left-1/4 h-1.5 w-1.5 rounded-full hr-fx-ember-1"
                style={{ backgroundColor: c2, boxShadow: `0 0 6px ${c1}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 right-1/4 h-1 w-1 rounded-full hr-fx-ember-2"
                style={{ backgroundColor: '#ffffff', boxShadow: `0 0 6px ${c2}` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 h-1.5 w-1.5 rounded-full hr-fx-ember-3"
                style={{ backgroundColor: c1, boxShadow: `0 0 6px ${c2}` }}
              />
            </>
          )}
        </>
      )}

      {fx === 'lightning' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full hr-fx-lightning-a"
            style={{
              boxShadow: `0 0 ${Math.round(12 * glowScale)}px ${c1}, inset 0 0 6px ${c2}`,
              border: `2px solid ${c1}`,
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -inset-[18%] w-[136%] h-[136%] overflow-visible z-20"
          >
            <g
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="hr-fx-lightning-a"
              style={{ filter: `drop-shadow(0 0 3px ${c1})` }}
            >
              <path d="M56 3 L64 16 L55 21 L65 32" stroke={c2} strokeWidth="2.8" />
              <path d="M115 52 L102 60 L108 68 L94 74" stroke={c1} strokeWidth="2.5" />
              <path d="M10 66 L22 58 L16 50 L29 44" stroke={c2} strokeWidth="2.5" />
            </g>
            <g
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="hr-fx-lightning-b"
              style={{ filter: `drop-shadow(0 0 4px ${c2})` }}
            >
              <path d="M96 16 L88 28 L95 33 L83 41" stroke={c2} strokeWidth="2.4" />
              <path d="M24 102 L34 90 L28 84 L40 77" stroke={c1} strokeWidth="2.6" />
              <path d="M68 116 L60 103 L69 98 L58 88" stroke={c2} strokeWidth="2.3" />
            </g>
          </svg>
        </>
      )}

      {fx === 'matrix' && (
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
            className={`pointer-events-none absolute -inset-[3px] ${radiusCls} overflow-hidden z-20`}
          >
            <span
              className="absolute inset-0 hr-fx-matrix-a font-mono font-black leading-[1.05] text-center tracking-widest opacity-80"
              style={{
                color: c2,
                fontSize: sz.isCompact ? '6px' : size === '2xl' ? '10px' : '7px',
                textShadow: `0 0 5px ${c1}`,
              }}
            >
              01ｱｶ10<br />ｻ1ﾀ0ﾅ1<br />1ﾊ0ﾏ1ﾔ<br />0ﾗ1ﾜ01
            </span>
            <span
              className="absolute inset-0 hr-fx-matrix-b font-mono font-bold leading-[1.15] text-right pr-1 opacity-70"
              style={{
                color: c1,
                fontSize: sz.isCompact ? '5.5px' : size === '2xl' ? '9px' : '6.5px',
                textShadow: `0 0 4px ${c2}`,
              }}
            >
              101<br />ｱｻﾀ<br />011<br />ﾅﾊﾏ
            </span>
          </span>
        </>
      )}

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
