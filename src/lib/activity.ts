import crypto from 'crypto';
import { getCollections } from '@/lib/db';
import { ActivityAction, ActivityLogRecord, UserRecord } from '@/types';

export async function recordActivity(params: {
  action: ActivityAction;
  actor: Pick<UserRecord, '_id' | 'username' | 'role' | 'profile'>;
  targetUserId?: string | null;
  targetUsername?: string | null;
  details: string;
}) {
  try {
    const { activityLogs } = await getCollections();
    const entry: ActivityLogRecord = {
      _id: crypto.randomUUID(),
      action: params.action,
      actorId: params.actor._id,
      actorUsername: params.actor.username,
      actorDisplayName: params.actor.profile?.displayName || params.actor.username,
      actorRole: params.actor.role,
      targetUserId: params.targetUserId ?? null,
      targetUsername: params.targetUsername ?? null,
      details: params.details,
      createdAt: new Date().toISOString(),
    };
    await activityLogs.insertOne(entry);
  } catch (err) {
    console.error('recordActivity failed:', err);
  }
}
