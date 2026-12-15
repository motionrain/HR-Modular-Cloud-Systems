import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { BUILTIN_ANIMATED_STICKERS } from '@/lib/chat-gifs';
import { GLOBAL_FOLDER_OWNER_ID } from '@/lib/global-folder';

export const dynamic = 'force-dynamic';

export interface ChatGifItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  source: 'tenor' | 'giphy' | 'cloud' | 'builtin';
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const qLower = q.toLowerCase();

    const tenorKey = (process.env.TENOR_API_KEY || '').trim();
    const giphyKey = (process.env.GIPHY_API_KEY || '').trim();

    const externalItems: ChatGifItem[] = [];
    let provider: 'tenor' | 'giphy' | 'builtin' = 'builtin';

    // 1. Optional: Google Tenor v2 API (wenn TENOR_API_KEY in .env.local hinterlegt ist)
    if (tenorKey) {
      try {
        const endpoint = q
          ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}&key=${encodeURIComponent(tenorKey)}&limit=24&locale=de_DE&contentfilter=medium&media_filter=gif,tinygif`
          : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(tenorKey)}&limit=24&locale=de_DE&contentfilter=medium&media_filter=gif,tinygif`;
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const json = await res.json();
          const results = Array.isArray(json.results) ? json.results : [];
          for (const r of results) {
            const fullUrl = r?.media_formats?.gif?.url || r?.media_formats?.tinygif?.url;
            const prevUrl = r?.media_formats?.tinygif?.url || fullUrl;
            if (fullUrl) {
              externalItems.push({
                id: `tenor_${r.id}`,
                title: r.content_description || r.title || 'GIF',
                url: fullUrl,
                previewUrl: prevUrl,
                source: 'tenor',
              });
            }
          }
          if (externalItems.length > 0) provider = 'tenor';
        }
      } catch {
        // Fallback auf lokale GIFs
      }
    }

    // 2. Optional: GIPHY API (wenn GIPHY_API_KEY in .env.local hinterlegt ist)
    if (externalItems.length === 0 && giphyKey) {
      try {
        const endpoint = q
          ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(q)}&limit=24&rating=g&lang=de`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(giphyKey)}&limit=24&rating=g`;
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const json = await res.json();
          const results = Array.isArray(json.data) ? json.data : [];
          for (const r of results) {
            const fullUrl = r?.images?.downsized?.url || r?.images?.original?.url;
            const prevUrl = r?.images?.fixed_width_small?.url || r?.images?.fixed_width?.url || fullUrl;
            if (fullUrl) {
              externalItems.push({
                id: `giphy_${r.id}`,
                title: r.title || 'GIF',
                url: fullUrl,
                previewUrl: prevUrl,
                source: 'giphy',
              });
            }
          }
          if (externalItems.length > 0) provider = 'giphy';
        }
      } catch {
        // Fallback auf lokale GIFs
      }
    }

    // 3. Hochgeladene eigene .gif-Dateien aus Cloud / Globalem Ordner
    const cloudItems: ChatGifItem[] = [];
    try {
      const { nodes } = await getCollections();
      const gifNodes = await nodes
        .find({
          type: 'file',
          mimeType: 'image/gif',
          ownerId: { $in: [user._id, GLOBAL_FOLDER_OWNER_ID] },
        })
        .sort({ updatedAt: -1 })
        .limit(30)
        .toArray();

      for (const n of gifNodes) {
        if (qLower && !n.name.toLowerCase().includes(qLower)) continue;
        const url = `/api/files/${encodeURIComponent(n._id)}/download?inline=1`;
        cloudItems.push({
          id: `cloud_${n._id}`,
          title: n.name.replace(/\.gif$/i, ''),
          url,
          previewUrl: url,
          source: 'cloud',
        });
      }
    } catch {
      // ignore
    }

    // 4. Eingebaute animierte Pony- & Reaktions-GIFs (immer 100 % verfuegbar & kindgerecht!)
    const builtinItems: ChatGifItem[] = BUILTIN_ANIMATED_STICKERS.filter((s) => {
      if (!qLower) return true;
      const hay = `${s.title} ${s.caption} ${s.category} ${s.tags.join(' ')}`.toLowerCase();
      return hay.includes(qLower);
    }).map((s) => {
      const url = `/api/chat/gifs/sticker/${encodeURIComponent(s.id)}`;
      return {
        id: `builtin_${s.id}`,
        title: s.title,
        url,
        previewUrl: url,
        source: 'builtin',
      };
    });

    const items =
      externalItems.length > 0
        ? [...externalItems, ...cloudItems, ...builtinItems.slice(0, 8)]
        : [...cloudItems, ...builtinItems];

    return NextResponse.json(
      {
        items,
        provider,
        hasExternalApi: Boolean(tenorKey || giphyKey),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/chat/gifs error:', err);
    return NextResponse.json({ error: 'GIFs konnten nicht geladen werden.' }, { status: 500 });
  }
}
