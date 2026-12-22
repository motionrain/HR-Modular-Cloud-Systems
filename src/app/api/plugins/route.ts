import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { checkPluginHealth, discoverPlugins } from '@/lib/plugins';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const includeHealth = searchParams.get('health') !== '0';

    const plugins = await discoverPlugins();
    const enriched = await Promise.all(
      plugins.map(async (plugin) => ({
        ...plugin,
        health: includeHealth ? await checkPluginHealth(plugin) : undefined,
      }))
    );

    return NextResponse.json({
      plugins: enriched,
      canManage: (await getEffectivePermissionsForUser(user)).capabilities.canManagePlugins,
    });
  } catch (err) {
    console.error('GET /api/plugins error:', err);
    return NextResponse.json({ error: 'Plugins konnten nicht geladen werden' }, { status: 500 });
  }
}
