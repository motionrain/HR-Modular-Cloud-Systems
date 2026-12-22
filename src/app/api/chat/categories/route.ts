import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  createChatCategory,
  deleteChatCategory,
  getChatCategories,
  renameChatCategory,
  reorderChatCategories,
} from '@/lib/chat-categories';
import { publishRealtimeEvent } from '@/lib/realtime';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  name: z.string().trim().min(2, 'Kategoriename muss mindestens 2 Zeichen haben').max(48),
});

const patchSchema = z.union([
  z.object({
    id: z.string().min(1),
    name: z.string().trim().min(2, 'Kategoriename muss mindestens 2 Zeichen haben').max(48),
  }),
  z.object({
    orderedIds: z.array(z.string().min(1)).min(1).max(60),
  }),
]);

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin' && !user.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }
    const categories = await getChatCategories();
    return NextResponse.json(
      { categories },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/chat/categories error:', err);
    return NextResponse.json({ error: 'Kategorien konnten nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageGlobalChannels) {
      return NextResponse.json(
        { error: 'Nur Admins oder Benutzer mit Kanal-Recht dürfen Kategorien anlegen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültiger Kategoriename' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const { category, categories } = await createChatCategory(parsed.data.name, actorName);
    publishRealtimeEvent({ topic: 'chat', action: 'categories_updated', actorId: user._id });
    return NextResponse.json({ category, categories }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Kategorie konnte nicht erstellt werden.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageGlobalChannels) {
      return NextResponse.json(
        { error: 'Keine Berechtigung zum Bearbeiten von Kategorien.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Ungültige Kategorie-Änderungsdaten' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const categories =
      'orderedIds' in parsed.data
        ? await reorderChatCategories(parsed.data.orderedIds, actorName)
        : await renameChatCategory(parsed.data.id, parsed.data.name, actorName);

    publishRealtimeEvent({ topic: 'chat', action: 'categories_updated', actorId: user._id });
    return NextResponse.json({ categories });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Kategorie konnte nicht aktualisiert werden.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageGlobalChannels) {
      return NextResponse.json(
        { error: 'Keine Berechtigung zum Löschen von Kategorien.' },
        { status: 403 }
      );
    }

    const id = new URL(req.url).searchParams.get('id')?.trim() || '';
    if (!id) return NextResponse.json({ error: 'Kategorie-ID fehlt' }, { status: 400 });

    const actorName = user.profile.displayName || user.username;
    const categories = await deleteChatCategory(id, actorName);

    // Kanäle dieser Kategorie bleiben erhalten und rutschen einfach in "Ohne Kategorie"
    const { channels } = await getCollections();
    await channels.updateMany({ categoryId: id }, { $set: { categoryId: null } });

    publishRealtimeEvent({ topic: 'chat', action: 'categories_updated', actorId: user._id });
    return NextResponse.json({ ok: true, categories });
  } catch (err) {
    console.error('DELETE /api/chat/categories error:', err);
    return NextResponse.json(
      { error: 'Kategorie konnte nicht gelöscht werden.' },
      { status: 500 }
    );
  }
}
