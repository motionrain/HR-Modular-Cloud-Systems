import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export interface WeatherSearchHit {
  geoId: number;
  name: string;
  region: string;
  country: string;
  countryCode: string;
  postcode: string;
  lat: number;
  lon: number;
  population: number;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim().slice(0, 80);
    if (q.length < 2) {
      return NextResponse.json({ results: [] }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=de&format=json`;
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) {
        return NextResponse.json(
          { error: 'Ortssuche aktuell nicht erreichbar.', results: [] },
          { status: 502 }
        );
      }

      const json = (await res.json()) as {
        results?: Array<{
          id?: number;
          name?: string;
          admin1?: string;
          admin2?: string;
          country?: string;
          country_code?: string;
          postcodes?: string[];
          latitude?: number;
          longitude?: number;
          population?: number;
        }>;
      };

      const results: WeatherSearchHit[] = (json.results || [])
        .filter((r) => typeof r.latitude === 'number' && typeof r.longitude === 'number' && r.name)
        .map((r) => ({
          geoId: Number(r.id || 0),
          name: String(r.name || ''),
          region: String(r.admin1 || r.admin2 || ''),
          country: String(r.country || ''),
          countryCode: String(r.country_code || ''),
          postcode: Array.isArray(r.postcodes) && r.postcodes[0] ? String(r.postcodes[0]) : '',
          lat: Math.round(Number(r.latitude) * 10000) / 10000,
          lon: Math.round(Number(r.longitude) * 10000) / 10000,
          population: Number(r.population || 0),
        }));

      return NextResponse.json(
        { results },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    console.error('GET /api/weather/search error:', err);
    return NextResponse.json(
      { error: 'Ortssuche fehlgeschlagen (keine Internetverbindung?).', results: [] },
      { status: 503 }
    );
  }
}
