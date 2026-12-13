import { getCollections } from '@/lib/db';
import { SystemSummary } from '@/types';

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function getSystemSummary(userId: string): Promise<SystemSummary> {
  const {
    users,
    nodes,
    shares,
    channels,
    calendarEvents,
    taskBoards,
    taskCards,
    shifts,
    mailMessages,
  } = await getCollections();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTodayIso = startOfToday.toISOString();

  const [
    totalUsers,
    totalFiles,
    totalFolders,
    totalShares,
    totalChannels,
    upcomingEvents,
    boards,
    unreadMails,
    upcomingShifts,
  ] = await Promise.all([
    users.countDocuments({ active: true }),
    nodes.countDocuments({ ownerId: userId, type: 'file' }),
    nodes.countDocuments({ ownerId: userId, type: 'folder' }),
    shares.countDocuments({ $or: [{ ownerId: userId }, { targetUserId: userId }] }),
    channels.countDocuments({ $or: [{ isPublic: true }, { members: userId }] }),
    calendarEvents.countDocuments({ endDate: { $gte: startOfTodayIso } }),
    taskBoards.find({}).toArray(),
    mailMessages.countDocuments({ ownerId: userId, folder: 'inbox', read: false }),
    shifts.countDocuments({ date: { $gte: todayYmd() } }),
  ]);

  const doneColumnIds = new Set<string>(['done']);
  for (const b of boards) {
    for (const col of b.columns || []) {
      if (
        col.id.toLowerCase() === 'done' ||
        /^(erledigt|done|fertig|abgeschlossen)$/i.test(col.title.trim())
      ) {
        doneColumnIds.add(col.id);
      }
    }
  }

  const openTasks = await taskCards.countDocuments({
    columnId: { $nin: Array.from(doneColumnIds) },
  });

  return {
    totalUsers,
    totalFiles,
    totalFolders,
    totalShares,
    totalChannels,
    upcomingEvents,
    openTasks,
    unreadMails,
    upcomingShifts,
  };
}
