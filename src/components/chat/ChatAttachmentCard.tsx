'use client';

import React from 'react';
import {
  Download,
  Eye,
  FileText,
  FileSpreadsheet,
  Presentation,
  FileCode,
  Film,
  Music,
  PenTool,
  Table2,
} from 'lucide-react';
import { formatBytesClient } from '@/lib/format';

const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;
const WORDCRAFT_RE = /\.(docx|doc|odt|rtf|md|txt|html|htm|tex)$/i;
const GRIDCRAFT_RE = /\.(xlsx|xlsm|xls|xlsb|ods|csv|tsv)$/i;
const DECKCRAFT_RE = /\.(pptx|deckcraft)$/i;
const PDF_RE = /\.pdf$/i;

export interface ChatAttachmentInfo {
  nodeId: string;
  name: string;
  mimeType?: string | null;
  size?: number | null;
  version?: number | null;
}

export function ChatAttachmentCard({
  attachment,
  isMine,
  onOpenPreview,
}: {
  attachment: ChatAttachmentInfo;
  isMine: boolean;
  onOpenPreview: (att: ChatAttachmentInfo) => void;
}) {
  const mime = attachment.mimeType || 'application/octet-stream';
  const isImage = mime.startsWith('image/') || IMAGE_RE.test(attachment.name);
  const isPdf = mime === 'application/pdf' || PDF_RE.test(attachment.name);
  const isWord = WORDCRAFT_RE.test(attachment.name);
  const isGrid = GRIDCRAFT_RE.test(attachment.name);
  const isDeck = DECKCRAFT_RE.test(attachment.name);
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');

  const ver = attachment.version || 1;
  const inlineUrl = `/api/files/${encodeURIComponent(attachment.nodeId)}/download?inline=1&v=${ver}`;
  const downloadUrl = `/api/files/${encodeURIComponent(attachment.nodeId)}/download`;

  if (isImage) {
    return (
      <div
        className={`mt-2 rounded-xl overflow-hidden border max-w-sm ${
          isMine
            ? 'border-white/25 bg-black/20'
            : 'border-[#BDBDBD] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#242424]'
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenPreview(attachment)}
          className="block w-full bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#e5e5e5_0%_50%)] dark:bg-[repeating-conic-gradient(#242424_0%_25%,#2f2f2f_0%_50%)] [background-size:12px_12px] overflow-hidden group relative"
          title="Bild in grosser Vorschau oeffnen"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={inlineUrl}
            alt={attachment.name}
            loading="lazy"
            className="max-h-56 w-full object-cover group-hover:scale-[1.02] transition"
          />
          <span className="absolute bottom-2 right-2 rounded-md bg-black/65 text-white text-[10px] font-semibold px-2 py-0.5 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
            <Eye className="h-3 w-3" /> Vorschau
          </span>
        </button>
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
          <div className="min-w-0">
            <div className="font-semibold truncate">{attachment.name}</div>
            {typeof attachment.size === 'number' && attachment.size > 0 && (
              <div className="opacity-75 text-[10px]">{formatBytesClient(attachment.size)}</div>
            )}
          </div>
          <a
            href={downloadUrl}
            className="p-1.5 rounded-lg hover:bg-black/15 shrink-0"
            title="Bild herunterladen"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  const ext = (attachment.name.split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const badgeColor = isPdf
    ? 'bg-rose-600 text-white'
    : isGrid
    ? 'bg-emerald-600 text-white'
    : isDeck
    ? 'bg-amber-600 text-white'
    : isWord
    ? 'bg-[#1473e6] text-white'
    : 'bg-[#4B5563] text-white';

  return (
    <div
      className={`mt-2 rounded-xl border p-2.5 w-full max-w-sm space-y-2 ${
        isMine
          ? 'border-white/25 bg-black/25 text-white'
          : 'border-[#BDBDBD] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#262626] text-[#1E1E1E] dark:text-[#F0F0F0]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`h-10 w-10 rounded-lg flex flex-col items-center justify-center shrink-0 ${badgeColor}`}>
          {isGrid ? (
            <FileSpreadsheet className="h-4 w-4" />
          ) : isDeck ? (
            <Presentation className="h-4 w-4" />
          ) : isVideo ? (
            <Film className="h-4 w-4" />
          ) : isAudio ? (
            <Music className="h-4 w-4" />
          ) : /\.(md|json|ts|js|py|java|html)$/i.test(attachment.name) ? (
            <FileCode className="h-4 w-4" />
          ) : (
            <FileText className="h-4 w-4" />
          )}
          <span className="text-[8px] font-bold leading-none mt-0.5">{ext}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate" title={attachment.name}>
            {attachment.name}
          </div>
          <div className="text-[10px] opacity-80 flex items-center gap-1.5">
            {typeof attachment.size === 'number' && attachment.size > 0 && (
              <span>{formatBytesClient(attachment.size)}</span>
            )}
            {attachment.version && attachment.version > 1 && <span>• v{attachment.version}</span>}
            {isPdf && <span>• PDF-Vorschau verfuegbar</span>}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/15">
        <button
          type="button"
          onClick={() => onOpenPreview(attachment)}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
            isMine
              ? 'bg-white/20 hover:bg-white/30 text-white'
              : 'bg-[#2E3238] hover:bg-[#1E2228] text-white'
          }`}
        >
          <Eye className="h-3 w-3" /> Vorschau
        </button>

        {isWord && (
          <a
            href={`/wordcraft/${encodeURIComponent(attachment.nodeId)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1 text-[11px] font-semibold"
          >
            <PenTool className="h-3 w-3" /> WordCraft
          </a>
        )}
        {isGrid && (
          <a
            href={`/gridcraft/${encodeURIComponent(attachment.nodeId)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 text-[11px] font-semibold"
          >
            <Table2 className="h-3 w-3" /> GridCraft
          </a>
        )}
        {isDeck && (
          <a
            href={`/deckcraft/${encodeURIComponent(attachment.nodeId)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white px-2.5 py-1 text-[11px] font-semibold"
          >
            <Presentation className="h-3 w-3" /> DeckCraft
          </a>
        )}

        <a
          href={downloadUrl}
          className={`ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
            isMine
              ? 'bg-white/15 hover:bg-white/25 text-white'
              : 'bg-[#D6D6D6] dark:bg-[#3A3A3A] hover:bg-[#C6C6C6] dark:hover:bg-[#484848]'
          }`}
          title="Herunterladen"
        >
          <Download className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
