import {
  HorseSkillActivityStat,
  HorseSkillCategoryId,
  HorseSkillCategoryStat,
  HorseSkillDifficulty,
  HorseSkillProfile,
  HorseSkillRecommendation,
  HorseSkillSessionItem,
  HorseSkillTimeRange,
  HorseSkillTrendPoint,
  HorseSkillXpRule,
  PonyAssignmentRecord,
  PonyCareActivityKey,
  PonyCareMood,
  PonyHorseRecord,
} from '@/types';
import { formatDateYmd, parseYmd } from '@/lib/shifts';

export const HORSE_SKILL_CATEGORIES: Array<{
  id: HorseSkillCategoryId;
  title: string;
  shortTitle: string;
  emoji: string;
  colorHex: string;
  targetSharePct: number;
}> = [
  {
    id: 'reiten',
    title: 'Reiten',
    shortTitle: 'Reiten',
    emoji: '🏇',
    colorHex: '#3B82F6',
    targetSharePct: 28,
  },
  {
    id: 'longieren',
    title: 'Longieren',
    shortTitle: 'Longieren',
    emoji: '⭕',
    colorHex: '#A855F7',
    targetSharePct: 16,
  },
  {
    id: 'bodenarbeit',
    title: 'Bodenarbeit',
    shortTitle: 'Bodenarbeit',
    emoji: '🤝',
    colorHex: '#F59E0B',
    targetSharePct: 22,
  },
  {
    id: 'freie_bewegung',
    title: 'Freie Bewegung',
    shortTitle: 'Frei',
    emoji: '🌿',
    colorHex: '#10B981',
    targetSharePct: 17,
  },
  {
    id: 'regeneration',
    title: 'Regeneration',
    shortTitle: 'Regen.',
    emoji: '💚',
    colorHex: '#EC4899',
    targetSharePct: 17,
  },
];

export const DIFFICULTY_META: Record<
  HorseSkillDifficulty,
  { label: string; badgeCls: string }
> = {
  schwer: {
    label: 'Schwer',
    badgeCls: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
  },
  anspruchsvoll: {
    label: 'Anspruchsvoll',
    badgeCls: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
  },
  mittel: {
    label: 'Mittel',
    badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  leicht: {
    label: 'Leicht',
    badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  basis: {
    label: 'Basis',
    badgeCls: 'bg-slate-500/20 text-slate-300 border-slate-400/40',
  },
};

export const HORSE_SKILL_XP_RULES: HorseSkillXpRule[] = [
  // Reiten (höchste Schwierigkeit -> höchste XP)
  {
    key: 'reiten_dressur',
    label: 'Dressur reiten',
    category: 'reiten',
    categoryLabel: 'Reiten',
    xp: 90,
    difficulty: 'schwer',
    colorHex: '#6366F1',
  },
  {
    key: 'reiten_springen',
    label: 'Springen / Cavaletti',
    category: 'reiten',
    categoryLabel: 'Reiten',
    xp: 85,
    difficulty: 'schwer',
    colorHex: '#0EA5E9',
  },
  {
    key: 'reiten_ausritt',
    label: 'Ausritt',
    category: 'reiten',
    categoryLabel: 'Reiten',
    xp: 65,
    difficulty: 'mittel',
    colorHex: '#38BDF8',
  },
  // Longieren
  {
    key: 'longieren_doppellonge',
    label: 'Doppellonge',
    category: 'longieren',
    categoryLabel: 'Longieren',
    xp: 75,
    difficulty: 'anspruchsvoll',
    colorHex: '#9333EA',
  },
  {
    key: 'longieren_einfach',
    label: 'Longieren (Einfach)',
    category: 'longieren',
    categoryLabel: 'Longieren',
    xp: 45,
    difficulty: 'mittel',
    colorHex: '#C084FC',
  },
  // Bodenarbeit
  {
    key: 'boden_stangenarbeit',
    label: 'Stangenarbeit',
    category: 'bodenarbeit',
    categoryLabel: 'Bodenarbeit',
    xp: 60,
    difficulty: 'mittel',
    colorHex: '#F59E0B',
  },
  {
    key: 'boden_fuehrtraining',
    label: 'Führtraining / Horsemanship',
    category: 'bodenarbeit',
    categoryLabel: 'Bodenarbeit',
    xp: 55,
    difficulty: 'mittel',
    colorHex: '#EAB308',
  },
  {
    key: 'boden_gelassenheit',
    label: 'Gelassenheitstraining',
    category: 'bodenarbeit',
    categoryLabel: 'Bodenarbeit',
    xp: 50,
    difficulty: 'mittel',
    colorHex: '#FB923C',
  },
  // Freie Bewegung
  {
    key: 'frei_freispringen',
    label: 'Freispringen',
    category: 'freie_bewegung',
    categoryLabel: 'Freie Bewegung',
    xp: 55,
    difficulty: 'mittel',
    colorHex: '#10B981',
  },
  {
    key: 'frei_freilaufen',
    label: 'Freilaufen',
    category: 'freie_bewegung',
    categoryLabel: 'Freie Bewegung',
    xp: 35,
    difficulty: 'leicht',
    colorHex: '#22C55E',
  },
  {
    key: 'frei_weide_paddock',
    label: 'Weide / Paddock',
    category: 'freie_bewegung',
    categoryLabel: 'Freie Bewegung',
    xp: 15,
    difficulty: 'basis',
    colorHex: '#84CC16',
  },
  // Regeneration
  {
    key: 'regen_spaziergang',
    label: 'Spaziergang an der Hand',
    category: 'regeneration',
    categoryLabel: 'Regeneration',
    xp: 30,
    difficulty: 'leicht',
    colorHex: '#14B8A6',
  },
  {
    key: 'regen_putzen_massage',
    label: 'Putzen / Massage / Dehnen',
    category: 'regeneration',
    categoryLabel: 'Regeneration',
    xp: 25,
    difficulty: 'leicht',
    colorHex: '#EC4899',
  },
];

const LEGACY_XP_MAP: Partial<Record<PonyCareActivityKey, HorseSkillXpRule>> = {
  bewegt: {
    key: 'bewegt',
    label: 'Bewegt (Legacy)',
    category: 'freie_bewegung',
    categoryLabel: 'Freie Bewegung',
    xp: 35,
    difficulty: 'leicht',
    colorHex: '#22C55E',
  },
  geputzt: {
    key: 'geputzt',
    label: 'Geputzt (Legacy)',
    category: 'regeneration',
    categoryLabel: 'Regeneration',
    xp: 20,
    difficulty: 'basis',
    colorHex: '#EC4899',
  },
  hufe: {
    key: 'hufe',
    label: 'Hufpflege (Legacy)',
    category: 'regeneration',
    categoryLabel: 'Regeneration',
    xp: 20,
    difficulty: 'basis',
    colorHex: '#F472B6',
  },
  gemistet: {
    key: 'gemistet',
    label: 'Gemistet (Legacy)',
    category: 'legacy',
    categoryLabel: 'Stall',
    xp: 15,
    difficulty: 'basis',
    colorHex: '#64748B',
  },
  gefuettert: {
    key: 'gefuettert',
    label: 'Gefüttert (Legacy)',
    category: 'legacy',
    categoryLabel: 'Stall',
    xp: 15,
    difficulty: 'basis',
    colorHex: '#64748B',
  },
  wasser: {
    key: 'wasser',
    label: 'Wasser geprüft (Legacy)',
    category: 'legacy',
    categoryLabel: 'Stall',
    xp: 10,
    difficulty: 'basis',
    colorHex: '#64748B',
  },
  gesundheit_ok: {
    key: 'gesundheit_ok',
    label: 'Gesundheit OK (Legacy)',
    category: 'regeneration',
    categoryLabel: 'Regeneration',
    xp: 10,
    difficulty: 'basis',
    colorHex: '#10B981',
  },
};

export const HORSE_SKILL_RULE_MAP: Partial<Record<PonyCareActivityKey, HorseSkillXpRule>> = {
  ...LEGACY_XP_MAP,
  ...HORSE_SKILL_XP_RULES.reduce((acc, r) => {
    acc[r.key] = r;
    return acc;
  }, {} as Partial<Record<PonyCareActivityKey, HorseSkillXpRule>>),
};

export const MOOD_BONUS_XP: Record<PonyCareMood, number> = {
  sehr_gut: 10,
  gut: 5,
  mittel: 0,
  nicht_gut: 0,
  unzufrieden: 0,
};

const MOOD_NUMERIC_SCORE: Record<PonyCareMood, number> = {
  sehr_gut: 100,
  gut: 80,
  mittel: 60,
  nicht_gut: 35,
  unzufrieden: 15,
};

const LEVEL_RANK_TITLES: Array<{ minLevel: number; title: string }> = [
  { minLevel: 20, title: 'Grand-Prix-Legende' },
  { minLevel: 15, title: 'Stall-Champion' },
  { minLevel: 12, title: 'Dressur-Virtuose' },
  { minLevel: 9, title: 'Turnier-Ass' },
  { minLevel: 7, title: 'Harmonie-Meister' },
  { minLevel: 5, title: 'Gelände-Profi' },
  { minLevel: 4, title: 'Cavaletti-Springer' },
  { minLevel: 3, title: 'Bodenarbeits-Fuchs' },
  { minLevel: 2, title: 'Trab-Talent' },
  { minLevel: 1, title: 'Koppel-Starter' },
];

/** Progressive XP-Kurve: Lv 1=0, Lv 2=250, Lv 3=600, Lv 4=1050, Lv 5=1600 ... */
export function xpThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = level - 1;
  return 200 * n + 50 * n * n;
}

export function computeHorseLevel(totalXp: number): {
  level: number;
  rankTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
} {
  let level = 1;
  while (level < 30 && totalXp >= xpThresholdForLevel(level + 1)) {
    level += 1;
  }
  const currentLevelXp = xpThresholdForLevel(level);
  const nextLevelXp = xpThresholdForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const levelProgressPct =
    level >= 30
      ? 100
      : Math.max(0, Math.min(100, Math.round(((totalXp - currentLevelXp) / span) * 100)));
  const rankTitle =
    LEVEL_RANK_TITLES.find((r) => level >= r.minLevel)?.title || 'Koppel-Starter';

  return { level, rankTitle, currentLevelXp, nextLevelXp, levelProgressPct };
}

export function computeEntryXp(entry: Pick<PonyAssignmentRecord, 'careActivities' | 'careMood' | 'careCompleted'>): {
  activities: HorseSkillSessionItem['activities'];
  moodBonusXp: number;
  totalXp: number;
} {
  const uniqueKeys = Array.from(new Set(entry.careActivities || []));
  const activities: HorseSkillSessionItem['activities'] = [];
  let baseXp = 0;

  for (const k of uniqueKeys) {
    const rule = HORSE_SKILL_RULE_MAP[k];
    if (!rule) continue;
    baseXp += rule.xp;
    activities.push({
      key: rule.key,
      label: rule.label,
      category: rule.category,
      xp: rule.xp,
      colorHex: rule.colorHex,
    });
  }

  // Fallback wenn Doku als erledigt abgehakt wurde, aber keine Einzelaktivitaet ausgewaehlt war
  if (activities.length === 0 && entry.careCompleted) {
    baseXp = 20;
  }

  const moodBonusXp = entry.careMood ? MOOD_BONUS_XP[entry.careMood] || 0 : 0;
  return {
    activities,
    moodBonusXp,
    totalXp: baseXp + moodBonusXp,
  };
}

function diffDaysYmd(olderYmd: string, newerYmd: string): number {
  const a = parseYmd(olderYmd).getTime();
  const b = parseYmd(newerYmd).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function getRangeCutoffYmd(range: HorseSkillTimeRange, todayYmd: string): string | null {
  if (range === 'all') return null;
  const d = parseYmd(todayYmd);
  const days = range === '30d' ? 30 : range === '90d' ? 90 : 365;
  d.setDate(d.getDate() - days);
  return formatDateYmd(d);
}

function buildTrendBuckets(
  range: HorseSkillTimeRange,
  todayYmd: string
): Array<{ key: string; label: string; startYmd: string; endYmd: string }> {
  const today = parseYmd(todayYmd);

  // Bei 30d oder 90d: Wochen-Balken (8 bzw. 10 Wochen)
  if (range === '30d' || range === '90d') {
    const numWeeks = range === '30d' ? 6 : 10;
    const buckets: Array<{ key: string; label: string; startYmd: string; endYmd: string }> = [];
    // Montag der aktuellen Woche
    const dayOfWeek = (today.getDay() + 6) % 7;
    const curMon = new Date(today);
    curMon.setDate(today.getDate() - dayOfWeek);

    for (let i = numWeeks - 1; i >= 0; i--) {
      const start = new Date(curMon);
      start.setDate(curMon.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const label = start.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
      buckets.push({
        key: formatDateYmd(start),
        label,
        startYmd: formatDateYmd(start),
        endYmd: formatDateYmd(end),
      });
    }
    return buckets;
  }

  // Bei 365d oder all: Monats-Balken (letzte 8 Monate)
  const numMonths = 8;
  const buckets: Array<{ key: string; label: string; startYmd: string; endYmd: string }> = [];
  for (let i = numMonths - 1; i >= 0; i--) {
    const start = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const end = new Date(today.getFullYear(), today.getMonth() - i + 1, 0);
    const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`;
    const label = start.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '');
    buckets.push({
      key,
      label,
      startYmd: formatDateYmd(start),
      endYmd: formatDateYmd(end),
    });
  }
  return buckets;
}

export function buildHorseSkillProfile(params: {
  horse: PonyHorseRecord;
  allEntriesForHorse: PonyAssignmentRecord[];
  range: HorseSkillTimeRange;
  todayYmd: string;
}): HorseSkillProfile {
  const { horse, allEntriesForHorse, range, todayYmd } = params;

  // Nur dokumentierte Eintraege zaehlen fuer XP & Skill Board
  const documentedAll = allEntriesForHorse.filter(
    (e) => Boolean(e.careCompleted) || (Array.isArray(e.careActivities) && e.careActivities.length > 0)
  );

  // All-Time XP berechnen
  let allTimeXp = 0;
  for (const e of documentedAll) {
    allTimeXp += computeEntryXp(e).totalXp;
  }
  const lvl = computeHorseLevel(allTimeXp);

  // Zeitraum-Filter anwenden
  const cutoffYmd = getRangeCutoffYmd(range, todayYmd);
  const inRange = cutoffYmd
    ? documentedAll.filter((e) => e.date >= cutoffYmd)
    : documentedAll;

  // Sortiert neueste zuerst
  const sortedRange = [...inRange].sort((a, b) => b.date.localeCompare(a.date));

  // Aktivitaeten- & Kategorie-Aggregation
  const actMap = new Map<PonyCareActivityKey, HorseSkillActivityStat>();
  for (const rule of HORSE_SKILL_XP_RULES) {
    actMap.set(rule.key, {
      key: rule.key,
      label: rule.label,
      category: rule.category,
      categoryLabel: rule.categoryLabel,
      difficulty: rule.difficulty,
      xpPerSession: rule.xp,
      count: 0,
      totalXp: 0,
      lastDate: null,
      daysSinceLast: null,
      colorHex: rule.colorHex,
    });
  }

  const catSessionSets = new Map<HorseSkillCategoryId, Set<string>>();
  const catStatsMap = new Map<HorseSkillCategoryId, HorseSkillCategoryStat>();
  for (const cat of HORSE_SKILL_CATEGORIES) {
    catSessionSets.set(cat.id, new Set());
    catStatsMap.set(cat.id, {
      id: cat.id,
      title: cat.title,
      emoji: cat.emoji,
      colorHex: cat.colorHex,
      sessionsCount: 0,
      activityCount: 0,
      totalXp: 0,
      sharePct: 0,
      radarScore: 0,
      lastDate: null,
      daysSinceLast: null,
    });
  }

  const moodCounts: Record<PonyCareMood, number> = {
    sehr_gut: 0,
    gut: 0,
    mittel: 0,
    nicht_gut: 0,
    unzufrieden: 0,
  };
  let moodScoreSum = 0;
  let moodScoreN = 0;
  let issueCount = 0;
  let rangeXp = 0;

  const carerMap = new Map<string, { name: string; sessions: number; xp: number }>();

  const buckets = buildTrendBuckets(range, todayYmd);
  const trend: HorseSkillTrendPoint[] = buckets.map((b) => ({
    key: b.key,
    label: b.label,
    xp: 0,
    sessions: 0,
    byCategory: {
      reiten: 0,
      longieren: 0,
      bodenarbeit: 0,
      freie_bewegung: 0,
      regeneration: 0,
    },
  }));

  const recentSessions: HorseSkillSessionItem[] = [];

  for (const entry of sortedRange) {
    const calc = computeEntryXp(entry);
    rangeXp += calc.totalXp;

    if (entry.careHasIssue) issueCount += 1;
    if (entry.careMood && entry.careMood in moodCounts) {
      moodCounts[entry.careMood] += 1;
      moodScoreSum += MOOD_NUMERIC_SCORE[entry.careMood];
      moodScoreN += 1;
    }

    const carerName =
      entry.careLoggedByName ||
      (entry.isAbsent && entry.replacementUserDisplayName
        ? entry.replacementUserDisplayName
        : entry.userDisplayName) ||
      'Unbekannt';
    const carerKey = entry.careLoggedBy || entry.replacementUserId || entry.userId || carerName;
    const prevCarer = carerMap.get(carerKey) || { name: carerName, sessions: 0, xp: 0 };
    prevCarer.sessions += 1;
    prevCarer.xp += calc.totalXp;
    carerMap.set(carerKey, prevCarer);

    // Bucket-Zuordnung fuer Zeitverlauf
    const bucketIdx = buckets.findIndex(
      (b) => entry.date >= b.startYmd && entry.date <= b.endYmd
    );
    if (bucketIdx >= 0) {
      trend[bucketIdx].xp += calc.totalXp;
      trend[bucketIdx].sessions += 1;
    }

    for (const act of calc.activities) {
      let existing = actMap.get(act.key);
      if (!existing) {
        const rule = HORSE_SKILL_RULE_MAP[act.key];
        existing = {
          key: act.key,
          label: act.label,
          category: act.category,
          categoryLabel: rule?.categoryLabel || 'Sonstiges',
          difficulty: rule?.difficulty || 'basis',
          xpPerSession: act.xp,
          count: 0,
          totalXp: 0,
          lastDate: null,
          daysSinceLast: null,
          colorHex: act.colorHex,
        };
        actMap.set(act.key, existing);
      }
      existing.count += 1;
      existing.totalXp += act.xp;
      if (!existing.lastDate || entry.date > existing.lastDate) {
        existing.lastDate = entry.date;
      }

      if (act.category !== 'legacy') {
        const cStat = catStatsMap.get(act.category);
        const cSet = catSessionSets.get(act.category);
        if (cStat && cSet) {
          cSet.add(entry._id);
          cStat.activityCount += 1;
          cStat.totalXp += act.xp;
          if (!cStat.lastDate || entry.date > cStat.lastDate) {
            cStat.lastDate = entry.date;
          }
        }
        if (bucketIdx >= 0) {
          trend[bucketIdx].byCategory[act.category] += act.xp;
        }
      }
    }

    if (recentSessions.length < 40) {
      recentSessions.push({
        _id: entry._id,
        date: entry.date,
        carerName,
        activities: calc.activities,
        mood: entry.careMood || null,
        moodBonusXp: calc.moodBonusXp,
        totalXp: calc.totalXp,
        note: entry.careNote || null,
        hasIssue: Boolean(entry.careHasIssue),
      });
    }
  }

  // Finalize category stats & radar scores
  const categories: HorseSkillCategoryStat[] = HORSE_SKILL_CATEGORIES.map((meta) => {
    const stat = catStatsMap.get(meta.id)!;
    stat.sessionsCount = catSessionSets.get(meta.id)?.size || 0;
    stat.daysSinceLast = stat.lastDate ? diffDaysYmd(stat.lastDate, todayYmd) : null;
    return stat;
  });

  const totalCatXp = categories.reduce((s, c) => s + c.totalXp, 0);
  const maxCatXp = Math.max(1, ...categories.map((c) => c.totalXp));

  for (const c of categories) {
    c.sharePct = totalCatXp > 0 ? Math.round((c.totalXp / totalCatXp) * 100) : 0;
    // Radar-Score kombiniert relativen Anteil + absolute Aktivitaet (mind. 12 wenn geuebt, max 100)
    if (c.totalXp === 0) {
      c.radarScore = 0;
    } else {
      const rel = (c.totalXp / maxCatXp) * 82;
      const freqBoost = Math.min(18, c.activityCount * 3);
      c.radarScore = Math.min(100, Math.max(15, Math.round(rel + freqBoost)));
    }
  }

  // Ausgeglichenheits-Score (wie gut sind die 5 Kategorien abgedeckt?)
  let balanceScorePct = 0;
  if (totalCatXp > 0) {
    const coveredCategories = categories.filter((c) => c.totalXp > 0).length;
    const totalDeviation = HORSE_SKILL_CATEGORIES.reduce((sum, meta, idx) => {
      const actual = categories[idx].sharePct;
      return sum + Math.abs(actual - meta.targetSharePct);
    }, 0);
    // Max moegliche Abweichung ist ~160; perfekte Verteilung -> 100%
    const distributionScore = Math.max(0, 100 - totalDeviation * 0.65);
    const coverageRatio = coveredCategories / HORSE_SKILL_CATEGORIES.length;
    balanceScorePct = Math.round(distributionScore * 0.65 + coverageRatio * 100 * 0.35);
  }

  // Finalize activity stats (sortiert nach XP, dann nach Schwierigkeits-XP)
  const activities = Array.from(actMap.values())
    .map((a) => ({
      ...a,
      daysSinceLast: a.lastDate ? diffDaysYmd(a.lastDate, todayYmd) : null,
    }))
    .sort((a, b) => {
      if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
      return b.xpPerSession - a.xpPerSession;
    });

  // Staerkster & schwaechster Skill
  const nonZeroCats = categories.filter((c) => c.totalXp > 0);
  const sortedByScoreDesc = [...nonZeroCats].sort((a, b) => b.totalXp - a.totalXp);
  const strongestCategory =
    sortedByScoreDesc.length > 0
      ? {
          id: sortedByScoreDesc[0].id,
          title: sortedByScoreDesc[0].title,
          score: sortedByScoreDesc[0].radarScore,
        }
      : null;

  const sortedByWeakest = [...categories].sort((a, b) => {
    if (a.totalXp !== b.totalXp) return a.totalXp - b.totalXp;
    const da = a.daysSinceLast ?? 9999;
    const db = b.daysSinceLast ?? 9999;
    return db - da;
  });
  const weakestCategory =
    sortedByWeakest.length > 0
      ? {
          id: sortedByWeakest[0].id,
          title: sortedByWeakest[0].title,
          score: sortedByWeakest[0].radarScore,
        }
      : null;

  // Trainings-Empfehlungen ("Wo wird mehr Uebung benoetigt?")
  const recommendations: HorseSkillRecommendation[] = HORSE_SKILL_CATEGORIES.map((meta, idx) => {
    const c = categories[idx];
    const catRules = HORSE_SKILL_XP_RULES.filter((r) => r.category === meta.id);
    const leastUsedRules = [...catRules].sort((a, b) => {
      const ca = actMap.get(a.key)?.count || 0;
      const cb = actMap.get(b.key)?.count || 0;
      if (ca !== cb) return ca - cb;
      return b.xp - a.xp;
    });

    let priority: 'hoch' | 'mittel' | 'ok' = 'ok';
    let headline = `${meta.title} ist gut im Rhythmus`;
    let detail = `${c.activityCount}x dokumentiert (${c.sharePct}% Anteil). Weiter so!`;

    if (c.totalXp === 0) {
      priority = 'hoch';
      headline = `${meta.title} wurde noch gar nicht geübt`;
      detail =
        documentedAll.length === 0
          ? `Noch keine Doku-Einträge vorhanden — starte mit ${leastUsedRules[0]?.label || meta.title}.`
          : `Im gewählten Zeitraum 0 Einheiten. Ideal für mehr Abwechslung & Balance!`;
    } else if ((c.daysSinceLast !== null && c.daysSinceLast >= 18) || c.sharePct < Math.round(meta.targetSharePct * 0.45)) {
      priority = 'hoch';
      headline = `${meta.title} braucht wieder mehr Übung`;
      detail =
        c.daysSinceLast !== null && c.daysSinceLast >= 18
          ? `Zuletzt vor ${c.daysSinceLast} Tagen trainiert (${c.sharePct}% Anteil).`
          : `Aktuell nur ${c.sharePct}% Trainingsanteil (Ziel ~${meta.targetSharePct}%).`;
    } else if ((c.daysSinceLast !== null && c.daysSinceLast >= 10) || c.sharePct < Math.round(meta.targetSharePct * 0.75)) {
      priority = 'mittel';
      headline = `${meta.title} bald wieder einplanen`;
      detail =
        c.daysSinceLast !== null && c.daysSinceLast >= 10
          ? `Letzte Einheit vor ${c.daysSinceLast} Tagen (${c.activityCount}x im Zeitraum).`
          : `Leicht unterdurchschnittlicher Anteil (${c.sharePct}% statt ~${meta.targetSharePct}%).`;
    }

    return {
      categoryId: meta.id,
      categoryTitle: meta.title,
      priority,
      headline,
      detail,
      suggestedActivities: leastUsedRules.slice(0, 2).map((r) => ({
        key: r.key,
        label: r.label,
        xp: r.xp,
      })),
      daysSinceLast: c.daysSinceLast,
    };
  }).sort((a, b) => {
    const rank = { hoch: 0, mittel: 1, ok: 2 };
    if (rank[a.priority] !== rank[b.priority]) return rank[a.priority] - rank[b.priority];
    return (b.daysSinceLast ?? 9999) - (a.daysSinceLast ?? 9999);
  });

  const lastTrainedDate =
    documentedAll.length > 0
      ? documentedAll.reduce((m, e) => (e.date > m ? e.date : m), documentedAll[0].date)
      : null;

  const topCarers = Array.from(carerMap.values())
    .sort((a, b) => b.xp - a.xp || b.sessions - a.sessions)
    .slice(0, 5);

  return {
    horse,
    rankPosition: 1, // wird nach Sortierung ueber alle Pferde gesetzt
    allTimeXp,
    level: lvl.level,
    rankTitle: lvl.rankTitle,
    currentLevelXp: lvl.currentLevelXp,
    nextLevelXp: lvl.nextLevelXp,
    levelProgressPct: lvl.levelProgressPct,
    rangeXp,
    sessionsCount: sortedRange.length,
    allTimeSessionsCount: documentedAll.length,
    lastTrainedDate,
    daysSinceLastTrained: lastTrainedDate ? diffDaysYmd(lastTrainedDate, todayYmd) : null,
    moodScorePct: moodScoreN > 0 ? Math.round(moodScoreSum / moodScoreN) : null,
    moodCounts,
    issueCount,
    balanceScorePct,
    strongestCategory,
    weakestCategory,
    categories,
    activities,
    trend,
    recommendations,
    recentSessions,
    topCarers,
  };
}
