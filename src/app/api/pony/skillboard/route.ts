import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  buildDefaultPonyHorses,
  isFooterHorse,
  sortPonyHorses,
} from '@/lib/pony';
import {
  buildHorseSkillProfile,
  getEffectiveXpRules,
  HORSE_SKILL_CATEGORIES,
} from '@/lib/horse-skills';
import { getHorseSkillConfig } from '@/lib/horse-skill-settings';
import { formatDateYmd } from '@/lib/shifts';
import { HorseSkillBoardResponse, HorseSkillTimeRange, PonyHorseRecord } from '@/types';

export const dynamic = 'force-dynamic';

async function getActiveHorsesBundle(): Promise<{
  allHorses: PonyHorseRecord[];
  skillHorses: PonyHorseRecord[];
}> {
  const { ponyHorses } = await getCollections();
  const count = await ponyHorses.countDocuments();
  if (count === 0) {
    const defaults = buildDefaultPonyHorses();
    await ponyHorses.insertMany(defaults);
    const sorted = sortPonyHorses(defaults);
    return {
      allHorses: sorted,
      skillHorses: sorted.filter((h) => !isFooterHorse(h)),
    };
  }
  const all = await ponyHorses.find({ active: true }).sort({ order: 1, createdAt: 1 }).toArray();
  const sorted = sortPonyHorses(all);
  return {
    allHorses: sorted,
    skillHorses: sorted.filter((h) => !isFooterHorse(h)),
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const rawRange = new URL(req.url).searchParams.get('range') || 'all';
    const range: HorseSkillTimeRange =
      rawRange === '30d' || rawRange === '90d' || rawRange === '365d' ? rawRange : 'all';

    const todayYmd = formatDateYmd(new Date());
    const [bundle, config] = await Promise.all([
      getActiveHorsesBundle(),
      getHorseSkillConfig(),
    ]);
    const horses = bundle.skillHorses;
    const allHorses = bundle.allHorses;
    const horseIds = horses.map((h) => h._id);

    const { ponyAssignments } = await getCollections();
    const documentedEntries =
      horseIds.length > 0
        ? await ponyAssignments
            .find({
              horseId: { $in: horseIds },
              $or: [{ careCompleted: true }, { 'careActivities.0': { $exists: true } }],
            })
            .sort({ date: -1 })
            .limit(8000)
            .toArray()
        : [];

    const entriesByHorse = new Map<string, typeof documentedEntries>();
    for (const h of horses) entriesByHorse.set(h._id, []);
    for (const entry of documentedEntries) {
      const arr = entriesByHorse.get(entry.horseId);
      if (arr) arr.push(entry);
    }

    const profiles = horses.map((horse) =>
      buildHorseSkillProfile({
        horse,
        allEntriesForHorse: entriesByHorse.get(horse._id) || [],
        range,
        todayYmd,
        config,
      })
    );

    const rankedOrder = [...profiles].sort(
      (a, b) => b.allTimeXp - a.allTimeXp || b.allTimeSessionsCount - a.allTimeSessionsCount
    );
    const rankMap = new Map<string, number>();
    rankedOrder.forEach((p, idx) => rankMap.set(p.horse._id, idx + 1));
    for (const p of profiles) {
      p.rankPosition = rankMap.get(p.horse._id) || 1;
    }

    const totalAllTimeXp = profiles.reduce((s, p) => s + p.allTimeXp, 0);
    const totalRangeXp = profiles.reduce((s, p) => s + p.rangeXp, 0);
    const totalSessions = profiles.reduce((s, p) => s + p.sessionsCount, 0);

    const moodProfiles = profiles.filter((p) => p.moodScorePct !== null);
    const avgMoodScorePct =
      moodProfiles.length > 0
        ? Math.round(
            moodProfiles.reduce((s, p) => s + (p.moodScorePct || 0), 0) / moodProfiles.length
          )
        : null;

    const activeBalanceProfiles = profiles.filter((p) => p.sessionsCount > 0);
    const avgBalanceScorePct =
      activeBalanceProfiles.length > 0
        ? Math.round(
            activeBalanceProfiles.reduce((s, p) => s + p.balanceScorePct, 0) /
              activeBalanceProfiles.length
          )
        : 0;

    const catXpTotals = HORSE_SKILL_CATEGORIES.map((meta) => {
      const xp = profiles.reduce((s, p) => {
        const found = p.categories.find((c) => c.id === meta.id);
        return s + (found?.totalXp || 0);
      }, 0);
      return { id: meta.id, title: meta.title, colorHex: meta.colorHex, xp, sharePct: 0 };
    });
    const catGrandTotal = catXpTotals.reduce((s, c) => s + c.xp, 0);
    for (const ct of catXpTotals) {
      ct.sharePct = catGrandTotal > 0 ? Math.round((ct.xp / catGrandTotal) * 100) : 0;
    }

    const payload: HorseSkillBoardResponse = {
      range,
      today: todayYmd,
      canUploadImage: user.role === 'admin',
      canEditConfig: user.role === 'admin',
      config,
      horses: profiles,
      allHorses,
      stallSummary: {
        totalAllTimeXp,
        totalRangeXp,
        totalSessions,
        avgMoodScorePct,
        avgBalanceScorePct,
        categoryTotals: catXpTotals,
      },
      xpRules: getEffectiveXpRules(config),
    };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store, must-revalidate' },
    });
  } catch (err) {
    console.error('GET /api/pony/skillboard error:', err);
    return NextResponse.json(
      { error: 'Horse Skill Board konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}
