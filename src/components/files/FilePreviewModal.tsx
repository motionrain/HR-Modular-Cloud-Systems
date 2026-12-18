'use client';

import React, { useEffect, useState } from 'react';
import { X, Download, FileText, Presentation, Save, CheckCircle2, AlertCircle, PenTool, Table2 } from 'lucide-react';
import { CloudNode } from '@/types';
import { formatBytesClient } from '@/lib/format';

interface FilePreviewModalProps {
  node: CloudNode;
  canDownload: boolean;
  canEdit?: boolean;
  onSaved?: () => Promise<void>;
  onClose: () => void;
}

const WORDCRAFT_REGEX = /\.(docx|doc|odt|rtf|md|txt|html|htm|tex)$/i;
const GRIDCRAFT_REGEX = /\.(xlsx|xlsm|xls|xlsb|ods|csv|tsv|slk|scjson)$/i;
const DECKCRAFT_REGEX = /\.(pptx|deckcraft)$/i;
const TEXT_REGEX = /\.(md|txt|csv|json|xml|yaml|yml|ts|tsx|js|py|java|sh|bat|log|ini|conf|css|html)$/i;

export function FilePreviewModal({ node, canDownload, canEdit = false, onSaved, onClose }: FilePreviewModalProps) {
  const [textContent, setTextContent] = useState<string>('');
  const [loadingText, setLoadingText] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [currentVersion, setCurrentVersion] = useState<number>(node.version || 1);

  const inlineUrl = `/api/files/${encodeURIComponent(node._id)}/download?inline=1&v=${currentVersion}`;
  const downloadUrl = `/api/files/${encodeURIComponent(node._id)}/download`;

  const isWordCraft = WORDCRAFT_REGEX.test(node.name);
  const isGridCraft = GRIDCRAFT_REGEX.test(node.name);
  const isDeckCraft = DECKCRAFT_REGEX.test(node.name);
  const isImage = node.mimeType.startsWith('image/');
  const isPdf = node.mimeType === 'application/pdf';
  const isVideo = node.mimeType.startsWith('video/');
  const isAudio = node.mimeType.startsWith('audio/');
  const isText = !isImage && !isPdf && (node.mimeType.startsWith('text/') || node.mimeType === 'application/json' || TEXT_REGEX.test(node.name));

  useEffect(() => {
    if (!isText) return;
    let active = true;
    setLoadingText(true);
    fetch(inlineUrl, { cache: 'no-store' })
      .then((r) => r.text())
      .then((txt) => { if (active) { setTextContent(txt.slice(0, 500000)); setDirty(false); } })
      .catch(() => { if (active) setTextContent('Inhalt konnte nicht geladen werden.'); })
      .finally(() => { if (active) setLoadingText(false); });
    return () => { active = false; };
  }, [inlineUrl, isText]);

  const handleSaveText = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(node._id)}/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: textContent }),
      });
      const json = await res.json();
      if (!res.ok) { setSaveMsg({ type: 'err', text: json.error || 'Speichern fehlgeschlagen' }); return; }
      setDirty(false);
      setCurrentVersion(json.node?.version || currentVersion + 1);
      setSaveMsg({ type: 'ok', text: `Gespeichert (Version v${json.node?.version || currentVersion + 1})` });
      if (onSaved) await onSaved();
    } catch {
      setSaveMsg({ type: 'err', text: 'Netzwerkfehler beim Speichern.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-0 sm:p-4">
      <div className="w-full h-[100dvh] sm:h-auto sm:max-w-5xl sm:max-h-[90vh] rounded-none sm:rounded-xl bg-[#EDEDED] dark:bg-[#2F2F2F] sm:border border-[#A4A4A4] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden pb-safe">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 py-3 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm text-[#1E1E1E] dark:text-[#F0F0F0] truncate">{node.name} {dirty ? '• (ungespeichert)' : ''}</h3>
            <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">{formatBytesClient(node.size)} • Version v{currentVersion} • {node.mimeType}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isText && canEdit && (
              <button onClick={() => void handleSaveText()} disabled={saving || !dirty} className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white text-xs font-semibold px-3 py-1.5 transition">
                <Save className="h-3.5 w-3.5" /> {saving ? 'Speichert...' : 'Speichern'}
              </button>
            )}
            {isWordCraft && (
              <a href={`/wordcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white text-xs font-semibold px-3 py-1.5 transition">
                <PenTool className="h-3.5 w-3.5 text-[#60A5FA]" /> WordCraft
              </a>
            )}
            {isGridCraft && (
              <a href={`/gridcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold px-3 py-1.5 transition">
                <Table2 className="h-3.5 w-3.5 text-emerald-300" /> GridCraft
              </a>
            )}
            {isDeckCraft && (
              <a href={`/deckcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold px-3 py-1.5 transition">
                <Presentation className="h-3.5 w-3.5 text-amber-200" /> DeckCraft
              </a>
            )}
            {canDownload && (
              <a href={downloadUrl} className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] bg-[#F2F2F2] dark:bg-[#3B3B3B] text-xs font-semibold px-3 py-1.5 transition">
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            )}
            <button onClick={onClose} className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"><X className="h-4 w-4" /></button>
          </div>
        </div>

        {saveMsg && (
          <div className={`px-5 py-2 text-xs font-medium flex items-center gap-2 border-b ${saveMsg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
            {saveMsg.type === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            <span>{saveMsg.text}</span>
          </div>
        )}

        <div className="flex-1 overflow-auto bg-[#CCCCCC] dark:bg-[#1F1F1F] p-4 flex items-center justify-center">
          {isImage && (
            <div className="p-3 rounded-lg bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e5e5e5_0%_50%)] [background-size:16px_16px] shadow-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={inlineUrl} alt={node.name} className="max-w-full max-h-[70vh] rounded shadow-md" />
            </div>
          )}
          {isPdf && <iframe src={inlineUrl} title={node.name} className="w-full h-[72vh] rounded border border-[#A8A8A8] bg-white" />}
          {isVideo && <video src={inlineUrl} controls className="max-w-full max-h-[72vh] rounded shadow" />}
          {isAudio && <audio src={inlineUrl} controls className="w-full max-w-lg" />}
          {isText && (
            loadingText ? <div className="text-xs text-[#555555]">Lade Textdatei...</div> : canEdit ? (
              <textarea value={textContent} onChange={(e) => { setTextContent(e.target.value); setDirty(true); }} spellCheck={false} className="w-full h-[68vh] rounded-lg bg-[#FAFAFA] dark:bg-[#262626] border border-[#B0B0B0] p-4 text-xs font-mono outline-none focus:border-[#1473e6] resize-none leading-relaxed" />
            ) : (
              <pre className="w-full h-[68vh] overflow-auto rounded-lg bg-[#FAFAFA] dark:bg-[#262626] border border-[#B0B0B0] p-4 text-xs font-mono whitespace-pre-wrap">{textContent}</pre>
            )
          )}
          {!isImage && !isPdf && !isVideo && !isAudio && !isText && (
            <div className="text-center py-12 space-y-4">
              {isWordCraft || isGridCraft || isDeckCraft ? (
                <>
                  <FileText className="h-12 w-12 text-[#1473e6] mx-auto" />
                  <p className="text-sm font-semibold">Mit der Craft Office Suite direkt im Browser oeffnen</p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {isWordCraft && <a href={`/wordcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#2E3238] text-white text-xs font-semibold px-5 py-2.5 shadow"><PenTool className="h-4 w-4 text-[#60A5FA]" />In WordCraft oeffnen</a>}
                    {isGridCraft && <a href={`/gridcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold px-5 py-2.5 shadow"><Table2 className="h-4 w-4 text-emerald-300" />In GridCraft oeffnen</a>}
                    {isDeckCraft && <a href={`/deckcraft/${encodeURIComponent(node._id)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-amber-700 text-white text-xs font-semibold px-5 py-2.5 shadow"><Presentation className="h-4 w-4 text-amber-200" />In DeckCraft oeffnen</a>}
                  </div>
                </>
              ) : (
                <>
                  <FileText className="h-12 w-12 text-[#666666] mx-auto" />
                  <p className="text-sm font-medium">Fuer diesen Dateityp ist keine direkte Vorschau verfuegbar.</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
