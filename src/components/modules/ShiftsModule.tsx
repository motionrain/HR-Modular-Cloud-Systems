'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, Calendar as CalIcon, BarChart3, Clock,
  Repeat, Trash2, X, RefreshCw, Download, FileSpreadsheet, Lock,
  Palette, CheckCircle2, AlertCircle, Columns2, Award, Handshake, Flame, XCircle, Ghost, UserPlus, UserMinus, Check, HandHeart, Smartphone, Table2, SlidersHorizontal,
} from 'lucide-react';
import {
  PublicUser, RoleManagerSettings, ShiftCategoryRecord, ShiftRecord, ShiftRecurrence, ShiftType, UserAbsenceRecord,
} from '@/types';
import { getInitials } from '@/lib/format';
import { canManageShifts, getRoleBadgeStyle, getRoleLabel } from '@/lib/roles';
import {
  computeDurationMinutes, formatDateYmd, formatMinutesAsHours,
  getIsoWeekNumber, getMondayOfWeek, hexToRgba, minutesToTime,
  normalizeHexColor, parseYmd, RECURRENCE_LABELS, SHIFT_TYPE_META,
  TIMELINE_END_MIN, timeToMinutes,
} from '@/lib/shifts';
import { IconShifts } from '@/components/icons/HRIcons';
import { ShiftCategoriesModal } from '@/components/shifts/ShiftCategoriesModal';
import { ShiftTimelineGrid } from '@/components/shifts/ShiftTimelineGrid';
import { ShiftMobileView } from '@/components/shifts/ShiftMobileView';
import { findAbsenceForUserOnDate, formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';

interface MemberItem {
  _id: string;
  username: string;
  displayName: string;
  role: string;
  customRoleIds?: string[];
  avatarUrl: string | null;
}

interface PartnerStat {
  userId: string;
  displayName: string;
  username: string;
  sharedShifts: number;
  sharedMinutes: number;
}

interface UserShiftStat {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
  shiftCount: number;
  totalMinutes: number;
  byType: Record<ShiftType, number>;
  byCategory?: Record<string, { name: string; colorHex: string; count: number; minutes: number }>;
  topCategory?: { name: string; colorHex: string; count: number; minutes: number } | null;
  byWeekday?: number[];
  topWeekdayIndex?: number | null;
  topPartners?: PartnerStat[];
  nextShiftDate: string | null;
  nextShiftTitle: string | null;
}

interface CategorySummaryStat {
  categoryId: string;
  name: string;
  colorHex: string;
  totalShifts: number;
  totalAssignments: number;
  totalMinutes: number;
  topUser: { userId: string; displayName: string; username: string; count: number; minutes: number } | null;
  users: Array<{ userId: string; displayName: string; username: string; count: number; minutes: number }>;
}

interface WeekdayStat {
  weekdayIndex: number;
  label: string;
  short: string;
  shiftCount: number;
  assignmentCount: number;
  totalMinutes: number;
}

interface TopDateStat {
  date: string;
  shiftCount: number;
  assignmentCount: number;
  totalMinutes: number;
}

interface TeamPairStat {
  userAId: string;
  userAName: string;
  userBId: string;
  userBName: string;
  sharedShifts: number;
  sameShiftCount: number;
  sharedMinutes: number;
}

interface ShiftStatsData {
  totalShifts: number;
  totalAssignments: number;
  totalMinutes: number;
  perUser: UserShiftStat[];
  byCategorySummary: CategorySummaryStat[];
  weekdayStats: WeekdayStat[];
  topDates: TopDateStat[];
  topTeamPairs: TeamPairStat[];
}

const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const MONTHS = [
  'Januar', 'Februar', 'Maerz', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

type ViewMode = 'week' | 'twoWeeks' | 'fourWeeks' | 'sixWeeks' | 'stats';
type StatsPeriod = 'month' | 'week' | 'quarter' | 'year' | 'all';

const VIEW_WEEK_COUNTS: Record<Exclude<ViewMode, 'stats'>, number> = {
  week: 1,
  twoWeeks: 2,
  fourWeeks: 4,
  sixWeeks: 6,
};

export function ShiftsModule({ user }: { user: PublicUser }) {
  const today = useMemo(() => new Date(), []);
  const todayYmd = formatDateYmd(today);

  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('month');
  const [filterMemberId, setFilterMemberId] = useState<string>('all');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [filterRoleId, setFilterRoleId] = useState<string>('all');
  const [roleSettings, setRoleSettings] = useState<RoleManagerSettings | null>(null);

  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [categories, setCategories] = useState<ShiftCategoryRecord[]>([]);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [userAbsences, setUserAbsences] = useState<UserAbsenceRecord[]>([]);
  const [myChildIds, setMyChildIds] = useState<string[]>([]);
  const [joiningShift, setJoiningShift] = useState<boolean>(false);
  const [mobileShiftMode, setMobileShiftMode] = useState<'cards' | 'grid'>('cards');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [parentMoveShiftId, setParentMoveShiftId] = useState<string>('');
  const [stats, setStats] = useState<ShiftStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [canManage, setCanManage] = useState<boolean>(() => canManageShifts(user.role));
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);

  // Schicht-Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftRecord | null>(null);
  const [editScope, setEditScope] = useState<'single' | 'series'>('single');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [colorHex, setColorHex] = useState<string>('#1473e6');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(todayYmd);
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('14:00');
  const [columnSlot, setColumnSlot] = useState<0 | 1>(0);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [recurrence, setRecurrence] = useState<ShiftRecurrence>('none');
  const [recurrenceMode, setRecurrenceMode] = useState<'count' | 'until'>('count');
  const [recurrenceCount, setRecurrenceCount] = useState('4');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4500);
  }, []);

  // Dynamische Wochen-Bloecke fuer 1, 2, 4 (Monat) oder 6 Wochen im identischen Zeitskala-Format
  const { visibleWeeks, rangeFrom, rangeTo } = useMemo(() => {
    const mon = getMondayOfWeek(cursorDate);
    const numWeeks = viewMode === 'stats' ? 1 : VIEW_WEEK_COUNTS[viewMode];
    const blocks: Date[][] = [];

    for (let w = 0; w < numWeeks; w++) {
      const days: Date[] = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(mon);
        dt.setDate(mon.getDate() + w * 7 + d);
        days.push(dt);
      }
      blocks.push(days);
    }

    const firstDay = blocks[0][0];
    const lastDay = blocks[blocks.length - 1][6];
    return {
      visibleWeeks: blocks,
      rangeFrom: formatDateYmd(firstDay),
      rangeTo: formatDateYmd(lastDay),
    };
  }, [cursorDate, viewMode]);

  const statsRange = useMemo(() => {
    const now = new Date();
    if (statsPeriod === 'all') return { from: '', to: '' };
    if (statsPeriod === 'week') {
      const mon = getMondayOfWeek(cursorDate);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      return { from: formatDateYmd(mon), to: formatDateYmd(sun) };
    }
    if (statsPeriod === 'month') {
      const y = cursorDate.getFullYear();
      const m = cursorDate.getMonth();
      return {
        from: formatDateYmd(new Date(y, m, 1, 12)),
        to: formatDateYmd(new Date(y, m + 1, 0, 12)),
      };
    }
    if (statsPeriod === 'quarter') {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1, 12);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 12);
      return { from: formatDateYmd(start), to: formatDateYmd(end) };
    }
    return {
      from: `${now.getFullYear()}-01-01`,
      to: `${now.getFullYear()}-12-31`,
    };
  }, [cursorDate, statsPeriod]);

  const loadShifts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: rangeFrom,
        to: rangeTo,
        _t: String(Date.now()),
      });
      if (statsRange.from) params.set('statsFrom', statsRange.from);
      if (statsRange.to) params.set('statsTo', statsRange.to);

      const [res, pRes] = await Promise.all([
        fetch(`/api/shifts?${params.toString()}`, { cache: 'no-store' }),
        fetch('/api/parent-approvals', { cache: 'no-store' }),
      ]);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Schichtplan konnte nicht geladen werden.');
        return;
      }
      setShifts(json.shifts || []);
      setCategories(json.categories || []);
      setMembers(json.members || []);
      if (typeof json.canManage === 'boolean') setCanManage(json.canManage);
      if (json.roleSettings) setRoleSettings(json.roleSettings as RoleManagerSettings);
      setUserAbsences(json.userAbsences || []);
      setStats(json.stats || null);
      if (pRes.ok) {
        const pJson = await pRes.json();
        setMyChildIds((pJson.myChildren || []).map((c: { _id: string }) => c._id));
      }
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [rangeFrom, rangeTo, statsRange.from, statsRange.to]);

  useEffect(() => {
    void loadShifts();
    const handler = () => void loadShifts(true);
    window.addEventListener('hr-parent-approvals-changed', handler);
    return () => window.removeEventListener('hr-parent-approvals-changed', handler);
  }, [loadShifts]);

  const memberMap = useMemo(() => new Map(members.map((m) => [m._id, m])), [members]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c._id, c])), [categories]);

  const resolveShiftVisual = useCallback(
    (s: ShiftRecord) => {
      const cat = s.categoryId ? categoryMap.get(s.categoryId) : undefined;
      const hex = cat?.colorHex || normalizeHexColor(s.colorHex, s.color);
      const label = cat?.name || s.categoryName || SHIFT_TYPE_META[s.shiftType]?.short || 'Schicht';
      return { hex, label };
    },
    [categoryMap]
  );

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (filterMemberId === 'mine' && !(s.assigneeIds || []).includes(user._id)) return false;
      if (filterMemberId !== 'all' && filterMemberId !== 'mine' && !(s.assigneeIds || []).includes(filterMemberId)) {
        return false;
      }
      if (filterCategoryId !== 'all' && s.categoryId !== filterCategoryId) return false;
      if (filterRoleId !== 'all') {
        const hasRoleMember = (s.assigneeIds || []).some((uid) =>
          (memberMap.get(uid)?.customRoleIds || []).includes(filterRoleId)
        );
        if (!hasRoleMember) return false;
      }
      return true;
    });
  }, [filterCategoryId, filterMemberId, filterRoleId, memberMap, shifts, user._id]);

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, ShiftRecord[]>();
    for (const s of filteredShifts) {
      const arr = map.get(s.date) || [];
      arr.push(s);
      map.set(s.date, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [filteredShifts]);

  const stepPeriod = (dir: -1 | 1) => {
    const stepWeeks = viewMode === 'stats' ? 1 : VIEW_WEEK_COUNTS[viewMode];
    setCursorDate((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + dir * stepWeeks * 7);
      return next;
    });
  };

  const commitTimelineChange = async (
    shiftId: string,
    patch: { date: string; startTime: string; endTime: string; columnSlot: 0 | 1 }
  ) => {
    if (!canManage) return;
    const current = shifts.find((s) => s._id === shiftId);
    if (!current) return;
    const dur = computeDurationMinutes(patch.startTime, patch.endTime);

    setShifts((prev) =>
      prev.map((s) =>
        s._id === shiftId
          ? {
              ...s,
              date: patch.date,
              startTime: patch.startTime,
              endTime: patch.endTime,
              durationMinutes: dur,
              columnSlot: patch.columnSlot,
            }
          : s
      )
    );

    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(shiftId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...patch, scope: 'single' }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('err', json.error || 'Schicht konnte nicht aktualisiert werden.');
        await loadShifts(true);
        return;
      }
      showToast(
        'ok',
        `„${current.title}“ aktualisiert: ${parseYmd(patch.date).toLocaleDateString('de-DE')} • ${patch.startTime}–${patch.endTime} (Spalte ${patch.columnSlot + 1}).`
      );
      void loadShifts(true);
    } catch {
      showToast('err', 'Netzwerkfehler beim Aktualisieren.');
      await loadShifts(true);
    }
  };

  const openCreate = (dayYmd?: string, forcedStart?: string, forcedSlot?: 0 | 1) => {
    if (!canManage) return;
    const dStr = dayYmd || todayYmd;
    const firstCat = categories[0];
    const startVal = forcedStart || firstCat?.defaultStartTime || '08:00';
    let endVal = firstCat?.defaultEndTime || '16:00';
    if (forcedStart) {
      const startM = timeToMinutes(forcedStart);
      endVal = minutesToTime(Math.min(TIMELINE_END_MIN, startM + 120));
    }

    setEditing(null);
    setEditScope('single');
    setSelectedCategoryId(firstCat?._id || '');
    setColorHex(firstCat?.colorHex || '#1473e6');
    setTitle(firstCat?.name || 'Fruehschicht');
    setDescription('');
    setLocation(firstCat?.defaultLocation || '');
    setDate(dStr);
    setStartTime(startVal);
    setEndTime(endVal);
    setColumnSlot(forcedSlot ?? 0);
    setAssigneeIds([]);
    setRecurrence('none');
    setRecurrenceMode('count');
    setRecurrenceCount('4');
    setRecurrenceEndDate('');
    setRecurrenceWeekdays([(parseYmd(dStr).getDay() + 6) % 7]);
    setModalError(null);
    setModalOpen(true);
  };

  const handleJoinOrLeaveShift = async (targetShift: ShiftRecord, action: 'join' | 'leave') => {
    setJoiningShift(true);
    try {
      const res = await fetch(`/api/shifts/${encodeURIComponent(targetShift._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Aktion fehlgeschlagen.');
        return;
      }
      if (json.shift) {
        setShifts((prev) => prev.map((x) => (x._id === json.shift._id ? json.shift : x)));
        if (editing && editing._id === json.shift._id) {
          setEditing(json.shift);
          setAssigneeIds(json.shift.assigneeIds || []);
        }
      }
      showToast(
        'ok',
        action === 'join'
          ? json.pendingParent
            ? `Als Geistereintrag bei „${targetShift.title}“ eingetragen — wartet auf Bestaetigung deiner Eltern!`
            : `Du bist der Schicht „${targetShift.title}“ beigetreten!`
          : `Du hast dich aus „${targetShift.title}“ ausgetragen.`
      );
      window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
      void loadShifts(true);
    } finally {
      setJoiningShift(false);
    }
  };

  const openShift = (s: ShiftRecord) => {
    const altShift = shifts.find((x) => x._id !== s._id);
    setParentMoveShiftId(altShift?._id || '');
    const vis = resolveShiftVisual(s);
    setEditing(s);
    setEditScope('single');
    setSelectedCategoryId(s.categoryId || '');
    setColorHex(vis.hex);
    setTitle(s.title);
    setDescription(s.description || '');
    setLocation(s.location || '');
    setDate(s.date);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setColumnSlot(s.columnSlot === 1 ? 1 : 0);
    setAssigneeIds(s.assigneeIds || []);
    setRecurrence(s.recurrence || 'none');
    setModalError(null);
    setModalOpen(true);
  };

  const handlePickCategory = (cat: ShiftCategoryRecord) => {
    const prevCat = selectedCategoryId ? categoryMap.get(selectedCategoryId) : undefined;
    setSelectedCategoryId(cat._id);
    setColorHex(cat.colorHex);
    if (!editing) {
      setStartTime(cat.defaultStartTime || startTime);
      setEndTime(cat.defaultEndTime || endTime);
      if (!title.trim() || (prevCat && title.trim() === prevCat.name)) {
        setTitle(cat.name);
      }
      if (!location.trim() || (prevCat && location.trim() === prevCat.defaultLocation)) {
        setLocation(cat.defaultLocation || '');
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !title.trim()) return;
    setSaving(true);
    setModalError(null);
    try {
      const activeCat = selectedCategoryId ? categoryMap.get(selectedCategoryId) : undefined;
      const url = editing ? `/api/shifts/${encodeURIComponent(editing._id)}` : '/api/shifts';
      const method = editing ? 'PATCH' : 'POST';
      const payload = editing
        ? {
            title: title.trim(),
            shiftType: editing.shiftType || 'custom',
            categoryId: activeCat ? activeCat._id : selectedCategoryId || null,
            categoryName: activeCat ? activeCat.name : editing.categoryName || null,
            colorHex,
            description,
            location,
            date,
            startTime,
            endTime,
            columnSlot,
            assigneeIds,
            scope: editing.seriesId ? editScope : 'single',
          }
        : {
            title: title.trim(),
            shiftType: 'custom' as ShiftType,
            categoryId: activeCat ? activeCat._id : null,
            categoryName: activeCat ? activeCat.name : null,
            colorHex,
            description,
            location,
            date,
            startTime,
            endTime,
            columnSlot,
            assigneeIds,
            recurrence,
            recurrenceCount:
              recurrence !== 'none' && recurrenceMode === 'count' ? Number(recurrenceCount) || 4 : undefined,
            recurrenceEndDate:
              recurrence !== 'none' && recurrenceMode === 'until' && recurrenceEndDate ? recurrenceEndDate : null,
            recurrenceWeekdays: recurrence === 'weekly' ? recurrenceWeekdays : undefined,
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error || 'Speichern fehlgeschlagen.');
        return;
      }

      if (!editing && Array.isArray(json.shifts)) {
        const createdList: ShiftRecord[] = json.shifts;
        setShifts((prev) => [...prev, ...createdList]);

        let filterNote = '';
        if (
          (filterMemberId === 'mine' && !assigneeIds.includes(user._id)) ||
          (filterMemberId !== 'all' && filterMemberId !== 'mine' && !assigneeIds.includes(filterMemberId))
        ) {
          setFilterMemberId('all');
          filterNote = ' (Mitarbeiter-Filter auf „Alle“ umgestellt)';
        }
        if (filterCategoryId !== 'all' && activeCat && filterCategoryId !== activeCat._id) {
          setFilterCategoryId('all');
        }
        if (date < rangeFrom || date > rangeTo) {
          setCursorDate(parseYmd(date));
        }

        showToast(
          'ok',
          createdList.length > 1
            ? `${createdList.length} wiederkehrende Schichten „${title.trim()}“ angelegt.${filterNote}`
            : `Schicht „${title.trim()}“ direkt angelegt.${filterNote}`
        );
      } else if (editing && json.shift) {
        const updatedShift: ShiftRecord = json.shift;
        setShifts((prev) => prev.map((s) => (s._id === updatedShift._id ? updatedShift : s)));
        showToast('ok', `Schicht „${updatedShift.title}“ aktualisiert.`);
      }

      setModalOpen(false);
      await loadShifts(true);
    } catch {
      setModalError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (scope: 'single' | 'series') => {
    if (!editing || !canManage) return;
    const msg =
      scope === 'series'
        ? `Gesamte wiederkehrende Schichtserie „${editing.title}“ wirklich loeschen?`
        : `Schicht „${editing.title}“ am ${editing.date} wirklich loeschen?`;
    if (!window.confirm(msg)) return;
    const res = await fetch(`/api/shifts/${encodeURIComponent(editing._id)}?scope=${scope}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setModalOpen(false);
      if (scope === 'series' && editing.seriesId) {
        setShifts((prev) => prev.filter((s) => s.seriesId !== editing.seriesId));
      } else {
        setShifts((prev) => prev.filter((s) => s._id !== editing._id));
      }
      showToast('ok', scope === 'series' ? 'Schichtserie geloescht.' : 'Schicht geloescht.');
      await loadShifts(true);
    }
  };

  const exportStatsCsv = () => {
    if (!stats) return;
    const catCols = categories.map((c) => `${c.name} (Std.)`);
    const header = [
      'Mitarbeiter', 'Benutzername', 'Rolle', 'Schichten gesamt', 'Stunden gesamt',
      'Top-Farbe / Taetigkeit', 'Haeufigster Wochentag', 'Haeufigster Schicht-Partner',
      ...catCols, 'Naechste Schicht',
    ];
    const rows = stats.perUser.map((u) => {
      const topPartner = u.topPartners?.[0];
      return [
        u.displayName,
        `@${u.username}`,
        getRoleLabel(u.role),
        String(u.shiftCount),
        (u.totalMinutes / 60).toFixed(1).replace('.', ','),
        u.topCategory ? `${u.topCategory.name} (${(u.topCategory.minutes / 60).toFixed(1).replace('.', ',')} Std.)` : '-',
        u.topWeekdayIndex !== null && u.topWeekdayIndex !== undefined ? WEEKDAYS_LONG[u.topWeekdayIndex] : '-',
        topPartner ? `${topPartner.displayName} (${topPartner.sharedShifts}x)` : '-',
        ...categories.map((c) => ((u.byCategory?.[c._id]?.minutes || 0) / 60).toFixed(1).replace('.', ',')),
        u.nextShiftDate ? `${u.nextShiftDate} ${u.nextShiftTitle || ''}` : '-',
      ];
    });
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HR-Schichtstatistik-${statsPeriod}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const firstWeekStart = visibleWeeks[0][0];
  const lastWeekEnd = visibleWeeks[visibleWeeks.length - 1][6];
  const kwFirst = getIsoWeekNumber(firstWeekStart);
  const kwLast = getIsoWeekNumber(lastWeekEnd);
  const periodTitle =
    visibleWeeks.length === 1
      ? `KW ${kwFirst} • ${firstWeekStart.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – ${lastWeekEnd.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
      : `KW ${kwFirst}–${kwLast} • ${firstWeekStart.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – ${lastWeekEnd.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

  const maxUserMinutes = useMemo(
    () => Math.max(1, ...(stats?.perUser.map((u) => u.totalMinutes) || [1])),
    [stats]
  );

  const maxWeekdayShifts = useMemo(
    () => Math.max(1, ...(stats?.weekdayStats?.map((w) => w.shiftCount) || [1])),
    [stats]
  );

  const busiestWeekday = useMemo(() => {
    const list = stats?.weekdayStats || [];
    if (list.length === 0) return null;
    const sorted = [...list].sort((a, b) => b.shiftCount - a.shiftCount || b.totalMinutes - a.totalMinutes);
    return sorted[0]?.shiftCount > 0 ? sorted[0] : null;
  }, [stats]);

  const topPair = stats?.topTeamPairs?.[0] || null;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-2.5 md:gap-3">
      {/* HANDY ULTRA-SCHLANKE 1-ZEILEN-LEISTE FUER EVENTPLANER (< md) */}
      <div className="md:hidden space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          {viewMode !== 'stats' ? (
            <div
              data-no-page-swipe="true"
              className="flex-1 flex items-center justify-between rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] overflow-hidden min-h-[44px]"
            >
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
                aria-label="Vorheriger Zeitraum"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setCursorDate(new Date())}
                className="px-1.5 text-xs font-extrabold text-center truncate"
                title="Zurueck zu Heute"
              >
                {periodTitle}
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                className="p-2.5 active:bg-black/10 dark:active:bg-white/10"
                aria-label="Naechster Zeitraum"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1473e6] text-white px-3 py-2.5 text-sm font-extrabold min-h-[44px]"
            >
              <ChevronLeft className="h-4 w-4" /> Zurueck zu Events
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold min-h-[44px] shrink-0 ${
              mobileFiltersOpen || filterMemberId !== 'all' || filterCategoryId !== 'all' || filterRoleId !== 'all'
                ? 'bg-[#1473e6] text-white border-[#1473e6]'
                : 'border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filter</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex items-center justify-center rounded-xl bg-[#1473e6] text-white px-3 py-2.5 min-h-[44px] min-w-[44px] shadow-sm shrink-0"
              aria-label="Neues Event oder Schicht planen"
            >
              <Plus className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Ausklappbares Event-Filter- & Zeitraum-Panel auf dem Handy */}
        {mobileFiltersOpen && (
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F36] border border-[#B8B8B8] dark:border-[#464D58] p-3 space-y-3 shadow-md text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold uppercase tracking-wider text-[11px] opacity-80">
                Ansicht &amp; Zeitraum
              </span>
              {viewMode !== 'stats' && (
                <div className="inline-flex rounded-xl bg-[#D6D6D6] dark:bg-[#1E2127] p-0.5 border border-[#B4B4B4] dark:border-[#444A54]">
                  <button
                    type="button"
                    onClick={() => setMobileShiftMode('cards')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                      mobileShiftMode === 'cards' ? 'bg-[#1473e6] text-white' : ''
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Karten
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileShiftMode('grid')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                      mobileShiftMode === 'grid' ? 'bg-[#1473e6] text-white' : ''
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" /> Raster
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['week', '1 Woche'],
                  ['twoWeeks', '2 Wochen'],
                  ['fourWeeks', 'Monat'],
                  ['sixWeeks', '6 Wochen'],
                  ['stats', 'Statistik'],
                ] as Array<[ViewMode, string]>
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border min-h-[38px] ${
                    viewMode === id
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'bg-white dark:bg-[#22262C] border-[#BDBDBD] dark:border-[#444A54]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCursorDate(new Date())}
                className="px-2.5 py-2 rounded-xl text-xs font-bold border bg-white dark:bg-[#22262C] border-[#BDBDBD] dark:border-[#444A54] min-h-[38px]"
              >
                Heute
              </button>
            </div>

            <select
              value={filterMemberId}
              onChange={(e) => setFilterMemberId(e.target.value)}
              className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-semibold"
            >
              <option value="all">Alle Mitarbeiter</option>
              <option value="mine">Nur meine Schichten</option>
              {members.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.displayName} (@{m.username})
                </option>
              ))}
            </select>

            {(roleSettings?.customRoles || []).length > 0 && (
              <select
                value={filterRoleId}
                onChange={(e) => setFilterRoleId(e.target.value)}
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-semibold"
              >
                <option value="all">Alle Rollen</option>
                {(roleSettings?.customRoles || []).map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    Rolle: {cr.name}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCategoryId('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                  filterCategoryId === 'all'
                    ? 'bg-[#1473e6] text-white border-[#1473e6]'
                    : 'bg-white dark:bg-[#22262C] border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
              >
                Alle Farben
              </button>
              {categories.map((cat) => {
                const active = filterCategoryId === cat._id;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => setFilterCategoryId(active ? 'all' : cat._id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border-2"
                    style={{
                      borderColor: cat.colorHex,
                      backgroundColor: active ? cat.colorHex : hexToRgba(cat.colorHex, 0.14),
                      color: active ? '#ffffff' : undefined,
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: active ? '#ffffff' : cat.colorHex }}
                    />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#CCCCCC] dark:border-[#3E444E]">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileFiltersOpen(false);
                    setCategoriesModalOpen(true);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-bold min-h-[40px]"
                >
                  <Palette className="h-4 w-4 text-[#1473e6]" /> Farben
                </button>
              )}
              <a
                href={`/api/shifts/export${filterMemberId === 'mine' ? '?mine=1' : ''}`}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#2E3238] text-white px-3 py-2 text-xs font-bold min-h-[40px]"
              >
                <Download className="h-4 w-4 text-[#60A5FA]" /> .ics
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileFiltersOpen(false);
                  void loadShifts();
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-bold min-h-[40px]"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP Studio Kopfleiste (unveraendert auf >= md) */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5 shadow-sm shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconShifts className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-2">
              Eventplaner
              {!canManage && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#D6D6D6] dark:bg-[#444444] text-[#4A4A4A] dark:text-[#CCCCCC]">
                  <Lock className="h-2.5 w-2.5" /> Nur Ansicht
                </span>
              )}
            </h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              Zeitskala 07:00–22:00 (30-Min-Raster) • 1 / 2 / 4 / 6 Wochen • 2 Spalten pro Tag &amp; Detail-Statistik
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 1 / 2 / 4 (Monat) / 6 Wochen + Statistik */}
          <div className="inline-flex flex-wrap rounded-lg bg-[#D6D6D6] dark:bg-[#242424] p-0.5 border border-[#B4B4B4] dark:border-[#444444]">
            {(
              [
                ['week', '1 Woche', Clock],
                ['twoWeeks', '2 Wochen', Columns2],
                ['fourWeeks', '4 W. (Monat)', CalIcon],
                ['sixWeeks', '6 Wochen', CalIcon],
                ['stats', 'Statistik', BarChart3],
              ] as Array<[ViewMode, string, React.ComponentType<{ className?: string }>]>
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition ${
                  viewMode === id
                    ? 'bg-[#2E3238] text-white dark:bg-[#1473e6]'
                    : 'text-[#3A3A3A] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          {viewMode !== 'stats' && (
            <>
              <div className="flex items-center rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] overflow-hidden">
                <button onClick={() => stepPeriod(-1)} className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-3 text-xs font-bold min-w-[165px] text-center">{periodTitle}</span>
                <button onClick={() => stepPeriod(1)} className="p-1.5 hover:bg-[#DCDCDC] dark:hover:bg-[#4A4A4A]">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                onClick={() => setCursorDate(new Date())}
                className="rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-2.5 py-1.5 text-xs font-semibold"
              >
                Heute
              </button>
            </>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => setCategoriesModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
              title="Haupteinstellung fuer Farben, Taetigkeiten & Einsatzorte"
            >
              <Palette className="h-3.5 w-3.5 text-[#1473e6]" />
              <span>Farben &amp; Taetigkeiten</span>
            </button>
          )}

          <a
            href={`/api/shifts/export${filterMemberId === 'mine' ? '?mine=1' : ''}`}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1F2328] text-white px-3 py-1.5 text-xs font-semibold"
            title="Eventplaner als .ics-Kalender herunterladen"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" /> .ics
          </a>

          {canManage && (
            <button
              onClick={() => openCreate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm"
            >
              <Plus className="h-4 w-4" /> Event / Schicht planen
            </button>
          )}

          {viewMode !== 'stats' && (
            <div className="inline-flex md:hidden rounded-lg bg-[#D6D6D6] dark:bg-[#242424] p-0.5 border border-[#B4B4B4] dark:border-[#444444]">
              <button
                type="button"
                onClick={() => setMobileShiftMode('cards')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold ${
                  mobileShiftMode === 'cards' ? 'bg-[#1473e6] text-white' : ''
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> Karten
              </button>
              <button
                type="button"
                onClick={() => setMobileShiftMode('grid')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold ${
                  mobileShiftMode === 'grid' ? 'bg-[#1473e6] text-white' : ''
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Raster
              </button>
            </div>
          )}

          <button onClick={() => void loadShifts()} className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium border shrink-0 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Filterzeile + Klickbare Farblegende (Desktop — mobil sauber im Filter-Menue) */}
      {viewMode !== 'stats' && (
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2 px-1 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterMemberId}
              onChange={(e) => setFilterMemberId(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#EDEDED] dark:bg-[#323232] px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">Alle Mitarbeiter</option>
              <option value="mine">Nur meine Schichten</option>
              {members.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.displayName} (@{m.username})
                </option>
              ))}
            </select>

            {(roleSettings?.customRoles || []).length > 0 && (
              <select
                value={filterRoleId}
                onChange={(e) => setFilterRoleId(e.target.value)}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-[#EDEDED] dark:bg-[#323232] px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="all">Alle Rollen</option>
                {(roleSettings?.customRoles || []).map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    Rolle: {cr.name}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCategoryId('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                  filterCategoryId === 'all'
                    ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'
                    : 'bg-[#EDEDED] dark:bg-[#323232] border-[#B8B8B8] dark:border-[#4A4A4A]'
                }`}
              >
                Alle Farben
              </button>
              {categories.map((cat) => {
                const active = filterCategoryId === cat._id;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => setFilterCategoryId(active ? 'all' : cat._id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border-2 transition"
                    style={{
                      borderColor: cat.colorHex,
                      backgroundColor: active ? cat.colorHex : hexToRgba(cat.colorHex, 0.14),
                      color: active ? '#ffffff' : undefined,
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: active ? '#ffffff' : cat.colorHex }}
                    />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <span className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
            {filteredShifts.length} Schicht(en) • {canManage ? 'Ziehen & Kanten ziehen rastet im 30-Min-Raster ein' : 'Klicke auf eine Schicht, um beizutreten'}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 text-xs px-4 py-2.5">
          {error}
        </div>
      )}

      {/* ====================================================================
          EINHEITLICHE SCROLLBARE ZEITSKALA (1, 2, 4 [Monat] oder 6 Wochen!)
         ==================================================================== */}
      {viewMode !== 'stats' && mobileShiftMode === 'cards' && (
        <div className="md:hidden">
          <ShiftMobileView
            weeks={visibleWeeks}
            shifts={filteredShifts}
            currentUserId={user._id}
            canManage={canManage}
            memberMap={memberMap}
            resolveVisual={resolveShiftVisual}
            joiningShift={joiningShift}
            onSelectShift={openShift}
            onJoinOrLeave={(s, act) => void handleJoinOrLeaveShift(s, act)}
            onCreateAtDate={(dYmd) => openCreate(dYmd, '10:00', 0)}
          />
        </div>
      )}

      {viewMode !== 'stats' && (
        <div
          data-no-page-swipe="true"
          className={`flex-1 min-h-0 flex flex-col ${mobileShiftMode === 'cards' ? 'hidden md:flex' : 'flex'}`}
        >
          <ShiftTimelineGrid
            weeks={visibleWeeks}
            shiftsByDate={shiftsByDate}
            todayYmd={todayYmd}
            currentUserId={user._id}
            canManage={canManage}
            compact={viewMode !== 'week'}
            memberMap={memberMap}
            resolveVisual={resolveShiftVisual}
            onClickShift={openShift}
            onCreateAt={(dYmd, sTime, sSlot) => openCreate(dYmd, sTime, sSlot)}
            onCommitChange={commitTimelineChange}
            onQuickJoinShift={(s) => void handleJoinOrLeaveShift(s, 'join')}
          />
        </div>
      )}

      {/* ====================================================================
          ERWEITERTE DETAIL-STATISTIK & TEAM-ANALYSE
         ==================================================================== */}
      {viewMode === 'stats' && (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-5 pr-1">
          {/* Zeitraum-Auswahl + CSV Export */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['month', `Monat (${MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()})`],
                  ['week', `Woche (KW ${kwFirst})`],
                  ['quarter', 'Letzte 3 Monate'],
                  ['year', `Jahr ${today.getFullYear()}`],
                  ['all', 'Gesamtzeitraum'],
                ] as Array<[StatsPeriod, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setStatsPeriod(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    statsPeriod === key
                      ? 'bg-[#1473e6] text-white'
                      : 'bg-[#DFDFDF] dark:bg-[#282828] hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={exportStatsCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 text-xs font-semibold"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Statistik als CSV (GridCraft / Excel)
            </button>
          </div>

          {/* 4 Haupt-KPIs */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <KpiCard
              icon={CalIcon}
              label="Geplante Schichten"
              value={String(stats?.totalShifts ?? 0)}
              sub={`${stats?.totalAssignments ?? 0} Personen-Einteilungen`}
            />
            <KpiCard
              icon={Clock}
              label="Geplante Gesamtstunden"
              value={formatMinutesAsHours(stats?.totalMinutes ?? 0)}
              sub={`${stats?.perUser.length ?? 0} aktive Mitarbeiter`}
            />
            <KpiCard
              icon={Flame}
              label="Haeufigster Wochentag"
              value={busiestWeekday ? busiestWeekday.label : '—'}
              sub={
                busiestWeekday
                  ? `${busiestWeekday.shiftCount} Schichten • ${formatMinutesAsHours(busiestWeekday.totalMinutes)}`
                  : 'Noch keine Daten'
              }
            />
            <KpiCard
              icon={Handshake}
              label="Top-Team-Paar"
              value={topPair ? `${topPair.userAName} & ${topPair.userBName}` : '—'}
              sub={
                topPair
                  ? `${topPair.sharedShifts} gem. Schichten • ${formatMinutesAsHours(topPair.sharedMinutes)}`
                  : 'Keine gemeinsamen Schichten'
              }
            />
          </div>

          {/* SEKTION A: Welche Benutzer haben bei welcher Farbe die meisten Stunden verbraucht? */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC] flex items-center gap-2">
                <Palette className="h-4 w-4 text-[#1473e6]" />
                Stunden-Analyse nach Farbe &amp; Taetigkeit (Wer hat wo die meisten Stunden?)
              </h2>
              <span className="text-[11px] text-[#666666] dark:text-[#969696]">
                Sortiert nach verbrauchten Stunden
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {(stats?.byCategorySummary || []).map((cat) => {
                const topMin = Math.max(1, cat.users[0]?.minutes || 1);
                return (
                  <div
                    key={cat.categoryId}
                    style={{
                      borderColor: cat.colorHex,
                      backgroundColor: hexToRgba(cat.colorHex, 0.08),
                    }}
                    className="rounded-xl border-2 p-3.5 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.colorHex }}
                          />
                          <h3 className="font-bold text-sm truncate">{cat.name}</h3>
                        </div>
                        <span
                          className="text-[11px] font-extrabold px-2 py-0.5 rounded-full text-white shrink-0"
                          style={{ backgroundColor: cat.colorHex }}
                        >
                          {formatMinutesAsHours(cat.totalMinutes)}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD]">
                        {cat.totalShifts} Schichten • {cat.totalAssignments} Einteilungen
                      </div>

                      {cat.topUser ? (
                        <div className="rounded-lg bg-black/5 dark:bg-black/25 px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold truncate">
                            <Award className="h-4 w-4 text-amber-400 shrink-0" />
                            Meiste Std.: {cat.topUser.displayName}
                          </span>
                          <span className="font-extrabold shrink-0">
                            {formatMinutesAsHours(cat.topUser.minutes)} ({cat.topUser.count}x)
                          </span>
                        </div>
                      ) : (
                        <div className="text-[11px] italic text-[#777777] dark:text-[#969696]">
                          Noch keine Zuweisungen in diesem Zeitraum
                        </div>
                      )}
                    </div>

                    {cat.users.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-black/10 dark:border-white/10">
                        {cat.users.map((u) => {
                          const wPct = Math.max(8, Math.round((u.minutes / topMin) * 100));
                          return (
                            <div key={u.userId} className="space-y-0.5 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold truncate">{u.displayName}</span>
                                <span className="tabular-nums text-[#555555] dark:text-[#CCCCCC] shrink-0">
                                  {formatMinutesAsHours(u.minutes)} ({u.count}x)
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${wPct}%`, backgroundColor: cat.colorHex }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* SEKTION B: Wochentage & Top-Tage + Team-Paare (Gemeinsame Schichten) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Wochentags-Auslastung & Top-Einzeltermine */}
            <div className="xl:col-span-6 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC] flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                Welche Tage werden am haeufigsten verwendet?
              </h2>

              <div className="space-y-2">
                {(stats?.weekdayStats || []).map((wd) => {
                  const pct = Math.round((wd.shiftCount / maxWeekdayShifts) * 100);
                  const isTop = busiestWeekday?.weekdayIndex === wd.weekdayIndex;
                  return (
                    <div key={wd.weekdayIndex} className="grid grid-cols-[95px_1fr_135px] items-center gap-3 text-xs">
                      <span className={`font-bold ${isTop ? 'text-amber-500' : ''}`}>
                        {wd.label}
                      </span>
                      <div className="h-3 rounded-full bg-[#D0D0D0] dark:bg-[#444444] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isTop ? 'bg-amber-500' : 'bg-[#1473e6]'
                          }`}
                          style={{ width: `${wd.shiftCount > 0 ? Math.max(pct, 6) : 0}%` }}
                        />
                      </div>
                      <span className="text-right tabular-nums text-[11px] font-semibold text-[#4A4A4A] dark:text-[#CCCCCC]">
                        {wd.shiftCount} Sch. • {formatMinutesAsHours(wd.totalMinutes)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {(stats?.topDates?.length || 0) > 0 && (
                <div className="pt-3 border-t border-[#CCCCCC] dark:border-[#444444] space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#9E9E9E]">
                    Staerkste Einzeltermine (Top-Tage)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {stats!.topDates.slice(0, 6).map((td) => {
                      const dObj = parseYmd(td.date);
                      const wdName = WEEKDAYS_SHORT[(dObj.getDay() + 6) % 7];
                      return (
                        <div
                          key={td.date}
                          className="rounded-lg bg-[#E2E2E2] dark:bg-[#282828] border border-[#C2C2C2] dark:border-[#444444] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-bold">
                            {wdName}, {dObj.toLocaleDateString('de-DE')}
                          </span>
                          <span className="text-[11px] font-semibold text-[#1473e6] dark:text-[#60A5FA]">
                            {td.shiftCount} Sch. ({formatMinutesAsHours(td.totalMinutes)})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Zusammenarbeit: Mit welchem Mitarbeiter die meisten Schichten? */}
            <div className="xl:col-span-6 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC] flex items-center gap-2">
                  <Handshake className="h-4 w-4 text-emerald-500" />
                  Team-Analyse: Gemeinsame Schichten &amp; Stunden
                </h2>
                <span className="text-[11px] text-[#666666] dark:text-[#969696]">
                  Gleiche &amp; parallele Schichten
                </span>
              </div>

              {(stats?.topTeamPairs?.length || 0) === 0 ? (
                <div className="py-10 text-center text-xs text-[#666666] dark:text-[#9E9E9E]">
                  Im gewaehlten Zeitraum gibt es noch keine gemeinsamen oder zeitlich ueberlappenden Schichten zwischen zwei Mitarbeitern.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {stats!.topTeamPairs.map((pair, idx) => {
                    const maxShared = Math.max(1, stats!.topTeamPairs[0]?.sharedMinutes || 1);
                    const pct = Math.max(10, Math.round((pair.sharedMinutes / maxShared) * 100));
                    return (
                      <div
                        key={`${pair.userAId}_${pair.userBId}`}
                        className="rounded-xl bg-[#E2E2E2] dark:bg-[#282828] border border-[#C2C2C2] dark:border-[#444444] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 font-bold min-w-0">
                            <span
                              className={`h-5 w-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                                idx === 0
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-[#2E3238] text-white dark:bg-[#444444]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="truncate">
                              {pair.userAName} &amp; {pair.userBName}
                            </span>
                          </div>
                          <div className="text-right shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                            {pair.sharedShifts} Schichten • {formatMinutesAsHours(pair.sharedMinutes)}
                          </div>
                        </div>
                        <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* SEKTION C: Vollstaendige Mitarbeiter-Auswertungstabelle */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-[#CCCCCC] dark:border-[#444444] flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3A3A3]">
                Detail-Auswertung pro Mitarbeiter
              </h2>
              <span className="text-[11px] text-[#666666] dark:text-[#969696]">
                {statsRange.from ? `${statsRange.from} bis ${statsRange.to}` : 'Alle erfassten Schichten'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#E0E0E0] dark:bg-[#2A2A2A] border-b border-[#C0C0C0] dark:border-[#444444] text-[10px] font-bold uppercase tracking-wider text-[#555555] dark:text-[#9E9E9E]">
                    <th className="py-2.5 px-4">Mitarbeiter</th>
                    <th className="py-2.5 px-4 min-w-[170px]">Stunden &amp; Schichten</th>
                    <th className="py-2.5 px-4">Meiste Stunden nach Farbe / Taetigkeit</th>
                    <th className="py-2.5 px-4">Haeufigster Tag</th>
                    <th className="py-2.5 px-4">Meiste Schichten mit</th>
                    <th className="py-2.5 px-4">Naechste Schicht</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#404040]">
                  {(stats?.perUser || []).map((row) => {
                    const pct = Math.round((row.totalMinutes / maxUserMinutes) * 100);
                    const catEntries = Object.values(row.byCategory || {}).sort(
                      (a, b) => b.minutes - a.minutes || b.count - a.count
                    );
                    return (
                      <tr key={row.userId} className="hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {row.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={row.avatarUrl} alt={row.displayName} className="h-8 w-8 rounded-full object-cover" />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-[#2E3238] text-white text-[11px] font-bold flex items-center justify-center">
                                {getInitials(row.displayName)}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-sm">{row.displayName}</div>
                              <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                                @{row.username} • {getRoleLabel(row.role)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-sm">
                            {formatMinutesAsHours(row.totalMinutes)}{' '}
                            <span className="text-[11px] font-semibold text-[#666666] dark:text-[#A3A3A3]">
                              ({row.shiftCount} Sch.)
                            </span>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-[#CFCFCF] dark:bg-[#444444] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#1473e6]"
                              style={{ width: `${row.totalMinutes > 0 ? Math.max(pct, 6) : 0}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {catEntries.map((ce) => (
                              <span
                                key={`${ce.name}_${ce.colorHex}`}
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                                style={{
                                  borderColor: ce.colorHex,
                                  backgroundColor: hexToRgba(ce.colorHex, 0.18),
                                }}
                              >
                                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ce.colorHex }} />
                                {ce.name}: {formatMinutesAsHours(ce.minutes)} ({ce.count}x)
                              </span>
                            ))}
                            {catEntries.length === 0 && <span className="text-[#888888]">Keine Einteilung</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">
                          {row.topWeekdayIndex !== null && row.topWeekdayIndex !== undefined ? (
                            <span>
                              {WEEKDAYS_LONG[row.topWeekdayIndex]}{' '}
                              <span className="text-[11px] text-[#666666] dark:text-[#9A9A9A]">
                                ({row.byWeekday?.[row.topWeekdayIndex] || 0}x)
                              </span>
                            </span>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {row.topPartners && row.topPartners.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {row.topPartners.slice(0, 3).map((p, idx) => (
                                <span
                                  key={p.userId}
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    idx === 0
                                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                                      : 'bg-black/10 dark:bg-white/10'
                                  }`}
                                >
                                  {p.displayName}: {p.sharedShifts}x ({formatMinutesAsHours(p.sharedMinutes)})
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#4A4A4A] dark:text-[#CCCCCC]">
                          {row.nextShiftDate ? (
                            <div>
                              <div className="font-semibold">{parseYmd(row.nextShiftDate).toLocaleDateString('de-DE')}</div>
                              <div className="text-[11px] opacity-80 truncate max-w-[180px]">{row.nextShiftTitle}</div>
                            </div>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL: SCHICHT PLANEN / BEARBEITEN / ANSEHEN
         ==================================================================== */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 shadow-2xl flex flex-col overflow-hidden"
            style={{ borderColor: colorHex }}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 rounded-full shrink-0" style={{ backgroundColor: colorHex }} />
                <div>
                  <h3 className="font-bold text-sm">
                    {!canManage
                      ? 'Schicht-Details'
                      : editing
                      ? 'Schicht bearbeiten'
                      : 'Neue Arbeitsschicht / Event einplanen'}
                  </h3>
                  {editing && (
                    <p className="text-[11px] text-[#666666] dark:text-[#969696]">
                      Geplant von {editing.createdByName}
                      {editing.seriesId ? ` • Teil einer Serie (${RECURRENCE_LABELS[editing.recurrence]})` : ''}
                    </p>
                  )}
                </div>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {modalError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 p-2.5">
                  {modalError}
                </div>
              )}

              {canManage && editing?.seriesId && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <Repeat className="h-4 w-4" /> Diese Schicht gehoert zu einer Wiederholungs-Serie:
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditScope('single')}
                      className={`px-2.5 py-1 rounded-lg font-semibold ${editScope === 'single' ? 'bg-[#1473e6] text-white' : 'bg-white/70 dark:bg-[#262626]'}`}
                    >
                      Nur diesen Tag
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditScope('series')}
                      className={`px-2.5 py-1 rounded-lg font-semibold ${editScope === 'series' ? 'bg-[#1473e6] text-white' : 'bg-white/70 dark:bg-[#262626]'}`}
                    >
                      Gesamte Serie
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold">Farbe &amp; Taetigkeit / Ort waehlen</label>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setCategoriesModalOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1473e6] hover:underline"
                    >
                      <Palette className="h-3 w-3" /> Farben verwalten
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = selectedCategoryId === cat._id;
                    return (
                      <button
                        key={cat._id}
                        type="button"
                        disabled={!canManage}
                        onClick={() => handlePickCategory(cat)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border-2 transition"
                        style={{
                          borderColor: cat.colorHex,
                          backgroundColor: active ? cat.colorHex : hexToRgba(cat.colorHex, 0.14),
                          color: active ? '#ffffff' : undefined,
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: active ? '#ffffff' : cat.colorHex }}
                        />
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Titel (Schicht / Event) *</label>
                  <input
                    type="text"
                    required
                    disabled={!canManage}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="z. B. Pony Fuehren / Fruehschicht..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Einsatzort / Bereich</label>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="z. B. Ponyhof, Werkstatt, Filiale..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm outline-none focus:border-[#1473e6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Datum *</label>
                  <input
                    type="date"
                    required
                    disabled={!canManage || (Boolean(editing?.seriesId) && editScope === 'series')}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Beginn *</label>
                  <input
                    type="time"
                    required
                    disabled={!canManage}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Ende * ({formatMinutesAsHours(computeDurationMinutes(startTime, endTime))})
                  </label>
                  <input
                    type="time"
                    required
                    disabled={!canManage}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#E4E4E4] dark:bg-[#282828] border border-[#C2C2C2] dark:border-[#444444] px-3 py-2">
                <span className="font-semibold">Spalte im Tagesraster (fuer ueberschneidende Schichten):</span>
                <div className="inline-flex gap-1.5">
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => setColumnSlot(0)}
                    className={`px-3 py-1 rounded-md font-semibold border transition ${
                      columnSlot === 0
                        ? 'bg-[#1473e6] text-white border-[#1473e6]'
                        : 'bg-white dark:bg-[#222222] border-[#B0B0B0] dark:border-[#4A4A4A]'
                    }`}
                  >
                    Spalte 1 (Links)
                  </button>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => setColumnSlot(1)}
                    className={`px-3 py-1 rounded-md font-semibold border transition ${
                      columnSlot === 1
                        ? 'bg-[#1473e6] text-white border-[#1473e6]'
                        : 'bg-white dark:bg-[#222222] border-[#B0B0B0] dark:border-[#4A4A4A]'
                    }`}
                  >
                    Spalte 2 (Rechts)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Beschreibung der Taetigkeit / des Events</label>
                <textarea
                  rows={3}
                  disabled={!canManage}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Welche Aufgaben fallen in dieser Schicht an?"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] p-3 text-xs outline-none focus:border-[#1473e6]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1.5">
                  Eingeteilte Mitarbeiter ({assigneeIds.length} gewaehlt)
                </label>

                {/* 1-Klick-Einteilung nach eigener Zusatz-Rolle (z. B. Event-Team, Ponyfuehrer) */}
                {canManage && (roleSettings?.customRoles || []).length > 0 && (
                  <div className="mb-2.5 rounded-xl bg-[#E4E4E4] dark:bg-[#262930] border border-[#C4C4C4] dark:border-[#424854] p-2.5 space-y-1.5">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider opacity-75">
                      Schnellauswahl nach Rolle (1 Klick teilt alle verfuegbaren Mitglieder ein):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(roleSettings?.customRoles || []).map((cr) => {
                        const eligible = members.filter(
                          (m) =>
                            (m.customRoleIds || []).includes(cr.id) &&
                            !findAbsenceForUserOnDate(userAbsences, m._id, date)
                        );
                        const allSelected =
                          eligible.length > 0 && eligible.every((m) => assigneeIds.includes(m._id));
                        return (
                          <button
                            key={`quick_role_${cr.id}`}
                            type="button"
                            disabled={eligible.length === 0}
                            onClick={() => {
                              const ids = eligible.map((m) => m._id);
                              setAssigneeIds((prev) =>
                                allSelected
                                  ? prev.filter((id) => !ids.includes(id))
                                  : Array.from(new Set([...prev, ...ids]))
                              );
                            }}
                            style={getRoleBadgeStyle(cr.colorHex)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shadow-sm disabled:opacity-40 transition active:scale-95"
                            title={
                              eligible.length === 0
                                ? `Keine verfuegbaren Mitglieder in Rolle ${cr.name}`
                                : allSelected
                                ? `Rolle ${cr.name} wieder abwaehlen`
                                : `${eligible.length} verfuegbare Mitglieder von ${cr.name} hinzufuegen`
                            }
                          >
                            <span>{allSelected ? '✓' : '+'}</span>
                            <span>{cr.name}</span>
                            <span className="opacity-85">({eligible.length})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const selected = assigneeIds.includes(m._id);
                    const absOnDay = findAbsenceForUserOnDate(userAbsences, m._id, date);
                    const blocked = Boolean(absOnDay) && !selected;
                    return (
                      <button
                        key={m._id}
                        type="button"
                        disabled={!canManage || blocked}
                        onClick={() =>
                          setAssigneeIds((prev) =>
                            prev.includes(m._id) ? prev.filter((id) => id !== m._id) : [...prev, m._id]
                          )
                        }
                        title={
                          absOnDay
                            ? `Nicht verfuegbar (${USER_ABSENCE_REASON_LABELS[absOnDay.reason]} bis ${formatYmdShortDe(absOnDay.endDate)})`
                            : m.displayName
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border transition ${
                          blocked
                            ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 opacity-85 cursor-not-allowed'
                            : selected
                            ? 'bg-[#1473e6] text-white border-[#1473e6]'
                            : 'bg-[#F5F5F5] dark:bg-[#2A2A2A] border-[#BDBDBD] dark:border-[#4A4A4A]'
                        }`}
                      >
                        {absOnDay && <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
                        <span>{m.displayName}</span>
                        {absOnDay && (
                          <span className="text-[10px] font-extrabold">
                            ({USER_ABSENCE_REASON_LABELS[absOnDay.reason]})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {canManage && !editing && (
                <div className="rounded-xl bg-[#E4E4E4] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
                  <div className="flex items-center gap-2 font-bold">
                    <Repeat className="h-4 w-4 text-[#1473e6]" />
                    <span>Schicht-Wiederholung</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Rhythmus</label>
                      <select
                        value={recurrence}
                        onChange={(e) => setRecurrence(e.target.value as ShiftRecurrence)}
                        className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                      >
                        {(Object.keys(RECURRENCE_LABELS) as ShiftRecurrence[]).map((r) => (
                          <option key={r} value={r}>
                            {RECURRENCE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {recurrence !== 'none' && (
                      <div>
                        <label className="block font-semibold mb-1">Beenden nach</label>
                        <div className="flex items-center gap-2">
                          <select
                            value={recurrenceMode}
                            onChange={(e) => setRecurrenceMode(e.target.value as 'count' | 'until')}
                            className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                          >
                            <option value="count">Anzahl</option>
                            <option value="until">Bis Datum</option>
                          </select>
                          {recurrenceMode === 'count' ? (
                            <input
                              type="number"
                              min={2}
                              max={120}
                              value={recurrenceCount}
                              onChange={(e) => setRecurrenceCount(e.target.value)}
                              className="w-24 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                            />
                          ) : (
                            <input
                              type="date"
                              value={recurrenceEndDate}
                              onChange={(e) => setRecurrenceEndDate(e.target.value)}
                              className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {recurrence === 'weekly' && (
                    <div>
                      <label className="block font-semibold mb-1.5">Wochentage (optional mehrere auswaehlen)</label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS_SHORT.map((lbl, idx) => {
                          const on = recurrenceWeekdays.includes(idx);
                          return (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() =>
                                setRecurrenceWeekdays((prev) =>
                                  prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                                )
                              }
                              className={`h-8 w-9 rounded-lg font-bold border transition ${
                                on ? 'bg-[#1473e6] text-white border-[#1473e6]' : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A]'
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

              {/* SELBST-BEITRITT FUER BENUTZER & ELTERN-STEUERUNG FUER KINDER */}
              {editing && (
                <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-bold">Meine Teilnahme: </span>
                      {(editing.assigneeIds || []).includes(user._id) ? (
                        (editing.pendingAssigneeIds || []).includes(user._id) ? (
                          <span className="inline-flex items-center gap-1 font-extrabold text-amber-600 dark:text-amber-300">
                            <Ghost className="h-3.5 w-3.5" /> Geistereintrag (wartet auf Eltern-Bestaetigung)
                          </span>
                        ) : (
                          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            Eingeteilt (Bestaetigt)
                          </span>
                        )
                      ) : (
                        <span className="opacity-75">Noch nicht beigetreten</span>
                      )}
                    </div>

                    {(editing.assigneeIds || []).includes(user._id) ? (
                      <button
                        type="button"
                        disabled={joiningShift}
                        onClick={() => void handleJoinOrLeaveShift(editing, 'leave')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white px-3 py-1.5 font-bold transition"
                      >
                        <UserMinus className="h-3.5 w-3.5" /> Aus Schicht austragen
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={joiningShift}
                        onClick={() => void handleJoinOrLeaveShift(editing, 'join')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 font-bold shadow-sm transition"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Dieser Schicht beitreten
                      </button>
                    )}
                  </div>

                  {/* Eltern-Steuerung, falls eines der eigenen Kinder in dieser Schicht eingetragen ist */}
                  {(editing.assigneeIds || [])
                    .filter((aid) => myChildIds.includes(aid))
                    .map((childId) => {
                      const childMeta = memberMap.get(childId);
                      const childName = childMeta?.displayName || 'Kind';
                      const isPending = (editing.pendingAssigneeIds || []).includes(childId);
                      return (
                        <div
                          key={childId}
                          className="pt-2.5 border-t border-dashed border-amber-500/50 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-700 dark:text-amber-300">
                              <Ghost className="h-4 w-4 text-amber-500" />
                              Kind: {childName} {isPending ? '(Geistereintrag — wartet auf Bestaetigung)' : '(Bestaetigt)'}
                            </span>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {isPending && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await fetch('/api/parent-approvals', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        kind: 'shift',
                                        itemId: editing._id,
                                        childUserId: childId,
                                        action: 'approve',
                                      }),
                                    });
                                    if (res.ok) {
                                      setModalOpen(false);
                                      showToast('ok', `Schicht von ${childName} bestaetigt!`);
                                      await loadShifts(true);
                                      window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-bold"
                                >
                                  <Check className="h-3.5 w-3.5" /> Bestaetigen
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await fetch('/api/parent-approvals', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      kind: 'shift',
                                      itemId: editing._id,
                                      childUserId: childId,
                                      action: 'takeover',
                                    }),
                                  });
                                  if (res.ok) {
                                    setModalOpen(false);
                                    showToast('ok', `Schicht von ${childName} selbst uebernommen!`);
                                    await loadShifts(true);
                                    window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1 font-bold"
                              >
                                <HandHeart className="h-3.5 w-3.5" /> Uebernehmen
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await fetch('/api/parent-approvals', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      kind: 'shift',
                                      itemId: editing._id,
                                      childUserId: childId,
                                      action: 'delete',
                                    }),
                                  });
                                  if (res.ok) {
                                    setModalOpen(false);
                                    showToast('ok', `${childName} aus der Schicht entfernt.`);
                                    await loadShifts(true);
                                    window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg text-rose-600 border border-rose-500/40 hover:bg-rose-600 hover:text-white px-2.5 py-1 font-bold"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Loeschen
                              </button>
                            </div>
                          </div>

                          {shifts.filter((x) => x._id !== editing._id).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <select
                                value={parentMoveShiftId}
                                onChange={(e) => setParentMoveShiftId(e.target.value)}
                                className="flex-1 min-w-[200px] rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-2.5 py-1"
                              >
                                {shifts
                                  .filter((x) => x._id !== editing._id)
                                  .map((x) => (
                                    <option key={x._id} value={x._id}>
                                      {parseYmd(x.date).toLocaleDateString('de-DE')} • {x.startTime}–{x.endTime} • {x.title}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                disabled={!parentMoveShiftId}
                                onClick={async () => {
                                  const res = await fetch('/api/parent-approvals', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      kind: 'shift',
                                      itemId: editing._id,
                                      childUserId: childId,
                                      action: 'move_shift',
                                      targetShiftId: parentMoveShiftId,
                                    }),
                                  });
                                  if (res.ok) {
                                    setModalOpen(false);
                                    showToast('ok', `Schicht von ${childName} geaendert & bestaetigt!`);
                                    await loadShifts(true);
                                    window.dispatchEvent(new CustomEvent('hr-parent-approvals-changed'));
                                  }
                                }}
                                className="rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white px-3 py-1 font-bold"
                              >
                                Auf diese Schicht aendern
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#444444]">
                <div className="flex items-center gap-1.5">
                  {canManage && editing && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDelete('single')}
                        className="inline-flex items-center gap-1 rounded-lg text-rose-600 hover:bg-rose-500/15 px-3 py-1.5 font-semibold"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Loeschen
                      </button>
                      {editing.seriesId && (
                        <button
                          type="button"
                          onClick={() => void handleDelete('series')}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 font-semibold"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Ganze Serie loeschen
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
                  >
                    {canManage ? 'Abbrechen' : 'Schliessen'}
                  </button>
                  {canManage && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold px-4 py-1.5"
                    >
                      {saving ? 'Speichert...' : editing ? 'Speichern' : 'Schicht(en) anlegen'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {categoriesModalOpen && (
        <ShiftCategoriesModal
          categories={categories}
          onChanged={() => loadShifts(true)}
          onClose={() => setCategoriesModalOpen(false)}
        />
      )}
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm">
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3] mb-1">
        <span>{label}</span>
        <Icon className="h-4 w-4 text-[#1473e6]" />
      </div>
      <div className="text-lg sm:text-xl font-bold text-[#1E1E1E] dark:text-[#F2F2F2] truncate" title={value}>
        {value}
      </div>
      <div className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5 truncate">{sub}</div>
    </div>
  );
}
