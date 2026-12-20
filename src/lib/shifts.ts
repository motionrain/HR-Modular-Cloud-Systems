import { CalendarColor, ShiftCategoryRecord, ShiftRecord, ShiftRecurrence, ShiftRoleSlotTemplate, ShiftType, UserAbsenceReason, UserAbsenceRecord } from '@/types';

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

/* ============================================================================
   Eventplaner-Vorlagen (Bereiche inkl. Springer & Datums-Hilfsfunktionen)
   ============================================================================ */

export interface EventAreaPreset {
  name: string;
  colorHex: string;
  description: string;
  defaultFixedAssignment?: boolean;
}

export const EVENT_AREA_PRESETS: EventAreaPreset[] = [
  { name: 'Kasse', colorHex: '#16a34a', description: 'Eintritt, Markenverkauf und Kasse' },
  { name: 'Pony führen', colorHex: '#9333ea', description: 'Ponyreiten und Betreuung der Pferde', defaultFixedAssignment: true },
  { name: 'Aufstiegshilfe', colorHex: '#db2777', description: 'Unterstützung beim Auf- und Absteigen der Kinder' },
  { name: 'Service', colorHex: '#0284c7', description: 'Getränke, Ausgabe und Tische abräumen' },
  { name: 'Grill / Kochen', colorHex: '#ea580c', description: 'Grillstand, Pommes und warme Speisen' },
  { name: 'Kaffee & Kuchen', colorHex: '#d97706', description: 'Kuchentheke und Kaffeeausgabe' },
  { name: 'Springer', colorHex: '#0d9488', description: 'Flexibler Einsatz überall dort, wo gerade Unterstützung fehlt' },
  { name: 'Aufbau', colorHex: '#4f46e5', description: 'Zelte, Bänke, Schilder und Stationen aufbauen' },
  { name: 'Abbau', colorHex: '#64748b', description: 'Abbau, Aufräumen und Platz sauber hinterlassen' },
];

export const EVENT_COLOR_PRESETS: Array<{ color: CalendarColor; hex: string; label: string }> = [
  { color: 'emerald', hex: '#16a34a', label: 'Grün' },
  { color: 'blue', hex: '#1473e6', label: 'Blau' },
  { color: 'amber', hex: '#d97706', label: 'Orange' },
  { color: 'rose', hex: '#e11d48', label: 'Rot' },
  { color: 'violet', hex: '#7c3aed', label: 'Violett' },
  { color: 'slate', hex: '#64748b', label: 'Grau' },
];

export function enumerateDatesBetween(startYmd: string, endYmd: string): string[] {
  const start = parseYmd(startYmd);
  const end = parseYmd(endYmd || startYmd);
  if (end.getTime() < start.getTime()) return [formatDateYmd(start)];
  const result: string[] = [];
  const cursor = new Date(start);
  for (let i = 0; i < 31; i++) {
    result.push(formatDateYmd(cursor));
    if (formatDateYmd(cursor) >= formatDateYmd(end)) break;
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

export function formatYmdWeekdayDe(ymd: string): string {
  const d = parseYmd(ymd);
  const wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()] || '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${wd}., ${dd}.${mm}.${yyyy}`;
}

export function formatEventDateRangeDe(startYmd: string, endYmd?: string | null): string {
  if (!endYmd || endYmd === startYmd) {
    return formatYmdWeekdayDe(startYmd);
  }
  return `${formatYmdWeekdayDe(startYmd)} – ${formatYmdWeekdayDe(endYmd)}`;
}

export function buildEventCalendarDates(params: {
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
}): { startIso: string; endIso: string } {
  const sDate = params.startDate;
  const eDate = params.endDate && params.endDate >= sDate ? params.endDate : sDate;
  if (params.allDay) {
    const start = new Date(`${sDate}T00:00:00`);
    const end = new Date(`${eDate}T23:59:59`);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  const sTime = /^\d{2}:\d{2}$/.test(params.startTime) ? params.startTime : '09:00';
  const eTime = /^\d{2}:\d{2}$/.test(params.endTime) ? params.endTime : '18:00';
  const start = new Date(`${sDate}T${sTime}:00`);
  let end = new Date(`${eDate}T${eTime}:00`);
  if (end.getTime() <= start.getTime()) {
    end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  }
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function doShiftTimesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const aS = timeToMinutes(aStart);
  const aE = aS + computeDurationMinutes(aStart, aEnd);
  const bS = timeToMinutes(bStart);
  const bE = bS + computeDurationMinutes(bStart, bEnd);
  return aS < bE && bS < aE;
}

/* ============================================================================
   Optionale Schicht-Posten, Externe Personen & Abwesenheits-Vertretungsplaetze
   ============================================================================ */

export interface SlotTemplateGroup {
  id: string;
  label: string;
  slots: ShiftRoleSlotTemplate[];
}

export const SLOT_TEMPLATE_GROUPS: SlotTemplateGroup[] = [
  {
    id: 'kueche_grill',
    label: 'Küche / Grill',
    slots: [
      { label: 'Pommes', maxHelpers: 1 },
      { label: 'Grill / Würstchen', maxHelpers: 1 },
      { label: 'Ausgabe', maxHelpers: 1 },
      { label: 'Spülen / Nachschub', maxHelpers: 1 },
    ],
  },
  {
    id: 'kaffee_kuchen',
    label: 'Kaffee & Kuchen',
    slots: [
      { label: 'Kaffeemaschine', maxHelpers: 1 },
      { label: 'Kuchenausgabe', maxHelpers: 1 },
      { label: 'Kasse Theke', maxHelpers: 1 },
    ],
  },
  {
    id: 'service_getraenke',
    label: 'Service / Getränke',
    slots: [
      { label: 'Getränkeausgabe', maxHelpers: 1 },
      { label: 'Tische abräumen', maxHelpers: 1 },
      { label: 'Nachschub holen', maxHelpers: 1 },
    ],
  },
];

export function getShiftUserAbsence(
  shift: Pick<ShiftRecord, 'date' | 'absentAssignees'>,
  userId: string,
  slotId?: string | null,
  globalAbsences?: UserAbsenceRecord[]
): { reason: UserAbsenceReason; note?: string; source: 'shift' | 'global' } | null {
  const shiftEntry = (shift.absentAssignees || []).find(
    (a) => a.userId === userId && (!slotId || !a.slotId || a.slotId === slotId)
  );
  if (shiftEntry) {
    return { reason: shiftEntry.reason, note: shiftEntry.note, source: 'shift' };
  }
  if (globalAbsences && globalAbsences.length > 0 && shift.date) {
    const globalMatch = globalAbsences.find(
      (a) =>
        (!a.approvalStatus || a.approvalStatus === 'approved') &&
        a.userId === userId &&
        a.startDate <= shift.date &&
        a.endDate >= shift.date
    );
    if (globalMatch) {
      return { reason: globalMatch.reason, note: globalMatch.note, source: 'global' };
    }
  }
  return null;
}

export function getSlotOccupancy(
  shift: Pick<ShiftRecord, 'date' | 'guestAssignees' | 'absentAssignees'>,
  slot: { id: string; maxHelpers: number; assigneeIds: string[] },
  globalAbsences?: UserAbsenceRecord[]
): {
  activeMembers: string[];
  absentMembers: string[];
  guestsCount: number;
  activeFilled: number;
  capacity: number;
  openSpots: number;
  hasFreedAbsenceSpot: boolean;
  isFull: boolean;
} {
  const activeMembers: string[] = [];
  const absentMembers: string[] = [];
  for (const uid of slot.assigneeIds || []) {
    if (getShiftUserAbsence(shift, uid, slot.id, globalAbsences)) {
      absentMembers.push(uid);
    } else {
      activeMembers.push(uid);
    }
  }
  const guestsCount = (shift.guestAssignees || []).filter((g) => g.slotId === slot.id).length;
  const activeFilled = activeMembers.length + guestsCount;
  const capacity = typeof slot.maxHelpers === 'number' ? slot.maxHelpers : 1;
  const openSpots = capacity > 0 ? Math.max(0, capacity - activeFilled) : 0;
  const hasFreedAbsenceSpot = absentMembers.length > 0 && (capacity === 0 || openSpots > 0);
  return {
    activeMembers,
    absentMembers,
    guestsCount,
    activeFilled,
    capacity,
    openSpots,
    hasFreedAbsenceSpot,
    isFull: capacity > 0 && activeFilled >= capacity,
  };
}

export function getShiftSlotStats(
  shift: Pick<ShiftRecord, 'date' | 'assigneeIds' | 'maxHelpers' | 'roleSlots' | 'guestAssignees' | 'absentAssignees'>,
  globalAbsences?: UserAbsenceRecord[]
): {
  hasSlots: boolean;
  slotCount: number;
  filled: number;
  capacity: number;
  openSpots: number;
  absentCount: number;
  hasFreedAbsenceSpot: boolean;
  hasUnlimited: boolean;
  isFull: boolean;
} {
  const slots = Array.isArray(shift.roleSlots) ? shift.roleSlots : [];
  if (slots.length > 0) {
    let filled = 0;
    let capacity = 0;
    let openSpots = 0;
    let absentCount = 0;
    let hasFreedAbsenceSpot = false;
    let hasUnlimited = false;
    for (const sl of slots) {
      const occ = getSlotOccupancy(shift, sl, globalAbsences);
      filled += occ.activeFilled;
      absentCount += occ.absentMembers.length;
      if (occ.hasFreedAbsenceSpot) hasFreedAbsenceSpot = true;
      if (occ.capacity > 0) {
        capacity += occ.capacity;
        openSpots += occ.openSpots;
      } else {
        hasUnlimited = true;
      }
    }
    return {
      hasSlots: true,
      slotCount: slots.length,
      filled,
      capacity,
      openSpots,
      absentCount,
      hasFreedAbsenceSpot,
      hasUnlimited,
      isFull: !hasUnlimited && openSpots === 0,
    };
  }

  let activeMembers = 0;
  let absentCount = 0;
  for (const uid of shift.assigneeIds || []) {
    if (getShiftUserAbsence(shift, uid, null, globalAbsences)) {
      absentCount += 1;
    } else {
      activeMembers += 1;
    }
  }
  const guestsCount = (shift.guestAssignees || []).length;
  const filled = activeMembers + guestsCount;
  const maxH = typeof shift.maxHelpers === 'number' ? shift.maxHelpers : 0;
  const hasUnlimited = maxH <= 0;
  const openSpots = hasUnlimited ? 0 : Math.max(0, maxH - filled);
  const hasFreedAbsenceSpot = absentCount > 0 && (hasUnlimited || openSpots > 0);
  return {
    hasSlots: false,
    slotCount: 0,
    filled,
    capacity: hasUnlimited ? 0 : maxH,
    openSpots,
    absentCount,
    hasFreedAbsenceSpot,
    hasUnlimited,
    isFull: !hasUnlimited && filled >= maxH,
  };
}

export function getUserSlotLabels(
  shift: Pick<ShiftRecord, 'roleSlots'>,
  userId: string
): string[] {
  const slots = Array.isArray(shift.roleSlots) ? shift.roleSlots : [];
  return slots
    .filter((sl) => (sl.assigneeIds || []).includes(userId))
    .map((sl) => sl.label);
}
