import { CalendarColor, ShiftCategoryRecord, ShiftRecurrence, ShiftType } from '@/types';

export const SHIFT_TYPE_META: Record<
  ShiftType,
  {
    label: string;
    short: string;
    defaultStart: string;
    defaultEnd: string;
    defaultColor: CalendarColor;
    badgeCls: string;
  }
> = {
  frueh: {
    label: 'Fruehschicht',
    short: 'Frueh',
    defaultStart: '06:00',
    defaultEnd: '14:00',
    defaultColor: 'blue',
    badgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  },
  spaet: {
    label: 'Spaetschicht',
    short: 'Spaet',
    defaultStart: '14:00',
    defaultEnd: '22:00',
    defaultColor: 'amber',
    badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  nacht: {
    label: 'Nachtschicht',
    short: 'Nacht',
    defaultStart: '22:00',
    defaultEnd: '06:00',
    defaultColor: 'violet',
    badgeCls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  },
  ganztag: {
    label: 'Tagschicht / Ganztag',
    short: 'Tag',
    defaultStart: '08:00',
    defaultEnd: '16:30',
    defaultColor: 'emerald',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  event: {
    label: 'Event / Sonderaufgabe',
    short: 'Event',
    defaultStart: '10:00',
    defaultEnd: '18:00',
    defaultColor: 'rose',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  bereitschaft: {
    label: 'Bereitschaft',
    short: 'Ruf',
    defaultStart: '08:00',
    defaultEnd: '20:00',
    defaultColor: 'slate',
    badgeCls: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  },
  custom: {
    label: 'Individuell',
    short: 'Sonst.',
    defaultStart: '09:00',
    defaultEnd: '17:00',
    defaultColor: 'blue',
    badgeCls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
};

export const RECURRENCE_LABELS: Record<ShiftRecurrence, string> = {
  none: 'Einmalig (keine Wiederholung)',
  daily: 'Taeglich',
  weekly: 'Woechentlich',
  biweekly: 'Alle 2 Wochen',
  monthly: 'Monatlich',
};

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 480;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60; // Nachtschicht ueber Mitternacht
  return diff;
}

export function formatMinutesAsHours(mins: number): string {
  const h = mins / 60;
  return `${h.toFixed(h % 1 === 0 ? 0 : 1).replace('.', ',')} Std.`;
}

export function formatDateYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
  const offset = (copy.getDay() + 6) % 7; // Mo=0 .. So=6
  copy.setDate(copy.getDate() - offset);
  return copy;
}

export function getIsoWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/**
 * Erzeugt konkrete Schichtdaten (YYYY-MM-DD) fuer Wiederholungen.
 * weekdays: 0=Mo .. 6=So (optional bei 'weekly' fuer z. B. Mo+Mi+Fr).
 */
export function expandRecurrenceDates(params: {
  startDate: string;
  recurrence: ShiftRecurrence;
  count?: number;
  endDate?: string | null;
  weekdays?: number[];
}): string[] {
  const MAX_OCCURRENCES = 120;
  const start = parseYmd(params.startDate);
  if (params.recurrence === 'none') return [formatDateYmd(start)];

  const maxCount = Math.min(MAX_OCCURRENCES, Math.max(1, params.count || 12));
  const untilMs = params.endDate ? parseYmd(params.endDate).getTime() : null;
  const results: string[] = [];

  if (params.recurrence === 'weekly' && params.weekdays && params.weekdays.length > 0) {
    const validDays = new Set(params.weekdays.filter((d) => d >= 0 && d <= 6));
    const cursor = new Date(start);
    for (let step = 0; step < 400 && results.length < MAX_OCCURRENCES; step++) {
      if (untilMs !== null && cursor.getTime() > untilMs) break;
      if (untilMs === null && results.length >= maxCount) break;
      const wd = (cursor.getDay() + 6) % 7;
      if (validDays.has(wd)) {
        results.push(formatDateYmd(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return results.length > 0 ? results : [formatDateYmd(start)];
  }

  const cursor = new Date(start);
  for (let i = 0; i < MAX_OCCURRENCES; i++) {
    if (untilMs !== null && cursor.getTime() > untilMs) break;
    if (untilMs === null && i >= maxCount) break;
    results.push(formatDateYmd(cursor));

    if (params.recurrence === 'daily') {
      cursor.setDate(cursor.getDate() + 1);
    } else if (params.recurrence === 'weekly') {
      cursor.setDate(cursor.getDate() + 7);
    } else if (params.recurrence === 'biweekly') {
      cursor.setDate(cursor.getDate() + 14);
    } else if (params.recurrence === 'monthly') {
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  return results.length > 0 ? results : [formatDateYmd(start)];
}

export const LEGACY_COLOR_HEX: Record<CalendarColor, string> = {
  blue: '#1473e6',
  emerald: '#16a34a',
  amber: '#d97706',
  rose: '#e11d48',
  violet: '#7c3aed',
  slate: '#64748b',
};

export const COLOR_SWATCH_PRESETS: string[] = [
  '#1473e6', // Blau
  '#16a34a', // Gruen
  '#d97706', // Orange / Amber
  '#e11d48', // Rot / Rose
  '#7c3aed', // Violett
  '#0891b2', // Tuerkis / Cyan
  '#db2777', // Pink
  '#65a30d', // Limette
  '#ea580c', // Kraeftiges Orange
  '#4f46e5', // Indigo
  '#0d9488', // Petrol
  '#64748b', // Schiefergrau
];

export function buildDefaultShiftCategories(): ShiftCategoryRecord[] {
  const now = new Date().toISOString();
  return [
    { _id: 'cat_frueh', name: 'Fruehschicht', colorHex: '#1473e6', defaultLocation: '', defaultStartTime: '06:00', defaultEndTime: '14:00', order: 0, createdAt: now, updatedAt: now },
    { _id: 'cat_spaet', name: 'Spaetschicht', colorHex: '#d97706', defaultLocation: '', defaultStartTime: '14:00', defaultEndTime: '22:00', order: 1, createdAt: now, updatedAt: now },
    { _id: 'cat_nacht', name: 'Nachtschicht', colorHex: '#7c3aed', defaultLocation: '', defaultStartTime: '22:00', defaultEndTime: '06:00', order: 2, createdAt: now, updatedAt: now },
    { _id: 'cat_ganztag', name: 'Tagschicht / Ganztag', colorHex: '#16a34a', defaultLocation: '', defaultStartTime: '08:00', defaultEndTime: '16:30', order: 3, createdAt: now, updatedAt: now },
    { _id: 'cat_event', name: 'Event / Sonderaufgabe', colorHex: '#e11d48', defaultLocation: '', defaultStartTime: '10:00', defaultEndTime: '18:00', order: 4, createdAt: now, updatedAt: now },
    { _id: 'cat_bereitschaft', name: 'Bereitschaft', colorHex: '#64748b', defaultLocation: '', defaultStartTime: '08:00', defaultEndTime: '20:00', order: 5, createdAt: now, updatedAt: now },
  ];
}

export function normalizeHexColor(hex?: string | null, fallbackColor?: CalendarColor): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim().toLowerCase();
  }
  return LEGACY_COLOR_HEX[fallbackColor || 'blue'] || '#1473e6';
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function addDaysToYmd(ymd: string, deltaDays: number): string {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + deltaDays);
  return formatDateYmd(d);
}

export const TIMELINE_START_HOUR = 7;   // 07:00
export const TIMELINE_END_HOUR = 22;    // 22:00
export const TIMELINE_START_MIN = TIMELINE_START_HOUR * 60; // 420
export const TIMELINE_END_MIN = TIMELINE_END_HOUR * 60;     // 1320
export const TIMELINE_STEP_MIN = 30;

export function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '07:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return TIMELINE_START_MIN;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function snapMinutesToStep(
  minutes: number,
  step = TIMELINE_STEP_MIN,
  minVal = TIMELINE_START_MIN,
  maxVal = TIMELINE_END_MIN
): number {
  const snapped = Math.round(minutes / step) * step;
  return Math.max(minVal, Math.min(maxVal, snapped));
}
