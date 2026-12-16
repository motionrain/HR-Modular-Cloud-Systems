import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getPluginById } from '@/lib/plugins';

export const dynamic = 'force-dynamic';

type WeatherIconKey = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';

interface HourlyPoint {
  time: string; // YYYY-MM-DDTHH:MM
  hour: number;
  temp: number;
  humidity: number;
  dewPoint: number;
  rainProb: number;
  rainMm: number;
  windKmh: number;
  windDir: number;
  gustKmh: number;
  clouds: number;
  uv: number;
  radiation: number;
  icon: WeatherIconKey;
  label: string;
}

interface WeatherDay {
  date: string;
  code: number;
  label: string;
  icon: WeatherIconKey;
  tempMax: number;
  tempMin: number;
  rainProb: number;
  rainMm: number;
  sunrise: string;
  sunset: string;
  daylightSeconds: number;
  uvMax: number;
  windMax: number;
  gustMax: number;
  windDirDominant: number;
  hourly: HourlyPoint[];
}

interface AirQualityData {
  aqi: number | null;
  aqiLabel: string;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  uv: number | null;
}

interface MoonInfo {
  phaseRatio: number; // 0..1 (0=Neumond, 0.5=Vollmond)
  phaseName: string;
  illuminationPct: number;
  nextFullMoon: string;
  nextNewMoon: string;
}

interface WeatherPayload {
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  fetchedAt: string;
  current: {
    temp: number;
    feelsLike: number;
    dewPoint: number;
    humidity: number;
    windKmh: number;
    windDir: number;
    gustKmh: number;
    clouds: number;
    pressureHpa: number;
    radiationWm2: number;
    code: number;
    label: string;
    icon: WeatherIconKey;
    isDay: boolean;
  };
  airQuality: AirQualityData;
  moon: MoonInfo;
  daily: WeatherDay[];
}

const WEATHER_CACHE = new Map<string, { expires: number; data: WeatherPayload }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function mapWmoCode(code: number): { label: string; icon: WeatherIconKey } {
  if (code === 0) return { label: 'Klar / Sonnig', icon: 'sun' };
  if (code === 1) return { label: 'Ueberwiegend klar', icon: 'partly' };
  if (code === 2) return { label: 'Teilweise bewoelkt', icon: 'partly' };
  if (code === 3) return { label: 'Bedeckt', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Nebel', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Nieselregen', icon: 'rain' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Regen', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Schnee', icon: 'snow' };
  if (code >= 95) return { label: 'Gewitter', icon: 'storm' };
  return { label: 'Wechselhaft', icon: 'partly' };
}

function mapEuAqiLabel(aqi: number | null): string {
  if (aqi === null) return '—';
  if (aqi <= 20) return 'Sehr gut';
  if (aqi <= 40) return 'Gut';
  if (aqi <= 60) return 'Maessig';
  if (aqi <= 80) return 'Schlecht';
  if (aqi <= 100) return 'Sehr schlecht';
  return 'Extrem';
}

function computeMoonInfo(now: Date): MoonInfo {
  // Bekannter Neumond: 2000-01-06 18:14 UTC
  const synodicDays = 29.53058867;
  const knownNewMoonMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (now.getTime() - knownNewMoonMs) / 86_400_000;
  const age = ((diffDays % synodicDays) + synodicDays) % synodicDays;
  const phaseRatio = age / synodicDays;
  const illuminationPct = Math.round(((1 - Math.cos(phaseRatio * 2 * Math.PI)) / 2) * 100);

  let phaseName = 'Neumond';
  if (phaseRatio < 0.03 || phaseRatio >= 0.97) phaseName = 'Neumond';
  else if (phaseRatio < 0.22) phaseName = 'Zunehmende Sichel';
  else if (phaseRatio < 0.28) phaseName = 'Erstes Viertel';
  else if (phaseRatio < 0.47) phaseName = 'Zunehmender Mond';
  else if (phaseRatio < 0.53) phaseName = 'Vollmond';
  else if (phaseRatio < 0.72) phaseName = 'Abnehmender Mond';
  else if (phaseRatio < 0.78) phaseName = 'Letztes Viertel';
  else phaseName = 'Abnehmende Sichel';

  const daysToFull = phaseRatio <= 0.5 ? (0.5 - phaseRatio) * synodicDays : (1.5 - phaseRatio) * synodicDays;
  const daysToNew = (1 - phaseRatio) * synodicDays;

  const fullDate = new Date(now.getTime() + daysToFull * 86_400_000);
  const newDate = new Date(now.getTime() + daysToNew * 86_400_000);

  return {
    phaseRatio: Number(phaseRatio.toFixed(3)),
    phaseName,
    illuminationPct,
    nextFullMoon: fullDate.toISOString(),
    nextNewMoon: newDate.toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const plugin = await getPluginById('weather-widget');
    if (plugin && !plugin.enabled) {
      return NextResponse.json({ enabled: false, weather: null });
    }

    const { searchParams } = new URL(req.url);
    const forceRefresh = searchParams.get('refresh') === '1';

    const rawLat = searchParams.get('lat');
    const rawLon = searchParams.get('lon');
    const parsedLat = rawLat !== null && rawLat !== '' ? Number(rawLat) : NaN;
    const parsedLon = rawLon !== null && rawLon !== '' ? Number(rawLon) : NaN;
    const hasCoords =
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLon) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLon >= -180 &&
      parsedLon <= 180;

    const requestedCity = (
      searchParams.get('name') ||
      searchParams.get('city') ||
      user.profile.location ||
      'Rheinfelden'
    )
      .trim()
      .slice(0, 80);
    const requestedRegion = (searchParams.get('region') || '').trim().slice(0, 80);
    const requestedCountry = (searchParams.get('country') || '').trim().slice(0, 80);

    const cacheKey = hasCoords
      ? `coord:${parsedLat.toFixed(3)},${parsedLon.toFixed(3)}:${requestedCity.toLowerCase()}`
      : `city:${requestedCity.toLowerCase()}`;
    const cached = WEATHER_CACHE.get(cacheKey);
    if (!forceRefresh && cached && cached.expires > Date.now()) {
      return NextResponse.json(
        { enabled: true, weather: cached.data },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    try {
      let lat: number;
      let lon: number;
      let resolvedCity = requestedCity;
      let resolvedRegion = requestedRegion;
      let resolvedCountry = requestedCountry;

      if (hasCoords) {
        lat = parsedLat;
        lon = parsedLon;
      } else {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(requestedCity)}&count=1&language=de&format=json`,
          { signal: controller.signal, cache: 'no-store' }
        );
        if (!geoRes.ok) {
          return NextResponse.json({ enabled: true, error: 'Ortssuche nicht erreichbar.' }, { status: 502 });
        }
        const geoJson = await geoRes.json();
        const hit = geoJson?.results?.[0];
        if (!hit) {
          return NextResponse.json(
            { enabled: true, error: `Ort „${requestedCity}“ wurde nicht gefunden.` },
            { status: 404 }
          );
        }

        lat = Number(hit.latitude);
        lon = Number(hit.longitude);
        resolvedCity = hit.name || requestedCity;
        resolvedRegion = hit.admin1 || '';
        resolvedCountry = hit.country || '';
      }

      const forecastUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,dew_point_2m,is_day,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
        `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,shortwave_radiation` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant` +
        `&timezone=auto&forecast_days=7`;

      const aqUrl =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
        `&current=european_aqi,pm10,pm2_5,ozone,uv_index&timezone=auto`;

      const [fcRes, aqRes] = await Promise.all([
        fetch(forecastUrl, { signal: controller.signal, cache: 'no-store' }),
        fetch(aqUrl, { signal: controller.signal, cache: 'no-store' }).catch(() => null),
      ]);

      if (!fcRes.ok) {
        return NextResponse.json({ enabled: true, error: 'Wetterdaten nicht erreichbar.' }, { status: 502 });
      }
      const fc = await fcRes.json();
      const aq = aqRes && aqRes.ok ? await aqRes.json().catch(() => null) : null;

      // Stuendliche Daten nach Datum (YYYY-MM-DD) gruppieren
      const hTimes: string[] = fc.hourly?.time || [];
      const hTemp: number[] = fc.hourly?.temperature_2m || [];
      const hHum: number[] = fc.hourly?.relative_humidity_2m || [];
      const hDew: number[] = fc.hourly?.dew_point_2m || [];
      const hRProb: number[] = fc.hourly?.precipitation_probability || [];
      const hRMm: number[] = fc.hourly?.precipitation || [];
      const hCode: number[] = fc.hourly?.weather_code || [];
      const hClouds: number[] = fc.hourly?.cloud_cover || [];
      const hWind: number[] = fc.hourly?.wind_speed_10m || [];
      const hWDir: number[] = fc.hourly?.wind_direction_10m || [];
      const hGust: number[] = fc.hourly?.wind_gusts_10m || [];
      const hUv: number[] = fc.hourly?.uv_index || [];
      const hRad: number[] = fc.hourly?.shortwave_radiation || [];

      const hourlyByDate = new Map<string, HourlyPoint[]>();
      for (let i = 0; i < hTimes.length; i++) {
        const ts = hTimes[i];
        const dateKey = ts.slice(0, 10);
        const hour = Number(ts.slice(11, 13)) || 0;
        const meta = mapWmoCode(Number(hCode[i] ?? 0));
        const pt: HourlyPoint = {
          time: ts,
          hour,
          temp: Math.round(Number(hTemp[i] ?? 0) * 10) / 10,
          humidity: Math.round(Number(hHum[i] ?? 0)),
          dewPoint: Math.round(Number(hDew[i] ?? 0) * 10) / 10,
          rainProb: Math.round(Number(hRProb[i] ?? 0)),
          rainMm: Math.round(Number(hRMm[i] ?? 0) * 10) / 10,
          windKmh: Math.round(Number(hWind[i] ?? 0)),
          windDir: Math.round(Number(hWDir[i] ?? 0)),
          gustKmh: Math.round(Number(hGust[i] ?? 0)),
          clouds: Math.round(Number(hClouds[i] ?? 0)),
          uv: Math.round(Number(hUv[i] ?? 0) * 10) / 10,
          radiation: Math.round(Number(hRad[i] ?? 0)),
          icon: meta.icon,
          label: meta.label,
        };
        const arr = hourlyByDate.get(dateKey) || [];
        arr.push(pt);
        hourlyByDate.set(dateKey, arr);
      }

      const dDates: string[] = fc.daily?.time || [];
      const daily: WeatherDay[] = dDates.map((d, idx) => {
        const code = Number(fc.daily?.weather_code?.[idx] ?? 0);
        const meta = mapWmoCode(code);
        return {
          date: d,
          code,
          label: meta.label,
          icon: meta.icon,
          tempMax: Math.round(Number(fc.daily?.temperature_2m_max?.[idx] ?? 0)),
          tempMin: Math.round(Number(fc.daily?.temperature_2m_min?.[idx] ?? 0)),
          rainProb: Math.round(Number(fc.daily?.precipitation_probability_max?.[idx] ?? 0)),
          rainMm: Math.round(Number(fc.daily?.precipitation_sum?.[idx] ?? 0) * 10) / 10,
          sunrise: String(fc.daily?.sunrise?.[idx] || ''),
          sunset: String(fc.daily?.sunset?.[idx] || ''),
          daylightSeconds: Math.round(Number(fc.daily?.daylight_duration?.[idx] ?? 36000)),
          uvMax: Math.round(Number(fc.daily?.uv_index_max?.[idx] ?? 0) * 10) / 10,
          windMax: Math.round(Number(fc.daily?.wind_speed_10m_max?.[idx] ?? 0)),
          gustMax: Math.round(Number(fc.daily?.wind_gusts_10m_max?.[idx] ?? 0)),
          windDirDominant: Math.round(Number(fc.daily?.wind_direction_10m_dominant?.[idx] ?? 0)),
          hourly: hourlyByDate.get(d) || [],
        };
      });

      const nowHourIdx = new Date().getHours();
      const todayHourly = daily[0]?.hourly || [];
      const curRad = todayHourly.find((h) => h.hour === nowHourIdx)?.radiation ?? 0;
      const curUvFallback = todayHourly.find((h) => h.hour === nowHourIdx)?.uv ?? 0;

      const curMeta = mapWmoCode(Number(fc.current?.weather_code ?? 0));
      const aqiVal = aq?.current?.european_aqi !== undefined ? Math.round(Number(aq.current.european_aqi)) : null;

      const payload: WeatherPayload = {
        city: resolvedCity,
        region: resolvedRegion,
        country: resolvedCountry,
        lat,
        lon,
        fetchedAt: new Date().toISOString(),
        current: {
          temp: Math.round(Number(fc.current?.temperature_2m ?? 0) * 10) / 10,
          feelsLike: Math.round(Number(fc.current?.apparent_temperature ?? 0) * 10) / 10,
          dewPoint: Math.round(Number(fc.current?.dew_point_2m ?? 0) * 10) / 10,
          humidity: Math.round(Number(fc.current?.relative_humidity_2m ?? 0)),
          windKmh: Math.round(Number(fc.current?.wind_speed_10m ?? 0)),
          windDir: Math.round(Number(fc.current?.wind_direction_10m ?? 0)),
          gustKmh: Math.round(Number(fc.current?.wind_gusts_10m ?? 0)),
          clouds: Math.round(Number(fc.current?.cloud_cover ?? 0)),
          pressureHpa: Math.round(Number(fc.current?.surface_pressure ?? 1013)),
          radiationWm2: curRad,
          code: Number(fc.current?.weather_code ?? 0),
          label: curMeta.label,
          icon: curMeta.icon,
          isDay: Number(fc.current?.is_day ?? 1) === 1,
        },
        airQuality: {
          aqi: aqiVal,
          aqiLabel: mapEuAqiLabel(aqiVal),
          pm25: aq?.current?.pm2_5 !== undefined ? Math.round(Number(aq.current.pm2_5) * 10) / 10 : null,
          pm10: aq?.current?.pm10 !== undefined ? Math.round(Number(aq.current.pm10) * 10) / 10 : null,
          ozone: aq?.current?.ozone !== undefined ? Math.round(Number(aq.current.ozone)) : null,
          uv: aq?.current?.uv_index !== undefined ? Math.round(Number(aq.current.uv_index) * 10) / 10 : curUvFallback,
        },
        moon: computeMoonInfo(new Date()),
        daily,
      };

      WEATHER_CACHE.set(cacheKey, { expires: Date.now() + CACHE_TTL_MS, data: payload });
      return NextResponse.json(
        { enabled: true, weather: payload },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    console.error('GET /api/weather error:', err);
    return NextResponse.json(
      { enabled: true, error: 'Wetterdienst aktuell offline (keine Internetverbindung?).' },
      { status: 503 }
    );
  }
}
