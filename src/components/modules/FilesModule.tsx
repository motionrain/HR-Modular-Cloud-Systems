'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  FileText,
  Film,
  Music,
  Archive,
  FileCode,
  FileSpreadsheet,
  Presentation,
  Download,
  Share2,
  Trash2,
  Edit3,
  Eye,
  ExternalLink,
  PenTool,
  Table2,
  ChevronRight,
  ChevronLeft,
  Home,
  RefreshCw,
  Users,
  Clock,
  Link2,
  LayoutGrid,
  List,
  AlertCircle,
  CheckCircle2,
  FolderArchive,
  Globe,
  Lock,
  ShieldCheck,
  Camera,
  MoreVertical,
  Plus,
  Search,
  X,
  Copy,
} from 'lucide-react';
import { CloudNode, PublicUser, ShareRecord } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { canWriteGlobalFolder } from '@/lib/roles';
import { ShareModal } from '@/components/files/ShareModal';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';
import { NewOfficeDocModal } from '@/components/files/NewOfficeDocModal';
import { ReceiptScannerModal } from '@/components/finance/ReceiptScannerModal';
import { IconDocumentNew, IconFolderNew, IconUpload } from '@/components/icons/HRIcons';

export interface FilesModuleProps {
  user: PublicUser;
  searchQuery: string;
  onQuotaRefresh: () => Promise<void>;
}

type FileTab = 'my' | 'global' | 'admin-vault' | 'shared' | 'my-shares' | 'recent';

interface BreadcrumbItem {
  _id: string;
  name: string;
}

const WORDCRAFT_EXT_REGEX = /\.(docx|doc|odt|rtf|md|txt|html|htm|tex)$/i;
const GRIDCRAFT_EXT_REGEX = /\.(xlsx|xlsm|xls|xlsb|ods|csv|tsv|slk|scjson)$/i;
const DECKCRAFT_EXT_REGEX = /\.(pptx|deckcraft)$/i;
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;

function isPreviewableImage(node: CloudNode): boolean {
  return (
    node.type === 'file' &&
    (node.mimeType.startsWith('image/') || IMAGE_EXT_REGEX.test(node.name))
  );
}

export function FilesModule({ user, searchQuery, onQuotaRefresh }: FilesModuleProps) {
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
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  // Mobile-Komfort: Lokale Schnellsuche + Bottom-Sheets
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [mobileActionNode, setMobileActionNode] = useState<CloudNode | null>(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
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

  const showToast = (
    type: 'ok' | 'err',
    text: string,
    actionHref?: string,
    actionLabel?: string
  ) => {
    setToast({ type, text, actionHref, actionLabel });
    setTimeout(() => setToast(null), 6000);
  };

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
  }, [activeTab, parentId, searchQuery]);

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

  const visibleNodes = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        (n.ownerName || '').toLowerCase().includes(q)
    );
  }, [nodes, localSearch]);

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

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    if (!canWriteHere) {
      showToast('err', 'Hier sind keine Schreibrechte zum Hochladen vorhanden.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      if (effectiveParentId) formData.append('parentId', effectiveParentId);
      for (const f of arr) {
        formData.append('files', f);
      }
      const res = await fetch('/api/files/upload', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Upload fehlgeschlagen');
        return;
      }
      showToast(
        'ok',
        arr.length === 1
          ? `„${arr[0].name}“ erfolgreich hochgeladen.`
          : `${arr.length} Dateien erfolgreich hochgeladen.`
      );
      await Promise.all([loadContent(), onQuotaRefresh()]);
    } catch {
      showToast('err', 'Upload abgebrochen (Netzwerkfehler).');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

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

  const openNode = (node: CloudNode) => {
    if (node.type === 'folder') {
      setParentId(node._id);
      setLocalSearch('');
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

  const switchTab = (next: FileTab) => {
    setActiveTab(next);
    setParentId(null);
    setBreadcrumbs([]);
    setLocalSearch('');
    setMobileSearchOpen(false);
  };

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

  return (
    <div
      className="w-full space-y-2.5 md:space-y-3.5 relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (canWriteHere) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (canWriteHere && e.dataTransfer.files?.length) {
          void handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Zentrales verstecktes Upload-Feld (Desktop + Mobile) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => e.target.files && void handleUploadFiles(e.target.files)}
      />

      {dragging && (
        <div className="fixed inset-0 z-40 bg-[#1473e6]/20 backdrop-blur-[2px] border-4 border-dashed border-[#1473e6] flex items-center justify-center pointer-events-none">
          <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] px-8 py-6 shadow-2xl text-center">
            <IconUpload className="h-10 w-10 text-[#1473e6] mx-auto mb-2" />
            <p className="text-base font-bold text-[#1E1E1E] dark:text-[#F0F0F0]">
              Dateien hier ablegen zum Hochladen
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

      {/* ====================================================================
          MOBILE KOMPAKTE NAVIGATION & AKTIONSLEISTE (< md)
         ==================================================================== */}
      <div className="md:hidden space-y-2">
        {/* Zeile 1: Horizontal wischbare Bereichs-Tabs */}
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

        {/* Zeile 2: Große, griffige Hauptaktionen */}
        <div className="flex items-center gap-1.5">
          {canWriteHere ? (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.98] disabled:opacity-60 text-white px-3 text-sm font-extrabold shadow-sm transition"
              >
                <IconUpload className="h-4 w-4 shrink-0" />
                <span>{uploading ? 'Lädt...' : 'Hochladen'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileCreateOpen(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] px-3.5 text-sm font-extrabold shrink-0"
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
                onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
                className="min-h-[44px] w-[42px] rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] flex items-center justify-center shrink-0"
                aria-label={viewMode === 'list' ? 'Kachelansicht' : 'Listenansicht'}
              >
                {viewMode === 'list' ? (
                  <LayoutGrid className="h-4 w-4 text-[#1473e6] dark:text-[#60A5FA]" />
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

        {/* Optionale mobile Schnellsuche */}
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

        {/* Mobile Ordner-Zurück-Leiste (nur wenn in einem Unterordner) */}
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

      {/* ====================================================================
          DESKTOP STUDIO TOOLBAR (>= md)
         ==================================================================== */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          <TabBtn
            active={activeTab === 'my'}
            onClick={() => switchTab('my')}
            icon={Home}
            label="Dateien"
          />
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
          <TabBtn
            active={activeTab === 'shared'}
            onClick={() => switchTab('shared')}
            icon={Users}
            label="Geteilt"
          />
          <TabBtn
            active={activeTab === 'my-shares'}
            onClick={() => switchTab('my-shares')}
            icon={Link2}
            label="Freigaben"
          />
          <TabBtn
            active={activeTab === 'recent'}
            onClick={() => switchTab('recent')}
            icon={Clock}
            label="Zuletzt"
          />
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
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition"
              >
                <IconUpload className="h-4 w-4" />
                <span>{uploading ? 'Lädt hoch...' : 'Hochladen'}</span>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white px-2.5 py-1.5 text-xs font-medium transition"
                title="Aktuellen Ordner als ZIP laden"
              >
                <FolderArchive className="h-4 w-4 text-amber-600" />
                <span>ZIP</span>
              </a>
            )}

          <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 ${
                viewMode === 'list'
                  ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6]'
                  : 'text-[#555555] dark:text-[#BBBBBB]'
              }`}
              title="Listenansicht"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 ${
                viewMode === 'grid'
                  ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6]'
                  : 'text-[#555555] dark:text-[#BBBBBB]'
              }`}
              title="Kachelansicht mit Bildvorschau"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={() => void loadContent()}
            className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white text-[#444444] dark:text-[#CCCCCC]"
            title="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Desktop Breadcrumbs (>= md) */}
      {(activeTab === 'my' ||
        activeTab === 'shared' ||
        activeTab === 'global' ||
        activeTab === 'admin-vault') && (
        <div className="hidden md:flex items-center gap-1 text-xs px-1 flex-wrap">
          <button
            onClick={() => setParentId(null)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md hover:bg-[#C8C8C8] dark:hover:bg-[#3A3A3A] font-semibold text-[#2A2A2A] dark:text-[#E5E5E5]"
          >
            {activeTab === 'my' ? (
              <Home className="h-3.5 w-3.5 text-[#1473e6]" />
            ) : activeTab === 'admin-vault' ? (
              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            ) : activeTab === 'global' ? (
              <Globe className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Users className="h-3.5 w-3.5 text-[#1473e6]" />
            )}
            <span>{rootTabLabel}</span>
          </button>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb._id}>
              <ChevronRight className="h-3.5 w-3.5 text-[#666666]" />
              <button
                onClick={() => setParentId(crumb._id)}
                className="px-2 py-1 rounded-md hover:bg-[#C8C8C8] dark:hover:bg-[#3A3A3A] font-medium text-[#2A2A2A] dark:text-[#E5E5E5]"
              >
                {crumb.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Hinweis-Zeile im Admin-Tresor (nur Admin) */}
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

      {/* Hinweis-Zeile im Globalen Ordner */}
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

      {/* Neuer Ordner Inline */}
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

      {/* ====================================================================
          MEINE FREIGABEN
         ==================================================================== */}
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
        /* ==================================================================
           DATEI-LISTE (Mobile Touch-Karten + Desktop Tabelle) ODER KACHELN
           ================================================================== */
        <div className="rounded-2xl md:rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-[#555555] dark:text-[#A3A3A3]">
              Lade Verzeichnis...
            </div>
          ) : visibleNodes.length === 0 ? (
            <div className="p-10 sm:p-14 text-center">
              <Folder className="h-11 w-11 text-[#A0A0A0] mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#333333] dark:text-[#E0E0E0]">
                {searchQuery || localSearch
                  ? 'Keine Treffer für deine Suche.'
                  : 'Dieser Ordner ist noch leer.'}
              </p>
              {canWriteHere && !searchQuery && !localSearch && (
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1">
                  Tippe oben auf „Hochladen“ oder „+ Neu“, um Dateien oder Ordner hinzuzufügen.
                </p>
              )}
            </div>
          ) : viewMode === 'list' ? (
            <>
              {/* MOBILE TOUCH-LISTE (< md) — voller Dateiname + 1 großer ⋮ Button */}
              <div className="md:hidden divide-y divide-[#D6D6D6] dark:divide-[#40444D]">
                {visibleNodes.map((node) => {
                  const isImg = isPreviewableImage(node);
                  return (
                    <div
                      key={node._id}
                      className="flex items-center gap-3 px-3 py-2.5 active:bg-[#E0E0E0] dark:active:bg-[#3B3F48] transition min-h-[68px]"
                    >
                      <button
                        type="button"
                        onClick={() => openNode(node)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        {isImg ? (
                          <div className="h-12 w-12 rounded-xl overflow-hidden border border-[#B0B0B0] dark:border-[#555555] bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] [background-size:8px_8px] shrink-0 shadow-sm">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${node.version || 1}`}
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
                      <th className="py-2.5 px-4">Name &amp; Vorschau</th>
                      <th className="py-2.5 px-4">Größe</th>
                      <th className="py-2.5 px-4">Geändert</th>
                      <th className="py-2.5 px-4 text-right">Aktionen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D6D6] dark:divide-[#404040] text-sm">
                    {visibleNodes.map((node) => {
                      const isOwnerOrAdmin = node.ownerId === user._id || user.role === 'admin';
                      const canEdit = isOwnerOrAdmin || node.sharedRole === 'edit';
                      const canDownload = isOwnerOrAdmin || node.sharedRole !== 'view';
                      const isWordCraftDoc =
                        node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
                      const isGridCraftDoc =
                        node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
                      const isDeckCraftDoc =
                        node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
                      const isImg = isPreviewableImage(node);

                      return (
                        <tr
                          key={node._id}
                          className="group hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition"
                        >
                          <td className="py-2 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              {isImg ? (
                                <button
                                  onClick={() => setPreviewNode(node)}
                                  className="h-10 w-10 rounded-md overflow-hidden border border-[#B0B0B0] dark:border-[#555555] bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] [background-size:8px_8px] shrink-0 shadow-sm hover:ring-2 hover:ring-[#1473e6] transition"
                                  title="Bild-Vorschau öffnen"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={`/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${node.version || 1}`}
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
                                <button
                                  onClick={() => openNode(node)}
                                  className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] hover:text-[#1473e6] dark:hover:text-[#60A5FA] truncate block max-w-md text-left"
                                >
                                  {node.name}
                                </button>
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
                                  onClick={() => setPreviewNode(node)}
                                  className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                  title="Vorschau / Bearbeiten"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              )}
                              {canDownload && (
                                <a
                                  href={`/api/files/${encodeURIComponent(node._id)}/download`}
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
                              {isOwnerOrAdmin &&
                                !node.isAdminVault &&
                                activeTab !== 'admin-vault' && (
                                  <button
                                    onClick={() => setShareNode(node)}
                                    className="p-1.5 rounded hover:bg-[#D0D0D0] dark:hover:bg-[#4A4A4A] text-[#444444] dark:text-[#CCCCCC]"
                                    title="Teilen"
                                  >
                                    <Share2 className="h-4 w-4" />
                                  </button>
                                )}
                              {canEdit && (
                                <>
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
            /* Kachelansicht (Mobile: sauber mit ⋮ Menü oben rechts; Desktop: gewohnte Icon-Leiste) */
            <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-2.5 sm:gap-3">
              {visibleNodes.map((node) => {
                const isOwnerOrAdmin = node.ownerId === user._id || user.role === 'admin';
                const canEditGrid = isOwnerOrAdmin || node.sharedRole === 'edit';
                const canDownload = isOwnerOrAdmin || node.sharedRole !== 'view';
                const isWordCraftDoc = node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
                const isGridCraftDoc = node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
                const isDeckCraftDoc = node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
                const isImg = isPreviewableImage(node);

                return (
                  <div
                    key={node._id}
                    className="relative group rounded-2xl md:rounded-xl border border-[#BEBEBE] dark:border-[#4A4A4A] hover:border-[#1473e6] bg-[#F4F4F4] dark:bg-[#2B2B2B] overflow-hidden flex flex-col justify-between transition shadow-sm"
                  >
                    {/* Mobile ⋮ Aktionsbutton oben rechts */}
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
                      onClick={() => openNode(node)}
                      className="flex flex-col items-center text-center w-full"
                    >
                      {isImg ? (
                        <div className="w-full h-32 bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e5e5e5_0%_50%)] dark:bg-[repeating-conic-gradient(#262626_0%_25%,#323232_0%_50%)] [background-size:12px_12px] overflow-hidden border-b border-[#D0D0D0] dark:border-[#404040]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${node.version || 1}`}
                            alt={node.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                          />
                        </div>
                      ) : (
                        <div className="w-full h-32 bg-[#E5E5E5] dark:bg-[#353535] border-b border-[#D0D0D0] dark:border-[#444444] flex items-center justify-center">
                          <NodeIcon node={node} large />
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

                    {/* Desktop Schnell-Icons */}
                    <div className="hidden md:flex items-center justify-center gap-1 py-1.5 bg-[#E8E8E8] dark:bg-[#323232] border-t border-[#D4D4D4] dark:border-[#424242]">
                      {isWordCraftDoc && (
                        <a
                          href={`/wordcraft/${encodeURIComponent(node._id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-[#1473e6] dark:text-[#60A5FA] hover:bg-[#D4D4D4]"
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
                          className="p-1.5 rounded text-emerald-700 dark:text-emerald-400 hover:bg-[#D4D4D4]"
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
                          className="p-1.5 rounded text-amber-700 dark:text-amber-400 hover:bg-[#D4D4D4]"
                          title="In DeckCraft öffnen"
                        >
                          <Presentation className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {canDownload && (
                        <a
                          href={`/api/files/${encodeURIComponent(node._id)}/download`}
                          className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-[#1473e6]"
                          title="Download"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {isOwnerOrAdmin && !node.isAdminVault && activeTab !== 'admin-vault' && (
                        <button
                          onClick={() => setShareNode(node)}
                          className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-[#1473e6]"
                          title="Teilen"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canEditGrid && (
                        <button
                          onClick={() => void handleDeleteNode(node)}
                          className="p-1.5 rounded text-[#444444] dark:text-[#CCCCCC] hover:text-rose-700"
                          title="Löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MOBILE "+ NEU" BOTTOM-SHEET (Ordner / Office-Dokument / Scannen)
         ==================================================================== */}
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
              <span>Fotos oder Dateien hochladen</span>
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

      {/* ====================================================================
          MOBILE DATEI-AKTIONS-BOTTOM-SHEET (⋮ Menü pro Datei/Ordner)
         ==================================================================== */}
      {mobileActionNode && (() => {
        const node = mobileActionNode;
        const isOwnerOrAdmin = node.ownerId === user._id || user.role === 'admin';
        const canEdit = isOwnerOrAdmin || node.sharedRole === 'edit';
        const canDownload = isOwnerOrAdmin || node.sharedRole !== 'view';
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

              {/* Datei-Kopf */}
              <div className="flex items-center gap-3 pb-2.5 border-b border-[#CCCCCC] dark:border-[#3E434D]">
                {isImg ? (
                  <div className="h-11 w-11 rounded-xl overflow-hidden border border-[#B0B0B0] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${node.version || 1}`}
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

              {/* Aktionen */}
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
                  <span>{node.type === 'folder' ? 'Ordner öffnen' : 'Vorschau / Ansehen'}</span>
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

                {canDownload && (
                  <a
                    href={`/api/files/${encodeURIComponent(node._id)}/download`}
                    onClick={() => setMobileActionNode(null)}
                    className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#2F333B] border border-[#C6C6C6] dark:border-[#464B55] px-4 py-2.5 font-bold text-sm flex items-center gap-3"
                  >
                    <Download className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {node.type === 'folder' ? 'Ordner als ZIP herunterladen' : 'Herunterladen'}
                    </span>
                  </a>
                )}

                {isOwnerOrAdmin && !node.isAdminVault && activeTab !== 'admin-vault' && (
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

                {canEdit && (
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

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionNode(null);
                      void handleDeleteNode(node);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-rose-500/12 border border-rose-500/40 text-rose-700 dark:text-rose-300 px-4 py-2.5 font-extrabold text-sm flex items-center gap-3"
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

      {/* Neues Dokument Modal */}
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

      {/* Umbenennen Modal (Bottom-Sheet auf Handy) */}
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
          canDownload={
            previewNode.ownerId === user._id ||
            user.role === 'admin' ||
            previewNode.sharedRole !== 'view'
          }
          canEdit={
            previewNode.ownerId === user._id ||
            user.role === 'admin' ||
            previewNode.sharedRole === 'edit'
          }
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

function NodeIcon({ node, large }: { node: CloudNode; large?: boolean }) {
  const cls = large ? 'h-9 w-9' : 'h-5 w-5 shrink-0';
  if (node.type === 'folder')
    return <Folder className={`${cls} text-[#1473e6] fill-[#1473e6]/20`} />;
  if (node.mimeType.startsWith('video/'))
    return <Film className={`${cls} text-purple-700 dark:text-purple-400`} />;
  if (node.mimeType.startsWith('audio/'))
    return <Music className={`${cls} text-pink-700 dark:text-pink-400`} />;
  if (
    /zip|tar|gz|rar|7z/i.test(node.mimeType) ||
    /\.(zip|rar|7z|tar|gz)$/i.test(node.name)
  )
    return <Archive className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (
    /presentation|powerpoint|odp/i.test(node.mimeType) ||
    /\.(odp|pptx|ppt)$/i.test(node.name)
  )
    return <Presentation className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (
    /sheet|excel|csv|ods/i.test(node.mimeType) ||
    /\.(xlsx|xls|ods|csv)$/i.test(node.name)
  )
    return <FileSpreadsheet className={`${cls} text-emerald-700 dark:text-emerald-400`} />;
  if (
    /json|javascript|xml|markdown/i.test(node.mimeType) ||
    /\.(md|ts|tsx|js|py|java|json|sh|bat)$/i.test(node.name)
  )
    return <FileCode className={`${cls} text-indigo-700 dark:text-indigo-400`} />;
  return <FileText className={`${cls} text-[#444444] dark:text-[#CCCCCC]`} />;
}
