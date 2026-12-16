import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { WeatherLocationRecord } from '@/types';

export const dynamic = 'force-dynamic';

const MAX_WEATHER_LOCATIONS = 15;

const addLocationSchema = z.object({
  name: z.string().min(1, 'Ortsname erforderlich').max(80),
  label: z.string().max(60).optional().default(''),
  region: z.string().max(80).optional().default(''),
  country: z.string().max(80).optional().default(''),
  postcode: z.string().max(20).optional().default(''),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  setAsDefault: z.boolean().optional().default(false),
});

const patchLocationSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(60).optional(),
  setAsDefault: z.boolean().optional(),
  move: z.enum(['up', 'down']).optional(),
});

function normalizeList(raw?: WeatherLocationRecord[] | null): WeatherLocationRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (loc) =>
      loc &&
      typeof loc.id === 'string' &&
      typeof loc.name === 'string' &&
      typeof loc.lat === 'number' &&
      typeof loc.lon === 'number'
  );
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const locations = normalizeList(user.weatherLocations);
    return NextResponse.json(
      { locations },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/weather/locations error:', err);
    return NextResponse.json(
      { error: 'Gespeicherte Standorte konnten nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = addLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Standortdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const current = normalizeList(user.weatherLocations);
    const cleanLabel = d.label.trim();
    const lat = Math.round(d.lat * 10000) / 10000;
    const lon = Math.round(d.lon * 10000) / 10000;

    // Pruefen ob dieser Ort (nahezu gleiche Koordinaten) bereits existiert
    const existingIdx = current.findIndex(
      (loc) => Math.abs(loc.lat - lat) < 0.015 && Math.abs(loc.lon - lon) < 0.015
    );

    let next: WeatherLocationRecord[];
    let activeRecord: WeatherLocationRecord;

    if (existingIdx >= 0) {
      const updatedExisting: WeatherLocationRecord = {
        ...current[existingIdx],
        name: d.name.trim(),
        label: cleanLabel || current[existingIdx].label || undefined,
        region: d.region.trim() || current[existingIdx].region,
        country: d.country.trim() || current[existingIdx].country,
        postcode: d.postcode.trim() || current[existingIdx].postcode,
        lat,
        lon,
        isDefault: d.setAsDefault ? true : current[existingIdx].isDefault,
      };
      next = current.map((loc, idx) =>
        idx === existingIdx
          ? updatedExisting
          : d.setAsDefault
          ? { ...loc, isDefault: false }
          : loc
      );
      activeRecord = updatedExisting;
    } else {
      if (current.length >= MAX_WEATHER_LOCATIONS) {
        return NextResponse.json(
          { error: `Es koennen maximal ${MAX_WEATHER_LOCATIONS} Standorte gespeichert werden.` },
          { status: 400 }
        );
      }

      const shouldBeDefault = d.setAsDefault || current.length === 0;
      activeRecord = {
        id: crypto.randomUUID(),
        name: d.name.trim(),
        ...(cleanLabel ? { label: cleanLabel } : {}),
        ...(d.region.trim() ? { region: d.region.trim() } : {}),
        ...(d.country.trim() ? { country: d.country.trim() } : {}),
        ...(d.postcode.trim() ? { postcode: d.postcode.trim() } : {}),
        lat,
        lon,
        isDefault: shouldBeDefault,
        createdAt: new Date().toISOString(),
      };

      next = [
        ...current.map((loc) => (shouldBeDefault ? { ...loc, isDefault: false } : loc)),
        activeRecord,
      ];
    }

    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { weatherLocations: next, updatedAt: new Date().toISOString() } }
    );

    return NextResponse.json({ locations: next, location: activeRecord }, { status: 201 });
  } catch (err) {
    console.error('POST /api/weather/locations error:', err);
    return NextResponse.json(
      { error: 'Standort konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = patchLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Aenderungsdaten' },
        { status: 400 }
      );
    }

    const { id, label, setAsDefault, move } = parsed.data;
    const current = normalizeList(user.weatherLocations);
    const idx = current.findIndex((loc) => loc.id === id);
    if (idx < 0) {
      return NextResponse.json({ error: 'Standort nicht gefunden.' }, { status: 404 });
    }

    let next = current.map((loc) => ({ ...loc }));

    if (label !== undefined) {
      const clean = label.trim();
      if (clean) {
        next[idx].label = clean;
      } else {
        delete next[idx].label;
      }
    }

    if (setAsDefault) {
      next = next.map((loc, i) => ({ ...loc, isDefault: i === idx }));
    }

    if (move === 'up' && idx > 0) {
      const [item] = next.splice(idx, 1);
      next.splice(idx - 1, 0, item);
    } else if (move === 'down' && idx < next.length - 1) {
      const [item] = next.splice(idx, 1);
      next.splice(idx + 1, 0, item);
    }

    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { weatherLocations: next, updatedAt: new Date().toISOString() } }
    );

    return NextResponse.json({ locations: next });
  } catch (err) {
    console.error('PATCH /api/weather/locations error:', err);
    return NextResponse.json(
      { error: 'Standort konnte nicht aktualisiert werden.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    let targetId = (searchParams.get('id') || '').trim();
    if (!targetId) {
      const body = await req.json().catch(() => ({}));
      if (typeof body?.id === 'string') targetId = body.id.trim();
    }
    if (!targetId) {
      return NextResponse.json({ error: 'Standort-ID erforderlich.' }, { status: 400 });
    }

    const current = normalizeList(user.weatherLocations);
    const removed = current.find((loc) => loc.id === targetId);
    let next = current.filter((loc) => loc.id !== targetId);

    // Falls der Standard-Standort geloescht wurde, ersten verbleibenden als Standard markieren
    if (removed?.isDefault && next.length > 0 && !next.some((l) => l.isDefault)) {
      next = next.map((loc, i) => (i === 0 ? { ...loc, isDefault: true } : loc));
    }

    const { users } = await getCollections();
    await users.updateOne(
      { _id: user._id },
      { $set: { weatherLocations: next, updatedAt: new Date().toISOString() } }
    );

    return NextResponse.json({ locations: next });
  } catch (err) {
    console.error('DELETE /api/weather/locations error:', err);
    return NextResponse.json(
      { error: 'Standort konnte nicht geloescht werden.' },
      { status: 500 }
    );
  }
}
