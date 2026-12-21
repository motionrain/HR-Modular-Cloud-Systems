'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  CloudNode,
  FinanceEntryStatus,
  FinanceEntryType,
  FinanceOcrEngineUsed,
  FinanceOcrExtractedData,
  FinanceOcrSettingsPublic,
  FinancePaymentMethod,
  FinanceSphere,
} from '@/types';
import { buildPdfFromJpegs, PdfJpegPage } from '@/lib/pdf-builder';
import {
  DEFAULT_PONY_NAMES,
  PAYMENT_METHOD_LABELS,
  SKR42_PONY_CATEGORIES,
} from '@/lib/finance';

export type ScanFilterMode = 'thermobon' | 'klar' | 'grau' | 'original';
export type ScanOutputFormat = 'pdf' | 'jpg';
export type ScanVaultCategory = 'receipt' | 'document';

export interface ScannerAccountOption {
  _id: string;
  name: string;
  accountKind?: string;
  isDefault?: boolean;
}

export interface ScannerCostCenterOption {
  _id: string;
  name: string;
  sphere?: FinanceSphere;
  defaultAccountCode?: string;
}

export interface ReceiptScanResult {
  node: CloudNode;
  folderPath: string;
  date: string;
  title: string;
  category: ScanVaultCategory;
  openBookingAfter?: boolean;
  extracted?: FinanceOcrExtractedData | null;
  bookedDirectly?: boolean;
  createdEntryId?: string | null;
  /** Anzahl angelegter Buchungen (z. B. 2 bei automatischem 7%/19% MwSt.-Split) */
  createdCount?: number;
  /** Stapel-Scan: Scanner bleibt fuer den naechsten Beleg geoeffnet */
  keepScannerOpen?: boolean;
}

interface ScannedPage {
  id: string;
  sourceUrl: string;
  previewUrl: string;
  /** Gecachte Archiv-JPEG-Bytes (spart erneutes Canvas-Rendering beim Speichern!) */
  archiveJpegBytes: Uint8Array;
  rotation: 0 | 90 | 180 | 270;
  filter: ScanFilterMode;
  width: number;
  height: number;
}

interface ReceiptScannerModalProps {
  defaultCategory?: ScanVaultCategory;
  defaultDate?: string;
  defaultTitle?: string;
  allowDirectBooking?: boolean;
  linkToEntryId?: string | null;
  accounts?: ScannerAccountOption[];
  costCenters?: ScannerCostCenterOption[];
  horseNames?: string[];
  onComplete: (result: ReceiptScanResult) => void;
  onClose: () => void;
}

const FILTER_OPTIONS: Array<{ id: ScanFilterMode; label: string; desc: string }> = [
  { id: 'klar', label: 'Beleg Klar', desc: 'Farbe behalten, Text & Stempel schärfen (optimal für KI)' },
  { id: 'thermobon', label: 'Thermobon S/W', desc: 'Maximaler Schwarz-Weiß-Kontrast für Kassenbons' },
  { id: 'grau', label: 'Graustufen', desc: 'Sauber für A4-Rechnungen' },
  { id: 'original', label: 'Original', desc: 'Unverändert, nur platzsparend komprimiert' },
];

const ENGINE_LABELS: Record<FinanceOcrEngineUsed, string> = {
  zugferd: 'ZUGFeRD / XRechnung (100 % exakt)',
  gemini: 'KI-Vision (Gemini)',
  openai: 'KI-Vision',
  pdftotext: 'PDF-Text (Lokal)',
  tesseract: 'Tesseract OCR (Lokal)',
  fallback: 'Manuell',
};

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
 * Rendert eine Seite exakt einmal auf dem Canvas (Vorschau + Archiv-Bytes in einem Durchgang).
 * Bei langen schmalen Kassenbons (Seitenverhaeltnis > 1.75) erhoeht sich die Kantenlaenge
 * automatisch auf bis zu 2048 px, damit auch kleine Ziffern scharf lesbar bleiben.
 */
async function renderProcessedPage(
  sourceUrl: string,
  rotation: 0 | 90 | 180 | 270,
  filter: ScanFilterMode,
  baseMaxEdge = 1750,
  qualityOverride?: number
): Promise<{ previewUrl: string; jpegBytes: Uint8Array; width: number; height: number }> {
  const img = await loadHtmlImage(sourceUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const aspect = Math.max(srcW, srcH) / Math.max(1, Math.min(srcW, srcH));
  const maxLongEdge = aspect > 1.75 ? Math.max(baseMaxEdge, 2048) : baseMaxEdge;

  const scale = Math.min(1, maxLongEdge / Math.max(srcW, srcH, 1));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const swap = rotation === 90 || rotation === 270;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? drawH : drawW;
  canvas.height = swap ? drawW : drawH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas-Kontext nicht verfügbar.');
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
        const boosted = clampByte((lum - 128) * 1.24 + 134);
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }
    } else if (filter === 'klar') {
      // Natuerliche Kontrastanhebung ohne Abschneiden feiner Ziffernkanten (ideal fuer Vision-KI)
      const contrast = 1.22;
      for (let i = 0; i < data.length; i += 4) {
        const r = clampByte((data[i] - 122) * contrast + 132);
        const g = clampByte((data[i + 1] - 122) * contrast + 132);
        const b = clampByte((data[i + 2] - 122) * contrast + 132);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    } else if (filter === 'thermobon') {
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
        const shaped = norm > 0.72 ? 1 : norm < 0.28 ? norm * 0.45 : (norm - 0.28) / 0.44;
        const val = clampByte(Math.round(shaped * 255));
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  const quality = qualityOverride ?? (filter === 'thermobon' ? 0.82 : 0.84);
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
  accounts = [],
  costCenters = [],
  horseNames,
  onComplete,
  onClose,
}: ReceiptScannerModalProps) {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [uploadedDocFile, setUploadedDocFile] = useState<File | null>(null);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [globalFilter, setGlobalFilter] = useState<ScanFilterMode>('klar');
  const [format, setFormat] = useState<ScanOutputFormat>('pdf');
  const [category, setCategory] = useState<ScanVaultCategory>(defaultCategory);
  const [title, setTitle] = useState<string>(defaultTitle);
  const [date, setDate] = useState<string>(defaultDate || todayYmd());
  const [processing, setProcessing] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [batchSuccessNote, setBatchSuccessNote] = useState<string | null>(null);
  const [batchBookedCount, setBatchBookedCount] = useState<number>(0);

  // Hybrid-OCR State & bearbeitbare Vorschau-Felder
  const [ocrSettings, setOcrSettings] = useState<FinanceOcrSettingsPublic | null>(null);
  const [ocrRunning, setOcrRunning] = useState<boolean>(false);
  const [ocrData, setOcrData] = useState<FinanceOcrExtractedData | null>(null);
  const [ocrAmount, setOcrAmount] = useState<string>('');
  const [ocrVatRate, setOcrVatRate] = useState<number>(7);
  const [ocrType, setOcrType] = useState<FinanceEntryType>('expense');
  const [ocrStatus, setOcrStatus] = useState<FinanceEntryStatus>('paid');
  const [ocrDueDate, setOcrDueDate] = useState<string>('');
  const [ocrCounterparty, setOcrCounterparty] = useState<string>('');
  const [ocrDescription, setOcrDescription] = useState<string>('');
  const [ocrAccountCode, setOcrAccountCode] = useState<string>('61000');
  const [ocrCategoryName, setOcrCategoryName] = useState<string>('Futter, Heu, Stroh & Einstreu');
  const [ocrSphere, setOcrSphere] = useState<FinanceSphere>('zweckbetrieb');
  const [ocrCostCenterId, setOcrCostCenterId] = useState<string>('');
  const [ocrAccountId, setOcrAccountId] = useState<string>(
    () => accounts.find((a) => a.isDefault)?._id || accounts[0]?._id || ''
  );
  const [ocrPaymentMethod, setOcrPaymentMethod] = useState<FinancePaymentMethod>('ueberweisung');
  const [ocrHorseName, setOcrHorseName] = useState<string>('');
  const [splitMixedVat, setSplitMixedVat] = useState<boolean>(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const effectiveHorseOptions = horseNames && horseNames.length > 0 ? horseNames : DEFAULT_PONY_NAMES;

  useEffect(() => {
    fetch('/api/admin/finance-ocr', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.settings) setOcrSettings(json.settings);
      })
      .catch(() => {});
  }, []);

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

  useEffect(() => {
    if (pages.length > 1 && format !== 'pdf') {
      setFormat('pdf');
    }
  }, [pages.length, format]);

  const activePage = pages[activeIdx] || null;
  const hasDocument = pages.length > 0 || uploadedDocFile !== null;

  const validVatSplits = (ocrData?.vatBreakdown || []).filter(
    (v) => Number.isFinite(v.gross) && v.gross > 0
  );
  const hasMixedVatSplit = validVatSplits.length >= 2;

  const resetForNextReceipt = useCallback(() => {
    setPages([]);
    setUploadedDocFile(null);
    setActiveIdx(0);
    setOcrData(null);
    setOcrAmount('');
    setOcrDueDate('');
    setOcrCounterparty('');
    setTitle('');
    setOcrDescription('');
    setOcrHorseName('');
    setDate(todayYmd());
    setSplitMixedVat(false);
    setError(null);
  }, []);

  const applyExtractedToState = useCallback((ex: FinanceOcrExtractedData) => {
    setOcrData(ex);
    if (ex.amountGross !== null) {
      setOcrAmount(ex.amountGross.toFixed(2).replace('.', ','));
    }
    if (ex.vatRate !== null) setOcrVatRate(ex.vatRate);
    setOcrType(ex.type);
    setOcrStatus(ex.status);
    if (ex.date) setDate(ex.date);
    if (ex.dueDate) setOcrDueDate(ex.dueDate);
    if (ex.counterparty) setOcrCounterparty(ex.counterparty);
    if (ex.title) setTitle(ex.title);
    if (ex.description) setOcrDescription(ex.description);
    if (ex.sphere) setOcrSphere(ex.sphere);
    if (ex.accountCode) setOcrAccountCode(ex.accountCode);
    if (ex.categoryName) setOcrCategoryName(ex.categoryName);
    if (ex.costCenterId) setOcrCostCenterId(ex.costCenterId);
    if (ex.accountId) setOcrAccountId(ex.accountId);
    if (ex.paymentMethod) setOcrPaymentMethod(ex.paymentMethod);
    if (ex.horseName) setOcrHorseName(ex.horseName);

    const splits = (ex.vatBreakdown || []).filter((v) => v.gross > 0);
    setSplitMixedVat(splits.length >= 2);
  }, []);

  const runOcrAnalysis = useCallback(
    async (targetFile: File, forceEngine: 'auto' | 'local' | 'vision' = 'auto') => {
      setOcrRunning(true);
      setError(null);
      try {
        const fd = new FormData();
        fd.append('file', targetFile);
        fd.append('forceEngine', forceEngine);
        const res = await fetch('/api/finance/ocr', {
          method: 'POST',
          body: fd,
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Beleg konnte nicht ausgelesen werden.');
          return;
        }
        if (json.settings) setOcrSettings(json.settings);
        if (json.extracted) {
          applyExtractedToState(json.extracted as FinanceOcrExtractedData);
        }
      } catch {
        setError('Verbindungsfehler beim Auslesen des Belegs.');
      } finally {
        setOcrRunning(false);
      }
    },
    [applyExtractedToState]
  );

  const runOcrOnCurrentDocument = useCallback(
    async (forceEngine: 'auto' | 'local' | 'vision' = 'auto') => {
      if (uploadedDocFile) {
        await runOcrAnalysis(uploadedDocFile, forceEngine);
        return;
      }
      const page = pages[activeIdx] || pages[0];
      if (!page) return;
      try {
        // Quality-First: Vision-KI erhaelt natuerlichen Kontrast ('klar') in hoher Aufloesung (1800-2048px);
        // nur explizit lokales Tesseract nutzt den harten Thermobon-Kontrast
        const wantLocalTesseract = forceEngine === 'local';
        const ocrFilter: ScanFilterMode = wantLocalTesseract
          ? page.filter
          : page.filter === 'thermobon'
          ? 'klar'
          : page.filter;

        let jpegBytes = page.archiveJpegBytes;
        if (ocrFilter !== page.filter) {
          const rendered = await renderProcessedPage(
            page.sourceUrl,
            page.rotation,
            ocrFilter,
            1800,
            0.83
          );
          createdUrlsRef.current.push(rendered.previewUrl);
          jpegBytes = rendered.jpegBytes;
        }

        const blob = new Blob([new Uint8Array(jpegBytes)], { type: 'image/jpeg' });
        const f = new File([blob], 'beleg_scan.jpg', { type: 'image/jpeg' });
        await runOcrAnalysis(f, forceEngine);
      } catch {
        setError('Bild konnte für die Texterkennung nicht vorbereitet werden.');
      }
    },
    [activeIdx, pages, runOcrAnalysis, uploadedDocFile]
  );

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setProcessing(true);
    setError(null);
    setBatchSuccessNote(null);
    try {
      const allIncoming = Array.from(fileList);
      const firstPdfOrXml = allIncoming.find((f) => {
        const low = f.name.toLowerCase();
        return (
          f.type === 'application/pdf' ||
          low.endsWith('.pdf') ||
          f.type === 'application/xml' ||
          f.type === 'text/xml' ||
          low.endsWith('.xml')
        );
      });

      // Direkter PDF- oder XRechnung-XML-Upload
      if (firstPdfOrXml) {
        setPages([]);
        setUploadedDocFile(firstPdfOrXml);
        setFormat('pdf');
        if (!title.trim()) {
          setTitle(
            firstPdfOrXml.name.replace(/\.(pdf|xml)$/i, '').replace(/[_-]+/g, ' ').slice(0, 70)
          );
        }
        setProcessing(false);
        if (category === 'receipt' && ocrSettings?.autoScanOnCapture !== false) {
          void runOcrAnalysis(firstPdfOrXml, 'auto');
        }
        return;
      }

      const incoming = allIncoming.filter((f) => f.type.startsWith('image/'));
      if (incoming.length === 0) {
        setError(
          'Bitte ein Foto aufnehmen, ein Bild aus der Galerie oder eine PDF-/XRechnung-Datei wählen.'
        );
        return;
      }

      setUploadedDocFile(null);
      const added: ScannedPage[] = [];
      let firstOcrBytes: Uint8Array | null = null;

      for (const file of incoming) {
        const sourceUrl = URL.createObjectURL(file);
        createdUrlsRef.current.push(sourceUrl);
        // Einmaliges Rendern (1800px / 2048px bei langen Bons) fuer Vorschau + Archiv + OCR!
        const rendered = await renderProcessedPage(sourceUrl, 0, globalFilter, 1800, 0.83);
        createdUrlsRef.current.push(rendered.previewUrl);

        if (!firstOcrBytes) {
          if (globalFilter === 'thermobon') {
            // Fuer Vision-KI zusaetzlich scharfes Klar-Bild erzeugen (kein Ziffern-Verlust durch hartes S/W)
            const klarRender = await renderProcessedPage(sourceUrl, 0, 'klar', 1800, 0.83);
            createdUrlsRef.current.push(klarRender.previewUrl);
            firstOcrBytes = klarRender.jpegBytes;
          } else {
            firstOcrBytes = rendered.jpegBytes;
          }
        }

        added.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          sourceUrl,
          previewUrl: rendered.previewUrl,
          archiveJpegBytes: rendered.jpegBytes,
          rotation: 0,
          filter: globalFilter,
          width: rendered.width,
          height: rendered.height,
        });
      }

      const isFirstCapture = pages.length === 0;
      setPages((prev) => {
        const next = [...prev, ...added];
        setActiveIdx(next.length - 1);
        return next;
      });

      if (
        isFirstCapture &&
        firstOcrBytes &&
        category === 'receipt' &&
        ocrSettings?.autoScanOnCapture !== false
      ) {
        const blob = new Blob([new Uint8Array(firstOcrBytes)], { type: 'image/jpeg' });
        const ocrFile = new File([blob], 'beleg_scan.jpg', { type: 'image/jpeg' });
        void runOcrAnalysis(ocrFile, 'auto');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Datei konnte nicht verarbeitet werden.');
    } finally {
      setProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (pdfInputRef.current) pdfInputRef.current.value = '';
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
        1800,
        0.83
      );
      createdUrlsRef.current.push(rendered.previewUrl);
      setPages((prev) =>
        prev.map((p, idx) =>
          idx === activeIdx
            ? {
                ...p,
                filter: nextFilter,
                previewUrl: rendered.previewUrl,
                archiveJpegBytes: rendered.jpegBytes,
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
        1800,
        0.83
      );
      createdUrlsRef.current.push(rendered.previewUrl);
      setPages((prev) =>
        prev.map((p, idx) =>
          idx === activeIdx
            ? {
                ...p,
                rotation: nextRot,
                previewUrl: rendered.previewUrl,
                archiveJpegBytes: rendered.jpegBytes,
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

  const buildCurrentExtractedSnapshot = (): FinanceOcrExtractedData | null => {
    const numericAmt = Number(String(ocrAmount).replace(/\./g, '').replace(',', '.'));
    const cleanAmt = Number.isFinite(numericAmt) && numericAmt > 0 ? numericAmt : null;
    if (!ocrData && cleanAmt === null && !ocrCounterparty.trim()) {
      return null;
    }
    const matchedCc = costCenters.find((c) => c._id === ocrCostCenterId);
    const matchedAcc = accounts.find((a) => a._id === ocrAccountId);
    return {
      engine: ocrData?.engine || 'fallback',
      confidence: ocrData?.confidence || 'mittel',
      type: ocrType,
      status: ocrStatus,
      amountGross: cleanAmt,
      amountNet: ocrData?.amountNet ?? null,
      taxAmount: ocrData?.taxAmount ?? null,
      vatRate: ocrVatRate,
      vatBreakdown: ocrData?.vatBreakdown || [],
      mathCheck: ocrData?.mathCheck,
      duplicateMatch: ocrData?.duplicateMatch ?? null,
      usedThinkingRetry: ocrData?.usedThinkingRetry,
      processingMs: ocrData?.processingMs,
      date,
      dueDate: ocrDueDate || null,
      counterparty: ocrCounterparty.trim(),
      title: title.trim() || ocrCounterparty.trim(),
      invoiceNumber: ocrData?.invoiceNumber || null,
      description: ocrDescription.trim(),
      sphere: ocrSphere,
      accountCode: ocrAccountCode,
      categoryName: ocrCategoryName,
      costCenterId: ocrCostCenterId || null,
      costCenterName: matchedCc?.name || ocrData?.costCenterName || null,
      accountId: ocrAccountId || null,
      accountName: matchedAcc?.name || ocrData?.accountName || null,
      paymentMethod: ocrPaymentMethod,
      horseName: ocrHorseName || null,
      learnedFromHistory: Boolean(ocrData?.learnedFromHistory),
      learnedMatchLabel: ocrData?.learnedMatchLabel || null,
      rawTextPreview: ocrData?.rawTextPreview || '',
      warnings: ocrData?.warnings || [],
    };
  };

  const handleSaveToVault = async (
    mode: 'vault_only' | 'open_booking' | 'instant_book' | 'instant_book_next'
  ) => {
    if (!hasDocument) {
      setError('Bitte zuerst eine Seite abfotografieren oder eine PDF-/XML-Rechnung auswählen.');
      return;
    }

    const isInstant = mode === 'instant_book' || mode === 'instant_book_next';
    const snapshot = buildCurrentExtractedSnapshot();
    if (isInstant) {
      if (!snapshot?.amountGross || snapshot.amountGross <= 0) {
        setError('Für die Sofort-Verbuchung bitte zuerst einen gültigen Bruttobetrag prüfen/eingeben.');
        return;
      }
      if (!snapshot.accountId) {
        setError('Für die Sofort-Verbuchung bitte ein Konto wählen (oder über „In Maske prüfen“ gehen).');
        return;
      }
    }

    setUploading(true);
    setError(null);
    try {
      const safeBaseTitle = (
        title.trim() ||
        ocrCounterparty.trim() ||
        (category === 'receipt' ? 'Beleg' : 'Dokument')
      )
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, '_')
        .slice(0, 70);

      let uploadFile: File;
      if (uploadedDocFile) {
        const isXmlFile = uploadedDocFile.name.toLowerCase().endsWith('.xml');
        const ext = isXmlFile ? '.xml' : '.pdf';
        const mime = isXmlFile ? 'application/xml' : 'application/pdf';
        uploadFile = new File([uploadedDocFile], `${date}_${safeBaseTitle}${ext}`, { type: mime });
      } else {
        const effectiveFormat: ScanOutputFormat = pages.length > 1 ? 'pdf' : format;
        // Direkt aus den gecachten Archiv-Bytes erzeugen -> kein zweites Canvas-Rendering noetig!
        const renderedPages: PdfJpegPage[] = pages.map((page) => ({
          jpegBytes: page.archiveJpegBytes,
          width: page.width,
          height: page.height,
        }));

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
      }

      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('category', category);
      fd.append('date', date);
      if (title.trim() || ocrCounterparty.trim()) {
        fd.append('title', title.trim() || ocrCounterparty.trim());
      }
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

      const vaultNode: CloudNode = json.node;
      const vaultFolderPath: string = json.folderPath || 'Admin-Tresor';

      // 1-Klick Sofort-Verbuchung (inkl. optionalem Mischbon 7%/19% MwSt.-Split)
      if (isInstant && snapshot && snapshot.amountGross && snapshot.accountId) {
        const shouldSplit = splitMixedVat && hasMixedVatSplit;
        const bookingPayloads = shouldSplit
          ? validVatSplits.map((v) => ({
              type: snapshot.type,
              status: snapshot.status,
              sphere: snapshot.sphere || 'zweckbetrieb',
              accountCode: snapshot.accountCode || '61000',
              categoryName: snapshot.categoryName || 'Futter, Heu, Stroh & Einstreu',
              costCenterId: snapshot.costCenterId || null,
              horseName: snapshot.horseName || null,
              accountId: snapshot.accountId!,
              paymentMethod: snapshot.paymentMethod || 'ueberweisung',
              counterparty: snapshot.counterparty || '',
              title: `${snapshot.title || vaultNode.name.replace(/\.[^.]+$/, '')} (${v.rate}% MwSt.)`,
              description: snapshot.description
                ? `${snapshot.description} • MwSt.-Split ${v.rate}%`
                : `MwSt.-Split ${v.rate}%`,
              amountGross: v.gross,
              vatRate: v.rate,
              date: snapshot.date || date,
              dueDate: snapshot.dueDate || (snapshot.status === 'planned' ? date : null),
              reminderDaysBefore: 7,
              recurrence: 'none',
              recurrenceCount: 1,
              attachmentNodeId: vaultNode._id,
              attachmentNodeName: vaultNode.name,
              syncToCalendar: snapshot.status === 'planned',
            }))
          : [
              {
                type: snapshot.type,
                status: snapshot.status,
                sphere: snapshot.sphere || 'zweckbetrieb',
                accountCode: snapshot.accountCode || '61000',
                categoryName: snapshot.categoryName || 'Futter, Heu, Stroh & Einstreu',
                costCenterId: snapshot.costCenterId || null,
                horseName: snapshot.horseName || null,
                accountId: snapshot.accountId,
                paymentMethod: snapshot.paymentMethod || 'ueberweisung',
                counterparty: snapshot.counterparty || '',
                title: snapshot.title || vaultNode.name.replace(/\.[^.]+$/, ''),
                description: snapshot.description || '',
                amountGross: snapshot.amountGross,
                vatRate: snapshot.vatRate ?? 0,
                date: snapshot.date || date,
                dueDate: snapshot.dueDate || (snapshot.status === 'planned' ? date : null),
                reminderDaysBefore: 7,
                recurrence: 'none',
                recurrenceCount: 1,
                attachmentNodeId: vaultNode._id,
                attachmentNodeName: vaultNode.name,
                syncToCalendar: snapshot.status === 'planned',
              },
            ];

        let firstEntryId: string | null = null;
        let createdCount = 0;

        for (const payload of bookingPayloads) {
          const bookRes = await fetch('/api/finance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const bookJson = await bookRes.json();
          if (!bookRes.ok) {
            onComplete({
              node: vaultNode,
              folderPath: vaultFolderPath,
              date,
              title: title.trim() || vaultNode.name.replace(/\.[^.]+$/, ''),
              category,
              openBookingAfter: true,
              extracted: snapshot,
              bookedDirectly: false,
            });
            return;
          }
          createdCount += 1;
          if (!firstEntryId && bookJson.entry?._id) {
            firstEntryId = bookJson.entry._id;
          }
        }

        const keepOpen = mode === 'instant_book_next';
        onComplete({
          node: vaultNode,
          folderPath: vaultFolderPath,
          date,
          title: snapshot.title || vaultNode.name.replace(/\.[^.]+$/, ''),
          category,
          openBookingAfter: false,
          extracted: snapshot,
          bookedDirectly: true,
          createdEntryId: firstEntryId,
          createdCount,
          keepScannerOpen: keepOpen,
        });

        if (keepOpen) {
          const nextTotal = batchBookedCount + createdCount;
          setBatchBookedCount(nextTotal);
          setBatchSuccessNote(
            `„${snapshot.title || vaultNode.name}“ (${snapshot.amountGross
              .toFixed(2)
              .replace('.', ',')} €) verbucht${
              createdCount > 1 ? ` (${createdCount} Split-Buchungen)` : ''
            } — bereit für den nächsten Beleg!`
          );
          resetForNextReceipt();
        }
        return;
      }

      onComplete({
        node: vaultNode,
        folderPath: vaultFolderPath,
        date,
        title: title.trim() || vaultNode.name.replace(/\.[^.]+$/, ''),
        category,
        openBookingAfter: mode === 'open_booking',
        extracted: snapshot,
        bookedDirectly: false,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler beim Erzeugen oder Hochladen des Scans.'
      );
    } finally {
      setUploading(false);
    }
  };

  const parsedPreviewAmount = Number(String(ocrAmount).replace(/\./g, '').replace(',', '.'));
  const canInstantBook =
    allowDirectBooking &&
    category === 'receipt' &&
    hasDocument &&
    Number.isFinite(parsedPreviewAmount) &&
    parsedPreviewAmount > 0 &&
    Boolean(ocrAccountId);

  const hasVisionReady =
    ocrSettings !== null &&
    ocrSettings.visionProvider !== 'none' &&
    ocrSettings.hasEffectiveKey;

  const isMathMismatch = ocrData?.mathCheck?.status === 'mismatch';
  const isMathOk = ocrData?.mathCheck?.status === 'ok';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex flex-col sm:items-center sm:justify-center sm:p-4">
      <div className="w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-2xl bg-[#EDEDED] dark:bg-[#222428] sm:rounded-2xl border-0 sm:border border-[#A8A8A8] dark:border-[#464A52] shadow-2xl flex flex-col overflow-hidden">
        {/* Kopfzeile */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#2E3238] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#1473e6] flex items-center justify-center shrink-0">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm truncate flex items-center gap-1.5">
                Beleg- &amp; Dokumentenscanner
                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-violet-500/30 text-violet-200 border border-violet-400/40">
                  Smart OCR
                </span>
                {batchBookedCount > 0 && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-200 border border-emerald-400/40">
                    {batchBookedCount} verbucht
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-[#BDBDBD] truncate">
                ZUGFeRD/XRechnung • High-Res Vision + Mathe-Check • Admin-Tresor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-white"
            aria-label="Scanner schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Versteckte Inputs: Kamera, Galerie & PDF/XML */}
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
          accept="image/*,application/pdf,application/xml,text/xml,.xml"
          multiple
          className="hidden"
          onChange={(e) => void handleFilesAdded(e.target.files)}
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,application/xml,text/xml,.pdf,.xml"
          className="hidden"
          onChange={(e) => void handleFilesAdded(e.target.files)}
        />

        {/* Hauptbereich */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
          {batchSuccessNote && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 p-3 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
              <span>{batchSuccessNote}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 p-3 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Zustand 1: Noch kein Dokument erfasst */}
          {!hasDocument ? (
            <div className="rounded-2xl border-2 border-dashed border-[#A8A8A8] dark:border-[#4A4E56] bg-white dark:bg-[#2B2E34] p-6 text-center space-y-4">
              <div className="h-16 w-16 rounded-2xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center mx-auto">
                <Camera className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-[#1E1E1E] dark:text-[#F2F2F2]">
                  Kassenbon, PDF-Rechnung oder E-Rechnung (ZUGFeRD/XML) erfassen
                </h4>
                <p className="text-xs text-[#5A5A5A] dark:text-[#A8A8A8] leading-relaxed">
                  Liest Betrag, Netto/MwSt., Datum, Lieferant &amp; Kategorie sofort aus, prüft die
                  Summe rechnerisch nach und warnt vor doppelten Buchungen.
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
                  <span>{processing ? 'Verarbeite Foto...' : 'Kamera öffnen & Beleg fotografieren'}</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => galleryInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#343840] hover:bg-white dark:hover:bg-[#3C404A] text-[#1E1E1E] dark:text-[#EAEAEA] font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <ImageIcon className="h-4 w-4 text-[#1473e6]" />
                    <span>Foto aus Galerie</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => pdfInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#343840] hover:bg-white dark:hover:bg-[#3C404A] text-[#1E1E1E] dark:text-[#EAEAEA] font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <FileText className="h-4 w-4 text-emerald-600" />
                    <span>PDF / E-Rechnung</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium pt-1">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> ZUGFeRD / XRechnung &amp; Mathe-Check
                </span>
                <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {hasVisionReady
                    ? `Quality-First Hybrid (${ocrSettings?.visionProvider === 'gemini' ? 'Gemini' : 'Vision'} + Lokal)`
                    : 'Lokale OCR & Lieferanten-Automatik'}
                </span>
              </div>
            </div>
          ) : uploadedDocFile ? (
            /* Zustand 2a: PDF- oder XML-Rechnung */
            <div className="rounded-2xl bg-white dark:bg-[#2B2E34] border border-[#C0C0C0] dark:border-[#444852] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm truncate">{uploadedDocFile.name}</div>
                  <div className="text-[11px] opacity-75">
                    {uploadedDocFile.name.toLowerCase().endsWith('.xml')
                      ? 'XRechnung XML'
                      : 'Original-PDF'}{' '}
                    • {(uploadedDocFile.size / 1024).toFixed(0)} KB
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadedDocFile(null);
                  setOcrData(null);
                }}
                className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/15 shrink-0"
                title="Datei entfernen"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : (
            /* Zustand 2b: Foto-Seiten Vorschau */
            <>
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
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={activeIdx === pages.length - 1}
                          onClick={() => movePage(activeIdx, 1)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35"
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

                <div className="relative h-48 sm:h-56 flex items-center justify-center p-2 bg-[#111317]">
                  {activePage && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={activePage.previewUrl}
                      alt={`Gescannte Seite ${activeIdx + 1}`}
                      className="max-h-full max-w-full object-contain rounded shadow-lg"
                    />
                  )}
                  {(processing || ocrRunning) && (
                    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 text-white font-bold text-xs">
                      <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                      <span>
                        {ocrRunning
                          ? 'Lese Beleg präzise aus & prüfe Summen...'
                          : 'Wende Dokumenten-Filter an...'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 p-2 bg-[#202329] overflow-x-auto border-t border-[#343842]">
                  {pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveIdx(idx);
                        setGlobalFilter(p.filter);
                      }}
                      className={`relative h-12 w-10 rounded-lg overflow-hidden border-2 shrink-0 transition ${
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
                    className="h-12 px-2.5 rounded-lg border border-dashed border-[#60A5FA] bg-[#1473e6]/15 hover:bg-[#1473e6]/25 text-[#93C5FD] font-bold text-[11px] flex flex-col items-center justify-center shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ Seite</span>
                  </button>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => galleryInputRef.current?.click()}
                    className="h-12 px-2 rounded-lg border border-dashed border-[#6A6E7A] bg-white/5 hover:bg-white/10 text-[#D0D0D0] font-semibold text-[10px] flex flex-col items-center justify-center shrink-0"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Galerie</span>
                  </button>
                </div>
              </div>

              {/* Kompakter Filter-Streifen */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#2A2A2A] dark:text-[#E5E5E5]">
                  <span className="flex items-center gap-1">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#1473e6]" /> Archiv-Filter
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {FILTER_OPTIONS.map((opt) => {
                    const active = (activePage?.filter || globalFilter) === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={processing}
                        onClick={() => void applyFilterToActive(opt.id)}
                        title={opt.desc}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border transition truncate ${
                          active
                            ? 'bg-[#1473e6] text-white border-[#1473e6]'
                            : 'bg-white dark:bg-[#2B2E34] border-[#BDBDBD] dark:border-[#464A52]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ================================================================
              SMART OCR ERKENNUNG, MATHE-CHECK & DUPLIKAT-SCHUTZ
             ================================================================ */}
          {hasDocument && category === 'receipt' && (
            <div className="rounded-2xl bg-[#E8EEF8] dark:bg-[#1D2432] border-2 border-[#1473e6]/45 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-extrabold text-xs flex items-center gap-1.5 text-[#141414] dark:text-white">
                    <Sparkles className="h-4 w-4 text-violet-500" />
                    Erkannte Buchungsdaten
                  </span>
                  {ocrData && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#1473e6]/15 text-[#1473e6] dark:text-[#7DD3FC] border border-[#1473e6]/35">
                      {ENGINE_LABELS[ocrData.engine]}
                      {ocrData.processingMs
                        ? ` · ${(ocrData.processingMs / 1000).toFixed(1).replace('.', ',')} s`
                        : ''}
                    </span>
                  )}
                  {isMathOk && (
                    <span
                      title={ocrData?.mathCheck?.note || 'Netto + MwSt. = Brutto'}
                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                    >
                      Summe geprüft ✓
                    </span>
                  )}
                  {ocrData?.usedThinkingRetry && (
                    <span
                      title="Automatische Tiefenprüfung wurde zur Fehlervermeidung ausgeführt"
                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/40"
                    >
                      Deep-Check
                    </span>
                  )}
                  {ocrData?.learnedFromHistory && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40">
                      Lieferant gelernt ✓
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={ocrRunning || processing}
                    onClick={() => void runOcrOnCurrentDocument('auto')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-2.5 py-1 text-[11px] font-extrabold shadow-sm"
                  >
                    {ocrRunning ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Zap className="h-3 w-3" />
                    )}
                    <span>{ocrRunning ? 'Liest aus...' : ocrData ? 'Neu auslesen' : 'Beleg auslesen'}</span>
                  </button>

                  {hasVisionReady && (
                    <button
                      type="button"
                      disabled={ocrRunning || processing}
                      onClick={() => void runOcrOnCurrentDocument('vision')}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white px-2.5 py-1 text-[11px] font-bold"
                      title="Gezielt mit KI-Vision neu auslesen"
                    >
                      <Sparkles className="h-3 w-3" /> KI
                    </button>
                  )}

                  {ocrSettings?.tesseractAvailable && hasVisionReady && (
                    <button
                      type="button"
                      disabled={ocrRunning || processing}
                      onClick={() => void runOcrOnCurrentDocument('local')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#A8A8A8] dark:border-[#4B5568] bg-white dark:bg-[#242B3A] px-2 py-1 text-[11px] font-bold"
                      title="Rein lokal ohne Internet auslesen"
                    >
                      <Cpu className="h-3 w-3" /> Lokal
                    </button>
                  )}
                </div>
              </div>

              {/* Duplikat-Warnung */}
              {ocrData?.duplicateMatch && (
                <div className="rounded-xl bg-rose-500/15 border-2 border-rose-500/70 px-3 py-2 text-[11px] text-rose-900 dark:text-rose-200 flex items-start gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <div>Mögliches Duplikat erkannt!</div>
                    <div className="font-semibold opacity-90">{ocrData.duplicateMatch.reason}</div>
                  </div>
                </div>
              )}

              {/* Mathe-Pruefung Mismatch Warnung */}
              {isMathMismatch && ocrData?.mathCheck?.note && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/60 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{ocrData.mathCheck.note}</span>
                </div>
              )}

              {ocrData && ocrData.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-500/45 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 space-y-0.5">
                  {ocrData.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Mischbon MwSt.-Split Option (z. B. 7 % + 19 % auf demselben Bon) */}
              {hasMixedVatSplit && allowDirectBooking && (
                <label className="flex items-start gap-2.5 rounded-xl bg-violet-500/12 border border-violet-500/45 px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={splitMixedVat}
                    onChange={(e) => setSplitMixedVat(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-violet-600 shrink-0"
                  />
                  <div className="text-[11px]">
                    <div className="font-extrabold text-violet-900 dark:text-violet-200">
                      Mischbon automatisch aufteilen ({validVatSplits.length} Buchungen mit demselben Beleg)
                    </div>
                    <div className="opacity-85 mt-0.5">
                      {validVatSplits
                        .map(
                          (v) =>
                            `${v.rate}% MwSt.: ${v.gross.toFixed(2).replace('.', ',')} € (Netto ${v.net
                              .toFixed(2)
                              .replace('.', ',')} €)`
                        )
                        .join('  •  ')}
                    </div>
                  </div>
                </label>
              )}

              {/* Schnellpruefung: Betrag, MwSt, Datum, Status */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Bruttobetrag (€) *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={ocrAmount}
                    onChange={(e) => setOcrAmount(e.target.value)}
                    placeholder="0,00"
                    className={`w-full rounded-lg border-2 bg-white dark:bg-[#141820] px-2.5 py-1.5 text-sm font-black outline-none ${
                      isMathMismatch
                        ? 'border-amber-500 text-amber-700 dark:text-amber-300'
                        : 'border-emerald-500/60 text-emerald-700 dark:text-emerald-300 focus:border-emerald-500'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">MwSt.-Satz</label>
                  <select
                    value={ocrVatRate}
                    onChange={(e) => setOcrVatRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-bold"
                  >
                    <option value={0}>0 % (Steuerfrei)</option>
                    <option value={7}>7 % (Ermäßigt)</option>
                    <option value={19}>19 % (Regel)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Belegdatum</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Status</label>
                  <select
                    value={ocrStatus}
                    onChange={(e) => setOcrStatus(e.target.value as FinanceEntryStatus)}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-bold"
                  >
                    <option value="paid">Bezahlt</option>
                    <option value="planned">Geplant / Offen</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Lieferant / Aussteller</label>
                  <input
                    type="text"
                    value={ocrCounterparty}
                    onChange={(e) => setOcrCounterparty(e.target.value)}
                    placeholder="z. B. Raiffeisen, Tierarztpraxis..."
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Titel / Verwendungszweck</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="z. B. Raiffeisen – Heu & Futter"
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[10.5px] font-bold mb-0.5">SKR-42 Kategorie</label>
                  <select
                    value={ocrAccountCode}
                    onChange={(e) => {
                      const preset = SKR42_PONY_CATEGORIES.find((c) => c.code === e.target.value);
                      if (preset) {
                        setOcrAccountCode(preset.code);
                        setOcrCategoryName(preset.name);
                        setOcrSphere(preset.sphere);
                        setOcrType(preset.type);
                        setOcrVatRate(preset.defaultVat);
                      }
                    }}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-semibold"
                  >
                    {SKR42_PONY_CATEGORIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} – {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Zahlungsart</label>
                  <select
                    value={ocrPaymentMethod}
                    onChange={(e) => setOcrPaymentMethod(e.target.value as FinancePaymentMethod)}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-semibold"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as FinancePaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {accounts.length > 0 && (
                  <div>
                    <label className="block text-[10.5px] font-bold mb-0.5">Konto / Kasse</label>
                    <select
                      value={ocrAccountId}
                      onChange={(e) => setOcrAccountId(e.target.value)}
                      className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-semibold"
                    >
                      {accounts.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[10.5px] font-bold mb-0.5">Pferd / Zuordnung (optional)</label>
                  <select
                    value={ocrHorseName}
                    onChange={(e) => setOcrHorseName(e.target.value)}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#444C5C] bg-white dark:bg-[#141820] px-2 py-1.5 text-xs font-semibold"
                  >
                    <option value="">— Allgemein / kein einzelnes Pferd —</option>
                    {effectiveHorseOptions.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Ablage-Metadaten fuer Admin-Tresor */}
          <div className="rounded-xl bg-white dark:bg-[#2B2E34] border border-[#C6C6C6] dark:border-[#444852] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[11px]">Ablage:</span>
                <button
                  type="button"
                  onClick={() => setCategory('receipt')}
                  className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] transition ${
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
                  className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] transition ${
                    category === 'document'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-[#F4F4F4] dark:bg-[#222428] border-[#B8B8B8] dark:border-[#484C56]'
                  }`}
                >
                  Dokument
                </button>
              </div>

              {!uploadedDocFile && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormat('pdf')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border ${
                      format === 'pdf'
                        ? 'bg-[#2E3238] dark:bg-[#1473e6] text-white border-transparent'
                        : 'border-[#B0B0B0] dark:border-[#50545E]'
                    }`}
                  >
                    <FileText className="h-3 w-3" /> PDF
                  </button>
                  <button
                    type="button"
                    disabled={pages.length > 1}
                    onClick={() => setFormat('jpg')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border disabled:opacity-40 ${
                      format === 'jpg'
                        ? 'bg-[#2E3238] dark:bg-[#1473e6] text-white border-transparent'
                        : 'border-[#B0B0B0] dark:border-[#50545E]'
                    }`}
                  >
                    <ImageIcon className="h-3 w-3" /> JPG
                  </button>
                </div>
              )}
            </div>

            {category === 'document' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1 text-[11px]">Dokumentname</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="z. B. Pferdepass_Lotti, Pachtvertrag, Versicherung..."
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#50545E] bg-[#F8F8F8] dark:bg-[#202226] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Datum</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[#B0B0B0] dark:border-[#50545E] bg-[#F8F8F8] dark:bg-[#202226] px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-[10.5px] text-amber-700 dark:text-amber-300 font-semibold">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" />
                Admin-Tresor:{' '}
                {category === 'receipt'
                  ? `Finanzbelege / ${date.slice(0, 4)} / ${date.slice(0, 7)}`
                  : `Dokumente / ${date.slice(0, 4)}`}
              </span>
              {ocrData?.invoiceNumber && (
                <span className="text-[#555] dark:text-[#A8B0BC]">
                  Beleg-Nr.: {ocrData.invoiceNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Fusszeile mit 1-Klick-Verbuchung & Stapel-Scan */}
        <div className="p-3.5 bg-[#E0E0E0] dark:bg-[#1B1D21] border-t border-[#BDBDBD] dark:border-[#3A3E46] shrink-0 space-y-2">
          {allowDirectBooking && category === 'receipt' ? (
            <div className="grid grid-cols-1 gap-2">
              {canInstantBook ? (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                  <button
                    type="button"
                    disabled={processing || uploading || ocrRunning}
                    onClick={() => void handleSaveToVault('instant_book')}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {uploading
                        ? 'Speichert & verbucht...'
                        : splitMixedVat && hasMixedVatSplit
                        ? `Speichern & als ${validVatSplits.length} Split-Buchungen verbuchen`
                        : `Speichern & verbuchen (${parsedPreviewAmount.toLocaleString('de-DE', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} €)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={processing || uploading || ocrRunning}
                    onClick={() => void handleSaveToVault('instant_book_next')}
                    title="Aktuellen Beleg sofort verbuchen und direkt den nächsten Beleg scannen"
                    className="py-3 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>&amp; nächster Beleg</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasDocument || processing || uploading || ocrRunning}
                  onClick={() => void handleSaveToVault('open_booking')}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {uploading
                      ? 'Speichert im Admin-Tresor...'
                      : 'Im Tresor speichern & in Buchungsmaske übernehmen'}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {canInstantBook && (
                  <button
                    type="button"
                    disabled={!hasDocument || processing || uploading || ocrRunning}
                    onClick={() => void handleSaveToVault('open_booking')}
                    className="py-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold text-[11px] flex items-center justify-center gap-1"
                  >
                    <span>In Maske prüfen</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasDocument || processing || uploading || ocrRunning}
                  onClick={() => void handleSaveToVault('vault_only')}
                  className={`py-2 rounded-xl bg-[#2E3238] dark:bg-[#343A46] hover:bg-[#1473e6] disabled:opacity-50 text-white font-bold text-[11px] flex items-center justify-center gap-1 ${
                    canInstantBook ? '' : 'col-span-2'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" /> Nur Tresor
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2 rounded-xl border border-[#A8A8A8] dark:border-[#50545E] bg-white dark:bg-[#2B2E34] font-semibold text-[11px]"
                >
                  {batchBookedCount > 0 ? 'Fertig' : 'Abbrechen'}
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
                disabled={!hasDocument || processing || uploading || ocrRunning}
                onClick={() => void handleSaveToVault('vault_only')}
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
