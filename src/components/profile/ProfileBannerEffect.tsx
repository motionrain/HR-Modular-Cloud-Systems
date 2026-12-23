'use client';

import React, { useId } from 'react';
import { UserAvatarEffectConfig } from '@/types';
import { normalizeAvatarEffectConfig } from '@/lib/avatar-effects';

interface ProfileBannerEffectProps {
  effect?: UserAvatarEffectConfig | null;
  accentColor?: string;
  subtle?: boolean;
  className?: string;
}

// 18 dichte reine 0/1-Kolonnen fuer den grossen Binärcode-Regen im Profil-Banner!
const BANNER_BINARY_STREAMS: Array<{
  left: string;
  bits: string;
  dur: string;
  delay: string;
  size: string;
  op: number;
}> = [
  { left: '2%', bits: '011010100110', dur: '2.6s', delay: '-0.4s', size: '10px', op: 0.9 },
  { left: '7.5%', bits: '100110110010', dur: '3.2s', delay: '-1.8s', size: '9px', op: 0.65 },
  { left: '13%', bits: '110100101101', dur: '2.2s', delay: '-0.9s', size: '11px', op: 0.95 },
  { left: '18.5%', bits: '001011010011', dur: '3.8s', delay: '-2.1s', size: '8.5px', op: 0.55 },
  { left: '24%', bits: '101101001100', dur: '2.9s', delay: '-1.1s', size: '10px', op: 0.85 },
  { left: '29.5%', bits: '010011010110', dur: '2.4s', delay: '-0.2s', size: '10.5px', op: 0.8 },
  { left: '35%', bits: '110010110011', dur: '3.5s', delay: '-2.4s', size: '9px', op: 0.6 },
  { left: '40.5%', bits: '011101001010', dur: '2.7s', delay: '-0.7s', size: '11px', op: 0.92 },
  { left: '46%', bits: '101001101100', dur: '3.1s', delay: '-1.5s', size: '9.5px', op: 0.72 },
  { left: '51.5%', bits: '001101010110', dur: '2.1s', delay: '-0.5s', size: '10.5px', op: 0.95 },
  { left: '57%', bits: '110101100101', dur: '3.6s', delay: '-2.0s', size: '8.5px', op: 0.58 },
  { left: '62.5%', bits: '010110010111', dur: '2.8s', delay: '-1.3s', size: '10px', op: 0.88 },
  { left: '68%', bits: '100101101010', dur: '2.3s', delay: '-0.1s', size: '11px', op: 0.9 },
  { left: '73.5%', bits: '011001011001', dur: '3.3s', delay: '-1.9s', size: '9px', op: 0.65 },
  { left: '79%', bits: '110100110100', dur: '2.5s', delay: '-0.8s', size: '10.5px', op: 0.85 },
  { left: '84.5%', bits: '001011010110', dur: '3.9s', delay: '-2.5s', size: '9px', op: 0.6 },
  { left: '90%', bits: '101100101011', dur: '2.4s', delay: '-1.2s', size: '11px', op: 0.94 },
  { left: '95%', bits: '010101100101', dur: '3.0s', delay: '-0.6s', size: '9.5px', op: 0.78 },
];

const BANNER_EMBERS: Array<{ left: string; size: string; dur: string; delay: string; cls: string }> = [
  { left: '6%', size: '4px', dur: '2.3s', delay: '-0.2s', cls: 'hr-banner-ember-a' },
  { left: '15%', size: '3px', dur: '2.9s', delay: '-1.1s', cls: 'hr-banner-ember-b' },
  { left: '24%', size: '5px', dur: '2.5s', delay: '-0.6s', cls: 'hr-banner-ember-a' },
  { left: '34%', size: '3px', dur: '3.2s', delay: '-1.9s', cls: 'hr-banner-ember-b' },
  { left: '44%', size: '4px', dur: '2.1s', delay: '-0.8s', cls: 'hr-banner-ember-a' },
  { left: '53%', size: '5px', dur: '2.7s', delay: '-1.4s', cls: 'hr-banner-ember-b' },
  { left: '62%', size: '3px', dur: '2.4s', delay: '-0.3s', cls: 'hr-banner-ember-a' },
  { left: '71%', size: '4px', dur: '3.1s', delay: '-1.6s', cls: 'hr-banner-ember-b' },
  { left: '80%', size: '5px', dur: '2.2s', delay: '-0.9s', cls: 'hr-banner-ember-a' },
  { left: '88%', size: '3px', dur: '2.8s', delay: '-1.3s', cls: 'hr-banner-ember-b' },
  { left: '94%', size: '4px', dur: '2.5s', delay: '-0.4s', cls: 'hr-banner-ember-a' },
];

const BANNER_RUNES: Array<{ left: string; glyph: string; dur: string; delay: string }> = [
  { left: '8%', glyph: 'ᚠ', dur: '4.6s', delay: '-0.5s' },
  { left: '22%', glyph: 'ᚦ', dur: '5.2s', delay: '-2.1s' },
  { left: '38%', glyph: 'ᚨ', dur: '4.1s', delay: '-1.2s' },
  { left: '54%', glyph: 'ᚱ', dur: '5.5s', delay: '-3.0s' },
  { left: '69%', glyph: 'ᛟ', dur: '4.4s', delay: '-0.9s' },
  { left: '82%', glyph: 'ᛉ', dur: '5.0s', delay: '-2.4s' },
  { left: '92%', glyph: 'ᛏ', dur: '4.8s', delay: '-1.7s' },
];

const BANNER_STARS: Array<{ left: string; top: string; size: string; dur: string; delay: string }> = [
  { left: '6%', top: '18%', size: '2px', dur: '2.1s', delay: '-0.3s' },
  { left: '14%', top: '62%', size: '3px', dur: '2.8s', delay: '-1.2s' },
  { left: '21%', top: '30%', size: '2px', dur: '1.9s', delay: '-0.8s' },
  { left: '29%', top: '75%', size: '2px', dur: '3.1s', delay: '-1.7s' },
  { left: '36%', top: '22%', size: '3px', dur: '2.4s', delay: '-0.5s' },
  { left: '44%', top: '54%', size: '2px', dur: '2.9s', delay: '-2.0s' },
  { left: '52%', top: '16%', size: '2.5px', dur: '1.8s', delay: '-0.4s' },
  { left: '60%', top: '68%', size: '3px', dur: '2.6s', delay: '-1.3s' },
  { left: '67%', top: '34%', size: '2px', dur: '3.2s', delay: '-2.1s' },
  { left: '74%', top: '80%', size: '2px', dur: '2.2s', delay: '-0.9s' },
  { left: '82%', top: '24%', size: '3px', dur: '2.7s', delay: '-1.5s' },
  { left: '89%', top: '58%', size: '2px', dur: '2.0s', delay: '-0.6s' },
  { left: '95%', top: '32%', size: '2.5px', dur: '2.5s', delay: '-1.1s' },
];

const BANNER_HORSESHOES: Array<{ left: string; top: string; size: string; dur: string; delay: string }> = [
  { left: '8%', top: '20%', size: '18px', dur: '4.1s', delay: '-0.3s' },
  { left: '26%', top: '55%', size: '15px', dur: '4.8s', delay: '-1.6s' },
  { left: '46%', top: '18%', size: '20px', dur: '3.9s', delay: '-0.9s' },
  { left: '66%', top: '52%', size: '16px', dur: '4.5s', delay: '-2.2s' },
  { left: '84%', top: '22%', size: '19px', dur: '4.2s', delay: '-1.1s' },
];

const BANNER_FIREFLIES: Array<{ left: string; top: string; size: string; dur: string; delay: string }> = [
  { left: '10%', top: '64%', size: '4px', dur: '3.4s', delay: '-0.4s' },
  { left: '24%', top: '46%', size: '3px', dur: '4.1s', delay: '-1.5s' },
  { left: '39%', top: '70%', size: '4.5px', dur: '3.7s', delay: '-0.9s' },
  { left: '54%', top: '52%', size: '3.5px', dur: '4.3s', delay: '-2.1s' },
  { left: '69%', top: '66%', size: '4px', dur: '3.2s', delay: '-0.7s' },
  { left: '82%', top: '44%', size: '3.5px', dur: '3.9s', delay: '-1.8s' },
  { left: '92%', top: '62%', size: '4px', dur: '3.5s', delay: '-1.2s' },
];

export function ProfileBannerEffect({
  effect,
  accentColor = '#1473e6',
  subtle = false,
  className = '',
}: ProfileBannerEffectProps) {
  const uid = useId().replace(/:/g, '');
  const cfg = effect ? normalizeAvatarEffectConfig(effect) : null;
  const bfx = cfg?.bannerEffect || 'none';
  const c1 = cfg?.color || accentColor;
  const c2 = cfg?.secondaryColor || '#38BDF8';
  const baseOpacity = subtle ? 0.24 : 1;

  if (bfx === 'none') {
    if (subtle) return null;
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
        style={{
          background: `linear-gradient(135deg, ${accentColor} 0%, #1473e6 55%, #111827 100%)`,
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      style={{ opacity: baseOpacity }}
    >
      {/* 1. DICHTER BINÄRCODE-REGEN */}
      {bfx === 'binary_rain' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, #040907 0%, #06120c 60%, ${c1}26 100%)`,
          }}
        >
          {BANNER_BINARY_STREAMS.map((st, idx) => (
            <div
              key={idx}
              className="absolute top-0 flex flex-col font-mono font-black leading-[1.08] hr-banner-bin-drop"
              style={{
                left: st.left,
                animationDuration: st.dur,
                animationDelay: st.delay,
                fontSize: st.size,
                opacity: st.op,
              }}
            >
              {Array.from(st.bits).map((bit, bi) => {
                const isLead = bi === st.bits.length - 1;
                return (
                  <span
                    key={bi}
                    style={{
                      color: isLead ? '#FFFFFF' : bi >= st.bits.length - 3 ? c2 : c1,
                      opacity: isLead ? 1 : 0.28 + (bi / st.bits.length) * 0.72,
                      textShadow: isLead
                        ? `0 0 8px #FFFFFF, 0 0 12px ${c1}`
                        : `0 0 5px ${c1}`,
                    }}
                  >
                    {bit}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* 2. FEUERWAND & AUFSTEIGENDE GLUTFUNKEN */}
      {bfx === 'fire_embers' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, #160604 0%, #2b0b05 55%, ${c1}CC 100%)`,
          }}
        >
          <div
            className="absolute inset-x-0 -bottom-6 h-20 hr-fx-fire-back"
            style={{
              background: `radial-gradient(ellipse at 25% 100%, ${c2}CC 0%, ${c1}AA 42%, transparent 72%), radial-gradient(ellipse at 72% 100%, ${c2}BB 0%, ${c1}AA 45%, transparent 74%)`,
              filter: 'blur(8px)',
            }}
          />
          <div
            className="absolute inset-x-0 -bottom-4 h-14 hr-fx-fire-mid"
            style={{
              background: `radial-gradient(ellipse at 50% 100%, #FFFFFFAA 0%, ${c2}CC 35%, ${c1}99 65%, transparent 80%)`,
              filter: 'blur(6px)',
            }}
          />
          {BANNER_EMBERS.map((e, idx) => (
            <span
              key={idx}
              className={`absolute bottom-0 rounded-full ${e.cls}`}
              style={{
                left: e.left,
                width: e.size,
                height: e.size,
                animationDuration: e.dur,
                animationDelay: e.delay,
                backgroundColor: idx % 2 === 0 ? c2 : '#FFFFFF',
                boxShadow: `0 0 8px ${c1}, 0 0 12px ${c2}`,
              }}
            />
          ))}
        </div>
      )}

      {/* 3. GEWITTER & VERZWEIGTE BLITZE */}
      {bfx === 'thunder_storm' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(160deg, #0b1020 0%, #161f38 55%, ${c1}55 100%)`,
          }}
        >
          <div
            className="absolute inset-0 hr-banner-cloud-flash"
            style={{
              background: `radial-gradient(circle at 65% 20%, ${c2}BB 0%, ${c1}66 40%, transparent 75%)`,
            }}
          />
          <svg viewBox="0 0 400 120" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
            <g className="hr-fx-bolt-1" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M290 0 L276 34 L294 42 L268 88 L280 96 L256 120 M276 34 L252 44 M268 88 L292 98" stroke={c1} strokeWidth="6" opacity="0.55" style={{ filter: 'blur(3px)' }} />
              <path d="M290 0 L276 34 L294 42 L268 88 L280 96 L256 120" stroke="#FFFFFF" strokeWidth="2.2" />
              <path d="M276 34 L252 44 M268 88 L292 98" stroke={c2} strokeWidth="1.2" />
            </g>
            <g className="hr-fx-bolt-2" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M120 0 L134 28 L116 38 L142 78 L128 120 M134 28 L156 36" stroke={c1} strokeWidth="5.5" opacity="0.55" style={{ filter: 'blur(3px)' }} />
              <path d="M120 0 L134 28 L116 38 L142 78 L128 120" stroke={c2} strokeWidth="2.0" />
              <path d="M134 28 L156 36" stroke="#FFFFFF" strokeWidth="1.1" />
            </g>
          </svg>
        </div>
      )}

      {/* 4. RUNEN-HIMMEL & GROSSES ROTIERENDES RUNEN-RAD */}
      {bfx === 'rune_magic' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, #0b1220 0%, #161a2e 55%, ${c1}55 100%)`,
          }}
        >
          <svg
            viewBox="0 0 220 220"
            className="absolute -right-8 -top-12 h-56 w-56 hr-fx-spin-vslow opacity-85"
            style={{ filter: `drop-shadow(0 0 8px ${c1})` }}
          >
            <defs>
              <path id={`brn_${uid}`} d="M 110,110 m -78,0 a 78,78 0 1,1 156,0 a 78,78 0 1,1 -156,0" />
            </defs>
            <circle cx="110" cy="110" r="90" fill="none" stroke={c1} strokeWidth="1.5" strokeDasharray="6 6" opacity="0.7" />
            <circle cx="110" cy="110" r="64" fill="none" stroke={c2} strokeWidth="1.2" opacity="0.65" />
            <text fill={c2} fontSize="14" fontWeight="800" letterSpacing="7">
              <textPath href={`#brn_${uid}`}>
                ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ ᛏ ᛒ ᛖ ᛗ ᛚ ᛜ ᛞ ᛟ
              </textPath>
            </text>
          </svg>
          {BANNER_RUNES.map((r, idx) => (
            <span
              key={idx}
              className="absolute bottom-0 font-extrabold text-sm hr-banner-rune-rise"
              style={{
                left: r.left,
                color: idx % 2 === 0 ? c2 : c1,
                textShadow: `0 0 10px ${c1}`,
                animationDuration: r.dur,
                animationDelay: r.delay,
              }}
            >
              {r.glyph}
            </span>
          ))}
        </div>
      )}

      {/* 5. WARP-STERNENHIMMEL */}
      {bfx === 'starfield' && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at 25% 20%, ${c1}55 0%, transparent 55%), radial-gradient(ellipse at 80% 80%, ${c2}44 0%, transparent 55%), linear-gradient(135deg, #050814 0%, #0d1228 100%)`,
          }}
        >
          {BANNER_STARS.map((s, idx) => (
            <span
              key={idx}
              className="absolute rounded-full hr-banner-star"
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                backgroundColor: idx % 3 === 0 ? c2 : '#FFFFFF',
                boxShadow: `0 0 6px ${c1}`,
                animationDuration: s.dur,
                animationDelay: s.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* 6. POLARLICHT-WELLEN */}
      {bfx === 'aurora_waves' && (
        <div className="absolute inset-0 bg-[#07111b]">
          <div
            className="absolute -inset-6 hr-banner-aurora"
            style={{
              background: `linear-gradient(110deg, transparent 5%, ${c1}99 35%, ${c2}AA 65%, transparent 92%)`,
              filter: 'blur(18px)',
            }}
          />
          <div
            className="absolute -inset-8 hr-banner-aurora"
            style={{
              animationDelay: '-3s',
              background: `linear-gradient(70deg, transparent 10%, ${c2}88 45%, #38BDF899 72%, transparent 95%)`,
              filter: 'blur(22px)',
            }}
          />
        </div>
      )}

      {/* 7. SYNTHWAVE / CYBER-GITTER */}
      {bfx === 'cyber_grid' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, #0a061c 0%, #170e38 48%, ${c1}55 100%)`,
          }}
        >
          {/* Horizont-Sonne */}
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-6 h-16 w-16 rounded-full opacity-85"
            style={{
              background: `linear-gradient(180deg, ${c2} 0%, ${c1} 80%, transparent 100%)`,
              boxShadow: `0 0 28px ${c1}`,
            }}
          />
          {/* Scrollendes Perspektiv-Gitter */}
          <div
            className="absolute inset-x-0 bottom-0 h-14 hr-banner-grid"
            style={{
              backgroundImage: `linear-gradient(to right, ${c2}55 1px, transparent 1px), linear-gradient(to bottom, ${c1}77 1px, transparent 1px)`,
              backgroundSize: '28px 14px',
              transform: 'perspective(120px) rotateX(48deg)',
              transformOrigin: 'bottom center',
            }}
          />
        </div>
      )}

      {/* 8. SCHALTKREIS-NETZ */}
      {bfx === 'matrix_pulse' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, #060d14 0%, #0d1d2b 100%)`,
          }}
        >
          <svg viewBox="0 0 400 120" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
            <g stroke={c1} strokeWidth="1.5" fill="none" opacity="0.55">
              <path d="M0 30 H90 L115 55 H210 L235 30 H400" />
              <path d="M0 80 H60 L85 55 H160 L190 95 H310 L335 70 H400" />
              <path d="M140 0 V30 L165 55 M280 0 V30 L305 55 H400" />
            </g>
            {[
              [90, 30], [115, 55], [210, 55], [235, 30],
              [60, 80], [85, 55], [190, 95], [310, 95], [335, 70],
            ].map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r="3.2"
                fill={idx % 2 === 0 ? c2 : c1}
                className="hr-banner-star"
                style={{ animationDuration: `${1.8 + (idx % 4) * 0.45}s`, animationDelay: `-${idx * 0.3}s` }}
              />
            ))}
          </svg>
        </div>
      )}

      {/* 9. HEX-ENERGIESCHILD */}
      {bfx === 'hex_shield' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, #07101c 0%, #0f2036 60%, ${c1}55 100%)`,
          }}
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              backgroundImage: `radial-gradient(circle at center, transparent 42%, ${c1}66 44%, transparent 48%)`,
              backgroundSize: '26px 26px',
            }}
          />
          <div
            className="absolute inset-x-0 h-6 hr-fx-hex-scan"
            style={{
              background: `linear-gradient(180deg, transparent, ${c2}99, transparent)`,
              filter: 'blur(3px)',
            }}
          />
        </div>
      )}

      {/* 10. NEU: EINHORN-MAGIE & REGENBOGEN-STERNENSTAUB */}
      {bfx === 'unicorn_magic' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(125deg, #2e1065 0%, ${c1}BB 36%, #f472b6AA 58%, ${c2}BB 84%, #1e1b4b 100%)`,
          }}
        >
          <div
            className="absolute -inset-6 hr-banner-aurora"
            style={{
              background: `linear-gradient(100deg, transparent 5%, #f472b699 30%, #fde04799 52%, ${c2}AA 74%, transparent 95%)`,
              filter: 'blur(18px)',
            }}
          />
          {BANNER_STARS.map((s, idx) => (
            <span
              key={`uni_s_${idx}`}
              className="absolute hr-banner-star font-bold"
              style={{
                left: s.left,
                top: s.top,
                color: idx % 3 === 0 ? '#FEF08A' : idx % 3 === 1 ? '#FFFFFF' : c2,
                fontSize: idx % 2 === 0 ? '11px' : '8px',
                textShadow: `0 0 8px #FFFFFF, 0 0 12px ${c1}`,
                animationDuration: s.dur,
                animationDelay: s.delay,
              }}
            >
              ✦
            </span>
          ))}
        </div>
      )}

      {/* 11. NEU: GLÜCKS-HUFEISEN & GOLDFUNKEN */}
      {bfx === 'golden_horseshoes' && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at 70% 25%, ${c1}66 0%, transparent 58%), linear-gradient(135deg, #1a1207 0%, #2c1d0a 55%, #16120c 100%)`,
          }}
        >
          {BANNER_HORSESHOES.map((h, idx) => (
            <svg
              key={`hs_b_${idx}`}
              viewBox="0 0 40 40"
              className="absolute hr-banner-float"
              style={{
                left: h.left,
                top: h.top,
                width: h.size,
                height: h.size,
                animationDuration: h.dur,
                animationDelay: h.delay,
                filter: `drop-shadow(0 0 6px ${c1})`,
              }}
            >
              <path
                d="M 9 8 C 4 15 4 27 11 33 C 16 37 24 37 29 33 C 36 27 36 15 31 8"
                fill="none"
                stroke={idx % 2 === 0 ? c2 : c1}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            </svg>
          ))}
          {BANNER_FIREFLIES.map((f, idx) => (
            <span
              key={`hs_f_${idx}`}
              className="absolute rounded-full hr-banner-firefly"
              style={{
                left: f.left,
                top: f.top,
                width: f.size,
                height: f.size,
                backgroundColor: idx % 2 === 0 ? '#FEF08A' : c2,
                boxShadow: `0 0 8px ${c1}`,
                animationDuration: f.dur,
                animationDelay: f.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* 12. NEU: GALOPP-ABENDROT (SONNENUNTERGANG & KOPPEL-GLÜHWÜRMCHEN) */}
      {bfx === 'horse_meadow' && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, #1e1b4b 0%, #7c2d12 46%, ${c1}DD 78%, #14532d 100%)`,
          }}
        >
          <div
            className="absolute right-10 bottom-4 h-16 w-16 rounded-full opacity-90"
            style={{
              background: `radial-gradient(circle, #FEF9C3 0%, ${c2} 45%, ${c1} 80%, transparent 100%)`,
              boxShadow: `0 0 32px ${c1}`,
            }}
          />
          <svg viewBox="0 0 400 120" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
            <path d="M0 95 Q110 74 220 90 T400 84 L400 120 L0 120 Z" fill="#0f291c" opacity="0.88" />
            <path d="M0 105 L400 105 M0 112 L400 112" stroke="#451a03" strokeWidth="1.5" opacity="0.7" />
          </svg>
          {BANNER_FIREFLIES.map((f, idx) => (
            <span
              key={`mw_f_${idx}`}
              className="absolute rounded-full hr-banner-firefly"
              style={{
                left: f.left,
                top: f.top,
                width: f.size,
                height: f.size,
                backgroundColor: '#FEF08A',
                boxShadow: `0 0 9px ${c2}, 0 0 14px ${c1}`,
                animationDuration: f.dur,
                animationDelay: f.delay,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}