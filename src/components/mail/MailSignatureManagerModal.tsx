'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2, Code2, Eye, Image as ImageIcon, PenTool, Plus, Sparkles,
  Star, Trash2, X, Bold, Italic, Underline, Link as LinkIcon,
} from 'lucide-react';
import { MailSignatureRecord, PublicMailAccount, PublicUser } from '@/types';

interface Props {
  user: PublicUser;
  accounts: PublicMailAccount[];
  signatures: MailSignatureRecord[];
  onReload: () => Promise<void>;
  onClose: () => void;
}

function buildDarkStudioTemplate(user: PublicUser, primaryEmail: string): string {
  const name = user.profile.displayName || user.username;
  const email = primaryEmail || user.profile.email || `${user.username}@hr-cloud.local`;
  const phone = user.profile.phone || '0176 000 000 00';
  const loc = user.profile.location || 'Rheinfelden (Baden)';
  const avatar = user.profile.avatarUrl
    ? user.profile.avatarUrl
    : 'https://raw.githubusercontent.com/motionrain/assets/main/avatar-hans-richter-round.jpg';

  return `<div style="max-width:500px;width:100%;background:#161B22;border:1px solid #2B3442;border-radius:14px;overflow:hidden;font-family:'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif"><div style="height:4px;line-height:4px;font-size:0;background:#1473E6;background-image:linear-gradient(90deg,#1473E6,#38BDF8 55%,#6366F1)">&nbsp;</div><table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%"><tr><td valign="middle" style="padding:18px 16px 18px 20px;width:112px;text-align:center;border-right:1px solid #252E3B"><img src="${avatar}" alt="${name}" width="96" height="96" style="display:block;margin:0 auto;width:96px;height:96px;border:0;border-radius:50%;object-fit:cover"></td><td valign="top" style="padding:16px 20px 16px 18px"><div style="font-size:19px;font-weight:800;color:#F8FAFC;line-height:1.2">${name}</div><div style="font-size:12px;margin:3px 0 10px"><span style="font-weight:700;color:#38BDF8">-HR- Freelance Developer</span><span style="color:#475569">&nbsp;&bull;&nbsp;</span><span style="font-weight:600;color:#CBD5E1">3D</span><span style="color:#475569">&nbsp;&bull;&nbsp;</span><span style="font-weight:600;color:#CBD5E1">Software</span></div><div style="border-top:1px solid #252E3B;padding:9px 0 11px;font-size:12.5px;line-height:1.7;color:#94A3B8"><div><span style="color:#38BDF8">&#9742;&nbsp;&nbsp;</span><a href="tel:${phone.replace(/\s+/g, '')}" style="color:#E2E8F0;text-decoration:none;font-weight:600">${phone}</a></div><div><span style="color:#38BDF8">&#9993;&nbsp;&nbsp;</span><a href="mailto:${email}" style="color:#93C5FD;text-decoration:none">${email}</a></div><div><span style="color:#38BDF8">&#9673;&nbsp;&nbsp;</span>${loc}</div></div><table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr><td style="padding-right:8px"><a href="https://github.com/motionrain" target="_blank" style="display:inline-block;padding:6px 12px;border-radius:7px;background:#242C37;border:1px solid #3B4758;color:#FFF;font-size:11.5px;font-weight:700;text-decoration:none;white-space:nowrap"><span style="color:#38BDF8;font-family:monospace">&lt;/&gt;&nbsp;</span>GitHub</a></td><td><a href="https://www.linkedin.com/in/h-richter/" target="_blank" style="display:inline-block;padding:6px 12px;border-radius:7px;background:#1473E6;border:1px solid #2680EB;color:#FFF;font-size:11.5px;font-weight:700;text-decoration:none;white-space:nowrap"><span style="font-weight:800">in&nbsp;</span>LinkedIn</a></td></tr></table></td></tr></table></div>`;
}

export function MailSignatureManagerModal({
  user,
  accounts,
  signatures,
  onReload,
  onClose,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | 'new'>(() =>
    signatures.length > 0 ? signatures[0]._id : 'new'
  );
  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState('all');
  const [isDefault, setIsDefault] = useState(true);
  const [html, setHtml] = useState('');
  const [editorTab, setEditorTab] = useState<'html' | 'visual' | 'preview'>('html');
  const [previewDarkBg, setPreviewDarkBg] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const visualRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectedId === 'new') {
      setName('Meine Signatur');
      setAccountId('all');
      setIsDefault(signatures.length === 0);
      setHtml('');
      return;
    }
    const found = signatures.find((s) => s._id === selectedId);
    if (found) {
      setName(found.name);
      setAccountId(found.accountId || 'all');
      setIsDefault(found.isDefault);
      setHtml(found.html || '');
    }
  }, [selectedId, signatures]);

  useEffect(() => {
    if (editorTab === 'visual' && visualRef.current && visualRef.current.innerHTML !== html) {
      visualRef.current.innerHTML = html;
    }
  }, [editorTab, selectedId, html]);

  const execVisualCmd = (cmd: string, value?: string) => {
    if (!visualRef.current) return;
    visualRef.current.focus();
    document.execCommand(cmd, false, value);
    setHtml(visualRef.current.innerHTML);
  };

  const handleInsertLocalImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      setMsg({ ok: false, text: 'Bild sollte kleiner als 2 MB sein.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const imgTag = `<img src="${dataUrl}" alt="${file.name}" style="max-width:120px;height:auto;border-radius:50%;display:block;" />`;
      if (editorTab === 'visual' && visualRef.current) {
        execVisualCmd('insertHTML', imgTag);
      } else {
        setHtml((prev) => (prev ? `${prev}\n${imgTag}` : imgTag));
      }
      setMsg({
        ok: true,
        text: 'Bild eingebettet! Beim SMTP-Versand wird es automatisch als echtes Inline-CID-Bild mitgeschickt.',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setMsg({ ok: false, text: 'Bitte einen Namen fuer die Signatur eingeben.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const currentHtml = editorTab === 'visual' && visualRef.current ? visualRef.current.innerHTML : html;
      const isNew = selectedId === 'new';
      const url = isNew ? '/api/mail/signatures' : `/api/mail/signatures/${encodeURIComponent(selectedId)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          html: currentHtml,
          accountId,
          isDefault,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: json.error || 'Speichern fehlgeschlagen.' });
        return;
      }
      await onReload();
      if (json.signature?._id) setSelectedId(json.signature._id);
      setMsg({ ok: true, text: `Signatur „${name.trim()}“ gespeichert.` });
    } catch {
      setMsg({ ok: false, text: 'Netzwerkfehler beim Speichern.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Diese Signatur wirklich loeschen?')) return;
    const res = await fetch(`/api/mail/signatures/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await onReload();
      setSelectedId('new');
      setMsg({ ok: true, text: 'Signatur geloescht.' });
    }
  };

  const htmlKb = (new Blob([html]).size / 1024).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-5xl h-[86vh] rounded-2xl bg-[#EDEDED] dark:bg-[#2C2C2C] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
        {/* Kopfzeile */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#232323] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div>
            <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
              <PenTool className="h-4 w-4 text-[#1473e6]" /> E-Mail-Signaturen verwalten (HTML &amp; Rich-Text)
            </h3>
            <p className="text-[11px] text-[#666666] dark:text-[#9E9E9E]">
              Kein 64-KB-Limit • Eingebettete Bilder werden beim SMTP-Versand automatisch als echte CID-Inline-Bilder gesendet!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#CCCCCC] dark:hover:bg-[#3A3A3A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Linke Spalte: Liste aller Signaturen */}
          <aside className="md:col-span-3 border-b md:border-b-0 md:border-r border-[#C2C2C2] dark:border-[#444444] bg-[#E4E4E4] dark:bg-[#262626] p-3 flex flex-col gap-2 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setSelectedId('new');
                setMsg(null);
              }}
              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                selectedId === 'new'
                  ? 'bg-[#1473e6] text-white shadow-sm'
                  : 'bg-[#2E3238] hover:bg-[#1F2328] text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" /> Neue Signatur
            </button>

            <div className="space-y-1.5 mt-1">
              {signatures.length === 0 ? (
                <div className="text-[11px] text-[#666666] dark:text-[#969696] text-center py-4 px-2">
                  Noch keine Signatur angelegt. Nutze rechts „Dark-Studio Vorlage“ oder fuege deinen eigenen HTML-Code ein!
                </div>
              ) : (
                signatures.map((sig) => {
                  const active = selectedId === sig._id;
                  const accLabel =
                    sig.accountId === 'all'
                      ? 'Alle Konten'
                      : sig.accountId === 'local'
                      ? 'Lokal'
                      : accounts.find((a) => a._id === sig.accountId)?.label || 'Konto';
                  return (
                    <div
                      key={sig._id}
                      onClick={() => {
                        setSelectedId(sig._id);
                        setMsg(null);
                      }}
                      className={`group rounded-lg p-2.5 cursor-pointer border transition flex items-start justify-between gap-2 ${
                        active
                          ? 'bg-[#1473e6]/15 border-[#1473e6]'
                          : 'bg-[#EDEDED] dark:bg-[#303030] border-[#C6C6C6] dark:border-[#424242] hover:border-[#1473e6]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1">
                          {sig.isDefault && <Star className="h-3 w-3 text-amber-400 fill-amber-400 shrink-0" />}
                          <span className="truncate">{sig.name}</span>
                        </div>
                        <div className="text-[10px] text-[#666666] dark:text-[#9A9A9A] mt-0.5 truncate">
                          {accLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(sig._id);
                        }}
                        className="p-1 rounded text-rose-500 opacity-70 hover:opacity-100 hover:bg-rose-500/15 shrink-0"
                        title="Signatur loeschen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Rechte Spalte: Editor + Live-Vorschau */}
          <form onSubmit={handleSave} className="md:col-span-9 flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
            {msg && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2 border ${
                  msg.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{msg.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-5">
                <label className="block font-semibold mb-1">Signatur-Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="z. B. Hans Richter Dark Studio"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#222222] px-3 py-1.5"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-semibold mb-1">Konto-Zuordnung</label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#222222] px-2.5 py-1.5"
                >
                  <option value="all">Alle Konten</option>
                  <option value="local">Nur Lokales Postfach</option>
                  {accounts.map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.label} ({acc.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3 flex items-end pb-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="rounded"
                  />
                  <span>Standard-Signatur</span>
                </label>
              </div>
            </div>

            {/* Editor-Modus + Schnellaktionen */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#CCCCCC] dark:border-[#424242] py-2">
              <div className="inline-flex rounded-lg bg-[#DCDCDC] dark:bg-[#222222] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEditorTab('html')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md transition ${
                    editorTab === 'html' ? 'bg-[#1473e6] text-white' : ''
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" /> HTML-Code
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('visual')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md transition ${
                    editorTab === 'visual' ? 'bg-[#1473e6] text-white' : ''
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" /> Visuell (Rich-Text)
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('preview')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md transition ${
                    editorTab === 'preview' ? 'bg-[#1473e6] text-white' : ''
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" /> Live-Vorschau
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleInsertLocalImage(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#4E4E4E] bg-[#E2E2E2] dark:bg-[#343434] hover:border-[#1473e6] px-2.5 py-1 font-semibold"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[#1473e6]" /> Bild einbetten
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const defEmail = accounts[0]?.email || user.profile.email || '';
                    setHtml(buildDarkStudioTemplate(user, defEmail));
                    if (!name.trim() || name === 'Meine Signatur') setName('HR Dark Studio');
                    setEditorTab('preview');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white px-2.5 py-1 font-semibold"
                  title="Fuegt deine Dark-Studio-Visitenkarte als editierbare Vorlage ein"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" /> Dark-Studio Vorlage
                </button>
                <span className="text-[11px] text-[#666666] dark:text-[#969696] tabular-nums ml-1">
                  {htmlKb} KB
                </span>
              </div>
            </div>

            {/* Editor-Bereich */}
            <div className="flex-1 min-h-[240px] flex flex-col gap-2">
              {editorTab === 'html' && (
                <textarea
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  placeholder="Fuege hier deinen HTML-Signatur-Code ein (z. B. HR-Signatur_Dark_Final.txt) oder nutze oben „Dark-Studio Vorlage“..."
                  className="flex-1 w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#1473e6] resize-none"
                />
              )}

              {editorTab === 'visual' && (
                <div className="flex-1 flex flex-col rounded-xl border border-[#A8A8A8] dark:border-[#525252] overflow-hidden bg-white dark:bg-[#1E1E1E]">
                  <div className="flex items-center gap-1 px-2.5 py-1.5 bg-[#E6E6E6] dark:bg-[#262626] border-b border-[#CCCCCC] dark:border-[#404040]">
                    <button type="button" onClick={() => execVisualCmd('bold')} className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10" title="Fett">
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => execVisualCmd('italic')} className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10" title="Kursiv">
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => execVisualCmd('underline')} className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10" title="Unterstrichen">
                      <Underline className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const url = window.prompt('Link-Adresse (https://...):', 'https://');
                        if (url) execVisualCmd('createLink', url);
                      }}
                      className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                      title="Link einfuegen"
                    >
                      <LinkIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div
                    ref={visualRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={(e) => setHtml(e.currentTarget.innerHTML)}
                    className="flex-1 p-4 overflow-y-auto outline-none text-sm"
                  />
                </div>
              )}

              {editorTab === 'preview' && (
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#555555] dark:text-[#BDBDBD]">
                      So sehen Empfaenger deine Signatur am Ende einer E-Mail:
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewDarkBg((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border border-[#B0B0B0] dark:border-[#4A4A4A] font-semibold"
                    >
                      Hintergrund: {previewDarkBg ? 'Dunkel' : 'Hell'}
                    </button>
                  </div>
                  <div
                    className={`flex-1 rounded-xl border border-[#B8B8B8] dark:border-[#444444] p-5 overflow-auto ${
                      previewDarkBg ? 'bg-[#0F141A] text-[#E5E7EB]' : 'bg-white text-[#1E293B]'
                    }`}
                  >
                    <div className="text-xs opacity-70 mb-4">
                      Viele Gruesse,<br />Hans
                    </div>
                    {html.trim() ? (
                      <iframe
                        title="Signatur-Vorschau"
                        sandbox=""
                        srcDoc={`<!doctype html><html><head><meta charset="utf-8" /><style>body{margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px;line-height:1.45;color:${previewDarkBg ? '#E5E7EB' : '#1E293B'};background:transparent;}img{max-width:100%;height:auto;}</style></head><body>${html}</body></html>`}
                        className="w-full min-h-[160px] border-0 bg-transparent"
                      />
                    ) : (
                      <div className="text-xs italic opacity-50">(Noch kein Signatur-Inhalt eingetragen)</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Fusszeile */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#505050] px-4 py-1.5 text-xs font-semibold"
              >
                Schliessen
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-5 py-1.5 text-xs font-bold shadow-sm"
              >
                {saving ? 'Speichert...' : 'Signatur speichern'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
