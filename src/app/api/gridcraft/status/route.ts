import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getPluginById, inspectGridCraftBundle } from '@/lib/plugins';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const [bundle, plugin] = await Promise.all([
    inspectGridCraftBundle(),
    getPluginById('gridcraft-web'),
  ]);

  return NextResponse.json({
    enabled: plugin ? plugin.enabled : true,
    ...bundle,
    authorName: user.profile.displayName || user.username,
  });
}
