import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { isAdminVaultNode } from '@/lib/admin-vault';
import { recordActivity } from '@/lib/activity';
import {
  buildDefaultFinanceAccounts,
  buildDefaultFinanceCostCenters,
  daysBetweenYmd,
  getNextRecurrenceDate,
  SPHERE_META,
} from '@/lib/finance';
import {
  FinanceAccountRecord,
  FinanceCostCenterRecord,
  FinanceEntryRecord,
  FinanceSphere,
} from '@/types';

export const dynamic = 'force-dynamic';

const createFinanceEntrySchema = z.object({
  type: z.enum(['income', 'expense']),
  status: z.enum(['paid', 'planned']).default('paid'),
  sphere: z.enum(['ideell', 'vermoegen', 'zweckbetrieb', 'wirtschaftlich']).default('zweckbetrieb'),
  accountCode: z.string().max(20).optional().default('51000'),
  categoryName: z.string().min(1, 'Kategorie erforderlich').max(120),
  costCenterId: z.string().nullable().optional().default(null),
  horseName: z.string().max(80).nullable().optional().default(null),
  accountId: z.string().min(1, 'Bankkonto oder Barkasse waehlen'),
  paymentMethod: z
    .enum(['ueberweisung', 'lastschrift', 'bar', 'karte', 'paypal'])
    .default('ueberweisung'),
  counterparty: z.string().max(160).optional().default(''),
  title: z.string().min(1, 'Verwendungszweck / Titel erforderlich').max(180),
  description: z.string().max(2000).optional().default(''),
  amountGross: z.number().positive('Betrag muss groesser als 0,00 EUR sein').max(100_000_000),
  vatRate: z.number().min(0).max(30).default(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT erforderlich'),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
  reminderDaysBefore: z.number().int().min(0).max(90).default(7),
  recurrence: z.enum(['none', 'monthly', 'quarterly', 'semiannual', 'yearly']).default('none'),
  recurrenceCount: z.number().int().min(1).max(36).optional().default(1),
  attachmentNodeId: z.string().nullable().optional().default(null),
  attachmentNodeName: z.string().nullable().optional().default(null),
  syncToCalendar: z.boolean().optional().default(false),
});

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function ensureDefaults(): Promise<{
  accounts: FinanceAccountRecord[];
  costCenters: FinanceCostCenterRecord[];
}> {
  const { financeAccounts, financeCostCenters } = await getCollections();
  const [accCount, ccCount] = await Promise.all([
    financeAccounts.countDocuments(),
    financeCostCenters.countDocuments(),
  ]);

  if (accCount === 0) {
    await financeAccounts.insertMany(buildDefaultFinanceAccounts());
  }
  if (ccCount === 0) {
    await financeCostCenters.insertMany(buildDefaultFinanceCostCenters());
  }

  const [accounts, costCenters] = await Promise.all([
    financeAccounts.find({}).sort({ isDefault: -1, createdAt: 1 }).toArray(),
    financeCostCenters.find({}).sort({ order: 1, createdAt: 1 }).toArray(),
  ]);

  return { accounts, costCenters };
}

async function generateNextReceiptNumber(yearStr: string): Promise<string> {
  const { financeEntries } = await getCollections();
  const prefix = `BELEG-${yearStr}-`;
  const count = await financeEntries.countDocuments({
    receiptNumber: { $regex: `^${prefix}` },
  });
  let seq = count + 1;
  while (true) {
    const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    const exists = await financeEntries.findOne({ receiptNumber: candidate });
    if (!exists) return candidate;
    seq += 1;
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json(
        { error: 'Zugriff verweigert: Der Vereins-Finanzplaner ist nur fuer Admin, Manager und Verwaltung freigeschaltet.' },
        { status: 403 }
      );
    }

    const { accounts, costCenters } = await ensureDefaults();
    const { financeEntries } = await getCollections();

    const { searchParams } = new URL(req.url);
    const year = searchParams.get('year') || String(new Date().getFullYear());
    const typeFilter = searchParams.get('type') || 'all';
    const statusFilter = searchParams.get('status') || 'all';
    const sphereFilter = searchParams.get('sphere') || 'all';
    const accountFilter = searchParams.get('accountId') || 'all';
    const costCenterFilter = searchParams.get('costCenterId') || 'all';
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const allEntries = await financeEntries
      .find({})
      .sort({ date: -1, createdAt: -1 })
      .limit(5000)
      .toArray();

    const today = todayYmd();

    // 1. Live-Kontostaende pro Bankkonto / Barkasse (alle bezahlten Buchungen)
    const accountSummaries = accounts.map((acc) => {
      let paidIncome = 0;
      let paidExpense = 0;
      let plannedIncome = 0;
      let plannedExpense = 0;

      for (const e of allEntries) {
        if (e.accountId !== acc._id) continue;
        if (e.status === 'paid') {
          if (e.type === 'income') paidIncome += e.amountGross;
          else paidExpense += e.amountGross;
        } else {
          if (e.type === 'income') plannedIncome += e.amountGross;
          else plannedExpense += e.amountGross;
        }
      }

      const currentBalance = Math.round((acc.openingBalance + paidIncome - paidExpense) * 100) / 100;
      const projectedBalance =
        Math.round((currentBalance + plannedIncome - plannedExpense) * 100) / 100;

      return {
        ...acc,
        paidIncome: Math.round(paidIncome * 100) / 100,
        paidExpense: Math.round(paidExpense * 100) / 100,
        plannedIncome: Math.round(plannedIncome * 100) / 100,
        plannedExpense: Math.round(plannedExpense * 100) / 100,
        currentBalance,
        projectedBalance,
      };
    });

    const totalCurrentBalance =
      Math.round(accountSummaries.reduce((s, a) => s + a.currentBalance, 0) * 100) / 100;
    const totalProjectedBalance =
      Math.round(accountSummaries.reduce((s, a) => s + a.projectedBalance, 0) * 100) / 100;

    // 2. Erinnerungen & Faelligkeiten (alle geplanten Posten ueber alle Jahre)
    const reminders = allEntries
      .filter((e) => e.status === 'planned')
      .map((e) => {
        const refDate = e.dueDate || e.date;
        const daysUntil = daysBetweenYmd(today, refDate);
        const isOverdue = daysUntil < 0;
        const isDueSoon = daysUntil >= 0 && daysUntil <= (e.reminderDaysBefore ?? 7);
        return {
          ...e,
          effectiveDueDate: refDate,
          daysUntil,
          isOverdue,
          isDueSoon,
        };
      })
      .sort((a, b) => a.effectiveDueDate.localeCompare(b.effectiveDueDate));

    const overdueCount = reminders.filter((r) => r.isOverdue).length;
    const dueSoonCount = reminders.filter((r) => r.isDueSoon).length;

    // 3. Jahres-Auswertung (EÜR, 4 SKR 42 Sphaeren, Monate, Kostenstellen & Ponys)
    const yearEntries =
      year === 'all' ? allEntries : allEntries.filter((e) => (e.date || '').startsWith(`${year}-`));

    let yearPaidIncome = 0;
    let yearPaidExpense = 0;
    let yearPlannedIncome = 0;
    let yearPlannedExpense = 0;

    const monthly = Array.from({ length: 12 }, (_, idx) => ({
      monthIndex: idx,
      label: ['Jan', 'Feb', 'Mrz', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'][idx],
      paidIncome: 0,
      paidExpense: 0,
      plannedIncome: 0,
      plannedExpense: 0,
    }));

    const sphereStats: Record<
      FinanceSphere,
      {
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
    > = {
      ideell: {
        sphere: 'ideell',
        kost1: 1,
        label: SPHERE_META.ideell.label,
        shortLabel: SPHERE_META.ideell.shortLabel,
        taxNote: SPHERE_META.ideell.taxNote,
        colorHex: SPHERE_META.ideell.colorHex,
        paidIncome: 0,
        paidExpense: 0,
        plannedIncome: 0,
        plannedExpense: 0,
        netPaid: 0,
      },
      vermoegen: {
        sphere: 'vermoegen',
        kost1: 2,
        label: SPHERE_META.vermoegen.label,
        shortLabel: SPHERE_META.vermoegen.shortLabel,
        taxNote: SPHERE_META.vermoegen.taxNote,
        colorHex: SPHERE_META.vermoegen.colorHex,
        paidIncome: 0,
        paidExpense: 0,
        plannedIncome: 0,
        plannedExpense: 0,
        netPaid: 0,
      },
      zweckbetrieb: {
        sphere: 'zweckbetrieb',
        kost1: 3,
        label: SPHERE_META.zweckbetrieb.label,
        shortLabel: SPHERE_META.zweckbetrieb.shortLabel,
        taxNote: SPHERE_META.zweckbetrieb.taxNote,
        colorHex: SPHERE_META.zweckbetrieb.colorHex,
        paidIncome: 0,
        paidExpense: 0,
        plannedIncome: 0,
        plannedExpense: 0,
        netPaid: 0,
      },
      wirtschaftlich: {
        sphere: 'wirtschaftlich',
        kost1: 4,
        label: SPHERE_META.wirtschaftlich.label,
        shortLabel: SPHERE_META.wirtschaftlich.shortLabel,
        taxNote: SPHERE_META.wirtschaftlich.taxNote,
        colorHex: SPHERE_META.wirtschaftlich.colorHex,
        paidIncome: 0,
        paidExpense: 0,
        plannedIncome: 0,
        plannedExpense: 0,
        netPaid: 0,
      },
    };

    const ccMap = new Map(
      costCenters.map((cc) => [
        cc._id,
        {
          ...cc,
          paidIncome: 0,
          paidExpense: 0,
          plannedIncome: 0,
          plannedExpense: 0,
          netPaid: 0,
        },
      ])
    );

    const horseTotals = new Map<
      string,
      { horseName: string; paidExpense: number; paidIncome: number; plannedExpense: number; count: number }
    >();

    for (const e of yearEntries) {
      const mIdx = Math.max(0, Math.min(11, (Number((e.date || '2026-01-01').slice(5, 7)) || 1) - 1));
      const sp = sphereStats[e.sphere] || sphereStats.zweckbetrieb;

      if (e.status === 'paid') {
        if (e.type === 'income') {
          yearPaidIncome += e.amountGross;
          monthly[mIdx].paidIncome += e.amountGross;
          sp.paidIncome += e.amountGross;
        } else {
          yearPaidExpense += e.amountGross;
          monthly[mIdx].paidExpense += e.amountGross;
          sp.paidExpense += e.amountGross;
        }
      } else {
        if (e.type === 'income') {
          yearPlannedIncome += e.amountGross;
          monthly[mIdx].plannedIncome += e.amountGross;
          sp.plannedIncome += e.amountGross;
        } else {
          yearPlannedExpense += e.amountGross;
          monthly[mIdx].plannedExpense += e.amountGross;
          sp.plannedExpense += e.amountGross;
        }
      }

      if (e.costCenterId && ccMap.has(e.costCenterId)) {
        const ccRec = ccMap.get(e.costCenterId)!;
        if (e.status === 'paid') {
          if (e.type === 'income') ccRec.paidIncome += e.amountGross;
          else ccRec.paidExpense += e.amountGross;
        } else {
          if (e.type === 'income') ccRec.plannedIncome += e.amountGross;
          else ccRec.plannedExpense += e.amountGross;
        }
      }

      if (e.horseName && e.horseName.trim()) {
        const hKey = e.horseName.trim();
        const cur = horseTotals.get(hKey) || {
          horseName: hKey,
          paidExpense: 0,
          paidIncome: 0,
          plannedExpense: 0,
          count: 0,
        };
        cur.count += 1;
        if (e.status === 'paid') {
          if (e.type === 'expense') cur.paidExpense += e.amountGross;
          else cur.paidIncome += e.amountGross;
        } else if (e.type === 'expense') {
          cur.plannedExpense += e.amountGross;
        }
        horseTotals.set(hKey, cur);
      }
    }

    for (const sp of Object.values(sphereStats)) {
      sp.paidIncome = Math.round(sp.paidIncome * 100) / 100;
      sp.paidExpense = Math.round(sp.paidExpense * 100) / 100;
      sp.plannedIncome = Math.round(sp.plannedIncome * 100) / 100;
      sp.plannedExpense = Math.round(sp.plannedExpense * 100) / 100;
      sp.netPaid = Math.round((sp.paidIncome - sp.paidExpense) * 100) / 100;
    }

    const costCenterSummaries = Array.from(ccMap.values()).map((cc) => ({
      ...cc,
      paidIncome: Math.round(cc.paidIncome * 100) / 100,
      paidExpense: Math.round(cc.paidExpense * 100) / 100,
      plannedIncome: Math.round(cc.plannedIncome * 100) / 100,
      plannedExpense: Math.round(cc.plannedExpense * 100) / 100,
      netPaid: Math.round((cc.paidIncome - cc.paidExpense) * 100) / 100,
    }));

    // 4. Gefilterte Buchungsliste fuer das Journal
    const filteredEntries = yearEntries.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (statusFilter === 'overdue') {
        if (e.status !== 'planned') return false;
        const ref = e.dueDate || e.date;
        if (daysBetweenYmd(today, ref) >= 0) return false;
      } else if (statusFilter !== 'all' && e.status !== statusFilter) {
        return false;
      }
      if (sphereFilter !== 'all' && e.sphere !== sphereFilter) return false;
      if (accountFilter !== 'all' && e.accountId !== accountFilter) return false;
      if (costCenterFilter !== 'all' && e.costCenterId !== costCenterFilter) return false;
      if (q) {
        const hay = `${e.receiptNumber} ${e.title} ${e.counterparty} ${e.categoryName} ${e.costCenterName || ''} ${e.horseName || ''} ${e.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Beleg-Tresor-Status fuer die Anzeige pruefen (Manager/Verwaltung sehen nur Schloss-Hinweis)
    const attachedNodeIds = Array.from(
      new Set(filteredEntries.map((e) => e.attachmentNodeId).filter((id): id is string => Boolean(id)))
    );
    const { nodes } = await getCollections();
    const attachedNodes =
      attachedNodeIds.length > 0
        ? await nodes.find({ _id: { $in: attachedNodeIds } }).toArray()
        : [];
    const vaultNodeIdSet = new Set(attachedNodes.filter((n) => isAdminVaultNode(n)).map((n) => n._id));

    const enrichedEntries = filteredEntries.map((e) => {
      const isVault = Boolean(e.attachmentIsAdminVault || (e.attachmentNodeId && vaultNodeIdSet.has(e.attachmentNodeId)));
      if (isVault && !eff.capabilities.canUseFinanceVault) {
        return {
          ...e,
          attachmentIsAdminVault: true,
          attachmentNodeName: 'Beleg im Admin-Tresor (Nur Admin)',
        };
      }
      return isVault ? { ...e, attachmentIsAdminVault: true } : e;
    });

    return NextResponse.json(
      {
        entries: enrichedEntries,
        accounts: accountSummaries,
        costCenters: costCenterSummaries,
        reminders,
        monthly,
        sphereStats: Object.values(sphereStats),
        horseSummary: Array.from(horseTotals.values()).sort(
          (a, b) => b.paidExpense - a.paidExpense || b.count - a.count
        ),
        kpis: {
          totalCurrentBalance,
          totalProjectedBalance,
          yearPaidIncome: Math.round(yearPaidIncome * 100) / 100,
          yearPaidExpense: Math.round(yearPaidExpense * 100) / 100,
          yearNetPaid: Math.round((yearPaidIncome - yearPaidExpense) * 100) / 100,
          yearPlannedIncome: Math.round(yearPlannedIncome * 100) / 100,
          yearPlannedExpense: Math.round(yearPlannedExpense * 100) / 100,
          overdueCount,
          dueSoonCount,
        },
      },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/finance error:', err);
    return NextResponse.json({ error: 'Finanzdaten konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json({ error: 'Keine Berechtigung fuer den Finanzplaner.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createFinanceEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Buchungsdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { financeEntries, financeAccounts, financeCostCenters, calendarEvents, nodes } = await getCollections();

    const account = await financeAccounts.findOne({ _id: d.accountId });
    if (!account) {
      return NextResponse.json({ error: 'Gewaehltes Konto nicht gefunden.' }, { status: 404 });
    }

    const costCenter = d.costCenterId
      ? await financeCostCenters.findOne({ _id: d.costCenterId })
      : null;

    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;
    const repeatTimes = d.recurrence !== 'none' ? Math.max(1, d.recurrenceCount || 1) : 1;

    let resolvedAttachmentId = d.attachmentNodeId || null;
    let resolvedAttachmentName = d.attachmentNodeName || null;
    let resolvedAttachmentIsVault = false;
    if (resolvedAttachmentId) {
      const attNode = await nodes.findOne({ _id: resolvedAttachmentId });
      if (attNode && isAdminVaultNode(attNode)) {
        if (!eff.capabilities.canUseFinanceVault) {
          return NextResponse.json(
            { error: 'Nur Administratoren duerfen Dateien aus dem Admin-Tresor verknuepfen.' },
            { status: 403 }
          );
        }
        resolvedAttachmentIsVault = true;
        resolvedAttachmentName = attNode.name;
      }
    }

    const createdDocs: FinanceEntryRecord[] = [];
    let currentDate = d.date;
    let currentDueDate = d.dueDate || (d.status === 'planned' ? d.date : null);

    for (let i = 0; i < repeatTimes; i++) {
      const yearStr = currentDate.slice(0, 4);
      const receiptNumber = await generateNextReceiptNumber(yearStr);
      const entryStatus = i === 0 ? d.status : 'planned';
      const effectiveDue = entryStatus === 'planned' ? currentDueDate || currentDate : currentDueDate;

      let calendarEventId: string | null = null;
      if (d.syncToCalendar && effectiveDue) {
        calendarEventId = crypto.randomUUID();
        const prefix = d.type === 'income' ? 'Finanz-Einnahme' : 'Zahlung faellig';
        const formattedAmt = d.amountGross.toLocaleString('de-DE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        await calendarEvents.insertOne({
          _id: calendarEventId,
          title: `${prefix}: ${d.title.trim()} (${formattedAmt} €)`,
          description: `Beleg: ${receiptNumber}\nKonto: ${account.name}\nGegenpartei: ${d.counterparty || '—'}\n${d.description || ''}`.trim(),
          location: account.name,
          startDate: `${effectiveDue}T09:00:00.000Z`,
          endDate: `${effectiveDue}T10:00:00.000Z`,
          allDay: true,
          color: d.type === 'income' ? 'emerald' : 'amber',
          category: 'Vereins-Finanzen',
          createdBy: user._id,
          createdByName: actorName,
          createdAt: now,
          updatedAt: now,
        });
      }

      const doc: FinanceEntryRecord = {
        _id: crypto.randomUUID(),
        receiptNumber,
        type: d.type,
        status: entryStatus,
        sphere: d.sphere,
        accountCode: (d.accountCode || '51000').trim(),
        categoryName: d.categoryName.trim(),
        costCenterId: costCenter?._id || null,
        costCenterName: costCenter?.name || null,
        horseName: d.horseName?.trim() || null,
        accountId: account._id,
        accountName: account.name,
        paymentMethod: d.paymentMethod,
        counterparty: d.counterparty.trim(),
        title: d.title.trim(),
        description: d.description.trim(),
        amountGross: Math.round(d.amountGross * 100) / 100,
        vatRate: d.vatRate,
        date: currentDate,
        dueDate: effectiveDue,
        reminderDaysBefore: d.reminderDaysBefore,
        recurrence: d.recurrence,
        attachmentNodeId: resolvedAttachmentId,
        attachmentNodeName: resolvedAttachmentName,
        ...(resolvedAttachmentIsVault ? { attachmentIsAdminVault: true } : {}),
        calendarEventId,
        createdBy: user._id,
        createdByName: actorName,
        createdAt: now,
        updatedAt: now,
      };

      await financeEntries.insertOne(doc);
      createdDocs.push(doc);

      if (d.recurrence === 'none') break;
      const nextD = getNextRecurrenceDate(currentDate, d.recurrence);
      if (!nextD) break;
      currentDate = nextD;
      if (currentDueDate) {
        currentDueDate = getNextRecurrenceDate(currentDueDate, d.recurrence) || nextD;
      }
    }

    await recordActivity({
      action: 'finance_created',
      actor: user,
      details:
        createdDocs.length > 1
          ? `${createdDocs.length} wiederkehrende Finanzbuchungen „${d.title.trim()}“ (${d.amountGross.toFixed(2)} EUR) erfasst.`
          : `Finanzbuchung ${createdDocs[0].receiptNumber}: „${d.title.trim()}“ (${d.amountGross.toFixed(2)} EUR) erfasst.`,
    });

    return NextResponse.json(
      { entry: createdDocs[0], count: createdDocs.length },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/finance error:', err);
    return NextResponse.json({ error: 'Buchung konnte nicht gespeichert werden.' }, { status: 500 });
  }
}
