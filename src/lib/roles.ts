import {
  CustomRoleDefinition,
  RoleManagerSettings,
  SystemRoleStyleConfig,
  UserPermissions,
  UserRole,
} from '@/types';

export const ALL_ROLES: UserRole[] = ['admin', 'manager', 'verwaltung', 'user'];

export const DEFAULT_SYSTEM_ROLE_STYLES: Record<UserRole, SystemRoleStyleConfig> = {
  admin: { label: 'Admin', colorHex: '#4F46E5' },
  manager: { label: 'Manager', colorHex: '#D97706' },
  verwaltung: { label: 'Verwaltung', colorHex: '#0284C7' },
  user: { label: 'Benutzer', colorHex: '#4B5563' },
};

export const ROLE_META: Record<
  UserRole,
  { label: string; shortDesc: string; badgeClass: string; colorHex: string; rank: number }
> = {
  admin: {
    label: 'Admin',
    shortDesc: 'Vollzugriff: Benutzer anlegen, bearbeiten, loeschen, sperren, Quotas, Rollen & Backups',
    badgeClass: 'bg-indigo-600 text-white border border-indigo-500/70',
    colorHex: '#4F46E5',
    rank: 0,
  },
  manager: {
    label: 'Manager',
    shortDesc: 'Admin-Panel Zugriff: Benutzer sperren/entsperren, Event- & Pony-Planer, Finanzen & Logs',
    badgeClass: 'bg-amber-600 text-white border border-amber-500/70',
    colorHex: '#D97706',
    rank: 1,
  },
  verwaltung: {
    label: 'Verwaltung',
    shortDesc: 'Admin-Panel Zugriff: Benutzer sperren/entsperren, Event- & Pony-Planer, Finanzen & Logs',
    badgeClass: 'bg-sky-600 text-white border border-sky-500/70',
    colorHex: '#0284C7',
    rank: 2,
  },
  user: {
    label: 'Benutzer',
    shortDesc: 'Standard-Benutzer ohne Zugriff auf das Admin-Panel',
    badgeClass: 'bg-neutral-600 text-white border border-neutral-500/70',
    colorHex: '#4B5563',
    rank: 3,
  },
};

export const ROLE_COLOR_PRESETS: Array<{ hex: string; name: string }> = [
  { hex: '#4F46E5', name: 'Indigo' },
  { hex: '#1473E6', name: 'Studio Blau' },
  { hex: '#0284C7', name: 'Himmelblau' },
  { hex: '#0D9488', name: 'Tuerkis' },
  { hex: '#16A34A', name: 'Smaragd' },
  { hex: '#65A30D', name: 'Wiesengruen' },
  { hex: '#D97706', name: 'Bernstein' },
  { hex: '#EA580C', name: 'Orange' },
  { hex: '#DC2626', name: 'Karmesin' },
  { hex: '#E11D48', name: 'Beere' },
  { hex: '#DB2777', name: 'Pink' },
  { hex: '#9333EA', name: 'Violett' },
  { hex: '#7C3AED', name: 'Amethyst' },
  { hex: '#4B5563', name: 'Schiefer' },
];

export const CUSTOM_ROLE_PRESETS: Array<Omit<CustomRoleDefinition, 'id' | 'order' | 'createdAt'>> = [
  {
    name: 'Event-Team',
    colorHex: '#DB2777',
    description: 'Plant und betreut Ponyfest, Turniere & Vereins-Events im Eventplaner.',
    showInChat: true,
    canManageShifts: true,
    canManagePonyPlan: false,
  },
  {
    name: 'Ponyführer',
    colorHex: '#9333EA',
    description: 'Erfahrene Helfer fuer Ponyfuehren und Betreuung bei Veranstaltungen.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
  },
  {
    name: 'Häuschen-Dienst',
    colorHex: '#16A34A',
    description: 'Bewirtung, Kasse und Organisation im Reiterstuebchen / Haeuschen.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
  },
  {
    name: 'Reitlehrer',
    colorHex: '#EA580C',
    description: 'Leitet Reitstunden und darf den Pony-Einteilungsplan mit verwalten.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: true,
  },
  {
    name: 'Vorstand',
    colorHex: '#DC2626',
    description: 'Vereinsvorstand mit Sichtbarkeit im Chat und Event-Planungsrechten.',
    showInChat: true,
    canManageShifts: true,
    canManagePonyPlan: true,
  },
  {
    name: 'Theken-Team',
    colorHex: '#0D9488',
    description: 'Helfer fuer Kaffee, Kuchen und Getraenkeausgabe bei Festen.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
  },
];

export function normalizeRoleHex(hex?: string | null, fallback = '#1473E6'): string {
  const cleaned = (hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[1];
    const g = cleaned[2];
    const b = cleaned[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

/**
 * Berechnet automatisch die kontrastreichste Schriftfarbe (#FFFFFF oder #111827)
 * anhand der WCAG-Luminanz — garantiert perfekte Lesbarkeit in Hell & Dunkel!
 */
export function getContrastTextColor(bgHex: string): '#FFFFFF' | '#111827' {
  const hex = normalizeRoleHex(bgHex, '#1473E6');
  const r8 = parseInt(hex.slice(1, 3), 16) / 255;
  const g8 = parseInt(hex.slice(3, 5), 16) / 255;
  const b8 = parseInt(hex.slice(5, 7), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance = 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
  return luminance > 0.42 ? '#111827' : '#FFFFFF';
}

export function getRoleBadgeStyle(bgHex?: string | null): {
  backgroundColor: string;
  color: '#FFFFFF' | '#111827';
  borderColor: string;
} {
  const hex = normalizeRoleHex(bgHex, '#1473E6');
  const textColor = getContrastTextColor(hex);
  return {
    backgroundColor: hex,
    color: textColor,
    borderColor: textColor === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(17,24,39,0.22)',
  };
}

export function getSystemRoleVisual(
  role: UserRole | string,
  settings?: RoleManagerSettings | null
): {
  label: string;
  colorHex: string;
  style: { backgroundColor: string; color: '#FFFFFF' | '#111827'; borderColor: string };
} {
  const r = (ALL_ROLES.includes(role as UserRole) ? role : 'user') as UserRole;
  const custom = settings?.systemRoles?.[r];
  const fallback = DEFAULT_SYSTEM_ROLE_STYLES[r];
  const label = (custom?.label || '').trim() || fallback.label;
  const colorHex = normalizeRoleHex(custom?.colorHex, fallback.colorHex);
  return {
    label,
    colorHex,
    style: getRoleBadgeStyle(colorHex),
  };
}

export function getRoleLabel(role: string, settings?: RoleManagerSettings | null): string {
  const r = role as UserRole;
  if (settings?.systemRoles?.[r]?.label) {
    return settings.systemRoles[r].label;
  }
  return ROLE_META[r]?.label || 'Benutzer';
}

export function getRoleRank(role: string): number {
  return ROLE_META[role as UserRole]?.rank ?? 99;
}

export function canAccessAdminPanel(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

export function canFullManageUsers(role: UserRole | string): boolean {
  return role === 'admin';
}

export function canToggleUserLock(
  actorRole: UserRole,
  actorId: string,
  targetRole: UserRole,
  targetId: string
): boolean {
  if (actorId === targetId) return false;
  if (actorRole === 'admin') return true;
  if (actorRole === 'manager') return targetRole === 'user' || targetRole === 'verwaltung';
  if (actorRole === 'verwaltung') return targetRole === 'user';
  return false;
}

export function canWriteGlobalFolder(
  role: UserRole | string,
  permissions?: Partial<UserPermissions> | null
): boolean {
  if (role === 'admin' || role === 'manager' || role === 'verwaltung') return true;
  return Boolean(permissions?.canEditGlobalFolder);
}

export function canManageShifts(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

export function canManageFinance(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

export function canManagePonyPlan(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

export function canViewPonyHistory(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager';
}
