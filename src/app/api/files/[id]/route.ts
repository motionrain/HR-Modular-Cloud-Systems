import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { GLOBAL_FOLDER_ROOT_ID } from '@/lib/global-folder';
import { ADMIN_VAULT_ROOT_ID, isAdminVaultNode } from '@/lib/admin-vault';
import {
  deleteNodeRecursive,
  getNodeAccess,
  hasAtLeastPermission,
  sanitizeFileName,
} from '@/lib/access';

const patchNodeSchema = z.object({
  name: z.string().min(1).max(180).optional(),
  parentId: z.string().nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { id } = await context.params;
  const { node, permission } = await getNodeAccess(user._id, user.role, id);
  if (!node || !permission) {
    return NextResponse.json({ error: 'Nicht gefunden oder kein Zugriff' }, { status: 404 });
  }

  return NextResponse.json({ node, permission });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    if (id === GLOBAL_FOLDER_ROOT_ID) {
      return NextResponse.json({ error: 'Der Globale Ordner wird im Admin-Panel verwaltet.' }, { status: 403 });
    }
    if (id === ADMIN_VAULT_ROOT_ID) {
      return NextResponse.json({ error: 'Der Admin-Tresor Root-Ordner ist geschuetzt.' }, { status: 403 });
    }
    const { node, permission } = await getNodeAccess(user._id, user.role, id);
    if (!node || !hasAtLeastPermission(permission, 'edit')) {
      return NextResponse.json({ error: 'Keine Berechtigung zum Bearbeiten' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Eingabedaten' }, { status: 400 });
    }

    const { nodes, shares } = await getCollections();
    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };

    if (parsed.data.name !== undefined) {
      const cleanName = sanitizeFileName(parsed.data.name);
      if (!cleanName) {
        return NextResponse.json({ error: 'Name darf nicht leer sein' }, { status: 400 });
      }
      updates.name = cleanName;
      await shares.updateMany({ nodeId: node._id }, { $set: { nodeName: cleanName } });
    }

    if (parsed.data.parentId !== undefined && parsed.data.parentId !== node.parentId) {
      const targetParentId = parsed.data.parentId;
      let newAncestors: string[] = [];

      if (targetParentId) {
        if (targetParentId === node._id) {
          return NextResponse.json({ error: 'Ordner kann nicht in sich selbst verschoben werden.' }, { status: 400 });
        }
        const targetAccess = await getNodeAccess(user._id, user.role, targetParentId);
        if (!targetAccess.node || targetAccess.node.type !== 'folder' || !hasAtLeastPermission(targetAccess.permission, 'edit')) {
          return NextResponse.json({ error: 'Zielordner ungueltig oder keine Schreibrechte' }, { status: 403 });
        }
        if ((targetAccess.node.ancestors || []).includes(node._id)) {
          return NextResponse.json({ error: 'Ordner kann nicht in einen eigenen Unterordner verschoben werden.' }, { status: 400 });
        }
        newAncestors = [...(targetAccess.node.ancestors || []), targetAccess.node._id];
      }

      const oldPrefix = [...(node.ancestors || []), node._id];
      const newPrefix = [...newAncestors, node._id];
      updates.parentId = targetParentId;
      updates.ancestors = newAncestors;

      if (node.type === 'folder') {
        const descendants = await nodes.find({ ancestors: node._id }).toArray();
        for (const desc of descendants) {
          const idx = desc.ancestors.indexOf(node._id);
          const tail = idx >= 0 ? desc.ancestors.slice(idx + 1) : [];
          await nodes.updateOne(
            { _id: desc._id },
            { $set: { ancestors: [...newPrefix, ...tail], updatedAt: updates.updatedAt as string } }
          );
        }
        void oldPrefix;
      }
    }

    await nodes.updateOne({ _id: node._id }, { $set: updates });
    const updated = await nodes.findOne({ _id: node._id });
    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('PATCH /api/files/[id] error:', err);
    return NextResponse.json({ error: 'Aenderung fehlgeschlagen' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    if (id === GLOBAL_FOLDER_ROOT_ID) {
      return NextResponse.json({ error: 'Der Globale Ordner kann nur im Admin-Panel deaktiviert werden.' }, { status: 403 });
    }
    if (id === ADMIN_VAULT_ROOT_ID) {
      return NextResponse.json({ error: 'Der Admin-Tresor Root-Ordner kann nicht geloescht werden.' }, { status: 403 });
    }
    const { node, permission } = await getNodeAccess(user._id, user.role, id);
    if (!node || !hasAtLeastPermission(permission, 'edit')) {
      return NextResponse.json({ error: 'Keine Loeschberechtigung' }, { status: 403 });
    }

    await deleteNodeRecursive(node);
    if (isAdminVaultNode(node)) {
      const { financeEntries } = await getCollections();
      await financeEntries.updateMany(
        { attachmentNodeId: node._id },
        { $set: { attachmentNodeId: null, attachmentNodeName: null, attachmentIsAdminVault: false } }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/files/[id] error:', err);
    return NextResponse.json({ error: 'Loeschen fehlgeschlagen' }, { status: 500 });
  }
}
