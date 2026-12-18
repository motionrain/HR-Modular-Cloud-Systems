'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, CheckCircle2, AlertTriangle, RefreshCw, Terminal, Save, Cpu,
  Download, FileDown, CopyPlus, ChevronDown,
} from 'lucide-react';
import { CloudNode } from '@/types';
import { HRBrandLogo } from '@/components/icons/HRIcons';
import { decodeBase64ToBytes, extractApiError, extractBase64FromResult } from '@/lib/base64-client';
import { CraftSaveAsModal } from '@/components/craft/CraftModals';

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

const GRID_EXPORTS = [
  { id: 'pdf', label: 'PDF-Dokument (.pdf)', mode: 'pdf', ext: '.pdf' },
  { id: 'xlsx', label: 'Excel-Kopie (.xlsx)', mode: 'xlsx', ext: '.xlsx' },
  { id: 'csv', label: 'CSV-Tabelle (.csv)', mode: 'csv', ext: '.csv' },
  { id: 'tsv', label: 'TSV-Tabelle (.tsv)', mode: 'tsv', ext: '.tsv' },
  { id: 'html', label: 'Webseite (.html)', mode: 'html', ext: '.html' },
  { id: 'json', label: 'JSON-Daten (.json)', mode: 'json', ext: '.json' },
] as const;

function makeExportName(currentName: string, newExt: string): string {
  const stem = currentName.replace(/\.[^.]+$/, '') || 'Tabelle';
  const candidate = `${stem}${newExt}`;
  if (candidate.toLowerCase() === currentName.toLowerCase()) {
    return `${stem} (Export)${newExt}`;
  }
  return candidate;
}

export function GridCraftEditorClient({ initialNodeId }: { initialNodeId: string | null }) {
  const router = useRouter();
  const [bundle, setBundle] = useState<BundleStatus | null>(null);
  const [node, setNode] = useState<CloudNode | null>(null);
  const [canEdit, setCanEdit] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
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
  const nextSaveIsCopyRef = useRef<boolean>(false);
  const nextSaveDownloadAlsoRef = useRef<boolean>(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingInFlightRef = useRef<boolean>(false);
  const saveWaitersRef = useRef<Array<() => void>>([]);
  const pdfHandledByBridgeRef = useRef<boolean>(false);

  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [saveAsOpen, setSaveAsOpen] = useState<boolean>(false);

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

  const getGridCraftApi = useCallback((): CraftPageApi | null => {
    const win = iframeRef.current?.contentWindow as (Window & { gridcraft?: CraftPageApi }) | null;
    return win?.gridcraft || null;
  }, []);

  const notifySaveWaiters = useCallback(() => {
    const list = saveWaitersRef.current.splice(0);
    for (const fn of list) fn();
  }, []);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    // Arbeitsmappe sofort parallel vorladen, waehrend Status, Metadaten & WASM starten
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
      const [statusRes, nodeRes] = await Promise.all([
        fetch('/api/gridcraft/status', { cache: 'no-store' }),
        initialNodeId
          ? fetch(`/api/files/${encodeURIComponent(initialNodeId)}`, { cache: 'no-store' })
          : Promise.resolve(null),
      ]);
      if (!statusRes.ok) {
        setError('Bitte melde dich zuerst in HR Modular Cloud Systems an.');
        return;
      }
      const statusJson: BundleStatus = await statusRes.json();
      setBundle(statusJson);
      if (!statusJson.enabled) {
        setError('Das GridCraft-Plugin ist derzeit im Plugin-Hub deaktiviert.');
        return;
      }
      if (nodeRes) {
        const nodeJson = await nodeRes.json();
        if (!nodeRes.ok) {
          setError(nodeJson.error || 'Arbeitsmappe konnte nicht geladen werden.');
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
      const api = getGridCraftApi();
      if (!api) return;
      try {
        nextSaveIsAutoRef.current = true;
        await api.execute('file.save', {});
      } catch {
        nextSaveIsAutoRef.current = false;
      }
    }, 3000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [autoSaveEnabled, dirty, appReady, node, canEdit, getGridCraftApi]);

  const sendCurrentWorkbookToGridCraft = useCallback(async () => {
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
        showBanner('info', `Lade „${targetNode.name}“ in GridCraft...`);
        const cacheBuster = encodeURIComponent(targetNode.updatedAt || String(Date.now()));
        const res = await fetch(
          `/api/files/${encodeURIComponent(targetNode._id)}/download?inline=1&v=${targetNode.version || 1}&t=${cacheBuster}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          showBanner('err', 'Arbeitsmappe konnte nicht vom Cloud-Server geladen werden.');
          return;
        }
        bytes = new Uint8Array(await res.arrayBuffer());
      }
      win.postMessage({ type: 'gridcraft:open', name: targetNode.name, bytes }, window.location.origin);
      showBanner('ok', `„${targetNode.name}“ bereit zur Bearbeitung.`);
      iframeRef.current?.focus();
    } catch {
      showBanner('err', 'Fehler beim Uebertragen der Arbeitsmappe an GridCraft.');
    }
  }, [showBanner]);

  const saveBytesToCloud = useCallback(
    async (
      fileName: string,
      rawBytes: Uint8Array,
      opts: { overwriteActive: boolean; isAuto: boolean; switchActive: boolean; downloadAlso: boolean }
    ) => {
      const targetNode = nodeRef.current;
      const safeCopy = new Uint8Array(rawBytes.byteLength);
      safeCopy.set(rawBytes);
      const bodyBlob = new Blob([safeCopy.buffer], { type: 'application/octet-stream' });

      savingInFlightRef.current = true;
      try {
        if (opts.overwriteActive && targetNode) {
          if (!opts.isAuto) showBanner('info', `Speichere „${fileName}“ in der Cloud...`);
          const res = await fetch(
            `/api/files/${encodeURIComponent(targetNode._id)}/binary${opts.isAuto ? '?autosave=1' : ''}`,
            { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bodyBlob }
          );
          const json = await res.json();
          if (!res.ok) { showBanner('err', json.error || 'Speichern fehlgeschlagen.'); return; }
          setNode(json.node);
          setDirty(false);
          setLastAutoSavedAt(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
          if (!opts.isAuto) showBanner('ok', `„${json.node.name}“ gespeichert (Version v${json.node.version}).`);
          return;
        }

        const parentParam = targetNode?.parentId ? `&parentId=${encodeURIComponent(targetNode.parentId)}` : '';
        const res = await fetch(`/api/files/save-binary?name=${encodeURIComponent(fileName)}${parentParam}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: bodyBlob,
        });
        const json = await res.json();
        if (!res.ok) { showBanner('err', json.error || 'Export/Speichern fehlgeschlagen.'); return; }

        if (opts.downloadAlso) {
          const a = document.createElement('a');
          a.href = `/api/files/${encodeURIComponent(json.node._id)}/download?t=${Date.now()}`;
          a.download = json.node.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }

        if (opts.switchActive) {
          setNode(json.node);
          setDirty(false);
          window.history.replaceState(null, '', `/gridcraft/${encodeURIComponent(json.node._id)}`);
          showBanner('ok', `Als Cloud-Arbeitsmappe „${json.node.name}“ gespeichert (v${json.node.version}).`);
        } else {
          showBanner('ok', `Export „${json.node.name}“ im selben Cloud-Ordner gespeichert.`, json.node._id, json.node.name);
        }
      } catch {
        showBanner('err', 'Netzwerkfehler beim Speichern in der Cloud.');
      } finally {
        savingInFlightRef.current = false;
        notifySaveWaiters();
      }
    },
    [notifySaveWaiters, showBanner]
  );

  const handleGridCraftSave = useCallback(
    async (msgName: string, isExport: boolean, rawBytes: ArrayBuffer | Uint8Array) => {
      const targetNode = nodeRef.current;
      const isAuto = nextSaveIsAutoRef.current;
      const forcedName = nextSaveTargetNameRef.current;
      const isCopy = nextSaveIsCopyRef.current;
      const downloadAlso = nextSaveDownloadAlsoRef.current;

      nextSaveIsAutoRef.current = false;
      nextSaveTargetNameRef.current = null;
      nextSaveIsCopyRef.current = false;
      nextSaveDownloadAlsoRef.current = false;

      if (isExport && msgName.toLowerCase().endsWith('.pdf')) {
        pdfHandledByBridgeRef.current = true;
      }

      const effectiveName = forcedName || msgName;
      const srcBytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);

      if (!canEditRef.current && targetNode && !isExport && !forcedName) {
        showBanner('err', 'Nur-Lese-Freigabe: Bitte nutze „Speichern unter“ fuer eine eigene Kopie.');
        notifySaveWaiters();
        return;
      }

      const isSameFileOverwrite =
        !isExport && !forcedName && !isCopy && Boolean(targetNode) && effectiveName.toLowerCase() === targetNode!.name.toLowerCase();

      await saveBytesToCloud(effectiveName, srcBytes, {
        overwriteActive: isSameFileOverwrite,
        isAuto,
        switchActive: !isExport && !isCopy,
        downloadAlso,
      });
    },
    [notifySaveWaiters, saveBytesToCloud, showBanner]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      if (data.type === 'gridcraft:ready') {
        setAppReady(true);
        if (data.appVersion) setAppVersion(String(data.appVersion));
        void sendCurrentWorkbookToGridCraft();
      } else if (data.type === 'gridcraft:dirty') {
        setDirty(Boolean(data.dirty));
      } else if (data.type === 'gridcraft:failed') {
        showBanner('err', `GridCraft Startfehler: ${data.error || 'WebGPU/WebGL2 Fehler'}. Teste WebGL2 oben rechts.`);
      } else if (data.type === 'gridcraft:save') {
        const name = typeof data.name === 'string' && data.name.trim() ? data.name : 'Book.xlsx';
        const isExport = typeof data.export === 'boolean' ? data.export : !name.toLowerCase().endsWith('.xlsx');
        if (data.bytes instanceof ArrayBuffer || data.bytes instanceof Uint8Array) {
          void handleGridCraftSave(name, isExport, data.bytes);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleGridCraftSave, sendCurrentWorkbookToGridCraft, showBanner]);

  const handleBackToCloud = async () => {
    if (dirty && canEdit && node && appReady) {
      if (autoSaveEnabled) {
        setLeaving(true);
        const api = getGridCraftApi();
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
    if (!node) { setSaveAsOpen(true); return; }
    const api = getGridCraftApi();
    if (!api) return;
    nextSaveIsAutoRef.current = false;
    try {
      await api.execute('file.save', {});
    } catch (e) {
      showBanner('err', `Speichern fehlgeschlagen: ${e instanceof Error ? e.message : 'Fehler'}`);
    } finally {
      iframeRef.current?.focus();
    }
  };

  const triggerExport = async (fmt: (typeof GRID_EXPORTS)[number]) => {
    setExportMenuOpen(false);
    const api = getGridCraftApi();
    if (!api) { showBanner('err', 'GridCraft ist noch nicht bereit.'); return; }
    const baseName = node?.name || 'Tabelle.xlsx';
    const exportName = makeExportName(baseName, fmt.ext);
    showBanner('info', `Exportiere „${exportName}“...`);

    try {
      if (fmt.mode === 'pdf') {
        pdfHandledByBridgeRef.current = false;
        nextSaveIsAutoRef.current = false;
        nextSaveTargetNameRef.current = exportName;
        nextSaveIsCopyRef.current = true;
        nextSaveDownloadAlsoRef.current = true;

        const res = await api.execute('file.exportPdf', {});
        const err = extractApiError(res);
        if (err) {
          nextSaveTargetNameRef.current = null;
          nextSaveIsCopyRef.current = false;
          nextSaveDownloadAlsoRef.current = false;
          showBanner('err', `PDF-Export fehlgeschlagen: ${err}`);
          return;
        }
        await new Promise((r) => setTimeout(r, 250));
        if (!pdfHandledByBridgeRef.current) {
          const b64 = extractBase64FromResult(res);
          if (b64) {
            nextSaveTargetNameRef.current = null;
            nextSaveIsCopyRef.current = false;
            nextSaveDownloadAlsoRef.current = false;
            await saveBytesToCloud(exportName, decodeBase64ToBytes(b64), {
              overwriteActive: false, isAuto: false, switchActive: false, downloadAlso: true,
            });
          }
        }
        return;
      }

      const res = await api.execute('file.saveBytes', { format: fmt.mode });
      const err = extractApiError(res);
      if (err) { showBanner('err', `Export fehlgeschlagen: ${err}`); return; }
      const b64 = extractBase64FromResult(res);
      if (!b64) { showBanner('err', 'GridCraft hat keine Export-Daten geliefert.'); return; }
      await saveBytesToCloud(exportName, decodeBase64ToBytes(b64), {
        overwriteActive: false, isAuto: false, switchActive: false, downloadAlso: true,
      });
    } catch (e) {
      showBanner('err', `Export fehlgeschlagen: ${e instanceof Error ? e.message : 'Unbekannter Fehler'}`);
    } finally {
      iframeRef.current?.focus();
    }
  };

  const handleSaveAsConfirm = async (newName: string) => {
    const api = getGridCraftApi();
    if (!api) return;
    try {
      const res = await api.execute('file.saveBytes', { format: 'xlsx' });
      const b64 = extractBase64FromResult(res);
      if (b64) {
        await saveBytesToCloud(newName, decodeBase64ToBytes(b64), {
          overwriteActive: false, isAuto: false, switchActive: true, downloadAlso: false,
        });
      } else {
        nextSaveIsAutoRef.current = false;
        nextSaveTargetNameRef.current = newName;
        nextSaveIsCopyRef.current = false;
        nextSaveDownloadAlsoRef.current = false;
        await api.execute('file.save', {});
      }
    } catch (e) {
      showBanner('err', `Speichern unter fehlgeschlagen: ${e instanceof Error ? e.message : 'Fehler'}`);
    } finally {
      iframeRef.current?.focus();
    }
  };

  const authorParam = bundle?.authorName ? `&author=${encodeURIComponent(bundle.authorName)}` : '';
  const iframeSrc = `/gridcraft/index.html?host=parent${authorParam}${useWebgl ? '&webgl' : ''}`;

  return (
    <div className="h-screen flex flex-col bg-[#D6D6D6] dark:bg-[#242424] text-[#1E1E1E] dark:text-[#F0F0F0]">
      <header className="h-12 bg-[#C8C8C8] dark:bg-[#1E1E1E] border-b border-[#A8A8A8] dark:border-[#3D3D3D] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" disabled={leaving} onClick={() => void handleBackToCloud()} className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white px-2.5 py-1.5 shrink-0">
            <ArrowLeft className="h-3.5 w-3.5" /><span className="hidden sm:inline">{leaving ? 'Speichert...' : 'Cloud'}</span>
          </button>
          <HRBrandLogo className="h-6 w-6 shrink-0 hidden sm:block" />
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-bold text-xs sm:text-sm truncate max-w-[140px] sm:max-w-[240px]">{node ? node.name : 'GridCraft (Neu)'}</span>
            {node && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 shrink-0">v{node.version || 1}</span>}
            {bundle?.wasmFile === 'gridcraft-web-1c8d4f5cb124dca7_bg.wasm' && (
              <span
                className="hidden xl:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 shrink-0"
                title="In der Standard-GitHub-WASM fehlen Fett/Kursiv-Schriftschnitte. Starte einmalig patch-gridcraft-styles.bat fuer echtes Fett & Kursiv."
              >
                Tipp: patch-gridcraft-styles.bat fuer Fett/Kursiv
              </span>
            )}
            {dirty ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 shrink-0">{autoSaveEnabled && node ? 'Speichert gleich...' : 'Ungespeichert'}</span>
            ) : appReady ? (
              <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                <CheckCircle2 className="h-3 w-3" />{lastAutoSavedAt ? `Gespeichert ${lastAutoSavedAt}` : `GridCraft ${appVersion ? `v${appVersion}` : 'bereit'}`}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {appReady && canEdit && (
            <label className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#DFDFDF] dark:bg-[#2C2C2C] cursor-pointer select-none">
              <input type="checkbox" checked={autoSaveEnabled} onChange={(e) => setAutoSaveEnabled(e.target.checked)} className="h-3.5 w-3.5 accent-emerald-600" />
              <span>AutoSave</span>
            </label>
          )}
          {appReady && canEdit && (
            <button type="button" onClick={() => void triggerManualSave()} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1.5 transition">
              <Save className="h-3.5 w-3.5" /><span className="hidden sm:inline">Speichern</span>
            </button>
          )}
          {appReady && (
            <button type="button" onClick={() => setSaveAsOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#323232] hover:bg-white px-2.5 py-1.5">
              <CopyPlus className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" /><span className="hidden xl:inline">Speichern unter</span>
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
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#666666]">In Cloud &amp; PC exportieren</div>
                    {GRID_EXPORTS.map((fmt) => (
                      <button key={fmt.id} type="button" onClick={() => void triggerExport(fmt)} className="w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-[#DCDCDC] dark:hover:bg-[#3E3E3E] flex items-center justify-between">
                        <span>{fmt.label}</span><span className="text-[10px] font-mono text-[#666666]">{fmt.ext}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <button type="button" onClick={() => { setUseWebgl((v) => !v); setAppReady(false); setReloadKey((k) => k + 1); }} className="hidden sm:inline-flex items-center gap-1 text-xs font-medium rounded-lg border border-[#A4A4A4] bg-[#E6E6E6] dark:bg-[#323232] px-2 py-1.5">
            <Cpu className="h-3.5 w-3.5 text-emerald-700" /><span className="hidden xl:inline">{useWebgl ? 'WebGL2' : 'GPU'}</span>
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
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#555555]">Pruefe GridCraft WebAssembly-Bundle...</div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] p-6 shadow-xl space-y-3 text-center">
              <AlertTriangle className="h-10 w-10 text-amber-600 mx-auto" />
              <h1 className="font-bold text-base">GridCraft nicht verfuegbar</h1>
              <p className="text-xs text-[#555555]">{error}</p>
              <Link href="/" className="inline-block rounded-lg bg-[#1473e6] text-white text-xs font-semibold px-4 py-2">Zurueck zur Cloud</Link>
            </div>
          </div>
        ) : !bundle?.installed ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-xl w-full rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] p-7 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-emerald-800 text-emerald-200 flex items-center justify-center shrink-0"><Terminal className="h-6 w-6" /></div>
                <div>
                  <h1 className="text-lg font-bold">GridCraft WebAssembly-Bundle installieren</h1>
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
          <iframe key={reloadKey} ref={iframeRef} src={iframeSrc} title={node ? `GridCraft - ${node.name}` : 'GridCraft'} className="w-full h-full border-0 bg-[#F3F3F3]" allow="fullscreen; clipboard-read; clipboard-write" allowFullScreen />
        )}
      </main>

      {saveAsOpen && (
        <CraftSaveAsModal
          initialName={node ? `${node.name.replace(/\.[^.]+$/, '')} (Kopie).xlsx` : 'Neue Tabelle.xlsx'}
          defaultExt=".xlsx"
          onConfirm={handleSaveAsConfirm}
          onClose={() => setSaveAsOpen(false)}
        />
      )}
    </div>
  );
}
