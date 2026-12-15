'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wifi,
} from 'lucide-react';
import { generateQrMatrix } from '@/lib/qrcode';

interface LanAddressItem {
  interfaceName: string;
  ip: string;
  url: string;
  isPreferred: boolean;
  isVirtual: boolean;
}

interface NetworkInfoResponse {
  hostname: string;
  port: string;
  platform: string;
  appUrl: string | null;
  lanAddresses: LanAddressItem[];
  primaryLanUrl: string;
  firewallCommandWin: string;
}

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function LanPwaPanel({ onToast }: Props) {
  const [info, setInfo] = useState<NetworkInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/network', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Netzwerk-Daten konnten nicht geladen werden.');
        return;
      }
      const typed = json as NetworkInfoResponse;
      setInfo(typed);
      setSelectedUrl((cur) => cur || typed.appUrl || typed.primaryLanUrl || '');
    } catch {
      onToast('err', 'Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast('ok', 'In die Zwischenablage kopiert.');
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2500);
    } catch {
      onToast('err', 'Kopieren fehlgeschlagen — bitte manuell markieren.');
    }
  };

  const qrMatrix = useMemo(() => {
    if (!selectedUrl) return null;
    try {
      return generateQrMatrix(selectedUrl);
    } catch {
      return null;
    }
  }, [selectedUrl]);

  const isHttpsSelected = selectedUrl.startsWith('https://');

  return (
    <div className="space-y-4">
      {/* Kopf-Hinweis */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center shrink-0">
            <Wifi className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold">
              Lokale WLAN-Freigabe &amp; Handy-App (PWA)
            </h2>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-0.5">
              Scanne den QR-Code mit deiner Smartphone-Kamera (im selben WLAN), um die Cloud sofort am Handy zu testen und als App auf dem Startbildschirm zu installieren.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadNetwork()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-1.5 text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          IPs neu erkennen
        </button>
      </div>

      {/* Hauptbereich: Links QR-Code, Rechts Netzwerk-Adressen & Firewall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* QR-Code Karte */}
        <div className="lg:col-span-5 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm flex flex-col items-center text-center space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#444444] dark:text-[#CCCCCC]">
            <Smartphone className="h-4 w-4 text-[#1473e6]" />
            <span>QR-Code fuer dein Handy</span>
          </div>

          {qrMatrix ? (
            <div className="p-4 rounded-2xl bg-white shadow-md border border-[#D4D4D4]">
              <svg
                width="208"
                height="208"
                viewBox={`0 0 ${qrMatrix.length + 8} ${qrMatrix.length + 8}`}
                shapeRendering="crispEdges"
                aria-label={`QR-Code fuer ${selectedUrl}`}
              >
                <rect width={qrMatrix.length + 8} height={qrMatrix.length + 8} fill="#FFFFFF" />
                {qrMatrix.map((row, r) =>
                  row.map((cell, c) =>
                    cell === 1 ? (
                      <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#111827" />
                    ) : null
                  )
                )}
              </svg>
            </div>
          ) : (
            <div className="h-52 w-52 rounded-2xl bg-black/10 dark:bg-white/5 flex items-center justify-center text-xs opacity-70">
              {loading ? 'Erzeuge QR-Code...' : 'Keine Adresse gewaehlt'}
            </div>
          )}

          <div className="w-full space-y-2">
            <div className="rounded-xl bg-white dark:bg-[#22252A] border border-[#BDBDBD] dark:border-[#4A505A] px-3 py-2 font-mono text-xs font-bold break-all select-all">
              {selectedUrl || '—'}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={!selectedUrl}
                onClick={() => void copyText('url', selectedUrl)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-2 text-xs font-bold shadow-sm"
              >
                {copiedKey === 'url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'url' ? 'Kopiert!' : 'Link kopieren'}
              </button>
              {selectedUrl && (
                <a
                  href={selectedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2 text-xs font-bold"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Oeffnen
                </a>
              )}
            </div>
          </div>

          <div
            className={`w-full rounded-xl p-2.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 border ${
              isHttpsSelected
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-900 dark:text-amber-200'
            }`}
          >
            {isHttpsSelected ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>HTTPS aktiv — direkte 1-Klick App-Installation auf Android &amp; iOS bereit</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Lokales HTTP-WLAN — perfekt zum Testen (App-Hinweis rechts beachten)</span>
              </>
            )}
          </div>
        </div>

        {/* Rechte Spalte: Erkannte LAN-IPs + Windows Firewall + PWA-Anleitung */}
        <div className="lg:col-span-7 space-y-4">
          {/* Erkannte Netzwerk-Adressen */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#444444] dark:text-[#CCCCCC]">
                Erkannte Adressen dieses Servers ({info?.hostname || '...'})
              </div>
              <span className="text-[11px] font-mono opacity-75">Port {info?.port || '3000'}</span>
            </div>

            <div className="space-y-1.5">
              {info?.appUrl && (
                <button
                  type="button"
                  onClick={() => setSelectedUrl(info.appUrl!)}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 border-2 flex items-center justify-between gap-2 text-xs transition ${
                    selectedUrl === info.appUrl
                      ? 'bg-[#1473e6]/15 border-[#1473e6]'
                      : 'bg-white dark:bg-[#262626] border-transparent hover:border-[#1473e6]/50'
                  }`}
                >
                  <div>
                    <div className="font-extrabold font-mono">{info.appUrl}</div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Externe HTTPS-Adresse (APP_URL)
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                    Live / HTTPS
                  </span>
                </button>
              )}

              {(info?.lanAddresses || []).map((addr) => (
                <button
                  key={`${addr.interfaceName}-${addr.ip}`}
                  type="button"
                  onClick={() => setSelectedUrl(addr.url)}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 border-2 flex items-center justify-between gap-2 text-xs transition ${
                    selectedUrl === addr.url
                      ? 'bg-[#1473e6]/15 border-[#1473e6]'
                      : 'bg-white dark:bg-[#262626] border-transparent hover:border-[#1473e6]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold font-mono">{addr.url}</div>
                    <div className="text-[11px] opacity-75 truncate">
                      Adapter: {addr.interfaceName}
                    </div>
                  </div>
                  {addr.isPreferred ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1473e6] text-white shrink-0">
                      Empfohlen (WLAN/LAN)
                    </span>
                  ) : addr.isVirtual ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10 shrink-0">
                      Virtuell
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>

          {/* Schritt 1: Windows Firewall fuer lokale Freigabe */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Terminal className="h-4 w-4 text-[#1473e6]" />
              <span>1. Lokale Windows-Firewall freigeben (einmalig)</span>
            </div>
            <p className="text-[#555555] dark:text-[#BDBDBD] leading-relaxed">
              Falls dein Handy die Seite im WLAN noch nicht erreicht, blockiert die Windows-Firewall Port {info?.port || '3000'}. Fuehre einfach im Cloud-Ordner per Rechtsklick (<strong>Als Administrator ausfuehren</strong>) die Datei <code className="font-mono font-bold">lan-freigabe-einrichten.bat</code> aus — oder kopiere diesen Befehl in eine Administrator-PowerShell:
            </p>
            {info?.firewallCommandWin && (
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-[#1F242B] text-[#E5E7EB] px-3 py-2 font-mono text-[11px] overflow-x-auto whitespace-nowrap">
                  {info.firewallCommandWin}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('fw', info.firewallCommandWin)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#2E3238] hover:bg-[#1E2228] text-white px-3 py-2 font-bold"
                >
                  {copiedKey === 'fw' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Kopieren
                </button>
              </div>
            )}
          </div>

          {/* Schritt 2: Als App auf dem Handy installieren */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Download className="h-4 w-4 text-emerald-500" />
              <span>2. Cloud am Handy „Als App installieren“ (PWA)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3 space-y-1">
                <div className="font-extrabold text-[#1473e6] dark:text-[#60A5FA]">Android (Chrome / Edge)</div>
                <p className="text-[11px] leading-relaxed text-[#4A4A4A] dark:text-[#CCCCCC]">
                  Tippe in der Cloud auf <strong>Mehr → Als App installieren</strong> (oder im Browser-Menue <code className="font-mono">⋮</code> → <em>Zum Startbildschirm hinzufuegen</em>). Im lokalen HTTP-WLAN genuegt fuer den echten Vollbild-App-Dialog einmalig der Flag <code className="font-mono">chrome://flags/#unsafely-treat-insecure-origin-as-secure</code>.
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#262626] border border-[#CCCCCC] dark:border-[#444444] p-3 space-y-1">
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">iPhone / iPad (Safari)</div>
                <p className="text-[11px] leading-relaxed text-[#4A4A4A] dark:text-[#CCCCCC]">
                  Seite in <strong>Safari</strong> oeffnen, unten auf das <strong>Teilen-Symbol</strong> tippen und <strong>„Zum Home-Bildschirm“</strong> waehlen. Die Cloud startet danach im Vollbild mit eigenem App-Icon.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
