import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleRank } from '@/lib/roles';
import { canUserManageShiftsEffective, getRoleManagerSettings } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { notifyShiftAssignments } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import {
  buildDefaultShiftCategories,
  computeDurationMinutes,
  expandRecurrenceDates,
  formatDateYmd,
  normalizeHexColor,
  parseYmd,
  SHIFT_TYPE_META,
  timeToMinutes,
} from '@/lib/shifts';
import { ShiftCategoryRecord, ShiftGuestAssignee, ShiftRecord, ShiftRoleSlot, ShiftType } from '@/types';

export const dynamic = 'force-dynamic';

const WEEKDAY_NAMES = [
  { label: 'Montag', short: 'Mo' },
  { label: 'Dienstag', short: 'Di' },
  { label: 'Mittwoch', short: 'Mi' },
  { label: 'Donnerstag', short: 'Do' },
  { label: 'Freitag', short: 'Fr' },
  { label: 'Samstag', short: 'Sa' },
  { label: 'Sonntag', short: 'So' },
];

const createShiftSchema = z.object({
  eventId: z.string().nullable().optional(),
  eventTitle: z.string().max(140).nullable().optional(),
  areaId: z.string().nullable().optional(),
  areaName: z.string().max(80).nullable().optional(),
  maxHelpers: z.number().int().min(0).max(100).optional(),
  fixedAssignment: z.boolean().optional(),
  guestAssignees: z.array(z.object({
    id: z.string().min(1).max(80).optional(),
    name: z.string().min(1).max(80),
    note: z.string().max(160).optional().default(''),
    slotId: z.string().nullable().optional(),
  })).max(50).optional(),
  roleSlots: z.array(z.object({
    id: z.string().min(1).max(80).optional(),
    label: z.string().min(1).max(60),
    maxHelpers: z.number().int().min(0).max(50).optional().default(1),
    assigneeIds: z.array(z.string()).optional().default([]),
  })).max(40).optional(),
  title: z.string().min(1, 'Schicht- oder Event-Titel erforderlich').max(140),
  shiftType: z.enum(['frueh', 'spaet', 'nacht', 'ganztag', 'event', 'bereitschaft', 'custom']).default('custom'),
  categoryId: z.string().nullable().optional(),
  categoryName: z.string().max(80).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  description: z.string().max(3000).optional().default(''),
  location: z.string().max(160).optional().default(''),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT erforderlich'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Startzeit HH:MM erforderlich'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Endzeit HH:MM erforderlich'),
  columnSlot: z.union([z.literal(0), z.literal(1)]).optional(),
  assigneeIds: z.array(z.string()).optional().default([]),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).default('blue'),
  recurrence: z.enum(['none', 'daily', 'weekly', 'biweekly', 'monthly']).default('none'),
  recurrenceCount: z.number().int().min(1).max(120).optional(),
  recurrenceEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  recurrenceWeekdays: z.array(z.number().int().min(0).max(6)).optional(),
});

async function getOrSeedCategories(): Promise<ShiftCategoryRecord[]> {
  const { shiftCategories } = await getCollections();
  const count = await shiftCategories.countDocuments();
  if (count === 0) {
    const defaults = buildDefaultShiftCategories();
    await shiftCategories.insertMany(defaults);
    return defaults;
  }
  return shiftCategories.find({}).sort({ order: 1, createdAt: 1 }).toArray();
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], cur[1]);
    } else {
      merged.push([cur[0], cur[1]]);
    }
  }
  return merged;
}

function overlapMinutes(a: Array<[number, number]>, b: Array<[number, number]>): number {
  const ma = mergeIntervals(a);
  const mb = mergeIntervals(b);
  let total = 0;
  let i = 0;
  let j = 0;
  while (i < ma.length && j < mb.length) {
    const start = Math.max(ma[i][0], mb[j][0]);
    const end = Math.min(ma[i][1], mb[j][1]);
    if (end > start) total += end - start;
    if (ma[i][1] < mb[j][1]) i++;
    else j++;
  }
  return total;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const statsFrom = searchParams.get('statsFrom');
    const statsTo = searchParams.get('statsTo');

    const { shifts, shiftEvents, users, userAbsences } = await getCollections();
    const roleSettingsPre = await getRoleManagerSettings();
    const canManagePre = await canUserManageShiftsEffective(user, roleSettingsPre);
    const draftEventsPre = canManagePre
      ? []
      : await shiftEvents.find({ status: 'draft' }, { projection: { _id: 1 } }).toArray();
    const draftEventIds = draftEventsPre.map((e) => e._id);

    const rangeFilter: Record<string, unknown> = {};
    if (from || to) {
      const dateCond: Record<string, string> = {};
      if (from) dateCond.$gte = from;
      if (to) dateCond.$lte = to;
      rangeFilter.date = dateCond;
    }

    const statsFilter: Record<string, unknown> = {};
    if (statsFrom || statsTo) {
      const dateCond: Record<string, string> = {};
      if (statsFrom) dateCond.$gte = statsFrom;
      if (statsTo) dateCond.$lte = statsTo;
      statsFilter.date = dateCond;
    }

    if (!canManagePre && draftEventIds.length > 0) {
      rangeFilter.eventId = { $nin: draftEventIds };
      statsFilter.eventId = { $nin: draftEventIds };
    }

    const [shiftList, statsShifts, activeUsers, categories, activeUserAbsences] = await Promise.all([
      shifts.find(rangeFilter).sort({ date: 1, startTime: 1 }).limit(3000).toArray(),
      shifts.find(statsFilter).sort({ date: 1, startTime: 1 }).limit(8000).toArray(),
      users.find({ active: true }).toArray(),
      getOrSeedCategories(),
      userAbsences.find({ endDate: { $gte: formatDateYmd(new Date()) }, approvalStatus: { $nin: ['pending', 'rejected'] } }).sort({ startDate: 1 }).toArray(),
    ]);

    activeUsers.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return (a.profile.displayName || a.username).localeCompare(b.profile.displayName || b.username, 'de');
    });

    const catById = new Map(categories.map((c) => [c._id, c]));
    const userNameMap = new Map(
      activeUsers.map((u) => [u._id, { displayName: u.profile.displayName || u.username, username: u.username }])
    );

    const enrichShift = (s: ShiftRecord): ShiftRecord => {
      const matchedCat = s.categoryId ? catById.get(s.categoryId) : undefined;
      return {
        ...s,
        categoryName: matchedCat?.name || s.categoryName || SHIFT_TYPE_META[s.shiftType]?.label || 'Schicht',
        colorHex: matchedCat?.colorHex || normalizeHexColor(s.colorHex, s.color),
      };
    };

    const roleSettings = roleSettingsPre;
    const todayStr = formatDateYmd(new Date());

    // 1. Pro-Benutzer-Statistik
    const byUser = new Map<
      string,
      {
        userId: string;
        username: string;
        displayName: string;
        role: string;
        avatarUrl: string | null;
        shiftCount: number;
        totalMinutes: number;
        byType: Record<ShiftType, number>;
        byCategory: Record<string, { name: string; colorHex: string; count: number; minutes: number }>;
        byWeekday: number[];
        nextShiftDate: string | null;
        nextShiftTitle: string | null;
      }
    >();

    for (const u of activeUsers) {
      byUser.set(u._id, {
        userId: u._id,
        username: u.username,
        displayName: u.profile.displayName || u.username,
        role: u.role,
        avatarUrl: u.profile.avatarUrl || null,
        shiftCount: 0,
        totalMinutes: 0,
        byType: { frueh: 0, spaet: 0, nacht: 0, ganztag: 0, event: 0, bereitschaft: 0, custom: 0 },
        byCategory: {},
        byWeekday: [0, 0, 0, 0, 0, 0, 0],
        nextShiftDate: null,
        nextShiftTitle: null,
      });
    }

    // 2. Farb-/Taetigkeits-Gesamtstatistik (wer verbraucht pro Farbe die meisten Stunden?)
    const catTotals = new Map<
      string,
      {
        categoryId: string;
        name: string;
        colorHex: string;
        totalShifts: number;
        totalAssignments: number;
        totalMinutes: number;
        userMap: Map<string, { userId: string; displayName: string; username: string; count: number; minutes: number }>;
      }
    >();
    for (const c of categories) {
      catTotals.set(c._id, {
        categoryId: c._id,
        name: c.name,
        colorHex: c.colorHex,
        totalShifts: 0,
        totalAssignments: 0,
        totalMinutes: 0,
        userMap: new Map(),
      });
    }

    // 3. Wochentags- & Einzeltags-Statistik
    const weekdayStats = WEEKDAY_NAMES.map((w, idx) => ({
      weekdayIndex: idx,
      label: w.label,
      short: w.short,
      shiftCount: 0,
      assignmentCount: 0,
      totalMinutes: 0,
    }));

    const dateTotals = new Map<
      string,
      { date: string; shiftCount: number; assignmentCount: number; totalMinutes: number }
    >();

    // 4. Team-Paare / Zusammenarbeit (gemeinsame Schichten + zeitliche Ueberschneidung am selben Tag)
    const pairStats = new Map<
      string,
      {
        userAId: string;
        userBId: string;
        sameShiftCount: number;
        parallelOverlapDays: number;
        sharedMinutes: number;
      }
    >();
    const dayUserIntervals = new Map<string, Map<string, Array<[number, number]>>>();

    let totalAssignments = 0;
    let totalMinutesAll = 0;

    for (const rawS of statsShifts) {
      const s = enrichShift(rawS);
      const dur = s.durationMinutes || computeDurationMinutes(s.startTime, s.endTime);
      const catKey = s.categoryId || `legacy_${s.shiftType}`;
      const catName = s.categoryName || SHIFT_TYPE_META[s.shiftType]?.label || 'Schicht';
      const catHex = normalizeHexColor(s.colorHex, s.color);
      const uniqueAssignees = Array.from(new Set((s.assigneeIds || []).filter((uid) => byUser.has(uid))));

      // Wochentag (0=Mo..6=So)
      const wdIdx = (parseYmd(s.date).getDay() + 6) % 7;
      weekdayStats[wdIdx].shiftCount += 1;
      weekdayStats[wdIdx].assignmentCount += uniqueAssignees.length;
      weekdayStats[wdIdx].totalMinutes += dur * Math.max(1, uniqueAssignees.length);

      // Einzeldatum
      const dEntry = dateTotals.get(s.date) || {
        date: s.date,
        shiftCount: 0,
        assignmentCount: 0,
        totalMinutes: 0,
      };
      dEntry.shiftCount += 1;
      dEntry.assignmentCount += uniqueAssignees.length;
      dEntry.totalMinutes += dur * Math.max(1, uniqueAssignees.length);
      dateTotals.set(s.date, dEntry);

      // Kategorie-Gesamt
      let catRec = catTotals.get(catKey);
      if (!catRec) {
        catRec = {
          categoryId: catKey,
          name: catName,
          colorHex: catHex,
          totalShifts: 0,
          totalAssignments: 0,
          totalMinutes: 0,
          userMap: new Map(),
        };
        catTotals.set(catKey, catRec);
      }
      catRec.totalShifts += 1;

      // Tages-Intervalle pro Nutzer fuer exakte gemeinsame Arbeitszeit erfassen
      const startM = timeToMinutes(s.startTime);
      const endM = startM + dur;
      let dayMap = dayUserIntervals.get(s.date);
      if (!dayMap) {
        dayMap = new Map();
        dayUserIntervals.set(s.date, dayMap);
      }

      for (const uid of uniqueAssignees) {
        const entry = byUser.get(uid)!;
        entry.shiftCount += 1;
        entry.totalMinutes += dur;
        entry.byType[s.shiftType] = (entry.byType[s.shiftType] || 0) + 1;
        entry.byWeekday[wdIdx] += 1;

        if (!entry.byCategory[catKey]) {
          entry.byCategory[catKey] = { name: catName, colorHex: catHex, count: 0, minutes: 0 };
        }
        entry.byCategory[catKey].count += 1;
        entry.byCategory[catKey].minutes += dur;

        catRec.totalAssignments += 1;
        catRec.totalMinutes += dur;
        const cu = catRec.userMap.get(uid) || {
          userId: uid,
          displayName: entry.displayName,
          username: entry.username,
          count: 0,
          minutes: 0,
        };
        cu.count += 1;
        cu.minutes += dur;
        catRec.userMap.set(uid, cu);

        totalAssignments += 1;
        totalMinutesAll += dur;

        if (s.date >= todayStr && (!entry.nextShiftDate || s.date < entry.nextShiftDate)) {
          entry.nextShiftDate = s.date;
          entry.nextShiftTitle = `${s.startTime} ${s.title}`;
        }

        const ivs = dayMap.get(uid) || [];
        ivs.push([startM, endM]);
        dayMap.set(uid, ivs);
      }

      // Gemeinsame Schichten (beide Personen auf derselben Schicht eingeteilt)
      if (uniqueAssignees.length >= 2) {
        const sortedIds = [...uniqueAssignees].sort();
        for (let i = 0; i < sortedIds.length; i++) {
          for (let j = i + 1; j < sortedIds.length; j++) {
            const pk = `${sortedIds[i]}|${sortedIds[j]}`;
            const pr = pairStats.get(pk) || {
              userAId: sortedIds[i],
              userBId: sortedIds[j],
              sameShiftCount: 0,
              parallelOverlapDays: 0,
              sharedMinutes: 0,
            };
            pr.sameShiftCount += 1;
            pairStats.set(pk, pr);
          }
        }
      }
    }

    // Exakte gemeinsame Arbeitsminuten (ohne Doppelzaehlung bei parallelen Schichten am selben Tag)
    for (const dayMap of dayUserIntervals.values()) {
      const uids = Array.from(dayMap.keys()).sort();
      for (let i = 0; i < uids.length; i++) {
        for (let j = i + 1; j < uids.length; j++) {
          const ov = overlapMinutes(dayMap.get(uids[i]) || [], dayMap.get(uids[j]) || []);
          if (ov <= 0) continue;
          const pk = `${uids[i]}|${uids[j]}`;
          const pr = pairStats.get(pk) || {
            userAId: uids[i],
            userBId: uids[j],
            sameShiftCount: 0,
            parallelOverlapDays: 0,
            sharedMinutes: 0,
          };
          pr.sharedMinutes += ov;
          pr.parallelOverlapDays += 1;
          pairStats.set(pk, pr);
        }
      }
    }

    const topTeamPairs = Array.from(pairStats.values())
      .map((p) => {
        const a = userNameMap.get(p.userAId);
        const b = userNameMap.get(p.userBId);
        const sharedShifts = Math.max(p.sameShiftCount, p.parallelOverlapDays);
        return {
          userAId: p.userAId,
          userAName: a?.displayName || 'Unbekannt',
          userBId: p.userBId,
          userBName: b?.displayName || 'Unbekannt',
          sharedShifts,
          sameShiftCount: p.sameShiftCount,
          sharedMinutes: p.sharedMinutes,
        };
      })
      .sort((x, y) => y.sharedShifts - x.sharedShifts || y.sharedMinutes - x.sharedMinutes);

    // Pro-User Top-Partner & Top-Kategorie anhaengen
    const perUser = Array.from(byUser.values())
      .map((u) => {
        const catArr = Object.values(u.byCategory).sort((a, b) => b.minutes - a.minutes || b.count - a.count);
        const topCategory = catArr.length > 0 ? catArr[0] : null;

        let topWeekdayIndex: number | null = null;
        let maxWd = 0;
        u.byWeekday.forEach((cnt, idx) => {
          if (cnt > maxWd) {
            maxWd = cnt;
            topWeekdayIndex = idx;
          }
        });

        const partners = topTeamPairs
          .filter((p) => p.userAId === u.userId || p.userBId === u.userId)
          .map((p) => {
            const otherId = p.userAId === u.userId ? p.userBId : p.userAId;
            const otherMeta = userNameMap.get(otherId);
            return {
              userId: otherId,
              displayName: otherMeta?.displayName || 'Unbekannt',
              username: otherMeta?.username || '',
              sharedShifts: p.sharedShifts,
              sharedMinutes: p.sharedMinutes,
            };
          })
          .sort((a, b) => b.sharedShifts - a.sharedShifts || b.sharedMinutes - a.sharedMinutes);

        return {
          ...u,
          topCategory,
          topWeekdayIndex,
          topPartners: partners.slice(0, 4),
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes || b.shiftCount - a.shiftCount);

    const byCategorySummary = Array.from(catTotals.values())
      .map((c) => {
        const rankedUsers = Array.from(c.userMap.values()).sort(
          (a, b) => b.minutes - a.minutes || b.count - a.count
        );
        return {
          categoryId: c.categoryId,
          name: c.name,
          colorHex: c.colorHex,
          totalShifts: c.totalShifts,
          totalAssignments: c.totalAssignments,
          totalMinutes: c.totalMinutes,
          topUser: rankedUsers[0] || null,
          users: rankedUsers,
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes || b.totalShifts - a.totalShifts);

    const topDates = Array.from(dateTotals.values())
      .sort((a, b) => b.shiftCount - a.shiftCount || b.totalMinutes - a.totalMinutes || a.date.localeCompare(b.date))
      .slice(0, 8);

    return NextResponse.json(
      {
        shifts: shiftList.map(enrichShift),
        userAbsences: activeUserAbsences,
        categories,
        canManage: await canUserManageShiftsEffective(user, roleSettings),
        roleSettings,
        members: activeUsers.map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          role: u.role,
          customRoleIds: u.customRoleIds || [],
          avatarUrl: u.profile.avatarUrl || null,
        })),
        stats:
          user.role === 'admin'
            ? {
                totalShifts: statsShifts.length,
                totalAssignments,
                totalMinutes: totalMinutesAll,
                perUser,
                byCategorySummary,
                weekdayStats,
                topDates,
                topTeamPairs: topTeamPairs.slice(0, 12),
              }
            : null,
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/shifts error:', err);
    return NextResponse.json({ error: 'Schichtplan konnte nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager oder Verwaltung duerfen Schichten einplanen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Schichtdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { shifts, shiftCategories, shiftEvents } = await getCollections();

    let resolvedCategoryId = d.categoryId || null;
    let resolvedCategoryName = d.categoryName || null;
    let resolvedColorHex = normalizeHexColor(d.colorHex, d.color);
    let resolvedEventId = d.eventId || null;
    let resolvedEventTitle = d.eventTitle || null;
    let resolvedAreaId = d.areaId || null;
    let resolvedAreaName = d.areaName || null;
    let resolvedLocation = d.location.trim();
    let resolvedFixedAssignment = Boolean(d.fixedAssignment);
    let parentEventIsDraft = false;

    if (d.guestAssignees && d.guestAssignees.length > 0 && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen externe Personen ohne Benutzerkonto hinzufuegen.' },
        { status: 403 }
      );
    }

    if (resolvedEventId) {
      const ev = await shiftEvents.findOne({ _id: resolvedEventId });
      if (ev) {
        resolvedEventTitle = ev.title;
        parentEventIsDraft = ev.status === 'draft';
        if (!resolvedLocation && ev.location) resolvedLocation = ev.location;
        if (resolvedAreaId) {
          const matchedArea = (ev.areas || []).find((a) => a.id === resolvedAreaId);
          if (matchedArea) {
            resolvedAreaName = matchedArea.name;
            resolvedCategoryName = matchedArea.name;
            resolvedColorHex = matchedArea.colorHex;
            if (d.fixedAssignment === undefined) {
              resolvedFixedAssignment = Boolean(matchedArea.fixedAssignment);
            }
          }
        }
      }
    } else if (resolvedCategoryId) {
      const cat = await shiftCategories.findOne({ _id: resolvedCategoryId });
      if (cat) {
        resolvedCategoryName = cat.name;
        resolvedColorHex = cat.colorHex;
      }
    }

    const dates = expandRecurrenceDates({
      startDate: d.date,
      recurrence: d.recurrence,
      count: d.recurrenceCount,
      endDate: d.recurrenceEndDate,
      weekdays: d.recurrenceWeekdays,
    });

    const durationMinutes = computeDurationMinutes(d.startTime, d.endTime);
    const seriesId = dates.length > 1 ? crypto.randomUUID() : null;
    const now = new Date().toISOString();
    const createdByName = user.profile.displayName || user.username;
    const normalizedRoleSlots: ShiftRoleSlot[] = (d.roleSlots || [])
      .filter((sl) => sl.label.trim().length > 0)
      .map((sl) => ({
        id: (sl.id || crypto.randomUUID()).trim(),
        label: sl.label.trim().slice(0, 60),
        maxHelpers: typeof sl.maxHelpers === 'number' && sl.maxHelpers >= 0 ? sl.maxHelpers : 1,
        assigneeIds: Array.from(new Set(sl.assigneeIds || [])),
      }));
    const uniqueAssignees =
      normalizedRoleSlots.length > 0
        ? Array.from(new Set(normalizedRoleSlots.flatMap((sl) => sl.assigneeIds)))
        : Array.from(new Set(d.assigneeIds));
    const computedMaxHelpers =
      normalizedRoleSlots.length > 0
        ? normalizedRoleSlots.some((sl) => sl.maxHelpers === 0)
          ? 0
          : normalizedRoleSlots.reduce((sum, sl) => sum + sl.maxHelpers, 0)
        : typeof d.maxHelpers === 'number'
        ? d.maxHelpers
        : resolvedEventId
        ? 2
        : 0;
    const finalEndDate = dates[dates.length - 1] || null;

    let autoSlot: 0 | 1 = d.columnSlot === 1 ? 1 : 0;
    if (d.columnSlot === undefined) {
      const sameDayShifts = await shifts.find({ date: d.date }).toArray();
      const newStartM = Number(d.startTime.slice(0, 2)) * 60 + Number(d.startTime.slice(3, 5));
      const newEndM = newStartM + durationMinutes;
      const slot0Busy = sameDayShifts.some((ex) => {
        const exSlot = ex.columnSlot === 1 ? 1 : 0;
        if (exSlot !== 0) return false;
        const exS = Number(ex.startTime.slice(0, 2)) * 60 + Number(ex.startTime.slice(3, 5));
        const exE = exS + (ex.durationMinutes || computeDurationMinutes(ex.startTime, ex.endTime));
        return exS < newEndM && exE > newStartM;
      });
      if (slot0Busy) autoSlot = 1;
    }

    const docs: ShiftRecord[] = dates.map((dt) => ({
      _id: crypto.randomUUID(),
      seriesId,
      eventId: resolvedEventId,
      eventTitle: resolvedEventTitle,
      areaId: resolvedAreaId,
      areaName: resolvedAreaName,
      maxHelpers: computedMaxHelpers,
      fixedAssignment: resolvedFixedAssignment,
      roleSlots: normalizedRoleSlots.length > 0 ? normalizedRoleSlots.map((sl) => ({ ...sl, id: dates.length > 1 ? crypto.randomUUID() : sl.id })) : undefined,
      guestAssignees:
        user.role === 'admin' && d.guestAssignees && d.guestAssignees.length > 0
          ? d.guestAssignees
              .filter((g) => g.name.trim().length > 0)
              .map(
                (g): ShiftGuestAssignee => ({
                  id: (g.id || crypto.randomUUID()).trim(),
                  name: g.name.trim().slice(0, 80),
                  note: (g.note || '').trim().slice(0, 160),
                  slotId: g.slotId || null,
                  addedBy: user._id,
                  addedAt: now,
                })
              )
          : [],
      absentAssignees: [],
      title: d.title.trim(),
      shiftType: resolvedEventId ? 'event' : d.shiftType,
      categoryId: resolvedCategoryId,
      categoryName: resolvedCategoryName,
      colorHex: resolvedColorHex,
      description: d.description.trim(),
      location: resolvedLocation,
      date: dt,
      startTime: d.startTime,
      endTime: d.endTime,
      durationMinutes,
      columnSlot: autoSlot,
      assigneeIds: uniqueAssignees,
      color: d.color,
      recurrence: d.recurrence,
      recurrenceEndDate: seriesId ? finalEndDate : null,
      createdBy: user._id,
      createdByName,
      createdAt: now,
      updatedAt: now,
    }));

    await shifts.insertMany(docs);

    if (!parentEventIsDraft && uniqueAssignees.length > 0 && docs.length > 0) {
      await notifyShiftAssignments({
        shift: docs[0],
        recipientUserIds: uniqueAssignees,
        actor: user,
      });
    }

    await recordActivity({
      action: 'shift_created',
      actor: user,
      details:
        docs.length > 1
          ? `Schichtserie „${d.title.trim()}“ (${docs.length} Termine ab ${d.date}) geplant.`
          : `Schicht „${d.title.trim()}“ am ${d.date} (${d.startTime}-${d.endTime}) geplant.`,
    });

    publishRealtimeEvent({
      topic: 'shifts',
      action: 'created',
      actorId: user._id,
      eventId: resolvedEventId,
    });

    return NextResponse.json(
      { shifts: docs, count: docs.length },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('POST /api/shifts error:', err);
    return NextResponse.json({ error: 'Schicht konnte nicht gespeichert werden.' }, { status: 500 });
  }
}
