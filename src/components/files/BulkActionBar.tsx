'use client';

import React from 'react';
import {
  CheckSquare,
  FolderArchive,
  FolderInput,
  Loader2,
  Trash2,
  X,
  GripVertical,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { formatBytesClient } from '@/lib/format';

export interface BulkActionBarProps {
  selectedNodes: CloudNode[];
  totalVisibleCount: number;
  canDownloadAny: boolean;
  canEditAny: boolean;
  zipBusy: boolean;
  deleteBusy: boolean;
  moveBusy: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDownloadZip: () => void;
  onOpenMoveModal: () => void;
  onDeleteSelected: () => void;
}

export function BulkActionBar({
  selectedNodes,
  totalVisibleCount,
  canDownloadAny,
  canEditAny,
  zipBusy,
  deleteBusy,
  moveBusy,
  onSelectAll,
  onClearSelection,
  onDownloadZip,
  onOpenMoveModal,
  onDeleteSelected,
}: BulkActionBarProps) {
  if (selectedNodes.length === 0) return null;

  const fileCount = selectedNodes.filter((n) => n.type === 'file').length;
  const folderCount = selectedNodes.filter((n) => n.type === 'folder').length;
  const totalBytes = selectedNodes.reduce((sum, n) => sum + (n.type === 'file' ? n.size : 0), 0);
  const allSelected = totalVisibleCount > 0 && selectedNodes.length >= totalVisibleCount;
  const anyBusy = zipBusy || deleteBusy || moveBusy;

  const summaryParts: string[] = [];
  if (fileCount > 0) summaryParts.push(`${fileCount} ${fileCount === 1 ? 'Datei' : 'Dateien'}`);
  if (folderCount > 0) summaryParts.push(`${folderCount} Ordner`);

  return (
    <div className="sticky top-2 z-30 rounded-2xl md:rounded-xl bg-[#1E2530]/95 dark:bg-[#19202B]/95 backdrop-blur-md text-white border border-[#3B82F6]/50 shadow-xl px-3 py-2.5 md:px-4 md:py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition-all">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="h-8 w-8 rounded-xl bg-[#1473e6] flex items-center justify-center font-extrabold text-xs shrink-0 shadow-sm">
          {selectedNodes.length}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-extrabold leading-tight flex flex-wrap items-center gap-x-2">
            <span>{summaryParts.join(', ')} ausgewählt</span>
            {totalBytes > 0 && (
              <span className="text-[11px] font-semibold text-sky-300">
                • {formatBytesClient(totalBytes)}
              </span>
            )}
          </div>
          {canEditAny && (
            <div className="hidden lg:flex items-center gap-1 text-[10px] text-slate-300 mt-0.5">
              <GripVertical className="h-3 w-3 text-sky-400" />
              <span>Ziehe die markierten Elemente direkt auf einen Ordner oder Pfad oben</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!allSelected && totalVisibleCount > 1 && (
          <button
            type="button"
            disabled={anyBusy}
            onClick={onSelectAll}
            className="inline-flex items-center gap-1.5 rounded-xl md:rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 px-2.5 py-1.5 text-xs font-semibold transition min-h-[36px] md:min-h-0"
          >
            <CheckSquare className="h-3.5 w-3.5 text-sky-300" />
            <span>Alle ({totalVisibleCount})</span>
          </button>
        )}

        {canDownloadAny && (
          <button
            type="button"
            disabled={anyBusy}
            onClick={onDownloadZip}
            className="inline-flex items-center gap-1.5 rounded-xl md:rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-3 py-1.5 text-xs font-bold shadow-sm transition min-h-[36px] md:min-h-0"
            title="Ausgewählte Dateien und Ordner als ZIP herunterladen"
          >
            {zipBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderArchive className="h-3.5 w-3.5" />
            )}
            <span>{zipBusy ? 'Packe ZIP...' : 'Als ZIP laden'}</span>
          </button>
        )}

        {canEditAny && (
          <button
            type="button"
            disabled={anyBusy}
            onClick={onOpenMoveModal}
            className="inline-flex items-center gap-1.5 rounded-xl md:rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold transition min-h-[36px] md:min-h-0"
            title="Auswahl in einen anderen Ordner verschieben"
          >
            {moveBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderInput className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>Verschieben</span>
          </button>
        )}

        {canEditAny && (
          <button
            type="button"
            disabled={anyBusy}
            onClick={onDeleteSelected}
            className="inline-flex items-center gap-1.5 rounded-xl md:rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-3 py-1.5 text-xs font-bold shadow-sm transition min-h-[36px] md:min-h-0"
            title="Ausgewählte Elemente unwiderruflich löschen"
          >
            {deleteBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>{deleteBusy ? 'Löscht...' : 'Löschen'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClearSelection}
          className="inline-flex items-center justify-center rounded-xl md:rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-slate-200 transition min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0"
          title="Auswahl aufheben (Esc)"
          aria-label="Auswahl aufheben"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
