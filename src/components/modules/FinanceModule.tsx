'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, Building2, CalendarPlus,
  Camera, CheckCircle2, Clock, Copy, Download, Edit3, Eye, FileSpreadsheet,
  FileText, FolderArchive, Landmark, Lock, Paperclip, PiggyBank, Plus, Printer,
  RefreshCw, Repeat, Search, ShieldCheck, Sparkles, Trash2, Wallet, X,
} from 'lucide-react';
import {
  CloudNode, FinanceAccountKind, FinanceAccountRecord, FinanceCostCenterRecord,
  FinanceEntryRecord, FinanceEntryStatus, FinanceEntryType, FinanceOcrExtractedData,
  FinancePaymentMethod, FinanceRecurrence, FinanceSphere, PublicUser,
  RoleManagerSettings,
} from '@/types';
import { resolveEffectivePermissions } from '@/lib/roles';
import {
  DEFAULT_PONY_NAMES, formatEur, formatIban, PAYMENT_METHOD_LABELS,
  RECURRENCE_FINANCE_LABELS, SKR42_PONY_CATEGORIES, SPHERE_META,
} from '@/lib/finance';
import { IconFinance } from '@/components/icons/HRIcons';
import { AttachableFile, AttachFileModal } from '@/components/chat/AttachFileModal';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';
import { ReceiptScannerModal, ReceiptScanResult } from '@/components/finance/ReceiptScannerModal';
import { formatBytesClient } from '@/lib/format';

interface AccountSummary extends FinanceAccountRecord {
  paidIncome: number;
  paidExpense: number;
  plannedIncome: number;
  plannedExpense: number;
  currentBalance: number;
  projectedBalance: number;
}

interface CostCenterSummary extends FinanceCostCenterRecord {
  paidIncome: number;
  paidExpense: number;
  plannedIncome: number;
  plannedExpense: number;
  netPaid: number;
}

interface ReminderEntry extends FinanceEntryRecord {
  effectiveDueDate: string;
  daysUntil: number;
  isOverdue: boolean;
  isDueSoon: boolean;
}

interface MonthlyPoint {
  monthIndex: number;
  label: string;
  paidIncome: number;
  paidExpense: number;
  plannedIncome: number;
  plannedExpense: number;
}

interface SphereStat {
  sphere: FinanceSphere;
  kost1: number;
  label: string;
  shortLabel: string;
  taxNote: string;
  colorHex: string;
  paidIncome: number;
  paidExpense: number;
  plannedIncome: number;
  plannedExpense: number;
  netPaid: number;
}

interface HorseSummary {
  horseName: string;
  paidExpense: number;
  paidIncome: number;
  plannedExpense: number;
  count: number;
}

interface FinanceKpis {
  totalCurrentBalance: number;
  totalProjectedBalance: number;
  yearPaidIncome: number;
  yearPaidExpense: number;
  yearNetPaid: number;
  yearPlannedIncome: number;
  yearPlannedExpense: number;
  overdueCount: number;
  dueSoonCount: number;
}

type FinanceTab = 'journal' | 'planned' | 'reports' | 'accounts' | 'vault';

interface VaultItem {
  node: CloudNode;
  folderPath: string;
  category: 'receipt' | 'document';
  year: string;
  linkedEntry: {
    _id: string;
    receiptNumber: string;
    title: string;
    amountGross: number;
    date: string;
    type: FinanceEntryType;
    status: FinanceEntryStatus;
  } | null;
}

interface VaultStats {
  totalFiles: number;
  totalBytes: number;
  linkedCount: number;
  unlinkedCount: number;
  receiptCount: number;
  documentCount: number;
}

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function FinanceModule({ user, roleSettings = null }: { user: PublicUser; roleSettings?: RoleManagerSettings | null }) {
  const effPerms = resolveEffectivePermissions(user, roleSettings);
  const allowed = effPerms.capabilities.canManageFinance;
  const isAdmin = effPerms.capabilities.canUseFinanceVault;
  const currentYear = new Date().getFullYear();

  const [tab, setTab] = useState<FinanceTab>('journal');
  const finTabHydratedRef = React.useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const validTabs: FinanceTab[] = ['journal', 'planned', 'reports', 'accounts', 'vault'];
    const urlTab = new URLSearchParams(window.location.search).get('tab') as FinanceTab | null;
    let savedTab: FinanceTab | null = null;
    try {
      savedTab = window.sessionStorage.getItem('hr_cloud_finance_tab_v1') as FinanceTab | null;
    } catch {
      savedTab = null;
    }
    const chosen =
      urlTab && validTabs.includes(urlTab)
        ? urlTab
        : savedTab && validTabs.includes(savedTab)
        ? savedTab
        : null;
    if (chosen && (chosen !== 'vault' || isAdmin)) {
      setTab(chosen);
    }
    finTabHydratedRef.current = true;
  }, [isAdmin]);

  useEffect(() => {
    if (!finTabHydratedRef.current || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem('hr_cloud_finance_tab_v1', tab);
      const url = new URL(window.location.href);
      if (url.searchParams.get('module') === 'finance') {
        url.searchParams.set('tab', tab);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
      }
    } catch {
      // ignorieren
    }
  }, [tab]);
  const [year, setYear] = useState<string>(String(currentYear));
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sphereFilter, setSphereFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [costCenterFilter, setCostCenterFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');

  const [entries, setEntries] = useState<FinanceEntryRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenterSummary[]>([]);
  const [reminders, setReminders] = useState<ReminderEntry[]>([]);
  const [monthly, setMonthly] = useState<MonthlyPoint[]>([]);
  const [sphereStats, setSphereStats] = useState<SphereStat[]>([]);
  const [horseSummary, setHorseSummary] = useState<HorseSummary[]>([]);
  const [kpis, setKpis] = useState<FinanceKpis | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Buchungs- & Planungs-Modal State
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FinanceEntryRecord | null>(null);
  const [fType, setFType] = useState<FinanceEntryType>('expense');
  const [fStatus, setFStatus] = useState<FinanceEntryStatus>('paid');
  const [fSphere, setFSphere] = useState<FinanceSphere>('zweckbetrieb');
  const [fAccountCode, setFAccountCode] = useState('61000');
  const [fCategoryName, setFCategoryName] = useState('Futter, Heu, Stroh & Einstreu');
  const [fCostCenterId, setFCostCenterId] = useState<string>('');
  const [fHorseName, setFHorseName] = useState<string>('');
  const [fAccountId, setFAccountId] = useState<string>('');
  const [fPaymentMethod, setFPaymentMethod] = useState<FinancePaymentMethod>('ueberweisung');
  const [fCounterparty, setFCounterparty] = useState('');
  const [fTitle, setFTitle] = useState('');
  const [fDescription, setFDescription] = useState('');
  const [fAmount, setFAmount] = useState('');
  const [fVatRate, setFVatRate] = useState<number>(7);
  const [fDate, setFDate] = useState(todayYmd());
  const [fDueDate, setFDueDate] = useState('');
  const [fReminderDays, setFReminderDays] = useState<number>(7);
  const [fRecurrence, setFRecurrence] = useState<FinanceRecurrence>('none');
  const [fRecurrenceCount, setFRecurrenceCount] = useState<string>('4');
  const [fAttachment, setFAttachment] = useState<{ nodeId: string; name: string } | null>(null);
  const [fSyncCalendar, setFSyncCalendar] = useState<boolean>(false);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'quick' | 'attach' | null>(null);
  const [previewVaultNode, setPreviewVaultNode] = useState<CloudNode | null>(null);

  // Admin-Tresor State (nur fuer role === 'admin')
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [vaultStats, setVaultStats] = useState<VaultStats | null>(null);
  const [vaultLoading, setVaultLoading] = useState<boolean>(false);
  const [vaultCategoryFilter, setVaultCategoryFilter] = useState<'all' | 'receipt' | 'document'>('all');
  const [vaultSearch, setVaultSearch] = useState<string>('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Bankkonto / Barkasse Formular State
  const [editAccId, setEditAccId] = useState<string | null>(null);
  const [accName, setAccName] = useState('');
  const [accKind, setAccKind] = useState<FinanceAccountKind>('bank');
  const [accBankName, setAccBankName] = useState('');
  const [accIban, setAccIban] = useState('');
  const [accBic, setAccBic] = useState('');
  const [accHolder, setAccHolder] = useState('');
  const [accOpening, setAccOpening] = useState('0');
  const [accColor, setAccColor] = useState('#1473e6');
  const [accDefault, setAccDefault] = useState(false);
  const [accNotes, setAccNotes] = useState('');
  const [savingAcc, setSavingAcc] = useState(false);

  // Neue Veranstaltung / Kostenstelle Formular State
  const [ccName, setCcName] = useState('');
  const [ccSphere, setCcSphere] = useState<FinanceSphere>('zweckbetrieb');
  const [ccBudgetIn, setCcBudgetIn] = useState('0');
  const [ccBudgetOut, setCcBudgetOut] = useState('0');
  const [ccColor, setCcColor] = useState('#16a34a');
  const [savingCc, setSavingCc] = useState(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4500);
  }, []);

  const loadFinance = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        year,
        type: typeFilter,
        status: statusFilter,
        sphere: sphereFilter,
        accountId: accountFilter,
        costCenterId: costCenterFilter,
        _t: String(Date.now()),
      });
      if (search.trim()) params.set('q', search.trim());

      const res = await fetch(`/api/finance?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Finanzdaten konnten nicht geladen werden.');
        return;
      }
      setEntries(json.entries || []);
      setAccounts(json.accounts || []);
      setCostCenters(json.costCenters || []);
      setReminders(json.reminders || []);
      setMonthly(json.monthly || []);
      setSphereStats(json.sphereStats || []);
      setHorseSummary(json.horseSummary || []);
      setKpis(json.kpis || null);
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  }, [
    accountFilter,
    allowed,
    costCenterFilter,
    search,
    sphereFilter,
    statusFilter,
    typeFilter,
    year,
  ]);

  const loadVault = useCallback(async () => {
    if (!isAdmin) return;
    setVaultLoading(true);
    try {
      const params = new URLSearchParams({
        year,
        category: vaultCategoryFilter,
        _t: String(Date.now()),
      });
      if (vaultSearch.trim()) params.set('q', vaultSearch.trim());
      const res = await fetch(`/api/finance/vault?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setVaultItems(json.items || []);
        setVaultStats(json.stats || null);
      }
    } catch {
      // Stiller Fehler bei Hintergrund-Refresh
    } finally {
      setVaultLoading(false);
    }
  }, [isAdmin, vaultCategoryFilter, vaultSearch, year]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  useEffect(() => {
    if (isAdmin) {
      void loadVault();
    }
  }, [isAdmin, loadVault]);

  const urgentReminders = useMemo(
    () => reminders.filter((r) => r.isOverdue || r.isDueSoon),
    [reminders]
  );

  // Strikt gesperrt fuer normale Benutzer (nur Admin, Manager & Verwaltung)
  if (!allowed) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-6 text-center space-y-3 shadow-md">
          <div className="h-12 w-12 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold">Kein Zugriff auf den Vereins-Finanzplaner</h2>
          <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] leading-relaxed">
            Buchhaltung, Kontostaende, Belege und Zahlungsplanungen sind ausschliesslich fuer{' '}
            <strong>Admin</strong>, <strong>Manager</strong> und <strong>Verwaltung</strong> freigeschaltet.
          </p>
        </div>
      </div>
    );
  }

  const openCreateEntry = (presetType: FinanceEntryType = 'expense', presetStatus: FinanceEntryStatus = 'paid') => {
    const defAcc = accounts.find((a) => a.isDefault) || accounts[0];
    const firstCat = SKR42_PONY_CATEGORIES.find((c) => c.type === presetType) || SKR42_PONY_CATEGORIES[0];
    const tStr = todayYmd();

    setEditingEntry(null);
    setFType(presetType);
    setFStatus(presetStatus);
    setFSphere(firstCat.sphere);
    setFAccountCode(firstCat.code);
    setFCategoryName(firstCat.name);
    setFCostCenterId(costCenters[0]?._id || '');
    setFHorseName('');
    setFAccountId(defAcc?._id || '');
    setFPaymentMethod(defAcc?.accountKind === 'cash' ? 'bar' : 'ueberweisung');
    setFCounterparty('');
    setFTitle('');
    setFDescription('');
    setFAmount('');
    setFVatRate(firstCat.defaultVat);
    setFDate(tStr);
    setFDueDate(presetStatus === 'planned' ? tStr : '');
    setFReminderDays(7);
    setFRecurrence('none');
    setFRecurrenceCount('4');
    setFAttachment(null);
    setFSyncCalendar(presetStatus === 'planned');
    setModalError(null);
    setEntryModalOpen(true);
  };

  const openCreateEntryWithVaultFile = (
    node: CloudNode,
    presetDate?: string,
    presetTitle?: string,
    extracted?: FinanceOcrExtractedData | null
  ) => {
    const nextType: FinanceEntryType = extracted?.type || 'expense';
    const nextStatus: FinanceEntryStatus = extracted?.status || 'paid';
    openCreateEntry(nextType, nextStatus);
    setFAttachment({ nodeId: node._id, name: node.name });

    const effectiveDate = extracted?.date || presetDate;
    if (effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      setFDate(effectiveDate);
    }
    if (extracted?.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(extracted.dueDate)) {
      setFDueDate(extracted.dueDate);
    }
    if (extracted?.amountGross !== null && extracted?.amountGross !== undefined) {
      setFAmount(extracted.amountGross.toFixed(2).replace('.', ','));
    }
    if (extracted?.vatRate !== null && extracted?.vatRate !== undefined) {
      setFVatRate(extracted.vatRate);
    }
    if (extracted?.counterparty) {
      setFCounterparty(extracted.counterparty);
    }
    const effectiveTitle = extracted?.title || presetTitle;
    if (effectiveTitle) {
      setFTitle(effectiveTitle.replace(/_/g, ' '));
    }
    if (extracted?.description) {
      setFDescription(extracted.description);
    }
    if (extracted?.sphere) {
      setFSphere(extracted.sphere);
    }
    if (extracted?.accountCode) {
      setFAccountCode(extracted.accountCode);
    }
    if (extracted?.categoryName) {
      setFCategoryName(extracted.categoryName);
    }
    if (extracted?.costCenterId) {
      setFCostCenterId(extracted.costCenterId);
    }
    if (extracted?.accountId) {
      setFAccountId(extracted.accountId);
    }
    if (extracted?.paymentMethod) {
      setFPaymentMethod(extracted.paymentMethod);
    }
    if (extracted?.horseName) {
      setFHorseName(extracted.horseName);
    }
  };

  const handleScanCompleted = (res: ReceiptScanResult) => {
    const mode = scannerMode;
    if (!res.keepScannerOpen) {
      setScannerMode(null);
    }
    void loadVault();

    if (res.bookedDirectly) {
      void loadFinance();
      const splitInfo =
        res.createdCount && res.createdCount > 1
          ? ` (${res.createdCount} MwSt.-Split-Buchungen)`
          : '';
      showToast(
        'ok',
        `Beleg „${res.node.name}“ im Admin-Tresor abgelegt & sofort verbucht${splitInfo}!`
      );
      return;
    }

    if (mode === 'attach') {
      setFAttachment({ nodeId: res.node._id, name: res.node.name });
      // Falls Felder in der offenen Maske noch leer sind, OCR-Werte sanft uebernehmen
      if (res.extracted) {
        if (!fAmount && res.extracted.amountGross) {
          setFAmount(res.extracted.amountGross.toFixed(2).replace('.', ','));
        }
        if (!fCounterparty && res.extracted.counterparty) {
          setFCounterparty(res.extracted.counterparty);
        }
        if (!fTitle && res.extracted.title) {
          setFTitle(res.extracted.title);
        }
        if (!fDescription && res.extracted.description) {
          setFDescription(res.extracted.description);
        }
        if (!fHorseName && res.extracted.horseName) {
          setFHorseName(res.extracted.horseName);
        }
      }
      showToast('ok', `Beleg „${res.node.name}“ gescannt & direkt angehängt.`);
      return;
    }

    if (res.openBookingAfter) {
      openCreateEntryWithVaultFile(res.node, res.date, res.title, res.extracted);
      showToast(
        'ok',
        res.extracted?.amountGross
          ? `Beleg ausgelesen & vorbefüllt (${res.extracted.amountGross.toFixed(2).replace('.', ',')} €) – kurz prüfen & speichern!`
          : `Beleg im Admin-Tresor (${res.folderPath}) abgelegt – jetzt Betrag & Konto prüfen.`
      );
    } else {
      showToast('ok', `„${res.node.name}“ sicher im Admin-Tresor (${res.folderPath}) gespeichert.`);
    }
  };

  const handleDeleteVaultNode = async (item: VaultItem) => {
    if (!window.confirm(`Beleg/Dokument „${item.node.name}“ unwiderruflich aus dem Admin-Tresor loeschen?`)) {
      return;
    }
    const res = await fetch(`/api/files/${encodeURIComponent(item.node._id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      showToast('err', json.error || 'Loeschen fehlgeschlagen.');
      return;
    }
    showToast('ok', `„${item.node.name}“ aus dem Admin-Tresor geloescht.`);
    await Promise.all([loadVault(), loadFinance()]);
  };

  const openEditEntry = (e: FinanceEntryRecord) => {
    setEditingEntry(e);
    setFType(e.type);
    setFStatus(e.status);
    setFSphere(e.sphere);
    setFAccountCode(e.accountCode || '51000');
    setFCategoryName(e.categoryName);
    setFCostCenterId(e.costCenterId || '');
    setFHorseName(e.horseName || '');
    setFAccountId(e.accountId);
    setFPaymentMethod(e.paymentMethod);
    setFCounterparty(e.counterparty || '');
    setFTitle(e.title);
    setFDescription(e.description || '');
    setFAmount(String(e.amountGross));
    setFVatRate(e.vatRate ?? 0);
    setFDate(e.date);
    setFDueDate(e.dueDate || '');
    setFReminderDays(e.reminderDaysBefore ?? 7);
    setFRecurrence(e.recurrence || 'none');
    setFRecurrenceCount('1');
    setFAttachment(
      e.attachmentNodeId && e.attachmentNodeName
        ? { nodeId: e.attachmentNodeId, name: e.attachmentNodeName }
        : null
    );
    setFSyncCalendar(false);
    setModalError(null);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const numericAmt = Number(String(fAmount).replace(',', '.'));
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setModalError('Bitte einen gueltigen Betrag groesser als 0,00 EUR eingeben.');
      return;
    }
    if (!fTitle.trim() || !fAccountId) {
      setModalError('Bitte Titel und Bankkonto/Kasse auswaehlen.');
      return;
    }

    setSavingEntry(true);
    setModalError(null);
    try {
      const payload = {
        type: fType,
        status: fStatus,
        sphere: fSphere,
        accountCode: fAccountCode,
        categoryName: fCategoryName,
        costCenterId: fCostCenterId || null,
        horseName: fHorseName.trim() || null,
        accountId: fAccountId,
        paymentMethod: fPaymentMethod,
        counterparty: fCounterparty,
        title: fTitle,
        description: fDescription,
        amountGross: numericAmt,
        vatRate: Number(fVatRate) || 0,
        date: fDate,
        dueDate: fDueDate || (fStatus === 'planned' ? fDate : null),
        reminderDaysBefore: Number(fReminderDays) || 0,
        recurrence: fRecurrence,
        recurrenceCount: !editingEntry && fRecurrence !== 'none' ? Number(fRecurrenceCount) || 1 : 1,
        attachmentNodeId: fAttachment?.nodeId || null,
        attachmentNodeName: fAttachment?.name || null,
        syncToCalendar: !editingEntry ? fSyncCalendar : false,
      };

      const url = editingEntry
        ? `/api/finance/${encodeURIComponent(editingEntry._id)}`
        : '/api/finance';
      const res = await fetch(url, {
        method: editingEntry ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error || 'Speichern fehlgeschlagen.');
        return;
      }

      setEntryModalOpen(false);
      if (isAdmin) void loadVault();
      showToast(
        'ok',
        editingEntry
          ? `Buchung ${editingEntry.receiptNumber} aktualisiert.`
          : json.count > 1
          ? `${json.count} wiederkehrende Buchungen gespeichert.`
          : `Buchung ${json.entry?.receiptNumber || ''} gespeichert.`
      );
      await loadFinance();
    } catch {
      setModalError('Netzwerkfehler beim Speichern.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleMarkAsPaid = async (entry: FinanceEntryRecord) => {
    const res = await fetch(`/api/finance/${encodeURIComponent(entry._id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAsPaid: true, date: todayYmd() }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('err', json.error || 'Verbuchen fehlgeschlagen.');
      return;
    }
    showToast(
      'ok',
      json.spawnedNext
        ? `„${entry.title}“ als bezahlt verbucht & naechste Faelligkeit (${json.spawnedNext.dueDate}) automatisch geplant.`
        : `„${entry.title}“ (${formatEur(entry.amountGross)}) als bezahlt verbucht.`
    );
    await loadFinance();
  };

  const handleDeleteEntry = async (entry: FinanceEntryRecord) => {
    if (!window.confirm(`Buchung ${entry.receiptNumber} („${entry.title}“) wirklich loeschen?`)) return;
    const res = await fetch(`/api/finance/${encodeURIComponent(entry._id)}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('ok', `Buchung ${entry.receiptNumber} geloescht.`);
      await loadFinance();
    }
  };

  const handleSaveAccount = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!accName.trim()) return;
    setSavingAcc(true);
    try {
      const res = await fetch('/api/finance/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editAccId || undefined,
          name: accName,
          accountKind: accKind,
          bankName: accBankName,
          iban: accIban,
          bic: accBic,
          accountHolder: accHolder,
          openingBalance: Number(String(accOpening).replace(',', '.')) || 0,
          colorHex: accColor,
          isDefault: accDefault,
          notes: accNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('err', json.error || 'Konto konnte nicht gespeichert werden.');
        return;
      }
      setEditAccId(null);
      setAccName('');
      setAccBankName('');
      setAccIban('');
      setAccBic('');
      setAccHolder('');
      setAccOpening('0');
      setAccDefault(false);
      setAccNotes('');
      showToast('ok', `Konto „${json.account?.name || accName}“ gespeichert.`);
      await loadFinance();
    } finally {
      setSavingAcc(false);
    }
  };

  const handleSaveCostCenter = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!ccName.trim()) return;
    setSavingCc(true);
    try {
      const res = await fetch('/api/finance/cost-centers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: ccName,
          sphere: ccSphere,
          budgetIncome: Number(String(ccBudgetIn).replace(',', '.')) || 0,
          budgetExpense: Number(String(ccBudgetOut).replace(',', '.')) || 0,
          colorHex: ccColor,
        }),
      });
      if (res.ok) {
        setCcName('');
        setCcBudgetIn('0');
        setCcBudgetOut('0');
        showToast('ok', 'Veranstaltung / Kostenstelle gespeichert.');
        await loadFinance();
      }
    } finally {
      setSavingCc(false);
    }
  };

  // CSV / DATEV-SKR42 Export (fuer Steuerberater, Kassenpruefer & GridCraft)
  const exportFinanceCsv = () => {
    const header = [
      'Belegnummer', 'Datum', 'Faelligkeit', 'Status', 'Typ', 'SKR42_Konto',
      'KOST1_Sphaere', 'Sphaere_Name', 'Kategorie', 'Veranstaltung_Kostenstelle',
      'Pony', 'Konto_Kasse', 'Zahlungsart', 'Gegenpartei', 'Verwendungszweck',
      'Betrag_Brutto_EUR', 'USt_Prozent', 'Beleg_Datei', 'Notiz',
    ];
    const rows = entries.map((e) => {
      const sp = SPHERE_META[e.sphere] || SPHERE_META.zweckbetrieb;
      const signed = e.type === 'income' ? e.amountGross : -e.amountGross;
      return [
        e.receiptNumber,
        e.date,
        e.dueDate || '',
        e.status === 'paid' ? 'Bezahlt' : 'Geplant',
        e.type === 'income' ? 'Einnahme' : 'Ausgabe',
        e.accountCode || '',
        String(sp.kost1),
        sp.shortLabel,
        e.categoryName,
        e.costCenterName || '',
        e.horseName || '',
        e.accountName,
        PAYMENT_METHOD_LABELS[e.paymentMethod] || e.paymentMethod,
        e.counterparty,
        e.title,
        signed.toFixed(2).replace('.', ','),
        String(e.vatRate ?? 0),
        e.attachmentNodeName || '',
        e.description || '',
      ];
    });
    const csv =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
        .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HR-Vereinsbuchhaltung-SKR42-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Druckbarer Kassenbericht & EÜR-Abschluss fuer Jahreshauptversammlung & Kassenpruefer
  const openPrintableReport = () => {
    const w = window.open('', '_blank', 'width=980,height=780');
    if (!w) return;
    const sphereRowsHtml = sphereStats
      .map(
        (s) => `<tr>
          <td><strong>${s.label}</strong><br><small>${s.taxNote}</small></td>
          <td style="text-align:right;color:#15803d">${formatEur(s.paidIncome)}</td>
          <td style="text-align:right;color:#b91c1c">${formatEur(s.paidExpense)}</td>
          <td style="text-align:right;font-weight:bold">${formatEur(s.netPaid)}</td>
        </tr>`
      )
      .join('');

    const accRowsHtml = accounts
      .map(
        (a) => `<tr>
          <td><strong>${a.name}</strong> (${a.bankName || 'Kasse'})<br><small>IBAN: ${formatIban(a.iban)}</small></td>
          <td style="text-align:right">${formatEur(a.openingBalance)}</td>
          <td style="text-align:right;color:#15803d">+ ${formatEur(a.paidIncome)}</td>
          <td style="text-align:right;color:#b91c1c">- ${formatEur(a.paidExpense)}</td>
          <td style="text-align:right;font-weight:bold">${formatEur(a.currentBalance)}</td>
        </tr>`
      )
      .join('');

    const journalRowsHtml = entries
      .filter((e) => e.status === 'paid')
      .slice(0, 250)
      .map(
        (e) => `<tr>
          <td>${e.receiptNumber}</td>
          <td>${e.date}</td>
          <td>${e.title}<br><small>${e.counterparty || ''} ${e.horseName ? `• Pony: ${e.horseName}` : ''}</small></td>
          <td>${e.accountCode} • ${SPHERE_META[e.sphere]?.shortLabel || ''}</td>
          <td>${e.accountName}</td>
          <td style="text-align:right;font-weight:bold;color:${e.type === 'income' ? '#15803d' : '#b91c1c'}">
            ${e.type === 'income' ? '+' : '-'} ${formatEur(e.amountGross)}
          </td>
        </tr>`
      )
      .join('');

    w.document.write(`<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Kassenbericht & EÜR ${year}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 28px; font-size: 12px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  h2 { margin: 22px 0 8px; font-size: 14px; border-bottom: 2px solid #1473e6; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .kpis { display: flex; gap: 16px; margin: 14px 0; }
  .kpi { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
  @media print { button { display: none; } }
</style></head><body>
<div style="display:flex;justify-content:space-between;align-items:center">
  <div>
    <h1>Vereins-Kassenbericht &amp; Einnahmen-Ueberschuss-Rechnung (EÜR ${year})</h1>
    <div>Erstellt am ${new Date().toLocaleDateString('de-DE')} von ${user.profile.displayName || user.username} • Kontenrahmen SKR 42</div>
  </div>
  <button onclick="window.print()" style="padding:8px 14px;background:#1473e6;color:#fff;border:0;border-radius:6px;font-weight:bold;cursor:pointer">Drucken / Als PDF speichern</button>
</div>
<div class="kpis">
  <div class="kpi"><small>Gesamtbestand (Bank + Kasse)</small><div style="font-size:16px;font-weight:bold">${formatEur(kpis?.totalCurrentBalance ?? 0)}</div></div>
  <div class="kpi"><small>Einnahmen (${year})</small><div style="font-size:16px;font-weight:bold;color:#15803d">${formatEur(kpis?.yearPaidIncome ?? 0)}</div></div>
  <div class="kpi"><small>Ausgaben (${year})</small><div style="font-size:16px;font-weight:bold;color:#b91c1c">${formatEur(kpis?.yearPaidExpense ?? 0)}</div></div>
  <div class="kpi"><small>Jahresergebnis (${year})</small><div style="font-size:16px;font-weight:bold">${formatEur(kpis?.yearNetPaid ?? 0)}</div></div>
</div>
<h2>1. Bankkonten &amp; Barkassen</h2>
<table><thead><tr><th>Konto / Bank / IBAN</th><th style="text-align:right">Startsaldo</th><th style="text-align:right">Einnahmen</th><th style="text-align:right">Ausgaben</th><th style="text-align:right">Aktueller Saldo</th></tr></thead><tbody>${accRowsHtml}</tbody></table>
<h2>2. Einnahmen-Ueberschuss-Rechnung nach SKR 42 Sphaeren (${year})</h2>
<table><thead><tr><th>Steuerliche Sphaere</th><th style="text-align:right">Einnahmen</th><th style="text-align:right">Ausgaben</th><th style="text-align:right">Ueberschuss / Fehlbetrag</th></tr></thead><tbody>${sphereRowsHtml}</tbody></table>
<h2>3. Verbuchte Belege (${year})</h2>
<table><thead><tr><th>Beleg-Nr.</th><th>Datum</th><th>Vorgang / Gegenpartei</th><th>SKR 42</th><th>Konto</th><th style="text-align:right">Betrag</th></tr></thead><tbody>${journalRowsHtml}</tbody></table>
<div style="margin-top:34px;display:flex;justify-content:space-between;font-size:11px">
  <div>____________________________________<br>Datum, Unterschrift Kassenwart / Vorstand</div>
  <div>____________________________________<br>Datum, Unterschrift Kassenpruefer</div>
</div>
</body></html>`);
    w.document.close();
  };

  const maxMonthlyVal = useMemo(() => {
    const vals = monthly.flatMap((m) => [m.paidIncome + m.plannedIncome, m.paidExpense + m.plannedExpense]);
    return Math.max(100, ...vals);
  }, [monthly]);

  const filteredCategoryPresets = useMemo(
    () => SKR42_PONY_CATEGORIES.filter((c) => c.type === fType),
    [fType]
  );

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-3">
      {/* Studio Kopfleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2E3238] text-white flex items-center justify-center shrink-0">
            <IconFinance className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1E1E1E] dark:text-[#F2F2F2] flex items-center gap-2">
              Vereins-Finanzplaner &amp; Buchhaltung
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                Admin • Manager • Verwaltung
              </span>
            </h1>
            <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3]">
              EÜR nach SKR 42 • Bankkonten &amp; Barkasse • Veranstaltungs-Kostenstellen • Geplante Zahlungen &amp; Erinnerungen
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] px-2.5 py-1.5 text-xs font-bold"
            title="Geschaeftsjahr waehlen"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={String(y)}>
                Jahr {y}
              </option>
            ))}
            <option value="all">Alle Jahre</option>
          </select>

          <button
            type="button"
            onClick={exportFinanceCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold"
            title="DATEV / SKR 42 & GridCraft CSV herunterladen"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> CSV / SKR 42
          </button>

          <button
            type="button"
            onClick={openPrintableReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] bg-[#F2F2F2] dark:bg-[#3B3B3B] hover:border-[#1473e6] px-3 py-1.5 text-xs font-semibold"
            title="Kassenbericht & EÜR fuer Kassenpruefer drucken"
          >
            <Printer className="h-3.5 w-3.5 text-[#1473e6]" /> Kassenbericht
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setScannerMode('quick')}
              className="md:hidden inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-bold shadow-sm"
              title="Beleg direkt mit Smartphone-Kamera scannen (Admin-Tresor)"
            >
              <Camera className="h-4 w-4" /> Beleg scannen
            </button>
          )}

          <button
            type="button"
            onClick={() => openCreateEntry('expense', 'paid')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" /> Buchung / Planung
          </button>

          <button
            type="button"
            onClick={() => void loadFinance()}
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
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 text-xs px-4 py-2.5 shrink-0">
          {error}
        </div>
      )}

      {/* LIVE ERINNERUNGS- & FAELLIGKEITS-BANNER */}
      {urgentReminders.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/80 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-start gap-2.5 text-xs">
            <Bell className="h-4 w-4 text-amber-500 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <span className="font-bold text-amber-900 dark:text-amber-200">
                Zahlungs-Erinnerungen ({urgentReminders.length}):{' '}
              </span>
              <span className="text-amber-800 dark:text-amber-300">
                {urgentReminders
                  .slice(0, 3)
                  .map(
                    (r) =>
                      `${r.title} (${formatEur(r.amountGross)} • ${
                        r.isOverdue
                          ? `seit ${Math.abs(r.daysUntil)} Tag(en) ueberfaellig!`
                          : r.daysUntil === 0
                          ? 'heute faellig'
                          : `in ${r.daysUntil} Tag(en)`
                      })`
                  )
                  .join(' • ')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleMarkAsPaid(urgentReminders[0])}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
            >
              „{urgentReminders[0].title.slice(0, 22)}“ verbuchen
            </button>
            <button
              type="button"
              onClick={() => setTab('planned')}
              className="rounded-lg border border-amber-500/60 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-500/15"
            >
              Alle Erinnerungen ({reminders.length})
            </button>
          </div>
        </div>
      )}

      {/* 4 FINANZ-KPIS */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Gesamtbestand (Bank + Kasse)</span>
            <Landmark className="h-4 w-4 text-[#1473e6]" />
          </div>
          <div className="text-xl font-extrabold mt-1">
            {formatEur(kpis?.totalCurrentBalance ?? 0)}
          </div>
          <div className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5">
            Prognose inkl. Planung: <strong>{formatEur(kpis?.totalProjectedBalance ?? 0)}</strong>
          </div>
        </div>

        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Einnahmen ({year === 'all' ? 'Gesamt' : year})</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            + {formatEur(kpis?.yearPaidIncome ?? 0)}
          </div>
          <div className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5">
            Geplant offen: + {formatEur(kpis?.yearPlannedIncome ?? 0)}
          </div>
        </div>

        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Ausgaben ({year === 'all' ? 'Gesamt' : year})</span>
            <ArrowDownRight className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            - {formatEur(kpis?.yearPaidExpense ?? 0)}
          </div>
          <div className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5">
            Geplant offen: - {formatEur(kpis?.yearPlannedExpense ?? 0)}
          </div>
        </div>

        <div className="rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5A5A5A] dark:text-[#A3A3A3]">
            <span>Ergebnis / Ueberschuss</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <div
            className={`text-xl font-extrabold mt-1 ${
              (kpis?.yearNetPaid ?? 0) >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatEur(kpis?.yearNetPaid ?? 0)}
          </div>
          <div className="text-[11px] text-[#666666] dark:text-[#969696] mt-0.5">
            {(kpis?.overdueCount ?? 0) > 0
              ? `${kpis?.overdueCount} ueberfaellige Zahlung(en)!`
              : `${reminders.length} geplante Buchung(en)`}
          </div>
        </div>
      </div>

      {/* UNTER-NAVIGATION (4 TABS) */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="inline-flex flex-wrap rounded-xl bg-[#DCDCDC] dark:bg-[#242424] p-1 border border-[#B4B4B4] dark:border-[#444444] text-xs font-semibold">
          {(
            [
              ['journal', `Buchungsjournal (${entries.length})`, FileText],
              ['planned', `Planung & Erinnerungen (${reminders.length})`, Bell],
              ['reports', 'EÜR & Veranstaltungen (SKR 42)', Sparkles],
              ['accounts', `Bankkonten & Kasse (${accounts.length})`, Landmark],
              ...(isAdmin
                ? ([['vault', `Admin-Tresor (${vaultStats?.totalFiles ?? vaultItems.length})`, Lock]] as Array<
                    [FinanceTab, string, React.ComponentType<{ className?: string }>]
                  >)
                : []),
            ] as Array<[FinanceTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                tab === id
                  ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                  : 'text-[#3A3A3A] dark:text-[#CCCCCC] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openCreateEntry('income', 'paid')}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 text-xs font-bold"
          >
            <ArrowUpRight className="h-3.5 w-3.5" /> + Einnahme
          </button>
          <button
            type="button"
            onClick={() => openCreateEntry('expense', 'paid')}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/40 text-rose-700 dark:text-rose-300 px-2.5 py-1.5 text-xs font-bold"
          >
            <ArrowDownRight className="h-3.5 w-3.5" /> + Ausgabe
          </button>
          <button
            type="button"
            onClick={() => openCreateEntry('expense', 'planned')}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-300 px-2.5 py-1.5 text-xs font-bold"
          >
            <Clock className="h-3.5 w-3.5" /> + Zahlung planen
          </button>
        </div>
      </div>

      {/* ====================================================================
          TAB 1: BUCHUNGSJOURNAL & BELEGE
         ==================================================================== */}
      {tab === 'journal' && (
        <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
          {/* Filterleiste */}
          <div className="p-3 border-b border-[#CCCCCC] dark:border-[#444444] flex flex-wrap items-center gap-2 text-xs shrink-0">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Beleg-Nr., Titel, Mitglied, Lieferant, Pony suchen..."
                className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] pl-8 pr-3 py-1.5 outline-none focus:border-[#1473e6]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
            >
              <option value="all">Alle Typen</option>
              <option value="income">Nur Einnahmen</option>
              <option value="expense">Nur Ausgaben</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
            >
              <option value="all">Alle Status</option>
              <option value="paid">Bezahlt / Verbucht</option>
              <option value="planned">Geplant / Offen</option>
              <option value="overdue">Ueberfaellig</option>
            </select>

            <select
              value={sphereFilter}
              onChange={(e) => setSphereFilter(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
            >
              <option value="all">Alle SKR-42-Sphaeren</option>
              {(Object.keys(SPHERE_META) as FinanceSphere[]).map((s) => (
                <option key={s} value={s}>
                  {SPHERE_META[s].shortLabel} (KOST1={SPHERE_META[s].kost1})
                </option>
              ))}
            </select>

            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
            >
              <option value="all">Alle Konten / Kassen</option>
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={costCenterFilter}
              onChange={(e) => setCostCenterFilter(e.target.value)}
              className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
            >
              <option value="all">Alle Veranstaltungen / Bereiche</option>
              {costCenters.map((cc) => (
                <option key={cc._id} value={cc._id}>
                  {cc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Buchungstabelle */}
          <div className="flex-1 overflow-auto">
            {entries.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <IconFinance className="h-10 w-10 mx-auto text-[#888888] opacity-50" />
                <p className="text-sm font-bold">Noch keine Buchungen fuer diese Auswahl vorhanden.</p>
                <p className="text-xs text-[#666666] dark:text-[#969696]">
                  Erfasse oben ueber „+ Einnahme“, „+ Ausgabe“ oder „+ Zahlung planen“ deine ersten Vereins-Vorgaenge.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#B8B8B8] dark:border-[#444444] text-[10px] font-bold uppercase tracking-wider text-[#555555] dark:text-[#A3A3A3]">
                  <tr>
                    <th className="py-2.5 px-3">Beleg &amp; Datum</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Vorgang / Gegenpartei</th>
                    <th className="py-2.5 px-3">SKR 42 &amp; Veranstaltung</th>
                    <th className="py-2.5 px-3">Konto / Zahlungsart</th>
                    <th className="py-2.5 px-3 text-right">Betrag</th>
                    <th className="py-2.5 px-3 text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#404040]">
                  {entries.map((e) => {
                    const sp = SPHERE_META[e.sphere] || SPHERE_META.zweckbetrieb;
                    const today = todayYmd();
                    const isOverdue = e.status === 'planned' && (e.dueDate || e.date) < today;
                    return (
                      <tr key={e._id} className="hover:bg-[#E2E2E2] dark:hover:bg-[#3A3A3A] transition">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA]">
                            {e.receiptNumber}
                          </div>
                          <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD]">
                            {new Date(`${e.date}T12:00:00`).toLocaleDateString('de-DE')}
                          </div>
                          {e.dueDate && e.status === 'planned' && (
                            <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              Faellig: {new Date(`${e.dueDate}T12:00:00`).toLocaleDateString('de-DE')}
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {e.status === 'paid' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3" /> Bezahlt
                            </span>
                          ) : isOverdue ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40">
                              <AlertTriangle className="h-3 w-3" /> Ueberfaellig
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35">
                              <Clock className="h-3 w-3" /> Geplant
                            </span>
                          )}
                          {e.recurrence !== 'none' && (
                            <div className="text-[10px] text-[#666666] dark:text-[#969696] flex items-center gap-1 mt-0.5">
                              <Repeat className="h-2.5 w-2.5" /> {RECURRENCE_FINANCE_LABELS[e.recurrence]}
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-3 max-w-[260px]">
                          <div className="font-bold text-xs truncate">{e.title}</div>
                          <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD] truncate">
                            {e.counterparty || e.categoryName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {e.horseName && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                                Pony: {e.horseName}
                              </span>
                            )}
                            {e.attachmentNodeId && e.attachmentNodeName && (
                              e.attachmentIsAdminVault && !isAdmin ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35"
                                  title="Geschuetzter Originalbeleg im Admin-Tresor (nur fuer Administratoren einsehbar)"
                                >
                                  <Lock className="h-2.5 w-2.5" /> Beleg im Admin-Tresor
                                </span>
                              ) : (
                                <a
                                  href={`/api/files/${encodeURIComponent(e.attachmentNodeId)}/download`}
                                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded hover:underline ${
                                    e.attachmentIsAdminVault
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35'
                                      : 'bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA]'
                                  }`}
                                  title={
                                    e.attachmentIsAdminVault
                                      ? 'Geschuetzten Beleg aus Admin-Tresor herunterladen'
                                      : 'Verknuepften Beleg herunterladen'
                                  }
                                >
                                  {e.attachmentIsAdminVault ? (
                                    <Lock className="h-2.5 w-2.5" />
                                  ) : (
                                    <Paperclip className="h-2.5 w-2.5" />
                                  )}{' '}
                                  {e.attachmentNodeName}
                                </a>
                              )
                            )}
                          </div>
                        </td>

                        <td className="py-2.5 px-3">
                          <span
                            className="inline-block text-[10px] font-bold px-2 py-0.5 rounded text-white"
                            style={{ backgroundColor: sp.colorHex }}
                          >
                            {e.accountCode} • {sp.shortLabel}
                          </span>
                          <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD] mt-0.5 truncate max-w-[190px]">
                            {e.costCenterName || e.categoryName}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold">{e.accountName}</div>
                          <div className="text-[10px] text-[#666666] dark:text-[#969696]">
                            {PAYMENT_METHOD_LABELS[e.paymentMethod]} • {e.vatRate}% USt
                          </div>
                        </td>

                        <td
                          className={`py-2.5 px-3 text-right whitespace-nowrap font-extrabold text-sm tabular-nums ${
                            e.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {e.type === 'income' ? '+' : '-'} {formatEur(e.amountGross)}
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {e.status === 'planned' && (
                              <button
                                type="button"
                                onClick={() => void handleMarkAsPaid(e)}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 text-[10px] font-bold"
                                title="Jetzt als bezahlt verbuchen"
                              >
                                Verbuchen
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditEntry(e)}
                              className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                              title="Bearbeiten"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEntry(e)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                              title="Loeschen"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: GEPLANTE ZAHLUNGEN, DAUERAUFTRAEGE & ERINNERUNGEN
         ==================================================================== */}
      {tab === 'planned' && (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Bell className="h-4 w-4 text-amber-500" />
                  Anstehende &amp; geplante Zahlungen, Mitgliedsbeitraege &amp; Erinnerungen
                </h2>
                <p className="text-xs text-[#666666] dark:text-[#969696]">
                  Plane kommende Rechnungen (Tierarzt, Hufschmied, Futter, Pacht) oder Mitgliedsbeitraege im Voraus. Mit „Als bezahlt verbuchen“ wird der Betrag sofort ins Kassenbuch uebernommen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateEntry('expense', 'planned')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Neue geplante Zahlung
              </button>
            </div>

            {reminders.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#666666] dark:text-[#969696]">
                Aktuell sind keine offenen oder geplanten Zahlungen hinterlegt.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {reminders.map((r) => (
                  <div
                    key={r._id}
                    className={`rounded-xl border-2 p-3.5 flex flex-col justify-between gap-3 ${
                      r.isOverdue
                        ? 'bg-rose-500/10 border-rose-500/60'
                        : r.isDueSoon
                        ? 'bg-amber-500/10 border-amber-500/60'
                        : 'bg-[#E3E3E3] dark:bg-[#282828] border-[#C0C0C0] dark:border-[#444444]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            r.isOverdue
                              ? 'bg-rose-600 text-white'
                              : r.isDueSoon
                              ? 'bg-amber-500 text-white'
                              : 'bg-[#2E3238] text-white'
                          }`}
                        >
                          {r.isOverdue
                            ? `Ueberfaellig (${Math.abs(r.daysUntil)} Tage)`
                            : r.daysUntil === 0
                            ? 'Heute faellig!'
                            : `Faellig in ${r.daysUntil} Tag(en)`}
                        </span>
                        <span className="font-mono text-[11px] opacity-75">{r.receiptNumber}</span>
                      </div>

                      <div className="font-bold text-sm">{r.title}</div>
                      <div className="text-xs text-[#555555] dark:text-[#BDBDBD]">
                        {r.counterparty || r.categoryName} • Konto: <strong>{r.accountName}</strong>
                      </div>
                      <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                        Faelligkeitsdatum:{' '}
                        <strong>
                          {new Date(`${r.effectiveDueDate}T12:00:00`).toLocaleDateString('de-DE')}
                        </strong>{' '}
                        (Erinnerung {r.reminderDaysBefore} Tage vorher)
                      </div>
                      {r.recurrence !== 'none' && (
                        <div className="text-[11px] text-[#1473e6] dark:text-[#60A5FA] font-semibold flex items-center gap-1">
                          <Repeat className="h-3 w-3" /> Wiederholung: {RECURRENCE_FINANCE_LABELS[r.recurrence]}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                      <span
                        className={`text-base font-extrabold ${
                          r.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {r.type === 'income' ? '+' : '-'} {formatEur(r.amountGross)}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditEntry(r)}
                          className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050]"
                          title="Bearbeiten"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMarkAsPaid(r)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          Als bezahlt verbuchen
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: EÜR NACH SKR 42, MONATSVERLAUF, VERANSTALTUNGEN & PONYS
         ==================================================================== */}
      {tab === 'reports' && (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          {/* 1. Die 4 steuerlichen Sphaeren nach SKR 42 */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC]">
                Einnahmen-Ueberschuss-Rechnung (EÜR) nach den 4 SKR-42-Sphaeren ({year === 'all' ? 'Gesamt' : year})
              </h2>
              <span className="text-[11px] text-[#666666] dark:text-[#969696]">
                Inkl. DATEV KOST1-Kennziffer (1–4) fuer Steuerberater &amp; Kassenpruefer
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {sphereStats.map((sp) => (
                <div
                  key={sp.sphere}
                  style={{ borderColor: sp.colorHex }}
                  className="rounded-xl border-2 bg-[#E4E4E4] dark:bg-[#282828] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-extrabold px-2 py-0.5 rounded text-white"
                      style={{ backgroundColor: sp.colorHex }}
                    >
                      KOST1 = {sp.kost1}
                    </span>
                    <span className="text-[10px] font-semibold opacity-75">{sp.taxNote}</span>
                  </div>
                  <div className="font-bold text-sm">{sp.shortLabel}</div>
                  <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                    {SPHERE_META[sp.sphere].examples}
                  </div>
                  <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Einnahmen:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        + {formatEur(sp.paidIncome)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ausgaben:</span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        - {formatEur(sp.paidExpense)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-black/10 dark:border-white/10 font-extrabold">
                      <span>Ergebnis:</span>
                      <span className={sp.netPaid >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                        {formatEur(sp.netPaid)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Monats-Uebersicht (Einnahmen vs. Ausgaben Jan–Dez) */}
          <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC]">
                Monatlicher Cashflow ({year === 'all' ? currentYear : year}) — Einnahmen vs. Ausgaben
              </h2>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Einnahmen
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Ausgaben
                </span>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end h-40 pt-4 px-2 border-b border-[#CCCCCC] dark:border-[#444444]">
              {monthly.map((m) => {
                const inH = Math.round(((m.paidIncome + m.plannedIncome) / maxMonthlyVal) * 100);
                const outH = Math.round(((m.paidExpense + m.plannedExpense) / maxMonthlyVal) * 100);
                return (
                  <div key={m.monthIndex} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1 h-28">
                      <div
                        title={`${m.label} Einnahmen: ${formatEur(m.paidIncome)}`}
                        style={{ height: `${m.paidIncome + m.plannedIncome > 0 ? Math.max(6, inH) : 0}%` }}
                        className="w-2.5 sm:w-3.5 rounded-t bg-emerald-500 transition-all"
                      />
                      <div
                        title={`${m.label} Ausgaben: ${formatEur(m.paidExpense)}`}
                        style={{ height: `${m.paidExpense + m.plannedExpense > 0 ? Math.max(6, outH) : 0}%` }}
                        className="w-2.5 sm:w-3.5 rounded-t bg-rose-500 transition-all"
                      />
                    </div>
                    <span className="text-[10px] font-bold text-[#555555] dark:text-[#BDBDBD] pb-1">
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Veranstaltungen & Kostenstellen (Soll vs. Ist Budget) + Pony-Auswertung */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-8 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC]">
                Veranstaltungen &amp; Kostenstellen (Ponyfest, Reitstunden, Futter, Tierarzt)
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#CCCCCC] dark:border-[#444444] text-[10px] font-bold uppercase text-[#666666] dark:text-[#969696]">
                      <th className="py-2 pr-3">Veranstaltung / Bereich</th>
                      <th className="py-2 px-2 text-right">Einnahmen (Ist / Plan)</th>
                      <th className="py-2 px-2 text-right">Ausgaben (Ist / Plan)</th>
                      <th className="py-2 pl-2 text-right">Ergebnis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#404040]">
                    {costCenters.map((cc) => (
                      <tr key={cc._id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cc.colorHex }}
                            />
                            <span>{cc.name}</span>
                          </div>
                          <div className="text-[10px] text-[#666666] dark:text-[#969696]">
                            {SPHERE_META[cc.sphere]?.shortLabel}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          <div className="font-bold text-emerald-600 dark:text-emerald-400">
                            {formatEur(cc.paidIncome)}
                          </div>
                          {cc.budgetIncome > 0 && (
                            <div className="text-[10px] opacity-70">Plan: {formatEur(cc.budgetIncome)}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          <div className="font-bold text-rose-600 dark:text-rose-400">
                            {formatEur(cc.paidExpense)}
                          </div>
                          {cc.budgetExpense > 0 && (
                            <div className="text-[10px] opacity-70">Plan: {formatEur(cc.budgetExpense)}</div>
                          )}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-extrabold tabular-nums ${
                            cc.netPaid >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatEur(cc.netPaid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Neue Veranstaltung / Kostenstelle anlegen */}
              <form
                onSubmit={handleSaveCostCenter}
                className="pt-3 border-t border-[#CCCCCC] dark:border-[#444444] grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block font-semibold mb-1">Neue Veranstaltung / Bereich</label>
                  <input
                    value={ccName}
                    onChange={(e) => setCcName(e.target.value)}
                    placeholder="z. B. Herbstturnier / Ferienkurs"
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold mb-1">SKR 42 Sphaere</label>
                  <select
                    value={ccSphere}
                    onChange={(e) => setCcSphere(e.target.value as FinanceSphere)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                  >
                    {(Object.keys(SPHERE_META) as FinanceSphere[]).map((s) => (
                      <option key={s} value={s}>
                        {SPHERE_META[s].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Plan-Einn. (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={ccBudgetIn}
                    onChange={(e) => setCcBudgetIn(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Plan-Ausg. (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={ccBudgetOut}
                    onChange={(e) => setCcBudgetOut(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                  />
                </div>
                <div className="sm:col-span-1 flex items-center gap-1">
                  <input
                    type="color"
                    value={ccColor}
                    onChange={(e) => setCcColor(e.target.value)}
                    className="h-8 w-8 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={savingCc || !ccName.trim()}
                    className="rounded-lg bg-[#1473e6] text-white px-2.5 py-1.5 font-bold disabled:opacity-50"
                  >
                    +
                  </button>
                </div>
              </form>
            </div>

            {/* Kosten & Einnahmen pro Pony */}
            <div className="xl:col-span-4 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#CCCCCC]">
                Auswertung pro Pony / Pferd
              </h2>
              <p className="text-[11px] text-[#666666] dark:text-[#969696]">
                Zeigt Tierarzt-, Hufschmied- und Spezialfutterkosten pro Pony, wenn bei der Buchung ein Pony ausgewaehlt wurde.
              </p>

              {horseSummary.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#666666] dark:text-[#969696]">
                  Noch keine ponybezogenen Buchungen in diesem Zeitraum.
                </div>
              ) : (
                <div className="space-y-2">
                  {horseSummary.map((h) => (
                    <div
                      key={h.horseName}
                      className="rounded-xl bg-[#E3E3E3] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-sm">{h.horseName}</div>
                        <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                          {h.count} Beleg(e)
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-extrabold text-rose-600 dark:text-rose-400">
                          Ausgaben: {formatEur(h.paidExpense)}
                        </div>
                        {h.paidIncome > 0 && (
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Einnahmen: {formatEur(h.paidIncome)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: BANKKONTEN & BARKASSE
         ==================================================================== */}
      {tab === 'accounts' && (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((acc) => (
              <div
                key={acc._id}
                style={{ borderColor: acc.colorHex }}
                className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border-2 p-4 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-10 w-10 rounded-xl text-white flex items-center justify-center shrink-0"
                        style={{ backgroundColor: acc.colorHex }}
                      >
                        {acc.accountKind === 'cash' ? (
                          <Wallet className="h-5 w-5" />
                        ) : acc.accountKind === 'savings' ? (
                          <PiggyBank className="h-5 w-5" />
                        ) : (
                          <Building2 className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-sm flex items-center gap-1.5">
                          <span>{acc.name}</span>
                          {acc.isDefault && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#1473e6] text-white">
                              Standard
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#666666] dark:text-[#969696]">
                          {acc.bankName || (acc.accountKind === 'cash' ? 'Barkasse' : 'Bankkonto')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditAccId(acc._id);
                        setAccName(acc.name);
                        setAccKind(acc.accountKind);
                        setAccBankName(acc.bankName);
                        setAccIban(acc.iban);
                        setAccBic(acc.bic);
                        setAccHolder(acc.accountHolder);
                        setAccOpening(String(acc.openingBalance));
                        setAccColor(acc.colorHex);
                        setAccDefault(acc.isDefault);
                        setAccNotes(acc.notes);
                      }}
                      className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                      title="Bankdaten & Startsaldo bearbeiten"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {acc.iban && (
                    <div className="rounded-lg bg-black/5 dark:bg-black/25 px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] opacity-70">IBAN / BIC</div>
                        <div className="font-mono font-bold">
                          {formatIban(acc.iban)} {acc.bic ? `• ${acc.bic}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(acc.iban);
                          showToast('ok', 'IBAN in Zwischenablage kopiert.');
                        }}
                        className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        title="IBAN kopieren"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {acc.accountHolder && (
                    <div className="text-[11px] text-[#555555] dark:text-[#BDBDBD]">
                      Kontoinhaber: <strong>{acc.accountHolder}</strong>
                    </div>
                  )}
                  {acc.notes && (
                    <div className="text-[11px] text-[#666666] dark:text-[#969696]">{acc.notes}</div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#CCCCCC] dark:border-[#444444] space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Anfangsbestand:</span>
                    <span className="font-semibold">{formatEur(acc.openingBalance)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bezahlte Einnahmen:</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      + {formatEur(acc.paidIncome)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bezahlte Ausgaben:</span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      - {formatEur(acc.paidExpense)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-[#CCCCCC] dark:border-[#444444] text-sm font-extrabold">
                    <span>Aktueller Kontostand:</span>
                    <span>{formatEur(acc.currentBalance)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Bankkonto / Barkasse hinzufuegen oder bearbeiten */}
          <form
            onSubmit={handleSaveAccount}
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-4 shadow-sm space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editAccId ? 'Bankkonto / Kasse bearbeiten' : 'Neues Vereinskonto / Barkasse anlegen'}
              </h3>
              {editAccId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditAccId(null);
                    setAccName('');
                    setAccBankName('');
                    setAccIban('');
                    setAccBic('');
                    setAccHolder('');
                    setAccOpening('0');
                    setAccNotes('');
                  }}
                  className="text-xs text-rose-500 hover:underline"
                >
                  Bearbeitung abbrechen
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Kontobezeichnung *</label>
                <input
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="z. B. Vereinskonto Sparkasse"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Kontoart</label>
                <select
                  value={accKind}
                  onChange={(e) => setAccKind(e.target.value as FinanceAccountKind)}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                >
                  <option value="bank">Bankkonto / Girokonto</option>
                  <option value="cash">Barkasse / Stallkasse</option>
                  <option value="savings">Ruecklagen- / Festgeldkonto</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Bankinstitut / Ort</label>
                <input
                  value={accBankName}
                  onChange={(e) => setAccBankName(e.target.value)}
                  placeholder="z. B. Sparkasse Loerrach-Rheinfelden"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">IBAN</label>
                <input
                  value={accIban}
                  onChange={(e) => setAccIban(e.target.value)}
                  placeholder="DE00 0000 0000 0000 0000 00"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">BIC</label>
                <input
                  value={accBic}
                  onChange={(e) => setAccBic(e.target.value)}
                  placeholder="SOLADES1LOE"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Anfangsbestand / Startsaldo (EUR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={accOpening}
                  onChange={(e) => setAccOpening(e.target.value)}
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <label className="block font-semibold mb-1">Kontoinhaber</label>
                <input
                  value={accHolder}
                  onChange={(e) => setAccHolder(e.target.value)}
                  placeholder="Pony- & Reitverein e.V."
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Notiz</label>
                <input
                  value={accNotes}
                  onChange={(e) => setAccNotes(e.target.value)}
                  placeholder="Verwendungszweck des Kontos..."
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                />
              </div>
              <div className="flex items-center justify-between pt-4">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accDefault}
                    onChange={(e) => setAccDefault(e.target.checked)}
                  />
                  <span>Standardkonto</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accColor}
                    onChange={(e) => setAccColor(e.target.value)}
                    className="h-8 w-8 rounded cursor-pointer border-0 bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={savingAcc}
                    className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-1.5 font-bold"
                  >
                    {savingAcc ? 'Speichert...' : editAccId ? 'Konto aktualisieren' : 'Konto speichern'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          TAB 5: ADMIN-TRESOR (BELEGE & VEREINSDOKUMENTE — NUR ADMIN)
         ==================================================================== */}
      {tab === 'vault' && isAdmin && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {/* Tresor-Kopfzeile & Statistik */}
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
            <div className="flex items-start gap-2.5 text-xs">
              <div className="h-9 w-9 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="font-bold text-sm text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  Admin-Tresor fuer Belege &amp; Vereinsdokumente
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-600 text-white">
                    Nur Admin
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/85 dark:text-amber-200/80 mt-0.5">
                  {vaultStats
                    ? `${vaultStats.totalFiles} Dateien (${formatBytesClient(vaultStats.totalBytes)}) • ${vaultStats.linkedCount} mit Buchung verknuepft • ${vaultStats.unlinkedCount} offene Belege • ${vaultStats.documentCount} Dokumente`
                    : 'Alle gescannten Kassenbons, Rechnungen und Dokumente — strikt vor anderen Benutzern geschuetzt.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setScannerMode('quick')}
                className="md:hidden inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-bold shadow-sm"
              >
                <Camera className="h-4 w-4" /> Beleg / Dokument scannen
              </button>
              <a
                href={`/api/finance/vault/export?year=${encodeURIComponent(year)}&category=${encodeURIComponent(vaultCategoryFilter)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E3238] hover:bg-[#1E2126] dark:bg-[#1473e6] dark:hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-bold shadow-sm"
                title="Alle gefilterten Belege inkl. CSV-Index als ZIP fuer die Kassenpruefung laden"
              >
                <FolderArchive className="h-4 w-4" /> Kassenpruefer-ZIP ({year === 'all' ? 'Alle Jahre' : year})
              </a>
            </div>
          </div>

          {/* Filter & Liste */}
          <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden">
            <div className="p-3 border-b border-[#CCCCCC] dark:border-[#444444] flex flex-wrap items-center gap-2 text-xs shrink-0">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="h-3.5 w-3.5 text-[#666666] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={vaultSearch}
                  onChange={(e) => setVaultSearch(e.target.value)}
                  placeholder="Dateiname, Ordner, Beleg-Nr. suchen..."
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] pl-8 pr-3 py-1.5 outline-none focus:border-[#1473e6]"
                />
              </div>

              <select
                value={vaultCategoryFilter}
                onChange={(e) => setVaultCategoryFilter(e.target.value as 'all' | 'receipt' | 'document')}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5 font-semibold"
              >
                <option value="all">Alle Bereiche</option>
                <option value="receipt">Nur Finanzbelege</option>
                <option value="document">Nur Dokumente</option>
              </select>

              <button
                type="button"
                onClick={() => void loadVault()}
                className="p-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424]"
                title="Tresor aktualisieren"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${vaultLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#424242]">
              {vaultLoading && vaultItems.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#666666]">Lade Admin-Tresor...</div>
              ) : vaultItems.length === 0 ? (
                <div className="p-10 text-center space-y-2 text-xs text-[#666666] dark:text-[#A3A3A3]">
                  <Lock className="h-8 w-8 mx-auto text-amber-500/70" />
                  <p className="font-semibold">Noch keine Belege oder Dokumente fuer diesen Filter im Admin-Tresor.</p>
                  <p className="text-[11px]">
                    Auf dem Smartphone kannst du Belege direkt ueber „Beleg scannen“ erfassen, oder am PC im Dateimanager unter dem Tab „Admin-Tresor“ hochladen.
                  </p>
                </div>
              ) : (
                vaultItems.map((item) => (
                  <div
                    key={item.node._id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#E4E4E4] dark:hover:bg-[#3A3A3A] transition text-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                          item.category === 'receipt'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setPreviewVaultNode(item.node)}
                          className="font-bold text-left text-[#1E1E1E] dark:text-[#F2F2F2] hover:text-[#1473e6] truncate block max-w-[260px] sm:max-w-md"
                        >
                          {item.node.name}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[#5A5A5A] dark:text-[#A3A3A3]">
                          <span className="px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10 font-medium">
                            {item.folderPath}
                          </span>
                          <span>{formatBytesClient(item.node.size)}</span>
                          <span>• {new Date(item.node.createdAt).toLocaleDateString('de-DE')}</span>
                          {item.linkedEntry ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                              <CheckCircle2 className="h-3 w-3" />
                              {item.linkedEntry.receiptNumber} ({formatEur(item.linkedEntry.amountGross)})
                            </span>
                          ) : item.category === 'receipt' ? (
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold">
                              Noch nicht verbucht
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 justify-end">
                      {!item.linkedEntry && item.category === 'receipt' && (
                        <button
                          type="button"
                          onClick={() => {
                            const dateMatch = item.node.name.match(/^(\d{4}-\d{2}-\d{2})_/);
                            const rawTitle = item.node.name
                              .replace(/^\d{4}-\d{2}-\d{2}_/, '')
                              .replace(/\.[^.]+$/, '');
                            openCreateEntryWithVaultFile(item.node, dateMatch?.[1], rawTitle);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          <Plus className="h-3.5 w-3.5" /> Verbuchen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewVaultNode(item.node)}
                        className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                        title="Vorschau oeffnen"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={`/api/files/${encodeURIComponent(item.node._id)}/download`}
                        className="p-1.5 rounded-lg border border-[#B0B0B0] dark:border-[#505050] hover:border-[#1473e6]"
                        title="Herunterladen"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVaultNode(item)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15"
                        title="Aus Admin-Tresor loeschen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL: BUCHUNG / EINNAHME / AUSGABE / ZAHLUNG PLANEN
         ==================================================================== */}
      {entryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <IconFinance className="h-4 w-4 text-[#1473e6]" />
                {editingEntry
                  ? `Buchung bearbeiten (${editingEntry.receiptNumber})`
                  : 'Neue Einnahme / Ausgabe dokumentieren oder planen'}
              </h3>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {modalError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 dark:text-rose-200 p-2.5">
                  {modalError}
                </div>
              )}

              {/* 1. Typ (Einnahme / Ausgabe) + Status (Bezahlt / Geplant mit Erinnerung) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Buchungsart *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFType('income');
                        const firstIn = SKR42_PONY_CATEGORIES.find((c) => c.type === 'income');
                        if (firstIn) {
                          setFSphere(firstIn.sphere);
                          setFAccountCode(firstIn.code);
                          setFCategoryName(firstIn.name);
                          setFVatRate(firstIn.defaultVat);
                        }
                      }}
                      className={`py-2 rounded-lg font-bold border-2 transition flex items-center justify-center gap-1.5 ${
                        fType === 'income'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A]'
                      }`}
                    >
                      <ArrowUpRight className="h-4 w-4" /> Einnahme (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFType('expense');
                        const firstOut = SKR42_PONY_CATEGORIES.find((c) => c.type === 'expense');
                        if (firstOut) {
                          setFSphere(firstOut.sphere);
                          setFAccountCode(firstOut.code);
                          setFCategoryName(firstOut.name);
                          setFVatRate(firstOut.defaultVat);
                        }
                      }}
                      className={`py-2 rounded-lg font-bold border-2 transition flex items-center justify-center gap-1.5 ${
                        fType === 'expense'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A]'
                      }`}
                    >
                      <ArrowDownRight className="h-4 w-4" /> Ausgabe (-)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Zahlungsstatus *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFStatus('paid')}
                      className={`py-2 rounded-lg font-bold border-2 transition flex items-center justify-center gap-1.5 ${
                        fStatus === 'paid'
                          ? 'bg-[#1473e6] text-white border-[#1473e6]'
                          : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A]'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" /> Bezahlt / Verbucht
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFStatus('planned');
                        if (!fDueDate) setFDueDate(fDate);
                      }}
                      className={`py-2 rounded-lg font-bold border-2 transition flex items-center justify-center gap-1.5 ${
                        fStatus === 'planned'
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white dark:bg-[#242424] border-[#B0B0B0] dark:border-[#4A4A4A]'
                      }`}
                    >
                      <Bell className="h-4 w-4" /> Geplant + Erinnerung
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Betrag, USt, Konto/Barkasse & Zahlungsart */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Betrag Brutto (EUR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fAmount}
                    onChange={(e) => setFAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 text-sm font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">USt-Satz</label>
                  <select
                    value={fVatRate}
                    onChange={(e) => setFVatRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    <option value={0}>0 % (Steuerfrei / Ideell)</option>
                    <option value={7}>7 % (Ermaessigt / Zweckbetrieb)</option>
                    <option value={19}>19 % (Regelsteuersatz)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Bankkonto / Kasse *</label>
                  <select
                    value={fAccountId}
                    onChange={(e) => setFAccountId(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Zahlungsart</label>
                  <select
                    value={fPaymentMethod}
                    onChange={(e) => setFPaymentMethod(e.target.value as FinancePaymentMethod)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as FinancePaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3. Verwendungszweck & Gegenpartei */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Verwendungszweck / Titel *</label>
                  <input
                    required
                    value={fTitle}
                    onChange={(e) => setFTitle(e.target.value)}
                    placeholder="z. B. Heulieferung 12 Ballen / Mitgliedsbeitrag Q1..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mitglied / Lieferant / Zahler</label>
                  <input
                    value={fCounterparty}
                    onChange={(e) => setFCounterparty(e.target.value)}
                    placeholder="z. B. Landhandel Mueller, Tierarzt Dr. Weber, Familie..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              {/* 4. SKR 42 Konto-Vorlage, Sphaere, Veranstaltung & Pony */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">SKR 42 Buchungskonto (Ponyverein-Vorlage)</label>
                  <select
                    value={fAccountCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setFAccountCode(code);
                      const hit = SKR42_PONY_CATEGORIES.find((c) => c.code === code);
                      if (hit) {
                        setFSphere(hit.sphere);
                        setFCategoryName(hit.name);
                        setFVatRate(hit.defaultVat);
                      }
                    }}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    {filteredCategoryPresets.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} • {c.name} ({c.defaultVat}% USt)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Steuerliche Sphaere (SKR 42)</label>
                  <select
                    value={fSphere}
                    onChange={(e) => setFSphere(e.target.value as FinanceSphere)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    {(Object.keys(SPHERE_META) as FinanceSphere[]).map((s) => (
                      <option key={s} value={s}>
                        {SPHERE_META[s].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Veranstaltung / Kostenstelle</label>
                  <select
                    value={fCostCenterId}
                    onChange={(e) => setFCostCenterId(e.target.value)}
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                  >
                    <option value="">— Keine spezielle Kostenstelle —</option>
                    {costCenters.map((cc) => (
                      <option key={cc._id} value={cc._id}>
                        {cc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Pony / Pferd zuordnen (optional)</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={fHorseName}
                      onChange={(e) => setFHorseName(e.target.value)}
                      placeholder="z. B. Hummel, Lotti, Gusti..."
                      className="flex-1 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {DEFAULT_PONY_NAMES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFHorseName(fHorseName === p ? '' : p)}
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
                          fHorseName === p
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-white dark:bg-[#242424] border-[#B8B8B8] dark:border-[#4A4A4A]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. Datum, Faelligkeit, Erinnerung & Wiederholung */}
              <div className="rounded-xl bg-[#E3E3E3] dark:bg-[#282828] border border-[#C0C0C0] dark:border-[#444444] p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Buchungsdatum *</label>
                    <input
                      type="date"
                      required
                      value={fDate}
                      onChange={(e) => setFDate(e.target.value)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Faelligkeitsdatum</label>
                    <input
                      type="date"
                      value={fDueDate}
                      onChange={(e) => setFDueDate(e.target.value)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1.5"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Erinnerung vorher</label>
                    <select
                      value={fReminderDays}
                      onChange={(e) => setFReminderDays(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                    >
                      <option value={0}>Am Faelligkeitstag</option>
                      <option value={3}>3 Tage vorher</option>
                      <option value={7}>7 Tage vorher</option>
                      <option value={14}>14 Tage vorher</option>
                      <option value={30}>30 Tage vorher</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Wiederholung</label>
                    <select
                      value={fRecurrence}
                      onChange={(e) => setFRecurrence(e.target.value as FinanceRecurrence)}
                      className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2 py-1.5"
                    >
                      {(Object.keys(RECURRENCE_FINANCE_LABELS) as FinanceRecurrence[]).map((r) => (
                        <option key={r} value={r}>
                          {RECURRENCE_FINANCE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!editingEntry && fRecurrence !== 'none' && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <span className="font-semibold">Anzahl Termine im Voraus anlegen:</span>
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={fRecurrenceCount}
                      onChange={(e) => setFRecurrenceCount(e.target.value)}
                      className="w-20 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-2.5 py-1"
                    />
                    <span className="opacity-75">
                      (Der 1. Termin uebernimmt deinen gewaehlten Status, alle weiteren werden als „Geplant“ angelegt.)
                    </span>
                  </div>
                )}

                {!editingEntry && (
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={fSyncCalendar}
                      onChange={(e) => setFSyncCalendar(e.target.checked)}
                    />
                    <CalendarPlus className="h-3.5 w-3.5 text-[#1473e6]" />
                    <span>Erinnerung zusaetzlich als Termin im Team-Kalender eintragen</span>
                  </label>
                )}
              </div>

              {/* 6. Beleg aus Cloud-Dateien verknuepfen + Notiz */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="block font-semibold mb-1">Beleg / Rechnung aus Cloud-Dateien anhaengen</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setScannerMode('attach')}
                        className="md:hidden inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 font-bold shadow-sm"
                      >
                        <Camera className="h-3.5 w-3.5" /> Beleg scannen (Tresor)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAttachModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] hover:border-[#1473e6] px-3 py-1.5 font-semibold"
                    >
                      <Paperclip className="h-3.5 w-3.5 text-[#1473e6]" /> Aus Cloud waehlen
                    </button>
                    {fAttachment && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] px-2 py-1 font-semibold truncate max-w-[210px]">
                        <span className="truncate">{fAttachment.name}</span>
                        {(!editingEntry?.attachmentIsAdminVault || isAdmin) && (
                          <button type="button" onClick={() => setFAttachment(null)}>
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Bemerkung / Kassenpruefer-Notiz</label>
                  <input
                    value={fDescription}
                    onChange={(e) => setFDescription(e.target.value)}
                    placeholder="z. B. Rechnungs-Nr., Spendenbescheinigung ausgestellt..."
                    className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#242424] px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#CCCCCC] dark:border-[#444444]">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(false)}
                  className="rounded-lg border border-[#A8A8A8] px-4 py-1.5 font-medium"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-bold px-5 py-1.5"
                >
                  {savingEntry ? 'Speichert...' : editingEntry ? 'Aenderungen speichern' : 'Buchung speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {attachModalOpen && (
        <AttachFileModal
          onSelect={(f: AttachableFile) => {
            setFAttachment({ nodeId: f._id, name: f.name });
            setAttachModalOpen(false);
          }}
          onClose={() => setAttachModalOpen(false)}
        />
      )}

      {scannerMode && isAdmin && (
        <ReceiptScannerModal
          defaultCategory="receipt"
          defaultDate={scannerMode === 'attach' ? fDate : todayYmd()}
          defaultTitle={scannerMode === 'attach' ? fTitle || fCounterparty : ''}
          allowDirectBooking={scannerMode === 'quick'}
          accounts={accounts}
          costCenters={costCenters}
          horseNames={Array.from(
            new Set([
              ...horseSummary.map((h) => h.horseName).filter(Boolean),
              ...DEFAULT_PONY_NAMES,
            ])
          )}
          onComplete={handleScanCompleted}
          onClose={() => setScannerMode(null)}
        />
      )}

      {previewVaultNode && isAdmin && (
        <FilePreviewModal
          node={previewVaultNode}
          canDownload={true}
          canEdit={false}
          onClose={() => setPreviewVaultNode(null)}
        />
      )}
    </div>
  );
}
