'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link2, Search, Upload, X } from 'lucide-react';
import { GIF_QUICK_CATEGORIES } from '@/lib/chat-gifs';
import { GifProviderId } from '@/types';
import { DiscordEmoji } from '@/components/chat/DiscordEmoji';

interface GifResultItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  source: GifProviderId | 'cloud' | 'builtin';
}

interface ProviderOption {
  id: GifProviderId | 'local';
  label: string;
}

export function GifPickerPopover({
  onSelectGif,
  onClose,
  onSwitchToEmoji,
  isAdmin,
  variant = 'floating',
}: {
  onSelectGif: (gifUrl: string, title: string) => void;
  onClose: () => void;
  onSwitchToEmoji?: () => void;
  isAdmin?: boolean;
  variant?: 'floating' | 'docked';
}) {
  const isDocked = variant === 'docked';
  const [query, setQuery] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<'auto' | GifProviderId | 'local'>('auto');
  const [availableProviders, setAvailableProviders] = useState<ProviderOption[]>([]);
  const [activeProvider, setActiveProvider] = useState<string>('local');
  const [activeProviderLabel, setActiveProviderLabel] = useState<string>('Stall & Cloud');
  const [hasExternalApi, setHasExternalApi] = useState(false);

  const [items, setItems] = useState<GifResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadGifs = useCallback(
    async (searchText: string, providerChoice: 'auto' | GifProviderId | 'local') => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        if (providerChoice !== 'auto') params.set('provider', providerChoice);
        const res = await fetch(`/api/chat/gifs?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          setError('GIFs konnten nicht geladen werden.');
          return;
        }
        const json = await res.json();
        setItems(json.items || []);
        setActiveProvider(json.provider || 'local');
        setActiveProviderLabel(json.providerLabel || 'Stall & Cloud');
        setAvailableProviders(Array.isArray(json.availableProviders) ? json.availableProviders : []);
        setHasExternalApi(Boolean(json.hasExternalApi));
      } catch {
        setError('Netzwerkfehler beim Laden der GIFs.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadGifs(query, selectedProvider);
    }, 220);
    return () => clearTimeout(timer);
  }, [loadGifs, query, selectedProvider]);

  const handleUploadGif = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('files', file);
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok || !json.nodes?.[0]) {
        setError(json.error || 'GIF-Upload fehlgeschlagen.');
        return;
      }
      const node = json.nodes[0];
      const url = `/api/files/${encodeURIComponent(node._id)}/download?inline=1`;
      onSelectGif(url, node.name.replace(/\.gif$/i, '') || 'GIF');
    } catch {
      setError('Netzwerkfehler beim Hochladen.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customUrl.trim();
    if (!/^https?:\/\//i.test(cleaned)) {
      setError('Bitte eine gueltige https:// GIF-Adresse einfuegen.');
      return;
    }
    onSelectGif(cleaned, 'GIF');
  };

  const searchPlaceholder =
    activeProvider === 'klipy'
      ? 'Search KLIPY (z. B. Pony, Danke, Lachen)...'
      : activeProvider === 'giphy'
      ? 'GIPHY durchsuchen (z. B. Pony, Danke, Party)...'
      : 'GIF suchen (z. B. Pony, Danke, Lachen, Party)...';

  return (
    <>
      {!isDocked && (
        <div className="fixed inset-0 z-40 bg-black/45 sm:bg-transparent" onClick={onClose} />
      )}
      <div
        data-no-page-swipe="true"
        className={
          isDocked
            ? 'w-full h-[min(330px,44dvh)] min-h-[255px] bg-[#E8E9EC] dark:bg-[#1E2126] border-t border-[#C4C4C4] dark:border-[#363B44] overflow-hidden flex flex-col shrink-0'
            : 'fixed inset-x-0 bottom-0 sm:inset-x-auto sm:absolute sm:bottom-14 sm:right-0 w-full sm:w-[410px] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#23262C] border-t-2 sm:border border-[#A8A8A8] dark:border-[#444A54] shadow-2xl overflow-hidden z-50 pb-safe flex flex-col max-h-[74dvh] sm:max-h-[490px]'
        }
      >
        {/* Top Bar: Griffleiste (mobil) + Emojis | GIFs Tabs + Upload/Link + Close */}
        <div
          className={`bg-[#E0E0E0] dark:bg-[#1B1E23] border-b border-[#C4C4C4] dark:border-[#363B44] shrink-0 ${
            isDocked ? 'px-2.5 pt-1.5 pb-1.5 space-y-1.5' : 'px-3 pt-2.5 pb-2 space-y-2'
          }`}
        >
          {isDocked && (
            <div className="flex justify-center">
              <span className="h-1 w-9 rounded-full bg-black/20 dark:bg-white/20" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <div
              className={`rounded-xl bg-[#CCCCCC] dark:bg-[#2A2E36] p-0.5 ${
                isDocked && onSwitchToEmoji ? 'flex-1 grid grid-cols-2 gap-0.5' : 'inline-flex'
              }`}
            >
              {onSwitchToEmoji && (
                <button
                  type="button"
                  onClick={onSwitchToEmoji}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold text-[#333333] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <DiscordEmoji emoji="😀" className="h-4 w-4" />
                  <span>Emojis</span>
                </button>
              )}
              <button
                type="button"
                className="inline-flex items-center justify-center px-3 py-1 rounded-lg text-xs font-extrabold bg-[#1473e6] text-white shadow-sm"
              >
                GIFs
              </button>
            </div>

            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/gif,.gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadGif(f);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#4A505C] bg-white dark:bg-[#2A2E36] px-2 py-1 text-[11px] font-bold hover:border-[#1473e6]"
                title="Eigenes .gif vom Handy/PC hochladen"
              >
                <Upload className="h-3.5 w-3.5 text-[#1473e6]" />
                <span>{uploading ? '...' : 'Hochladen'}</span>
              </button>
              <button
                type="button"
                onClick={() => setUrlInputOpen((v) => !v)}
                className={`p-1.5 rounded-lg border transition ${
                  urlInputOpen
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'border-[#B0B0B0] dark:border-[#4A505C] bg-white dark:bg-[#2A2E36]'
                }`}
                title="GIF-Link direkt einfuegen"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                aria-label="GIF-Auswahl schliessen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Anbieter-Tabs wenn 2+ Quellen verfuegbar sind (z. B. KLIPY | GIPHY | Stall & Cloud) */}
          {availableProviders.length > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {availableProviders.map((prov) => {
                const isActive =
                  selectedProvider === prov.id ||
                  (selectedProvider === 'auto' && activeProvider === prov.id);
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => setSelectedProvider(prov.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 transition border ${
                      isActive
                        ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                        : 'bg-white/80 dark:bg-[#262A32] border-[#BDBDBD] dark:border-[#424854] text-[#333333] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {prov.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Suchfeld */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#666666] dark:text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#444A54] bg-white dark:bg-[#282C34] pl-8 pr-8 py-1.5 text-xs outline-none focus:border-[#1473e6]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Schnell-Kategorien */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {GIF_QUICK_CATEGORIES.map((cat) => {
              const active = query.toLowerCase() === cat.query.toLowerCase();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setQuery(cat.query)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition ${
                    active
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-white dark:bg-[#2A2E36] border-[#C4C4C4] dark:border-[#444A54]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {urlInputOpen && (
            <form onSubmit={handleSubmitCustomUrl} className="flex items-center gap-1.5 pt-1">
              <input
                type="url"
                required
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://.../beispiel.gif"
                className="flex-1 rounded-lg border border-[#B8B8B8] dark:border-[#444A54] bg-white dark:bg-[#282C34] px-2.5 py-1.5 text-xs outline-none focus:border-[#1473e6]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#1473e6] text-white px-3 py-1.5 text-xs font-bold shrink-0"
              >
                Senden
              </button>
            </form>
          )}
        </div>

        {/* GIF Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 font-semibold">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 gap-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="aspect-[16/9] rounded-xl bg-black/10 dark:bg-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-xs opacity-75">
              Keine GIFs fuer „{query}“ gefunden. Tipp: Wechsle oben den Anbieter oder lade ein eigenes .gif hoch!
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {items.map((gif) => (
                <button
                  key={gif.id}
                  type="button"
                  onClick={() => onSelectGif(gif.url, gif.title)}
                  title={gif.title}
                  className="group relative aspect-[16/9] rounded-xl overflow-hidden border-2 border-transparent hover:border-[#1473e6] bg-[#1B1E23] shadow-sm transition active:scale-[0.97]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gif.previewUrl}
                    alt={gif.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  {gif.source !== 'builtin' && (
                    <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100 transition">
                      {gif.title}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quellen- & Attribution-Fusszeile */}
        <div className="px-3 py-1.5 bg-[#DFDFDF] dark:bg-[#1B1E23] border-t border-[#C4C4C4] dark:border-[#363B44] text-[10px] text-[#5A5A5A] dark:text-[#9CA3AF] flex items-center justify-between gap-2 shrink-0">
          <span>
            {activeProvider === 'klipy'
              ? 'Powered by KLIPY'
              : activeProvider === 'giphy'
              ? 'Powered by GIPHY'
              : activeProvider === 'humorapi'
              ? 'Powered by HumorAPI'
              : activeProvider === 'tenor'
              ? 'Live-GIFs (Tenor-kompatibel)'
              : `${activeProviderLabel} • 100 % selbst gehostet`}
          </span>
          {isAdmin && !hasExternalApi && (
            <span className="font-semibold text-[#1473e6] dark:text-[#60A5FA] truncate">
              API-Keys unter Admin → GIF-APIs
            </span>
          )}
        </div>
      </div>
    </>
  );
}
