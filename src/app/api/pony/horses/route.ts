import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManagePonyPlanEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';
import { isFooterHorse, PONY_FOOTER_HORSE_ID } from '@/lib/pony';
import { getAvatarDiskPath } from '@/lib/storage';
import { PonyHorseRecord } from '@/types';

export const dynamic = 'force-dynamic';

const saveHorseSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Name des Pferdes / Ponys erforderlich').max(60),
  subtitle: z.string().max(120).optional().default(''),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1473e6'),
});

const reorderSchema = z.object({
  orderedIds: z.array(z.string()).min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManagePonyPlanEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager und Verwaltung duerfen Pferde anlegen oder umbenennen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = saveHorseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Pferdedaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const { ponyHorses, ponyAssignments } = await getCollections();

    if (d.id) {
      const existing = await ponyHorses.findOne({ _id: d.id });
      if (!existing) {
        return NextResponse.json({ error: 'Pferd nicht gefunden' }, { status: 404 });
      }
      await ponyHorses.updateOne(
        { _id: d.id },
        {
          $set: {
            name: d.name,
            subtitle: d.subtitle.trim(),
            colorHex: d.colorHex,
            updatedAt: now,
          },
        }
      );
      if (existing.name !== d.name) {
        await ponyAssignments.updateMany(
          { horseId: d.id },
          { $set: { horseName: d.name, updatedAt: now } }
        );
      }
      await recordActivity({
        action: 'pony_updated',
        actor: user,
        details: `Pferd / Zeile „${existing.name}“ -> „${d.name}“ aktualisiert.`,
      });
      const updated = await ponyHorses.findOne({ _id: d.id });
      publishRealtimeEvent({ topic: 'pony', action: 'horse_updated', actorId: user._id });
      return NextResponse.json({ horse: updated });
    }

    // Neues Pferd immer ueber der festen Fusszeile "Fuetterung" einsortieren!
    const nonFooterCount = await ponyHorses.countDocuments({
      active: true,
      _id: { $ne: PONY_FOOTER_HORSE_ID },
      isFooter: { $ne: true },
    });

    const doc: PonyHorseRecord = {
      _id: crypto.randomUUID(),
      name: d.name,
      subtitle: d.subtitle.trim(),
      colorHex: d.colorHex,
      order: nonFooterCount,
      isFooter: false,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    await ponyHorses.insertOne(doc);
    await recordActivity({
      action: 'pony_created',
      actor: user,
      details: `Neues Pferd / Zeile „${d.name}“ zum Einteilungsplan hinzugefuegt.`,
    });

    publishRealtimeEvent({ topic: 'pony', action: 'horse_created', actorId: user._id });
    return NextResponse.json({ horse: doc }, { status: 201 });
  } catch (err) {
    console.error('POST /api/pony/horses error:', err);
    return NextResponse.json(
      { error: 'Pferd konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManagePonyPlanEffective(user))) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = reorderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Reihenfolge' }, { status: 400 });
    }

    const { ponyHorses } = await getCollections();
    const now = new Date().toISOString();

    const regularIds = parsed.data.orderedIds.filter((id) => id !== PONY_FOOTER_HORSE_ID);
    await Promise.all(
      regularIds.map((id, idx) =>
        ponyHorses.updateOne(
          { _id: id, isFooter: { $ne: true } },
          { $set: { order: idx, updatedAt: now } }
        )
      )
    );
    // Fusszeile immer fest ganz unten belassen
    await ponyHorses.updateMany(
      { $or: [{ _id: PONY_FOOTER_HORSE_ID }, { isFooter: true }] },
      { $set: { order: 999999, isFooter: true, updatedAt: now } }
    );

    publishRealtimeEvent({ topic: 'pony', action: 'horses_changed', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('PATCH /api/pony/horses error:', err);
    return NextResponse.json({ error: 'Reihenfolge konnte nicht gespeichert werden.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManagePonyPlanEffective(user))) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Pferde-ID fehlt' }, { status: 400 });

    const { ponyHorses, ponyAssignments } = await getCollections();
    const existing = await ponyHorses.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Pferd nicht gefunden' }, { status: 404 });

    if (isFooterHorse(existing)) {
      return NextResponse.json(
        { error: 'Die feste Fußzeile „Fütterung“ bleibt immer ganz unten und kann nicht gelöscht werden.' },
        { status: 400 }
      );
    }

    if (existing.imageUrl && existing.imageUrl.startsWith('/api/pony/horses/image/')) {
      const fn = existing.imageUrl.split('/').pop();
      if (fn && fn.startsWith('horse-')) {
        await fs.unlink(getAvatarDiskPath(fn)).catch(() => {});
      }
    }

    await ponyHorses.deleteOne({ _id: id });
    await ponyAssignments.deleteMany({ horseId: id });

    await recordActivity({
      action: 'pony_deleted',
      actor: user,
      details: `Pferd / Zeile „${existing.name}“ aus dem Einteilungsplan entfernt.`,
    });

    publishRealtimeEvent({ topic: 'pony', action: 'horses_changed', actorId: user._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/pony/horses error:', err);
    return NextResponse.json({ error: 'Pferd konnte nicht geloescht werden.' }, { status: 500 });
  }
}
