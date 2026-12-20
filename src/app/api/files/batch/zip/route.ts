import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import {
  createMultiNodesZipBuffer,
  getNodeAccess,
  hasAtLeastPermission,
  sanitizeFileName,
} from '@/lib/access';
import { CloudNode } from '@/types';

export const dynamic = 'force-dynamic';

const zipSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(300),
  archiveName: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = zipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Bitte waehle mindestens eine Datei oder einen Ordner aus.' },
        { status: 400 }
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.ids));
    const allowedNodes: CloudNode[] = [];

    for (const id of uniqueIds) {
      const { node, permission } = await getNodeAccess(user._id, user.role, id);
      if (node && hasAtLeastPermission(permission, 'download')) {
        allowedNodes.push(node);
      }
    }

    if (allowedNodes.length === 0) {
      return NextResponse.json(
        { error: 'Keine herunterladbaren Dateien ausgewaehlt (oder fehlende Berechtigung).' },
        { status: 403 }
      );
    }

    const { buffer } = await createMultiNodesZipBuffer(allowedNodes);
    const defaultBase =
      allowedNodes.length === 1
        ? allowedNodes[0].name.replace(/\.[^.]+$/, '') || 'HR-Cloud-Auswahl'
        : `HR-Cloud-Auswahl_${new Date().toISOString().slice(0, 10)}`;
    const cleanBase = sanitizeFileName(parsed.data.archiveName || defaultBase) || 'HR-Cloud-Auswahl';
    const zipFilename = cleanBase.toLowerCase().endsWith('.zip') ? cleanBase : `${cleanBase}.zip`;
    const encodedName = encodeURIComponent(zipFilename);

    const zipStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(buffer));
        controller.close();
      },
    });

    return new NextResponse(zipStream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('POST /api/files/batch/zip error:', err);
    const message = err instanceof Error ? err.message : 'ZIP-Erstellung fehlgeschlagen.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
