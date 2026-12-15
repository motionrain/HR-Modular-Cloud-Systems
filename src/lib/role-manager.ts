import crypto from 'crypto';
import { getDb } from '@/lib/db';
import {
  ALL_ROLES,
  canManagePonyPlan,
  canManageShifts,
  DEFAULT_SYSTEM_ROLE_STYLES,
  normalizeRoleHex,
} from '@/lib/roles';
import {
  CustomRoleDefinition,
  RoleManagerSettings,
  SystemRoleStyleConfig,
  UserRecord,
  UserRole,
} from '@/types';

export const ROLE_MANAGER_DOC_ID = 'role_manager';

interface StoredRoleManagerDoc {
  _id: 'role_manager';
  systemRoles?: Partial<Record<UserRole, Partial<SystemRoleStyleConfig>>>;
  customRoles?: CustomRoleDefinition[];
  updatedAt?: string;
  updatedBy?: string | null;
}

export async function getRoleManagerSettings(): Promise<RoleManagerSettings> {
  const db = await getDb();
  const col = db.collection<StoredRoleManagerDoc>('system_settings');
  const doc = await col.findOne({ _id: ROLE_MANAGER_DOC_ID });

  const systemRoles = {} as Record<UserRole, SystemRoleStyleConfig>;
  for (const r of ALL_ROLES) {
    const def = DEFAULT_SYSTEM_ROLE_STYLES[r];
    const saved = doc?.systemRoles?.[r];
    systemRoles[r] = {
      label: (saved?.label || '').trim() || def.label,
      colorHex: normalizeRoleHex(saved?.colorHex, def.colorHex),
    };
  }

  const customRoles: CustomRoleDefinition[] = Array.isArray(doc?.customRoles)
    ? doc!.customRoles
        .map((cr, idx) => ({
          id: String(cr.id || `role_${idx}`),
          name: String(cr.name || 'Rolle').trim(),
          colorHex: normalizeRoleHex(cr.colorHex, '#1473E6'),
          description: String(cr.description || '').trim(),
          showInChat: cr.showInChat !== false,
          canManageShifts: Boolean(cr.canManageShifts),
          canManagePonyPlan: Boolean(cr.canManagePonyPlan),
          order: typeof cr.order === 'number' ? cr.order : idx,
          createdAt: cr.createdAt || new Date().toISOString(),
        }))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de'))
    : [];

  return {
    systemRoles,
    customRoles,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || null,
  };
}

export async function saveRoleManagerSettings(
  next: {
    systemRoles: Record<UserRole, SystemRoleStyleConfig>;
    customRoles: CustomRoleDefinition[];
  },
  actorUsername: string
): Promise<RoleManagerSettings> {
  const db = await getDb();
  const col = db.collection<StoredRoleManagerDoc>('system_settings');
  const now = new Date().toISOString();

  const normalizedSystem = {} as Record<UserRole, SystemRoleStyleConfig>;
  for (const r of ALL_ROLES) {
    const def = DEFAULT_SYSTEM_ROLE_STYLES[r];
    normalizedSystem[r] = {
      label: (next.systemRoles[r]?.label || '').trim().slice(0, 40) || def.label,
      colorHex: normalizeRoleHex(next.systemRoles[r]?.colorHex, def.colorHex),
    };
  }

  const normalizedCustom: CustomRoleDefinition[] = next.customRoles.map((cr, idx) => ({
    id: (cr.id || crypto.randomUUID()).trim(),
    name: cr.name.trim().slice(0, 40),
    colorHex: normalizeRoleHex(cr.colorHex, '#1473E6'),
    description: (cr.description || '').trim().slice(0, 200),
    showInChat: cr.showInChat !== false,
    canManageShifts: Boolean(cr.canManageShifts),
    canManagePonyPlan: Boolean(cr.canManagePonyPlan),
    order: idx,
    createdAt: cr.createdAt || now,
  }));

  await col.updateOne(
    { _id: ROLE_MANAGER_DOC_ID },
    {
      $set: {
        _id: ROLE_MANAGER_DOC_ID,
        systemRoles: normalizedSystem,
        customRoles: normalizedCustom,
        updatedAt: now,
        updatedBy: actorUsername,
      },
    },
    { upsert: true }
  );

  return {
    systemRoles: normalizedSystem,
    customRoles: normalizedCustom,
    updatedAt: now,
    updatedBy: actorUsername,
  };
}

export function resolveUserCustomRoles(
  user: Pick<UserRecord, 'customRoleIds'>,
  settings: RoleManagerSettings
): CustomRoleDefinition[] {
  const ids = new Set(user.customRoleIds || []);
  if (ids.size === 0) return [];
  return settings.customRoles.filter((cr) => ids.has(cr.id));
}

export async function canUserManageShiftsEffective(
  user: Pick<UserRecord, 'role' | 'customRoleIds'>,
  settings?: RoleManagerSettings
): Promise<boolean> {
  if (canManageShifts(user.role)) return true;
  if (!user.customRoleIds || user.customRoleIds.length === 0) return false;
  const cfg = settings || (await getRoleManagerSettings());
  return resolveUserCustomRoles(user, cfg).some((cr) => cr.canManageShifts);
}

export async function canUserManagePonyPlanEffective(
  user: Pick<UserRecord, 'role' | 'customRoleIds'>,
  settings?: RoleManagerSettings
): Promise<boolean> {
  if (canManagePonyPlan(user.role)) return true;
  if (!user.customRoleIds || user.customRoleIds.length === 0) return false;
  const cfg = settings || (await getRoleManagerSettings());
  return resolveUserCustomRoles(user, cfg).some((cr) => cr.canManagePonyPlan);
}
