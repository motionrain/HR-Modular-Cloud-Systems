import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  ensureGlobalFolderRoot,
  getGlobalFolderSettings,
  GLOBAL_FOLDER_ROOT_ID,
} from '@/lib/global-folder';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';

const updateGlobalFolderSchema = z.object({
  enabled: z.boolean().optional(),
  folderName: z.string().min(2, 'Ordnername muss mindestens 2 Zeichen haben').max(80).optional(),
  description: z.string().max(240).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const [settings, eff] = await Promise.all([getGlobalFolderSettings(), getEffectivePermissionsForUser(user)]);
    let itemCount = 0;
    if (settings.enabled || eff.canAccessAdminPanel) {
      const { nodes } = await getCollections();
      itemCount = await nodes.countDocuments({ ancestors: GLOBAL_FOLDER_ROOT_ID });
    }

    return NextResponse.json({
      settings,
      rootId: GLOBAL_FOLDER_ROOT_ID,
      itemCount,
      canWrite: eff.capabilities.canWriteGlobalFolder,
      canManageSettings: eff.capabilities.canManageGlobalFolderSettings,
    });
  } catch (err) {
    console.error('GET /api/admin/global-folder error:', err);
    return NextResponse.json({ error: 'Globaler Ordner Status konnte nicht geladen werden.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageGlobalFolderSettings) {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen den Globalen Ordner freischalten oder umbenennen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updateGlobalFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Einstellungen' },
        { status: 400 }
      );
    }

    const current = await getGlobalFolderSettings();
    const now = new Date().toISOString();
    const nextSettings = {
      _id: 'global_folder' as const,
      enabled: parsed.data.enabled ?? current.enabled,
      folderName: (parsed.data.folderName ?? current.folderName).trim() || 'Globaler Ordner',
      description: (parsed.data.description ?? current.description).trim(),
      updatedAt: now,
      updatedBy: user.username,
    };

    const { systemSettings } = await getCollections();
    await systemSettings.updateOne(
      { _id: 'global_folder' },
      { $set: nextSettings },
      { upsert: true }
    );

    if (nextSettings.enabled) {
      await ensureGlobalFolderRoot(nextSettings);
    }

    await recordActivity({
      action: 'global_folder_updated',
      actor: user,
      details: nextSettings.enabled
        ? `Globaler Ordner „${nextSettings.folderName}“ wurde freigeschaltet / aktualisiert.`
        : `Globaler Ordner „${nextSettings.folderName}“ wurde deaktiviert.`,
    });

    return NextResponse.json({ settings: nextSettings, rootId: GLOBAL_FOLDER_ROOT_ID });
  } catch (err) {
    console.error('PATCH /api/admin/global-folder error:', err);
    return NextResponse.json({ error: 'Einstellung konnte nicht gespeichert werden.' }, { status: 500 });
  }
}
