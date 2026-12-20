import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { ensureStorageDirs, getAvatarDiskPath } from '@/lib/storage';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_HORSE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

async function removeOldHorseImage(imageUrl?: string | null) {
  if (!imageUrl || !imageUrl.startsWith('/api/pony/horses/image/')) return;
  const filename = imageUrl.split('/').pop();
  if (!filename || !filename.startsWith('horse-')) return;
  try {
    await fs.unlink(getAvatarDiskPath(filename));
  } catch {
    // Datei bereits entfernt
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    // STRIKT nur fuer Administratoren (normale Benutzer & Manager koennen nur ansehen/vergleichen)
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Pferdebilder hochladen.' },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const horseId = String(formData.get('horseId') || '').trim();
    const file = formData.get('image');

    if (!horseId) {
      return NextResponse.json({ error: 'Pferde-ID fehlt.' }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Keine Bilddatei uebermittelt.' }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: 'Nur PNG, JPG, WebP oder GIF Bilder sind erlaubt.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_HORSE_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'Das Pferdebild darf maximal 5 MB gross sein.' },
        { status: 400 }
      );
    }

    const { ponyHorses } = await getCollections();
    const horse = await ponyHorses.findOne({ _id: horseId });
    if (!horse) {
      return NextResponse.json({ error: 'Pferd nicht gefunden.' }, { status: 404 });
    }

    await ensureStorageDirs();
    const safeSlug = horseId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'pony';
    const filename = `horse-${safeSlug}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(getAvatarDiskPath(filename), buffer);

    await removeOldHorseImage(horse.imageUrl);

    const imageUrl = `/api/pony/horses/image/${filename}`;
    const now = new Date().toISOString();
    await ponyHorses.updateOne(
      { _id: horseId },
      { $set: { imageUrl, updatedAt: now } }
    );

    await recordActivity({
      action: 'pony_updated',
      actor: user,
      details: `Pferdebild fuer „${horse.name}“ im Horse Skill Board aktualisiert.`,
    });

    publishRealtimeEvent({ topic: 'pony', action: 'horse_image_updated', actorId: user._id });
    return NextResponse.json({ ok: true, imageUrl });
  } catch (err) {
    console.error('POST /api/pony/horses/image error:', err);
    return NextResponse.json(
      { error: 'Pferdebild konnte nicht hochgeladen werden.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Pferdebilder entfernen.' },
        { status: 403 }
      );
    }

    const horseId = new URL(req.url).searchParams.get('horseId')?.trim() || '';
    if (!horseId) {
      return NextResponse.json({ error: 'Pferde-ID fehlt.' }, { status: 400 });
    }

    const { ponyHorses } = await getCollections();
    const horse = await ponyHorses.findOne({ _id: horseId });
    if (!horse) {
      return NextResponse.json({ error: 'Pferd nicht gefunden.' }, { status: 404 });
    }

    await removeOldHorseImage(horse.imageUrl);
    await ponyHorses.updateOne(
      { _id: horseId },
      { $set: { imageUrl: null, updatedAt: new Date().toISOString() } }
    );

    publishRealtimeEvent({ topic: 'pony', action: 'horse_image_deleted', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/pony/horses/image error:', err);
    return NextResponse.json(
      { error: 'Pferdebild konnte nicht entfernt werden.' },
      { status: 500 }
    );
  }
}
