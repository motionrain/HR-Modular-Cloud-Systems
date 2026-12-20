'use client';

import React, { useState } from 'react';
import {
  Check,
  Download,
  Eye,
  Folder,
  Images,
  Play,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { getFileDownloadUrl, getFileInlineUrl } from '@/components/files/file-utils';

export interface ImageGalleryViewProps {
  images: CloudNode[];
  folders: CloudNode[];
  selectedIds: Set<string>;
  dropTargetId: string | null;
  canWriteHere: boolean;
  canEditNode: (node: CloudNode) => boolean;
  canDownloadNode: (node: CloudNode) => boolean;
  canShareNode: (node: CloudNode) => boolean;
  onOpenFolder: (folder: CloudNode) => void;
  onOpenLightbox: (imageIndex: number, startSlideshow?: boolean) => void;
  onToggleSelect: (nodeId: string, shiftKey?: boolean) => void;
  onSelectAllImages: () => void;
  onShareNode: (node: CloudNode) => void;
  onDeleteNode: (node: CloudNode) => void;
  onTriggerUpload: () => void;
  onNodeDragStart: (e: React.DragEvent, node: CloudNode) => void;
  onNodeDragEnd: () => void;
  onFolderDragOver: (e: React.DragEvent, folder: CloudNode) => void;
  onFolderDragLeave: (e: React.DragEvent, folderId: string) => void;
  onFolderDrop: (e: React.DragEvent, folder: CloudNode) => void;
}

type GalleryDensity = 'compact' | 'medium' | 'large';

export function ImageGalleryView({
  images,
  folders,
  selectedIds,
  dropTargetId,
  canWriteHere,
  canEditNode,
  canDownloadNode,
  canShareNode,
  onOpenFolder,
  onOpenLightbox,
  onToggleSelect,
  onSelectAllImages,
  onShareNode,
  onDeleteNode,
  onTriggerUpload,
  onNodeDragStart,
  onNodeDragEnd,
  onFolderDragOver,
  onFolderDragLeave,
  onFolderDrop,
}: ImageGalleryViewProps) {
  const [density, setDensity] = useState<GalleryDensity>('medium');

  const gridClass =
    density === 'compact'
      ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2'
      : density === 'large'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5'
      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3';

  const aspectClass =
    density === 'compact'
      ? 'aspect-square'
      : density === 'large'
      ? 'aspect-[4/3]'
      : 'aspect-[4/3] sm:aspect-square';

  return (
    <div className="p-3 sm:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#D2D2D2] dark:border-[#424650]">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-xl bg-[#1473e6]/15 border border-[#1473e6]/30 flex items-center justify-center">
            <Images className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2]">
              Bildergalerie ({images.length} {images.length === 1 ? 'Bild' : 'Bilder'})
            </div>
            <div className="text-[11px] text-[#606060] dark:text-[#A3A8B2]">
              Klicke auf ein Bild für Vollbild, Zoom &amp; Diashow
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {images.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onOpenLightbox(0, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-bold shadow-sm transition"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Diashow</span>
              </button>
              <button
                type="button"
                onClick={onSelectAllImages}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B4B4B4] dark:border-[#4E5462] bg-white dark:bg-[#2A2E37] hover:border-[#1473e6] px-2.5 py-1.5 text-xs font-semibold transition"
              >
                <Check className="h-3.5 w-3.5 text-[#1473e6]" />
                <span>Alle Bilder</span>
              </button>
            </>
          )}

          <div className="inline-flex items-center rounded-lg border border-[#B4B4B4] dark:border-[#4E5462] bg-[#E5E5E5] dark:bg-[#262A32] p-0.5 text-[11px] font-bold">
            {(
              [
                ['compact', 'Klein'],
                ['medium', 'Mittel'],
                ['large', 'Groß'],
              ] as Array<[GalleryDensity, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDensity(key)}
                className={`px-2 py-1 rounded-md transition ${
                  density === key
                    ? 'bg-white dark:bg-[#3A404D] text-[#1473e6] dark:text-[#7BB4FA] shadow-sm'
                    : 'text-[#555] dark:text-[#AAA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {folders.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF]">
            Alben / Unterordner (Bilder hierher ziehen zum Einsortieren)
          </div>
          <div className="flex flex-wrap gap-2">
            {folders.map((folder) => {
              const isDropTarget = dropTargetId === folder._id;
              const isSelected = selectedIds.has(folder._id);
              return (
                <div
                  key={folder._id}
                  draggable={canEditNode(folder)}
                  onDragStart={(e) => onNodeDragStart(e, folder)}
                  onDragEnd={onNodeDragEnd}
                  onDragOver={(e) => onFolderDragOver(e, folder)}
                  onDragLeave={(e) => onFolderDragLeave(e, folder._id)}
                  onDrop={(e) => onFolderDrop(e, folder)}
                  className={`group flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer select-none ${
                    isDropTarget
                      ? 'bg-[#1473e6]/20 border-[#1473e6] ring-2 ring-[#1473e6] scale-[1.03]'
                      : isSelected
                      ? 'bg-[#1473e6]/15 border-[#1473e6]'
                      : 'bg-white dark:bg-[#2A2E37] border-[#C2C2C2] dark:border-[#464C59] hover:border-[#1473e6]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(folder._id, e.shiftKey);
                    }}
                    className={`h-4 w-4 rounded border flex items-center justify-center transition ${
                      isSelected
                        ? 'bg-[#1473e6] border-[#1473e6] text-white'
                        : 'border-[#999] dark:border-[#666] bg-white/80 dark:bg-[#1E2229] opacity-70 group-hover:opacity-100'
                    }`}
                    aria-label={`${folder.name} auswählen`}
                  >
                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenFolder(folder)}
                    className="flex items-center gap-1.5 min-w-0"
                  >
                    <Folder className="h-4 w-4 text-[#1473e6] fill-[#1473e6]/20 shrink-0" />
                    <span className="truncate max-w-[180px]">{folder.name}</span>
                  </button>
                  {isDropTarget && (
                    <span className="text-[10px] font-extrabold text-[#1473e6] dark:text-[#7BB4FA]">
                      Hier ablegen
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {images.length === 0 ? (
        <div className="py-14 text-center space-y-3 rounded-2xl border border-dashed border-[#BCBCBC] dark:border-[#484E5C] bg-[#F5F5F5] dark:bg-[#262A32]">
          <Images className="h-12 w-12 text-[#9A9A9A] mx-auto" />
          <div>
            <p className="text-sm font-bold text-[#2C2C2C] dark:text-[#EAEAEA]">
              In diesem Ordner befinden sich noch keine Bilder.
            </p>
            <p className="text-xs text-[#666] dark:text-[#A0A7B4] mt-0.5">
              Ziehe Fotos einfach per Drag &amp; Drop hierher oder lade mehrere Bilder gleichzeitig hoch.
            </p>
          </div>
          {canWriteHere && (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2 text-xs font-bold shadow-sm transition"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Bilder hochladen</span>
            </button>
          )}
        </div>
      ) : (
        <div className={`grid ${gridClass}`}>
          {images.map((img, idx) => {
            const isSelected = selectedIds.has(img._id);
            const editable = canEditNode(img);
            const downloadable = canDownloadNode(img);
            const shareable = canShareNode(img);

            return (
              <div
                key={img._id}
                draggable={editable}
                onDragStart={(e) => onNodeDragStart(e, img)}
                onDragEnd={onNodeDragEnd}
                className={`group relative rounded-2xl overflow-hidden border transition shadow-sm bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] dark:bg-[repeating-conic-gradient(#24272E_0%_25%,#2E323B_0%_50%)] [background-size:14px_14px] ${aspectClass} ${
                  isSelected
                    ? 'border-[#1473e6] ring-2 ring-[#1473e6] shadow-md'
                    : 'border-[#BDBDBD] dark:border-[#454A56] hover:border-[#1473e6]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey) {
                      e.preventDefault();
                      onToggleSelect(img._id, e.shiftKey);
                      return;
                    }
                    onOpenLightbox(idx, false);
                  }}
                  className="w-full h-full block focus:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getFileInlineUrl(img)}
                    alt={img.name}
                    loading="lazy"
                    className={`w-full h-full object-cover transition duration-300 ${
                      isSelected ? 'scale-[0.96] rounded-xl' : 'group-hover:scale-105'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(img._id, e.shiftKey);
                  }}
                  className={`absolute top-2 left-2 z-10 h-6 w-6 rounded-lg border-2 flex items-center justify-center shadow transition ${
                    isSelected
                      ? 'bg-[#1473e6] border-[#1473e6] text-white opacity-100'
                      : 'bg-black/45 border-white/80 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[#1473e6]'
                  }`}
                  title={isSelected ? 'Auswahl aufheben' : 'Bild auswählen'}
                  aria-label={`${img.name} auswählen`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </button>

                <div className="hidden sm:flex items-center gap-1 absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLightbox(idx, false);
                    }}
                    className="h-7 w-7 rounded-lg bg-black/60 hover:bg-[#1473e6] text-white backdrop-blur-sm flex items-center justify-center"
                    title="Vollbild-Galerie öffnen"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  {downloadable && (
                    <a
                      href={getFileDownloadUrl(img)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-7 w-7 rounded-lg bg-black/60 hover:bg-[#1473e6] text-white backdrop-blur-sm flex items-center justify-center"
                      title="Herunterladen"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {shareable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareNode(img);
                      }}
                      className="h-7 w-7 rounded-lg bg-black/60 hover:bg-[#1473e6] text-white backdrop-blur-sm flex items-center justify-center"
                      title="Teilen"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNode(img);
                      }}
                      className="h-7 w-7 rounded-lg bg-black/60 hover:bg-rose-600 text-white backdrop-blur-sm flex items-center justify-center"
                      title="Löschen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2.5 pt-6 pb-2 text-white">
                  <div className="text-[11px] font-bold truncate drop-shadow-sm">
                    {img.name}
                  </div>
                  <div className="text-[10px] text-white/80 flex items-center justify-between">
                    <span>{formatBytesClient(img.size)}</span>
                    <span>
                      {new Date(img.updatedAt).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
