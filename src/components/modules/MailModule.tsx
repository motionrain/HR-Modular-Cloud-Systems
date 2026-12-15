'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mail, Inbox, Send, FileText, Trash2, Star, Plus, RefreshCw, Search,
  Reply, ReplyAll, Forward, Paperclip, Download, Server, X, CheckCircle2,
  AlertCircle, MailOpen, Globe, PenTool, PanelLeftClose, PanelLeftOpen,
  Columns3, Rows2, Maximize2, Minimize2, ChevronLeft, ChevronRight, Edit3, SlidersHorizontal,
} from 'lucide-react';
import {
  MailFolder, MailMessageRecord, MailSignatureRecord, PublicMailAccount, PublicUser,
} from '@/types';
import { formatBytesClient } from '@/lib/format';
import { MailHtmlViewer } from '@/components/mail/MailHtmlViewer';
import { MailSignatureManagerModal } from '@/components/mail/MailSignatureManagerModal';
import {
  ComposeDirectoryEntry, ComposeInitialData, MailComposeModal,
} from '@/components/mail/MailComposeModal';

type MailLayoutMode = 'split-right' | 'split-bottom' | 'focus-read';

const LAYOUT_PREFS_KEY = 'hr_cloud_mail_layout_prefs_v1';

const PROVIDER_PRESETS: Array<{
  id: string;
  label: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  smtpTls: boolean;
  hint: string;
}> = [
  { id: 'mailde', label: 'mail.de', imapHost: 'imap.mail.de', imapPort: 993, smtpHost: 'smtp.mail.de', smtpPort: 465, smtpTls: true, hint: 'IMAP Port 993 (TLS) & SMTP Port 465 (SSL/TLS) – direktes Empfangen & HTML-Senden inkl. Signaturen!' },
  { id: 'gmx', label: 'GMX', imapHost: 'imap.gmx.net', imapPort: 993, smtpHost: 'mail.gmx.net', smtpPort: 465, smtpTls: true, hint: 'In GMX unter Einstellungen -> POP3/IMAP aktivieren.' },
  { id: 'webde', label: 'WEB.DE', imapHost: 'imap.web.de', imapPort: 993, smtpHost: 'smtp.web.de', smtpPort: 587, smtpTls: false, hint: 'In WEB.DE unter Einstellungen -> POP3/IMAP aktivieren.' },
  { id: 'gmail', label: 'Gmail', imapHost: 'imap.gmail.com', imapPort: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpTls: true, hint: 'Google App-Passwort verwenden (2FA erforderlich).' },
  { id: 'ionos', label: 'IONOS', imapHost: 'imap.ionos.de', imapPort: 993, smtpHost: 'smtp.ionos.de', smtpPort: 465, smtpTls: true, hint: 'Vollstaendige E-Mail-Adresse als Benutzername.' },
  { id: 'strato', label: 'Strato', imapHost: 'imap.strato.de', imapPort: 993, smtpHost: 'smtp.strato.de', smtpPort: 465, smtpTls: true, hint: 'Vollstaendige E-Mail-Adresse als Benutzername.' },
  { id: 'mailbox', label: 'mailbox.org', imapHost: 'imap.mailbox.org', imapPort: 993, smtpHost: 'smtp.mailbox.org', smtpPort: 465, smtpTls: true, hint: 'Unterstuetzt IMAP/SMTP und zusaetzlich JMAP.' },
  { id: 'custom', label: 'Eigener Server', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, smtpTls: true, hint: 'IMAP Port 993 (TLS) und SMTP Port 465 (SSL/TLS) oder 587 (STARTTLS).' },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

function buildQuoteBlock(header: string, msg: MailMessageRecord): string {
  const inner =
    msg.bodyHtml && msg.bodyHtml.trim()
      ? msg.bodyHtml
      : `<div>${escapeHtml(msg.bodyText || '')}</div>`;
  return `<div><br></div><div data-hr-quote="1" style="margin-top:16px;padding-left:12px;border-left:3px solid #1473e6;color:#64748b;font-size:13px"><div style="margin-bottom:8px;font-weight:600">${header}</div>${inner}</div>`;
}

export function MailModule({ user }: { user: PublicUser }) {
  const [folder, setFolder] = useState<MailFolder | 'starred'>('inbox');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Flexibles Layout & frei ziehbare Panel-Groessen (dauerhaft im Browser gespeichert)
  const [layoutMode, setLayoutMode] = useState<MailLayoutMode>('split-right');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(215);
  const [listWidth, setListWidth] = useState<number>(350);
  const [listHeight, setListHeight] = useState<number>(255);
  const [draggingDivider, setDraggingDivider] = useState<'sidebar' | 'list-x' | 'list-y' | null>(null);
  const [mobileMailOptionsOpen, setMobileMailOptionsOpen] = useState<boolean>(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LAYOUT_PREFS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.layoutMode === 'split-right' || p.layoutMode === 'split-bottom' || p.layoutMode === 'focus-read') {
        setLayoutMode(p.layoutMode);
      }
      if (typeof p.sidebarOpen === 'boolean') setSidebarOpen(p.sidebarOpen);
      if (typeof p.sidebarWidth === 'number') setSidebarWidth(Math.max(160, Math.min(340, p.sidebarWidth)));
      if (typeof p.listWidth === 'number') setListWidth(Math.max(240, Math.min(640, p.listWidth)));
      if (typeof p.listHeight === 'number') setListHeight(Math.max(150, Math.min(540, p.listHeight)));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LAYOUT_PREFS_KEY,
        JSON.stringify({ layoutMode, sidebarOpen, sidebarWidth, listWidth, listHeight })
      );
    } catch {
      // ignore
    }
  }, [layoutMode, sidebarOpen, sidebarWidth, listWidth, listHeight]);

  // Pointer-Listener fuer geschmeidiges Ziehen der Trennlinien
  useEffect(() => {
    if (!draggingDivider) return;

    const onMove = (e: PointerEvent) => {
      const ws = workspaceRef.current;
      if (!ws) return;
      const rect = ws.getBoundingClientRect();

      if (draggingDivider === 'sidebar') {
        const nextW = Math.round(e.clientX - rect.left);
        setSidebarWidth(Math.max(160, Math.min(340, nextW)));
      } else if (draggingDivider === 'list-x') {
        const leftOffset = sidebarOpen ? sidebarWidth + 6 : 0;
        const maxListW = Math.max(260, Math.min(680, rect.width - leftOffset - 320));
        const nextW = Math.round(e.clientX - rect.left - leftOffset);
        setListWidth(Math.max(230, Math.min(maxListW, nextW)));
      } else if (draggingDivider === 'list-y') {
        const maxH = Math.max(180, rect.height - 220);
        const nextH = Math.round(e.clientY - rect.top);
        setListHeight(Math.max(140, Math.min(maxH, nextH)));
      }
    };

    const onUp = () => setDraggingDivider(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingDivider, sidebarOpen, sidebarWidth]);

  // Daten-State
  const [messages, setMessages] = useState<MailMessageRecord[]>([]);
  const [accounts, setAccounts] = useState<PublicMailAccount[]>([]);
  const [signatures, setSignatures] = useState<MailSignatureRecord[]>([]);
  const [directory, setDirectory] = useState<ComposeDirectoryEntry[]>([]);
  const [localAddress, setLocalAddress] = useState('');
  const [counts, setCounts] = useState({ inboxUnread: 0, drafts: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Modals: Profi-Compose, Signatur-Manager, Externe Konten
  const [composeInitial, setComposeInitial] = useState<ComposeInitialData | null>(null);
  const [signaturesModalOpen, setSignaturesModalOpen] = useState(false);

  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [presetHint, setPresetHint] = useState(PROVIDER_PRESETS[0].hint);
  const [accLabel, setAccLabel] = useState('mail.de');
  const [accEmail, setAccEmail] = useState('');
  const [accDisplayName, setAccDisplayName] = useState(user.profile.displayName || user.username);
  const [accImapHost, setAccImapHost] = useState(PROVIDER_PRESETS[0].imapHost);
  const [accImapPort, setAccImapPort] = useState(String(PROVIDER_PRESETS[0].imapPort));
  const [accSmtpHost, setAccSmtpHost] = useState(PROVIDER_PRESETS[0].smtpHost);
  const [accSmtpPort, setAccSmtpPort] = useState(String(PROVIDER_PRESETS[0].smtpPort));
  const [accSmtpTls, setAccSmtpTls] = useState(PROVIDER_PRESETS[0].smtpTls);
  const [accUsername, setAccUsername] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [accTesting, setAccTesting] = useState(false);
  const [accSaving, setAccSaving] = useState(false);
  const [accTestMsg, setAccTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 5000);
  }, []);

  const loadSignatures = useCallback(async () => {
    try {
      const sRes = await fetch('/api/mail/signatures', { cache: 'no-store' });
      if (sRes.ok) {
        const sJson = await sRes.json();
        setSignatures(sJson.signatures || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ folder, accountId: accountFilter });
      if (search.trim()) params.set('q', search.trim());
      const [mRes, aRes, sRes] = await Promise.all([
        fetch(`/api/mail/messages?${params.toString()}`, { cache: 'no-store' }),
        fetch('/api/mail/accounts', { cache: 'no-store' }),
        fetch('/api/mail/signatures', { cache: 'no-store' }),
      ]);
      if (mRes.ok) {
        const mJson = await mRes.json();
        setMessages(mJson.messages || []);
        setCounts(mJson.counts || { inboxUnread: 0, drafts: 0 });
        setDirectory(mJson.directory || []);
        setLocalAddress(mJson.localAddress || `${user.username}@hr-cloud.local`);
      }
      if (aRes.ok) {
        const aJson = await aRes.json();
        setAccounts(aJson.accounts || []);
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        setSignatures(sJson.signatures || []);
      }
    } finally {
      setLoading(false);
    }
  }, [accountFilter, folder, search, user.username]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedIndex = messages.findIndex((m) => m._id === selectedId);
  const selectedMsg = selectedIndex >= 0 ? messages[selectedIndex] : null;

  const openMessage = async (msg: MailMessageRecord) => {
    setSelectedId(msg._id);
    if (!msg.read) {
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? { ...m, read: true } : m)));
      setCounts((c) => ({ ...c, inboxUnread: Math.max(0, c.inboxUnread - 1) }));
      await fetch(`/api/mail/messages/${encodeURIComponent(msg._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      });
    }
  };

  const toggleStar = async (msg: MailMessageRecord) => {
    const next = !msg.starred;
    setMessages((prev) => prev.map((m) => (m._id === msg._id ? { ...m, starred: next } : m)));
    await fetch(`/api/mail/messages/${encodeURIComponent(msg._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ starred: next }),
    });
  };

  const toggleUnread = async (msg: MailMessageRecord) => {
    const next = !msg.read;
    setMessages((prev) => prev.map((m) => (m._id === msg._id ? { ...m, read: next } : m)));
    await fetch(`/api/mail/messages/${encodeURIComponent(msg._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ read: next }),
    });
    void loadData();
  };

  const deleteMessage = async (msg: MailMessageRecord) => {
    const permanent = msg.folder === 'trash';
    if (permanent && !window.confirm('Nachricht endgueltig loeschen?')) return;
    const res = await fetch(
      `/api/mail/messages/${encodeURIComponent(msg._id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      if (selectedId === msg._id) setSelectedId(null);
      showToast('ok', permanent ? 'Nachricht endgueltig geloescht.' : 'In Papierkorb verschoben.');
      await loadData();
    }
  };

  const startCompose = (opts?: Partial<ComposeInitialData>) => {
    const defAcc =
      opts?.accountId ||
      (accountFilter !== 'all' ? accountFilter : accounts.find((a) => a.isDefault)?._id || accounts[0]?._id || 'local');

    setComposeInitial({
      draftId: opts?.draftId || null,
      accountId: defAcc,
      to: opts?.to || '',
      cc: opts?.cc || '',
      bcc: opts?.bcc || '',
      subject: opts?.subject || '',
      bodyHtml: opts?.bodyHtml || '',
      attachments: opts?.attachments || [],
      skipAutoSignature: opts?.skipAutoSignature || false,
    });
  };

  const openDraftInCompose = (msg: MailMessageRecord) => {
    startCompose({
      draftId: msg._id,
      accountId: msg.accountId || 'local',
      to: (msg.toAddresses || []).join(', '),
      cc: (msg.ccAddresses || []).join(', '),
      bcc: (msg.bccAddresses || []).join(', '),
      subject: msg.subject === '(Entwurf ohne Betreff)' ? '' : msg.subject,
      bodyHtml: msg.bodyHtml || `<div>${escapeHtml(msg.bodyText || '')}</div>`,
      attachments: (msg.attachments || []).map((a, idx) => ({
        key: `${a.blobId || a.nodeId || idx}`,
        nodeId: a.nodeId || undefined,
        blobId: a.blobId || undefined,
        name: a.name,
        size: a.size,
        mimeType: a.mimeType,
      })),
      skipAutoSignature: true,
    });
  };

  const handleSyncAccount = async (accId: string) => {
    setSyncingId(accId);
    try {
      const res = await fetch(`/api/mail/accounts/${encodeURIComponent(accId)}/sync`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'IMAP-Synchronisation fehlgeschlagen.');
        return;
      }
      showToast('ok', `IMAP-Sync abgeschlossen: ${json.imported} neue E-Mail(s) abgerufen.`);
      await loadData();
    } catch {
      showToast('err', 'IMAP-Sync fehlgeschlagen.');
    } finally {
      setSyncingId(null);
    }
  };

  const applyPreset = (presetId: string) => {
    const p = PROVIDER_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setAccLabel(p.label);
    setAccImapHost(p.imapHost);
    setAccImapPort(String(p.imapPort));
    setAccSmtpHost(p.smtpHost);
    setAccSmtpPort(String(p.smtpPort));
    setAccSmtpTls(p.smtpTls);
    setPresetHint(p.hint);
    setAccTestMsg(null);
  };

  const submitAccount = async (testOnly: boolean) => {
    if (testOnly) setAccTesting(true);
    else setAccSaving(true);
    setAccTestMsg(null);
    try {
      const res = await fetch('/api/mail/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: accLabel.trim() || accEmail,
          email: accEmail.trim(),
          displayName: accDisplayName.trim(),
          imapHost: accImapHost.trim(),
          imapPort: Number(accImapPort) || 993,
          imapTls: true,
          smtpHost: accSmtpHost.trim(),
          smtpPort: Number(accSmtpPort) || 465,
          smtpTls: accSmtpTls,
          username: (accUsername || accEmail).trim(),
          password: accPassword,
          isDefault: accounts.length === 0,
          testOnly,
        }),
      });
      const json = await res.json();
      if (testOnly) {
        const ok = Boolean(json.imapOk && json.smtpOk);
        setAccTestMsg({
          ok,
          text: `${json.imapMessage || 'IMAP ?'} • ${json.smtpMessage || 'SMTP ?'}`,
        });
        return;
      }
      if (!res.ok) {
        setAccTestMsg({ ok: false, text: json.error || 'Konto konnte nicht gespeichert werden.' });
        return;
      }
      setAccEmail('');
      setAccUsername('');
      setAccPassword('');
      setAccTestMsg({ ok: true, text: 'Konto sicher verschluesselt gespeichert!' });
      await loadData();
      if (json.account?._id) void handleSyncAccount(json.account._id);
    } catch {
      setAccTestMsg({ ok: false, text: 'Serverfehler bei Kontoprüfung.' });
    } finally {
      setAccTesting(false);
      setAccSaving(false);
    }
  };

  const deleteAccount = async (accId: string) => {
    if (!window.confirm('Externes E-Mail-Konto trennen?')) return;
    await fetch(`/api/mail/accounts?id=${encodeURIComponent(accId)}`, { method: 'DELETE' });
    await loadData();
  };

  const visibleRegularAttachments = (selectedMsg?.attachments || []).filter((a) => !a.cid);

  // Wiederverwendbarer Nachrichtenlisten-Block (fuer 3-Spalten & Horizontal-Modus)
  const renderMessageList = () => (
    <div className="flex flex-col min-h-0 h-full bg-[#EAEAEA] dark:bg-[#2F2F2F]">
      <div className="p-2.5 border-b border-[#CCCCCC] dark:border-[#424242] shrink-0">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="E-Mails durchsuchen..."
            className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#1473e6]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#404040]">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#666666] dark:text-[#969696]">Lade Nachrichten...</div>
        ) : messages.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <Mail className="h-8 w-8 text-[#999999] mx-auto opacity-60" />
            <p className="text-xs font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
              Keine Nachrichten in diesem Ordner.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const selected = m._id === selectedId;
            const regularAtts = (m.attachments || []).filter((a) => !a.cid).length;
            return (
              <div
                key={m._id}
                onClick={() => void openMessage(m)}
                onDoubleClick={() => {
                  if (m.folder === 'drafts') openDraftInCompose(m);
                  else setLayoutMode('focus-read');
                }}
                className={`px-3.5 py-2.5 cursor-pointer transition flex items-start gap-2.5 ${
                  selected
                    ? 'bg-[#DDE9F7] dark:bg-[#203854]'
                    : 'hover:bg-[#E0E0E0] dark:hover:bg-[#3A3A3A]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleStar(m);
                  }}
                  className="mt-0.5 shrink-0"
                  title="Markieren"
                >
                  <Star className={`h-3.5 w-3.5 ${m.starred ? 'text-amber-400 fill-amber-400' : 'text-[#888888]'}`} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs truncate ${
                        !m.read
                          ? 'font-extrabold text-[#1E1E1E] dark:text-white'
                          : 'font-medium text-[#444444] dark:text-[#CCCCCC]'
                      }`}
                    >
                      {folder === 'sent' || folder === 'drafts'
                        ? `An: ${m.toAddresses.join(', ') || '(kein Empfaenger)'}`
                        : m.fromName || m.fromAddress}
                    </span>
                    <span className="text-[10px] text-[#666666] dark:text-[#969696] shrink-0">
                      {new Date(m.sentAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                    </span>
                  </div>
                  <div className={`text-xs truncate mt-0.5 flex items-center gap-1 ${!m.read ? 'font-bold' : ''}`}>
                    {!m.read && <span className="h-2 w-2 rounded-full bg-[#1473e6] shrink-0" />}
                    <span className="truncate">{m.subject || '(Kein Betreff)'}</span>
                    {regularAtts > 0 && <Paperclip className="h-3 w-3 shrink-0 opacity-70" />}
                  </div>
                  <div className="text-[11px] text-[#666666] dark:text-[#9A9A9A] truncate mt-0.5">
                    {(m.bodyText || '').replace(/\s+/g, ' ').slice(0, 100)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  // Wiederverwendbarer Lesebereich (mit HTML-Viewer, Fokus-Button, Antworten/Allen antworten/Weiterleiten)
  const renderReadingPane = () => (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F4F4F4] dark:bg-[#272727]">
      {!selectedMsg ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#666666] dark:text-[#969696] space-y-2.5">
          <MailOpen className="h-12 w-12 opacity-35" />
          <p className="text-sm font-semibold">Waehle eine E-Mail zum Lesen aus</p>
          <p className="max-w-md opacity-80">
            Tipp: Ziehe die Trennlinien zwischen den Bereichen einfach auf deine Wunschgroesse oder nutze oben „Rechts / Unten / Fokus“.
          </p>
          {layoutMode === 'focus-read' && (
            <button
              type="button"
              onClick={() => setLayoutMode('split-right')}
              className="mt-2 rounded-lg bg-[#1473e6] text-white px-3.5 py-1.5 text-xs font-semibold"
            >
              Zurueck zur 3-Spalten-Ansicht
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="p-4 border-b border-[#CCCCCC] dark:border-[#424242] space-y-2.5 bg-[#EDEDED] dark:bg-[#303030] shrink-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="lg:hidden inline-flex items-center gap-1 rounded-xl bg-[#1473e6] text-white px-3 py-1.5 text-xs font-extrabold shrink-0 min-h-[38px]"
                >
                  <ChevronLeft className="h-4 w-4" /> Zurueck
                </button>
                {layoutMode === 'focus-read' && (
                  <button
                    type="button"
                    onClick={() => setLayoutMode('split-right')}
                    className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#E2E2E2] dark:bg-[#3A3A3A] px-2.5 py-1 text-xs font-semibold shrink-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Liste
                  </button>
                )}
                <h2 className="text-base sm:text-lg font-bold leading-snug break-words">
                  {selectedMsg.subject || '(Kein Betreff)'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1 shrink-0">
                {selectedMsg.folder === 'drafts' && (
                  <button
                    type="button"
                    onClick={() => openDraftInCompose(selectedMsg)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1 text-xs font-semibold"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Entwurf bearbeiten
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    startCompose({
                      to: selectedMsg.fromAddress,
                      subject: selectedMsg.subject.startsWith('Re:')
                        ? selectedMsg.subject
                        : `Re: ${selectedMsg.subject}`,
                      bodyHtml: buildQuoteBlock(
                        `Am ${new Date(selectedMsg.sentAt).toLocaleString('de-DE')} schrieb ${selectedMsg.fromName} &lt;${selectedMsg.fromAddress}&gt;:`,
                        selectedMsg
                      ),
                      accountId: selectedMsg.accountId,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#E6E6E6] dark:bg-[#3A3A3A] hover:border-[#1473e6] px-2.5 py-1 text-xs font-semibold"
                >
                  <Reply className="h-3.5 w-3.5" /> Antworten
                </button>

                {(selectedMsg.toAddresses.length > 1 || selectedMsg.ccAddresses.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const ccAll = Array.from(
                        new Set([...selectedMsg.toAddresses, ...selectedMsg.ccAddresses])
                      ).filter((a) => a.toLowerCase() !== selectedMsg.fromAddress.toLowerCase());
                      startCompose({
                        to: selectedMsg.fromAddress,
                        cc: ccAll.join(', '),
                        subject: selectedMsg.subject.startsWith('Re:')
                          ? selectedMsg.subject
                          : `Re: ${selectedMsg.subject}`,
                        bodyHtml: buildQuoteBlock(
                          `Am ${new Date(selectedMsg.sentAt).toLocaleString('de-DE')} schrieb ${selectedMsg.fromName}:`,
                          selectedMsg
                        ),
                        accountId: selectedMsg.accountId,
                      });
                    }}
                    className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                    title="Allen antworten"
                  >
                    <ReplyAll className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    startCompose({
                      subject: selectedMsg.subject.startsWith('Fwd:')
                        ? selectedMsg.subject
                        : `Fwd: ${selectedMsg.subject}`,
                      bodyHtml: buildQuoteBlock(
                        `Weitergeleitete Nachricht — Von: ${selectedMsg.fromName} &lt;${selectedMsg.fromAddress}&gt; (${new Date(selectedMsg.sentAt).toLocaleString('de-DE')}):`,
                        selectedMsg
                      ),
                      accountId: selectedMsg.accountId,
                    })
                  }
                  className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                  title="Weiterleiten"
                >
                  <Forward className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => void toggleUnread(selectedMsg)}
                  className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                  title="Als ungelesen markieren"
                >
                  <Mail className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setLayoutMode(layoutMode === 'focus-read' ? 'split-right' : 'focus-read')
                  }
                  className={`p-1.5 rounded-lg border transition ${
                    layoutMode === 'focus-read'
                      ? 'bg-[#1473e6] text-white border-[#1473e6]'
                      : 'border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]'
                  }`}
                  title={
                    layoutMode === 'focus-read'
                      ? 'Geteilte Ansicht wiederherstellen'
                      : 'Lesebereich auf volle Breite vergroessern'
                  }
                >
                  {layoutMode === 'focus-read' ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>

                {layoutMode === 'focus-read' && messages.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={selectedIndex <= 0}
                      onClick={() => {
                        if (selectedIndex > 0) void openMessage(messages[selectedIndex - 1]);
                      }}
                      className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] disabled:opacity-35"
                      title="Vorherige E-Mail"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={selectedIndex >= messages.length - 1}
                      onClick={() => {
                        if (selectedIndex < messages.length - 1) void openMessage(messages[selectedIndex + 1]);
                      }}
                      className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] disabled:opacity-35"
                      title="Naechste E-Mail"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => void deleteMessage(selectedMsg)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                  title="Loeschen"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="text-xs text-[#555555] dark:text-[#BDBDBD] space-y-0.5">
              <div>
                <strong>Von:</strong> {selectedMsg.fromName} &lt;{selectedMsg.fromAddress}&gt;
              </div>
              <div>
                <strong>An:</strong> {selectedMsg.toAddresses.join(', ') || '—'}
                {selectedMsg.ccAddresses.length > 0 && ` • CC: ${selectedMsg.ccAddresses.join(', ')}`}
                {selectedMsg.bccAddresses && selectedMsg.bccAddresses.length > 0 && ` • BCC: ${selectedMsg.bccAddresses.join(', ')}`}
              </div>
              <div className="text-[11px] text-[#777777] dark:text-[#999999]">
                {new Date(selectedMsg.sentAt).toLocaleString('de-DE', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                })}
                {' • '}
                {selectedMsg.accountId === 'local' ? 'Internes Cloud-Postfach' : 'Externes IMAP/SMTP-Konto'}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <MailHtmlViewer message={selectedMsg} />

            {visibleRegularAttachments.length > 0 && (
              <div className="pt-4 border-t border-[#CCCCCC] dark:border-[#424242] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-[#1473e6]" />
                  Anhaenge ({visibleRegularAttachments.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {visibleRegularAttachments.map((att, idx) => (
                    <a
                      key={`${att.blobId || att.nodeId || idx}`}
                      href={
                        att.blobId
                          ? `/api/jmap/download/${encodeURIComponent(att.blobId)}?name=${encodeURIComponent(att.name)}&type=${encodeURIComponent(att.mimeType)}`
                          : `/api/files/${encodeURIComponent(att.nodeId)}/download`
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-[#B8B8B8] dark:border-[#4A4A4A] bg-[#E6E6E6] dark:bg-[#343434] hover:border-[#1473e6] px-3 py-2 text-xs font-medium"
                    >
                      <FileText className="h-4 w-4 text-[#1473e6]" />
                      <span>{att.name}</span>
                      <span className="text-[10px] opacity-70">({formatBytesClient(att.size)})</span>
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className={`w-full flex-1 min-h-0 flex flex-col gap-2.5 lg:gap-3 ${draggingDivider ? 'select-none' : ''}`}>
      {/* HANDY SCHLANKE 1-ZEILEN-MAILLEISTE (< lg) */}
      <div className="lg:hidden space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <select
            value={folder}
            onChange={(e) => {
              setSelectedId(null);
              setFolder(e.target.value as MailFolder | 'starred');
            }}
            className="flex-1 min-w-0 rounded-xl border border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B] px-3 py-2 text-sm font-bold min-h-[44px]"
          >
            <option value="inbox">Posteingang ({counts.inboxUnread})</option>
            <option value="starred">Markiert</option>
            <option value="sent">Gesendet</option>
            <option value="drafts">Entwuerfe ({counts.drafts})</option>
            <option value="trash">Papierkorb</option>
          </select>

          <button
            type="button"
            onClick={() => startCompose()}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1473e6] text-white px-3.5 py-2 text-sm font-extrabold min-h-[44px] shadow-sm shrink-0"
          >
            <Plus className="h-4 w-4" /> Neu
          </button>

          <button
            type="button"
            onClick={() => setMobileMailOptionsOpen((v) => !v)}
            className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 min-h-[44px] min-w-[44px] shrink-0 ${
              mobileMailOptionsOpen
                ? 'bg-[#1473e6] text-white border-[#1473e6]'
                : 'border-[#B0B0B0] dark:border-[#4E5460] bg-[#EDEDED] dark:bg-[#2F333B]'
            }`}
            aria-label="Postfaecher und Mail-Optionen"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>

        {mobileMailOptionsOpen && (
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2B2F36] border border-[#B8B8B8] dark:border-[#464D58] p-3 space-y-2.5 text-xs shadow-md">
            <select
              value={accountFilter}
              onChange={(e) => {
                setSelectedId(null);
                setAccountFilter(e.target.value);
              }}
              className="w-full rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#22262C] px-3 py-2 text-xs font-bold"
            >
              <option value="all">Alle Postfaecher</option>
              <option value="local">Lokal ({localAddress})</option>
              {accounts.map((acc) => (
                <option key={acc._id} value={acc._id}>
                  {acc.label} ({acc.email})
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMailOptionsOpen(false);
                  setSignaturesModalOpen(true);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 font-bold min-h-[40px]"
              >
                <PenTool className="h-3.5 w-3.5 text-[#1473e6]" /> Signaturen ({signatures.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMailOptionsOpen(false);
                  setAccountsModalOpen(true);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 font-bold min-h-[40px]"
              >
                <Server className="h-3.5 w-3.5 text-[#1473e6]" /> Konten ({accounts.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMailOptionsOpen(false);
                  void loadData();
                }}
                className="inline-flex items-center justify-center rounded-xl border border-[#B0B0B0] dark:border-[#505662] bg-white dark:bg-[#22262C] px-3 py-2 font-bold min-h-[40px]"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP Kopfleiste (>= lg unveraendert) */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-2 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl px-3.5 py-2.5 shadow-sm shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#2E3238] text-white dark:bg-[#1473e6] text-xs font-bold shadow-sm">
            <Mail className="h-3.5 w-3.5" />
            <span>Cloud-Mail Pro (Lokal &amp; IMAP/SMTP)</span>
          </div>

          {(
            <div className="flex items-center gap-1.5">
              {/* Sidebar Ein-/Ausklappen */}
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6]"
                title={sidebarOpen ? 'Ordnerleiste ausblenden (mehr Platz)' : 'Ordnerleiste einblenden'}
              >
                {sidebarOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
              </button>

              {/* Layout-Umschalter: Rechts / Unten / Lesefokus */}
              <div className="inline-flex rounded-lg bg-[#D6D6D6] dark:bg-[#242424] p-0.5 border border-[#B4B4B4] dark:border-[#444444] text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setLayoutMode('split-right')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded transition ${
                    layoutMode === 'split-right' ? 'bg-[#1473e6] text-white' : 'text-[#444444] dark:text-[#CCCCCC]'
                  }`}
                  title="3-Spalten-Ansicht (Lesebereich rechts, frei verstellbar)"
                >
                  <Columns3 className="h-3 w-3" /> Rechts
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('split-bottom')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded transition ${
                    layoutMode === 'split-bottom' ? 'bg-[#1473e6] text-white' : 'text-[#444444] dark:text-[#CCCCCC]'
                  }`}
                  title="Horizontale Ansicht (Liste oben, Lesebereich breit darunter)"
                >
                  <Rows2 className="h-3 w-3" /> Unten
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('focus-read')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded transition ${
                    layoutMode === 'focus-read' ? 'bg-[#1473e6] text-white' : 'text-[#444444] dark:text-[#CCCCCC]'
                  }`}
                  title="Lesefokus (E-Mail auf maximaler Breite lesen)"
                >
                  <Maximize2 className="h-3 w-3" /> Fokus
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSignaturesModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
            >
              <PenTool className="h-3.5 w-3.5 text-[#1473e6]" /> Signaturen ({signatures.length})
            </button>
            <button
              type="button"
              onClick={() => setAccountsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
            >
              <Server className="h-3.5 w-3.5 text-[#1473e6]" /> Externe Konten ({accounts.length})
            </button>
            <button
              type="button"
              onClick={() => startCompose()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" /> Neue E-Mail
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B]"
              title="Aktualisieren"
            >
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
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* HANDY VOLLBREITEN-MAILANSICHT (< lg: Liste ODER Lesebereich — 100 % Breite!) */}
      <div className="lg:hidden flex-1 min-h-0 flex flex-col rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
        {selectedMsg ? renderReadingPane() : renderMessageList()}
      </div>

      {/* DESKTOP FLEXIBLES CLOUD-MAIL PRO WORKSPACE (>= lg mit frei ziehbaren Trennlinien) */}
      {(
        <div
          ref={workspaceRef}
          className="hidden lg:flex flex-1 min-h-0 flex-row rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden"
        >
          {/* Spalte 1: Ordner & Postfaecher (frei breitziehbar & einklappbar) */}
          {sidebarOpen && (
            <>
              <aside
                style={{ width: `${sidebarWidth}px` }}
                className="w-full lg:w-auto shrink-0 border-b lg:border-b-0 border-[#BDBDBD] dark:border-[#464646] bg-[#E2E2E2] dark:bg-[#282828] p-2.5 flex flex-col gap-4 overflow-y-auto"
              >
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                    Ordner
                  </div>
                  <FolderBtn active={folder === 'inbox'} onClick={() => setFolder('inbox')} icon={Inbox} label="Posteingang" badge={counts.inboxUnread} />
                  <FolderBtn active={folder === 'starred'} onClick={() => setFolder('starred')} icon={Star} label="Markiert" />
                  <FolderBtn active={folder === 'sent'} onClick={() => setFolder('sent')} icon={Send} label="Gesendet" />
                  <FolderBtn active={folder === 'drafts'} onClick={() => setFolder('drafts')} icon={FileText} label="Entwuerfe" badge={counts.drafts} />
                  <FolderBtn active={folder === 'trash'} onClick={() => setFolder('trash')} icon={Trash2} label="Papierkorb" />
                </div>

                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                    Postfaecher
                  </div>
                  <button
                    onClick={() => setAccountFilter('all')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      accountFilter === 'all'
                        ? 'bg-[#1473e6] text-white'
                        : 'hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
                    }`}
                  >
                    Alle Postfaecher
                  </button>
                  <button
                    onClick={() => setAccountFilter('local')}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium truncate transition ${
                      accountFilter === 'local'
                        ? 'bg-[#1473e6] text-white'
                        : 'hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
                    }`}
                    title={localAddress}
                  >
                    🏠 Lokal ({user.username})
                  </button>
                  {accounts.map((acc) => (
                    <div key={acc._id} className="flex items-center gap-1">
                      <button
                        onClick={() => setAccountFilter(acc._id)}
                        className={`flex-1 min-w-0 text-left px-2.5 py-1.5 rounded-lg text-xs font-medium truncate transition ${
                          accountFilter === acc._id
                            ? 'bg-[#1473e6] text-white'
                            : 'hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
                        }`}
                        title={acc.email}
                      >
                        🌐 {acc.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSyncAccount(acc._id)}
                        className="p-1.5 rounded hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A] shrink-0"
                        title="Externe E-Mails jetzt per IMAP abrufen"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${syncingId === acc._id ? 'animate-spin text-[#1473e6]' : ''}`}
                        />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-auto pt-2 border-t border-[#CCCCCC] dark:border-[#3D3D3D] px-1 text-[10px] text-[#666666] dark:text-[#8E8E8E] truncate">
                  {localAddress}
                </div>
              </aside>

              {/* Ziehbarer Splitter 1 (Sidebar <-> Hauptbereich) */}
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingDivider('sidebar');
                }}
                onDoubleClick={() => setSidebarWidth(215)}
                title="Ziehen zum Verbreitern/Schmalermachen der Ordnerleiste (Doppelklick = Standard)"
                className={`hidden lg:flex w-1.5 cursor-col-resize items-center justify-center shrink-0 transition-colors ${
                  draggingDivider === 'sidebar'
                    ? 'bg-[#1473e6]'
                    : 'bg-[#C4C4C4] dark:bg-[#3F3F3F] hover:bg-[#1473e6]/70'
                }`}
              />
            </>
          )}

          {/* Hauptbereich je nach gewaehltem Layout-Modus */}
          {layoutMode === 'split-right' && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row">
              <div
                style={{ width: `${listWidth}px` }}
                className="w-full lg:w-auto shrink-0 min-h-[200px] lg:min-h-0 border-b lg:border-b-0 border-[#BDBDBD] dark:border-[#464646]"
              >
                {renderMessageList()}
              </div>

              {/* Ziehbarer Splitter 2 (Liste <-> Lesebereich) */}
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingDivider('list-x');
                }}
                onDoubleClick={() => setListWidth(350)}
                title="Ziehen zum Vergroessern/Verkleinern des Lesebereichs (Doppelklick = Standard)"
                className={`hidden lg:flex w-1.5 cursor-col-resize items-center justify-center shrink-0 transition-colors ${
                  draggingDivider === 'list-x'
                    ? 'bg-[#1473e6]'
                    : 'bg-[#C4C4C4] dark:bg-[#3F3F3F] hover:bg-[#1473e6]/70'
                }`}
              />

              {renderReadingPane()}
            </div>
          )}

          {layoutMode === 'split-bottom' && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col">
              <div style={{ height: `${listHeight}px` }} className="shrink-0 min-h-[140px]">
                {renderMessageList()}
              </div>

              {/* Horizontaler Splitter (Liste oben <-> Lesebereich unten) */}
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingDivider('list-y');
                }}
                onDoubleClick={() => setListHeight(255)}
                title="Ziehen zum Vergroessern/Verkleinern des unteren Lesebereichs (Doppelklick = Standard)"
                className={`h-1.5 cursor-row-resize flex items-center justify-center shrink-0 transition-colors ${
                  draggingDivider === 'list-y'
                    ? 'bg-[#1473e6]'
                    : 'bg-[#C4C4C4] dark:bg-[#3F3F3F] hover:bg-[#1473e6]/70'
                }`}
              />

              {renderReadingPane()}
            </div>
          )}

          {layoutMode === 'focus-read' && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col">
              {selectedMsg ? renderReadingPane() : renderMessageList()}
            </div>
          )}
        </div>
      )}

      {/* PROFI E-MAIL VERFASSEN MODAL */}
      {composeInitial && (
        <MailComposeModal
          initial={composeInitial}
          localAddress={localAddress}
          accounts={accounts}
          directory={directory}
          signatures={signatures}
          onOpenSignatures={() => setSignaturesModalOpen(true)}
          onSent={(info) => {
            setComposeInitial(null);
            showToast('ok', info);
            void loadData();
          }}
          onDraftSaved={() => {
            showToast('ok', 'Entwurf gespeichert.');
            void loadData();
          }}
          onClose={() => setComposeInitial(null)}
        />
      )}

      {/* SIGNATUR-MANAGER MODAL */}
      {signaturesModalOpen && (
        <MailSignatureManagerModal
          user={user}
          accounts={accounts}
          signatures={signatures}
          onReload={loadSignatures}
          onClose={() => setSignaturesModalOpen(false)}
        />
      )}

      {/* EXTERNE IMAP/SMTP KONTEN MODAL */}
      {accountsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#1473e6]" /> Externe E-Mail-Konten (IMAP / SMTP)
              </h3>
              <button onClick={() => setAccountsModalOpen(false)} className="p-1 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {accounts.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold uppercase tracking-wider text-[10px] text-[#555555] dark:text-[#A3A3A3]">
                    Verbundene Konten
                  </div>
                  {accounts.map((acc) => (
                    <div
                      key={acc._id}
                      className="rounded-xl bg-[#E2E2E2] dark:bg-[#2A2A2A] border border-[#C0C0C0] dark:border-[#444444] p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-sm">
                          {acc.label} ({acc.email})
                        </div>
                        <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                          IMAP: {acc.imapHost}:{acc.imapPort} • SMTP: {acc.smtpHost}:{acc.smtpPort}
                          {acc.lastSyncAt && ` • Sync: ${new Date(acc.lastSyncAt).toLocaleString('de-DE')}`}
                        </div>
                        {acc.lastError && <div className="text-[11px] text-rose-500 mt-0.5">{acc.lastError}</div>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleSyncAccount(acc._id)}
                          className="rounded-lg bg-[#1473e6] text-white px-2.5 py-1 font-semibold"
                        >
                          Abrufen
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteAccount(acc._id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 border-t border-[#CCCCCC] dark:border-[#444444] pt-4">
                <div className="font-bold text-sm">Neues externes Postfach verbinden</div>
                <div className="flex flex-wrap gap-1.5">
                  {PROVIDER_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`px-2.5 py-1 rounded-lg border font-semibold transition ${
                        accLabel === p.label
                          ? 'bg-[#1473e6] text-white border-[#1473e6]'
                          : 'bg-[#E2E2E2] dark:bg-[#282828] border-[#B8B8B8] dark:border-[#464646]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">{presetHint}</p>

                {accTestMsg && (
                  <div
                    className={`rounded-lg px-3 py-2 border ${
                      accTestMsg.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {accTestMsg.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Bezeichnung</label>
                    <input
                      value={accLabel}
                      onChange={(e) => setAccLabel(e.target.value)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Anzeigename (Absender)</label>
                    <input
                      value={accDisplayName}
                      onChange={(e) => setAccDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">E-Mail-Adresse *</label>
                    <input
                      type="email"
                      value={accEmail}
                      onChange={(e) => {
                        setAccEmail(e.target.value);
                        if (!accUsername) setAccUsername(e.target.value);
                      }}
                      placeholder="name@mail.de"
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Passwort / App-Passwort *</label>
                    <input
                      type="password"
                      value={accPassword}
                      onChange={(e) => setAccPassword(e.target.value)}
                      placeholder="AES-256-GCM verschluesselt"
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">IMAP-Server &amp; Port</label>
                    <div className="flex gap-1.5">
                      <input
                        value={accImapHost}
                        onChange={(e) => setAccImapHost(e.target.value)}
                        placeholder="imap.mail.de"
                        className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                      />
                      <input
                        value={accImapPort}
                        onChange={(e) => setAccImapPort(e.target.value)}
                        className="w-16 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2 py-1.5"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">SMTP-Server &amp; Port</label>
                    <div className="flex gap-1.5">
                      <input
                        value={accSmtpHost}
                        onChange={(e) => setAccSmtpHost(e.target.value)}
                        placeholder="smtp.mail.de"
                        className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2.5 py-1.5"
                      />
                      <input
                        value={accSmtpPort}
                        onChange={(e) => setAccSmtpPort(e.target.value)}
                        className="w-16 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-2 py-1.5"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="inline-flex items-center gap-2 text-[11px]">
                    <input
                      type="checkbox"
                      checked={accSmtpTls}
                      onChange={(e) => setAccSmtpTls(e.target.checked)}
                    />
                    SMTP implizites SSL/TLS (Port 465; abwaehlen fuer STARTTLS Port 587)
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={accTesting || !accEmail || !accPassword}
                      onClick={() => void submitAccount(true)}
                      className="rounded-lg border border-[#A8A8A8] px-3 py-1.5 font-semibold disabled:opacity-50"
                    >
                      {accTesting ? 'Pruefe...' : 'Verbindung testen'}
                    </button>
                    <button
                      type="button"
                      disabled={accSaving || !accEmail || !accPassword}
                      onClick={() => void submitAccount(false)}
                      className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-1.5 font-semibold disabled:opacity-50"
                    >
                      {accSaving ? 'Speichert...' : 'Konto speichern & synchronisieren'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FolderBtn({
  active,
  onClick,
  icon: Icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
        active
          ? 'bg-[#1473e6] text-white'
          : 'text-[#333333] dark:text-[#DCDCDC] hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A]'
      }`}
    >
      <span className="flex items-center gap-2 truncate">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span
          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
            active ? 'bg-white/25 text-white' : 'bg-[#1473e6] text-white'
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
