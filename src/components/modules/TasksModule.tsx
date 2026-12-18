'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus, Trash2, X, Calendar, CheckSquare, ArrowLeft, ArrowRight, RefreshCw, GripVertical, FolderPlus,
} from 'lucide-react';
import {
  PublicUser, TaskBoardRecord, TaskCardRecord, TaskChecklistItem, TaskPriority,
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
  low: { label: 'Niedrig', cls: 'bg-[#D8D8D8] text-[#333333] dark:bg-[#444444] dark:text-[#D5D5D5]' },
  medium: { label: 'Mittel', cls: 'bg-[#D8E8FD] text-[#0d66d0] dark:bg-[#1E3A5F] dark:text-[#84B8F8]' },
  high: { label: 'Hoch', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  urgent: { label: 'Dringend', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
};

export function TasksModule({ user }: { user: PublicUser }) {
  const [boards, setBoards] = useState<TaskBoardRecord[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [cards, setCards] = useState<TaskCardRecord[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [addingColId, setAddingColId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [addingColumn, setAddingColumn] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [addingBoard, setAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  const [selectedCard, setSelectedCard] = useState<TaskCardRecord | null>(null);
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
        setActiveBoardId((prev) => (prev && bList.some((b) => b._id === prev) ? prev : bList[0]._id));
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

  const activeBoard = boards.find((b) => b._id === activeBoardId) || null;
  const memberMap = new Map(members.map((m) => [m._id, m]));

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
      setNewColTitle('');
      setAddingColumn(false);
      await loadData();
    }
  };

  const handleRemoveColumn = async (colId: string, colTitle: string) => {
    if (!activeBoard) return;
    if (!window.confirm(`Spalte „${colTitle}“ entfernen? Karten werden in die erste Spalte verschoben.`)) return;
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
        assigneeIds: [user._id],
      }),
    });
    if (res.ok) {
      setQuickTitle('');
      setAddingColId(null);
      await loadData();
    }
  };

  const moveCardToColumn = async (cardId: string, targetColumnId: string) => {
    const existing = cards.find((c) => c._id === cardId);
    if (!existing || existing.columnId === targetColumnId) return;
    setCards((prev) => prev.map((c) => (c._id === cardId ? { ...c, columnId: targetColumnId } : c)));
    await fetch(`/api/tasks/cards/${encodeURIComponent(cardId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columnId: targetColumnId }),
    });
  };

  const openCardModal = (card: TaskCardRecord) => {
    setSelectedCard(card);
    setEditTitle(card.title);
    setEditDesc(card.description);
    setEditPriority(card.priority);
    setEditDueDate(card.dueDate ? card.dueDate.slice(0, 10) : '');
    setEditLabelsInput((card.labels || []).join(', '));
    setEditAssignees(card.assigneeIds || []);
    setEditChecklist(card.checklist || []);
    setNewCheckItem('');
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard || !editTitle.trim()) return;
    setSavingCard(true);
    try {
      const labels = editLabelsInput.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await fetch(`/api/tasks/cards/${encodeURIComponent(selectedCard._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc,
          priority: editPriority,
          dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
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
    if (!window.confirm('Aufgabe wirklich loeschen?')) return;
    await fetch(`/api/tasks/cards/${encodeURIComponent(cardId)}`, { method: 'DELETE' });
    setSelectedCard(null);
    await loadData();
  };

  const addChecklistItem = () => {
    if (!newCheckItem.trim()) return;
    setEditChecklist((prev) => [
      ...prev,
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: newCheckItem.trim(), done: false },
    ]);
    setNewCheckItem('');
  };

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconKanban className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">Aufgaben-Board (Kanban)</h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Trello-Board fuer alle Mitglieder – Drag &amp; Drop, Checklisten &amp; Zuweisungen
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
          <button onClick={() => setAddingBoard(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-3 py-1.5 text-xs font-semibold">
            <FolderPlus className="h-3.5 w-3.5 text-[#1473e6]" /> Neues Board
          </button>
          <button onClick={() => void loadData()} className="p-1.5 rounded-lg border border-[#B0B0B0] bg-[#F2F2F2] dark:bg-[#3B3B3B]">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {addingBoard && (
        <form onSubmit={handleCreateBoard} className="flex items-center gap-2 rounded-xl bg-[#E8EEF5] dark:bg-[#2A3440] border border-[#96B8E0] p-3">
          <input type="text" autoFocus required value={newBoardName} onChange={(e) => setNewBoardName(e.target.value)} placeholder="Name des neuen Boards..." className="flex-1 rounded-lg border border-[#A8A8A8] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs outline-none" />
          <button type="submit" className="rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-3.5 py-1.5">Anlegen</button>
          <button type="button" onClick={() => setAddingBoard(false)} className="rounded-lg border border-[#A8A8A8] px-3 py-1.5 text-xs">Abbrechen</button>
        </form>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-[#555555]">Lade Aufgaben-Board...</div>
      ) : !activeBoard ? (
        <div className="p-12 text-center text-xs text-[#555555]">Kein Board vorhanden.</div>
      ) : (
        <div className="flex-1 min-h-0 flex items-stretch gap-3.5 overflow-x-auto pb-2">
          {activeBoard.columns.map((col, colIdx) => {
            const colCards = cards.filter((c) => c.boardId === activeBoard._id && c.columnId === col.id);
            const isOver = dragOverColId === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => { e.preventDefault(); setDragOverColId(col.id); }}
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
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: col.color || '#1473e6' }} />
                    <h2 className="font-bold text-xs uppercase tracking-wider truncate">{col.title}</h2>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#D0D0D0] dark:bg-[#3F3F3F]">{colCards.length}</span>
                  </div>
                  {activeBoard.columns.length > 1 && (
                    <button onClick={() => void handleRemoveColumn(col.id, col.title)} className="p-1 rounded text-[#777777] hover:text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {colCards.map((card) => {
                    const prio = PRIORITY_META[card.priority] || PRIORITY_META.medium;
                    const doneChecks = (card.checklist || []).filter((i) => i.done).length;
                    const totalChecks = (card.checklist || []).length;
                    const prevCol = colIdx > 0 ? activeBoard.columns[colIdx - 1] : null;
                    const nextCol = colIdx < activeBoard.columns.length - 1 ? activeBoard.columns[colIdx + 1] : null;

                    return (
                      <div
                        key={card._id}
                        draggable
                        onDragStart={(e) => { setDraggedCardId(card._id); e.dataTransfer.setData('text/plain', card._id); }}
                        onDragEnd={() => { setDraggedCardId(null); setDragOverColId(null); }}
                        onClick={() => openCardModal(card)}
                        className="group rounded-lg bg-[#F7F7F7] dark:bg-[#383838] border border-[#C2C2C2] dark:border-[#4E4E4E] hover:border-[#1473e6] p-3 shadow-sm cursor-pointer space-y-2 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap gap-1">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${prio.cls}`}>{prio.label}</span>
                            {(card.labels || []).map((lbl) => (
                              <span key={lbl} className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E0E0E0] dark:bg-[#2B2B2B]">{lbl}</span>
                            ))}
                          </div>
                          <GripVertical className="h-3.5 w-3.5 text-[#999999] shrink-0" />
                        </div>

                        <div className="font-semibold text-xs leading-snug">{card.title}</div>
                        {card.description && <p className="text-[11px] text-[#5C5C5C] dark:text-[#AAAAAA] line-clamp-2">{card.description}</p>}

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E2E2] dark:border-[#484848]">
                          <div className="flex items-center gap-2 text-[10px] text-[#555555] dark:text-[#AAAAAA]">
                            {card.dueDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {new Date(card.dueDate).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                              </span>
                            )}
                            {totalChecks > 0 && (
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <CheckSquare className="h-3 w-3 text-[#1473e6]" /> {doneChecks}/{totalChecks}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {prevCol && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); void moveCardToColumn(card._id, prevCol.id); }} className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                            )}
                            {nextCol && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); void moveCardToColumn(card._id, nextCol.id); }} className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                            <div className="flex -space-x-1 ml-1">
                              {(card.assigneeIds || []).slice(0, 3).map((uid) => {
                                const m = memberMap.get(uid);
                                if (!m) return null;
                                return m.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img key={uid} src={m.avatarUrl} alt={m.displayName} title={m.displayName} className="h-5 w-5 rounded-full object-cover ring-1 ring-white" />
                                ) : (
                                  <span key={uid} title={m.displayName} className="h-5 w-5 rounded-full bg-[#2E3238] text-white text-[9px] font-bold flex items-center justify-center ring-1 ring-white">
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
                  <form onSubmit={(e) => void handleQuickAddCard(e, col.id)} className="space-y-2 pt-1">
                    <textarea rows={2} autoFocus required value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} placeholder="Aufgabentitel..." className="w-full rounded-lg border border-[#1473e6] bg-white dark:bg-[#262626] p-2 text-xs outline-none resize-none" />
                    <div className="flex items-center gap-1.5">
                      <button type="submit" className="rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-3 py-1.5">Hinzufuegen</button>
                      <button type="button" onClick={() => setAddingColId(null)} className="p-1.5 rounded-lg hover:bg-[#D2D2D2]"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  </form>
                ) : (
                  <button onClick={() => { setAddingColId(col.id); setQuickTitle(''); }} className="w-full flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#4A4A4A] dark:text-[#BDBDBD] hover:bg-[#D4D4D4] dark:hover:bg-[#3B3B3B] transition">
                    <Plus className="h-3.5 w-3.5" /> Karte hinzufuegen
                  </button>
                )}
              </div>
            );
          })}

          <div className="w-72 shrink-0">
            {addingColumn ? (
              <form onSubmit={handleAddColumn} className="rounded-xl bg-[#E5E5E5] dark:bg-[#2E2E2E] border border-[#B8B8B8] p-3 space-y-2">
                <input type="text" autoFocus required value={newColTitle} onChange={(e) => setNewColTitle(e.target.value)} placeholder="Spaltenname..." className="w-full rounded-lg border border-[#A8A8A8] bg-white dark:bg-[#262626] px-2.5 py-1.5 text-xs outline-none" />
                <div className="flex gap-1.5">
                  <button type="submit" className="rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-3 py-1.5">Spalte anlegen</button>
                  <button type="button" onClick={() => setAddingColumn(false)} className="rounded-lg border border-[#A8A8A8] px-2.5 py-1.5 text-xs">Abbrechen</button>
                </div>
              </form>
            ) : (
              <button onClick={() => setAddingColumn(true)} className="w-full rounded-xl border border-dashed border-[#9E9E9E] bg-[#E2E2E2]/70 dark:bg-[#2C2C2C]/70 hover:bg-[#E8E8E8] py-3 px-4 text-xs font-semibold flex items-center justify-center gap-2 transition">
                <Plus className="h-4 w-4" /> Weitere Spalte hinzufuegen
              </button>
            )}
          </div>
        </div>
      )}

      {selectedCard && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <div>
                <h3 className="font-bold text-sm">Aufgabe bearbeiten</h3>
                <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">Erstellt von {selectedCard.createdByName}</p>
              </div>
              <button onClick={() => setSelectedCard(null)} className="p-1.5 rounded hover:bg-[#CCCCCC]"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSaveCard} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Titel *</label>
                <input type="text" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm font-semibold outline-none focus:border-[#1473e6]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Prioritaet</label>
                  <select value={editPriority} onChange={(e) => setEditPriority(e.target.value as TaskPriority)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-2 text-xs">
                    <option value="low">Niedrig</option>
                    <option value="medium">Mittel</option>
                    <option value="high">Hoch</option>
                    <option value="urgent">Dringend</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Faelligkeitsdatum</label>
                  <input type="date" value={editDueDate} onChange={(e) => setEditDueDate(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Labels (Komma)</label>
                  <input type="text" value={editLabelsInput} onChange={(e) => setEditLabelsInput(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-2 text-xs" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Beschreibung</label>
                <textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-xs outline-none focus:border-[#1473e6]" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Zugewiesene Mitglieder</label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const selected = editAssignees.includes(m._id);
                    return (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => setEditAssignees((prev) => prev.includes(m._id) ? prev.filter((id) => id !== m._id) : [...prev, m._id])}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${selected ? 'bg-[#1473e6] text-white border-[#1473e6]' : 'bg-[#F5F5F5] dark:bg-[#2A2A2A] border-[#BDBDBD]'}`}
                      >
                        {m.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-lg bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C6C6C6] dark:border-[#444444] p-3.5 space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <CheckSquare className="h-3.5 w-3.5 text-[#1473e6]" />
                  Checkliste ({editChecklist.filter((c) => c.done).length}/{editChecklist.length})
                </div>
                {editChecklist.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer flex-1">
                      <input type="checkbox" checked={item.done} onChange={() => setEditChecklist((prev) => prev.map((c) => c.id === item.id ? { ...c, done: !c.done } : c))} className="h-3.5 w-3.5 accent-[#1473e6]" />
                      <span className={item.done ? 'line-through text-[#777777]' : ''}>{item.text}</span>
                    </label>
                    <button type="button" onClick={() => setEditChecklist((prev) => prev.filter((c) => c.id !== item.id))} className="text-rose-600 text-[11px]">Entfernen</button>
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <input type="text" value={newCheckItem} onChange={(e) => setNewCheckItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addChecklistItem(); } }} placeholder="Neuen Punkt hinzufuegen..." className="flex-1 rounded-lg border border-[#A8A8A8] bg-white dark:bg-[#222222] px-2.5 py-1.5 text-xs outline-none" />
                  <button type="button" onClick={addChecklistItem} className="rounded-lg bg-[#2E3238] text-white text-xs font-semibold px-3 py-1.5">+ Punkt</button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
                <button type="button" onClick={() => void handleDeleteCard(selectedCard._id)} className="inline-flex items-center gap-1 rounded-lg text-rose-700 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold">
                  <Trash2 className="h-3.5 w-3.5" /> Karte loeschen
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setSelectedCard(null)} className="rounded-lg border border-[#B0B0B0] bg-[#E2E2E2] dark:bg-[#3A3A3A] px-4 py-1.5 text-xs font-medium">Abbrechen</button>
                  <button type="submit" disabled={savingCard} className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold px-4 py-1.5 text-xs">{savingCard ? 'Speichert...' : 'Speichern'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
