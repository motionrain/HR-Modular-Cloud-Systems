import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  checkAndNotifyDeployEvents,
  clearFailedDeployMarker,
  ensureDeployMonitorStarted,
  getLiveDeployStatus,
  saveDeployMonitorSettings,
  sendTestDeployNotification,
} from '@/lib/deploy-monitor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const putSchema = z.object({
  action: z.enum(['save_settings', 'clear_failed_sha', 'test_notification']).default('save_settings'),
  enabled: z.boolean().optional(),
  notifyAdminsPush: z.boolean().optional(),
  notifyOnStart: z.boolean().optional(),
  notifyOnSuccess: z.boolean().optional(),
  notifyOnError: z.boolean().optional(),
  chatChannelId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren können den Auto-Deploy Monitor einsehen.' },
        { status: 403 }
      );
    }

    ensureDeployMonitorStarted();
    void checkAndNotifyDeployEvents();

    const { channels } = await getCollections();
    const [status, availableChannels] = await Promise.all([
      getLiveDeployStatus(true),
      channels
        .find({ isDirect: false })
        .sort({ isPublic: -1, createdAt: 1 })
        .toArray(),
    ]);

    return NextResponse.json(
      {
        status,
        channels: availableChannels.map((c) => ({
          _id: c._id,
          name: c.name,
          isPublic: Boolean(c.isPublic),
        })),
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/admin/deploy-status error:', err);
    return NextResponse.json(
      { error: 'Auto-Deploy Status konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren dürfen den Auto-Deploy Monitor steuern.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = putSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungültige Anfrage' }, { status: 400 });
    }

    const d = parsed.data;
    const actorName = user.profile.displayName || user.username;

    if (d.action === 'clear_failed_sha') {
      const res = await clearFailedDeployMarker();
      const status = await getLiveDeployStatus(true);
      return NextResponse.json({ ok: true, cleared: res.cleared, status });
    }

    if (d.action === 'test_notification') {
      await sendTestDeployNotification(user);
      return NextResponse.json({ ok: true });
    }

    const settings = await saveDeployMonitorSettings(
      {
        enabled: d.enabled,
        notifyAdminsPush: d.notifyAdminsPush,
        notifyOnStart: d.notifyOnStart,
        notifyOnSuccess: d.notifyOnSuccess,
        notifyOnError: d.notifyOnError,
        chatChannelId: d.chatChannelId,
      },
      actorName
    );
    const status = await getLiveDeployStatus(true);
    return NextResponse.json({ ok: true, settings, status });
  } catch (err) {
    console.error('PUT /api/admin/deploy-status error:', err);
    return NextResponse.json(
      { error: 'Auto-Deploy Einstellungen konnten nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
