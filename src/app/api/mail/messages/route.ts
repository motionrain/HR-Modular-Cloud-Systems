import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getNodeAccess } from '@/lib/access';
import { getFileDiskPath, readMailBlobBuffer } from '@/lib/storage';
import { decryptMailSecret, getLocalMailAddress } from '@/lib/mail-crypto';
import { sendSmtpMail, SmtpAttachment } from '@/lib/mail-net';
import { MailAttachmentRef, MailFolder, MailMessageRecord } from '@/types';

export const dynamic = 'force-dynamic';

const sendMailSchema = z.object({
  accountId: z.string().default('local'),
  to: z.array(z.string().min(1)).default([]),
  cc: z.array(z.string()).optional().default([]),
  bcc: z.array(z.string()).optional().default([]),
  subject: z.string().max(240).optional().default(''),
  bodyText: z.string().max(250_000).optional().default(''),
  bodyHtml: z.string().max(500_000).nullable().optional().default(null),
  attachmentNodeIds: z.array(z.string()).optional().default([]),
  attachmentBlobIds: z.array(z.string()).optional().default([]),
  isDraft: z.boolean().optional().default(false),
  draftId: z.string().nullable().optional().default(null),
});

function stripHtmlToPlain(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&bull;/g, '•')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const folder = (searchParams.get('folder') || 'inbox') as MailFolder | 'starred';
    const accountId = searchParams.get('accountId') || 'all';
    const q = (searchParams.get('q') || '').trim();

    const { mailMessages, users } = await getCollections();

    const filter: Record<string, unknown> = { ownerId: user._id };
    if (folder === 'starred') {
      filter.starred = true;
      filter.folder = { $ne: 'trash' };
    } else {
      filter.folder = folder;
    }
    if (accountId !== 'all') {
      filter.accountId = accountId;
    }
    if (q) {
      const re = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { subject: { $regex: re, $options: 'i' } },
        { bodyText: { $regex: re, $options: 'i' } },
        { fromAddress: { $regex: re, $options: 'i' } },
        { fromName: { $regex: re, $options: 'i' } },
      ];
    }

    const [messages, inboxUnread, draftsCount, allUsers] = await Promise.all([
      mailMessages.find(filter).sort({ sentAt: -1 }).limit(150).toArray(),
      mailMessages.countDocuments({ ownerId: user._id, folder: 'inbox', read: false }),
      mailMessages.countDocuments({ ownerId: user._id, folder: 'drafts' }),
      users.find({ active: true }).sort({ username: 1 }).toArray(),
    ]);

    return NextResponse.json(
      {
        messages,
        counts: { inboxUnread, drafts: draftsCount },
        localAddress: getLocalMailAddress(user.username),
        directory: allUsers.map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          localAddress: getLocalMailAddress(u.username),
          externalEmail: u.profile.email || '',
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/mail/messages error:', err);
    return NextResponse.json({ error: 'E-Mails konnten nicht geladen werden.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = sendMailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige E-Mail-Daten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const { mailMessages, mailAccounts, mailBlobs, users, shares } = await getCollections();

    const cleanHtml = d.bodyHtml && d.bodyHtml.trim() ? d.bodyHtml : null;
    const cleanText = d.bodyText.trim() ? d.bodyText : cleanHtml ? stripHtmlToPlain(cleanHtml) : '';

    // 1. Cloud-Datei-Anhaenge + direkte PC-Uploads (mailBlobs) einsammeln
    const attachments: MailAttachmentRef[] = [];
    const smtpAttachments: SmtpAttachment[] = [];

    for (const nodeId of d.attachmentNodeIds.slice(0, 12)) {
      const { node, permission } = await getNodeAccess(user._id, user.role, nodeId);
      if (!node || !permission || node.type !== 'file') continue;
      attachments.push({
        nodeId: node._id,
        blobId: null,
        name: node.name,
        size: node.size,
        mimeType: node.mimeType,
      });
      if (node.storageKey && node.size <= 20 * 1024 * 1024) {
        try {
          const buf = await fs.readFile(getFileDiskPath(node.storageKey));
          smtpAttachments.push({ filename: node.name, mimeType: node.mimeType, content: buf });
        } catch {
          // Datei auf Disk ignorieren
        }
      }
    }

    for (const blobId of d.attachmentBlobIds.slice(0, 12)) {
      const blobRec = await mailBlobs.findOne({ _id: blobId, ownerId: user._id });
      if (!blobRec) continue;
      attachments.push({
        nodeId: '',
        blobId: blobRec._id,
        name: blobRec.name,
        size: blobRec.size,
        mimeType: blobRec.mimeType,
      });
      if (blobRec.size <= 20 * 1024 * 1024) {
        try {
          const buf = await readMailBlobBuffer(blobRec.storageKey);
          smtpAttachments.push({ filename: blobRec.name, mimeType: blobRec.mimeType, content: buf });
        } catch {
          // Blob ignorieren
        }
      }
    }

    const localAddr = getLocalMailAddress(user.username);
    let fromAddress = localAddr;
    let fromName = user.profile.displayName || user.username;
    let usedAccountId = 'local';

    const selectedExternal =
      d.accountId && d.accountId !== 'local'
        ? await mailAccounts.findOne({ _id: d.accountId, ownerId: user._id })
        : null;

    if (selectedExternal) {
      fromAddress = selectedExternal.email;
      fromName = selectedExternal.displayName || fromName;
      usedAccountId = selectedExternal._id;
    }

    const cleanTo = d.to.map((x) => x.trim()).filter(Boolean);
    const cleanCc = d.cc.map((x) => x.trim()).filter(Boolean);
    const cleanBcc = d.bcc.map((x) => x.trim()).filter(Boolean);

    // Entwurf speichern oder aktualisieren
    if (d.isDraft) {
      const draftDoc: MailMessageRecord = {
        _id: d.draftId || crypto.randomUUID(),
        ownerId: user._id,
        folder: 'drafts',
        accountId: usedAccountId,
        fromAddress,
        fromName,
        toAddresses: cleanTo,
        ccAddresses: cleanCc,
        bccAddresses: cleanBcc,
        subject: d.subject.trim() || '(Entwurf ohne Betreff)',
        bodyText: cleanText,
        bodyHtml: cleanHtml,
        attachments,
        read: true,
        starred: false,
        sentAt: now,
        createdAt: now,
      };
      if (d.draftId) {
        const { _id: _omit, ...rest } = draftDoc;
        void _omit;
        await mailMessages.updateOne(
          { _id: d.draftId, ownerId: user._id, folder: 'drafts' },
          { $set: rest },
          { upsert: true }
        );
      } else {
        await mailMessages.insertOne(draftDoc);
      }
      return NextResponse.json({ message: draftDoc }, { status: 201 });
    }

    if (cleanTo.length === 0 && cleanCc.length === 0 && cleanBcc.length === 0) {
      return NextResponse.json({ error: 'Bitte mindestens einen Empfaenger angeben.' }, { status: 400 });
    }

    // Empfaenger in lokal (Cloud-Benutzer) & extern (SMTP) aufteilen
    const activeUsers = await users.find({ active: true }).toArray();
    const localTargets = new Map<string, (typeof activeUsers)[number]>();
    const externalTo: string[] = [];
    const externalCc: string[] = [];
    const externalBcc: string[] = [];

    const classifyRecipient = (raw: string, kind: 'to' | 'cc' | 'bcc') => {
      const low = raw.trim().toLowerCase();
      if (low === '@alle' || low === 'alle' || low === 'all@hr-cloud.local') {
        for (const u of activeUsers) localTargets.set(u._id, u);
        return;
      }
      const bare = low.replace(/^@/, '');
      const match = activeUsers.find(
        (u) =>
          u.username.toLowerCase() === bare ||
          getLocalMailAddress(u.username) === low ||
          (usedAccountId === 'local' && u.profile.email && u.profile.email.toLowerCase() === low)
      );
      if (match && (usedAccountId === 'local' || !low.includes('@') || low.endsWith('.local'))) {
        localTargets.set(match._id, match);
      } else if (low.includes('@') && !low.endsWith('.local')) {
        if (kind === 'cc') externalCc.push(low);
        else if (kind === 'bcc') externalBcc.push(low);
        else externalTo.push(low);
      } else if (match) {
        localTargets.set(match._id, match);
      }
    };

    for (const r of cleanTo) classifyRecipient(r, 'to');
    for (const r of cleanCc) classifyRecipient(r, 'cc');
    for (const r of cleanBcc) classifyRecipient(r, 'bcc');

    if (
      localTargets.size === 0 &&
      externalTo.length === 0 &&
      externalCc.length === 0 &&
      externalBcc.length === 0
    ) {
      return NextResponse.json(
        { error: 'Kein gueltiger lokaler Benutzer oder externe E-Mail-Adresse erkannt.' },
        { status: 400 }
      );
    }

    // Externe Empfaenger ueber SMTP senden (inkl. HTML + CID-Inline-Signaturen + Anhaenge + BCC)
    let smtpMsgId: string | null = null;
    if (externalTo.length > 0 || externalCc.length > 0 || externalBcc.length > 0) {
      const smtpAcc =
        selectedExternal ||
        (await mailAccounts.findOne({ ownerId: user._id, isDefault: true })) ||
        (await mailAccounts.findOne({ ownerId: user._id }));

      if (!smtpAcc) {
        return NextResponse.json(
          {
            error:
              'Fuer externe E-Mail-Adressen bitte zuerst oben unter „Externe Konten“ ein IMAP/SMTP-Konto (z. B. mail.de, GMX, Web.de, Gmail, IONOS) hinterlegen.',
          },
          { status: 400 }
        );
      }

      fromAddress = smtpAcc.email;
      fromName = smtpAcc.displayName || fromName;
      usedAccountId = smtpAcc._id;

      const primaryTo =
        externalTo.length > 0
          ? externalTo
          : externalCc.length > 0
          ? externalCc
          : [fromAddress];

      const sent = await sendSmtpMail(
        {
          host: smtpAcc.smtpHost,
          port: smtpAcc.smtpPort,
          secure: smtpAcc.smtpTls,
          username: smtpAcc.username,
          password: decryptMailSecret(smtpAcc.encryptedPassword),
        },
        {
          fromAddress,
          fromName,
          to: primaryTo,
          cc: externalTo.length > 0 ? externalCc : [],
          bcc: externalBcc,
          subject: d.subject.trim() || '(Kein Betreff)',
          text: cleanText,
          html: cleanHtml,
          attachments: smtpAttachments,
        }
      );
      smtpMsgId = sent.messageId;
    }

    // Interne Zustellung in die Cloud-Posteingaenge
    for (const target of localTargets.values()) {
      const recipientAtts: MailAttachmentRef[] = [];
      for (const att of attachments) {
        if (att.nodeId && target._id !== user._id) {
          const exists = await shares.findOne({
            nodeId: att.nodeId,
            type: 'internal',
            targetUserId: target._id,
          });
          if (!exists) {
            await shares.insertOne({
              _id: crypto.randomUUID(),
              nodeId: att.nodeId,
              nodeName: att.name,
              nodeType: 'file',
              ownerId: user._id,
              ownerUsername: user.username,
              type: 'internal',
              targetUserId: target._id,
              targetUsername: target.profile.displayName || target.username,
              permission: 'download',
              expiresAt: null,
              createdAt: now,
            });
          }
          recipientAtts.push(att);
        } else if (att.blobId && target._id !== user._id) {
          const origBlob = await mailBlobs.findOne({ _id: att.blobId, ownerId: user._id });
          if (origBlob) {
            const clonedId = `blob_${crypto.randomUUID().replace(/-/g, '')}`;
            await mailBlobs.insertOne({
              ...origBlob,
              _id: clonedId,
              ownerId: target._id,
              createdAt: now,
            });
            recipientAtts.push({ ...att, blobId: clonedId });
          }
        } else {
          recipientAtts.push(att);
        }
      }

      await mailMessages.insertOne({
        _id: crypto.randomUUID(),
        ownerId: target._id,
        folder: 'inbox',
        accountId: 'local',
        messageIdHeader: smtpMsgId,
        fromAddress,
        fromName,
        toAddresses: cleanTo,
        ccAddresses: cleanCc,
        subject: d.subject.trim() || '(Kein Betreff)',
        bodyText: cleanText,
        bodyHtml: cleanHtml,
        attachments: recipientAtts,
        read: false,
        starred: false,
        sentAt: now,
        createdAt: now,
      });
    }

    // Falls ein Entwurf gesendet wurde, diesen nun aus "Entwuerfe" entfernen
    if (d.draftId) {
      await mailMessages.deleteOne({ _id: d.draftId, ownerId: user._id, folder: 'drafts' });
    }

    // Kopie im eigenen "Gesendet"-Ordner ablegen
    const sentCopy: MailMessageRecord = {
      _id: crypto.randomUUID(),
      ownerId: user._id,
      folder: 'sent',
      accountId: usedAccountId,
      messageIdHeader: smtpMsgId,
      fromAddress,
      fromName,
      toAddresses: cleanTo,
      ccAddresses: cleanCc,
      bccAddresses: cleanBcc,
      subject: d.subject.trim() || '(Kein Betreff)',
      bodyText: cleanText,
      bodyHtml: cleanHtml,
      attachments,
      read: true,
      starred: false,
      sentAt: now,
      createdAt: now,
    };
    await mailMessages.insertOne(sentCopy);

    return NextResponse.json(
      {
        message: sentCopy,
        deliveredLocal: localTargets.size,
        deliveredExternal: externalTo.length + externalCc.length + externalBcc.length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/mail/messages error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'E-Mail konnte nicht gesendet werden.' },
      { status: 500 }
    );
  }
}
