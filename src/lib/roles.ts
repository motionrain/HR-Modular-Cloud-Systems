import { UserPermissions, UserRole } from '@/types';

export const ALL_ROLES: UserRole[] = ['admin', 'manager', 'verwaltung', 'user'];

export const ROLE_META: Record<
  UserRole,
  { label: string; shortDesc: string; badgeClass: string; rank: number }
> = {
  admin: {
    label: 'Admin',
    shortDesc: 'Vollzugriff: Benutzer anlegen, bearbeiten, loeschen, sperren, Quotas & Logs',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
    rank: 0,
  },
  manager: {
    label: 'Manager',
    shortDesc: 'Admin-Panel Zugriff: Benutzer sperren/entsperren & Aktivitaets-/Online-Log einsehen',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
    rank: 1,
  },
  verwaltung: {
    label: 'Verwaltung',
    shortDesc: 'Admin-Panel Zugriff: Benutzer sperren/entsperren & Aktivitaets-/Online-Log einsehen',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
    rank: 2,
  },
  user: {
    label: 'Benutzer',
    shortDesc: 'Standard-Benutzer ohne Zugriff auf das Admin-Panel',
    badgeClass: 'bg-[#DFDFDF] text-[#3A3A3A] dark:bg-[#3A3A3A] dark:text-[#D5D5D5]',
    rank: 3,
  },
};

export function getRoleLabel(role: string): string {
  return ROLE_META[role as UserRole]?.label || 'Benutzer';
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

/**
 * Prueft ob ein Benutzer ein Zielkonto sperren/entsperren darf:
 * - Niemals sich selbst
 * - Admin darf jeden sperren/entsperren (Schutz letzter Admin im Backend)
 * - Manager & Verwaltung duerfen niemals Admins sperren; Manager darf Verwaltung & Benutzer,
 *   Verwaltung darf Benutzer sperren/entsperren.
 */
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

/**
 * Schreib-, Upload- & Erstellrechte im Globalen Ordner:
 * - Admin, Manager und Verwaltung duerfen immer hochladen, erstellen & bearbeiten.
 * - Normale Benutzer duerfen standardmaessig nur einsehen/herunterladen,
 *   ausser ein Admin hat die Einzelberechtigung `canEditGlobalFolder` freigeschaltet.
 */
export function canWriteGlobalFolder(
  role: UserRole | string,
  permissions?: Partial<UserPermissions> | null
): boolean {
  if (role === 'admin' || role === 'manager' || role === 'verwaltung') return true;
  return Boolean(permissions?.canEditGlobalFolder);
}

/**
 * Schichtplaner-Verwaltung (Schichten & Wiederholungen anlegen, bearbeiten, loeschen):
 * Admin, Manager und Verwaltung. Normale Benutzer koennen den Schichtplan einsehen.
 */
export function canManageShifts(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

/**
 * Vereins-Finanzplaner & Buchhaltung:
 * Strikt nur fuer Admin, Manager und Verwaltung — nicht fuer normale Benutzer.
 */
export function canManageFinance(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

/**
 * Pony- & Pferde-Einteilungsplan Verwaltung (Pferde umbenennen/anlegen, alle Benutzer
 * per Drag & Drop verschieben, fremde Eintraege hinzufuegen/entfernen):
 * Admin, Manager und Verwaltung. Normale Benutzer planen sich selbst ein & melden Abwesenheit.
 */
export function canManagePonyPlan(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager' || role === 'verwaltung';
}

/**
 * Pony- & Pferde-Pflege-Historie / Log-Uebersicht & Export:
 * Strikt nur fuer Administrator und Manager sichtbar (nicht fuer Verwaltung oder Benutzer).
 */
export function canViewPonyHistory(role: UserRole | string): boolean {
  return role === 'admin' || role === 'manager';
}
