'use client';

import React, { useState } from 'react';
import {
  HorseSkillCategoryStat,
  HorseSkillTrendPoint,
} from '@/types';

/* ============================================================================
   1. 5-ACHSEN SKILL RADAR CHART (mit optionalem Vergleichs-Pferd Overlay)
   ============================================================================ */
export interface HorseRadarChartProps {
  primaryName: string;
  primaryColor: string;
  primaryImageUrl?: string | null;
  primaryCategories: HorseSkillCategoryStat[];
  compareName?: string | null;
  compareColor?: string | null;
  compareImageUrl?: string | null;
  compareCategories?: HorseSkillCategoryStat[] | null;
  large?: boolean;
}

export function HorseRadarChart({
  primaryName,
  primaryColor,
  primaryImageUrl = null,
  primaryCategories,
  compareName,
  compareColor,
  compareImageUrl = null,
  compareCategories,
  large = false,
}: HorseRadarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const maxR = 88;
  const count = primaryCategories.length || 5;

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / count;

  const pointAt = (idx: number, pct: number) => {
    const a = angleFor(idx);
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  };

  const ringLevels = [25, 50, 75, 100];

  const primaryPoints = primaryCategories.map((c, i) => pointAt(i, c.radarScore));
  const primaryPolygon = primaryPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const comparePoints =
    compareCategories && compareCategories.length === count
      ? compareCategories.map((c, i) => pointAt(i, c.radarScore))
      : null;
  const comparePolygon = comparePoints
    ? comparePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    : null;

  const pColor = primaryColor || '#38BDF8';
  const cColor = compareColor || '#F472B6';

  return (
    <div className="w-full flex flex-col items-center">
      <svg
        viewBox="-38 -10 356 300"
        className={large ? "w-full max-w-[400px] h-auto select-none" : "w-full max-w-[330px] h-auto select-none"}
        role="img"
        aria-label={`Skill-Radar für ${primaryName}`}
      >
        <defs>
          <radialGradient id="hrRadarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={pColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={pColor} stopOpacity="0.02" />
          </radialGradient>
        </defs>

        {/* Konzentrische Ringe */}
        {ringLevels.map((lvl) => {
          const ringPts = primaryCategories
            .map((_, i) => {
              const p = pointAt(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lvl}
              points={ringPts}
              fill={lvl === 100 ? 'url(#hrRadarBg)' : 'none'}
              stroke="currentColor"
              strokeOpacity={lvl === 100 ? 0.24 : 0.13}
              strokeWidth={lvl === 100 ? 1.2 : 0.9}
              strokeDasharray={lvl === 50 ? '3 3' : undefined}
            />
          );
        })}

        {/* Achsen-Linien */}
        {primaryCategories.map((c, i) => {
          const outer = pointAt(i, 100);
          return (
            <line
              key={c.id}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="currentColor"
              strokeOpacity={hoveredIdx === i ? 0.45 : 0.18}
              strokeWidth={hoveredIdx === i ? 1.4 : 0.9}
            />
          );
        })}

        {/* Vergleichs-Pferd Polygon (falls aktiv) */}
        {comparePolygon && comparePoints && (
          <g>
            <polygon
              points={comparePolygon}
              fill={cColor}
              fillOpacity={0.18}
              stroke={cColor}
              strokeWidth={2}
              strokeDasharray="4 2"
              strokeLinejoin="round"
            />
            {comparePoints.map((pt, i) => (
              <circle
                key={`cmp-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === i ? 4.2 : 3}
                fill={cColor}
                stroke="#111827"
                strokeWidth={1.2}
              />
            ))}
          </g>
        )}

        {/* Haupt-Pferd Polygon */}
        <polygon
          points={primaryPolygon}
          fill={pColor}
          fillOpacity={0.28}
          stroke={pColor}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />

        {primaryPoints.map((pt, i) => (
          <circle
            key={`pri-${i}`}
            cx={pt.x}
            cy={pt.y}
            r={hoveredIdx === i ? 5 : 3.6}
            fill={pColor}
            stroke="#FFFFFF"
            strokeWidth={1.4}
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
            onClick={() => setHoveredIdx((cur) => (cur === i ? null : i))}
          />
        ))}

        {/* Achsen-Beschriftungen */}
        {primaryCategories.map((c, i) => {
          const labelPos = pointAt(i, 126);
          const anchor =
            Math.abs(labelPos.x - cx) < 12
              ? 'middle'
              : labelPos.x > cx
              ? 'start'
              : 'end';
          const shortTitle =
            c.id === 'freie_bewegung'
              ? 'Freie Bew.'
              : c.id === 'regeneration'
              ? 'Regen.'
              : c.title;
          return (
            <g
              key={`lbl-${c.id}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx((cur) => (cur === i ? null : i))}
            >
              <text
                x={labelPos.x}
                y={labelPos.y - 2}
                textAnchor={anchor}
                className="fill-[#222222] dark:fill-[#E5E7EB] text-[10.5px] font-bold"
              >
                {shortTitle}
              </text>
              <text
                x={labelPos.x}
                y={labelPos.y + 10}
                textAnchor={anchor}
                style={{ fill: pColor }}
                className="text-[9.5px] font-extrabold"
              >
                {c.radarScore}%
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legende & Hover-Detail (mit Pferdebildern) */}
      <div className="w-full mt-1.5 flex flex-wrap items-center justify-center gap-3 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-bold">
          {primaryImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={primaryImageUrl}
              alt={primaryName}
              className="h-5 w-5 rounded-full object-cover border-2 shrink-0"
              style={{ borderColor: pColor }}
            />
          ) : (
            <span
              className="h-5 w-5 rounded-full flex items-center justify-center text-[8px] font-black text-white shrink-0"
              style={{ backgroundColor: pColor }}
            >
              {primaryName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span>{primaryName}</span>
        </span>
        {compareName && compareCategories && (
          <span className="inline-flex items-center gap-1.5 font-bold">
            {compareImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={compareImageUrl}
                alt={compareName}
                className="h-5 w-5 rounded-full object-cover border-2 shrink-0"
                style={{ borderColor: cColor }}
              />
            ) : (
              <span
                className="h-5 w-5 rounded-full flex items-center justify-center text-[8px] font-black text-white shrink-0"
                style={{ backgroundColor: cColor }}
              >
                {compareName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span>{compareName}</span>
          </span>
        )}
      </div>

      {hoveredIdx !== null && primaryCategories[hoveredIdx] && (
        <div className="mt-2 w-full rounded-lg bg-black/5 dark:bg-white/5 border border-[#C8C8C8] dark:border-[#3E4554] px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <span className="font-extrabold">
            {primaryCategories[hoveredIdx].emoji} {primaryCategories[hoveredIdx].title}
          </span>
          <span className="font-semibold">
            {primaryName}: <strong>{primaryCategories[hoveredIdx].totalXp} XP</strong> (
            {primaryCategories[hoveredIdx].activityCount}x)
            {compareName && compareCategories?.[hoveredIdx] ? (
              <>
                {' '}
                • {compareName}: <strong>{compareCategories[hoveredIdx].totalXp} XP</strong> (
                {compareCategories[hoveredIdx].activityCount}x)
              </>
            ) : null}
          </span>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   2. ZEITVERLAUF-DIAGRAMM (XP-Balken + Trend-Linie ueber Wochen / Monate)
   ============================================================================ */
export interface HorseTrendChartProps {
  trend: HorseSkillTrendPoint[];
  accentColor: string;
  compareTrend?: HorseSkillTrendPoint[] | null;
  compareColor?: string | null;
  primaryName: string;
  compareName?: string | null;
}

export function HorseTrendChart({
  trend,
  accentColor,
  compareTrend,
  compareColor,
  primaryName,
  compareName,
}: HorseTrendChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (trend.length === 0) {
    return (
      <div className="py-8 text-center text-xs opacity-65">
        Noch keine Verlaufsdaten vorhanden.
      </div>
    );
  }

  const maxPrimary = Math.max(100, ...trend.map((t) => t.xp));
  const maxCompare = compareTrend ? Math.max(0, ...compareTrend.map((t) => t.xp)) : 0;
  const maxVal = Math.max(maxPrimary, maxCompare, 100);

  const width = 460;
  const height = 172;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = plotW / trend.length;
  const barW = Math.min(34, Math.max(12, step * 0.52));

  const yFor = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const linePath = trend
    .map((t, i) => {
      const x = padLeft + i * step + step / 2;
      const y = yFor(t.xp);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const comparePath =
    compareTrend && compareTrend.length === trend.length
      ? compareTrend
          .map((t, i) => {
            const x = padLeft + i * step + step / 2;
            const y = yFor(t.xp);
            return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  const pColor = accentColor || '#38BDF8';
  const cColor = compareColor || '#F472B6';

  return (
    <div className="w-full space-y-1.5">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
        <defs>
          <linearGradient id="hrTrendBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pColor} stopOpacity="0.92" />
            <stop offset="100%" stopColor={pColor} stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Horizontale Hilfslinien */}
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + plotH * (1 - frac);
          const labelVal = Math.round(maxVal * frac);
          return (
            <g key={frac}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.12}
                strokeDasharray={frac > 0 ? '3 3' : undefined}
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#666666] dark:fill-[#9CA3AF] text-[9px] font-semibold"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {/* XP Balken */}
        {trend.map((pt, i) => {
          const cx = padLeft + i * step + step / 2;
          const barTop = yFor(pt.xp);
          const barH = Math.max(2, padTop + plotH - barTop);
          const isHot = activeIdx === i;
          return (
            <g
              key={pt.key}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
            >
              <rect
                x={cx - barW / 2}
                y={barTop}
                width={barW}
                height={barH}
                rx={4}
                fill="url(#hrTrendBarGrad)"
                fillOpacity={isHot ? 1 : 0.85}
                stroke={isHot ? '#FFFFFF' : 'none'}
                strokeWidth={1}
              />
              {pt.xp > 0 && (
                <text
                  x={cx}
                  y={Math.max(11, barTop - 4)}
                  textAnchor="middle"
                  className="fill-[#222222] dark:fill-[#E5E7EB] text-[8.5px] font-bold"
                >
                  {pt.xp}
                </text>
              )}
              <text
                x={cx}
                y={height - 7}
                textAnchor="middle"
                className="fill-[#555555] dark:fill-[#9CA3AF] text-[9.5px] font-semibold"
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* Trend-Linie Haupt-Pferd */}
        <path
          d={linePath}
          fill="none"
          stroke={pColor}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Vergleichs-Trend-Linie */}
        {comparePath && (
          <path
            d={comparePath}
            fill="none"
            stroke={cColor}
            strokeWidth={2.2}
            strokeDasharray="5 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {activeIdx !== null && trend[activeIdx] && (
        <div className="rounded-lg bg-black/5 dark:bg-white/5 border border-[#C8C8C8] dark:border-[#3E4554] px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">Zeitraum {trend[activeIdx].label}</span>
          <span>
            {primaryName}: <strong>+{trend[activeIdx].xp} XP</strong> ({trend[activeIdx].sessions}{' '}
            {trend[activeIdx].sessions === 1 ? 'Einheit' : 'Einheiten'})
            {compareName && compareTrend?.[activeIdx] ? (
              <>
                {' '}
                • {compareName}: <strong>+{compareTrend[activeIdx].xp} XP</strong> (
                {compareTrend[activeIdx].sessions}x)
              </>
            ) : null}
          </span>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   3. KATEGORIE-DONUT-CHART (Anteil Reiten / Longieren / Bodenarbeit / Frei / Regen.)
   ============================================================================ */
export interface HorseCategoryDonutProps {
  categories: HorseSkillCategoryStat[];
  centerLabel: string;
  centerSublabel: string;
}

export function HorseCategoryDonut({
  categories,
  centerLabel,
  centerSublabel,
}: HorseCategoryDonutProps) {
  const totalXp = categories.reduce((s, c) => s + c.totalXp, 0);
  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const r = 52;
  const circumference = 2 * Math.PI * r;

  let cumulativePct = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-[144px] h-[144px] -rotate-90">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12}
            strokeWidth={18}
          />
          {totalXp > 0 &&
            categories
              .filter((c) => c.totalXp > 0)
              .map((c) => {
                const frac = c.totalXp / totalXp;
                const dashLen = frac * circumference;
                const dashOffset = -cumulativePct * circumference;
                cumulativePct += frac;
                return (
                  <circle
                    key={c.id}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={c.colorHex}
                    strokeWidth={18}
                    strokeDasharray={`${dashLen.toFixed(2)} ${(circumference - dashLen).toFixed(2)}`}
                    strokeDashoffset={dashOffset.toFixed(2)}
                  />
                );
              })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-sm font-black leading-tight text-[#1E1E1E] dark:text-white">
            {centerLabel}
          </span>
          <span className="text-[10px] font-semibold text-[#666666] dark:text-[#9CA3AF]">
            {centerSublabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 text-xs">
        {categories.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0 font-semibold">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: c.colorHex }}
              />
              <span className="truncate">{c.title}</span>
            </span>
            <span className="text-[11px] font-bold whitespace-nowrap text-[#555555] dark:text-[#C5CCD6]">
              {c.sharePct}% <span className="opacity-65">({c.totalXp} XP)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
