import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { getCollections } from '@/lib/db';
import { getPluginById } from '@/lib/plugins';

const toggleSchema = z.object({
  enabled: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManagePlugins) {
      return NextResponse.json({ error: 'Keine Berechtigung zur Plugin-Verwaltung' }, { status: 403 });
    }

    const { id } = await context.params;
    const plugin = await getPluginById(id);
    if (!plugin) {
      return NextResponse.json({ error: 'Plugin nicht gefunden' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltiger Statuswert' }, { status: 400 });
    }

    const { pluginStates } = await getCollections();
    await pluginStates.updateOne(
      { _id: plugin.id },
      { $set: { enabled: parsed.data.enabled, updatedAt: new Date().toISOString() } },
      { upsert: true }
    );

    return NextResponse.json({ ok: true, id: plugin.id, enabled: parsed.data.enabled });
  } catch (err) {
    console.error('PATCH /api/plugins/[id] error:', err);
    return NextResponse.json({ error: 'Plugin-Status konnte nicht gespeichert werden' }, { status: 500 });
  }
}
