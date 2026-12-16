import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { getCollections } from '@/lib/db';
import { isAdminVaultNode } from '@/lib/admin-vault';

function getUnlockCookieName(token: string) {
  return `hr_pub_${token.slice(0, 12)}`;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const { shares, nodes } = await getCollections();
    const share = await shares.findOne({ token, type: 'public' });

    if (!share) {
      return NextResponse.json({ error: 'Freigabelink existiert nicht oder wurde widerrufen.' }, { status: 404 });
    }

    if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: 'Dieser Freigabelink ist abgelaufen.' }, { status: 410 });
    }

    const node = await nodes.findOne({ _id: share.nodeId });
    if (!node || isAdminVaultNode(node)) {
      return NextResponse.json({ error: 'Die geteilte Datei existiert nicht mehr.' }, { status: 404 });
    }

    const hasPassword = Boolean(share.passwordHash);
    const cookieStore = await cookies();
    const unlocked = !hasPassword || cookieStore.get(getUnlockCookieName(token))?.value === '1';

    if (!unlocked) {
      return NextResponse.json({
        locked: true,
        share: {
          nodeName: node.name,
          nodeType: node.type,
          ownerUsername: share.ownerUsername,
          expiresAt: share.expiresAt,
          permission: share.permission,
        },
      });
    }

    let children: Array<{
      _id: string;
      name: string;
      type: string;
      size: number;
      mimeType: string;
      updatedAt: string;
    }> = [];

    if (node.type === 'folder') {
      const docs = await nodes.find({ ancestors: node._id }).toArray();
      children = docs
        .filter((d) => d.type === 'file')
        .map((d) => ({
          _id: d._id,
          name: d.name,
          type: d.type,
          size: d.size,
          mimeType: d.mimeType,
          updatedAt: d.updatedAt,
        }));
    }

    return NextResponse.json({
      locked: false,
      share: {
        nodeId: node._id,
        nodeName: node.name,
        nodeType: node.type,
        size: node.size,
        mimeType: node.mimeType,
        version: node.version,
        updatedAt: node.updatedAt,
        ownerUsername: share.ownerUsername,
        expiresAt: share.expiresAt,
        permission: share.permission,
      },
      children,
    });
  } catch (err) {
    console.error('GET /api/public-share/[token] error:', err);
    return NextResponse.json({ error: 'Serverfehler' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const { password } = await req.json();
    const { shares } = await getCollections();
    const share = await shares.findOne({ token, type: 'public' });

    if (!share) {
      return NextResponse.json({ error: 'Freigabelink nicht gefunden' }, { status: 404 });
    }
    if (!share.passwordHash) {
      return NextResponse.json({ ok: true });
    }

    const valid = await bcrypt.compare(String(password || ''), share.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Falsches Freigabe-Passwort' }, { status: 401 });
    }

    const cookieStore = await cookies();
    cookieStore.set(getUnlockCookieName(token), '1', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 6,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/public-share/[token] error:', err);
    return NextResponse.json({ error: 'Pruefung fehlgeschlagen' }, { status: 500 });
  }
}
