import crypto from 'crypto';
import * as webpushNs from 'web-push';
import { getCollections, getDb } from '@/lib/db';
import { ModuleId, PushSubscriptionRecord } from '@/types';

const VAPID_DOC_ID = 'web_push_vapid';

interface StoredVapidDoc {
  _id: 'web_push_vapid';
  publicKey: string;
  privateKey: string;
  subject: string;
  createdAt: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  tag?: string;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  forceShow?: boolean;
  badgeCount?: number;
  data?: {
    targetModule?: ModuleId | null;
    targetEventId?: string | null;
    targetChannelId?: string | null;
  };
}

declare global {
  // eslint-disable-next-line no-var
  var _hrVapidCache: { publicKey: string; privateKey: string; subject: string } | undefined;
}

type WebPushClientLike = {
  sendNotification: typeof webpushNs.sendNotification;
};

function getWebPushClient(): WebPushClientLike {
  const ns = webpushNs as unknown as {
    default?: Partial<WebPushClientLike>;
    sendNotification?: typeof webpushNs.sendNotification;
  };
  if (ns.default && typeof ns.default.sendNotification === 'function') {
    return ns.default as WebPushClientLike;
  }
  if (typeof ns.sendNotification === 'function') {
    return ns as WebPushClientLike;
  }
  throw new Error('Das Paket "web-push" konnte nicht geladen werden (npm install web-push pruefen).');
}

/** Erzeugt gueltige P-256 VAPID-Schluessel rein ueber Node.js crypto (kein CJS/Webpack-Problem!) */
function generateNativeVapidKeys(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const pub = ecdh.getPublicKey(undefined, 'uncompressed'); // exakt 65 Bytes (0x04 || X || Y)
  let priv = ecdh.getPrivateKey();
  if (priv.length < 32) {
    const padded = Buffer.alloc(32, 0);
    priv.copy(padded, 32 - priv.length);
    priv = padded;
  }
  return {
    publicKey: pub.toString('base64url'),
    privateKey: priv.toString('base64url'),
  };
}

function isValidVapidPair(pub?: string, priv?: string): boolean {
  if (!pub || !priv) return false;
  try {
    const pubBuf = Buffer.from(pub, 'base64url');
    const privBuf = Buffer.from(priv, 'base64url');
    return pubBuf.length === 65 && pubBuf[0] === 0x04 && privBuf.length === 32;
  } catch {
    return false;
  }
}

function resolveDefaultVapidSubject(): string {
  const fromEnv = (process.env.VAPID_SUBJECT || '').trim();
  if (fromEnv && (fromEnv.startsWith('mailto:') || fromEnv.startsWith('https://'))) {
    return fromEnv;
  }
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl.startsWith('https://') && !appUrl.includes('localhost')) {
    return appUrl;
  }
  return 'mailto:admin@ponycloud.info';
}

export async function getOrCreateVapidConfig(): Promise<{
  publicKey: string;
  privateKey: string;
  subject: string;
}> {
  if (global._hrVapidCache && isValidVapidPair(global._hrVapidCache.publicKey, global._hrVapidCache.privateKey)) {
    return global._hrVapidCache;
  }

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (isValidVapidPair(envPub, envPriv)) {
    const cfg = {
      publicKey: envPub,
      privateKey: envPriv,
      subject: resolveDefaultVapidSubject(),
    };
    global._hrVapidCache = cfg;
    return cfg;
  }

  const db = await getDb();
  const col = db.collection<StoredVapidDoc>('system_settings');
  const existing = await col.findOne({ _id: VAPID_DOC_ID });
  if (existing && isValidVapidPair(existing.publicKey, existing.privateKey)) {
    const cfg = {
      publicKey: existing.publicKey,
      privateKey: existing.privateKey,
      subject: existing.subject || resolveDefaultVapidSubject(),
    };
    global._hrVapidCache = cfg;
    return cfg;
  }

  const generated = generateNativeVapidKeys();
  const subject = resolveDefaultVapidSubject();
  const doc: StoredVapidDoc = {
    _id: VAPID_DOC_ID,
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
    createdAt: new Date().toISOString(),
  };

  await col.replaceOne({ _id: VAPID_DOC_ID }, doc, { upsert: true });

  const cfg = { publicKey: doc.publicKey, privateKey: doc.privateKey, subject: doc.subject };
  global._hrVapidCache = cfg;
  return cfg;
}

export async function getVapidPublicKey(): Promise<string> {
  const cfg = await getOrCreateVapidConfig();
  return cfg.publicKey;
}

export async function sendWebPushToSubscription(
  sub: Pick<PushSubscriptionRecord, '_id' | 'endpoint' | 'keys'>,
  payload: WebPushPayload
): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  try {
    const vapid = await getOrCreateVapidConfig();
    const client = getWebPushClient();
    const jsonPayload = JSON.stringify({
      title: payload.title.trim().slice(0, 120),
      body: payload.body.trim().slice(0, 260),
      tag: payload.tag || 'hr-cloud-push',
      forceShow: Boolean(payload.forceShow),
      badgeCount: payload.badgeCount,
      data: payload.data || {},
    });

    await client.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
        },
      },
      jsonPayload,
      {
        TTL: 60 * 60 * 12,
        urgency: payload.urgency || 'normal',
        vapidDetails: {
          subject: vapid.subject,
          publicKey: vapid.publicKey,
          privateKey: vapid.privateKey,
        },
      }
    );

    const { pushSubscriptions } = await getCollections();
    void pushSubscriptions.updateOne(
      { _id: sub._id },
      { $set: { lastSuccessAt: new Date().toISOString() } }
    );
    return { ok: true };
  } catch (err) {
    const statusCode = (err as { statusCode?: number })?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      try {
        const { pushSubscriptions } = await getCollections();
        await pushSubscriptions.deleteOne({ endpoint: sub.endpoint });
      } catch {
        // ignorieren
      }
      return { ok: false, expired: true, error: `Abgelaufen (${statusCode})` };
    }
    const msg = err instanceof Error ? err.message : 'Push-Versand fehlgeschlagen';
    console.error('sendWebPushToSubscription error:', statusCode || '', msg);
    return { ok: false, error: msg };
  }
}

export async function sendWebPushToUsers(
  recipientUserIds: string[],
  payload: WebPushPayload
): Promise<void> {
  const uniqueIds = Array.from(new Set(recipientUserIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  try {
    const { users, pushSubscriptions } = await getCollections();

    const eligibleUsers = await users
      .find(
        {
          _id: { $in: uniqueIds },
          active: true,
          'profile.status': { $ne: 'dnd' },
        },
        { projection: { _id: 1 } }
      )
      .toArray();

    const allowedIds = eligibleUsers.map((u) => u._id);
    if (allowedIds.length === 0) return;

    const subs = await pushSubscriptions
      .find({ userId: { $in: allowedIds } })
      .toArray();
    if (subs.length === 0) return;

    await Promise.allSettled(
      subs.map((sub) => sendWebPushToSubscription(sub, payload))
    );
  } catch (err) {
    console.error('sendWebPushToUsers error:', err);
  }
}

export function detectDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) {
    const m = ua.match(/Android[^;]*;\s*([^;)]+)/i);
    const model = m?.[1]?.replace(/Build\/.*$/i, '').trim();
    return model && model.length <= 36 ? `Android (${model})` : 'Android Smartphone';
  }
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux PC';
  return 'Browser-Gerät';
}
