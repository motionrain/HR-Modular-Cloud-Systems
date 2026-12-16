import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getGlobalFolderSettings, GLOBAL_FOLDER_ROOT_ID } from '@/lib/global-folder';
import { isAdminVaultNode } from '@/lib/admin-vault';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const { nodes, shares } = await getCollections();
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const myFilter: Record<string, unknown> = { ownerId: user._id, type: 'file' };
    if (q) myFilter.name = { $regex: escaped, $options: 'i' };

    const ownFiles = await nodes.find(myFilter).sort({ updatedAt: -1 }).limit(50).toArray();

    // Globaler Ordner Dateien (falls aktiviert)
    const globalCfg = await getGlobalFolderSettings();
    let globalFiles: typeof ownFiles = [];
    if (globalCfg.enabled) {
      const gFilter: Record<string, unknown> = { ancestors: GLOBAL_FOLDER_ROOT_ID, type: 'file' };
      if (q) gFilter.name = { $regex: escaped, $options: 'i' };
      globalFiles = await nodes.find(gFilter).sort({ updatedAt: -1 }).limit(40).toArray();
    }

    // Intern geteilte Dateien
    const incomingShares = await shares
      .find({ type: 'internal', targetUserId: user._id })
      .toArray();
    const sharedIds = incomingShares.map((s) => s.nodeId);

    const sharedFilter: Record<string, unknown> = {
      _id: { $in: sharedIds },
      type: 'file',
    };
    if (q) sharedFilter.name = { $regex: escaped, $options: 'i' };

    const sharedFiles =
      sharedIds.length > 0
        ? await nodes.find(sharedFilter).sort({ updatedAt: -1 }).limit(25).toArray()
        : [];

    const seen = new Set<string>();
    const combined: Array<{
      _id: string;
      name: string;
      size: number;
      mimeType: string;
      updatedAt: string;
      isOwn: boolean;
      isGlobal?: boolean;
    }> = [];

    for (const f of ownFiles) {
      if (isAdminVaultNode(f)) continue;
      seen.add(f._id);
      combined.push({ _id: f._id, name: f.name, size: f.size, mimeType: f.mimeType, updatedAt: f.updatedAt, isOwn: true });
    }
    for (const f of globalFiles) {
      if (isAdminVaultNode(f) || seen.has(f._id)) continue;
      seen.add(f._id);
      combined.push({ _id: f._id, name: f.name, size: f.size, mimeType: f.mimeType, updatedAt: f.updatedAt, isOwn: false, isGlobal: true });
    }
    for (const f of sharedFiles) {
      if (isAdminVaultNode(f) || seen.has(f._id)) continue;
      seen.add(f._id);
      combined.push({ _id: f._id, name: f.name, size: f.size, mimeType: f.mimeType, updatedAt: f.updatedAt, isOwn: false });
    }

    return NextResponse.json({ files: combined });
  } catch (err) {
    console.error('GET /api/chat/files error:', err);
    return NextResponse.json({ error: 'Dateiliste konnte nicht geladen werden' }, { status: 500 });
  }
}
