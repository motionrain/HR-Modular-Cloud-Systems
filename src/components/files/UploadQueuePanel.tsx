'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { formatBytesClient } from '@/lib/format';

export interface UploadQueueItem {
  id: string;
  file: File;
  targetParentId: string | null;
  targetLabel: string;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
}

export interface UploadQueuePanelProps {
  items: UploadQueueItem[];
  onRetryFailed: () => void;
  onAddMore: () => void;
  onClearDone: () => void;
  onClose: () => void;
}

export function UploadQueuePanel({
  items,
  onRetryFailed,
  onAddMore,
  onClearDone,
  onClose,
}: UploadQueuePanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (items.length === 0) return null;

  const doneCount = items.filter((i) => i.status === 'done').length;
  const errCount = items.filter((i) => i.status === 'error').length;
  const activeCount = items.filter((i) => i.status === 'uploading' || i.status === 'queued').length;
  const overallProgress = Math.round(
    items.reduce((sum, i) => sum + (i.status === 'done' ? 100 : i.progress), 0) / items.length
  );

  return (
    <div className="fixed bottom-3 right-3 left-3 sm:left-auto sm:w-[400px] z-40 rounded-2xl bg-[#F3F4F6] dark:bg-[#23272F] border border-[#A8A8A8] dark:border-[#4A505E] shadow-2xl overflow-hidden">
      <div className="bg-[#232934] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeCount > 0 ? (
            <Loader2 className="h-4 w-4 text-sky-400 animate-spin shrink-0" />
          ) : errCount > 0 ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-extrabold truncate">
              {activeCount > 0
                ? `Lade hoch (${doneCount}/${items.length}) • ${overallProgress}%`
                : errCount > 0
                ? `Upload beendet (${doneCount} OK, ${errCount} Fehler)`
                : `${doneCount} ${doneCount === 1 ? 'Datei' : 'Dateien'} hochgeladen`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onAddMore}
            className="p-1.5 rounded-lg hover:bg-white/15 text-sky-300"
            title="Weitere Dateien zur Warteschlange hinzufügen"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-white/15"
            title={collapsed ? 'Aufklappen' : 'Minimieren'}
          >
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {activeCount === 0 && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15"
              title="Schließen"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="h-1 w-full bg-[#D6D9DF] dark:bg-[#353B47]">
        <div
          className={`h-full transition-all duration-200 ${
            errCount > 0 && activeCount === 0
              ? 'bg-amber-500'
              : activeCount === 0
              ? 'bg-emerald-500'
              : 'bg-[#1473e6]'
          }`}
          style={{ width: `${overallProgress}%` }}
        />
      </div>

      {!collapsed && (
        <>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#DCDEE3] dark:divide-[#363B46]">
            {items.map((item) => (
              <div key={item.id} className="px-3.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : item.status === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : item.status === 'uploading' ? (
                      <Upload className="h-3.5 w-3.5 text-[#1473e6] animate-pulse shrink-0" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#777] shrink-0" />
                    )}
                    <span className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] truncate">
                      {item.file.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-[#606060] dark:text-[#A3A8B2] shrink-0">
                    {item.status === 'uploading'
                      ? `${item.progress}%`
                      : item.status === 'queued'
                      ? 'Wartet...'
                      : formatBytesClient(item.file.size)}
                  </span>
                </div>

                {item.status === 'uploading' && (
                  <div className="h-1.5 w-full rounded-full bg-[#D8DCE2] dark:bg-[#383E4A] overflow-hidden">
                    <div
                      className="h-full bg-[#1473e6] transition-all duration-150"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {item.status === 'error' && item.error && (
                  <div className="text-[10px] text-rose-600 dark:text-rose-400 font-medium leading-tight">
                    {item.error}
                  </div>
                )}

                {item.status !== 'error' && (
                  <div className="text-[10px] text-[#6A707C] dark:text-[#8E95A3] truncate">
                    Ziel: {item.targetLabel} • {formatBytesClient(item.file.size)}
                  </div>
                )}
              </div>
            ))}
          </div>

          {(errCount > 0 || doneCount > 0) && (
            <div className="px-3 py-2 bg-[#E6E8EC] dark:bg-[#1D2128] border-t border-[#CCCCCC] dark:border-[#3A404D] flex items-center justify-between gap-2 text-[11px]">
              {errCount > 0 ? (
                <button
                  type="button"
                  onClick={onRetryFailed}
                  className="inline-flex items-center gap-1 font-bold text-[#1473e6] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Fehlgeschlagene wiederholen ({errCount})</span>
                </button>
              ) : (
                <span className="text-[#5C626E] dark:text-[#9AA1AE] font-medium">
                  Alle Dateien übertragen
                </span>
              )}

              {doneCount > 0 && activeCount === 0 && (
                <button
                  type="button"
                  onClick={onClearDone}
                  className="font-semibold text-[#555] dark:text-[#BBB] hover:text-[#111] dark:hover:text-white"
                >
                  Liste leeren
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
