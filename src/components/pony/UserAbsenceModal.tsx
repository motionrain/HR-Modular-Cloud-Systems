'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, Calendar, CheckCircle2, Trash2, UserMinus, X, XCircle,
} from 'lucide-react';
import { PublicUser, UserAbsenceReason, UserAbsenceRecord } from '@/types';
import { canManagePonyPlan } from '@/lib/roles';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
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
  const canManage = canManagePonyPlan(user.role);
  const todayStr = formatDateYmd(new Date());

  const [targetUserId, setTargetUserId] = useState<string>(user._id);
  const [reason, setReason] = useState<UserAbsenceReason>('krankheit');
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [note, setNote] = useState<string>('');
  const [markPonyDuties, setMarkPonyDuties] = useState<boolean>(true);
  const [notifyChat, setNotifyChat] = useState<boolean>(true);

  const [absences, setAbsences] = useState<UserAbsenceRecord[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, mRes] = await Promise.all([
        fetch('/api/absences', { cache: 'no-store' }),
        canManage ? fetch('/api/team/users', { cache: 'no-store' }) : Promise.resolve(null),
      ]);
      if (aRes.ok) {
        const aJson = await aRes.json();
        setAbsences(aJson.absences || []);
      }
      if (mRes && mRes.ok) {
        const mJson = await mRes.json();
        setMembers(mJson.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, [canManage]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || endDate < startDate) {
      setMsg({ ok: false, text: 'Bitte einen gueltigen Zeitraum (Von – Bis) waehlen.' });
      return;
    }

    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: canManage ? targetUserId : user._id,
          reason,
          note,
          startDate,
          endDate,
          markPonyDutiesAbsent: markPonyDuties,
          notifyChat,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: json.error || 'Abwesenheit konnte nicht gespeichert werden.' });
        return;
      }

      setNote('');
      setMsg({
        ok: true,
        text:
          json.affectedPonyCount > 0
            ? `Abwesenheit eingetragen (${json.affectedPonyCount} Pony-Termin(e) suchen jetzt Ersatz).`
            : 'Abwesenheit eingetragen — du bist fuer diesen Zeitraum als nicht verfuegbar markiert.',
      });
      await loadData();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hr-absences-changed'));
      }
      if (onChanged) onChanged();
    } catch {
      setMsg({ ok: false, text: 'Netzwerkfehler beim Speichern.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAbsence = async (ab: UserAbsenceRecord) => {
    const res = await fetch(`/api/absences/${encodeURIComponent(ab._id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setMsg({ ok: true, text: `Abwesenheit von ${ab.userDisplayName} aufgehoben.` });
      await loadData();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hr-absences-changed'));
      }
      if (onChanged) onChanged();
    }
  };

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
              <h3 className="font-bold text-sm">Abwesend melden (Krank / Urlaub / Sonstiges)</h3>
              <p className="text-[11px] text-[#666666] dark:text-[#969696]">
                Im angegebenen Zeitraum bist du fuer Einplanungen gesperrt &amp; wirst als nicht verfuegbar markiert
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

          {/* Formular: Neue Abwesenheit eintragen */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {canManage && members.length > 0 && (
              <div>
                <label className="block font-semibold mb-1">Person (Admin / Verwaltung)</label>
                <select
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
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

            {/* Grund: Krank / Urlaub / Sonstiges */}
            <div>
              <label className="block font-semibold mb-1.5">Grund der Abwesenheit *</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['krankheit', 'Krank', 'bg-rose-600 border-rose-600'],
                    ['urlaub', 'Urlaub', 'bg-amber-500 border-amber-500'],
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

            {/* Dauer definieren: Von - Bis + Schnellwahl */}
            <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#262626] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-rose-500" />
                  Dauer der Abwesenheit festlegen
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
                  <label className="block font-semibold mb-1">Abwesend von *</label>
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
                    Bis einschliesslich * {durationDays > 0 ? `(${durationDays} Tag${durationDays > 1 ? 'e' : ''})` : ''}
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
                placeholder="z. B. Grippe, verreist, Klassenfahrt..."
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
                <span>Bestehende Pony-Eintraege in diesem Zeitraum als abwesend markieren (Ersatz suchen)</span>
              </label>

              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyChat}
                  onChange={(e) => setNotifyChat(e.target.checked)}
                />
                <span>Im Team-Chat („Allgemein“) ueber die Abwesenheit informieren</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
              >
                Schliessen
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold px-5 py-2 shadow-sm"
              >
                <XCircle className="h-4 w-4" />
                {saving ? 'Speichert...' : 'Abwesend melden'}
              </button>
            </div>
          </form>

          {/* Uebersichts-Liste aller aktuell & geplant abwesenden Personen */}
          <div className="pt-4 border-t-2 border-[#CCCCCC] dark:border-[#444444] space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs uppercase tracking-wider text-[#555555] dark:text-[#BDBDBD] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                Aktuell &amp; geplant abwesende Personen ({absences.length})
              </h4>
            </div>

            {loading ? (
              <div className="text-center py-4 opacity-70">Lade Abwesenheiten...</div>
            ) : absences.length === 0 ? (
              <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#262626] p-3 text-center text-[#666666] dark:text-[#969696]">
                Aktuell ist niemand abwesend gemeldet — alle Mitglieder sind verfuegbar.
              </div>
            ) : (
              <div className="space-y-1.5">
                {absences.map((ab) => {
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
                            {isCurrent && (
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                • Aktuell nicht verfuegbar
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
