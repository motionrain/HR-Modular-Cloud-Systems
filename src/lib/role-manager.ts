import crypto from 'crypto';
import { getDb } from '@/lib/db';
import {
  ALL_ROLES,
  DEFAULT_SYSTEM_ROLE_POLICIES,
  DEFAULT_SYSTEM_ROLE_STYLES,
  DEVELOPER_ONLY_ADMIN_TABS,
  EffectiveUserPermissions,
  FULL_CAPABILITIES,
  normalizeCapabilities,
  normalizeRoleHex,
  resolveEffectivePermissions,
} from '@/lib/roles';
import {
  AdminSectionId,
  CustomRoleDefinition,
  ModuleId,
  RoleCapabilities,
  RoleManagerSettings,
  SystemRolePolicy,
  SystemRoleStyleConfig,
  UserRecord,
  UserRole,
} from '@/types';

export const ROLE_MANAGER_DOC_ID = 'role_manager';

interface StoredRoleManagerDoc {
  _id: 'role_manager';
  systemRoles?: Partial<Record<UserRole, Partial<SystemRoleStyleConfig>>>;
  rolePolicies?: Partial<Record<UserRole, Partial<SystemRolePolicy>>>;
  customRoles?: CustomRoleDefinition[];
  updatedAt?: string;
  updatedBy?: string | null;
}

function normalizePoliciesRecord(
  raw?: Partial<Record<UserRole, Partial<SystemRolePolicy>>> | null
): Record<UserRole, SystemRolePolicy> {
  const out = {} as Record<UserRole, SystemRolePolicy>;
  for (const r of ALL_ROLES) {
    const def = DEFAULT_SYSTEM_ROLE_POLICIES[r];
    if (r === 'admin') {
      out.admin = {
        capabilities: { ...FULL_CAPABILITIES },
        hiddenModules: [],
        hiddenAdminTabs: [],
        lockTheme: false,
      };
      continue;
    }
    const saved = raw?.[r];
    const hiddenModules = Array.isArray(saved?.hiddenModules)
      ? (saved!.hiddenModules.filter((m) => m !== 'profile') as ModuleId[])
      : [...def.hiddenModules];
    const hiddenAdminTabs = Array.from(
      new Set<AdminSectionId>([
        ...DEVELOPER_ONLY_ADMIN_TABS,
        ...(Array.isArray(saved?.hiddenAdminTabs)
          ? (saved!.hiddenAdminTabs as AdminSectionId[])
          : def.hiddenAdminTabs),
      ])
    );
    out[r] = {
      capabilities: normalizeCapabilities(saved?.capabilities, def.capabilities),
      hiddenModules,
      hiddenAdminTabs,
      lockTheme: typeof saved?.lockTheme === 'boolean' ? saved.lockTheme : def.lockTheme,
    };
  }
  return out;
}

function normalizeCustomCapabilities(
  raw?: Partial<RoleCapabilities> | null,
  legacyShifts = false,
  legacyPony = false
): Partial<RoleCapabilities> {
  const out: Partial<RoleCapabilities> = {};
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(FULL_CAPABILITIES) as Array<keyof RoleCapabilities>) {
      if (raw[key] === true) {
        out[key] = true;
      }
    }
  }
  if (legacyShifts) out.canManageShifts = true;
  if (legacyPony) out.canManagePonyPlan = true;
  return out;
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

  const rolePolicies = normalizePoliciesRecord(doc?.rolePolicies);

  const customRoles: CustomRoleDefinition[] = Array.isArray(doc?.customRoles)
    ? doc!.customRoles
        .map((cr, idx) => {
          const caps = normalizeCustomCapabilities(
            cr.capabilities,
            Boolean(cr.canManageShifts),
            Boolean(cr.canManagePonyPlan)
          );
          return {
            id: String(cr.id || `role_${idx}`),
            name: String(cr.name || 'Rolle').trim(),
            colorHex: normalizeRoleHex(cr.colorHex, '#1473E6'),
            description: String(cr.description || '').trim(),
            showInChat: cr.showInChat !== false,
            canManageShifts: Boolean(caps.canManageShifts),
            canManagePonyPlan: Boolean(caps.canManagePonyPlan),
            capabilities: caps,
            order: typeof cr.order === 'number' ? cr.order : idx,
            createdAt: cr.createdAt || new Date().toISOString(),
          };
        })
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de'))
    : [];

  return {
    systemRoles,
    rolePolicies,
    customRoles,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || null,
  };
}

export async function saveRoleManagerSettings(
  next: {
    systemRoles: Record<UserRole, SystemRoleStyleConfig>;
    rolePolicies?: Record<UserRole, SystemRolePolicy>;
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

  const normalizedPolicies = normalizePoliciesRecord(next.rolePolicies);

  const normalizedCustom: CustomRoleDefinition[] = next.customRoles.map((cr, idx) => {
    const caps = normalizeCustomCapabilities(
      cr.capabilities,
      Boolean(cr.canManageShifts),
      Boolean(cr.canManagePonyPlan)
    );
    return {
      id: (cr.id || crypto.randomUUID()).trim(),
      name: cr.name.trim().slice(0, 40),
      colorHex: normalizeRoleHex(cr.colorHex, '#1473E6'),
      description: (cr.description || '').trim().slice(0, 200),
      showInChat: cr.showInChat !== false,
      canManageShifts: Boolean(caps.canManageShifts),
      canManagePonyPlan: Boolean(caps.canManagePonyPlan),
      capabilities: caps,
      order: idx,
      createdAt: cr.createdAt || now,
    };
  });

  await col.updateOne(
    { _id: ROLE_MANAGER_DOC_ID },
    {
      $set: {
        _id: ROLE_MANAGER_DOC_ID,
        systemRoles: normalizedSystem,
        rolePolicies: normalizedPolicies,
        customRoles: normalizedCustom,
        updatedAt: now,
        updatedBy: actorUsername,
      },
    },
    { upsert: true }
  );

  return {
    systemRoles: normalizedSystem,
    rolePolicies: normalizedPolicies,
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

export async function getEffectivePermissionsForUser(
  user: Pick<UserRecord, '_id' | 'role' | 'customRoleIds' | 'permissions'>,
  settings?: RoleManagerSettings
): Promise<EffectiveUserPermissions> {
  if (user.role === 'admin') {
    return resolveEffectivePermissions(user, settings);
  }
  const cfg = settings || (await getRoleManagerSettings());
  return resolveEffectivePermissions(user, cfg);
}

export async function canUserManageShiftsEffective(
  user: Pick<UserRecord, '_id' | 'role' | 'customRoleIds' | 'permissions'>,
  settings?: RoleManagerSettings
): Promise<boolean> {
  const eff = await getEffectivePermissionsForUser(user, settings);
  return eff.capabilities.canManageShifts;
}

export async function canUserManagePonyPlanEffective(
  user: Pick<UserRecord, '_id' | 'role' | 'customRoleIds' | 'permissions'>,
  settings?: RoleManagerSettings
): Promise<boolean> {
  const eff = await getEffectivePermissionsForUser(user, settings);
  return eff.capabilities.canManagePonyPlan;
}
