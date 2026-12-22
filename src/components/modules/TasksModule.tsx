'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  X,
  Calendar,
  CheckSquare,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  GripVertical,
  FolderPlus,
  UserCheck,
  MoveRight,
} from 'lucide-react';
import {
  PublicUser,
  TaskBoardRecord,
  TaskCardRecord,
  TaskChecklistItem,
  TaskPriority,
} from '@/types';
import { getInitials } from '@/lib/format';
import { IconKanban } from '@/components/icons/HRIcons';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';

interface MemberOption {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  low: {
    label: 'Niedrig',
    cls: 'bg-[#D8D8D8] text-[#333333] dark:bg-[#444444] dark:text-[#D5D5D5]',
  },
  medium: {
    label: 'Mittel',
    cls: 'bg-[#D8E8FD] text-[#0d66d0] dark:bg-[#1E3A5F] dark:text-[#84B8F8]',
  },
  high: {
    label: 'Hoch',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  urgent: {
    label: 'Dringend',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export function TasksModule({
  user,
  initialTaskTarget = null,
  onClearInitialTaskTarget,
}: {
  user: PublicUser;
  initialTaskTarget?: { boardId: string; cardId: string } | null;
  onClearInitialTaskTarget?: () => void;
}) {
  const [boards, setBoards] = useState<TaskBoardRecord[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [mobileColId, setMobileColId] = useState<string | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  const [cards, setCards] = useState<TaskCardRecord[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [addingColId, setAddingColId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDueDate, setQuickDueDate] = useState('');
  const [addingColumn, setAddingColumn] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [addingBoard, setAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  const [selectedCard, setSelectedCard] = useState<TaskCardRecord | null>(null);
  const [editColumnId, setEditColumnId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editLabelsInput, setEditLabelsInput] = useState('');
  const [editAssignees, setEditAssignees] = useState<string[]>([]);
  const [editChecklist, setEditChecklist] = useState<TaskChecklistItem[]>([]);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/tasks/boards', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const bList: TaskBoardRecord[] = json.boards || [];
      setBoards(bList);
      setCards(json.cards || []);
      setMembers(json.members || []);
      if (bList.length > 0) {
        setActiveBoardId((prev) =>
          prev && bList.some((b) => b._id === prev) ? prev : bList[0]._id
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const unsubRealtime = subscribeRealtimeTopics(
      ['tasks'],
      () => void loadData(true),
      180
    );
    return () => unsubRealtime();
  }, [loadData]);

  const activeBoard = useMemo(
    () => boards.find((b) => b._id === activeBoardId) || null,
    [boards, activeBoardId]
  );

  // Aktive Mobile-Spalte immer gueltig halten
  useEffect(() => {
    if (!activeBoard || activeBoard.columns.length === 0) return;
    setMobileColId((prev) =>
      prev && activeBoard.columns.some((c) => c.id === prev)
        ? prev
        : activeBoard.columns[0].id
    );
  }, [activeBoard]);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m._id, m])),
    [members]
  );

  const boardCards = useMemo(() => {
    if (!activeBoard) return [];
    return cards.filter((c) => {
      if (c.boardId !== activeBoard._id) return false;
      if (onlyMine && !(c.assigneeIds || []).includes(user._id)) return false;
      return true;
    });
  }, [activeBoard, cards, onlyMine, user._id]);

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    const res = await fetch('/api/tasks/boards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newBoardName.trim() }),
    });
    if (res.ok) {
      const json = await res.json();
      setNewBoardName('');
      setAddingBoard(false);
      await loadData();
      setActiveBoardId(json.board._id);
    }
  };

  const handleAddColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBoard || !newColTitle.trim()) return;
    const res = await fetch(`/api/tasks/boards/${encodeURIComponent(activeBoard._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addColumnTitle: newColTitle.trim() }),
    });
    if (res.ok) {
      const json = await res.json();
      setNewColTitle('');
      setAddingColumn(false);
      await loadData();
      const addedCol = json.board?.columns?.[json.board.columns.length - 1];
      if (addedCol?.id) setMobileColId(addedCol.id);
    }
  };

  const handleRemoveColumn = async (colId: string, colTitle: string) => {
    if (!activeBoard) return;
    if (
      !window.confirm(
        `Spalte „${colTitle}“ entfernen? Karten werden in die erste Spalte verschoben.`
      )
    ) {
      return;
    }
    await fetch(`/api/tasks/boards/${encodeURIComponent(activeBoard._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeColumnId: colId }),
    });
    await loadData();
  };

  const handleQuickAddCard = async (e: React.FormEvent, columnId: string) => {
    e.preventDefault();
    if (!activeBoard || !quickTitle.trim()) return;
    const res = await fetch('/api/tasks/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        boardId: activeBoard._id,
        columnId,
        title: quickTitle.trim(),
        dueDate: quickDueDate ? `${quickDueDate}T12:00:00.000Z` : null,
        assigneeIds: [user._id],
      }),
    });
    if (res.ok) {
      setQuickTitle('');
      setQuickDueDate('');
      setAddingColId(null);
      await loadData();
    }
  };

  const moveCardToColumn = async (cardId: string, targetColumnId: string) => {
    const existing = cards.find((c) => c._id === cardId);
    if (!existing || existing.columnId === targetColumnId) return;
    setCards((prev) =>
      prev.map((c) => (c._id === cardId ? { ...c, columnId: targetColumnId } : c))
    );
    await fetch(`/api/tasks/cards/${encodeURIComponent(cardId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columnId: targetColumnId }),
    });
  };

  const openCardModal = useCallback((card: TaskCardRecord) => {
    setSelectedCard(card);
    setEditColumnId(card.columnId);
    setEditTitle(card.title);
    setEditDesc(card.description);
    setEditPriority(card.priority);
    setEditDueDate(card.dueDate ? card.dueDate.slice(0, 10) : '');
    setEditLabelsInput((card.labels || []).join(', '));
    setEditAssignees(card.assigneeIds || []);
    setEditChecklist(card.checklist || []);
    setNewCheckItem('');
  }, []);

  useEffect(() => {
    if (!initialTaskTarget || loading) return;
    if (initialTaskTarget.boardId && boards.some((b) => b._id === initialTaskTarget.boardId)) {
      setActiveBoardId(initialTaskTarget.boardId);
    }
    const targetCard = cards.find((c) => c._id === initialTaskTarget.cardId);
    if (targetCard) {
      openCardModal(targetCard);
      onClearInitialTaskTarget?.();
    }
  }, [initialTaskTarget, loading, boards, cards, openCardModal, onClearInitialTaskTarget]);

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard || !editTitle.trim()) return;
    setSavingCard(true);
    try {
      const labels = editLabelsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/tasks/cards/${encodeURIComponent(selectedCard._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          columnId: editColumnId || selectedCard.columnId,
          title: editTitle.trim(),
          description: editDesc,
          priority: editPriority,
          dueDate: editDueDate ? `${editDueDate}T12:00:00.000Z` : null,
          labels,
          assigneeIds: editAssignees,
          checklist: editChecklist,
        }),
      });
      if (res.ok) {
        setSelectedCard(null);
        await loadData();
      }
    } finally {
      setSavingCard(false);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!window.confirm('Aufgabe wirklich löschen?')) return;
    await fetch(`/api/tasks/cards/${encodeURIComponent(cardId)}`, { method: 'DELETE' });
    setSelectedCard(null);
    await loadData();
  };

  const addChecklistItem = () => {
    if (!newCheckItem.trim()) return;
    setEditChecklist((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: newCheckItem.trim(),
        done: false,
      },
    ]);
    setNewCheckItem('');
  };

  const activeMobileColIdx = activeBoard
    ? Math.max(
        0,
        activeBoard.columns.findIndex((c) => c.id === mobileColId)
      )
    : 0;
  const activeMobileCol = activeBoard?.columns[activeMobileColIdx] || null;
  const activeMobileCards = activeMobileCol
    ? boardCards.filter((c) => c.columnId === activeMobileCol.id)
    : [];

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-2.5 md:gap-3.5">
      {/* ====================================================================
          MOBILE SCHLANKE 1-ZEILEN-KOPFLEISTE (< md)
         ==================================================================== */}
      <div className="md:hidden flex items-center gap-1.5 shrink-0">
        {boards.length > 1 ? (
          <select
            value={activeBoardId || ''}
            onChange={(e) => setActiveBoardId(e.target.value)}
            className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] text-[#1E1E1E] dark:text-[#F2F2F2] px-3 text-sm font-extrabold outline-none focus:border-[#1473e6]"
            aria-label="Board auswählen"
          >
            {boards.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] px-3 flex items-center gap-2">
            <IconKanban className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA] shrink-0" />
            <span className="text-sm font-extrabold truncate">
              {activeBoard?.name || 'Aufgaben'}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOnlyMine((v) => !v)}
          className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition ${
            onlyMine
              ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
              : 'bg-[#EDEDED] dark:bg-[#2F333B] border-[#B0B0B0] dark:border-[#4E5460]'
          }`}
          title="Nur meine Aufgaben anzeigen"
        >
          <UserCheck className="h-4 w-4" />
          <span>Meine</span>
        </button>

        <button
          type="button"
          onClick={() => setAddingBoard((v) => !v)}
          className="min-h-[42px] w-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] flex items-center justify-center shrink-0"
          title="Neues Board anlegen"
          aria-label="Neues Board anlegen"
        >
          <FolderPlus className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => void loadData()}
          className="min-h-[42px] w-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] flex items-center justify-center shrink-0"
          title="Aktualisieren"
          aria-label="Aktualisieren"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* ====================================================================
          DESKTOP KOPFLEISTE (>= md)
         ==================================================================== */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5 shadow-sm shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconKanban className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
              Aufgaben-Board (Kanban)
            </h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Trello-Board für alle Mitglieder – Drag &amp; Drop, Checklisten &amp; Zuweisungen
            </p>
          </div>
          <div className="flex items-center gap-1.5 pl-2">
            {boards.map((b) => (
              <button
                key={b._id}
                onClick={() => setActiveBoardId(b._id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  b._id === activeBoardId
                    ? 'bg-[#2E3238] text-white dark:bg-[#1473e6]'
                    : 'bg-[#F2F2F2] dark:bg-[#3A3A3A] border border-[#B8B8B8] dark:border-[#4E4E4E]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              onlyMine
                ? 'bg-[#1473e6] text-white border-[#1473e6]'
                : 'border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Nur meine</span>
          </button>
          <button
            type="button"
            onClick={() => setAddingBoard(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-3 py-1.5 text-xs font-semibold"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#1473e6]" /> Neues Board
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Neues Board Formular */}
      {addingBoard && (
        <form
          onSubmit={handleCreateBoard}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl bg-[#E8EEF5] dark:bg-[#2A3440] border border-[#96B8E0] dark:border-[#3D5B80] p-3 shrink-0"
        >
          <input
            type="text"
            autoFocus
            required
            value={newBoardName}
            onChange={(e) => setNewBoardName(e.target.value)}
            placeholder="Name des neuen Boards..."
            className="flex-1 min-w-[160px] rounded-xl border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#262626] px-3 py-2 text-sm sm:text-xs outline-none focus:border-[#1473e6]"
          />
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <button
              type="submit"
              className="flex-1 sm:flex-none rounded-xl bg-[#1473e6] text-white text-xs font-bold px-4 py-2 min-h-[38px]"
            >
              Anlegen
            </button>
            <button
              type="button"
              onClick={() => setAddingBoard(false)}
              className="rounded-xl border border-[#A8A8A8] dark:border-[#525252] px-3 py-2 text-xs font-semibold min-h-[38px]"
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}

      {loading && boards.length === 0 ? (
        <div className="p-12 text-center text-xs text-[#555555] dark:text-[#A3A3A3]">
          Lade Aufgaben-Board...
        </div>
      ) : !activeBoard ? (
        <div className="p-12 text-center text-xs text-[#555555] dark:text-[#A3A3A3]">
          Kein Board vorhanden.
        </div>
      ) : (
        <>
          {/* ==================================================================
              MOBILE EINZELSPALTEN-ANSICHT MIT SPALTEN-TABS (< md)
             ================================================================== */}
          <div className="md:hidden flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Horizontal wischbare Spalten-Tabs */}
            <div
              data-no-page-swipe="true"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 shrink-0"
            >
              {activeBoard.columns.map((col) => {
                const count = boardCards.filter((c) => c.columnId === col.id).length;
                const active = col.id === activeMobileCol?.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      setMobileColId(col.id);
                      setAddingColId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border shrink-0 min-h-[42px] transition ${
                      active
                        ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                        : 'bg-[#E5E5E5] dark:bg-[#2F333B] text-[#242424] dark:text-[#E5E5E5] border-[#BDBDBD] dark:border-[#464B55]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-white/60"
                      style={{ backgroundColor: col.color || '#1473e6' }}
                    />
                    <span>{col.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-black/10 dark:bg-white/10'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setAddingColumn((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border border-dashed border-[#9E9E9E] dark:border-[#555B66] bg-transparent shrink-0 min-h-[42px]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Spalte</span>
              </button>
            </div>

            {/* Neue Spalte anlegen (Mobile) */}
            {addingColumn && (
              <form
                onSubmit={handleAddColumn}
                className="rounded-xl bg-[#E5E5E5] dark:bg-[#2E3239] border border-[#B8B8B8] dark:border-[#4A4E57] p-3 space-y-2 shrink-0"
              >
                <input
                  type="text"
                  autoFocus
                  required
                  value={newColTitle}
                  onChange={(e) => setNewColTitle(e.target.value)}
                  placeholder="Name der neuen Spalte..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-[#1473e6] text-white text-xs font-bold py-2.5"
                  >
                    Spalte anlegen
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingColumn(false)}
                    className="rounded-xl border border-[#A8A8A8] dark:border-[#525660] px-4 py-2.5 text-xs font-semibold"
                  >
                    Abbrechen
                  </button>
                </div>
              </form>
            )}

            {/* Aktive Spalte in 100% voller Handy-Breite */}
            {activeMobileCol && (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                {/* Prominenter "+ Neue Aufgabe"-Button direkt griffbereit */}
                {addingColId === activeMobileCol.id ? (
                  <form
                    onSubmit={(e) => void handleQuickAddCard(e, activeMobileCol.id)}
                    className="rounded-2xl bg-[#E8EEF5] dark:bg-[#262E38] border-2 border-[#1473e6] p-3 space-y-2.5 shrink-0"
                  >
                    <textarea
                      rows={2}
                      autoFocus
                      required
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder={`Neue Aufgabe in „${activeMobileCol.title}“...`}
                      className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#505662] bg-white dark:bg-[#1E2126] p-2.5 text-sm outline-none resize-none"
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-bold opacity-80 shrink-0">Termin (optional):</label>
                      <input
                        type="date"
                        value={quickDueDate}
                        onChange={(e) => setQuickDueDate(e.target.value)}
                        className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#505662] bg-white dark:bg-[#1E2126] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white text-sm font-bold py-2.5"
                      >
                        Aufgabe speichern
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingColId(null)}
                        className="rounded-xl border border-[#A8A8A8] dark:border-[#505662] px-4 py-2.5 text-xs font-bold"
                      >
                        Abbrechen
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingColId(activeMobileCol.id);
                      setQuickTitle('');
                      setQuickDueDate('');
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.99] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition shrink-0"
                  >
                    <Plus className="h-5 w-5" />
                    <span>Neue Aufgabe in „{activeMobileCol.title}“</span>
                  </button>
                )}

                {/* Aufgaben-Karten (volle Breite, große Touch-Ziele) */}
                {activeMobileCards.length === 0 ? (
                  <div className="rounded-2xl bg-[#E6E6E6] dark:bg-[#2C2F36] border border-dashed border-[#B0B0B0] dark:border-[#4A4E57] p-8 text-center space-y-1.5">
                    <div className="text-sm font-bold text-[#333333] dark:text-[#E5E5E5]">
                      {onlyMine
                        ? `Keine deiner Aufgaben in „${activeMobileCol.title}“`
                        : `Keine Aufgaben in „${activeMobileCol.title}“`}
                    </div>
                    <p className="text-xs text-[#606060] dark:text-[#A3A3A3]">
                      Tippe oben auf „Neue Aufgabe“ oder wähle eine andere Spalte aus.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 pb-2">
                    {activeMobileCards.map((card) => {
                      const prio = PRIORITY_META[card.priority] || PRIORITY_META.medium;
                      const doneChecks = (card.checklist || []).filter((i) => i.done).length;
                      const totalChecks = (card.checklist || []).length;
                      const prevCol =
                        activeMobileColIdx > 0
                          ? activeBoard.columns[activeMobileColIdx - 1]
                          : null;
                      const nextCol =
                        activeMobileColIdx < activeBoard.columns.length - 1
                          ? activeBoard.columns[activeMobileColIdx + 1]
                          : null;

                      return (
                        <div
                          key={card._id}
                          onClick={() => openCardModal(card)}
                          className="rounded-2xl bg-[#F6F6F6] dark:bg-[#2F333B] border border-[#C2C2C2] dark:border-[#464B55] active:border-[#1473e6] p-3.5 shadow-sm space-y-2.5 transition"
                        >
                          {/* Priorität + Labels */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${prio.cls}`}
                            >
                              {prio.label}
                            </span>
                            {(card.labels || []).map((lbl) => (
                              <span
                                key={lbl}
                                className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[#E0E0E0] dark:bg-[#23262C]"
                              >
                                {lbl}
                              </span>
                            ))}
                          </div>

                          {/* Titel & Beschreibung */}
                          <div className="font-extrabold text-[15px] leading-snug text-[#181818] dark:text-[#F5F5F5]">
                            {card.title}
                          </div>
                          {card.description && (
                            <p className="text-xs text-[#555555] dark:text-[#B5BAC1] line-clamp-3 leading-relaxed">
                              {card.description}
                            </p>
                          )}

                          {/* Metadaten: Fälligkeit, Checkliste, Mitglieder */}
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-3 text-xs text-[#555555] dark:text-[#B0B6BF]">
                              {card.dueDate && (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <Calendar className="h-3.5 w-3.5 text-[#1473e6]" />
                                  {new Date(card.dueDate).toLocaleDateString('de-DE', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  })}
                                </span>
                              )}
                              {totalChecks > 0 && (
                                <span className="inline-flex items-center gap-1 font-bold">
                                  <CheckSquare className="h-3.5 w-3.5 text-[#1473e6]" />
                                  {doneChecks}/{totalChecks}
                                </span>
                              )}
                            </div>

                            <div className="flex -space-x-1.5">
                              {(card.assigneeIds || []).slice(0, 4).map((uid) => {
                                const m = memberMap.get(uid);
                                if (!m) return null;
                                return m.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    key={uid}
                                    src={m.avatarUrl}
                                    alt={m.displayName}
                                    title={m.displayName}
                                    className="h-6 w-6 rounded-full object-cover ring-2 ring-[#F6F6F6] dark:ring-[#2F333B]"
                                  />
                                ) : (
                                  <span
                                    key={uid}
                                    title={m.displayName}
                                    className="h-6 w-6 rounded-full bg-[#2E3238] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#F6F6F6] dark:ring-[#2F333B]"
                                  >
                                    {getInitials(m.displayName)}
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {/* Fingerfreundliche Schnell-Verschieben-Leiste */}
                          {activeBoard.columns.length > 1 && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1.5 pt-2.5 border-t border-[#DCDCDC] dark:border-[#424752]"
                            >
                              {prevCol && (
                                <button
                                  type="button"
                                  onClick={() => void moveCardToColumn(card._id, prevCol.id)}
                                  className="flex-1 min-h-[40px] rounded-xl bg-[#E4E4E4] dark:bg-[#23262C] active:bg-[#1473e6] active:text-white border border-[#C6C6C6] dark:border-[#444954] px-2.5 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1 truncate"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{prevCol.title}</span>
                                </button>
                              )}
                              {nextCol && (
                                <button
                                  type="button"
                                  onClick={() => void moveCardToColumn(card._id, nextCol.id)}
                                  className="flex-1 min-h-[40px] rounded-xl bg-[#1473e6]/15 dark:bg-[#1473e6]/25 text-[#1473e6] dark:text-[#93C5FD] border border-[#1473e6]/40 active:bg-[#1473e6] active:text-white px-2.5 py-1.5 text-xs font-extrabold inline-flex items-center justify-center gap-1 truncate"
                                >
                                  <span className="truncate">{nextCol.title}</span>
                                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Spalte entfernen (dezent ganz unten, kein versehentliches Antippen) */}
                {activeBoard.columns.length > 1 && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        void handleRemoveColumn(activeMobileCol.id, activeMobileCol.title)
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#777777] dark:text-[#9A9FA8] hover:text-rose-500 px-3 py-1.5 rounded-lg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Spalte „{activeMobileCol.title}“ entfernen</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ==================================================================
              DESKTOP MEHRSPALTIGES KANBAN-BOARD (>= md)
             ================================================================== */}
          <div className="hidden md:flex flex-1 min-h-0 items-stretch gap-3.5 overflow-x-auto pb-2">
            {activeBoard.columns.map((col, colIdx) => {
              const colCards = boardCards.filter((c) => c.columnId === col.id);
              const isOver = dragOverColId === col.id;
              return (
                <div
                  key={col.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverColId(col.id);
                  }}
                  onDragLeave={() => setDragOverColId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverColId(null);
                    const cid = draggedCardId || e.dataTransfer.getData('text/plain');
                    if (cid) void moveCardToColumn(cid, col.id);
                    setDraggedCardId(null);
                  }}
                  className={`w-80 shrink-0 rounded-xl border p-3 flex flex-col gap-2.5 transition ${
                    isOver
                      ? 'bg-[#DDE9F7] dark:bg-[#24374E] border-[#1473e6]'
                      : 'bg-[#E5E5E5] dark:bg-[#2E2E2E] border-[#B8B8B8] dark:border-[#464646]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: col.color || '#1473e6' }}
                      />
                      <h2 className="font-bold text-xs uppercase tracking-wider truncate">
                        {col.title}
                      </h2>
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#D0D0D0] dark:bg-[#3F3F3F]">
                        {colCards.length}
                      </span>
                    </div>
                    {activeBoard.columns.length > 1 && (
                      <button
                        onClick={() => void handleRemoveColumn(col.id, col.title)}
                        className="p-1 rounded text-[#777777] hover:text-rose-600"
                        title="Spalte entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5 overflow-y-auto flex-1 pr-0.5">
                    {colCards.map((card) => {
                      const prio = PRIORITY_META[card.priority] || PRIORITY_META.medium;
                      const doneChecks = (card.checklist || []).filter((i) => i.done).length;
                      const totalChecks = (card.checklist || []).length;
                      const prevCol = colIdx > 0 ? activeBoard.columns[colIdx - 1] : null;
                      const nextCol =
                        colIdx < activeBoard.columns.length - 1
                          ? activeBoard.columns[colIdx + 1]
                          : null;

                      return (
                        <div
                          key={card._id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedCardId(card._id);
                            e.dataTransfer.setData('text/plain', card._id);
                          }}
                          onDragEnd={() => {
                            setDraggedCardId(null);
                            setDragOverColId(null);
                          }}
                          onClick={() => openCardModal(card)}
                          className="group rounded-lg bg-[#F7F7F7] dark:bg-[#383838] border border-[#C2C2C2] dark:border-[#4E4E4E] hover:border-[#1473e6] p-3 shadow-sm cursor-pointer space-y-2 transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap gap-1">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${prio.cls}`}
                              >
                                {prio.label}
                              </span>
                              {(card.labels || []).map((lbl) => (
                                <span
                                  key={lbl}
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E0E0E0] dark:bg-[#2B2B2B]"
                                >
                                  {lbl}
                                </span>
                              ))}
                            </div>
                            <GripVertical className="h-3.5 w-3.5 text-[#999999] shrink-0" />
                          </div>

                          <div className="font-semibold text-xs leading-snug">{card.title}</div>
                          {card.description && (
                            <p className="text-[11px] text-[#5C5C5C] dark:text-[#AAAAAA] line-clamp-2">
                              {card.description}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E2E2] dark:border-[#484848]">
                            <div className="flex items-center gap-2 text-[10px] text-[#555555] dark:text-[#AAAAAA]">
                              {card.dueDate && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {new Date(card.dueDate).toLocaleDateString('de-DE', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  })}
                                </span>
                              )}
                              {totalChecks > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <CheckSquare className="h-3 w-3 text-[#1473e6]" /> {doneChecks}/
                                  {totalChecks}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {prevCol && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void moveCardToColumn(card._id, prevCol.id);
                                  }}
                                  className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]"
                                  title={`Nach „${prevCol.title}“`}
                                >
                                  <ArrowLeft className="h-3 w-3" />
                                </button>
                              )}
                              {nextCol && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void moveCardToColumn(card._id, nextCol.id);
                                  }}
                                  className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]"
                                  title={`Nach „${nextCol.title}“`}
                                >
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}
                              <div className="flex -space-x-1 ml-1">
                                {(card.assigneeIds || []).slice(0, 3).map((uid) => {
                                  const m = memberMap.get(uid);
                                  if (!m) return null;
                                  return m.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      key={uid}
                                      src={m.avatarUrl}
                                      alt={m.displayName}
                                      title={m.displayName}
                                      className="h-5 w-5 rounded-full object-cover ring-1 ring-white"
                                    />
                                  ) : (
                                    <span
                                      key={uid}
                                      title={m.displayName}
                                      className="h-5 w-5 rounded-full bg-[#2E3238] text-white text-[9px] font-bold flex items-center justify-center ring-1 ring-white"
                                    >
                                      {getInitials(m.displayName)}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {addingColId === col.id ? (
                    <form
                      onSubmit={(e) => void handleQuickAddCard(e, col.id)}
                      className="space-y-2 pt-1 shrink-0"
                    >
                      <textarea
                        rows={2}
                        autoFocus
                        required
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        placeholder="Aufgabentitel..."
                        className="w-full rounded-lg border border-[#1473e6] bg-white dark:bg-[#262626] p-2 text-xs outline-none resize-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold opacity-75 shrink-0">Termin:</span>
                        <input
                          type="date"
                          value={quickDueDate}
                          onChange={(e) => setQuickDueDate(e.target.value)}
                          title="Optionales Fälligkeitsdatum (erscheint direkt im Team-Kalender)"
                          className="flex-1 min-w-0 rounded-lg border border-[#B0B0B0] dark:border-[#525660] bg-white dark:bg-[#262626] px-2 py-1 text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          className="rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-3 py-1.5"
                        >
                          Hinzufügen
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingColId(null)}
                          className="p-1.5 rounded-lg hover:bg-[#D2D2D2] dark:hover:bg-[#444444]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => {
                        setAddingColId(col.id);
                        setQuickTitle('');
                        setQuickDueDate('');
                      }}
                      className="w-full flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#4A4A4A] dark:text-[#BDBDBD] hover:bg-[#D4D4D4] dark:hover:bg-[#3B3B3B] transition shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" /> Karte hinzufügen
                    </button>
                  )}
                </div>
              );
            })}

            <div className="w-72 shrink-0">
              {addingColumn ? (
                <form
                  onSubmit={handleAddColumn}
                  className="rounded-xl bg-[#E5E5E5] dark:bg-[#2E2E2E] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3 space-y-2"
                >
                  <input
                    type="text"
                    autoFocus
                    required
                    value={newColTitle}
                    onChange={(e) => setNewColTitle(e.target.value)}
                    placeholder="Spaltenname..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-3 py-1.5"
                    >
                      Spalte anlegen
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingColumn(false)}
                      className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] px-2.5 py-1.5 text-xs"
                    >
                      Abbrechen
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => setAddingColumn(true)}
                  className="w-full rounded-xl border border-dashed border-[#9E9E9E] bg-[#E2E2E2]/70 dark:bg-[#2C2C2C]/70 hover:bg-[#E8E8E8] dark:hover:bg-[#353535] py-3 px-4 text-xs font-semibold flex items-center justify-center gap-2 transition"
                >
                  <Plus className="h-4 w-4" /> Weitere Spalte hinzufügen
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* ====================================================================
          AUFGABE BEARBEITEN (Bottom-Sheet auf Handy, zentriert auf Desktop)
         ==================================================================== */}
      {selectedCard && activeBoard && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedCard(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2E3138] border-t sm:border border-[#A8A8A8] dark:border-[#4A4E57] shadow-2xl flex flex-col overflow-hidden pb-safe"
          >
            {/* Mobile Drag-Handle */}
            <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#DFDFDF] dark:bg-[#24272D]">
              <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
            </div>

            <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-[#DFDFDF] dark:bg-[#24272D] border-b border-[#BDBDBD] dark:border-[#444852] shrink-0">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base">Aufgabe bearbeiten</h3>
                <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                  Erstellt von {selectedCard.createdByName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCard}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4"
            >
              {/* Spalte / Status direkt wählbar (perfekt fürs Handy!) */}
              <div>
                <label className="block text-xs font-bold mb-1.5 flex items-center gap-1.5">
                  <MoveRight className="h-3.5 w-3.5 text-[#1473e6]" />
                  <span>Spalte / Status</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {activeBoard.columns.map((col) => {
                    const active = editColumnId === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => setEditColumnId(col.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition min-h-[38px] ${
                          active
                            ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                            : 'bg-white dark:bg-[#23262C] border-[#BDBDBD] dark:border-[#484D58]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: col.color || '#1473e6' }}
                        />
                        <span>{col.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Titel *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2.5 text-sm font-semibold outline-none focus:border-[#1473e6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Priorität</label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] text-[#1E1E1E] dark:text-[#F2F2F2] px-3 py-2 text-xs font-semibold min-h-[40px]"
                  >
                    <option value="low">Niedrig</option>
                    <option value="medium">Mittel</option>
                    <option value="high">Hoch</option>
                    <option value="urgent">Dringend</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Fälligkeitsdatum <span className="font-normal text-[#1473e6] dark:text-[#60A5FA]">(→ Kalender)</span>
                  </label>
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Labels (Komma)</label>
                  <input
                    type="text"
                    value={editLabelsInput}
                    onChange={(e) => setEditLabelsInput(e.target.value)}
                    placeholder="z. B. Stall, Wichtig"
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs min-h-[40px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Beschreibung</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Details zur Aufgabe..."
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5">Zugewiesene Mitglieder</label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const selected = editAssignees.includes(m._id);
                    return (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() =>
                          setEditAssignees((prev) =>
                            prev.includes(m._id)
                              ? prev.filter((id) => id !== m._id)
                              : [...prev, m._id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition min-h-[36px] ${
                          selected
                            ? 'bg-[#1473e6] text-white border-[#1473e6]'
                            : 'bg-[#F5F5F5] dark:bg-[#23262C] border-[#BDBDBD] dark:border-[#484D58]'
                        }`}
                      >
                        {m.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#252830] border border-[#C6C6C6] dark:border-[#424752] p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <CheckSquare className="h-4 w-4 text-[#1473e6]" />
                  Checkliste ({editChecklist.filter((c) => c.done).length}/{editChecklist.length})
                </div>
                {editChecklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-sm sm:text-xs py-1"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() =>
                          setEditChecklist((prev) =>
                            prev.map((c) =>
                              c.id === item.id ? { ...c, done: !c.done } : c
                            )
                          )
                        }
                        className="h-5 w-5 sm:h-4 sm:w-4 accent-[#1473e6] shrink-0"
                      />
                      <span
                        className={`break-words ${
                          item.done ? 'line-through text-[#777777]' : ''
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditChecklist((prev) => prev.filter((c) => c.id !== item.id))
                      }
                      className="text-rose-600 dark:text-rose-400 text-xs font-semibold px-2 py-1 shrink-0"
                    >
                      Entfernen
                    </button>
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newCheckItem}
                    onChange={(e) => setNewCheckItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addChecklistItem();
                      }
                    }}
                    placeholder="Neuen Punkt hinzufügen..."
                    className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1E2126] px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={addChecklistItem}
                    className="rounded-xl bg-[#2E3238] text-white text-xs font-bold px-3.5 py-2 shrink-0"
                  >
                    + Punkt
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444852]">
                <button
                  type="button"
                  onClick={() => void handleDeleteCard(selectedCard._id)}
                  className="inline-flex items-center gap-1 rounded-xl text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 px-3 py-2.5 text-xs font-bold"
                >
                  <Trash2 className="h-4 w-4" /> Löschen
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3A3E46] px-4 py-2.5 text-xs font-semibold"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={savingCard}
                    className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white font-bold px-5 py-2.5 text-xs shadow-sm"
                  >
                    {savingCard ? 'Speichert...' : 'Speichern'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
