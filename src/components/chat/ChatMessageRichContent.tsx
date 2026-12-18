'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/gi;
const IMAGE_URL_REGEX = /\.(png|jpe?g|webp|gif)(\?.*)?$/i;
const INLINE_MD_REGEX = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|@[a-zA-Z0-9äöüÄÖÜß._-]{2,32})/g;

// Erkennt vollstaendige Emoji-Sequenzen (inkl. Hauttoenen, Flaggen, ZWJ-Kombis & Variationsselektoren)
const EMOJI_SEQ_REGEX =
  /((?:\p{Regional_Indicator}{2})|(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?)*))/gu;

function isEmojiOnlyMessage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const matches = trimmed.match(EMOJI_SEQ_REGEX);
  if (!matches || matches.length === 0 || matches.length > 6) return false;
  const remainder = trimmed.replace(EMOJI_SEQ_REGEX, '').replace(/\s+/g, '');
  return remainder.length === 0;
}

function renderWithLargerEmojis(text: string, keyPrefix: string): React.ReactNode[] {
  const pieces = text.split(EMOJI_SEQ_REGEX);
  if (pieces.length <= 1) return [text];
  return pieces.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 1) {
      return (
        <span
          key={`${keyPrefix}_em_${idx}`}
          className="hr-emoji inline-block text-[1.42em] leading-none align-[-0.14em] mx-[0.04em]"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={`${keyPrefix}_tx_${idx}`}>{part}</React.Fragment>;
  });
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function cleanTrailingPunctuation(url: string): string {
  return url.replace(/[.,;:!?)]+$/, '');
}

function renderFormattedTextSegment(segment: string, keyPrefix: string): React.ReactNode[] {
  const tokens = segment.split(INLINE_MD_REGEX);
  return tokens.map((tok, i) => {
    const k = `${keyPrefix}_${i}`;
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={k} className="font-extrabold text-[#111111] dark:text-white">
          {renderWithLargerEmojis(tok.slice(2, -2), k)}
        </strong>
      );
    }
    if (tok.startsWith('~~') && tok.endsWith('~~') && tok.length > 4) {
      return (
        <del key={k} className="opacity-70">
          {renderWithLargerEmojis(tok.slice(2, -2), k)}
        </del>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={k}
          className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-black/40 font-mono text-[0.9em]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={k}>{renderWithLargerEmojis(tok.slice(1, -1), k)}</em>;
    }
    if (tok.startsWith('@') && tok.length >= 3) {
      return (
        <span
          key={k}
          className="px-1 py-0.2 rounded bg-[#1473e6]/20 text-[#1473e6] dark:text-[#7CC4FA] font-bold"
        >
          {tok}
        </span>
      );
    }
    return <React.Fragment key={k}>{renderWithLargerEmojis(tok, k)}</React.Fragment>;
  });
}

interface LinkMeta {
  url: string;
  title: string;
  description: string;
  image: string | null;
  siteName: string;
}

const CLIENT_META_CACHE = new Map<string, LinkMeta | null>();

function LinkPreviewCard({ url }: { url: string }) {
  const [meta, setMeta] = useState<LinkMeta | null | undefined>(() =>
    CLIENT_META_CACHE.has(url) ? CLIENT_META_CACHE.get(url) : undefined
  );

  useEffect(() => {
    if (meta !== undefined) return;
    let active = true;
    fetch(`/api/chat/link-preview?url=${encodeURIComponent(url)}`, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : { preview: null }))
      .then((json) => {
        const p: LinkMeta | null = json.preview || null;
        CLIENT_META_CACHE.set(url, p);
        if (active) setMeta(p);
      })
      .catch(() => {
        CLIENT_META_CACHE.set(url, null);
        if (active) setMeta(null);
      });
    return () => {
      active = false;
    };
  }, [meta, url]);

  if (!meta) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 flex items-start justify-between gap-3 rounded-xl border border-[#C4C4C4] dark:border-[#3F444E] border-l-4 border-l-[#1473e6] bg-[#E5E7EB] dark:bg-[#23262C] hover:bg-[#DCDEE3] dark:hover:bg-[#1E2126] p-3 text-left transition max-w-lg"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] text-[#5A5A5A] dark:text-[#9CA3AF]">
          <span className="font-semibold truncate">{meta.siteName}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </div>
        <div className="text-sm font-bold text-[#1473e6] dark:text-[#60A5FA] leading-snug line-clamp-2">
          {meta.title}
        </div>
        {meta.description && (
          <div className="text-xs text-[#374151] dark:text-[#CBD5E1] line-clamp-3 leading-relaxed">
            {meta.description}
          </div>
        )}
      </div>
      {meta.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={meta.image}
          alt={meta.title}
          loading="lazy"
          className="h-16 w-16 sm:h-20 sm:w-20 rounded-lg object-cover shrink-0 border border-black/15"
        />
      )}
    </a>
  );
}

function YouTubeEmbedCard({ videoId, url }: { videoId: string; url: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="mt-2 rounded-xl border border-[#C4C4C4] dark:border-[#3F444E] border-l-4 border-l-red-600 overflow-hidden w-full max-w-md bg-[#E5E7EB] dark:bg-[#23262C]">
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-extrabold text-red-500">YouTube</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 opacity-80 hover:opacity-100 underline truncate max-w-[220px]"
        >
          <span>Auf YouTube öffnen</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      </div>
      <div className="relative aspect-video w-full bg-black">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
            title="YouTube Video"
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="w-full h-full relative group flex items-center justify-center"
            title="Video direkt im Chat abspielen"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt="YouTube Vorschau"
              loading="lazy"
              className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition"
            />
            <span className="absolute h-12 w-16 rounded-xl bg-red-600/95 group-hover:bg-red-600 text-white flex items-center justify-center shadow-xl transition group-hover:scale-105">
              <Play className="h-6 w-6 fill-white ml-0.5" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

export function ChatMessageRichContent({
  content,
  isMine: _isMine,
}: {
  content: string;
  isMine?: boolean;
}) {
  void _isMine;

  // Jumbo-Emojis (wie bei Discord/WhatsApp), wenn eine Nachricht nur aus 1–6 Emojis besteht!
  if (isEmojiOnlyMessage(content)) {
    return (
      <div className="py-1">
        <span className="hr-emoji text-[2.5rem] sm:text-[2.75rem] leading-tight tracking-wider select-text">
          {content.trim()}
        </span>
      </div>
    );
  }

  const parts = content.split(URL_REGEX);
  const uniqueUrls: string[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    if (/^https?:\/\//i.test(part)) {
      const cleaned = cleanTrailingPunctuation(part);
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        uniqueUrls.push(cleaned);
      }
    }
  }

  return (
    <div className="space-y-1.5">
      <p className="whitespace-pre-wrap break-words text-[16px] sm:text-[15.5px] leading-relaxed text-[#1E1E1E] dark:text-[#ECEFF4]">
        {parts.map((part, idx) => {
          if (/^https?:\/\//i.test(part)) {
            const cleaned = cleanTrailingPunctuation(part);
            const suffix = part.slice(cleaned.length);
            return (
              <React.Fragment key={idx}>
                <a
                  href={cleaned}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline break-all text-[#1473e6] dark:text-[#60A5FA] hover:opacity-85"
                >
                  {cleaned}
                </a>
                {suffix}
              </React.Fragment>
            );
          }
          return (
            <React.Fragment key={idx}>
              {renderFormattedTextSegment(part, `seg_${idx}`)}
            </React.Fragment>
          );
        })}
      </p>

      {/* Discord-artige Embeds (bis zu 3 pro Nachricht) */}
      {uniqueUrls.slice(0, 3).map((url) => {
        const ytId = extractYouTubeId(url);
        if (ytId) {
          return <YouTubeEmbedCard key={url} videoId={ytId} url={url} />;
        }
        if (IMAGE_URL_REGEX.test(url)) {
          return (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mt-1.5 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt="Bild im Chat"
                loading="lazy"
                className="rounded-xl max-h-72 max-w-full object-contain border border-black/15 dark:border-white/10"
              />
            </a>
          );
        }
        return <LinkPreviewCard key={url} url={url} />;
      })}
    </div>
  );
}
