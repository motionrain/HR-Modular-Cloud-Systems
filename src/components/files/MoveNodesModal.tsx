'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Folder,
  FolderInput,
  FolderPlus,
  Home,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { CloudNode } from '@/types';

interface FolderTreeEntry {
  _id: string | null;
  name: string;
  parentId: string | null;
  ancestors: string[];
  depth: number;
  isRoot?: boolean;
}

export interface MoveNodesModalProps {
  scope: 'my' | 'global' | 'admin-vault' | 'shared';
  nodesToMove: CloudNode[];
  currentParentId: string | null;
  onConfirmMove: (targetParentId: string | null, targetLabel: string) => Promise<void>;
  onClose: () => void;
}

export function MoveNodesModal({
  scope,
  nodesToMove,
  currentParentId,
  onConfirmMove,
  onClose,
}: MoveNodesModalProps) {
  const [folders, setFolders] = useState<FolderTreeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<FolderTreeEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [creatingSub, setCreatingSub] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingBusy, setCreatingBusy] = useState(false);

  const movingFolderIds = useMemo(
    () => new Set(nodesToMove.filter((n) => n.type === 'folder').map((n) => n._id)),
    [nodesToMove]
  );

  const loadFolders = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files/folders?scope=${encodeURIComponent(scope)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Ordner konnten nicht geladen werden.');
        return;
      }
      setFolders(json.folders || []);
    } catch {
      setError('Netzwerkfehler beim Laden der Ordner.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFolders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const isFolderDisabled = (entry: FolderTreeEntry): boolean => {
    if (entry._id && movingFolderIds.has(entry._id)) return true;
    if (entry.ancestors.some((a) => movingFolderIds.has(a))) return true;
    return false;
  };

  const filteredFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter((f) => f.name.toLowerCase().includes(q));
  }, [folders, search]);

  const handleCreateQuickFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingBusy(true);
    setError(null);
    try {
      const targetParent = selectedTarget ? selectedTarget._id : currentParentId;
      const res = await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newFolderName.trim(), parentId: targetParent }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Ordner konnte nicht erstellt werden.');
        return;
      }
      setNewFolderName('');
      setCreatingSub(false);
      await loadFolders();
      if (json.node?._id) {
        setSelectedTarget({
          _id: json.node._id,
          name: json.node.name,
          parentId: json.node.parentId,
          ancestors: json.node.ancestors || [],
          depth: (selectedTarget?.depth ?? 0) + 1,
        });
      }
    } catch {
      setError('Ordner konnte nicht erstellt werden.');
    } finally {
      setCreatingBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedTarget) return;
    setSubmitting(true);
    try {
      await onConfirmMove(selectedTarget._id, selectedTarget.name);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#282C34] border-t sm:border border-[#A8A8A8] dark:border-[#4A505E] shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        <div className="px-4 py-3.5 bg-[#DFDFDF] dark:bg-[#20242B] border-b border-[#C0C0C0] dark:border-[#3D424E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 border border-[#1473e6]/30 flex items-center justify-center shrink-0">
              <FolderInput className="h-5 w-5 text-[#1473e6] dark:text-[#60A5FA]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4] truncate">
                {nodesToMove.length === 1
                  ? `„${nodesToMove[0].name}“ verschieben`
                  : `${nodesToMove.length} Elemente verschieben`}
              </h3>
              <p className="text-[11px] text-[#606060] dark:text-[#A0A7B4]">
                Wähle den Zielordner aus
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Zielordner filtern..."
                className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#4B515E] bg-white dark:bg-[#1E2229] pl-8 pr-3 py-2 text-xs outline-none focus:border-[#1473e6]"
              />
            </div>
            <button
              type="button"
              onClick={() => setCreatingSub((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#4E5462] bg-white dark:bg-[#313640] hover:border-[#1473e6] px-3 py-2 text-xs font-bold shrink-0"
              title="Neuen Zielordner anlegen"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#1473e6]" />
              <span>Neu</span>
            </button>
          </div>

          {creatingSub && (
            <form onSubmit={handleCreateQuickFolder} className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={
                  selectedTarget
                    ? `Unterordner in „${selectedTarget.name}“...`
                    : 'Name des neuen Ordners...'
                }
                className="flex-1 rounded-xl border border-[#1473e6] bg-white dark:bg-[#1E2229] px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={creatingBusy || !newFolderName.trim()}
                className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold"
              >
                {creatingBusy ? '...' : 'Anlegen'}
              </button>
            </form>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-3">
          {loading ? (
            <div className="py-10 text-center text-xs text-[#666] dark:text-[#AAA] flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#1473e6]" />
              <span>Lade Ordnerstruktur...</span>
            </div>
          ) : filteredFolders.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#666] dark:text-[#AAA]">
              Keine passenden Zielordner gefunden.
            </div>
          ) : (
            <div className="rounded-xl border border-[#C6C6C6] dark:border-[#424754] bg-white dark:bg-[#1F232A] divide-y divide-[#EBEBEB] dark:divide-[#2E333D] overflow-hidden">
              {filteredFolders.map((entry) => {
                const disabled = isFolderDisabled(entry);
                const isSelected =
                  selectedTarget !== null && selectedTarget._id === entry._id;
                const isCurrentHere = entry._id === currentParentId;

                return (
                  <button
                    key={entry._id ?? '__ROOT__'}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedTarget(entry)}
                    style={{
                      paddingLeft: `${12 + Math.min(entry.depth, 6) * 18}px`,
                    }}
                    className={`w-full pr-3 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition ${
                      disabled
                        ? 'opacity-40 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#1473e6]/15 text-[#1473e6] dark:text-[#7BB4FA] font-extrabold'
                        : 'hover:bg-[#F3F5F8] dark:hover:bg-[#2A2F3A] text-[#222] dark:text-[#E8E8E8] font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {entry.isRoot ? (
                        <Home className="h-4 w-4 text-[#1473e6] shrink-0" />
                      ) : (
                        <Folder className="h-4 w-4 text-[#1473e6] fill-[#1473e6]/20 shrink-0" />
                      )}
                      <span className="truncate">{entry.name}</span>
                      {isCurrentHere && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 text-[#666] dark:text-[#AAA] font-semibold shrink-0">
                          aktuell
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-[#1473e6] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-[#E2E2E2] dark:bg-[#20242B] border-t border-[#C4C4C4] dark:border-[#3D424E] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#B0B0B0] dark:border-[#505664] bg-[#EFEFEF] dark:bg-[#323742] px-4 py-2 text-xs font-bold"
          >
            Abbrechen
          </button>
          <button
            type="button"
            disabled={!selectedTarget || submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white px-4 py-2 text-xs font-extrabold shadow-sm transition"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderInput className="h-3.5 w-3.5" />
            )}
            <span>
              {submitting
                ? 'Verschiebe...'
                : selectedTarget
                ? `Nach „${selectedTarget.name}“ verschieben`
                : 'Zielordner wählen'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
