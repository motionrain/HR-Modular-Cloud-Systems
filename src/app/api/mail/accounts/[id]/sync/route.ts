import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { decryptMailSecret } from '@/lib/mail-crypto';
import { fetchImapInbox } from '@/lib/mail-net';
import { saveMailBlobBuffer } from '@/lib/storage';
import { MailAttachmentRef } from '@/types';

export const dynamic = 'force-dynamic';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { mailAccounts, mailMessages, mailBlobs } = await getCollections();
    const acc = await mailAccounts.findOne({ _id: id, ownerId: user._id });
    if (!acc) return NextResponse.json({ error: 'E-Mail-Konto nicht gefunden' }, { status: 404 });

    const password = decryptMailSecret(acc.encryptedPassword);
    const fetched = await fetchImapInbox(
      {
        host: acc.imapHost,
        port: acc.imapPort,
        tls: acc.imapTls,
        username: acc.username,
        password,
      },
      30
    );

    const now = new Date().toISOString();
    let imported = 0;

    for (const item of fetched) {
      const exists = await mailMessages.findOne({
        ownerId: user._id,
        accountId: acc._id,
        externalUid: item.uid,
      });
      if (exists) continue;

      const savedAtts: MailAttachmentRef[] = [];
      for (const att of item.attachments || []) {
        try {
          const storageKey = await saveMailBlobBuffer(att.content);
          const blobId = `blob_${crypto.randomUUID().replace(/-/g, '')}`;
          await mailBlobs.insertOne({
            _id: blobId,
            ownerId: user._id,
            name: att.filename,
            mimeType: att.mimeType,
            size: att.content.length,
            storageKey,
            createdAt: now,
          });
          savedAtts.push({
            nodeId: '',
            blobId,
            cid: att.cid,
            name: att.filename,
            size: att.content.length,
            mimeType: att.mimeType,
          });
        } catch {
          // Anhang ueberspringen
        }
      }

      await mailMessages.insertOne({
        _id: crypto.randomUUID(),
        ownerId: user._id,
        folder: 'inbox',
        accountId: acc._id,
        externalUid: item.uid,
        messageIdHeader: item.messageIdHeader,
        fromAddress: item.fromAddress,
        fromName: item.fromName,
        toAddresses: item.toAddresses,
        ccAddresses: item.ccAddresses,
        subject: item.subject,
        bodyText: item.bodyText,
        bodyHtml: item.bodyHtml,
        attachments: savedAtts,
        read: item.read,
        starred: item.starred,
        sentAt: item.sentAt,
        createdAt: now,
      });
      imported += 1;
    }

    await mailAccounts.updateOne(
      { _id: acc._id },
      { $set: { lastSyncAt: now, lastError: null, updatedAt: now } }
    );

    return NextResponse.json({ ok: true, fetched: fetched.length, imported });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'IMAP-Abruf fehlgeschlagen';
    try {
      const { id } = await context.params;
      const { mailAccounts } = await getCollections();
      await mailAccounts.updateOne({ _id: id }, { $set: { lastError: msg } });
    } catch {
      // ignore
    }
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
