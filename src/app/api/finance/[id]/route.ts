import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { isAdminVaultNode } from '@/lib/admin-vault';
import { recordActivity } from '@/lib/activity';
import { getNextRecurrenceDate } from '@/lib/finance';
import { FinanceEntryRecord } from '@/types';

export const dynamic = 'force-dynamic';

const patchFinanceSchema = z.object({
  markAsPaid: z.boolean().optional(),
  type: z.enum(['income', 'expense']).optional(),
  status: z.enum(['paid', 'planned']).optional(),
  sphere: z.enum(['ideell', 'vermoegen', 'zweckbetrieb', 'wirtschaftlich']).optional(),
  accountCode: z.string().max(20).optional(),
  categoryName: z.string().min(1).max(120).optional(),
  costCenterId: z.string().nullable().optional(),
  horseName: z.string().max(80).nullable().optional(),
  accountId: z.string().min(1).optional(),
  paymentMethod: z.enum(['ueberweisung', 'lastschrift', 'bar', 'karte', 'paypal']).optional(),
  counterparty: z.string().max(160).optional(),
  title: z.string().min(1).max(180).optional(),
  description: z.string().max(2000).optional(),
  amountGross: z.number().positive().max(100_000_000).optional(),
  vatRate: z.number().min(0).max(30).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  reminderDaysBefore: z.number().int().min(0).max(90).optional(),
  recurrence: z.enum(['none', 'monthly', 'quarterly', 'semiannual', 'yearly']).optional(),
  attachmentNodeId: z.string().nullable().optional(),
  attachmentNodeName: z.string().nullable().optional(),
});

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchFinanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ungueltige Aenderungsdaten' }, { status: 400 });
    }

    const { financeEntries, financeAccounts, financeCostCenters, nodes } = await getCollections();
    const existing = await financeEntries.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Buchung nicht gefunden' }, { status: 404 });
    }

    const d = parsed.data;
    const now = new Date().toISOString();

    // Schnellaktion: Geplanten Posten als bezahlt verbuchen (+ naechste Wiederholung anlegen, falls noch keine existiert)
    if (d.markAsPaid) {
      const payDate = d.date || todayYmd();
      await financeEntries.updateOne(
        { _id: id },
        {
          $set: {
            status: 'paid',
            date: payDate,
            updatedAt: now,
          },
        }
      );

      let spawnedNext: FinanceEntryRecord | null = null;
      if (existing.recurrence && existing.recurrence !== 'none') {
        const baseRef = existing.dueDate || existing.date;
        const nextDue = getNextRecurrenceDate(baseRef, existing.recurrence);
        if (nextDue) {
          const alreadyPlanned = await financeEntries.findOne({
            status: 'planned',
            title: existing.title,
            accountId: existing.accountId,
            dueDate: nextDue,
          });
          if (!alreadyPlanned) {
            const yearStr = nextDue.slice(0, 4);
            const cnt = await financeEntries.countDocuments({
              receiptNumber: { $regex: `^BELEG-${yearStr}-` },
            });
            const nextReceipt = `BELEG-${yearStr}-${String(cnt + 1).padStart(4, '0')}`;
            spawnedNext = {
              ...existing,
              _id: crypto.randomUUID(),
              receiptNumber: nextReceipt,
              status: 'planned',
              date: nextDue,
              dueDate: nextDue,
              calendarEventId: null,
              createdBy: user._id,
              createdByName: user.profile.displayName || user.username,
              createdAt: now,
              updatedAt: now,
            };
            await financeEntries.insertOne(spawnedNext);
          }
        }
      }

      await recordActivity({
        action: 'finance_updated',
        actor: user,
        details: `Geplante Buchung ${existing.receiptNumber} („${existing.title}“) als bezahlt verbucht.`,
      });

      const updated = await financeEntries.findOne({ _id: id });
      return NextResponse.json({ entry: updated, spawnedNext });
    }

    const updates: Record<string, unknown> = { updatedAt: now };
    if (d.type !== undefined) updates.type = d.type;
    if (d.status !== undefined) updates.status = d.status;
    if (d.sphere !== undefined) updates.sphere = d.sphere;
    if (d.accountCode !== undefined) updates.accountCode = d.accountCode.trim();
    if (d.categoryName !== undefined) updates.categoryName = d.categoryName.trim();
    if (d.horseName !== undefined) updates.horseName = d.horseName?.trim() || null;
    if (d.paymentMethod !== undefined) updates.paymentMethod = d.paymentMethod;
    if (d.counterparty !== undefined) updates.counterparty = d.counterparty.trim();
    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.description !== undefined) updates.description = d.description.trim();
    if (d.amountGross !== undefined) updates.amountGross = Math.round(d.amountGross * 100) / 100;
    if (d.vatRate !== undefined) updates.vatRate = d.vatRate;
    if (d.date !== undefined) updates.date = d.date;
    if (d.dueDate !== undefined) updates.dueDate = d.dueDate;
    if (d.reminderDaysBefore !== undefined) updates.reminderDaysBefore = d.reminderDaysBefore;
    if (d.recurrence !== undefined) updates.recurrence = d.recurrence;
    if (d.attachmentNodeId !== undefined) {
      const existingWasVault = Boolean(existing.attachmentIsAdminVault);
      if (existingWasVault && !eff.capabilities.canUseFinanceVault && d.attachmentNodeId !== existing.attachmentNodeId) {
        return NextResponse.json(
          { error: 'Ein Beleg aus dem Admin-Tresor kann nur von einem Admin geaendert oder entfernt werden.' },
          { status: 403 }
        );
      }
      if (d.attachmentNodeId) {
        const attNode = await nodes.findOne({ _id: d.attachmentNodeId });
        const isVault = Boolean(attNode && isAdminVaultNode(attNode));
        if (isVault && !eff.capabilities.canUseFinanceVault) {
          return NextResponse.json(
            { error: 'Nur Administratoren duerfen Belege aus dem Admin-Tresor verknuepfen.' },
            { status: 403 }
          );
        }
        updates.attachmentNodeId = d.attachmentNodeId;
        updates.attachmentNodeName = attNode?.name || d.attachmentNodeName || null;
        updates.attachmentIsAdminVault = isVault;
      } else {
        updates.attachmentNodeId = null;
        updates.attachmentNodeName = null;
        updates.attachmentIsAdminVault = false;
      }
    } else if (d.attachmentNodeName !== undefined && !existing.attachmentIsAdminVault) {
      updates.attachmentNodeName = d.attachmentNodeName;
    }

    if (d.accountId !== undefined) {
      const acc = await financeAccounts.findOne({ _id: d.accountId });
      if (acc) {
        updates.accountId = acc._id;
        updates.accountName = acc.name;
      }
    }

    if (d.costCenterId !== undefined) {
      if (!d.costCenterId) {
        updates.costCenterId = null;
        updates.costCenterName = null;
      } else {
        const cc = await financeCostCenters.findOne({ _id: d.costCenterId });
        if (cc) {
          updates.costCenterId = cc._id;
          updates.costCenterName = cc.name;
        }
      }
    }

    await financeEntries.updateOne({ _id: id }, { $set: updates });
    await recordActivity({
      action: 'finance_updated',
      actor: user,
      details: `Finanzbuchung ${existing.receiptNumber} („${existing.title}“) bearbeitet.`,
    });

    const updated = await financeEntries.findOne({ _id: id });
    return NextResponse.json({ entry: updated });
  } catch (err) {
    console.error('PATCH /api/finance/[id] error:', err);
    return NextResponse.json({ error: 'Buchung konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const { id } = await context.params;
    const { financeEntries } = await getCollections();
    const existing = await financeEntries.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: 'Buchung nicht gefunden' }, { status: 404 });
    }

    await financeEntries.deleteOne({ _id: id });
    await recordActivity({
      action: 'finance_deleted',
      actor: user,
      details: `Finanzbuchung ${existing.receiptNumber} („${existing.title}“, ${existing.amountGross.toFixed(2)} EUR) geloescht.`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/finance/[id] error:', err);
    return NextResponse.json({ error: 'Buchung konnte nicht geloescht werden.' }, { status: 500 });
  }
}
