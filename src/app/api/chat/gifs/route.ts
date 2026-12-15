import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { BUILTIN_ANIMATED_STICKERS } from '@/lib/chat-gifs';
import { GLOBAL_FOLDER_OWNER_ID } from '@/lib/global-folder';
import {
  ChatGifItem,
  fetchGifsFromProvider,
  resolveActiveGifProviders,
} from '@/lib/gif-settings';
import { GifProviderId } from '@/types';

export const dynamic = 'force-dynamic';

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
    const requestedProvider = (searchParams.get('provider') || 'auto').trim().toLowerCase();

    const { doc, activeProviders } = await resolveActiveGifProviders();

    const availableProviders: Array<{ id: GifProviderId | 'local'; label: string }> = [
      ...activeProviders.map((p) => ({ id: p.id, label: p.name })),
    ];
    if (doc.includeCloudAndBuiltin || availableProviders.length === 0) {
      availableProviders.push({ id: 'local', label: 'Stall & Cloud' });
    }

    // Lokale Cloud-GIFs & animierte Stall-Sticker vorbereiten
    const loadLocalItems = async (): Promise<ChatGifItem[]> => {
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

      return [...cloudItems, ...builtinItems];
    };

    // Wenn Nutzer explizit "Stall & Cloud" gewaehlt hat oder keine externe API aktiv ist
    if (requestedProvider === 'local' || activeProviders.length === 0) {
      const localItems = await loadLocalItems();
      return NextResponse.json(
        {
          items: localItems,
          provider: 'local',
          providerLabel: 'Stall & Cloud',
          availableProviders,
          hasExternalApi: activeProviders.length > 0,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Gezielter Anbieter ODER automatische Fallback-Kette (bevorzugter Anbieter zuerst)
    const providersToTry =
      requestedProvider !== 'auto'
        ? activeProviders.filter((p) => p.id === requestedProvider)
        : activeProviders;

    const tryList = providersToTry.length > 0 ? providersToTry : activeProviders;

    for (const prov of tryList) {
      const res = await fetchGifsFromProvider({
        provider: prov,
        query: q,
        contentFilter: doc.contentFilter,
        limit: 24,
        customerId: user._id,
      });
      if (!res.error && (res.items.length > 0 || requestedProvider !== 'auto')) {
        return NextResponse.json(
          {
            items: res.items,
            provider: prov.id,
            providerLabel: prov.name,
            availableProviders,
            hasExternalApi: true,
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    // Fallback auf lokale Stall-/Cloud-GIFs falls externe APIs gerade nicht antworten
    const fallbackLocal = await loadLocalItems();
    return NextResponse.json(
      {
        items: fallbackLocal,
        provider: 'local',
        providerLabel: 'Stall & Cloud (Fallback)',
        availableProviders,
        hasExternalApi: activeProviders.length > 0,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/chat/gifs error:', err);
    return NextResponse.json({ error: 'GIFs konnten nicht geladen werden.' }, { status: 500 });
  }
}
