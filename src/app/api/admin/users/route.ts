import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { gbToBytes } from '@/lib/storage';
import { getRoleLabel, getRoleRank } from '@/lib/roles';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { createNotifications } from '@/lib/notifications';
import {
  ADMIN_PERMISSIONS,
  DEFAULT_USER_PERMISSIONS,
  UserPermissions,
  UserRecord,
} from '@/types';

const permissionsSchema = z.object({
  canUpload: z.boolean(),
  canShareInternal: z.boolean(),
  canSharePublic: z.boolean(),
  canUseChat: z.boolean(),
  canCreateChannels: z.boolean(),
  canUseOffice: z.boolean(),
  canManagePlugins: z.boolean(),
  canEditGlobalFolder: z.boolean().optional().default(false),
  canUseAvatarEffects: z.boolean().optional().default(false),
});

const createUserSchema = z.object({
  username: z
    .string()
    .min(2, 'Benutzername muss mindestens 2 Zeichen haben')
    .max(40, 'Benutzername zu lang')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Nur Buchstaben, Zahlen, Punkt, Unterstrich und Bindestrich erlaubt'),
  password: z.string().min(6, 'Passwort muss mindestens 6 Zeichen lang sein').max(128),
  displayName: z.string().max(80).optional().default(''),
  email: z.string().max(120).optional().default(''),
  role: z.enum(['admin', 'vorstand', 'vorstand2', 'manager', 'verwaltung', 'user']).default('user'),
  unlimited: z.boolean().default(false),
  quotaGb: z.number().min(0.1).max(100000).optional().default(10),
  isChild: z.boolean().optional().default(false),
  parentUserIds: z.array(z.string()).optional().default([]),
  customRoleIds: z.array(z.string()).optional().default([]),
  permissions: permissionsSchema.optional(),
});

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    const eff = await getEffectivePermissionsForUser(currentUser);
    if (!eff.canAccessAdminPanel || !eff.allowedAdminTabs.includes('users')) {
      return NextResponse.json(
        { error: 'Zugriff nur fuer Admin, Manager oder Verwaltung.' },
        { status: 403 }
      );
    }

    const { users, nodes } = await getCollections();
    const [allUsers, totalFiles, totalFolders] = await Promise.all([
      users.find({}).toArray(),
      nodes.countDocuments({ type: 'file' }),
      nodes.countDocuments({ type: 'folder' }),
    ]);

    allUsers.sort((a, b) => {
      const r = getRoleRank(a.role) - getRoleRank(b.role);
      if (r !== 0) return r;
      return a.username.localeCompare(b.username, 'de');
    });

    const totalUsedBytes = allUsers.reduce((acc, u) => acc + (u.usedBytes || 0), 0);
    const activeUsers = allUsers.filter((u) => u.active).length;
    const adminCount = allUsers.filter((u) => u.role === 'admin' && u.active).length;

    return NextResponse.json({
      users: allUsers.map(sanitizeUser),
      stats: {
        totalUsers: allUsers.length,
        activeUsers,
        adminCount,
        totalUsedBytes,
        totalFiles,
        totalFolders,
      },
    });
  } catch (err) {
    console.error('GET /api/admin/users error:', err);
    return NextResponse.json({ error: 'Benutzerliste konnte nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    const eff = await getEffectivePermissionsForUser(currentUser);
    if (!eff.capabilities.canCreateUsers) {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen neue Benutzerkonten anlegen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Ungueltige Benutzerdaten';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const data = parsed.data;
    if (!eff.canAssignRole(data.role)) {
      return NextResponse.json(
        { error: `Deine Rolle darf keine Konten mit der Rolle „${getRoleLabel(data.role)}“ anlegen.` },
        { status: 403 }
      );
    }
    const username = data.username.trim().toLowerCase();
    const { users, nodes } = await getCollections();

    const existing = await users.findOne({ username });
    if (existing) {
      return NextResponse.json(
        { error: `Der Benutzername „${username}“ ist bereits vergeben.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 12);
    const quotaBytes = data.unlimited ? -1 : gbToBytes(data.quotaGb);

    const permissions: UserPermissions =
      data.role === 'admin'
        ? { ...ADMIN_PERMISSIONS }
        : { ...DEFAULT_USER_PERMISSIONS, ...(data.permissions || {}) };

    const newUser: UserRecord = {
      _id: userId,
      username,
      passwordHash,
      role: data.role,
      active: true,
      quotaBytes,
      usedBytes: 0,
      permissions,
      isChild: Boolean(data.isChild) || (data.parentUserIds || []).filter(Boolean).length > 0,
      parentUserIds: Array.from(new Set((data.parentUserIds || []).filter(Boolean))),
      customRoleIds: Array.from(new Set((data.customRoleIds || []).filter(Boolean))),
      profile: {
        displayName: data.displayName.trim() || username,
        email: data.email.trim(),
        phone: '',
        bio: '',
        website: '',
        location: '',
        avatarUrl: null,
        status: 'online',
        statusMessage: '',
        theme: 'dark',
        language: 'de',
      },
      lastSeenAt: null,
      lastLoginAt: null,
      isLoggedIn: false,
      createdAt: now,
      updatedAt: now,
    };

    await users.insertOne(newUser);

    for (const folderName of ['Dokumente', 'Bilder', 'Vorlagen']) {
      await nodes.insertOne({
        _id: crypto.randomUUID(),
        name: folderName,
        type: 'folder',
        ownerId: userId,
        parentId: null,
        ancestors: [],
        mimeType: 'inode/directory',
        size: 0,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
    }

    await recordActivity({
      action: 'user_created',
      actor: currentUser,
      targetUserId: newUser._id,
      targetUsername: newUser.username,
      details: `Neues Konto @${newUser.username} (Rolle: ${getRoleLabel(newUser.role)}) angelegt.`,
    });

    const creatorName = currentUser.profile.displayName || currentUser.username;
    await createNotifications([
      {
        userId: newUser._id,
        type: 'account_welcome',
        title: 'Willkommen in der HR Modular Cloud!',
        body: `Dein Mitgliedskonto (@${newUser.username}) wurde von ${creatorName} eingerichtet. Aktiviere oben über die Glocke gerne direkt die Smartphone-Benachrichtigungen.`,
        targetModule: 'shifts',
        actorName: creatorName,
      },
    ]);

    return NextResponse.json({ user: sanitizeUser(newUser) }, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/users error:', err);
    return NextResponse.json({ error: 'Benutzer konnte nicht angelegt werden' }, { status: 500 });
  }
}
