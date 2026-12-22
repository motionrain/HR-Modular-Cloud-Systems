import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { FinanceCostCenterRecord } from '@/types';

export const dynamic = 'force-dynamic';

const saveCostCenterSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Name erforderlich').max(120),
  sphere: z.enum(['ideell', 'vermoegen', 'zweckbetrieb', 'wirtschaftlich']).default('zweckbetrieb'),
  defaultAccountCode: z.string().max(20).optional().default('51000'),
  budgetIncome: z.number().min(0).max(100_000_000).default(0),
  budgetExpense: z.number().min(0).max(100_000_000).default(0),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#16a34a'),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = saveCostCenterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Kostenstellendaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const { financeCostCenters, financeEntries } = await getCollections();

    if (d.id) {
      await financeCostCenters.updateOne(
        { _id: d.id },
        {
          $set: {
            name: d.name,
            sphere: d.sphere,
            defaultAccountCode: d.defaultAccountCode,
            budgetIncome: Math.round(d.budgetIncome * 100) / 100,
            budgetExpense: Math.round(d.budgetExpense * 100) / 100,
            colorHex: d.colorHex,
            updatedAt: now,
          },
        }
      );
      await financeEntries.updateMany(
        { costCenterId: d.id },
        { $set: { costCenterName: d.name } }
      );
      const updated = await financeCostCenters.findOne({ _id: d.id });
      return NextResponse.json({ costCenter: updated });
    }

    const count = await financeCostCenters.countDocuments();
    const doc: FinanceCostCenterRecord = {
      _id: crypto.randomUUID(),
      name: d.name,
      sphere: d.sphere,
      defaultAccountCode: d.defaultAccountCode,
      budgetIncome: Math.round(d.budgetIncome * 100) / 100,
      budgetExpense: Math.round(d.budgetExpense * 100) / 100,
      colorHex: d.colorHex,
      active: true,
      order: count,
      createdAt: now,
      updatedAt: now,
    };

    await financeCostCenters.insertOne(doc);
    return NextResponse.json({ costCenter: doc }, { status: 201 });
  } catch (err) {
    console.error('POST /api/finance/cost-centers error:', err);
    return NextResponse.json({ error: 'Veranstaltung / Kostenstelle konnte nicht gespeichert werden.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageFinance) {
      return NextResponse.json({ error: 'Keine Berechtigung.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID fehlt' }, { status: 400 });

    const { financeCostCenters } = await getCollections();
    await financeCostCenters.deleteOne({ _id: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/finance/cost-centers error:', err);
    return NextResponse.json({ error: 'Kostenstelle konnte nicht geloescht werden.' }, { status: 500 });
  }
}
