import {
  AdminSectionId,
  CustomRoleDefinition,
  ModuleId,
  RoleCapabilities,
  RoleManagerSettings,
  SystemRolePolicy,
  SystemRoleStyleConfig,
  UserPermissions,
  UserRecord,
  UserRole,
} from '@/types';

export const ALL_ROLES: UserRole[] = [
  'admin',
  'vorstand',
  'vorstand2',
  'manager',
  'verwaltung',
  'user',
];

/** Diese Technik-Bereiche bleiben IMMER exklusiv dem Entwickler-Admin (role === 'admin') vorbehalten. */
export const DEVELOPER_ONLY_ADMIN_TABS: AdminSectionId[] = [
  'roles',
  'workspace',
  'backups',
  'updates',
  'lan',
  'gifs',
  'ocr',
];

/** Diese Admin-Tabs/Sektionen lassen sich pro Hauptrolle in der Matrix gezielt ein- oder ausblenden. */
export const CONFIGURABLE_ADMIN_TABS: Array<{
  id: AdminSectionId;
  label: string;
  desc: string;
}> = [
  { id: 'users', label: 'Benutzerkonten', desc: 'Tab mit Benutzerliste & Kontenverwaltung' },
  { id: 'logs', label: 'Online- & Aktivitäts-Log', desc: 'Wer ist online & Systemprotokoll' },
  { id: 'global_folder', label: 'Globaler Ordner (Steuerkarte)', desc: 'Steuerkarte zum Freischalten & Umbenennen' },
  { id: 'plugins', label: 'Plugins', desc: 'Erweiterungen & Plugins im Admin-Bereich' },
];

export const CONFIGURABLE_HIDEABLE_MODULES: Array<{ id: ModuleId; label: string }> = [
  { id: 'pony', label: 'Einsatz- / Pony-Plan' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'shifts', label: 'Eventplaner / Schichten' },
  { id: 'horse-skills', label: 'Skill Board' },
  { id: 'calendar', label: 'Kalender' },
  { id: 'chat', label: 'Team-Chat' },
  { id: 'files', label: 'Dateien' },
  { id: 'tasks', label: 'Aufgaben' },
  { id: 'mail', label: 'Cloud-Mail' },
  { id: 'finance', label: 'Finanzen' },
  { id: 'team', label: 'Benutzer-Verzeichnis' },
  { id: 'manual', label: 'Anleitung' },
  { id: 'admin', label: 'Admin-Bereich (komplett)' },
];

export const DEFAULT_SYSTEM_ROLE_STYLES: Record<UserRole, SystemRoleStyleConfig> = {
  admin: { label: 'Entwickler / Admin', colorHex: '#4F46E5' },
  vorstand: { label: '1. Vorstand', colorHex: '#DC2626' },
  vorstand2: { label: '2. Vorstand', colorHex: '#EA580C' },
  manager: { label: 'Manager', colorHex: '#D97706' },
  verwaltung: { label: 'Verwaltung', colorHex: '#0284C7' },
  user: { label: 'Benutzer', colorHex: '#4B5563' },
};

export const ROLE_META: Record<
  UserRole,
  { label: string; shortDesc: string; badgeClass: string; colorHex: string; rank: number }
> = {
  admin: {
    label: 'Entwickler / Admin',
    shortDesc:
      'Vollzugriff (Entwickler): System-Updates, Backups, Rollen-Matrix, Menü/Design, APIs & alle Konten',
    badgeClass: 'bg-indigo-600 text-white border border-indigo-500/70',
    colorHex: '#4F46E5',
    rank: 0,
  },
  vorstand: {
    label: '1. Vorstand',
    shortDesc:
      'Vereinsführung: Benutzerverwaltung (ohne Entwickler), Finanzen, Urlaubsfreigaben, Planung & Chat-Moderation',
    badgeClass: 'bg-red-600 text-white border border-red-500/70',
    colorHex: '#DC2626',
    rank: 1,
  },
  vorstand2: {
    label: '2. Vorstand',
    shortDesc:
      'Stellvertretende Leitung: Unabhängig einstellbare Vereins-, Planungs-, Finanz- & Moderationsrechte',
    badgeClass: 'bg-orange-600 text-white border border-orange-500/70',
    colorHex: '#EA580C',
    rank: 2,
  },
  manager: {
    label: 'Manager',
    shortDesc:
      'Bereichs-/Stallleitung: Einsatz- & Eventplanung, eingeschränkter Admin-Zugriff nach Rollen-Matrix',
    badgeClass: 'bg-amber-600 text-white border border-amber-500/70',
    colorHex: '#D97706',
    rank: 3,
  },
  verwaltung: {
    label: 'Verwaltung',
    shortDesc:
      'Büro & Organisation: Finanzen, Dateien & gezielt freigegebene Verwaltungsfunktionen',
    badgeClass: 'bg-sky-600 text-white border border-sky-500/70',
    colorHex: '#0284C7',
    rank: 4,
  },
  user: {
    label: 'Benutzer',
    shortDesc:
      'Standard-Benutzer: Alltags-Module & private Chat-Gruppen (keine globalen Kanäle, kein Admin-Panel)',
    badgeClass: 'bg-neutral-600 text-white border border-neutral-500/70',
    colorHex: '#4B5563',
    rank: 5,
  },
};

export const FULL_CAPABILITIES: RoleCapabilities = {
  canCreatePrivateGroups: true,
  canManageGlobalChannels: true,
  canDeleteGlobalChannels: true,
  canClearChannels: true,
  canModerateChat: true,
  canManagePonyPlan: true,
  canViewPonyHistory: true,
  canApproveAbsences: true,
  canManageShifts: true,
  canManageSkillBoard: true,
  canManageCalendar: true,
  canManageTasks: true,
  canWriteGlobalFolder: true,
  canManageFinance: true,
  canUseFinanceVault: true,
  canViewUsers: true,
  canCreateUsers: true,
  canEditUsers: true,
  canLockUsers: true,
  canDeleteUsers: true,
  canViewLogs: true,
  canManageGlobalFolderSettings: true,
  canManagePlugins: true,
};

export const EMPTY_CAPABILITIES: RoleCapabilities = {
  canCreatePrivateGroups: false,
  canManageGlobalChannels: false,
  canDeleteGlobalChannels: false,
  canClearChannels: false,
  canModerateChat: false,
  canManagePonyPlan: false,
  canViewPonyHistory: false,
  canApproveAbsences: false,
  canManageShifts: false,
  canManageSkillBoard: false,
  canManageCalendar: false,
  canManageTasks: false,
  canWriteGlobalFolder: false,
  canManageFinance: false,
  canUseFinanceVault: false,
  canViewUsers: false,
  canCreateUsers: false,
  canEditUsers: false,
  canLockUsers: false,
  canDeleteUsers: false,
  canViewLogs: false,
  canManageGlobalFolderSettings: false,
  canManagePlugins: false,
};

export const DEFAULT_SYSTEM_ROLE_POLICIES: Record<UserRole, SystemRolePolicy> = {
  admin: {
    capabilities: { ...FULL_CAPABILITIES },
    hiddenModules: [],
    hiddenAdminTabs: [],
    lockTheme: false,
  },
  vorstand: {
    capabilities: {
      canCreatePrivateGroups: true,
      canManageGlobalChannels: true,
      canDeleteGlobalChannels: true,
      canClearChannels: true,
      canModerateChat: true,
      canManagePonyPlan: true,
      canViewPonyHistory: true,
      canApproveAbsences: true,
      canManageShifts: true,
      canManageSkillBoard: true,
      canManageCalendar: true,
      canManageTasks: true,
      canWriteGlobalFolder: true,
      canManageFinance: true,
      canUseFinanceVault: true,
      canViewUsers: true,
      canCreateUsers: true,
      canEditUsers: true,
      canLockUsers: true,
      canDeleteUsers: false,
      canViewLogs: true,
      canManageGlobalFolderSettings: true,
      canManagePlugins: false,
    },
    hiddenModules: [],
    hiddenAdminTabs: [...DEVELOPER_ONLY_ADMIN_TABS, 'plugins'],
    lockTheme: true,
  },
  vorstand2: {
    capabilities: {
      canCreatePrivateGroups: true,
      canManageGlobalChannels: true,
      canDeleteGlobalChannels: false,
      canClearChannels: false,
      canModerateChat: true,
      canManagePonyPlan: true,
      canViewPonyHistory: true,
      canApproveAbsences: true,
      canManageShifts: true,
      canManageSkillBoard: false,
      canManageCalendar: true,
      canManageTasks: true,
      canWriteGlobalFolder: true,
      canManageFinance: true,
      canUseFinanceVault: false,
      canViewUsers: true,
      canCreateUsers: false,
      canEditUsers: false,
      canLockUsers: true,
      canDeleteUsers: false,
      canViewLogs: true,
      canManageGlobalFolderSettings: false,
      canManagePlugins: false,
    },
    hiddenModules: [],
    hiddenAdminTabs: [...DEVELOPER_ONLY_ADMIN_TABS, 'global_folder', 'plugins'],
    lockTheme: true,
  },
  manager: {
    capabilities: {
      canCreatePrivateGroups: true,
      canManageGlobalChannels: true,
      canDeleteGlobalChannels: false,
      canClearChannels: false,
      canModerateChat: false,
      canManagePonyPlan: true,
      canViewPonyHistory: true,
      canApproveAbsences: false,
      canManageShifts: true,
      canManageSkillBoard: false,
      canManageCalendar: true,
      canManageTasks: true,
      canWriteGlobalFolder: true,
      canManageFinance: true,
      canUseFinanceVault: false,
      canViewUsers: true,
      canCreateUsers: false,
      canEditUsers: false,
      canLockUsers: true,
      canDeleteUsers: false,
      canViewLogs: true,
      canManageGlobalFolderSettings: false,
      canManagePlugins: false,
    },
    hiddenModules: [],
    hiddenAdminTabs: [...DEVELOPER_ONLY_ADMIN_TABS, 'global_folder', 'plugins'],
    lockTheme: true,
  },
  verwaltung: {
    capabilities: {
      canCreatePrivateGroups: true,
      canManageGlobalChannels: false,
      canDeleteGlobalChannels: false,
      canClearChannels: false,
      canModerateChat: false,
      canManagePonyPlan: true,
      canViewPonyHistory: false,
      canApproveAbsences: false,
      canManageShifts: true,
      canManageSkillBoard: false,
      canManageCalendar: true,
      canManageTasks: false,
      canWriteGlobalFolder: true,
      canManageFinance: true,
      canUseFinanceVault: false,
      canViewUsers: true,
      canCreateUsers: false,
      canEditUsers: false,
      canLockUsers: true,
      canDeleteUsers: false,
      canViewLogs: true,
      canManageGlobalFolderSettings: false,
      canManagePlugins: false,
    },
    hiddenModules: [],
    hiddenAdminTabs: [...DEVELOPER_ONLY_ADMIN_TABS, 'global_folder', 'plugins'],
    lockTheme: true,
  },
  user: {
    capabilities: {
      ...EMPTY_CAPABILITIES,
      canCreatePrivateGroups: true,
    },
    hiddenModules: ['finance', 'admin'],
    hiddenAdminTabs: [...DEVELOPER_ONLY_ADMIN_TABS, 'users', 'logs', 'global_folder', 'plugins'],
    lockTheme: true,
  },
};

export interface CapabilityGroupMeta {
  id: string;
  title: string;
  items: Array<{
    key: keyof RoleCapabilities;
    label: string;
    desc: string;
  }>;
}

export const ROLE_CAPABILITY_GROUPS: CapabilityGroupMeta[] = [
  {
    id: 'chat',
    title: 'Chat & Moderation',
    items: [
      {
        key: 'canCreatePrivateGroups',
        label: 'Private Gruppen erstellen',
        desc: 'Darf eigene private Gruppen-Chats („Deine Privaten Gruppen“) anlegen',
      },
      {
        key: 'canManageGlobalChannels',
        label: 'Globale Team-Kanäle & Kategorien verwalten',
        desc: 'Darf öffentliche Team-Kanäle & Discord-Kategorien anlegen und umbenennen',
      },
      {
        key: 'canDeleteGlobalChannels',
        label: 'Globale Team-Kanäle löschen',
        desc: 'Darf öffentliche Team-Kanäle dauerhaft entfernen (#Allgemein bleibt geschützt)',
      },
      {
        key: 'canClearChannels',
        label: 'Text-Kanäle säubern',
        desc: 'Darf den Chatverlauf öffentlicher Kanäle leeren',
      },
      {
        key: 'canModerateChat',
        label: 'Chat moderieren (Stumm / Verwarnen / Löschen)',
        desc: 'Darf Mitglieder stummschalten, verwarnen und fremde Nachrichten löschen (niemals Entwickler-Admins)',
      },
    ],
  },
  {
    id: 'planning',
    title: 'Planung & Vereinsbetrieb',
    items: [
      {
        key: 'canManagePonyPlan',
        label: 'Einsatz- / Pony-Plan verwalten',
        desc: 'Darf Einträge verschieben, zuweisen und Pferde/Einheiten pflegen',
      },
      {
        key: 'canViewPonyHistory',
        label: 'Pflege-Historie & Export ansehen',
        desc: 'Zugriff auf das Pflege-Protokoll und CSV-Exporte',
      },
      {
        key: 'canApproveAbsences',
        label: 'Urlaubs- & Frei-Anträge genehmigen',
        desc: 'Darf Urlaubs- und Abwesenheitsanträge freigeben oder ablehnen',
      },
      {
        key: 'canManageShifts',
        label: 'Eventplaner & Schichten verwalten',
        desc: 'Darf Events, Kategorien und Schichten anlegen, bearbeiten und löschen',
      },
      {
        key: 'canManageSkillBoard',
        label: 'Skill Board verwalten',
        desc: 'Darf Skill-Board-Bilder und XP-Regeln anpassen',
      },
      {
        key: 'canManageCalendar',
        label: 'Team-Kalender verwalten',
        desc: 'Darf fremde Kalender-Termine bearbeiten und löschen',
      },
      {
        key: 'canManageTasks',
        label: 'Aufgaben-Boards moderieren',
        desc: 'Darf fremde Boards und Karten bearbeiten oder entfernen',
      },
    ],
  },
  {
    id: 'files_finance',
    title: 'Dateien & Finanzen',
    items: [
      {
        key: 'canWriteGlobalFolder',
        label: 'Globaler Ordner: Hochladen & Bearbeiten',
        desc: 'Darf Dateien und Ordner im Globalen Team-Ordner erstellen und ändern',
      },
      {
        key: 'canManageFinance',
        label: 'Finanzen einsehen & verbuchen',
        desc: 'Zugriff auf Kassenbuch, Buchungen, Konten und Auswertungen',
      },
      {
        key: 'canUseFinanceVault',
        label: 'Admin-Tresor & Beleg-OCR-Scanner',
        desc: 'Darf Belege im Admin-Tresor ablegen, scannen und exportieren',
      },
    ],
  },
  {
    id: 'admin_actions',
    title: 'Admin-Bereich (Einzelfunktionen)',
    items: [
      {
        key: 'canViewUsers',
        label: 'Benutzerliste im Admin-Panel sehen',
        desc: 'Zeigt den Tab Benutzerkonten mit Status und Speicherbelegung',
      },
      {
        key: 'canCreateUsers',
        label: 'Neue Benutzer anlegen',
        desc: 'Darf neue Konten mit niedrigerem Rang anlegen (niemals Entwickler-Admins)',
      },
      {
        key: 'canEditUsers',
        label: 'Benutzer bearbeiten & Quotas ändern',
        desc: 'Darf bestehende Konten niedrigeren Rangs bearbeiten (niemals Entwickler-Admins)',
      },
      {
        key: 'canLockUsers',
        label: 'Benutzer sperren / entsperren',
        desc: 'Darf Konten niedrigeren Rangs sperren oder wieder freigeben',
      },
      {
        key: 'canDeleteUsers',
        label: 'Benutzer dauerhaft löschen',
        desc: 'Darf Konten niedrigeren Rangs entfernen (niemals Entwickler-Admins)',
      },
      {
        key: 'canViewLogs',
        label: 'Online- & Aktivitäts-Log einsehen',
        desc: 'Zeigt die Live-Online-Liste und das Aktivitätsprotokoll',
      },
      {
        key: 'canManageGlobalFolderSettings',
        label: 'Globaler Ordner: Ein-/Ausschalten & Umbenennen',
        desc: 'Zeigt die Globaler-Ordner-Steuerkarte im Admin-Bereich',
      },
      {
        key: 'canManagePlugins',
        label: 'Plugins-Tab nutzen',
        desc: 'Zugriff auf den Plugins-Tab im Admin-Bereich',
      },
    ],
  },
];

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
    name: 'Chat-Moderator',
    colorHex: '#7C3AED',
    description: 'Darf im Team-Chat stummschalten, verwarnen, Kanäle säubern und Nachrichten moderieren.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
    capabilities: {
      canModerateChat: true,
      canClearChannels: true,
      canManageGlobalChannels: true,
    },
  },
  {
    name: 'Kassenwart',
    colorHex: '#16A34A',
    description: 'Zugriff auf das Finanzmodul, Beleg-OCR-Scanner und den Admin-Tresor ohne Technik-Zugriff.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
    capabilities: {
      canManageFinance: true,
      canUseFinanceVault: true,
    },
  },
  {
    name: 'Event-Team',
    colorHex: '#DB2777',
    description: 'Plant und betreut Ponyfest, Turniere & Vereins-Events im Eventplaner & Kalender.',
    showInChat: true,
    canManageShifts: true,
    canManagePonyPlan: false,
    capabilities: {
      canManageShifts: true,
      canManageCalendar: true,
      canManageTasks: true,
    },
  },
  {
    name: 'Stallleitung',
    colorHex: '#D97706',
    description: 'Verwaltet Einsatzplan, Pflege-Historie, Skill Board und Urlaubsanträge.',
    showInChat: true,
    canManageShifts: true,
    canManagePonyPlan: true,
    capabilities: {
      canManagePonyPlan: true,
      canViewPonyHistory: true,
      canApproveAbsences: true,
      canManageSkillBoard: true,
      canManageShifts: true,
      canWriteGlobalFolder: true,
    },
  },
  {
    name: 'Reitlehrer',
    colorHex: '#EA580C',
    description: 'Leitet Reitstunden und darf den Pony-Einteilungsplan & Skill Board mit verwalten.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: true,
    capabilities: {
      canManagePonyPlan: true,
      canManageSkillBoard: true,
    },
  },
  {
    name: 'Ponyführer',
    colorHex: '#9333EA',
    description: 'Erfahrene Helfer fuer Ponyfuehren und Betreuung bei Veranstaltungen.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
    capabilities: {},
  },
  {
    name: 'Häuschen-Dienst',
    colorHex: '#0D9488',
    description: 'Bewirtung, Kasse und Organisation im Reiterstuebchen / Haeuschen.',
    showInChat: true,
    canManageShifts: false,
    canManagePonyPlan: false,
    capabilities: {},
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

export function normalizeCapabilities(
  partial?: Partial<RoleCapabilities> | null,
  fallback: RoleCapabilities = EMPTY_CAPABILITIES
): RoleCapabilities {
  const src = partial || {};
  return {
    canCreatePrivateGroups:
      typeof src.canCreatePrivateGroups === 'boolean'
        ? src.canCreatePrivateGroups
        : fallback.canCreatePrivateGroups,
    canManageGlobalChannels:
      typeof src.canManageGlobalChannels === 'boolean'
        ? src.canManageGlobalChannels
        : fallback.canManageGlobalChannels,
    canDeleteGlobalChannels:
      typeof src.canDeleteGlobalChannels === 'boolean'
        ? src.canDeleteGlobalChannels
        : fallback.canDeleteGlobalChannels,
    canClearChannels:
      typeof src.canClearChannels === 'boolean'
        ? src.canClearChannels
        : fallback.canClearChannels,
    canModerateChat:
      typeof src.canModerateChat === 'boolean' ? src.canModerateChat : fallback.canModerateChat,
    canManagePonyPlan:
      typeof src.canManagePonyPlan === 'boolean'
        ? src.canManagePonyPlan
        : fallback.canManagePonyPlan,
    canViewPonyHistory:
      typeof src.canViewPonyHistory === 'boolean'
        ? src.canViewPonyHistory
        : fallback.canViewPonyHistory,
    canApproveAbsences:
      typeof src.canApproveAbsences === 'boolean'
        ? src.canApproveAbsences
        : fallback.canApproveAbsences,
    canManageShifts:
      typeof src.canManageShifts === 'boolean' ? src.canManageShifts : fallback.canManageShifts,
    canManageSkillBoard:
      typeof src.canManageSkillBoard === 'boolean'
        ? src.canManageSkillBoard
        : fallback.canManageSkillBoard,
    canManageCalendar:
      typeof src.canManageCalendar === 'boolean'
        ? src.canManageCalendar
        : fallback.canManageCalendar,
    canManageTasks:
      typeof src.canManageTasks === 'boolean' ? src.canManageTasks : fallback.canManageTasks,
    canWriteGlobalFolder:
      typeof src.canWriteGlobalFolder === 'boolean'
        ? src.canWriteGlobalFolder
        : fallback.canWriteGlobalFolder,
    canManageFinance:
      typeof src.canManageFinance === 'boolean'
        ? src.canManageFinance
        : fallback.canManageFinance,
    canUseFinanceVault:
      typeof src.canUseFinanceVault === 'boolean'
        ? src.canUseFinanceVault
        : fallback.canUseFinanceVault,
    canViewUsers:
      typeof src.canViewUsers === 'boolean' ? src.canViewUsers : fallback.canViewUsers,
    canCreateUsers:
      typeof src.canCreateUsers === 'boolean' ? src.canCreateUsers : fallback.canCreateUsers,
    canEditUsers:
      typeof src.canEditUsers === 'boolean' ? src.canEditUsers : fallback.canEditUsers,
    canLockUsers:
      typeof src.canLockUsers === 'boolean' ? src.canLockUsers : fallback.canLockUsers,
    canDeleteUsers:
      typeof src.canDeleteUsers === 'boolean' ? src.canDeleteUsers : fallback.canDeleteUsers,
    canViewLogs:
      typeof src.canViewLogs === 'boolean' ? src.canViewLogs : fallback.canViewLogs,
    canManageGlobalFolderSettings:
      typeof src.canManageGlobalFolderSettings === 'boolean'
        ? src.canManageGlobalFolderSettings
        : fallback.canManageGlobalFolderSettings,
    canManagePlugins:
      typeof src.canManagePlugins === 'boolean'
        ? src.canManagePlugins
        : fallback.canManagePlugins,
  };
}

export function getNormalizedPolicyForRole(
  role: UserRole,
  settings?: RoleManagerSettings | null
): SystemRolePolicy {
  const def = DEFAULT_SYSTEM_ROLE_POLICIES[role] || DEFAULT_SYSTEM_ROLE_POLICIES.user;
  if (role === 'admin') {
    return {
      capabilities: { ...FULL_CAPABILITIES },
      hiddenModules: [],
      hiddenAdminTabs: [],
      lockTheme: false,
    };
  }
  const saved = settings?.rolePolicies?.[role];
  if (!saved) {
    return {
      capabilities: { ...def.capabilities },
      hiddenModules: [...def.hiddenModules],
      hiddenAdminTabs: Array.from(new Set([...DEVELOPER_ONLY_ADMIN_TABS, ...def.hiddenAdminTabs])),
      lockTheme: def.lockTheme,
    };
  }
  return {
    capabilities: normalizeCapabilities(saved.capabilities, def.capabilities),
    hiddenModules: Array.isArray(saved.hiddenModules)
      ? saved.hiddenModules.filter((m) => m !== 'profile')
      : [...def.hiddenModules],
    hiddenAdminTabs: Array.from(
      new Set([
        ...DEVELOPER_ONLY_ADMIN_TABS,
        ...(Array.isArray(saved.hiddenAdminTabs) ? saved.hiddenAdminTabs : def.hiddenAdminTabs),
      ])
    ),
    lockTheme: typeof saved.lockTheme === 'boolean' ? saved.lockTheme : def.lockTheme,
  };
}

export interface EffectiveUserPermissions {
  isDeveloperAdmin: boolean;
  capabilities: RoleCapabilities;
  hiddenModules: ModuleId[];
  hiddenAdminTabs: AdminSectionId[];
  allowedAdminTabs: AdminSectionId[];
  canAccessAdminPanel: boolean;
  lockTheme: boolean;
  canEditTheme: boolean;
  isModuleAllowed: (moduleId: ModuleId) => boolean;
  canTargetUser: (targetRole: UserRole, targetId: string) => boolean;
  canAssignRole: (targetRole: UserRole) => boolean;
}

export function resolveEffectivePermissions(
  user: Pick<UserRecord, '_id' | 'role' | 'customRoleIds' | 'permissions'>,
  settings?: RoleManagerSettings | null
): EffectiveUserPermissions {
  const safeRole: UserRole = ALL_ROLES.includes(user.role) ? user.role : 'user';

  if (safeRole === 'admin') {
    const allTabs: AdminSectionId[] = [
      'users',
      'roles',
      'workspace',
      'logs',
      'global_folder',
      'backups',
      'updates',
      'lan',
      'gifs',
      'ocr',
      'plugins',
    ];
    return {
      isDeveloperAdmin: true,
      capabilities: { ...FULL_CAPABILITIES },
      hiddenModules: [],
      hiddenAdminTabs: [],
      allowedAdminTabs: allTabs,
      canAccessAdminPanel: true,
      lockTheme: false,
      canEditTheme: true,
      isModuleAllowed: () => true,
      canTargetUser: (_targetRole, targetId) => targetId !== user._id,
      canAssignRole: () => true,
    };
  }

  const basePolicy = getNormalizedPolicyForRole(safeRole, settings);
  const caps: RoleCapabilities = { ...basePolicy.capabilities };

  // Zusatzrollen greifen additiv (wie in Discord!)
  const customIds = new Set(user.customRoleIds || []);
  const customRoles = (settings?.customRoles || []).filter((cr) => customIds.has(cr.id));
  for (const cr of customRoles) {
    if (cr.canManageShifts) caps.canManageShifts = true;
    if (cr.canManagePonyPlan) caps.canManagePonyPlan = true;
    if (cr.capabilities) {
      for (const key of Object.keys(caps) as Array<keyof RoleCapabilities>) {
        if (cr.capabilities[key] === true) {
          caps[key] = true;
        }
      }
    }
  }

  // Individuelle Benutzer-Sonderrechte additiv beruecksichtigen
  if (user.permissions?.canEditGlobalFolder) caps.canWriteGlobalFolder = true;
  if (user.permissions?.canManagePlugins) caps.canManagePlugins = true;

  const hiddenAdminSet = new Set<AdminSectionId>([
    ...DEVELOPER_ONLY_ADMIN_TABS,
    ...basePolicy.hiddenAdminTabs,
  ]);

  const allowedAdminTabs: AdminSectionId[] = [];
  const hasAnyUserTabAction =
    caps.canViewUsers ||
    caps.canCreateUsers ||
    caps.canEditUsers ||
    caps.canLockUsers ||
    caps.canDeleteUsers;

  if (!hiddenAdminSet.has('users') && hasAnyUserTabAction) {
    allowedAdminTabs.push('users');
  }
  if (!hiddenAdminSet.has('logs') && caps.canViewLogs) {
    allowedAdminTabs.push('logs');
  }
  if (!hiddenAdminSet.has('global_folder') && caps.canManageGlobalFolderSettings) {
    allowedAdminTabs.push('global_folder');
  }
  if (!hiddenAdminSet.has('plugins') && caps.canManagePlugins) {
    allowedAdminTabs.push('plugins');
  }

  const hiddenModuleSet = new Set<ModuleId>(basePolicy.hiddenModules);
  if (caps.canManageFinance && customRoles.some((cr) => cr.capabilities?.canManageFinance)) {
    hiddenModuleSet.delete('finance');
  }
  if (allowedAdminTabs.length > 0 && customRoles.some((cr) => cr.capabilities?.canViewUsers || cr.capabilities?.canViewLogs || cr.capabilities?.canLockUsers)) {
    hiddenModuleSet.delete('admin');
  }

  const canAccessAdminPanel =
    !hiddenModuleSet.has('admin') && allowedAdminTabs.length > 0;

  if (!canAccessAdminPanel) {
    hiddenModuleSet.add('admin');
  }
  if (!caps.canManageFinance) {
    hiddenModuleSet.add('finance');
  }

  const actorRank = getRoleRank(safeRole);

  return {
    isDeveloperAdmin: false,
    capabilities: caps,
    hiddenModules: Array.from(hiddenModuleSet),
    hiddenAdminTabs: Array.from(hiddenAdminSet),
    allowedAdminTabs,
    canAccessAdminPanel,
    lockTheme: basePolicy.lockTheme,
    canEditTheme: !basePolicy.lockTheme,
    isModuleAllowed: (moduleId: ModuleId) => {
      if (moduleId === 'profile') return true;
      if (moduleId === 'admin') return canAccessAdminPanel;
      if (moduleId === 'finance') return caps.canManageFinance && !hiddenModuleSet.has('finance');
      return !hiddenModuleSet.has(moduleId);
    },
    canTargetUser: (targetRole: UserRole, targetId: string) => {
      if (targetId === user._id) return false;
      if (targetRole === 'admin') return false;
      return getRoleRank(targetRole) > actorRank;
    },
    canAssignRole: (targetRole: UserRole) => {
      if (targetRole === 'admin') return false;
      return getRoleRank(targetRole) > actorRank;
    },
  };
}

export function canAccessAdminPanel(role: UserRole | string): boolean {
  return (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager' ||
    role === 'verwaltung'
  );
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
  if (targetRole === 'admin') return false;
  return getRoleRank(targetRole) > getRoleRank(actorRole);
}

export function canWriteGlobalFolder(
  role: UserRole | string,
  permissions?: Partial<UserPermissions> | null
): boolean {
  if (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager' ||
    role === 'verwaltung'
  ) {
    return true;
  }
  return Boolean(permissions?.canEditGlobalFolder);
}

export function canManageShifts(role: UserRole | string): boolean {
  return (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager' ||
    role === 'verwaltung'
  );
}

export function canManageFinance(role: UserRole | string): boolean {
  return (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager' ||
    role === 'verwaltung'
  );
}

export function canManagePonyPlan(role: UserRole | string): boolean {
  return (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager' ||
    role === 'verwaltung'
  );
}

export function canViewPonyHistory(role: UserRole | string): boolean {
  return (
    role === 'admin' ||
    role === 'vorstand' ||
    role === 'vorstand2' ||
    role === 'manager'
  );
}
