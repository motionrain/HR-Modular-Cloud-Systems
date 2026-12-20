import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import {
  deleteNodeRecursive,
  getNodeAccess,
  hasAtLeastPermission,
  moveNodeToTarget,
} from '@/lib/access';
import { GLOBAL_FOLDER_ROOT_ID } from '@/lib/global-folder';
import { ADMIN_VAULT_ROOT_ID, isAdminVaultNode } from '@/lib/admin-vault';
import { CloudNode } from '@/types';

export const dynamic = 'force-dynamic';

const batchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('move'),
    ids: z.array(z.string().min(1)).min(1).max(300),
    targetParentId: z.string().nullable(),
  }),
  z.object({
    action: z.literal('delete'),
    ids: z.array(z.string().min(1)).min(1).max(300),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Batch-Anfrage' },
        { status: 400 }
      );
    }

    const uniqueIds = Array.from(new Set(parsed.data.ids));
    const accessibleNodes: CloudNode[] = [];
    const errors: string[] = [];

    for (const id of uniqueIds) {
      if (id === GLOBAL_FOLDER_ROOT_ID || id === ADMIN_VAULT_ROOT_ID) {
        errors.push('Geschuetzter System-Ordner uebersprungen.');
        continue;
      }
      const { node, permission } = await getNodeAccess(user._id, user.role, id);
      if (!node || !hasAtLeastPermission(permission, 'edit')) {
        errors.push('Keine Berechtigung fuer mindestens ein Element.');
        continue;
      }
      accessibleNodes.push(node);
    }

    if (accessibleNodes.length === 0) {
      return NextResponse.json(
        { error: errors[0] || 'Keine bearbeitbaren Elemente gefunden.' },
        { status: 403 }
      );
    }

    const accessibleIdSet = new Set(accessibleNodes.map((n) => n._id));
    // Verschachtelte Kind-Elemente ueberspringen, wenn ihr Elternordner ebenfalls ausgewaehlt ist
    const topNodes = accessibleNodes.filter(
      (n) => !(n.ancestors || []).some((ancId) => accessibleIdSet.has(ancId))
    );

    if (parsed.data.action === 'delete') {
      let deletedCount = 0;
      const { financeEntries } = await getCollections();

      for (const node of topNodes) {
        try {
          await deleteNodeRecursive(node);
          if (isAdminVaultNode(node)) {
            await financeEntries.updateMany(
              { attachmentNodeId: node._id },
              {
                $set: {
                  attachmentNodeId: null,
                  attachmentNodeName: null,
                  attachmentIsAdminVault: false,
                },
              }
            );
          }
          deletedCount += 1;
        } catch {
          errors.push(`„${node.name}“ konnte nicht geloescht werden.`);
        }
      }

      return NextResponse.json({
        ok: true,
        action: 'delete',
        deletedCount,
        skippedCount: uniqueIds.length - deletedCount,
        errors,
      });
    }

    // action === 'move'
    let movedCount = 0;
    let unchangedCount = 0;
    const renamedItems: Array<{ from: string; to: string }> = [];

    for (const node of topNodes) {
      const res = await moveNodeToTarget({
        userId: user._id,
        userRole: user.role,
        userPermissions: user.permissions,
        node,
        targetParentId: parsed.data.targetParentId,
      });
      if (!res.ok) {
        errors.push(res.error || `„${node.name}“ konnte nicht verschoben werden.`);
      } else if (res.moved) {
        movedCount += 1;
        if (res.renamedTo) {
          renamedItems.push({ from: node.name, to: res.renamedTo });
        }
      } else {
        unchangedCount += 1;
      }
    }

    if (movedCount === 0 && unchangedCount === 0 && errors.length > 0) {
      return NextResponse.json({ error: errors[0], errors }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      action: 'move',
      movedCount,
      unchangedCount,
      renamedItems,
      errors,
    });
  } catch (err) {
    console.error('POST /api/files/batch error:', err);
    return NextResponse.json(
      { error: 'Batch-Aktion fehlgeschlagen.' },
      { status: 500 }
    );
  }
}
