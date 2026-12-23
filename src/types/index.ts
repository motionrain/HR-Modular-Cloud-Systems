export type UserRole = 'admin' | 'vorstand' | 'vorstand2' | 'manager' | 'verwaltung' | 'user';

export type UserStatusType = 'online' | 'away' | 'dnd' | 'invisible';

export type ModuleId =
  | 'dashboard'
  | 'pony'
  | 'files'
  | 'team'
  | 'calendar'
  | 'shifts'
  | 'finance'
  | 'tasks'
  | 'chat'
  | 'mail'
  | 'profile'
  | 'admin'
  | 'manual'
  | 'plugins'
  | 'horse-skills';

export interface UserPermissions {
  canUpload: boolean;
  canShareInternal: boolean;
  canSharePublic: boolean;
  canUseChat: boolean;
  canCreateChannels: boolean;
  canUseOffice: boolean;
  canManagePlugins: boolean;
  canEditGlobalFolder?: boolean;
  /** Individuelle VIP-/Unterstuetzer-Freischaltung fuer das Style Studio (Avatar-Effekte & Banner) */
  canUseAvatarEffects?: boolean;
}

export type UserFontSize = 'normal' | 'large' | 'xlarge';

export type AvatarEffectType =
  | 'none'
  | 'flames'
  | 'lightning'
  | 'matrix'
  | 'aurora'
  | 'cyber_radar'
  | 'royal_crown'
  | 'galaxy_orbit'
  | 'frost'
  | 'rune_ring'
  | 'neon_pulse'
  | 'black_hole'
  | 'plasma_vortex'
  | 'solar_eclipse'
  | 'nordic_compass'
  | 'sakura_petals'
  | 'cyber_hex'
  | 'unicorn_horn'
  | 'golden_horseshoe'
  | 'galloping_hooves'
  | 'pegasus_wings'
  | 'western_lasso'
  | 'tournament_rosette';

export type ProfileBannerEffectType =
  | 'none'
  | 'binary_rain'
  | 'fire_embers'
  | 'thunder_storm'
  | 'rune_magic'
  | 'starfield'
  | 'aurora_waves'
  | 'cyber_grid'
  | 'matrix_pulse'
  | 'hex_shield'
  | 'unicorn_magic'
  | 'golden_horseshoes'
  | 'horse_meadow';

export type StatusLightEffectType =
  | 'solid'
  | 'blink'
  | 'pulse'
  | 'ping'
  | 'strobe'
  | 'rainbow';

export type NameStyleEffectType = 'none' | 'glow' | 'gradient';

export type AvatarEffectIntensity = 'subtle' | 'normal' | 'intense';

export interface UserAvatarEffectConfig {
  effect: AvatarEffectType;
  color: string;
  secondaryColor?: string;
  statusEffect: StatusLightEffectType;
  nameEffect?: NameStyleEffectType;
  intensity?: AvatarEffectIntensity;
  /** Animierter Hintergrund in der Profil-Ansicht (Banner beim Klick auf den Admin) */
  bannerEffect?: ProfileBannerEffectType;
  /** Dezenten Effekt-Glow auch auf die gesamte Profilkarte ausdehnen */
  bannerApplyToCard?: boolean;
}

export interface AvatarEffectSupporterSettings {
  /** PayPal-Unterstuetzer-Box fuer Benutzer ohne Effekt-Freischaltung anzeigen */
  enabled: boolean;
  /** PayPal.me oder PayPal-Spendenlink (z. B. https://paypal.me/deinname) */
  paypalUrl: string;
  /** Empfohlener Spendenbetrag (z. B. "5 €") */
  suggestedAmount: string;
  /** Ueberschrift der Unterstuetzer-Box */
  headline: string;
  /** Kurze Beschreibung fuer interessierte Mitglieder */
  description: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
}
export type NotificationSoundPreset = 'chime' | 'pop' | 'melody' | 'bell' | 'stall' | 'mute';

export interface UserProfile {
  displayName: string;
  email: string;
  phone: string;
  bio: string;
  website: string;
  location: string;
  avatarUrl: string | null;
  status: UserStatusType;
  statusMessage: string;
  theme: 'light' | 'dark';
  language: 'de' | 'en';
  /** Persoenliche Schriftart ('system' | 'readable' | 'friendly' | 'comic' | 'classic' | 'mono' | 'cloud:<datei>') */
  fontFamily?: string;
  /** Persoenliche Schriftgroesse ('normal' | 'large' | 'xlarge') */
  fontSize?: UserFontSize;
  /** Benachrichtigungstoene aktiv (Standard: true) */
  notificationSoundEnabled?: boolean;
  /** Gewaehlter Benachrichtigungston */
  notificationSoundPreset?: NotificationSoundPreset;
  /** Lautstaerke 0.2 .. 1.0 (Standard: 0.65) */
  notificationSoundVolume?: number;
  /** Exklusive Admin-/VIP-Avatar-Effekte, Status-Leuchte & Namens-Schimmer */
  avatarEffect?: UserAvatarEffectConfig | null;
}

export interface UserRecord {
  _id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  /** Speicherlimit in Bytes. -1 bedeutet Unbegrenzt. */
  quotaBytes: number;
  usedBytes: number;
  permissions: UserPermissions;
  /** Expliziter Kinder-Modus (Buchungen erzeugen immer einen Geistereintrag zur Eltern-Bestaetigung) */
  isChild?: boolean;
  /** Zugewiesene Eltern-IDs (wenn gesetzt, erzeugen Buchungen des Kindes einen Geistereintrag zur Eltern-Bestaetigung) */
  parentUserIds?: string[];
  /** Frei vom Admin angelegte Zusatz-Rollen (z. B. Event-Team, Ponyfuehrer, Vorstand) */
  customRoleIds?: string[];
  /** Eigene gespeicherte Wetter-Standorte fuer das Dashboard-Wetterwidget */
  weatherLocations?: WeatherLocationRecord[];
  profile: UserProfile;
  /** Chat-Stummschaltung durch Admin */
  chatMuted?: boolean;
  chatMutedUntil?: string | null;
  chatMuteReason?: string | null;
  chatMutedBy?: string | null;
  chatMutedByName?: string | null;
  chatMutedAt?: string | null;
  /** Chat-Verwarnungen durch Admin */
  chatWarnings?: ChatWarningRecord[];
  lastSeenAt?: string | null;
  lastLoginAt?: string | null;
  isLoggedIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatWarningRecord {
  id: string;
  reason: string;
  issuedBy: string;
  issuedByName: string;
  createdAt: string;
  acknowledgedAt?: string | null;
}

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

export type NodeType = 'folder' | 'file';

export interface CloudNode {
  _id: string;
  name: string;
  type: NodeType;
  ownerId: string;
  ownerName?: string;
  parentId: string | null;
  ancestors: string[];
  mimeType: string;
  size: number;
  storageKey?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  isGlobal?: boolean;
  isAdminVault?: boolean;
  sharedRole?: 'view' | 'download' | 'edit';
}

export interface GlobalFolderSettings {
  _id: 'global_folder';
  enabled: boolean;
  folderName: string;
  description: string;
  updatedAt: string;
  updatedBy?: string;
}

export type ShareType = 'internal' | 'public';
export type SharePermission = 'view' | 'download' | 'edit';

export interface ShareRecord {
  _id: string;
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  ownerId: string;
  ownerUsername: string;
  type: ShareType;
  targetUserId?: string;
  targetUsername?: string;
  token?: string;
  passwordHash?: string | null;
  hasPassword?: boolean;
  permission: SharePermission;
  expiresAt?: string | null;
  createdAt: string;
}

export interface ChatCategory {
  id: string;
  name: string;
  order: number;
  createdAt: string;
}

export interface ChatChannel {
  _id: string;
  name: string;
  description: string;
  isDirect: boolean;
  /** Privater Gruppen-Chat unter Mitgliedern (nur fuer members sichtbar) */
  isGroup?: boolean;
  /** Optionales Emoji-Symbol fuer Gruppen-Chats (z. B. 🐴, ⭐, 👥) */
  groupIcon?: string | null;
  /** Optionale Discord-Kategorie fuer oeffentliche Team-Kanaele */
  categoryId?: string | null;
  order?: number;
  members: string[];
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatReplySnapshot {
  messageId: string;
  senderDisplayName: string;
  contentPreview: string;
  attachedNodeName?: string | null;
  hasGif?: boolean;
}

export interface ChatMessage {
  _id: string;
  channelId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl: string | null;
  senderAvatarEffect?: UserAvatarEffectConfig | null;
  senderRole?: UserRole;
  senderRoleLabel?: string;
  senderRoleColor?: string | null;
  senderCustomRoles?: Array<{ id: string; name: string; colorHex: string }>;
  senderIsChild?: boolean;
  content: string;
  gifUrl?: string | null;
  gifTitle?: string | null;
  attachedNodeId?: string | null;
  attachedNodeName?: string | null;
  attachedNodeMimeType?: string | null;
  attachedNodeSize?: number | null;
  attachedNodeVersion?: number | null;
  replyTo?: ChatReplySnapshot | null;
  reactions?: ChatReaction[];
  pinned?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  pinnedByName?: string | null;
  editedAt?: string | null;
  createdAt: string;
}

export type CalendarColor = 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';

export interface CalendarEventRecord {
  _id: string;
  title: string;
  description: string;
  location: string;
  startDate: string; // ISO string
  endDate: string;   // ISO string
  allDay: boolean;
  color: CalendarColor;
  category: string;
  /** Verknuepfung zum Eventplaner (automatisch synchronisiertes Event) */
  sourceShiftEventId?: string | null;
  /** Verknuepfung zu einer Aufgabe aus dem Aufgaben-Board (Kanban) */
  sourceTaskCardId?: string | null;
  sourceTaskBoardId?: string | null;
  sourceTaskBoardName?: string | null;
  sourceTaskColumnId?: string | null;
  sourceTaskColumnTitle?: string | null;
  sourceTaskPriority?: TaskPriority | null;
  sourceTaskDone?: boolean;
  sourceTaskHasDueDate?: boolean;
  sourceTaskChecklistDone?: number;
  sourceTaskChecklistTotal?: number;
  sourceTaskAssignees?: string[];
  sourceTaskLabels?: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskBoardColumn {
  id: string;
  title: string;
  color: string;
  order: number;
}

export interface TaskBoardRecord {
  _id: string;
  name: string;
  description: string;
  columns: TaskBoardColumn[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCardRecord {
  _id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  labels: string[];
  dueDate: string | null;
  assigneeIds: string[];
  checklist: TaskChecklistItem[];
  order: number;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type PluginRuntime = 'nextjs' | 'python' | 'java' | 'wopi' | 'webhook';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  runtime: PluginRuntime;
  enabled: boolean;
  icon: string;
  serviceUrlEnv?: string;
  defaultServiceUrl?: string;
  healthEndpoint?: string;
  capabilities: string[];
  supportedMimeTypes?: string[];
}

export interface SystemSummary {
  totalUsers: number;
  totalFiles: number;
  totalFolders: number;
  totalShares: number;
  totalChannels: number;
  upcomingEvents?: number;
  openTasks?: number;
  unreadMails?: number;
  upcomingShifts?: number;
}

export const DEFAULT_USER_PERMISSIONS: UserPermissions = {
  canUpload: true,
  canShareInternal: true,
  canSharePublic: true,
  canUseChat: true,
  canCreateChannels: false,
  canUseOffice: true,
  canManagePlugins: false,
  canEditGlobalFolder: false,
  canUseAvatarEffects: false,
};

export const ADMIN_PERMISSIONS: UserPermissions = {
  canUpload: true,
  canShareInternal: true,
  canSharePublic: true,
  canUseChat: true,
  canCreateChannels: true,
  canUseOffice: true,
  canManagePlugins: true,
  canEditGlobalFolder: true,
  canUseAvatarEffects: true,
};

export type ActivityAction =
  | 'login'
  | 'logout'
  | 'user_created'
  | 'user_updated'
  | 'user_locked'
  | 'user_unlocked'
  | 'user_deleted'
  | 'global_folder_updated'
  | 'shift_created'
  | 'shift_updated'
  | 'shift_deleted'
  | 'shift_event_created'
  | 'shift_event_updated'
  | 'shift_event_deleted'
  | 'shift_event_published'
  | 'shift_absence_reported'
  | 'finance_created'
  | 'finance_updated'
  | 'finance_deleted'
  | 'finance_account_updated'
  | 'finance_vault_upload'
  | 'finance_vault_export'
  | 'system_update_checked'
  | 'system_update_installed'
  | 'system_update_failed'
  | 'system_update_settings_updated'
  | 'pony_created'
  | 'pony_updated'
  | 'pony_deleted'
  | 'pony_absence'
  | 'pony_takeover'
  | 'absence_created'
  | 'absence_requested'
  | 'absence_approved'
  | 'absence_rejected'
  | 'absence_deleted'
  | 'shift_joined'
  | 'shift_left'
  | 'parent_approved'
  | 'parent_rejected'
  | 'pony_documented'
  | 'backup_created'
  | 'backup_restored'
  | 'backup_deleted'
  | 'gif_settings_updated'
  | 'roles_updated'
  | 'workspace_branding_updated'
  | 'finance_ocr_settings_updated'
  | 'chat_channel_cleared'
  | 'chat_user_muted'
  | 'chat_user_unmuted'
  | 'chat_user_warned';

export interface ActivityLogRecord {
  _id: string;
  action: ActivityAction;
  actorId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorRole: UserRole;
  targetUserId?: string | null;
  targetUsername?: string | null;
  details: string;
  createdAt: string;
}

/* ============================================================================
   Schichtplaner (Shifts)
   ============================================================================ */

export type ShiftType =
  | 'frueh'
  | 'spaet'
  | 'nacht'
  | 'ganztag'
  | 'event'
  | 'bereitschaft'
  | 'custom';

export type ShiftRecurrence = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface ShiftCategoryRecord {
  _id: string;
  name: string;
  colorHex: string;
  defaultLocation: string;
  defaultStartTime: string;
  defaultEndTime: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type ShiftEventStatus = 'draft' | 'open' | 'completed';

export interface ShiftRoleSlotTemplate {
  label: string;
  /** Benoetigte Mitglieder pro Posten (Standard: 1; 0 = unbegrenzt) */
  maxHelpers: number;
}

export interface ShiftRoleSlot {
  id: string;
  label: string;
  /** Benoetigte Mitglieder fuer diesen Posten (Standard: 1; 0 = unbegrenzt) */
  maxHelpers: number;
  assigneeIds: string[];
}

export interface ShiftGuestAssignee {
  id: string;
  name: string;
  note?: string;
  /** Optionaler Posten (bei Schichten mit roleSlots) */
  slotId?: string | null;
  addedBy: string;
  addedAt: string;
}

export interface ShiftAbsenceEntry {
  userId: string;
  slotId?: string | null;
  reason: UserAbsenceReason;
  note?: string;
  absentAt: string;
}

export interface ShiftEventArea {
  id: string;
  name: string;
  colorHex: string;
  description?: string;
  /** Feste Zuteilung (gesperrt): Mitglieder koennen sich nicht selbst ein-/austragen (ausser Krank/Urlaub -> Vertretungsplatz frei) */
  fixedAssignment?: boolean;
  /** Optionale Standard-Posten / Unter-Einteilungen fuer diesen Bereich (z. B. Pferdenamen oder Pommes, Grill...) */
  defaultSlots?: ShiftRoleSlotTemplate[];
  order: number;
}

export interface ShiftEventRecord {
  _id: string;
  title: string;
  description: string;
  location: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  allDay: boolean;
  color: CalendarColor;
  colorHex: string;
  status: ShiftEventStatus;
  areas: ShiftEventArea[];
  syncToCalendar: boolean;
  calendarEventId?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftRecord {
  _id: string;
  seriesId?: string | null;
  /** Zuordnung zu einem Event im Eventplaner */
  eventId?: string | null;
  eventTitle?: string | null;
  /** Bereich / Station innerhalb des Events (z. B. Kasse, Pony fuehren, Springer) */
  areaId?: string | null;
  areaName?: string | null;
  /** Benoetigte Mitgliederzahl (0 = unbegrenzt / offen) */
  maxHelpers?: number;
  /** Feste Zuteilung (gesperrt): Zuteilung durch Admin/Manager/Verwaltung; bei Krank/Urlaub wird Vertretungsplatz frei */
  fixedAssignment?: boolean;
  /** Optionale Unter-Einteilung / Posten innerhalb dieser Schicht (z. B. einzelnes Pony oder Pommes/Grill) */
  roleSlots?: ShiftRoleSlot[];
  /** Externe Personen ohne Benutzerkonto (ausschliesslich durch Admin hinzufuegbar) */
  guestAssignees?: ShiftGuestAssignee[];
  /** Abwesend gemeldete Mitglieder auf dieser Schicht (Krank / Urlaub -> Vertretungsplatz frei) */
  absentAssignees?: ShiftAbsenceEntry[];
  title: string;
  shiftType: ShiftType;
  categoryId?: string | null;
  categoryName?: string | null;
  colorHex?: string | null;
  description: string;
  location: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  columnSlot?: 0 | 1;
  assigneeIds: string[];
  /** Benutzer-IDs aus assigneeIds, die als Kinder-Geistereintrag noch auf Eltern-Bestaetigung warten */
  pendingAssigneeIds?: string[];
  color: CalendarColor;
  recurrence: ShiftRecurrence;
  recurrenceEndDate?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/* ============================================================================
   Mail & MailCraft (Lokal + Externes IMAP/SMTP + JMAP)
   ============================================================================ */

export type MailFolder = 'inbox' | 'sent' | 'drafts' | 'trash';

export interface MailAttachmentRef {
  nodeId: string;
  blobId?: string | null;
  cid?: string | null;
  name: string;
  size: number;
  mimeType: string;
}

export interface JmapBlobRecord {
  _id: string;
  ownerId: string;
  name: string;
  mimeType: string;
  size: number;
  storageKey: string;
  createdAt: string;
}

export interface MailIdentityPrefRecord {
  _id: string; // `${ownerId}:${identityId}`
  ownerId: string;
  identityId: string;
  name: string;
  textSignature: string;
  htmlSignature: string;
  updatedAt: string;
}

export interface MailSignatureRecord {
  _id: string;
  ownerId: string;
  name: string;
  html: string;
  accountId: string; // 'all' | 'local' | ExternalMailAccountRecord._id
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MailMessageRecord {
  _id: string;
  ownerId: string;
  folder: MailFolder;
  accountId: string; // 'local' oder ExternalMailAccountRecord._id
  externalUid?: number | null;
  messageIdHeader?: string | null;
  fromAddress: string;
  fromName: string;
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses?: string[];
  subject: string;
  bodyText: string;
  bodyHtml?: string | null;
  attachments: MailAttachmentRef[];
  read: boolean;
  starred: boolean;
  sentAt: string;
  createdAt: string;
}

export interface ExternalMailAccountRecord {
  _id: string;
  ownerId: string;
  label: string;
  email: string;
  displayName: string;
  imapHost: string;
  imapPort: number;
  imapTls: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpTls: boolean;
  username: string;
  encryptedPassword: string;
  isDefault: boolean;
  lastSyncAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PublicMailAccount = Omit<ExternalMailAccountRecord, 'encryptedPassword'>;

/* ============================================================================
   Vereins-Finanzplaner & Buchhaltung (SKR 42 / Ponyverein — Admin, Manager, Verwaltung)
   ============================================================================ */

export type FinanceSphere = 'ideell' | 'vermoegen' | 'zweckbetrieb' | 'wirtschaftlich';

export type FinanceEntryType = 'income' | 'expense';

export type FinanceEntryStatus = 'paid' | 'planned';

export type FinanceRecurrence = 'none' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

export type FinancePaymentMethod = 'ueberweisung' | 'lastschrift' | 'bar' | 'karte' | 'paypal';

export type FinanceAccountKind = 'bank' | 'cash' | 'savings';

export interface FinanceAccountRecord {
  _id: string;
  name: string;
  accountKind: FinanceAccountKind;
  bankName: string;
  iban: string;
  bic: string;
  accountHolder: string;
  openingBalance: number;
  currency: string;
  colorHex: string;
  isDefault: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceCostCenterRecord {
  _id: string;
  name: string;
  sphere: FinanceSphere;
  defaultAccountCode: string;
  budgetIncome: number;
  budgetExpense: number;
  colorHex: string;
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceEntryRecord {
  _id: string;
  receiptNumber: string;
  type: FinanceEntryType;
  status: FinanceEntryStatus;
  sphere: FinanceSphere;
  accountCode: string;
  categoryName: string;
  costCenterId?: string | null;
  costCenterName?: string | null;
  horseName?: string | null;
  accountId: string;
  accountName: string;
  paymentMethod: FinancePaymentMethod;
  counterparty: string;
  title: string;
  description: string;
  amountGross: number;
  vatRate: number; // 0, 7 oder 19
  date: string; // YYYY-MM-DD (Buchungsdatum)
  dueDate?: string | null; // YYYY-MM-DD (Faelligkeit fuer geplante Zahlungen)
  reminderDaysBefore: number; // z. B. 7 Tage vorher erinnern
  recurrence: FinanceRecurrence;
  attachmentNodeId?: string | null;
  attachmentNodeName?: string | null;
  attachmentIsAdminVault?: boolean;
  calendarEventId?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/* ============================================================================
   Pony- & Pferde-Einteilungsplan (Pflege, Misten, Bewegen, Woche A/B & Vertretung)
   ============================================================================ */

export type PonyTaskKind = 'misten_bewegen' | 'misten' | 'bewegen' | 'fuettern' | 'pflege';

export type PonyCareActivityKey =
  // Reiten
  | 'reiten_dressur'
  | 'reiten_springen'
  | 'reiten_ausritt'
  // Longieren
  | 'longieren_einfach'
  | 'longieren_doppellonge'
  // Bodenarbeit
  | 'boden_fuehrtraining'
  | 'boden_stangenarbeit'
  | 'boden_gelassenheit'
  // Freie Bewegung
  | 'frei_freilaufen'
  | 'frei_freispringen'
  | 'frei_weide_paddock'
  // Regeneration
  | 'regen_spaziergang'
  | 'regen_putzen_massage'
  // Fuetterung (Fusszeile)
  | 'fuetterung_heu'
  | 'fuetterung_kraftfutter'
  | 'fuetterung_wasser'
  | 'fuetterung_stall_ok'
  // Legacy-Keys (Abwaertskompatibilitaet fuer bestehende Historie-Eintraege)
  | 'gemistet'
  | 'gefuettert'
  | 'wasser'
  | 'geputzt'
  | 'hufe'
  | 'bewegt'
  | 'gesundheit_ok';

export type PonyCareMood = 'sehr_gut' | 'gut' | 'mittel' | 'nicht_gut' | 'unzufrieden';

export type PonyRecurrenceMode = 'none' | 'weekly_all' | 'weekly_a' | 'weekly_b';

export type PonyAbsenceReason = 'krankheit' | 'urlaub' | 'frei' | 'schule_arbeit' | 'sonstiges';

export interface PonyHorseRecord {
  _id: string;
  name: string;
  subtitle: string;
  colorHex: string;
  order: number;
  imageUrl?: string | null;
  isFooter?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PonyAssignmentRecord {
  _id: string;
  seriesId?: string | null;
  horseId: string;
  horseName: string;
  date: string; // YYYY-MM-DD
  userId: string;
  userDisplayName: string;
  username: string;
  taskKind: PonyTaskKind;
  note: string;
  recurrence: PonyRecurrenceMode;
  /** true = Benutzer ist sich noch unsicher (orange mit '?' im Plan markiert) */
  isUncertain?: boolean;
  /** 'pending_parent' = Geistereintrag des Kindes, wartet auf Bestaetigung der Eltern */
  approvalStatus?: 'approved' | 'pending_parent';
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  // Abwesenheits- & Vertretungs-Workflow
  isAbsent: boolean;
  absenceReason?: PonyAbsenceReason | null;
  absenceNote?: string | null;
  absentAt?: string | null;
  replacementUserId?: string | null;
  replacementUserDisplayName?: string | null;
  replacementUsername?: string | null;
  replacedAt?: string | null;
  // Schlichte, kindgerechte Pflege-Dokumentation
  careCompleted?: boolean;
  careActivities?: PonyCareActivityKey[];
  careMood?: PonyCareMood | null;
  careNote?: string | null;
  careHasIssue?: boolean;
  careLoggedAt?: string | null;
  careLoggedBy?: string | null;
  careLoggedByName?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/* ============================================================================
   Globale Benutzer-Abwesenheiten (Krank / Urlaub / Sonstiges -> Sperre in Planung)
   ============================================================================ */

export type UserAbsenceReason = 'krankheit' | 'urlaub' | 'frei' | 'sonstiges';

export type UserAbsenceApprovalStatus = 'approved' | 'pending' | 'rejected';

export interface UserAbsenceAffectedDuty {
  _id: string;
  date: string;
  horseId: string;
  horseName: string;
  replacementUserId?: string | null;
  replacementUserDisplayName?: string | null;
}

export interface UserAbsenceRecord {
  _id: string;
  userId: string;
  userDisplayName: string;
  username: string;
  reason: UserAbsenceReason;
  note: string;
  startDate: string; // YYYY-MM-DD (inklusive)
  endDate: string;   // YYYY-MM-DD (inklusive)
  /** 'pending' = Urlaubs-/Frei-Antrag wartet auf Admin-Zustimmung & Vertretung */
  approvalStatus?: UserAbsenceApprovalStatus;
  /** Eingeplante oder vorgeschlagene Vertretung fuer Urlaub / Frei */
  replacementUserId?: string | null;
  replacementUserDisplayName?: string | null;
  replacementUsername?: string | null;
  markPonyDutiesAbsent?: boolean;
  notifyChat?: boolean;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectedBy?: string | null;
  rejectedByName?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  /** Von der API angereicherte Liste betroffener Pony-Termine */
  affectedDuties?: UserAbsenceAffectedDuty[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/* ============================================================================
   Backup & Restore (Hybrid-Sicherung: Datenbank + Storage)
   ============================================================================ */

export interface CloudBackupManifest {
  formatVersion: number;
  appName: string;
  appVersion: string;
  createdAt: string;
  createdBy: string;
  reason: 'manual' | 'scheduled' | 'pre_restore';
  note?: string;
  includeStorage: boolean;
  collections: Record<string, number>;
  totalDocuments: number;
  storageFileCount: number;
  storageBytes: number;
  dbSha256: string;
}

export interface CloudBackupItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  manifest: CloudBackupManifest | null;
}

/* ============================================================================
   GIF-Anbieter & API-Key-Verwaltung (Admin-Center -> GIF-APIs)
   ============================================================================ */

export type GifProviderId = 'klipy' | 'giphy' | 'humorapi' | 'tenor';

export type GifContentFilterLevel = 'strict' | 'medium' | 'off';

export interface GifProviderPublicConfig {
  id: GifProviderId;
  name: string;
  description: string;
  docsUrl: string;
  keyPortalUrl: string;
  envVarName: string;
  enabled: boolean;
  hasDbKey: boolean;
  hasEnvKey: boolean;
  hasEffectiveKey: boolean;
  maskedKey: string | null;
  customBaseUrl: string;
  supportsCustomBaseUrl?: boolean;
  recommended?: boolean;
  deprecatedNote?: string;
}

export interface GifSettingsPublicResponse {
  defaultProvider: 'auto' | GifProviderId;
  contentFilter: GifContentFilterLevel;
  includeCloudAndBuiltin: boolean;
  providers: GifProviderPublicConfig[];
  updatedAt: string | null;
  updatedBy: string | null;
}

/* ============================================================================
   Rollenmanager (System-Rollenfarben & Eigene Zusatz-Rollen fuer Events/Chat)
   ============================================================================ */

export interface SystemRoleStyleConfig {
  label: string;
  colorHex: string;
}

export type AdminSectionId =
  | 'users'
  | 'logs'
  | 'global_folder'
  | 'roles'
  | 'workspace'
  | 'backups'
  | 'updates'
  | 'lan'
  | 'gifs'
  | 'ocr'
  | 'plugins';

export interface RoleCapabilities {
  /* Chat & Moderation */
  canCreatePrivateGroups: boolean;
  canManageGlobalChannels: boolean;
  canDeleteGlobalChannels: boolean;
  canClearChannels: boolean;
  canModerateChat: boolean;
  /* Planung & Vereinsbetrieb */
  canManagePonyPlan: boolean;
  canViewPonyHistory: boolean;
  canApproveAbsences: boolean;
  canManageShifts: boolean;
  canManageSkillBoard: boolean;
  canManageCalendar: boolean;
  canManageTasks: boolean;
  /* Dateien & Finanzen */
  canWriteGlobalFolder: boolean;
  canManageFinance: boolean;
  canUseFinanceVault: boolean;
  /* Zielgerichtete Admin-Einzelrechte (innerhalb des Admin-Bereichs) */
  canViewUsers: boolean;
  canCreateUsers: boolean;
  canEditUsers: boolean;
  canLockUsers: boolean;
  canDeleteUsers: boolean;
  canViewLogs: boolean;
  canManageGlobalFolderSettings: boolean;
  canManagePlugins: boolean;
}

export interface SystemRolePolicy {
  capabilities: RoleCapabilities;
  /** Module, die fuer diese Hauptrolle komplett ausgeblendet werden (z. B. finance, mail) */
  hiddenModules: ModuleId[];
  /** Gezielt ausgeblendete Admin-Tabs/Sektionen (Technik-Tabs sind fuer Nicht-Admins immer hart gesperrt) */
  hiddenAdminTabs: AdminSectionId[];
  /** Sperrt Hell-/Dunkelmodus & Schriftart-Aenderung fuer diese Rolle */
  lockTheme: boolean;
}

export interface CustomRoleDefinition {
  id: string;
  name: string;
  colorHex: string;
  description: string;
  showInChat: boolean;
  canManageShifts: boolean;
  canManagePonyPlan: boolean;
  /** Erweiterter Berechtigungs-Baukasten fuer selbst angelegte Zusatzrollen */
  capabilities?: Partial<RoleCapabilities>;
  order: number;
  createdAt: string;
}

export interface RoleManagerSettings {
  systemRoles: Record<UserRole, SystemRoleStyleConfig>;
  rolePolicies?: Record<UserRole, SystemRolePolicy>;
  customRoles: CustomRoleDefinition[];
  updatedAt: string | null;
  updatedBy: string | null;
}

/* ============================================================================
   Automatisierter GitHub-Updater (fuer entpackte Ordner & Linux/Windows)
   ============================================================================ */

export type SystemUpdateSourceMode = 'branch' | 'release';
export type SystemUpdateBackupMode = 'db' | 'full' | 'none';

export interface SystemUpdateCommitItem {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  url?: string;
}

export interface SystemUpdateCheckResult {
  checkedAt: string;
  trigger: 'manual' | 'scheduled';
  status: 'up_to_date' | 'update_available' | 'first_sync' | 'error';
  updateAvailable: boolean;
  localVersion: string;
  installedSha: string | null;
  installedTag: string | null;
  remoteVersion: string | null;
  remoteSha: string | null;
  remoteTag: string | null;
  remotePublishedAt: string | null;
  remoteHtmlUrl: string | null;
  releaseTitle: string | null;
  releaseNotes: string | null;
  commits: SystemUpdateCommitItem[];
  errorMessage?: string | null;
}

export interface SystemUpdateSettingsPublic {
  repoOwner: string;
  repoName: string;
  sourceMode: SystemUpdateSourceMode;
  branch: string;
  hasToken: boolean;
  tokenHint: string | null;
  dailyCheckEnabled: boolean;
  dailyCheckTime: string; // HH:MM (z. B. "03:30")
  autoInstallEnabled: boolean;
  autoRestartAfterUpdate: boolean;
  backupBeforeUpdate: SystemUpdateBackupMode;
  extraProtectedPaths: string[];
  installedSha: string | null;
  installedTag: string | null;
  installedVersion: string | null;
  installedAt: string | null;
  lastCheckAt: string | null;
  lastScheduledDate: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export type SystemUpdateJobStatus =
  | 'idle'
  | 'running'
  | 'restarting'
  | 'succeeded'
  | 'failed';

export interface SystemUpdateRunState {
  jobId: string | null;
  status: SystemUpdateJobStatus;
  stage: string;
  progress: number; // 0..100
  startedAt: string | null;
  finishedAt: string | null;
  triggeredBy: string | null;
  isScheduled: boolean;
  targetRef: string | null;
  backupFilename: string | null;
  filesUpdated: number;
  rolledBack: boolean;
  restartScheduled: boolean;
  error: string | null;
  logs: string[];
}

/* ============================================================================
   Wetter-Standortverwaltung (pro Benutzerkonto gespeichert)
   ============================================================================ */

export interface WeatherLocationRecord {
  id: string;
  name: string;
  label?: string;
  region?: string;
  country?: string;
  postcode?: string;
  lat: number;
  lon: number;
  isDefault?: boolean;
  createdAt: string;
}

/* ============================================================================
   Benachrichtigungen & Chat-Lesestatus (Glocke oben beim Benutzer & Smartphone)
   ============================================================================ */

export type NotificationType =
  | 'shift_assigned'
  | 'shift_absence'
  | 'absence_request'
  | 'absence_approved'
  | 'absence_rejected'
  | 'event_published'
  | 'chat_message'
  | 'chat_moderation'
  | 'deploy_status'
  | 'account_welcome'
  | 'system';

export interface UserNotificationRecord {
  _id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  targetModule?: ModuleId | null;
  targetEventId?: string | null;
  targetChannelId?: string | null;
  actorName?: string | null;
  createdAt: string;
  readAt?: string | null;
}

export interface ChatReadStateRecord {
  _id: string; // `${userId}:${channelId}`
  userId: string;
  channelId: string;
  lastReadAt: string;
  updatedAt: string;
}

/* ============================================================================
   Echtes Web Push (VAPID-Geraeteabos fuer geschlossene Smartphones & Browser)
   ============================================================================ */

export interface PushSubscriptionRecord {
  _id: string;
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
  lastSuccessAt?: string | null;
}

/* ============================================================================
   Horse Skill Board (XP, Analyse, Zeitverlauf & Vergleich aus Pony-Plan Doku)
   ============================================================================ */

export type HorseSkillCategoryId =
  | 'reiten'
  | 'longieren'
  | 'bodenarbeit'
  | 'freie_bewegung'
  | 'regeneration';

export type HorseSkillDifficulty = 'basis' | 'leicht' | 'mittel' | 'anspruchsvoll' | 'schwer';

export type HorseSkillTimeRange = '30d' | '90d' | '365d' | 'all';

export interface HorseSkillXpRule {
  key: PonyCareActivityKey;
  label: string;
  category: HorseSkillCategoryId | 'legacy';
  categoryLabel: string;
  xp: number;
  difficulty: HorseSkillDifficulty;
  colorHex: string;
}

export interface HorseSkillActivityStat {
  key: PonyCareActivityKey;
  label: string;
  category: HorseSkillCategoryId | 'legacy';
  categoryLabel: string;
  difficulty: HorseSkillDifficulty;
  xpPerSession: number;
  count: number;
  totalXp: number;
  lastDate: string | null;
  daysSinceLast: number | null;
  colorHex: string;
}

export interface HorseSkillCategoryStat {
  id: HorseSkillCategoryId;
  title: string;
  emoji: string;
  colorHex: string;
  sessionsCount: number;
  activityCount: number;
  totalXp: number;
  sharePct: number;
  radarScore: number; // 0..100
  lastDate: string | null;
  daysSinceLast: number | null;
}

export interface HorseSkillTrendPoint {
  key: string;
  label: string;
  xp: number;
  sessions: number;
  byCategory: Record<HorseSkillCategoryId, number>;
}

export interface HorseSkillRecommendation {
  categoryId: HorseSkillCategoryId;
  categoryTitle: string;
  priority: 'hoch' | 'mittel' | 'ok';
  headline: string;
  detail: string;
  suggestedActivities: Array<{ key: PonyCareActivityKey; label: string; xp: number }>;
  daysSinceLast: number | null;
}

export interface HorseSkillSessionItem {
  _id: string;
  date: string;
  carerName: string;
  activities: Array<{
    key: PonyCareActivityKey;
    label: string;
    category: HorseSkillCategoryId | 'legacy';
    xp: number;
    colorHex: string;
  }>;
  mood: PonyCareMood | null;
  moodBonusXp: number;
  rawXp?: number;
  capped?: boolean;
  totalXp: number;
  note: string | null;
  hasIssue: boolean;
}

export type HorseSkillTierCode = 'G' | 'F' | 'E' | 'D' | 'C' | 'B' | 'A';

export interface HorseSkillProfile {
  horse: PonyHorseRecord;
  rankPosition: number;
  // All-Time XP, Stufe (G -> A) & Level (1..100 je Stufe)
  allTimeXp: number;
  tier: HorseSkillTierCode;
  tierIndex: number;
  tierTitle: string;
  tierColorHex: string;
  tierLevel: number; // 1..100 innerhalb der aktuellen Stufe
  tierBadgeLabel: string; // z. B. "G - 1", "G - 100", "A - 100"
  overallLevel: number; // 1..700 (7 Stufen x 100 Level)
  maxOverallLevel: number; // 700
  level: number; // entspricht tierLevel (1..100)
  rankTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
  // Zeitraum-Daten (30d / 90d / 365d / all)
  rangeXp: number;
  sessionsCount: number;
  allTimeSessionsCount: number;
  lastTrainedDate: string | null;
  daysSinceLastTrained: number | null;
  moodScorePct: number | null; // 0..100
  moodCounts: Record<PonyCareMood, number>;
  issueCount: number;
  balanceScorePct: number; // 0..100
  strongestCategory: { id: HorseSkillCategoryId; title: string; score: number } | null;
  weakestCategory: { id: HorseSkillCategoryId; title: string; score: number } | null;
  categories: HorseSkillCategoryStat[];
  activities: HorseSkillActivityStat[];
  trend: HorseSkillTrendPoint[];
  recommendations: HorseSkillRecommendation[];
  recentSessions: HorseSkillSessionItem[];
  topCarers: Array<{ name: string; sessions: number; xp: number }>;
}

export interface HorseSkillXpConfig {
  schemaVersion?: number;
  activityXp: Record<string, number>;
  moodBonusXp: Record<PonyCareMood, number>;
  /** XP pro Level-Aufstieg in Stufe G (Level 1..100) */
  levelBaseXp: number;
  /** Zusaetzliche XP pro Level fuer jede hoehere Stufe (F, E, D, C, B, A) */
  levelStepXp: number;
  /** Maximal anrechenbare XP pro einzelner Doku-Einheit (0 = unbegrenzt) */
  maxXpPerSession: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface HorseSkillBoardResponse {
  range: HorseSkillTimeRange;
  today: string;
  canUploadImage: boolean;
  canEditConfig: boolean;
  config: HorseSkillXpConfig;
  horses: HorseSkillProfile[];
  /** Vollstaendige Pferdeliste (inkl. optionaler Fusszeile) fuer direkte Verwaltung im Skillboard */
  allHorses?: PonyHorseRecord[];
  stallSummary: {
    totalAllTimeXp: number;
    totalRangeXp: number;
    totalSessions: number;
    avgMoodScorePct: number | null;
    avgBalanceScorePct: number;
    categoryTotals: Array<{
      id: HorseSkillCategoryId;
      title: string;
      colorHex: string;
      xp: number;
      sharePct: number;
    }>;
  };
  xpRules: HorseSkillXpRule[];
}

/* ============================================================================
   Workspace-Anpassung (Interaktives Menue, Branding, Ueberschriften & Buttons)
   ============================================================================ */

export interface WorkspaceMenuItemConfig {
  id: ModuleId;
  /** Langer Name in der Desktop-Seitenleiste & 2xl-Topbar */
  label: string;
  /** Kurzer Name in der Topbar & Handy-Leiste */
  shortLabel: string;
  /** Titel in der mobilen Kopfleiste */
  mobileTitle: string;
  /** Modul ein- oder ausblenden (admin & profile bleiben immer geschuetzt aktiv) */
  visible: boolean;
  /** Sortierreihenfolge (0..n) */
  order: number;
  /** In der unteren 4-Button-Smartphone-Leiste anpinnen */
  pinToMobileBar: boolean;
}

export interface WorkspaceTextOverrides {
  // App-Branding & Login
  appName: string;
  appSubtitle: string;
  loginTitle: string;
  loginSubtitle: string;
  sidebarHeader: string;
  startPageSwitchHint: string;
  // Einsatzplan / Wochenplan (Pony-Plan)
  planTitle: string;
  planSubtitle: string;
  planResourceColumnLabel: string;
  planEntitySingular: string;
  planEntityPlural: string;
  planManageBtn: string;
  planAddBtn: string;
  planAddSelfBtn: string;
  planAbsentBtn: string;
  planDocBtn: string;
  planHistoryTab: string;
  // Skill Board
  skillboardTitle: string;
  skillboardSubtitle: string;
  skillboardLiveBadge: string;
  skillboardAnalyzeTab: string;
  skillboardCompareTab: string;
  skillboardRulesTab: string;
  skillboardManageBtn: string;
  // Weitere Modul-Ueberschriften & Hauptbuttons
  dashboardGreetingHint: string;
  eventsTitle: string;
  filesTitle: string;
  filesUploadBtn: string;
  chatTitle: string;
  calendarTitle: string;
  tasksTitle: string;
  financeTitle: string;
  teamTitle: string;
}

export interface WorkspaceCustomizationConfig {
  presetId?: string | null;
  defaultModule: ModuleId;
  menuItems: WorkspaceMenuItemConfig[];
  texts: WorkspaceTextOverrides;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

/* ============================================================================
   Finanzen Beleg-OCR (Hybrid: Lokal via Tesseract/pdftotext + optionale Vision-KI)
   ============================================================================ */

export type FinanceOcrMode = 'hybrid' | 'local' | 'vision';

export type FinanceVisionProvider = 'none' | 'gemini' | 'openai';

export type FinanceOcrEngineUsed =
  | 'zugferd'
  | 'pdftotext'
  | 'tesseract'
  | 'gemini'
  | 'openai'
  | 'fallback';

export interface FinanceOcrSettingsPublic {
  mode: FinanceOcrMode;
  autoScanOnCapture: boolean;
  visionProvider: FinanceVisionProvider;
  visionModel: string;
  visionBaseUrl: string;
  hasDbKey: boolean;
  hasEnvKey: boolean;
  hasEffectiveKey: boolean;
  maskedKey: string | null;
  tesseractAvailable: boolean;
  tesseractVersion: string | null;
  pdftotextAvailable: boolean;
  pdftoppmAvailable: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface FinanceOcrVatSplitItem {
  rate: number;
  net: number;
  tax: number;
  gross: number;
}

export interface FinanceOcrMathCheck {
  status: 'ok' | 'mismatch' | 'unknown';
  note: string | null;
  expectedGross?: number | null;
}

export interface FinanceOcrDuplicateMatch {
  _id: string;
  receiptNumber: string;
  title: string;
  counterparty: string;
  date: string;
  amountGross: number;
  reason: string;
}

export interface FinanceOcrExtractedData {
  engine: FinanceOcrEngineUsed;
  confidence: 'hoch' | 'mittel' | 'niedrig';
  type: FinanceEntryType;
  status: FinanceEntryStatus;
  amountGross: number | null;
  amountNet?: number | null;
  taxAmount?: number | null;
  vatRate: number | null;
  vatBreakdown?: FinanceOcrVatSplitItem[];
  mathCheck?: FinanceOcrMathCheck;
  duplicateMatch?: FinanceOcrDuplicateMatch | null;
  usedThinkingRetry?: boolean;
  processingMs?: number;
  date: string | null;
  dueDate: string | null;
  counterparty: string;
  title: string;
  invoiceNumber: string | null;
  description: string;
  sphere: FinanceSphere | null;
  accountCode: string | null;
  categoryName: string | null;
  costCenterId: string | null;
  costCenterName: string | null;
  accountId: string | null;
  accountName: string | null;
  paymentMethod: FinancePaymentMethod | null;
  horseName: string | null;
  learnedFromHistory: boolean;
  learnedMatchLabel: string | null;
  rawTextPreview: string;
  warnings: string[];
}

/* ============================================================================
   Live Auto-Deploy Monitor (systemd auto-deploy.sh Ueberwachung & Push/Chat)
   ============================================================================ */

export interface DeployMonitorSettings {
  enabled: boolean;
  notifyAdminsPush: boolean;
  notifyOnStart: boolean;
  notifyOnSuccess: boolean;
  notifyOnError: boolean;
  chatChannelId: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface DeployActiveInfo {
  pid: number | null;
  trigger: string;
  startedAt: string;
  phase: string;
  target: string;
  elapsedSeconds: number | null;
  isAlive: boolean;
}

export interface DeployInstalledState {
  installedSha: string | null;
  installedTag: string | null;
  installedVersion: string | null;
  installedAt: string | null;
}

export interface DeployMonitorLiveStatus {
  state: 'idle' | 'running' | 'failed';
  serviceName: string;
  timerServiceState: string;
  activeDeploy: DeployActiveInfo | null;
  installed: DeployInstalledState | null;
  failedSha: string | null;
  errorLines: string[];
  recentLogs: string[];
  logsAvailable: boolean;
  logsHint: string | null;
  checkedAt: string;
  settings: DeployMonitorSettings;
}
