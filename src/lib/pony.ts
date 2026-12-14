import {
  PonyAbsenceReason,
  PonyCareActivityKey,
  PonyHorseRecord,
  PonyRecurrenceMode,
  PonyTaskKind,
  UserAbsenceReason,
  UserAbsenceRecord,
} from '@/types';
import { formatDateYmd, getIsoWeekNumber, parseYmd } from '@/lib/shifts';

export const PONY_TASK_META: Record<
  PonyTaskKind,
  { label: string; short: string; badgeCls: string }
> = {
  misten_bewegen: {
    label: 'Misten & Bewegen',
    short: 'Misten & Bewegen',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  misten: {
    label: 'Nur Misten',
    short: 'Misten',
    badgeCls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  },
  bewegen: {
    label: 'Nur Bewegen / Reiten',
    short: 'Bewegen',
    badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  },
  fuettern: {
    label: 'Fuettern & Wasser',
    short: 'Fuettern',
    badgeCls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35',
  },
  pflege: {
    label: 'Putzen & Pflege',
    short: 'Pflege',
    badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
};

export interface PonyCareActivityMeta {
  key: PonyCareActivityKey;
  emoji: string;
  label: string;
  shortDesc: string;
}

export const PONY_CARE_ACTIVITIES: PonyCareActivityMeta[] = [
  { key: 'gemistet', emoji: '🧹', label: 'Gemistet', shortDesc: 'Box / Paddock abgeaeppelt' },
  { key: 'gefuettert', emoji: '🥕', label: 'Gefuettert', shortDesc: 'Heu / Futter gegeben' },
  { key: 'wasser', emoji: '💧', label: 'Wasser', shortDesc: 'Traenke geprueft & aufgefuellt' },
  { key: 'geputzt', emoji: '🪥', label: 'Geputzt', shortDesc: 'Fell sauber gebuerstet' },
  { key: 'hufe', emoji: '🐴', label: 'Hufe', shortDesc: 'Hufe ausgekratzt & geprueft' },
  { key: 'bewegt', emoji: '🏃', label: 'Bewegt', shortDesc: 'Geritten / Longiert / Spazieren' },
  { key: 'gesundheit_ok', emoji: '💚', label: 'Alles OK', shortDesc: 'Pony munter & fit' },
];

export const PONY_CARE_ACTIVITY_MAP: Record<PonyCareActivityKey, PonyCareActivityMeta> =
  PONY_CARE_ACTIVITIES.reduce((acc, item) => {
    acc[item.key] = item;
    return acc;
  }, {} as Record<PonyCareActivityKey, PonyCareActivityMeta>);

export function formatCareActivitiesText(keys?: PonyCareActivityKey[] | null): string {
  if (!keys || keys.length === 0) return '';
  return keys
    .map((k) => PONY_CARE_ACTIVITY_MAP[k]?.label || k)
    .join(', ');
}

export const PONY_RECURRENCE_LABELS: Record<PonyRecurrenceMode, string> = {
  none: 'Einmalig (nur dieser Tag)',
  weekly_all: 'Woechentlich (jede Woche — A & B)',
  weekly_a: 'Nur Woche A (gerade Kalenderwochen)',
  weekly_b: 'Nur Woche B (ungerade Kalenderwochen)',
};

export const PONY_ABSENCE_LABELS: Record<PonyAbsenceReason, string> = {
  krankheit: 'Krankheit',
  urlaub: 'Urlaub / Verreist',
  schule_arbeit: 'Schule / Arbeit',
  sonstiges: 'Sonstiger Grund',
};

export const USER_ABSENCE_REASON_LABELS: Record<UserAbsenceReason, string> = {
  krankheit: 'Krank',
  urlaub: 'Urlaub',
  sonstiges: 'Sonstiges',
};

export function findAbsenceForUserOnDate(
  absences: UserAbsenceRecord[],
  userId: string,
  ymd: string
): UserAbsenceRecord | null {
  for (const ab of absences) {
    if (ab.userId === userId && ab.startDate <= ymd && ab.endDate >= ymd) {
      return ab;
    }
  }
  return null;
}

export function formatYmdShortDe(ymd: string): string {
  if (!ymd || ymd.length < 10) return ymd;
  const d = parseYmd(ymd);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Bestimmt fuer ein Datum (YYYY-MM-DD) anhand der ISO-Kalenderwoche,
 * ob es zu Woche A (gerade KW) oder Woche B (ungerade KW) gehoert.
 */
export function getWeekParityInfo(ymdOrDate: string | Date): {
  kw: number;
  code: 'A' | 'B';
  isEven: boolean;
  label: string;
  shortLabel: string;
} {
  const d = typeof ymdOrDate === 'string' ? parseYmd(ymdOrDate) : ymdOrDate;
  const kw = getIsoWeekNumber(d);
  const isEven = kw % 2 === 0;
  return {
    kw,
    code: isEven ? 'A' : 'B',
    isEven,
    label: isEven ? `Woche A • Gerade KW ${kw}` : `Woche B • Ungerade KW ${kw}`,
    shortLabel: isEven ? `Woche A (KW ${kw})` : `Woche B (KW ${kw})`,
  };
}

/**
 * Erzeugt konkrete Termine (YYYY-MM-DD) fuer die Pony-Einteilung:
 * - Unterstuetzt mehrere ausgewaehlte Wochentage (z. B. Montag [0] & Donnerstag [3])
 * - Unterstuetzt Jede Woche (A & B), nur Woche A (gerade KW) oder nur Woche B (ungerade KW)
 */
export function expandPonyAssignmentDates(params: {
  startDate: string;
  recurrence: PonyRecurrenceMode;
  weekdays?: number[]; // 0=Mo .. 6=So
  weeksCount?: number; // z. B. 1..52 Wochen im Voraus
  endDate?: string | null;
}): string[] {
  const MAX_DATES = 180;
  const start = parseYmd(params.startDate);
  const startYmd = formatDateYmd(start);

  if (params.recurrence === 'none') {
    return [startYmd];
  }

  const validWeekdays = new Set(
    (params.weekdays && params.weekdays.length > 0
      ? params.weekdays
      : [(start.getDay() + 6) % 7]
    ).filter((w) => w >= 0 && w <= 6)
  );

  const weeksSpan = Math.min(52, Math.max(1, params.weeksCount || 8));
  const computedEnd = new Date(start);
  computedEnd.setDate(computedEnd.getDate() + weeksSpan * 7 - 1);
  const limitMs = params.endDate
    ? parseYmd(params.endDate).getTime()
    : computedEnd.getTime();

  const results: string[] = [];
  const cursor = new Date(start);

  for (let step = 0; step < 400 && results.length < MAX_DATES; step++) {
    if (cursor.getTime() > limitMs) break;
    const wd = (cursor.getDay() + 6) % 7;
    if (validWeekdays.has(wd)) {
      const parity = getWeekParityInfo(cursor);
      const matchesParity =
        params.recurrence === 'weekly_all' ||
        (params.recurrence === 'weekly_a' && parity.code === 'A') ||
        (params.recurrence === 'weekly_b' && parity.code === 'B');

      if (matchesParity) {
        results.push(formatDateYmd(cursor));
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return results.length > 0 ? results : [startYmd];
}

export function buildDefaultPonyHorses(): PonyHorseRecord[] {
  const now = new Date().toISOString();
  const defs = [
    { _id: 'pony_lotti', name: 'Lotti', subtitle: 'Misten & Bewegen', colorHex: '#e11d48' },
    { _id: 'pony_gusti', name: 'Gusti', subtitle: 'Misten & Bewegen', colorHex: '#d97706' },
    { _id: 'pony_hummel', name: 'Hummel', subtitle: 'Misten & Bewegen', colorHex: '#1473e6' },
    { _id: 'pony_bella', name: 'Bella', subtitle: 'Misten & Bewegen', colorHex: '#7c3aed' },
    { _id: 'pony_murmel', name: 'Murmel', subtitle: 'Misten & Bewegen', colorHex: '#16a34a' },
  ];

  return defs.map((d, idx) => ({
    ...d,
    order: idx,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));
}
