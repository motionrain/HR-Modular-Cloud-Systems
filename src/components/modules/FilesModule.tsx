'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
      if (parentId && (activeTab === 'my' || activeTab === 'shared' || activeTab === 'global' || activeTab === 'admin-vault')) {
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
        ? `Ordner „${node.name}“ inkl. aller enthaltenen Dateien unwiderruflich loeschen?`
        : `Datei „${node.name}“ unwiderruflich loeschen?`;
    if (!window.confirm(msg)) return;

    const res = await fetch(`/api/files/${encodeURIComponent(node._id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const json = await res.json();
      showToast('err', json.error || 'Loeschen fehlgeschlagen');
      return;
    }
    showToast('ok', `„${node.name}“ geloescht.`);
    await Promise.all([loadContent(), onQuotaRefresh()]);
  };

  const handleRevokeShare = async (shareId: string) => {
    await fetch(`/api/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' });
    showToast('ok', 'Freigabe widerrufen.');
    await loadContent();
  };

  const openNode = (node: CloudNode) => {
    if (node.type === 'folder') {
      setParentId(node._id);
    } else {
      setPreviewNode(node);
    }
  };

  const switchTab = (next: FileTab) => {
    setActiveTab(next);
    setParentId(null);
    setBreadcrumbs([]);
  };

  return (
    <div
      className="w-full space-y-3.5 relative"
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
          className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-xs font-medium shadow-sm border ${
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
              className="inline-flex items-center gap-1 rounded bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold px-2.5 py-1 shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {toast.actionLabel}
            </a>
          )}
        </div>
      )}

      {/* Photoshop Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-2.5 shadow-sm">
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
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && void handleUploadFiles(e.target.files)}
              />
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
              {isAdmin && activeTab === 'admin-vault' && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="md:hidden inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-bold shadow-sm transition"
                  title="Dokument oder Beleg direkt mit Smartphone-Kamera scannen"
                >
                  <Camera className="h-4 w-4" />
                  <span>Scannen</span>
                </button>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition"
              >
                <IconUpload className="h-4 w-4" />
                <span>{uploading ? 'Laedt hoch...' : 'Hochladen'}</span>
              </button>
            </>
          )}

          {effectiveParentId && (activeTab === 'my' || activeTab === 'shared' || activeTab === 'global' || activeTab === 'admin-vault') && (
            <a
              href={`/api/files/${encodeURIComponent(effectiveParentId)}/download`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-white px-2.5 py-1.5 text-xs font-medium transition"
              title="Aktuellen Ordner als ZIP laden"
            >
              <FolderArchive className="h-4 w-4 text-amber-600" />
              <span className="hidden sm:inline">ZIP</span>
            </a>
          )}

          <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 ${viewMode === 'list' ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6]' : 'text-[#555555] dark:text-[#BBBBBB]'}`}
              title="Listenansicht"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 ${viewMode === 'grid' ? 'bg-[#D0D0D0] dark:bg-[#505050] text-[#1473e6]' : 'text-[#555555] dark:text-[#BBBBBB]'}`}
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

      {/* Breadcrumbs */}
      {(activeTab === 'my' || activeTab === 'shared' || activeTab === 'global' || activeTab === 'admin-vault') && (
        <div className="flex items-center gap-1 text-xs px-1 flex-wrap">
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
            <span>
              {activeTab === 'my'
                ? 'Startseite'
                : activeTab === 'admin-vault'
                ? 'Admin-Tresor'
                : activeTab === 'global'
                ? globalInfo?.folderName || 'Globaler Ordner'
                : 'Mit mir geteilt'}
            </span>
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2 text-xs border bg-amber-500/10 border-amber-500/40 text-amber-900 dark:text-amber-200">
          <span className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Admin-Tresor (Strikt nur Admin): Finanzbelege &amp; Vereinsdokumente sind serverseitig vor normalen Benutzern, Manager, Verwaltung und Freigaben gesperrt.
            </span>
          </span>
        </div>
      )}

      {/* Hinweis-Zeile im Globalen Ordner */}
      {activeTab === 'global' && globalInfo && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg px-3.5 py-2 text-xs border ${
            userCanWriteGlobal
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-[#E3E3E3] dark:bg-[#2B2B2B] border-[#BDBDBD] dark:border-[#464646] text-[#4A4A4A] dark:text-[#CCCCCC]'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {userCanWriteGlobal ? (
              <>
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Globaler Ordner: Du darfst hier Dateien hochladen, Dokumente erstellen und bearbeiten.</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 shrink-0" />
                <span>Globaler Ordner (Nur Einsehen &amp; Download): Hochladen &amp; Bearbeiten erfordert Freischaltung durch einen Admin.</span>
              </>
            )}
          </span>
        </div>
      )}

      {/* Neuer Ordner Inline */}
      {creatingFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="flex items-center gap-2 rounded-xl bg-[#E8EEF5] dark:bg-[#2A3440] border border-[#96B8E0] dark:border-[#3D5B80] p-2.5"
        >
          <Folder className="h-4 w-4 text-[#1473e6] shrink-0 ml-1" />
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Name des neuen Ordners..."
            className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
          />
          <button type="submit" className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold px-3.5 py-1.5">
            Anlegen
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingFolder(false);
              setNewFolderName('');
            }}
            className="rounded-lg border border-[#A8A8A8] bg-[#E5E5E5] dark:bg-[#3A3A3A] px-3 py-1.5 text-xs"
          >
            Abbrechen
          </button>
        </form>
      )}

      {/* Meine Freigaben */}
      {activeTab === 'my-shares' ? (
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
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
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[#E4E4E4] dark:hover:bg-[#3A3A3A]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {s.nodeType === 'folder' ? (
                      <Folder className="h-4 w-4 text-[#1473e6] shrink-0" />
                    ) : (
                      <FileText className="h-4 w-4 text-[#555555] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-xs truncate">{s.nodeName}</div>
                      <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                        {s.type === 'internal'
                          ? `Intern an ${s.targetUsername}`
                          : `Oeffentlicher Link (/share/${s.token})`}{' '}
                        • Recht: {s.permission}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => void handleRevokeShare(s._id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/40 px-2.5 py-1 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Widerrufen
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Datei-Liste oder Kachelansicht mit echten Bild-Vorschau-Thumbnails */
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-[#555555]">Lade Verzeichnis...</div>
          ) : nodes.length === 0 ? (
            <div className="p-14 text-center">
              <Folder className="h-11 w-11 text-[#A0A0A0] mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-[#333333] dark:text-[#E0E0E0]">
                {searchQuery ? 'Keine Treffer fuer deine Suche.' : 'Dieser Ordner ist noch leer.'}
              </p>
              {canWriteHere && !searchQuery && (
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1">
                  Ziehe Dateien per Drag &amp; Drop hierher oder klicke oben auf „Neues Dokument“.
                </p>
              )}
            </div>
          ) : viewMode === 'list' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#E0E0E0] dark:bg-[#2A2A2A] border-b border-[#C0C0C0] dark:border-[#444444] text-[11px] font-semibold uppercase tracking-wider text-[#555555] dark:text-[#A0A0A0]">
                    <th className="py-2.5 px-4">Name &amp; Vorschau</th>
                    <th className="py-2.5 px-4 hidden sm:table-cell">Groesse</th>
                    <th className="py-2.5 px-4 hidden md:table-cell">Geaendert</th>
                    <th className="py-2.5 px-4 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6D6D6] dark:divide-[#404040] text-xs sm:text-sm">
                  {nodes.map((node) => {
                    const isOwnerOrAdmin = node.ownerId === user._id || user.role === 'admin';
                    const canEdit = isOwnerOrAdmin || node.sharedRole === 'edit';
                    const canEditGrid = isOwnerOrAdmin || node.sharedRole === 'edit';
                const canDownload = isOwnerOrAdmin || node.sharedRole !== 'view';
                    const isWordCraftDoc = node.type === 'file' && WORDCRAFT_EXT_REGEX.test(node.name);
                    const isGridCraftDoc = node.type === 'file' && GRIDCRAFT_EXT_REGEX.test(node.name);
                    const isDeckCraftDoc = node.type === 'file' && DECKCRAFT_EXT_REGEX.test(node.name);
                    const isImg = isPreviewableImage(node);

                    return (
                      <tr
                        key={node._id}
                        className="group hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition"
                      >
                        <td className="py-2 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            {/* Echte Bild-Miniaturvorschau fuer kleine & grosse Bilder */}
                            {isImg ? (
                              <button
                                onClick={() => setPreviewNode(node)}
                                className="h-10 w-10 rounded-md overflow-hidden border border-[#B0B0B0] dark:border-[#555555] bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e8e8e8_0%_50%)] [background-size:8px_8px] shrink-0 shadow-sm hover:ring-2 hover:ring-[#1473e6] transition"
                                title="Bild-Vorschau oeffnen"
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
                                className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] hover:text-[#1473e6] dark:hover:text-[#60A5FA] truncate block max-w-[240px] sm:max-w-md text-left"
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
                                {node.sharedRole && <span className="capitalize">• {node.sharedRole}</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-4 text-[#555555] dark:text-[#AAAAAA] hidden sm:table-cell whitespace-nowrap text-xs">
                          {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)}
                        </td>
                        <td className="py-2 px-4 text-[#555555] dark:text-[#AAAAAA] hidden md:table-cell whitespace-nowrap text-xs">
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
                                title="Direkt in WordCraft (WASM) oeffnen"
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
                                title="Direkt in GridCraft (WASM) oeffnen"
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
                                title="Direkt in DeckCraft (WASM) oeffnen"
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
                                title={node.type === 'folder' ? 'Ordner als ZIP laden' : 'Herunterladen'}
                              >
                                <Download className="h-4 w-4" />
                              </a>
                            )}
                            {isOwnerOrAdmin && !node.isAdminVault && activeTab !== 'admin-vault' && (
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
                                  title="Loeschen"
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
          ) : (
            /* Kachelansicht mit grossen Bild-Vorschau-Thumbnails (Adobe Bridge / Photoshop Look) */
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3">
              {nodes.map((node) => {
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
                    className="group rounded-xl border border-[#BEBEBE] dark:border-[#4A4A4A] hover:border-[#1473e6] bg-[#F4F4F4] dark:bg-[#2B2B2B] overflow-hidden flex flex-col justify-between transition shadow-sm"
                  >
                    <button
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
                        <span className="text-xs font-semibold text-[#1E1E1E] dark:text-[#F0F0F0] line-clamp-1 break-all block">
                          {node.name}
                        </span>
                        <span className="text-[10px] text-[#606060] dark:text-[#9E9E9E]">
                          {node.type === 'folder' ? 'Ordner' : formatBytesClient(node.size)}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center justify-center gap-1 py-1.5 bg-[#E8E8E8] dark:bg-[#323232] border-t border-[#D4D4D4] dark:border-[#424242]">
                      {isWordCraftDoc && (
                        <a
                          href={`/wordcraft/${encodeURIComponent(node._id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded text-[#1473e6] dark:text-[#60A5FA] hover:bg-[#D4D4D4]"
                          title="In WordCraft oeffnen"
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
                          title="In GridCraft oeffnen"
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
                          title="In DeckCraft oeffnen"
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
                          title="Loeschen"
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

      {/* Neues Dokument Modal (Craft Office Suite + .txt/.md) */}
      {newDocOpen && (
        <NewOfficeDocModal
          parentId={effectiveParentId}
          canUseOffice={canUseOffice}
          onCreated={async (node, openTarget, targetUrl, openedInTab) => {
            await Promise.all([loadContent(), onQuotaRefresh()]);
            if (openTarget === 'inline') {
              setPreviewNode(node);
              showToast('ok', `Textdatei „${node.name}“ erstellt und im Editor geoeffnet.`);
            } else if (openTarget === 'wordcraft') {
              showToast(
                'ok',
                openedInTab ? `„${node.name}“ erstellt und in WordCraft geoeffnet.` : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In WordCraft oeffnen'
              );
            } else if (openTarget === 'gridcraft') {
              showToast(
                'ok',
                openedInTab ? `„${node.name}“ erstellt und in GridCraft geoeffnet.` : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In GridCraft oeffnen'
              );
            } else if (openTarget === 'deckcraft') {
              showToast(
                'ok',
                openedInTab ? `„${node.name}“ erstellt und in DeckCraft geoeffnet.` : `„${node.name}“ erstellt.`,
                openedInTab || !targetUrl ? undefined : targetUrl,
                openedInTab || !targetUrl ? undefined : 'In DeckCraft oeffnen'
              );
            } else {
              showToast('ok', `„${node.name}“ erfolgreich erstellt.`);
            }
          }}
          onClose={() => setNewDocOpen(false)}
        />
      )}

      {/* Umbenennen Modal */}
      {renamingNode && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] p-5 shadow-2xl space-y-4"
          >
            <h3 className="font-bold text-sm text-[#1E1E1E] dark:text-[#F0F0F0]">Umbenennen</h3>
            <input
              type="text"
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingNode(null)}
                className="rounded-lg border border-[#B0B0B0] bg-[#E2E2E2] dark:bg-[#3B3B3B] px-4 py-1.5 text-xs font-medium"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold px-4 py-1.5 text-xs"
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
            showToast('ok', `„${res.node.name}“ sicher im Admin-Tresor (${res.folderPath}) abgelegt.`);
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
  if (node.type === 'folder') return <Folder className={`${cls} text-[#1473e6] fill-[#1473e6]/20`} />;
  if (node.mimeType.startsWith('video/')) return <Film className={`${cls} text-purple-700 dark:text-purple-400`} />;
  if (node.mimeType.startsWith('audio/')) return <Music className={`${cls} text-pink-700 dark:text-pink-400`} />;
  if (/zip|tar|gz|rar|7z/i.test(node.mimeType) || /\.(zip|rar|7z|tar|gz)$/i.test(node.name))
    return <Archive className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (/presentation|powerpoint|odp/i.test(node.mimeType) || /\.(odp|pptx|ppt)$/i.test(node.name))
    return <Presentation className={`${cls} text-amber-700 dark:text-amber-400`} />;
  if (/sheet|excel|csv|ods/i.test(node.mimeType) || /\.(xlsx|xls|ods|csv)$/i.test(node.name))
    return <FileSpreadsheet className={`${cls} text-emerald-700 dark:text-emerald-400`} />;
  if (/json|javascript|xml|markdown/i.test(node.mimeType) || /\.(md|ts|tsx|js|py|java|json|sh|bat)$/i.test(node.name))
    return <FileCode className={`${cls} text-indigo-700 dark:text-indigo-400`} />;
  return <FileText className={`${cls} text-[#444444] dark:text-[#CCCCCC]`} />;
}
