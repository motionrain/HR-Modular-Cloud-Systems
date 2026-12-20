import {
  PonyAbsenceReason,
  PonyCareActivityKey,
  PonyCareMood,
  PonyHorseRecord,
  PonyRecurrenceMode,
  PonyTaskKind,
  UserAbsenceReason,
  UserAbsenceRecord,
} from '@/types';
import { formatDateYmd, getIsoWeekNumber, parseYmd } from '@/lib/shifts';

export const PONY_FOOTER_HORSE_ID = 'pony_fuetterung';

export function isFooterHorse(
  horse?: { _id?: string; isFooter?: boolean; name?: string } | null
): boolean {
  if (!horse) return false;
  if (horse.isFooter) return true;
  if (horse._id === PONY_FOOTER_HORSE_ID) return true;
  return false;
}

export function sortPonyHorses<T extends { _id: string; order?: number; isFooter?: boolean; createdAt?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const af = isFooterHorse(a) ? 1 : 0;
    const bf = isFooterHorse(b) ? 1 : 0;
    if (af !== bf) return af - bf;
    const ao = typeof a.order === 'number' ? a.order : 0;
    const bo = typeof b.order === 'number' ? b.order : 0;
    if (ao !== bo) return ao - bo;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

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
  group: string;
  emoji: string;
  label: string;
  shortDesc: string;
}

export interface PonyCareCategoryGroup {
  id: string;
  title: string;
  emoji: string;
  items: Array<{ key: PonyCareActivityKey; label: string }>;
}

export const PONY_CARE_GROUPS: PonyCareCategoryGroup[] = [
  {
    id: 'reiten',
    title: 'Reiten',
    emoji: '🏇',
    items: [
      { key: 'reiten_dressur', label: 'Dressur' },
      { key: 'reiten_springen', label: 'Springen / Cavaletti' },
      { key: 'reiten_ausritt', label: 'Ausritt' },
    ],
  },
  {
    id: 'longieren',
    title: 'Longieren',
    emoji: '⭕',
    items: [
      { key: 'longieren_einfach', label: 'Einfach' },
      { key: 'longieren_doppellonge', label: 'Doppellonge' },
    ],
  },
  {
    id: 'bodenarbeit',
    title: 'Bodenarbeit',
    emoji: '🤝',
    items: [
      { key: 'boden_fuehrtraining', label: 'Führtraining / Horsemanship' },
      { key: 'boden_stangenarbeit', label: 'Stangenarbeit' },
      { key: 'boden_gelassenheit', label: 'Gelassenheitstraining' },
    ],
  },
  {
    id: 'freie_bewegung',
    title: 'Freie Bewegung',
    emoji: '🌿',
    items: [
      { key: 'frei_freilaufen', label: 'Freilaufen' },
      { key: 'frei_freispringen', label: 'Freispringen' },
      { key: 'frei_weide_paddock', label: 'Weide / Paddock' },
    ],
  },
  {
    id: 'regeneration',
    title: 'Regeneration',
    emoji: '💚',
    items: [
      { key: 'regen_spaziergang', label: 'Spaziergang an der Hand' },
      { key: 'regen_putzen_massage', label: 'Putzen / Massage / Dehnen' },
    ],
  },
];

export const FEEDING_CARE_GROUPS: PonyCareCategoryGroup[] = [
  {
    id: 'fuetterung',
    title: 'Fütterung & Stall',
    emoji: '🌾',
    items: [
      { key: 'fuetterung_heu', label: 'Heu gefüttert' },
      { key: 'fuetterung_kraftfutter', label: 'Kraft- / Mineralfutter' },
      { key: 'fuetterung_wasser', label: 'Wasser / Tränke geprüft' },
      { key: 'fuetterung_stall_ok', label: 'Stall & Koppel OK' },
    ],
  },
];

export const PONY_CARE_MOODS: Array<{
  key: PonyCareMood;
  emoji: string;
  label: string;
  shortLabel: string;
  activeCls: string;
  textCls: string;
}> = [
  {
    key: 'sehr_gut',
    emoji: '😄',
    label: 'Sehr gut',
    shortLabel: 'Sehr gut',
    activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    textCls: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'gut',
    emoji: '🙂',
    label: 'Gut',
    shortLabel: 'Gut',
    activeCls: 'bg-teal-600 text-white border-teal-600 shadow-sm',
    textCls: 'text-teal-700 dark:text-teal-300',
  },
  {
    key: 'mittel',
    emoji: '😐',
    label: 'Mittel',
    shortLabel: 'Mittel',
    activeCls: 'bg-amber-500 text-white border-amber-500 shadow-sm',
    textCls: 'text-amber-700 dark:text-amber-300',
  },
  {
    key: 'nicht_gut',
    emoji: '😕',
    label: 'Nicht gut',
    shortLabel: 'Nicht gut',
    activeCls: 'bg-orange-600 text-white border-orange-600 shadow-sm',
    textCls: 'text-orange-700 dark:text-orange-300',
  },
  {
    key: 'unzufrieden',
    emoji: '😞',
    label: 'Unzufrieden',
    shortLabel: 'Unzufrieden',
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-sm',
    textCls: 'text-rose-700 dark:text-rose-300',
  },
];

export const PONY_CARE_MOOD_MAP: Record<
  PonyCareMood,
  (typeof PONY_CARE_MOODS)[number]
> = PONY_CARE_MOODS.reduce((acc, m) => {
  acc[m.key] = m;
  return acc;
}, {} as Record<PonyCareMood, (typeof PONY_CARE_MOODS)[number]>);

export const PONY_CARE_ACTIVITIES: PonyCareActivityMeta[] = [
  // Neue strukturierte Trainings- & Pflege-Keys
  { key: 'reiten_dressur', group: 'Reiten', emoji: '🏇', label: 'Dressur', shortDesc: 'Reiten: Dressur' },
  { key: 'reiten_springen', group: 'Reiten', emoji: '🏇', label: 'Springen / Cavaletti', shortDesc: 'Reiten: Springen / Cavaletti' },
  { key: 'reiten_ausritt', group: 'Reiten', emoji: '🏇', label: 'Ausritt', shortDesc: 'Reiten: Ausritt' },
  { key: 'longieren_einfach', group: 'Longieren', emoji: '⭕', label: 'Einfach', shortDesc: 'Longieren: Einfach' },
  { key: 'longieren_doppellonge', group: 'Longieren', emoji: '⭕', label: 'Doppellonge', shortDesc: 'Longieren: Doppellonge' },
  { key: 'boden_fuehrtraining', group: 'Bodenarbeit', emoji: '🤝', label: 'Führtraining / Horsemanship', shortDesc: 'Bodenarbeit: Führtraining' },
  { key: 'boden_stangenarbeit', group: 'Bodenarbeit', emoji: '🤝', label: 'Stangenarbeit', shortDesc: 'Bodenarbeit: Stangenarbeit' },
  { key: 'boden_gelassenheit', group: 'Bodenarbeit', emoji: '🤝', label: 'Gelassenheitstraining', shortDesc: 'Bodenarbeit: Gelassenheit' },
  { key: 'frei_freilaufen', group: 'Freie Bewegung', emoji: '🌿', label: 'Freilaufen', shortDesc: 'Freie Bewegung: Freilaufen' },
  { key: 'frei_freispringen', group: 'Freie Bewegung', emoji: '🌿', label: 'Freispringen', shortDesc: 'Freie Bewegung: Freispringen' },
  { key: 'frei_weide_paddock', group: 'Freie Bewegung', emoji: '🌿', label: 'Weide / Paddock', shortDesc: 'Freie Bewegung: Weide / Paddock' },
  { key: 'regen_spaziergang', group: 'Regeneration', emoji: '💚', label: 'Spaziergang an der Hand', shortDesc: 'Regeneration: Spaziergang' },
  { key: 'regen_putzen_massage', group: 'Regeneration', emoji: '💚', label: 'Putzen / Massage / Dehnen', shortDesc: 'Regeneration: Putzen & Massage' },
  // Fuetterung
  { key: 'fuetterung_heu', group: 'Fütterung', emoji: '🌾', label: 'Heu gefüttert', shortDesc: 'Fütterung: Heu' },
  { key: 'fuetterung_kraftfutter', group: 'Fütterung', emoji: '🥕', label: 'Kraft- / Mineralfutter', shortDesc: 'Fütterung: Kraftfutter' },
  { key: 'fuetterung_wasser', group: 'Fütterung', emoji: '💧', label: 'Wasser / Tränke geprüft', shortDesc: 'Fütterung: Wasser' },
  { key: 'fuetterung_stall_ok', group: 'Fütterung', emoji: '✅', label: 'Stall & Koppel OK', shortDesc: 'Fütterung: Alles OK' },
  // Legacy-Keys fuer aeltere Eintraege
  { key: 'gemistet', group: 'Stall', emoji: '🧹', label: 'Gemistet', shortDesc: 'Box / Paddock abgeäppelt' },
  { key: 'gefuettert', group: 'Stall', emoji: '🥕', label: 'Gefüttert', shortDesc: 'Heu / Futter gegeben' },
  { key: 'wasser', group: 'Stall', emoji: '💧', label: 'Wasser', shortDesc: 'Tränke geprüft' },
  { key: 'geputzt', group: 'Pflege', emoji: '🪥', label: 'Geputzt', shortDesc: 'Fell gebürstet' },
  { key: 'hufe', group: 'Pflege', emoji: '🐴', label: 'Hufe', shortDesc: 'Hufe ausgekratzt' },
  { key: 'bewegt', group: 'Bewegung', emoji: '🏃', label: 'Bewegt', shortDesc: 'Pony bewegt' },
  { key: 'gesundheit_ok', group: 'Status', emoji: '💚', label: 'Alles OK', shortDesc: 'Pony munter & fit' },
];

export const PONY_CARE_ACTIVITY_MAP: Record<PonyCareActivityKey, PonyCareActivityMeta> =
  PONY_CARE_ACTIVITIES.reduce((acc, item) => {
    acc[item.key] = item;
    return acc;
  }, {} as Record<PonyCareActivityKey, PonyCareActivityMeta>);

export const ALL_PONY_CARE_ACTIVITY_KEYS: PonyCareActivityKey[] = PONY_CARE_ACTIVITIES.map(
  (a) => a.key
);

/**
 * Formatiert erledigte Arbeiten kompakt & gruppiert fuer Historie, Druck & CSV:
 * z. B. "Reiten: Dressur, Ausritt · Regeneration: Putzen / Massage / Dehnen"
 */
export function formatCareActivitiesGrouped(keys?: PonyCareActivityKey[] | null): string {
  if (!keys || keys.length === 0) return '';
  const byGroup = new Map<string, string[]>();
  const legacyLabels: string[] = [];

  for (const k of keys) {
    const meta = PONY_CARE_ACTIVITY_MAP[k];
    if (!meta) {
      legacyLabels.push(k);
      continue;
    }
    if (
      meta.group === 'Stall' ||
      meta.group === 'Pflege' ||
      meta.group === 'Bewegung' ||
      meta.group === 'Status'
    ) {
      legacyLabels.push(meta.label);
    } else {
      const arr = byGroup.get(meta.group) || [];
      arr.push(meta.label);
      byGroup.set(meta.group, arr);
    }
  }

  const parts: string[] = [];
  for (const [grp, items] of byGroup.entries()) {
    parts.push(`${grp}: ${items.join(', ')}`);
  }
  if (legacyLabels.length > 0) {
    parts.push(legacyLabels.join(', '));
  }
  return parts.join(' · ');
}

export function formatCareActivitiesText(keys?: PonyCareActivityKey[] | null): string {
  return formatCareActivitiesGrouped(keys);
}

export const PONY_RECURRENCE_LABELS: Record<PonyRecurrenceMode, string> = {
  none: 'Einmalig (nur dieser Tag)',
  weekly_all: 'Wöchentlich (jede Woche — A & B)',
  weekly_a: 'Nur Woche A (gerade Kalenderwochen)',
  weekly_b: 'Nur Woche B (ungerade Kalenderwochen)',
};

export const PONY_RECURRENCE_BADGE_META: Record<
  Exclude<PonyRecurrenceMode, 'none'>,
  { shortLabel: string; colorHex: string; title: string }
> = {
  weekly_a: {
    shortLabel: 'Woch. A',
    colorHex: '#087ED2',
    title: 'Nur Woche A (gerade Kalenderwochen)',
  },
  weekly_b: {
    shortLabel: 'Woch. B',
    colorHex: '#862FE4',
    title: 'Nur Woche B (ungerade Kalenderwochen)',
  },
  weekly_all: {
    shortLabel: 'Wöchent.',
    colorHex: '#4B5563',
    title: 'Wöchentlich (jede Woche — A & B)',
  },
};

export const PONY_ABSENCE_LABELS: Record<PonyAbsenceReason, string> = {
  krankheit: 'Krankheit',
  urlaub: 'Urlaub / Verreist',
  frei: 'Frei',
  schule_arbeit: 'Schule / Arbeit',
  sonstiges: 'Sonstiger Grund',
};

export const USER_ABSENCE_REASON_LABELS: Record<UserAbsenceReason, string> = {
  krankheit: 'Krank',
  urlaub: 'Urlaub',
  frei: 'Frei',
  sonstiges: 'Sonstiges',
};

export function isAbsenceApproved(
  ab?: Pick<UserAbsenceRecord, 'approvalStatus'> | null
): boolean {
  if (!ab) return false;
  return !ab.approvalStatus || ab.approvalStatus === 'approved';
}

export function findAbsenceForUserOnDate(
  absences: UserAbsenceRecord[],
  userId: string,
  ymd: string
): UserAbsenceRecord | null {
  for (const ab of absences) {
    if (!isAbsenceApproved(ab)) continue;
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

export function expandPonyAssignmentDates(params: {
  startDate: string;
  recurrence: PonyRecurrenceMode;
  weekdays?: number[]; // 0=Mo .. 6=So
  weeksCount?: number;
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

export function buildFooterFeedingRow(): PonyHorseRecord {
  const now = new Date().toISOString();
  return {
    _id: PONY_FOOTER_HORSE_ID,
    name: 'Fütterung',
    subtitle: 'Stall-Fütterung',
    colorHex: '#d97706',
    order: 999999,
    isFooter: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDefaultPonyHorses(): PonyHorseRecord[] {
  const now = new Date().toISOString();
  const defs = [
    { _id: 'pony_hummel', name: 'Hummel', subtitle: '', colorHex: '#1473e6' },
    { _id: 'pony_gusti', name: 'Gusti', subtitle: '', colorHex: '#d97706' },
    { _id: 'pony_murmel', name: 'Murmel', subtitle: '', colorHex: '#16a34a' },
    { _id: 'pony_bella', name: 'Bella', subtitle: '', colorHex: '#7c3aed' },
    { _id: 'pony_lotti', name: 'Lotti', subtitle: '', colorHex: '#e11d48' },
  ];

  return [
    ...defs.map((d, idx) => ({
      ...d,
      order: idx,
      isFooter: false,
      active: true,
      createdAt: now,
      updatedAt: now,
    })),
    buildFooterFeedingRow(),
  ];
}
