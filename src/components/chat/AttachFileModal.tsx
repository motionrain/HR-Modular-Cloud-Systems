'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, Search, FileText, Paperclip, Share2, Upload, Globe } from 'lucide-react';
import { formatBytesClient } from '@/lib/format';

export interface AttachableFile {
  _id: string;
  name: string;
  size: number;
  mimeType: string;
  updatedAt: string;
  isOwn: boolean;
  isGlobal?: boolean;
}

interface AttachFileModalProps {
  onSelect: (file: AttachableFile, autoShare: boolean) => void;
  onClose: () => void;
}

export function AttachFileModal({ onSelect, onClose }: AttachFileModalProps) {
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState<AttachableFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [autoShare, setAutoShare] = useState(true);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/chat/files?q=${encodeURIComponent(query)}`, {
          cache: 'no-store',
        });
        if (res.ok && active) {
          const json = await res.json();
          setFiles(json.files || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handleDirectUpload = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append('files', file);
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok || !json.nodes?.[0]) {
        setUploadError(json.error || 'Upload fehlgeschlagen');
        return;
      }
      const n = json.nodes[0];
      onSelect(
        {
          _id: n._id,
          name: n.name,
          size: n.size,
          mimeType: n.mimeType,
          updatedAt: n.updatedAt,
          isOwn: true,
        },
        autoShare
      );
    } catch {
      setUploadError('Netzwerkfehler beim Hochladen.');
    } finally {
      setUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#BDBDBD] dark:border-[#464646]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center">
              <Paperclip className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] text-sm">
                Datei oder Bild im Chat senden
              </h3>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                Aus deiner Cloud/Globalem Ordner waehlen oder direkt vom PC hochladen
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D] text-[#5A5A5A] dark:text-[#A3A3A3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Direkt-Upload vom PC */}
          <div className="flex items-center gap-2">
            <input
              ref={uploadInputRef}
              type="file"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && void handleDirectUpload(e.target.files[0])}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => uploadInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white text-xs font-semibold py-2.5 px-4 shadow-sm transition"
            >
              <Upload className="h-4 w-4" />
              {uploading ? 'Laedt hoch...' : 'Bild oder Dokument direkt vom PC hochladen & anhaengen'}
            </button>
          </div>

          {uploadError && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 text-xs p-2.5">
              {uploadError}
            </div>
          )}

          <div className="relative">
            <Search className="h-4 w-4 text-[#666666] dark:text-[#969696] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Vorhandene Cloud-Datei suchen..."
              className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3 py-2 text-sm outline-none focus:border-brand-600"
            />
          </div>

          <label className="flex items-center gap-2 rounded-xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200/70 dark:border-brand-800/60 px-3 py-2 text-xs text-[#2E2E2E] dark:text-[#E0E0E0] cursor-pointer">
            <input
              type="checkbox"
              checked={autoShare}
              onChange={(e) => setAutoShare(e.target.checked)}
              className="h-4 w-4 rounded accent-brand-600"
            />
            <Share2 className="h-3.5 w-3.5 text-brand-600 shrink-0" />
            <span>Eigene Datei automatisch fuer Chat-Empfaenger zum Ansehen/Download freigeben</span>
          </label>

          <div className="max-h-64 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#424242] border border-[#BDBDBD] dark:border-[#464646] rounded-xl">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">Lade Dateien...</div>
            ) : files.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                Keine passenden Dateien gefunden.
              </div>
            ) : (
              files.map((f) => (
                <button
                  key={f._id}
                  onClick={() => onSelect(f, autoShare)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {f.isGlobal ? (
                      <Globe className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : (
                      <FileText className="h-4 w-4 text-brand-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate text-[#242424] dark:text-[#ECECEC]">
                        {f.name}
                      </div>
                      <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                        {formatBytesClient(f.size)} •{' '}
                        {f.isGlobal ? 'Globaler Ordner' : f.isOwn ? 'Eigene Datei' : 'Mit mir geteilt'}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-brand-600 shrink-0">Waehlen</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
