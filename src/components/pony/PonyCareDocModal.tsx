'use client';

import React, { useState } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ClipboardCheck, Sparkles, X,
} from 'lucide-react';
import { PonyAssignmentRecord, PonyCareActivityKey } from '@/types';
import { PONY_CARE_ACTIVITIES } from '@/lib/pony';
import { parseYmd } from '@/lib/shifts';

interface Props {
  entry: PonyAssignmentRecord;
  onSaved: (updated: PonyAssignmentRecord) => void;
  onClose: () => void;
}

export function PonyCareDocModal({ entry, onSaved, onClose }: Props) {
  const [selected, setSelected] = useState<PonyCareActivityKey[]>(() => {
    if (entry.careActivities && entry.careActivities.length > 0) {
      return [...entry.careActivities];
    }
    return [];
  });
  const [careHasIssue, setCareHasIssue] = useState<boolean>(Boolean(entry.careHasIssue));
  const [careNote, setCareNote] = useState<string>(entry.careNote || '');
  const [notifyChatOnIssue, setNotifyChatOnIssue] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const toggleActivity = (key: PonyCareActivityKey) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectStandardAll = () => {
    setSelected([
      'gemistet',
      'gefuettert',
      'wasser',
      'geputzt',
      'hufe',
      'bewegt',
      'gesundheit_ok',
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length === 0 && !careNote.trim() && !careHasIssue) {
      setError('Bitte tippe mindestens eine erledigte Arbeit an oder schreibe eine kurze Notiz.');
      return;
    }
    if (careHasIssue && !careNote.trim()) {
      setError('Bitte schreibe kurz dazu, was passiert ist oder was mit dem Pferd nicht stimmt.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'document',
          careCompleted: true,
          careActivities: selected,
          careHasIssue,
          careNote: careNote.trim(),
          notifyChatOnIssue: careHasIssue ? notifyChatOnIssue : false,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Dokumentation konnte nicht gespeichert werden.');
        return;
      }
      if (json.assignment) {
        onSaved(json.assignment);
      }
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDoc = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/pony/${encodeURIComponent(entry._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'document',
          careCompleted: false,
          careActivities: [],
          careHasIssue: false,
          careNote: '',
        }),
      });
      const json = await res.json();
      if (res.ok && json.assignment) {
        onSaved(json.assignment);
      }
    } finally {
      setSaving(false);
    }
  };

  const dateLabel = parseYmd(entry.date).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const carerName =
    entry.isAbsent && entry.replacementUserDisplayName
      ? `${entry.replacementUserDisplayName} (Vertretung fuer ${entry.userDisplayName})`
      : entry.userDisplayName;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className={`w-full max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2E3238] border-2 shadow-2xl flex flex-col overflow-hidden pb-safe ${
          careHasIssue ? 'border-amber-500' : 'border-emerald-500/70'
        }`}
      >
        {/* Kopfzeile */}
        <div
          className={`flex items-center justify-between px-5 py-4 text-white ${
            careHasIssue
              ? 'bg-gradient-to-r from-amber-600 to-rose-600'
              : 'bg-gradient-to-r from-emerald-600 to-teal-600'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              {careHasIssue ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <ClipboardCheck className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base truncate">
                Pflege-Doku: {entry.horseName}
              </h3>
              <p className="text-xs text-white/90 truncate">
                {dateLabel} • {carerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 shrink-0"
            title="Schliessen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 px-3.5 py-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Schnell-Button */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#444444] dark:text-[#D0D5DC]">
              Was hast du heute erledigt? Einfach antippen:
            </span>
            <button
              type="button"
              onClick={selectStandardAll}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-xs font-bold transition"
            >
              <Sparkles className="h-3.5 w-3.5" /> Alles antippen
            </button>
          </div>

          {/* Grosse, kindgerechte Kachel-Buttons */}
          <div className="grid grid-cols-2 gap-2">
            {PONY_CARE_ACTIVITIES.map((act) => {
              const active = selected.includes(act.key);
              return (
                <button
                  key={act.key}
                  type="button"
                  onClick={() => toggleActivity(act.key)}
                  className={`text-left rounded-xl p-2.5 border-2 transition flex items-center gap-2.5 ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-[#23272D] border-[#C2C2C2] dark:border-[#454C56] hover:border-emerald-500/60'
                  }`}
                >
                  <span className="text-xl leading-none shrink-0" aria-hidden="true">
                    {act.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-sm text-[#1E1E1E] dark:text-white leading-tight">
                      {act.label}
                    </div>
                    <div className="text-[10.5px] text-[#5A5A5A] dark:text-[#A8B0BA] leading-snug mt-0.5">
                      {act.shortDesc}
                    </div>
                  </div>
                  <div
                    className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 border-2 transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-[#B0B0B0] dark:border-[#555C66]'
                    }`}
                  >
                    {active && <Check className="h-3 w-3 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Auffaelligkeit / Vorfall Schalter (falls etwas passiert ist oder mit dem Pferd nicht stimmt) */}
          <div
            className={`rounded-xl border-2 p-3 space-y-2.5 transition ${
              careHasIssue
                ? 'bg-amber-500/15 border-amber-500'
                : 'bg-[#E2E2E2] dark:bg-[#24282E] border-[#C2C2C2] dark:border-[#444A54]'
            }`}
          >
            <button
              type="button"
              onClick={() => setCareHasIssue((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 text-xs font-extrabold text-[#1E1E1E] dark:text-white">
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 ${
                    careHasIssue ? 'text-amber-500' : 'text-[#777777] dark:text-[#969FA8]'
                  }`}
                />
                <span>Ist etwas passiert oder stimmt mit {entry.horseName} etwas nicht?</span>
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                  careHasIssue
                    ? 'bg-rose-600 text-white'
                    : 'bg-black/10 dark:bg-white/10 text-[#444444] dark:text-[#CCCCCC]'
                }`}
              >
                {careHasIssue ? 'JA — Vorfall melden' : 'Nein'}
              </span>
            </button>

            <div>
              <label className="block text-xs font-bold text-[#333333] dark:text-[#DCE0E6] mb-1">
                {careHasIssue
                  ? `Was ist passiert / was stimmt bei ${entry.horseName} nicht? *`
                  : 'Kurze Notiz (optional)'}
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={careNote}
                onChange={(e) => setCareNote(e.target.value)}
                placeholder={
                  careHasIssue
                    ? 'z. B. Lahmt vorne links, Hufeisen locker, kleine Wunde am Bein, frisst schlecht...'
                    : 'z. B. Alles super gelaufen, war sehr lieb, oder kleine Info fuer den naechsten Tag...'
                }
                className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525864] bg-white dark:bg-[#1E2228] px-3 py-2 text-sm outline-none focus:border-amber-500 resize-none"
              />
            </div>

            {careHasIssue && (
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-amber-900 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={notifyChatOnIssue}
                  onChange={(e) => setNotifyChatOnIssue(e.target.checked)}
                />
                <span>Wichtige Warnung direkt im Team-Chat („Allgemein“) posten</span>
              </label>
            )}
          </div>

          {entry.careCompleted && entry.careLoggedAt && (
            <div className="text-[11px] text-[#555555] dark:text-[#A3ABB5] flex items-center justify-between gap-2">
              <span>
                Zuletzt dokumentiert am{' '}
                {new Date(entry.careLoggedAt).toLocaleString('de-DE', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
                {entry.careLoggedByName ? ` von ${entry.careLoggedByName}` : ''}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetDoc()}
                className="text-rose-500 hover:underline font-semibold"
              >
                Zuruecksetzen
              </button>
            </div>
          )}

          {/* Fusszeile */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#444A54]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#A8A8A8] dark:border-[#525864] px-4 py-2 text-xs font-semibold"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-xl disabled:opacity-60 text-white font-extrabold px-5 py-2.5 text-sm shadow-md transition ${
                careHasIssue
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Speichert...' : careHasIssue ? 'Vorfall & Doku speichern' : 'Erledigt & speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
