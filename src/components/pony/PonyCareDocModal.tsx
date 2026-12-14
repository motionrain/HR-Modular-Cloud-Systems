'use client';

import React, { useState } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ClipboardCheck, X,
} from 'lucide-react';
import { PonyAssignmentRecord, PonyCareActivityKey, PonyCareMood } from '@/types';
import {
  FEEDING_CARE_GROUPS,
  isFooterHorse,
  PONY_CARE_GROUPS,
  PONY_CARE_MOODS,
} from '@/lib/pony';
import { parseYmd } from '@/lib/shifts';

interface Props {
  entry: PonyAssignmentRecord;
  onSaved: (updated: PonyAssignmentRecord) => void;
  onClose: () => void;
}

export function PonyCareDocModal({ entry, onSaved, onClose }: Props) {
  const isFeeding = isFooterHorse({ _id: entry.horseId, name: entry.horseName });
  const groups = isFeeding ? FEEDING_CARE_GROUPS : PONY_CARE_GROUPS;

  const [selected, setSelected] = useState<PonyCareActivityKey[]>(() =>
    entry.careActivities && entry.careActivities.length > 0 ? [...entry.careActivities] : []
  );
  const [mood, setMood] = useState<PonyCareMood | null>(() => entry.careMood ?? null);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length === 0 && !mood && !careNote.trim() && !careHasIssue) {
      setError('Bitte tippe mindestens eine Arbeit oder eine Stimmung an.');
      return;
    }
    if (careHasIssue && !careNote.trim()) {
      setError('Bitte schreibe kurz dazu, was passiert ist oder was nicht stimmt.');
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
          careMood: mood,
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
          careMood: null,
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
    weekday: 'short',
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
        className={`w-full max-w-xl max-h-[93dvh] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2E3238] border-2 shadow-2xl flex flex-col overflow-hidden pb-safe ${
          careHasIssue ? 'border-amber-500' : 'border-emerald-500/70'
        }`}
      >
        {/* Kompakte Kopfzeile */}
        <div
          className={`flex items-center justify-between px-4 py-3 text-white shrink-0 ${
            careHasIssue
              ? 'bg-gradient-to-r from-amber-600 to-rose-600'
              : 'bg-gradient-to-r from-emerald-600 to-teal-600'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              {careHasIssue ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <ClipboardCheck className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base truncate leading-tight">
                {isFeeding ? 'Fütterung dokumentieren' : `Doku: ${entry.horseName}`}
              </h3>
              <p className="text-[11px] text-white/90 truncate">
                {dateLabel} • {carerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 shrink-0"
            title="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 px-3 py-2 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* 1. Kompakte, kindgerechte Kategorien mit antippen-Checkboxen */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#444444] dark:text-[#D0D5DC]">
              {isFeeding
                ? 'Was wurde erledigt? Einfach antippen:'
                : `Was hast du heute mit ${entry.horseName} gemacht? Einfach antippen:`}
            </div>

            {groups.map((grp) => (
              <div
                key={grp.id}
                className="rounded-xl bg-white/80 dark:bg-[#23272D] border border-[#C8C8C8] dark:border-[#424852] px-3 py-2 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E1E1E] dark:text-white">
                  <span aria-hidden="true">{grp.emoji}</span>
                  <span>{grp.title}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {grp.items.map((item) => {
                    const active = selected.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleActivity(item.key)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold border-2 transition min-h-[36px] ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-[#F3F4F6] dark:bg-[#2C313A] border-[#C4C8CE] dark:border-[#4A505C] text-[#222222] dark:text-[#E5E7EB] hover:border-emerald-500/70'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                            active
                              ? 'bg-white/20 border-white text-white'
                              : 'bg-white dark:bg-[#1E2228] border-[#9CA3AF] dark:border-[#646D7A]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* 2. Stimmung / Wie ist es gelaufen? (5 kindgerechte Emoji-Buttons) */}
          <div className="rounded-xl bg-white/80 dark:bg-[#23272D] border border-[#C8C8C8] dark:border-[#424852] px-3 py-2.5 space-y-2">
            <div className="text-xs font-extrabold text-[#1E1E1E] dark:text-white">
              Wie ist es heute gelaufen? (Stimmung)
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PONY_CARE_MOODS.map((m) => {
                const active = mood === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMood(active ? null : m.key)}
                    className={`rounded-xl py-2 px-1 border-2 flex flex-col items-center justify-center gap-0.5 transition min-h-[60px] ${
                      active
                        ? m.activeCls
                        : 'bg-[#F3F4F6] dark:bg-[#2C313A] border-transparent hover:border-[#9CA3AF] text-[#242424] dark:text-[#E2E6EC]'
                    }`}
                  >
                    <span className="text-xl sm:text-2xl leading-none" aria-hidden="true">
                      {m.emoji}
                    </span>
                    <span className="text-[10px] font-extrabold leading-tight text-center">
                      {m.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Optionale Notiz + Besonderheit/Vorfall Schalter */}
          <div
            className={`rounded-xl border-2 p-2.5 space-y-2 transition ${
              careHasIssue
                ? 'bg-amber-500/15 border-amber-500'
                : 'bg-white/70 dark:bg-[#23272D] border-[#C8C8C8] dark:border-[#424852]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#333333] dark:text-[#DCE0E6]">
                {careHasIssue
                  ? `Was ist passiert / was stimmt bei ${entry.horseName} nicht? *`
                  : 'Kurze Notiz (optional)'}
              </label>

              <button
                type="button"
                onClick={() => setCareHasIssue((v) => !v)}
                className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-full border transition ${
                  careHasIssue
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-black/5 dark:bg-white/10 border-transparent text-[#444444] dark:text-[#CCCCCC] hover:border-amber-500'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{careHasIssue ? 'Vorfall / Besonderheit aktiv' : 'Vorfall melden?'}</span>
              </button>
            </div>

            <textarea
              rows={2}
              maxLength={400}
              value={careNote}
              onChange={(e) => setCareNote(e.target.value)}
              placeholder={
                careHasIssue
                  ? 'z. B. Lahmt vorne links, Hufeisen locker, frisst schlecht...'
                  : 'z. B. Hat super mitgemacht, war sehr brav...'
              }
              className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525864] bg-white dark:bg-[#1E2228] px-3 py-2 text-sm outline-none focus:border-emerald-500 resize-none"
            />

            {careHasIssue && (
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-amber-900 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={notifyChatOnIssue}
                  onChange={(e) => setNotifyChatOnIssue(e.target.checked)}
                />
                <span>Warnung zusätzlich im Team-Chat („Allgemein“) posten</span>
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
                Zurücksetzen
              </button>
            </div>
          )}

          {/* Fusszeile */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444A54]">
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
