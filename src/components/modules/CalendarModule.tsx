'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  ListChecks,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CalendarColor,
  CalendarEventRecord,
  PublicUser,
  TaskBoardColumn,
  TaskPriority,
} from '@/types';
import { IconCalendar } from '@/components/icons/HRIcons';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';

type CalendarViewMode = 'week' | 'two_weeks' | 'month';
type CalendarSourceFilter = 'all' | 'events' | 'tasks' | 'shifts';

interface TaskBoardSummary {
  _id: string;
  name: string;
  columns: TaskBoardColumn[];
}

const VIEW_STORAGE_KEY = 'hr_cloud_calendar_view_v1';
const HIDE_DONE_STORAGE_KEY = 'hr_cloud_calendar_hide_done_v1';

const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

const COLOR_STYLES: Record<
  CalendarColor,
  {
    solid: string;
    card: string;
    bar: string;
    dot: string;
    softText: string;
  }
> = {
  blue: {
    solid: 'bg-[#1473e6] text-white',
    card: 'bg-[#1473e6]/14 dark:bg-[#1473e6]/25 border-[#1473e6]/45 text-[#0f3d7a] dark:text-[#DBEAFE] hover:bg-[#1473e6]/22 dark:hover:bg-[#1473e6]/35',
    bar: 'bg-[#1473e6]',
    dot: 'bg-[#1473e6]',
    softText: 'text-[#1473e6] dark:text-[#60A5FA]',
  },
  emerald: {
    solid: 'bg-emerald-600 text-white',
    card: 'bg-emerald-600/14 dark:bg-emerald-600/24 border-emerald-600/45 text-emerald-950 dark:text-emerald-100 hover:bg-emerald-600/22 dark:hover:bg-emerald-600/34',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    softText: 'text-emerald-700 dark:text-emerald-300',
  },
  amber: {
    solid: 'bg-amber-600 text-white',
    card: 'bg-amber-500/16 dark:bg-amber-500/24 border-amber-500/50 text-amber-950 dark:text-amber-100 hover:bg-amber-500/24 dark:hover:bg-amber-500/34',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    softText: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    solid: 'bg-rose-600 text-white',
    card: 'bg-rose-600/15 dark:bg-rose-600/26 border-rose-500/50 text-rose-950 dark:text-rose-100 hover:bg-rose-600/24 dark:hover:bg-rose-600/36',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    softText: 'text-rose-700 dark:text-rose-300',
  },
  violet: {
    solid: 'bg-violet-600 text-white',
    card: 'bg-violet-600/15 dark:bg-violet-600/26 border-violet-500/50 text-violet-950 dark:text-violet-100 hover:bg-violet-600/24 dark:hover:bg-violet-600/36',
    bar: 'bg-violet-500',
    dot: 'bg-violet-500',
    softText: 'text-violet-700 dark:text-violet-300',
  },
  slate: {
    solid: 'bg-[#4B5563] text-white',
    card: 'bg-slate-500/15 dark:bg-slate-500/25 border-slate-500/45 text-slate-900 dark:text-slate-100 hover:bg-slate-500/22 dark:hover:bg-slate-500/35',
    bar: 'bg-slate-500',
    dot: 'bg-slate-500',
    softText: 'text-slate-700 dark:text-slate-300',
  },
};

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  low: { label: 'Niedrig', cls: 'bg-slate-600 text-white' },
  medium: { label: 'Mittel', cls: 'bg-violet-600 text-white' },
  high: { label: 'Hoch', cls: 'bg-amber-600 text-white' },
  urgent: { label: 'Dringend', cls: 'bg-rose-600 text-white' },
};

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function addDays(d: Date, delta: number): Date {
  const res = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta, 0, 0, 0, 0);
  return res;
}

function startOfIsoWeek(d: Date): Date {
  const day = d.getDay(); // 0=So..6=Sa
  const diff = (day + 6) % 7; // Mo=0..So=6
  return addDays(d, -diff);
}

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatTimeHm(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDateDe(d: Date): string {
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

function isMultiDayEvent(ev: CalendarEventRecord): boolean {
  const s = new Date(ev.startDate);
  const e = new Date(ev.endDate);
  return dayKey(s) !== dayKey(e);
}

interface PositionedTimedEvent {
  event: CalendarEventRecord;
  startMin: number;
  endMin: number;
  colIndex: number;
  colCount: number;
}

function layoutDayTimedEvents(day: Date, dayEvents: CalendarEventRecord[]): PositionedTimedEvent[] {
  const dStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0).getTime();
  const dEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999).getTime();

  const items = dayEvents
    .map((event) => {
      const s = Math.max(dStart, new Date(event.startDate).getTime());
      const e = Math.min(dEnd, new Date(event.endDate).getTime());
      const startMin = Math.max(0, Math.floor((s - dStart) / 60000));
      const rawEndMin = Math.ceil((e - dStart) / 60000);
      const endMin = Math.min(24 * 60, Math.max(startMin + 30, rawEndMin));
      return { event, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // Cluster ueberlappender Termine bilden fuer nebeneinanderliegende Spalten (wie Google Kalender)
  const result: PositionedTimedEvent[] = [];
  let cluster: Array<{ event: CalendarEventRecord; startMin: number; endMin: number; colIndex: number }> = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    let maxCol = 0;
    for (const c of cluster) {
      if (c.colIndex > maxCol) maxCol = c.colIndex;
    }
    const colCount = maxCol + 1;
    for (const c of cluster) {
      result.push({ ...c, colCount });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.startMin >= clusterEnd) {
      flushCluster();
    }
    const usedCols = new Set<number>();
    for (const existing of cluster) {
      if (existing.endMin > item.startMin) {
        usedCols.add(existing.colIndex);
      }
    }
    let colIndex = 0;
    while (usedCols.has(colIndex)) colIndex += 1;
    cluster.push({ ...item, colIndex });
    if (item.endMin > clusterEnd) clusterEnd = item.endMin;
  }
  flushCluster();
  return result;
}

export function CalendarModule({
  user,
  onOpenShiftEvent,
  onOpenTaskCard,
}: {
  user: PublicUser;
  onOpenShiftEvent?: (shiftEventId: string) => void;
  onOpenTaskCard?: (boardId: string, cardId: string) => void;
}) {
  const [anchorDate, setAnchorDate] = useState<Date>(() => startOfDay(new Date()));
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [sourceFilter, setSourceFilter] = useState<CalendarSourceFilter>('all');
  const [hideDoneTasks, setHideDoneTasks] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [taskBoards, setTaskBoards] = useState<TaskBoardSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Termin-Erstellen / Bearbeiten Modal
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

  // Kanban-Aufgabe Detail- & Schnell-Bearbeiten Modal
  const [inspectTask, setInspectTask] = useState<CalendarEventRecord | null>(null);
  const [taskDueInput, setTaskDueInput] = useState('');
  const [taskColInput, setTaskColInput] = useState('');
  const [savingTask, setSavingTask] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);

  // Tages-Detail-Modal (fuer "+X weitere" Klick)
  const [dayDetailDate, setDayDetailDate] = useState<Date | null>(null);

  // Gespeicherte Ansicht wiederherstellen
  useEffect(() => {
    try {
      const savedView = window.localStorage.getItem(VIEW_STORAGE_KEY) as CalendarViewMode | null;
      if (savedView === 'week' || savedView === 'two_weeks' || savedView === 'month') {
        setViewMode(savedView);
      }
      const savedHide = window.localStorage.getItem(HIDE_DONE_STORAGE_KEY);
      if (savedHide === '1') setHideDoneTasks(true);
    } catch {
      // ignorieren
    }
  }, []);

  // Aktuelle Uhrzeit fuer die rote Jetzt-Linie jede Minute auffrischen
  useEffect(() => {
    const t = window.setInterval(() => setNowClock(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const changeViewMode = (mode: CalendarViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // ignorieren
    }
  };

  const toggleHideDoneTasks = () => {
    setHideDoneTasks((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_DONE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignorieren
      }
      return next;
    });
  };

  const loadEvents = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/calendar', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setEvents(json.events || []);
        if (Array.isArray(json.taskBoards)) {
          setTaskBoards(json.taskBoards);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
    const unsubRealtime = subscribeRealtimeTopics(
      ['calendar', 'shifts', 'tasks'],
      () => void loadEvents(true),
      180
    );
    return () => unsubRealtime();
  }, [loadEvents]);

  // Gefilterte Termine & Aufgaben
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const isTask = Boolean(ev.sourceTaskCardId);
      const isShift = Boolean(ev.sourceShiftEventId);
      if (sourceFilter === 'tasks' && !isTask) return false;
      if (sourceFilter === 'shifts' && !isShift) return false;
      if (sourceFilter === 'events' && (isTask || isShift)) return false;
      if (hideDoneTasks && isTask && ev.sourceTaskDone) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q) ||
        (ev.location || '').toLowerCase().includes(q) ||
        (ev.category || '').toLowerCase().includes(q) ||
        (ev.sourceTaskAssignees || []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [events, sourceFilter, hideDoneTasks, searchQuery]);

  const counts = useMemo(() => {
    let tasksCount = 0;
    let shiftsCount = 0;
    let regularCount = 0;
    for (const ev of events) {
      if (ev.sourceTaskCardId) tasksCount += 1;
      else if (ev.sourceShiftEventId) shiftsCount += 1;
      else regularCount += 1;
    }
    return {
      all: events.length,
      events: regularCount,
      tasks: tasksCount,
      shifts: shiftsCount,
    };
  }, [events]);

  // Zeitraum-Navigation je nach Ansicht (1 Woche / 2 Wochen / Monat)
  const navigatePeriod = (dir: -1 | 1) => {
    setAnchorDate((prev) => {
      if (viewMode === 'week') return addDays(prev, dir * 7);
      if (viewMode === 'two_weeks') return addDays(prev, dir * 14);
      return new Date(prev.getFullYear(), prev.getMonth() + dir, 1);
    });
  };

  const jumpToToday = () => {
    setAnchorDate(startOfDay(new Date()));
  };

  // Sichtbare Tage berechnen
  const visibleDays = useMemo(() => {
    if (viewMode === 'week') {
      const mon = startOfIsoWeek(anchorDate);
      return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
    }
    if (viewMode === 'two_weeks') {
      const mon = startOfIsoWeek(anchorDate);
      return Array.from({ length: 14 }, (_, i) => addDays(mon, i));
    }
    const y = anchorDate.getFullYear();
    const m = anchorDate.getMonth();
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInM = new Date(y, m + 1, 0).getDate();
    const total = Math.ceil((offset + daysInM) / 7) * 7;
    return Array.from({ length: total }, (_, i) => new Date(y, m, i - offset + 1));
  }, [anchorDate, viewMode]);

  const periodHeading = useMemo(() => {
    if (viewMode === 'month') {
      return `${MONTHS_DE[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
    }
    const first = visibleDays[0];
    const last = visibleDays[visibleDays.length - 1];
    if (!first || !last) return '';
    const kw1 = getIsoWeekNumber(first);
    const kw2 = getIsoWeekNumber(last);
    const kwText = kw1 === kw2 ? `KW ${kw1}` : `KW ${kw1}–${kw2}`;
    if (first.getMonth() === last.getMonth()) {
      return `${first.getDate()}. – ${last.getDate()}. ${MONTHS_DE[last.getMonth()]} ${last.getFullYear()} (${kwText})`;
    }
    return `${formatShortDateDe(first)}. – ${formatShortDateDe(last)}.${last.getFullYear()} (${kwText})`;
  }, [anchorDate, viewMode, visibleDays]);

  const eventsOnDay = useCallback(
    (d: Date) => {
      const dStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
      const dEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
      return filteredEvents
        .filter((ev) => {
          const s = new Date(ev.startDate).getTime();
          const e = new Date(ev.endDate || ev.startDate).getTime();
          return s <= dEnd && e >= dStart;
        })
        .sort((a, b) => {
          // 1. Events mit fester Uhrzeit/Termin zuerst oder Ganztägig oben?
          // Im Monats-/2-Wochen-Raster: zeitliche Termine nach Uhrzeit, danach Eventplaner, dann Aufgaben nach Priorität
          if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
          if (!a.allDay && !b.allDay) {
            return new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
          }
          if (Boolean(a.sourceTaskCardId) !== Boolean(b.sourceTaskCardId)) {
            return a.sourceTaskCardId ? 1 : -1;
          }
          return a.title.localeCompare(b.title, 'de');
        });
    },
    [filteredEvents]
  );

  // Dynamischer Stundenbereich fuer 1-Woche Ansicht (Standard 06:00–22:00, weitet sich bei fruehen/spaeten Terminen automatisch aus)
  const weekHourRange = useMemo(() => {
    let startHour = 6;
    let endHour = 22;
    if (viewMode === 'week') {
      for (const day of visibleDays) {
        const dayEvs = eventsOnDay(day);
        for (const ev of dayEvs) {
          if (ev.allDay || ev.sourceTaskCardId || isMultiDayEvent(ev)) continue;
          const s = new Date(ev.startDate);
          const e = new Date(ev.endDate);
          if (dayKey(s) === dayKey(day) && s.getHours() < startHour) {
            startHour = Math.max(0, s.getHours());
          }
          if (dayKey(e) === dayKey(day)) {
            const endH = e.getHours() + (e.getMinutes() > 0 ? 1 : 0);
            if (endH > endHour) endHour = Math.min(24, endH);
          }
        }
      }
    }
    return { startHour, endHour };
  }, [viewMode, visibleDays, eventsOnDay]);

  const openCreateForDay = (dateObj: Date, hour = 9) => {
    const start = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), hour, 0, 0, 0);
    const end = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), Math.min(23, hour + 1), 0, 0, 0);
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

  const handleOpenItem = (ev: CalendarEventRecord) => {
    if (ev.sourceTaskCardId) {
      setInspectTask(ev);
      setTaskDueInput(ev.sourceTaskHasDueDate ? ev.startDate.slice(0, 10) : '');
      setTaskColInput(ev.sourceTaskColumnId || '');
      setTaskError(null);
      return;
    }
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

  const handleSaveEvent = async (e: React.FormEvent) => {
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
          title,
          description,
          location,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          allDay,
          color,
          category,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Termin konnte nicht gespeichert werden');
        return;
      }
      setModalOpen(false);
      await loadEvents(true);
    } catch {
      setError('Netzwerkfehler.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (ev: CalendarEventRecord) => {
    if (!window.confirm(`Termin „${ev.title}“ wirklich löschen?`)) return;
    const res = await fetch(`/api/calendar/${encodeURIComponent(ev._id)}`, { method: 'DELETE' });
    if (res.ok) {
      setModalOpen(false);
      await loadEvents(true);
    }
  };

  const handleQuickUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTask?.sourceTaskCardId) return;
    setSavingTask(true);
    setTaskError(null);
    try {
      const payload: Record<string, unknown> = {
        dueDate: taskDueInput ? `${taskDueInput}T12:00:00.000Z` : null,
      };
      if (taskColInput) {
        payload.columnId = taskColInput;
      }
      const res = await fetch(
        `/api/tasks/cards/${encodeURIComponent(inspectTask.sourceTaskCardId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTaskError(json.error || 'Aufgabe konnte nicht aktualisiert werden.');
        return;
      }
      setInspectTask(null);
      await loadEvents(true);
    } catch {
      setTaskError('Netzwerkfehler beim Speichern der Aufgabe.');
    } finally {
      setSavingTask(false);
    }
  };

  const todayKeyStr = dayKey(nowClock);
  const nowMinutes = nowClock.getHours() * 60 + nowClock.getMinutes();

  const upcoming = useMemo(() => {
    const cutoff = startOfDay(new Date()).getTime();
    return filteredEvents
      .filter((ev) => new Date(ev.endDate || ev.startDate).getTime() >= cutoff)
      .slice(0, 20);
  }, [filteredEvents]);

  // Einheitliche, kontrastreiche Termin-/Aufgaben-Karte fuer Monat & 2-Wochen-Raster
  const renderEventChip = (ev: CalendarEventRecord, detailed: boolean) => {
    const st = COLOR_STYLES[ev.color] || COLOR_STYLES.blue;
    const isTask = Boolean(ev.sourceTaskCardId);
    const isShift = Boolean(ev.sourceShiftEventId);
    const isDone = Boolean(ev.sourceTaskDone);
    const prio = ev.sourceTaskPriority ? PRIORITY_META[ev.sourceTaskPriority] : null;
    const timeLabel = !ev.allDay && !isTask ? formatTimeHm(ev.startDate) : null;

    return (
      <button
        key={ev._id}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleOpenItem(ev);
        }}
        title={`${ev.title}${timeLabel ? ` (${timeLabel})` : ''}${ev.location ? ` • ${ev.location}` : ''}`}
        className={`group w-full text-left rounded-lg border px-2 py-1 transition relative overflow-hidden ${st.card} ${
          isDone ? 'opacity-65' : ''
        }`}
      >
        <span className={`absolute left-0 top-0 bottom-0 w-1 ${st.bar}`} />
        <div className="pl-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            {isTask ? (
              isDone ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
              ) : (
                <CheckSquare className="h-3 w-3 shrink-0 opacity-85" />
              )
            ) : isShift ? (
              <Users className="h-3 w-3 shrink-0 opacity-85" />
            ) : (
              <span className={`h-2 w-2 rounded-full shrink-0 ${st.dot}`} />
            )}

            {timeLabel && (
              <span className="text-[10px] font-black tabular-nums opacity-90 shrink-0">
                {timeLabel}
              </span>
            )}

            <span
              className={`text-[11px] font-extrabold leading-tight ${
                detailed ? 'line-clamp-2' : 'truncate'
              } ${isDone ? 'line-through' : ''}`}
            >
              {ev.title}
            </span>
          </div>

          {detailed && (
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9.5px] opacity-80">
              {isTask ? (
                <>
                  {prio && !isDone && (
                    <span className={`px-1 py-0.2 rounded font-bold ${prio.cls}`}>
                      {prio.label}
                    </span>
                  )}
                  <span className="truncate font-semibold">
                    {ev.sourceTaskColumnTitle || 'Aufgabe'}
                    {!ev.sourceTaskHasDueDate ? ' (ohne Frist)' : ''}
                  </span>
                  {Boolean(ev.sourceTaskChecklistTotal) && (
                    <span className="font-bold">
                      • ✓ {ev.sourceTaskChecklistDone}/{ev.sourceTaskChecklistTotal}
                    </span>
                  )}
                </>
              ) : (
                <>
                  {ev.allDay && <span className="font-bold">Ganztägig</span>}
                  {ev.location && (
                    <span className="truncate">
                      {ev.allDay ? '• ' : ''}
                      {ev.location}
                    </span>
                  )}
                  {isShift && !ev.location && <span className="font-bold">Eventplaner</span>}
                </>
              )}
            </div>
          )}
        </div>
      </button>
    );
  };

  const HOUR_HEIGHT_PX = 56;
  const totalHours = Math.max(1, weekHourRange.endHour - weekHourRange.startHour);
  const hoursArray = Array.from({ length: totalHours }, (_, i) => weekHourRange.startHour + i);

  const inspectTaskBoard = inspectTask?.sourceTaskBoardId
    ? taskBoards.find((b) => b._id === inspectTask.sourceTaskBoardId) || null
    : null;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-2.5 md:gap-3">
      {/* ==================================================================
          HANDY KOMPAKTE KALENDER-KOPFLEISTE (< md)
         ================================================================== */}
      <div className="md:hidden space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          <div
            data-no-page-swipe="true"
            className="flex-1 flex items-center justify-between rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] overflow-hidden min-h-[42px]"
          >
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
              aria-label="Zurück"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-2 text-xs font-extrabold truncate text-center"
            >
              {periodHeading}
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
              aria-label="Weiter"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openCreateForDay(new Date())}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1473e6] text-white px-3 py-2 text-xs font-extrabold min-h-[42px] shadow-sm shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Neu</span>
          </button>
        </div>

        {/* Mobile Ansicht-Umschalter: 1 Woche | 2 Wochen | Monat */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#DCDCDC] dark:bg-[#242830] p-1 border border-[#BDBDBD] dark:border-[#3E4450]">
          {(
            [
              ['week', '1 Woche'],
              ['two_weeks', '2 Wochen'],
              ['month', 'Monat'],
            ] as Array<[CalendarViewMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => changeViewMode(id)}
              className={`py-1.5 rounded-lg text-xs font-extrabold transition ${
                viewMode === id
                  ? 'bg-[#1473e6] text-white shadow-sm'
                  : 'text-[#333] dark:text-[#C5CCD6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ==================================================================
          DESKTOP KALENDER-KOPFLEISTE (>= md)
         ================================================================== */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#2B2F37] border border-[#B8B8B8] dark:border-[#434955] rounded-xl p-3.5 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#1F242D] text-white flex items-center justify-center shrink-0 shadow-sm">
            <IconCalendar className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2] leading-tight">
              Team-Kalender
            </h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3ACB8]">
              Termine, Eventplaner &amp; Kanban-Aufgaben gemeinsam im Überblick
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Google-Kalender-Stil Ansichts-Umschalter */}
          <div className="inline-flex items-center rounded-xl border border-[#B0B0B0] dark:border-[#4B5260] bg-[#D8D8D8] dark:bg-[#20242B] p-0.5">
            {(
              [
                ['week', '1 Woche'],
                ['two_weeks', '2 Wochen'],
                ['month', 'Monat'],
              ] as Array<[CalendarViewMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => changeViewMode(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  viewMode === id
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#333] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={jumpToToday}
            className="rounded-xl border border-[#B0B0B0] dark:border-[#4E5563] bg-[#F2F2F2] dark:bg-[#353A44] hover:border-[#1473e6] px-3 py-1.5 text-xs font-bold transition"
          >
            Heute
          </button>

          <div className="flex items-center rounded-xl border border-[#B0B0B0] dark:border-[#4E5563] bg-[#F2F2F2] dark:bg-[#353A44] overflow-hidden">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#444A56]"
              title="Zurück"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-xs font-extrabold min-w-[175px] text-center whitespace-nowrap">
              {periodHeading}
            </span>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#444A56]"
              title="Weiter"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <a
            href="/api/calendar/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E3238] hover:bg-[#1F2328] text-white px-3 py-1.5 text-xs font-bold transition"
            title="Kalender inkl. fälliger Aufgaben als .ics exportieren"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>.ics Export</span>
          </a>

          <button
            type="button"
            onClick={() => openCreateForDay(new Date())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-extrabold shadow-sm transition"
          >
            <Plus className="h-4 w-4" />
            <span>Neuer Termin</span>
          </button>

          <button
            type="button"
            onClick={() => void loadEvents()}
            className="p-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#4E5563] bg-[#F2F2F2] dark:bg-[#353A44] hover:border-[#1473e6]"
            title="Aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ==================================================================
          FILTER-, QUELLEN- & SUCHLEISTE (für schnelle Übersicht)
         ================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EAEAEA] dark:bg-[#262A32] border border-[#C2C2C2] dark:border-[#3D434F] rounded-xl px-3 py-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Alle', counts.all],
              ['events', 'Termine', counts.events],
              ['tasks', 'Aufgaben (Kanban)', counts.tasks],
              ['shifts', 'Eventplaner', counts.shifts],
            ] as Array<[CalendarSourceFilter, string, number]>
          ).map(([id, label, cnt]) => {
            const active = sourceFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSourceFilter(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                  active
                    ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                    : 'bg-white dark:bg-[#1E2229] border-[#C4C4C4] dark:border-[#3D4350] text-[#333] dark:text-[#D0D7E2] hover:border-[#1473e6]/60'
                }`}
              >
                {id === 'tasks' && <CheckSquare className="h-3 w-3" />}
                {id === 'shifts' && <Users className="h-3 w-3" />}
                {id === 'events' && <CalendarDays className="h-3 w-3" />}
                <span>{label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-black/8 dark:bg-white/10'
                  }`}
                >
                  {cnt}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={toggleHideDoneTasks}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
              hideDoneTasks
                ? 'bg-emerald-600/20 text-emerald-800 dark:text-emerald-200 border-emerald-500/50'
                : 'bg-white dark:bg-[#1E2229] border-[#C4C4C4] dark:border-[#3D4350] text-[#555] dark:text-[#A3ACB8]'
            }`}
            title="Erledigte Aufgaben im Kalender ausblenden"
          >
            <EyeOff className="h-3 w-3" />
            <span>Erledigte ausblenden</span>
          </button>
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="h-3.5 w-3.5 text-[#777] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Termine & Aufgaben filtern..."
            className="w-full rounded-lg border border-[#BDBDBD] dark:border-[#464D5B] bg-white dark:bg-[#1C2027] pl-8 pr-7 py-1 text-xs outline-none focus:border-[#1473e6]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#777] hover:text-[#1473e6]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================
          HAUPTBEREICH: KALENDER-ANSICHT (9/12) + KOMMENDE LISTE (3/12)
         ================================================================== */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="xl:col-span-9 rounded-2xl bg-[#EDEDED] dark:bg-[#262A32] border border-[#B8B8B8] dark:border-[#434955] shadow-sm overflow-hidden flex flex-col min-h-[560px]">
          {/* ==============================================================
              ANSICHT 1: 1 WOCHE (Google-Kalender Stundenraster am Desktop / 7-Tage-Karten am Handy)
             ============================================================== */}
          {viewMode === 'week' && (
            <>
              {/* Mobile 7-Tage-Karten (< md) */}
              <div className="md:hidden flex-1 overflow-y-auto p-2.5 space-y-2.5">
                {visibleDays.map((day, idx) => {
                  const isToday = dayKey(day) === todayKeyStr;
                  const dEvs = eventsOnDay(day);
                  return (
                    <div
                      key={dayKey(day)}
                      className={`rounded-xl border p-3 space-y-2 ${
                        isToday
                          ? 'bg-[#1473e6]/10 border-[#1473e6]/60'
                          : 'bg-white dark:bg-[#1F232B] border-[#C8C8C8] dark:border-[#3B414E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-7 w-7 rounded-full text-xs font-black flex items-center justify-center ${
                              isToday
                                ? 'bg-[#1473e6] text-white'
                                : 'bg-black/8 dark:bg-white/10'
                            }`}
                          >
                            {day.getDate()}
                          </span>
                          <div>
                            <div className="text-xs font-extrabold">
                              {WEEKDAYS_SHORT[idx]}, {day.toLocaleDateString('de-DE', { day: '2-digit', month: 'long' })}
                            </div>
                            {isToday && (
                              <div className="text-[10px] font-bold text-[#1473e6] dark:text-[#60A5FA]">
                                Heute
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCreateForDay(day)}
                          className="inline-flex items-center gap-1 rounded-lg bg-black/6 dark:bg-white/10 hover:bg-[#1473e6] hover:text-white px-2.5 py-1 text-[11px] font-bold transition"
                        >
                          <Plus className="h-3.5 w-3.5" /> Termin
                        </button>
                      </div>

                      {dEvs.length === 0 ? (
                        <p className="text-[11px] opacity-55 pl-1">Keine Einträge</p>
                      ) : (
                        <div className="space-y-1.5">
                          {dEvs.map((ev) => renderEventChip(ev, true))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Google-Kalender 1-Woche Stundenraster (>= md) */}
              <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-hidden">
                {/* Tages-Kopfzeile (KW + Mo..So) */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] bg-[#E0E0E0] dark:bg-[#1E222A] border-b border-[#BDBDBD] dark:border-[#3E4452] shrink-0">
                  <div className="py-2.5 px-2 text-center text-[10px] font-extrabold text-[#555] dark:text-[#8E97A8] border-r border-[#CCCCCC] dark:border-[#383E4A] flex flex-col justify-center">
                    <span>KW {getIsoWeekNumber(visibleDays[0])}</span>
                  </div>
                  {visibleDays.map((day, idx) => {
                    const isToday = dayKey(day) === todayKeyStr;
                    const isWeekend = idx >= 5;
                    return (
                      <div
                        key={dayKey(day)}
                        onClick={() => openCreateForDay(day, 9)}
                        className={`py-2 px-2 text-center border-r last:border-r-0 border-[#CCCCCC] dark:border-[#383E4A] cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition ${
                          isToday
                            ? 'bg-[#1473e6]/12 dark:bg-[#1473e6]/20'
                            : isWeekend
                            ? 'bg-black/[0.03] dark:bg-white/[0.02]'
                            : ''
                        }`}
                      >
                        <div
                          className={`text-[10.5px] font-extrabold uppercase tracking-wider ${
                            isToday ? 'text-[#1473e6] dark:text-[#60A5FA]' : 'text-[#555] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {WEEKDAYS_SHORT[idx]}
                        </div>
                        <div className="mt-0.5 flex items-center justify-center gap-1">
                          <span
                            className={`h-7 w-7 rounded-full text-sm font-black inline-flex items-center justify-center ${
                              isToday
                                ? 'bg-[#1473e6] text-white shadow-sm'
                                : 'text-[#1E1E1E] dark:text-[#F2F2F2]'
                            }`}
                          >
                            {day.getDate()}
                          </span>
                          <span className="text-[10px] opacity-60">
                            {day.getMonth() + 1}.
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Ganztägig-, Eventplaner- & Aufgaben-Leiste über dem Stundenraster */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] bg-[#EAEAEA] dark:bg-[#22262F] border-b-2 border-[#BDBDBD] dark:border-[#3E4452] shrink-0">
                  <div className="p-2 text-[9.5px] font-extrabold uppercase text-[#666] dark:text-[#8E97A8] border-r border-[#CCCCCC] dark:border-[#383E4A] flex items-center justify-center text-center leading-tight">
                    Ganztägig &amp; Aufgaben
                  </div>
                  {visibleDays.map((day, idx) => {
                    const allDayOrTasks = eventsOnDay(day).filter(
                      (ev) => ev.allDay || Boolean(ev.sourceTaskCardId) || isMultiDayEvent(ev)
                    );
                    const isToday = dayKey(day) === todayKeyStr;
                    return (
                      <div
                        key={`ad_${dayKey(day)}`}
                        onClick={() => openCreateForDay(day, 9)}
                        className={`p-1.5 border-r last:border-r-0 border-[#CCCCCC] dark:border-[#383E4A] space-y-1 min-h-[46px] max-h-[135px] overflow-y-auto cursor-pointer ${
                          isToday
                            ? 'bg-[#1473e6]/[0.06]'
                            : idx >= 5
                            ? 'bg-black/[0.02] dark:bg-white/[0.015]'
                            : ''
                        }`}
                      >
                        {allDayOrTasks.map((ev) => renderEventChip(ev, false))}
                      </div>
                    );
                  })}
                </div>

                {/* Scrollbares Stundenraster */}
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div
                    className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] relative"
                    style={{ height: `${totalHours * HOUR_HEIGHT_PX}px` }}
                  >
                    {/* Linke Zeitachse */}
                    <div className="border-r border-[#CCCCCC] dark:border-[#383E4A] bg-[#E8E8E8] dark:bg-[#1E222A] relative select-none">
                      {hoursArray.map((h) => (
                        <div
                          key={h}
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                          className="pr-2 pt-1 text-right text-[10.5px] font-bold text-[#666] dark:text-[#8E97A8] border-b border-[#D8D8D8]/60 dark:border-[#303642]/60"
                        >
                          {String(h).padStart(2, '0')}:00
                        </div>
                      ))}
                    </div>

                    {/* 7 Tagesspalten */}
                    {visibleDays.map((day, idx) => {
                      const isToday = dayKey(day) === todayKeyStr;
                      const isWeekend = idx >= 5;
                      const timedOnly = eventsOnDay(day).filter(
                        (ev) => !ev.allDay && !ev.sourceTaskCardId && !isMultiDayEvent(ev)
                      );
                      const positioned = layoutDayTimedEvents(day, timedOnly);
                      const rangeStartMin = weekHourRange.startHour * 60;
                      const rangeEndMin = weekHourRange.endHour * 60;
                      const showNowLine =
                        isToday && nowMinutes >= rangeStartMin && nowMinutes <= rangeEndMin;
                      const nowTopPx = ((nowMinutes - rangeStartMin) / 60) * HOUR_HEIGHT_PX;

                      return (
                        <div
                          key={`col_${dayKey(day)}`}
                          className={`relative border-r last:border-r-0 border-[#D0D0D0] dark:border-[#383E4A] ${
                            isToday
                              ? 'bg-[#1473e6]/[0.05]'
                              : isWeekend
                              ? 'bg-[#EAEAEA]/60 dark:bg-[#22262F]/60'
                              : 'bg-[#F5F5F5] dark:bg-[#272B34]'
                          }`}
                        >
                          {/* Stunden-Slots zum Klicken */}
                          {hoursArray.map((h) => (
                            <div
                              key={h}
                              onClick={() => openCreateForDay(day, h)}
                              style={{ height: `${HOUR_HEIGHT_PX}px` }}
                              className="border-b border-[#DCDCDC] dark:border-[#333946] hover:bg-[#1473e6]/10 cursor-pointer transition relative"
                              title={`Neuen Termin am ${formatShortDateDe(day)} um ${String(h).padStart(2, '0')}:00 anlegen`}
                            >
                              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#DCDCDC]/60 dark:border-[#333946]/50 pointer-events-none" />
                            </div>
                          ))}

                          {/* Rote Jetzt-Linie am heutigen Tag */}
                          {showNowLine && (
                            <div
                              className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                              style={{ top: `${nowTopPx}px` }}
                            >
                              <span className="h-2.5 w-2.5 -ml-1.5 rounded-full bg-rose-500 shadow" />
                              <div className="flex-1 h-[2px] bg-rose-500 shadow-sm" />
                            </div>
                          )}

                          {/* Zeitgenau positionierte Termine */}
                          {positioned.map((pos) => {
                            const clampedStart = Math.max(rangeStartMin, pos.startMin);
                            const clampedEnd = Math.min(rangeEndMin, Math.max(clampedStart + 28, pos.endMin));
                            const topPx = ((clampedStart - rangeStartMin) / 60) * HOUR_HEIGHT_PX;
                            const heightPx = Math.max(26, ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX - 2);
                            const widthPct = 100 / pos.colCount;
                            const leftPct = pos.colIndex * widthPct;
                            const st = COLOR_STYLES[pos.event.color] || COLOR_STYLES.blue;

                            return (
                              <button
                                key={pos.event._id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenItem(pos.event);
                                }}
                                style={{
                                  top: `${topPx + 1}px`,
                                  height: `${heightPx}px`,
                                  left: `calc(${leftPct}% + 2px)`,
                                  width: `calc(${widthPct}% - 4px)`,
                                }}
                                className={`absolute z-10 rounded-lg border px-2 py-1 text-left overflow-hidden shadow-sm transition ${st.card}`}
                              >
                                <span className={`absolute left-0 top-0 bottom-0 w-1 ${st.bar}`} />
                                <div className="pl-1 h-full flex flex-col overflow-hidden">
                                  <div className="text-[10px] font-black tabular-nums leading-tight opacity-90 truncate">
                                    {formatTimeHm(pos.event.startDate)} – {formatTimeHm(pos.event.endDate)}
                                  </div>
                                  <div className="text-[11px] font-extrabold leading-snug line-clamp-2">
                                    {pos.event.title}
                                  </div>
                                  {heightPx >= 54 && pos.event.location && (
                                    <div className="text-[10px] opacity-80 truncate mt-auto flex items-center gap-0.5">
                                      <MapPin className="h-2.5 w-2.5 shrink-0" />
                                      <span className="truncate">{pos.event.location}</span>
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ==============================================================
              ANSICHT 2 & 3: 2 WOCHEN (14 Tage) & MONAT (erhöhte Lesbarkeit!)
             ============================================================== */}
          {(viewMode === 'two_weeks' || viewMode === 'month') && (
            <>
              <div className="grid grid-cols-7 bg-[#E0E0E0] dark:bg-[#1E222A] border-b border-[#BDBDBD] dark:border-[#3E4452] shrink-0">
                {WEEKDAYS_SHORT.map((wd, idx) => (
                  <div
                    key={wd}
                    className={`py-2 text-center text-[11px] font-extrabold uppercase tracking-wider ${
                      idx >= 5
                        ? 'text-[#1473e6] dark:text-[#60A5FA]'
                        : 'text-[#4A4A4A] dark:text-[#A8B0BE]'
                    }`}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div
                className={`flex-1 grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#CFCFCF] dark:divide-[#39404E] ${
                  viewMode === 'two_weeks' ? 'min-h-[540px]' : ''
                }`}
              >
                {visibleDays.map((day, idx) => {
                  const inCurrentMonth =
                    viewMode === 'two_weeks' || day.getMonth() === anchorDate.getMonth();
                  const isToday = dayKey(day) === todayKeyStr;
                  const isWeekend = idx % 7 >= 5;
                  const isMonday = idx % 7 === 0;
                  const dayEvs = eventsOnDay(day);
                  const maxVisible = viewMode === 'two_weeks' ? 6 : 4;
                  const showDetailedChips = viewMode === 'two_weeks';

                  return (
                    <div
                      key={dayKey(day)}
                      onClick={() => openCreateForDay(day)}
                      className={`${
                        viewMode === 'two_weeks' ? 'min-h-[210px] p-2' : 'min-h-[112px] p-1.5 sm:p-2'
                      } h-full cursor-pointer transition flex flex-col gap-1 ${
                        isToday
                          ? 'bg-[#1473e6]/[0.08] dark:bg-[#1473e6]/[0.14] ring-1 ring-inset ring-[#1473e6]/50'
                          : inCurrentMonth
                          ? isWeekend
                            ? 'bg-[#ECECEC] dark:bg-[#232730] hover:bg-[#E2E2E2] dark:hover:bg-[#2E3440]'
                            : 'bg-[#F5F5F5] dark:bg-[#2B303A] hover:bg-[#E8E8E8] dark:hover:bg-[#333946]'
                          : 'bg-[#E2E2E2] dark:bg-[#1E2128] opacity-60 hover:opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-xs font-extrabold h-6 min-w-[24px] px-1 rounded-full inline-flex items-center justify-center ${
                              isToday ? 'bg-[#1473e6] text-white shadow-sm' : ''
                            }`}
                          >
                            {day.getDate()}
                            {day.getDate() === 1 && viewMode === 'two_weeks'
                              ? `. ${MONTHS_DE[day.getMonth()].slice(0, 3)}`
                              : ''}
                          </span>
                          {isMonday && (
                            <span className="hidden sm:inline text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-black/6 dark:bg-white/10 text-[#666] dark:text-[#9CA3AF]">
                              KW {getIsoWeekNumber(day)}
                            </span>
                          )}
                        </div>
                        {dayEvs.length > 0 && (
                          <span className="text-[9.5px] font-bold opacity-55">
                            {dayEvs.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 flex-1 min-w-0">
                        {dayEvs.slice(0, maxVisible).map((ev) =>
                          renderEventChip(ev, showDetailedChips)
                        )}
                        {dayEvs.length > maxVisible && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDayDetailDate(day);
                            }}
                            className="w-full text-left text-[10.5px] font-extrabold text-[#1473e6] dark:text-[#60A5FA] hover:underline px-1.5 py-0.5 rounded hover:bg-[#1473e6]/10"
                          >
                            +{dayEvs.length - maxVisible} weitere anzeigen
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* ==============================================================
            RECHTE SEITENLEISTE: KOMMENDE TERMINE & AUFGABEN
           ============================================================== */}
        <div className="xl:col-span-3 rounded-2xl bg-[#EDEDED] dark:bg-[#262A32] border border-[#B8B8B8] dark:border-[#434955] p-4 shadow-sm flex flex-col min-h-[260px] xl:min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#444] dark:text-[#C4CCD8]">
              Kommende Einträge ({upcoming.length})
            </h2>
          </div>

          {upcoming.length === 0 ? (
            <p className="text-xs text-[#606060] dark:text-[#9E9E9E]">
              Keine passenden Termine oder Aufgaben im ausgewählten Filter.
            </p>
          ) : (
            <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto pr-1">
              {upcoming.map((ev) => {
                const st = COLOR_STYLES[ev.color] || COLOR_STYLES.blue;
                const isTask = Boolean(ev.sourceTaskCardId);
                const isShift = Boolean(ev.sourceShiftEventId);
                const isDone = Boolean(ev.sourceTaskDone);
                const prio = ev.sourceTaskPriority ? PRIORITY_META[ev.sourceTaskPriority] : null;

                return (
                  <div
                    key={ev._id}
                    onClick={() => handleOpenItem(ev)}
                    className={`relative rounded-xl bg-white dark:bg-[#1E222A] border border-[#C6C6C6] dark:border-[#3C4250] hover:border-[#1473e6] p-3 pl-3.5 space-y-1.5 cursor-pointer transition overflow-hidden ${
                      isDone ? 'opacity-65' : ''
                    }`}
                  >
                    <span className={`absolute left-0 top-0 bottom-0 w-1.5 ${st.bar}`} />

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-md ${st.solid}`}>
                          {isTask ? (
                            <CheckSquare className="h-3 w-3" />
                          ) : isShift ? (
                            <Users className="h-3 w-3" />
                          ) : (
                            <CalendarDays className="h-3 w-3" />
                          )}
                          <span>{isTask ? ev.sourceTaskColumnTitle || 'Aufgabe' : ev.category || 'Team'}</span>
                        </span>
                        {isTask && prio && !isDone && (
                          <span className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md ${prio.cls}`}>
                            {prio.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <a
                          href={`/api/calendar/export?eventId=${encodeURIComponent(ev._id)}`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E4E4E4] dark:bg-[#323844] hover:bg-[#1473e6] hover:text-white transition"
                          title="Als .ics herunterladen"
                        >
                          <Download className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleOpenItem(ev)}
                          className="p-1 rounded hover:bg-[#DCDCDC] dark:hover:bg-[#3A404D]"
                          title="Details / Bearbeiten"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className={`font-extrabold text-xs leading-snug ${isDone ? 'line-through' : ''}`}>
                      {ev.title}
                    </div>

                    <div className="text-[11px] text-[#555555] dark:text-[#A3ACB8] flex items-center gap-1.5">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>
                        {new Date(ev.startDate).toLocaleDateString('de-DE', {
                          weekday: 'short',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                        {!ev.allDay && !isTask
                          ? ` • ${formatTimeHm(ev.startDate)}–${formatTimeHm(ev.endDate)}`
                          : isTask
                          ? ev.sourceTaskHasDueDate
                            ? ' • Fällig'
                            : ' • Angelegt (ohne Frist)'
                          : ' • Ganztägig'}
                      </span>
                    </div>

                    {ev.location && (
                      <div className="text-[11px] text-[#555555] dark:text-[#A3ACB8] flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{ev.location}</span>
                      </div>
                    )}

                    {isTask && Boolean(ev.sourceTaskChecklistTotal) && (
                      <div className="text-[10.5px] font-bold text-[#1473e6] dark:text-[#60A5FA] flex items-center gap-1">
                        <ListChecks className="h-3 w-3 shrink-0" />
                        <span>
                          Checkliste: {ev.sourceTaskChecklistDone}/{ev.sourceTaskChecklistTotal}
                        </span>
                      </div>
                    )}

                    {ev.sourceShiftEventId && onOpenShiftEvent && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenShiftEvent(ev.sourceShiftEventId!);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold transition"
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Schichten &amp; Bereiche öffnen</span>
                      </button>
                    )}

                    {ev.sourceTaskCardId && ev.sourceTaskBoardId && onOpenTaskCard && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTaskCard(ev.sourceTaskBoardId!, ev.sourceTaskCardId!);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600/15 hover:bg-violet-600 text-violet-700 dark:text-violet-300 hover:text-white border border-violet-500/40 px-2.5 py-1.5 text-[11px] font-bold transition"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Im Aufgaben-Board öffnen</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ==================================================================
          TAGES-DETAIL-MODAL (bei Klick auf "+X weitere anzeigen")
         ================================================================== */}
      {dayDetailDate && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setDayDetailDate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#262A32] border border-[#A8A8A8] dark:border-[#4A505E] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#DFDFDF] dark:bg-[#1E222A] border-b border-[#BDBDBD] dark:border-[#3E4452]">
              <div>
                <h3 className="font-extrabold text-sm">
                  {dayDetailDate.toLocaleDateString('de-DE', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </h3>
                <p className="text-[11px] opacity-70">
                  {eventsOnDay(dayDetailDate).length} Einträge an diesem Tag
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDayDetailDate(null)}
                className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {eventsOnDay(dayDetailDate).map((ev) => (
                <div
                  key={ev._id}
                  onClick={() => {
                    setDayDetailDate(null);
                    handleOpenItem(ev);
                  }}
                >
                  {renderEventChip(ev, true)}
                </div>
              ))}
            </div>

            <div className="px-4 py-3 border-t border-[#CCCCCC] dark:border-[#3E4452] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const target = dayDetailDate;
                  setDayDetailDate(null);
                  openCreateForDay(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2 text-xs font-extrabold"
              >
                <Plus className="h-4 w-4" />
                <span>Neuer Termin an diesem Tag</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================
          KANBAN-AUFGABE DETAIL- & SCHNELL-BEARBEITEN MODAL
         ================================================================== */}
      {inspectTask && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInspectTask(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#EDEDED] dark:bg-[#262A32] border border-[#A8A8A8] dark:border-[#4A505E] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#1E222A] border-b border-[#BDBDBD] dark:border-[#3E4452]">
              <div className="flex items-center gap-2 min-w-0">
                <CheckSquare className="h-4 w-4 text-violet-500 shrink-0" />
                <h3 className="font-extrabold text-sm truncate">Aufgabe aus dem Kanban-Board</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectTask(null)}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleQuickUpdateTask} className="p-5 space-y-4">
              {taskError && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs p-2.5 font-semibold">
                  {taskError}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-black/8 dark:bg-white/10">
                    {inspectTask.sourceTaskBoardName || 'Aufgaben-Board'}
                  </span>
                  {inspectTask.sourceTaskPriority && (
                    <span
                      className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-md ${
                        PRIORITY_META[inspectTask.sourceTaskPriority].cls
                      }`}
                    >
                      Priorität: {PRIORITY_META[inspectTask.sourceTaskPriority].label}
                    </span>
                  )}
                  {inspectTask.sourceTaskDone && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                      <CheckCircle2 className="h-3 w-3" /> Erledigt
                    </span>
                  )}
                </div>
                <h4 className="text-base font-extrabold text-[#141414] dark:text-white leading-snug">
                  {inspectTask.title}
                </h4>
                {inspectTask.description && (
                  <p className="text-xs text-[#444] dark:text-[#C4CCD8] bg-white/70 dark:bg-[#1C2027] border border-[#CCCCCC] dark:border-[#3A404D] rounded-xl p-3 whitespace-pre-wrap">
                    {inspectTask.description}
                  </p>
                )}
              </div>

              {(Boolean(inspectTask.sourceTaskAssignees?.length) ||
                Boolean(inspectTask.sourceTaskChecklistTotal)) && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#555] dark:text-[#B0B8C6]">
                  {Boolean(inspectTask.sourceTaskAssignees?.length) && (
                    <div className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#1473e6]" />
                      <span>
                        <strong>Zugewiesen:</strong> {inspectTask.sourceTaskAssignees!.join(', ')}
                      </span>
                    </div>
                  )}
                  {Boolean(inspectTask.sourceTaskChecklistTotal) && (
                    <div className="inline-flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-emerald-500" />
                      <span>
                        Checkliste: <strong>{inspectTask.sourceTaskChecklistDone}/{inspectTask.sourceTaskChecklistTotal}</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#CCCCCC] dark:border-[#3A404D]">
                <div>
                  <label className="block text-xs font-bold mb-1">Fälligkeitsdatum</label>
                  <input
                    type="date"
                    value={taskDueInput}
                    onChange={(e) => setTaskDueInput(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-2 text-xs"
                  />
                </div>
                {inspectTaskBoard && inspectTaskBoard.columns.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold mb-1">Status / Spalte</label>
                    <select
                      value={taskColInput}
                      onChange={(e) => setTaskColInput(e.target.value)}
                      className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-2 text-xs font-semibold"
                    >
                      {inspectTaskBoard.columns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#3A404D]">
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/calendar/export?eventId=${encodeURIComponent(inspectTask._id)}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#353A44] px-3 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" /> .ics
                  </a>
                  {inspectTask.sourceTaskCardId && inspectTask.sourceTaskBoardId && onOpenTaskCard && (
                    <button
                      type="button"
                      onClick={() => {
                        const bId = inspectTask.sourceTaskBoardId!;
                        const cId = inspectTask.sourceTaskCardId!;
                        setInspectTask(null);
                        onOpenTaskCard(bId, cId);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Im Aufgaben-Board öffnen</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectTask(null)}
                    className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#353A44] px-3.5 py-1.5 text-xs font-semibold"
                  >
                    Schließen
                  </button>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white font-bold px-4 py-1.5 text-xs"
                  >
                    {savingTask ? 'Speichert...' : 'Übernehmen'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================
          TERMIN ERSTELLEN / BEARBEITEN MODAL
         ================================================================== */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#EDEDED] dark:bg-[#262A32] border border-[#A8A8A8] dark:border-[#4A505E] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#1E222A] border-b border-[#BDBDBD] dark:border-[#3E4452]">
              <h3 className="font-extrabold text-sm">
                {editing ? 'Termin bearbeiten' : 'Neuen Team-Termin eintragen'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="p-5 space-y-3.5">
              {error && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs p-2.5 font-semibold">
                  {error}
                </div>
              )}
              {editing?.sourceShiftEventId && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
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
                <label className="block text-xs font-bold mb-1">Titel *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Beginn</label>
                  <input
                    type="datetime-local"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Ende</label>
                  <input
                    type="datetime-local"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Ganztägiger Termin</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Ort / Link</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Kategorie</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Farbe</label>
                <div className="flex gap-2">
                  {(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate'] as CalendarColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-6 w-6 rounded-full ${COLOR_STYLES[c].solid} ${
                        color === c ? 'ring-2 ring-offset-2 ring-[#1473e6]' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Beschreibung</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#1C2027] px-3 py-2 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#3E4452]">
                <div className="flex items-center gap-2">
                  {editing && (
                    <a
                      href={`/api/calendar/export?eventId=${encodeURIComponent(editing._id)}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#353A44] px-3 py-1.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" /> .ics
                    </a>
                  )}
                  {editing && (editing.createdBy === user._id || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(editing)}
                      className="inline-flex items-center gap-1 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 px-3 py-1.5 text-xs font-bold"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Löschen
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#353A44] px-4 py-1.5 text-xs font-semibold"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white font-bold px-4 py-1.5 text-xs"
                  >
                    {saving ? 'Speichert...' : 'Speichern'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
