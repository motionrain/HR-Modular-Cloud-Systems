import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { MailSignatureRecord } from '@/types';

export const dynamic = 'force-dynamic';

const createSignatureSchema = z.object({
  name: z.string().trim().min(1, 'Bitte einen Signatur-Namen angeben').max(80),
  html: z.string().max(400_000).default(''),
  accountId: z.string().trim().min(1).default('all'),
  isDefault: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { mailSignatures } = await getCollections();
    const list = await mailSignatures
      .find({ ownerId: user._id })
      .sort({ isDefault: -1, updatedAt: -1 })
      .toArray();

    return NextResponse.json(
      { signatures: list },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/mail/signatures error:', err);
    return NextResponse.json({ error: 'Signaturen konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createSignatureSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Signaturdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const { mailSignatures } = await getCollections();

    const existingCount = await mailSignatures.countDocuments({ ownerId: user._id });
    const shouldBeDefault = d.isDefault || existingCount === 0;

    if (shouldBeDefault) {
      await mailSignatures.updateMany(
        { ownerId: user._id, accountId: d.accountId },
        { $set: { isDefault: false } }
      );
    }

    const doc: MailSignatureRecord = {
      _id: crypto.randomUUID(),
      ownerId: user._id,
      name: d.name,
      html: d.html,
      accountId: d.accountId,
      isDefault: shouldBeDefault,
      createdAt: now,
      updatedAt: now,
    };

    await mailSignatures.insertOne(doc);
    return NextResponse.json({ signature: doc }, { status: 201 });
  } catch (err) {
    console.error('POST /api/mail/signatures error:', err);
    return NextResponse.json({ error: 'Signatur konnte nicht gespeichert werden.' }, { status: 500 });
  }
}
