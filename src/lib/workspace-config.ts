import {
  ModuleId,
  WorkspaceCustomizationConfig,
  WorkspaceMenuItemConfig,
  WorkspaceTextOverrides,
} from '@/types';

export const WORKSPACE_CONFIG_CHANGED_EVENT = 'hr-workspace-config-changed';

/** Module, die niemals ausgeblendet werden koennen (damit Admins sich nicht aussperren) */
export const PROTECTED_MENU_MODULES: ModuleId[] = ['admin', 'profile'];

export const DEFAULT_WORKSPACE_MENU_ITEMS: WorkspaceMenuItemConfig[] = [
  { id: 'pony', label: 'Start (Pony-Plan)', shortLabel: 'Ponys', mobileTitle: 'Pony-Plan', visible: true, order: 0, pinToMobileBar: true },
  { id: 'shifts', label: 'Eventplaner', shortLabel: 'Events', mobileTitle: 'Eventplaner', visible: true, order: 1, pinToMobileBar: true },
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', mobileTitle: 'Dashboard', visible: true, order: 2, pinToMobileBar: false },
  { id: 'calendar', label: 'Kalender', shortLabel: 'Termine', mobileTitle: 'Termine', visible: true, order: 3, pinToMobileBar: true },
  { id: 'chat', label: 'Chat', shortLabel: 'Chat', mobileTitle: 'Team-Chat', visible: true, order: 4, pinToMobileBar: true },
  { id: 'files', label: 'Dateien', shortLabel: 'Dateien', mobileTitle: 'Dateien', visible: true, order: 5, pinToMobileBar: false },
  { id: 'tasks', label: 'Aufgaben', shortLabel: 'Aufgaben', mobileTitle: 'Aufgaben', visible: true, order: 6, pinToMobileBar: false },
  { id: 'mail', label: 'Mail', shortLabel: 'Mail', mobileTitle: 'Cloud-Mail', visible: true, order: 7, pinToMobileBar: false },
  { id: 'finance', label: 'Finanzen', shortLabel: 'Finanzen', mobileTitle: 'Finanzen', visible: true, order: 8, pinToMobileBar: false },
  { id: 'team', label: 'Benutzer', shortLabel: 'Team', mobileTitle: 'Mitglieder', visible: true, order: 9, pinToMobileBar: false },
  { id: 'manual', label: 'Anleitung', shortLabel: 'Hilfe', mobileTitle: 'Anleitung', visible: true, order: 10, pinToMobileBar: false },
  { id: 'admin', label: 'Admin', shortLabel: 'Admin', mobileTitle: 'Admin', visible: true, order: 11, pinToMobileBar: false },
  { id: 'profile', label: 'Mein Profil', shortLabel: 'Profil', mobileTitle: 'Profil', visible: true, order: 12, pinToMobileBar: false },
  { id: 'horse-skills', label: 'Horse Skill Board', shortLabel: 'Skill Board', mobileTitle: 'Horse Skill Board', visible: true, order: 13, pinToMobileBar: false },
];

export const DEFAULT_WORKSPACE_TEXTS: WorkspaceTextOverrides = {
  appName: 'HR Modular Cloud',
  appSubtitle: 'Studio Edition',
  loginTitle: 'HR Modular Cloud Systems',
  loginSubtitle: 'Studio Workspace • Dateien, Kalender, Aufgaben & Team-Chat',
  sidebarHeader: 'Arbeitsbereich',
  startPageSwitchHint: 'Startseite • Schnellwechsel zwischen Plan & Dashboard',
  planTitle: 'Pony- & Pferde-Einteilungsplan',
  planSubtitle: 'Tägliche Betreuung • Wiederholung • Pflege-Doku & Vertretung',
  planResourceColumnLabel: 'Pferd / Pony',
  planEntitySingular: 'Pferd / Pony',
  planEntityPlural: 'Pferde / Ponys',
  planManageBtn: 'Ponys verwalten',
  planAddBtn: 'Eintragen',
  planAddSelfBtn: 'Mich eintragen',
  planAbsentBtn: 'Abwesend melden',
  planDocBtn: 'Doku',
  planHistoryTab: 'Historie',
  skillboardTitle: 'Horse Skill Board',
  skillboardSubtitle: 'XP nach Aufgabenschwierigkeit • Trainingsverlauf • Stärken & Übungsbedarf',
  skillboardLiveBadge: 'Live aus Pony-Plan Doku',
  skillboardAnalyzeTab: 'Analyse',
  skillboardCompareTab: 'Vergleich',
  skillboardRulesTab: 'XP-Regeln',
  skillboardManageBtn: 'Pferde verwalten',
  dashboardGreetingHint: 'Zentrale Datenablage, Craft Office Suite, Schichtplaner, Team-Kalender, Mail & Aufgaben-Board.',
  eventsTitle: 'Eventplaner',
  filesTitle: 'Dateien',
  filesUploadBtn: 'Hochladen',
  chatTitle: 'Team-Chat',
  calendarTitle: 'Team-Kalender',
  tasksTitle: 'Aufgaben-Board',
  financeTitle: 'Vereins-Finanzen',
  teamTitle: 'Mitglieder',
};

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceCustomizationConfig = {
  presetId: 'ponyhof',
  defaultModule: 'pony',
  menuItems: DEFAULT_WORKSPACE_MENU_ITEMS.map((m) => ({ ...m })),
  texts: { ...DEFAULT_WORKSPACE_TEXTS },
  updatedAt: null,
  updatedBy: null,
};

export interface WorkspacePresetDefinition {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  config: Omit<WorkspaceCustomizationConfig, 'updatedAt' | 'updatedBy'>;
}

function buildMenuWithOverrides(
  overrides: Partial<Record<ModuleId, Partial<WorkspaceMenuItemConfig>>>
): WorkspaceMenuItemConfig[] {
  return DEFAULT_WORKSPACE_MENU_ITEMS.map((base) => ({
    ...base,
    ...(overrides[base.id] || {}),
  })).sort((a, b) => a.order - b.order);
}

export const WORKSPACE_PRESETS: WorkspacePresetDefinition[] = [
  {
    id: 'ponyhof',
    name: 'Ponyhof & Reitverein',
    emoji: '🐴',
    desc: 'Standard-Vorlage mit Pony-Plan, Pflege-Doku, Horse Skill Board, Events & Vereins-Finanzen.',
    config: {
      presetId: 'ponyhof',
      defaultModule: 'pony',
      menuItems: DEFAULT_WORKSPACE_MENU_ITEMS.map((m) => ({ ...m })),
      texts: { ...DEFAULT_WORKSPACE_TEXTS },
    },
  },
  {
    id: 'verein',
    name: 'Sport- & Freizeitverein',
    emoji: '🏆',
    desc: 'Ideal für Sport-, Musik- oder Freizeitvereine: Trainingsplan, Vereins-Events, Kasse & Leistungs-Board.',
    config: {
      presetId: 'verein',
      defaultModule: 'pony',
      menuItems: buildMenuWithOverrides({
        pony: { label: 'Trainingsplan', shortLabel: 'Plan', mobileTitle: 'Trainingsplan' },
        shifts: { label: 'Vereins-Events', shortLabel: 'Events', mobileTitle: 'Vereins-Events' },
        finance: { label: 'Vereinskasse', shortLabel: 'Kasse', mobileTitle: 'Vereinskasse' },
        team: { label: 'Mitglieder', shortLabel: 'Mitglieder', mobileTitle: 'Mitglieder' },
        'horse-skills': { label: 'Leistungs-Board', shortLabel: 'Skills', mobileTitle: 'Leistungs-Board' },
      }),
      texts: {
        ...DEFAULT_WORKSPACE_TEXTS,
        appName: 'Vereins-Cloud',
        appSubtitle: 'Vereinsverwaltung & Planung',
        loginTitle: 'Vereins-Cloud Portal',
        loginSubtitle: 'Trainingsplan • Vereins-Events • Team-Chat • Dokumente & Kasse',
        sidebarHeader: 'Vereinsbereich',
        startPageSwitchHint: 'Startseite • Schnellwechsel zwischen Trainingsplan & Dashboard',
        planTitle: 'Trainings- & Dienstplan',
        planSubtitle: 'Wochenplanung • Serien • Trainings-Doku & Vertretungen',
        planResourceColumnLabel: 'Gruppe / Anlage',
        planEntitySingular: 'Gruppe / Anlage',
        planEntityPlural: 'Gruppen / Anlagen',
        planManageBtn: 'Gruppen verwalten',
        planAddBtn: 'Eintragen',
        planAddSelfBtn: 'Mich eintragen',
        planAbsentBtn: 'Abmelden / Urlaub',
        planDocBtn: 'Bericht',
        planHistoryTab: 'Historie',
        skillboardTitle: 'Vereins-Skill-Board',
        skillboardSubtitle: 'Fortschritt, Trainingsverlauf & Schwerpunkte im Überblick',
        skillboardLiveBadge: 'Live aus Trainings-Berichten',
        skillboardManageBtn: 'Gruppen verwalten',
        eventsTitle: 'Vereins-Events',
        financeTitle: 'Vereinskasse & Finanzen',
      },
    },
  },
  {
    id: 'unternehmen',
    name: 'Unternehmen & Betrieb',
    emoji: '🏢',
    desc: 'Business-Vorlage für Handwerk, Agenturen & Betriebe: Einsatzplan, Aufträge, Dateien, Mail & Buchhaltung.',
    config: {
      presetId: 'unternehmen',
      defaultModule: 'dashboard',
      menuItems: buildMenuWithOverrides({
        dashboard: { order: 0, label: 'Dashboard', shortLabel: 'Start', mobileTitle: 'Dashboard', pinToMobileBar: true },
        pony: { order: 1, label: 'Einsatzplan', shortLabel: 'Einsatz', mobileTitle: 'Einsatzplan', pinToMobileBar: true },
        shifts: { order: 2, label: 'Projekte & Schichten', shortLabel: 'Schichten', mobileTitle: 'Schichten', pinToMobileBar: false },
        files: { order: 3, label: 'Dokumente', shortLabel: 'Dateien', mobileTitle: 'Dokumente', pinToMobileBar: true },
        chat: { order: 4, label: 'Team-Chat', shortLabel: 'Chat', mobileTitle: 'Team-Chat', pinToMobileBar: true },
        calendar: { order: 5, label: 'Termine', shortLabel: 'Termine', mobileTitle: 'Termine', pinToMobileBar: false },
        tasks: { order: 6, label: 'Aufgaben', shortLabel: 'Aufgaben', mobileTitle: 'Aufgaben' },
        mail: { order: 7, label: 'E-Mail', shortLabel: 'Mail', mobileTitle: 'E-Mail' },
        finance: { order: 8, label: 'Buchhaltung', shortLabel: 'Finanzen', mobileTitle: 'Buchhaltung' },
        team: { order: 9, label: 'Mitarbeiter', shortLabel: 'Team', mobileTitle: 'Mitarbeiter' },
        'horse-skills': { order: 13, label: 'Fortschritts-Board', shortLabel: 'Fortschritt', mobileTitle: 'Fortschritts-Board', visible: false },
      }),
      texts: {
        ...DEFAULT_WORKSPACE_TEXTS,
        appName: 'Firmen-Cloud',
        appSubtitle: 'Business Workspace',
        loginTitle: 'Firmen-Cloud Workspace',
        loginSubtitle: 'Einsatzplanung • Dokumente & Office • Team-Chat • Buchhaltung',
        sidebarHeader: 'Unternehmen',
        startPageSwitchHint: 'Schnellwechsel zwischen Einsatzplan & Dashboard',
        planTitle: 'Wochen- & Einsatzplan',
        planSubtitle: 'Ressourcenplanung • Schichten • Tagesberichte & Vertretungen',
        planResourceColumnLabel: 'Bereich / Objekt',
        planEntitySingular: 'Bereich / Objekt',
        planEntityPlural: 'Bereiche / Objekte',
        planManageBtn: 'Bereiche verwalten',
        planAddBtn: 'Einplanen',
        planAddSelfBtn: 'Eintragen',
        planAbsentBtn: 'Urlaub / Krank',
        planDocBtn: 'Protokoll',
        planHistoryTab: 'Archiv',
        skillboardTitle: 'Fortschritts-Board',
        skillboardSubtitle: 'Auswertung & Verlauf aller dokumentierten Einsätze',
        skillboardLiveBadge: 'Live aus Einsatz-Protokollen',
        skillboardManageBtn: 'Bereiche verwalten',
        eventsTitle: 'Projekte & Schichten',
        filesTitle: 'Dokumente & Ablage',
        financeTitle: 'Buchhaltung & Belege',
        teamTitle: 'Mitarbeiter',
      },
    },
  },
  {
    id: 'ehrenamt',
    name: 'Feuerwehr & Ehrenamt',
    emoji: '🚒',
    desc: 'Für Feuerwehr, DRK, THW & Hilfsorganisationen: Dienstplan, Fahrzeug-Checks, Ausbildungs-Board & Einsätze.',
    config: {
      presetId: 'ehrenamt',
      defaultModule: 'pony',
      menuItems: buildMenuWithOverrides({
        pony: { label: 'Dienstplan', shortLabel: 'Dienst', mobileTitle: 'Dienstplan' },
        shifts: { label: 'Einsätze & Dienste', shortLabel: 'Dienste', mobileTitle: 'Einsätze & Dienste' },
        'horse-skills': { label: 'Ausbildungs-Board', shortLabel: 'Ausbildung', mobileTitle: 'Ausbildungs-Board' },
        team: { label: 'Kameraden / Team', shortLabel: 'Team', mobileTitle: 'Mannschaft' },
        finance: { label: 'Kameradschaftskasse', shortLabel: 'Kasse', mobileTitle: 'Kasse' },
      }),
      texts: {
        ...DEFAULT_WORKSPACE_TEXTS,
        appName: 'Einsatz-Cloud',
        appSubtitle: 'Organisation & Dienstplan',
        loginTitle: 'Einsatz-Cloud Portal',
        loginSubtitle: 'Dienstplan • Einsatzkräfte • Dokumente • Ausbildung & Kommunikation',
        sidebarHeader: 'Organisation',
        startPageSwitchHint: 'Startseite • Schnellwechsel zwischen Dienstplan & Übersicht',
        planTitle: 'Wochen- & Dienstplan',
        planSubtitle: 'Fahrzeug- & Wachdienst • Wiederholungen • Übergabe-Doku & Vertretung',
        planResourceColumnLabel: 'Fahrzeug / Gruppe',
        planEntitySingular: 'Fahrzeug / Gruppe',
        planEntityPlural: 'Fahrzeuge / Gruppen',
        planManageBtn: 'Einheiten verwalten',
        planAddBtn: 'Einteilen',
        planAddSelfBtn: 'Mich eintragen',
        planAbsentBtn: 'Abwesend / Urlaub',
        planDocBtn: 'Check',
        planHistoryTab: 'Protokoll',
        skillboardTitle: 'Ausbildungs- & Übungs-Board',
        skillboardSubtitle: 'Übungsstand, Schwerpunkte & Verlauf je Einheit',
        skillboardLiveBadge: 'Live aus Dienst-Checks',
        skillboardManageBtn: 'Einheiten verwalten',
        eventsTitle: 'Einsätze & Sonderdienste',
        financeTitle: 'Kameradschaftskasse',
        teamTitle: 'Mannschaft',
      },
    },
  },
];

function cleanStr(raw: unknown, fallback: string, maxLen = 120): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function normalizeWorkspaceConfig(
  partial?: Partial<WorkspaceCustomizationConfig> | null
): WorkspaceCustomizationConfig {
  const defaultMap = new Map<ModuleId, WorkspaceMenuItemConfig>(
    DEFAULT_WORKSPACE_MENU_ITEMS.map((m) => [m.id, m])
  );

  const incomingById = new Map<ModuleId, Partial<WorkspaceMenuItemConfig>>();
  if (Array.isArray(partial?.menuItems)) {
    for (const item of partial.menuItems) {
      if (item && defaultMap.has(item.id)) {
        incomingById.set(item.id, item);
      }
    }
  }

  const mergedMenu: WorkspaceMenuItemConfig[] = DEFAULT_WORKSPACE_MENU_ITEMS.map((base, idx) => {
    const inc = incomingById.get(base.id);
    const isProtected = PROTECTED_MENU_MODULES.includes(base.id);
    return {
      id: base.id,
      label: cleanStr(inc?.label, base.label, 48),
      shortLabel: cleanStr(inc?.shortLabel, base.shortLabel, 24),
      mobileTitle: cleanStr(inc?.mobileTitle, base.mobileTitle, 36),
      visible: isProtected ? true : typeof inc?.visible === 'boolean' ? inc.visible : base.visible,
      order:
        typeof inc?.order === 'number' && Number.isFinite(inc.order)
          ? inc.order
          : base.order ?? idx,
      pinToMobileBar:
        typeof inc?.pinToMobileBar === 'boolean' ? inc.pinToMobileBar : base.pinToMobileBar,
    };
  });

  mergedMenu.sort((a, b) => a.order - b.order);
  mergedMenu.forEach((item, idx) => {
    item.order = idx;
  });

  // Maximal 4 Eintraege in der unteren Handy-Leiste (5. Slot ist immer "Mehr")
  let pinnedCount = 0;
  for (const item of mergedMenu) {
    if (item.pinToMobileBar) {
      if (!item.visible || pinnedCount >= 4) {
        item.pinToMobileBar = false;
      } else {
        pinnedCount += 1;
      }
    }
  }

  const rawTexts = (partial?.texts || {}) as Partial<WorkspaceTextOverrides>;
  const texts: WorkspaceTextOverrides = {
    appName: cleanStr(rawTexts.appName, DEFAULT_WORKSPACE_TEXTS.appName, 60),
    appSubtitle: cleanStr(rawTexts.appSubtitle, DEFAULT_WORKSPACE_TEXTS.appSubtitle, 80),
    loginTitle: cleanStr(rawTexts.loginTitle, DEFAULT_WORKSPACE_TEXTS.loginTitle, 80),
    loginSubtitle: cleanStr(rawTexts.loginSubtitle, DEFAULT_WORKSPACE_TEXTS.loginSubtitle, 140),
    sidebarHeader: cleanStr(rawTexts.sidebarHeader, DEFAULT_WORKSPACE_TEXTS.sidebarHeader, 40),
    startPageSwitchHint: cleanStr(rawTexts.startPageSwitchHint, DEFAULT_WORKSPACE_TEXTS.startPageSwitchHint, 120),
    planTitle: cleanStr(rawTexts.planTitle, DEFAULT_WORKSPACE_TEXTS.planTitle, 80),
    planSubtitle: cleanStr(rawTexts.planSubtitle, DEFAULT_WORKSPACE_TEXTS.planSubtitle, 140),
    planResourceColumnLabel: cleanStr(rawTexts.planResourceColumnLabel, DEFAULT_WORKSPACE_TEXTS.planResourceColumnLabel, 40),
    planEntitySingular: cleanStr(rawTexts.planEntitySingular, DEFAULT_WORKSPACE_TEXTS.planEntitySingular, 40),
    planEntityPlural: cleanStr(rawTexts.planEntityPlural, DEFAULT_WORKSPACE_TEXTS.planEntityPlural, 40),
    planManageBtn: cleanStr(rawTexts.planManageBtn, DEFAULT_WORKSPACE_TEXTS.planManageBtn, 40),
    planAddBtn: cleanStr(rawTexts.planAddBtn, DEFAULT_WORKSPACE_TEXTS.planAddBtn, 36),
    planAddSelfBtn: cleanStr(rawTexts.planAddSelfBtn, DEFAULT_WORKSPACE_TEXTS.planAddSelfBtn, 36),
    planAbsentBtn: cleanStr(rawTexts.planAbsentBtn, DEFAULT_WORKSPACE_TEXTS.planAbsentBtn, 36),
    planDocBtn: cleanStr(rawTexts.planDocBtn, DEFAULT_WORKSPACE_TEXTS.planDocBtn, 24),
    planHistoryTab: cleanStr(rawTexts.planHistoryTab, DEFAULT_WORKSPACE_TEXTS.planHistoryTab, 32),
    skillboardTitle: cleanStr(rawTexts.skillboardTitle, DEFAULT_WORKSPACE_TEXTS.skillboardTitle, 70),
    skillboardSubtitle: cleanStr(rawTexts.skillboardSubtitle, DEFAULT_WORKSPACE_TEXTS.skillboardSubtitle, 140),
    skillboardLiveBadge: cleanStr(rawTexts.skillboardLiveBadge, DEFAULT_WORKSPACE_TEXTS.skillboardLiveBadge, 60),
    skillboardAnalyzeTab: cleanStr(rawTexts.skillboardAnalyzeTab, DEFAULT_WORKSPACE_TEXTS.skillboardAnalyzeTab, 28),
    skillboardCompareTab: cleanStr(rawTexts.skillboardCompareTab, DEFAULT_WORKSPACE_TEXTS.skillboardCompareTab, 28),
    skillboardRulesTab: cleanStr(rawTexts.skillboardRulesTab, DEFAULT_WORKSPACE_TEXTS.skillboardRulesTab, 28),
    skillboardManageBtn: cleanStr(rawTexts.skillboardManageBtn, DEFAULT_WORKSPACE_TEXTS.skillboardManageBtn, 40),
    dashboardGreetingHint: cleanStr(rawTexts.dashboardGreetingHint, DEFAULT_WORKSPACE_TEXTS.dashboardGreetingHint, 120),
    eventsTitle: cleanStr(rawTexts.eventsTitle, DEFAULT_WORKSPACE_TEXTS.eventsTitle, 60),
    filesTitle: cleanStr(rawTexts.filesTitle, DEFAULT_WORKSPACE_TEXTS.filesTitle, 60),
    filesUploadBtn: cleanStr(rawTexts.filesUploadBtn, DEFAULT_WORKSPACE_TEXTS.filesUploadBtn, 32),
    chatTitle: cleanStr(rawTexts.chatTitle, DEFAULT_WORKSPACE_TEXTS.chatTitle, 60),
    calendarTitle: cleanStr(rawTexts.calendarTitle, DEFAULT_WORKSPACE_TEXTS.calendarTitle, 60),
    tasksTitle: cleanStr(rawTexts.tasksTitle, DEFAULT_WORKSPACE_TEXTS.tasksTitle, 60),
    financeTitle: cleanStr(rawTexts.financeTitle, DEFAULT_WORKSPACE_TEXTS.financeTitle, 60),
    teamTitle: cleanStr(rawTexts.teamTitle, DEFAULT_WORKSPACE_TEXTS.teamTitle, 60),
  };

  const validDefaultCandidate = partial?.defaultModule;
  const candidateItem = mergedMenu.find((m) => m.id === validDefaultCandidate && m.visible);
  const firstVisible = mergedMenu.find((m) => m.visible && m.id !== 'admin' && m.id !== 'profile');
  const defaultModule: ModuleId =
    candidateItem?.id || firstVisible?.id || DEFAULT_WORKSPACE_CONFIG.defaultModule;

  return {
    presetId: typeof partial?.presetId === 'string' ? partial.presetId : null,
    defaultModule,
    menuItems: mergedMenu,
    texts,
    updatedAt: partial?.updatedAt ?? null,
    updatedBy: partial?.updatedBy ?? null,
  };
}

export function getMenuConfigForModule(
  config: WorkspaceCustomizationConfig | null | undefined,
  id: ModuleId
): WorkspaceMenuItemConfig {
  const cfg = config || DEFAULT_WORKSPACE_CONFIG;
  return (
    cfg.menuItems.find((m) => m.id === id) ||
    DEFAULT_WORKSPACE_MENU_ITEMS.find((m) => m.id === id) || {
      id,
      label: id,
      shortLabel: id,
      mobileTitle: id,
      visible: true,
      order: 99,
      pinToMobileBar: false,
    }
  );
}
