'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  BarChart3,
  Calendar,
  Camera,
  Check,
  Clock,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  HorseSkillBoardResponse,
  HorseSkillCategoryId,
  HorseSkillProfile,
  HorseSkillTierCode,
  HorseSkillTimeRange,
  HorseSkillXpConfig,
  PonyCareMood,
} from '@/types';
import {
  DIFFICULTY_META,
  HORSE_SKILL_CATEGORIES,
  HORSE_SKILL_PACING_PRESETS,
  HORSE_SKILL_TIERS,
  xpPerLevelInTier,
  xpThresholdForTierLevel,
} from '@/lib/horse-skills';
import { formatYmdShortDe, PONY_CARE_MOOD_MAP, PONY_CARE_MOODS } from '@/lib/pony';
import {
  HorseCategoryDonut,
  HorseRadarChart,
  HorseTrendChart,
} from '@/components/pony/HorseSkillCharts';

export type BoardViewTab = 'analyze' | 'compare' | 'xp-table';
type MobileAnalyzeSubTab = 'focus' | 'radar' | 'xp' | 'rank';
type MobileCompareSubTab = 'duel' | 'all';

const RANGE_OPTIONS_SHORT: Array<{ id: HorseSkillTimeRange; label: string }> = [
  { id: '30d', label: '30 T.' },
  { id: '90d', label: '90 T.' },
  { id: '365d', label: '12 M.' },
  { id: 'all', label: 'Gesamt' },
];

function formatNumberDe(n: number): string {
  return n.toLocaleString('de-DE');
}

export interface HorseSkillMobileViewProps {
  isAdmin: boolean;
  data: HorseSkillBoardResponse;
  loading: boolean;
  range: HorseSkillTimeRange;
  onRangeChange: (r: HorseSkillTimeRange) => void;
  boardTab: BoardViewTab;
  onBoardTabChange: (t: BoardViewTab) => void;
  onRefresh: () => void;
  horses: HorseSkillProfile[];
  leaderboard: HorseSkillProfile[];
  selectedProfile: HorseSkillProfile | null;
  compareProfile: HorseSkillProfile | null;
  onSelectHorse: (id: string) => void;
  onCompareHorseChange: (id: string) => void;
  onSwapCompare: () => void;
  uploadingHorseId: string | null;
  onTriggerImageUpload: (horseId: string) => void;
  onDeleteHorseImage: (horseId: string, horseName: string) => void;
  onOpenManageHorses?: () => void;
  onDeleteHorse?: (horseId: string, horseName: string) => void;
  tabLabels?: { analyze: string; compare: string; rules: string };
  manageBtnLabel?: string;
  activeCfg: HorseSkillXpConfig;
  configDirty: boolean;
  savingConfig: boolean;
  onUpdateActivityXp: (key: string, val: number) => void;
  onUpdateMoodXp: (mood: PonyCareMood, val: number) => void;
  onUpdateCurveField: (
    field: 'levelBaseXp' | 'levelStepXp' | 'maxXpPerSession',
    val: number
  ) => void;
  onApplyPreset: (preset: (typeof HORSE_SKILL_PACING_PRESETS)[number]) => void;
  onSaveConfig: () => void;
  onResetConfig: () => void;
}

export function HorseSkillMobileView({
  isAdmin,
  data,
  loading,
  range,
  onRangeChange,
  boardTab,
  onBoardTabChange,
  onRefresh,
  horses,
  leaderboard,
  selectedProfile,
  compareProfile,
  onSelectHorse,
  onCompareHorseChange,
  onSwapCompare,
  uploadingHorseId,
  onTriggerImageUpload,
  onDeleteHorseImage,
  onOpenManageHorses,
  onDeleteHorse,
  tabLabels,
  manageBtnLabel = 'Pferde verwalten',
  activeCfg,
  configDirty,
  savingConfig,
  onUpdateActivityXp,
  onUpdateMoodXp,
  onUpdateCurveField,
  onApplyPreset,
  onSaveConfig,
  onResetConfig,
}: HorseSkillMobileViewProps) {
  const [analyzeSubTab, setAnalyzeSubTab] = useState<MobileAnalyzeSubTab>('focus');
  const [compareSubTab, setCompareSubTab] = useState<MobileCompareSubTab>('duel');
  const [pickingSlot, setPickingSlot] = useState<'A' | 'B'>('B');
  const [sessionCatFilter, setSessionCatFilter] = useState<'all' | HorseSkillCategoryId>('all');
  const [sessionSearch, setSessionSearch] = useState<string>('');

  const effectiveHorseB = useMemo(() => {
    if (!selectedProfile) return null;
    if (compareProfile && compareProfile.horse._id !== selectedProfile.horse._id) {
      return compareProfile;
    }
    return horses.find((h) => h.horse._id !== selectedProfile.horse._id) || null;
  }, [compareProfile, horses, selectedProfile]);

  const filteredSessions = useMemo(() => {
    if (!selectedProfile) return [];
    const q = sessionSearch.trim().toLowerCase();
    return selectedProfile.recentSessions.filter((s) => {
      if (
        sessionCatFilter !== 'all' &&
        !s.activities.some((a) => a.category === sessionCatFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.carerName.toLowerCase().includes(q) ||
        (s.note || '').toLowerCase().includes(q) ||
        s.activities.some((a) => a.label.toLowerCase().includes(q)) ||
        formatYmdShortDe(s.date).includes(q)
      );
    });
  }, [selectedProfile, sessionCatFilter, sessionSearch]);

  const avgXpPerWeek = useMemo(() => {
    const rawSessionAvg =
      (activeCfg.activityXp['reiten_dressur'] ?? 18) * 0.35 +
      (activeCfg.activityXp['reiten_ausritt'] ?? 11) * 0.3 +
      (activeCfg.activityXp['boden_stangenarbeit'] ?? 10) * 0.2 +
      (activeCfg.activityXp['regen_spaziergang'] ?? 5) * 0.15 +
      (activeCfg.moodBonusXp['gut'] ?? 1);
    const effSessionAvg =
      activeCfg.maxXpPerSession > 0
        ? Math.min(activeCfg.maxXpPerSession, rawSessionAvg)
        : rawSessionAvg;
    return Math.max(10, Math.round(effSessionAvg * 4.5));
  }, [activeCfg]);

  const estimateDuration = (xpNeeded: number): string => {
    if (xpNeeded <= 0) return 'Start';
    const weeks = xpNeeded / avgXpPerWeek;
    if (weeks < 8) return `~${Math.max(1, Math.round(weeks))} Wo.`;
    const months = weeks / 4.35;
    if (months < 18) return `~${months.toFixed(1).replace('.', ',')} Mon.`;
    return `~${(months / 12).toFixed(1).replace('.', ',')} J.`;
  };

  const handlePickDuelHorse = (horseId: string) => {
    if (!selectedProfile) return;
    if (pickingSlot === 'A') {
      if (effectiveHorseB && horseId === effectiveHorseB.horse._id) {
        onSwapCompare();
      } else {
        onSelectHorse(horseId);
      }
    } else {
      if (horseId === selectedProfile.horse._id) {
        onSwapCompare();
      } else {
        onCompareHorseChange(horseId);
      }
    }
  };

  const tierMilestones: Array<{ tier: HorseSkillTierCode; level: number; label: string }> = [
    { tier: 'G', level: 1, label: 'G - 1' },
    { tier: 'G', level: 50, label: 'G - 50' },
    { tier: 'G', level: 100, label: 'G - 100' },
    { tier: 'F', level: 1, label: 'F - 1' },
    { tier: 'E', level: 1, label: 'E - 1' },
    { tier: 'D', level: 1, label: 'D - 1' },
    { tier: 'C', level: 1, label: 'C - 1' },
    { tier: 'B', level: 1, label: 'B - 1' },
    { tier: 'A', level: 1, label: 'A - 1' },
    { tier: 'A', level: 100, label: 'A - 100' },
  ];

  return (
    <div className="md:hidden space-y-2.5 pb-6">
      {/* KOMPAKTE MOBILE TOP-NAVIGATION */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#D8D8D8] dark:bg-[#171B23] p-1 border border-[#B8B8B8] dark:border-[#303746] shadow-sm">
          {(
            [
              ['analyze', tabLabels?.analyze || 'Analyse', Activity],
              ['compare', tabLabels?.compare || 'Vergleich', BarChart3],
              ['xp-table', tabLabels?.rules || 'XP-Regeln', Award],
            ] as Array<[BoardViewTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const active = boardTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onBoardTabChange(id)}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#2E2E2E] dark:text-[#C5CCD8] active:bg-black/10 dark:active:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Zeitraum-Filter nur auf Analyse & Vergleich */}
        {boardTab !== 'xp-table' && (
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-4 gap-1 rounded-xl bg-[#E2E2E2] dark:bg-[#1A1F29] p-0.5 border border-[#C0C0C0] dark:border-[#303746]">
              {RANGE_OPTIONS_SHORT.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onRangeChange(opt.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                    range === opt.id
                      ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                      : 'text-[#444] dark:text-[#A9B2C2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="h-[34px] w-[36px] rounded-xl border border-[#B8B8B8] dark:border-[#343C4C] bg-[#EFEFEF] dark:bg-[#1F2532] flex items-center justify-center shrink-0"
              aria-label="Aktualisieren"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {/* ====================================================================
          MOBILE TAB 1: ANALYSE
         ==================================================================== */}
      {boardTab === 'analyze' && !selectedProfile && (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-dashed border-[#B4B4B4] dark:border-[#343C4C] p-8 text-center space-y-3">
          <p className="text-xs font-bold opacity-80">Noch keine Einträge im Skill Board vorhanden.</p>
          {isAdmin && onOpenManageHorses && (
            <button
              type="button"
              onClick={onOpenManageHorses}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] text-white px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>{manageBtnLabel}</span>
            </button>
          )}
        </div>
      )}

      {boardTab === 'analyze' && selectedProfile && (
        <div className="space-y-2.5">
          {/* Horizontal wischbare Pferde-Auswahl */}
          <div
            data-no-page-swipe="true"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
          >
            {horses.map((p) => {
              const active = p.horse._id === selectedProfile.horse._id;
              return (
                <button
                  key={p.horse._id}
                  type="button"
                  onClick={() => onSelectHorse(p.horse._id)}
                  style={{ borderColor: active ? p.horse.colorHex : undefined }}
                  className={`flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 shrink-0 transition text-left ${
                    active
                      ? 'bg-white dark:bg-[#1F2736] shadow-md'
                      : 'bg-[#E8E8E8] dark:bg-[#191E28] border-[#C2C2C2] dark:border-[#303746] opacity-80'
                  }`}
                >
                  <div
                    className="h-9 w-9 rounded-xl overflow-hidden border-2 shrink-0 flex items-center justify-center text-xs font-black text-white"
                    style={{
                      borderColor: p.horse.colorHex,
                      backgroundColor: p.horse.colorHex,
                    }}
                  >
                    {p.horse.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.horse.imageUrl}
                        alt={p.horse.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      p.horse.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="pr-1">
                    <div className="text-xs font-black leading-tight text-[#141414] dark:text-white">
                      {p.horse.name}
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span
                        style={{ backgroundColor: p.tierColorHex }}
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none"
                      >
                        {p.tierBadgeLabel}
                      </span>
                      <span className="text-[10px] font-bold text-[#666] dark:text-[#9CA3AF]">
                        {formatNumberDe(p.allTimeXp)} XP
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}

            {isAdmin && onOpenManageHorses && (
              <button
                type="button"
                onClick={onOpenManageHorses}
                className="flex items-center gap-1.5 rounded-2xl border-2 border-dashed border-[#1473e6]/70 bg-[#1473e6]/10 text-[#1473e6] dark:text-[#7DD3FC] px-3 py-2.5 shrink-0 text-xs font-extrabold"
                title={manageBtnLabel}
              >
                <Settings2 className="h-4 w-4 shrink-0" />
                <span>Verwalten</span>
              </button>
            )}
          </div>

          {/* Kompakte Hero-Karte des ausgewaehlten Pferdes */}
          <div
            className="rounded-2xl bg-white dark:bg-[#1B212C] border-2 p-3.5 space-y-3 shadow-sm"
            style={{ borderColor: selectedProfile.horse.colorHex }}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="relative h-14 w-14 rounded-2xl overflow-hidden border-2 shrink-0 shadow-sm"
                  style={{ borderColor: selectedProfile.horse.colorHex }}
                >
                  {selectedProfile.horse.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedProfile.horse.imageUrl}
                      alt={selectedProfile.horse.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="h-full w-full flex items-center justify-center text-lg font-black text-white"
                      style={{
                        background: `linear-gradient(135deg, ${selectedProfile.horse.colorHex}, #1e293b)`,
                      }}
                    >
                      {selectedProfile.horse.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={uploadingHorseId === selectedProfile.horse._id}
                      onClick={() => onTriggerImageUpload(selectedProfile.horse._id)}
                      className="absolute bottom-0 right-0 h-6 w-6 rounded-tl-lg bg-black/75 text-white flex items-center justify-center"
                      aria-label={`Bild für ${selectedProfile.horse.name} hochladen`}
                    >
                      {uploadingHorseId === selectedProfile.horse._id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Camera className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-base font-black text-[#141414] dark:text-white leading-tight truncate">
                      {selectedProfile.horse.name}
                    </h2>
                    <span
                      style={{ backgroundColor: selectedProfile.tierColorHex }}
                      className="px-1.5 py-0.5 rounded text-[10px] font-black text-white leading-none"
                    >
                      {selectedProfile.tierBadgeLabel}
                    </span>
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                      #{selectedProfile.rankPosition}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#1473e6] dark:text-[#7DD3FC] mt-0.5">
                    {selectedProfile.rankTitle}
                  </div>
                  <div className="text-[10.5px] text-[#666] dark:text-[#9CA3AF]">
                    {selectedProfile.lastTrainedDate
                      ? selectedProfile.daysSinceLastTrained === 0
                        ? 'Heute trainiert'
                        : selectedProfile.daysSinceLastTrained === 1
                        ? 'Gestern trainiert'
                        : `Zuletzt vor ${selectedProfile.daysSinceLastTrained} Tagen`
                      : 'Noch keine Doku'}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-lg font-black text-amber-600 dark:text-amber-300 leading-none">
                  {formatNumberDe(selectedProfile.allTimeXp)}
                </div>
                <div className="text-[9.5px] font-bold uppercase opacity-65 mt-0.5">XP</div>
                {isAdmin && (
                  <div className="mt-1 flex items-center justify-end gap-2">
                    {selectedProfile.horse.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteHorseImage(selectedProfile.horse._id, selectedProfile.horse.name)
                        }
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300"
                        title="Pferdebild entfernen"
                      >
                        <Trash2 className="h-3 w-3" /> Foto
                      </button>
                    )}
                    {onDeleteHorse && (
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteHorse(selectedProfile.horse._id, selectedProfile.horse.name)
                        }
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-500"
                        title={`${selectedProfile.horse.name} aus Skill Board & Plan entfernen`}
                      >
                        <Trash2 className="h-3 w-3" /> Entfernen
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* XP-Fortschritt */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10.5px] font-bold">
                <span className="text-[#555] dark:text-[#A3ACB9]">
                  Level {selectedProfile.tierLevel}/100 (Stufe {selectedProfile.tier})
                </span>
                <span className="text-[#555] dark:text-[#A3ACB9]">
                  {selectedProfile.overallLevel >= selectedProfile.maxOverallLevel
                    ? 'MAX (A - 100)'
                    : `Ziel: ${formatNumberDe(selectedProfile.nextLevelXp)} XP`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#D6D6D6] dark:bg-[#2B3343] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(4, selectedProfile.levelProgressPct)}%`,
                    background: `linear-gradient(90deg, ${selectedProfile.horse.colorHex}, #38BDF8)`,
                  }}
                />
              </div>
            </div>

            {/* 7-Stufen G -> A */}
            <div className="grid grid-cols-7 gap-1">
              {HORSE_SKILL_TIERS.map((t) => {
                const completed = t.index < selectedProfile.tierIndex;
                const active = t.index === selectedProfile.tierIndex;
                return (
                  <div
                    key={t.code}
                    style={
                      active
                        ? { backgroundColor: t.colorHex, borderColor: t.colorHex }
                        : completed
                        ? { backgroundColor: `${t.colorHex}33`, borderColor: t.colorHex }
                        : undefined
                    }
                    className={`rounded-lg border py-1 text-center ${
                      active
                        ? 'text-white shadow-sm'
                        : completed
                        ? 'text-[#141414] dark:text-white'
                        : 'bg-black/5 dark:bg-white/5 border-[#CCCCCC] dark:border-[#323A4A] text-[#777]'
                    }`}
                  >
                    <div className="text-[11px] font-black leading-none">{t.code}</div>
                    <div className="text-[8.5px] font-bold leading-none mt-0.5 opacity-90">
                      {active ? selectedProfile.tierLevel : completed ? '✓' : '·'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 3 KPI-Kacheln */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#141820] px-2 py-1.5">
                <div className="text-[9.5px] uppercase font-bold opacity-65">Einheiten</div>
                <div className="text-sm font-black">{selectedProfile.sessionsCount}</div>
              </div>
              <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#141820] px-2 py-1.5">
                <div className="text-[9.5px] uppercase font-bold opacity-65">Wohlfühl</div>
                <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                  {selectedProfile.moodScorePct !== null ? `${selectedProfile.moodScorePct}%` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#141820] px-2 py-1.5">
                <div className="text-[9.5px] uppercase font-bold opacity-65">Balance</div>
                <div className="text-sm font-black text-sky-600 dark:text-sky-400">
                  {selectedProfile.balanceScorePct}%
                </div>
              </div>
            </div>
          </div>

          {/* 4 Mobile Unter-Tabs */}
          <div
            data-no-page-swipe="true"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
          >
            {(
              [
                ['focus', 'Übungsbedarf'],
                ['radar', 'Radar & Stimmung'],
                ['xp', 'Aufgaben & Doku'],
                ['rank', 'Rangliste'],
              ] as Array<[MobileAnalyzeSubTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAnalyzeSubTab(id)}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold border shrink-0 transition ${
                  analyzeSubTab === id
                    ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                    : 'bg-[#E6E6E6] dark:bg-[#1B212C] border-[#BDBDBD] dark:border-[#343C4C] text-[#333] dark:text-[#CBD5E1]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Sub-Tab A: Übungsbedarf */}
          {analyzeSubTab === 'focus' && (
            <div className="space-y-2">
              {selectedProfile.recommendations.map((rec) => {
                const badgeCls =
                  rec.priority === 'hoch'
                    ? 'bg-rose-500/12 border-rose-500/50 text-rose-800 dark:text-rose-200'
                    : rec.priority === 'mittel'
                    ? 'bg-amber-500/12 border-amber-500/50 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-500/12 border-emerald-500/40 text-emerald-800 dark:text-emerald-200';
                const pillLabel =
                  rec.priority === 'hoch'
                    ? 'Mehr üben'
                    : rec.priority === 'mittel'
                    ? 'Bald planen'
                    : 'Gut im Plan';

                return (
                  <div key={rec.categoryId} className={`rounded-2xl border p-3 space-y-1.5 ${badgeCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">{rec.headline}</span>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-black/10 dark:bg-black/25 shrink-0">
                        {pillLabel}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90">{rec.detail}</p>
                    {rec.suggestedActivities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {rec.suggestedActivities.map((sa) => (
                          <span
                            key={sa.key}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/85 dark:bg-[#141820]/85 border border-black/10 dark:border-white/10 px-2 py-1 text-[11px] font-bold text-[#141414] dark:text-[#E5E7EB]"
                          >
                            <span>{sa.label}</span>
                            <span className="text-amber-600 dark:text-amber-300">+{sa.xp} XP</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                  Trainings-Anteile ({selectedProfile.horse.name})
                </h3>
                <HorseCategoryDonut
                  categories={selectedProfile.categories}
                  centerLabel={`${formatNumberDe(selectedProfile.rangeXp)}`}
                  centerSublabel="XP"
                />
              </div>
            </div>
          )}

          {/* Sub-Tab B: Radar & Stimmung */}
          {analyzeSubTab === 'radar' && (
            <div className="space-y-2.5">
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                    Skill-Radar
                  </span>
                  <button
                    type="button"
                    onClick={() => onBoardTabChange('compare')}
                    className="text-[11px] font-extrabold text-[#1473e6] dark:text-[#60A5FA]"
                  >
                    Im Duell vergleichen →
                  </button>
                </div>
                <HorseRadarChart
                  primaryName={selectedProfile.horse.name}
                  primaryColor={selectedProfile.horse.colorHex}
                  primaryCategories={selectedProfile.categories}
                />
              </div>

              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-emerald-500" />
                  Stimmung &amp; Betreuer
                </h3>

                <div className="grid grid-cols-5 gap-1.5">
                  {PONY_CARE_MOODS.map((m) => (
                    <div
                      key={m.key}
                      className="rounded-xl bg-white dark:bg-[#232936] border border-[#CCCCCC] dark:border-[#374052] py-2 text-center"
                    >
                      <div className="text-base leading-none">{m.emoji}</div>
                      <div className="text-xs font-black mt-1">
                        {selectedProfile.moodCounts[m.key] || 0}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedProfile.topCarers.length > 0 && (
                  <div className="pt-2 border-t border-[#CCCCCC] dark:border-[#303746] space-y-1.5">
                    <div className="text-[10.5px] font-extrabold uppercase opacity-70 flex items-center gap-1">
                      <Users className="h-3 w-3" /> Aktivste Betreuer
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProfile.topCarers.map((c) => (
                        <span
                          key={c.name}
                          className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#232936] border border-[#C6C6C6] dark:border-[#384154] px-2.5 py-1 text-[11px] font-bold"
                        >
                          <span>{c.name}</span>
                          <span className="text-[#1473e6] dark:text-[#7DD3FC]">{c.sessions}x</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-sky-500" />
                  XP-Zeitverlauf
                </h3>
                <HorseTrendChart
                  trend={selectedProfile.trend}
                  accentColor={selectedProfile.horse.colorHex}
                  primaryName={selectedProfile.horse.name}
                />
              </div>
            </div>
          )}

          {/* Sub-Tab C: Aufgaben-XP & Doku */}
          {analyzeSubTab === 'xp' && (
            <div className="space-y-2.5">
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <BarChart3 className="h-3.5 w-3.5 text-[#1473e6]" />
                    Erledigte Aufgaben
                  </h3>
                  <span className="text-xs font-black text-sky-600 dark:text-sky-400">
                    {formatNumberDe(selectedProfile.rangeXp)} XP
                  </span>
                </div>

                <div className="space-y-2">
                  {(() => {
                    const maxActXp = Math.max(
                      1,
                      ...selectedProfile.activities.map((a) => a.totalXp)
                    );
                    return selectedProfile.activities.map((act) => {
                      const pct =
                        act.totalXp > 0
                          ? Math.max(4, Math.round((act.totalXp / maxActXp) * 100))
                          : 0;
                      return (
                        <div key={act.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold truncate">{act.label}</span>
                            <span
                              style={{ color: act.count > 0 ? act.colorHex : undefined }}
                              className={`text-[11px] font-extrabold shrink-0 ${
                                act.count === 0 ? 'opacity-45' : ''
                              }`}
                            >
                              {act.count}x • +{act.totalXp} XP
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#D0D0D0] dark:bg-[#282F3E] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: act.colorHex }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#1473e6]" />
                  Was {selectedProfile.horse.name} gemacht hat ({filteredSessions.length})
                </h3>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sessionSearch}
                    onChange={(e) => setSessionSearch(e.target.value)}
                    placeholder="Nach Reiter, Übung oder Notiz filtern..."
                    className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#3A4356] bg-white dark:bg-[#141820] pl-8 pr-8 py-2 text-xs outline-none focus:border-[#1473e6]"
                  />
                  {sessionSearch && (
                    <button
                      type="button"
                      onClick={() => setSessionSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-65"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div
                  data-no-page-swipe="true"
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar"
                >
                  <button
                    type="button"
                    onClick={() => setSessionCatFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      sessionCatFilter === 'all'
                        ? 'bg-[#1473e6] text-white'
                        : 'bg-black/8 dark:bg-white/10'
                    }`}
                  >
                    Alle
                  </button>
                  {HORSE_SKILL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSessionCatFilter(cat.id)}
                      style={
                        sessionCatFilter === cat.id
                          ? { backgroundColor: cat.colorHex }
                          : undefined
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                        sessionCatFilter === cat.id ? 'text-white' : 'bg-black/8 dark:bg-white/10'
                      }`}
                    >
                      {cat.shortTitle}
                    </button>
                  ))}
                </div>

                {filteredSessions.length === 0 ? (
                  <div className="rounded-xl bg-white/70 dark:bg-[#141820] p-5 text-center text-xs opacity-75">
                    Noch keine passenden Doku-Einträge vorhanden.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredSessions.map((sess) => {
                      const moodMeta = sess.mood ? PONY_CARE_MOOD_MAP[sess.mood] : null;
                      return (
                        <div
                          key={sess._id}
                          className="rounded-xl bg-white dark:bg-[#151A22] border border-[#CCCCCC] dark:border-[#2E3647] p-2.5 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-extrabold">{formatYmdShortDe(sess.date)}</span>
                              <span className="text-[11px] opacity-75 truncate">
                                • {sess.carerName}
                              </span>
                              {moodMeta && <span>{moodMeta.emoji}</span>}
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px] font-black shrink-0">
                              +{sess.totalXp} XP
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {sess.activities.map((a) => (
                              <span
                                key={`${sess._id}-${a.key}`}
                                style={{
                                  borderColor: `${a.colorHex}66`,
                                  backgroundColor: `${a.colorHex}20`,
                                }}
                                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold"
                              >
                                {a.label} +{a.xp}
                              </span>
                            ))}
                          </div>
                          {sess.note && (
                            <div className="text-[11px] opacity-80 italic">„{sess.note}“</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Sub-Tab D: Rangliste */}
          {analyzeSubTab === 'rank' && (
            <div className="space-y-2">
              {leaderboard.map((entry, idx) => {
                const isCur = entry.horse._id === selectedProfile.horse._id;
                return (
                  <button
                    key={entry.horse._id}
                    type="button"
                    onClick={() => {
                      onSelectHorse(entry.horse._id);
                      setAnalyzeSubTab('focus');
                    }}
                    className={`w-full rounded-2xl p-3 border-2 flex items-center justify-between gap-3 text-left transition ${
                      isCur
                        ? 'bg-white dark:bg-[#1F2736] border-[#1473e6]'
                        : 'bg-[#EDEDED] dark:bg-[#1B202A] border-[#C4C4C4] dark:border-[#303746]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`text-sm font-black w-6 text-center shrink-0 ${
                          idx === 0
                            ? 'text-amber-500'
                            : idx === 1
                            ? 'text-slate-400'
                            : idx === 2
                            ? 'text-orange-500'
                            : 'opacity-60'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div
                        className="h-10 w-10 rounded-xl overflow-hidden border-2 shrink-0 flex items-center justify-center text-xs font-black text-white"
                        style={{
                          borderColor: entry.horse.colorHex,
                          backgroundColor: entry.horse.colorHex,
                        }}
                      >
                        {entry.horse.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={entry.horse.imageUrl}
                            alt={entry.horse.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          entry.horse.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-black truncate">{entry.horse.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            style={{ backgroundColor: entry.tierColorHex }}
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none"
                          >
                            {entry.tierBadgeLabel}
                          </span>
                          <span className="text-[11px] opacity-75">
                            {entry.allTimeSessionsCount} Einh. • {entry.balanceScorePct}% Bal.
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-amber-600 dark:text-amber-300">
                        {formatNumberDe(entry.allTimeXp)}
                      </div>
                      <div className="text-[9.5px] font-bold opacity-65">XP</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MOBILE TAB 2: VERGLEICH (Selbsterklaerendes VS-Duell sofort ganz oben!)
         ==================================================================== */}
      {boardTab === 'compare' && selectedProfile && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCompareSubTab('duel')}
              className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                compareSubTab === 'duel'
                  ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                  : 'bg-[#E6E6E6] dark:bg-[#1B202A] border-[#BDBDBD] dark:border-[#343C4C]'
              }`}
            >
              2 Pferde im Duell
            </button>
            <button
              type="button"
              onClick={() => setCompareSubTab('all')}
              className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                compareSubTab === 'all'
                  ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                  : 'bg-[#E6E6E6] dark:bg-[#1B202A] border-[#BDBDBD] dark:border-[#343C4C]'
              }`}
            >
              Alle {horses.length} Pferde
            </button>
          </div>

          {compareSubTab === 'duel' ? (
            <>
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3 space-y-2.5 shadow-sm">
                <div className="text-center text-xs font-extrabold text-[#141414] dark:text-white">
                  Tippe auf Pferd A oder B, um das Duell zu wechseln
                </div>

                {/* Slot A  ⇄  Slot B */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPickingSlot('A')}
                    className={`rounded-xl border-2 p-2.5 text-left transition ${
                      pickingSlot === 'A'
                        ? 'bg-[#1473e6]/15 border-[#1473e6] ring-2 ring-[#1473e6]/40'
                        : 'bg-white dark:bg-[#141820] border-[#1473e6]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded bg-[#1473e6] text-white leading-none">
                        Pferd A
                      </span>
                      <span
                        style={{ backgroundColor: selectedProfile.tierColorHex }}
                        className="text-[9.5px] font-black px-1.5 py-0.5 rounded text-white leading-none"
                      >
                        {selectedProfile.tierBadgeLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="h-9 w-9 rounded-lg overflow-hidden shrink-0 flex items-center justify-center text-xs font-black text-white"
                        style={{ backgroundColor: selectedProfile.horse.colorHex }}
                      >
                        {selectedProfile.horse.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={selectedProfile.horse.imageUrl}
                            alt={selectedProfile.horse.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          selectedProfile.horse.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate">
                          {selectedProfile.horse.name}
                        </div>
                        <div className="text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                          {formatNumberDe(selectedProfile.allTimeXp)} XP
                        </div>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onSwapCompare}
                    className="h-9 w-9 rounded-full bg-[#2E3238] dark:bg-[#2A3346] text-white flex items-center justify-center shadow active:scale-95 transition"
                    title="Pferd A und B tauschen"
                    aria-label="Pferde tauschen"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>

                  {effectiveHorseB ? (
                    <button
                      type="button"
                      onClick={() => setPickingSlot('B')}
                      className={`rounded-xl border-2 p-2.5 text-left transition ${
                        pickingSlot === 'B'
                          ? 'bg-pink-500/15 border-pink-500 ring-2 ring-pink-500/40'
                          : 'bg-white dark:bg-[#141820] border-pink-500/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded bg-pink-600 text-white leading-none">
                          Pferd B
                        </span>
                        <span
                          style={{ backgroundColor: effectiveHorseB.tierColorHex }}
                          className="text-[9.5px] font-black px-1.5 py-0.5 rounded text-white leading-none"
                        >
                          {effectiveHorseB.tierBadgeLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="h-9 w-9 rounded-lg overflow-hidden shrink-0 flex items-center justify-center text-xs font-black text-white"
                          style={{ backgroundColor: effectiveHorseB.horse.colorHex }}
                        >
                          {effectiveHorseB.horse.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={effectiveHorseB.horse.imageUrl}
                              alt={effectiveHorseB.horse.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            effectiveHorseB.horse.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate">
                            {effectiveHorseB.horse.name}
                          </div>
                          <div className="text-[10.5px] font-bold text-pink-600 dark:text-pink-400">
                            {formatNumberDe(effectiveHorseB.allTimeXp)} XP
                          </div>
                        </div>
                      </div>
                    </button>
                  ) : (
                    <div className="rounded-xl border-2 border-dashed border-pink-500/50 p-3 text-center text-[11px] opacity-70">
                      Kein 2. Pferd
                    </div>
                  )}
                </div>

                {/* 1-Tipp Pferde-Chips */}
                <div className="space-y-1">
                  <div className="text-[10.5px] font-bold text-[#555] dark:text-[#9CA3AF]">
                    Wähle jetzt{' '}
                    <span className={pickingSlot === 'A' ? 'text-[#1473e6]' : 'text-pink-500'}>
                      Pferd {pickingSlot}
                    </span>
                    :
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {horses.map((h) => {
                      const isA = h.horse._id === selectedProfile.horse._id;
                      const isB = effectiveHorseB?.horse._id === h.horse._id;
                      return (
                        <button
                          key={h.horse._id}
                          type="button"
                          onClick={() => handlePickDuelHorse(h.horse._id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                            isA
                              ? 'bg-[#1473e6] text-white border-[#1473e6]'
                              : isB
                              ? 'bg-pink-600 text-white border-pink-600'
                              : 'bg-white dark:bg-[#141820] border-[#BDBDBD] dark:border-[#343C4C]'
                          }`}
                        >
                          <span>{h.horse.name}</span>
                          {(isA || isB) && (
                            <span className="text-[9.5px] font-black px-1 rounded bg-black/25">
                              {isA ? 'A' : 'B'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Kopf-an-Kopf Kennzahlen */}
              {effectiveHorseB && (
                <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-center opacity-80">
                    Direkter Kennzahlen-Vergleich
                  </h3>
                  <div className="space-y-2 text-xs">
                    {[
                      {
                        label: 'Gesamt-XP',
                        aVal: selectedProfile.allTimeXp,
                        bVal: effectiveHorseB.allTimeXp,
                        aTxt: `${formatNumberDe(selectedProfile.allTimeXp)} XP`,
                        bTxt: `${formatNumberDe(effectiveHorseB.allTimeXp)} XP`,
                      },
                      {
                        label: 'Einheiten',
                        aVal: selectedProfile.sessionsCount,
                        bVal: effectiveHorseB.sessionsCount,
                        aTxt: `${selectedProfile.sessionsCount}x`,
                        bTxt: `${effectiveHorseB.sessionsCount}x`,
                      },
                      {
                        label: 'Balance',
                        aVal: selectedProfile.balanceScorePct,
                        bVal: effectiveHorseB.balanceScorePct,
                        aTxt: `${selectedProfile.balanceScorePct}%`,
                        bTxt: `${effectiveHorseB.balanceScorePct}%`,
                      },
                      {
                        label: 'Wohlfühl',
                        aVal: selectedProfile.moodScorePct ?? -1,
                        bVal: effectiveHorseB.moodScorePct ?? -1,
                        aTxt:
                          selectedProfile.moodScorePct !== null
                            ? `${selectedProfile.moodScorePct}%`
                            : '—',
                        bTxt:
                          effectiveHorseB.moodScorePct !== null
                            ? `${effectiveHorseB.moodScorePct}%`
                            : '—',
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-white dark:bg-[#141820] border border-[#CCCCCC] dark:border-[#2E3647] px-3 py-2"
                      >
                        <span
                          className={`font-black ${
                            row.aVal > row.bVal
                              ? 'text-[#1473e6] dark:text-[#60A5FA]'
                              : 'opacity-80'
                          }`}
                        >
                          {row.aTxt} {row.aVal > row.bVal ? '★' : ''}
                        </span>
                        <span className="text-[10.5px] font-bold uppercase opacity-65">
                          {row.label}
                        </span>
                        <span
                          className={`font-black text-right ${
                            row.bVal > row.aVal ? 'text-pink-500' : 'opacity-80'
                          }`}
                        >
                          {row.bVal > row.aVal ? '★ ' : ''}
                          {row.bTxt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5-Kategorien Balkenvergleich */}
              {effectiveHorseB && (
                <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-center opacity-80">
                    Stärken nach Trainingsbereich
                  </h3>
                  {HORSE_SKILL_CATEGORIES.map((meta, idx) => {
                    const aCat = selectedProfile.categories[idx];
                    const bCat = effectiveHorseB.categories[idx];
                    const maxBoth = Math.max(1, aCat.totalXp, bCat.totalXp);
                    return (
                      <div key={meta.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-[#1473e6] dark:text-[#60A5FA]">
                            {aCat.totalXp} XP
                          </span>
                          <span>
                            {meta.emoji} {meta.title}
                          </span>
                          <span className="text-pink-500">{bCat.totalXp} XP</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#282F3E] overflow-hidden flex justify-end">
                            <div
                              className="h-full rounded-full bg-[#1473e6]"
                              style={{ width: `${Math.round((aCat.totalXp / maxBoth) * 100)}%` }}
                            />
                          </div>
                          <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#282F3E] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-pink-500"
                              style={{ width: `${Math.round((bCat.totalXp / maxBoth) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Radar & Verlauf */}
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-center opacity-80">
                  Skill-Radar im Vergleich
                </h3>
                <HorseRadarChart
                  primaryName={selectedProfile.horse.name}
                  primaryColor="#1473e6"
                  primaryCategories={selectedProfile.categories}
                  compareName={effectiveHorseB?.horse.name || null}
                  compareColor="#EC4899"
                  compareCategories={effectiveHorseB?.categories || null}
                />
              </div>

              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-center opacity-80">
                  XP-Verlauf im Vergleich
                </h3>
                <HorseTrendChart
                  trend={selectedProfile.trend}
                  accentColor="#1473e6"
                  compareTrend={effectiveHorseB?.trend || null}
                  compareColor="#EC4899"
                  primaryName={selectedProfile.horse.name}
                  compareName={effectiveHorseB?.horse.name || null}
                />
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              {horses.map((p) => {
                const need = p.recommendations[0];
                return (
                  <button
                    key={p.horse._id}
                    type="button"
                    onClick={() => {
                      onSelectHorse(p.horse._id);
                      onBoardTabChange('analyze');
                    }}
                    className="w-full rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3 text-left space-y-2 active:scale-[0.99] transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="h-10 w-10 rounded-xl overflow-hidden border-2 shrink-0 flex items-center justify-center text-xs font-black text-white"
                          style={{
                            borderColor: p.horse.colorHex,
                            backgroundColor: p.horse.colorHex,
                          }}
                        >
                          {p.horse.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.horse.imageUrl}
                              alt={p.horse.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            p.horse.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-black truncate">{p.horse.name}</span>
                            <span
                              style={{ backgroundColor: p.tierColorHex }}
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none"
                            >
                              {p.tierBadgeLabel}
                            </span>
                          </div>
                          <div className="text-[11px] opacity-75">
                            {p.sessionsCount} Einh. • Balance {p.balanceScorePct}% • Wohlfühl{' '}
                            {p.moodScorePct !== null ? `${p.moodScorePct}%` : '—'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-black text-amber-600 dark:text-amber-300">
                          {formatNumberDe(p.allTimeXp)} XP
                        </div>
                        <div className="text-[10px] font-bold opacity-65">Rang #{p.rankPosition}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1 text-center text-[10px]">
                      {p.categories.map((cat) => (
                        <div
                          key={cat.id}
                          className="rounded-lg bg-white dark:bg-[#141820] py-1 px-0.5 border border-[#CCCCCC] dark:border-[#2C3444]"
                        >
                          <div className="opacity-70 truncate">
                            {cat.id === 'freie_bewegung'
                              ? 'Frei'
                              : cat.id === 'regeneration'
                              ? 'Reg.'
                              : cat.title.slice(0, 5)}
                          </div>
                          <div className="font-black" style={{ color: cat.colorHex }}>
                            {cat.totalXp}
                          </div>
                        </div>
                      ))}
                    </div>

                    {need && (
                      <div className="text-[11px] font-bold flex items-center justify-between pt-0.5">
                        <span className="opacity-75">Übungsbedarf:</span>
                        <span
                          className={
                            need.priority === 'hoch'
                              ? 'text-rose-600 dark:text-rose-300'
                              : need.priority === 'mittel'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-600 dark:text-emerald-300'
                          }
                        >
                          {need.categoryTitle}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MOBILE TAB 3: XP-REGELN (SOFORT GANZ OBEN SICHTBAR!)
         ==================================================================== */}
      {boardTab === 'xp-table' && (
        <div className="space-y-3">
          {isAdmin ? (
            <div className="rounded-2xl bg-[#E6ECF5] dark:bg-[#1C2433] border-2 border-[#1473e6]/55 p-3.5 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-[#141414] dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[#1473e6] shrink-0" />
                    Admin: XP &amp; Stufen-Tempo anpassen
                  </h3>
                  <p className="text-[11px] opacity-75 mt-0.5">
                    Nur für Administratoren bearbeitbar. Gilt sofort für alle Pferde.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={onResetConfig}
                  className="p-2 rounded-xl border border-[#A8A8A8] dark:border-[#434D60] bg-white dark:bg-[#232B3A] shrink-0"
                  title="Auf Standardwerte zurücksetzen"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {HORSE_SKILL_PACING_PRESETS.map((preset) => {
                  const active =
                    activeCfg.levelBaseXp === preset.levelBaseXp &&
                    activeCfg.levelStepXp === preset.levelStepXp &&
                    activeCfg.maxXpPerSession === preset.maxXpPerSession;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className={`rounded-xl border p-2 text-left transition ${
                        active
                          ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                          : 'bg-white dark:bg-[#141923] border-[#C2C2C2] dark:border-[#343E52]'
                      }`}
                    >
                      <div className="text-[11.5px] font-extrabold flex items-center justify-between gap-1">
                        <span>{preset.label}</span>
                        {active && <Check className="h-3 w-3 shrink-0" />}
                      </div>
                      <div className={`text-[9.5px] mt-0.5 ${active ? 'text-white/85' : 'opacity-70'}`}>
                        G: {preset.levelBaseXp} XP/Lv • +{preset.levelStepXp}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2">
                  <label className="block text-[9.5px] font-extrabold uppercase opacity-75">
                    XP/Lv (G)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={activeCfg.levelBaseXp}
                    onChange={(e) => onUpdateCurveField('levelBaseXp', Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1D2330] px-2 py-1 text-sm font-black outline-none focus:border-[#1473e6]"
                  />
                </div>
                <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2">
                  <label className="block text-[9.5px] font-extrabold uppercase opacity-75">
                    +XP/Stufe
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={activeCfg.levelStepXp}
                    onChange={(e) => onUpdateCurveField('levelStepXp', Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1D2330] px-2 py-1 text-sm font-black outline-none focus:border-[#1473e6]"
                  />
                </div>
                <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2">
                  <label className="block text-[9.5px] font-extrabold uppercase opacity-75">
                    Max/Doku
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={250}
                    value={activeCfg.maxXpPerSession}
                    onChange={(e) => onUpdateCurveField('maxXpPerSession', Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1D2330] px-2 py-1 text-sm font-black outline-none focus:border-[#1473e6]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#E6E6E6] dark:bg-[#1B202A] border border-[#BDBDBD] dark:border-[#323A4A] px-3 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#555] dark:text-[#B5BDCB]">
              <Lock className="h-4 w-4 text-violet-500 shrink-0" />
              <span>
                Übersicht der XP-Punkte &amp; Stufen (G → A). Nur Administratoren können diese Werte ändern.
              </span>
            </div>
          )}

          {/* Aufgaben-XP Liste */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                <Award className="h-4 w-4 text-amber-500" />
                XP pro Aufgabe
              </h3>
              {activeCfg.maxXpPerSession > 0 && (
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-black/8 dark:bg-white/10">
                  Max. {activeCfg.maxXpPerSession} XP / Doku
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {[...data.xpRules]
                .map((r) => ({ ...r, xp: activeCfg.activityXp[r.key] ?? r.xp }))
                .sort((a, b) => b.xp - a.xp)
                .map((rule) => {
                  const dm = DIFFICULTY_META[rule.difficulty];
                  return (
                    <div
                      key={rule.key}
                      className="rounded-xl bg-white dark:bg-[#151A22] border border-[#CCCCCC] dark:border-[#2E3647] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{rule.label}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: rule.colorHex }}
                          />
                          <span className="text-[10px] opacity-75">{rule.categoryLabel}</span>
                          <span
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border leading-none ${dm.badgeCls}`}
                          >
                            {dm.label}
                          </span>
                        </div>
                      </div>

                      {isAdmin ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={250}
                            value={rule.xp}
                            onChange={(e) => onUpdateActivityXp(rule.key, Number(e.target.value))}
                            className="w-16 rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1F2633] px-2 py-1 text-right text-xs font-black text-amber-600 dark:text-amber-300 outline-none focus:border-[#1473e6]"
                            aria-label={`XP für ${rule.label}`}
                          />
                          <span className="text-[10.5px] font-bold opacity-70">XP</span>
                        </div>
                      ) : (
                        <span className="text-xs font-black text-amber-600 dark:text-amber-300 shrink-0">
                          +{rule.xp} XP
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Wohlfühl-Bonus */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <Info className="h-4 w-4 text-emerald-500" />
              Wohlfühl-Bonus
            </h4>
            <div className="space-y-1.5">
              {PONY_CARE_MOODS.map((m) => {
                const moodVal = activeCfg.moodBonusXp[m.key] ?? 0;
                return (
                  <div
                    key={m.key}
                    className="flex items-center justify-between rounded-xl bg-white dark:bg-[#151A22] border border-[#CCCCCC] dark:border-[#2E3647] px-3 py-2 text-xs"
                  >
                    <span className="font-bold">
                      {m.emoji} {m.label}
                    </span>
                    {isAdmin ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={moodVal}
                          onChange={(e) => onUpdateMoodXp(m.key, Number(e.target.value))}
                          className="w-14 rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1F2633] px-1.5 py-1 text-right text-xs font-black text-emerald-600 dark:text-emerald-400 outline-none focus:border-[#1473e6]"
                          aria-label={`Wohlfühl-Bonus für ${m.label}`}
                        />
                        <span className="text-[10.5px] font-bold opacity-70">XP</span>
                      </div>
                    ) : (
                      <span className="font-black text-emerald-600 dark:text-emerald-400">
                        +{moodVal} XP
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stufen-Meilensteine G -> A */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-3.5 space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-violet-500" />
              Stufen G → A (je Lv. 1–100) {configDirty ? '• Vorschau' : ''}
            </h4>
            <div className="space-y-1.5 text-xs">
              {tierMilestones.map((ms) => {
                const tierObj =
                  HORSE_SKILL_TIERS.find((t) => t.code === ms.tier) || HORSE_SKILL_TIERS[0];
                const threshold = xpThresholdForTierLevel(ms.tier, ms.level, activeCfg);
                const perLv = xpPerLevelInTier(tierObj.index, activeCfg);
                return (
                  <div
                    key={ms.label}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/75 dark:bg-[#151A22] px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        style={{ backgroundColor: tierObj.colorHex }}
                        className="px-1.5 py-0.5 rounded text-[10px] font-black text-white leading-none min-w-[46px] text-center"
                      >
                        {ms.label}
                      </span>
                      <span className="text-[10px] opacity-70">{perLv} XP/Lv</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[11px]">
                        {formatNumberDe(threshold)} XP
                      </span>
                      <span className="text-[10px] opacity-65 w-12 text-right">
                        {estimateDuration(threshold)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sticky Admin Speichern-Leiste */}
          {isAdmin && configDirty && (
            <div className="sticky bottom-2 z-20 rounded-2xl bg-[#1473e6] text-white p-2.5 shadow-2xl flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold pl-1">Ungespeicherte XP-Änderungen</span>
              <button
                type="button"
                disabled={savingConfig}
                onClick={onSaveConfig}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#1473e6] px-4 py-2 text-xs font-black shadow-sm active:scale-95 transition"
              >
                {savingConfig ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{savingConfig ? 'Speichert...' : 'Speichern'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
