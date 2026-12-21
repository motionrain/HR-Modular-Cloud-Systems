'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight,
  GripVertical, HandHeart, Plus, RefreshCw, Repeat, Settings2,
  Trash2, UserMinus, UserPlus, X, XCircle, Ghost, Check, ClipboardCheck, History, Smartphone, Table2, SlidersHorizontal,
  Clock, HelpCircle, ShieldCheck, UserCheck,
} from 'lucide-react';
import {
  PonyAbsenceReason, PonyAssignmentRecord, PonyHorseRecord,
  PonyRecurrenceMode, PublicUser, UserAbsenceRecord, WorkspaceCustomizationConfig,
} from '@/types';
import { canManagePonyPlan, canViewPonyHistory } from '@/lib/roles';
import {
  findAbsenceForUserOnDate, formatCareActivitiesText, formatYmdShortDe, getWeekParityInfo,
  isFooterHorse, PONY_ABSENCE_LABELS, PONY_CARE_MOOD_MAP, PONY_RECURRENCE_BADGE_META, PONY_RECURRENCE_LABELS, USER_ABSENCE_REASON_LABELS,
} from '@/lib/pony';
import { formatDateYmd, getMondayOfWeek, hexToRgba, parseYmd } from '@/lib/shifts';
import { IconPony } from '@/components/icons/HRIcons';
import { DEFAULT_WORKSPACE_TEXTS } from '@/lib/workspace-config';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';
import { PonyHorsesModal } from '@/components/pony/PonyHorsesModal';
import { UserAbsenceModal } from '@/components/pony/UserAbsenceModal';
import { PonyCareDocModal } from '@/components/pony/PonyCareDocModal';
import { PonyHistoryView } from '@/components/pony/PonyHistoryView';
import { PonyMobileView } from '@/components/pony/PonyMobileView';

interface MemberItem {
  _id: string;
  username: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
}

const WEEKDAYS_FULL = [
  'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag',
];
const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function PonyPlanModule({
  user,
  workspaceConfig,
}: {
  user: PublicUser;
  workspaceConfig?: WorkspaceCustomizationConfig;
}) {
  const wsTexts = workspaceConfig?.texts || DEFAULT_WORKSPACE_TEXTS;
  const [canManage, setCanManage] = useState<boolean>(() => canManagePonyPlan(user.role));
  const canViewHistory = canViewPonyHistory(user.role);
  const [activeTab, setActiveTab] = useState<'plan' | 'history'>('plan');
  const [careDocTarget, setCareDocTarget] = useState<PonyAssignmentRecord | null>(null);
  const today = useMemo(() => new Date(), []);
  const todayYmd = formatDateYmd(today);

  // Einstellbare Wochenanzahl: 1 bis 6 Wochen
  const [weeksCount, setWeeksCount] = useState<number>(2);
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [mobileSelectedDate, setMobileSelectedDate] = useState<string>(todayYmd);
  const [mobileDisplayMode, setMobileDisplayMode] = useState<'cards' | 'table'>('cards');
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState<boolean>(false);
  const isAdmin = user.role === 'admin';
  const [filterMode, setFilterMode] = useState<'all' | 'mine' | 'absent' | 'uncertain'>('all');

  const [horses, setHorses] = useState<PonyHorseRecord[]>([]);
  const [assignments, setAssignments] = useState<PonyAssignmentRecord[]>([]);
  const [openAbsences, setOpenAbsences] = useState<PonyAssignmentRecord[]>([]);
  const [userAbsences, setUserAbsences] = useState<UserAbsenceRecord[]>([]);
  const [pendingAbsences, setPendingAbsences] = useState<UserAbsenceRecord[]>([]);
  const [approvalReplMap, setApprovalReplMap] = useState<Record<string, string>>({});
  const [reviewingAbsenceId, setReviewingAbsenceId] = useState<string | null>(null);
  const [myChildIds, setMyChildIds] = useState<string[]>([]);
  const [isCurrentUserChild, setIsCurrentUserChild] = useState<boolean>(Boolean(user.isChild) || (user.parentUserIds || []).length > 0);
  const [myParentNames, setMyParentNames] = useState<string[]>([]);
  const [showAbsentPeopleList, setShowAbsentPeopleList] = useState<boolean>(false);
  const [globalAbsenceModalOpen, setGlobalAbsenceModalOpen] = useState<boolean>(false);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin Drag & Drop State
  const [draggedAssignment, setDraggedAssignment] = useState<PonyAssignmentRecord | null>(null);
  const [dragOverCellKey, setDragOverCellKey] = useState<string | null>(null);

  // Modals
  const [horsesModalOpen, setHorsesModalOpen] = useState<boolean>(false);

  // Modal: Eintragen / Bearbeiten
  const [bookModalOpen, setBookModalOpen] = useState<boolean>(false);
  const [editingEntry, setEditingEntry] = useState<PonyAssignmentRecord | null>(null);
  const [bHorseId, setBHorseId] = useState<string>('');
  const [bDate, setBDate] = useState<string>(todayYmd);
  const [bUserId, setBUserId] = useState<string>(user._id);
  const [bRecurrence, setBRecurrence] = useState<PonyRecurrenceMode>('none');
  const [bWeekdays, setBWeekdays] = useState<number[]>([]);
  const [bWeeksSpan, setBWeeksSpan] = useState<string>('8');
  const [bIsUncertain, setBIsUncertain] = useState<boolean>(false);
  const [savingBook, setSavingBook] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Modal: Abwesenheit melden (Krankheit / Ausfall)
  const [absenceTarget, setAbsenceTarget] = useState<PonyAssignmentRecord | null>(null);
  const [absReason, setAbsReason] = useState<PonyAbsenceReason>('krankheit');
  const [absNote, setAbsNote] = useState<string>('');
  const [absNotifyChat, setAbsNotifyChat] = useState<boolean>(true);
  const [savingAbsence, setSavingAbsence] = useState<boolean>(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 5000);
  }, []);

  // Berechne 1 bis 6 Wochen-Bloecke (je Mo–So)
  const { visibleWeeks, rangeFrom, rangeTo } = useMemo(() => {
    const mon = getMondayOfWeek(cursorDate);
    const blocks: Date[][] = [];
    for (let w = 0; w < weeksCount; w++) {
      const days: Date[] = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(mon);
        dt.setDate(mon.getDate() + w * 7 + d);
        days.push(dt);
      }
      blocks.push(days);
    }
    return {
      visibleWeeks: blocks,
      rangeFrom: formatDateYmd(blocks[0][0]),
      rangeTo: formatDateYmd(blocks[blocks.length - 1][6]),
    };
  }, [cursorDate, weeksCount]);

  const loadPlan = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          from: rangeFrom,
          to: rangeTo,
          _t: String(Date.now()),
        });
        const [res, pRes] = await Promise.all([
          fetch(`/api/pony?${params.toString()}`, { cache: 'no-store' }),
          fetch('/api/parent-approvals', { cache: 'no-store' }),
        ]);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Pony-Einteilungsplan konnte nicht geladen werden.');
          return;
        }
        setHorses(json.horses || []);
        setAssignments(json.assignments || []);
        setOpenAbsences(json.openAbsences || []);
        setUserAbsences(json.userAbsences || []);
        const pList: UserAbsenceRecord[] = json.pendingAbsences || [];
        setPendingAbsences(pList);
        setApprovalReplMap((prev) => {
          const next = { ...prev };
          for (const ab of pList) {
            if (ab.approvalStatus === 'pending' && !(ab._id in next)) {
              next[ab._id] = ab.replacementUserId || '';
            }
          }
          return next;
        });
        setMembers(json.members || []);
        if (typeof json.canManage === 'boolean') setCanManage(json.canManage);
        if (typeof json.isCurrentUserChild === 'boolean') setIsCurrentUserChild(json.isCurrentUserChild);
        if (Array.isArray(json.myParentNames)) setMyParentNames(json.myParentNames);
        if (pRes.ok) {
          const pJson = await pRes.json();
          setMyChildIds((pJson.myChildren || []).map((c: { _id: string }) => c._id));
        }
      } catch {
        setError('Server nicht erreichbar.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rangeFrom, rangeTo]
  );

  useEffect(() => {
    void loadPlan();
    const handler = () => void loadPlan(true);
    window.addEventListener('hr-absences-changed', handler);
    const unsubRealtime = subscribeRealtimeTopics(
      ['pony', 'absences', 'approvals'],
      handler,
      180
    );
    return () => {
      window.removeEventListener('hr-absences-changed', handler);
      unsubRealtime();
    };
  }, [loadPlan]);

  // Gruppiere Eintraege nach `${horseId}|${date}`
  const cellMap = useMemo(() => {
    const map = new Map<string, PonyAssignmentRecord[]>();
    for (const a of assignments) {
      if (
        filterMode === 'mine' &&
        a.userId !== user._id &&
        a.replacementUserId !== user._id
      ) {
        continue;
      }
      if (filterMode === 'absent' && !a.isAbsent) {
        continue;
      }
      if (filterMode === 'uncertain' && !(a.isUncertain && !a.isAbsent)) {
        continue;
      }
      const key = `${a.horseId}|${a.date}`;
      const list = map.get(key) || [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  }, [assignments, filterMode, user._id]);

  const uncertainCount = useMemo(
    () => assignments.filter((a) => Boolean(a.isUncertain) && !a.isAbsent).length,
    [assignments]
  );

  const adminPendingRequests = useMemo(
    () => pendingAbsences.filter((ab) => ab.approvalStatus === 'pending'),
    [pendingAbsences]
  );

  const ownPendingOrRejected = useMemo(
    () =>
      pendingAbsences.filter(
        (ab) =>
          ab.userId === user._id &&
          (ab.approvalStatus === 'pending' || ab.approvalStatus === 'rejected')
      ),
    [pendingAbsences, user._id]
  );

  const isMemberAbsentInPeriod = useCallback(
    (memberId: string, startDate: string, endDate: string): boolean => {
      return userAbsences.some(
        (ab) =>
          (!ab.approvalStatus || ab.approvalStatus === 'approved') &&
          ab.userId === memberId &&
          ab.startDate <= endDate &&
          ab.endDate >= startDate
      );
    },
    [userAbsences]
  );

  const handleReviewPendingAbsence = async (
    ab: UserAbsenceRecord,
    action: 'approve' | 'reject'
  ) => {
    const chosenRepl = (approvalReplMap[ab._id] ?? ab.replacementUserId ?? '').trim();
    let rejectionReason = '';

    if (action === 'approve' && !chosenRepl) {
      showToast('err', 'Bitte zuerst eine Vertretung auswählen, bevor Urlaub / Frei genehmigt wird.');
      return;
    }

    if (action === 'reject') {
      const input = window.prompt(
        `Antrag (${USER_ABSENCE_REASON_LABELS[ab.reason]}) von ${ab.userDisplayName} ablehnen?\nOptionaler Grund:`,
        ''
      );
      if (input === null) return;
      rejectionReason = input;
    }

    setReviewingAbsenceId(ab._id);
    try {
      const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          replacementUserId: action === 'approve' ? chosenRepl || null : undefined,
          rejectionReason: action === 'reject' ? rejectionReason : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Antrag konnte nicht bearbeitet werden.');
        return;
      }
      showToast(
        'ok',
        action === 'approve'
          ? `${USER_ABSENCE_REASON_LABELS[ab.reason]} für ${ab.userDisplayName} genehmigt & Vertretung eingeplant!`
          : `Antrag von ${ab.userDisplayName} wurde abgelehnt.`
      );
      window.dispatchEvent(new CustomEvent('hr-absences-changed'));
      await loadPlan(true);
    } catch {
      showToast('err', 'Netzwerkfehler bei der Genehmigung.');
    } finally {
      setReviewingAbsenceId(null);
    }
  };

  const handleConfirmCertain = async (entry: PonyAssignmentRecord, scope: 'single' | 'series') => {
    const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'confirm_certain', scope }),
    });
    if (res.ok) {
      setBookModalOpen(false);
      showToast(
        'ok',
        scope === 'series'
          ? `Serie von ${entry.userDisplayName} bei ${entry.horseName} als sicher bestätigt!`
          : `${entry.userDisplayName} bei ${entry.horseName} als sicher bestätigt!`
      );
      await loadPlan(true);
    }
  };

  const stepWeeks = (dir: -1 | 1) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + dir * 7);
      const nextMon = getMondayOfWeek(next);
      setMobileSelectedDate(formatDateYmd(nextMon));
      return next;
    });
  };

  const openCreateModal = (horseId?: string, dateYmd?: string) => {
    const targetHorse = horseId || horses[0]?._id || '';
    const targetDate = dateYmd || todayYmd;
    const wd = (parseYmd(targetDate).getDay() + 6) % 7;

    setEditingEntry(null);
    setBHorseId(targetHorse);
    setBDate(targetDate);
    setBUserId(user._id);
    setBRecurrence('none');
    setBWeekdays([wd]);
    setBWeeksSpan('8');
    setBIsUncertain(false);
    setModalError(null);
    setBookModalOpen(true);
  };

  const openEditModal = (entry: PonyAssignmentRecord) => {
    setEditingEntry(entry);
    setBHorseId(entry.horseId);
    setBDate(entry.date);
    setBUserId(entry.userId);
    setBRecurrence(entry.recurrence || 'none');
    setBWeekdays([(parseYmd(entry.date).getDay() + 6) % 7]);
    setBWeeksSpan('8');
    setBIsUncertain(Boolean(entry.isUncertain));
    setModalError(null);
    setBookModalOpen(true);
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bHorseId || !bDate) return;
    setSavingBook(true);
    setModalError(null);
    try {
      if (editingEntry) {
        const res = await fetch(`/api/pony/${encodeURIComponent(editingEntry._id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'edit',
            horseId: canManage ? bHorseId : undefined,
            date: canManage ? bDate : undefined,
            userId: canManage ? bUserId : undefined,
            taskKind: 'misten_bewegen',
            isUncertain: bIsUncertain,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setModalError(json.error || 'Speichern fehlgeschlagen.');
          return;
        }
        setBookModalOpen(false);
        showToast('ok', 'Eintrag aktualisiert.');
        await loadPlan(true);
        return;
      }

      const res = await fetch('/api/pony', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          horseId: bHorseId,
          date: bDate,
          userId: canManage ? bUserId : user._id,
          taskKind: 'misten_bewegen',
          note: '',
          recurrence: bRecurrence,
          weekdays: bRecurrence !== 'none' ? bWeekdays : undefined,
          weeksCount: bRecurrence !== 'none' ? Number(bWeeksSpan) || 8 : 1,
          isUncertain: bIsUncertain,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error || 'Eintragen fehlgeschlagen.');
        return;
      }

      setBookModalOpen(false);
      const horseName = horses.find((h) => h._id === bHorseId)?.name || 'Pony';
      showToast(
        'ok',
        json.pendingParent
          ? `Als Geistereintrag bei ${horseName} vorgemerkt — wartet auf Bestaetigung deiner Eltern!`
          : json.count > 1
          ? `${json.count} Termine bei ${horseName} eingetragen!`
          : `Erfolgreich bei ${horseName} eingetragen!`
      );
      window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
      await loadPlan(true);
    } catch {
      setModalError('Netzwerkfehler beim Speichern.');
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteEntry = async (entry: PonyAssignmentRecord, scope: 'single' | 'series') => {
    const confirmText =
      scope === 'series'
        ? `Alle zukuenftigen Wiederholungs-Termine dieser Serie bei ${entry.horseName} wirklich austragen?`
        : `${entry.userDisplayName} am ${parseYmd(entry.date).toLocaleDateString('de-DE')} bei ${entry.horseName} wirklich austragen?`;
    if (!window.confirm(confirmText)) return;

    const res = await fetch(
      `/api/pony/${encodeURIComponent(entry._id)}?scope=${scope}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Austragen fehlgeschlagen.');
      return;
    }
    setBookModalOpen(false);
    showToast(
      'ok',
      scope === 'series'
        ? `${json.deletedCount || 1} Wiederholungs-Termine ausgetragen.`
        : 'Eintrag aus dem Plan entfernt.'
    );
    await loadPlan(true);
  };

  const handleConfirmAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceTarget) return;
    setSavingAbsence(true);
    try {
      if (!isAdmin && (absReason === 'urlaub' || absReason === 'frei')) {
        const res = await fetch('/api/absences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: absenceTarget.userId,
            reason: absReason,
            note: absNote,
            startDate: absenceTarget.date,
            endDate: absenceTarget.date,
            markPonyDutiesAbsent: true,
            notifyChat: absNotifyChat,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast('err', json.error || 'Antrag konnte nicht gesendet werden.');
          return;
        }
        setAbsenceTarget(null);
        setAbsNote('');
        showToast(
          'ok',
          `${PONY_ABSENCE_LABELS[absReason]}-Antrag für ${formatYmdShortDe(absenceTarget.date)} wurde an den Admin gesendet!`
        );
        window.dispatchEvent(new CustomEvent('hr-absences-changed'));
        await loadPlan(true);
        return;
      }

      const res = await fetch(`/api/pony/${encodeURIComponent(absenceTarget._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'absent',
          absenceReason: absReason,
          absenceNote: absNote,
          notifyChat: absNotifyChat,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Abwesenheit konnte nicht gemeldet werden.');
        return;
      }
      setAbsenceTarget(null);
      setAbsNote('');
      showToast(
        'ok',
        `Abwesenheit für ${absenceTarget.horseName} gemeldet — Ersatz wird gesucht!`
      );
      await loadPlan(true);
    } finally {
      setSavingAbsence(false);
    }
  };

  const handleCancelAbsence = async (entry: PonyAssignmentRecord) => {
    const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel_absent' }),
    });
    if (res.ok) {
      setBookModalOpen(false);
      showToast('ok', 'Abwesenheitsmeldung aufgehoben.');
      await loadPlan(true);
    }
  };

  const handleTakeover = async (entry: PonyAssignmentRecord) => {
    const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'takeover' }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Vertretung konnte nicht uebernommen werden.');
      return;
    }
    setBookModalOpen(false);
    showToast(
      'ok',
      json.pendingParent
        ? `Vertretung bei ${entry.horseName} als Geistereintrag vorgemerkt — wartet auf Bestaetigung deiner Eltern!`
        : `Super! Du hast die Vertretung fuer ${entry.userDisplayName} bei ${entry.horseName} uebernommen.`
    );
    window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
    await loadPlan(true);
  };

  const handleTakeoverRange = async (params: {
    absentUserId: string;
    absentUserName: string;
    startDate?: string;
    endDate?: string;
    horseId?: string;
  }) => {
    const res = await fetch('/api/pony/takeover-range', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        absentUserId: params.absentUserId,
        startDate: params.startDate,
        endDate: params.endDate,
        horseId: params.horseId,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Zeitraum-Vertretung konnte nicht uebernommen werden.');
      return;
    }
    setBookModalOpen(false);
    const skipHint = json.skippedCount > 0 ? ` (${json.skippedCount} eigene Abwesenheitstage uebersprungen)` : '';
    showToast(
      'ok',
      json.pendingParent
        ? `${json.updatedCount} Vertretung(en) fuer ${params.absentUserName} als Geistereintrag vorgemerkt — wartet auf Eltern!${skipHint}`
        : `Super! Du hast den kompletten Zeitraum fuer ${params.absentUserName} uebernommen (${json.updatedCount} Termine).${skipHint}`
    );
    window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
    await loadPlan(true);
  };

  // Offene Abwesenheiten pro Person gruppieren (fuer 1-Klick Zeitraum-Vertretung!)
  const groupedOpenAbsences = useMemo(() => {
    const byUser = new Map<
      string,
      {
        userId: string;
        userDisplayName: string;
        items: PonyAssignmentRecord[];
        horses: string[];
        firstDate: string;
        lastDate: string;
        reason?: PonyAbsenceReason | null;
        note?: string | null;
      }
    >();
    for (const ab of openAbsences) {
      const cur = byUser.get(ab.userId) || {
        userId: ab.userId,
        userDisplayName: ab.userDisplayName,
        items: [],
        horses: [],
        firstDate: ab.date,
        lastDate: ab.date,
        reason: ab.absenceReason,
        note: ab.absenceNote,
      };
      cur.items.push(ab);
      if (!cur.horses.includes(ab.horseName)) cur.horses.push(ab.horseName);
      if (ab.date < cur.firstDate) cur.firstDate = ab.date;
      if (ab.date > cur.lastDate) cur.lastDate = ab.date;
      byUser.set(ab.userId, cur);
    }
    return Array.from(byUser.values()).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  }, [openAbsences]);

  const handleCancelTakeover = async (entry: PonyAssignmentRecord) => {
    const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel_takeover' }),
    });
    if (res.ok) {
      setBookModalOpen(false);
      showToast('ok', 'Vertretung wieder freigegeben.');
      await loadPlan(true);
    }
  };

  // Admin Drag & Drop Verschieben
  const handleDropOnCell = async (targetHorseId: string, targetDate: string) => {
    setDragOverCellKey(null);
    if (!canManage || !draggedAssignment) return;
    const item = draggedAssignment;
    setDraggedAssignment(null);

    if (item.horseId === targetHorseId && item.date === targetDate) return;

    const targetHorse = horses.find((h) => h._id === targetHorseId);
    if (!targetHorse) return;

    // Optimistisches UI-Update
    setAssignments((prev) =>
      prev.map((a) =>
        a._id === item._id
          ? { ...a, horseId: targetHorse._id, horseName: targetHorse.name, date: targetDate }
          : a
      )
    );

    try {
      const res = await fetch(`/api/pony/${encodeURIComponent(item._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'move',
          horseId: targetHorse._id,
          date: targetDate,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('err', json.error || 'Verschieben fehlgeschlagen.');
        await loadPlan(true);
        return;
      }
      showToast(
        'ok',
        `${item.userDisplayName} verschoben zu ${targetHorse.name} (${parseYmd(targetDate).toLocaleDateString('de-DE')}).`
      );
      void loadPlan(true);
    } catch {
      showToast('err', 'Netzwerkfehler beim Verschieben.');
      await loadPlan(true);
    }
  };

  const firstParity = getWeekParityInfo(visibleWeeks[0][0]);
  const lastParity = getWeekParityInfo(visibleWeeks[visibleWeeks.length - 1][6]);
  const periodTitle =
    weeksCount === 1
      ? `Woche ${firstParity.code} (KW ${firstParity.kw}) • ${visibleWeeks[0][0].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – ${visibleWeeks[0][6].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
      : `KW ${firstParity.kw}–${lastParity.kw} • ${visibleWeeks[0][0].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – ${visibleWeeks[visibleWeeks.length - 1][6].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

  return (
    <div className="w-full space-y-2 md:space-y-2.5">
      {/* HANDY ULTRA-SCHLANKE 1-ZEILEN-AKTIONSLEISTE (< md) */}
      <div className="md:hidden space-y-2">
        <div className="flex items-center justify-between gap-2">
          {activeTab === 'plan' ? (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] active:bg-[#0d66d0] text-white px-3.5 py-2.5 text-sm font-extrabold shadow-sm min-h-[44px]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{canManage ? wsTexts.planAddBtn : wsTexts.planAddSelfBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('plan')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] text-white px-3.5 py-2.5 text-sm font-extrabold shadow-sm min-h-[44px]"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span>Zurueck zum Plan</span>
            </button>
          )}

          {canViewHistory && activeTab === 'plan' && (
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] px-3 py-2.5 text-xs font-extrabold min-h-[44px]"
              title="Pflege-Historie oeffnen"
            >
              <History className="h-4 w-4 text-[#1473e6]" />
              <span>Log</span>
            </button>
          )}

          {activeTab === 'plan' && (
            <button
              type="button"
              onClick={() => setMobileOptionsOpen((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold min-h-[44px] transition ${
                mobileOptionsOpen || filterMode !== 'all' || showAbsentPeopleList || mobileDisplayMode === 'table'
                  ? 'bg-[#2E3238] text-white border-[#1473e6] dark:bg-[#1473e6]'
                  : 'border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>Filter</span>
              {(filterMode !== 'all' || openAbsences.length > 0) && (
                <span className="h-2 w-2 rounded-full bg-amber-400" />
              )}
            </button>
          )}
        </div>

        {/* Ausklappbares, uebersichtliches Optionen- & Filter-Panel auf dem Handy */}
        {activeTab === 'plan' && mobileOptionsOpen && (
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F36] border border-[#B8B8B8] dark:border-[#464D58] p-3 space-y-3 shadow-md text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold uppercase tracking-wider text-[11px] opacity-80">
                Ansicht &amp; Filter
              </span>
              <div className="inline-flex rounded-xl bg-[#D6D6D6] dark:bg-[#1E2127] p-0.5 border border-[#B4B4B4] dark:border-[#444A54]">
                <button
                  type="button"
                  onClick={() => setMobileDisplayMode('cards')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                    mobileDisplayMode === 'cards' ? 'bg-[#1473e6] text-white' : ''
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Karten
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDisplayMode('table')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                    mobileDisplayMode === 'table' ? 'bg-[#1473e6] text-white' : ''
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" /> Tabelle
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['all', 'Alle Einträge'],
                  ['mine', 'Nur meine Tage'],
                  ['absent', `Ersatz (${openAbsences.length})`],
                  ['uncertain', `Unsicher ? (${uncertainCount})`],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border text-center min-h-[40px] ${
                    filterMode === id
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-white dark:bg-[#22262C] border-[#BDBDBD] dark:border-[#444A54]'
                  }`}
                >
                  {lbl}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setShowAbsentPeopleList((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border text-center min-h-[40px] ${
                  showAbsentPeopleList
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/40'
                }`}
              >
                Abwesend ({userAbsences.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#CCCCCC] dark:border-[#3E444E]">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOptionsOpen(false);
                    setHorsesModalOpen(true);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-bold min-h-[40px]"
                >
                  <Settings2 className="h-4 w-4 text-[#1473e6]" /> {wsTexts.planManageBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOptionsOpen(false);
                  void loadPlan();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-bold min-h-[40px]"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Neu laden
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP Kompakte Studio-Kopfleiste (optimiert ab 1280px / 1440x900) */}
      <div className="hidden md:block bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl px-3.5 py-2.5 shadow-sm space-y-2">
        {/* Zeile 1: Titel + Schema-Hinweise + Ansicht-Umschalter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0 shadow-sm">
              <IconPony className="h-4 w-4 text-amber-400" />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
              <h1 className="text-base font-extrabold text-[#1E1E1E] dark:text-[#F4F4F4] leading-tight">
                {wsTexts.planTitle}
              </h1>
              <span className="hidden xl:inline text-[11px] text-[#555555] dark:text-[#A8B0BC] truncate">
                {wsTexts.planSubtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35">
              Woche A = Gerade KW
            </span>
            <span className="inline-flex items-center text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/35">
              Woche B = Ungerade KW
            </span>

            {/* Ansicht-Umschalter: Plan | Historie (STRIKT nur Admin & Manager!) */}
            {canViewHistory && (
              <div className="inline-flex rounded-lg bg-[#D6D6D6] dark:bg-[#242424] p-0.5 border border-[#B4B4B4] dark:border-[#444444] ml-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('plan')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-bold transition ${
                    activeTab === 'plan'
                      ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                      : 'text-[#3A3A3A] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <IconPony className="h-3 w-3" /> Plan
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-bold transition ${
                    activeTab === 'history'
                      ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                      : 'text-[#3A3A3A] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <History className="h-3 w-3" /> {wsTexts.planHistoryTab}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Zeile 2: Kompakte 1-Zeilen-Steuerleiste (Zeitraum links | Aktionen rechts) */}
        {activeTab === 'plan' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#CFCFCF] dark:border-[#434343]">
            {/* Links: Zeitraum-Navigation, Heute & Wochenanzahl */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepWeeks(-1)}
                  className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]"
                  title="1 Woche zurück"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-2.5 text-xs font-bold min-w-[148px] text-center whitespace-nowrap">
                  {periodTitle}
                </span>
                <button
                  type="button"
                  onClick={() => stepWeeks(1)}
                  className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]"
                  title="1 Woche vor"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCursorDate(new Date());
                  setMobileSelectedDate(todayYmd);
                }}
                className="rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-2.5 py-1 text-xs font-semibold hover:border-[#1473e6] transition"
              >
                Heute
              </button>

              <div
                className="inline-flex rounded-lg bg-[#D6D6D6] dark:bg-[#242424] p-0.5 border border-[#B4B4B4] dark:border-[#444444]"
                title="Anzahl angezeigter Wochen (1 bis 6 Wochen)"
              >
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setWeeksCount(num)}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition ${
                      weeksCount === num
                        ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                        : 'text-[#3A3A3A] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {num}W
                  </button>
                ))}
              </div>
            </div>

            {/* Rechts: Hauptaktionen kompakt auf einer Linie */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-bold shadow-sm transition"
                title={canManage ? 'Termin eintragen oder Wiederholungs-Serie planen' : 'Mich in den Plan eintragen'}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{canManage ? wsTexts.planAddBtn : wsTexts.planAddSelfBtn}</span>
              </button>

              {canManage && (
                <button
                  type="button"
                  onClick={() => setHorsesModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-2.5 py-1.5 text-xs font-semibold transition"
                  title="Pferdenamen umbenennen oder neue Pferde hinzufügen"
                >
                  <Settings2 className="h-3.5 w-3.5 text-[#1473e6]" />
                  <span>{wsTexts.planManageBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setGlobalAbsenceModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1.5 text-xs font-bold shadow-sm transition"
                title="Krankheit, Urlaub oder Abwesenheit mit Zeitraum melden"
              >
                <UserMinus className="h-3.5 w-3.5" />
                <span>{wsTexts.planAbsentBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void loadPlan()}
                className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] transition"
                title="Plan aktualisieren"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* HISTORIE & LOG ANSICHT (NUR ADMIN & MANAGER) */}
      {canViewHistory && activeTab === 'history' && <PonyHistoryView user={user} />}

      {activeTab === 'plan' && (
        <>

      {/* Toast Meldung */}
      {toast && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 text-xs px-4 py-2.5">
          {error}
        </div>
      )}

      {/* KINDER-MODUS HINWEIS (sofort sichtbar fuer Kinder & zur Kontrolle) */}
      {isCurrentUserChild && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-400 dark:border-amber-700 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
          <Ghost className="h-4 w-4 text-amber-500 shrink-0" />
          <span>
            Kinder-Modus aktiv{myParentNames.length > 0 ? ` (Eltern: ${myParentNames.join(', ')})` : ''}: Neue Eintragungen erscheinen zunaechst als Geistereintrag, bis deine Eltern bestaetigen.
          </span>
        </div>
      )}

      {/* ADMIN GENEHMIGUNGS-BANNER: OFFENE URLAUBS- & FREI-ANTRAEGE (NUR ADMIN) */}
      {isAdmin && adminPendingRequests.length > 0 && (
        <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/40 border-2 border-orange-500 p-3.5 space-y-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-orange-900 dark:text-orange-200">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-orange-500 shrink-0" />
              Offene Urlaubs- &amp; Frei-Anträge ({adminPendingRequests.length})
            </span>
            <span className="text-[11px] font-medium opacity-85">
              Genehmigung erst möglich, wenn eine Vertretung ausgewählt &amp; eingeplant ist
            </span>
          </div>

          <div className="space-y-2">
            {adminPendingRequests.map((ab) => {
              const chosenRepl = approvalReplMap[ab._id] ?? ab.replacementUserId ?? '';
              const duties = ab.affectedDuties || [];
              const busy = reviewingAbsenceId === ab._id;

              return (
                <div
                  key={ab._id}
                  className="rounded-xl bg-white dark:bg-[#23262B] border border-orange-400/80 dark:border-orange-700/80 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs shadow-sm"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-sm flex flex-wrap items-center gap-1.5">
                      <span>{ab.userDisplayName}</span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-500 text-white">
                        {USER_ABSENCE_REASON_LABELS[ab.reason]}
                      </span>
                      <span className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA]">
                        • {formatYmdShortDe(ab.startDate)}
                        {ab.startDate !== ab.endDate ? ` – ${formatYmdShortDe(ab.endDate)}` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#555555] dark:text-[#C4CBD4]">
                      {duties.length > 0 ? (
                        <>
                          Betroffene Pony-Termine ({duties.length}):{' '}
                          <strong>
                            {duties
                              .slice(0, 5)
                              .map((d) => `${formatYmdShortDe(d.date).slice(0, 5)} ${d.horseName}`)
                              .join(', ')}
                            {duties.length > 5 ? ` +${duties.length - 5}` : ''}
                          </strong>
                        </>
                      ) : (
                        <span>Keine Pony-Termine in diesem Zeitraum eingetragen</span>
                      )}
                      {ab.note ? ` — „${ab.note}“` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <div className="flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                      <select
                        value={chosenRepl}
                        onChange={(e) =>
                          setApprovalReplMap((prev) => ({
                            ...prev,
                            [ab._id]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-orange-400 dark:border-orange-600 bg-[#F7F7F7] dark:bg-[#1B1E23] px-2.5 py-1.5 text-xs font-semibold min-w-[180px]"
                      >
                        <option value="">— Vertretung einplanen * —</option>
                        {members
                          .filter((m) => m._id !== ab.userId)
                          .map((m) => {
                            const unavailable = isMemberAbsentInPeriod(
                              m._id,
                              ab.startDate,
                              ab.endDate
                            );
                            return (
                              <option key={m._id} value={m._id} disabled={unavailable}>
                                {unavailable
                                  ? `✖ ${m.displayName} (abwesend)`
                                  : `${m.displayName} (@${m.username})`}
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={busy || !chosenRepl}
                      onClick={() => void handleReviewPendingAbsence(ab, 'approve')}
                      title={
                        chosenRepl
                          ? 'Antrag genehmigen & Vertretung fest im Plan eintragen'
                          : 'Bitte zuerst eine Vertretung auswählen'
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white px-3 py-1.5 text-xs font-extrabold shadow-sm"
                    >
                      <Check className="h-3.5 w-3.5" /> Genehmigen
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReviewPendingAbsence(ab, 'reject')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white px-2.5 py-1.5 text-xs font-bold"
                    >
                      <X className="h-3.5 w-3.5" /> Ablehnen
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STATUS-HINWEIS FUER EIGENE OFFENE ODER ABGELEHNTE URLAUBS-/FREI-ANTRAEGE */}
      {!isAdmin && ownPendingOrRejected.length > 0 && (
        <div className="space-y-1.5">
          {ownPendingOrRejected.map((ab) => {
            const isRej = ab.approvalStatus === 'rejected';
            return (
              <div
                key={ab._id}
                className={`rounded-xl px-3.5 py-2 border flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isRej
                    ? 'bg-rose-500/12 border-rose-500/60 text-rose-800 dark:text-rose-200'
                    : 'bg-orange-500/12 border-orange-500/60 text-orange-900 dark:text-orange-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold min-w-0">
                  {isRej ? (
                    <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 text-orange-500 shrink-0" />
                  )}
                  <span>
                    {isRej
                      ? `Dein ${USER_ABSENCE_REASON_LABELS[ab.reason]}-Antrag (${formatYmdShortDe(ab.startDate)} – ${formatYmdShortDe(ab.endDate)}) wurde abgelehnt${ab.rejectionReason ? `: „${ab.rejectionReason}“` : '.'}`
                      : `Dein ${USER_ABSENCE_REASON_LABELS[ab.reason]}-Antrag (${formatYmdShortDe(ab.startDate)} – ${formatYmdShortDe(ab.endDate)}) wartet auf Admin-Genehmigung & Vertretung.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
                      method: 'DELETE',
                    });
                    if (res.ok) {
                      showToast('ok', isRej ? 'Hinweis entfernt.' : 'Antrag zurückgezogen.');
                      await loadPlan(true);
                    }
                  }}
                  className="rounded-lg border border-current/30 px-2.5 py-1 text-[11px] font-bold hover:bg-black/10 shrink-0"
                >
                  {isRej ? 'Ausblenden' : 'Zurückziehen'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* OFFENE ABWESENHEITEN / ERSATZ-SUCHE BANNER (inkl. 1-Klick Zeitraum-Vertretung!) */}
      {openAbsences.length > 0 && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/45 border-2 border-rose-400 dark:border-rose-700 p-3.5 space-y-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-rose-800 dark:text-rose-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500 animate-pulse shrink-0" />
              Ersatz gesucht! ({openAbsences.length} offene{openAbsences.length > 1 ? ' Termine' : 'r Termin'})
            </span>
            <span className="text-[11px] font-medium opacity-80">
              Bei mehrtägiger Abwesenheit kannst du mit 1 Klick den kompletten Zeitraum übernehmen
            </span>
          </div>

          <div className="space-y-2">
            {groupedOpenAbsences.map((grp) => {
              const isMulti = grp.items.length > 1;
              const isSelfGroup = grp.userId === user._id;
              return (
                <div
                  key={grp.userId}
                  className="rounded-xl bg-white dark:bg-[#23262B] border border-rose-300 dark:border-rose-700/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs shadow-sm"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-sm flex flex-wrap items-center gap-1.5">
                      <span>{grp.userDisplayName}</span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                        {grp.reason ? PONY_ABSENCE_LABELS[grp.reason] : 'Abwesend'}
                      </span>
                      <span className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA]">
                        • {grp.horses.join(', ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#555555] dark:text-[#C4CBD4]">
                      {isMulti ? (
                        <>
                          Zeitraum: <strong>{formatYmdShortDe(grp.firstDate)}</strong> bis{' '}
                          <strong>{formatYmdShortDe(grp.lastDate)}</strong> ({grp.items.length} offene Termine)
                        </>
                      ) : (
                        <>
                          Termin: <strong>{parseYmd(grp.firstDate).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</strong> (Woche {getWeekParityInfo(grp.firstDate).code})
                        </>
                      )}
                      {grp.note ? ` — „${grp.note}“` : ''}
                    </div>
                  </div>

                  {!isSelfGroup && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isMulti ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleTakeoverRange({
                              absentUserId: grp.userId,
                              absentUserName: grp.userDisplayName,
                              startDate: grp.firstDate,
                              endDate: grp.lastDate,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
                        >
                          <HandHeart className="h-4 w-4 shrink-0" />
                          Kompletten Zeitraum übernehmen ({grp.items.length} Termine)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleTakeover(grp.items[0])}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-sm"
                        >
                          <HandHeart className="h-4 w-4 shrink-0" />
                          Vertretung übernehmen
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FILTERLEISTE & HINWEISE (Desktop — kompakt einzeilig ab 1280px) */}
      <div className="hidden md:flex items-center justify-between gap-2 px-0.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Alle Einträge'],
              ['mine', 'Meine Ponys'],
              ['absent', `Ersatz / Ausfälle (${openAbsences.length})`],
              ['uncertain', `Unsicher ? (${uncertainCount})`],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition ${
                filterMode === id
                  ? id === 'uncertain'
                    ? 'bg-orange-500 text-white border-orange-500'
                    : 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                  : id === 'uncertain' && uncertainCount > 0
                  ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/50 hover:bg-orange-500/25'
                  : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A] hover:border-[#1473e6]'
              }`}
            >
              {lbl}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowAbsentPeopleList((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-bold border transition ${
              showAbsentPeopleList
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-500/20'
            }`}
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Abwesende Personen ({userAbsences.length})</span>
          </button>
        </div>

        <span
          className="text-[11px] text-[#555555] dark:text-[#A3A3A3] truncate"
          title={
            canManage
              ? 'Admin-Modus: Benutzer-Kacheln lassen sich per Drag & Drop zwischen Pferden & Tagen verschieben'
              : 'Klicke in ein Feld, um dich einzutragen oder bei Ausfall Ersatz zu übernehmen'
          }
        >
          {canManage
            ? 'Admin-Modus: Drag & Drop aktiv'
            : 'Klick in ein Feld zum Eintragen oder Vertreten'}
        </span>
      </div>

      {/* UEBERSICHT DER ABWESENDEN PERSONEN (AUSKLAPPBAR) */}
      {showAbsentPeopleList && (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 border-rose-500/70 p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <XCircle className="h-4 w-4 text-rose-500" />
              Abwesende Personen — nicht verfuegbar ({userAbsences.length})
            </h2>
            <button
              type="button"
              onClick={() => setGlobalAbsenceModalOpen(true)}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1 text-xs font-bold"
            >
              + Abwesenheit eintragen
            </button>
          </div>

          {userAbsences.length === 0 ? (
            <div className="text-xs text-[#666666] dark:text-[#969696]">
              Aktuell ist niemand als abwesend gemeldet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {userAbsences.map((ab) => {
                const isCurrent = ab.startDate <= todayYmd && ab.endDate >= todayYmd;
                const canRemove = canManage || ab.userId === user._id;
                return (
                  <div
                    key={ab._id}
                    className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs ${
                      isCurrent
                        ? 'bg-rose-500/15 border-rose-500'
                        : 'bg-[#E2E2E2] dark:bg-[#282828] border-[#B8B8B8] dark:border-[#444444]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-extrabold truncate flex items-center gap-1.5">
                          <span>{ab.userDisplayName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-600 text-white leading-none">
                            {USER_ABSENCE_REASON_LABELS[ab.reason]}
                          </span>
                          {ab.replacementUserDisplayName && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 leading-none">
                              Vertr.: {ab.replacementUserDisplayName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] opacity-85 mt-0.5">
                          {formatYmdShortDe(ab.startDate)} – {formatYmdShortDe(ab.endDate)}
                          {ab.note ? ` • „${ab.note}“` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ab.userId !== user._id &&
                        openAbsences.some(
                          (oa) =>
                            oa.userId === ab.userId &&
                            oa.date >= ab.startDate &&
                            oa.date <= ab.endDate
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleTakeoverRange({
                                absentUserId: ab.userId,
                                absentUserName: ab.userDisplayName,
                                startDate: ab.startDate,
                                endDate: ab.endDate,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[10px] font-extrabold shadow-sm"
                            title="Alle offenen Pony-Termine in diesem Abwesenheits-Zeitraum uebernehmen"
                          >
                            <HandHeart className="h-3 w-3" /> Zeitraum vertreten (
                            {
                              openAbsences.filter(
                                (oa) =>
                                  oa.userId === ab.userId &&
                                  oa.date >= ab.startDate &&
                                  oa.date <= ab.endDate
                              ).length
                            }
                            )
                          </button>
                        )}
                      {canRemove && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
                            method: 'DELETE',
                          });
                          if (res.ok) {
                            showToast('ok', `Abwesenheit von ${ab.userDisplayName} aufgehoben.`);
                            await loadPlan(true);
                            window.dispatchEvent(new CustomEvent('hr-absences-changed'));
                          }
                        }}
                        className="rounded-lg border border-rose-500/50 px-2 py-1 text-[10px] font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white shrink-0"
                      >
                        Aufheben
                      </button>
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
          HANDY STALL-MODUS (Kindgerechte Tages-Karten, aktiv auf < md)
         ==================================================================== */}
      {mobileDisplayMode === 'cards' && (
        <div className="md:hidden">
          <PonyMobileView
            user={user}
            canManage={canManage}
            todayYmd={todayYmd}
            selectedDate={mobileSelectedDate}
            onSelectDate={setMobileSelectedDate}
            weekDays={visibleWeeks[0]}
            onStepWeek={stepWeeks}
            onJumpToday={() => {
              setCursorDate(new Date());
              setMobileSelectedDate(todayYmd);
            }}
            horses={horses}
            allAssignments={assignments}
            cellMap={cellMap}
            myChildIds={myChildIds}
            onOpenCreate={(hId, dYmd) => openCreateModal(hId, dYmd)}
            onOpenEdit={openEditModal}
            onOpenCareDoc={setCareDocTarget}
            onOpenAbsenceForEntry={(entry) => {
              setAbsenceTarget(entry);
              setAbsReason('krankheit');
              setAbsNote('');
            }}
            onTakeover={handleTakeover}
            onParentApprove={async (item) => {
              const res = await fetch(`/api/pony/${encodeURIComponent(item._id)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'parent_approve', scope: 'single' }),
              });
              if (res.ok) {
                showToast('ok', `Termin von ${item.userDisplayName} bestaetigt!`);
                await loadPlan(true);
                window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
              }
            }}
          />
        </div>
      )}

      {/* ====================================================================
          WOCHEN-MATRIZEN (1 bis 6 Wochen, Desktop & optional Tabellen-Modus mobil)
         ==================================================================== */}
      <div className={`space-y-3.5 ${mobileDisplayMode === 'cards' ? 'hidden md:block' : 'block'}`}>
        {visibleWeeks.map((weekDays) => {
          const parity = getWeekParityInfo(weekDays[0]);
          const isA = parity.code === 'A';
          const rangeStr = `${weekDays[0].toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
          })} – ${weekDays[6].toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          })}`;

          return (
            <section
              key={formatDateYmd(weekDays[0])}
              className={`rounded-2xl border-2 shadow-sm overflow-hidden ${
                isA
                  ? 'border-sky-500/70 bg-[#EDEDED] dark:bg-[#2C3036]'
                  : 'border-violet-500/70 bg-[#EDEDED] dark:bg-[#2F2C36]'
              }`}
            >
              {/* Farbiges Woche-A / Woche-B Banner (kompakt) */}
              <div
                className={`px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-white ${
                  isA
                    ? 'bg-gradient-to-r from-[#1473e6] to-[#0284c7]'
                    : 'bg-gradient-to-r from-[#6d28d9] to-[#9333ea]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-white/20 text-white font-extrabold text-xs flex items-center justify-center">
                    {parity.code}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="font-extrabold text-[13px] tracking-tight">
                      {parity.label}
                    </span>
                    <span className="text-[11px] text-white/85 font-medium">
                      ({rangeStr})
                    </span>
                  </div>
                </div>

                <span className="text-[10.5px] font-semibold bg-black/20 px-2 py-0.5 rounded-full">
                  {isA ? 'Gerade KW (Schema A)' : 'Ungerade KW (Schema B)'}
                </span>
              </div>

              {/* Matrix-Tabelle: Links Pferde/Ponys, Oben Wochentage Mo–So */}
              <div className="overflow-x-auto" data-no-page-swipe="true">
                <table className="w-full min-w-[920px] border-collapse table-fixed">
                  <thead>
                    <tr
                      className={`border-b-2 border-[#A4A4A4] dark:border-[#565656] ${
                        isA
                          ? 'bg-sky-500/[0.08] dark:bg-sky-950/35'
                          : 'bg-violet-500/[0.08] dark:bg-violet-950/35'
                      }`}
                    >
                      <th className="w-[104px] xl:w-[116px] py-1.5 px-2 text-left border-r-2 border-[#6E6E6E] dark:border-[#8C8C8C]">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#333333] dark:text-[#E5E5E5]">
                          {wsTexts.planResourceColumnLabel}
                        </div>
                        <div className="text-[10px] font-semibold opacity-70">
                          Woche {parity.code} • KW {parity.kw}
                        </div>
                      </th>

                      {weekDays.map((day, dIdx) => {
                        const ymd = formatDateYmd(day);
                        const isToday = ymd === todayYmd;
                        return (
                          <th
                            key={ymd}
                            className={`py-1.5 px-1.5 text-left border-r-2 last:border-r-0 border-[#6E6E6E] dark:border-[#8C8C8C] ${
                              isToday ? 'bg-[#1473e6]/20' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <div>
                                <div className="text-xs font-extrabold text-[#1E1E1E] dark:text-white">
                                  {WEEKDAYS_FULL[dIdx]}
                                </div>
                                <div
                                  className={`text-[11px] font-bold ${
                                    isToday
                                      ? 'text-[#1473e6] dark:text-[#60A5FA]'
                                      : 'text-[#555555] dark:text-[#A8A8A8]'
                                  }`}
                                >
                                  {day.toLocaleDateString('de-DE', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  })}
                                  {isToday ? ' • Heute' : ''}
                                </div>
                              </div>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y-2 divide-[#B4B4B4] dark:divide-[#4C4C4C]">
                    {horses.map((horse) => {
                      const isFooter = isFooterHorse(horse);
                      return (
                      <tr
                        key={horse._id}
                        className={`align-top ${
                          isFooter
                            ? 'border-t-[3px] border-t-[#6E6E6E] dark:border-t-[#9CA3AF] bg-amber-500/[0.06] dark:bg-amber-950/20'
                            : ''
                        }`}
                      >
                        {/* Linke Pferde-Spalte (kompakt & klar; Fuetterung als feste Fusszeile) */}
                        <td
                          className={`py-1.5 px-2 border-r-2 border-[#6E6E6E] dark:border-[#8C8C8C] align-middle ${
                            isFooter
                              ? 'bg-amber-500/15 dark:bg-amber-950/45'
                              : 'bg-[#E2E2E2] dark:bg-[#25282E]'
                          }`}
                          style={{ borderLeft: `4px solid ${horse.colorHex}` }}
                        >
                          <div className="font-extrabold text-[13.5px] xl:text-[14.5px] text-[#1E1E1E] dark:text-white leading-tight flex items-center gap-1 break-words">
                            {isFooter && <span aria-hidden="true">🌾</span>}
                            <span>{horse.name}</span>
                          </div>
                          {horse.subtitle && horse.subtitle.trim().toLowerCase() !== 'misten & bewegen' && (
                            <div className="text-[10px] text-[#5A5A5A] dark:text-[#A0A8B2] mt-0.5 leading-tight">
                              {horse.subtitle}
                            </div>
                          )}
                        </td>

                        {/* 7 Tages-Zellen fuer dieses Pony */}
                        {weekDays.map((day, dIdx) => {
                          const ymd = formatDateYmd(day);
                          const isToday = ymd === todayYmd;
                          const cellKey = `${horse._id}|${ymd}`;
                          const cellItems = cellMap.get(cellKey) || [];
                          const isDropTarget = dragOverCellKey === cellKey;

                          return (
                            <td
                              key={ymd}
                              onClick={() => openCreateModal(horse._id, ymd)}
                              onDragOver={(e) => {
                                if (!canManage || !draggedAssignment) return;
                                e.preventDefault();
                                if (dragOverCellKey !== cellKey) setDragOverCellKey(cellKey);
                              }}
                              onDragLeave={() => {
                                if (dragOverCellKey === cellKey) setDragOverCellKey(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                void handleDropOnCell(horse._id, ymd);
                              }}
                              style={{
                                backgroundColor: isDropTarget
                                  ? hexToRgba('#1473e6', 0.2)
                                  : undefined,
                              }}
                              className={`group p-1 align-top border-r-2 last:border-r-0 border-[#6E6E6E] dark:border-[#8C8C8C] transition cursor-pointer ${
                                isToday
                                  ? 'bg-[#1473e6]/[0.07]'
                                  : dIdx % 2 === 1
                                  ? 'bg-black/[0.025] dark:bg-black/[0.14]'
                                  : ''
                              } hover:bg-[#1473e6]/[0.08]`}
                            >
                              <div className="space-y-1 min-h-[42px] flex flex-col">
                                {cellItems.map((item) => {
                                  const isMine =
                                    item.userId === user._id ||
                                    item.replacementUserId === user._id;
                                  const isGhostPending = item.approvalStatus === 'pending_parent';
                                  const isUncertain = Boolean(item.isUncertain) && !item.isAbsent;
                                  const isMyChildsEntry = myChildIds.includes(item.userId);
                                  const needsReplacement =
                                    item.isAbsent && !item.replacementUserId;
                                  const hasReplacement =
                                    item.isAbsent && Boolean(item.replacementUserId);
                                  // STRIKT: Nur eigene Schicht (oder eigene Vertretung) oder Admin/Manager/Verwaltung!
                                  const isEffectiveCarer =
                                    item.isAbsent && item.replacementUserId
                                      ? item.replacementUserId === user._id
                                      : !item.isAbsent && item.userId === user._id;
                                  const canDoc =
                                    canManage ||
                                    (!needsReplacement && !isGhostPending && isEffectiveCarer);
                                  const recBadge =
                                    item.recurrence !== 'none'
                                      ? PONY_RECURRENCE_BADGE_META[item.recurrence]
                                      : null;
                                  const docTooltip = item.careCompleted
                                    ? `${formatCareActivitiesText(item.careActivities) || 'Erledigt'}${
                                        item.careNote ? ` • Notiz: ${item.careNote}` : ''
                                      }`
                                    : 'Pflege dokumentieren';

                                  return (
                                    <div
                                      key={item._id}
                                      draggable={canManage}
                                      onDragStart={(e) => {
                                        if (!canManage) return;
                                        e.stopPropagation();
                                        setDraggedAssignment(item);
                                      }}
                                      onDragEnd={() => {
                                        setDraggedAssignment(null);
                                        setDragOverCellKey(null);
                                      }}
                                      title={`${item.userDisplayName}${
                                        isUncertain ? ' (Noch unsicher ?)' : ''
                                      }${
                                        item.recurrence !== 'none'
                                          ? ` • ${PONY_RECURRENCE_LABELS[item.recurrence]}`
                                          : ''
                                      }${item.careNote ? ` • ${item.careNote}` : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditModal(item);
                                      }}
                                      className={`rounded-lg px-1.5 py-1 border transition shadow-sm ${
                                        canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                      } ${
                                        isGhostPending
                                          ? 'border-dashed border-amber-500 bg-amber-500/10 opacity-85'
                                          : item.careHasIssue
                                          ? 'bg-amber-500/15 border-amber-500'
                                          : needsReplacement
                                          ? 'bg-rose-500/15 border-rose-500 text-rose-950 dark:text-rose-100'
                                          : hasReplacement
                                          ? 'bg-emerald-500/15 border-emerald-500/80'
                                          : isUncertain
                                          ? 'bg-orange-500/15 dark:bg-orange-500/20 border-orange-500 dark:border-orange-400'
                                          : item.careCompleted
                                          ? 'bg-emerald-500/10 border-emerald-500/70'
                                          : isMine
                                          ? 'bg-[#1473e6]/20 border-[#1473e6]'
                                          : 'bg-white dark:bg-[#23262C] border-[#B8B8B8] dark:border-[#4A505A] hover:border-[#1473e6]'
                                      }`}
                                    >
                                      {/* Responsives Kachel-Layout: Volle Breite fuer den Namen auf 1280-1440px, 1-zeilig auf breiten 2xl-Monitoren */}
                                      <div className="flex flex-col gap-1 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:gap-1.5">
                                        <div className="flex items-center gap-1 min-w-0 flex-1">
                                          {canManage && (
                                            <GripVertical className="h-3 w-3 opacity-40 shrink-0 -ml-0.5" />
                                          )}
                                          {isGhostPending && (
                                            <Ghost className="h-3 w-3 text-amber-500 shrink-0" />
                                          )}
                                          <span
                                            className={`text-[13px] font-extrabold leading-tight tracking-tight truncate ${
                                              needsReplacement
                                                ? 'line-through opacity-75 text-[#141414] dark:text-white'
                                                : isUncertain
                                                ? 'text-orange-700 dark:text-orange-200'
                                                : 'text-[#141414] dark:text-white'
                                            }`}
                                          >
                                            {item.userDisplayName}
                                          </span>
                                          {isUncertain && (
                                            <span
                                              title="Noch unsicher – Termin noch nicht fest zugesagt"
                                              className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-black leading-none shrink-0 shadow-sm"
                                            >
                                              ?
                                            </span>
                                          )}
                                        </div>

                                        {(recBadge || canDoc || item.careCompleted) && (
                                          <div className="flex items-center justify-between 2xl:justify-end gap-1 shrink-0">
                                            {recBadge ? (
                                              <span
                                                title={recBadge.title}
                                                style={{ backgroundColor: recBadge.colorHex }}
                                                className="inline-flex items-center gap-0.5 text-[9.5px] font-extrabold px-1.5 py-0.5 rounded text-white leading-none shadow-sm whitespace-nowrap"
                                              >
                                                <Repeat className="h-2.5 w-2.5 shrink-0" />
                                                <span>{recBadge.shortLabel}</span>
                                              </span>
                                            ) : (
                                              <span className="2xl:hidden" />
                                            )}

                                            {canDoc && (
                                              <button
                                                type="button"
                                                title={docTooltip}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setCareDocTarget(item);
                                                }}
                                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none transition ${
                                                  item.careHasIssue
                                                    ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                                                    : item.careCompleted
                                                    ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/50'
                                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                                                }`}
                                              >
                                                {item.careHasIssue ? (
                                                  <>
                                                    <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                                    <span>Info</span>
                                                  </>
                                                ) : item.careCompleted ? (
                                                  <>
                                                    {item.careMood && PONY_CARE_MOOD_MAP[item.careMood] ? (
                                                      <span>{PONY_CARE_MOOD_MAP[item.careMood].emoji}</span>
                                                    ) : (
                                                      <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                                                    )}
                                                    <span>OK</span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <ClipboardCheck className="h-2.5 w-2.5 shrink-0" />
                                                    <span>{wsTexts.planDocBtn}</span>
                                                  </>
                                                )}
                                              </button>
                                            )}

                                            {!canDoc && item.careCompleted && (
                                              <span
                                                title={docTooltip}
                                                className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none ${
                                                  item.careHasIssue
                                                    ? 'bg-amber-500 text-white'
                                                    : 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300'
                                                }`}
                                              >
                                                {item.careHasIssue ? (
                                                  <AlertTriangle className="h-2.5 w-2.5" />
                                                ) : item.careMood && PONY_CARE_MOOD_MAP[item.careMood] ? (
                                                  <span>{PONY_CARE_MOOD_MAP[item.careMood].emoji}</span>
                                                ) : (
                                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                                )}
                                              </span>
                                            )}
                                          </div>
                                        )}
                                      </div>

                                      {/* Kurze Doku-Notiz / Vorfall-Hinweis (nur wenn ausgefuellt) */}
                                      {item.careNote && (
                                        <div
                                          title={item.careNote}
                                          className={`mt-1 text-[10.5px] leading-tight truncate flex items-center gap-1 ${
                                            item.careHasIssue
                                              ? 'font-extrabold text-amber-700 dark:text-amber-300'
                                              : 'opacity-80 italic'
                                          }`}
                                        >
                                          {item.careHasIssue && (
                                            <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                                          )}
                                          <span className="truncate">{item.careNote}</span>
                                        </div>
                                      )}

                                      {isGhostPending && (
                                        <div className="mt-1 pt-1 border-t border-dashed border-amber-500/40 flex items-center justify-between gap-1">
                                          <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 truncate">
                                            Wartet auf Eltern
                                          </span>
                                          {(isMyChildsEntry || canManage) && (
                                            <button
                                              type="button"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                const res = await fetch(`/api/pony/${encodeURIComponent(item._id)}`, {
                                                  method: 'PATCH',
                                                  headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ action: 'parent_approve', scope: 'single' }),
                                                });
                                                if (res.ok) {
                                                  showToast('ok', `Termin von ${item.userDisplayName} bestaetigt!`);
                                                  await loadPlan(true);
                                                  window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
                                                }
                                              }}
                                              className="rounded bg-emerald-600 hover:bg-emerald-700 text-white py-0.5 px-1.5 text-[10px] font-extrabold inline-flex items-center gap-0.5 shrink-0"
                                            >
                                              <Check className="h-2.5 w-2.5" /> OK
                                            </button>
                                          )}
                                        </div>
                                      )}

                                      {/* Abwesenheits- / Ersatz-Anzeige */}
                                      {needsReplacement && (
                                        <div className="mt-1 pt-1 border-t border-rose-500/30 flex items-center justify-between gap-1">
                                          <span className="text-[10px] font-extrabold text-rose-600 dark:text-rose-300 truncate">
                                            {item.absenceReason
                                              ? PONY_ABSENCE_LABELS[item.absenceReason]
                                              : 'Ausfall'}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              void handleTakeover(item);
                                            }}
                                            className="rounded bg-emerald-600 hover:bg-emerald-700 text-white py-0.5 px-1.5 text-[10px] font-extrabold inline-flex items-center gap-0.5 shrink-0"
                                          >
                                            <HandHeart className="h-2.5 w-2.5" /> Vertreten
                                          </button>
                                        </div>
                                      )}

                                      {hasReplacement && (
                                        <div className="mt-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
                                          Vertretung: {item.replacementUserDisplayName}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}

                                {/* Dezenter "+ Eintragen"-Hinweis beim Ueberfahren */}
                                <div className="opacity-0 group-hover:opacity-100 transition flex justify-end">
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]">
                                    <Plus className="h-2.5 w-2.5" /> Eintragen
                                  </span>
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      {/* ====================================================================
          MODAL 1: EINTRAGEN / BEARBEITEN / WOECHENTLICHE WIEDERHOLUNG
         ==================================================================== */}
      {bookModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden pb-safe">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <div className="flex items-center gap-2">
                <IconPony className="h-4 w-4 text-[#1473e6]" />
                <h3 className="font-bold text-sm">
                  {editingEntry
                    ? `Eintrag bearbeiten (${editingEntry.userDisplayName} • ${editingEntry.horseName})`
                    : canManage
                    ? 'Pony-Betreuung eintragen / planen'
                    : `Mich selbst eintragen (${user.profile.displayName || user.username})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {modalError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 p-2.5">
                  {modalError}
                </div>
              )}

              {/* Abwesenheits- & Vertretungs-Schnellaktionen bei bestehenden Eintraegen */}
              {editingEntry && (
                <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#262626] border border-[#C0C0C0] dark:border-[#444444] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-bold">Status: </span>
                    {editingEntry.isAbsent ? (
                      editingEntry.replacementUserId ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          Abwesend — Vertreten durch {editingEntry.replacementUserDisplayName}
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 font-bold">
                          Abwesend ({editingEntry.absenceReason ? PONY_ABSENCE_LABELS[editingEntry.absenceReason] : 'Ausfall'}) — Ersatz gesucht!
                        </span>
                      )
                    ) : editingEntry.isUncertain ? (
                      <span className="text-orange-600 dark:text-orange-400 font-extrabold inline-flex items-center gap-1">
                        <HelpCircle className="h-3.5 w-3.5" />
                        Noch unsicher (?)
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">Aktiv eingeteilt</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {editingEntry.isUncertain &&
                      !editingEntry.isAbsent &&
                      (editingEntry.userId === user._id || canManage || myChildIds.includes(editingEntry.userId)) && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleConfirmCertain(editingEntry, 'single')}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white px-3 py-1.5 font-bold shadow-sm"
                          >
                            <Check className="h-3.5 w-3.5" /> Als sicher bestätigen
                          </button>
                          {editingEntry.seriesId && (
                            <button
                              type="button"
                              onClick={() => void handleConfirmCertain(editingEntry, 'series')}
                              className="inline-flex items-center gap-1 rounded-lg border border-orange-500 text-orange-700 dark:text-orange-300 hover:bg-orange-500/15 px-2.5 py-1.5 font-bold"
                            >
                              <Check className="h-3.5 w-3.5" /> Ganze Serie sicher
                            </button>
                          )}
                        </>
                      )}
                    {(canManage ||
                      (!(editingEntry.isAbsent && !editingEntry.replacementUserId) &&
                        editingEntry.approvalStatus !== 'pending_parent' &&
                        (editingEntry.isAbsent && editingEntry.replacementUserId
                          ? editingEntry.replacementUserId === user._id
                          : !editingEntry.isAbsent && editingEntry.userId === user._id))) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = editingEntry;
                            setBookModalOpen(false);
                            setCareDocTarget(target);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-bold"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          {editingEntry.careCompleted ? 'Pflege-Doku bearbeiten' : 'Pflege dokumentieren'}
                        </button>
                      )}

                    {!editingEntry.isAbsent &&
                      (editingEntry.userId === user._id || canManage) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = editingEntry;
                            setBookModalOpen(false);
                            setAbsenceTarget(target);
                            setAbsReason('krankheit');
                            setAbsNote('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 font-bold"
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Abwesend melden
                        </button>
                      )}

                    {editingEntry.isAbsent &&
                      !editingEntry.replacementUserId &&
                      editingEntry.userId !== user._id && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTakeover(editingEntry)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-bold"
                          >
                            <HandHeart className="h-3.5 w-3.5" /> Nur diesen Tag vertreten
                          </button>
                          {openAbsences.filter((oa) => oa.userId === editingEntry.userId).length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const userOpen = openAbsences.filter(
                                  (oa) => oa.userId === editingEntry.userId
                                );
                                void handleTakeoverRange({
                                  absentUserId: editingEntry.userId,
                                  absentUserName: editingEntry.userDisplayName,
                                  startDate: userOpen[0]?.date,
                                  endDate: userOpen[userOpen.length - 1]?.date,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 font-bold"
                            >
                              <HandHeart className="h-3.5 w-3.5" /> Kompletten Zeitraum (
                              {openAbsences.filter((oa) => oa.userId === editingEntry.userId).length} Tage)
                            </button>
                          )}
                        </>
                      )}

                    {editingEntry.isAbsent &&
                      editingEntry.replacementUserId &&
                      (editingEntry.replacementUserId === user._id || canManage) && (
                        <button
                          type="button"
                          onClick={() => void handleCancelTakeover(editingEntry)}
                          className="rounded-lg border border-[#A8A8A8] px-2.5 py-1 font-semibold"
                        >
                          Vertretung freigeben
                        </button>
                      )}

                    {editingEntry.isAbsent &&
                      (editingEntry.userId === user._id || canManage) && (
                        <button
                          type="button"
                          onClick={() => void handleCancelAbsence(editingEntry)}
                          className="rounded-lg border border-[#A8A8A8] px-2.5 py-1 font-semibold"
                        >
                          Abwesenheit aufheben
                        </button>
                      )}
                  </div>
                </div>
              )}

              {/* Pferd / Pony + Datum */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">{wsTexts.planEntitySingular} *</label>
                  <select
                    disabled={editingEntry !== null && !canManage && !myChildIds.includes(editingEntry.userId)}
                    value={bHorseId}
                    onChange={(e) => setBHorseId(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm font-semibold"
                  >
                    {horses.map((h) => (
                      <option key={h._id} value={h._id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    Datum * ({getWeekParityInfo(bDate).shortLabel})
                  </label>
                  <input
                    type="date"
                    required
                    disabled={editingEntry !== null && !canManage && !myChildIds.includes(editingEntry.userId)}
                    value={bDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBDate(val);
                      if (val) {
                        const wd = (parseYmd(val).getDay() + 6) % 7;
                        setBWeekdays([wd]);
                      }
                    }}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              {/* Benutzer-Auswahl: Abwesende Personen sind rot markiert + X-Icon & gesperrt */}
              <div>
                <label className="block font-semibold mb-1">
                  Eingeteilter Benutzer {canManage ? '(Admin-Auswahl)' : '(Nur eigene Eintragung)'}
                </label>
                {canManage ? (
                  <>
                    <select
                      value={bUserId}
                      onChange={(e) => setBUserId(e.target.value)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm font-semibold"
                    >
                      {members.map((m) => {
                        const absOnDay = findAbsenceForUserOnDate(userAbsences, m._id, bDate);
                        return (
                          <option
                            key={m._id}
                            value={m._id}
                            disabled={Boolean(absOnDay)}
                          >
                            {absOnDay
                              ? `✖ ${m.displayName} — Nicht verfuegbar (${USER_ABSENCE_REASON_LABELS[absOnDay.reason]} bis ${formatYmdShortDe(absOnDay.endDate)})`
                              : `${m.displayName} (@${m.username})`}
                          </option>
                        );
                      })}
                    </select>
                    {members.some((m) => Boolean(findAbsenceForUserOnDate(userAbsences, m._id, bDate))) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {members.map((m) => {
                          const absOnDay = findAbsenceForUserOnDate(userAbsences, m._id, bDate);
                          if (!absOnDay) return null;
                          return (
                            <span
                              key={m._id}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500 text-rose-700 dark:text-rose-300"
                            >
                              <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                              {m.displayName} ({USER_ABSENCE_REASON_LABELS[absOnDay.reason]} bis {formatYmdShortDe(absOnDay.endDate)})
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (() => {
                  const selfAbsOnDay = findAbsenceForUserOnDate(userAbsences, user._id, bDate);
                  if (selfAbsOnDay) {
                    return (
                      <div className="rounded-xl border-2 border-rose-500 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold">
                          <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                          <span>
                            Nicht verfuegbar: Du bist vom {formatYmdShortDe(selfAbsOnDay.startDate)} bis{' '}
                            {formatYmdShortDe(selfAbsOnDay.endDate)} ({USER_ABSENCE_REASON_LABELS[selfAbsOnDay.reason]}) abwesend gemeldet.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setBookModalOpen(false);
                            setGlobalAbsenceModalOpen(true);
                          }}
                          className="rounded-lg bg-rose-600 text-white px-2.5 py-1 text-[11px] font-bold shrink-0"
                        >
                          Verwalten
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div className="rounded-lg border border-[#B0B0B0] dark:border-[#4E4E4E] bg-[#E2E2E2] dark:bg-[#262626] px-3 py-2 text-sm font-bold flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-[#1473e6]" />
                      <span>{user.profile.displayName || user.username}</span>
                    </div>
                  );
                })()}
              </div>

              {/* Option: Noch unsicher (?) — orange markiert mit Fragezeichen */}
              <label
                className={`flex items-start gap-2.5 rounded-xl border-2 px-3.5 py-2.5 cursor-pointer transition ${
                  bIsUncertain
                    ? 'bg-orange-500/15 border-orange-500 text-orange-950 dark:text-orange-100'
                    : 'bg-[#E6E6E6] dark:bg-[#262A30] border-[#C4C4C4] dark:border-[#444A54] hover:border-orange-500/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={bIsUncertain}
                  onChange={(e) => setBIsUncertain(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-orange-500 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-xs flex items-center gap-1.5">
                    <span>Noch unsicher (vielleicht / unter Vorbehalt)</span>
                    <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-black leading-none">
                      ?
                    </span>
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Wird im Pony-Plan orange mit einem Fragezeichen hinter dem Namen markiert, bis der Termin fest zugesagt ist.
                  </div>
                </div>
              </label>

              <div className="rounded-lg bg-[#E4E4E4] dark:bg-[#262A30] border border-[#C8C8C8] dark:border-[#424852] px-3 py-2 text-[11px] text-[#555555] dark:text-[#A8B0BA]">
                <strong>Hinweis:</strong> Welche Pflegearbeiten erledigt wurden (Misten, Füttern, Bewegen, Besonderheiten) trägst du später einfach über den Button <strong>„Doku“</strong> ein.
              </div>

              {/* Woechentliche Wiederholung (z. B. Montag & Donnerstag, Woche A / B / Alle) */}
              {!editingEntry && (
                <div className="rounded-xl bg-[#E4E4E4] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
                  <div className="flex items-center gap-2 font-bold">
                    <Repeat className="h-4 w-4 text-[#1473e6]" />
                    <span>Woechentliche Wiederholung festlegen</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">Rhythmus (Woche A / B)</label>
                      <select
                        value={bRecurrence}
                        onChange={(e) => setBRecurrence(e.target.value as PonyRecurrenceMode)}
                        className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#222222] px-2.5 py-1.5"
                      >
                        {(Object.keys(PONY_RECURRENCE_LABELS) as PonyRecurrenceMode[]).map((rm) => (
                          <option key={rm} value={rm}>
                            {PONY_RECURRENCE_LABELS[rm]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {bRecurrence !== 'none' && (
                      <div>
                        <label className="block font-semibold mb-1">Zeitraum (Wochen)</label>
                        <select
                          value={bWeeksSpan}
                          onChange={(e) => setBWeeksSpan(e.target.value)}
                          className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#222222] px-2.5 py-1.5"
                        >
                          <option value="4">4 Wochen</option>
                          <option value="8">8 Wochen</option>
                          <option value="12">12 Wochen</option>
                          <option value="26">26 Wochen (Halbjahr)</option>
                          <option value="52">52 Wochen (1 Jahr)</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {bRecurrence !== 'none' && (
                    <div>
                      <label className="block font-semibold mb-1.5">
                        Wochentage auswaehlen (z. B. Montag &amp; Donnerstag):
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS_SHORT.map((lbl, idx) => {
                          const on = bWeekdays.includes(idx);
                          return (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() =>
                                setBWeekdays((prev) =>
                                  prev.includes(idx)
                                    ? prev.length > 1
                                      ? prev.filter((d) => d !== idx)
                                      : prev
                                    : [...prev, idx].sort()
                                )
                              }
                              className={`h-8 w-10 rounded-lg font-bold border transition ${
                                on
                                  ? 'bg-[#1473e6] text-white border-[#1473e6]'
                                  : 'bg-white dark:bg-[#222222] border-[#B0B0B0] dark:border-[#4A4A4A]'
                              }`}
                            >
                              {lbl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Fusszeile */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#444444]">
                <div className="flex items-center gap-1.5">
                  {editingEntry && (editingEntry.userId === user._id || canManage || myChildIds.includes(editingEntry.userId)) && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEntry(editingEntry, 'single')}
                        className="inline-flex items-center gap-1 rounded-lg text-rose-600 hover:bg-rose-500/15 px-3 py-1.5 font-semibold"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Austragen
                      </button>
                      {editingEntry.seriesId && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteEntry(editingEntry, 'series')}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 font-semibold"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Ganze Serie austragen
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookModalOpen(false)}
                    className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
                  >
                    Schliessen
                  </button>
                  {(!editingEntry || editingEntry.userId === user._id || canManage || myChildIds.includes(editingEntry.userId)) && (
                    <button
                      type="submit"
                      disabled={savingBook}
                      className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-bold px-5 py-1.5"
                    >
                      {savingBook ? 'Speichert...' : editingEntry ? 'Speichern' : 'Eintragen'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: ABWESEND MELDEN (KRANKHEIT / AUSFALL -> ERSATZ SUCHEN)
         ==================================================================== */}
      {absenceTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 border-amber-500 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Abwesenheit melden &amp; Ersatz suchen
              </h3>
              <button
                type="button"
                onClick={() => setAbsenceTarget(null)}
                className="p-1 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAbsence} className="p-5 space-y-4 text-xs">
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3">
                <div className="font-bold text-sm">
                  {absenceTarget.horseName} am{' '}
                  {parseYmd(absenceTarget.date).toLocaleDateString('de-DE', {
                    weekday: 'long',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Eingeteilt: {absenceTarget.userDisplayName}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Grund des Ausfalls *</label>
                <select
                  value={absReason}
                  onChange={(e) => setAbsReason(e.target.value as PonyAbsenceReason)}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm font-semibold"
                >
                  {(Object.keys(PONY_ABSENCE_LABELS) as PonyAbsenceReason[]).map((rk) => (
                    <option key={rk} value={rk}>
                      {PONY_ABSENCE_LABELS[rk]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Kurze Info fuer die Vertretung (optional)</label>
                <input
                  value={absNote}
                  onChange={(e) => setAbsNote(e.target.value)}
                  placeholder="z. B. Bin erkaeltet, wer kann bitte einspringen?"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm"
                />
              </div>

              {!isAdmin && (absReason === 'urlaub' || absReason === 'frei') && (
                <div className="rounded-xl bg-orange-500/12 border border-orange-500/50 px-3 py-2 text-[11px] text-orange-900 dark:text-orange-200 font-semibold flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                  <span>
                    Urlaub &amp; Frei werden als Antrag an den Admin gesendet und erst genehmigt, sobald eine Vertretung eingeplant ist.
                  </span>
                </div>
              )}

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={absNotifyChat}
                  onChange={(e) => setAbsNotifyChat(e.target.checked)}
                />
                <span>
                  {!isAdmin && (absReason === 'urlaub' || absReason === 'frei')
                    ? 'Nach Admin-Genehmigung im Team-Chat („Allgemein“) informieren'
                    : 'Automatisch im Team-Chat („Allgemein“) nach Ersatz fragen'}
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#444444]">
                <button
                  type="button"
                  onClick={() => setAbsenceTarget(null)}
                  className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingAbsence}
                  className="rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 py-1.5"
                >
                  {savingAbsence
                    ? 'Sendet...'
                    : !isAdmin && (absReason === 'urlaub' || absReason === 'frei')
                    ? 'Antrag an Admin senden'
                    : 'Abwesend melden'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: PFERDE / PONYS VERWALTEN (ADMIN / MANAGER / VERWALTUNG)
         ==================================================================== */}
      {horsesModalOpen && canManage && (
        <PonyHorsesModal
          horses={horses}
          titleLabel={wsTexts.planManageBtn}
          entitySingular={wsTexts.planEntitySingular}
          entityPlural={wsTexts.planEntityPlural}
          onChanged={() => loadPlan(true)}
          onClose={() => setHorsesModalOpen(false)}
        />
      )}

        </>
      )}

      {globalAbsenceModalOpen && (
        <UserAbsenceModal
          user={user}
          onChanged={() => void loadPlan(true)}
          onClose={() => setGlobalAbsenceModalOpen(false)}
        />
      )}

      {careDocTarget && (
        <PonyCareDocModal
          entry={careDocTarget}
          onSaved={(updated) => {
            setCareDocTarget(null);
            setAssignments((prev) =>
              prev.map((a) => (a._id === updated._id ? updated : a))
            );
            showToast(
              'ok',
              updated.careCompleted
                ? `Pflege-Doku fuer ${updated.horseName} gespeichert — super gemacht!`
                : `Pflege-Doku fuer ${updated.horseName} zurueckgesetzt.`
            );
            void loadPlan(true);
          }}
          onClose={() => setCareDocTarget(null)}
        />
      )}
    </div>
  );
}
