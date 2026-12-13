'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Code2, Eraser, FileText,
  Image as ImageIcon, Italic, Link as LinkIcon, List, ListOrdered, Maximize2,
  Minimize2, Minus, Paperclip, PenTool, Quote, Redo2, Save, Send,
  Strikethrough, Underline, Undo2, Upload, X, PanelBottom,
} from 'lucide-react';
import { MailSignatureRecord, PublicMailAccount } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { AttachableFile, AttachFileModal } from '@/components/chat/AttachFileModal';

export interface ComposeDirectoryEntry {
  _id: string;
  username: string;
  displayName: string;
  localAddress: string;
  externalEmail: string;
}

export interface ComposeAttachmentItem {
  key: string;
  nodeId?: string;
  blobId?: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface ComposeInitialData {
  draftId?: string | null;
  accountId: string;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  bodyHtml: string;
  attachments?: ComposeAttachmentItem[];
  skipAutoSignature?: boolean;
}

interface Props {
  initial: ComposeInitialData;
  localAddress: string;
  accounts: PublicMailAccount[];
  directory: ComposeDirectoryEntry[];
  signatures: MailSignatureRecord[];
  onOpenSignatures: () => void;
  onSent: (info: string) => void;
  onDraftSaved: () => void;
  onClose: () => void;
}

type WindowMode = 'normal' | 'maximized' | 'docked';

const TEXT_COLORS = [
  '#111827', '#374151', '#1473E6', '#0284C7', '#059669', '#D97706', '#DC2626', '#7C3AED', '#FFFFFF',
];

function stripHtmlClient(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  return (div.innerText || div.textContent || '').trim();
}

function findDefaultSignature(
  signatures: MailSignatureRecord[],
  accountId: string
): MailSignatureRecord | null {
  return (
    signatures.find((s) => s.accountId === accountId && s.isDefault) ||
    signatures.find((s) => s.accountId === accountId) ||
    signatures.find((s) => s.accountId === 'all' && s.isDefault) ||
    signatures.find((s) => s.isDefault) ||
    null
  );
}

function replaceOrInsertSignatureHtml(currentHtml: string, sigHtml: string): string {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = currentHtml || '';
  const existing = wrapper.querySelector('[data-hr-signature="1"]');

  if (!sigHtml.trim()) {
    if (existing) existing.remove();
    return wrapper.innerHTML;
  }

  const sigNode = document.createElement('div');
  sigNode.setAttribute('data-hr-signature', '1');
  sigNode.style.marginTop = '18px';
  sigNode.innerHTML = sigHtml;

  if (existing) {
    existing.replaceWith(sigNode);
  } else {
    const quoteEl = wrapper.querySelector('[data-hr-quote="1"]');
    if (quoteEl && quoteEl.parentNode) {
      quoteEl.parentNode.insertBefore(sigNode, quoteEl);
    } else {
      if (!wrapper.innerHTML.trim()) {
        wrapper.innerHTML = '<div><br></div><div><br></div>';
      }
      wrapper.appendChild(sigNode);
    }
  }
  return wrapper.innerHTML;
}

export function MailComposeModal({
  initial,
  localAddress,
  accounts,
  directory,
  signatures,
  onOpenSignatures,
  onSent,
  onDraftSaved,
  onClose,
}: Props) {
  const [windowMode, setWindowMode] = useState<WindowMode>('normal');
  const [accountId, setAccountId] = useState(initial.accountId);
  const [to, setTo] = useState(initial.to);
  const [cc, setCc] = useState(initial.cc || '');
  const [bcc, setBcc] = useState(initial.bcc || '');
  const [showCc, setShowCc] = useState(Boolean(initial.cc));
  const [showBcc, setShowBcc] = useState(Boolean(initial.bcc));
  const [subject, setSubject] = useState(initial.subject);
  const [draftId, setDraftId] = useState<string | null>(initial.draftId || null);

  const [bodyHtml, setBodyHtml] = useState<string>(() => {
    if (initial.skipAutoSignature) return initial.bodyHtml || '<div><br></div>';
    const defSig = findDefaultSignature(signatures, initial.accountId);
    if (!defSig) return initial.bodyHtml || '<div><br></div>';
    return replaceOrInsertSignatureHtml(initial.bodyHtml || '<div><br></div><div><br></div>', defSig.html);
  });
  const [activeSigId, setActiveSigId] = useState<string>(() => {
    if (initial.skipAutoSignature) return '';
    return findDefaultSignature(signatures, initial.accountId)?._id || '';
  });

  const [sourceMode, setSourceMode] = useState(false);
  const [showColorPalette, setShowColorPalette] = useState(false);
  const [attachments, setAttachments] = useState<ComposeAttachmentItem[]>(initial.attachments || []);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const pcFileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

  // Synchronisiere initiales HTML ins contentEditable-Feld
  useEffect(() => {
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== bodyHtml) {
      editorRef.current.innerHTML = bodyHtml;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceMode]);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = bodyHtml;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncFromEditor = (): string => {
    if (!sourceMode && editorRef.current) {
      const h = editorRef.current.innerHTML;
      setBodyHtml(h);
      return h;
    }
    return bodyHtml;
  };

  const applyHtmlToEditor = (nextHtml: string) => {
    setBodyHtml(nextHtml);
    if (!sourceMode && editorRef.current) {
      editorRef.current.innerHTML = nextHtml;
    }
  };

  const execCmd = (cmd: string, value?: string) => {
    if (sourceMode || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, value);
    setBodyHtml(editorRef.current.innerHTML);
  };

  const handleAccountChange = (nextAccId: string) => {
    setAccountId(nextAccId);
    const matched = findDefaultSignature(signatures, nextAccId);
    if (matched && matched._id !== activeSigId) {
      const cur = syncFromEditor();
      applyHtmlToEditor(replaceOrInsertSignatureHtml(cur, matched.html));
      setActiveSigId(matched._id);
    }
  };

  const handlePickSignature = (sigId: string) => {
    setActiveSigId(sigId);
    const cur = syncFromEditor();
    if (!sigId) {
      applyHtmlToEditor(replaceOrInsertSignatureHtml(cur, ''));
      return;
    }
    const found = signatures.find((s) => s._id === sigId);
    if (found) {
      applyHtmlToEditor(replaceOrInsertSignatureHtml(cur, found.html));
    }
  };

  const handleUploadPcFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setUploadingFile(true);
    setErrMsg(null);
    try {
      for (const f of arr) {
        if (f.size > 20 * 1024 * 1024) {
          setErrMsg(`Datei „${f.name}“ ist groesser als 20 MB.`);
          continue;
        }
        const res = await fetch(
          `/api/jmap/upload/compose?name=${encodeURIComponent(f.name)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': f.type || 'application/octet-stream' },
            body: f,
          }
        );
        const json = await res.json();
        if (!res.ok || !json.blobId) {
          setErrMsg(json.error || `Upload von „${f.name}“ fehlgeschlagen.`);
          continue;
        }
        setAttachments((prev) => [
          ...prev,
          {
            key: `blob_${json.blobId}`,
            blobId: json.blobId,
            name: f.name,
            size: f.size,
            mimeType: f.type || 'application/octet-stream',
          },
        ]);
      }
    } catch {
      setErrMsg('Netzwerkfehler beim Hochladen des Anhangs.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleInsertInlineImageFromPc = (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setErrMsg('Inline-Bild sollte kleiner als 3 MB sein.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const imgTag = `<img src="${dataUrl}" alt="${file.name}" style="max-width:100%;height:auto;border-radius:6px;" />`;
      if (sourceMode) {
        setBodyHtml((prev) => `${prev}\n${imgTag}`);
      } else {
        execCmd('insertHTML', imgTag);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (asDraft = false) => {
    const currentHtml = syncFromEditor();
    const toList = to.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    const ccList = cc.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    const bccList = bcc.split(/[,;]/).map((x) => x.trim()).filter(Boolean);

    if (!asDraft && toList.length === 0 && ccList.length === 0 && bccList.length === 0) {
      setErrMsg('Bitte mindestens einen Empfaenger angeben.');
      return;
    }

    setSending(true);
    setErrMsg(null);
    try {
      const res = await fetch('/api/mail/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          to: toList,
          cc: ccList,
          bcc: bccList,
          subject,
          bodyText: stripHtmlClient(currentHtml),
          bodyHtml: currentHtml,
          attachmentNodeIds: attachments.filter((a) => a.nodeId).map((a) => a.nodeId!),
          attachmentBlobIds: attachments.filter((a) => a.blobId).map((a) => a.blobId!),
          isDraft: asDraft,
          draftId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrMsg(json.error || 'Senden fehlgeschlagen.');
        return;
      }
      if (asDraft) {
        if (json.message?._id) setDraftId(json.message._id);
        onDraftSaved();
        return;
      }
      onSent(
        `E-Mail gesendet (${json.deliveredLocal || 0} intern, ${json.deliveredExternal || 0} extern per SMTP).`
      );
    } catch {
      setErrMsg('Serverfehler beim Senden.');
    } finally {
      setSending(false);
    }
  };

  const containerClasses =
    windowMode === 'maximized'
      ? 'fixed inset-2 sm:inset-4 z-50 rounded-2xl'
      : windowMode === 'docked'
      ? 'fixed bottom-3 right-3 z-50 w-[min(640px,96vw)] h-[min(560px,78vh)] rounded-2xl'
      : 'fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5';

  const cardClasses =
    windowMode === 'normal'
      ? 'w-full max-w-4xl h-[86vh] min-h-[460px] rounded-2xl bg-[#EDEDED] dark:bg-[#2C2C2C] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden resize'
      : 'w-full h-full rounded-2xl bg-[#EDEDED] dark:bg-[#2C2C2C] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden';

  return (
    <>
      <div className={containerClasses}>
        <div
          className={cardClasses}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void handleUploadPcFiles(e.dataTransfer.files);
            }
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSend(false);
            }
          }}
        >
          {/* Fenster-Titelleiste mit Flex-Ansichten (Angedockt / Normal / Vollbild) */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#2E3238] text-[#F2F2F2] border-b border-[#444A54] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Send className="h-4 w-4 text-[#60A5FA] shrink-0" />
              <span className="font-bold text-xs sm:text-sm truncate">
                {subject.trim() ? subject : 'Neue E-Mail schreiben'}
              </span>
              {draftId && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#CBD5E1]">
                  Entwurf
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setWindowMode(windowMode === 'docked' ? 'normal' : 'docked')}
                className={`p-1.5 rounded hover:bg-white/15 transition ${windowMode === 'docked' ? 'bg-[#1473e6]' : ''}`}
                title="Unten rechts andocken (nebenher Mails lesen)"
              >
                <PanelBottom className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWindowMode(windowMode === 'maximized' ? 'normal' : 'maximized')}
                className={`p-1.5 rounded hover:bg-white/15 transition ${windowMode === 'maximized' ? 'bg-[#1473e6]' : ''}`}
                title={windowMode === 'maximized' ? 'Normale Fenstergroesse' : 'Vollbild maximieren'}
              >
                {windowMode === 'maximized' ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded hover:bg-rose-500/80 transition"
                title="Schliessen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {errMsg && (
            <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between">
              <span>{errMsg}</span>
              <button type="button" onClick={() => setErrMsg(null)} className="p-0.5">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Adress- & Betreff-Felder */}
          <div className="px-4 py-2.5 space-y-2 border-b border-[#CCCCCC] dark:border-[#424242] bg-[#E6E6E6] dark:bg-[#262626] text-xs shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-5 flex items-center gap-2">
                <span className="font-semibold text-[#555555] dark:text-[#A8A8A8] w-11 shrink-0">Von:</span>
                <select
                  value={accountId}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#1E1E1E] px-2 py-1"
                >
                  <option value="local">Lokal ({localAddress})</option>
                  {accounts.map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.label} ({acc.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-7 flex items-center gap-1.5">
                <span className="font-semibold text-[#555555] dark:text-[#A8A8A8] w-11 shrink-0">An:</span>
                <input
                  type="text"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="name@domain.de, @benutzer oder @alle..."
                  className="flex-1 min-w-0 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#1E1E1E] px-2.5 py-1 outline-none focus:border-[#1473e6]"
                />
                <button
                  type="button"
                  onClick={() => setShowCc((v) => !v)}
                  className={`px-2 py-1 rounded border text-[11px] font-semibold ${
                    showCc ? 'bg-[#1473e6] text-white border-[#1473e6]' : 'border-[#B0B0B0] dark:border-[#4E4E4E]'
                  }`}
                >
                  CC
                </button>
                <button
                  type="button"
                  onClick={() => setShowBcc((v) => !v)}
                  className={`px-2 py-1 rounded border text-[11px] font-semibold ${
                    showBcc ? 'bg-[#1473e6] text-white border-[#1473e6]' : 'border-[#B0B0B0] dark:border-[#4E4E4E]'
                  }`}
                >
                  BCC
                </button>
              </div>
            </div>

            {/* Schnelle Team-Empfaenger-Auswahl */}
            <div className="flex flex-wrap items-center gap-1 pl-0 sm:pl-12">
              <button
                type="button"
                onClick={() => setTo((prev) => (prev ? `${prev}, @alle` : '@alle'))}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#D8D8D8] dark:bg-[#383838] hover:bg-[#1473e6] hover:text-white transition"
              >
                + @alle (Team)
              </button>
              {directory.slice(0, 6).map((d) => (
                <button
                  key={d._id}
                  type="button"
                  onClick={() =>
                    setTo((prev) => {
                      const addr = accountId === 'local' ? d.localAddress : d.externalEmail || d.localAddress;
                      return prev ? `${prev}, ${addr}` : addr;
                    })
                  }
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#DFDFDF] dark:bg-[#343434] hover:bg-[#1473e6] hover:text-white transition"
                >
                  + {d.displayName}
                </button>
              ))}
            </div>

            {(showCc || showBcc) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {showCc && (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#555555] dark:text-[#A8A8A8] w-11 shrink-0">CC:</span>
                    <input
                      type="text"
                      value={cc}
                      onChange={(e) => setCc(e.target.value)}
                      placeholder="Kopie an (mit Komma trennen)..."
                      className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#1E1E1E] px-2.5 py-1 outline-none focus:border-[#1473e6]"
                    />
                  </div>
                )}
                {showBcc && (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#555555] dark:text-[#A8A8A8] w-11 shrink-0">BCC:</span>
                    <input
                      type="text"
                      value={bcc}
                      onChange={(e) => setBcc(e.target.value)}
                      placeholder="Blindkopie an..."
                      className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#1E1E1E] px-2.5 py-1 outline-none focus:border-[#1473e6]"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#555555] dark:text-[#A8A8A8] w-11 shrink-0">Betreff:</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Betreff der E-Mail..."
                className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-[#1473e6]"
              />
            </div>
          </div>

          {/* PROFI RICH-TEXT FORMATIERUNGS-TOOLBAR */}
          <div className="px-3 py-1.5 bg-[#DFDFDF] dark:bg-[#222222] border-b border-[#C2C2C2] dark:border-[#424242] flex flex-wrap items-center gap-1 shrink-0 text-xs">
            <ToolBtn onClick={() => execCmd('undo')} title="Rueckgaengig" icon={Undo2} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('redo')} title="Wiederholen" icon={Redo2} disabled={sourceMode} />
            <span className="h-4 w-px bg-[#B4B4B4] dark:bg-[#484848] mx-0.5" />

            <select
              disabled={sourceMode}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) execCmd('fontName', e.target.value);
                e.target.value = '';
              }}
              className="rounded border border-[#B0B0B0] dark:border-[#4A4A4A] bg-white dark:bg-[#2C2C2C] px-1.5 py-1 text-[11px] disabled:opacity-40"
              title="Schriftart"
            >
              <option value="">Schriftart</option>
              <option value="Segoe UI, Arial, sans-serif">Sans-Serif</option>
              <option value="Arial, Helvetica, sans-serif">Arial</option>
              <option value="Georgia, serif">Georgia</option>
              <option value="'Times New Roman', serif">Times New Roman</option>
              <option value="'Courier New', monospace">Courier New</option>
            </select>

            <select
              disabled={sourceMode}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) execCmd('fontSize', e.target.value);
                e.target.value = '';
              }}
              className="rounded border border-[#B0B0B0] dark:border-[#4A4A4A] bg-white dark:bg-[#2C2C2C] px-1.5 py-1 text-[11px] disabled:opacity-40"
              title="Schriftgroesse"
            >
              <option value="">Groesse</option>
              <option value="2">Klein</option>
              <option value="3">Normal</option>
              <option value="4">Mittel</option>
              <option value="5">Gross</option>
              <option value="6">Ueberschrift</option>
            </select>

            <span className="h-4 w-px bg-[#B4B4B4] dark:bg-[#484848] mx-0.5" />
            <ToolBtn onClick={() => execCmd('bold')} title="Fett (Strg+B)" icon={Bold} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('italic')} title="Kursiv (Strg+I)" icon={Italic} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('underline')} title="Unterstrichen (Strg+U)" icon={Underline} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('strikeThrough')} title="Durchgestrichen" icon={Strikethrough} disabled={sourceMode} />

            {/* Textfarbe Dropdown */}
            <div className="relative">
              <button
                type="button"
                disabled={sourceMode}
                onClick={() => setShowColorPalette((v) => !v)}
                className="px-2 py-1 rounded hover:bg-black/10 dark:hover:bg-white/10 font-bold text-[11px] disabled:opacity-40"
                title="Textfarbe"
              >
                <span className="border-b-2 border-[#1473e6]">A</span>
              </button>
              {showColorPalette && !sourceMode && (
                <div className="absolute left-0 top-full mt-1 z-40 rounded-lg bg-[#EDEDED] dark:bg-[#2C2C2C] border border-[#A8A8A8] dark:border-[#525252] p-2 shadow-xl flex items-center gap-1.5">
                  {TEXT_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        execCmd('foreColor', col);
                        setShowColorPalette(false);
                      }}
                      style={{ backgroundColor: col }}
                      className="h-5 w-5 rounded-full border border-black/30 dark:border-white/30 hover:scale-110 transition"
                      title={col}
                    />
                  ))}
                </div>
              )}
            </div>

            <span className="h-4 w-px bg-[#B4B4B4] dark:bg-[#484848] mx-0.5" />
            <ToolBtn onClick={() => execCmd('justifyLeft')} title="Linksbündig" icon={AlignLeft} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('justifyCenter')} title="Zentriert" icon={AlignCenter} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('justifyRight')} title="Rechtsbündig" icon={AlignRight} disabled={sourceMode} />

            <span className="h-4 w-px bg-[#B4B4B4] dark:bg-[#484848] mx-0.5" />
            <ToolBtn onClick={() => execCmd('insertUnorderedList')} title="Aufzaehlung" icon={List} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('insertOrderedList')} title="Nummerierte Liste" icon={ListOrdered} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('formatBlock', 'blockquote')} title="Zitatblock" icon={Quote} disabled={sourceMode} />
            <ToolBtn onClick={() => execCmd('insertHorizontalRule')} title="Trennlinie" icon={Minus} disabled={sourceMode} />

            <span className="h-4 w-px bg-[#B4B4B4] dark:bg-[#484848] mx-0.5" />
            <ToolBtn
              onClick={() => {
                const url = window.prompt('Link-Adresse (https://...):', 'https://');
                if (url) execCmd('createLink', url);
              }}
              title="Link einfuegen"
              icon={LinkIcon}
              disabled={sourceMode}
            />
            <input
              ref={inlineImgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleInsertInlineImageFromPc(f);
                e.target.value = '';
              }}
            />
            <ToolBtn
              onClick={() => inlineImgInputRef.current?.click()}
              title="Bild direkt in den Text einbetten (wird als CID gesendet)"
              icon={ImageIcon}
              disabled={false}
            />
            <ToolBtn onClick={() => execCmd('removeFormat')} title="Formatierung entfernen" icon={Eraser} disabled={sourceMode} />

            {/* Rechts in der Toolbar: Signatur-Auswahl & HTML-Code-Umschalter */}
            <div className="ml-auto flex items-center gap-1.5">
              <div className="inline-flex items-center gap-1">
                <PenTool className="h-3.5 w-3.5 text-[#1473e6]" />
                <select
                  value={activeSigId}
                  onChange={(e) => handlePickSignature(e.target.value)}
                  className="rounded border border-[#B0B0B0] dark:border-[#4A4A4A] bg-white dark:bg-[#2C2C2C] px-1.5 py-1 text-[11px] max-w-[160px]"
                  title="Signatur auswaehlen oder wechseln"
                >
                  <option value="">Ohne Signatur</option>
                  {signatures.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onOpenSignatures}
                  className="px-1.5 py-1 rounded border border-[#B0B0B0] dark:border-[#4A4A4A] hover:border-[#1473e6] text-[10px] font-semibold"
                  title="Signaturen verwalten"
                >
                  Verwalten
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  syncFromEditor();
                  setSourceMode((v) => !v);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold border transition ${
                  sourceMode
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'border-[#B0B0B0] dark:border-[#4A4A4A] hover:border-[#1473e6]'
                }`}
                title="Zwischen Visuellem Editor und HTML-Quellcode umschalten"
              >
                <Code2 className="h-3.5 w-3.5" /> HTML
              </button>
            </div>
          </div>

          {/* HAUPT-EDITOR-FLAECHE (mit Drag & Drop fuer Dateianhaenge) */}
          <div className={`flex-1 min-h-0 flex flex-col relative ${dragOver ? 'ring-2 ring-inset ring-[#1473e6]' : ''}`}>
            {dragOver && (
              <div className="pointer-events-none absolute inset-0 z-20 bg-[#1473e6]/15 flex items-center justify-center">
                <div className="rounded-xl bg-[#1473e6] text-white px-5 py-3 text-sm font-bold shadow-lg">
                  Dateien hier loslassen, um sie als Anhang anzufuegen
                </div>
              </div>
            )}

            {sourceMode ? (
              <textarea
                value={bodyHtml}
                onChange={(e) => setBodyHtml(e.target.value)}
                className="flex-1 w-full p-4 bg-[#1B1F26] text-[#E6EDF3] font-mono text-xs leading-relaxed outline-none resize-none"
                placeholder="HTML-Quellcode der E-Mail..."
              />
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => setBodyHtml(e.currentTarget.innerHTML)}
                className="flex-1 w-full p-4 sm:p-5 overflow-y-auto bg-white dark:bg-[#1E2228] text-[#1E1E1E] dark:text-[#F0F2F5] text-sm leading-relaxed outline-none"
              />
            )}
          </div>

          {/* ANHAENGE-LEISTE */}
          {attachments.length > 0 && (
            <div className="px-4 py-2 bg-[#E4E4E4] dark:bg-[#252525] border-t border-[#CCCCCC] dark:border-[#424242] flex flex-wrap items-center gap-1.5 shrink-0">
              {attachments.map((att) => (
                <span
                  key={att.key}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4E4E4E] px-2.5 py-1 text-[11px] font-medium"
                >
                  <FileText className="h-3.5 w-3.5 text-[#1473e6]" />
                  <span className="max-w-[180px] truncate">{att.name}</span>
                  <span className="opacity-65">({formatBytesClient(att.size)})</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.key !== att.key))}
                    className="text-rose-500 hover:bg-rose-500/15 rounded p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* FUSSZEILE: Anhaenge (PC + Cloud), Entwurf & Senden */}
          <div className="px-4 py-3 bg-[#DFDFDF] dark:bg-[#232323] border-t border-[#BDBDBD] dark:border-[#444444] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={pcFileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleUploadPcFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => pcFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-[#EDEDED] dark:bg-[#323232] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5 text-[#1473e6]" />
                {uploadingFile ? 'Laedt hoch...' : 'Datei vom PC'}
              </button>
              <button
                type="button"
                onClick={() => setAttachModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#505050] bg-[#EDEDED] dark:bg-[#323232] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
              >
                <Paperclip className="h-3.5 w-3.5 text-[#1473e6]" /> Cloud-Datei
              </button>
              <span className="text-[10px] text-[#666666] dark:text-[#969696] hidden md:inline">
                Tipp: Dateien einfach reinziehen • Strg+Enter zum Senden
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#505050] px-3 py-1.5 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Save className="h-3.5 w-3.5" /> Als Entwurf
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-bold px-5 py-1.5 text-xs shadow-sm"
              >
                <Send className="h-3.5 w-3.5" /> {sending ? 'Sendet...' : 'Senden'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {attachModalOpen && (
        <AttachFileModal
          onSelect={(f: AttachableFile) => {
            setAttachments((prev) =>
              prev.some((x) => x.nodeId === f._id)
                ? prev
                : [
                    ...prev,
                    {
                      key: `node_${f._id}`,
                      nodeId: f._id,
                      name: f.name,
                      size: f.size,
                      mimeType: f.mimeType,
                    },
                  ]
            );
            setAttachModalOpen(false);
          }}
          onClose={() => setAttachModalOpen(false)}
        />
      )}
    </>
  );
}

function ToolBtn({
  onClick,
  title,
  icon: Icon,
  disabled,
}: {
  onClick: () => void;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35 transition"
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}
