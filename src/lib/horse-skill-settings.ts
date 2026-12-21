import { getDb } from '@/lib/db';
import {
  DEFAULT_HORSE_SKILL_CONFIG,
  HORSE_SKILL_CONFIG_SCHEMA_VERSION,
  normalizeHorseSkillConfig,
} from '@/lib/horse-skills';
import { HorseSkillXpConfig } from '@/types';

export const HORSE_SKILL_SETTINGS_DOC_ID = 'horse_skill_settings';

interface StoredHorseSkillSettingsDoc extends HorseSkillXpConfig {
  _id: 'horse_skill_settings';
}

export async function getHorseSkillConfig(): Promise<HorseSkillXpConfig> {
  try {
    const db = await getDb();
    const col = db.collection<StoredHorseSkillSettingsDoc>('system_settings');
    const doc = await col.findOne({ _id: HORSE_SKILL_SETTINGS_DOC_ID });
    if (!doc || doc.schemaVersion !== HORSE_SKILL_CONFIG_SCHEMA_VERSION) {
      return { ...DEFAULT_HORSE_SKILL_CONFIG };
    }
    return normalizeHorseSkillConfig(doc);
  } catch (err) {
    console.error('getHorseSkillConfig error:', err);
    return { ...DEFAULT_HORSE_SKILL_CONFIG };
  }
}

export async function saveHorseSkillConfig(
  input: Partial<HorseSkillXpConfig>,
  actorName: string
): Promise<HorseSkillXpConfig> {
  const now = new Date().toISOString();
  const normalized = normalizeHorseSkillConfig({
    ...input,
    schemaVersion: HORSE_SKILL_CONFIG_SCHEMA_VERSION,
    updatedAt: now,
    updatedBy: actorName,
  });

  const db = await getDb();
  const col = db.collection<StoredHorseSkillSettingsDoc>('system_settings');
  await col.updateOne(
    { _id: HORSE_SKILL_SETTINGS_DOC_ID },
    {
      $set: {
        schemaVersion: HORSE_SKILL_CONFIG_SCHEMA_VERSION,
        activityXp: normalized.activityXp,
        moodBonusXp: normalized.moodBonusXp,
        levelBaseXp: normalized.levelBaseXp,
        levelStepXp: normalized.levelStepXp,
        maxXpPerSession: normalized.maxXpPerSession,
        updatedAt: now,
        updatedBy: actorName,
      },
    },
    { upsert: true }
  );

  return normalized;
}

export async function resetHorseSkillConfig(actorName: string): Promise<HorseSkillXpConfig> {
  return saveHorseSkillConfig(DEFAULT_HORSE_SKILL_CONFIG, actorName);
}
