import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ShareRecord } from '@/types';
import { isAdminVaultNode } from '@/lib/admin-vault';

const createShareSchema = z.object({
  nodeId: z.string().min(1),
  type: z.enum(['internal', 'public']),
  permission: z.enum(['view', 'download', 'edit']).default('download'),
  targetUserId: z.string().optional(),
  password: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
});

function sanitizeShare(share: ShareRecord) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...rest } = share;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get('nodeId');
    const { shares, nodes } = await getCollections();

    if (nodeId) {
      const node = await nodes.findOne({ _id: nodeId });
      if (!node) return NextResponse.json({ error: 'Element nicht gefunden' }, { status: 404 });
      if (node.ownerId !== user._id && user.role !== 'admin') {
        return NextResponse.json({ error: 'Nur der Eigentuemer kann Freigaben verwalten' }, { status: 403 });
      }
      const list = await shares.find({ nodeId }).sort({ createdAt: -1 }).toArray();
      return NextResponse.json({ shares: list.map(sanitizeShare) });
    }

    const myShares = await shares
      .find({ ownerId: user._id })
      .sort({ createdAt: -1 })
      .toArray();
    return NextResponse.json({ shares: myShares.map(sanitizeShare) });
  } catch (err) {
    console.error('GET /api/shares error:', err);
    return NextResponse.json({ error: 'Freigaben konnten nicht geladen werden' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createShareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Freigabedaten' }, { status: 400 });
    }

    const { nodeId, type, permission, targetUserId, password, expiresAt } = parsed.data;
    const { nodes, users, shares } = await getCollections();

    const node = await nodes.findOne({ _id: nodeId });
    if (!node) return NextResponse.json({ error: 'Datei/Ordner nicht gefunden' }, { status: 404 });
    if (isAdminVaultNode(node)) {
      return NextResponse.json(
        { error: 'Dateien und Ordner aus dem Admin-Tresor koennen aus Sicherheitsgruenden nicht geteilt werden.' },
        { status: 403 }
      );
    }
    if (node.ownerId !== user._id && user.role !== 'admin') {
      return NextResponse.json({ error: 'Nur Eigentuemer oder Admins duerfen teilen' }, { status: 403 });
    }

    const now = new Date().toISOString();

    if (type === 'internal') {
      if (user.role !== 'admin' && !user.permissions.canShareInternal) {
        return NextResponse.json({ error: 'Keine Berechtigung fuer interne Freigaben' }, { status: 403 });
      }
      if (!targetUserId) {
        return NextResponse.json({ error: 'Bitte Zielbenutzer auswaehlen' }, { status: 400 });
      }
      const targetUser = await users.findOne({ _id: targetUserId, active: true });
      if (!targetUser) {
        return NextResponse.json({ error: 'Zielbenutzer nicht gefunden' }, { status: 404 });
      }
      if (targetUser._id === node.ownerId) {
        return NextResponse.json({ error: 'Der Eigentuemer hat bereits Vollzugriff.' }, { status: 400 });
      }

      const existing = await shares.findOne({
        nodeId: node._id,
        type: 'internal',
        targetUserId: targetUser._id,
      });

      if (existing) {
        await shares.updateOne(
          { _id: existing._id },
          { $set: { permission, expiresAt: expiresAt || null } }
        );
        const updated = await shares.findOne({ _id: existing._id });
        return NextResponse.json({ share: sanitizeShare(updated!) });
      }

      const newShare: ShareRecord = {
        _id: crypto.randomUUID(),
        nodeId: node._id,
        nodeName: node.name,
        nodeType: node.type,
        ownerId: node.ownerId,
        ownerUsername: user.username,
        type: 'internal',
        targetUserId: targetUser._id,
        targetUsername: targetUser.profile.displayName
          ? `${targetUser.profile.displayName} (@${targetUser.username})`
          : targetUser.username,
        permission,
        expiresAt: expiresAt || null,
        createdAt: now,
      };
      await shares.insertOne(newShare);
      return NextResponse.json({ share: sanitizeShare(newShare) }, { status: 201 });
    }

    // Oeffentlicher Link
    if (user.role !== 'admin' && !user.permissions.canSharePublic) {
      return NextResponse.json({ error: 'Keine Berechtigung fuer oeffentliche Links' }, { status: 403 });
    }

    const safePerm = permission === 'edit' ? 'download' : permission;
    const token = crypto.randomBytes(18).toString('base64url');
    const passwordHash =
      password && password.trim().length > 0
        ? await bcrypt.hash(password.trim(), 10)
        : null;

    const publicShare: ShareRecord = {
      _id: crypto.randomUUID(),
      nodeId: node._id,
      nodeName: node.name,
      nodeType: node.type,
      ownerId: node.ownerId,
      ownerUsername: user.username,
      type: 'public',
      token,
      passwordHash,
      permission: safePerm,
      expiresAt: expiresAt || null,
      createdAt: now,
    };

    await shares.insertOne(publicShare);
    return NextResponse.json({ share: sanitizeShare(publicShare) }, { status: 201 });
  } catch (err) {
    console.error('POST /api/shares error:', err);
    return NextResponse.json({ error: 'Freigabe konnte nicht erstellt werden' }, { status: 500 });
  }
}
