'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  FileText,
  Download,
  Share2,
  Trash2,
  Edit3,
  Eye,
  ExternalLink,
  PenTool,
  Table2,
  Presentation,
  ChevronRight,
  ChevronLeft,
  Home,
  RefreshCw,
  Users,
  Clock,
  Link2,
  LayoutGrid,
  List,
  Images,
  AlertCircle,
  CheckCircle2,
  FolderArchive,
  FolderInput,
  Globe,
  Lock,
  ShieldCheck,
  Camera,
  MoreVertical,
  Plus,
  Search,
  X,
  Copy,
  Check,
  CheckSquare,
  ArrowUpDown,
  CornerLeftUp,
  GripVertical,
} from 'lucide-react';
import { CloudNode, PublicUser, ShareRecord } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { canWriteGlobalFolder } from '@/lib/roles';
import { ShareModal } from '@/components/files/ShareModal';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';
import { NewOfficeDocModal } from '@/components/files/NewOfficeDocModal';
import { BulkActionBar } from '@/components/files/BulkActionBar';
import { UploadQueueItem, UploadQueuePanel } from '@/components/files/UploadQueuePanel';
import { MoveNodesModal } from '@/components/files/MoveNodesModal';
import { ImageGalleryView } from '@/components/files/ImageGalleryView';
import { ImageGalleryLightbox } from '@/components/files/ImageGalleryLightbox';
import {
  DECKCRAFT_EXT_REGEX,
  FileQuickFilter,
  FileSortDir,
  FileSortField,
  FileViewMode,
  getFileDownloadUrl,
  getFileInlineUrl,
  GRIDCRAFT_EXT_REGEX,
  HR_CLOUD_DRAG_MIME,
  isDocumentNode,
  isMediaNode,
  isPreviewableImage,
  NodeIcon,
  WORDCRAFT_EXT_REGEX,
} from '@/components/files/file-utils';
import { ReceiptScannerModal } from '@/components/finance/ReceiptScannerModal';
import { IconDocumentNew, IconFolderNew, IconUpload } from '@/components/icons/HRIcons';

export interface FilesModuleProps {
  user: PublicUser;
  searchQuery: string;
  onQuotaRefresh: () => Promise<void>;
  uploadButtonLabel?: string;
}

type FileTab = 'my' | 'global' | 'admin-vault' | 'shared' | 'my-shares' | 'recent';

interface BreadcrumbItem {
  _id: string;
  name: string;
}

const MAX_CONCURRENT_UPLOADS = 3;

export function FilesModule({ user, searchQuery, onQuotaRefresh, uploadButtonLabel = 'Hochladen' }: FilesModuleProps) {
  const [activeTab, setActiveTab] = useState<FileTab>('my');
  const [parentId, setParentId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<CloudNode[]>([]);
  const [myShares, setMyShares] = useState<ShareRecord[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [currentPermission, setCurrentPermission] = useState<string>('owner');
  const [globalInfo, setGlobalInfo] = useState<{
    enabled: boolean;
    folderName: string;
    description: string;
    rootId: string;
    canWrite: boolean;
  } | null>(null);

  // Modulare Ansicht, Filter & Sortierung
  const [viewMode, setViewMode] = useState<FileViewMode>('list');
  const [quickFilter, setQuickFilter] = useState<FileQuickFilter>('all');
  const [sortField, setSortField] = useState<FileSortField>('name');
  const [sortDir, setSortDir] = useState<FileSortDir>('asc');

  // Mehrfachauswahl (Multi-Select)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [mobileSelectMode, setMobileSelectMode] = useState(false);
  const lastClickedIdRef = useRef<string | null>(null);

  // Batch-Status & Verschieben-Modal
  const [zipBusy, setZipBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveModalNodes, setMoveModalNodes] = useState<CloudNode[] | null>(null);

  // Drag & Drop (Externer OS-Upload vs. Internes Cloud-Verschieben)
  const [externalDragging, setExternalDragging] = useState(false);
  const [draggingNodeIds, setDraggingNodeIds] = useState<string[]>([]);
  const draggingNodeIdsRef = useRef<string[]>([]);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropTargetKind, setDropTargetKind] = useState<'move' | 'upload' | null>(null);

  // Parallele Multi-Upload-Warteschlange
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const activeUploadIdsRef = useRef<Set<string>>(new Set());
  const uploadQueueRef = useRef<UploadQueueItem[]>([]);
  const refreshAfterUploadTimerRef = useRef<number | null>(null);

  // Bildergalerie Lightbox
  const [lightboxState, setLightboxState] = useState<{
    open: boolean;
    index: number;
    slideshow: boolean;
  } | null>(null);

  // Mobile-Komfort: Lokale Schnellsuche + Bottom-Sheets
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [mobileActionNode, setMobileActionNode] = useState<CloudNode | null>(null);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    type: 'ok' | 'err';
    text: string;
    actionHref?: string;
    actionLabel?: string;
  } | null>(null);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [renamingNode, setRenamingNode] = useState<CloudNode | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [shareNode, setShareNode] = useState<CloudNode | null>(null);
  const [previewNode, setPreviewNode] = useState<CloudNode | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (type: 'ok' | 'err', text: string, actionHref?: string, actionLabel?: string) => {
      setToast({ type, text, actionHref, actionLabel });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 6000);
    },
    []
  );

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'my-shares') {
        const res = await fetch('/api/shares', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          setMyShares(json.shares || []);
        }
        setNodes([]);
        setBreadcrumbs([]);
        return;
      }

      const params = new URLSearchParams();
      params.set('view', activeTab);
      if (
        parentId &&
        (activeTab === 'my' ||
          activeTab === 'shared' ||
          activeTab === 'global' ||
          activeTab === 'admin-vault')
      ) {
        params.set('parentId', parentId);
      }
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }

      const res = await fetch(`/api/files?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Dateien konnten nicht geladen werden');
        return;
      }
      setNodes(json.nodes || []);
      setBreadcrumbs(json.breadcrumbs || []);
      setCurrentPermission(json.currentPermission || 'owner');
    } catch {
      showToast('err', 'Verbindungsfehler beim Laden der Dateien.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, parentId, searchQuery, showToast]);

  useEffect(() => {
    fetch('/api/admin/global-folder', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.settings) {
          setGlobalInfo({
            enabled: Boolean(json.settings.enabled),
            folderName: json.settings.folderName || 'Globaler Ordner',
            description: json.settings.description || '',
            rootId: json.rootId || 'hr_global_folder_root',
            canWrite: Boolean(json.canWrite),
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  // Auswahl beim Ordner-/Tab-Wechsel zuruecksetzen
  useEffect(() => {
    setSelectedIds(new Set());
    setMobileSelectMode(false);
    lastClickedIdRef.current = null;
  }, [activeTab, parentId]);

  // Auswahl bereinigen, falls Elemente geloescht/verschoben wurden
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(nodes.map((n) => n._id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [nodes]);

  const isAdmin = user.role === 'admin';
  const userCanWriteGlobal = canWriteGlobalFolder(user.role, user.permissions);
  const effectiveParentId =
    activeTab === 'admin-vault'
      ? parentId || 'hr_admin_vault_root'
      : activeTab === 'global'
      ? parentId || globalInfo?.rootId || 'hr_global_folder_root'
      : parentId;

  const canWriteHere =
    activeTab === 'admin-vault'
      ? isAdmin
      : activeTab === 'global'
      ? Boolean(globalInfo?.enabled || isAdmin) && userCanWriteGlobal
      : (activeTab === 'my' ||
          (activeTab === 'shared' &&
            parentId !== null &&
            (currentPermission === 'edit' || currentPermission === 'owner'))) &&
        (isAdmin || user.permissions.canUpload);

  const canUseOffice = user.role === 'admin' || user.permissions.canUseOffice;

  const canEditNode = useCallback(
    (node: CloudNode) =>
      node.ownerId === user._id || user.role === 'admin' || node.sharedRole === 'edit',
    [user._id, user.role]
  );

  const canDownloadNode = useCallback(
    (node: CloudNode) =>
      node.ownerId === user._id || user.role === 'admin' || node.sharedRole !== 'view',
    [user._id, user.role]
  );

  const canShareNode = useCallback(
    (node: CloudNode) =>
      (node.ownerId === user._id || user.role === 'admin') &&
      !node.isAdminVault &&
      activeTab !== 'admin-vault',
    [user._id, user.role, activeTab]
  );

  const visibleNodes = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    let list = nodes;
    if (q) {
      list = list.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          (n.ownerName || '').toLowerCase().includes(q)
      );
    }

    if (quickFilter === 'folders') {
      list = list.filter((n) => n.type === 'folder');
    } else if (quickFilter === 'images') {
      list = list.filter((n) => isPreviewableImage(n));
    } else if (quickFilter === 'documents') {
      list = list.filter((n) => isDocumentNode(n));
    } else if (quickFilter === 'media') {
      list = list.filter((n) => isMediaNode(n));
    }

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      if (sortField === 'size') {
        const diff = (a.size || 0) - (b.size || 0);
        return diff !== 0 ? diff * mult : a.name.localeCompare(b.name, 'de');
      }
      if (sortField === 'updatedAt') {
        const diff = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        return diff !== 0 ? diff * mult : a.name.localeCompare(b.name, 'de');
      }
      if (sortField === 'type') {
        const diff = (a.mimeType || '').localeCompare(b.mimeType || '', 'de');
        return diff !== 0 ? diff * mult : a.name.localeCompare(b.name, 'de');
      }
      return a.name.localeCompare(b.name, 'de') * mult;
    });
  }, [nodes, localSearch, quickFilter, sortField, sortDir]);

  const visibleImages = useMemo(
    () => visibleNodes.filter((n) => isPreviewableImage(n)),
    [visibleNodes]
  );

  const visibleFolders = useMemo(
    () => visibleNodes.filter((n) => n.type === 'folder'),
    [visibleNodes]
  );

  const imageCountAll = useMemo(
    () => nodes.filter((n) => isPreviewableImage(n)).length,
    [nodes]
  );

  const selectedNodes = useMemo(
    () => visibleNodes.filter((n) => selectedIds.has(n._id)),
    [visibleNodes, selectedIds]
  );

  const allVisibleSelected =
    visibleNodes.length > 0 && selectedNodes.length === visibleNodes.length;

  const isUploadingAny = useMemo(
    () => uploadQueue.some((item) => item.status === 'uploading' || item.status === 'queued'),
    [uploadQueue]
  );

  const rootTabLabel =
    activeTab === 'my'
      ? 'Meine Dateien'
      : activeTab === 'admin-vault'
      ? 'Admin-Tresor'
      : activeTab === 'global'
      ? globalInfo?.folderName || 'Globaler Ordner'
      : 'Mit mir geteilt';

  const currentFolderName =
    breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].name : rootTabLabel;

  // ====================================================================
  // MEHRFACHAUSWAHL (Klick, Shift-Bereich, Strg+A, Esc)
  // ====================================================================
  const toggleSelectNode = useCallback(
    (nodeId: string, shiftKey = false) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastClickedIdRef.current) {
          const orderedIds = visibleNodes.map((n) => n._id);
          const a = orderedIds.indexOf(lastClickedIdRef.current);
          const b = orderedIds.indexOf(nodeId);
          if (a !== -1 && b !== -1) {
            const [start, end] = a < b ? [a, b] : [b, a];
            for (let i = start; i <= end; i++) {
              next.add(orderedIds[i]);
            }
            return next;
          }
        }
        if (next.has(nodeId)) next.delete(nodeId);
        else next.add(nodeId);
        return next;
      });
      lastClickedIdRef.current = nodeId;
    },
    [visibleNodes]
  );

  const toggleSelectAllVisible = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleNodes.map((n) => n._id)));
    }
  }, [allVisibleSelected, visibleNodes]);

  const selectAllImages = useCallback(() => {
    setSelectedIds(new Set(visibleImages.map((n) => n._id)));
  }, [visibleImages]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setMobileSelectMode(false);
    lastClickedIdRef.current = null;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxState?.open || previewNode || moveModalNodes || shareNode || renamingNode || newDocOpen) {
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && activeTab !== 'my-shares') {
        if (visibleNodes.length > 0) {
          e.preventDefault();
          setSelectedIds(new Set(visibleNodes.map((n) => n._id)));
        }
      } else if (e.key === 'Escape' && selectedIds.size > 0) {
        clearSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    clearSelection,
    lightboxState?.open,
    moveModalNodes,
    newDocOpen,
    previewNode,
    renamingNode,
    selectedIds.size,
    shareNode,
    visibleNodes,
  ]);

  // ====================================================================
  // PARALLELE MULTI-FILE UPLOAD WARTESCHLANGE (XHR mit Einzel-Fortschritt)
  // ====================================================================
  useEffect(() => {
    uploadQueueRef.current = uploadQueue;
  }, [uploadQueue]);

  const scheduleRefreshAfterUpload = useCallback(() => {
    if (refreshAfterUploadTimerRef.current) {
      window.clearTimeout(refreshAfterUploadTimerRef.current);
    }
    refreshAfterUploadTimerRef.current = window.setTimeout(() => {
      void Promise.all([loadContent(), onQuotaRefresh()]);
    }, 350);
  }, [loadContent, onQuotaRefresh]);

  const pumpUploadQueue = useCallback(() => {
    const queue = uploadQueueRef.current;
    const runningCount = activeUploadIdsRef.current.size;
    if (runningCount >= MAX_CONCURRENT_UPLOADS) return;

    const slots = MAX_CONCURRENT_UPLOADS - runningCount;
    const candidates = queue
      .filter((item) => item.status === 'queued' && !activeUploadIdsRef.current.has(item.id))
      .slice(0, slots);

    for (const item of candidates) {
      activeUploadIdsRef.current.add(item.id);
      setUploadQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 2, error: undefined } : q))
      );

      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      if (item.targetParentId) formData.append('parentId', item.targetParentId);
      formData.append('files', item.file);

      xhr.upload.onprogress = (ev) => {
        if (!ev.lengthComputable) return;
        const pct = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
        );
      };

      const finishItem = (ok: boolean, errorMsg?: string) => {
        activeUploadIdsRef.current.delete(item.id);
        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: ok ? 'done' : 'error',
                  progress: ok ? 100 : q.progress,
                  error: ok ? undefined : errorMsg || 'Upload fehlgeschlagen',
                }
              : q
          )
        );
        if (ok) scheduleRefreshAfterUpload();
        window.setTimeout(() => pumpUploadQueue(), 40);
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          finishItem(true);
        } else {
          let errText = `Fehler (HTTP ${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed?.error) errText = parsed.error;
          } catch {
            // Standardtext nutzen
          }
          finishItem(false, errText);
        }
      };

      xhr.onerror = () => finishItem(false, 'Netzwerkfehler beim Hochladen');
      xhr.onabort = () => finishItem(false, 'Upload abgebrochen');

      xhr.open('POST', '/api/files/upload');
      xhr.send(formData);
    }
  }, [scheduleRefreshAfterUpload]);

  useEffect(() => {
    if (uploadQueue.some((i) => i.status === 'queued')) {
      pumpUploadQueue();
    }
  }, [uploadQueue, pumpUploadQueue]);

  const enqueueUploadFiles = useCallback(
    (fileList: FileList | File[], overrideParentId?: string | null, overrideLabel?: string) => {
      const arr = Array.from(fileList);
      if (arr.length === 0) return;
      if (!canWriteHere && overrideParentId === undefined) {
        showToast('err', 'Hier sind keine Schreibrechte zum Hochladen vorhanden.');
        return;
      }

      const targetPid = overrideParentId !== undefined ? overrideParentId : effectiveParentId;
      const targetLbl = overrideLabel || currentFolderName;

      const newItems: UploadQueueItem[] = arr.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        targetParentId: targetPid,
        targetLabel: targetLbl,
        status: 'queued',
        progress: 0,
      }));

      setUploadQueue((prev) => {
        const hasPending = prev.some(
          (p) => p.status === 'queued' || p.status === 'uploading' || p.status === 'error'
        );
        return hasPending ? [...prev, ...newItems] : newItems;
      });

      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [canWriteHere, currentFolderName, effectiveParentId, showToast]
  );

  const retryFailedUploads = useCallback(() => {
    setUploadQueue((prev) =>
      prev.map((q) => (q.status === 'error' ? { ...q, status: 'queued', progress: 0, error: undefined } : q))
    );
  }, []);

  // ====================================================================
  // BATCH AKTIONEN: ZIP-DOWNLOAD, VERSCHIEBEN, LOESCHEN
  // ====================================================================
  const handleBulkDownloadZip = async () => {
    const downloadable = selectedNodes.filter(canDownloadNode);
    if (downloadable.length === 0) {
      showToast('err', 'Keine herunterladbaren Elemente ausgewählt.');
      return;
    }

    setZipBusy(true);
    try {
      const archiveName =
        downloadable.length === 1
          ? downloadable[0].name
          : `${currentFolderName || 'HR-Cloud'}_${downloadable.length}-Dateien`;

      const res = await fetch('/api/files/batch/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: downloadable.map((n) => n._id),
          archiveName,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('err', json.error || 'ZIP-Download fehlgeschlagen.');
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = archiveName.toLowerCase().endsWith('.zip') ? archiveName : `${archiveName}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      showToast(
        'ok',
        `ZIP-Archiv mit ${downloadable.length} ${downloadable.length === 1 ? 'Element' : 'Elementen'} wird heruntergeladen.`
      );
    } catch {
      showToast('err', 'Netzwerkfehler beim Erstellen des ZIP-Archivs.');
    } finally {
      setZipBusy(false);
    }
  };

  const handleMoveNodes = useCallback(
    async (ids: string[], targetParentId: string | null, targetLabel: string) => {
      if (ids.length === 0) return;
      setMoveBusy(true);
      try {
        const res = await fetch('/api/files/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'move',
            ids,
            targetParentId,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast('err', json.error || 'Verschieben fehlgeschlagen.');
          return;
        }

        const movedCount = Number(json.movedCount || 0);
        if (movedCount > 0) {
          const renamedHint =
            Array.isArray(json.renamedItems) && json.renamedItems.length > 0
              ? ` (${json.renamedItems.length} wegen Namensgleichheit automatisch umbenannt)`
              : '';
          showToast(
            'ok',
            `${movedCount} ${movedCount === 1 ? 'Element' : 'Elemente'} nach „${targetLabel}“ verschoben.${renamedHint}`
          );
          clearSelection();
          await Promise.all([loadContent(), onQuotaRefresh()]);
        } else if (json.errors?.length) {
          showToast('err', json.errors[0]);
        } else {
          showToast('ok', 'Elemente befinden sich bereits in diesem Ordner.');
        }
      } catch {
        showToast('err', 'Netzwerkfehler beim Verschieben.');
      } finally {
        setMoveBusy(false);
      }
    },
    [clearSelection, loadContent, onQuotaRefresh, showToast]
  );

  const handleBulkDelete = async () => {
    const deletable = selectedNodes.filter(canEditNode);
    if (deletable.length === 0) {
      showToast('err', 'Keine löschbaren Elemente ausgewählt.');
      return;
    }

    const folderCount = deletable.filter((n) => n.type === 'folder').length;
    const fileCount = deletable.length - folderCount;
    const parts: string[] = [];
    if (fileCount > 0) parts.push(`${fileCount} ${fileCount === 1 ? 'Datei' : 'Dateien'}`);
    if (folderCount > 0) parts.push(`${folderCount} Ordner (inkl. Inhalt)`);

    if (!window.confirm(`${parts.join(' und ')} unwiderruflich löschen?`)) {
      return;
    }

    setDeleteBusy(true);
    try {
      const res = await fetch('/api/files/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          ids: deletable.map((n) => n._id),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Mehrfach-Löschen fehlgeschlagen.');
        return;
      }
      showToast(
        'ok',
        `${json.deletedCount} ${json.deletedCount === 1 ? 'Element' : 'Elemente'} gelöscht.`
      );
      clearSelection();
      await Promise.all([loadContent(), onQuotaRefresh()]);
    } catch {
      showToast('err', 'Netzwerkfehler beim Löschen.');
    } finally {
      setDeleteBusy(false);
    }
  };

  // ====================================================================
  // DRAG & DROP: INTERNES VERSCHIEBEN + EXTERNER OS-UPLOAD
  // ====================================================================
  const isInternalCloudDrag = (e: React.DragEvent): boolean => {
    if (draggingNodeIdsRef.current.length > 0) return true;
    return Array.from(e.dataTransfer.types || []).includes(HR_CLOUD_DRAG_MIME);
  };

  const isExternalFileDrag = (e: React.DragEvent): boolean => {
    if (isInternalCloudDrag(e)) return false;
    return Array.from(e.dataTransfer.types || []).includes('Files');
  };

  const handleNodeDragStart = (e: React.DragEvent, node: CloudNode) => {
    if (!canEditNode(node)) {
      e.preventDefault();
      return;
    }
    const ids = selectedIds.has(node._id)
      ? selectedNodes.filter(canEditNode).map((n) => n._id)
      : [node._id];

    draggingNodeIdsRef.current = ids;
    setDraggingNodeIds(ids);

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(HR_CLOUD_DRAG_MIME, JSON.stringify({ ids }));
    e.dataTransfer.setData('text/plain', node.name);

    if (ids.length > 1) {
      const badge = document.createElement('div');
      badge.textContent = `${ids.length} Elemente verschieben`;
      badge.style.position = 'fixed';
      badge.style.top = '-999px';
      badge.style.left = '-999px';
      badge.style.padding = '8px 14px';
      badge.style.borderRadius = '12px';
      badge.style.background = '#1473e6';
      badge.style.color = '#ffffff';
      badge.style.fontWeight = '700';
      badge.style.fontSize = '12px';
      badge.style.boxShadow = '0 10px 25px rgba(0,0,0,0.35)';
      document.body.appendChild(badge);
      e.dataTransfer.setDragImage(badge, 14, 14);
      window.setTimeout(() => badge.remove(), 0);
    }
  };

  const handleNodeDragEnd = () => {
    draggingNodeIdsRef.current = [];
    setDraggingNodeIds([]);
    setDropTargetId(null);
    setDropTargetKind(null);
    setExternalDragging(false);
  };

  const getDraggedIdsFromEvent = (e: React.DragEvent): string[] => {
    if (draggingNodeIdsRef.current.length > 0) return draggingNodeIdsRef.current;
    try {
      const raw = e.dataTransfer.getData(HR_CLOUD_DRAG_MIME);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.ids)) return parsed.ids;
      }
    } catch {
      // ignorieren
    }
    return [];
  };

  const handleFolderDragOver = (e: React.DragEvent, folder: CloudNode) => {
    if (folder.type !== 'folder') return;
    if (isInternalCloudDrag(e)) {
      const dragged = draggingNodeIdsRef.current;
      if (dragged.includes(folder._id)) return;
      if (!canEditNode(folder)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setDropTargetId(folder._id);
      setDropTargetKind('move');
      return;
    }

    if (isExternalFileDrag(e) && canEditNode(folder)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      setExternalDragging(false);
      setDropTargetId(folder._id);
      setDropTargetKind('upload');
    }
  };

  const handleFolderDragLeave = (e: React.DragEvent, folderId: string) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (dropTargetId === folderId) {
      setDropTargetId(null);
      setDropTargetKind(null);
    }
  };

  const handleFolderDrop = (e: React.DragEvent, folder: CloudNode) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);
    setDropTargetKind(null);
    setExternalDragging(false);

    if (isInternalCloudDrag(e)) {
      const ids = getDraggedIdsFromEvent(e).filter((id) => id !== folder._id);
      draggingNodeIdsRef.current = [];
      setDraggingNodeIds([]);
      if (ids.length > 0 && canEditNode(folder)) {
        void handleMoveNodes(ids, folder._id, folder.name);
      }
      return;
    }

    if (e.dataTransfer.files?.length && canEditNode(folder)) {
      enqueueUploadFiles(e.dataTransfer.files, folder._id, folder.name);
    }
  };

  const handleBreadcrumbDragOver = (e: React.DragEvent, targetKey: string) => {
    if (!isInternalCloudDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDropTargetId(targetKey);
    setDropTargetKind('move');
  };

  const handleBreadcrumbDrop = (
    e: React.DragEvent,
    targetParentId: string | null,
    targetLabel: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);
    setDropTargetKind(null);
    const ids = getDraggedIdsFromEvent(e);
    draggingNodeIdsRef.current = [];
    setDraggingNodeIds([]);
    if (ids.length > 0) {
      void handleMoveNodes(ids, targetParentId, targetLabel);
    }
  };

  // ====================================================================
  // EINZELAKTIONEN (Ordner, Umbenennen, Loeschen, Oeffnen)
  // ====================================================================
  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const res = await fetch('/api/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newFolderName.trim(), parentId: effectiveParentId }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Ordner konnte nicht erstellt werden');
      return;
    }
    setNewFolderName('');
    setCreatingFolder(false);
    showToast('ok', `Ordner „${json.node.name}“ erstellt.`);
    await loadContent();
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingNode || !renameValue.trim()) return;
    const res = await fetch(`/api/files/${encodeURIComponent(renamingNode._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Umbenennen fehlgeschlagen');
      return;
    }
    setRenamingNode(null);
    showToast('ok', 'Erfolgreich umbenannt.');
    await loadContent();
  };

  const handleDeleteNode = async (node: CloudNode) => {
    const msg =
      node.type === 'folder'
        ? `Ordner „${node.name}“ inkl. aller enthaltenen Dateien unwiderruflich löschen?`
        : `Datei „${node.name}“ unwiderruflich löschen?`;
    if (!window.confirm(msg)) return;

    const res = await fetch(`/api/files/${encodeURIComponent(node._id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const json = await res.json();
      showToast('err', json.error || 'Löschen fehlgeschlagen');
      return;
    }
    showToast('ok', `„${node.name}“ gelöscht.`);
    await Promise.all([loadContent(), onQuotaRefresh()]);
  };

  const handleRevokeShare = async (shareId: string) => {
    await fetch(`/api/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' });
    showToast('ok', 'Freigabe widerrufen.');
    await loadContent();
  };

  const handleCopyShareLink = async (token: string) => {
    try {
      const url = `${window.location.origin}/share/${token}`;
      await navigator.clipboard.writeText(url);
      showToast('ok', 'Freigabe-Link in die Zwischenablage kopiert.');
    } catch {
      showToast('err', 'Link konnte nicht kopiert werden.');
    }
  };

  const openNode = (node: CloudNode, e?: React.MouseEvent) => {
    if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      e.preventDefault();
      toggleSelectNode(node._id, e.shiftKey);
      return;
    }
    if (mobileSelectMode) {
      toggleSelectNode(node._id, false);
      return;
    }
    if (node.type === 'folder') {
      setParentId(node._id);
      setLocalSearch('');
      setQuickFilter('all');
    } else if (isPreviewableImage(node)) {
      const imgIdx = visibleImages.findIndex((i) => i._id === node._id);
      if (imgIdx >= 0) {
        setLightboxState({ open: true, index: imgIdx, slideshow: false });
      } else {
        setPreviewNode(node);
      }
    } else {
      setPreviewNode(node);
    }
  };

  const navigateUpOneLevel = () => {
    if (breadcrumbs.length <= 1) {
      setParentId(null);
    } else {
      setParentId(breadcrumbs[breadcrumbs.length - 2]._id);
    }
    setLocalSearch('');
  };

  const upParentTarget = useMemo(() => {
    if (breadcrumbs.length === 0) return null;
    if (breadcrumbs.length === 1) {
      const rootTargetId =
        activeTab === 'admin-vault'
          ? 'hr_admin_vault_root'
          : activeTab === 'global'
          ? globalInfo?.rootId || 'hr_global_folder_root'
          : null;
      return { id: rootTargetId, label: rootTabLabel };
    }
    const prev = breadcrumbs[breadcrumbs.length - 2];
    return { id: prev._id, label: prev.name };
  }, [activeTab, breadcrumbs, globalInfo?.rootId, rootTabLabel]);

  const switchTab = (next: FileTab) => {
    setActiveTab(next);
    setParentId(null);
    setBreadcrumbs([]);
    setLocalSearch('');
    setQuickFilter('all');
    setMobileSearchOpen(false);
    clearSelection();
  };

  const moveScope: 'my' | 'global' | 'admin-vault' | 'shared' =
    activeTab === 'global'
      ? 'global'
      : activeTab === 'admin-vault'
      ? 'admin-vault'
      : activeTab === 'shared'
      ? 'shared'
      : 'my';

  return (
    <div
      className="w-full space-y-2.5 md:space-y-3.5 relative"
      onDragOver={(e) => {
        if (isExternalFileDrag(e)) {
          e.preventDefault();
          if (canWriteHere) setExternalDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setExternalDragging(false);
      }}
      onDrop={(e) => {
        if (isExternalFileDrag(e)) {
          e.preventDefault();
          setExternalDragging(false);
          if (canWriteHere && e.dataTransfer.files?.length) {
            enqueueUploadFiles(e.dataTransfer.files);
          }
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => e.target.files && enqueueUploadFiles(e.target.files)}
      />

      {externalDragging && (
        <div className="fixed inset-0 z-40 bg-[#1473e6]/20 backdrop-blur-[2px] border-4 border-dashed border-[#1473e6] flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B303A] border border-[#1473e6] px-8 py-6 shadow-2xl text-center">
            <IconUpload className="h-10 w-10 text-[#1473e6] mx-auto mb-2" />
            <p className="text-base font-extrabold text-[#1E1E1E] dark:text-[#F0F0F0]">
              Dateien hier ablegen zum Mehrfach-Upload
            </p>
            <p className="text-xs text-[#606060] dark:text-[#A3A8B2] mt-1">
              Ziel: „{currentFolderName}“ • Dateien werden parallel mit Fortschritt hochgeladen
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-medium shadow-sm border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          {toast.actionHref && toast.actionLabel && (
            <a
              href={toast.actionHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold px-2.5 py-1.5 shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {toast.actionLabel}
            </a>
          )}
        </div>
      )}

      {/* MOBILE KOMPAKTE NAVIGATION & AKTIONSLEISTE (< md) */}
      <div className="md:hidden space-y-2">
        <div
          data-no-page-swipe="true"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          <MobileTabPill
            active={activeTab === 'my'}
            onClick={() => switchTab('my')}
            icon={Home}
            label="Dateien"
          />
          {globalInfo?.enabled && (
            <MobileTabPill
              active={activeTab === 'global'}
              onClick={() => switchTab('global')}
              icon={Globe}
              label={globalInfo.folderName || 'Global'}
            />
          )}
          {isAdmin && (
            <MobileTabPill
              active={activeTab === 'admin-vault'}
              onClick={() => switchTab('admin-vault')}
              icon={Lock}
              label="Tresor"
            />
          )}
          <MobileTabPill
            active={activeTab === 'shared'}
            onClick={() => switchTab('shared')}
            icon={Users}
            label="Geteilt"
          />
          <MobileTabPill
            active={activeTab === 'my-shares'}
            onClick={() => switchTab('my-shares')}
            icon={Link2}
            label="Freigaben"
          />
          <MobileTabPill
            active={activeTab === 'recent'}
            onClick={() => switchTab('recent')}
            icon={Clock}
            label="Zuletzt"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {canWriteHere ? (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.98] text-white px-3 text-sm font-extrabold shadow-sm transition"
              >
                <IconUpload className="h-4 w-4 shrink-0" />
                <span>{isUploadingAny ? 'Lädt...' : uploadButtonLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileCreateOpen(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] px-3 text-sm font-extrabold shrink-0"
              >
                <Plus className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
                <span>Neu</span>
              </button>
            </>
          ) : (
            <div className="flex-1 min-h-[44px] rounded-xl bg-[#E6E6E6] dark:bg-[#2B2E35] border border-[#C2C2C2] dark:border-[#444954] px-3 flex items-center text-xs font-bold truncate">
              {currentFolderName}
            </div>
          )}

          {activeTab !== 'my-shares' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileSelectMode((v) => {
                    if (v) setSelectedIds(new Set());
                    return !v;
                  });
                }}
                className={`min-h-[44px] w-[42px] rounded-xl border flex items-center justify-center shrink-0 transition ${
                  mobileSelectMode || selectedIds.size > 0
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B]'
                }`}
                aria-label="Mehrfachauswahl umschalten"
                title="Mehrfachauswahl"
              >
                <CheckSquare className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className={`min-h-[44px] w-[42px] rounded-xl border flex items-center justify-center shrink-0 transition ${
                  mobileSearchOpen || localSearch
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B]'
                }`}
                aria-label="Im Ordner suchen"
              >
                <Search className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setViewMode((v) => (v === 'list' ? 'grid' : v === 'grid' ? 'gallery' : 'list'))
                }
                className="min-h-[44px] w-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] flex items-center justify-center shrink-0"
                aria-label="Ansicht wechseln (Liste / Kacheln / Galerie)"
                title="Ansicht wechseln (Liste / Kacheln / Galerie)"
              >
                {viewMode === 'list' ? (
                  <LayoutGrid className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
                ) : viewMode === 'grid' ? (
                  <Images className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
                ) : (
                  <List className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void loadContent()}
            className="min-h-[44px] w-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] flex items-center justify-center shrink-0"
            aria-label="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {mobileSearchOpen && activeTab !== 'my-shares' && (
          <div className="relative">
            <Search className="h-4 w-4 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Dateien in diesem Ordner filtern..."
              className="w-full rounded-xl border border-[#1473e6] bg-white dark:bg-[#23262C] pl-9 pr-9 py-2.5 text-sm outline-none"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {(activeTab === 'my' ||
          activeTab === 'shared' ||
          activeTab === 'global' ||
          activeTab === 'admin-vault') &&
          breadcrumbs.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E4E4E4] dark:bg-[#2A2D34] border border-[#C0C0C0] dark:border-[#444954] px-2.5 py-2">
              <button
                type="button"
                onClick={navigateUpOneLevel}
                className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#383D47] border border-[#C0C0C0] dark:border-[#4E5460] px-2.5 py-1.5 text-xs font-extrabold shrink-0"
              >
                <ChevronLeft className="h-4 w-4 text-[#1473e6]" />
                <span>Zurück</span>
              </button>

              <div className="flex-1 min-w-0 text-xs font-extrabold truncate text-center">
                {currentFolderName}
              </div>

              {effectiveParentId && (
                <a
                  href={`/api/files/${encodeURIComponent(effectiveParentId)}/download`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#383D47] border border-[#C0C0C0] dark:border-[#4E5460] px-2.5 py-1.5 text-xs font-bold shrink-0"
                  title="Ordner als ZIP laden"
                >
                  <FolderArchive className="h-3.5 w-3.5 text-amber-600" />
                  <span>ZIP</span>
                </a>
              )}
            </div>
          )}
      </div>

      {/* DESKTOP STUDIO TOOLBAR (>= md) */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          <TabBtn active={activeTab === 'my'} onClick={() => switchTab('my')} icon={Home} label="Dateien" />
          {globalInfo?.enabled && (
            <TabBtn
              active={activeTab === 'global'}
              onClick={() => switchTab('global')}
              icon={Globe}
              label={globalInfo.folderName || 'Globaler Ordner'}
            />
          )}
          {isAdmin && (
            <TabBtn
              active={activeTab === 'admin-vault'}
              onClick={() => switchTab('admin-vault')}
              icon={Lock}
              label="Admin-Tresor"
            />
          )}
          <TabBtn active={activeTab === 'shared'} onClick={() => switchTab('shared')} icon={Users} label="Geteilt" />
          <TabBtn active={activeTab === 'my-shares'} onClick={() => switchTab('my-shares')} icon={Link2} label="Freigaben" />
          <TabBtn active={activeTab === 'recent'} onClick={() => switchTab('recent')} icon={Clock} label="Zuletzt" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canWriteHere && (
            <>
              <button
                onClick={() => setNewDocOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E3238] hover:bg-[#1F2328] dark:bg-[#474747] dark:hover:bg-[#555555] text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition"
                title="Neues Dokument (.docx/.xlsx/.pptx) oder Textdatei (.txt/.md)"
              >
                <IconDocumentNew className="h-4 w-4 text-[#60A5FA]" />
                <span>Neues Dokument</span>
              </button>
              <button
                onClick={() => setCreatingFolder(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white dark:hover:bg-[#444444] text-[#242424] dark:text-[#E5E5E5] px-3 py-1.5 text-xs font-medium transition"
              >
                <IconFolderNew className="h-4 w-4 text-[#1473e6]" />
                <span>Ordner</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition"
                title="Eine oder mehrere Dateien gleichzeitig hochladen"
              >
                <IconUpload className="h-4 w-4" />
                <span>{isUploadingAny ? 'Lädt hoch...' : uploadButtonLabel}</span>
              </button>
            </>
          )}

          {effectiveParentId &&
            (activeTab === 'my' ||
              activeTab === 'shared' ||
              activeTab === 'global' ||
              activeTab === 'admin-vault') && (
              <a
                href={`/api/files/${encodeURIComponent(effectiveParentId)}/download`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white dark:hover:bg-[#454545] px-2.5 py-1.5 text-xs font-medium transition"
                title="Aktuellen Ordner als ZIP laden"
              >
                <FolderArchive className="h-4 w-4 text-amber-600" />
                <span>Ordner-ZIP</span>
              </a>
            )}

          {activeTab !== 'my-shares' && (
            <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
              <button
                onClick={() => setViewMode('list')}
                className={`px-2 py-1.5 inline-flex items-center gap-1 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6] dark:text-[#7BB4FA]'
                    : 'text-[#555555] dark:text-[#BBBBBB]'
                }`}
                title="Listenansicht"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2 py-1.5 inline-flex items-center gap-1 text-xs font-semibold transition ${
                  viewMode === 'grid'
                    ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6] dark:text-[#7BB4FA]'
                    : 'text-[#555555] dark:text-[#BBBBBB]'
                }`}
                title="Kachelansicht mit Bildvorschau"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('gallery')}
                className={`px-2.5 py-1.5 inline-flex items-center gap-1 text-xs font-semibold transition ${
                  viewMode === 'gallery'
                    ? 'bg-[#1473e6] text-white'
                    : 'text-[#555555] dark:text-[#BBBBBB] hover:text-[#1473e6]'
                }`}
                title="Bildergalerie-Ansicht mit Diashow"
              >
                <Images className="h-4 w-4" />
                <span>Galerie</span>
                {imageCountAll > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-extrabold ${
                      viewMode === 'gallery'
                        ? 'bg-white/25 text-white'
                        : 'bg-[#1473e6]/15 text-[#1473e6] dark:text-[#7BB4FA]'
                    }`}
                  >
                    {imageCountAll}
                  </span>
                )}
              </button>
            </div>
          )}

          <button
            onClick={() => void loadContent()}
            className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white dark:hover:bg-[#454545] text-[#444444] dark:text-[#CCCCCC]"
            title="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* BREADCRUMBS (MIT DRAG & DROP ABLAGE) + MODULARE FILTERLEISTE */}
      {activeTab !== 'my-shares' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          {(activeTab === 'my' ||
            activeTab === 'shared' ||
            activeTab === 'global' ||
            activeTab === 'admin-vault') ? (
            <div className="hidden md:flex items-center gap-1 text-xs flex-wrap">
              <button
                onClick={() => setParentId(null)}
                onDragOver={(e) => handleBreadcrumbDragOver(e, '__ROOT_CRUMB__')}
                onDragLeave={() => {
                  if (dropTargetId === '__ROOT_CRUMB__') {
                    setDropTargetId(null);
                    setDropTargetKind(null);
                  }
                }}
                onDrop={(e) => {
                  const rootTargetId =
                    activeTab === 'admin-vault'
                      ? 'hr_admin_vault_root'
                      : activeTab === 'global'
                      ? globalInfo?.rootId || 'hr_global_folder_root'
                      : null;
                  handleBreadcrumbDrop(e, rootTargetId, rootTabLabel);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition ${
                  dropTargetId === '__ROOT_CRUMB__'
                    ? 'bg-[#1473e6] text-white ring-2 ring-[#1473e6]/60 scale-105'
                    : 'hover:bg-[#C8C8C8] dark:hover:bg-[#3A3A3A] text-[#2A2A2A] dark:text-[#E5E5E5]'
                }`}
                title="Klicken zum Öffnen oder Dateien hierher ziehen"
              >
                {activeTab === 'my' ? (
                  <Home className="h-3.5 w-3.5 text-current" />
                ) : activeTab === 'admin-vault' ? (
                  <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                ) : activeTab === 'global' ? (
                  <Globe className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Users className="h-3.5 w-3.5 text-current" />
                )}
                <span>{rootTabLabel}</span>
              </button>
              {breadcrumbs.map((crumb) => {
                const crumbKey = `__CRUMB_${crumb._id}`;
                const isDrop = dropTargetId === crumbKey;
                return (
                  <React.Fragment key={crumb._id}>
                    <ChevronRight className="h-3.5 w-3.5 text-[#666666]" />
                    <button
                      onClick={() => setParentId(crumb._id)}
                      onDragOver={(e) => handleBreadcrumbDragOver(e, crumbKey)}
                      onDragLeave={() => {
                        if (dropTargetId === crumbKey) {
                          setDropTargetId(null);
                          setDropTargetKind(null);
                        }
                      }}
                      onDrop={(e) => handleBreadcrumbDrop(e, crumb._id, crumb.name)}
                      className={`px-2 py-1 rounded-lg font-medium transition ${
                        isDrop
                          ? 'bg-[#1473e6] text-white ring-2 ring-[#1473e6]/60 scale-105'
                          : 'hover:bg-[#C8C8C8] dark:hover:bg-[#3A3A3A] text-[#2A2A2A] dark:text-[#E5E5E5]'
                      }`}
                      title="Klicken zum Öffnen oder Dateien hierher ziehen"
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <div className="hidden md:block" />
          )}

          <div className="flex items-center gap-1.5 flex-wrap w-full md:w-auto justify-between md:justify-end">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', 'Alle'],
                  ['folders', 'Ordner'],
                  ['images', `Bilder${imageCountAll > 0 ? ` (${imageCountAll})` : ''}`],
                  ['documents', 'Dokumente'],
                  ['media', 'Medien'],
                ] as Array<[FileQuickFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setQuickFilter(key);
                    if (key === 'images' && imageCountAll > 0 && viewMode === 'list') {
                      setViewMode('gallery');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition shrink-0 ${
                    quickFilter === key
                      ? 'bg-[#1473e6] text-white shadow-sm'
                      : 'bg-[#E2E2E2] dark:bg-[#2F323A] text-[#444] dark:text-[#C5C9D2] hover:bg-[#D5D5D5] dark:hover:bg-[#3B3F49]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <select
                value={sortField}
                onChange={(e) => setSortField(e.target.value as FileSortField)}
                className="rounded-lg border border-[#BDBDBD] dark:border-[#4A4E59] bg-[#F2F2F2] dark:bg-[#2F323A] px-2 py-1 text-[11px] font-semibold outline-none focus:border-[#1473e6]"
                aria-label="Sortieren nach"
              >
                <option value="name">Name</option>
                <option value="updatedAt">Geändert</option>
                <option value="size">Größe</option>
                <option value="type">Dateityp</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                className="p-1.5 rounded-lg border border-[#BDBDBD] dark:border-[#4A4E59] bg-[#F2F2F2] dark:bg-[#2F323A] hover:border-[#1473e6]"
                title={sortDir === 'asc' ? 'Aufsteigend' : 'Absteigend'}
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-[#1473e6]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drop-Zone "Eine Ebene höher" waehrend internem Drag & Drop */}
      {draggingNodeIds.length > 0 && upParentTarget && (
        <div
          onDragOver={(e) => handleBreadcrumbDragOver(e, '__UP_ONE_LEVEL__')}
          onDragLeave={() => {
            if (dropTargetId === '__UP_ONE_LEVEL__') {
              setDropTargetId(null);
              setDropTargetKind(null);
            }
          }}
          onDrop={(e) => handleBreadcrumbDrop(e, upParentTarget.id, upParentTarget.label)}
          className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-2.5 text-xs font-extrabold transition ${
            dropTargetId === '__UP_ONE_LEVEL__'
              ? 'bg-[#1473e6]/20 border-[#1473e6] text-[#1473e6] dark:text-[#7BB4FA] scale-[1.01]'
              : 'bg-[#E8EEF5] dark:bg-[#252C38] border-[#8FB6E8] dark:border-[#43608A] text-[#2A4A72] dark:text-[#9FC3F2]'
          }`}
        >
          <CornerLeftUp className="h-4 w-4" />
          <span>
            Hier ablegen zum Verschieben nach „{upParentTarget.label}“ ({draggingNodeIds.length}{' '}
            {draggingNodeIds.length === 1 ? 'Element' : 'Elemente'})
          </span>
        </div>
      )}

      {/* Mehrfachauswahl-Aktionsleiste */}
      {activeTab !== 'my-shares' && (
        <BulkActionBar
          selectedNodes={selectedNodes}
          totalVisibleCount={visibleNodes.length}
          canDownloadAny={selectedNodes.some(canDownloadNode)}
          canEditAny={selectedNodes.some(canEditNode)}
          zipBusy={zipBusy}
          deleteBusy={deleteBusy}
          moveBusy={moveBusy}
          onSelectAll={toggleSelectAllVisible}
          onClearSelection={clearSelection}
          onDownloadZip={() => void handleBulkDownloadZip()}
          onOpenMoveModal={() => setMoveModalNodes(selectedNodes.filter(canEditNode))}
          onDeleteSelected={() => void handleBulkDelete()}
        />
      )}

      {activeTab === 'admin-vault' && isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs border bg-amber-500/10 border-amber-500/40 text-amber-900 dark:text-amber-200">
          <span className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Admin-Tresor (nur Admin): Finanzbelege &amp; Vereinsdokumente sind serverseitig geschützt.
            </span>
          </span>
        </div>
      )}

      {activeTab === 'global' && globalInfo && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs border ${
            userCanWriteGlobal
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-[#E3E3E3] dark:bg-[#2B2B2B] border-[#BDBDBD] dark:border-[#464646] text-[#4A4A4A] dark:text-[#CCCCCC]'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {userCanWriteGlobal ? (
              <>
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Globaler Ordner: Du darfst hier Dateien hochladen und bearbeiten.</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 shrink-0" />
                <span>Globaler Ordner (Lesen &amp; Download): Schreiben erfordert Admin-Freigabe.</span>
              </>
            )}
          </span>
        </div>
      )}

      {creatingFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl bg-[#E8EEF5] dark:bg-[#2A3440] border border-[#96B8E0] dark:border-[#3D5B80] p-3"
        >
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <Folder className="h-4 w-4 text-[#1473e6] shrink-0" />
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Name des neuen Ordners..."
              className="flex-1 rounded-xl border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#262626] px-3 py-2 text-sm sm:text-xs outline-none focus:border-[#1473e6]"
            />
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <button
              type="submit"
              className="flex-1 sm:flex-none rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-bold px-4 py-2 min-h-[38px]"
            >
              Anlegen
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName('');
              }}
              className="rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-[#E5E5E5] dark:bg-[#3A3A3A] px-3 py-2 text-xs font-semibold min-h-[38px]"
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}

      {activeTab === 'my-shares' ? (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-[#555555]">Lade Freigaben...</div>
          ) : myShares.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#555555] dark:text-[#A3A3A3]">
              Du hast aktuell keine Dateien oder Ordner freigegeben.
            </div>
          ) : (
            <div className="divide-y divide-[#D4D4D4] dark:divide-[#424242]">
              {myShares.map((s) => (
                <div
                  key={s._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 hover:bg-[#E4E4E4] dark:hover:bg-[#3A3A3A]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {s.nodeType === 'folder' ? (
                      <Folder className="h-5 w-5 text-[#1473e6] shrink-0" />
                    ) : (
                      <FileText className="h-5 w-5 text-[#555555] dark:text-[#CCCCCC] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-sm sm:text-xs truncate">{s.nodeName}</div>
                      <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] break-words">
                        {s.type === 'internal'
                          ? `Intern an ${s.targetUsername}`
                          : `Öffentlicher Link (/share/${s.token})`}{' '}
                        • Recht: {s.permission}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {s.type === 'public' && s.token && (
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink(s.token!)}
                        className="inline-flex items-center gap-1 text-xs font-bold bg-white dark:bg-[#262626] border border-[#BDBDBD] dark:border-[#4E4E4E] px-3 py-1.5 rounded-xl min-h-[36px]"
                      >
                        <Copy className="h-3.5 w-3.5 text-[#1473e6]" />
                        <span>Link kopieren</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRevokeShare(s._id)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 rounded-xl min-h-[36px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Widerrufen</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl md:rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-[#555555] dark:text-[#A3A3A3]">
              Lade Verzeichnis...
            </div>
          ) : viewMode === 'gallery' ? (
            <ImageGalleryView
              images={visibleImages}
              folders={visibleFolders}
              selectedIds={selectedIds}
              dropTargetId={dropTargetId}
              canWriteHere={canWriteHere}
              canEditNode={canEditNode}
              canDownloadNode={canDownloadNode}
              canShareNode={canShareNode}
              onOpenFolder={(folder) => openNode(folder)}
              onOpenLightbox={(idx, slideshow) =>
                setLightboxState({ open: true, index: idx, slideshow: Boolean(slideshow) })
              }
              onToggleSelect={toggleSelectNode}
              onSelectAllImages={selectAllImages}
              onShareNode={(n) => setShareNode(n)}
              onDeleteNode={(n) => void handleDeleteNode(n)}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onNodeDragStart={handleNodeDragStart}
              onNodeDragEnd={handleNodeDragEnd}
              onFolderDragOver={handleFolderDragOver}
              onFolderDragLeave={handleFolderDragLeave}
              onFolderDrop={handleFolderDrop}
            />
          ) : visibleNodes.length === 0 ? (
            <div className="p-10 sm:p-14 text-center">
              <Folder className="h-11 w-11 text-[#A0A0A0] mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#333333] dark:text-[#E0E0E0]">
                {searchQuery || localSearch || quickFilter !== 'all'
                  ? 'Keine Treffer für deine Suche oder Filterung.'
                  : 'Dieser Ordner ist noch leer.'}
              </p>
              {canWriteHere && !searchQuery && !localSearch && quickFilter === 'all' && (
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1">
                  Ziehe beliebig viele Dateien hierher oder klicke oben auf „Hochladen“.
                </p>
              )}
            </div>
          ) : viewMode === 'list' ? (
            <>
              {/* MOBILE TOUCH-LISTE (< md) */}
              <div className="md:hidden divide-y divide-[#D6D6D6] dark:divide-[#40444D]">
                {visibleNodes.map((node) => {
                  const isImg = isPreviewableImage(node);
                  const isSelected = selectedIds.has(node._id);
                  return (
                    <div
                      key={node._id}
                      className={`flex items-center gap-2.5 px-3 py-2.5 transition min-h-[68px] ${
                        isSelected
                          ? 'bg-[#1473e6]/15'
                          : 'active:bg-[#E0E0E0] dark:active:bg-[#3B3F48]'
                      }`}
                    >
                      {(mobileSelectMode || selectedIds.size > 0) && (
                        <button
                          type="button"
                          onClick={() => toggleSelectNode(node._id, false)}
                          className={`h-6 w-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                            isSelected
                              ? 'bg-[#1473e6] border-[#1473e6] text-white'
                              : 'border-[#999] dark:border-[#666] bg-white dark:bg-[#23262C]'
                          }`}
                          aria-label={`${node.name} auswählen`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openNode(node)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        {isImg ? (
                          <div className="h-12 w-12 rounded-xl overflow-hidden border border-[#B0B0B0] dark:border-[#555555] bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] [background-size:8px_8px] shrink-0 shadow-sm">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getFileInlineUrl(node)}
                              alt={node.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="h-12 w-12 rounded-xl bg-[#E2E2E2] dark:bg-[#262930] border border-[#C6C6C6] dark:border-[#444954] flex items-center justify-center shrink-0">
                            <NodeIcon node={node} />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-[#1A1A1A] dark:text-[#F4F4F4] line-clamp-2 break-words leading-snug">
                            {node.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#606060] dark:text-[#A3A8B2] mt-0.5">
                            <span>
                              {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)}
                            </span>
                            <span>•</span>
                            <span>
                              {new Date(node.updatedAt).toLocaleDateString('de-DE', {
                                day: '2-digit',
                                month: '2-digit',
                                year: '2-digit',
                              })}
                            </span>
                            {node.type === 'file' && node.version > 1 && (
                              <span className="px-1.5 rounded bg-[#D8E8FD] dark:bg-[#1E3A5F] text-[#1473e6] dark:text-[#84B8F8] font-bold">
                                v{node.version}
                              </span>
                            )}
                            {node.ownerName && <span>• {node.ownerName}</span>}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileActionNode(node)}
                        className="h-10 w-10 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 active:bg-black/15 flex items-center justify-center text-[#444444] dark:text-[#CCCCCC] shrink-0"
                        aria-label={`Aktionen für ${node.name}`}
                      >
                        <MoreVertical className="h-5 w-5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TABELLEN-LISTE (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#E0E0E0] dark:bg-[#2A2A2A] border-b border-[#C0C0C0] dark:border-[#444444] text-[11px] font-semibold uppercase tracking-wider text-[#555555] dark:text-[#A0A0A0]">
                      <th className="py-2.5 pl-3.5 pr-1 w-10">
                        <button
                          type="button"
                          onClick={toggleSelectAllVisible}
                          className={`h-4 w-4 rounded border flex items-center justify-center transition ${
                            allVisibleSelected
                              ? 'bg-[#1473e6] border-[#1473e6] text-white'
                              : selectedNodes.length > 0
                              ? 'bg-[#1473e6]/40 border-[#1473e6] text-white'
                              : 'border-[#888] dark:border-[#666] bg-white dark:bg-[#1F1F1F]'
                          }`}
                          title={allVisibleSelected ? 'Alle abwählen' : 'Alle auswählen (Strg+A)'}
                          aria-label="Alle auswählen"
                        >
                          {allVisibleSelected ? (
                            <Check className="h-3 w-3 stroke-[3]" />
                          ) : selectedNodes.length > 0 ? (
                            <span className="h-0.5 w-2 bg-white rounded" />
                          ) : null}
                        </button>
                      </th>
                      <th className="py-2.5 px-3">Name &amp; Vorschau</th>
                      <th className="py-2.5 px-4">Größe</th>
                      <th className="py-2.5 px-4">Geändert</th>
                      <th className="py-2.5 px-4 text-right">Aktionen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D6D6] dark:divide-[#404040] text-sm">
                    {visibleNodes.map((node) => {
                      const editable = canEditNode(node);
                      const downloadable = canDownloadNode(node);
                      const shareable = canShareNode(node);
                      const isWordCraftDoc =
                        node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
                      const isGridCraftDoc =
                        node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
                      const isDeckCraftDoc =
                        node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
                      const isImg = isPreviewableImage(node);
                      const isSelected = selectedIds.has(node._id);
                      const isDropTarget = dropTargetId === node._id;
                      const isBeingDragged = draggingNodeIds.includes(node._id);

                      return (
                        <tr
                          key={node._id}
                          draggable={editable}
                          onDragStart={(e) => handleNodeDragStart(e, node)}
                          onDragEnd={handleNodeDragEnd}
                          onDragOver={
                            node.type === 'folder'
                              ? (e) => handleFolderDragOver(e, node)
                              : undefined
                          }
                          onDragLeave={
                            node.type === 'folder'
                              ? (e) => handleFolderDragLeave(e, node._id)
                              : undefined
                          }
                          onDrop={
                            node.type === 'folder'
                              ? (e) => handleFolderDrop(e, node)
                              : undefined
                          }
                          className={`group transition ${
                            isDropTarget
                              ? 'bg-[#1473e6]/20 ring-2 ring-inset ring-[#1473e6]'
                              : isSelected
                              ? 'bg-[#1473e6]/15 dark:bg-[#1473e6]/20'
                              : 'hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A]'
                          } ${isBeingDragged ? 'opacity-45' : ''}`}
                        >
                          <td className="py-2 pl-3.5 pr-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelectNode(node._id, e.shiftKey);
                              }}
                              className={`h-4 w-4 rounded border flex items-center justify-center transition ${
                                isSelected
                                  ? 'bg-[#1473e6] border-[#1473e6] text-white'
                                  : 'border-[#888] dark:border-[#666] bg-white dark:bg-[#222] opacity-65 group-hover:opacity-100'
                              }`}
                              aria-label={`${node.name} auswählen`}
                            >
                              {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>
                          </td>

                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {editable && (
                                <span
                                  className="text-[#999] dark:text-[#666] opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing -ml-1"
                                  title="Ziehen zum Verschieben in einen Ordner"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                </span>
                              )}

                              {isImg ? (
                                <button
                                  onClick={(e) => openNode(node, e)}
                                  className="h-10 w-10 rounded-md overflow-hidden border border-[#B0B0B0] dark:border-[#555555] bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] [background-size:8px_8px] shrink-0 shadow-sm hover:ring-2 hover:ring-[#1473e6] transition"
                                  title="In Bildergalerie öffnen"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={getFileInlineUrl(node)}
                                    alt={node.name}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <div className="h-10 w-10 rounded-md bg-[#E2E2E2] dark:bg-[#2A2A2A] border border-[#C6C6C6] dark:border-[#464646] flex items-center justify-center shrink-0">
                                  <NodeIcon node={node} />
                                </div>
                              )}

                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={(e) => openNode(node, e)}
                                    className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] hover:text-[#1473e6] dark:hover:text-[#60A5FA] truncate block max-w-md text-left"
                                  >
                                    {node.name}
                                  </button>
                                  {isDropTarget && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#1473e6] text-white text-[10px] font-extrabold shrink-0">
                                      {dropTargetKind === 'upload'
                                        ? 'Hier hochladen'
                                        : `Hier ablegen (${draggingNodeIds.length})`}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-[#606060] dark:text-[#9E9E9E]">
                                  {node.type === 'file' && node.version > 1 && (
                                    <span className="px-1.5 rounded bg-[#D8E8FD] dark:bg-[#1E3A5F] text-[#1473e6] dark:text-[#84B8F8] font-semibold">
                                      v{node.version}
                                    </span>
                                  )}
                                  {node.ownerName && <span>Von {node.ownerName}</span>}
                                  {node.sharedRole && (
                                    <span className="capitalize">• {node.sharedRole}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-4 text-[#555555] dark:text-[#AAAAAA] whitespace-nowrap text-xs">
                            {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)}
                          </td>
                          <td className="py-2 px-4 text-[#555555] dark:text-[#AAAAAA] whitespace-nowrap text-xs">
                            {new Date(node.updatedAt).toLocaleString('de-DE', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </td>
                          <td className="py-2 px-4">
                            <div className="flex items-center justify-end gap-1">
                              {isWordCraftDoc && (
                                <a
                                  href={`/wordcraft/${encodeURIComponent(node._id)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#1473e6] dark:text-[#60A5FA]"
                                  title="Direkt in WordCraft (WASM) öffnen"
                                >
                                  <PenTool className="h-4 w-4" />
                                </a>
                              )}
                              {isGridCraftDoc && (
                                <a
                                  href={`/gridcraft/${encodeURIComponent(node._id)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-emerald-700 dark:text-emerald-400"
                                  title="Direkt in GridCraft (WASM) öffnen"
                                >
                                  <Table2 className="h-4 w-4" />
                                </a>
                              )}
                              {isDeckCraftDoc && (
                                <a
                                  href={`/deckcraft/${encodeURIComponent(node._id)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-amber-700 dark:text-amber-400"
                                  title="Direkt in DeckCraft (WASM) öffnen"
                                >
                                  <Presentation className="h-4 w-4" />
                                </a>
                              )}
                              {node.type === 'file' && (
                                <button
                                  onClick={() => openNode(node)}
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                  title={isImg ? 'In Bildergalerie öffnen' : 'Vorschau / Bearbeiten'}
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              )}
                              {downloadable && (
                                <a
                                  href={getFileDownloadUrl(node)}
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                  title={
                                    node.type === 'folder'
                                      ? 'Ordner als ZIP laden'
                                      : 'Herunterladen'
                                  }
                                >
                                  <Download className="h-4 w-4" />
                                </a>
                              )}
                              {shareable && (
                                <button
                                  onClick={() => setShareNode(node)}
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                  title="Teilen"
                                >
                                  <Share2 className="h-4 w-4" />
                                </button>
                              )}
                              {editable && (
                                <>
                                  <button
                                    onClick={() => setMoveModalNodes([node])}
                                    className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                    title="In Ordner verschieben"
                                  >
                                    <FolderInput className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRenamingNode(node);
                                      setRenameValue(node.name);
                                    }}
                                    className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                    title="Umbenennen"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => void handleDeleteNode(node)}
                                    className="p-1.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-[#555555] hover:text-rose-700"
                                    title="Löschen"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* Kachelansicht (mit Multi-Select & Drag-and-Drop in Ordner) */
            <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-2.5 sm:gap-3">
              {visibleNodes.map((node) => {
                const editable = canEditNode(node);
                const downloadable = canDownloadNode(node);
                const shareable = canShareNode(node);
                const isWordCraftDoc = node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
                const isGridCraftDoc = node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
                const isDeckCraftDoc = node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
                const isImg = isPreviewableImage(node);
                const isSelected = selectedIds.has(node._id);
                const isDropTarget = dropTargetId === node._id;
                const isBeingDragged = draggingNodeIds.includes(node._id);

                return (
                  <div
                    key={node._id}
                    draggable={editable}
                    onDragStart={(e) => handleNodeDragStart(e, node)}
                    onDragEnd={handleNodeDragEnd}
                    onDragOver={
                      node.type === 'folder' ? (e) => handleFolderDragOver(e, node) : undefined
                    }
                    onDragLeave={
                      node.type === 'folder'
                        ? (e) => handleFolderDragLeave(e, node._id)
                        : undefined
                    }
                    onDrop={
                      node.type === 'folder' ? (e) => handleFolderDrop(e, node) : undefined
                    }
                    className={`relative group rounded-2xl md:rounded-xl border overflow-hidden flex flex-col justify-between transition shadow-sm ${
                      isDropTarget
                        ? 'border-[#1473e6] ring-2 ring-[#1473e6] bg-[#1473e6]/15 scale-[1.03]'
                        : isSelected
                        ? 'border-[#1473e6] ring-2 ring-[#1473e6] bg-[#EAF2FE] dark:bg-[#233247]'
                        : 'border-[#BEBEBE] dark:border-[#4A4A4A] hover:border-[#1473e6] bg-[#F4F4F4] dark:bg-[#2B2B2B]'
                    } ${isBeingDragged ? 'opacity-45' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectNode(node._id, e.shiftKey);
                      }}
                      className={`absolute top-1.5 left-1.5 z-10 h-6 w-6 rounded-lg border-2 flex items-center justify-center shadow transition ${
                        isSelected
                          ? 'bg-[#1473e6] border-[#1473e6] text-white opacity-100'
                          : mobileSelectMode || selectedIds.size > 0
                          ? 'bg-black/45 border-white/85 text-white opacity-100'
                          : 'bg-black/45 border-white/80 text-white opacity-0 group-hover:opacity-100 hover:bg-[#1473e6]'
                      }`}
                      aria-label={`${node.name} auswählen`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMobileActionNode(node);
                      }}
                      className="md:hidden absolute top-1.5 right-1.5 z-10 h-8 w-8 rounded-full bg-black/55 text-white backdrop-blur-sm flex items-center justify-center shadow"
                      aria-label={`Aktionen für ${node.name}`}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => openNode(node, e)}
                      className="flex flex-col items-center text-center w-full"
                    >
                      {isImg ? (
                        <div className="w-full h-32 bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e5e5e5_0%_50%)] dark:bg-[repeating-conic-gradient(#262626_0%_25%,#323232_0%_50%)] [background-size:12px_12px] overflow-hidden border-b border-[#D0D0D0] dark:border-[#404040]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getFileInlineUrl(node)}
                            alt={node.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                          />
                        </div>
                      ) : (
                        <div className="w-full h-32 bg-[#E5E5E5] dark:bg-[#353535] border-b border-[#D0D0D0] dark:border-[#444444] flex flex-col items-center justify-center gap-1">
                          <NodeIcon node={node} large />
                          {isDropTarget && (
                            <span className="px-2 py-0.5 rounded-full bg-[#1473e6] text-white text-[10px] font-extrabold">
                              {dropTargetKind === 'upload' ? 'Hier hochladen' : 'Hier ablegen'}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-2.5 w-full">
                        <span className="text-xs font-bold text-[#1E1E1E] dark:text-[#F0F0F0] line-clamp-2 break-words block leading-snug">
                          {node.name}
                        </span>
                        <span className="text-[10px] text-[#606060] dark:text-[#9E9E9E] mt-0.5 block">
                          {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)}
                        </span>
                      </div>
                    </button>

                    <div className="hidden md:flex items-center justify-center gap-1 py-1.5 bg-[#E8E8E8] dark:bg-[#323232] border-t border-[#D4D4D4] dark:border-[#424242]">
                      {isWordCraftDoc && (
                        <a
                          href={`/wordcraft/${encodeURIComponent(node._id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-[#1473e6] dark:text-[#60A5FA] hover:bg-[#D4D4D4] dark:hover:bg-[#444]"
                          title="In WordCraft öffnen"
                        >
                          <PenTool className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {isGridCraftDoc && (
                        <a
                          href={`/gridcraft/${encodeURIComponent(node._id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-emerald-700 dark:text-emerald-400 hover:bg-[#D4D4D4] dark:hover:bg-[#444]"
                          title="In GridCraft öffnen"
                        >
                          <Table2 className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {isDeckCraftDoc && (
                        <a
                          href={`/deckcraft/${encodeURIComponent(node._id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-amber-700 dark:text-amber-400 hover:bg-[#D4D4D4] dark:hover:bg-[#444]"
                          title="In DeckCraft öffnen"
                        >
                          <Presentation className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {downloadable && (
                        <a
                          href={getFileDownloadUrl(node)}
                          className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-[#1473e6]"
                          title="Download"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {shareable && (
                        <button
                          onClick={() => setShareNode(node)}
                          className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-[#1473e6]"
                          title="Teilen"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {editable && (
                        <>
                          <button
                            onClick={() => setMoveModalNodes([node])}
                            className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-[#1473e6]"
                            title="Verschieben"
                          >
                            <FolderInput className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => void handleDeleteNode(node)}
                            className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-rose-700"
                            title="Löschen"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MOBILE "+ NEU" BOTTOM-SHEET */}
      {mobileCreateOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setMobileCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-[#EDEDED] dark:bg-[#25282F] border-t border-[#A8A8A8] dark:border-[#444954] p-4 pb-safe shadow-2xl space-y-2.5"
          >
            <div className="flex justify-center pb-1">
              <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
            </div>
            <div className="flex items-center justify-between px-1 pb-1">
              <h3 className="font-extrabold text-base">Neu in „{currentFolderName}“</h3>
              <button
                type="button"
                onClick={() => setMobileCreateOpen(false)}
                className="p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileCreateOpen(false);
                fileInputRef.current?.click();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-[#1473e6] text-white px-4 py-3 font-extrabold text-sm flex items-center gap-3 shadow-sm"
            >
              <IconUpload className="h-5 w-5 shrink-0" />
              <span>Mehrere Fotos oder Dateien hochladen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileCreateOpen(false);
                setCreatingFolder(true);
              }}
              className="w-full min-h-[52px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-3 font-bold text-sm flex items-center gap-3"
            >
              <IconFolderNew className="h-5 w-5 text-[#1473e6] shrink-0" />
              <span>Neuer Ordner</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileCreateOpen(false);
                setNewDocOpen(true);
              }}
              className="w-full min-h-[52px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-3 font-bold text-sm flex items-center gap-3"
            >
              <IconDocumentNew className="h-5 w-5 text-[#1473e6] shrink-0" />
              <span>Neues Dokument (.docx / .xlsx / .pptx / .txt)</span>
            </button>

            {isAdmin && activeTab === 'admin-vault' && (
              <button
                type="button"
                onClick={() => {
                  setMobileCreateOpen(false);
                  setScannerOpen(true);
                }}
                className="w-full min-h-[52px] rounded-2xl bg-amber-600 text-white px-4 py-3 font-extrabold text-sm flex items-center gap-3 shadow-sm"
              >
                <Camera className="h-5 w-5 shrink-0" />
                <span>Dokument / Beleg mit Kamera scannen</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* MOBILE DATEI-AKTIONS-BOTTOM-SHEET */}
      {mobileActionNode && (() => {
        const node = mobileActionNode;
        const editable = canEditNode(node);
        const downloadable = canDownloadNode(node);
        const shareable = canShareNode(node);
        const isWordCraftDoc = node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
        const isGridCraftDoc = node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
        const isDeckCraftDoc = node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
        const isImg = isPreviewableImage(node);

        return (
          <div
            className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
            onClick={() => setMobileActionNode(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-[#EDEDED] dark:bg-[#25282F] border-t border-[#A8A8A8] dark:border-[#444954] p-4 pb-safe shadow-2xl space-y-2.5"
            >
              <div className="flex justify-center pb-0.5">
                <span className="h-1 w-10 rounded-full bg-[#A8A8A8] dark:bg-[#525763]" />
              </div>

              <div className="flex items-center gap-3 pb-2.5 border-b border-[#CCCCCC] dark:border-[#3E434D]">
                {isImg ? (
                  <div className="h-11 w-11 rounded-xl overflow-hidden border border-[#B0B0B0] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getFileInlineUrl(node)}
                      alt={node.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-11 w-11 rounded-xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] flex items-center justify-center shrink-0">
                    <NodeIcon node={node} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-sm break-words leading-snug">
                    {node.name}
                  </div>
                  <div className="text-[11px] text-[#606060] dark:text-[#A3A8B2]">
                    {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)} •{' '}
                    {new Date(node.updatedAt).toLocaleString('de-DE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileActionNode(null)}
                  className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileActionNode(null);
                    openNode(node);
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                >
                  {node.type === 'folder' ? (
                    <Folder className="h-5 w-5 text-[#1473e6]" />
                  ) : (
                    <Eye className="h-5 w-5 text-[#1473e6]" />
                  )}
                  <span>
                    {node.type === 'folder'
                      ? 'Ordner öffnen'
                      : isImg
                      ? 'In Bildergalerie ansehen'
                      : 'Vorschau / Ansehen'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileActionNode(null);
                    setMobileSelectMode(true);
                    toggleSelectNode(node._id, false);
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                >
                  <CheckSquare className="h-5 w-5 text-[#1473e6]" />
                  <span>Für Mehrfachaktion auswählen</span>
                </button>

                {isWordCraftDoc && (
                  <a
                    href={`/wordcraft/${encodeURIComponent(node._id)}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMobileActionNode(null)}
                    className="w-full min-h-[48px] rounded-2xl bg-[#1473e6]/15 border border-[#1473e6]/40 text-[#1473e6] dark:text-[#93C5FD] px-4 py-2.5 font-extrabold text-sm flex items-center gap-3"
                  >
                    <PenTool className="h-5 w-5" />
                    <span>In WordCraft öffnen</span>
                  </a>
                )}

                {isGridCraftDoc && (
                  <a
                    href={`/gridcraft/${encodeURIComponent(node._id)}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMobileActionNode(null)}
                    className="w-full min-h-[48px] rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 px-4 py-2.5 font-extrabold text-sm flex items-center gap-3"
                  >
                    <Table2 className="h-5 w-5" />
                    <span>In GridCraft öffnen</span>
                  </a>
                )}

                {isDeckCraftDoc && (
                  <a
                    href={`/deckcraft/${encodeURIComponent(node._id)}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMobileActionNode(null)}
                    className="w-full min-h-[48px] rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-300 px-4 py-2.5 font-extrabold text-sm flex items-center gap-3"
                  >
                    <Presentation className="h-5 w-5" />
                    <span>In DeckCraft öffnen</span>
                  </a>
                )}

                {downloadable && (
                  <a
                    href={getFileDownloadUrl(node)}
                    onClick={() => setMobileActionNode(null)}
                    className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                  >
                    <Download className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {node.type === 'folder' ? 'Ordner als ZIP herunterladen' : 'Herunterladen'}
                    </span>
                  </a>
                )}

                {shareable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionNode(null);
                      setShareNode(node);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                  >
                    <Share2 className="h-5 w-5 text-[#1473e6]" />
                    <span>Teilen / Freigeben</span>
                  </button>
                )}

                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionNode(null);
                      setMoveModalNodes([node]);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                  >
                    <FolderInput className="h-5 w-5 text-[#1473e6]" />
                    <span>In anderen Ordner verschieben</span>
                  </button>
                )}

                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionNode(null);
                      setRenamingNode(node);
                      setRenameValue(node.name);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                  >
                    <Edit3 className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    <span>Umbenennen</span>
                  </button>
                )}

                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionNode(null);
                      void handleDeleteNode(node);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 px-4 py-2.5 font-extrabold text-sm flex items-center gap-3"
                  >
                    <Trash2 className="h-5 w-5" />
                    <span>Löschen</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODALE & OVERLAYS */}
      <UploadQueuePanel
        items={uploadQueue}
        onRetryFailed={retryFailedUploads}
        onAddMore={() => fileInputRef.current?.click()}
        onClearDone={() => setUploadQueue([])}
        onClose={() => setUploadQueue([])}
      />

      {moveModalNodes && moveModalNodes.length > 0 && (
        <MoveNodesModal
          scope={moveScope}
          nodesToMove={moveModalNodes}
          currentParentId={effectiveParentId}
          onConfirmMove={async (targetPid, targetLabel) => {
            await handleMoveNodes(
              moveModalNodes.map((n) => n._id),
              targetPid,
              targetLabel
            );
          }}
          onClose={() => setMoveModalNodes(null)}
        />
      )}

      {lightboxState?.open && visibleImages.length > 0 && (
        <ImageGalleryLightbox
          images={visibleImages}
          initialIndex={lightboxState.index}
          initialSlideshow={lightboxState.slideshow}
          selectedIds={selectedIds}
          canDownloadNode={canDownloadNode}
          canShareNode={canShareNode}
          canEditNode={canEditNode}
          onToggleSelect={(id) => toggleSelectNode(id, false)}
          onShareNode={(n) => setShareNode(n)}
          onDeleteNode={async (n) => {
            await handleDeleteNode(n);
          }}
          onClose={() => setLightboxState(null)}
        />
      )}

      {newDocOpen && (
        <NewOfficeDocModal
          parentId={effectiveParentId}
          canUseOffice={canUseOffice}
          onCreated={async (node, openTarget, targetUrl, openedInTab) => {
            await Promise.all([loadContent(), onQuotaRefresh()]);
            if (openTarget === 'inline') {
              setPreviewNode(node);
              showToast('ok', `Textdatei „${node.name}“ erstellt und im Editor geöffnet.`);
            } else if (openTarget === 'wordcraft') {
              showToast(
                'ok',
                openedInTab
                  ? `„${node.name}“ erstellt und in WordCraft geöffnet.`
                  : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In WordCraft öffnen'
              );
            } else if (openTarget === 'gridcraft') {
              showToast(
                'ok',
                openedInTab
                  ? `„${node.name}“ erstellt und in GridCraft geöffnet.`
                  : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In GridCraft öffnen'
              );
            } else if (openTarget === 'deckcraft') {
              showToast(
                'ok',
                openedInTab
                  ? `„${node.name}“ erstellt und in DeckCraft geöffnet.`
                  : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In DeckCraft öffnen'
              );
            } else {
              showToast('ok', `„${node.name}“ erfolgreich erstellt.`);
            }
          }}
          onClose={() => setNewDocOpen(false)}
        />
      )}

      {renamingNode && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setRenamingNode(null)}
        >
          <form
            onSubmit={handleRenameSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2F3239] border-t sm:border border-[#A8A8A8] dark:border-[#4A4E57] p-5 pb-safe shadow-2xl space-y-4"
          >
            <h3 className="font-extrabold text-sm text-[#1E1E1E] dark:text-[#F0F0F0]">
              Umbenennen
            </h3>
            <input
              type="text"
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3.5 py-2.5 text-sm outline-none focus:border-[#1473e6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingNode(null)}
                className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3B3F47] px-4 py-2 text-xs font-semibold"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white font-bold px-5 py-2 text-xs"
              >
                Speichern
              </button>
            </div>
          </form>
        </div>
      )}

      {shareNode && (
        <ShareModal
          node={shareNode}
          currentUser={user}
          onClose={() => {
            setShareNode(null);
            void onQuotaRefresh();
          }}
        />
      )}

      {scannerOpen && isAdmin && (
        <ReceiptScannerModal
          defaultCategory="document"
          allowDirectBooking={false}
          onComplete={async (res) => {
            setScannerOpen(false);
            showToast(
              'ok',
              `„${res.node.name}“ sicher im Admin-Tresor (${res.folderPath}) abgelegt.`
            );
            await loadContent();
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {previewNode && (
        <FilePreviewModal
          node={previewNode}
          canDownload={canDownloadNode(previewNode)}
          canEdit={canEditNode(previewNode)}
          onSaved={async () => {
            await Promise.all([loadContent(), onQuotaRefresh()]);
          }}
          onClose={() => setPreviewNode(null)}
        />
      )}
    </div>
  );
}

function MobileTabPill({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border shrink-0 min-h-[40px] transition ${
        active
          ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
          : 'bg-[#E6E6E6] dark:bg-[#2F333B] text-[#2B2B2B] dark:text-[#E5E5E5] border-[#BDBDBD] dark:border-[#464B55]'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
}

function TabBtn({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
        active
          ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
          : 'text-[#3A3A3A] dark:text-[#D0D0D0] hover:bg-[#D6D6D6] dark:hover:bg-[#3F3F3F]'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
