import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import {
  getWorkspaceConfig,
  resetWorkspaceConfig,
  saveWorkspaceConfig,
} from '@/lib/workspace-config-server';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

const moduleIdEnum = z.enum([
  'dashboard',
  'pony',
  'files',
  'team',
  'calendar',
  'shifts',
  'finance',
  'tasks',
  'chat',
  'mail',
  'profile',
  'admin',
  'manual',
  'plugins',
  'horse-skills',
]);

const menuItemSchema = z.object({
  id: moduleIdEnum,
  label: z.string().min(1).max(48),
  shortLabel: z.string().min(1).max(24),
  mobileTitle: z.string().min(1).max(36),
  visible: z.boolean(),
  order: z.number().int().min(0).max(50),
  pinToMobileBar: z.boolean(),
});

const putWorkspaceSchema = z.object({
  reset: z.boolean().optional().default(false),
  presetId: z.string().max(40).nullable().optional(),
  defaultModule: moduleIdEnum.optional(),
  menuItems: z.array(menuItemSchema).max(30).optional(),
  texts: z.record(z.string(), z.string().max(160)).optional(),
});

export async function GET() {
  try {
    const [user, config] = await Promise.all([
      getCurrentUser().catch(() => null),
      getWorkspaceConfig(),
    ]);

    const safeConfig = user ? config : { ...config, updatedBy: null };

    return NextResponse.json(
      {
        config: safeConfig,
        canEdit: user?.role === 'admin',
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/admin/workspace error:', err);
    return NextResponse.json(
      { error: 'Workspace-Konfiguration konnte nicht geladen werden.' },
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
        { error: 'Nur Administratoren duerfen Menue, Buttons und Ueberschriften anpassen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = putWorkspaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Menue- oder Textdaten' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const saved = parsed.data.reset
      ? await resetWorkspaceConfig(actorName)
      : await saveWorkspaceConfig(
          {
            presetId: parsed.data.presetId ?? null,
            defaultModule: parsed.data.defaultModule,
            menuItems: parsed.data.menuItems,
            texts: parsed.data.texts as unknown as import('@/types').WorkspaceTextOverrides,
          },
          actorName
        );

    await recordActivity({
      action: 'workspace_branding_updated',
      actor: user,
      details: parsed.data.reset
        ? 'Menue, Buttons und Ueberschriften auf Ponyhof-Standard zurueckgesetzt.'
        : `Workspace-Menue & Bezeichnungen aktualisiert („${saved.texts.appName}“, Startseite: ${saved.defaultModule}).`,
    });

    publishRealtimeEvent({
      topic: 'workspace',
      action: 'updated',
      actorId: user._id,
    });

    return NextResponse.json({ config: saved });
  } catch (err) {
    console.error('PUT /api/admin/workspace error:', err);
    return NextResponse.json(
      { error: 'Workspace-Konfiguration konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
