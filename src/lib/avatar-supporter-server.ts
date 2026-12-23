import { getDb } from '@/lib/db';
import { AvatarEffectSupporterSettings } from '@/types';
import { normalizeSupporterSettings } from '@/lib/avatar-effects';

export const SUPPORTER_SETTINGS_DOC_ID = 'avatar_effect_supporter_settings';

interface StoredSupporterDoc extends Partial<AvatarEffectSupporterSettings> {
  _id: 'avatar_effect_supporter_settings';
}

export async function getSupporterSettings(): Promise<AvatarEffectSupporterSettings> {
  try {
    const db = await getDb();
    const col = db.collection<StoredSupporterDoc>('system_settings');
    const doc = await col.findOne({ _id: SUPPORTER_SETTINGS_DOC_ID });
    return normalizeSupporterSettings(doc);
  } catch (err) {
    console.error('getSupporterSettings error:', err);
    return normalizeSupporterSettings(null);
  }
}

export async function saveSupporterSettings(
  input: Partial<AvatarEffectSupporterSettings>,
  actorName: string
): Promise<AvatarEffectSupporterSettings> {
  const db = await getDb();
  const col = db.collection<StoredSupporterDoc>('system_settings');
  const existing = await col.findOne({ _id: SUPPORTER_SETTINGS_DOC_ID });
  const merged = normalizeSupporterSettings({
    ...(existing || {}),
    ...input,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName,
  });

  await col.updateOne(
    { _id: SUPPORTER_SETTINGS_DOC_ID },
    {
      $set: {
        enabled: merged.enabled,
        paypalUrl: merged.paypalUrl,
        suggestedAmount: merged.suggestedAmount,
        headline: merged.headline,
        description: merged.description,
        updatedAt: merged.updatedAt,
        updatedBy: merged.updatedBy,
      },
    },
    { upsert: true }
  );

  return merged;
}
