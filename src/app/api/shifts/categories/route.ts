import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManageShiftsEffective } from '@/lib/role-manager';
import { buildDefaultShiftCategories } from '@/lib/shifts';
import { ShiftCategoryRecord } from '@/types';

export const dynamic = 'force-dynamic';

const createCategorySchema = z.object({
  name: z.string().min(1, 'Name fuer Farbe/Taetigkeit erforderlich').max(80),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Gueltige Hex-Farbe erforderlich'),
  defaultLocation: z.string().max(120).optional().default(''),
  defaultStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional().default('08:00'),
  defaultEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional().default('16:00'),
});

const patchCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80).optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  defaultLocation: z.string().max(120).optional(),
  defaultStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  defaultEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

async function ensureAndListCategories(): Promise<ShiftCategoryRecord[]> {
  const { shiftCategories } = await getCollections();
  const count = await shiftCategories.countDocuments();
  if (count === 0) {
    const defaults = buildDefaultShiftCategories();
    await shiftCategories.insertMany(defaults);
    return defaults;
  }
  return shiftCategories.find({}).sort({ order: 1, createdAt: 1 }).toArray();
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const categories = await ensureAndListCategories();
    return NextResponse.json(
      { categories, canManage: await canUserManageShiftsEffective(user) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/shifts/categories error:', err);
    return NextResponse.json({ error: 'Kategorien konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json({ error: 'Nur Admin, Manager oder Verwaltung duerfen Farben/Taetigkeiten anlegen.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Daten' },
        { status: 400 }
      );
    }

    const existing = await ensureAndListCategories();
    const now = new Date().toISOString();
    const d = parsed.data;
    const record: ShiftCategoryRecord = {
      _id: `cat_${crypto.randomUUID().slice(0, 12)}`,
      name: d.name.trim(),
      colorHex: d.colorHex.toLowerCase(),
      defaultLocation: d.defaultLocation.trim(),
      defaultStartTime: d.defaultStartTime,
      defaultEndTime: d.defaultEndTime,
      order: existing.length,
      createdAt: now,
      updatedAt: now,
    };

    const { shiftCategories } = await getCollections();
    await shiftCategories.insertOne(record);
    return NextResponse.json({ category: record }, { status: 201 });
  } catch (err) {
    console.error('POST /api/shifts/categories error:', err);
    return NextResponse.json({ error: 'Kategorie konnte nicht erstellt werden.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json({ error: 'Nur Admin, Manager oder Verwaltung duerfen Farben/Taetigkeiten aendern.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Daten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { shiftCategories, shifts } = await getCollections();
    const existing = await shiftCategories.findOne({ _id: d.id });
    if (!existing) return NextResponse.json({ error: 'Kategorie nicht gefunden' }, { status: 404 });

    const now = new Date().toISOString();
    const updates: Partial<ShiftCategoryRecord> = { updatedAt: now };
    if (d.name !== undefined) updates.name = d.name.trim();
    if (d.colorHex !== undefined) updates.colorHex = d.colorHex.toLowerCase();
    if (d.defaultLocation !== undefined) updates.defaultLocation = d.defaultLocation.trim();
    if (d.defaultStartTime !== undefined) updates.defaultStartTime = d.defaultStartTime;
    if (d.defaultEndTime !== undefined) updates.defaultEndTime = d.defaultEndTime;

    await shiftCategories.updateOne({ _id: existing._id }, { $set: updates });

    // Auch verknuepfte bestehende Schichten auf neue Farbe & neuen Namen aktualisieren
    const shiftPatch: Record<string, unknown> = {};
    if (updates.name) shiftPatch.categoryName = updates.name;
    if (updates.colorHex) shiftPatch.colorHex = updates.colorHex;
    if (Object.keys(shiftPatch).length > 0) {
      await shifts.updateMany({ categoryId: existing._id }, { $set: shiftPatch });
    }

    const updated = await shiftCategories.findOne({ _id: existing._id });
    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error('PATCH /api/shifts/categories error:', err);
    return NextResponse.json({ error: 'Kategorie konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json({ error: 'Nur Admin, Manager oder Verwaltung duerfen Farben/Taetigkeiten loeschen.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Kategorie-ID fehlt' }, { status: 400 });

    const { shiftCategories } = await getCollections();
    const count = await shiftCategories.countDocuments();
    if (count <= 1) {
      return NextResponse.json(
        { error: 'Mindestens eine Farb-Kategorie muss erhalten bleiben.' },
        { status: 400 }
      );
    }

    await shiftCategories.deleteOne({ _id: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/shifts/categories error:', err);
    return NextResponse.json({ error: 'Kategorie konnte nicht geloescht werden.' }, { status: 500 });
  }
}
