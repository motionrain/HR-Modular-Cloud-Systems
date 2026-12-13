'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Share2,
  Users,
  Link as LinkIcon,
  Copy,
  Check,
  Trash2,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { CloudNode, PublicUser, SharePermission, ShareRecord } from '@/types';

interface ShareModalProps {
  node: CloudNode;
  currentUser: PublicUser;
  onClose: () => void;
}

interface DirectoryUser {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export function ShareModal({ node, currentUser, onClose }: ShareModalProps) {
  const [tab, setTab] = useState<'internal' | 'public'>('internal');
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Internes Teilen State
  const [targetUserId, setTargetUserId] = useState('');
  const [internalPerm, setInternalPerm] = useState<SharePermission>('download');

  // Oeffentlicher Link State
  const [publicPerm, setPublicPerm] = useState<'view' | 'download'>('download');
  const [publicPassword, setPublicPassword] = useState('');
  const [publicExpiry, setPublicExpiry] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canInternal = currentUser.role === 'admin' || currentUser.permissions.canShareInternal;
  const canPublic = currentUser.role === 'admin' || currentUser.permissions.canSharePublic;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, uRes] = await Promise.all([
        fetch(`/api/shares?nodeId=${encodeURIComponent(node._id)}`, { cache: 'no-store' }),
        fetch('/api/shares/users', { cache: 'no-store' }),
      ]);
      if (sRes.ok) {
        const sJson = await sRes.json();
        setShares(sJson.shares || []);
      }
      if (uRes.ok) {
        const uJson = await uRes.json();
        setUsers(uJson.users || []);
      }
    } catch {
      setError('Freigaben konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [node._id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateInternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;
    setError(null);
    const res = await fetch('/api/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId: node._id,
        type: 'internal',
        targetUserId,
        permission: internalPerm,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Freigabe fehlgeschlagen');
      return;
    }
    setTargetUserId('');
    await loadData();
  };

  const handleCreatePublic = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId: node._id,
        type: 'public',
        permission: publicPerm,
        password: publicPassword || undefined,
        expiresAt: publicExpiry ? new Date(publicExpiry).toISOString() : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Link konnte nicht erstellt werden');
      return;
    }
    setPublicPassword('');
    setPublicExpiry('');
    await loadData();
  };

  const handleDeleteShare = async (shareId: string) => {
    await fetch(`/api/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' });
    await loadData();
  };

  const copyPublicUrl = (share: ShareRecord) => {
    if (!share.token) return;
    const url = `${window.location.origin}/share/${share.token}`;
    void navigator.clipboard.writeText(url);
    setCopiedId(share._id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const internalShares = shares.filter((s) => s.type === 'internal');
  const publicShares = shares.filter((s) => s.type === 'public');

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#BDBDBD] dark:border-[#464646]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center shrink-0">
              <Share2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
                Teilen: {node.name}
              </h3>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                {node.type === 'folder'
                  ? 'Ordner-Freigabe (gilt fuer alle enthaltenen Dateien)'
                  : 'Datei-Freigabe'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D] text-[#5A5A5A] dark:text-[#A3A3A3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#BDBDBD] dark:border-[#464646] px-5 pt-2 gap-2">
          <button
            onClick={() => setTab('internal')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition ${
              tab === 'internal'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3] hover:text-slate-700'
            }`}
          >
            <Users className="h-4 w-4" />
            Cloud-Benutzer ({internalShares.length})
          </button>
          <button
            onClick={() => setTab('public')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition ${
              tab === 'public'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-[#5A5A5A] dark:text-[#A3A3A3] hover:text-slate-700'
            }`}
          >
            <LinkIcon className="h-4 w-4" />
            Oeffentliche Links ({publicShares.length})
          </button>
        </div>

        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs p-3">
              {error}
            </div>
          )}

          {tab === 'internal' ? (
            <>
              {canInternal ? (
                <form onSubmit={handleCreateInternal} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      required
                      value={targetUserId}
                      onChange={(e) => setTargetUserId(e.target.value)}
                      className="sm:col-span-2 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-brand-600"
                    >
                      <option value="">Benutzer auswaehlen...</option>
                      {users.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.displayName} (@{u.username})
                        </option>
                      ))}
                    </select>
                    <select
                      value={internalPerm}
                      onChange={(e) => setInternalPerm(e.target.value as SharePermission)}
                      className="rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-brand-600"
                    >
                      <option value="view">Nur ansehen</option>
                      <option value="download">Herunterladen</option>
                      <option value="edit">Bearbeiten</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={!targetUserId}
                    className="w-full rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold py-2 transition"
                  >
                    Fuer Benutzer freigeben
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                  Dein Konto hat keine Berechtigung fuer interne Freigaben.
                </p>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                  Aktive Benutzer-Freigaben
                </h4>
                {loading ? (
                  <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">Lade...</p>
                ) : internalShares.length === 0 ? (
                  <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">Noch mit niemandem geteilt.</p>
                ) : (
                  internalShares.map((s) => (
                    <div
                      key={s._id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{s.targetUsername}</div>
                        <div className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                          Recht: {s.permission === 'edit' ? 'Bearbeiten' : s.permission === 'download' ? 'Herunterladen' : 'Nur ansehen'}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteShare(s._id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Freigabe entziehen"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <>
              {canPublic ? (
                <form onSubmit={handleCreatePublic} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
                        Berechtigung
                      </label>
                      <select
                        value={publicPerm}
                        onChange={(e) => setPublicPerm(e.target.value as 'view' | 'download')}
                        className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm"
                      >
                        <option value="download">Ansicht &amp; Download</option>
                        <option value="view">Nur Ansicht</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
                        Ablaufdatum (optional)
                      </label>
                      <input
                        type="date"
                        value={publicExpiry}
                        onChange={(e) => setPublicExpiry(e.target.value)}
                        className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
                      Passwortschutz (optional)
                    </label>
                    <input
                      type="password"
                      value={publicPassword}
                      onChange={(e) => setPublicPassword(e.target.value)}
                      placeholder="Leer lassen fuer offenen Link"
                      className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold py-2 transition"
                  >
                    Neuen Freigabelink erzeugen
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                  Dein Konto hat keine Berechtigung fuer oeffentliche Links.
                </p>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                  Aktive Freigabelinks
                </h4>
                {publicShares.length === 0 ? (
                  <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">Noch keine oeffentlichen Links vorhanden.</p>
                ) : (
                  publicShares.map((s) => (
                    <div
                      key={s._id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-brand-600 dark:text-brand-400 truncate">
                          /share/{s.token}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
                          <span>{s.permission === 'download' ? 'Download' : 'Nur Ansicht'}</span>
                          {s.hasPassword && (
                            <span className="inline-flex items-center gap-0.5 text-amber-600">
                              <Lock className="h-3 w-3" /> Passwort
                            </span>
                          )}
                          {s.expiresAt && (
                            <span>Bis {new Date(s.expiresAt).toLocaleDateString('de-DE')}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => copyPublicUrl(s)}
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-[#4A4A4A] dark:text-[#CCCCCC]"
                          title="Link kopieren"
                        >
                          {copiedId === s._id ? (
                            <Check className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                        <a
                          href={`/share/${s.token}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-[#4A4A4A] dark:text-[#CCCCCC]"
                          title="Im neuen Tab oeffnen"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          onClick={() => handleDeleteShare(s._id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Link loeschen"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
