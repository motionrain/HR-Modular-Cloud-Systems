import { MongoClient, Db } from 'mongodb';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  ADMIN_PERMISSIONS,
  UserRecord,
  ChatChannel,
  CloudNode,
  ShareRecord,
  ChatMessage,
  CalendarEventRecord,
  TaskBoardRecord,
  TaskCardRecord,
  ActivityLogRecord,
  GlobalFolderSettings,
  ShiftRecord,
  ShiftEventRecord,
  ShiftCategoryRecord,
  MailMessageRecord,
  ExternalMailAccountRecord,
  JmapBlobRecord,
  MailIdentityPrefRecord,
  MailSignatureRecord,
  FinanceAccountRecord,
  FinanceCostCenterRecord,
  FinanceEntryRecord,
  PonyHorseRecord,
  PonyAssignmentRecord,
  UserAbsenceRecord,
  UserNotificationRecord,
  ChatReadStateRecord,
  PushSubscriptionRecord,
} from '@/types';

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hr_modular_cloud';

declare global {
  // eslint-disable-next-line no-var
  var _hrMongoClientPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var _hrDbInitialized: boolean | undefined;
}

async function getMongoClient(): Promise<MongoClient> {
  if (!global._hrMongoClientPromise) {
    const client = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    global._hrMongoClientPromise = client.connect().catch((err) => {
      // Fehlgeschlagenes Connect-Promise zuruecksetzen, damit der naechste Request sofort neu verbinden kann
      global._hrMongoClientPromise = undefined;
      throw err;
    });
  }
  return global._hrMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  const db = client.db();

  if (!global._hrDbInitialized) {
    await initializeDatabase(db);
    global._hrDbInitialized = true;
  }
  return db;
}

export async function getCollections() {
  const db = await getDb();
  return {
    users: db.collection<UserRecord>('users'),
    nodes: db.collection<CloudNode>('nodes'),
    shares: db.collection<ShareRecord>('shares'),
    channels: db.collection<ChatChannel>('chat_channels'),
    messages: db.collection<ChatMessage>('chat_messages'),
    pluginStates: db.collection<{ _id: string; enabled: boolean; updatedAt: string }>('plugin_states'),
    calendarEvents: db.collection<CalendarEventRecord>('calendar_events'),
    taskBoards: db.collection<TaskBoardRecord>('task_boards'),
    taskCards: db.collection<TaskCardRecord>('task_cards'),
    activityLogs: db.collection<ActivityLogRecord>('activity_logs'),
    systemSettings: db.collection<GlobalFolderSettings>('system_settings'),
    shifts: db.collection<ShiftRecord>('shifts'),
    shiftEvents: db.collection<ShiftEventRecord>('shift_events'),
    shiftCategories: db.collection<ShiftCategoryRecord>('shift_categories'),
    mailMessages: db.collection<MailMessageRecord>('mail_messages'),
    mailAccounts: db.collection<ExternalMailAccountRecord>('mail_accounts'),
    mailBlobs: db.collection<JmapBlobRecord>('mail_blobs'),
    mailIdentities: db.collection<MailIdentityPrefRecord>('mail_identities'),
    mailSignatures: db.collection<MailSignatureRecord>('mail_signatures'),
    financeAccounts: db.collection<FinanceAccountRecord>('finance_accounts'),
    financeCostCenters: db.collection<FinanceCostCenterRecord>('finance_cost_centers'),
    financeEntries: db.collection<FinanceEntryRecord>('finance_entries'),
    ponyHorses: db.collection<PonyHorseRecord>('pony_horses'),
    ponyAssignments: db.collection<PonyAssignmentRecord>('pony_assignments'),
    userAbsences: db.collection<UserAbsenceRecord>('user_absences'),
    userNotifications: db.collection<UserNotificationRecord>('user_notifications'),
    chatReadStates: db.collection<ChatReadStateRecord>('chat_read_states'),
    pushSubscriptions: db.collection<PushSubscriptionRecord>('push_subscriptions'),
  };
}

async function initializeDatabase(db: Db) {
  const users = db.collection<UserRecord>('users');
  const nodes = db.collection<CloudNode>('nodes');
  const shares = db.collection<ShareRecord>('shares');
  const channels = db.collection<ChatChannel>('chat_channels');
  const messages = db.collection<ChatMessage>('chat_messages');
  const calendarEvents = db.collection<CalendarEventRecord>('calendar_events');
  const taskBoards = db.collection<TaskBoardRecord>('task_boards');
  const taskCards = db.collection<TaskCardRecord>('task_cards');
  const activityLogs = db.collection<ActivityLogRecord>('activity_logs');
  const shifts = db.collection<ShiftRecord>('shifts');
  const shiftEvents = db.collection<ShiftEventRecord>('shift_events');
  const mailMessages = db.collection<MailMessageRecord>('mail_messages');
  const mailAccounts = db.collection<ExternalMailAccountRecord>('mail_accounts');
  const mailBlobs = db.collection<JmapBlobRecord>('mail_blobs');
  const mailIdentities = db.collection<MailIdentityPrefRecord>('mail_identities');
  const mailSignatures = db.collection<MailSignatureRecord>('mail_signatures');
  const financeAccounts = db.collection<FinanceAccountRecord>('finance_accounts');
  const financeCostCenters = db.collection<FinanceCostCenterRecord>('finance_cost_centers');
  const financeEntries = db.collection<FinanceEntryRecord>('finance_entries');
  const ponyHorses = db.collection<PonyHorseRecord>('pony_horses');
  const ponyAssignments = db.collection<PonyAssignmentRecord>('pony_assignments');
  const userAbsences = db.collection<UserAbsenceRecord>('user_absences');
  const userNotifications = db.collection<UserNotificationRecord>('user_notifications');
  const chatReadStates = db.collection<ChatReadStateRecord>('chat_read_states');
  const pushSubscriptions = db.collection<PushSubscriptionRecord>('push_subscriptions');

  await Promise.all([
    users.createIndex({ username: 1 }, { unique: true }),
    users.createIndex({ parentUserIds: 1 }),
    nodes.createIndex({ ownerId: 1, parentId: 1 }),
    nodes.createIndex({ ancestors: 1 }),
    shares.createIndex({ nodeId: 1 }),
    shares.createIndex({ targetUserId: 1 }),
    shares.createIndex({ token: 1 }, { sparse: true }),
    messages.createIndex({ channelId: 1, createdAt: 1 }),
    calendarEvents.createIndex({ startDate: 1 }),
    taskCards.createIndex({ boardId: 1, columnId: 1, order: 1 }),
    activityLogs.createIndex({ createdAt: -1 }),
    shifts.createIndex({ date: 1, startTime: 1 }),
    shifts.createIndex({ seriesId: 1 }),
    shifts.createIndex({ assigneeIds: 1 }),
    shifts.createIndex({ eventId: 1, areaId: 1, date: 1, startTime: 1 }),
    shiftEvents.createIndex({ startDate: 1 }),
    shiftEvents.createIndex({ calendarEventId: 1 }),
    calendarEvents.createIndex({ sourceShiftEventId: 1 }),
    userNotifications.createIndex({ userId: 1, read: 1, createdAt: -1 }),
    chatReadStates.createIndex({ userId: 1, channelId: 1 }),
    pushSubscriptions.createIndex({ userId: 1 }),
    pushSubscriptions.createIndex({ endpoint: 1 }, { unique: true }),
    mailMessages.createIndex({ ownerId: 1, folder: 1, sentAt: -1 }),
    mailMessages.createIndex({ ownerId: 1, accountId: 1, externalUid: 1 }),
    mailAccounts.createIndex({ ownerId: 1 }),
    mailBlobs.createIndex({ ownerId: 1, createdAt: -1 }),
    mailIdentities.createIndex({ ownerId: 1 }),
    mailSignatures.createIndex({ ownerId: 1, isDefault: -1, updatedAt: -1 }),
    financeAccounts.createIndex({ isDefault: -1, createdAt: 1 }),
    financeCostCenters.createIndex({ order: 1, createdAt: 1 }),
    financeEntries.createIndex({ date: -1, createdAt: -1 }),
    financeEntries.createIndex({ status: 1, dueDate: 1 }),
    financeEntries.createIndex({ accountId: 1 }),
    financeEntries.createIndex({ sphere: 1 }),
    ponyHorses.createIndex({ order: 1, createdAt: 1 }),
    ponyAssignments.createIndex({ date: 1, horseId: 1 }),
    ponyAssignments.createIndex({ seriesId: 1 }),
    ponyAssignments.createIndex({ userId: 1, date: 1 }),
    ponyAssignments.createIndex({ isAbsent: 1, date: 1 }),
    ponyAssignments.createIndex({ approvalStatus: 1, date: 1 }),
    userAbsences.createIndex({ userId: 1, startDate: 1, endDate: 1 }),
    userAbsences.createIndex({ endDate: -1, startDate: 1 }),
  ]);

  let adminId = '';
  const existingAdmin = await users.findOne({ role: 'admin' });
  const now = new Date().toISOString();

  if (!existingAdmin) {
    const username = (process.env.DEFAULT_ADMIN_USERNAME || 'admin').toLowerCase();
    const password = process.env.DEFAULT_ADMIN_PASSWORD || 'ChangeMeNow!2026';
    const email = process.env.DEFAULT_ADMIN_EMAIL || 'admin@hr-cloud.local';
    adminId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);

    await users.insertOne({
      _id: adminId,
      username,
      passwordHash,
      role: 'admin',
      active: true,
      quotaBytes: -1,
      usedBytes: 0,
      permissions: { ...ADMIN_PERMISSIONS },
      profile: {
        displayName: 'System-Administrator',
        email,
        phone: '',
        bio: 'Hauptadministrator von HR Modular Cloud Systems.',
        website: '',
        location: '',
        avatarUrl: null,
        status: 'online',
        statusMessage: 'System bereit',
        theme: 'dark',
        language: 'de',
      },
      lastSeenAt: null,
      lastLoginAt: null,
      isLoggedIn: false,
      createdAt: now,
      updatedAt: now,
    });

    for (const folderName of ['Dokumente', 'Bilder', 'Vorlagen']) {
      await nodes.insertOne({
        _id: crypto.randomUUID(),
        name: folderName,
        type: 'folder',
        ownerId: adminId,
        parentId: null,
        ancestors: [],
        mimeType: 'inode/directory',
        size: 0,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
    }

    const existingGeneral = await channels.findOne({ name: 'Allgemein' });
    if (!existingGeneral) {
      const channelId = crypto.randomUUID();
      await channels.insertOne({
        _id: channelId,
        name: 'Allgemein',
        description: 'Zentraler Team-Kanal fuer alle Benutzer',
        isDirect: false,
        members: [],
        isPublic: true,
        createdBy: adminId,
        createdAt: now,
      });
      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId,
        senderId: adminId,
        senderUsername: username,
        senderDisplayName: 'System-Administrator',
        senderAvatarUrl: null,
        content: 'Willkommen bei HR Modular Cloud Systems! Der interne Chat ist bereit.',
        createdAt: now,
      });
    }
  } else {
    adminId = existingAdmin._id;
  }

  // Standard-Kanban-Board anlegen (falls noch keines existiert)
  const boardCount = await taskBoards.countDocuments();
  if (boardCount === 0 && adminId) {
    const boardId = crypto.randomUUID();
    await taskBoards.insertOne({
      _id: boardId,
      name: 'Team-Aufgaben',
      description: 'Zentrales Aufgaben-Board fuer alle Mitglieder',
      columns: [
        { id: 'todo', title: 'Offen', color: '#64748b', order: 0 },
        { id: 'in_progress', title: 'In Arbeit', color: '#1473e6', order: 1 },
        { id: 'review', title: 'Pruefung', color: '#d97706', order: 2 },
        { id: 'done', title: 'Erledigt', color: '#16a34a', order: 3 },
      ],
      createdBy: adminId,
      createdAt: now,
      updatedAt: now,
    });

    await taskCards.insertOne({
      _id: crypto.randomUUID(),
      boardId,
      columnId: 'todo',
      title: 'Willkommen im HR Aufgaben-Board',
      description: 'Ziehe Karten per Drag & Drop zwischen den Spalten oder lege neue Aufgaben und Spalten fuer dein Team an.',
      priority: 'medium',
      labels: ['Start', 'Team'],
      dueDate: null,
      assigneeIds: [adminId],
      checklist: [
        { id: crypto.randomUUID(), text: 'Erstes Teammitglied im Admin-Center anlegen', done: false },
        { id: crypto.randomUUID(), text: 'Termin im Team-Kalender eintragen', done: false },
      ],
      order: 0,
      createdBy: adminId,
      createdByName: 'System-Administrator',
      createdAt: now,
      updatedAt: now,
    });
  }
}
