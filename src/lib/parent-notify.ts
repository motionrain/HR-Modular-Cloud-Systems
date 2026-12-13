import crypto from 'crypto';
import { getCollections } from '@/lib/db';
import { UserRecord } from '@/types';

export async function notifyParentsDirectChat(params: {
  child: UserRecord;
  text: string;
}): Promise<void> {
  const parentIds = Array.from(new Set((params.child.parentUserIds || []).filter(Boolean)));
  if (parentIds.length === 0) return;

  try {
    const { users, channels, messages } = await getCollections();
    const parents = await users
      .find({ _id: { $in: parentIds }, active: true })
      .toArray();
    if (parents.length === 0) return;

    const now = new Date().toISOString();
    const childDisplay = params.child.profile.displayName || params.child.username;

    for (const parent of parents) {
      if (parent._id === params.child._id) continue;
      let dm = await channels.findOne({
        isDirect: true,
        members: { $all: [params.child._id, parent._id], $size: 2 },
      });

      if (!dm) {
        const parentDisplay = parent.profile.displayName || parent.username;
        dm = {
          _id: crypto.randomUUID(),
          name: `${childDisplay} & ${parentDisplay}`,
          description: 'Eltern-Kind-Benachrichtigungen & Freigaben',
          isDirect: true,
          members: [params.child._id, parent._id],
          isPublic: false,
          createdBy: params.child._id,
          createdAt: now,
        };
        await channels.insertOne(dm);
      }

      await messages.insertOne({
        _id: crypto.randomUUID(),
        channelId: dm._id,
        senderId: params.child._id,
        senderUsername: params.child.username,
        senderDisplayName: childDisplay,
        senderAvatarUrl: params.child.profile.avatarUrl || null,
        content: params.text,
        createdAt: now,
      });
    }
  } catch (err) {
    console.error('notifyParentsDirectChat error:', err);
  }
}
