import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { FinanceAccountRecord } from '@/types';

export const dynamic = 'force-dynamic';

const saveAccountSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Kontobezeichnung erforderlich').max(100),
  accountKind: z.enum(['bank', 'cash', 'savings']).default('bank'),
  bankName: z.string().max(120).optional().default(''),
  iban: z.string().max(42).optional().default(''),
  bic: z.string().max(20).optional().default(''),
  accountHolder: z.string().max(120).optional().default(''),
  openingBalance: z.number().min(-100_000_000).max(100_000_000).default(0),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1473e6'),
  isDefault: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().default(''),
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
    const parsed = saveAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Kontodaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const { financeAccounts, financeEntries } = await getCollections();

    if (d.isDefault) {
      await financeAccounts.updateMany({}, { $set: { isDefault: false } });
    }

    if (d.id) {
      const existing = await financeAccounts.findOne({ _id: d.id });
      if (!existing) {
        return NextResponse.json({ error: 'Konto nicht gefunden' }, { status: 404 });
      }
      await financeAccounts.updateOne(
        { _id: d.id },
        {
          $set: {
            name: d.name,
            accountKind: d.accountKind,
            bankName: d.bankName.trim(),
            iban: d.iban.replace(/\s+/g, '').toUpperCase(),
            bic: d.bic.replace(/\s+/g, '').toUpperCase(),
            accountHolder: d.accountHolder.trim(),
            openingBalance: Math.round(d.openingBalance * 100) / 100,
            colorHex: d.colorHex,
            isDefault: d.isDefault,
            notes: d.notes.trim(),
            updatedAt: now,
          },
        }
      );
      await financeEntries.updateMany(
        { accountId: d.id },
        { $set: { accountName: d.name } }
      );
      await recordActivity({
        action: 'finance_account_updated',
        actor: user,
        details: `Finanzkonto „${d.name}“ aktualisiert.`,
      });
      const updated = await financeAccounts.findOne({ _id: d.id });
      return NextResponse.json({ account: updated });
    }

    const doc: FinanceAccountRecord = {
      _id: crypto.randomUUID(),
      name: d.name,
      accountKind: d.accountKind,
      bankName: d.bankName.trim(),
      iban: d.iban.replace(/\s+/g, '').toUpperCase(),
      bic: d.bic.replace(/\s+/g, '').toUpperCase(),
      accountHolder: d.accountHolder.trim(),
      openingBalance: Math.round(d.openingBalance * 100) / 100,
      currency: 'EUR',
      colorHex: d.colorHex,
      isDefault: d.isDefault,
      notes: d.notes.trim(),
      createdAt: now,
      updatedAt: now,
    };

    await financeAccounts.insertOne(doc);
    await recordActivity({
      action: 'finance_account_updated',
      actor: user,
      details: `Neues Finanzkonto „${d.name}“ angelegt.`,
    });

    return NextResponse.json({ account: doc }, { status: 201 });
  } catch (err) {
    console.error('POST /api/finance/accounts error:', err);
    return NextResponse.json({ error: 'Konto konnte nicht gespeichert werden.' }, { status: 500 });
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
    if (!id) return NextResponse.json({ error: 'Konto-ID fehlt' }, { status: 400 });

    const { financeAccounts, financeEntries } = await getCollections();
    const linked = await financeEntries.countDocuments({ accountId: id });
    if (linked > 0) {
      return NextResponse.json(
        { error: `Konto hat noch ${linked} verknuepfte Buchung(en) und kann nicht geloescht werden.` },
        { status: 400 }
      );
    }

    await financeAccounts.deleteOne({ _id: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/finance/accounts error:', err);
    return NextResponse.json({ error: 'Konto konnte nicht geloescht werden.' }, { status: 500 });
  }
}
