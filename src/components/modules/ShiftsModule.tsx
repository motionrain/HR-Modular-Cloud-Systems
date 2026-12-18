'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus, Calendar as CalIcon, BarChart3, Clock, Trash2, RefreshCw, Download,
  Printer, Edit3, Copy, ArrowLeft, MapPin, Users, CheckCircle2, AlertCircle,
  Zap, Ghost, UserPlus, UserMinus, LayoutGrid, Table2, ChevronDown, ChevronRight,
  Info, Sparkles, Award, Check, ListChecks, Lock, Unlock, EyeOff, Globe,
  AlertTriangle, RotateCcw,
} from 'lucide-react';
import {
  PublicUser,
  RoleManagerSettings,
  ShiftEventRecord,
  ShiftRecord,
  UserAbsenceReason,
  UserAbsenceRecord,
} from '@/types';
import { getInitials } from '@/lib/format';
import { canManageShifts } from '@/lib/roles';
import {
  computeDurationMinutes,
  doShiftTimesOverlap,
  enumerateDatesBetween,
  formatDateYmd,
  formatEventDateRangeDe,
  formatMinutesAsHours,
  formatYmdWeekdayDe,
  getShiftSlotStats,
  getShiftUserAbsence,
  getSlotOccupancy,
  getUserSlotLabels,
  hexToRgba,
  normalizeHexColor,
} from '@/lib/shifts';
import { findAbsenceForUserOnDate, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { IconShifts } from '@/components/icons/HRIcons';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';
import { EventEditorModal, EventHorseOption } from '@/components/shifts/EventEditorModal';
import { EventMemberItem, EventShiftModal } from '@/components/shifts/EventShiftModal';
import { EventPrintModal } from '@/components/shifts/EventPrintModal';

type MainTab = 'events' | 'mine' | 'stats';
type DetailFilter = 'all' | 'open' | 'mine';
type DetailLayout = 'areas' | 'table';

export function ShiftsModule({
  user,
  initialEventId,
  onClearInitialEventId,
}: {
  user: PublicUser;
  initialEventId?: string | null;
  onClearInitialEventId?: () => void;
}) {
  const [events, setEvents] = useState<ShiftEventRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [members, setMembers] = useState<EventMemberItem[]>([]);
  const [horses, setHorses] = useState<EventHorseOption[]>([]);
  const [userAbsences, setUserAbsences] = useState<UserAbsenceRecord[]>([]);
  const [canManage, setCanManage] = useState<boolean>(() => canManageShifts(user.role));
  const [isAdmin, setIsAdmin] = useState<boolean>(() => user.role === 'admin');
  const [, setRoleSettings] = useState<RoleManagerSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [mainTab, setMainTab] = useState<MainTab>('events');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(initialEventId || null);
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [showLegacyShifts, setShowLegacyShifts] = useState(false);

  // Event-Detail-Filter
  const [detailDay, setDetailDay] = useState<string>('all');
  const [detailFilter, setDetailFilter] = useState<DetailFilter>('all');
  const [detailLayout, setDetailLayout] = useState<DetailLayout>('areas');

  // Statistik-Filter & Admin-Bereinigung
  const [statsEventId, setStatsEventId] = useState<string>('all');
  const [selectedStatsEventIds, setSelectedStatsEventIds] = useState<string[]>([]);
  const [cleaningStats, setCleaningStats] = useState(false);

  useEffect(() => {
    if (!isAdmin && mainTab === 'stats') {
      setMainTab('events');
    }
  }, [isAdmin, mainTab]);

  // Modals
  const [eventModal, setEventModal] = useState<{
    mode: 'create' | 'edit' | 'duplicate';
    event?: ShiftEventRecord | null;
  } | null>(null);
  const [shiftModal, setShiftModal] = useState<{
    event: ShiftEventRecord;
    initialMode: 'single' | 'generate';
    initialAreaId?: string | null;
    editingShift?: ShiftRecord | null;
  } | null>(null);
  const [printEvent, setPrintEvent] = useState<ShiftEventRecord | null>(null);

  // Krank / Urlaub melden Modal (fuer feste Zuteilungen oder eigene Schichten)
  const [absenceDialog, setAbsenceDialog] = useState<{
    shift: ShiftRecord;
    slotId?: string | null;
    slotLabel?: string | null;
  } | null>(null);
  const [absenceReason, setAbsenceReason] = useState<UserAbsenceReason>('krankheit');
  const [absenceNote, setAbsenceNote] = useState('');
  const [alsoGlobalAbsence, setAlsoGlobalAbsence] = useState(false);

  const todayStr = formatDateYmd(new Date());

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/shift-events', { cache: 'no-store' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('err', json.error || 'Eventplaner konnte nicht geladen werden.');
        return;
      }
      const json = await res.json();
      setEvents(json.events || []);
      setShifts(json.shifts || []);
      setMembers(json.members || []);
      setHorses(json.horses || []);
      setUserAbsences(json.userAbsences || []);
      setCanManage(Boolean(json.canManage));
      setIsAdmin(Boolean(json.isAdmin));
      setRoleSettings(json.roleSettings || null);
    } catch {
      showToast('err', 'Netzwerkfehler beim Laden des Eventplaners.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
    const onSilentReload = () => void loadData(true);
    window.addEventListener('hr-parent-approvals-changed', onSilentReload);
    window.addEventListener('hr-absences-changed', onSilentReload);
    const unsubRealtime = subscribeRealtimeTopics(
      ['shifts', 'absences', 'approvals'],
      onSilentReload,
      180
    );
    return () => {
      window.removeEventListener('hr-parent-approvals-changed', onSilentReload);
      window.removeEventListener('hr-absences-changed', onSilentReload);
      unsubRealtime();
    };
  }, [loadData]);

  useEffect(() => {
    if (initialEventId) {
      setMainTab('events');
      setSelectedEventId(initialEventId);
      setDetailDay('all');
      setDetailFilter('all');
      onClearInitialEventId?.();
    }
  }, [initialEventId, onClearInitialEventId]);

  const memberMap = useMemo(() => new Map(members.map((m) => [m._id, m])), [members]);
  const eventMap = useMemo(() => new Map(events.map((e) => [e._id, e])), [events]);

  const shiftsByEventId = useMemo(() => {
    const map = new Map<string, ShiftRecord[]>();
    for (const s of shifts) {
      if (!s.eventId) continue;
      const arr = map.get(s.eventId) || [];
      arr.push(s);
      map.set(s.eventId, arr);
    }
    return map;
  }, [shifts]);

  const legacyStandaloneShifts = useMemo(
    () => shifts.filter((s) => !s.eventId || !eventMap.has(s.eventId)),
    [shifts, eventMap]
  );

  const myShifts = useMemo(
    () =>
      shifts
        .filter((s) => (s.assigneeIds || []).includes(user._id))
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
    [shifts, user._id]
  );

  const myUpcomingShifts = useMemo(
    () => myShifts.filter((s) => s.date >= todayStr),
    [myShifts, todayStr]
  );

  const { draftEvents, upcomingEvents, pastEvents } = useMemo(() => {
    const drafts: ShiftEventRecord[] = [];
    const up: ShiftEventRecord[] = [];
    const past: ShiftEventRecord[] = [];
    for (const ev of events) {
      if (ev.status === 'draft') {
        drafts.push(ev);
      } else {
        const endD = ev.endDate || ev.startDate;
        if (ev.status === 'completed' || endD < todayStr) {
          past.push(ev);
        } else {
          up.push(ev);
        }
      }
    }
    drafts.sort((a, b) => a.startDate.localeCompare(b.startDate));
    up.sort((a, b) => a.startDate.localeCompare(b.startDate));
    past.sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { draftEvents: drafts, upcomingEvents: up, pastEvents: past };
  }, [events, todayStr]);

  const selectedEvent = useMemo(
    () => (selectedEventId ? events.find((e) => e._id === selectedEventId) || null : null),
    [events, selectedEventId]
  );

  const selectedEventShifts = useMemo(() => {
    if (!selectedEvent) return [];
    return [...(shiftsByEventId.get(selectedEvent._id) || [])].sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
    );
  }, [selectedEvent, shiftsByEventId]);

  const myShiftsInSelectedEvent = useMemo(() => {
    if (!selectedEvent) return [];
    return selectedEventShifts.filter((s) => (s.assigneeIds || []).includes(user._id));
  }, [selectedEvent, selectedEventShifts, user._id]);

  const selectedEventDays = useMemo(() => {
    if (!selectedEvent) return [];
    const set = new Set<string>(
      enumerateDatesBetween(selectedEvent.startDate, selectedEvent.endDate || selectedEvent.startDate)
    );
    for (const s of selectedEventShifts) set.add(s.date);
    return Array.from(set).sort();
  }, [selectedEvent, selectedEventShifts]);

  const getEventStats = useCallback(
    (ev: ShiftEventRecord) => {
      const list = shiftsByEventId.get(ev._id) || [];
      let totalFilled = 0;
      let totalCapacity = 0;
      let openSpots = 0;
      let freedAbsenceCount = 0;
      let myCount = 0;

      for (const s of list) {
        const st = getShiftSlotStats(s, userAbsences);
        totalFilled += st.filled;
        totalCapacity += st.capacity;
        openSpots += st.openSpots;
        if (st.hasFreedAbsenceSpot) freedAbsenceCount += 1;
        if ((s.assigneeIds || []).includes(user._id)) myCount += 1;
      }

      const pct =
        totalCapacity > 0
          ? Math.min(100, Math.round(((totalCapacity - openSpots) / totalCapacity) * 100))
          : totalFilled > 0
          ? 100
          : 0;

      return {
        shiftCount: list.length,
        totalFilled,
        totalCapacity,
        openSpots,
        freedAbsenceCount,
        myCount,
        pct,
      };
    },
    [shiftsByEventId, user._id, userAbsences]
  );

  const getOverlappingShiftsForUser = useCallback(
    (targetShift: ShiftRecord): ShiftRecord[] => {
      return shifts.filter((other) => {
        if (other._id === targetShift._id) return false;
        if (other.date !== targetShift.date) return false;
        if (!(other.assigneeIds || []).includes(user._id)) return false;
        return doShiftTimesOverlap(
          targetShift.startTime,
          targetShift.endTime,
          other.startTime,
          other.endTime
        );
      });
    },
    [shifts, user._id]
  );

  // Event veroeffentlichen (Entwurf -> Offen) oder wieder oeffnen (Abgeschlossen -> Offen)
  const handleSetEventStatus = async (ev: ShiftEventRecord, nextStatus: 'open' | 'draft' | 'completed') => {
    const confirmMsg =
      nextStatus === 'open' && ev.status === 'draft'
        ? `Event „${ev.title}“ jetzt für alle Mitglieder veröffentlichen${
            ev.syncToCalendar ? ' und in den Team-Kalender übernehmen' : ''
          }? Bereits eingeteilte Mitglieder erhalten eine Benachrichtigung.`
        : null;
    if (confirmMsg && !window.confirm(confirmMsg)) return;

    setBusyKey(`event-status:${ev._id}`);
    try {
      const res = await fetch(`/api/shift-events/${encodeURIComponent(ev._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Status konnte nicht geändert werden.');
        return;
      }
      if (nextStatus === 'open' && ev.status === 'draft') {
        const cnt = Number(json.notifiedMembersCount || 0);
        showToast(
          'ok',
          `Event „${ev.title}“ wurde veröffentlicht${cnt > 0 ? ` (${cnt} eingeteilte Mitglieder benachrichtigt)` : ''}!`
        );
      } else if (nextStatus === 'open') {
        showToast('ok', `Event „${ev.title}“ ist wieder geöffnet.`);
      } else if (nextStatus === 'draft') {
        showToast('ok', `Event „${ev.title}“ zurück in den Entwurfsmodus versetzt.`);
      }
      await loadData();
      window.dispatchEvent(new Event('hr-notifications-changed'));
    } catch {
      showToast('err', 'Netzwerkfehler beim Ändern des Event-Status.');
    } finally {
      setBusyKey(null);
    }
  };

  // 1-Klick-Umschalter direkt an jedem Bereich: Frei eintragen <-> Gesperrt (feste Zuteilung)
  const handleToggleAreaFixed = async (
    ev: ShiftEventRecord,
    areaId: string,
    areaName: string,
    nextFixed: boolean
  ) => {
    setBusyKey(`area-fixed:${areaId}`);
    try {
      const res = await fetch(`/api/shift-events/${encodeURIComponent(ev._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toggleAreaFixed: { areaId, fixedAssignment: nextFixed },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Bereich konnte nicht umgestellt werden.');
        return;
      }
      showToast(
        'ok',
        nextFixed
          ? `Bereich „${areaName}“ ist jetzt GESPERRT (feste Zuteilung durch Admin, Manager oder Verwaltung).`
          : `Bereich „${areaName}“ steht jetzt auf FREI EINTRAGEN (alle Mitglieder können sich eintragen).`
      );
      await loadData();
    } catch {
      showToast('err', 'Netzwerkfehler.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleJoinOrLeave = async (
    shift: ShiftRecord,
    action: 'join' | 'leave',
    slotId?: string | null,
    slotLabel?: string | null
  ) => {
    const key = slotId ? `${shift._id}:${slotId}` : shift._id;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, slotId: slotId || null }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Aktion fehlgeschlagen.');
        return;
      }
      const labelTarget = slotLabel
        ? `${shift.areaName || shift.title} – ${slotLabel}`
        : shift.areaName || shift.title;
      if (action === 'join') {
        if (json.pendingParent) {
          showToast(
            'ok',
            `Als Geistereintrag vorgemerkt („${labelTarget}“) – Eltern wurden per Chat um Bestätigung gebeten.`
          );
          window.dispatchEvent(new Event('hr-parent-approvals-changed'));
        } else {
          showToast('ok', `Du hast „${labelTarget}“ (${shift.startTime}–${shift.endTime}) übernommen!`);
        }
      } else {
        showToast('ok', `Du hast dich aus „${labelTarget}“ ausgetragen.`);
        window.dispatchEvent(new Event('hr-parent-approvals-changed'));
      }
      await loadData();
    } catch {
      showToast('err', 'Netzwerkfehler.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceDialog) return;
    const { shift, slotId, slotLabel } = absenceDialog;
    setBusyKey(`abs:${shift._id}`);
    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'report_absence',
          slotId: slotId || null,
          absenceReason,
          absenceNote: absenceNote.trim(),
          alsoCreateGlobalAbsence: alsoGlobalAbsence,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Abwesenheit konnte nicht gemeldet werden.');
        return;
      }
      setAbsenceDialog(null);
      setAbsenceNote('');
      setAlsoGlobalAbsence(false);
      showToast(
        'ok',
        `Abwesenheit für „${shift.areaName || shift.title}${slotLabel ? ` – ${slotLabel}` : ''}“ gemeldet – dein Platz wurde zur Vertretung freigegeben!`
      );
      await loadData();
      window.dispatchEvent(new Event('hr-absences-changed'));
      window.dispatchEvent(new Event('hr-notifications-changed'));
    } catch {
      showToast('err', 'Netzwerkfehler.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelAbsence = async (shift: ShiftRecord, slotId?: string | null) => {
    const key = slotId ? `${shift._id}:${slotId}` : shift._id;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel_absence', slotId: slotId || null }),
      });
      if (res.ok) {
        showToast('ok', 'Abwesenheitsmeldung zurückgenommen – du bist wieder regulär eingeteilt.');
        await loadData();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlannerRemoveMember = async (
    shift: ShiftRecord,
    targetUserId: string,
    slotId?: string
  ) => {
    const key = slotId ? `${shift._id}:${slotId}` : shift._id;
    setBusyKey(key);
    try {
      const slots = Array.isArray(shift.roleSlots) ? shift.roleSlots : [];
      if (slots.length > 0 && slotId) {
        const nextSlots = slots.map((sl) =>
          sl.id === slotId
            ? { ...sl, assigneeIds: (sl.assigneeIds || []).filter((id) => id !== targetUserId) }
            : sl
        );
        const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'update', roleSlots: nextSlots }),
        });
        if (res.ok) await loadData();
      } else {
        const nextAssignees = (shift.assigneeIds || []).filter((id) => id !== targetUserId);
        const nextPending = (shift.pendingAssigneeIds || []).filter((id) => id !== targetUserId);
        const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update',
            assigneeIds: nextAssignees,
            pendingAssigneeIds: nextPending,
          }),
        });
        if (res.ok) await loadData();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleAdminRemoveGuest = async (shift: ShiftRecord, guestId: string) => {
    if (!isAdmin) return;
    setBusyKey(`guest:${guestId}`);
    try {
      const nextGuests = (shift.guestAssignees || []).filter((g) => g.id !== guestId);
      const res = await fetch(`/api/shifts/${encodeURIComponent(shift._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update', guestAssignees: nextGuests }),
      });
      if (res.ok) await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteEvent = async (ev: ShiftEventRecord) => {
    const cnt = (shiftsByEventId.get(ev._id) || []).length;
    if (
      !window.confirm(
        `Event „${ev.title}“ inkl. ${cnt} Schicht(en)${
          ev.syncToCalendar && ev.status !== 'draft' ? ' und verknüpftem Kalendereintrag' : ''
        } wirklich endgültig löschen?`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/shift-events/${encodeURIComponent(ev._id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (selectedEventId === ev._id) setSelectedEventId(null);
        if (statsEventId === ev._id) setStatsEventId('all');
        setSelectedStatsEventIds((prev) => prev.filter((id) => id !== ev._id));
        showToast('ok', `Event „${ev.title}“ wurde gelöscht.`);
        await loadData();
      } else {
        const json = await res.json().catch(() => ({}));
        showToast('err', json.error || 'Löschen fehlgeschlagen.');
      }
    } catch {
      showToast('err', 'Netzwerkfehler beim Löschen.');
    }
  };

  const handleCleanupLegacyShifts = async () => {
    if (!isAdmin || legacyStandaloneShifts.length === 0) return;
    if (
      !window.confirm(
        `Alle ${legacyStandaloneShifts.length} alten/verwaisten Test-Schichten ohne Event-Zuordnung endgültig aus der Datenbank löschen?`
      )
    ) {
      return;
    }
    setCleaningStats(true);
    try {
      const res = await fetch('/api/shift-events/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'legacy_shifts' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', json.error || 'Altlasten konnten nicht gelöscht werden.');
        return;
      }
      showToast('ok', `${json.deletedShifts || 0} alte Test-Schichten dauerhaft gelöscht.`);
      await loadData();
    } catch {
      showToast('err', 'Netzwerkfehler beim Bereinigen.');
    } finally {
      setCleaningStats(false);
    }
  };

  const handleCleanupPastEvents = async () => {
    if (!isAdmin || pastEvents.length === 0) return;
    if (
      !window.confirm(
        `Alle ${pastEvents.length} vergangenen / abgeschlossenen Events inkl. aller zugehörigen Schichten endgültig löschen?`
      )
    ) {
      return;
    }
    setCleaningStats(true);
    try {
      const res = await fetch('/api/shift-events/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'past_events' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', json.error || 'Vergangene Events konnten nicht gelöscht werden.');
        return;
      }
      setSelectedStatsEventIds([]);
      setStatsEventId('all');
      showToast(
        'ok',
        `${json.deletedEvents || 0} ältere Event(s) inkl. ${json.deletedShifts || 0} Schichten gelöscht.`
      );
      await loadData();
    } catch {
      showToast('err', 'Netzwerkfehler beim Löschen.');
    } finally {
      setCleaningStats(false);
    }
  };

  const handleDeleteSelectedStatsEvents = async () => {
    if (!isAdmin || selectedStatsEventIds.length === 0) return;
    if (
      !window.confirm(
        `${selectedStatsEventIds.length} ausgewählte(s) Event(s) inkl. aller Schichten und Kalendereinträge endgültig löschen?`
      )
    ) {
      return;
    }
    setCleaningStats(true);
    try {
      const res = await fetch('/api/shift-events/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'event_ids', eventIds: selectedStatsEventIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', json.error || 'Ausgewählte Events konnten nicht gelöscht werden.');
        return;
      }
      if (selectedStatsEventIds.includes(statsEventId)) setStatsEventId('all');
      setSelectedStatsEventIds([]);
      showToast(
        'ok',
        `${json.deletedEvents || 0} Event(s) inkl. ${json.deletedShifts || 0} Schichten gelöscht.`
      );
      await loadData();
    } catch {
      showToast('err', 'Netzwerkfehler beim Löschen.');
    } finally {
      setCleaningStats(false);
    }
  };

  const filteredDetailShifts = useMemo(() => {
    return selectedEventShifts.filter((s) => {
      if (detailDay !== 'all' && s.date !== detailDay) return false;
      if (detailFilter === 'mine') {
        return (s.assigneeIds || []).includes(user._id);
      }
      if (detailFilter === 'open') {
        const st = getShiftSlotStats(s, userAbsences);
        if (s.fixedAssignment) {
          return st.hasFreedAbsenceSpot;
        }
        return st.hasUnlimited || st.openSpots > 0;
      }
      return true;
    });
  }, [selectedEventShifts, detailDay, detailFilter, user._id, userAbsences]);

  const statsData = useMemo(() => {
    const scopeShifts =
      statsEventId === 'all'
        ? shifts.filter((s) => {
            if (!s.eventId) return false;
            const ev = eventMap.get(s.eventId);
            return Boolean(ev && ev.status !== 'draft');
          })
        : shifts.filter((s) => s.eventId === statsEventId);

    const perMemberMap = new Map<
      string,
      { userId: string; name: string; shifts: number; minutes: number; areas: Set<string> }
    >();
    const perAreaMap = new Map<
      string,
      { name: string; colorHex: string; shifts: number; filled: number; capacity: number; minutes: number }
    >();

    let totalAssignments = 0;
    let totalMinutes = 0;

    for (const s of scopeShifts) {
      const dur = s.durationMinutes || computeDurationMinutes(s.startTime, s.endTime);
      const st = getShiftSlotStats(s, userAbsences);
      const areaLabel = s.areaName || s.categoryName || 'Allgemein';
      const areaHex = normalizeHexColor(s.colorHex, s.color);
      const areaKey = areaLabel.toLowerCase();

      const aRec = perAreaMap.get(areaKey) || {
        name: areaLabel,
        colorHex: areaHex,
        shifts: 0,
        filled: 0,
        capacity: 0,
        minutes: 0,
      };
      aRec.shifts += 1;
      aRec.filled += st.filled;
      aRec.capacity += st.capacity;
      aRec.minutes += dur * st.filled;
      perAreaMap.set(areaKey, aRec);

      for (const uid of s.assigneeIds || []) {
        if (getShiftUserAbsence(s, uid, null, userAbsences)) continue;
        totalAssignments += 1;
        totalMinutes += dur;
        const m = memberMap.get(uid);
        const uRec = perMemberMap.get(uid) || {
          userId: uid,
          name: m?.displayName || 'Unbekannt',
          shifts: 0,
          minutes: 0,
          areas: new Set<string>(),
        };
        uRec.shifts += 1;
        uRec.minutes += dur;
        const userSlots = getUserSlotLabels(s, uid);
        uRec.areas.add(userSlots.length > 0 ? `${areaLabel} (${userSlots.join(', ')})` : areaLabel);
        perMemberMap.set(uid, uRec);
      }

      for (const g of s.guestAssignees || []) {
        totalAssignments += 1;
        totalMinutes += dur;
        const gk = `guest:${g.name.toLowerCase()}`;
        const uRec = perMemberMap.get(gk) || {
          userId: gk,
          name: `${g.name} (Extern)`,
          shifts: 0,
          minutes: 0,
          areas: new Set<string>(),
        };
        uRec.shifts += 1;
        uRec.minutes += dur;
        uRec.areas.add(areaLabel);
        perMemberMap.set(gk, uRec);
      }
    }

    const ranking = Array.from(perMemberMap.values())
      .map((r) => ({ ...r, areaList: Array.from(r.areas) }))
      .sort((a, b) => b.minutes - a.minutes || b.shifts - a.shifts);

    const areaSummary = Array.from(perAreaMap.values()).sort(
      (a, b) => b.filled - a.filled || b.shifts - a.shifts
    );

    return {
      shiftsCount: scopeShifts.length,
      totalAssignments,
      totalMinutes,
      activeMembers: ranking.length,
      ranking,
      areaSummary,
    };
  }, [shifts, statsEventId, eventMap, memberMap, userAbsences]);

  const renderShiftRow = (s: ShiftRecord, eventObj: ShiftEventRecord, showAreaChip = false) => {
    const assignees = s.assigneeIds || [];
    const guests = s.guestAssignees || [];
    const pendingSet = new Set(s.pendingAssigneeIds || []);
    const slots = Array.isArray(s.roleSlots) ? s.roleSlots : [];
    const hasSlots = slots.length > 0;
    const isFixed = Boolean(s.fixedAssignment);
    const st = getShiftSlotStats(s, userAbsences);
    const isJoined = assignees.includes(user._id);
    const myShiftAbs = isJoined ? getShiftUserAbsence(s, user._id, null, userAbsences) : null;
    const isPendingMe = pendingSet.has(user._id);
    const isCompleted = eventObj.status === 'completed';
    const isDraft = eventObj.status === 'draft';
    const myGlobalAbs = findAbsenceForUserOnDate(userAbsences, user._id, s.date);
    const overlaps = getOverlappingShiftsForUser(s);
    const dur = s.durationMinutes || computeDurationMinutes(s.startTime, s.endTime);
    const accentHex = normalizeHexColor(s.colorHex, eventObj.color);

    return (
      <div
        key={s._id}
        className={`rounded-xl border p-3 sm:p-3.5 transition ${
          isJoined && !myShiftAbs
            ? 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-400/75 dark:border-emerald-700/65'
            : st.hasFreedAbsenceSpot
            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-400/65 dark:border-amber-700/55'
            : 'bg-white dark:bg-[#23262B] border-[#D0D0D0] dark:border-[#3E424A]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Links: Zeit, Titel, Kapazitaet & Sperr-Status */}
          <div className="min-w-0 space-y-1 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {showAreaChip && (
                <span
                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  {s.areaName || s.categoryName || 'Bereich'}
                </span>
              )}
              {selectedEventDays.length > 1 && detailDay === 'all' && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#E6E6E6] dark:bg-[#32363E] text-[#333] dark:text-[#DDD]">
                  {formatYmdWeekdayDe(s.date)}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4]">
                <Clock className="h-3.5 w-3.5 text-[#1473e6]" />
                {s.startTime} – {s.endTime} Uhr
              </span>
              <span className="text-[11px] text-[#666] dark:text-[#A3A3A3]">
                ({formatMinutesAsHours(dur)})
              </span>

              {isFixed ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40">
                  <Lock className="h-2.5 w-2.5" /> Feste Zuteilung
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                  <Unlock className="h-2.5 w-2.5" /> Frei eintragen
                </span>
              )}

              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                  st.hasFreedAbsenceSpot
                    ? 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
                    : st.hasUnlimited && st.capacity === 0
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : st.isFull
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {st.hasFreedAbsenceSpot
                  ? `Vertretung gesucht! (${st.filled}${st.capacity > 0 ? `/${st.capacity}` : ''})`
                  : hasSlots
                  ? st.isFull
                    ? `Alle ${st.slotCount} Posten besetzt (${st.filled}/${st.capacity})`
                    : st.capacity > 0
                    ? `${st.filled} / ${st.capacity} Plätze • ${st.openSpots} frei`
                    : `${st.filled} Mitglieder • ${st.slotCount} Posten`
                  : st.hasUnlimited
                  ? `${st.filled} Mitglieder • Offen`
                  : st.isFull
                  ? `Voll besetzt (${st.filled}/${st.capacity})`
                  : `${st.filled} / ${st.capacity} Plätze • ${st.openSpots} frei`}
              </span>
            </div>

            {s.title && s.title.trim().toLowerCase() !== (s.areaName || '').trim().toLowerCase() && (
              <div className="text-xs font-bold text-[#333] dark:text-[#E2E2E2]">{s.title}</div>
            )}
            {s.description && (
              <div className="text-[11px] text-[#555] dark:text-[#A3A3A3]">{s.description}</div>
            )}

            {/* Informative Zeit-Info (niemals blockierend – Springer erlaubt!) */}
            {!isJoined && !isFixed && overlaps.length > 0 && (
              <div className="inline-flex items-center gap-1.5 text-[11px] text-teal-800 dark:text-teal-300 bg-teal-500/10 border border-teal-500/30 rounded-lg px-2 py-0.5">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Zeitgleich eingeteilt bei{' '}
                  <strong>{overlaps.map((o) => o.areaName || o.title).join(', ')}</strong> (Zusatz-Einsatz / Springer möglich)
                </span>
              </div>
            )}
          </div>

          {/* Rechts: Aktion bei normaler Schicht (ohne Posten) + Planer-Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!hasSlots && !isDraft && (
              <>
                {isJoined ? (
                  myShiftAbs ? (
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 px-2.5 py-2 text-[11px] font-bold">
                        Abwesend ({USER_ABSENCE_REASON_LABELS[myShiftAbs.reason]})
                      </span>
                      {myShiftAbs.source === 'shift' && (
                        <button
                          type="button"
                          disabled={busyKey === s._id}
                          onClick={() => void handleCancelAbsence(s, null)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F2F2F2] dark:bg-[#2F333B] px-2.5 py-2 text-[11px] font-bold"
                          title="Abwesenheit zurücknehmen"
                        >
                          <RotateCcw className="h-3 w-3" /> Doch dabei
                        </button>
                      )}
                    </div>
                  ) : isFixed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAbsenceReason('krankheit');
                        setAbsenceNote('');
                        setAlsoGlobalAbsence(false);
                        setAbsenceDialog({ shift: s, slotId: null, slotLabel: null });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-rose-600 text-white px-3 py-2 text-xs font-bold shadow-sm transition min-h-[40px]"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Krank / Urlaub melden</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey === s._id}
                      onClick={() => void handleJoinOrLeave(s, 'leave')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-rose-600 text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[40px]"
                    >
                      {isPendingMe ? <Ghost className="h-3.5 w-3.5" /> : <UserMinus className="h-3.5 w-3.5" />}
                      <span>
                        {busyKey === s._id
                          ? '...'
                          : isPendingMe
                          ? 'Eltern-OK offen (Austragen)'
                          : 'Eingetragen ✓ (Austragen)'}
                      </span>
                    </button>
                  )
                ) : myGlobalAbs ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 px-3 py-2 text-[11px] font-bold">
                    Abwesend ({USER_ABSENCE_REASON_LABELS[myGlobalAbs.reason]})
                  </span>
                ) : isCompleted ? (
                  <span className="rounded-xl bg-[#E0E0E0] dark:bg-[#32363E] text-[#666] dark:text-[#A3A3A3] px-3 py-2 text-[11px] font-bold">
                    Abgeschlossen
                  </span>
                ) : isFixed && !st.hasFreedAbsenceSpot ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-900 dark:text-amber-200 px-3 py-2 text-[11px] font-bold">
                    <Lock className="h-3.5 w-3.5" /> Zuteilung durch Leitung
                  </span>
                ) : st.isFull ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-bold">
                    <Check className="h-3.5 w-3.5" /> Voll besetzt
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyKey === s._id}
                    onClick={() => void handleJoinOrLeave(s, 'join')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[40px] ${
                      isFixed && st.hasFreedAbsenceSpot
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-[#1473e6] hover:bg-[#0d66d0]'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>
                      {busyKey === s._id
                        ? 'Speichert...'
                        : isFixed && st.hasFreedAbsenceSpot
                        ? 'Vertretung übernehmen'
                        : 'Schicht übernehmen'}
                    </span>
                  </button>
                )}
              </>
            )}

            {canManage && (
              <button
                type="button"
                onClick={() =>
                  setShiftModal({
                    event: eventObj,
                    initialMode: 'single',
                    initialAreaId: s.areaId,
                    editingShift: s,
                  })
                }
                className="p-2.5 rounded-xl border border-[#C0C0C0] dark:border-[#4A4E57] bg-[#F2F2F2] dark:bg-[#2F333B] hover:bg-[#E2E2E2] dark:hover:bg-[#3A3E46]"
                title="Schicht bearbeiten / Mitglieder zuteilen"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* MODUS A: SCHICHT MIT POSTEN (z. B. Pferde / Pommes / Grill) */}
        {hasSlots ? (
          <div className="mt-2.5 pt-2.5 border-t border-[#E6E6E6] dark:border-[#343840] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#555] dark:text-[#A8A8A8]">
              <span className="inline-flex items-center gap-1">
                <ListChecks className="h-3.5 w-3.5 text-indigo-500" />
                {isFixed
                  ? 'Feste Zuteilung pro Posten (Vertretung bei Krank/Urlaub möglich):'
                  : 'Posten / Auswahl für diese Schicht:'}
              </span>
              {myGlobalAbs && (
                <span className="text-rose-600 dark:text-rose-400">
                  Du bist abwesend ({USER_ABSENCE_REASON_LABELS[myGlobalAbs.reason]})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {slots.map((sl) => {
                const occ = getSlotOccupancy(s, sl, userAbsences);
                const slAssignees = sl.assigneeIds || [];
                const slGuests = guests.filter((g) => g.slotId === sl.id);
                const meInSlot = slAssignees.includes(user._id);
                const mySlotAbs = meInSlot
                  ? getShiftUserAbsence(s, user._id, sl.id, userAbsences)
                  : null;
                const slotBusy = busyKey === `${s._id}:${sl.id}`;

                return (
                  <div
                    key={sl.id}
                    className={`rounded-xl border px-3 py-2.5 flex flex-col gap-2 transition ${
                      meInSlot && !mySlotAbs
                        ? 'bg-emerald-500/12 border-emerald-500/55'
                        : occ.hasFreedAbsenceSpot
                        ? 'bg-amber-500/10 border-amber-500/50'
                        : 'bg-[#F6F6F8] dark:bg-[#1C1F24] border-[#D6D6DC] dark:border-[#3A3F48]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4] truncate">
                          {sl.label}
                        </div>
                        <div className="text-[10px] font-bold text-[#666] dark:text-[#A3A3A3]">
                          {occ.hasFreedAbsenceSpot ? (
                            <span className="text-amber-700 dark:text-amber-300">
                              Vertretungsplatz frei!
                            </span>
                          ) : occ.capacity === 0 ? (
                            `${occ.activeFilled} Mitglieder (offen)`
                          ) : occ.isFull ? (
                            `Besetzt (${occ.activeFilled}/${occ.capacity})`
                          ) : (
                            `${occ.activeFilled} / ${occ.capacity} • ${occ.openSpots} frei`
                          )}
                        </div>
                      </div>

                      {!isDraft && (
                        <div className="shrink-0">
                          {meInSlot ? (
                            mySlotAbs ? (
                              mySlotAbs.source === 'shift' ? (
                                <button
                                  type="button"
                                  disabled={slotBusy}
                                  onClick={() => void handleCancelAbsence(s, sl.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#525660] bg-white dark:bg-[#2A2E36] px-2 py-1 text-[10px] font-bold"
                                >
                                  <RotateCcw className="h-3 w-3" /> Doch dabei
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-rose-600">Abwesend</span>
                              )
                            ) : isFixed ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAbsenceReason('krankheit');
                                  setAbsenceNote('');
                                  setAlsoGlobalAbsence(false);
                                  setAbsenceDialog({ shift: s, slotId: sl.id, slotLabel: sl.label });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-rose-600 text-white px-2.5 py-1.5 text-[10px] font-bold transition"
                                title="Krank oder Urlaub melden (Platz wird zur Vertretung frei)"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                <span>Krank / Urlaub</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={slotBusy}
                                onClick={() => void handleJoinOrLeave(s, 'leave', sl.id, sl.label)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-rose-600 text-white px-2.5 py-1.5 text-[11px] font-bold transition"
                              >
                                {isPendingMe ? <Ghost className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                                <span>{slotBusy ? '...' : isPendingMe ? 'Eltern-OK' : 'Ich ✓'}</span>
                              </button>
                            )
                          ) : myGlobalAbs || isCompleted ? (
                            <span className="text-[10px] font-bold text-[#888]">—</span>
                          ) : isFixed && !occ.hasFreedAbsenceSpot ? (
                            <span
                              className="inline-flex items-center gap-0.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 px-2 py-1 text-[10px] font-bold"
                              title="Feste Zuteilung durch Admin, Manager oder Verwaltung"
                            >
                              <Lock className="h-2.5 w-2.5" /> Gesperrt
                            </span>
                          ) : occ.isFull ? (
                            <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-1 text-[10px] font-bold">
                              Voll
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={slotBusy}
                              onClick={() => void handleJoinOrLeave(s, 'join', sl.id, sl.label)}
                              className={`inline-flex items-center gap-1 rounded-lg text-white px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition ${
                                isFixed && occ.hasFreedAbsenceSpot
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : 'bg-[#1473e6] hover:bg-[#0d66d0]'
                              }`}
                            >
                              <UserPlus className="h-3 w-3" />
                              <span>
                                {slotBusy
                                  ? '...'
                                  : isFixed && occ.hasFreedAbsenceSpot
                                  ? 'Vertreten'
                                  : 'Wählen'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Eingeteilte Mitglieder & Externe in diesem Posten */}
                    {(slAssignees.length > 0 || slGuests.length > 0) && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {slAssignees.map((uid) => {
                          const m = memberMap.get(uid);
                          const name = m?.displayName || 'Unbekannt';
                          const isPend = pendingSet.has(uid);
                          const isMe = uid === user._id;
                          const abs = getShiftUserAbsence(s, uid, sl.id, userAbsences);
                          return (
                            <span
                              key={uid}
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                abs
                                  ? 'bg-rose-100 dark:bg-rose-950/50 border-rose-400/70 text-rose-800 dark:text-rose-200 line-through'
                                  : isPend
                                  ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-400/70 text-amber-900 dark:text-amber-200 border-dashed'
                                  : isMe
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-[#2C3038] border-[#C8C8C8] dark:border-[#4A4E57] text-[#1E1E1E] dark:text-[#EAEAEA]'
                              }`}
                            >
                              <span>{name}</span>
                              {abs && (
                                <span className="no-underline text-[9px]">
                                  ({USER_ABSENCE_REASON_LABELS[abs.reason]})
                                </span>
                              )}
                              {!abs && isPend && <Ghost className="h-2.5 w-2.5" />}
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => void handlePlannerRemoveMember(s, uid, sl.id)}
                                  className="ml-0.5 rounded-full hover:bg-black/20 px-0.5 text-[11px] leading-none no-underline"
                                  title={`${name} aus ${sl.label} entfernen`}
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          );
                        })}
                        {slGuests.map((g) => (
                          <span
                            key={g.id}
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border border-dashed bg-violet-500/15 border-violet-500/50 text-violet-900 dark:text-violet-200"
                          >
                            <span>
                              {g.name} <span className="opacity-75">(Extern)</span>
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleAdminRemoveGuest(s, g.id)}
                                className="ml-0.5 hover:text-rose-500 font-extrabold"
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* MODUS B: NORMALE SCHICHT OHNE POSTEN */
          <div className="mt-2.5 pt-2.5 border-t border-[#E6E6E6] dark:border-[#343840] flex flex-wrap items-center gap-1.5">
            {assignees.length === 0 && guests.length === 0 ? (
              <span className="text-[11px] text-[#777] dark:text-[#9A9A9A] italic">
                {isFixed
                  ? 'Noch keine Mitglieder durch die Leitung zugeteilt.'
                  : 'Noch keine Mitglieder eingetragen – sei das erste Mitglied!'}
              </span>
            ) : (
              <>
                {assignees.map((uid) => {
                  const m = memberMap.get(uid);
                  const name = m?.displayName || 'Unbekannt';
                  const isPend = pendingSet.has(uid);
                  const isMe = uid === user._id;
                  const abs = getShiftUserAbsence(s, uid, null, userAbsences);
                  return (
                    <span
                      key={uid}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                        abs
                          ? 'bg-rose-100 dark:bg-rose-950/50 border-rose-400/70 text-rose-800 dark:text-rose-200 line-through'
                          : isPend
                          ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-400/70 text-amber-900 dark:text-amber-200 border-dashed'
                          : isMe
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-[#EDEDED] dark:bg-[#31353D] border-[#C8C8C8] dark:border-[#4A4E57] text-[#1E1E1E] dark:text-[#EAEAEA]'
                      }`}
                    >
                      <span className="h-4 w-4 rounded-full bg-black/15 text-[9px] font-extrabold inline-flex items-center justify-center shrink-0 no-underline">
                        {getInitials(name)}
                      </span>
                      <span>{name}</span>
                      {abs && (
                        <span className="no-underline text-[10px]">
                          ({USER_ABSENCE_REASON_LABELS[abs.reason]})
                        </span>
                      )}
                      {!abs && isPend && (
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <Ghost className="h-3 w-3" /> Eltern-OK
                        </span>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void handlePlannerRemoveMember(s, uid)}
                          className="ml-0.5 rounded-full hover:bg-black/20 px-1 text-[11px] leading-none no-underline"
                          title={`${name} aus dieser Schicht entfernen`}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  );
                })}
                {guests.map((g) => (
                  <span
                    key={g.id}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border border-dashed bg-violet-500/15 border-violet-500/50 text-violet-900 dark:text-violet-200"
                  >
                    <span>
                      {g.name} <span className="opacity-75">(Extern)</span>
                    </span>
                    {g.note && <span className="text-[10px] opacity-75">• {g.note}</span>}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleAdminRemoveGuest(s, g.id)}
                        className="ml-0.5 hover:text-rose-500 font-extrabold"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderEventCard = (ev: ShiftEventRecord) => {
    const st = getEventStats(ev);
    const isDraft = ev.status === 'draft';
    const isPast = ev.status === 'completed' || (ev.endDate || ev.startDate) < todayStr;
    return (
      <div
        key={ev._id}
        className={`rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border shadow-sm overflow-hidden flex flex-col hover:border-[#1473e6] transition ${
          isDraft
            ? 'border-amber-500/70 dark:border-amber-500/60'
            : 'border-[#B8B8B8] dark:border-[#484C54]'
        }`}
      >
        <div
          className="h-2 w-full"
          style={{ backgroundColor: isDraft ? '#d97706' : ev.colorHex || '#16a34a' }}
        />
        <div className="p-4 flex-1 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                {isDraft ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40">
                    <EyeOff className="h-3 w-3" /> Entwurf (nur für Leitung sichtbar)
                  </span>
                ) : (
                  <>
                    {ev.syncToCalendar && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300">
                        <CalIcon className="h-3 w-3" /> Im Kalender
                      </span>
                    )}
                    {st.freedAbsenceCount > 0 ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-800 dark:text-rose-200">
                        Vertretung gesucht!
                      </span>
                    ) : isPast ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-500/15 text-zinc-600 dark:text-zinc-300">
                        Abgeschlossen / Vergangen
                      </span>
                    ) : st.openSpots > 0 ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                        Noch {st.openSpots} Plätze frei
                      </span>
                    ) : st.shiftCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Gut besetzt
                      </span>
                    ) : null}
                  </>
                )}
                {st.myCount > 0 && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                    Du bist {st.myCount}× eingeteilt
                  </span>
                )}
              </div>
              <h3 className="text-base font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4] truncate">
                {ev.title}
              </h3>
            </div>
            {canManage && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEventModal({ mode: 'edit', event: ev })}
                  className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                  title="Event & Bereiche bearbeiten"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEventModal({ mode: 'duplicate', event: ev })}
                  className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                  title="Event duplizieren"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteEvent(ev)}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/15"
                  title="Event löschen"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1 text-xs text-[#4A4A4A] dark:text-[#BDBDBD]">
            <div className="flex items-center gap-1.5 font-semibold">
              <CalIcon className="h-3.5 w-3.5 shrink-0 text-[#1473e6]" />
              <span>
                {formatEventDateRangeDe(ev.startDate, ev.endDate)}
                {!ev.allDay && ` • ${ev.startTime}–${ev.endTime} Uhr`}
              </span>
            </div>
            {ev.location && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{ev.location}</span>
              </div>
            )}
          </div>

          {/* Bereiche-Chips */}
          {ev.areas.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {ev.areas.slice(0, 8).map((a) => (
                <span
                  key={a.id}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border"
                  style={{
                    backgroundColor: hexToRgba(a.colorHex, 0.13),
                    borderColor: hexToRgba(a.colorHex, 0.35),
                    color: a.colorHex,
                  }}
                >
                  {a.fixedAssignment ? (
                    <Lock className="h-2.5 w-2.5" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: a.colorHex }} />
                  )}
                  {a.name}
                </span>
              ))}
            </div>
          )}

          {/* Fortschritt & Aktionen */}
          <div className="mt-auto pt-2 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span>
                {st.shiftCount} Schicht{st.shiftCount === 1 ? '' : 'en'} • {st.totalFilled}
                {st.totalCapacity > 0 ? ` / ${st.totalCapacity} Plätze` : ' Mitglieder eingeteilt'}
              </span>
              {st.totalCapacity > 0 && <span>{st.pct}%</span>}
            </div>
            <div className="h-2 rounded-full bg-[#D5D5D5] dark:bg-[#1E2126] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${st.pct}%`,
                  backgroundColor: st.openSpots === 0 && st.shiftCount > 0 ? '#16a34a' : ev.colorHex || '#1473e6',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isDraft && canManage && (
                <button
                  type="button"
                  disabled={busyKey === `event-status:${ev._id}`}
                  onClick={() => void handleSetEventStatus(ev, 'open')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm transition min-h-[40px]"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{busyKey === `event-status:${ev._id}` ? '...' : 'Veröffentlichen'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedEventId(ev._id);
                  setDetailDay('all');
                  setDetailFilter('all');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[40px]"
              >
                <Users className="h-3.5 w-3.5" />
                <span>{isDraft ? 'Vorplanen' : 'Öffnen'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintEvent(ev)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#23262B] hover:bg-[#E4E4E4] dark:hover:bg-[#383C44] px-3 py-2 text-xs font-bold transition min-h-[40px]"
                title="Einsatzliste drucken / Excel exportieren"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Druckliste</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-3.5">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-5 right-3 left-3 sm:left-auto z-50 sm:max-w-md rounded-xl px-4 py-3 text-xs font-bold shadow-xl border flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Kopfleiste (optimiert fuer Desktop & Mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-2xl p-3 sm:p-3.5 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconShifts className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
              Event- &amp; Schichtplaner
            </h1>
            <p className="hidden sm:block text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Vorplanen &amp; Veröffentlichen • Frei eintragen oder feste Zuteilung • Druckliste &amp; Kalender-Sync
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div className="inline-flex rounded-xl bg-[#D8D8D8] dark:bg-[#23262B] p-1 border border-[#BDBDBD] dark:border-[#444850] flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setMainTab('events')}
              className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mainTab === 'events'
                  ? 'bg-[#1473e6] text-white shadow-sm'
                  : 'text-[#333] dark:text-[#CCC] hover:bg-black/5'
              }`}
            >
              Events ({events.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMainTab('mine');
                setSelectedEventId(null);
              }}
              className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mainTab === 'mine'
                  ? 'bg-[#1473e6] text-white shadow-sm'
                  : 'text-[#333] dark:text-[#CCC] hover:bg-black/5'
              }`}
            >
              Meine ({myUpcomingShifts.length})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMainTab('stats');
                  setSelectedEventId(null);
                }}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center justify-center gap-1 ${
                  mainTab === 'stats'
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'text-[#333] dark:text-[#CCC] hover:bg-black/5'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Statistik</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {canManage && (
              <button
                type="button"
                onClick={() => setEventModal({ mode: 'create' })}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 sm:px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[38px]"
              >
                <Plus className="h-4 w-4" />
                <span>Neues Event</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData()}
              className="p-2 rounded-xl border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:bg-[#E4E4E4] min-h-[38px]"
              title="Aktualisieren"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
          ANSICHT 1A: EVENT-DETAIL
         ==================================================================== */}
      {mainTab === 'events' && selectedEvent && (
        <div className="space-y-3.5">
          {/* Entwurf-Hinweisbalken mit großem Veröffentlichen-Button */}
          {selectedEvent.status === 'draft' && canManage && (
            <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-500/60 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <EyeOff className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-200">
                    Entwurfsmodus – nur für Admin, Verwaltung &amp; Manager sichtbar
                  </div>
                  <p className="text-[11px] text-amber-900/90 dark:text-amber-200/85 mt-0.5">
                    Lege in Ruhe Bereiche, Schichten, feste Zuteilungen und Posten fest. Sobald du auf „Jetzt veröffentlichen“ klickst, sehen alle Mitglieder das Event (inkl. Kalender-Eintrag &amp; Benachrichtigung an vorab eingeteilte Mitglieder).
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === `event-status:${selectedEvent._id}`}
                onClick={() => void handleSetEventStatus(selectedEvent, 'open')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-extrabold shadow-md transition min-h-[42px]"
              >
                <Globe className="h-4 w-4" />
                <span>
                  {busyKey === `event-status:${selectedEvent._id}`
                    ? 'Veröffentlicht...'
                    : 'Jetzt veröffentlichen'}
                </span>
              </button>
            </div>
          )}

          {/* MOBILE-HIGHLIGHT: „Hier bist du eingeteilt“ direkt ganz oben im Event! */}
          {myShiftsInSelectedEvent.length > 0 && (
            <div className="rounded-2xl bg-emerald-600/12 border-2 border-emerald-500/55 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Hier bist du eingeteilt ({myShiftsInSelectedEvent.length})</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                  Deine Einsätze
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {myShiftsInSelectedEvent.map((ms) => {
                  const mySlots = getUserSlotLabels(ms, user._id);
                  const myAbs = getShiftUserAbsence(ms, user._id, null, userAbsences);
                  return (
                    <div
                      key={ms._id}
                      className="rounded-xl bg-white dark:bg-[#20242A] border border-emerald-500/40 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: normalizeHexColor(ms.colorHex, selectedEvent.color) }}
                          >
                            {ms.areaName || ms.title}
                          </span>
                          {mySlots.map((lbl) => (
                            <span
                              key={lbl}
                              className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800 dark:text-indigo-200"
                            >
                              {lbl}
                            </span>
                          ))}
                          {myAbs && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300">
                              Abwesend ({USER_ABSENCE_REASON_LABELS[myAbs.reason]})
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold mt-1">
                          {selectedEventDays.length > 1 ? `${formatYmdWeekdayDe(ms.date)} • ` : ''}
                          {ms.startTime}–{ms.endTime} Uhr
                        </div>
                      </div>
                      {!myAbs && ms.fixedAssignment && selectedEvent.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstSlot = (ms.roleSlots || []).find((sl) =>
                              (sl.assigneeIds || []).includes(user._id)
                            );
                            setAbsenceReason('krankheit');
                            setAbsenceNote('');
                            setAlsoGlobalAbsence(false);
                            setAbsenceDialog({
                              shift: ms,
                              slotId: firstSlot?.id || null,
                              slotLabel: firstSlot?.label || null,
                            });
                          }}
                          className="rounded-lg bg-amber-600 hover:bg-rose-600 text-white px-2.5 py-1.5 text-[10px] font-bold shrink-0"
                        >
                          Krank / Urlaub
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Event-Detail-Kopf */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#B8B8B8] dark:border-[#484C54] shadow-sm overflow-hidden">
            <div
              className="h-2 w-full"
              style={{
                backgroundColor:
                  selectedEvent.status === 'draft' ? '#d97706' : selectedEvent.colorHex || '#16a34a',
              }}
            />
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedEventId(null)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1473e6] hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Zurück zu allen Events</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4]">
                      {selectedEvent.title}
                    </h2>
                    {selectedEvent.status === 'draft' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                        <EyeOff className="h-3 w-3" /> Entwurf
                      </span>
                    ) : selectedEvent.syncToCalendar ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300">
                        <CalIcon className="h-3 w-3" /> Im Team-Kalender
                      </span>
                    ) : null}
                    {selectedEvent.status === 'completed' && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-zinc-500/20 text-zinc-700 dark:text-zinc-300">
                        <span>Abgeschlossen</span>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => void handleSetEventStatus(selectedEvent, 'open')}
                            className="underline text-[#1473e6] ml-1"
                          >
                            Wieder öffnen
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A4A4A] dark:text-[#BDBDBD]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <CalIcon className="h-3.5 w-3.5 text-[#1473e6]" />
                      {formatEventDateRangeDe(selectedEvent.startDate, selectedEvent.endDate)}
                      {!selectedEvent.allDay && ` • ${selectedEvent.startTime}–${selectedEvent.endTime} Uhr`}
                    </span>
                    {selectedEvent.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {selectedEvent.location}
                      </span>
                    )}
                  </div>
                  {selectedEvent.description && (
                    <p className="text-xs text-[#555] dark:text-[#B0B0B0] max-w-3xl">
                      {selectedEvent.description}
                    </p>
                  )}
                </div>

                {/* Aktionsbuttons rechts */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPrintEvent(selectedEvent)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E3238] hover:bg-[#1F2328] text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[38px]"
                  >
                    <Printer className="h-4 w-4 text-sky-400" />
                    <span>Einsatzliste drucken</span>
                  </button>

                  <a
                    href={`/api/shifts/export?eventId=${encodeURIComponent(selectedEvent._id)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#23262B] hover:bg-[#E4E4E4] px-3 py-2 text-xs font-bold transition min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.ics</span>
                  </a>

                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setShiftModal({
                            event: selectedEvent,
                            initialMode: 'single',
                            initialAreaId: selectedEvent.areas[0]?.id || null,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[38px]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Schicht / Zeitblöcke</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEventModal({ mode: 'edit', event: selectedEvent })}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#F4F4F4] dark:bg-[#23262B] hover:bg-[#E4E4E4] px-3 py-2 text-xs font-bold transition min-h-[38px]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Bereiche / Event</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Kennzahlen */}
              {(() => {
                const st = getEventStats(selectedEvent);
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#D4D4D4] dark:border-[#40444C]">
                    <div className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Bereiche</div>
                      <div className="text-lg font-extrabold">{selectedEvent.areas.length}</div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Schichten</div>
                      <div className="text-lg font-extrabold">{st.shiftCount}</div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Besetzt</div>
                      <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {st.totalFilled}
                        {st.totalCapacity > 0 && (
                          <span className="text-xs font-bold text-[#666] dark:text-[#AAA]"> / {st.totalCapacity}</span>
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] p-2.5">
                      <div className="text-[10px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Noch offen</div>
                      <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                        {st.openSpots}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Filter- & Ansichtsleiste */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedEventDays.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailDay('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      detailDay === 'all'
                        ? 'bg-[#2E3238] text-white border-[#2E3238]'
                        : 'bg-[#EDEDED] dark:bg-[#2F3238] border-[#BDBDBD] dark:border-[#484C54]'
                    }`}
                  >
                    Alle Tage
                  </button>
                  {selectedEventDays.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDetailDay(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        detailDay === d
                          ? 'bg-[#2E3238] text-white border-[#2E3238]'
                          : 'bg-[#EDEDED] dark:bg-[#2F3238] border-[#BDBDBD] dark:border-[#484C54]'
                      }`}
                    >
                      {formatYmdWeekdayDe(d)}
                    </button>
                  ))}
                </>
              )}

              {(
                [
                  { id: 'all', label: 'Alle' },
                  { id: 'mine', label: `Meine (${myShiftsInSelectedEvent.length})` },
                  { id: 'open', label: 'Frei / Vertretung' },
                ] as Array<{ id: DetailFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDetailFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    detailFilter === f.id
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-[#EDEDED] dark:bg-[#2F3238] border-[#BDBDBD] dark:border-[#484C54]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl bg-[#D8D8D8] dark:bg-[#23262B] p-1 border border-[#BDBDBD] dark:border-[#444850]">
              <button
                type="button"
                onClick={() => setDetailLayout('areas')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  detailLayout === 'areas' ? 'bg-white dark:bg-[#383C44] shadow-sm' : 'opacity-75'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Bereiche</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailLayout('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  detailLayout === 'table' ? 'bg-white dark:bg-[#383C44] shadow-sm' : 'opacity-75'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>Zeitplan</span>
              </button>
            </div>
          </div>

          {/* Bereiche-Ansicht */}
          {detailLayout === 'areas' ? (
            selectedEvent.areas.length === 0 ? (
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-dashed border-[#A8A8A8] dark:border-[#525660] p-8 text-center space-y-3">
                <p className="text-sm font-bold">Für dieses Event sind noch keine Bereiche angelegt.</p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setEventModal({ mode: 'edit', event: selectedEvent })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] text-white px-4 py-2 text-xs font-bold"
                  >
                    <Plus className="h-4 w-4" /> Bereiche hinzufügen
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {selectedEvent.areas.map((area) => {
                  const areaShifts = filteredDetailShifts.filter((s) => s.areaId === area.id);
                  const allAreaShifts = selectedEventShifts.filter((s) => s.areaId === area.id);
                  const areaFilled = allAreaShifts.reduce(
                    (sum, s) => sum + getShiftSlotStats(s, userAbsences).filled,
                    0
                  );
                  const areaCap = allAreaShifts.reduce(
                    (sum, s) => sum + getShiftSlotStats(s, userAbsences).capacity,
                    0
                  );
                  const isAreaFixed = Boolean(area.fixedAssignment);
                  const areaToggleBusy = busyKey === `area-fixed:${area.id}`;

                  return (
                    <div
                      key={area.id}
                      className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] shadow-sm overflow-hidden flex flex-col"
                    >
                      {/* Bereichs-Kopf mit direktem 1-Klick Frei/Gesperrt-Schalter für Admin/Manager/Verwaltung */}
                      <div
                        className="px-3.5 sm:px-4 py-3 bg-[#E3E3E3] dark:bg-[#26292F] border-b border-[#CCCCCC] dark:border-[#42464E] flex flex-wrap items-center justify-between gap-2"
                        style={{ borderLeft: `6px solid ${area.colorHex}` }}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="font-extrabold text-sm sm:text-base text-[#1E1E1E] dark:text-[#F4F4F4] truncate">
                              {area.name}
                            </h3>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white dark:bg-[#353942] border border-[#C8C8C8] dark:border-[#4E525B]">
                              {areaCap > 0
                                ? `${areaFilled} / ${areaCap} Plätze`
                                : `${areaFilled} Mitglieder`}
                            </span>

                            {canManage ? (
                              <button
                                type="button"
                                disabled={areaToggleBusy}
                                onClick={() =>
                                  void handleToggleAreaFixed(
                                    selectedEvent,
                                    area.id,
                                    area.name,
                                    !isAreaFixed
                                  )
                                }
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold border transition ${
                                  isAreaFixed
                                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-900 dark:text-amber-200 hover:bg-amber-500/30'
                                    : 'bg-emerald-500/15 border-emerald-500/45 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25'
                                }`}
                                title={
                                  isAreaFixed
                                    ? 'Aktuell GESPERRT (nur Admin/Manager/Verwaltung teilen zu) – klicken für „Frei eintragen“'
                                    : 'Aktuell FREI EINTRAGEN (alle Mitglieder dürfen sich eintragen) – klicken für „Gesperrt“'
                                }
                              >
                                {isAreaFixed ? (
                                  <Lock className="h-3 w-3" />
                                ) : (
                                  <Unlock className="h-3 w-3" />
                                )}
                                <span>
                                  {areaToggleBusy
                                    ? '...'
                                    : isAreaFixed
                                    ? 'Gesperrt (Leitung)'
                                    : 'Frei eintragen'}
                                </span>
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold border ${
                                  isAreaFixed
                                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-900 dark:text-amber-200'
                                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                                }`}
                              >
                                {isAreaFixed ? (
                                  <>
                                    <Lock className="h-2.5 w-2.5" /> Feste Zuteilung
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="h-2.5 w-2.5" /> Frei eintragen
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                          {area.description && (
                            <p className="text-[11px] text-[#555] dark:text-[#A3A3A3] mt-0.5">
                              {area.description}
                            </p>
                          )}
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setShiftModal({
                                  event: selectedEvent,
                                  initialMode: 'single',
                                  initialAreaId: area.id,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1.5 text-[11px] font-bold transition"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Schicht</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setShiftModal({
                                  event: selectedEvent,
                                  initialMode: 'generate',
                                  initialAreaId: area.id,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#525660] bg-white dark:bg-[#31353D] hover:bg-[#F2F2F2] px-2.5 py-1.5 text-[11px] font-bold transition"
                            >
                              <Zap className="h-3.5 w-3.5 text-amber-500" />
                              <span>Zeitblöcke</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="p-3 space-y-2.5 flex-1">
                        {areaShifts.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-[#C0C0C0] dark:border-[#484C54] p-4 text-center text-xs text-[#666] dark:text-[#A3A3A3]">
                            {allAreaShifts.length === 0
                              ? 'Noch keine Schichten in diesem Bereich angelegt.'
                              : 'Keine Schichten passen zum aktiven Filter.'}
                          </div>
                        ) : (
                          areaShifts.map((s) => renderShiftRow(s, selectedEvent, false))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-2.5">
              {filteredDetailShifts.length === 0 ? (
                <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-dashed border-[#A8A8A8] dark:border-[#525660] p-8 text-center text-xs text-[#666] dark:text-[#A3A3A3]">
                  Keine Schichten für diesen Filter vorhanden.
                </div>
              ) : (
                filteredDetailShifts.map((s) => renderShiftRow(s, selectedEvent, true))
              )}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          ANSICHT 1B: EVENT-ÜBERSICHT (Mobile-Highlights + Entwürfe + Events)
         ==================================================================== */}
      {mainTab === 'events' && !selectedEvent && (
        <div className="space-y-5">
          {/* MOBILE- & SCHNELLÜBERSICHT: Deine nächsten Einsätze ganz oben! */}
          {myUpcomingShifts.length > 0 && (
            <div className="rounded-2xl bg-emerald-600/12 border-2 border-emerald-500/50 p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Deine nächsten Einsätze ({myUpcomingShifts.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setMainTab('mine')}
                  className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  Alle ansehen →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {myUpcomingShifts.slice(0, 6).map((s) => {
                  const ev = s.eventId ? eventMap.get(s.eventId) : null;
                  const mySlots = getUserSlotLabels(s, user._id);
                  const myAbs = getShiftUserAbsence(s, user._id, null, userAbsences);
                  return (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => {
                        if (ev) {
                          setSelectedEventId(ev._id);
                          setDetailDay('all');
                          setDetailFilter('all');
                        }
                      }}
                      className="text-left rounded-xl bg-white dark:bg-[#20242A] border border-emerald-500/35 hover:border-emerald-500 p-3 transition shadow-sm"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold truncate">
                          {ev?.title || s.eventTitle || s.title}
                        </span>
                        <span
                          className="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: normalizeHexColor(s.colorHex, s.color) }}
                        >
                          {s.areaName || s.categoryName || 'Schicht'}
                        </span>
                        {mySlots.map((lbl) => (
                          <span
                            key={lbl}
                            className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800 dark:text-indigo-200"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-[#4A4A4A] dark:text-[#BDBDBD] font-semibold mt-1 flex items-center justify-between gap-2">
                        <span>
                          {formatYmdWeekdayDe(s.date)} • {s.startTime}–{s.endTime}
                        </span>
                        {myAbs && (
                          <span className="text-rose-600 font-extrabold">
                            Abwesend
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ENTWÜRFE / VORPLANUNG (nur sichtbar für Admin, Verwaltung & Manager!) */}
          {canManage && draftEvents.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                <EyeOff className="h-4 w-4" />
                <span>Vorplanung / Entwürfe ({draftEvents.length}) – noch nicht für Mitglieder sichtbar</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {draftEvents.map(renderEventCard)}
              </div>
            </div>
          )}

          {/* KOMMENDE VERÖFFENTLICHTE EVENTS */}
          <div className="space-y-2.5">
            {draftEvents.length > 0 && (
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3A3A3]">
                Veröffentlichte Events ({upcomingEvents.length})
              </div>
            )}
            {upcomingEvents.length === 0 && draftEvents.length === 0 && !loading ? (
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-dashed border-[#A8A8A8] dark:border-[#525660] p-8 sm:p-10 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center mx-auto">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-base font-extrabold">Noch kein kommendes Event veröffentlicht</h2>
                <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] max-w-md mx-auto">
                  Plane Events wie <strong>Ponyfest</strong> oder <strong>Ponyführen</strong> zuerst als Entwurf vor, lege freie oder gesperrte Bereiche fest und veröffentliche das Event, sobald alles steht.
                </p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setEventModal({ mode: 'create' })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-5 py-2.5 text-xs font-bold shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Erstes Event vorplanen</span>
                  </button>
                )}
              </div>
            ) : upcomingEvents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {upcomingEvents.map(renderEventCard)}
              </div>
            ) : null}
          </div>

          {/* Vergangene / Abgeschlossene Events */}
          {pastEvents.length > 0 && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowPastEvents((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3A3A3] hover:text-[#1473e6]"
              >
                {showPastEvents ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <span>Vergangene &amp; abgeschlossene Events ({pastEvents.length})</span>
              </button>
              {showPastEvents && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 opacity-90">
                  {pastEvents.map(renderEventCard)}
                </div>
              )}
            </div>
          )}

          {/* Altbestand an Einzelschichten (nur Admin) */}
          {isAdmin && legacyStandaloneShifts.length > 0 && (
            <div className="rounded-2xl bg-[#E6E6E6] dark:bg-[#2A2D33] border border-[#C0C0C0] dark:border-[#444850] p-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowLegacyShifts((v) => !v)}
                className="flex items-center justify-between w-full text-left text-xs font-bold text-[#444] dark:text-[#CCC]"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showLegacyShifts ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <span>Bisherige Einzelschichten ohne Event-Zuordnung ({legacyStandaloneShifts.length})</span>
                </span>
              </button>
              {showLegacyShifts && (
                <div className="space-y-2 pt-1">
                  {legacyStandaloneShifts.slice(0, 40).map((s) => (
                    <div
                      key={s._id}
                      className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D0D0D0] dark:border-[#3E424A] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold">{s.title}</span>{' '}
                        <span className="text-[#666] dark:text-[#AAA]">
                          • {formatYmdWeekdayDe(s.date)} • {s.startTime}–{s.endTime} Uhr
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(s.assigneeIds || []).includes(user._id) ? (
                          <button
                            type="button"
                            onClick={() => void handleJoinOrLeave(s, 'leave')}
                            className="rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2.5 py-1 text-[11px] font-bold"
                          >
                            Austragen
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleJoinOrLeave(s, 'join')}
                            className="rounded-lg bg-[#1473e6] text-white px-2.5 py-1 text-[11px] font-bold"
                          >
                            Übernehmen
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          ANSICHT 2: MEINE SCHICHTEN
         ==================================================================== */}
      {mainTab === 'mine' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">
              Deine eingeteilten Schichten ({myShifts.length})
            </h2>
            <a
              href="/api/shifts/export?mine=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E3238] hover:bg-[#1F2328] text-white px-3.5 py-2 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              <span>Meine Schichten als .ics speichern</span>
            </a>
          </div>

          {myShifts.length === 0 ? (
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-dashed border-[#A8A8A8] dark:border-[#525660] p-8 text-center space-y-2">
              <p className="text-sm font-bold">Du bist aktuell noch in keiner Schicht eingeteilt.</p>
              <p className="text-xs text-[#606060] dark:text-[#A3A3A3]">
                Öffne ein Event, um freie Schichten zu übernehmen oder deine Zuteilungen zu sehen.
              </p>
              <button
                type="button"
                onClick={() => setMainTab('events')}
                className="rounded-xl bg-[#1473e6] text-white px-4 py-2 text-xs font-bold mt-2"
              >
                Zu den Events
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {myShifts.map((s) => {
                const ev = s.eventId ? eventMap.get(s.eventId) : null;
                const isPend = (s.pendingAssigneeIds || []).includes(user._id);
                const isPast = s.date < todayStr;
                const mySlotLabels = getUserSlotLabels(s, user._id);
                const myAbs = getShiftUserAbsence(s, user._id, null, userAbsences);
                return (
                  <div
                    key={s._id}
                    className={`rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      isPast ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev && (
                          <span className="text-xs font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4]">
                            {ev.title}
                          </span>
                        )}
                        <span
                          className="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white"
                          style={{ backgroundColor: normalizeHexColor(s.colorHex, s.color) }}
                        >
                          {s.areaName || s.categoryName || s.title}
                        </span>
                        {mySlotLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-indigo-800 dark:text-indigo-200"
                          >
                            <ListChecks className="h-3 w-3" /> {lbl}
                          </span>
                        ))}
                        {s.fixedAssignment && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            <Lock className="h-2.5 w-2.5" /> Feste Zuteilung
                          </span>
                        )}
                        {myAbs && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300">
                            Abwesend ({USER_ABSENCE_REASON_LABELS[myAbs.reason]})
                          </span>
                        )}
                        {isPend && !myAbs && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                            <Ghost className="h-3 w-3" /> Wartet auf Eltern-Bestätigung
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#4A4A4A] dark:text-[#BDBDBD] flex flex-wrap items-center gap-3">
                        <span className="font-bold">
                          {formatYmdWeekdayDe(s.date)} • {s.startTime}–{s.endTime} Uhr
                        </span>
                        {s.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {s.location}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {ev && (
                        <button
                          type="button"
                          onClick={() => {
                            setMainTab('events');
                            setSelectedEventId(ev._id);
                          }}
                          className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-1.5 text-xs font-bold"
                        >
                          Zum Event
                        </button>
                      )}
                      {!isPast && !myAbs && (
                        s.fixedAssignment ? (
                          <button
                            type="button"
                            onClick={() => {
                              const firstSlot = (s.roleSlots || []).find((sl) =>
                                (sl.assigneeIds || []).includes(user._id)
                              );
                              setAbsenceReason('krankheit');
                              setAbsenceNote('');
                              setAlsoGlobalAbsence(false);
                              setAbsenceDialog({
                                shift: s,
                                slotId: firstSlot?.id || null,
                                slotLabel: firstSlot?.label || null,
                              });
                            }}
                            className="rounded-xl bg-amber-600 hover:bg-rose-600 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            Krank / Urlaub
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === s._id}
                            onClick={() => void handleJoinOrLeave(s, 'leave')}
                            className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            Austragen
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          ANSICHT 3: STATISTIK (NUR ADMIN)
         ==================================================================== */}
      {mainTab === 'stats' && isAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Award className="h-4 w-4 text-amber-500" />
              <span>Mitglieder- &amp; Bereichs-Auswertung</span>
            </h2>
            <select
              value={statsEventId}
              onChange={(e) => setStatsEventId(e.target.value)}
              className="rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">Alle veröffentlichten Events zusammen</option>
              {events.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.title} ({formatYmdWeekdayDe(ev.startDate)}){ev.status === 'draft' ? ' [Entwurf]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4">
              <div className="text-[11px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Schichten</div>
              <div className="text-2xl font-extrabold mt-1">{statsData.shiftsCount}</div>
            </div>
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4">
              <div className="text-[11px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Besetzungen</div>
              <div className="text-2xl font-extrabold mt-1 text-emerald-600 dark:text-emerald-400">
                {statsData.totalAssignments}
              </div>
            </div>
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4">
              <div className="text-[11px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Einsatz-Stunden</div>
              <div className="text-2xl font-extrabold mt-1 text-[#1473e6]">
                {formatMinutesAsHours(statsData.totalMinutes)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4">
              <div className="text-[11px] font-bold uppercase text-[#666] dark:text-[#9E9E9E]">Aktive Mitglieder</div>
              <div className="text-2xl font-extrabold mt-1">{statsData.activeMembers}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3A3A3]">
                Mitglieder-Übersicht ({statsData.ranking.length})
              </h3>
              {statsData.ranking.length === 0 ? (
                <p className="text-xs text-[#666] dark:text-[#A3A3A3]">Noch keine Einsätze vorhanden.</p>
              ) : (
                <div className="space-y-2">
                  {statsData.ranking.map((r, idx) => (
                    <div
                      key={r.userId}
                      className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {idx + 1}. {r.name}
                        </div>
                        <div className="text-[10px] text-[#666] dark:text-[#A3A3A3] truncate">
                          {r.areaList.join(', ')}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-extrabold text-[#1473e6]">
                          {formatMinutesAsHours(r.minutes)}
                        </div>
                        <div className="text-[10px] text-[#666] dark:text-[#A3A3A3]">
                          {r.shifts} Schicht{r.shifts === 1 ? '' : 'en'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3A3A3]">
                Bereiche ({statsData.areaSummary.length})
              </h3>
              {statsData.areaSummary.length === 0 ? (
                <p className="text-xs text-[#666] dark:text-[#A3A3A3]">Noch keine Bereiche vorhanden.</p>
              ) : (
                <div className="space-y-2">
                  {statsData.areaSummary.map((a) => (
                    <div
                      key={a.name}
                      className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      style={{ borderLeft: `4px solid ${a.colorHex}` }}
                    >
                      <div>
                        <div className="font-bold">{a.name}</div>
                        <div className="text-[10px] text-[#666] dark:text-[#A3A3A3]">
                          {a.shifts} Schicht(en) • {formatMinutesAsHours(a.minutes)} Einsatzzeit
                        </div>
                      </div>
                      <div className="font-extrabold shrink-0">
                        {a.filled}
                        {a.capacity > 0 ? ` / ${a.capacity}` : ''} besetzt
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ALTLASTEN / ALTE TEST-SCHICHTEN OHNE EVENT BEREINIGEN */}
          {legacyStandaloneShifts.length > 0 && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/45 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {legacyStandaloneShifts.length} alte / verwaiste Test-Schichten ohne Event gefunden
                  </span>
                </div>
                <p className="text-[11px] text-[#4A4A4A] dark:text-[#C4C4C4]">
                  Diese Alt-Einträge werden in der Statistik oben bereits ignoriert und können hier dauerhaft aus der Datenbank entfernt werden.
                </p>
              </div>
              <button
                type="button"
                disabled={cleaningStats}
                onClick={() => void handleCleanupLegacyShifts()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-extrabold shrink-0 shadow-sm"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {cleaningStats
                    ? 'Löscht...'
                    : `Alle ${legacyStandaloneShifts.length} Test-Schichten löschen`}
                </span>
              </button>
            </div>
          )}

          {/* EVENTS IN DER STATISTIK VERWALTEN & ÄLTERE EVENTS LÖSCHEN */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#BDBDBD] dark:border-[#484C54] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3A3A3]">
                Events verwalten &amp; ältere Events löschen ({events.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {selectedStatsEventIds.length > 0 && (
                  <button
                    type="button"
                    disabled={cleaningStats}
                    onClick={() => void handleDeleteSelectedStatsEvents()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-bold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Ausgewählte löschen ({selectedStatsEventIds.length})</span>
                  </button>
                )}
                {pastEvents.length > 0 && (
                  <button
                    type="button"
                    disabled={cleaningStats}
                    onClick={() => void handleCleanupPastEvents()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 px-3 py-1.5 text-xs font-bold transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Alle {pastEvents.length} vergangenen Events löschen</span>
                  </button>
                )}
              </div>
            </div>

            {events.length === 0 ? (
              <p className="text-xs text-[#666] dark:text-[#A3A3A3]">Keine Events vorhanden.</p>
            ) : (
              <div className="space-y-2">
                {[...pastEvents, ...draftEvents, ...upcomingEvents].map((ev) => {
                  const evShifts = shiftsByEventId.get(ev._id) || [];
                  const isPast = ev.status === 'completed' || (ev.endDate || ev.startDate) < todayStr;
                  const isDraft = ev.status === 'draft';
                  const checked = selectedStatsEventIds.includes(ev._id);
                  return (
                    <div
                      key={ev._id}
                      className="rounded-xl bg-white dark:bg-[#23262B] border border-[#D4D4D4] dark:border-[#3E424A] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedStatsEventIds((prev) =>
                              prev.includes(ev._id)
                                ? prev.filter((id) => id !== ev._id)
                                : [...prev, ev._id]
                            )
                          }
                          className="h-4 w-4 accent-[#1473e6] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold truncate">{ev.title}</span>
                            {isDraft ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                Entwurf / Test (nicht in Gesamtstatistik)
                              </span>
                            ) : isPast ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-700 dark:text-slate-300">
                                Vergangen
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                Aktiv
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#666] dark:text-[#A3A3A3]">
                            {formatEventDateRangeDe(ev.startDate, ev.endDate)} • {evShifts.length} Schicht(en)
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setStatsEventId(ev._id)}
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A4E57] px-2.5 py-1.5 text-[11px] font-bold hover:border-[#1473e6]"
                        >
                          Auswerten
                        </button>
                        <button
                          type="button"
                          disabled={cleaningStats}
                          onClick={() => void handleDeleteEvent(ev)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-700 hover:text-white dark:text-rose-300 px-2.5 py-1.5 text-[11px] font-bold transition"
                          title="Event inkl. aller Schichten löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Löschen</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          MODALS
         ==================================================================== */}
      {eventModal && (
        <EventEditorModal
          mode={eventModal.mode}
          event={eventModal.event}
          horses={horses}
          shiftCountByArea={
            eventModal.event
              ? (shiftsByEventId.get(eventModal.event._id) || []).reduce<Record<string, number>>(
                  (acc, s) => {
                    if (s.areaId) acc[s.areaId] = (acc[s.areaId] || 0) + 1;
                    return acc;
                  },
                  {}
                )
              : undefined
          }
          onSaved={async (saved) => {
            await loadData();
            setMainTab('events');
            setSelectedEventId(saved._id);
            showToast(
              'ok',
              eventModal.mode === 'edit'
                ? `Event „${saved.title}“ aktualisiert.`
                : saved.status === 'draft'
                ? `Event-Entwurf „${saved.title}“ gespeichert (nur für Leitung sichtbar, bis du es veröffentlichst).`
                : `Event „${saved.title}“ veröffentlicht${saved.syncToCalendar ? ' und in den Team-Kalender übernommen' : ''}!`
            );
          }}
          onClose={() => setEventModal(null)}
        />
      )}

      {shiftModal && (
        <EventShiftModal
          event={shiftModal.event}
          initialMode={shiftModal.initialMode}
          initialAreaId={shiftModal.initialAreaId}
          editingShift={shiftModal.editingShift}
          members={members}
          horses={horses}
          userAbsences={userAbsences}
          isAdmin={isAdmin}
          onSaved={async () => {
            await loadData();
            showToast('ok', 'Schichten wurden gespeichert.');
            window.dispatchEvent(new Event('hr-notifications-changed'));
          }}
          onClose={() => setShiftModal(null)}
        />
      )}

      {printEvent && (
        <EventPrintModal
          event={printEvent}
          shifts={shiftsByEventId.get(printEvent._id) || []}
          members={members}
          userAbsences={userAbsences}
          canManage={canManage}
          onClose={() => setPrintEvent(null)}
        />
      )}

      {/* Krank / Urlaub melden Modal (gibt Platz zur Vertretung frei) */}
      {absenceDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="w-full max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#A8A8A8] dark:border-[#4A4E57] shadow-2xl overflow-hidden">
            <div className="px-4 py-3.5 bg-amber-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <AlertTriangle className="h-4 w-4" />
                <span>Krank / Urlaub melden</span>
              </div>
              <button
                type="button"
                onClick={() => setAbsenceDialog(null)}
                className="p-1 rounded-lg hover:bg-white/20"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmitAbsence} className="p-4 space-y-3.5 text-xs">
              <p className="text-[#444] dark:text-[#CCC]">
                Für <strong>{absenceDialog.shift.areaName || absenceDialog.shift.title}</strong>
                {absenceDialog.slotLabel ? ` (${absenceDialog.slotLabel})` : ''} am{' '}
                <strong>{formatYmdWeekdayDe(absenceDialog.shift.date)}</strong> (
                {absenceDialog.shift.startTime}–{absenceDialog.shift.endTime} Uhr): Dein Platz wird sofort als{' '}
                <strong>freier Vertretungsplatz</strong> für andere Mitglieder freigegeben und die Leitung wird benachrichtigt.
              </p>

              <div>
                <label className="block font-bold mb-1">Grund</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'krankheit', label: 'Krank' },
                      { id: 'urlaub', label: 'Urlaub' },
                      { id: 'sonstiges', label: 'Verhindert' },
                    ] as Array<{ id: UserAbsenceReason; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAbsenceReason(opt.id)}
                      className={`py-2 rounded-xl font-bold border transition ${
                        absenceReason === opt.id
                          ? 'bg-[#1473e6] text-white border-[#1473e6]'
                          : 'bg-white dark:bg-[#23262B] border-[#B8B8B8] dark:border-[#525660]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Kurze Notiz (optional)</label>
                <input
                  type="text"
                  placeholder="z. B. Liege mit Erkältung flach..."
                  value={absenceNote}
                  onChange={(e) => setAbsenceNote(e.target.value)}
                  className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525660] bg-white dark:bg-[#23262B] px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoGlobalAbsence}
                  onChange={(e) => setAlsoGlobalAbsence(e.target.checked)}
                  className="h-4 w-4 accent-[#1473e6]"
                />
                <span>Mich auch allgemein für diesen Tag als abwesend eintragen</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444850]">
                <button
                  type="button"
                  onClick={() => setAbsenceDialog(null)}
                  className="rounded-xl border border-[#B0B0B0] dark:border-[#525660] bg-[#E2E2E2] dark:bg-[#3A3E46] px-4 py-2 font-semibold"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={busyKey === `abs:${absenceDialog.shift._id}`}
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 shadow-sm"
                >
                  {busyKey === `abs:${absenceDialog.shift._id}`
                    ? 'Meldet...'
                    : 'Abwesend melden & Platz freigeben'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
