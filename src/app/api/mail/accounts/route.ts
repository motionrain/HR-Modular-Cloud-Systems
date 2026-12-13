import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { encryptMailSecret } from '@/lib/mail-crypto';
import { testMailConnection } from '@/lib/mail-net';
import { ExternalMailAccountRecord, PublicMailAccount } from '@/types';

const createAccountSchema = z.object({
  label: z.string().min(1, 'Bezeichnung erforderlich').max(60),
  email: z.string().email('Gueltige E-Mail-Adresse erforderlich'),
  displayName: z.string().max(80).optional().default(''),
  imapHost: z.string().min(2, 'IMAP-Server erforderlich').max(120),
  imapPort: z.number().int().min(1).max(65535).default(993),
  imapTls: z.boolean().default(true),
  smtpHost: z.string().min(2, 'SMTP-Server erforderlich').max(120),
  smtpPort: z.number().int().min(1).max(65535).default(465),
  smtpTls: z.boolean().default(true),
  username: z.string().min(1, 'Benutzername erforderlich').max(160),
  password: z.string().min(1, 'Passwort / App-Passwort erforderlich').max(256),
  isDefault: z.boolean().default(true),
  testOnly: z.boolean().optional().default(false),
});

function sanitizeAccount(acc: ExternalMailAccountRecord): PublicMailAccount {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { encryptedPassword, ...safe } = acc;
  return safe;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { mailAccounts } = await getCollections();
  const list = await mailAccounts.find({ ownerId: user._id }).sort({ createdAt: 1 }).toArray();
  return NextResponse.json({ accounts: list.map(sanitizeAccount) });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Kontodaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const check = await testMailConnection(
      { host: d.imapHost.trim(), port: d.imapPort, tls: d.imapTls, username: d.username.trim(), password: d.password },
      { host: d.smtpHost.trim(), port: d.smtpPort, secure: d.smtpTls, username: d.username.trim(), password: d.password }
    );

    if (d.testOnly) {
      return NextResponse.json({ test: check, ok: check.imapOk && check.smtpOk });
    }

    if (!check.imapOk && !check.smtpOk) {
      return NextResponse.json(
        { error: `Verbindung fehlgeschlagen — IMAP: ${check.imapMessage} | SMTP: ${check.smtpMessage}`, test: check },
        { status: 400 }
      );
    }

    const { mailAccounts } = await getCollections();
    const now = new Date().toISOString();

    if (d.isDefault) {
      await mailAccounts.updateMany({ ownerId: user._id }, { $set: { isDefault: false } });
    }

    const record: ExternalMailAccountRecord = {
      _id: crypto.randomUUID(),
      ownerId: user._id,
      label: d.label.trim(),
      email: d.email.trim().toLowerCase(),
      displayName: d.displayName.trim() || user.profile.displayName || user.username,
      imapHost: d.imapHost.trim(),
      imapPort: d.imapPort,
      imapTls: d.imapTls,
      smtpHost: d.smtpHost.trim(),
      smtpPort: d.smtpPort,
      smtpTls: d.smtpTls,
      username: d.username.trim(),
      encryptedPassword: encryptMailSecret(d.password),
      isDefault: d.isDefault,
      lastSyncAt: null,
      lastError: check.imapOk && check.smtpOk ? null : `Hinweis: IMAP=${check.imapMessage}, SMTP=${check.smtpMessage}`,
      createdAt: now,
      updatedAt: now,
    };

    await mailAccounts.insertOne(record);
    return NextResponse.json({ account: sanitizeAccount(record), test: check }, { status: 201 });
  } catch (err) {
    console.error('POST /api/mail/accounts error:', err);
    return NextResponse.json({ error: 'E-Mail-Konto konnte nicht gespeichert werden.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Konto-ID fehlt' }, { status: 400 });

  const { mailAccounts, mailMessages } = await getCollections();
  await Promise.all([
    mailAccounts.deleteOne({ _id: id, ownerId: user._id }),
    mailMessages.deleteMany({ ownerId: user._id, accountId: id }),
  ]);

  return NextResponse.json({ ok: true });
}
