'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/gi;
const IMAGE_URL_REGEX = /\.(png|jpe?g|webp|gif)(\?.*)?$/i;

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

interface LinkMeta {
  url: string;
  title: string;
  description: string;
  image: string | null;
  siteName: string;
}

const CLIENT_META_CACHE = new Map<string, LinkMeta | null>();

function LinkPreviewCard({ url, isMine }: { url: string; isMine: boolean }) {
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
    return () => { active = false; };
  }, [meta, url]);

  if (!meta) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-2 block rounded-lg border-l-4 border-[#1473e6] p-2.5 text-left transition max-w-md ${
        isMine
          ? 'bg-black/25 hover:bg-black/35 text-white'
          : 'bg-[#E2E2E2] dark:bg-[#262626] hover:bg-[#D8D8D8] dark:hover:bg-[#202020] text-[#1E1E1E] dark:text-[#F0F0F0]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] opacity-80 mb-0.5">
        <span className="font-semibold truncate">{meta.siteName}</span>
        <ExternalLink className="h-3 w-3 shrink-0" />
      </div>
      <div className="text-xs font-bold leading-snug line-clamp-2">{meta.title}</div>
      {meta.description && (
        <div className="text-[11px] opacity-85 mt-1 line-clamp-2">{meta.description}</div>
      )}
      {meta.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={meta.image}
          alt={meta.title}
          loading="lazy"
          className="mt-2 rounded-md max-h-44 w-full object-cover"
        />
      )}
    </a>
  );
}

function YouTubeEmbedCard({ videoId, url, isMine }: { videoId: string; url: string; isMine: boolean }) {
  const [playing, setPlaying] = useState(false);

  return (
    <div
      className={`mt-2 rounded-lg border-l-4 border-red-600 overflow-hidden w-full max-w-md ${
        isMine ? 'bg-black/30 text-white' : 'bg-[#E2E2E2] dark:bg-[#242424] text-[#1E1E1E] dark:text-[#F0F0F0]'
      }`}
    >
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-red-500">YouTube</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 opacity-80 hover:opacity-100 underline truncate max-w-[240px]"
        >
          <span>Auf YouTube oeffnen</span>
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

export function ChatMessageRichContent({ content, isMine }: { content: string; isMine: boolean }) {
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
    <div className="space-y-1">
      <p className="whitespace-pre-wrap break-words">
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
                  className={`underline break-all ${
                    isMine ? 'text-sky-100 hover:text-white' : 'text-[#1473e6] dark:text-[#60A5FA]'
                  }`}
                >
                  {cleaned}
                </a>
                {suffix}
              </React.Fragment>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </p>

      {/* Discord-artige Embeds (bis zu 3 pro Nachricht) */}
      {uniqueUrls.slice(0, 3).map((url) => {
        const ytId = extractYouTubeId(url);
        if (ytId) {
          return <YouTubeEmbedCard key={url} videoId={ytId} url={url} isMine={isMine} />;
        }
        if (IMAGE_URL_REGEX.test(url)) {
          return (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mt-2 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt="Bild im Chat"
                loading="lazy"
                className="rounded-lg max-h-64 max-w-full object-contain border border-black/15"
              />
            </a>
          );
        }
        return <LinkPreviewCard key={url} url={url} isMine={isMine} />;
      })}
    </div>
  );
}
