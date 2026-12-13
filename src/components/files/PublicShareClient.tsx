'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { HRBrandLogo } from '@/components/icons/HRIcons';
import {
  Download,
  FileText,
  FolderArchive,
  Lock,
  AlertTriangle,
  Clock,
  Eye,
} from 'lucide-react';
import { formatBytesClient } from '@/lib/format';

interface PublicShareData {
  locked: boolean;
  share: {
    nodeId?: string;
    nodeName: string;
    nodeType: 'file' | 'folder';
    size?: number;
    mimeType?: string;
    version?: number;
    updatedAt?: string;
    ownerUsername: string;
    expiresAt?: string | null;
    permission: 'view' | 'download';
  };
  children?: Array<{
    _id: string;
    name: string;
    size: number;
    mimeType: string;
    updatedAt: string;
  }>;
}

export function PublicShareClient({ token }: { token: string }) {
  const [data, setData] = useState<PublicShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const loadShare = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public-share/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Freigabe konnte nicht geladen werden.');
        return;
      }
      setData(json);
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadShare();
  }, [loadShare]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    const res = await fetch(`/api/public-share/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok) {
      setUnlockError(json.error || 'Falsches Passwort');
      return;
    }
    await loadShare();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#D6D6D6] dark:bg-[#262626] p-4">
        <div className="text-sm text-[#5A5A5A] dark:text-[#A3A3A3]">Freigabe wird geladen...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#D6D6D6] dark:bg-[#262626] p-4">
        <div className="max-w-md w-full rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-8 text-center shadow-lg">
          <AlertTriangle className="h-12 w-12 text-rose-500 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2] mb-2">
            Freigabe nicht verfuegbar
          </h1>
          <p className="text-sm text-[#5A5A5A] dark:text-[#A3A3A3]">{error}</p>
        </div>
      </div>
    );
  }

  const downloadBase = `/api/public-share/${encodeURIComponent(token)}/download`;
  const isImage = data.share.mimeType?.startsWith('image/');
  const isPdf = data.share.mimeType === 'application/pdf';

  return (
    <div className="min-h-screen bg-[#D6D6D6] dark:bg-[#262626] flex flex-col">
      <header className="h-14 bg-[#2E3238] text-[#F2F2F2] border-b border-[#454A52] px-6 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5 font-bold">
          <HRBrandLogo className="h-7 w-7" />
          <span>HR Modular Cloud • Geteilter Inhalt</span>
        </div>
        <span className="text-xs bg-white/15 px-3 py-1 rounded-full">
          Geteilt von @{data.share.ownerUsername}
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {data.locked ? (
          <div className="max-w-md w-full rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-8 shadow-lg">
            <div className="h-12 w-12 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center mx-auto mb-4">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-center text-[#1E1E1E] dark:text-[#F2F2F2]">
              Passwortgeschuetzte Freigabe
            </h1>
            <p className="text-sm text-center text-[#5A5A5A] dark:text-[#A3A3A3] mt-1 mb-6">
              {data.share.nodeName}
            </p>
            {unlockError && (
              <div className="mb-4 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                {unlockError}
              </div>
            )}
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Passwort eingeben..."
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-4 py-2.5 text-sm outline-none focus:border-brand-600"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold py-2.5 text-sm transition"
              >
                Freigabe entsperren
              </button>
            </form>
          </div>
        ) : (
          <div className="max-w-3xl w-full rounded-3xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-lg overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-[#D0D0D0] dark:border-[#444444] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-14 w-14 rounded-2xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center shrink-0">
                  {data.share.nodeType === 'folder' ? (
                    <FolderArchive className="h-7 w-7" />
                  ) : (
                    <FileText className="h-7 w-7" />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl font-bold text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
                    {data.share.nodeName}
                  </h1>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1">
                    {data.share.nodeType === 'file' && (
                      <span>{formatBytesClient(data.share.size || 0)}</span>
                    )}
                    {data.share.version && <span>Version v{data.share.version}</span>}
                    {data.share.expiresAt && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Gueltig bis {new Date(data.share.expiresAt).toLocaleDateString('de-DE')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {data.share.permission === 'download' ? (
                <a
                  href={downloadBase}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold px-5 py-2.5 text-sm shadow transition shrink-0"
                >
                  <Download className="h-4 w-4" />
                  {data.share.nodeType === 'folder' ? 'Ordner als ZIP laden' : 'Herunterladen'}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-[#DFDFDF] dark:bg-[#383838] text-[#4A4A4A] dark:text-[#CCCCCC]">
                  <Eye className="h-3.5 w-3.5" /> Nur Ansicht
                </span>
              )}
            </div>

            {/* Vorschau fuer Bild oder PDF */}
            {data.share.nodeType === 'file' && isImage && (
              <div className="p-6 bg-[#CCCCCC] dark:bg-[#1F1F1F] flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`${downloadBase}?inline=1`}
                  alt={data.share.nodeName}
                  className="max-h-[520px] rounded-xl shadow"
                />
              </div>
            )}

            {data.share.nodeType === 'file' && isPdf && (
              <div className="h-[560px] bg-[#CCCCCC] dark:bg-[#1F1F1F]">
                <iframe
                  src={`${downloadBase}?inline=1`}
                  className="w-full h-full border-0"
                  title={data.share.nodeName}
                />
              </div>
            )}

            {/* Dateiliste bei geteiltem Ordner */}
            {data.share.nodeType === 'folder' && (
              <div className="p-6">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#969696] mb-3">
                  Enthaltene Dateien ({data.children?.length || 0})
                </h2>
                {(!data.children || data.children.length === 0) ? (
                  <p className="text-sm text-[#5A5A5A] dark:text-[#A3A3A3]">Dieser Ordner enthaelt derzeit keine Dateien.</p>
                ) : (
                  <div className="divide-y divide-[#D4D4D4] dark:divide-[#424242] border border-[#BDBDBD] dark:border-[#464646] rounded-xl overflow-hidden">
                    {data.children.map((child) => (
                      <div
                        key={child._id}
                        className="flex items-center justify-between gap-3 px-4 py-3 bg-[#EDEDED] dark:bg-[#323232] hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="h-4 w-4 text-brand-600 shrink-0" />
                          <span className="text-sm font-medium truncate">{child.name}</span>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <span className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">{formatBytesClient(child.size)}</span>
                          {data.share.permission === 'download' && (
                            <a
                              href={`${downloadBase}?nodeId=${encodeURIComponent(child._id)}`}
                              className="p-1.5 rounded-lg text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/30"
                              title="Herunterladen"
                            >
                              <Download className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
