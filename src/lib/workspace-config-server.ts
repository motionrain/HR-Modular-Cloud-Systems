import { getDb } from '@/lib/db';
import {
  DEFAULT_WORKSPACE_CONFIG,
  normalizeWorkspaceConfig,
} from '@/lib/workspace-config';
import { WorkspaceCustomizationConfig } from '@/types';

export const WORKSPACE_CONFIG_DOC_ID = 'workspace_customization';

interface StoredWorkspaceDoc extends WorkspaceCustomizationConfig {
  _id: 'workspace_customization';
}

export async function getWorkspaceConfig(): Promise<WorkspaceCustomizationConfig> {
  try {
    const db = await getDb();
    const col = db.collection<StoredWorkspaceDoc>('system_settings');
    const doc = await col.findOne({ _id: WORKSPACE_CONFIG_DOC_ID });
    if (!doc) return normalizeWorkspaceConfig(DEFAULT_WORKSPACE_CONFIG);
    return normalizeWorkspaceConfig(doc);
  } catch (err) {
    console.error('getWorkspaceConfig error:', err);
    return normalizeWorkspaceConfig(DEFAULT_WORKSPACE_CONFIG);
  }
}

export async function saveWorkspaceConfig(
  input: Partial<WorkspaceCustomizationConfig>,
  actorName: string
): Promise<WorkspaceCustomizationConfig> {
  const now = new Date().toISOString();
  const normalized = normalizeWorkspaceConfig({
    ...input,
    updatedAt: now,
    updatedBy: actorName,
  });

  const db = await getDb();
  const col = db.collection<StoredWorkspaceDoc>('system_settings');
  await col.updateOne(
    { _id: WORKSPACE_CONFIG_DOC_ID },
    {
      $set: {
        presetId: normalized.presetId ?? null,
        defaultModule: normalized.defaultModule,
        menuItems: normalized.menuItems,
        texts: normalized.texts,
        updatedAt: now,
        updatedBy: actorName,
      },
    },
    { upsert: true }
  );

  return normalized;
}

export async function resetWorkspaceConfig(
  actorName: string
): Promise<WorkspaceCustomizationConfig> {
  return saveWorkspaceConfig(DEFAULT_WORKSPACE_CONFIG, actorName);
}
