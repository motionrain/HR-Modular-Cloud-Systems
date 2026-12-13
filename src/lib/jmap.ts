import crypto from 'crypto';
import fs from 'fs/promises';
import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { decryptMailSecret, getLocalMailAddress, verifyJmapToken } from '@/lib/mail-crypto';
import { fetchImapInbox, sendSmtpMail, SmtpAttachment, syncImapMessageFlags } from '@/lib/mail-net';
import { getFileDiskPath, readMailBlobBuffer, saveMailBlobBuffer } from '@/lib/storage';
import { MailAttachmentRef, MailFolder, MailMessageRecord, UserRecord } from '@/types';

const MAILBOX_DEFS: Array<{ id: MailFolder; name: string; role: string; sortOrder: number }> = [
  { id: 'inbox', name: 'Posteingang', role: 'inbox', sortOrder: 10 },
  { id: 'drafts', name: 'Entwuerfe', role: 'drafts', sortOrder: 20 },
  { id: 'sent', name: 'Gesendet', role: 'sent', sortOrder: 30 },
  { id: 'trash', name: 'Papierkorb', role: 'trash', sortOrder: 40 },
];

const LAST_BRIDGE_SYNC = new Map<string, number>();
const INFLIGHT_BRIDGE_SYNC = new Map<string, Promise<void>>();
const BRIDGE_SYNC_INTERVAL_MS = 60_000;

export function resolvePublicOrigin(req: NextRequest): string {
  const fwdHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = fwdHost || req.headers.get('host')?.trim();
  const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();

  if (host && !host.startsWith('0.0.0.0')) {
    const proto = fwdProto || (req.url.startsWith('https://') ? 'https' : 'http');
    return `${proto}://${host}`;
  }

  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (appUrl && !appUrl.includes('0.0.0.0')) {
    return appUrl;
  }

  const u = new URL(req.url);
  if (u.hostname === '0.0.0.0') {
    return `${u.protocol}//127.0.0.1${u.port ? `:${u.port}` : ''}`;
  }
  return u.origin;
}

export async function authenticateJmapRequest(req: NextRequest): Promise<UserRecord | null> {
  const authHeader = (req.headers.get('authorization') || '').trim();
  const { users } = await getCollections();

  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    const userId = verifyJmapToken(token);
    if (userId) {
      const u = await users.findOne({ _id: userId, active: true });
      if (u) return u;
    }
  }

  if (authHeader.toLowerCase().startsWith('basic ')) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
      const sep = decoded.indexOf(':');
      if (sep >= 0) {
        const secret = decoded.slice(sep + 1).trim();
        const userId = verifyJmapToken(secret);
        if (userId) {
          const u = await users.findOne({ _id: userId, active: true });
          if (u) return u;
        }
      }
    } catch {
      // ignorieren
    }
  }

  return getCurrentUser();
}

export function buildJmapCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
    'Cache-Control': 'no-store',
  };
}

/**
 * Synchronisiert externe IMAP-Konten inkl. Anhaenge & Inline-Bilder als JMAP-Blobs.
 */
export async function syncExternalAccountsForBridge(userId: string, force = false): Promise<void> {
  const now = Date.now();
  const last = LAST_BRIDGE_SYNC.get(userId) || 0;
  if (!force && now - last < BRIDGE_SYNC_INTERVAL_MS) return;

  const existing = INFLIGHT_BRIDGE_SYNC.get(userId);
  if (existing) {
    await existing;
    return;
  }

  const job = (async () => {
    try {
      LAST_BRIDGE_SYNC.set(userId, Date.now());
      const { mailAccounts, mailMessages, mailBlobs } = await getCollections();
      const accounts = await mailAccounts.find({ ownerId: userId }).toArray();
      if (accounts.length === 0) return;

      for (const acc of accounts) {
        try {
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

          const syncIso = new Date().toISOString();
          for (const item of fetched) {
            const exists = await mailMessages.findOne({
              ownerId: userId,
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
                  ownerId: userId,
                  name: att.filename,
                  mimeType: att.mimeType,
                  size: att.content.length,
                  storageKey,
                  createdAt: syncIso,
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
                // Einzelnen fehlerhaften Anhang ueberspringen
              }
            }

            await mailMessages.insertOne({
              _id: crypto.randomUUID(),
              ownerId: userId,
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
              createdAt: syncIso,
            });
          }

          await mailAccounts.updateOne(
            { _id: acc._id },
            { $set: { lastSyncAt: syncIso, lastError: null, updatedAt: syncIso } }
          );
        } catch (accErr) {
          const msg = accErr instanceof Error ? accErr.message : 'IMAP-Bridge Fehler';
          await mailAccounts.updateOne({ _id: acc._id }, { $set: { lastError: msg } });
        }
      }
    } finally {
      INFLIGHT_BRIDGE_SYNC.delete(userId);
    }
  })();

  INFLIGHT_BRIDGE_SYNC.set(userId, job);
  await job;
}

export async function pushImapFlagChange(
  userId: string,
  msg: Pick<MailMessageRecord, 'accountId' | 'externalUid'>,
  changes: { read?: boolean; starred?: boolean; deleted?: boolean }
): Promise<void> {
  if (!msg.accountId || msg.accountId === 'local' || !msg.externalUid) return;
  try {
    const { mailAccounts } = await getCollections();
    const acc = await mailAccounts.findOne({ _id: msg.accountId, ownerId: userId });
    if (!acc) return;
    await syncImapMessageFlags(
      {
        host: acc.imapHost,
        port: acc.imapPort,
        tls: acc.imapTls,
        username: acc.username,
        password: decryptMailSecret(acc.encryptedPassword),
      },
      msg.externalUid,
      changes
    );
  } catch (err) {
    console.error('IMAP reverse flag sync failed:', err);
  }
}

export async function buildJmapSession(req: NextRequest, user: UserRecord) {
  const origin = resolvePublicOrigin(req);
  const { mailAccounts } = await getCollections();
  const defExt =
    (await mailAccounts.findOne({ ownerId: user._id, isDefault: true })) ||
    (await mailAccounts.findOne({ ownerId: user._id }));

  const accountEmail = defExt?.email || user.profile.email || getLocalMailAddress(user.username);
  const accountId = user._id;

  return {
    capabilities: {
      'urn:ietf:params:jmap:core': {
        maxSizeUpload: 25_000_000,
        maxConcurrentUpload: 4,
        maxSizeRequest: 10_000_000,
        maxConcurrentRequests: 4,
        maxCallsInRequest: 16,
        maxObjectsInGet: 256,
        maxObjectsInSet: 128,
        collationAlgorithms: ['i;ascii-casemap'],
      },
      'urn:ietf:params:jmap:mail': {
        maxMailboxesPerEmail: 1,
        maxMailboxDepth: 1,
        maxSizeMailboxName: 120,
        maxSizeAttachmentsPerEmail: 25_000_000,
        emailQuerySortOptions: ['receivedAt', 'sentAt', 'size'],
        mayCreateTopLevelMailbox: false,
      },
      'urn:ietf:params:jmap:submission': {
        maxDelayedSend: 0,
        submissionExtensions: {},
      },
    },
    accounts: {
      [accountId]: {
        name: accountEmail,
        isPersonal: true,
        isReadOnly: false,
        accountCapabilities: {
          'urn:ietf:params:jmap:mail': {},
          'urn:ietf:params:jmap:submission': {},
        },
      },
    },
    primaryAccounts: {
      'urn:ietf:params:jmap:mail': accountId,
      'urn:ietf:params:jmap:submission': accountId,
    },
    username: accountEmail,
    apiUrl: `${origin}/api/jmap`,
    downloadUrl: `${origin}/api/jmap/download/{blobId}?name={name}&type={type}`,
    uploadUrl: `${origin}/api/jmap/upload/{accountId}`,
    eventSourceUrl: `${origin}/api/jmap?events=1`,
    state: 'hr-v3',
  };
}

function toJmapEmail(msg: MailMessageRecord) {
  const keywords: Record<string, boolean> = {};
  if (msg.read) keywords['$seen'] = true;
  if (msg.starred) keywords['$flagged'] = true;
  if (msg.folder === 'drafts') keywords['$draft'] = true;

  const textPartId = '1';
  const htmlPartId = '2';

  const jmapAttachments = (msg.attachments || []).map((att, idx) => ({
    partId: `att-${idx + 1}`,
    blobId: att.blobId || att.nodeId,
    size: att.size || 0,
    name: att.name,
    type: att.mimeType || 'application/octet-stream',
    cid: att.cid || null,
    disposition: att.cid ? 'inline' : 'attachment',
  }));

  const regularCount = jmapAttachments.filter((a) => !a.cid).length;
  const totalAttSize = jmapAttachments.reduce((acc, a) => acc + (a.size || 0), 0);

  return {
    id: msg._id,
    blobId: msg._id,
    threadId: msg._id,
    mailboxIds: { [msg.folder]: true },
    keywords,
    size:
      Buffer.byteLength(msg.bodyText || '', 'utf8') +
      Buffer.byteLength(msg.bodyHtml || '', 'utf8') +
      totalAttSize,
    receivedAt: msg.sentAt || msg.createdAt,
    sentAt: msg.sentAt || msg.createdAt,
    messageId: msg.messageIdHeader ? [msg.messageIdHeader.replace(/^<|>$/g, '')] : [msg._id],
    from: [{ name: msg.fromName || msg.fromAddress, email: msg.fromAddress }],
    to: (msg.toAddresses || []).map((a) => ({ name: null, email: a })),
    cc: (msg.ccAddresses || []).map((a) => ({ name: null, email: a })),
    bcc: [],
    replyTo: [{ name: msg.fromName || msg.fromAddress, email: msg.fromAddress }],
    subject: msg.subject || '(Kein Betreff)',
    preview: (msg.bodyText || '').replace(/\s+/g, ' ').slice(0, 200),
    hasAttachment: regularCount > 0,
    textBody: [{ partId: textPartId, type: 'text/plain' }],
    htmlBody: msg.bodyHtml ? [{ partId: htmlPartId, type: 'text/html' }] : [],
    attachments: jmapAttachments,
    bodyValues: {
      [textPartId]: { value: msg.bodyText || '', isEncodingProblem: false, isTruncated: false },
      ...(msg.bodyHtml
        ? { [htmlPartId]: { value: msg.bodyHtml, isEncodingProblem: false, isTruncated: false } }
        : {}),
    },
  };
}

function stripTagsSimple(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

export async function dispatchJmapMethod(
  method: string,
  args: Record<string, unknown>,
  callId: string,
  user: UserRecord
): Promise<[string, Record<string, unknown>, string]> {
  const accountId = user._id;
  const { mailMessages, users, mailAccounts, mailBlobs, mailIdentities, nodes } = await getCollections();
  const state = `st-${Date.now()}`;

  if (method === 'Mailbox/get') {
    await syncExternalAccountsForBridge(user._id);

    const allMsgs = await mailMessages.find({ ownerId: user._id }).toArray();
    const list = MAILBOX_DEFS.map((mb) => {
      const inBox = allMsgs.filter((m) => m.folder === mb.id);
      const unread = inBox.filter((m) => !m.read).length;
      return {
        id: mb.id,
        name: mb.name,
        parentId: null,
        role: mb.role,
        sortOrder: mb.sortOrder,
        totalEmails: inBox.length,
        unreadEmails: unread,
        totalThreads: inBox.length,
        unreadThreads: unread,
        myRights: {
          mayReadItems: true,
          mayAddItems: true,
          mayRemoveItems: true,
          maySetSeen: true,
          maySetKeywords: true,
          mayCreateChild: false,
          mayRename: false,
          mayDelete: false,
          maySubmit: true,
        },
        isSubscribed: true,
      };
    });
    const ids = Array.isArray(args.ids) ? (args.ids as string[]) : null;
    const filtered = ids ? list.filter((m) => ids.includes(m.id)) : list;
    return ['Mailbox/get', { accountId, state, list: filtered, notFound: [] }, callId];
  }

  if (method === 'Mailbox/query') {
    return [
      'Mailbox/query',
      {
        accountId,
        queryState: state,
        canCalculateChanges: false,
        position: 0,
        ids: MAILBOX_DEFS.map((m) => m.id),
        total: MAILBOX_DEFS.length,
      },
      callId,
    ];
  }

  if (method === 'Mailbox/changes' || method === 'Email/changes' || method === 'Identity/changes') {
    return [
      method,
      {
        accountId,
        oldState: String(args.sinceState || state),
        newState: state,
        hasMoreChanges: false,
        created: [],
        updated: [],
        destroyed: [],
      },
      callId,
    ];
  }

  if (method === 'Email/query') {
    await syncExternalAccountsForBridge(user._id);

    const filter = (args.filter && typeof args.filter === 'object' ? args.filter : {}) as Record<string, unknown>;
    const mongoFilter: Record<string, unknown> = { ownerId: user._id };
    if (typeof filter.inMailbox === 'string') mongoFilter.folder = filter.inMailbox;
    if (typeof filter.text === 'string' && filter.text.trim()) {
      const re = filter.text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      mongoFilter.$or = [
        { subject: { $regex: re, $options: 'i' } },
        { bodyText: { $regex: re, $options: 'i' } },
        { fromAddress: { $regex: re, $options: 'i' } },
      ];
    }
    const limit = Math.min(200, Math.max(1, Number(args.limit || 50)));
    const position = Math.max(0, Number(args.position || 0));
    const list = await mailMessages
      .find(mongoFilter)
      .sort({ sentAt: -1 })
      .skip(position)
      .limit(limit)
      .toArray();
    const total = await mailMessages.countDocuments(mongoFilter);
    return [
      'Email/query',
      { accountId, queryState: state, canCalculateChanges: false, position, ids: list.map((m) => m._id), total },
      callId,
    ];
  }

  if (method === 'Email/get') {
    const ids = Array.isArray(args.ids) ? (args.ids as string[]) : null;
    const found = ids
      ? await mailMessages.find({ ownerId: user._id, _id: { $in: ids } }).toArray()
      : await mailMessages.find({ ownerId: user._id }).sort({ sentAt: -1 }).limit(100).toArray();
    const foundSet = new Set(found.map((m) => m._id));
    const notFound = ids ? ids.filter((id) => !foundSet.has(id)) : [];
    return ['Email/get', { accountId, state, list: found.map(toJmapEmail), notFound }, callId];
  }

  if (method === 'Thread/get') {
    const ids = Array.isArray(args.ids) ? (args.ids as string[]) : [];
    return [
      'Thread/get',
      { accountId, state, list: ids.map((id) => ({ id, emailIds: [id] })), notFound: [] },
      callId,
    ];
  }

  if (method === 'Identity/get') {
    const localAddr = getLocalMailAddress(user.username);
    const [extAccounts, savedPrefs] = await Promise.all([
      mailAccounts.find({ ownerId: user._id }).toArray(),
      mailIdentities.find({ ownerId: user._id }).toArray(),
    ]);
    const prefMap = new Map(savedPrefs.map((p) => [p.identityId, p]));

    const identities = [
      ...extAccounts.map((acc) => {
        const pref = prefMap.get(acc._id);
        return {
          id: acc._id,
          name: pref?.name || acc.displayName || user.profile.displayName || user.username,
          email: acc.email,
          replyTo: null,
          bcc: null,
          textSignature: pref?.textSignature || '',
          htmlSignature: pref?.htmlSignature || '',
          mayDelete: false,
        };
      }),
      (() => {
        const pref = prefMap.get('local');
        return {
          id: 'local',
          name: pref?.name || user.profile.displayName || user.username,
          email: localAddr,
          replyTo: null,
          bcc: null,
          textSignature: pref?.textSignature || '',
          htmlSignature: pref?.htmlSignature || '',
          mayDelete: false,
        };
      })(),
    ];
    return ['Identity/get', { accountId, state, list: identities, notFound: [] }, callId];
  }

  if (method === 'Identity/set') {
    const updated: Record<string, null> = {};
    if (args.update && typeof args.update === 'object') {
      const now = new Date().toISOString();
      for (const [identityId, patch] of Object.entries(args.update as Record<string, Record<string, unknown>>)) {
        const docId = `${user._id}:${identityId}`;
        const existing = await mailIdentities.findOne({ _id: docId });
        const nextRec = {
          _id: docId,
          ownerId: user._id,
          identityId,
          name: typeof patch.name === 'string' ? patch.name : existing?.name || user.profile.displayName || user.username,
          textSignature: typeof patch.textSignature === 'string' ? patch.textSignature : existing?.textSignature || '',
          htmlSignature: typeof patch.htmlSignature === 'string' ? patch.htmlSignature : existing?.htmlSignature || '',
          updatedAt: now,
        };
        await mailIdentities.updateOne({ _id: docId }, { $set: nextRec }, { upsert: true });
        updated[identityId] = null;
      }
    }
    return ['Identity/set', { accountId, oldState: state, newState: state, created: {}, updated, destroyed: [] }, callId];
  }

  if (method === 'Email/set') {
    const created: Record<string, { id: string; blobId: string; threadId: string; size: number }> = {};
    const updated: Record<string, null> = {};
    const destroyed: string[] = [];

    if (args.create && typeof args.create === 'object') {
      const defExt =
        (await mailAccounts.findOne({ ownerId: user._id, isDefault: true })) ||
        (await mailAccounts.findOne({ ownerId: user._id }));

      for (const [cid, rawObj] of Object.entries(args.create as Record<string, Record<string, unknown>>)) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const mailboxIds = (rawObj.mailboxIds || {}) as Record<string, boolean>;
        const folder = (Object.keys(mailboxIds)[0] as MailFolder) || 'drafts';
        const toList = Array.isArray(rawObj.to)
          ? (rawObj.to as Array<{ email?: string }>).map((x) => String(x.email || '')).filter(Boolean)
          : [];
        const ccList = Array.isArray(rawObj.cc)
          ? (rawObj.cc as Array<{ email?: string }>).map((x) => String(x.email || '')).filter(Boolean)
          : [];

        // Text- & HTML-Body praezise aus JMAP bodyValues + textBody / htmlBody lesen!
        const bodyValues = (rawObj.bodyValues || {}) as Record<string, { value?: string }>;
        const textParts = Array.isArray(rawObj.textBody)
          ? (rawObj.textBody as Array<{ partId?: string; type?: string }>)
          : [];
        const htmlParts = Array.isArray(rawObj.htmlBody)
          ? (rawObj.htmlBody as Array<{ partId?: string; type?: string }>)
          : [];

        let bodyText = '';
        let bodyHtml: string | null = null;

        for (const tp of textParts) {
          if (tp.partId && bodyValues[tp.partId]?.value) {
            bodyText += (bodyText ? '\n' : '') + String(bodyValues[tp.partId].value);
          }
        }
        for (const hp of htmlParts) {
          if (hp.partId && bodyValues[hp.partId]?.value) {
            bodyHtml = (bodyHtml || '') + String(bodyValues[hp.partId].value);
          }
        }
        if (!bodyText && !bodyHtml) {
          const vals = Object.values(bodyValues).map((v) => String(v?.value || '')).filter(Boolean);
          if (vals.length > 0) {
            if (/<[a-z][\s\S]*>/i.test(vals[0])) {
              bodyHtml = vals[0];
              bodyText = stripTagsSimple(vals[0]);
            } else {
              bodyText = vals[0];
            }
          }
        }
        if (!bodyText && bodyHtml) {
          bodyText = stripTagsSimple(bodyHtml);
        }

        // Anhaenge & Inline-Signatur-Bilder (cid) aus rawObj.attachments & rawObj.bodyStructure einsammeln
        const rawAtts: Array<Record<string, unknown>> = [];
        if (Array.isArray(rawObj.attachments)) {
          for (const a of rawObj.attachments) {
            if (a && typeof a === 'object') rawAtts.push(a as Record<string, unknown>);
          }
        }
        // Manche Clients legen inline-CID-Bilder auch in bodyStructure.subParts ab
        const collectSubParts = (node: unknown) => {
          if (!node || typeof node !== 'object') return;
          const obj = node as Record<string, unknown>;
          if (typeof obj.blobId === 'string' && (obj.cid || obj.disposition === 'attachment' || obj.disposition === 'inline')) {
            if (!rawAtts.some((x) => x.blobId === obj.blobId)) rawAtts.push(obj);
          }
          if (Array.isArray(obj.subParts)) {
            for (const sub of obj.subParts) collectSubParts(sub);
          }
        };
        collectSubParts(rawObj.bodyStructure);

        const resolvedAtts: MailAttachmentRef[] = [];
        for (const a of rawAtts) {
          const blobId = typeof a.blobId === 'string' ? a.blobId : '';
          if (!blobId) continue;
          const blobRec = await mailBlobs.findOne({ _id: blobId, ownerId: user._id });
          const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim() : blobRec?.name || 'anhang.bin';
          const mimeType = typeof a.type === 'string' && a.type.trim() ? a.type.trim() : blobRec?.mimeType || 'application/octet-stream';
          const cidStr = typeof a.cid === 'string' && a.cid.trim() ? a.cid.trim().replace(/^<|>$/g, '') : null;
          resolvedAtts.push({
            nodeId: '',
            blobId,
            cid: cidStr,
            name,
            size: blobRec?.size || Number(a.size || 0),
            mimeType,
          });
        }

        const doc: MailMessageRecord = {
          _id: id,
          ownerId: user._id,
          folder: ['inbox', 'sent', 'drafts', 'trash'].includes(folder) ? folder : 'drafts',
          accountId: defExt ? defExt._id : 'local',
          fromAddress: defExt ? defExt.email : getLocalMailAddress(user.username),
          fromName: defExt?.displayName || user.profile.displayName || user.username,
          toAddresses: toList,
          ccAddresses: ccList,
          subject: String(rawObj.subject || '(Kein Betreff)'),
          bodyText,
          bodyHtml,
          attachments: resolvedAtts,
          read: true,
          starred: false,
          sentAt: now,
          createdAt: now,
        };
        await mailMessages.insertOne(doc);
        created[cid] = {
          id,
          blobId: id,
          threadId: id,
          size: Buffer.byteLength(bodyText, 'utf8') + Buffer.byteLength(bodyHtml || '', 'utf8'),
        };
      }
    }

    if (args.update && typeof args.update === 'object') {
      for (const [id, patch] of Object.entries(args.update as Record<string, Record<string, unknown>>)) {
        const existingMsg = await mailMessages.findOne({ _id: id, ownerId: user._id });
        if (!existingMsg) continue;

        const $set: Record<string, unknown> = {};
        const imapDelta: { read?: boolean; starred?: boolean; deleted?: boolean } = {};

        if ('keywords/$seen' in patch) {
          const v = Boolean(patch['keywords/$seen']);
          $set.read = v;
          imapDelta.read = v;
        }
        if ('keywords/$flagged' in patch) {
          const v = Boolean(patch['keywords/$flagged']);
          $set.starred = v;
          imapDelta.starred = v;
        }
        if (patch.keywords && typeof patch.keywords === 'object') {
          const kw = patch.keywords as Record<string, boolean>;
          $set.read = Boolean(kw['$seen']);
          $set.starred = Boolean(kw['$flagged']);
          imapDelta.read = Boolean(kw['$seen']);
          imapDelta.starred = Boolean(kw['$flagged']);
        }
        if (patch.mailboxIds && typeof patch.mailboxIds === 'object') {
          const firstBox = Object.keys(patch.mailboxIds as Record<string, boolean>)[0] as MailFolder | undefined;
          if (firstBox && ['inbox', 'sent', 'drafts', 'trash'].includes(firstBox)) {
            $set.folder = firstBox;
            if (firstBox === 'trash') imapDelta.deleted = true;
          }
        }
        if (Object.keys($set).length > 0) {
          await mailMessages.updateOne({ _id: id, ownerId: user._id }, { $set });
          void pushImapFlagChange(user._id, existingMsg, imapDelta);
        }
        updated[id] = null;
      }
    }

    if (Array.isArray(args.destroy)) {
      for (const id of args.destroy as string[]) {
        const existingMsg = await mailMessages.findOne({ _id: id, ownerId: user._id });
        if (existingMsg) {
          await mailMessages.deleteOne({ _id: id, ownerId: user._id });
          void pushImapFlagChange(user._id, existingMsg, { deleted: true });
        }
        destroyed.push(id);
      }
    }

    return ['Email/set', { accountId, oldState: state, newState: state, created, updated, destroyed }, callId];
  }

  if (method === 'EmailSubmission/set') {
    const created: Record<string, { id: string; sendAt: string }> = {};
    if (args.create && typeof args.create === 'object') {
      for (const [cid, rawObj] of Object.entries(args.create as Record<string, Record<string, unknown>>)) {
        const emailId = String(rawObj.emailId || '');
        const identityId = typeof rawObj.identityId === 'string' ? rawObj.identityId : '';
        const msg = await mailMessages.findOne({ _id: emailId, ownerId: user._id });
        if (msg) {
          const now = new Date().toISOString();
          await mailMessages.updateOne({ _id: msg._id }, { $set: { folder: 'sent', sentAt: now, read: true } });

          // Alle Anhaenge & Inline-Signatur-Bilder von Festplatte laden
          const smtpAttachments: SmtpAttachment[] = [];
          for (const att of msg.attachments || []) {
            try {
              let buf: Buffer | null = null;
              if (att.blobId) {
                const bRec = await mailBlobs.findOne({ _id: att.blobId, ownerId: user._id });
                if (bRec) buf = await readMailBlobBuffer(bRec.storageKey);
              } else if (att.nodeId) {
                const nRec = await nodes.findOne({ _id: att.nodeId });
                if (nRec?.storageKey) buf = await fs.readFile(getFileDiskPath(nRec.storageKey));
              }
              if (buf) {
                smtpAttachments.push({
                  filename: att.name,
                  mimeType: att.mimeType || 'application/octet-stream',
                  content: buf,
                  cid: att.cid || null,
                });
              }
            } catch {
              // Einzelnen Anhang ueberspringen
            }
          }

          const allRcpts = [...msg.toAddresses, ...msg.ccAddresses];
          const externalRcpts: string[] = [];

          for (const rcpt of allRcpts) {
            const cleaned = rcpt.trim().toLowerCase();
            const isLocalDomain = cleaned.endsWith('.local') || !cleaned.includes('@');
            if (isLocalDomain) {
              const handle = cleaned.split('@')[0];
              const target = await users.findOne({ active: true, username: handle });
              if (target) {
                // Blobs fuer lokalen Empfaenger kopieren, damit Download auch bei ihm klappt
                const recipientAtts: MailAttachmentRef[] = [];
                for (const att of msg.attachments || []) {
                  if (att.blobId) {
                    const origBlob = await mailBlobs.findOne({ _id: att.blobId, ownerId: user._id });
                    if (origBlob) {
                      const clonedBlobId = `blob_${crypto.randomUUID().replace(/-/g, '')}`;
                      await mailBlobs.insertOne({
                        ...origBlob,
                        _id: clonedBlobId,
                        ownerId: target._id,
                        createdAt: now,
                      });
                      recipientAtts.push({ ...att, blobId: clonedBlobId });
                      continue;
                    }
                  }
                  recipientAtts.push(att);
                }
                await mailMessages.insertOne({
                  ...msg,
                  _id: crypto.randomUUID(),
                  ownerId: target._id,
                  folder: 'inbox',
                  attachments: recipientAtts,
                  read: false,
                  starred: false,
                  sentAt: now,
                  createdAt: now,
                });
              }
            } else {
              externalRcpts.push(cleaned);
            }
          }

          if (externalRcpts.length > 0) {
            const chosenAcc =
              (identityId && identityId !== 'local'
                ? await mailAccounts.findOne({ _id: identityId, ownerId: user._id })
                : null) ||
              (await mailAccounts.findOne({ ownerId: user._id, isDefault: true })) ||
              (await mailAccounts.findOne({ ownerId: user._id }));

            if (chosenAcc) {
              await sendSmtpMail(
                {
                  host: chosenAcc.smtpHost,
                  port: chosenAcc.smtpPort,
                  secure: chosenAcc.smtpTls,
                  username: chosenAcc.username,
                  password: decryptMailSecret(chosenAcc.encryptedPassword),
                },
                {
                  fromAddress: chosenAcc.email,
                  fromName: chosenAcc.displayName || user.profile.displayName || user.username,
                  to: externalRcpts,
                  subject: msg.subject,
                  text: msg.bodyText,
                  html: msg.bodyHtml,
                  attachments: smtpAttachments,
                }
              );
            }
          }
          created[cid] = { id: crypto.randomUUID(), sendAt: now };
        }
      }
    }
    return ['EmailSubmission/set', { accountId, oldState: state, newState: state, created }, callId];
  }

  return ['error', { type: 'unknownMethod', description: `Nicht unterstuetzte JMAP-Methode: ${method}` }, callId];
}
