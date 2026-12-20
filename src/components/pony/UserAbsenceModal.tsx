'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  X,
  XCircle,
} from 'lucide-react';
import { PublicUser, UserAbsenceReason, UserAbsenceRecord } from '@/types';
import { canManagePonyPlan } from '@/lib/roles';
import { formatYmdShortDe, isAbsenceApproved, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { addDaysToYmd, formatDateYmd, parseYmd } from '@/lib/shifts';

interface MemberOption {
  _id: string;
  username: string;
  displayName: string;
}

interface Props {
  user: PublicUser;
  onChanged?: () => void;
  onClose: () => void;
}

export function UserAbsenceModal({ user, onChanged, onClose }: Props) {
  const isAdmin = user.role === 'admin';
  const canManage = canManagePonyPlan(user.role);
  const todayStr = formatDateYmd(new Date());

  const [targetUserId, setTargetUserId] = useState<string>(user._id);
  const [reason, setReason] = useState<UserAbsenceReason>('krankheit');
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [note, setNote] = useState<string>('');
  const [replacementUserId, setReplacementUserId] = useState<string>('');
  const [markPonyDuties, setMarkPonyDuties] = useState<boolean>(true);
  const [notifyChat, setNotifyChat] = useState<boolean>(true);

  const [absences, setAbsences] = useState<UserAbsenceRecord[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [rowReplacementMap, setRowReplacementMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isVacationOrFree = reason === 'urlaub' || reason === 'frei';
  const effectiveTargetId = canManage ? targetUserId : user._id;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, mRes] = await Promise.all([
        fetch('/api/absences', { cache: 'no-store' }),
        fetch('/api/team/users', { cache: 'no-store' }),
      ]);
      if (aRes.ok) {
        const aJson = await aRes.json();
        const list: UserAbsenceRecord[] = aJson.absences || [];
        setAbsences(list);
        setRowReplacementMap((prev) => {
          const next = { ...prev };
          for (const ab of list) {
            if (ab.approvalStatus === 'pending' && !(ab._id in next)) {
              next[ab._id] = ab.replacementUserId || '';
            }
          }
          return next;
        });
      }
      if (mRes.ok) {
        const mJson = await mRes.json();
        setMembers(mJson.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const applyDurationDays = (days: number) => {
    const base = startDate || todayStr;
    setStartDate(base);
    setEndDate(addDaysToYmd(base, Math.max(0, days - 1)));
  };

  const durationDays =
    startDate && endDate && endDate >= startDate
      ? Math.round((parseYmd(endDate).getTime() - parseYmd(startDate).getTime()) / 86_400_000) + 1
      : 0;

  const isMemberAbsentInRange = (memberId: string, sDate: string, eDate: string): boolean => {
    return absences.some(
      (ab) =>
        isAbsenceApproved(ab) &&
        ab.userId === memberId &&
        ab.startDate <= eDate &&
        ab.endDate >= sDate
    );
  };

  const notifyParentChanged = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hr-absences-changed'));
    }
    if (onChanged) onChanged();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || endDate < startDate) {
      setMsg({ ok: false, text: 'Bitte einen gültigen Zeitraum (Von – Bis) wählen.' });
      return;
    }

    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: effectiveTargetId,
          reason,
          note,
          startDate,
          endDate,
          markPonyDutiesAbsent: markPonyDuties,
          notifyChat,
          replacementUserId: isVacationOrFree && replacementUserId ? replacementUserId : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: json.error || 'Abwesenheit konnte nicht gespeichert werden.' });
        return;
      }

      setNote('');
      setReplacementUserId('');
      if (json.pendingApproval) {
        setMsg({
          ok: true,
          text: `${USER_ABSENCE_REASON_LABELS[reason]}-Antrag wurde an den Admin gesendet! Genehmigung erfolgt nach Zustimmung & eingeplanter Vertretung.`,
        });
      } else {
        setMsg({
          ok: true,
          text:
            json.affectedPonyCount > 0
              ? `Abwesenheit eingetragen (${json.affectedPonyCount} Pony-Termin(e) aktualisiert).`
              : 'Abwesenheit eingetragen — Zeitraum ist als nicht verfügbar markiert.',
        });
      }
      await loadData();
      notifyParentChanged();
    } catch {
      setMsg({ ok: false, text: 'Netzwerkfehler beim Speichern.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReviewAbsence = async (ab: UserAbsenceRecord, action: 'approve' | 'reject') => {
    const chosenRepl = (rowReplacementMap[ab._id] ?? ab.replacementUserId ?? '').trim();
    let rejectionReason = '';

    if (action === 'approve' && !chosenRepl) {
      setMsg({
        ok: false,
        text: 'Bitte zuerst eine Vertretung auswählen, bevor Urlaub / Frei genehmigt wird.',
      });
      return;
    }

    if (action === 'reject') {
      const input = window.prompt(
        `Antrag (${USER_ABSENCE_REASON_LABELS[ab.reason]}) von ${ab.userDisplayName} ablehnen?\nOptionaler Grund für den Benutzer:`,
        ''
      );
      if (input === null) return;
      rejectionReason = input;
    }

    setReviewBusyId(ab._id);
    setMsg(null);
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
        setMsg({ ok: false, text: json.error || 'Aktion fehlgeschlagen.' });
        return;
      }
      setMsg({
        ok: true,
        text:
          action === 'approve'
            ? `${USER_ABSENCE_REASON_LABELS[ab.reason]} für ${ab.userDisplayName} genehmigt und Vertretung eingeplant!`
            : `Antrag von ${ab.userDisplayName} wurde abgelehnt.`,
      });
      await loadData();
      notifyParentChanged();
    } catch {
      setMsg({ ok: false, text: 'Netzwerkfehler bei der Genehmigung.' });
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleDeleteAbsence = async (ab: UserAbsenceRecord) => {
    const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setMsg({ ok: true, text: `Eintrag von ${ab.userDisplayName} aufgehoben.` });
      await loadData();
      notifyParentChanged();
    }
  };

  const pendingAbsences = absences.filter((ab) => ab.approvalStatus === 'pending');
  const approvedAbsences = absences.filter((ab) => isAbsenceApproved(ab));
  const rejectedAbsences = absences.filter((ab) => ab.approvalStatus === 'rejected');

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 border-rose-500/80 shadow-2xl flex flex-col overflow-hidden pb-safe">
        {/* Kopfzeile */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#242424] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
              <UserMinus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Abwesend melden / Urlaub &amp; Frei beantragen</h3>
              <p className="text-[11px] text-[#666666] dark:text-[#969696]">
                Krankmeldung gilt sofort • Urlaub &amp; Frei benötigen Admin-Zustimmung + eingeplante Vertretung
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {msg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 border flex items-center gap-2 font-semibold ${
                msg.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{msg.text}</span>
            </div>
          )}

          {/* Formular: Neue Abwesenheit / Antrag */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {canManage && members.length > 0 && (
              <div>
                <label className="block font-semibold mb-1">Person (Admin / Verwaltung)</label>
                <select
                  value={targetUserId}
                  onChange={(e) => {
                    setTargetUserId(e.target.value);
                    if (replacementUserId === e.target.value) setReplacementUserId('');
                  }}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm font-semibold"
                >
                  {members.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.displayName} (@{m.username})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Grund: Krank / Urlaub / Frei / Sonstiges */}
            <div>
              <label className="block font-semibold mb-1.5">Grund der Abwesenheit *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['krankheit', 'Krank', 'bg-rose-600 border-rose-600'],
                    ['urlaub', 'Urlaub', 'bg-orange-500 border-orange-500'],
                    ['frei', 'Frei', 'bg-amber-600 border-amber-600'],
                    ['sonstiges', 'Sonstiges', 'bg-[#2E3238] border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]'],
                  ] as Array<[UserAbsenceReason, string, string]>
                ).map(([id, label, activeCls]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setReason(id)}
                    className={`py-2.5 px-3 rounded-xl font-extrabold text-sm border-2 transition ${
                      reason === id
                        ? `${activeCls} text-white shadow-sm`
                        : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A] hover:border-rose-500/60'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Hinweis & Vertretungswahl bei Urlaub / Frei */}
            {isVacationOrFree && (
              <div className="rounded-xl bg-orange-500/12 border border-orange-500/50 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-orange-900 dark:text-orange-200 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                  <span>
                    {isAdmin
                      ? 'Urlaub & Frei werden sofort genehmigt, sobald du unten direkt eine Vertretung auswählst — ansonsten wird der Antrag als offen gespeichert.'
                      : 'Dein Antrag auf Urlaub / Frei wird an den Admin gesendet. Er wird genehmigt, sobald der Admin zustimmt und eine Vertretung eingeplant ist.'}
                  </span>
                </div>

                {members.length > 0 && (
                  <div>
                    <label className="block font-bold mb-1 text-orange-950 dark:text-orange-100">
                      <UserCheck className="h-3.5 w-3.5 inline mr-1 text-orange-500" />
                      {isAdmin
                        ? 'Vertretung einplanen (für sofortige Genehmigung)'
                        : 'Abgesprochene Vertretung vorschlagen (optional)'}
                    </label>
                    <select
                      value={replacementUserId}
                      onChange={(e) => setReplacementUserId(e.target.value)}
                      className="w-full rounded-lg border border-orange-500/50 bg-white dark:bg-[#1E1E1E] px-3 py-2 text-xs font-semibold"
                    >
                      <option value="">
                        {isAdmin
                          ? '— Noch keine Vertretung (als offenen Antrag speichern) —'
                          : '— Noch keine Vertretung vorgeschlagen (Admin plant ein) —'}
                      </option>
                      {members
                        .filter((m) => m._id !== effectiveTargetId)
                        .map((m) => {
                          const unavailable =
                            Boolean(startDate && endDate && endDate >= startDate) &&
                            isMemberAbsentInRange(m._id, startDate, endDate);
                          return (
                            <option key={m._id} value={m._id} disabled={unavailable}>
                              {unavailable
                                ? `✖ ${m.displayName} (in diesem Zeitraum selbst abwesend)`
                                : `${m.displayName} (@${m.username})`}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Dauer definieren: Von - Bis + Schnellwahl */}
            <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#262626] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-rose-500" />
                  Dauer festlegen
                </span>
                <div className="flex flex-wrap gap-1">
                  {[
                    ['Nur heute', 1],
                    ['3 Tage', 3],
                    ['1 Woche', 7],
                    ['2 Wochen', 14],
                  ].map(([lbl, days]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => applyDurationDays(Number(days))}
                      className="px-2 py-1 rounded-md text-[11px] font-bold bg-white dark:bg-[#323232] border border-[#B4B4B4] dark:border-[#4E4E4E] hover:border-rose-500"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Von *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStartDate(val);
                      if (endDate < val) setEndDate(val);
                    }}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-3 py-1.5 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Bis einschließlich *{' '}
                    {durationDays > 0 ? `(${durationDays} Tag${durationDays > 1 ? 'e' : ''})` : ''}
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#1E1E1E] px-3 py-1.5 text-sm font-semibold"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Kurze Bemerkung (optional)</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="z. B. Familienurlaub, Klassenfahrt, Grippe..."
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPonyDuties}
                  onChange={(e) => setMarkPonyDuties(e.target.checked)}
                />
                <span>
                  {isVacationOrFree
                    ? 'Bei Genehmigung betroffene Pony-Termine automatisch auf die Vertretung übertragen'
                    : 'Bestehende Pony-Einträge in diesem Zeitraum als abwesend markieren (Ersatz suchen)'}
                </span>
              </label>

              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyChat}
                  onChange={(e) => setNotifyChat(e.target.checked)}
                />
                <span>
                  {isVacationOrFree
                    ? 'Nach Genehmigung im Team-Chat („Allgemein“) informieren'
                    : 'Im Team-Chat („Allgemein“) über die Abwesenheit informieren'}
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
              >
                Schließen
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex items-center gap-1.5 rounded-lg disabled:opacity-60 text-white font-bold px-5 py-2 shadow-sm ${
                  isVacationOrFree && !(isAdmin && replacementUserId)
                    ? 'bg-orange-500 hover:bg-orange-600'
                    : isVacationOrFree && isAdmin && replacementUserId
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isVacationOrFree ? (
                  isAdmin && replacementUserId ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Clock className="h-4 w-4" />
                  )
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                {saving
                  ? 'Speichert...'
                  : isVacationOrFree
                  ? isAdmin && replacementUserId
                    ? `${USER_ABSENCE_REASON_LABELS[reason]} genehmigen & eintragen`
                    : `${USER_ABSENCE_REASON_LABELS[reason]}-Antrag an Admin senden`
                  : 'Abwesend melden'}
              </button>
            </div>
          </form>

          {/* OFFENE URLAUBS- & FREI-ANTRAEGE */}
          {pendingAbsences.length > 0 && (
            <div className="pt-4 border-t-2 border-orange-500/50 space-y-2.5">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-orange-500" />
                Offene Urlaubs- &amp; Frei-Anträge ({pendingAbsences.length})
              </h4>

              <div className="space-y-2">
                {pendingAbsences.map((ab) => {
                  const chosenRepl = rowReplacementMap[ab._id] ?? ab.replacementUserId ?? '';
                  const busy = reviewBusyId === ab._id;
                  const canRemove = isAdmin || ab.userId === user._id;
                  const duties = ab.affectedDuties || [];

                  return (
                    <div
                      key={ab._id}
                      className="rounded-xl p-3 border-2 border-orange-500/70 bg-orange-500/10 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs flex items-center gap-1.5 flex-wrap">
                            <span>{ab.userDisplayName}</span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-500 text-white">
                              {USER_ABSENCE_REASON_LABELS[ab.reason]}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40">
                              Wartet auf Admin-Freigabe
                            </span>
                          </div>
                          <div className="text-[11px] text-[#555555] dark:text-[#C5CCD6] mt-0.5">
                            Zeitraum: <strong>{formatYmdShortDe(ab.startDate)}</strong> bis{' '}
                            <strong>{formatYmdShortDe(ab.endDate)}</strong>
                            {ab.note ? ` • „${ab.note}“` : ''}
                          </div>
                          {duties.length > 0 ? (
                            <div className="text-[11px] text-orange-800 dark:text-orange-200 font-semibold mt-0.5">
                              Betroffene Pony-Termine ({duties.length}):{' '}
                              {duties
                                .slice(0, 5)
                                .map((d) => `${formatYmdShortDe(d.date).slice(0, 5)} ${d.horseName}`)
                                .join(', ')}
                              {duties.length > 5 ? ` +${duties.length - 5} weitere` : ''}
                            </div>
                          ) : (
                            <div className="text-[11px] opacity-75 mt-0.5">
                              Aktuell keine Pony-Termine in diesem Zeitraum eingetragen.
                            </div>
                          )}
                        </div>

                        {canRemove && !isAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAbsence(ab)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white shrink-0"
                          >
                            <Trash2 className="h-3 w-3" /> Zurückziehen
                          </button>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="pt-2 border-t border-orange-500/30 flex flex-wrap items-center gap-2">
                          <select
                            value={chosenRepl}
                            onChange={(e) =>
                              setRowReplacementMap((prev) => ({
                                ...prev,
                                [ab._id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-[190px] rounded-lg border border-orange-500/50 bg-white dark:bg-[#1E1E1E] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value="">— Vertretung einplanen (Pflicht) —</option>
                            {members
                              .filter((m) => m._id !== ab.userId)
                              .map((m) => {
                                const unavailable = isMemberAbsentInRange(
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

                          <button
                            type="button"
                            disabled={busy || !chosenRepl}
                            onClick={() => void handleReviewAbsence(ab, 'approve')}
                            title={
                              chosenRepl
                                ? 'Antrag genehmigen & Vertretung fest einplanen'
                                : 'Bitte zuerst eine Vertretung auswählen'
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white px-3 py-1.5 text-xs font-extrabold shadow-sm"
                          >
                            <Check className="h-3.5 w-3.5" /> Genehmigen
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewAbsence(ab, 'reject')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            <X className="h-3.5 w-3.5" /> Ablehnen
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Abgelehnte eigene Antraege */}
          {rejectedAbsences.length > 0 && (
            <div className="space-y-1.5">
              {rejectedAbsences.map((ab) => (
                <div
                  key={ab._id}
                  className="rounded-xl px-3.5 py-2.5 border border-rose-500/60 bg-rose-500/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-rose-700 dark:text-rose-300">
                      Abgelehnter {USER_ABSENCE_REASON_LABELS[ab.reason]}-Antrag (
                      {formatYmdShortDe(ab.startDate)} – {formatYmdShortDe(ab.endDate)})
                    </div>
                    {ab.rejectionReason && (
                      <div className="text-[11px] opacity-85 mt-0.5">
                        Grund: „{ab.rejectionReason}“
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAbsence(ab)}
                    className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300 shrink-0"
                  >
                    Entfernen
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Uebersichts-Liste aller genehmigten Abwesenheiten */}
          <div className="pt-4 border-t-2 border-[#CCCCCC] dark:border-[#444444] space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs uppercase tracking-wider text-[#555555] dark:text-[#BDBDBD] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                Aktuell &amp; geplant abwesende Personen ({approvedAbsences.length})
              </h4>
            </div>

            {loading ? (
              <div className="text-center py-4 opacity-70">Lade Abwesenheiten...</div>
            ) : approvedAbsences.length === 0 ? (
              <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#262626] p-3 text-center text-[#666666] dark:text-[#969696]">
                Aktuell ist niemand abwesend gemeldet — alle Mitglieder sind verfügbar.
              </div>
            ) : (
              <div className="space-y-1.5">
                {approvedAbsences.map((ab) => {
                  const isCurrent = ab.startDate <= todayStr && ab.endDate >= todayStr;
                  const canRemove = canManage || ab.userId === user._id;
                  return (
                    <div
                      key={ab._id}
                      className={`rounded-xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 ${
                        isCurrent
                          ? 'bg-rose-500/15 border-rose-500/70'
                          : 'bg-[#E3E3E3] dark:bg-[#282828] border-[#C0C0C0] dark:border-[#444444]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-xs flex items-center gap-1.5 flex-wrap">
                            <span>{ab.userDisplayName}</span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                              {USER_ABSENCE_REASON_LABELS[ab.reason]}
                            </span>
                            {ab.replacementUserDisplayName && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                Vertretung: {ab.replacementUserDisplayName}
                              </span>
                            )}
                            {isCurrent && (
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                • Aktuell nicht verfügbar
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD] mt-0.5">
                            Zeitraum: <strong>{formatYmdShortDe(ab.startDate)}</strong> bis{' '}
                            <strong>{formatYmdShortDe(ab.endDate)}</strong>
                            {ab.note ? ` • „${ab.note}“` : ''}
                          </div>
                        </div>
                      </div>

                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteAbsence(ab)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-white/80 dark:bg-[#222222] hover:bg-rose-600 hover:text-white px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300 transition shrink-0"
                          title="Abwesenheit vorzeitig beenden / aufheben"
                        >
                          <Trash2 className="h-3 w-3" /> Aufheben
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
