'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isSecureOrigin, setIsSecureOrigin] = useState(true);
  const [currentOrigin, setCurrentOrigin] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = window.navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/i.test(ua) && !('MSStream' in window);
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);

    setIsIos(ios);
    setIsMobile(mobile);
    setIsInstalled(standalone);
    setIsSecureOrigin(window.isSecureContext);
    setCurrentOrigin(window.location.origin);

    // Service Worker registrieren (erforderlich fuer native PWA-App-Installation)
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Ignorieren falls vom Browser blockiert
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setGuideOpen(true);
  };

  return {
    canNativeInstall: Boolean(deferredPrompt),
    isInstalled,
    isIos,
    isMobile,
    isSecureOrigin,
    currentOrigin,
    guideOpen,
    setGuideOpen,
    triggerInstall,
  };
}

export function PwaInstallGuideModal({
  isIos,
  isSecureOrigin,
  currentOrigin,
  onClose,
}: {
  isIos: boolean;
  isSecureOrigin: boolean;
  currentOrigin: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);

  const copyVal = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#2A2E35] border-2 border-[#1473e6]/70 shadow-2xl overflow-hidden pb-safe">
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-[#1473e6] to-[#0284c7] text-white">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 shrink-0" />
            <h3 className="font-extrabold text-sm sm:text-base">
              HR Cloud als App installieren
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {isIos ? (
            <div className="space-y-3">
              <p className="font-semibold text-[#1E1E1E] dark:text-[#F0F0F0]">
                So installierst du die Cloud auf dem iPhone / iPad (Safari):
              </p>
              <ol className="space-y-2 list-decimal list-inside text-[#333333] dark:text-[#D5DBE3]">
                <li>
                  Tippe unten in Safari auf das{' '}
                  <span className="inline-flex items-center gap-1 font-bold text-[#1473e6] dark:text-[#60A5FA]">
                    <Share className="h-3.5 w-3.5" /> Teilen-Symbol
                  </span>
                  .
                </li>
                <li>
                  Scrolle etwas nach unten und tippe auf{' '}
                  <strong>„Zum Home-Bildschirm“</strong>.
                </li>
                <li>
                  Oben rechts auf <strong>„Hinzufuegen“</strong> tippen — fertig! Die Cloud erscheint mit eigenem Icon auf deinem Startbildschirm.
                </li>
              </ol>
            </div>
          ) : !isSecureOrigin ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/50 p-3 text-amber-950 dark:text-amber-200 leading-relaxed">
                <strong>Lokaler WLAN-Test erkannt ({currentOrigin}):</strong> Browser erlauben den direkten 1-Klick-App-Dialog standardmaessig nur ueber <strong>HTTPS</strong>. Du hast zwei sofortige Moeglichkeiten:
              </div>

              <div className="rounded-xl bg-white dark:bg-[#22262C] border border-[#C8C8C8] dark:border-[#424852] p-3 space-y-1.5">
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  Option A — Sofort (ohne Einstellungen):
                </div>
                <p className="leading-relaxed">
                  Tippe oben rechts im Chrome/Edge-Menue auf <strong>⋮</strong> und waehle{' '}
                  <strong>„Zum Startbildschirm hinzufuegen“</strong> (bzw. <em>App installieren</em>).
                </p>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#22262C] border border-[#C8C8C8] dark:border-[#424852] p-3 space-y-2">
                <div className="font-extrabold text-[#1473e6] dark:text-[#60A5FA]">
                  Option B — Echter Vollbild-App-Modus im Test-WLAN (Chrome):
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11.5px]">
                  <li>Oeffne in Chrome diese Adresse und aktiviere den Flag:</li>
                </ol>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 rounded bg-[#1F242B] text-[#E5E7EB] px-2 py-1.5 font-mono text-[10px] truncate">
                    chrome://flags/#unsafely-treat-insecure-origin-as-secure
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      void copyVal('flag', 'chrome://flags/#unsafely-treat-insecure-origin-as-secure')
                    }
                    className="rounded bg-[#1473e6] text-white px-2 py-1.5 font-bold shrink-0"
                  >
                    {copied === 'flag' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 rounded bg-[#1F242B] text-[#E5E7EB] px-2 py-1.5 font-mono text-[10.5px] truncate">
                    {currentOrigin}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyVal('orig', currentOrigin)}
                    className="rounded bg-[#2E3238] text-white px-2 py-1.5 font-bold shrink-0"
                  >
                    {copied === 'orig' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] opacity-80">
                  Adresse dort eintragen, auf <strong>Enabled</strong> stellen &amp; Chrome neu starten — danach erscheint der echte „Als App installieren“-Dialog sofort.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="font-semibold">
                Oeffne das Browser-Menue (<strong>⋮</strong> oder <strong>⋯</strong>) und tippe auf{' '}
                <strong>„App installieren“</strong> bzw. <strong>„Zum Startbildschirm hinzufuegen“</strong>.
              </p>
              <p className="text-[11px] opacity-80">
                Danach startet die HR Modular Cloud im Vollbild ohne Adressleiste direkt wie eine echte App.
              </p>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2 font-bold"
            >
              <Download className="h-3.5 w-3.5" /> Verstanden
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
