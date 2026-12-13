'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Eye, Image as ImageIcon, Moon, ShieldAlert, Sun } from 'lucide-react';
import { MailMessageRecord } from '@/types';

const ALWAYS_LOAD_KEY = 'hr_cloud_mail_always_load_images';

function sanitizeMailHtml(
  rawHtml: string,
  allowRemoteImages: boolean,
  cidUrlMap: Map<string, string>
): { html: string; blockedRemoteCount: number } {
  let blockedRemoteCount = 0;

  let clean = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:');

  // cid:... Inline-Bilder auf unsere lokale JMAP/Mail-Download-Route umschreiben
  clean = clean.replace(/src=(["'])cid:([^"']+)\1/gi, (full, q: string, cidVal: string) => {
    const key = cidVal.replace(/^<|>$/g, '').trim().toLowerCase();
    const mapped = cidUrlMap.get(key);
    return mapped ? `src=${q}${mapped}${q}` : full;
  });

  if (!allowRemoteImages) {
    clean = clean.replace(
      /(<img\b[^>]*?)\ssrc=(["'])(https?:\/\/[^"']+)\2/gi,
      (_m, before: string, q: string, url: string) => {
        blockedRemoteCount += 1;
        return `${before} data-blocked-src=${q}${url}${q} alt="[Externes Bild blockiert]"`;
      }
    );
  }

  return { html: clean, blockedRemoteCount };
}

export function MailHtmlViewer({ message }: { message: MailMessageRecord }) {
  const hasHtml = Boolean(message.bodyHtml && message.bodyHtml.trim().length > 0);
  const [viewMode, setViewMode] = useState<'html' | 'text'>(hasHtml ? 'html' : 'text');
  const [paperDark, setPaperDark] = useState<boolean>(false);
  const [alwaysLoadRemote, setAlwaysLoadRemote] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(ALWAYS_LOAD_KEY) === '1';
  });
  const [allowRemoteThisMail, setAllowRemoteThisMail] = useState<boolean>(false);
  const [frameHeight, setFrameHeight] = useState<number>(360);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setViewMode(Boolean(message.bodyHtml && message.bodyHtml.trim().length > 0) ? 'html' : 'text');
    setAllowRemoteThisMail(false);
    setFrameHeight(340);
  }, [message._id, message.bodyHtml]);

  const cidUrlMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const att of message.attachments || []) {
      if (att.cid && att.blobId) {
        const key = att.cid.replace(/^<|>$/g, '').trim().toLowerCase();
        m.set(
          key,
          `/api/jmap/download/${encodeURIComponent(att.blobId)}?name=${encodeURIComponent(att.name)}&type=${encodeURIComponent(att.mimeType)}`
        );
      }
    }
    return m;
  }, [message.attachments]);

  const effectiveAllowRemote = alwaysLoadRemote || allowRemoteThisMail;

  const { sanitizedHtml, blockedRemoteCount } = useMemo(() => {
    if (!hasHtml || !message.bodyHtml) return { sanitizedHtml: '', blockedRemoteCount: 0 };
    const res = sanitizeMailHtml(message.bodyHtml, effectiveAllowRemote, cidUrlMap);
    return { sanitizedHtml: res.html, blockedRemoteCount: res.blockedRemoteCount };
  }, [cidUrlMap, effectiveAllowRemote, hasHtml, message.bodyHtml]);

  const srcDoc = useMemo(() => {
    if (!sanitizedHtml) return '';
    const bg = paperDark ? '#1E2228' : '#FFFFFF';
    const fg = paperDark ? '#EAECEF' : '#1E293B';
    const linkCol = paperDark ? '#60A5FA' : '#1473E6';
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<base target="_blank" />
<style>
  html, body {
    margin: 0;
    padding: 16px 18px;
    background: ${bg};
    color: ${fg};
    font-family: 'Segoe UI', Inter, Roboto, -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.55;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }
  a { color: ${linkCol}; }
  img { max-width: 100%; height: auto; }
  table { max-width: 100%; }
  blockquote {
    margin: 10px 0;
    padding: 4px 12px;
    border-left: 3px solid #1473E6;
    opacity: 0.88;
  }
  pre { white-space: pre-wrap; overflow-x: auto; }
</style>
</head>
<body>${sanitizedHtml}</body>
</html>`;
  }, [paperDark, sanitizedHtml]);

  const syncIframeHeight = () => {
    const el = iframeRef.current;
    if (!el) return;
    try {
      const doc = el.contentDocument || el.contentWindow?.document;
      if (!doc) return;
      const h = Math.max(
        doc.body?.scrollHeight || 0,
        doc.documentElement?.scrollHeight || 0,
        240
      );
      setFrameHeight(Math.min(Math.max(h + 24, 260), 4000));
    } catch {
      // ignore cross-origin guard
    }
  };

  const toggleAlwaysLoad = () => {
    const next = !alwaysLoadRemote;
    setAlwaysLoadRemote(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ALWAYS_LOAD_KEY, next ? '1' : '0');
    }
  };

  return (
    <div className="space-y-3">
      {/* Kompakte Ansichts-Kontrolle direkt ueber dem Inhalt */}
      {hasHtml && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex rounded-lg bg-[#E0E0E0] dark:bg-[#222222] p-0.5 border border-[#BDBDBD] dark:border-[#444444]">
            <button
              type="button"
              onClick={() => setViewMode('html')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition ${
                viewMode === 'html'
                  ? 'bg-[#1473e6] text-white'
                  : 'text-[#444444] dark:text-[#CCCCCC]'
              }`}
            >
              <Eye className="h-3 w-3" /> HTML-Ansicht
            </button>
            <button
              type="button"
              onClick={() => setViewMode('text')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition ${
                viewMode === 'text'
                  ? 'bg-[#1473e6] text-white'
                  : 'text-[#444444] dark:text-[#CCCCCC]'
              }`}
            >
              <Code2 className="h-3 w-3" /> Nur Text
            </button>
          </div>

          {viewMode === 'html' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaperDark((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#B8B8B8] dark:border-[#4A4A4A] bg-[#E8E8E8] dark:bg-[#343434] hover:border-[#1473e6] font-semibold"
                title="Hintergrund der E-Mail zwischen Hell (Original) und Dunkel umschalten"
              >
                {paperDark ? <Sun className="h-3 w-3 text-amber-400" /> : <Moon className="h-3 w-3 text-sky-500" />}
                {paperDark ? 'Helles Papier' : 'Dunkles Papier'}
              </button>

              <button
                type="button"
                onClick={toggleAlwaysLoad}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold transition ${
                  alwaysLoadRemote
                    ? 'bg-emerald-600/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[#E8E8E8] dark:bg-[#343434] border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
                title="Externe Web-Bilder standardmaessig automatisch laden"
              >
                <ImageIcon className="h-3 w-3" />
                {alwaysLoadRemote ? 'Web-Bilder: Immer an' : 'Web-Bilder: Schutz aktiv'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Datenschutz-Banner fuer blockierte Web-Bilder */}
      {hasHtml && viewMode === 'html' && blockedRemoteCount > 0 && !effectiveAllowRemote && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              {blockedRemoteCount} externe(s) Bild(er) wurden aus Datenschutzgruenden ausgeblendet.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAllowRemoteThisMail(true)}
              className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-semibold"
            >
              Bilder fuer diese Mail laden
            </button>
            <button
              type="button"
              onClick={toggleAlwaysLoad}
              className="rounded-lg border border-amber-500/60 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-500/15"
            >
              Immer erlauben
            </button>
          </div>
        </div>
      )}

      {/* Inhalt: Sandboxed HTML-Frame oder Nur-Text */}
      {hasHtml && viewMode === 'html' ? (
        <div className="rounded-xl overflow-hidden border border-[#C6C6C6] dark:border-[#464646] shadow-inner bg-white dark:bg-[#1E2228]">
          <iframe
            ref={iframeRef}
            title={`E-Mail Inhalt: ${message.subject}`}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            srcDoc={srcDoc}
            onLoad={() => {
              syncIframeHeight();
              setTimeout(syncIframeHeight, 250);
              setTimeout(syncIframeHeight, 900);
            }}
            style={{ height: `${frameHeight}px` }}
            className="w-full border-0 block transition-[height] duration-150"
          />
        </div>
      ) : (
        <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#1E1E1E] dark:text-[#EAEAEA] bg-white/60 dark:bg-[#242424] rounded-xl p-4 border border-[#D0D0D0] dark:border-[#3E3E3E]">
          {message.bodyText || '(Leere Nachricht)'}
        </div>
      )}
    </div>
  );
}
