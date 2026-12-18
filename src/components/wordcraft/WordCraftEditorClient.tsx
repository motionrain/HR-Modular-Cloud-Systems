'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, CheckCircle2, AlertTriangle, RefreshCw, Terminal, Save, Cpu,
  Download, FileDown, CopyPlus, Type, ChevronDown,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { HRBrandLogo } from '@/components/icons/HRIcons';
import {
  CloudFontInfo, removeFontFromWordCraftIdb, syncCloudFontsToWordCraftIdb,
} from '@/lib/craft-fonts-sync';
import { extractApiError } from '@/lib/base64-client';
import { CloudFontsModal, CraftSaveAsModal } from '@/components/craft/CraftModals';

interface BundleStatus {
  enabled: boolean;
  installed: boolean;
  wasmFile: string | null;
  wasmSizeBytes: number;
  authorName: string;
}

interface CraftPageApi {
  execute: (command: string, params?: Record<string, unknown>) => Promise<unknown>;
}

const EXPORT_FORMATS = [
  { id: 'pdf', label: 'PDF-Dokument (.pdf)', cmd: 'file.exportPdf', ext: '.pdf' },
  { id: 'docx', label: 'Word-Dokument (.docx)', cmd: 'file.saveAs', ext: '.docx' },
  { id: 'odt', label: 'OpenDocument-Text (.odt)', cmd: 'file.saveAs', ext: '.odt' },
  { id: 'rtf', label: 'Rich Text Format (.rtf)', cmd: 'file.saveAs', ext: '.rtf' },
  { id: 'md', label: 'Markdown (.md)', cmd: 'file.saveAs', ext: '.md' },
  { id: 'txt', label: 'Nur Text (.txt)', cmd: 'file.saveAs', ext: '.txt' },
  { id: 'html', label: 'Webseite (.html)', cmd: 'file.saveAs', ext: '.html' },
  { id: 'png', label: 'Seitenbild (.png)', cmd: 'file.exportPng', ext: '.png' },
] as const;

const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];

function extractFamiliesFromFontList(res: unknown): string[] {
  if (!res || typeof res !== 'object') return [];
  const obj = res as Record<string, unknown>;
  const raw = Array.isArray(obj.families)
    ? obj.families
    : obj.result && typeof obj.result === 'object' && Array.isArray((obj.result as Record<string, unknown>).families)
    ? ((obj.result as Record<string, unknown>).families as unknown[])
    : [];
  return Array.from(
    new Set(
      raw
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && !x.startsWith('.'))
        .map((x) => x.trim())
    )
  ).sort((a, b) => a.localeCompare(b, 'de'));
}

function makeExportName(currentName: string, newExt: string): string {
  const stem = currentName.replace(/\.[^.]+$/, '') || 'Dokument';
  const candidate = `${stem}${newExt}`;
  if (candidate.toLowerCase() === currentName.toLowerCase()) {
    return `${stem} (Export)${newExt}`;
  }
  return candidate;
}

export function WordCraftEditorClient({ initialNodeId }: { initialNodeId: string | null }) {
  const router = useRouter();
  const [bundle, setBundle] = useState<BundleStatus | null>(null);
  const [node, setNode] = useState<CloudNode | null>(null);
  const [canEdit, setCanEdit] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [fontsReady, setFontsReady] = useState<boolean>(false);
  const [cloudFonts, setCloudFonts] = useState<CloudFontInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [useWebgl, setUseWebgl] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [appReady, setAppReady] = useState<boolean>(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);
  const [leaving, setLeaving] = useState<boolean>(false);

  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(true);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const nextSaveIsAutoRef = useRef<boolean>(false);
  const nextSaveTargetNameRef = useRef<string | null>(null);
  const nextSaveDownloadAlsoRef = useRef<boolean>(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingInFlightRef = useRef<boolean>(false);
  const saveWaitersRef = useRef<Array<() => void>>([]);

  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [saveAsOpen, setSaveAsOpen] = useState<boolean>(false);
  const [pendingBackstageSaveAsBytes, setPendingBackstageSaveAsBytes] = useState<Uint8Array | null>(null);
  const [fontsModalOpen, setFontsModalOpen] = useState<boolean>(false);
  const [availableFamilies, setAvailableFamilies] = useState<string[]>([
    'Inter', 'Source Sans 3', 'Source Serif 4', 'JetBrains Mono',
  ]);
  const [selectedFamily, setSelectedFamily] = useState<string>('Inter');
  const [selectedFontSize, setSelectedFontSize] = useState<string>('11');
  const [fontPickerOpen, setFontPickerOpen] = useState<boolean>(false);
  const [fontFilter, setFontFilter] = useState<string>('');

  const [statusBanner, setStatusBanner] = useState<{
    type: 'info' | 'ok' | 'err';
    text: string;
    downloadNodeId?: string;
    downloadName?: string;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const nodeRef = useRef<CloudNode | null>(null);
  const prefetchedDocRef = useRef<{ nodeId: string; promise: Promise<Uint8Array | null> } | null>(null);
  const canEditRef = useRef<boolean>(true);

  useEffect(() => { nodeRef.current = node; }, [node]);
  useEffect(() => { canEditRef.current = canEdit; }, [canEdit]);

  const showBanner = useCallback(
    (type: 'info' | 'ok' | 'err', text: string, downloadNodeId?: string, downloadName?: string) => {
      setStatusBanner({ type, text, downloadNodeId, downloadName });
      if (type !== 'err' && !downloadNodeId) {
        setTimeout(() => setStatusBanner((prev) => (prev?.text === text ? null : prev)), 4500);
      }
    },
    []
  );

  const getWordCraftApi = useCallback((): CraftPageApi | null => {
    const win = iframeRef.current?.contentWindow as (Window & { wordcraft?: CraftPageApi }) | null;
    return win?.wordcraft || null;
  }, []);

  const notifySaveWaiters = useCallback(() => {
    const list = saveWaitersRef.current.splice(0);
    for (const fn of list) fn();
  }, []);

  const refreshAvailableFonts = useCallback(async () => {
    const api = getWordCraftApi();
    if (!api) return;
    try {
      const res = await api.execute('font.list', { all: true });
      const fams = extractFamiliesFromFontList(res);
      if (fams.length > 0) setAvailableFamilies(fams);
    } catch {
      // Fallback-Liste behalten
    }
  }, [getWordCraftApi]);

  const applyFontFamily = useCallback(
    async (familyName: string) => {
      setFontPickerOpen(false);
      setFontFilter('');
      setSelectedFamily(familyName);
      const api = getWordCraftApi();
      if (!api) return;
      try {
        const res = await api.execute('format.font', { name: familyName });
        const err = extractApiError(res);
        if (err) {
          showBanner('err', `Schriftart „${familyName}“ konnte nicht gesetzt werden: ${err}`);
        } else {
          showBanner('ok', `Schriftart auf „${familyName}“ gesetzt.`);
        }
      } catch {
        showBanner('err', `Schriftart „${familyName}“ konnte nicht angewendet werden.`);
      } finally {
        iframeRef.current?.focus();
      }
    },
    [getWordCraftApi, showBanner]
  );

  const applyFontSize = useCallback(
    async (sizeStr: string) => {
      setSelectedFontSize(sizeStr);
      const num = Number(sizeStr);
      if (!num || Number.isNaN(num)) return;
      const api = getWordCraftApi();
      if (!api) return;
      try {
        await api.execute('format.size', { size: num });
      } finally {
        iframeRef.current?.focus();
      }
    },
    [getWordCraftApi]
  );

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    // Dokument-Bytes sofort parallel vorladen, waehrend Status, Metadaten & WASM starten
    if (initialNodeId) {
      const prefetchPromise = fetch(
        `/api/files/${encodeURIComponent(initialNodeId)}/download?inline=1&t=${Date.now()}`,
        { cache: 'no-store' }
      )
        .then((r) => (r.ok ? r.arrayBuffer().then((b) => new Uint8Array(b)) : null))
        .catch(() => null);
      prefetchedDocRef.current = { nodeId: initialNodeId, promise: prefetchPromise };
    } else {
      prefetchedDocRef.current = null;
    }

    try {
      const [statusRes, nodeRes, fontSync] = await Promise.all([
        fetch('/api/wordcraft/status', { cache: 'no-store' }),
        initialNodeId
          ? fetch(`/api/files/${encodeURIComponent(initialNodeId)}`, { cache: 'no-store' })
          : Promise.resolve(null),
        syncCloudFontsToWordCraftIdb().catch(() => ({ total: 0, added: 0, fonts: [] })),
      ]);
      setCloudFonts(fontSync.fonts);
      setFontsReady(true);

      if (!statusRes.ok) {
        setError('Bitte melde dich zuerst in HR Modular Cloud Systems an.');
        return;
      }
      const statusJson: BundleStatus = await statusRes.json();
      setBundle(statusJson);
      if (!statusJson.enabled) {
        setError('Das WordCraft-Plugin ist derzeit im Plugin-Hub deaktiviert.');
        return;
      }
      if (nodeRes) {
        const nodeJson = await nodeRes.json();
        if (!nodeRes.ok) {
          setError(nodeJson.error || 'Dokument konnte nicht geladen werden.');
          return;
        }
        setNode(nodeJson.node);
        setCanEdit(nodeJson.permission === 'owner' || nodeJson.permission === 'edit');
      }
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [initialNodeId]);

  useEffect(() => { void loadMeta(); }, [loadMeta]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  useEffect(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (!autoSaveEnabled || !dirty || !appReady || !node || !canEdit) return;

    autoSaveTimerRef.current = setTimeout(async () => {
      if (savingInFlightRef.current) return;
      const api = getWordCraftApi();
      if (!api) return;
      try {
        nextSaveIsAutoRef.current = true;
        const res = await api.execute('file.save', {});
        if (extractApiError(res)) nextSaveIsAutoRef.current = false;
      } catch {
        nextSaveIsAutoRef.current = false;
      }
    }, 3000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [autoSaveEnabled, dirty, appReady, node, canEdit, getWordCraftApi]);

  const sendCurrentDocumentToWordCraft = useCallback(async () => {
    const targetNode = nodeRef.current;
    const win = iframeRef.current?.contentWindow;
    if (!targetNode || !win) return;
    try {
      let bytes: Uint8Array | null = null;
      const prefetched = prefetchedDocRef.current;
      if (prefetched && prefetched.nodeId === targetNode._id) {
        prefetchedDocRef.current = null;
        bytes = await prefetched.promise;
      }
      if (!bytes) {
        showBanner('info', `Lade „${targetNode.name}“ in WordCraft...`);
        const cacheBuster = encodeURIComponent(targetNode.updatedAt || String(Date.now()));
        const res = await fetch(
          `/api/files/${encodeURIComponent(targetNode._id)}/download?inline=1&v=${targetNode.version || 1}&t=${cacheBuster}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          showBanner('err', 'Datei konnte nicht vom Cloud-Server geladen werden.');
          return;
        }
        bytes = new Uint8Array(await res.arrayBuffer());
      }
      win.postMessage({ type: 'wordcraft:open', name: targetNode.name, bytes }, window.location.origin);
      showBanner('ok', `„${targetNode.name}“ bereit zur Bearbeitung.`);
      iframeRef.current?.focus();
    } catch {
      showBanner('err', 'Fehler beim Uebertragen der Datei an WordCraft.');
    }
  }, [showBanner]);

  const uploadNewFileToCloud = useCallback(
    async (fileName: string, rawBytes: Uint8Array, switchActive: boolean, triggerBrowserDownload: boolean) => {
      const targetNode = nodeRef.current;
      const safeCopy = new Uint8Array(rawBytes.byteLength);
      safeCopy.set(rawBytes);
      const bodyBlob = new Blob([safeCopy.buffer], { type: 'application/octet-stream' });

      const parentParam = targetNode?.parentId ? `&parentId=${encodeURIComponent(targetNode.parentId)}` : '';
      const res = await fetch(`/api/files/save-binary?name=${encodeURIComponent(fileName)}${parentParam}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bodyBlob,
      });
      const json = await res.json();
      if (!res.ok) {
        showBanner('err', json.error || 'Speichern/Export fehlgeschlagen.');
        return;
      }

      if (triggerBrowserDownload) {
        const a = document.createElement('a');
        a.href = `/api/files/${encodeURIComponent(json.node._id)}/download?t=${Date.now()}`;
        a.download = json.node.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }

      if (switchActive) {
        setNode(json.node);
        setDirty(false);
        window.history.replaceState(null, '', `/wordcraft/${encodeURIComponent(json.node._id)}`);
        showBanner('ok', `Als neue Cloud-Datei „${json.node.name}“ gespeichert (v${json.node.version}).`);
      } else {
        showBanner('ok', `Export „${json.node.name}“ im selben Cloud-Ordner gespeichert.`, json.node._id, json.node.name);
      }
    },
    [showBanner]
  );

  const handleWordCraftSave = useCallback(
    async (msgName: string, saveAs: boolean, rawBytes: ArrayBuffer | Uint8Array) => {
      const targetNode = nodeRef.current;
      const isAuto = nextSaveIsAutoRef.current;
      const forcedName = nextSaveTargetNameRef.current;
      const downloadAlso = nextSaveDownloadAlsoRef.current;
      nextSaveIsAutoRef.current = false;
      nextSaveTargetNameRef.current = null;
      nextSaveDownloadAlsoRef.current = false;

      const srcBytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
      const effectiveName = forcedName || msgName;

      if (
        saveAs &&
        !forcedName &&
        !isAuto &&
        targetNode &&
        effectiveName.toLowerCase() === targetNode.name.toLowerCase()
      ) {
        const copy = new Uint8Array(srcBytes.byteLength);
        copy.set(srcBytes);
        setPendingBackstageSaveAsBytes(copy);
        setSaveAsOpen(true);
        notifySaveWaiters();
        return;
      }

      if (!canEditRef.current && targetNode && !saveAs && effectiveName.toLowerCase() === targetNode.name.toLowerCase()) {
        showBanner('err', 'Nur-Lese-Freigabe: Bitte nutze „Speichern unter“ fuer eine eigene Kopie.');
        notifySaveWaiters();
        return;
      }

      const isSameFileOverwrite =
        Boolean(targetNode) &&
        !saveAs &&
        !forcedName &&
        effectiveName.toLowerCase() === targetNode!.name.toLowerCase();

      savingInFlightRef.current = true;
      try {
        if (isSameFileOverwrite && targetNode) {
          if (!isAuto) showBanner('info', `Speichere „${effectiveName}“ in der Cloud...`);
          const safeCopy = new Uint8Array(srcBytes.byteLength);
          safeCopy.set(srcBytes);
          const bodyBlob = new Blob([safeCopy.buffer], { type: 'application/octet-stream' });

          const res = await fetch(
            `/api/files/${encodeURIComponent(targetNode._id)}/binary${isAuto ? '?autosave=1' : ''}`,
            { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bodyBlob }
          );
          const json = await res.json();
          if (!res.ok) { showBanner('err', json.error || 'Speichern fehlgeschlagen.'); return; }
          setNode(json.node);
          setDirty(false);
          setLastAutoSavedAt(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
          if (!isAuto) showBanner('ok', `„${json.node.name}“ gespeichert (Version v${json.node.version}).`);
          return;
        }

        const isEditableSwitch =
          (saveAs || !targetNode) && /\.(docx|odt|rtf)$/i.test(effectiveName) && !downloadAlso;
        await uploadNewFileToCloud(effectiveName, srcBytes, isEditableSwitch, downloadAlso);
      } catch {
        showBanner('err', 'Netzwerkfehler beim Speichern in der Cloud.');
      } finally {
        savingInFlightRef.current = false;
        notifySaveWaiters();
      }
    },
    [notifySaveWaiters, showBanner, uploadNewFileToCloud]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      if (data.type === 'wordcraft:ready') {
        setAppReady(true);
        if (data.appVersion) setAppVersion(String(data.appVersion));
        void sendCurrentDocumentToWordCraft();
        void refreshAvailableFonts();
        setTimeout(() => void refreshAvailableFonts(), 1400);
        setTimeout(() => void refreshAvailableFonts(), 3500);
      } else if (data.type === 'wordcraft:dirty') {
        setDirty(Boolean(data.dirty));
      } else if (data.type === 'wordcraft:failed') {
        showBanner('err', `WordCraft Startfehler: ${data.error || 'WebGPU/WebGL2 Fehler'}. Teste WebGL2 oben rechts.`);
      } else if (data.type === 'wordcraft:save') {
        const name = typeof data.name === 'string' && data.name.trim() ? data.name : 'Dokument.docx';
        const saveAs = Boolean(data.saveAs);
        if (data.bytes instanceof ArrayBuffer || data.bytes instanceof Uint8Array) {
          void handleWordCraftSave(name, saveAs, data.bytes);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleWordCraftSave, refreshAvailableFonts, sendCurrentDocumentToWordCraft, showBanner]);

  const handleBackToCloud = async () => {
    if (dirty && canEdit && node && appReady) {
      if (autoSaveEnabled) {
        setLeaving(true);
        const api = getWordCraftApi();
        if (api) {
          const done = new Promise<void>((resolve) => {
            saveWaitersRef.current.push(resolve);
            setTimeout(resolve, 3000);
          });
          nextSaveIsAutoRef.current = true;
          try { await api.execute('file.save', {}); } catch { /* ignore */ }
          await done;
        }
        setLeaving(false);
        router.push('/');
        return;
      }
      if (!window.confirm('Es gibt ungespeicherte Aenderungen. Wirklich zur Cloud zurueckkehren?')) return;
    }
    router.push('/');
  };

  const triggerManualSave = async () => {
    if (!node) {
      setPendingBackstageSaveAsBytes(null);
      setSaveAsOpen(true);
      return;
    }
    const api = getWordCraftApi();
    if (!api) return;
    nextSaveIsAutoRef.current = false;
    try {
      const res = await api.execute('file.save', {});
      const err = extractApiError(res);
      if (err) showBanner('err', err);
    } catch (e) {
      showBanner('err', `Speichern fehlgeschlagen: ${e instanceof Error ? e.message : 'Fehler'}`);
    } finally {
      iframeRef.current?.focus();
    }
  };

  const triggerExport = async (fmt: (typeof EXPORT_FORMATS)[number]) => {
    setExportMenuOpen(false);
    const api = getWordCraftApi();
    if (!api) { showBanner('err', 'WordCraft ist noch nicht bereit.'); return; }
    const baseName = node?.name || 'Dokument.docx';
    const exportName = makeExportName(baseName, fmt.ext);
    nextSaveIsAutoRef.current = false;
    nextSaveTargetNameRef.current = exportName;
    nextSaveDownloadAlsoRef.current = true;
    showBanner('info', `Exportiere „${exportName}“...`);

    try {
      const res =
        fmt.cmd === 'file.exportPdf'
          ? await api.execute('file.exportPdf', { path: exportName })
          : fmt.cmd === 'file.exportPng'
          ? await api.execute('file.exportPng', { path: exportName })
          : await api.execute('file.saveAs', { path: exportName, copy: true });
      const err = extractApiError(res);
      if (err) {
        nextSaveTargetNameRef.current = null;
        nextSaveDownloadAlsoRef.current = false;
        showBanner('err', `Export fehlgeschlagen: ${err}`);
      }
    } catch (e) {
      nextSaveTargetNameRef.current = null;
      nextSaveDownloadAlsoRef.current = false;
      showBanner('err', `Export fehlgeschlagen: ${e instanceof Error ? e.message : 'Unbekannter Fehler'}`);
    } finally {
      iframeRef.current?.focus();
    }
  };

  const handleSaveAsConfirm = async (newName: string) => {
    if (pendingBackstageSaveAsBytes) {
      const bytes = pendingBackstageSaveAsBytes;
      setPendingBackstageSaveAsBytes(null);
      await uploadNewFileToCloud(newName, bytes, true, false);
      iframeRef.current?.focus();
      return;
    }
    const api = getWordCraftApi();
    if (!api) return;
    nextSaveIsAutoRef.current = false;
    nextSaveTargetNameRef.current = newName;
    nextSaveDownloadAlsoRef.current = false;
    const res = await api.execute('file.saveAs', { path: newName });
    const err = extractApiError(res);
    if (err) showBanner('err', err);
    iframeRef.current?.focus();
  };

  const authorParam = bundle?.authorName ? `&author=${encodeURIComponent(bundle.authorName)}` : '';
  const iframeSrc = `/wordcraft/index.html?host=parent${authorParam}${useWebgl ? '&webgl' : ''}`;

  return (
    <div className="h-screen flex flex-col bg-[#D6D6D6] dark:bg-[#242424] text-[#1E1E1E] dark:text-[#F0F0F0]">
      <header className="h-12 bg-[#C8C8C8] dark:bg-[#1E1E1E] border-b border-[#A8A8A8] dark:border-[#3D3D3D] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            disabled={leaving}
            onClick={() => void handleBackToCloud()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white dark:hover:bg-[#3E3E3E] px-2.5 py-1.5 transition shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{leaving ? 'Speichert...' : 'Cloud'}</span>
          </button>
          <HRBrandLogo className="h-6 w-6 shrink-0 hidden sm:block" />
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-bold text-xs sm:text-sm truncate max-w-[140px] sm:max-w-[240px]">
              {node ? node.name : 'WordCraft (Neu)'}
            </span>
            {node && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#D8E8FD] dark:bg-[#1E3A5F] text-[#0d66d0] dark:text-[#84B8F8] shrink-0">
                v{node.version || 1}
              </span>
            )}
            {dirty ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 shrink-0">
                {autoSaveEnabled && node ? 'Speichert gleich...' : 'Ungespeichert'}
              </span>
            ) : appReady ? (
              <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                <CheckCircle2 className="h-3 w-3" />
                {lastAutoSavedAt ? `Gespeichert ${lastAutoSavedAt}` : `WordCraft ${appVersion ? `v${appVersion}` : 'bereit'}`}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Live Schriftart- & Schriftgroessen-Waehler (umgeht leeres WASM-Ribbon-Dropdown!) */}
          {appReady && canEdit && (
            <div className="flex items-center gap-1 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !fontPickerOpen;
                    setFontPickerOpen(next);
                    if (next) void refreshAvailableFonts();
                  }}
                  className="inline-flex items-center justify-between gap-1.5 w-36 sm:w-44 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-white dark:bg-[#2B2B2B] hover:border-[#1473e6] px-2.5 py-1.5 text-left"
                  title="Schriftart fuer markierten Text oder Schreibposition waehlen"
                >
                  <span className="truncate" style={{ fontFamily: selectedFamily }}>{selectedFamily}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                </button>

                {fontPickerOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setFontPickerOpen(false)} />
                    <div className="absolute left-0 mt-1.5 w-64 rounded-xl bg-[#EDEDED] dark:bg-[#2F2F2F] border border-[#A4A4A4] dark:border-[#4A4A4A] shadow-2xl overflow-hidden z-50">
                      <div className="p-2 border-b border-[#CCCCCC] dark:border-[#444444]">
                        <input
                          type="text"
                          autoFocus
                          value={fontFilter}
                          onChange={(e) => setFontFilter(e.target.value)}
                          placeholder={`Schrift suchen (${availableFamilies.length})...`}
                          className="w-full rounded-md border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1 text-xs outline-none focus:border-[#1473e6]"
                        />
                      </div>
                      <div className="max-h-72 overflow-y-auto py-1">
                        {availableFamilies
                          .filter((f) => !fontFilter.trim() || f.toLowerCase().includes(fontFilter.trim().toLowerCase()))
                          .map((fam) => (
                            <button
                              key={fam}
                              type="button"
                              onClick={() => void applyFontFamily(fam)}
                              className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition ${
                                fam.toLowerCase() === selectedFamily.toLowerCase()
                                  ? 'bg-[#1473e6] text-white font-semibold'
                                  : 'hover:bg-[#DCDCDC] dark:hover:bg-[#3E3E3E]'
                              }`}
                            >
                              <span className="truncate">{fam}</span>
                              {fam.toLowerCase() === selectedFamily.toLowerCase() && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                            </button>
                          ))}
                      </div>
                      <div className="p-1.5 border-t border-[#CCCCCC] dark:border-[#444444] bg-[#E2E2E2] dark:bg-[#282828]">
                        <button
                          type="button"
                          onClick={() => { setFontPickerOpen(false); setFontsModalOpen(true); }}
                          className="w-full text-center text-[11px] font-semibold text-[#1473e6] hover:underline py-1"
                        >
                          + Weitere Schriftarten (.ttf/.otf) hochladen
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <select
                value={selectedFontSize}
                onChange={(e) => void applyFontSize(e.target.value)}
                title="Schriftgroesse (pt)"
                className="hidden sm:block w-16 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-white dark:bg-[#2B2B2B] px-1.5 py-1.5 outline-none focus:border-[#1473e6]"
              >
                {FONT_SIZES.map((sz) => (
                  <option key={sz} value={String(sz)}>{sz} pt</option>
                ))}
              </select>
            </div>
          )}

          {appReady && canEdit && (
            <label className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#DFDFDF] dark:bg-[#2C2C2C] cursor-pointer select-none">
              <input type="checkbox" checked={autoSaveEnabled} onChange={(e) => setAutoSaveEnabled(e.target.checked)} className="h-3.5 w-3.5 accent-[#1473e6]" />
              <span>AutoSave</span>
            </label>
          )}
          {appReady && canEdit && (
            <button type="button" onClick={() => void triggerManualSave()} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1.5 transition">
              <Save className="h-3.5 w-3.5" /><span className="hidden sm:inline">Speichern</span>
            </button>
          )}
          {appReady && (
            <button type="button" onClick={() => { setPendingBackstageSaveAsBytes(null); setSaveAsOpen(true); }} className="inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white px-2.5 py-1.5">
              <CopyPlus className="h-3.5 w-3.5 text-[#1473e6]" /><span className="hidden xl:inline">Speichern unter</span>
            </button>
          )}
          {appReady && (
            <div className="relative">
              <button type="button" onClick={() => setExportMenuOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white px-2.5 py-1.5">
                <FileDown className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" /><span className="hidden sm:inline">Export</span><ChevronDown className="h-3 w-3" />
              </button>
              {exportMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-[#EDEDED] dark:bg-[#2F2F2F] border border-[#A4A4A4] dark:border-[#4A4A4A] shadow-2xl py-1.5 z-50">
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#A0A0A0]">In Cloud &amp; PC exportieren</div>
                    {EXPORT_FORMATS.map((fmt) => (
                      <button key={fmt.id} type="button" onClick={() => void triggerExport(fmt)} className="w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-[#DCDCDC] dark:hover:bg-[#3E3E3E] flex items-center justify-between">
                        <span>{fmt.label}</span><span className="text-[10px] font-mono text-[#666666]">{fmt.ext}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <button type="button" onClick={() => setFontsModalOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white px-2.5 py-1.5">
            <Type className="h-3.5 w-3.5 text-[#1473e6]" /><span className="hidden lg:inline">Schriften ({cloudFonts.length})</span>
          </button>
          <button type="button" onClick={() => { setUseWebgl((v) => !v); setAppReady(false); setReloadKey((k) => k + 1); }} className="hidden sm:inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] bg-[#E6E6E6] dark:bg-[#323232] px-2 py-1.5">
            <Cpu className="h-3.5 w-3.5 text-[#1473e6]" /><span className="hidden xl:inline">{useWebgl ? 'WebGL2' : 'GPU'}</span>
          </button>
          <button type="button" onClick={() => { setAppReady(false); setReloadKey((k) => k + 1); }} className="p-1.5 rounded-lg border border-[#A4A4A4] bg-[#E6E6E6] dark:bg-[#323232]">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {statusBanner && (
        <div className={`px-4 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 border-b shrink-0 ${statusBanner.type === 'ok' ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : statusBanner.type === 'err' ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-[#E3EEF9] border-[#96B8E0] text-[#0d66d0]'}`}>
          <span className="flex items-center gap-2">
            {statusBanner.type === 'ok' ? <Save className="h-3.5 w-3.5" /> : statusBanner.type === 'err' ? <AlertTriangle className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
            {statusBanner.text}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {statusBanner.downloadNodeId && (
              <a href={`/api/files/${encodeURIComponent(statusBanner.downloadNodeId)}/download?t=${Date.now()}`} className="inline-flex items-center gap-1 rounded bg-emerald-700 text-white px-2.5 py-0.5 text-[11px]">
                <Download className="h-3 w-3" /> {statusBanner.downloadName || 'Herunterladen'}
              </a>
            )}
            <button onClick={() => setStatusBanner(null)} className="text-[11px] underline">OK</button>
          </div>
        </div>
      )}

      <main className="flex-1 min-h-0 flex">
        {loading || !fontsReady ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#555555]">Lade WordCraft &amp; Cloud-Schriftarten...</div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] p-6 shadow-xl space-y-3 text-center">
              <AlertTriangle className="h-10 w-10 text-amber-600 mx-auto" />
              <h1 className="font-bold text-base">WordCraft nicht verfuegbar</h1>
              <p className="text-xs text-[#555555]">{error}</p>
              <Link href="/" className="inline-block rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-4 py-2">Zurueck zur Cloud</Link>
            </div>
          </div>
        ) : !bundle?.installed ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-xl w-full rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] p-7 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-[#2E3238] text-[#60A5FA] flex items-center justify-center shrink-0"><Terminal className="h-6 w-6" /></div>
                <div>
                  <h1 className="text-lg font-bold">WordCraft WebAssembly-Bundle installieren</h1>
                  <p className="text-xs text-[#555555]">Starte im Ordner <code>hr-modular-cloud</code> den Craft-Suite-Installer:</p>
                </div>
              </div>
              <code className="block bg-[#222222] text-emerald-300 p-3.5 rounded-xl font-mono text-xs">Windows: install-craft-suite.bat<br />Linux:   ./install-craft-suite.sh</code>
              <div className="flex justify-end gap-2">
                <Link href="/" className="rounded-lg border border-[#A8A8A8] bg-[#E2E2E2] px-4 py-2 text-xs font-medium">Zurueck</Link>
                <button onClick={() => void loadMeta()} className="rounded-lg bg-[#1473e6] text-white font-semibold px-4 py-2 text-xs">Erneut pruefen</button>
              </div>
            </div>
          </div>
        ) : (
          <iframe key={reloadKey} ref={iframeRef} src={iframeSrc} title={node ? `WordCraft - ${node.name}` : 'WordCraft'} className="w-full h-full border-0 bg-[#E6E6E6]" allow="fullscreen; clipboard-read; clipboard-write; local-fonts" allowFullScreen />
        )}
      </main>

      {saveAsOpen && (
        <CraftSaveAsModal
          initialName={node ? `${node.name.replace(/\.[^.]+$/, '')} (Kopie)${node.name.match(/\.[^.]+$/)?.[0] || '.docx'}` : 'Neues Dokument.docx'}
          defaultExt=".docx"
          onConfirm={handleSaveAsConfirm}
          onClose={() => { setSaveAsOpen(false); setPendingBackstageSaveAsBytes(null); }}
        />
      )}

      {fontsModalOpen && (
        <CloudFontsModal
          fonts={cloudFonts}
          onUploaded={async () => {
            const synced = await syncCloudFontsToWordCraftIdb();
            setCloudFonts(synced.fonts);
            setAppReady(false);
            setReloadKey((k) => k + 1);
          }}
          onDeleted={async (name) => {
            await fetch(`/api/fonts/${encodeURIComponent(name)}`, { method: 'DELETE' });
            await removeFontFromWordCraftIdb(name);
            const synced = await syncCloudFontsToWordCraftIdb();
            setCloudFonts(synced.fonts);
          }}
          onClose={() => setFontsModalOpen(false)}
        />
      )}
    </div>
  );
}
