import net from 'net';
import tls from 'tls';
import crypto from 'crypto';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean; // true = Port 465 SSL/TLS, false = STARTTLS (Port 587)
  username: string;
  password: string;
}

export interface SmtpAttachment {
  filename: string;
  mimeType: string;
  content: Buffer;
  cid?: string | null; // Inline-Bild (z. B. Signatur-Grafik via cid:...)
}

export interface OutgoingSmtpMail {
  fromAddress: string;
  fromName: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html?: string | null;
  attachments?: SmtpAttachment[];
}

export interface ImapConfig {
  host: string;
  port: number;
  tls: boolean;
  username: string;
  password: string;
}

export interface FetchedImapAttachment {
  filename: string;
  mimeType: string;
  cid: string | null;
  content: Buffer;
}

export interface FetchedImapMessage {
  uid: number;
  messageIdHeader: string | null;
  fromAddress: string;
  fromName: string;
  toAddresses: string[];
  ccAddresses: string[];
  subject: string;
  bodyText: string;
  bodyHtml: string | null;
  attachments: FetchedImapAttachment[];
  read: boolean;
  starred: boolean;
  sentAt: string;
}

function encodeRfc2047(text: string): string {
  if (/^[\x20-\x7E]*$/.test(text)) return text;
  return `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;
}

function wrapBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

function dotStuff(raw: string): string {
  return raw.replace(/\r?\n/g, '\r\n').replace(/(^|\r\n)\./g, '$1..');
}

function buildTextOrAltBlock(text: string, html?: string | null): { contentTypeHeader: string; body: string } {
  const safeText = text || (html ? stripHtmlBasic(html) : '');
  const textPart =
    'Content-Type: text/plain; charset="utf-8"\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    wrapBase64(Buffer.from(safeText, 'utf8').toString('base64'));

  if (!html || !html.trim()) {
    return {
      contentTypeHeader: 'Content-Type: text/plain; charset="utf-8"\r\nContent-Transfer-Encoding: base64',
      body: wrapBase64(Buffer.from(safeText, 'utf8').toString('base64')),
    };
  }

  const altBoundary = `----HRAlt_${crypto.randomBytes(10).toString('hex')}`;
  const htmlPart =
    'Content-Type: text/html; charset="utf-8"\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    wrapBase64(Buffer.from(html, 'utf8').toString('base64'));

  return {
    contentTypeHeader: `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    body: `--${altBoundary}\r\n${textPart}\r\n--${altBoundary}\r\n${htmlPart}\r\n--${altBoundary}--`,
  };
}

function extractInlineDataImages(html: string): { html: string; inlineImages: SmtpAttachment[] } {
  const inlineImages: SmtpAttachment[] = [];
  const rewritten = html.replace(
    /src=(["'])data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([A-Za-z0-9+/=\s]+)/gi,
    (_full, quote: string, rawMime: string, b64: string) => {
      try {
        const mime = rawMime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : rawMime.toLowerCase();
        const ext = mime.split('/')[1] === 'jpeg' ? 'jpg' : mime.split('/')[1] || 'png';
        const buf = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
        if (buf.length === 0 || buf.length > 8 * 1024 * 1024) return _full;
        const cid = `hr-img-${crypto.randomBytes(6).toString('hex')}@hr-cloud.local`;
        inlineImages.push({
          filename: `inline-${inlineImages.length + 1}.${ext}`,
          mimeType: mime,
          content: buf,
          cid,
        });
        return `src=${quote}cid:${cid}${quote}`;
      } catch {
        return _full;
      }
    }
  );
  return { html: rewritten, inlineImages };
}

function buildRfc5322Message(mail: OutgoingSmtpMail): { raw: string; messageId: string } {
  const domain = mail.fromAddress.split('@')[1] || 'hr-cloud.local';
  const messageId = `<${crypto.randomUUID()}@${domain}>`;
  const fromHeader = mail.fromName
    ? `"${encodeRfc2047(mail.fromName.replace(/"/g, ''))}" <${mail.fromAddress}>`
    : `<${mail.fromAddress}>`;

  const headers: string[] = [
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `From: ${fromHeader}`,
    `To: ${mail.to.join(', ')}`,
  ];
  if (mail.cc && mail.cc.length > 0) {
    headers.push(`Cc: ${mail.cc.join(', ')}`);
  }
  headers.push(`Subject: ${encodeRfc2047(mail.subject || '(Kein Betreff)')}`);
  headers.push('MIME-Version: 1.0');

  let finalHtml = mail.html || null;
  const extractedInline: SmtpAttachment[] = [];
  if (finalHtml && finalHtml.includes('data:image/')) {
    const res = extractInlineDataImages(finalHtml);
    finalHtml = res.html;
    extractedInline.push(...res.inlineImages);
  }

  const allAtts = [...(mail.attachments || []), ...extractedInline];
  const inlineAtts = allAtts.filter((a) => Boolean(a.cid));
  const regularAtts = allAtts.filter((a) => !a.cid);

  let core = buildTextOrAltBlock(mail.text, finalHtml);

  // Eingebettete Bilder (z. B. Signatur-Grafik via cid:...) in multipart/related verpacken
  if (inlineAtts.length > 0) {
    const relBoundary = `----HRRel_${crypto.randomBytes(10).toString('hex')}`;
    const relParts: string[] = [`--${relBoundary}\r\n${core.contentTypeHeader}\r\n\r\n${core.body}`];
    for (const img of inlineAtts) {
      const safeName = img.filename.replace(/["\r\n]/g, '_');
      const cleanCid = String(img.cid).replace(/^<|>$/g, '');
      relParts.push(
        `--${relBoundary}\r\n` +
          `Content-Type: ${img.mimeType || 'image/png'}; name="${encodeRfc2047(safeName)}"\r\n` +
          `Content-ID: <${cleanCid}>\r\n` +
          `Content-Disposition: inline; filename="${encodeRfc2047(safeName)}"\r\n` +
          'Content-Transfer-Encoding: base64\r\n\r\n' +
          wrapBase64(img.content.toString('base64'))
      );
    }
    core = {
      contentTypeHeader: `Content-Type: multipart/related; boundary="${relBoundary}"`,
      body: `${relParts.join('\r\n')}\r\n--${relBoundary}--`,
    };
  }

  if (regularAtts.length === 0) {
    headers.push(core.contentTypeHeader);
    return { raw: `${headers.join('\r\n')}\r\n\r\n${core.body}\r\n`, messageId };
  }

  // Regulaere Dateianhaenge in aeusserem multipart/mixed verpacken
  const mixBoundary = `----HRMix_${crypto.randomBytes(10).toString('hex')}`;
  headers.push(`Content-Type: multipart/mixed; boundary="${mixBoundary}"`);

  const mixParts: string[] = [`--${mixBoundary}\r\n${core.contentTypeHeader}\r\n\r\n${core.body}`];
  for (const att of regularAtts) {
    const safeName = att.filename.replace(/["\r\n]/g, '_');
    mixParts.push(
      `--${mixBoundary}\r\n` +
        `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${encodeRfc2047(safeName)}"\r\n` +
        `Content-Disposition: attachment; filename="${encodeRfc2047(safeName)}"\r\n` +
        'Content-Transfer-Encoding: base64\r\n\r\n' +
        wrapBase64(att.content.toString('base64'))
    );
  }

  return {
    raw: `${headers.join('\r\n')}\r\n\r\n${mixParts.join('\r\n')}\r\n--${mixBoundary}--\r\n`,
    messageId,
  };
}

class LineSocket {
  private buf = '';
  private queue: string[] = [];
  private waiters: Array<{ resolve: (line: string) => void; reject: (err: Error) => void }> = [];
  private closedErr: Error | null = null;

  constructor(public socket: net.Socket | tls.TLSSocket) {
    this.attach(socket);
  }

  attach(sock: net.Socket | tls.TLSSocket) {
    this.socket = sock;
    this.buf = '';
    sock.setTimeout(18_000);
    sock.on('data', (chunk: Buffer) => {
      this.buf += chunk.toString('latin1');
      let idx: number;
      while ((idx = this.buf.indexOf('\n')) !== -1) {
        const line = this.buf.slice(0, idx).replace(/\r$/, '');
        this.buf = this.buf.slice(idx + 1);
        const w = this.waiters.shift();
        if (w) w.resolve(line);
        else this.queue.push(line);
      }
    });
    sock.on('timeout', () => this.fail(new Error('Zeitueberschreitung bei Mailserver-Verbindung (18s).')));
    sock.on('error', (err) => this.fail(err));
    sock.on('close', () => this.fail(new Error('Verbindung zum Mailserver wurde geschlossen.')));
  }

  private fail(err: Error) {
    if (!this.closedErr) this.closedErr = err;
    while (this.waiters.length > 0) {
      const w = this.waiters.shift()!;
      w.reject(err);
    }
  }

  readLine(): Promise<string> {
    if (this.queue.length > 0) return Promise.resolve(this.queue.shift()!);
    if (this.closedErr) return Promise.reject(this.closedErr);
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
    });
  }

  write(data: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.write(data, 'latin1', (err) => (err ? reject(err) : resolve()));
    });
  }

  close() {
    try {
      this.socket.destroy();
    } catch {
      // ignore
    }
  }
}

async function readSmtpReply(ls: LineSocket): Promise<{ code: number; lines: string[] }> {
  const lines: string[] = [];
  while (true) {
    const line = await ls.readLine();
    lines.push(line);
    if (line.length >= 4 && /^\d{3} /.test(line)) {
      return { code: Number(line.slice(0, 3)), lines };
    }
    if (line.length === 3 && /^\d{3}$/.test(line)) {
      return { code: Number(line), lines };
    }
  }
}

function connectRawSocket(host: string, port: number, useTls: boolean): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const onErr = (err: Error) => reject(err);
    if (useTls) {
      const sock = tls.connect({ host, port, servername: host, rejectUnauthorized: true }, () => {
        sock.off('error', onErr);
        resolve(sock);
      });
      sock.once('error', onErr);
    } else {
      const sock = net.connect({ host, port }, () => {
        sock.off('error', onErr);
        resolve(sock);
      });
      sock.once('error', onErr);
    }
  });
}

async function smtpConnectAndAuth(cfg: SmtpConfig): Promise<LineSocket> {
  const implicitTls = cfg.secure || cfg.port === 465;
  const sock = await connectRawSocket(cfg.host, cfg.port, implicitTls);
  const ls = new LineSocket(sock);

  try {
    const greet = await readSmtpReply(ls);
    if (greet.code >= 400) throw new Error(`SMTP-Begruessung fehlgeschlagen: ${greet.lines.join(' ')}`);

    await ls.write('EHLO hr-modular-cloud.local\r\n');
    let ehlo = await readSmtpReply(ls);
    if (ehlo.code >= 400) throw new Error(`SMTP EHLO fehlgeschlagen: ${ehlo.lines.join(' ')}`);

    if (!implicitTls && ehlo.lines.some((l) => l.toUpperCase().includes('STARTTLS'))) {
      await ls.write('STARTTLS\r\n');
      const st = await readSmtpReply(ls);
      if (st.code !== 220) throw new Error(`SMTP STARTTLS abgelehnt: ${st.lines.join(' ')}`);

      sock.removeAllListeners('data');
      sock.removeAllListeners('timeout');
      sock.removeAllListeners('error');
      sock.removeAllListeners('close');

      const upgraded = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const t = tls.connect(
          { socket: sock as net.Socket, servername: cfg.host, rejectUnauthorized: true },
          () => resolve(t)
        );
        t.once('error', reject);
      });
      ls.attach(upgraded);

      await ls.write('EHLO hr-modular-cloud.local\r\n');
      ehlo = await readSmtpReply(ls);
      if (ehlo.code >= 400) throw new Error('SMTP EHLO nach STARTTLS fehlgeschlagen');
    }

    const authPlain = Buffer.from(`\u0000${cfg.username}\u0000${cfg.password}`, 'utf8').toString('base64');
    await ls.write(`AUTH PLAIN ${authPlain}\r\n`);
    const authRes = await readSmtpReply(ls);
    if (authRes.code !== 235) {
      await ls.write('AUTH LOGIN\r\n');
      const r1 = await readSmtpReply(ls);
      if (r1.code !== 334) {
        throw new Error(`SMTP-Anmeldung abgelehnt (${authRes.lines.join(' ')}). Benutzername/App-Passwort pruefen.`);
      }
      await ls.write(`${Buffer.from(cfg.username, 'utf8').toString('base64')}\r\n`);
      const r2 = await readSmtpReply(ls);
      if (r2.code !== 334) throw new Error('SMTP Benutzername abgelehnt.');
      await ls.write(`${Buffer.from(cfg.password, 'utf8').toString('base64')}\r\n`);
      const r3 = await readSmtpReply(ls);
      if (r3.code !== 235) throw new Error(`SMTP-Passwort abgelehnt: ${r3.lines.join(' ')}`);
    }

    return ls;
  } catch (err) {
    ls.close();
    throw err;
  }
}

export async function sendSmtpMail(cfg: SmtpConfig, mail: OutgoingSmtpMail): Promise<{ messageId: string }> {
  const ls = await smtpConnectAndAuth(cfg);
  try {
    await ls.write(`MAIL FROM:<${mail.fromAddress}>\r\n`);
    const mf = await readSmtpReply(ls);
    if (mf.code >= 400) throw new Error(`MAIL FROM abgelehnt: ${mf.lines.join(' ')}`);

    const recipients = Array.from(new Set([...mail.to, ...(mail.cc || []), ...(mail.bcc || [])]));
    for (const rcpt of recipients) {
      await ls.write(`RCPT TO:<${rcpt}>\r\n`);
      const rt = await readSmtpReply(ls);
      if (rt.code >= 400) throw new Error(`Empfaenger ${rcpt} abgelehnt: ${rt.lines.join(' ')}`);
    }

    await ls.write('DATA\r\n');
    const dt = await readSmtpReply(ls);
    if (dt.code !== 354) throw new Error(`SMTP DATA abgelehnt: ${dt.lines.join(' ')}`);

    const { raw, messageId } = buildRfc5322Message(mail);
    await ls.write(`${dotStuff(raw)}\r\n.\r\n`);
    const done = await readSmtpReply(ls);
    if (done.code >= 400) throw new Error(`SMTP-Versand fehlgeschlagen: ${done.lines.join(' ')}`);

    await ls.write('QUIT\r\n').catch(() => {});
    return { messageId };
  } finally {
    ls.close();
  }
}

/* ============================================================================
   Pure Node.js IMAPS Client (RFC 3501 over TLS) + Reverse Flag Sync
   ============================================================================ */

class ImapClient {
  private buf: Buffer = Buffer.alloc(0);
  private waiters: Array<() => void> = [];
  private err: Error | null = null;
  private tagNum = 0;

  constructor(private socket: net.Socket | tls.TLSSocket) {
    socket.setTimeout(22_000);
    socket.on('data', (chunk: Buffer) => {
      this.buf = Buffer.concat([this.buf, chunk]);
      const list = this.waiters.splice(0);
      for (const fn of list) fn();
    });
    socket.on('timeout', () => this.fail(new Error('IMAP-Zeitueberschreitung (22s).')));
    socket.on('error', (e) => this.fail(e));
    socket.on('close', () => this.fail(new Error('IMAP-Verbindung geschlossen.')));
  }

  private fail(e: Error) {
    if (!this.err) this.err = e;
    const list = this.waiters.splice(0);
    for (const fn of list) fn();
  }

  private waitMore(): Promise<void> {
    if (this.err) return Promise.reject(this.err);
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  async readLineRaw(): Promise<string> {
    while (true) {
      const idx = this.buf.indexOf('\n');
      if (idx !== -1) {
        const line = this.buf.subarray(0, idx).toString('latin1').replace(/\r$/, '');
        this.buf = this.buf.subarray(idx + 1);
        return line;
      }
      await this.waitMore();
    }
  }

  async readExactBytes(n: number): Promise<Buffer> {
    while (this.buf.length < n) {
      await this.waitMore();
    }
    const out = Buffer.from(this.buf.subarray(0, n));
    this.buf = this.buf.subarray(n);
    return out;
  }

  async readGreeting(): Promise<string> {
    const line = await this.readLineRaw();
    if (!line.startsWith('* OK') && !line.startsWith('* PREAUTH')) {
      throw new Error(`Unerwartete IMAP-Antwort: ${line}`);
    }
    return line;
  }

  async command(cmd: string): Promise<{ lines: string[]; literals: Buffer[] }> {
    const tag = `A${String(++this.tagNum).padStart(4, '0')}`;
    await new Promise<void>((resolve, reject) => {
      this.socket.write(`${tag} ${cmd}\r\n`, 'latin1', (e) => (e ? reject(e) : resolve()));
    });

    const lines: string[] = [];
    const literals: Buffer[] = [];
    while (true) {
      const line = await this.readLineRaw();
      if (line.startsWith(`${tag} `)) {
        const rest = line.slice(tag.length + 1);
        if (!rest.toUpperCase().startsWith('OK')) {
          throw new Error(`IMAP Fehler (${cmd.split(' ')[0]}): ${rest}`);
        }
        return { lines, literals };
      }
      lines.push(line);
      const litMatch = line.match(/\{(\d+)\}$/);
      if (litMatch) {
        const len = Number(litMatch[1]);
        if (len > 0 && len < 20 * 1024 * 1024) {
          literals.push(await this.readExactBytes(len));
        }
      }
    }
  }

  close() {
    try {
      this.socket.destroy();
    } catch {
      // ignore
    }
  }
}

function imapQuote(str: string): string {
  return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function decodeRfc2047Word(input: string): string {
  return input.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, charset: string, enc: string, text: string) => {
    try {
      let bytes: Buffer;
      if (enc.toUpperCase() === 'B') {
        bytes = Buffer.from(text, 'base64');
      } else {
        const cleaned = text.replace(/_/g, ' ');
        const out: number[] = [];
        for (let i = 0; i < cleaned.length; i++) {
          if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
            out.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
            i += 2;
          } else {
            out.push(cleaned.charCodeAt(i));
          }
        }
        bytes = Buffer.from(out);
      }
      const cs = charset.toLowerCase();
      if (cs.includes('iso-8859') || cs.includes('latin1') || cs.includes('windows-1252')) {
        return bytes.toString('latin1');
      }
      return bytes.toString('utf8');
    } catch {
      return text;
    }
  });
}

function decodeQuotedPrintable(raw: string, isLatin1 = false): string {
  const unfolded = raw.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (unfolded[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(unfolded.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(bytes).toString(isLatin1 ? 'latin1' : 'utf8');
}

function decodeTransferBytes(body: string, encoding: string): Buffer {
  const enc = encoding.toLowerCase().trim();
  if (enc === 'base64') {
    return Buffer.from(body.replace(/\s+/g, ''), 'base64');
  }
  if (enc === 'quoted-printable') {
    const unfolded = body.replace(/=\r?\n/g, '');
    const bytes: number[] = [];
    for (let i = 0; i < unfolded.length; i++) {
      if (unfolded[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
        bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(unfolded.charCodeAt(i) & 0xff);
      }
    }
    return Buffer.from(bytes);
  }
  return Buffer.from(body, 'latin1');
}

function decodeTransferBody(body: string, encoding: string, charset: string): string {
  const enc = encoding.toLowerCase().trim();
  const isLatin1 = /iso-8859|latin1|windows-1252/i.test(charset);
  if (enc === 'base64') {
    const buf = Buffer.from(body.replace(/\s+/g, ''), 'base64');
    return buf.toString(isLatin1 ? 'latin1' : 'utf8');
  }
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintable(body, isLatin1);
  }
  return isLatin1 ? Buffer.from(body, 'latin1').toString('latin1') : Buffer.from(body, 'latin1').toString('utf8');
}

function parseHeaders(headerBlock: string): Record<string, string> {
  const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, ' ');
  const map: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (!map[key]) map[key] = val;
  }
  return map;
}

function parseAddressField(raw: string): { name: string; address: string } {
  const decoded = decodeRfc2047Word(raw || '').trim();
  const m = decoded.match(/^(.*?)<([^>]+)>$/);
  if (m) {
    return { name: m[1].replace(/^["'\s]+|["'\s]+$/g, ''), address: m[2].trim() };
  }
  const emailMatch = decoded.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return { name: '', address: emailMatch ? emailMatch[0] : decoded };
}

function parseAddressList(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => parseAddressField(part).address)
    .filter((a) => a.includes('@'));
}

function stripHtmlBasic(html: string): string {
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

function extractMimeParts(rawLatin1: string): {
  text: string;
  html: string | null;
  attachments: FetchedImapAttachment[];
} {
  const sepIdx = rawLatin1.search(/\r?\n\r?\n/);
  if (sepIdx === -1) return { text: rawLatin1.trim(), html: null, attachments: [] };
  const hdrs = parseHeaders(rawLatin1.slice(0, sepIdx));
  const body = rawLatin1.slice(sepIdx).replace(/^\r?\n\r?\n/, '');
  const ct = hdrs['content-type'] || 'text/plain; charset=utf-8';
  const cd = hdrs['content-disposition'] || '';
  const cte = hdrs['content-transfer-encoding'] || '7bit';
  const cidRaw = hdrs['content-id'] || '';
  const mimeType = ct.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
  const charsetMatch = ct.match(/charset=["']?([^;"'\s]+)/i);
  const charset = charsetMatch ? charsetMatch[1] : 'utf-8';

  if (mimeType.startsWith('multipart/')) {
    const bMatch = ct.match(/boundary=["']?([^;"'\r\n]+)/i);
    if (bMatch) {
      const boundary = bMatch[1].replace(/["']$/, '').trim();
      const parts = body.split(`--${boundary}`);
      let textFound = '';
      let htmlFound: string | null = null;
      const attachments: FetchedImapAttachment[] = [];
      for (const p of parts) {
        const trimmed = p.trim();
        if (!trimmed || trimmed === '--') continue;
        const sub = extractMimeParts(p.replace(/^\r?\n/, ''));
        if (!textFound && sub.text) textFound = sub.text;
        if (!htmlFound && sub.html) htmlFound = sub.html;
        if (sub.attachments.length > 0 && attachments.length < 10) {
          attachments.push(...sub.attachments);
        }
      }
      return {
        text: textFound || (htmlFound ? stripHtmlBasic(htmlFound) : ''),
        html: htmlFound,
        attachments: attachments.slice(0, 10),
      };
    }
  }

  const fnMatch =
    cd.match(/filename\*?=(?:UTF-8''|["'])?([^;"'\r\n]+)/i) ||
    ct.match(/name=["']?([^;"'\r\n]+)/i);
  const hasFilename = Boolean(fnMatch?.[1]);
  const isAttachmentDisp = /^attachment/i.test(cd.trim());
  const isInlineAsset = Boolean(cidRaw) && !mimeType.startsWith('text/');

  if (isAttachmentDisp || isInlineAsset || (hasFilename && !mimeType.startsWith('text/'))) {
    const decodedBytes = decodeTransferBytes(body, cte);
    if (decodedBytes.length > 0 && decodedBytes.length <= 10 * 1024 * 1024) {
      const rawName = fnMatch?.[1] ? decodeRfc2047Word(fnMatch[1].replace(/["']$/g, '').trim()) : `anhang.${mimeType.split('/')[1] || 'bin'}`;
      return {
        text: '',
        html: null,
        attachments: [
          {
            filename: rawName,
            mimeType,
            cid: cidRaw ? cidRaw.replace(/^<|>$/g, '').trim() : null,
            content: decodedBytes,
          },
        ],
      };
    }
    return { text: '', html: null, attachments: [] };
  }

  const decoded = decodeTransferBody(body, cte, charset);
  if (mimeType === 'text/html') {
    return { text: stripHtmlBasic(decoded), html: decoded, attachments: [] };
  }
  if (mimeType === 'text/plain' || !mimeType.includes('/')) {
    return { text: decoded, html: null, attachments: [] };
  }
  return { text: '', html: null, attachments: [] };
}

export async function fetchImapInbox(cfg: ImapConfig, limit = 25): Promise<FetchedImapMessage[]> {
  const sock = await connectRawSocket(cfg.host, cfg.port, cfg.tls || cfg.port === 993);
  const client = new ImapClient(sock);

  try {
    await client.readGreeting();
    await client.command(`LOGIN ${imapQuote(cfg.username)} ${imapQuote(cfg.password)}`);
    const sel = await client.command('SELECT "INBOX"');

    let exists = 0;
    for (const line of sel.lines) {
      const m = line.match(/^\*\s+(\d+)\s+EXISTS/i);
      if (m) exists = Number(m[1]);
    }
    if (exists === 0) {
      await client.command('LOGOUT').catch(() => {});
      return [];
    }

    const start = Math.max(1, exists - limit + 1);
    const metaRes = await client.command(`FETCH ${start}:${exists} (UID FLAGS)`);
    const uidMeta: Array<{ uid: number; read: boolean; starred: boolean }> = [];
    for (const line of metaRes.lines) {
      const uidM = line.match(/UID\s+(\d+)/i);
      if (!uidM) continue;
      const flagsM = line.match(/FLAGS\s+\(([^)]*)\)/i);
      const flags = flagsM ? flagsM[1] : '';
      uidMeta.push({
        uid: Number(uidM[1]),
        read: /\\Seen/i.test(flags),
        starred: /\\Flagged/i.test(flags),
      });
    }

    uidMeta.sort((a, b) => b.uid - a.uid);

    const out: FetchedImapMessage[] = [];
    for (const item of uidMeta.slice(0, limit)) {
      try {
        const res = await client.command(`UID FETCH ${item.uid} (BODY.PEEK[])`);
        const rawBuf = res.literals[0];
        if (!rawBuf) continue;
        const rawStr = rawBuf.toString('latin1');
        const sepIdx = rawStr.search(/\r?\n\r?\n/);
        const hdrs = parseHeaders(sepIdx >= 0 ? rawStr.slice(0, sepIdx) : rawStr);
        const from = parseAddressField(hdrs['from'] || '');
        const toAddresses = parseAddressList(hdrs['to'] || '');
        const ccAddresses = parseAddressList(hdrs['cc'] || '');
        const subject = decodeRfc2047Word(hdrs['subject'] || '(Kein Betreff)').trim();
        const parsedDate = hdrs['date'] ? new Date(hdrs['date']) : new Date();
        const sentAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
        const parsedParts = extractMimeParts(rawStr);

        out.push({
          uid: item.uid,
          messageIdHeader: hdrs['message-id'] || null,
          fromAddress: from.address || cfg.username,
          fromName: from.name || from.address || 'Unbekannt',
          toAddresses: toAddresses.length > 0 ? toAddresses : [cfg.username],
          ccAddresses,
          subject,
          bodyText: parsedParts.text.slice(0, 120_000),
          bodyHtml: parsedParts.html ? parsedParts.html.slice(0, 200_000) : null,
          attachments: parsedParts.attachments,
          read: item.read,
          starred: item.starred,
          sentAt,
        });
      } catch {
        // Einzelne defekte Nachricht ueberspringen
      }
    }

    await client.command('LOGOUT').catch(() => {});
    return out;
  } finally {
    client.close();
  }
}

/**
 * Schreibt Gelesen-/Stern-/Loesch-Status (\\Seen, \\Flagged, \\Deleted) ueber IMAP
 * direkt auf den externen Mailserver (z. B. imap.mail.de) zurueck.
 */
export async function syncImapMessageFlags(
  cfg: ImapConfig,
  uid: number,
  changes: { read?: boolean; starred?: boolean; deleted?: boolean }
): Promise<void> {
  if (!uid || uid <= 0) return;
  const sock = await connectRawSocket(cfg.host, cfg.port, cfg.tls || cfg.port === 993);
  const client = new ImapClient(sock);

  try {
    await client.readGreeting();
    await client.command(`LOGIN ${imapQuote(cfg.username)} ${imapQuote(cfg.password)}`);
    await client.command('SELECT "INBOX"');

    if (changes.read === true) {
      await client.command(`UID STORE ${uid} +FLAGS.SILENT (\\Seen)`);
    } else if (changes.read === false) {
      await client.command(`UID STORE ${uid} -FLAGS.SILENT (\\Seen)`);
    }

    if (changes.starred === true) {
      await client.command(`UID STORE ${uid} +FLAGS.SILENT (\\Flagged)`);
    } else if (changes.starred === false) {
      await client.command(`UID STORE ${uid} -FLAGS.SILENT (\\Flagged)`);
    }

    if (changes.deleted === true) {
      await client.command(`UID STORE ${uid} +FLAGS.SILENT (\\Deleted)`);
      await client.command('EXPUNGE').catch(() => {});
    }

    await client.command('LOGOUT').catch(() => {});
  } finally {
    client.close();
  }
}

export async function testMailConnection(imapCfg: ImapConfig, smtpCfg: SmtpConfig): Promise<{
  imapOk: boolean;
  smtpOk: boolean;
  imapMessage: string;
  smtpMessage: string;
}> {
  let imapOk = false;
  let smtpOk = false;
  let imapMessage = '';
  let smtpMessage = '';

  try {
    const sock = await connectRawSocket(imapCfg.host, imapCfg.port, imapCfg.tls || imapCfg.port === 993);
    const client = new ImapClient(sock);
    try {
      await client.readGreeting();
      await client.command(`LOGIN ${imapQuote(imapCfg.username)} ${imapQuote(imapCfg.password)}`);
      await client.command('SELECT "INBOX"');
      await client.command('LOGOUT').catch(() => {});
      imapOk = true;
      imapMessage = 'IMAP-Login erfolgreich';
    } finally {
      client.close();
    }
  } catch (err) {
    imapMessage = err instanceof Error ? err.message : 'IMAP-Verbindung fehlgeschlagen';
  }

  try {
    const ls = await smtpConnectAndAuth(smtpCfg);
    await ls.write('QUIT\r\n').catch(() => {});
    ls.close();
    smtpOk = true;
    smtpMessage = 'SMTP-Login erfolgreich';
  } catch (err) {
    smtpMessage = err instanceof Error ? err.message : 'SMTP-Verbindung fehlgeschlagen';
  }

  return { imapOk, smtpOk, imapMessage, smtpMessage };
}
