import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getNodeAccess } from '@/lib/access';
import { getPluginById } from '@/lib/plugins';
import { getFileDiskPath } from '@/lib/storage';

const invokeSchema = z.object({
  action: z.string().min(1).max(60),
  nodeId: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
});

const MAX_INLINE_PLUGIN_BYTES = 10 * 1024 * 1024; // 10 MB fuer direkte Microservice-Analyse

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const plugin = await getPluginById(id);
    if (!plugin) {
      return NextResponse.json({ error: 'Plugin nicht gefunden' }, { status: 404 });
    }
    if (!plugin.enabled) {
      return NextResponse.json({ error: `Plugin „${plugin.name}“ ist deaktiviert.` }, { status: 403 });
    }

    const body = await req.json();
    const parsed = invokeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Plugin-Anfrage' }, { status: 400 });
    }

    const cleanAction = parsed.data.action.replace(/[^a-zA-Z0-9/_-]/g, '');
    const payload: Record<string, unknown> = {
      requestedBy: user.username,
      requestedAt: new Date().toISOString(),
      params: parsed.data.params || {},
    };

    if (parsed.data.nodeId) {
      const { node, permission } = await getNodeAccess(user._id, user.role, parsed.data.nodeId);
      if (!node || !permission || node.type !== 'file' || !node.storageKey) {
        return NextResponse.json({ error: 'Datei nicht gefunden oder kein Zugriff' }, { status: 404 });
      }
      if (node.size > MAX_INLINE_PLUGIN_BYTES) {
        return NextResponse.json(
          { error: 'Datei ist groesser als 10 MB (Limit fuer direkte Plugin-Analyse).' },
          { status: 413 }
        );
      }
      const diskPath = getFileDiskPath(node.storageKey);
      const buf = await fs.readFile(diskPath);
      payload.file = {
        id: node._id,
        name: node.name,
        mimeType: node.mimeType,
        size: node.size,
        version: node.version,
        contentBase64: buf.toString('base64'),
      };
    }

    if (plugin.runtime === 'nextjs') {
      return NextResponse.json({
        plugin: plugin.id,
        runtime: 'nextjs',
        result: {
          status: 'ok',
          message: `Natives Next.js-Modul „${plugin.name}“ erfolgreich angesprochen.`,
          action: cleanAction,
          receivedFile: payload.file ? (payload.file as { name: string }).name : null,
        },
      });
    }

    if (!plugin.serviceUrl) {
      return NextResponse.json({ error: 'Fuer dieses Plugin ist keine Service-URL hinterlegt.' }, { status: 400 });
    }

    const targetUrl = `${plugin.serviceUrl}/${cleanAction.replace(/^\/+/, '')}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const text = await res.text();
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        // Klartext zurueckgeben
      }

      if (!res.ok) {
        return NextResponse.json(
          { error: `Plugin-Service meldete HTTP ${res.status}`, details: data },
          { status: 502 }
        );
      }

      return NextResponse.json({
        plugin: plugin.id,
        runtime: plugin.runtime,
        result: data,
      });
    } catch {
      return NextResponse.json(
        {
          error: `Plugin-Dienst unter ${plugin.serviceUrl} ist nicht erreichbar. Ist der ${plugin.runtime.toUpperCase()}-Service gestartet?`,
        },
        { status: 503 }
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    console.error('POST /api/plugins/[id]/invoke error:', err);
    return NextResponse.json({ error: 'Plugin-Aufruf fehlgeschlagen' }, { status: 500 });
  }
}
