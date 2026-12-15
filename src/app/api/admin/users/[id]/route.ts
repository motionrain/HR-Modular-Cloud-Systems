import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import fs from 'fs/promises';
import { z } from 'zod';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { deleteFileFromDisk, gbToBytes, getAvatarDiskPath } from '@/lib/storage';
import { canAccessAdminPanel, canFullManageUsers, canToggleUserLock, getRoleLabel } from '@/lib/roles';
import { recordActivity } from '@/lib/activity';
import { ADMIN_PERMISSIONS } from '@/types';

const updateUserSchema = z.object({
  displayName: z.string().max(80).optional(),
  email: z.string().max(120).optional(),
  role: z.enum(['admin', 'manager', 'verwaltung', 'user']).optional(),
  active: z.boolean().optional(),
  unlimited: z.boolean().optional(),
  quotaGb: z.number().min(0.1).max(100000).optional(),
  newPassword: z.string().min(6, 'Passwort muss mindestens 6 Zeichen lang sein').max(128).optional().or(z.literal('')),
  isChild: z.boolean().optional(),
  parentUserIds: z.array(z.string()).optional(),
  customRoleIds: z.array(z.string()).optional(),
  permissions: z
    .object({
      canUpload: z.boolean(),
      canShareInternal: z.boolean(),
      canSharePublic: z.boolean(),
      canUseChat: z.boolean(),
      canCreateChannels: z.boolean(),
      canUseOffice: z.boolean(),
      canManagePlugins: z.boolean(),
      canEditGlobalFolder: z.boolean().optional().default(false),
    })
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    if (!canAccessAdminPanel(currentUser.role)) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Eingaben' },
        { status: 400 }
      );
    }

    const { users } = await getCollections();
    const target = await users.findOne({ _id: id });
    if (!target) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden' }, { status: 404 });
    }

    const data = parsed.data;
    const isFullAdmin = canFullManageUsers(currentUser.role);

    // STRENGE DURCHSETZUNG FUER MANAGER & VERWALTUNG:
    // Duerfen ausschliesslich `active` (sperren/entsperren) aendern – niemals Name, Passwort, Rolle, Quota!
    if (!isFullAdmin) {
      const hasForbiddenField =
        data.displayName !== undefined ||
        data.email !== undefined ||
        data.role !== undefined ||
        data.unlimited !== undefined ||
        data.quotaGb !== undefined ||
        (data.newPassword !== undefined && data.newPassword !== '') ||
        data.isChild !== undefined ||
        data.parentUserIds !== undefined ||
        data.customRoleIds !== undefined ||
        data.permissions !== undefined;

      if (hasForbiddenField || data.active === undefined) {
        return NextResponse.json(
          { error: 'Manager und Verwaltung duerfen nur Benutzer sperren/entsperren (keine Aenderung von Name, Passwort oder Rolle).' },
          { status: 403 }
        );
      }

      if (!canToggleUserLock(currentUser.role, currentUser._id, target.role, target._id)) {
        return NextResponse.json(
          { error: `Deine Rolle (${getRoleLabel(currentUser.role)}) darf dieses Konto (${getRoleLabel(target.role)}) nicht sperren/entsperren.` },
          { status: 403 }
        );
      }

      const now = new Date().toISOString();
      await users.updateOne(
        { _id: target._id },
        {
          $set: {
            active: data.active,
            ...(data.active === false ? { isLoggedIn: false } : {}),
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: data.active ? 'user_unlocked' : 'user_locked',
        actor: currentUser,
        targetUserId: target._id,
        targetUsername: target.username,
        details: data.active
          ? `Konto @${target.username} wurde entsperrt.`
          : `Konto @${target.username} wurde gesperrt.`,
      });

      const updated = await users.findOne({ _id: target._id });
      return NextResponse.json({ user: sanitizeUser(updated!) });
    }

    // Vollstaendige Admin-Bearbeitung
    const willDemote = data.role !== undefined && data.role !== 'admin' && target.role === 'admin';
    const willDeactivate = data.active === false && target.active && target.role === 'admin';
    if (willDemote || willDeactivate) {
      const otherActiveAdmins = await users.countDocuments({
        role: 'admin',
        active: true,
        _id: { $ne: target._id },
      });
      if (otherActiveAdmins === 0) {
        return NextResponse.json(
          { error: 'Mindestens ein aktiver Administrator muss im System verbleiben.' },
          { status: 400 }
        );
      }
    }

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (data.role !== undefined) {
      updateFields.role = data.role;
      if (data.role === 'admin' && !data.permissions) {
        updateFields.permissions = { ...ADMIN_PERMISSIONS };
      }
    }

    if (data.active !== undefined) {
      updateFields.active = data.active;
      if (data.active === false) updateFields.isLoggedIn = false;
    }

    if (data.unlimited === true) {
      updateFields.quotaBytes = -1;
    } else if (data.unlimited === false && data.quotaGb !== undefined) {
      updateFields.quotaBytes = gbToBytes(data.quotaGb);
    } else if (data.quotaGb !== undefined) {
      updateFields.quotaBytes = gbToBytes(data.quotaGb);
    }

    if (data.permissions) {
      updateFields.permissions =
        (data.role || target.role) === 'admin'
          ? { ...ADMIN_PERMISSIONS }
          : data.permissions;
    }

    if (data.displayName !== undefined) {
      updateFields['profile.displayName'] = data.displayName.trim() || target.username;
    }
    if (data.email !== undefined) {
      updateFields['profile.email'] = data.email.trim();
    }

    if (data.newPassword && data.newPassword.length >= 6) {
      updateFields.passwordHash = await bcrypt.hash(data.newPassword, 12);
    }

    let nextParentIds: string[] | null = null;
    if (data.parentUserIds !== undefined) {
      nextParentIds = Array.from(
        new Set(data.parentUserIds.filter((pid) => pid && pid !== target._id))
      );
      updateFields.parentUserIds = nextParentIds;
    }
    if (data.isChild !== undefined) {
      updateFields.isChild = data.isChild;
      if (!data.isChild && data.parentUserIds === undefined) {
        updateFields.parentUserIds = [];
        nextParentIds = [];
      }
    } else if (nextParentIds !== null) {
      updateFields.isChild = nextParentIds.length > 0;
    }

    if (data.customRoleIds !== undefined) {
      updateFields.customRoleIds = Array.from(new Set(data.customRoleIds.filter(Boolean)));
    }

    await users.updateOne({ _id: target._id }, { $set: updateFields });

    // Selbstheilung: Falls das Konto als Kind markiert wurde, etwaige falsche Rueckverknuepfungen
    // (z. B. Kind hatte zuvor ein Elternteil als Kind ausgewaehlt) sofort bereinigen!
    const effectiveChildNow = Boolean(updateFields.isChild) || Boolean(nextParentIds && nextParentIds.length > 0);
    if (effectiveChildNow) {
      const healNow = new Date().toISOString();
      await users.updateMany(
        { parentUserIds: target._id },
        { $pull: { parentUserIds: target._id }, $set: { updatedAt: healNow } }
      );
      if (nextParentIds && nextParentIds.length > 0) {
        await users.updateMany(
          { _id: { $in: nextParentIds } },
          { $set: { isChild: false, updatedAt: healNow } }
        );
      }
    }

    if (data.active !== undefined && data.active !== target.active) {
      await recordActivity({
        action: data.active ? 'user_unlocked' : 'user_locked',
        actor: currentUser,
        targetUserId: target._id,
        targetUsername: target.username,
        details: data.active
          ? `Konto @${target.username} wurde entsperrt.`
          : `Konto @${target.username} wurde gesperrt.`,
      });
    } else {
      await recordActivity({
        action: 'user_updated',
        actor: currentUser,
        targetUserId: target._id,
        targetUsername: target.username,
        details: `Konto @${target.username} wurde aktualisiert${data.role && data.role !== target.role ? ` (neue Rolle: ${getRoleLabel(data.role)})` : ''}.`,
      });
    }

    const updated = await users.findOne({ _id: target._id });
    return NextResponse.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('PATCH /api/admin/users/[id] error:', err);
    return NextResponse.json({ error: 'Benutzer konnte nicht aktualisiert werden' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    if (!canFullManageUsers(currentUser.role)) {
      return NextResponse.json({ error: 'Nur Administratoren duerfen Benutzer loeschen.' }, { status: 403 });
    }

    const { id } = await context.params;
    if (id === currentUser._id) {
      return NextResponse.json(
        { error: 'Du kannst dein eigenes angemeldetes Admin-Konto nicht loeschen.' },
        { status: 400 }
      );
    }

    const { users, nodes, shares } = await getCollections();
    const target = await users.findOne({ _id: id });
    if (!target) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden' }, { status: 404 });
    }

    if (target.role === 'admin') {
      const otherAdmins = await users.countDocuments({
        role: 'admin',
        active: true,
        _id: { $ne: target._id },
      });
      if (otherAdmins === 0) {
        return NextResponse.json(
          { error: 'Der letzte Administrator kann nicht geloescht werden.' },
          { status: 400 }
        );
      }
    }

    const userFiles = await nodes.find({ ownerId: target._id, type: 'file' }).toArray();
    for (const file of userFiles) {
      await deleteFileFromDisk(file.storageKey);
    }

    if (target.profile.avatarUrl?.startsWith('/api/profile/avatar/')) {
      const avatarFile = target.profile.avatarUrl.split('/').pop();
      if (avatarFile) {
        try {
          await fs.unlink(getAvatarDiskPath(avatarFile));
        } catch {
          // ignorieren
        }
      }
    }

    await Promise.all([
      nodes.deleteMany({ ownerId: target._id }),
      shares.deleteMany({ $or: [{ ownerId: target._id }, { targetUserId: target._id }] }),
      users.deleteOne({ _id: target._id }),
    ]);

    await recordActivity({
      action: 'user_deleted',
      actor: currentUser,
      targetUserId: target._id,
      targetUsername: target.username,
      details: `Konto @${target.username} wurde geloescht.`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/admin/users/[id] error:', err);
    return NextResponse.json({ error: 'Benutzer konnte nicht geloescht werden' }, { status: 500 });
  }
}
