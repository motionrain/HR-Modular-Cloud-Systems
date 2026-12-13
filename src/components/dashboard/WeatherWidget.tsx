'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sun, CloudSun, Cloud, CloudFog, CloudRain, Snowflake, CloudLightning,
  Wind, Droplets, MapPin, RefreshCw, Search, Sunrise, Sunset, Gauge,
  Maximize2, Minimize2, Compass, Layers,
} from 'lucide-react';

type WeatherIconKey = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';

interface HourlyPoint {
  time: string;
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

interface WeatherData {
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
    label: string;
    icon: WeatherIconKey;
    isDay: boolean;
  };
  airQuality: {
    aqi: number | null;
    aqiLabel: string;
    pm25: number | null;
    pm10: number | null;
    ozone: number | null;
    uv: number | null;
  };
  moon: {
    phaseRatio: number;
    phaseName: string;
    illuminationPct: number;
    nextFullMoon: string;
    nextNewMoon: string;
  };
  daily: WeatherDay[];
}

function WeatherGlyph({ icon, className = 'h-7 w-7' }: { icon: WeatherIconKey; className?: string }) {
  switch (icon) {
    case 'sun': return <Sun className={`${className} text-amber-400`} />;
    case 'partly': return <CloudSun className={`${className} text-amber-300`} />;
    case 'cloud': return <Cloud className={`${className} text-slate-300`} />;
    case 'fog': return <CloudFog className={`${className} text-slate-400`} />;
    case 'rain': return <CloudRain className={`${className} text-sky-400`} />;
    case 'snow': return <Snowflake className={`${className} text-cyan-300`} />;
    case 'storm': return <CloudLightning className={`${className} text-violet-400`} />;
  }
}

function degToCompass(deg: number): string {
  const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function kmhToBeaufort(kmh: number): number {
  const limits = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];
  const idx = limits.findIndex((l) => kmh <= l);
  return idx === -1 ? 12 : idx;
}

function formatDaylight(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  return `${h} Std. ${String(m).padStart(2, '0')} Min.`;
}

function extractTimeHm(iso: string): string {
  if (!iso || iso.length < 16) return '—';
  return iso.slice(11, 16);
}

function aqiDotColor(aqi: number | null): string {
  if (aqi === null) return 'bg-slate-400';
  if (aqi <= 40) return 'bg-emerald-400';
  if (aqi <= 60) return 'bg-amber-400';
  return 'bg-rose-500';
}

function uvDotColor(uv: number | null): string {
  if (uv === null) return 'bg-slate-400';
  if (uv < 3) return 'bg-emerald-400';
  if (uv < 6) return 'bg-amber-400';
  return 'bg-rose-500';
}

export function WeatherWidget({ defaultCity }: { defaultCity?: string }) {
  const [city, setCity] = useState<string>('');
  const [cityInput, setCityInput] = useState<string>('');
  const [editingCity, setEditingCity] = useState<boolean>(false);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [chartMode, setChartMode] = useState<'temp' | 'rain'>('temp');
  const [leftMapLayer, setLeftMapLayer] = useState<'clouds' | 'wind' | 'temp'>('clouds');
  const [rightMapLayer, setRightMapLayer] = useState<'radar' | 'rain' | 'thunder'>('radar');
  const [mapsExpanded, setMapsExpanded] = useState<boolean>(false);
  const [hourlyDense, setHourlyDense] = useState<boolean>(false);

  // Live-Uhrzeit fuer die Wetterstation
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setClockNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('hr_cloud_weather_city') : null;
    const initial = (saved || defaultCity || 'Rheinfelden').trim();
    setCity(initial);
    setCityInput(initial);
  }, [defaultCity]);

  const loadWeather = useCallback(async (targetCity: string, force = false) => {
    if (!targetCity) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/weather?city=${encodeURIComponent(targetCity)}${force ? '&refresh=1' : ''}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (json.enabled === false) {
        setEnabled(false);
        return;
      }
      setEnabled(true);
      if (!res.ok || !json.weather) {
        setError(json.error || 'Wetter konnte nicht geladen werden.');
        return;
      }
      setWeather(json.weather);
      setSelectedDayIdx(0);
    } catch {
      setError('Wetterdienst nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (city) void loadWeather(city);
  }, [city, loadWeather]);

  const selectedDay = weather?.daily?.[selectedDayIdx] || weather?.daily?.[0] || null;

  // Windrosen-Sektoren (8 Himmelsrichtungen) aus den stuendlichen Daten des gewaehlten Tages
  const windRoseSectors = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0, 0];
    const hrs = selectedDay?.hourly || [];
    for (const h of hrs) {
      const idx = Math.round((((h.windDir % 360) + 360) % 360) / 45) % 8;
      counts[idx] += 1;
    }
    const maxVal = Math.max(1, ...counts);
    return counts.map((c, idx) => ({
      idx,
      angleDeg: idx * 45,
      ratio: c / maxVal,
      count: c,
    }));
  }, [selectedDay]);

  const displayHours = useMemo(() => {
    const all = selectedDay?.hourly || [];
    if (hourlyDense) return all;
    return all.filter((h) => h.hour % 3 === 0);
  }, [hourlyDense, selectedDay]);

  if (!enabled) return null;

  const handleCitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cityInput.trim();
    if (!trimmed) return;
    if (typeof window !== 'undefined') window.localStorage.setItem('hr_cloud_weather_city', trimmed);
    setCity(trimmed);
    setEditingCity(false);
  };

  const buildWindyEmbedUrl = (lat: number, lon: number, overlay: string) =>
    `https://embed.windy.com/embed2.html?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}` +
    `&detailLat=${lat.toFixed(3)}&detailLon=${lon.toFixed(3)}` +
    `&width=650&height=450&zoom=7&level=surface&overlay=${overlay}` +
    `&product=ecmwf&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;

  return (
    <section className="rounded-2xl bg-[#E4E4E4] dark:bg-[#1E2228] border border-[#B2B2B2] dark:border-[#3D434D] shadow-lg overflow-hidden text-[#1E1E1E] dark:text-[#F0F2F5]">
      {/* =====================================================================
          1. HERO-LEISTE (Aktuelles Wetter, Uhrzeit/Datum & Luftqualitaet/UV)
         ===================================================================== */}
      <div className="bg-gradient-to-r from-[#262B33] via-[#2C333E] to-[#232830] text-white p-4 sm:p-5 border-b border-white/10 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Links: Aktuelle Temperatur & Ort */}
          <div className="lg:col-span-4 flex items-center gap-4">
            {weather ? (
              <>
                <WeatherGlyph icon={weather.current.icon} className="h-16 w-16 shrink-0 drop-shadow" />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
                      {Math.round(weather.current.temp)}°C
                    </span>
                    <span className="text-sm font-semibold text-sky-300 truncate">
                      {weather.current.label}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    {weather.daily[0] && (
                      <span className="font-semibold">
                        Max {weather.daily[0].tempMax}° / Min {weather.daily[0].tempMin}°
                      </span>
                    )}
                    <span>Gefuehlt {Math.round(weather.current.feelsLike)}°C</span>
                    <span>Wolken {weather.current.clouds}%</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {editingCity ? (
                      <form onSubmit={handleCitySubmit} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={cityInput}
                          onChange={(e) => setCityInput(e.target.value)}
                          placeholder="Stadt eingeben..."
                          className="rounded-md border border-white/25 bg-black/40 px-2.5 py-1 text-xs text-white outline-none focus:border-[#60A5FA] w-40"
                        />
                        <button type="submit" className="rounded-md bg-[#1473e6] px-2.5 py-1 text-xs font-semibold text-white">
                          OK
                        </button>
                        <button type="button" onClick={() => setEditingCity(false)} className="rounded-md bg-white/10 px-2 py-1 text-xs">
                          ✕
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCity(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-white transition"
                        title="Standort fuer Wetter & Radar aendern"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {weather.city}
                          {weather.region ? `, ${weather.region}` : weather.country ? `, ${weather.country}` : ''}
                        </span>
                        <Search className="h-3 w-3 opacity-75 ml-0.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadWeather(city, true)}
                      className="p-1 rounded-md bg-white/10 hover:bg-white/20 transition"
                      title="Wetterdaten & Radar neu laden"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-300">
                {loading ? `Lade Wetterstation fuer ${city}...` : error || 'Keine Wetterdaten'}
              </div>
            )}
          </div>

          {/* Mitte: Live Uhrzeit & Datum */}
          <div className="lg:col-span-3 flex flex-col lg:items-center justify-center">
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none">
              {clockNow.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr
            </div>
            <div className="text-xs sm:text-sm text-slate-300 mt-1.5 font-medium">
              {clockNow.toLocaleDateString('de-DE', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </div>
          </div>

          {/* Rechts: Luftqualitaet, UV, Solar & Luftdruck Kacheln */}
          {weather && (
            <div className="lg:col-span-5 grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2">
              <EnvPill
                dot={aqiDotColor(weather.airQuality.aqi)}
                label="Luftqualitaet (AQI)"
                value={weather.airQuality.aqi !== null ? `${weather.airQuality.aqi} ${weather.airQuality.aqiLabel}` : '—'}
              />
              <EnvPill
                dot="bg-emerald-400"
                label="Feinstaub PM2.5"
                value={weather.airQuality.pm25 !== null ? `${weather.airQuality.pm25} µg/m³` : '—'}
              />
              <EnvPill
                dot="bg-sky-400"
                label="PM10 / Ozon"
                value={
                  weather.airQuality.pm10 !== null
                    ? `${weather.airQuality.pm10} / ${weather.airQuality.ozone ?? '—'}`
                    : '—'
                }
              />
              <EnvPill
                dot={uvDotColor(weather.airQuality.uv)}
                label="UV-Index"
                value={weather.airQuality.uv !== null ? `${weather.airQuality.uv}` : '0'}
              />
              <EnvPill
                dot="bg-amber-400"
                label="Solarstrahlung"
                value={`${weather.current.radiationWm2} W/m²`}
              />
              <EnvPill
                dot="bg-indigo-400"
                label="Luftdruck"
                value={`${weather.current.pressureHpa} hPa`}
              />
            </div>
          )}
        </div>

        {/* Astronomie-Streifen: Sonnenaufgang, Sonnenuntergang, Tageslaenge & Mondphase */}
        {weather && selectedDay && (
          <div className="pt-3 border-t border-white/10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Sunrise className="h-4 w-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-[10px] text-slate-400">Sonnenaufgang</div>
                <div className="font-bold">{extractTimeHm(selectedDay.sunrise)} Uhr</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Sunset className="h-4 w-4 text-orange-400 shrink-0" />
              <div>
                <div className="text-[10px] text-slate-400">Sonnenuntergang</div>
                <div className="font-bold">{extractTimeHm(selectedDay.sunset)} Uhr</div>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Tageslaenge</div>
              <div className="font-bold">{formatDaylight(selectedDay.daylightSeconds)}</div>
            </div>
            <div className="flex items-center gap-2">
              <MoonDisc phaseRatio={weather.moon.phaseRatio} />
              <div>
                <div className="text-[10px] text-slate-400">Mondphase ({weather.moon.illuminationPct}%)</div>
                <div className="font-bold truncate">{weather.moon.phaseName}</div>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Naechster Vollmond</div>
              <div className="font-bold">
                {new Date(weather.moon.nextFullMoon).toLocaleDateString('de-DE', {
                  day: '2-digit',
                  month: 'short',
                })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Naechster Neumond</div>
              <div className="font-bold">
                {new Date(weather.moon.nextNewMoon).toLocaleDateString('de-DE', {
                  day: '2-digit',
                  month: 'short',
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          2. HAUPTBEREICH: 7-TAGE-KURVE + WINDROSE + 24H-VERLAUF + TAGESDETAILS + LIVE-KARTEN
         ===================================================================== */}
      {weather && selectedDay && (
        <div className="p-4 space-y-4">
          {/* Mittlere 3-Spalten-Reihe (analog zum Wall-Display-Screenshot) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* PANEL A: Interaktive 7-Tage-Vorschau mit Dual-Temperaturkurve & Regen-Balken */}
            <div className="xl:col-span-5 rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#C5CCD6]">
                  7-Tage-Vorhersage (Tag anklicken fuer Details)
                </span>
                <span className="text-[11px] font-semibold text-[#1473e6] dark:text-[#60A5FA]">
                  Max / Min &amp; Regen
                </span>
              </div>

              {/* 7 klickbare Tages-Karten */}
              <div className="grid grid-cols-7 gap-1.5">
                {weather.daily.map((d, idx) => {
                  const dObj = new Date(`${d.date}T12:00:00`);
                  const wd =
                    idx === 0
                      ? 'Heute'
                      : idx === 1
                      ? 'Morg.'
                      : dObj.toLocaleDateString('de-DE', { weekday: 'short' });
                  const active = idx === selectedDayIdx;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`rounded-lg p-2 flex flex-col items-center gap-1 border transition ${
                        active
                          ? 'bg-[#1473e6]/20 border-[#1473e6] ring-1 ring-[#1473e6]'
                          : 'bg-black/[0.03] dark:bg-white/[0.03] border-transparent hover:border-[#1473e6]/50'
                      }`}
                    >
                      <span className="text-[11px] font-bold">{wd}</span>
                      <span className="text-[10px] opacity-70">
                        {dObj.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                      </span>
                      <WeatherGlyph icon={d.icon} className="h-6 w-6 my-0.5" />
                      <span className="text-xs font-extrabold">{d.tempMax}°</span>
                      <span className="text-[11px] opacity-75">{d.tempMin}°</span>
                      <span className="text-[10px] font-semibold text-sky-500 dark:text-sky-400">
                        {d.rainProb}%
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* SVG Dual-Temperaturkurve + Niederschlagsbalken ueber die 7 Tage */}
              <SevenDayTrendSvg daily={weather.daily} selectedIdx={selectedDayIdx} onSelect={setSelectedDayIdx} />
            </div>

            {/* PANEL B: Wind-Kompass / Windrose + Beaufort-Skala */}
            <div className="xl:col-span-3 rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#C5CCD6] flex items-center gap-1.5">
                  <Compass className="h-4 w-4 text-[#1473e6]" /> Wind &amp; Richtung
                </span>
                <span className="text-[11px] font-bold text-sky-500 dark:text-sky-400">
                  {degToCompass(selectedDayIdx === 0 ? weather.current.windDir : selectedDay.windDirDominant)} (
                  {selectedDayIdx === 0 ? weather.current.windDir : selectedDay.windDirDominant}°)
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 flex-1">
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="text-[10px] opacity-70">
                      {selectedDayIdx === 0 ? 'Aktuell' : 'Max. Wind'}
                    </div>
                    <div className="text-lg font-extrabold">
                      {selectedDayIdx === 0 ? weather.current.windKmh : selectedDay.windMax} km/h
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">Boeen</div>
                    <div className="text-sm font-bold text-amber-500">
                      {selectedDayIdx === 0 ? weather.current.gustKmh : selectedDay.gustMax} km/h
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">Beaufort</div>
                    <div className="text-xs font-bold">
                      Bft {kmhToBeaufort(selectedDayIdx === 0 ? weather.current.windKmh : selectedDay.windMax)}
                    </div>
                  </div>
                </div>

                {/* SVG Windrose */}
                <svg viewBox="0 0 160 160" className="h-36 w-36 shrink-0">
                  <circle cx="80" cy="80" r="60" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
                  <circle cx="80" cy="80" r="40" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="3 3" />
                  <circle cx="80" cy="80" r="20" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
                  <line x1="80" y1="16" x2="80" y2="144" stroke="currentColor" strokeOpacity="0.15" />
                  <line x1="16" y1="80" x2="144" y2="80" stroke="currentColor" strokeOpacity="0.15" />

                  {windRoseSectors.map((sec) => {
                    if (sec.count === 0) return null;
                    const r = 16 + sec.ratio * 42;
                    const a1 = ((sec.angleDeg - 18 - 90) * Math.PI) / 180;
                    const a2 = ((sec.angleDeg + 18 - 90) * Math.PI) / 180;
                    const x1 = 80 + r * Math.cos(a1);
                    const y1 = 80 + r * Math.sin(a1);
                    const x2 = 80 + r * Math.cos(a2);
                    const y2 = 80 + r * Math.sin(a2);
                    return (
                      <path
                        key={sec.idx}
                        d={`M 80 80 L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                        fill="#2680EB"
                        fillOpacity="0.55"
                        stroke="#60A5FA"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* Richtungs-Pfeil */}
                  <g
                    transform={`rotate(${selectedDayIdx === 0 ? weather.current.windDir : selectedDay.windDirDominant} 80 80)`}
                  >
                    <polygon points="80,18 75,32 85,32" fill="#ef4444" />
                  </g>

                  <circle cx="80" cy="80" r="14" fill="#1E2228" stroke="#60A5FA" strokeWidth="1.5" />
                  <text x="80" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="bold">
                    {degToCompass(selectedDayIdx === 0 ? weather.current.windDir : selectedDay.windDirDominant)}
                  </text>

                  <text x="80" y="12" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="bold">N</text>
                  <text x="150" y="84" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="bold">O</text>
                  <text x="80" y="156" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="bold">S</text>
                  <text x="10" y="84" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="bold">W</text>
                </svg>
              </div>

              <div className="text-[11px] opacity-75 flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-2">
                <span>Max. UV: {selectedDay.uvMax}</span>
                <span>Niederschlag: {selectedDay.rainMm} mm</span>
              </div>
            </div>

            {/* PANEL C: Interaktiver 24h-Verlauf fuer den ausgewaehlten Tag */}
            <div className="xl:col-span-4 rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#C5CCD6]">
                    24h-Verlauf •{' '}
                    {new Date(`${selectedDay.date}T12:00:00`).toLocaleDateString('de-DE', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </div>
                  <div className="text-[11px] opacity-75 flex items-center gap-3 mt-0.5">
                    {chartMode === 'temp' ? (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-rose-400" /> Temp (°C)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-cyan-400" /> Taupunkt
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-sky-400" /> Feuchte %
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-sky-400" /> Regen %
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-slate-400" /> Wolken %
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="inline-flex rounded-lg bg-black/10 dark:bg-black/30 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setChartMode('temp')}
                    className={`px-2 py-1 rounded-md transition ${chartMode === 'temp' ? 'bg-[#1473e6] text-white' : ''}`}
                  >
                    Temp &amp; Feuchte
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('rain')}
                    className={`px-2 py-1 rounded-md transition ${chartMode === 'rain' ? 'bg-[#1473e6] text-white' : ''}`}
                  >
                    Regen &amp; Wolken
                  </button>
                </div>
              </div>

              <HourlyChartSvg hourly={selectedDay.hourly} mode={chartMode} />
            </div>
          </div>

          {/* =================================================================
              3. STUENDLICHE TAGES-DETAILS FUER DEN ANGEKLICKTEN TAG
             ================================================================= */}
          <div className="rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Gauge className="h-4 w-4 text-[#1473e6]" />
                <span>
                  Tages-Detailansicht:{' '}
                  {new Date(`${selectedDay.date}T12:00:00`).toLocaleDateString('de-DE', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'long',
                  })}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]">
                  {selectedDay.label} • {selectedDay.tempMax}° / {selectedDay.tempMin}°
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setHourlyDense((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-[#B0B0B0] dark:border-[#4A525E] font-semibold hover:border-[#1473e6]"
                >
                  {hourlyDense ? 'Kompakt (alle 3 Std.)' : 'Alle 24 Stunden zeigen'}
                </button>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {displayHours.map((h) => (
                <div
                  key={h.time}
                  className="min-w-[84px] flex-1 rounded-lg bg-black/[0.03] dark:bg-[#1E2228] border border-black/10 dark:border-white/10 p-2 flex flex-col items-center gap-1 text-center"
                >
                  <span className="text-[11px] font-bold opacity-80">
                    {String(h.hour).padStart(2, '0')}:00
                  </span>
                  <WeatherGlyph icon={h.icon} className="h-6 w-6" />
                  <span className="text-sm font-extrabold">{Math.round(h.temp)}°</span>
                  <div className="text-[10px] text-sky-500 dark:text-sky-400 font-semibold flex items-center gap-0.5">
                    <Droplets className="h-2.5 w-2.5" /> {h.rainProb}%
                  </div>
                  <div className="text-[10px] opacity-75 flex items-center gap-0.5">
                    <Cloud className="h-2.5 w-2.5" /> {h.clouds}%
                  </div>
                  <div className="text-[10px] opacity-75 flex items-center gap-0.5">
                    <Wind className="h-2.5 w-2.5" /> {h.windKmh} km/h
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* =================================================================
              4. LIVE-WETTERKARTEN (WINDY.COM: WOLKENZUG, WIND & REGENRADAR)
             ================================================================= */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Karte 1: Wolken- & Wind-Zugkarte */}
            <div className="rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] overflow-hidden flex flex-col">
              <div className="px-3.5 py-2 border-b border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-[#1473e6]" />
                  Live-Karte: Wolkenzug &amp; Wind ({weather.city})
                </span>
                <div className="flex items-center gap-1 text-[11px]">
                  {(
                    [
                      ['clouds', 'Wolken'],
                      ['wind', 'Wind'],
                      ['temp', 'Temp'],
                    ] as const
                  ).map(([layer, lbl]) => (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => setLeftMapLayer(layer)}
                      className={`px-2 py-0.5 rounded font-semibold transition ${
                        leftMapLayer === layer
                          ? 'bg-[#1473e6] text-white'
                          : 'bg-black/10 dark:bg-white/10 hover:bg-black/20'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMapsExpanded((v) => !v)}
                    className="p-1 rounded bg-black/10 dark:bg-white/10 ml-1"
                    title={mapsExpanded ? 'Karten verkleinern' : 'Karten vergroessern'}
                  >
                    {mapsExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <iframe
                key={`left_${weather.lat}_${weather.lon}_${leftMapLayer}`}
                src={buildWindyEmbedUrl(weather.lat, weather.lon, leftMapLayer)}
                title={`Windy ${leftMapLayer} Karte fuer ${weather.city}`}
                loading="lazy"
                className={`w-full border-0 bg-[#1B222C] transition-all ${mapsExpanded ? 'h-[440px]' : 'h-[280px]'}`}
              />
            </div>

            {/* Karte 2: Live-Regenradar */}
            <div className="rounded-xl bg-[#EFEFEF] dark:bg-[#262B32] border border-[#C2C2C2] dark:border-[#3D444E] overflow-hidden flex flex-col">
              <div className="px-3.5 py-2 border-b border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <CloudRain className="h-4 w-4 text-sky-400" />
                  Live-Regenradar &amp; Niederschlagszug
                </span>
                <div className="flex items-center gap-1 text-[11px]">
                  {(
                    [
                      ['radar', 'Radar'],
                      ['rain', 'Regen'],
                      ['thunder', 'Gewitter'],
                    ] as const
                  ).map(([layer, lbl]) => (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => setRightMapLayer(layer)}
                      className={`px-2 py-0.5 rounded font-semibold transition ${
                        rightMapLayer === layer
                          ? 'bg-[#1473e6] text-white'
                          : 'bg-black/10 dark:bg-white/10 hover:bg-black/20'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMapsExpanded((v) => !v)}
                    className="p-1 rounded bg-black/10 dark:bg-white/10 ml-1"
                    title={mapsExpanded ? 'Karten verkleinern' : 'Karten vergroessern'}
                  >
                    {mapsExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <iframe
                key={`right_${weather.lat}_${weather.lon}_${rightMapLayer}`}
                src={buildWindyEmbedUrl(weather.lat, weather.lon, rightMapLayer)}
                title={`Windy ${rightMapLayer} Karte fuer ${weather.city}`}
                loading="lazy"
                className={`w-full border-0 bg-[#1B222C] transition-all ${mapsExpanded ? 'h-[440px]' : 'h-[280px]'}`}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function EnvPill({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1.5">
      <div className="flex items-center gap-1.5 text-[10px] text-slate-300 truncate">
        <span className={`h-2 w-2 rounded-full shrink-0 ${dot}`} />
        <span className="truncate">{label}</span>
      </div>
      <div className="text-xs font-extrabold text-white mt-0.5 truncate">{value}</div>
    </div>
  );
}

function MoonDisc({ phaseRatio }: { phaseRatio: number }) {
  const isWaxing = phaseRatio <= 0.5;
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <circle cx="12" cy="12" r="9.5" fill="#1E242B" stroke="#94A3B8" strokeWidth="1.2" />
      {phaseRatio > 0.05 && phaseRatio < 0.95 && (
        <path
          d={isWaxing ? 'M12 2.5 A9.5 9.5 0 0 1 12 21.5 Z' : 'M12 2.5 A9.5 9.5 0 0 0 12 21.5 Z'}
          fill="#F8FAFC"
          fillOpacity={phaseRatio > 0.4 && phaseRatio < 0.6 ? 1 : 0.9}
        />
      )}
      {phaseRatio >= 0.45 && phaseRatio <= 0.55 && <circle cx="12" cy="12" r="9.2" fill="#F8FAFC" />}
    </svg>
  );
}

function SevenDayTrendSvg({
  daily,
  selectedIdx,
  onSelect,
}: {
  daily: WeatherDay[];
  selectedIdx: number;
  onSelect: (idx: number) => void;
}) {
  if (daily.length === 0) return null;
  const W = 420;
  const H = 96;
  const padX = 28;
  const padY = 18;
  const allTemps = daily.flatMap((d) => [d.tempMax, d.tempMin]);
  const minT = Math.min(...allTemps) - 2;
  const maxT = Math.max(...allTemps) + 2;
  const spanT = Math.max(4, maxT - minT);

  const xOf = (i: number) => padX + (i / Math.max(1, daily.length - 1)) * (W - padX * 2);
  const yOf = (t: number) => padY + ((maxT - t) / spanT) * (H - padY * 2 - 12);

  const maxPts = daily.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.tempMax).toFixed(1)}`).join(' ');
  const minPts = daily.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.tempMin).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-24 overflow-visible">
      {/* Regen-Balken im Hintergrund */}
      {daily.map((d, i) => {
        const barH = Math.min(28, (d.rainProb / 100) * 28);
        return (
          <rect
            key={`bar_${d.date}`}
            x={xOf(i) - 10}
            y={H - barH - 2}
            width={20}
            height={barH}
            rx={3}
            fill="#38BDF8"
            fillOpacity={i === selectedIdx ? 0.5 : 0.22}
          />
        );
      })}

      {/* Max- & Min-Linien */}
      <polyline fill="none" stroke="#84CC16" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={maxPts} />
      <polyline fill="none" stroke="#38BDF8" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" points={minPts} />

      {/* Punkte + Beschriftungen */}
      {daily.map((d, i) => {
        const x = xOf(i);
        const yMax = yOf(d.tempMax);
        const yMin = yOf(d.tempMin);
        const sel = i === selectedIdx;
        return (
          <g key={d.date} className="cursor-pointer" onClick={() => onSelect(i)}>
            <circle cx={x} cy={yMax} r={sel ? 4.5 : 3} fill="#84CC16" stroke="#1E2228" strokeWidth="1.2" />
            <text x={x} y={yMax - 7} textAnchor="middle" fill="currentColor" fontSize="9.5" fontWeight="bold">
              {d.tempMax}°
            </text>
            <circle cx={x} cy={yMin} r={sel ? 4 : 2.5} fill="#38BDF8" stroke="#1E2228" strokeWidth="1" />
            <text x={x} y={yMin + 13} textAnchor="middle" fill="#7DD3FC" fontSize="9">
              {d.tempMin}°
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HourlyChartSvg({ hourly, mode }: { hourly: HourlyPoint[]; mode: 'temp' | 'rain' }) {
  if (hourly.length < 2) {
    return <div className="h-36 flex items-center justify-center text-xs opacity-60">Keine Stundenwerte</div>;
  }
  const W = 380;
  const H = 148;
  const padL = 28;
  const padR = 26;
  const padT = 14;
  const padB = 22;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xOf = (i: number) => padL + (i / (hourly.length - 1)) * innerW;

  if (mode === 'rain') {
    const yPct = (v: number) => padT + ((100 - Math.max(0, Math.min(100, v))) / 100) * innerH;
    const rainPts = hourly.map((h, i) => `${xOf(i).toFixed(1)},${yPct(h.rainProb).toFixed(1)}`).join(' ');
    const cloudPts = hourly.map((h, i) => `${xOf(i).toFixed(1)},${yPct(h.clouds).toFixed(1)}`).join(' ');
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36">
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={padL} y1={yPct(v)} x2={W - padR} y2={yPct(v)} stroke="currentColor" strokeOpacity="0.12" />
            <text x={padL - 4} y={yPct(v) + 3} textAnchor="end" fill="currentColor" opacity="0.65" fontSize="9">
              {v}%
            </text>
          </g>
        ))}
        <polyline fill="none" stroke="#94A3B8" strokeWidth="1.8" strokeDasharray="3 3" points={cloudPts} />
        <polyline fill="none" stroke="#38BDF8" strokeWidth="2.4" points={rainPts} />
        {[0, 6, 12, 18, 23].map((hr) => {
          const idx = hourly.findIndex((p) => p.hour === hr);
          if (idx < 0) return null;
          return (
            <text key={hr} x={xOf(idx)} y={H - 5} textAnchor="middle" fill="currentColor" opacity="0.7" fontSize="9">
              {String(hr).padStart(2, '0')}:00
            </text>
          );
        })}
      </svg>
    );
  }

  const allT = hourly.flatMap((h) => [h.temp, h.dewPoint]);
  const minT = Math.floor(Math.min(...allT) - 2);
  const maxT = Math.ceil(Math.max(...allT) + 2);
  const spanT = Math.max(4, maxT - minT);

  const yT = (t: number) => padT + ((maxT - t) / spanT) * innerH;
  const yHum = (hum: number) => padT + ((100 - Math.max(0, Math.min(100, hum))) / 100) * innerH;

  const tempPts = hourly.map((h, i) => `${xOf(i).toFixed(1)},${yT(h.temp).toFixed(1)}`).join(' ');
  const dewPts = hourly.map((h, i) => `${xOf(i).toFixed(1)},${yT(h.dewPoint).toFixed(1)}`).join(' ');
  const humPts = hourly.map((h, i) => `${xOf(i).toFixed(1)},${yHum(h.humidity).toFixed(1)}`).join(' ');

  const midT = Math.round((minT + maxT) / 2);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36">
      {[minT, midT, maxT].map((t) => (
        <g key={t}>
          <line x1={padL} y1={yT(t)} x2={W - padR} y2={yT(t)} stroke="currentColor" strokeOpacity="0.12" />
          <text x={padL - 4} y={yT(t) + 3} textAnchor="end" fill="currentColor" opacity="0.7" fontSize="9">
            {t}°
          </text>
        </g>
      ))}
      <text x={W - padR + 4} y={padT + 4} fill="#38BDF8" opacity="0.8" fontSize="8.5">100%</text>
      <text x={W - padR + 4} y={H - padB + 2} fill="#38BDF8" opacity="0.8" fontSize="8.5">0%</text>

      <polyline fill="none" stroke="#38BDF8" strokeWidth="1.5" strokeOpacity="0.75" points={humPts} />
      <polyline fill="none" stroke="#22D3EE" strokeWidth="1.6" strokeDasharray="3 3" points={dewPts} />
      <polyline fill="none" stroke="#F87171" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={tempPts} />

      {[0, 6, 12, 18, 23].map((hr) => {
        const idx = hourly.findIndex((p) => p.hour === hr);
        if (idx < 0) return null;
        return (
          <text key={hr} x={xOf(idx)} y={H - 5} textAnchor="middle" fill="currentColor" opacity="0.7" fontSize="9">
            {String(hr).padStart(2, '0')}:00
          </text>
        );
      })}
    </svg>
  );
}
