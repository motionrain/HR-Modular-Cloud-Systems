import {
  CalendarColor,
  CalendarEventRecord,
  TaskBoardColumn,
  TaskBoardRecord,
  TaskCardRecord,
  TaskPriority,
  UserRecord,
} from '@/types';

const DONE_COL_REGEX = /^(erledigt|done|fertig|abgeschlossen)$/i;
const ARCHIVE_COL_REGEX = /(archiv|archive)/i;

export function isTaskColumnDone(col?: Pick<TaskBoardColumn, 'id' | 'title'> | null): boolean {
  if (!col) return false;
  return col.id.toLowerCase() === 'done' || DONE_COL_REGEX.test(col.title.trim());
}

export function isTaskColumnArchived(col?: Pick<TaskBoardColumn, 'id' | 'title'> | null): boolean {
  if (!col) return false;
  return ARCHIVE_COL_REGEX.test(col.title.trim()) || ARCHIVE_COL_REGEX.test(col.id.trim());
}

function colorForTask(priority: TaskPriority, isDone: boolean): CalendarColor {
  if (isDone) return 'emerald';
  if (priority === 'urgent') return 'rose';
  if (priority === 'high') return 'amber';
  if (priority === 'medium') return 'violet';
  return 'slate';
}

function normalizeDateToMiddayIso(rawIso: string): string {
  const ymdMatch = rawIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T12:00:00.000Z`;
  }
  const d = new Date(rawIso);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}T12:00:00.000Z`;
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}T12:00:00.000Z`;
}

export function buildTaskCalendarEvents(params: {
  cards: TaskCardRecord[];
  boards: TaskBoardRecord[];
  users: Array<Pick<UserRecord, '_id' | 'username' | 'profile'>>;
  includeWithoutDueDate?: boolean;
}): CalendarEventRecord[] {
  const { cards, boards, users, includeWithoutDueDate = true } = params;
  const boardMap = new Map(boards.map((b) => [b._id, b]));
  const userNameMap = new Map(
    users.map((u) => [u._id, u.profile?.displayName || u.username])
  );

  const out: CalendarEventRecord[] = [];

  for (const card of cards) {
    const board = boardMap.get(card.boardId) || null;
    const col = board?.columns?.find((c) => c.id === card.columnId) || null;
    const isArchived = isTaskColumnArchived(col);
    const hasDueDate = Boolean(card.dueDate && card.dueDate.trim().length > 0);

    // Archivierte Karten ohne Fälligkeitsdatum nicht im Kalender anzeigen
    if (isArchived && !hasDueDate) continue;
    if (!hasDueDate && !includeWithoutDueDate) continue;

    const isDone = isTaskColumnDone(col);
    const anchorIso = normalizeDateToMiddayIso(hasDueDate ? card.dueDate! : card.createdAt);

    const checklist = card.checklist || [];
    const checklistDone = checklist.filter((i) => i.done).length;
    const assignees = (card.assigneeIds || [])
      .map((uid) => userNameMap.get(uid))
      .filter((n): n is string => Boolean(n));

    const colTitle = col?.title || 'Aufgabe';
    const boardName = board?.name || 'Aufgaben-Board';

    out.push({
      _id: `task_${card._id}`,
      title: card.title,
      description: card.description || '',
      location: `${boardName} • ${colTitle}`,
      startDate: anchorIso,
      endDate: anchorIso,
      allDay: true,
      color: colorForTask(card.priority, isDone),
      category: `Aufgabe • ${colTitle}`,
      sourceShiftEventId: null,
      sourceTaskCardId: card._id,
      sourceTaskBoardId: card.boardId,
      sourceTaskBoardName: boardName,
      sourceTaskColumnId: card.columnId,
      sourceTaskColumnTitle: colTitle,
      sourceTaskPriority: card.priority,
      sourceTaskDone: isDone,
      sourceTaskHasDueDate: hasDueDate,
      sourceTaskChecklistDone: checklistDone,
      sourceTaskChecklistTotal: checklist.length,
      sourceTaskAssignees: assignees,
      sourceTaskLabels: card.labels || [],
      createdBy: card.createdBy,
      createdByName: card.createdByName || userNameMap.get(card.createdBy) || 'Team',
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
    });
  }

  return out;
}
