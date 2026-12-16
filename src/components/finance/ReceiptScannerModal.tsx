'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { buildPdfFromJpegs, PdfJpegPage } from '@/lib/pdf-builder';

export type ScanFilterMode = 'thermobon' | 'klar' | 'grau' | 'original';
export type ScanOutputFormat = 'pdf' | 'jpg';
export type ScanVaultCategory = 'receipt' | 'document';

export interface ReceiptScanResult {
  node: CloudNode;
  folderPath: string;
  date: string;
  title: string;
  category: ScanVaultCategory;
  openBookingAfter?: boolean;
}

interface ScannedPage {
  id: string;
  sourceUrl: string;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
  filter: ScanFilterMode;
  width: number;
  height: number;
}

interface ReceiptScannerModalProps {
  defaultCategory?: ScanVaultCategory;
  defaultDate?: string;
  defaultTitle?: string;
  /** Zeigt zusaetzlich den Button "Speichern & direkt verbuchen" (im Finanzplaner) */
  allowDirectBooking?: boolean;
  /** Optionale Buchungs-ID, an die der Beleg serverseitig direkt angehaengt wird */
  linkToEntryId?: string | null;
  onComplete: (result: ReceiptScanResult) => void;
  onClose: () => void;
}

const FILTER_OPTIONS: Array<{ id: ScanFilterMode; label: string; desc: string }> = [
  { id: 'thermobon', label: 'Thermobon S/W', desc: 'Maximaler Kontrast fuer Kassenbons' },
  { id: 'klar', label: 'Beleg Klar', desc: 'Farbe behalten, Text & Stempel schaerfen' },
  { id: 'grau', label: 'Graustufen', desc: 'Sauber fuer A4-Rechnungen' },
  { id: 'original', label: 'Original', desc: 'Unveraendert, nur platzsparend komprimiert' },
];

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Rendert eine gescannte Seite auf einem Offscreen-Canvas mit Rotation + Dokumentenfilter
 * und liefert sowohl die Vorschau-DataURL als auch JPEG-Bytes fuer PDF/Upload.
 */
async function renderProcessedPage(
  sourceUrl: string,
  rotation: 0 | 90 | 180 | 270,
  filter: ScanFilterMode,
  maxLongEdge = 1650
): Promise<{ previewUrl: string; jpegBytes: Uint8Array; width: number; height: number }> {
  const img = await loadHtmlImage(sourceUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxLongEdge / Math.max(srcW, srcH, 1));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const swap = rotation === 90 || rotation === 270;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? drawH : drawW;
  canvas.height = swap ? drawW : drawH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas-Kontext nicht verfuegbar.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (filter !== 'original') {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    if (filter === 'grau') {
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const boosted = clampByte((lum - 128) * 1.28 + 136);
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }
    } else if (filter === 'klar') {
      // Weißpunkt anheben & Kontrast verstaerken, Farben/Stempel bleiben erhalten
      const contrast = 1.32;
      for (let i = 0; i < data.length; i += 4) {
        const r = clampByte((data[i] - 120) * contrast + 134);
        const g = clampByte((data[i + 1] - 120) * contrast + 134);
        const b = clampByte((data[i + 2] - 120) * contrast + 134);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    } else if (filter === 'thermobon') {
      // Adaptiver Hochkontrast fuer blasse Thermobons: Histogramm-Mittelwert bestimmen
      let sumLum = 0;
      const totalPx = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        sumLum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avgLum = totalPx > 0 ? sumLum / totalPx : 170;
      const whitePoint = Math.min(245, Math.max(165, avgLum + 18));
      const blackPoint = Math.max(20, avgLum - 85);
      const span = Math.max(25, whitePoint - blackPoint);

      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        let norm = (lum - blackPoint) / span;
        if (norm < 0) norm = 0;
        if (norm > 1) norm = 1;
        // S-Kurve drueckt grauen Bon-Hintergrund sauber auf Weiss und Schrift auf sattes Dunkelgrau/Schwarz
        const shaped = norm > 0.72 ? 1 : norm < 0.28 ? norm * 0.45 : (norm - 0.28) / 0.44;
        const val = clampByte(Math.round(shaped * 255));
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const quality = filter === 'thermobon' ? 0.82 : 0.84;
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('JPEG-Export fehlgeschlagen.'))),
      'image/jpeg',
      quality
    );
  });

  const arrayBuf = await blob.arrayBuffer();
  const jpegBytes = new Uint8Array(arrayBuf);
  const previewUrl = URL.createObjectURL(blob);

  return {
    previewUrl,
    jpegBytes,
    width: canvas.width,
    height: canvas.height,
  };
}

export function ReceiptScannerModal({
  defaultCategory = 'receipt',
  defaultDate,
  defaultTitle = '',
  allowDirectBooking = false,
  linkToEntryId = null,
  onComplete,
  onClose,
}: ReceiptScannerModalProps) {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [globalFilter, setGlobalFilter] = useState<ScanFilterMode>('thermobon');
  const [format, setFormat] = useState<ScanOutputFormat>('pdf');
  const [category, setCategory] = useState<ScanVaultCategory>(defaultCategory);
  const [title, setTitle] = useState<string>(defaultTitle);
  const [date, setDate] = useState<string>(defaultDate || todayYmd());
  const [processing, setProcessing] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  // Aufraeumen von Object-URLs beim Schliessen
  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      for (const u of urls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignorieren
        }
      }
    };
  }, []);

  // Mehr als 1 Seite -> automatisch PDF erzwingen
  useEffect(() => {
    if (pages.length > 1 && format !== 'pdf') {
      setFormat('pdf');
    }
  }, [pages.length, format]);

  const activePage = pages[activeIdx] || null;

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (incoming.length === 0) {
        setError('Bitte ein Foto ueber die Kamera aufnehmen oder ein Bild aus der Galerie waehlen.');
        return;
      }

      const added: ScannedPage[] = [];
      for (const file of incoming) {
        const sourceUrl = URL.createObjectURL(file);
        createdUrlsRef.current.push(sourceUrl);
        const rendered = await renderProcessedPage(sourceUrl, 0, globalFilter, 1400);
        createdUrlsRef.current.push(rendered.previewUrl);
        added.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          sourceUrl,
          previewUrl: rendered.previewUrl,
          rotation: 0,
          filter: globalFilter,
          width: rendered.width,
          height: rendered.height,
        });
      }

      setPages((prev) => {
        const next = [...prev, ...added];
        setActiveIdx(next.length - 1);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bild konnte nicht verarbeitet werden.');
    } finally {
      setProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const applyFilterToActive = async (nextFilter: ScanFilterMode) => {
    setGlobalFilter(nextFilter);
    if (!activePage) return;
    setProcessing(true);
    setError(null);
    try {
      const rendered = await renderProcessedPage(
        activePage.sourceUrl,
        activePage.rotation,
        nextFilter,
        1400
      );
      createdUrlsRef.current.push(rendered.previewUrl);
      setPages((prev) =>
        prev.map((p, idx) =>
          idx === activeIdx
            ? {
                ...p,
                filter: nextFilter,
                previewUrl: rendered.previewUrl,
                width: rendered.width,
                height: rendered.height,
              }
            : p
        )
      );
    } catch {
      setError('Filter konnte nicht angewendet werden.');
    } finally {
      setProcessing(false);
    }
  };

  const rotateActivePage = async () => {
    if (!activePage) return;
    const nextRot = (((activePage.rotation + 90) % 360) as 0 | 90 | 180 | 270);
    setProcessing(true);
    setError(null);
    try {
      const rendered = await renderProcessedPage(
        activePage.sourceUrl,
        nextRot,
        activePage.filter,
        1400
      );
      createdUrlsRef.current.push(rendered.previewUrl);
      setPages((prev) =>
        prev.map((p, idx) =>
          idx === activeIdx
            ? {
                ...p,
                rotation: nextRot,
                previewUrl: rendered.previewUrl,
                width: rendered.width,
                height: rendered.height,
              }
            : p
        )
      );
    } catch {
      setError('Seite konnte nicht gedreht werden.');
    } finally {
      setProcessing(false);
    }
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setActiveIdx(target);
  };

  const removePage = (idx: number) => {
    setPages((prev) => {
      const copy = prev.filter((_, i) => i !== idx);
      setActiveIdx(Math.max(0, Math.min(idx, copy.length - 1)));
      return copy;
    });
  };

  const handleSaveToVault = async (openBookingAfter: boolean) => {
    if (pages.length === 0) {
      setError('Bitte zuerst mindestens eine Seite abfotografieren.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const effectiveFormat: ScanOutputFormat = pages.length > 1 ? 'pdf' : format;
      const renderedPages: PdfJpegPage[] = [];

      for (const page of pages) {
        const res = await renderProcessedPage(page.sourceUrl, page.rotation, page.filter, 1700);
        renderedPages.push({
          jpegBytes: res.jpegBytes,
          width: res.width,
          height: res.height,
        });
      }

      const safeBaseTitle = (title.trim() || (category === 'receipt' ? 'Beleg' : 'Dokument'))
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, '_')
        .slice(0, 70);

      let uploadFile: File;
      if (effectiveFormat === 'pdf') {
        const pdfBytes = buildPdfFromJpegs(renderedPages);
        const pdfBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        uploadFile = new File([pdfBlob], `${date}_${safeBaseTitle}.pdf`, {
          type: 'application/pdf',
        });
      } else {
        const jpgBlob = new Blob([new Uint8Array(renderedPages[0].jpegBytes)], {
          type: 'image/jpeg',
        });
        uploadFile = new File([jpgBlob], `${date}_${safeBaseTitle}.jpg`, {
          type: 'image/jpeg',
        });
      }

      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('category', category);
      fd.append('date', date);
      if (title.trim()) fd.append('title', title.trim());
      if (linkToEntryId) fd.append('entryId', linkToEntryId);

      const response = await fetch('/api/finance/vault', {
        method: 'POST',
        body: fd,
      });
      const json = await response.json();
      if (!response.ok || !json.node) {
        setError(json.error || 'Beleg konnte nicht im Admin-Tresor gespeichert werden.');
        return;
      }

      onComplete({
        node: json.node,
        folderPath: json.folderPath || 'Admin-Tresor',
        date,
        title: title.trim() || json.node.name.replace(/\.[^.]+$/, ''),
        category,
        openBookingAfter,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler beim Erzeugen oder Hochladen des Scans.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex flex-col sm:items-center sm:justify-center sm:p-4">
      <div className="w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-xl bg-[#EDEDED] dark:bg-[#222428] sm:rounded-2xl border-0 sm:border border-[#A8A8A8] dark:border-[#464A52] shadow-2xl flex flex-col overflow-hidden">
        {/* Kopfzeile */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#2E3238] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6] flex items-center justify-center shrink-0">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm truncate flex items-center gap-1.5">
                Beleg- &amp; Dokumentenscanner
                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-400/40">
                  Admin-Tresor
                </span>
              </h3>
              <p className="text-[11px] text-[#BDBDBD] truncate">
                Direkt geschuetzt in der Cloud speichern (nur fuer Admins)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-white"
            aria-label="Scanner schliessen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Versteckte Kamera- & Galerie-Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleFilesAdded(e.target.files)}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleFilesAdded(e.target.files)}
        />

        {/* Hauptbereich */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 p-3 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Zustand 1: Noch keine Seite gescannt */}
          {pages.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#A8A8A8] dark:border-[#4A4E56] bg-white dark:bg-[#2B2E34] p-6 text-center space-y-4">
              <div className="h-16 w-16 rounded-2xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center mx-auto">
                <Camera className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-[#1E1E1E] dark:text-[#F2F2F2]">
                  Kassenbon, Rechnung oder Dokument erfassen
                </h4>
                <p className="text-xs text-[#5A5A5A] dark:text-[#A8A8A8] leading-relaxed">
                  Lege den Beleg moeglichst flach auf einen dunklen Untergrund. Mehrere Seiten werden automatisch zu einer kompakten A4-PDF zusammengefasst.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.99] text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition"
                >
                  <Camera className="h-5 w-5" />
                  <span>{processing ? 'Verarbeite Foto...' : 'Kamera oeffnen & Beleg fotografieren'}</span>
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#343840] hover:bg-white dark:hover:bg-[#3C404A] text-[#1E1E1E] dark:text-[#EAEAEA] font-semibold text-xs flex items-center justify-center gap-2 transition"
                >
                  <ImageIcon className="h-4 w-4 text-[#1473e6]" />
                  <span>Foto(s) aus Galerie waehlen</span>
                </button>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium pt-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>100 % lokale Verarbeitung im Handy • Ablage nur im Admin-Tresor</span>
              </div>
            </div>
          ) : (
            <>
              {/* Vorschau der aktiven Seite */}
              <div className="rounded-2xl bg-[#181A1E] border border-[#444850] overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-[#25282E] text-white text-[11px]">
                  <span className="font-bold">
                    Seite {activeIdx + 1} von {pages.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => void rotateActivePage()}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 font-semibold"
                      title="Seite um 90 Grad drehen"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Drehen
                    </button>
                    {pages.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={activeIdx === 0}
                          onClick={() => movePage(activeIdx, -1)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
                          title="Seite nach vorne"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={activeIdx === pages.length - 1}
                          onClick={() => movePage(activeIdx, 1)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
                          title="Seite nach hinten"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => removePage(activeIdx)}
                      className="p-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200"
                      title="Diese Seite entfernen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative h-64 sm:h-72 flex items-center justify-center p-2 bg-[#111317]">
                  {activePage && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={activePage.previewUrl}
                      alt={`Gescannte Seite ${activeIdx + 1}`}
                      className="max-h-full max-w-full object-contain rounded shadow-lg"
                    />
                  )}
                  {processing && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white font-bold text-xs">
                      Wende Dokumenten-Filter an...
                    </div>
                  )}
                </div>

                {/* Seiten-Streifen + Weitere Seite hinzufuegen */}
                <div className="flex items-center gap-2 p-2.5 bg-[#202329] overflow-x-auto border-t border-[#343842]">
                  {pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveIdx(idx);
                        setGlobalFilter(p.filter);
                      }}
                      className={`relative h-14 w-11 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                        idx === activeIdx
                          ? 'border-[#1473e6] ring-2 ring-[#1473e6]/40'
                          : 'border-[#4A4E58] opacity-75'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.previewUrl} alt={`S.${idx + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] font-bold text-center">
                        {idx + 1}
                      </span>
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => cameraInputRef.current?.click()}
                    className="h-14 px-3 rounded-lg border border-dashed border-[#60A5FA] bg-[#1473e6]/15 hover:bg-[#1473e6]/25 text-[#93C5FD] font-bold text-[11px] flex flex-col items-center justify-center gap-0.5 shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    <span>+ Seite</span>
                  </button>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => galleryInputRef.current?.click()}
                    className="h-14 px-2.5 rounded-lg border border-dashed border-[#6A6E7A] bg-white/5 hover:bg-white/10 text-[#D0D0D0] font-semibold text-[10px] flex flex-col items-center justify-center gap-0.5 shrink-0"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Galerie</span>
                  </button>
                </div>
              </div>

              {/* Dokumenten-Filter */}
              <div className="space-y-1.5">
                <label className="font-bold text-[#2A2A2A] dark:text-[#E5E5E5] flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#1473e6]" />
                  <span>Dokumenten-Filter (fuer aktive Seite)</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {FILTER_OPTIONS.map((opt) => {
                    const active = (activePage?.filter || globalFilter) === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={processing}
                        onClick={() => void applyFilterToActive(opt.id)}
                        className={`text-left rounded-xl px-3 py-2 border transition ${
                          active
                            ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                            : 'bg-white dark:bg-[#2B2E34] border-[#BDBDBD] dark:border-[#464A52] text-[#222222] dark:text-[#EAEAEA]'
                        }`}
                      >
                        <div className="font-bold text-xs flex items-center gap-1">
                          {opt.id === 'thermobon' && <Sparkles className="h-3 w-3" />}
                          {opt.label}
                        </div>
                        <div className={`text-[10px] ${active ? 'text-blue-100' : 'text-[#666666] dark:text-[#9E9E9E]'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Metadaten fuer den Admin-Tresor */}
          <div className="rounded-xl bg-white dark:bg-[#2B2E34] border border-[#C6C6C6] dark:border-[#444852] p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Ablage-Bereich</label>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setCategory('receipt')}
                    className={`py-1.5 rounded-lg font-bold border text-[11px] transition ${
                      category === 'receipt'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[#F4F4F4] dark:bg-[#222428] border-[#B8B8B8] dark:border-[#484C56]'
                    }`}
                  >
                    Finanzbeleg
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory('document')}
                    className={`py-1.5 rounded-lg font-bold border text-[11px] transition ${
                      category === 'document'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-[#F4F4F4] dark:bg-[#222428] border-[#B8B8B8] dark:border-[#484C56]'
                    }`}
                  >
                    Dokument
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Belegdatum</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#50545E] bg-[#F8F8F8] dark:bg-[#202226] px-2.5 py-1.5 font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Bezeichnung / Lieferant (Dateiname im Tresor)</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'receipt'
                    ? 'z. B. Raiffeisen_Heu, Tierarzt_Hummel, Hufschmied...'
                    : 'z. B. Pferdepass_Lotti, Pachtvertrag, Versicherung...'
                }
                className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#50545E] bg-[#F8F8F8] dark:bg-[#202226] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[11px]">Format:</span>
                <button
                  type="button"
                  onClick={() => setFormat('pdf')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    format === 'pdf'
                      ? 'bg-[#2E3238] dark:bg-[#1473e6] text-white border-transparent'
                      : 'border-[#B0B0B0] dark:border-[#50545E]'
                  }`}
                >
                  <FileText className="h-3 w-3" /> PDF (Standard)
                </button>
                <button
                  type="button"
                  disabled={pages.length > 1}
                  onClick={() => setFormat('jpg')}
                  title={pages.length > 1 ? 'Mehrseitige Scans werden automatisch als PDF gespeichert' : 'Einzelbild als JPG'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border disabled:opacity-40 ${
                    format === 'jpg'
                      ? 'bg-[#2E3238] dark:bg-[#1473e6] text-white border-transparent'
                      : 'border-[#B0B0B0] dark:border-[#50545E]'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" /> JPG
                </button>
              </div>

              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                {category === 'receipt'
                  ? `Finanzbelege / ${date.slice(0, 4)} / ${date.slice(0, 7)}`
                  : `Dokumente / ${date.slice(0, 4)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Fusszeile mit Speicher-Aktionen */}
        <div className="p-3.5 bg-[#E0E0E0] dark:bg-[#1B1D21] border-t border-[#BDBDBD] dark:border-[#3A3E46] shrink-0 space-y-2">
          {allowDirectBooking && category === 'receipt' ? (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={pages.length === 0 || processing || uploading}
                onClick={() => void handleSaveToVault(true)}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{uploading ? 'Speichert im Admin-Tresor...' : 'Im Tresor speichern & direkt verbuchen'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={pages.length === 0 || processing || uploading}
                  onClick={() => void handleSaveToVault(false)}
                  className="py-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" /> Nur im Tresor ablegen
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2 rounded-xl border border-[#A8A8A8] dark:border-[#50545E] bg-white dark:bg-[#2B2E34] font-semibold text-xs"
                >
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[#A8A8A8] dark:border-[#50545E] bg-white dark:bg-[#2B2E34] font-semibold text-xs"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={pages.length === 0 || processing || uploading}
                onClick={() => void handleSaveToVault(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition"
              >
                <Lock className="h-4 w-4" />
                <span>{uploading ? 'Speichert im Admin-Tresor...' : 'Im Admin-Tresor speichern'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
