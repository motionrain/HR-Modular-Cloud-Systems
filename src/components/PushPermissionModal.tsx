'use client';

import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, MessageSquare, Calendar, Smartphone, X, AlertCircle } from 'lucide-react';
import {
  isPushSupportedInBrowser,
  isStandalonePwa,
  PUSH_STATUS_EVENT,
  subscribeDeviceToWebPush,
} from '@/lib/push-client';

const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000; // 3 Tage bei "Spaeter erinnern"

function getPromptStorageKey(userId: string, standalone: boolean): string {
  // Getrennter Speicher-Key fuer die installierte App:
  // Beim ALLERERSTEN Oeffnen der installierten App erscheint der Dialog garantiert sofort!
  return standalone
    ? `hr_cloud_push_prompt_pwa_v1_${userId}`
    : `hr_cloud_push_prompt_web_v1_${userId}`;
}

export function PushPermissionModal({
  userId,
  displayName,
}: {
  userId: string;
  displayName: string;
}) {
  const [visible, setVisible] = useState(false);
  const [standaloneMode, setStandaloneMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isPushSupportedInBrowser()) return;

    const standalone = isStandalonePwa();
    setStandaloneMode(standalone);
    const key = getPromptStorageKey(userId, standalone);

    let cancelled = false;

    const evaluate = async () => {
      // Wenn im Browser explizit blockiert ("denied"), nicht mit Popup nerven
      if (Notification.permission === 'denied') return;

      // Falls bereits erlaubt: pruefen ob schon ein aktives Push-Abo existiert
      if (Notification.permission === 'granted') {
        try {
          const reg = await navigator.serviceWorker.getRegistration('/');
          const existing = await reg?.pushManager.getSubscription();
          if (existing) return;
          // Versuche einmal still zu abonnieren – falls erfolgreich, kein Popup noetig
          const silentRes = await subscribeDeviceToWebPush(false);
          if (silentRes.ok) {
            try {
              window.localStorage.setItem(key, 'done');
            } catch {
              // ignorieren
            }
            return;
          }
        } catch {
          // weiter zur Anzeige
        }
      }

      // Pruefen, ob der Benutzer den Dialog fuer diesen Modus schon abgelehnt/verschoben hat
      try {
        const stored = window.localStorage.getItem(key);
        if (stored === 'done' || stored === 'never') return;
        if (stored && stored.startsWith('snooze:')) {
          const until = Number(stored.slice(7));
          if (!Number.isNaN(until) && Date.now() < until) return;
        }
      } catch {
        // ignorieren
      }

      // Kurze Verzoegerung (650 ms), damit die App erst sauber aufgebaut ist
      setTimeout(() => {
        if (!cancelled && Notification.permission !== 'denied') {
          setVisible(true);
        }
      }, 650);
    };

    void evaluate();

    // Wenn der Benutzer ueber die Glocke aktiviert, dieses Modal direkt schliessen
    const onPushChanged = () => {
      if (Notification.permission === 'granted') {
        setVisible(false);
      }
    };
    window.addEventListener(PUSH_STATUS_EVENT, onPushChanged);

    return () => {
      cancelled = true;
      window.removeEventListener(PUSH_STATUS_EVENT, onPushChanged);
    };
  }, [userId]);

  if (!visible) return null;

  const storageKey = getPromptStorageKey(userId, standaloneMode);

  const handleAllow = async () => {
    setBusy(true);
    setError(null);
    try {
      // Direkter Aufruf im Click-Handler (zwingend erforderlich fuer iPhone PWA & Android Chrome!)
      const permission = await Notification.requestPermission();
      if (permission === 'denied') {
        setError(
          'Benachrichtigungen wurden blockiert. Du kannst sie später jederzeit in den Browser-/App-Einstellungen wieder erlauben.'
        );
        return;
      }
      if (permission !== 'granted') {
        setError('Bitte tippe im nächsten Fenster auf „Zulassen“, damit die App dich informieren kann.');
        return;
      }

      const res = await subscribeDeviceToWebPush(true);
      if (!res.ok) {
        setError(res.error || 'Hintergrund-Push konnte noch nicht aktiviert werden.');
        return;
      }

      try {
        window.localStorage.setItem(storageKey, 'done');
      } catch {
        // ignorieren
      }
      setDone(true);
      setTimeout(() => setVisible(false), 1800);
    } finally {
      setBusy(false);
    }
  };

  const handleSnooze = () => {
    try {
      window.localStorage.setItem(storageKey, `snooze:${Date.now() + SNOOZE_MS}`);
    } catch {
      // ignorieren
    }
    setVisible(false);
  };

  const handleNever = () => {
    try {
      window.localStorage.setItem(storageKey, 'never');
    } catch {
      // ignorieren
    }
    setVisible(false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#272B33] border-t-2 sm:border-2 border-[#1473e6]/70 shadow-2xl overflow-hidden pb-safe">
        {/* Farbiger Kopf */}
        <div className="bg-gradient-to-r from-[#1473e6] to-[#0284c7] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <BellRing className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                {standaloneMode ? 'Willkommen in der App' : 'Nichts mehr verpassen'}
              </div>
              <h2 className="font-extrabold text-base sm:text-lg leading-tight truncate">
                Benachrichtigungen erlauben?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSnooze}
            className="p-1.5 rounded-xl hover:bg-white/20 shrink-0"
            aria-label="Später erinnern"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Inhalt */}
        <div className="p-5 space-y-4">
          {done ? (
            <div className="py-4 text-center space-y-2">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
              <div className="font-extrabold text-base text-[#1A1A1A] dark:text-white">
                Super, alles aktiviert!
              </div>
              <p className="text-xs text-[#555555] dark:text-[#BDBDBD]">
                Du erhältst jetzt eine Test-Benachrichtigung und bleibst ab sofort auch bei geschlossener App auf dem Laufenden.
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs sm:text-sm text-[#2A2A2A] dark:text-[#E2E6EC] leading-relaxed">
                Hallo <strong>{displayName}</strong>! Wenn du Benachrichtigungen zulässt, informiert dich dein Gerät auch bei <strong>geschlossener App</strong> sofort über:
              </p>

              <div className="space-y-2 text-xs">
                <div className="rounded-xl bg-white/85 dark:bg-[#1E2228] border border-[#D4D4DC] dark:border-[#3A3F4A] px-3 py-2.5 flex items-center gap-2.5">
                  <MessageSquare className="h-4 w-4 text-[#1473e6] shrink-0" />
                  <span>
                    <strong>Team-Chat &amp; Privatnachrichten</strong> von anderen Mitgliedern
                  </span>
                </div>
                <div className="rounded-xl bg-white/85 dark:bg-[#1E2228] border border-[#D4D4DC] dark:border-[#3A3F4A] px-3 py-2.5 flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    <strong>Event-Einteilungen</strong>, Veröffentlichungen &amp; Vertretungen
                  </span>
                </div>
                <div className="rounded-xl bg-white/85 dark:bg-[#1E2228] border border-[#D4D4DC] dark:border-[#3A3F4A] px-3 py-2.5 flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    <strong>Eltern-Freigaben &amp; Pony-Vertretungen</strong> direkt auf den Sperrbildschirm
                  </span>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-800 dark:text-rose-200 px-3 py-2.5 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAllow()}
                  className="w-full min-h-[48px] rounded-2xl bg-[#1473e6] hover:bg-[#0d66d0] active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-sm shadow-md transition flex items-center justify-center gap-2"
                >
                  <BellRing className="h-4.5 w-4.5" />
                  <span>{busy ? 'Wird aktiviert...' : 'Ja, Benachrichtigungen zulassen'}</span>
                </button>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSnooze}
                    className="flex-1 rounded-xl border border-[#BDBDBD] dark:border-[#4A4F5A] bg-white/60 dark:bg-[#2F343D] py-2 text-xs font-bold text-[#333] dark:text-[#D5D9E0]"
                  >
                    Später erinnern
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleNever}
                    className="px-3 py-2 rounded-xl text-[11px] font-semibold text-[#666] dark:text-[#9A9FA8] hover:underline"
                  >
                    Nicht mehr fragen
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
