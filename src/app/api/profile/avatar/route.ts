import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ensureStorageDirs, getAvatarDiskPath } from '@/lib/storage';

const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

async function removeOldAvatar(avatarUrl: string | null) {
  if (!avatarUrl || !avatarUrl.startsWith('/api/profile/avatar/')) return;
  const filename = avatarUrl.split('/').pop();
  if (!filename) return;
  try {
    await fs.unlink(getAvatarDiskPath(filename));
  } catch {
    // Datei existiert nicht mehr
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get('avatar');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Keine Bilddatei uebermittelt.' }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: 'Nur PNG, JPG, WebP oder GIF Bilder sind als Avatar erlaubt.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: 'Avatar darf maximal 5 MB gross sein.' }, { status: 400 });
    }

    await ensureStorageDirs();
    const filename = `${user._id}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(getAvatarDiskPath(filename), buffer);

    await removeOldAvatar(user.profile.avatarUrl);

    const avatarUrl = `/api/profile/avatar/${filename}`;
    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { 'profile.avatarUrl': avatarUrl, updatedAt: new Date().toISOString() } }
    );

    const updated = await users.findOne({ _id: user._id });
    return NextResponse.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('POST /api/profile/avatar error:', err);
    return NextResponse.json({ error: 'Avatar-Upload fehlgeschlagen' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    await removeOldAvatar(user.profile.avatarUrl);

    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { 'profile.avatarUrl': null, updatedAt: new Date().toISOString() } }
    );

    const updated = await users.findOne({ _id: user._id });
    return NextResponse.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('DELETE /api/profile/avatar error:', err);
    return NextResponse.json({ error: 'Avatar konnte nicht entfernt werden' }, { status: 500 });
  }
}
