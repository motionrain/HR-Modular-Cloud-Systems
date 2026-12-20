'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Share2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { getFileDownloadUrl, getFileInlineUrl } from '@/components/files/file-utils';

export interface ImageGalleryLightboxProps {
  images: CloudNode[];
  initialIndex: number;
  initialSlideshow?: boolean;
  selectedIds: Set<string>;
  canDownloadNode: (node: CloudNode) => boolean;
  canShareNode: (node: CloudNode) => boolean;
  canEditNode: (node: CloudNode) => boolean;
  onToggleSelect: (nodeId: string) => void;
  onShareNode: (node: CloudNode) => void;
  onDeleteNode: (node: CloudNode) => Promise<void>;
  onClose: () => void;
}

export function ImageGalleryLightbox({
  images,
  initialIndex,
  initialSlideshow = false,
  selectedIds,
  canDownloadNode,
  canShareNode,
  canEditNode,
  onToggleSelect,
  onShareNode,
  onDeleteNode,
  onClose,
}: ImageGalleryLightboxProps) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, images.length - 1)))
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [rotation, setRotation] = useState(0);
  const [slideshow, setSlideshow] = useState(initialSlideshow);
  const [showInfo, setShowInfo] = useState(false);
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (images.length === 0) {
      onClose();
      return;
    }
    if (index >= images.length) {
      setIndex(images.length - 1);
    }
  }, [images.length, index, onClose]);

  const current = images[index];

  const resetTransform = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
  }, []);

  const goPrev = useCallback(() => {
    if (images.length <= 1) return;
    resetTransform();
    setDimensions(null);
    setIndex((i) => (i - 1 + images.length) % images.length);
  }, [images.length, resetTransform]);

  const goNext = useCallback(() => {
    if (images.length <= 1) return;
    resetTransform();
    setDimensions(null);
    setIndex((i) => (i + 1) % images.length);
  }, [images.length, resetTransform]);

  useEffect(() => {
    if (images.length <= 1) return;
    const prevNode = images[(index - 1 + images.length) % images.length];
    const nextNode = images[(index + 1) % images.length];
    [prevNode, nextNode].forEach((n) => {
      if (!n) return;
      const preload = new window.Image();
      preload.src = getFileInlineUrl(n);
    });
  }, [images, index]);

  useEffect(() => {
    const el = thumbRefs.current[index];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [index]);

  useEffect(() => {
    if (!slideshow || images.length <= 1) return;
    const timer = window.setInterval(() => {
      goNext();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [slideshow, images.length, goNext]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Browser blockiert Vollbild
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideshow(false);
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSlideshow(false);
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(4, +(z + 0.35).toFixed(2)));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => {
          const next = Math.max(1, +(z - 0.35).toFixed(2));
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        resetTransform();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (images.length > 1) setSlideshow((s) => !s);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setShowInfo((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, images.length, onClose, resetTransform, toggleFullscreen]);

  if (!current) return null;

  const isSelected = selectedIds.has(current._id);
  const downloadable = canDownloadNode(current);
  const shareable = canShareNode(current);
  const editable = canEditNode(current);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((z) => {
      const next = Math.max(1, Math.min(4, +(z + delta).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  };

  const handleMouseUp = () => setIsPanning(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || zoom > 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || zoom > 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setSlideshow(false);
      if (dx > 0) goPrev();
      else goNext();
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-[#0B0E14]/95 backdrop-blur-md text-white flex flex-col select-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-black/55 border-b border-white/10 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onToggleSelect(current._id)}
            className={`h-7 w-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
              isSelected
                ? 'bg-[#1473e6] border-[#1473e6] text-white'
                : 'border-white/45 hover:border-white bg-white/5'
            }`}
            title={isSelected ? 'Aus Auswahl entfernen' : 'Für ZIP/Aktion auswählen'}
          >
            {isSelected && <Check className="h-4 w-4 stroke-[3]" />}
          </button>

          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate max-w-[200px] sm:max-w-md">
              {current.name}
            </div>
            <div className="text-[11px] text-white/65 flex items-center gap-2">
              <span className="font-semibold text-sky-300">
                {index + 1} / {images.length}
              </span>
              <span>•</span>
              <span>{formatBytesClient(current.size)}</span>
              {dimensions && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline">
                    {dimensions.w} × {dimensions.h} px
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
          <div className="hidden sm:flex items-center rounded-lg bg-white/10 border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = Math.max(1, +(z - 0.35).toFixed(2));
                  if (next <= 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              className="p-1.5 hover:bg-white/15"
              title="Verkleinern (-)"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetTransform}
              className="px-2 text-[11px] font-bold hover:bg-white/15 min-w-[46px]"
              title="Ansicht zurücksetzen (0)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, +(z + 0.35).toFixed(2)))}
              className="p-1.5 hover:bg-white/15"
              title="Vergrößern (+)"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
            title="Um 90° drehen (R)"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setSlideshow((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                slideshow
                  ? 'bg-[#1473e6] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title="Diashow starten / pausieren (Leertaste)"
            >
              {slideshow ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{slideshow ? 'Pause' : 'Diashow'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowInfo((v) => !v)}
            className={`p-2 rounded-lg transition ${
              showInfo ? 'bg-[#1473e6] text-white' : 'bg-white/10 hover:bg-white/20'
            }`}
            title="Bildinformationen (I)"
          >
            <Info className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="hidden sm:inline-flex p-2 rounded-lg bg-white/10 hover:bg-white/20"
            title="Vollbild umschalten (F)"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {downloadable && (
            <a
              href={getFileDownloadUrl(current)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#1473e6] text-xs font-bold transition"
              title="Original herunterladen"
            >
              <Download className="h-4 w-4" />
              <span className="hidden md:inline">Download</span>
            </a>
          )}

          {shareable && (
            <button
              type="button"
              onClick={() => onShareNode(current)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
              title="Teilen"
            >
              <Share2 className="h-4 w-4" />
            </button>
          )}

          {editable && (
            <button
              type="button"
              onClick={() => void onDeleteNode(current)}
              className="p-2 rounded-lg bg-white/10 hover:bg-rose-600 text-rose-300 hover:text-white transition"
              title="Bild löschen"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 ml-1"
            title="Schließen (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 relative flex overflow-hidden min-h-0">
        <div
          className={`flex-1 relative flex items-center justify-center overflow-hidden ${
            zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
          }`}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={() => {
            if (zoom > 1) resetTransform();
            else setZoom(2.2);
          }}
        >
          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSlideshow(false);
                goPrev();
              }}
              className="absolute left-2 sm:left-4 z-10 h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-black/55 hover:bg-[#1473e6] border border-white/15 flex items-center justify-center transition shadow-lg"
              aria-label="Vorheriges Bild"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={current._id}
            src={getFileInlineUrl(current)}
            alt={current.name}
            draggable={false}
            onLoad={(e) => {
              const imgEl = e.currentTarget;
              if (imgEl.naturalWidth && imgEl.naturalHeight) {
                setDimensions({ w: imgEl.naturalWidth, h: imgEl.naturalHeight });
              }
            }}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
              transition: isPanning ? 'none' : 'transform 160ms ease-out',
            }}
            className="max-w-[92%] max-h-[82vh] object-contain rounded-lg shadow-2xl"
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSlideshow(false);
                goNext();
              }}
              className="absolute right-2 sm:right-4 z-10 h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-black/55 hover:bg-[#1473e6] border border-white/15 flex items-center justify-center transition shadow-lg"
              aria-label="Nächstes Bild"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setShowFilmstrip((v) => !v)}
              className="absolute bottom-2 right-3 z-10 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 px-3 py-1 text-[10px] font-bold text-white/80"
            >
              {showFilmstrip ? 'Filmstreifen ausblenden' : 'Filmstreifen zeigen'}
            </button>
          )}
        </div>

        {showInfo && (
          <aside className="w-72 bg-[#141821] border-l border-white/10 p-4 space-y-3 text-xs overflow-y-auto shrink-0">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-extrabold text-sm">Bilddetails</span>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-white/80">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/45">Dateiname</div>
                <div className="font-semibold text-white break-all">{current.name}</div>
              </div>
              {dimensions && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/45">Auflösung</div>
                  <div className="font-semibold text-white">
                    {dimensions.w} × {dimensions.h} Pixel
                  </div>
                </div>
              )}
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/45">Dateigröße</div>
                <div className="font-semibold text-white">{formatBytesClient(current.size)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/45">Typ / Version</div>
                <div className="font-semibold text-white">
                  {current.mimeType} • v{current.version || 1}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/45">Geändert am</div>
                <div className="font-semibold text-white">
                  {new Date(current.updatedAt).toLocaleString('de-DE', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </div>
              </div>
              {current.ownerName && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/45">Besitzer</div>
                  <div className="font-semibold text-white">{current.ownerName}</div>
                </div>
              )}
            </div>
            <div className="pt-3 border-t border-white/10 text-[10px] text-white/50 space-y-1">
              <div className="font-bold text-white/70">Tastenkürzel</div>
              <div>← / → : Vorheriges / Nächstes Bild</div>
              <div>+ / - / 0 : Zoom &amp; Zurücksetzen</div>
              <div>R : Drehen • Leertaste : Diashow • F : Vollbild</div>
            </div>
          </aside>
        )}
      </div>

      {showFilmstrip && images.length > 1 && (
        <div className="bg-black/70 border-t border-white/10 px-3 py-2.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 w-max mx-auto">
            {images.map((img, i) => {
              const active = i === index;
              const marked = selectedIds.has(img._id);
              return (
                <button
                  key={img._id}
                  ref={(el) => {
                    thumbRefs.current[i] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSlideshow(false);
                    resetTransform();
                    setDimensions(null);
                    setIndex(i);
                  }}
                  className={`relative h-14 w-16 sm:h-16 sm:w-20 rounded-xl overflow-hidden border-2 shrink-0 transition ${
                    active
                      ? 'border-[#1473e6] scale-105 ring-2 ring-[#1473e6]/60 opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-95'
                  }`}
                  title={img.name}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getFileInlineUrl(img)}
                    alt={img.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  {marked && (
                    <span className="absolute top-1 left-1 h-4 w-4 rounded bg-[#1473e6] text-white flex items-center justify-center shadow">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
