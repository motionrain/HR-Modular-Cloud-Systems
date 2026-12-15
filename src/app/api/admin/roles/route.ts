import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { recordActivity } from '@/lib/activity';
import { DEFAULT_SYSTEM_ROLE_STYLES, normalizeRoleHex } from '@/lib/roles';
import { getRoleManagerSettings, saveRoleManagerSettings } from '@/lib/role-manager';
import { UserRole } from '@/types';

export const dynamic = 'force-dynamic';

const hexSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Bitte eine gueltige Hex-Farbe (#RRGGBB) waehlen.');

const systemRolePatchSchema = z.object({
  action: z.literal('update_system_roles'),
  systemRoles: z.object({
    admin: z.object({ label: z.string().min(1).max(40), colorHex: hexSchema }),
    manager: z.object({ label: z.string().min(1).max(40), colorHex: hexSchema }),
    verwaltung: z.object({ label: z.string().min(1).max(40), colorHex: hexSchema }),
    user: z.object({ label: z.string().min(1).max(40), colorHex: hexSchema }),
  }),
});

const resetSystemColorsSchema = z.object({
  action: z.literal('reset_system_roles'),
});

const createCustomRoleSchema = z.object({
  action: z.literal('create_custom_role'),
  name: z.string().trim().min(1, 'Bitte mindestens 1 Zeichen oder Emoji eingeben').max(40),
  colorHex: hexSchema,
  description: z.string().max(200).optional().default(''),
  showInChat: z.boolean().optional().default(true),
  canManageShifts: z.boolean().optional().default(false),
  canManagePonyPlan: z.boolean().optional().default(false),
  memberIds: z.array(z.string()).optional().default([]),
});

const updateCustomRoleSchema = z.object({
  action: z.literal('update_custom_role'),
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Bitte mindestens 1 Zeichen oder Emoji eingeben').max(40).optional(),
  colorHex: hexSchema.optional(),
  description: z.string().max(200).optional(),
  showInChat: z.boolean().optional(),
  canManageShifts: z.boolean().optional(),
  canManagePonyPlan: z.boolean().optional(),
});

const deleteCustomRoleSchema = z.object({
  action: z.literal('delete_custom_role'),
  id: z.string().min(1),
});

const setRoleMembersSchema = z.object({
  action: z.literal('set_role_members'),
  roleId: z.string().min(1),
  memberIds: z.array(z.string()),
});

const patchBodySchema = z.discriminatedUnion('action', [
  systemRolePatchSchema,
  resetSystemColorsSchema,
  createCustomRoleSchema,
  updateCustomRoleSchema,
  deleteCustomRoleSchema,
  setRoleMembersSchema,
]);

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const settings = await getRoleManagerSettings();
    return NextResponse.json(
      { settings, canManage: user.role === 'admin' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/admin/roles error:', err);
    return NextResponse.json({ error: 'Rollen konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Rollen und Rollenfarben aendern.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = patchBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Rollendaten.' },
        { status: 400 }
      );
    }

    const current = await getRoleManagerSettings();
    const { users } = await getCollections();
    const data = parsed.data;

    if (data.action === 'update_system_roles') {
      const updated = await saveRoleManagerSettings(
        {
          systemRoles: data.systemRoles,
          customRoles: current.customRoles,
        },
        user.username
      );
      await recordActivity({
        action: 'roles_updated',
        actor: user,
        details: 'System-Rollenfarben und Bezeichnungen im Rollenmanager aktualisiert.',
      });
      return NextResponse.json({ settings: updated });
    }

    if (data.action === 'reset_system_roles') {
      const resetMap = {
        admin: { ...DEFAULT_SYSTEM_ROLE_STYLES.admin },
        manager: { ...DEFAULT_SYSTEM_ROLE_STYLES.manager },
        verwaltung: { ...DEFAULT_SYSTEM_ROLE_STYLES.verwaltung },
        user: { ...DEFAULT_SYSTEM_ROLE_STYLES.user },
      } as Record<UserRole, { label: string; colorHex: string }>;
      const updated = await saveRoleManagerSettings(
        {
          systemRoles: resetMap,
          customRoles: current.customRoles,
        },
        user.username
      );
      await recordActivity({
        action: 'roles_updated',
        actor: user,
        details: 'System-Rollenfarben auf kontrastreiche Standardfarben zurueckgesetzt.',
      });
      return NextResponse.json({ settings: updated });
    }

    if (data.action === 'create_custom_role') {
      const nameClean = data.name.trim();
      if (current.customRoles.some((r) => r.name.toLowerCase() === nameClean.toLowerCase())) {
        return NextResponse.json(
          { error: `Eine Rolle mit dem Namen „${nameClean}“ existiert bereits.` },
          { status: 409 }
        );
      }
      const newId = `role_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const nextCustom = [
        ...current.customRoles,
        {
          id: newId,
          name: nameClean,
          colorHex: normalizeRoleHex(data.colorHex, '#1473E6'),
          description: data.description.trim(),
          showInChat: data.showInChat,
          canManageShifts: data.canManageShifts,
          canManagePonyPlan: data.canManagePonyPlan,
          order: current.customRoles.length,
          createdAt: now,
        },
      ];
      const updated = await saveRoleManagerSettings(
        { systemRoles: current.systemRoles, customRoles: nextCustom },
        user.username
      );

      if (data.memberIds.length > 0) {
        await users.updateMany(
          { _id: { $in: data.memberIds } },
          { $addToSet: { customRoleIds: newId }, $set: { updatedAt: now } }
        );
      }

      await recordActivity({
        action: 'roles_updated',
        actor: user,
        details: `Neue Zusatz-Rolle „${nameClean}“ angelegt (${data.memberIds.length} Mitglieder zugewiesen).`,
      });
      return NextResponse.json({ settings: updated, createdRoleId: newId }, { status: 201 });
    }

    if (data.action === 'update_custom_role') {
      const idx = current.customRoles.findIndex((r) => r.id === data.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Zusatz-Rolle nicht gefunden.' }, { status: 404 });
      }
      const existing = current.customRoles[idx];
      const nextName = (data.name ?? existing.name).trim();
      if (
        current.customRoles.some(
          (r) => r.id !== data.id && r.name.toLowerCase() === nextName.toLowerCase()
        )
      ) {
        return NextResponse.json(
          { error: `Eine andere Rolle heisst bereits „${nextName}“.` },
          { status: 409 }
        );
      }
      const nextCustom = [...current.customRoles];
      nextCustom[idx] = {
        ...existing,
        name: nextName,
        colorHex: data.colorHex ? normalizeRoleHex(data.colorHex, existing.colorHex) : existing.colorHex,
        description: data.description !== undefined ? data.description.trim() : existing.description,
        showInChat: data.showInChat !== undefined ? data.showInChat : existing.showInChat,
        canManageShifts:
          data.canManageShifts !== undefined ? data.canManageShifts : existing.canManageShifts,
        canManagePonyPlan:
          data.canManagePonyPlan !== undefined
            ? data.canManagePonyPlan
            : existing.canManagePonyPlan,
      };
      const updated = await saveRoleManagerSettings(
        { systemRoles: current.systemRoles, customRoles: nextCustom },
        user.username
      );
      await recordActivity({
        action: 'roles_updated',
        actor: user,
        details: `Zusatz-Rolle „${nextName}“ aktualisiert.`,
      });
      return NextResponse.json({ settings: updated });
    }

    if (data.action === 'delete_custom_role') {
      const target = current.customRoles.find((r) => r.id === data.id);
      if (!target) {
        return NextResponse.json({ error: 'Zusatz-Rolle nicht gefunden.' }, { status: 404 });
      }
      const nextCustom = current.customRoles.filter((r) => r.id !== data.id);
      const updated = await saveRoleManagerSettings(
        { systemRoles: current.systemRoles, customRoles: nextCustom },
        user.username
      );
      await users.updateMany(
        { customRoleIds: data.id },
        { $pull: { customRoleIds: data.id }, $set: { updatedAt: new Date().toISOString() } }
      );
      await recordActivity({
        action: 'roles_updated',
        actor: user,
        details: `Zusatz-Rolle „${target.name}“ geloescht und bei allen Benutzern entfernt.`,
      });
      return NextResponse.json({ settings: updated });
    }

    // set_role_members
    const roleObj = current.customRoles.find((r) => r.id === data.roleId);
    if (!roleObj) {
      return NextResponse.json({ error: 'Zusatz-Rolle nicht gefunden.' }, { status: 404 });
    }
    const now = new Date().toISOString();
    const desiredIds = Array.from(new Set(data.memberIds.filter(Boolean)));

    await users.updateMany(
      { customRoleIds: data.roleId, _id: { $nin: desiredIds } },
      { $pull: { customRoleIds: data.roleId }, $set: { updatedAt: now } }
    );
    if (desiredIds.length > 0) {
      await users.updateMany(
        { _id: { $in: desiredIds } },
        { $addToSet: { customRoleIds: data.roleId }, $set: { updatedAt: now } }
      );
    }

    await recordActivity({
      action: 'roles_updated',
      actor: user,
      details: `Mitglieder der Rolle „${roleObj.name}“ aktualisiert (${desiredIds.length} Personen).`,
    });

    return NextResponse.json({ settings: current, memberCount: desiredIds.length });
  } catch (err) {
    console.error('PATCH /api/admin/roles error:', err);
    return NextResponse.json({ error: 'Rollen konnten nicht gespeichert werden.' }, { status: 500 });
  }
}
