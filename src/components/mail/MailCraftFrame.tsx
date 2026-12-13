'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check, Copy, Cpu, ExternalLink, KeyRound, RefreshCw, Terminal, AlertTriangle, Info,
} from 'lucide-react';

interface MailCraftStatus {
  enabled: boolean;
  installed: boolean;
  wasmFile: string | null;
  wasmSizeBytes: number;
  authorName: string;
}

interface JmapCreds {
  sessionUrl: string;
  apiUrl: string;
  username: string;
  token: string;
  bridgedAccounts?: string[];
}

export function MailCraftFrame({ standalone = false }: { standalone?: boolean }) {
  const [status, setStatus] = useState<MailCraftStatus | null>(null);
  const [jmap, setJmap] = useState<JmapCreds | null>(null);
  const [loading, setLoading] = useState(true);
  const [useWebgl, setUseWebgl] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showJmapBar, setShowJmapBar] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, jRes] = await Promise.all([
        fetch('/api/mailcraft/status', { cache: 'no-store' }),
        fetch('/api/mail/jmap-token', { cache: 'no-store' }),
      ]);
      if (sRes.ok) setStatus(await sRes.json());
      if (jRes.ok) {
        const jData: JmapCreds = await jRes.json();
        const browserOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        if (browserOrigin && (!jData.sessionUrl || jData.sessionUrl.includes('0.0.0.0'))) {
          jData.sessionUrl = `${browserOrigin}/.well-known/jmap`;
          jData.apiUrl = `${browserOrigin}/api/jmap`;
        }
        setJmap(jData);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const copyVal = (key: string, val: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
        Pruefe MailCraft WebAssembly-Bundle...
      </div>
    );
  }

  if (status && !status.enabled) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] p-6 text-center space-y-2">
          <AlertTriangle className="h-9 w-9 text-amber-500 mx-auto" />
          <h3 className="font-bold text-sm">MailCraft-Plugin deaktiviert</h3>
          <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
            Aktiviere „MailCraft“ im Plugin-Hub, um die Rust-WebAssembly-App hier zu starten.
          </p>
        </div>
      </div>
    );
  }

  if (!status?.installed) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-xl w-full rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] p-7 shadow-xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-[#1473e6] text-white flex items-center justify-center shrink-0">
              <Terminal className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold">MailCraft (Rust WebAssembly) installieren</h2>
              <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
                Starte einmalig den aktualisierten Craft-Suite-Installer in deinem Ordner <code>hr-modular-cloud</code>:
              </p>
            </div>
          </div>

          <code className="block bg-[#1F1F1F] text-emerald-300 p-3.5 rounded-xl font-mono text-xs leading-relaxed">
            Windows: install-craft-suite.bat
            <br />
            Linux:   ./install-craft-suite.sh
          </code>

          <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 p-3 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-500" />
            <span>
              <strong>Hinweis:</strong> Der Installer laedt automatisch <code>mailcraft-web-*.zip</code> von{' '}
              <code>UCSLabs/mailcraft</code> nach <code>public/mailcraft/</code>. Parallel kannst du im Tab{' '}
              <strong>„Cloud-Mail (Lokal &amp; Extern)“</strong> bereits sofort lokale und externe IMAP/SMTP-E-Mails nutzen!
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <a
              href="https://github.com/UCSLabs/mailcraft/releases"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1473e6] hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> GitHub Releases (UCSLabs/mailcraft)
            </a>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold px-4 py-2"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Erneut pruefen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* JMAP Verbindungs-Hilfsleiste fuer MailCraft Web */}
      <div className="px-3 py-2 bg-[#DFDFDF] dark:bg-[#252525] border-b border-[#B8B8B8] dark:border-[#424242] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#1473e6]">
            <KeyRound className="h-3.5 w-3.5" />
            MailCraft JMAP-Bridge (HTML, Signaturen, Anhaenge & IMAP-Sync):
          </span>
          {jmap && showJmapBar && (
            <>
              <button
                type="button"
                onClick={() => copyVal('url', jmap.sessionUrl)}
                className="inline-flex items-center gap-1.5 rounded-md bg-white dark:bg-[#323232] border border-[#B0B0B0] dark:border-[#4E4E4E] px-2 py-1 text-[11px] font-mono hover:border-[#1473e6]"
                title="JMAP Session-URL kopieren"
              >
                <span className="truncate max-w-[230px]">{jmap.sessionUrl}</span>
                {copiedField === 'url' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => copyVal('token', jmap.token)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1473e6] hover:bg-[#0d66d0] text-white px-2.5 py-1 text-[11px] font-semibold"
                title="Persoenliches JMAP Bearer-Token fuer MailCraft kopieren"
              >
                {copiedField === 'token' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedField === 'token' ? 'Token kopiert!' : 'JMAP-Token kopieren'}</span>
              </button>
              <span className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3] hidden xl:inline">
                {jmap.bridgedAccounts && jmap.bridgedAccounts.length > 0 ? `Aktiv gebrueckt: ${jmap.bridgedAccounts.join(', ')}` : 'Tipp: Externes Konto (z. B. mail.de) in „Cloud-Mail -> Externe Konten“ anlegen, dann hier ueber JMAP-URL + Token einbinden!'}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowJmapBar((v) => !v)}
            className="text-[11px] px-2 py-1 rounded border border-[#B0B0B0] dark:border-[#4A4A4A]"
          >
            {showJmapBar ? 'Ausblenden' : 'JMAP-Daten'}
          </button>
          <button
            type="button"
            onClick={() => {
              setUseWebgl((v) => !v);
              setReloadKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-[#B0B0B0] dark:border-[#4A4A4A]"
            title="Zwischen WebGPU und WebGL2 wechseln"
          >
            <Cpu className="h-3 w-3 text-[#1473e6]" /> {useWebgl ? 'WebGL2' : 'GPU'}
          </button>
          {!standalone && (
            <a
              href="/mailcraft"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-[#B0B0B0] dark:border-[#4A4A4A]"
              title="In eigenem Vollbild-Tab oeffnen"
            >
              <ExternalLink className="h-3 w-3" /> Vollbild
            </a>
          )}
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="p-1 rounded border border-[#B0B0B0] dark:border-[#4A4A4A]"
            title="MailCraft neu laden"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <iframe
        key={reloadKey}
        src={`/mailcraft/index.html${useWebgl ? '?webgl' : ''}`}
        title="MailCraft (Rust WebAssembly)"
        className="flex-1 w-full h-full border-0 bg-[#1E1E1E]"
        allow="fullscreen; clipboard-read; clipboard-write"
        allowFullScreen
      />
    </div>
  );
}
