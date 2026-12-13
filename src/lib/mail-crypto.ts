import crypto from 'crypto';

function getKeyMaterial(): Buffer {
  const secret =
    process.env.JWT_SECRET ||
    'dev-fallback-secret-bitte-in-env-local-ersetzen-123456';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptMailSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKeyMaterial(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptMailSecret(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) throw new Error('Ungueltiges verschluesseltes Passwort');
  const iv = Buffer.from(parts[0], 'base64url');
  const tag = Buffer.from(parts[1], 'base64url');
  const enc = Buffer.from(parts[2], 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKeyMaterial(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}

/**
 * Erzeugt ein kompaktes, signiertes JMAP-Bearer-Token fuer MailCraft WebAssembly.
 * Format: hrmc_<userIdB64>.<hmacHex24>
 */
export function createJmapToken(userId: string): string {
  const uidB64 = Buffer.from(userId, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getKeyMaterial())
    .update(`jmap:${uidB64}`)
    .digest('hex')
    .slice(0, 32);
  return `hrmc_${uidB64}.${sig}`;
}

export function verifyJmapToken(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed.startsWith('hrmc_')) return null;
  const rest = trimmed.slice(5);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;
  const uidB64 = rest.slice(0, dotIdx);
  const sig = rest.slice(dotIdx + 1);
  const expected = crypto
    .createHmac('sha256', getKeyMaterial())
    .update(`jmap:${uidB64}`)
    .digest('hex')
    .slice(0, 32);
  if (sig.length !== expected.length) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) return null;
  try {
    return Buffer.from(uidB64, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

export function getLocalMailAddress(username: string): string {
  const domain = (process.env.CLOUD_MAIL_DOMAIN || 'hr-cloud.local').trim().toLowerCase();
  return `${username.trim().toLowerCase()}@${domain}`;
}
