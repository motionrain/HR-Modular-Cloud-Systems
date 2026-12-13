import crypto from 'crypto';
import {
  FinanceAccountRecord,
  FinanceCostCenterRecord,
  FinanceEntryType,
  FinancePaymentMethod,
  FinanceRecurrence,
  FinanceSphere,
} from '@/types';

export const SPHERE_META: Record<
  FinanceSphere,
  {
    kost1: number;
    label: string;
    shortLabel: string;
    taxNote: string;
    defaultVat: number;
    colorHex: string;
    examples: string;
  }
> = {
  ideell: {
    kost1: 1,
    label: '1. Ideeller Bereich (SKR 42)',
    shortLabel: 'Ideeller Bereich',
    taxNote: 'Steuerfrei (0 % USt)',
    defaultVat: 0,
    colorHex: '#1473e6',
    examples: 'Mitgliedsbeitraege, Spenden, Foerdermittel, Verbandsabgaben',
  },
  vermoegen: {
    kost1: 2,
    label: '2. Vermoegensverwaltung (SKR 42)',
    shortLabel: 'Vermoegensverwaltung',
    taxNote: 'i. d. R. steuerfrei (0 %)',
    defaultVat: 0,
    colorHex: '#0284c7',
    examples: 'Boxen- & Weidepacht, Zinsen, Stall- & Hallenunterhalt',
  },
  zweckbetrieb: {
    kost1: 3,
    label: '3. Zweckbetrieb / Reit- & Ponybetrieb',
    shortLabel: 'Zweckbetrieb',
    taxNote: 'Ermaessigt (7 % USt)',
    defaultVat: 7,
    colorHex: '#16a34a',
    examples: 'Reitstunden, Ponyfuehren, Ferienkurse, Futter, Tierarzt & Hufschmied',
  },
  wirtschaftlich: {
    kost1: 4,
    label: '4. Wirtschaftlicher Geschaeftsbetrieb',
    shortLabel: 'Wirtschaftl. Betrieb',
    taxNote: 'Regelsteuersatz (19 % USt)',
    defaultVat: 19,
    colorHex: '#d97706',
    examples: 'Ponyfest-Bewirtung, Kuchen-/Getraenkeverkauf, Sponsoring & Werbung',
  },
};

export interface Skr42CategoryPreset {
  code: string;
  name: string;
  type: FinanceEntryType;
  sphere: FinanceSphere;
  defaultVat: number;
}

export const SKR42_PONY_CATEGORIES: Skr42CategoryPreset[] = [
  // Einnahmen
  { code: '40000', name: 'Mitgliedsbeitraege & Aufnahmegebuehren', type: 'income', sphere: 'ideell', defaultVat: 0 },
  { code: '40400', name: 'Spenden & Zuwendungen (Spendenquittung)', type: 'income', sphere: 'ideell', defaultVat: 0 },
  { code: '40500', name: 'Oeffentliche Zuschuesse & Foerdermittel', type: 'income', sphere: 'ideell', defaultVat: 0 },
  { code: '50000', name: 'Boxenmiete, Einstellgebuehr & Weidepacht', type: 'income', sphere: 'vermoegen', defaultVat: 0 },
  { code: '51000', name: 'Reitstunden, Voltigieren & Reitbeteiligung', type: 'income', sphere: 'zweckbetrieb', defaultVat: 7 },
  { code: '51100', name: 'Ponyfuehren, Kindergeburtstage & Ferienkurse', type: 'income', sphere: 'zweckbetrieb', defaultVat: 7 },
  { code: '51200', name: 'Turnier- & Veranstaltungseinnahmen (Startgelder)', type: 'income', sphere: 'zweckbetrieb', defaultVat: 7 },
  { code: '52000', name: 'Bewirtung & Verkauf (Ponyfest / Sommerfest)', type: 'income', sphere: 'wirtschaftlich', defaultVat: 19 },
  { code: '52300', name: 'Sponsoring, Banden- & Trikotwerbung', type: 'income', sphere: 'wirtschaftlich', defaultVat: 19 },

  // Ausgaben
  { code: '61000', name: 'Futter, Heu, Stroh & Einstreu', type: 'expense', sphere: 'zweckbetrieb', defaultVat: 7 },
  { code: '61100', name: 'Tierarzt, Impfungen & Medikamente', type: 'expense', sphere: 'zweckbetrieb', defaultVat: 19 },
  { code: '61150', name: 'Hufschmied & Hufpflege', type: 'expense', sphere: 'zweckbetrieb', defaultVat: 19 },
  { code: '61200', name: 'Sattelzeug, Halfter, Decken & Reitausruestung', type: 'expense', sphere: 'zweckbetrieb', defaultVat: 19 },
  { code: '63000', name: 'Pacht, Stallmiete, Strom & Wasser', type: 'expense', sphere: 'vermoegen', defaultVat: 0 },
  { code: '63200', name: 'Koppelzaun, Reitplatzpflege & Reparaturen', type: 'expense', sphere: 'vermoegen', defaultVat: 19 },
  { code: '64000', name: 'Tierhalterhaftpflicht, Unfall- & Vereinsversicherung', type: 'expense', sphere: 'ideell', defaultVat: 0 },
  { code: '64200', name: 'Verbandsbeitraege, FN / Reitsportverband & Gebuehren', type: 'expense', sphere: 'ideell', defaultVat: 0 },
  { code: '64400', name: 'Verwaltung, Kontofuehrung, Porto & Software', type: 'expense', sphere: 'ideell', defaultVat: 19 },
  { code: '62000', name: 'Wareneinkauf Bewirtung & Festbedarf (Ponyfest)', type: 'expense', sphere: 'wirtschaftlich', defaultVat: 19 },
];

export const PAYMENT_METHOD_LABELS: Record<FinancePaymentMethod, string> = {
  ueberweisung: 'Ueberweisung',
  lastschrift: 'SEPA-Lastschrift',
  bar: 'Bar / Stallkasse',
  karte: 'EC- / Kreditkarte',
  paypal: 'PayPal / Online',
};

export const RECURRENCE_FINANCE_LABELS: Record<FinanceRecurrence, string> = {
  none: 'Einmalig',
  monthly: 'Monatlich',
  quarterly: 'Vierteljaehrlich',
  semiannual: 'Halbjaehrlich',
  yearly: 'Jaehrlich',
};

export const DEFAULT_PONY_NAMES = ['Hummel', 'Lotti', 'Gusti', 'Bella', 'Murmel'];

export function formatEur(amount: number): string {
  const val = Number.isFinite(amount) ? amount : 0;
  return val.toLocaleString('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatIban(iban: string): string {
  const clean = (iban || '').replace(/\s+/g, '').toUpperCase();
  if (!clean) return '—';
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function addMonthsToYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const targetMonthZero = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthZero / 12);
  const targetMonth = ((targetMonthZero % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const safeDay = Math.min(d, maxDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function getNextRecurrenceDate(ymd: string, recurrence: FinanceRecurrence): string | null {
  switch (recurrence) {
    case 'monthly':
      return addMonthsToYmd(ymd, 1);
    case 'quarterly':
      return addMonthsToYmd(ymd, 3);
    case 'semiannual':
      return addMonthsToYmd(ymd, 6);
    case 'yearly':
      return addMonthsToYmd(ymd, 12);
    default:
      return null;
  }
}

export function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const a = new Date(`${fromYmd}T12:00:00`);
  const b = new Date(`${toYmd}T12:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function buildDefaultFinanceAccounts(): FinanceAccountRecord[] {
  const now = new Date().toISOString();
  return [
    {
      _id: crypto.randomUUID(),
      name: 'Vereinskonto (Girokonto)',
      accountKind: 'bank',
      bankName: 'Sparkasse / Volksbank',
      iban: '',
      bic: '',
      accountHolder: 'Pony- & Reitverein e.V.',
      openingBalance: 0,
      currency: 'EUR',
      colorHex: '#1473e6',
      isDefault: true,
      notes: 'Hauptkonto fuer Mitgliedsbeitraege, Pacht, Reitstunden und Rechnungen.',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: crypto.randomUUID(),
      name: 'Stall- & Barkasse',
      accountKind: 'cash',
      bankName: 'Bargeldkasse im Verein',
      iban: '',
      bic: '',
      accountHolder: 'Kassenwart / Verwaltung',
      openingBalance: 0,
      currency: 'EUR',
      colorHex: '#16a34a',
      isDefault: false,
      notes: 'Fuers Ponyfuehren, Hof-Kasse, Getraenke & kleinere Barbelege.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function buildDefaultFinanceCostCenters(): FinanceCostCenterRecord[] {
  const now = new Date().toISOString();
  const defs: Array<{
    name: string;
    sphere: FinanceSphere;
    code: string;
    bIn: number;
    bOut: number;
    hex: string;
  }> = [
    { name: 'Allgemeiner Vereins- & Stallbetrieb', sphere: 'ideell', code: '40000', bIn: 4500, bOut: 2200, hex: '#1473e6' },
    { name: 'Futter, Heu & Einstreu', sphere: 'zweckbetrieb', code: '61000', bIn: 0, bOut: 4800, hex: '#d97706' },
    { name: 'Tierarzt & Hufschmied', sphere: 'zweckbetrieb', code: '61100', bIn: 0, bOut: 2600, hex: '#e11d48' },
    { name: 'Reitstunden & Ferienkurse', sphere: 'zweckbetrieb', code: '51000', bIn: 6000, bOut: 1200, hex: '#16a34a' },
    { name: 'Ponyfuehren & Kindergeburtstage', sphere: 'zweckbetrieb', code: '51100', bIn: 2400, bOut: 400, hex: '#0284c7' },
    { name: 'Ponyfest / Sommerfest (Event)', sphere: 'wirtschaftlich', code: '52000', bIn: 3200, bOut: 1400, hex: '#7c3aed' },
  ];

  return defs.map((d, idx) => ({
    _id: crypto.randomUUID(),
    name: d.name,
    sphere: d.sphere,
    defaultAccountCode: d.code,
    budgetIncome: d.bIn,
    budgetExpense: d.bOut,
    colorHex: d.hex,
    active: true,
    order: idx,
    createdAt: now,
    updatedAt: now,
  }));
}
