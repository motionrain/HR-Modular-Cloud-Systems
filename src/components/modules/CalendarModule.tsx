'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, Download, MapPin, Clock, Trash2, Edit3, X, RefreshCw, Users,
} from 'lucide-react';
import { CalendarColor, CalendarEventRecord, PublicUser } from '@/types';
import { IconCalendar } from '@/components/icons/HRIcons';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = [
  'Januar', 'Februar', 'Maerz', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

const COLOR_BADGE: Record<CalendarColor, string> = {
  blue: 'bg-[#1473e6] text-white',
  emerald: 'bg-emerald-600 text-white',
  amber: 'bg-amber-600 text-white',
  rose: 'bg-rose-600 text-white',
  violet: 'bg-violet-600 text-white',
  slate: 'bg-[#4B5563] text-white',
};

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CalendarModule({
  user,
  onOpenShiftEvent,
}: {
  user: PublicUser;
  onOpenShiftEvent?: (shiftEventId: string) => void;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEventRecord | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState<CalendarColor>('blue');
  const [category, setCategory] = useState('Team');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/calendar', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setEvents(json.events || []);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
    const unsubRealtime = subscribeRealtimeTopics(
      ['calendar', 'shifts'],
      () => void loadEvents(true),
      180
    );
    return () => unsubRealtime();
  }, [loadEvents]);

  const openCreateForDay = (dateObj: Date) => {
    const start = new Date(dateObj);
    start.setHours(9, 0, 0, 0);
    const end = new Date(dateObj);
    end.setHours(10, 0, 0, 0);
    setEditing(null);
    setTitle('');
    setDescription('');
    setLocation('');
    setStartDate(toLocalInput(start.toISOString()));
    setEndDate(toLocalInput(end.toISOString()));
    setAllDay(false);
    setColor('blue');
    setCategory('Team');
    setError(null);
    setModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEventRecord) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setLocation(ev.location);
    setStartDate(toLocalInput(ev.startDate));
    setEndDate(toLocalInput(ev.endDate));
    setAllDay(ev.allDay);
    setColor(ev.color);
    setCategory(ev.category || 'Team');
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `/api/calendar/${encodeURIComponent(editing._id)}` : '/api/calendar';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, description, location,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          allDay, color, category,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Termin konnte nicht gespeichert werden');
        return;
      }
      setModalOpen(false);
      await loadEvents();
    } catch {
      setError('Netzwerkfehler.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: CalendarEventRecord) => {
    if (!window.confirm(`Termin „${ev.title}“ wirklich loeschen?`)) return;
    const res = await fetch(`/api/calendar/${encodeURIComponent(ev._id)}`, { method: 'DELETE' });
    if (res.ok) {
      setModalOpen(false);
      await loadEvents();
    }
  };

  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const cells: Date[] = [];
  for (let i = 0; i < totalCells; i++) cells.push(new Date(year, month, i - startOffset + 1));

  const eventsOnDay = (d: Date) => {
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
    const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59).getTime();
    return events.filter((ev) => {
      const s = new Date(ev.startDate).getTime();
      const e = new Date(ev.endDate).getTime();
      return s <= dayEnd && e >= dayStart;
    });
  };

  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const upcoming = events.filter((e) => new Date(e.endDate).getTime() >= Date.now() - 86400000).slice(0, 15);

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-2.5 md:gap-3.5">
      {/* HANDY SCHLANKE 1-ZEILEN-KALENDERLEISTE (< md) */}
      <div className="md:hidden flex items-center justify-between gap-1.5 shrink-0">
        <div
          data-no-page-swipe="true"
          className="flex-1 flex items-center justify-between rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] overflow-hidden min-h-[44px]"
        >
          <button
            type="button"
            onClick={() => month === 0 ? (setMonth(11), setYear((y) => y - 1)) : setMonth((m) => m - 1)}
            className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
            aria-label="Vorheriger Monat"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => { setYear(now.getFullYear()); setMonth(now.getMonth()); }}
            className="px-2 text-sm font-extrabold truncate"
          >
            {MONTHS[month]} {year}
          </button>
          <button
            type="button"
            onClick={() => month === 11 ? (setMonth(0), setYear((y) => y + 1)) : setMonth((m) => m + 1)}
            className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
            aria-label="Naechster Monat"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => openCreateForDay(new Date())}
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1473e6] text-white px-3.5 py-2.5 text-sm font-extrabold min-h-[44px] shadow-sm shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>Neu</span>
        </button>
      </div>

      {/* DESKTOP Kalender-Kopfleiste (>= md) */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconCalendar className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">Team-Kalender</h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Fuer alle Mitglieder einsehbar • Termine als .ics-Datei fuer externe Kalender exportieren
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
            <button onClick={() => month === 0 ? (setMonth(11), setYear((y) => y - 1)) : setMonth((m) => m - 1)} className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-xs font-bold min-w-[125px] text-center">{MONTHS[month]} {year}</span>
            <button onClick={() => month === 11 ? (setMonth(0), setYear((y) => y + 1)) : setMonth((m) => m + 1)} className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={() => { setYear(now.getFullYear()); setMonth(now.getMonth()); }}
            className="rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-3 py-1.5 text-xs font-semibold"
          >
            Heute
          </button>

          <a
            href="/api/calendar/export"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E3238] hover:bg-[#1F2328] text-white px-3 py-1.5 text-xs font-semibold transition"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Kalender als .ics speichern</span>
          </a>

          <button
            onClick={() => openCreateForDay(new Date())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm transition"
          >
            <Plus className="h-4 w-4" />
            <span>Neuer Termin</span>
          </button>

          <button onClick={() => void loadEvents()} className="p-1.5 rounded-lg border border-[#B0B0B0] bg-[#F2F2F2] dark:bg-[#3B3B3B]">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="xl:col-span-9 rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden flex flex-col min-h-[540px]">
          <div className="grid grid-cols-7 bg-[#E0E0E0] dark:bg-[#2A2A2A] border-b border-[#BDBDBD] dark:border-[#444444] shrink-0">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#A8A8A8]">{wd}</div>
            ))}
          </div>
          <div className="flex-1 grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#D0D0D0] dark:divide-[#424242]">
            {cells.map((day, idx) => {
              const inCurrentMonth = day.getMonth() === month;
              const isToday = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}` === todayKey;
              const dayEvents = eventsOnDay(day);
              return (
                <div
                  key={idx}
                  onClick={() => openCreateForDay(day)}
                  className={`min-h-[84px] h-full p-2 cursor-pointer transition hover:bg-[#E4E4E4] dark:hover:bg-[#3A3A3A] flex flex-col ${
                    inCurrentMonth ? 'bg-[#F4F4F4] dark:bg-[#2F2F2F]' : 'bg-[#E3E3E3] dark:bg-[#262626] opacity-65'
                  }`}
                >
                  <div className="mb-1">
                    <span className={`text-xs font-bold h-6 w-6 rounded-full inline-flex items-center justify-center ${isToday ? 'bg-[#1473e6] text-white' : ''}`}>
                      {day.getDate()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev._id}
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openEditEvent(ev); }}
                        className={`w-full text-left text-[10px] font-semibold px-1.5 py-0.5 rounded truncate block ${COLOR_BADGE[ev.color] || COLOR_BADGE.blue}`}
                      >
                        {!ev.allDay && `${new Date(ev.startDate).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} `}
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && <div className="text-[10px] text-[#555555] pl-1">+{dayEvents.length - 3} weitere</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-3 rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-col min-h-0 overflow-hidden">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3A3A3] mb-3">
            Kommende Termine ({upcoming.length})
          </h2>
          {upcoming.length === 0 ? (
            <p className="text-xs text-[#606060] dark:text-[#9E9E9E]">Noch keine Termine vorhanden.</p>
          ) : (
            <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto pr-1">
              {upcoming.map((ev) => (
                <div key={ev._id} className="rounded-lg bg-[#F6F6F6] dark:bg-[#2A2A2A] border border-[#C6C6C6] dark:border-[#444444] p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${COLOR_BADGE[ev.color] || COLOR_BADGE.blue}`}>{ev.category || 'Team'}</span>
                    <div className="flex items-center gap-1">
                      <a
                        href={`/api/calendar/export?eventId=${encodeURIComponent(ev._id)}`}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E0E0E0] dark:bg-[#3A3A3A] hover:bg-[#1473e6] hover:text-white transition"
                      >
                        <Download className="h-3 w-3" /> .ics
                      </a>
                      <button onClick={() => openEditEvent(ev)} className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#3E3E3E]">
                        <Edit3 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="font-bold text-xs">{ev.title}</div>
                  <div className="text-[11px] text-[#555555] dark:text-[#A3A3A3] flex items-center gap-1.5">
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>
                      {new Date(ev.startDate).toLocaleDateString('de-DE')}
                      {!ev.allDay && ` • ${new Date(ev.startDate).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`}
                    </span>
                  </div>
                  {ev.location && (
                    <div className="text-[11px] text-[#555555] dark:text-[#A3A3A3] flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </div>
                  )}
                  {ev.sourceShiftEventId && onOpenShiftEvent && (
                    <button
                      type="button"
                      onClick={() => onOpenShiftEvent(ev.sourceShiftEventId!)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold transition"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Schichten &amp; Bereiche öffnen</span>
                    </button>
                  )}
                  <div className="text-[10px] text-[#777777]">
                    Von {ev.createdByName}
                    {ev.sourceShiftEventId ? ' • Eventplaner' : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <h3 className="font-bold text-sm">{editing ? 'Termin bearbeiten' : 'Neuen Team-Termin eintragen'}</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-[#CCCCCC]"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3.5">
              {error && <div className="rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-xs p-2.5">{error}</div>}
              {editing?.sourceShiftEventId && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Dieser Termin gehört zu einem Event im Eventplaner.
                  </span>
                  {onOpenShiftEvent && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        onOpenShiftEvent(editing.sourceShiftEventId!);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Schichten öffnen</span>
                    </button>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">Titel *</label>
                <input type="text" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-[#1473e6]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Beginn</label>
                  <input type="datetime-local" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Ende</label>
                  <input type="datetime-local" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-[#1473e6]" />
                <span>Ganztaegiger Termin</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Ort / Link</label>
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Kategorie</label>
                  <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Farbe</label>
                <div className="flex gap-2">
                  {(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate'] as CalendarColor[]).map((c) => (
                    <button key={c} type="button" onClick={() => setColor(c)} className={`h-6 w-6 rounded-full ${COLOR_BADGE[c]} ${color === c ? 'ring-2 ring-offset-2 ring-[#1473e6]' : ''}`} />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Beschreibung</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-xs outline-none focus:border-[#1473e6]" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
                <div className="flex items-center gap-2">
                  {editing && (
                    <a href={`/api/calendar/export?eventId=${encodeURIComponent(editing._id)}`} className="inline-flex items-center gap-1 rounded-lg border border-[#A8A8A8] bg-[#E2E2E2] dark:bg-[#3A3A3A] px-3 py-1.5 text-xs font-semibold">
                      <Download className="h-3.5 w-3.5" /> .ics
                    </a>
                  )}
                  {editing && (editing.createdBy === user._id || user.role === 'admin') && (
                    <button type="button" onClick={() => void handleDelete(editing)} className="inline-flex items-center gap-1 rounded-lg text-rose-700 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold">
                      <Trash2 className="h-3.5 w-3.5" /> Loeschen
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-[#B0B0B0] bg-[#E2E2E2] dark:bg-[#3A3A3A] px-4 py-1.5 text-xs font-medium">Abbrechen</button>
                  <button type="submit" disabled={saving} className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white font-semibold px-4 py-1.5 text-xs">{saving ? 'Speichert...' : 'Speichern'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
