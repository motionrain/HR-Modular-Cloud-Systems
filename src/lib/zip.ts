import fs from 'fs';
import fsp from 'fs/promises';
import zlib from 'zlib';

export interface ZipInputEntry {
  /** Relativer Pfad innerhalb des ZIP-Archivs (immer mit '/' getrennt) */
  name: string;
  /** Dateiinhalt als Buffer/String ODER Pfad auf der Festplatte */
  data?: Buffer | string;
  filePath?: string;
  /** true = unkomprimiert speichern (z. B. fuer ODF-mimetype oder bereits komprimierte Dateien) */
  store?: boolean;
  /** Optionaler Zeitstempel */
  mtime?: Date;
}

export interface ParsedZipEntry {
  name: string;
  data: Buffer;
  size: number;
  compressedSize: number;
  crc32: number;
  isDirectory: boolean;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dateToDos(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

export function normalizeZipEntryName(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((p) => p !== '' && p !== '.');
  if (parts.some((p) => p === '..')) {
    throw new Error(`Unsicherer ZIP-Pfad abgelehnt: ${raw}`);
  }
  const joined = parts.join('/');
  return raw.endsWith('/') && joined ? `${joined}/` : joined;
}

function encodeLocalAndCentral(
  entryName: string,
  rawData: Buffer,
  store: boolean,
  mtime: Date,
  offset: number
): { localHeader: Buffer; payload: Buffer; centralHeader: Buffer } {
  const nameBuf = Buffer.from(entryName, 'utf-8');
  const crc = computeCrc32(rawData);
  const isDir = entryName.endsWith('/');
  const useStore = store || isDir || rawData.length === 0;
  const payload = useStore ? rawData : zlib.deflateRawSync(rawData, { level: 6 });
  const method = useStore ? 0 : 8;
  const flags = 0x0800; // UTF-8 Dateinamen
  const { dosTime, dosDate } = dateToDos(mtime);

  // Local File Header (30 bytes + filename)
  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4); // Version needed 2.0
  localHeader.writeUInt16LE(flags, 6);
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt16LE(dosTime, 10);
  localHeader.writeUInt16LE(dosDate, 12);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(payload.length >>> 0, 18);
  localHeader.writeUInt32LE(rawData.length >>> 0, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  // Central Directory Header (46 bytes + filename)
  const centralHeader = Buffer.alloc(46 + nameBuf.length);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4); // Version made by
  centralHeader.writeUInt16LE(20, 6); // Version needed
  centralHeader.writeUInt16LE(flags, 8);
  centralHeader.writeUInt16LE(method, 10);
  centralHeader.writeUInt16LE(dosTime, 12);
  centralHeader.writeUInt16LE(dosDate, 14);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(payload.length >>> 0, 20);
  centralHeader.writeUInt32LE(rawData.length >>> 0, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30); // extra length
  centralHeader.writeUInt16LE(0, 32); // comment length
  centralHeader.writeUInt16LE(0, 34); // disk number
  centralHeader.writeUInt16LE(0, 36); // internal attrs
  centralHeader.writeUInt32LE(isDir ? 0x10 : 0, 38); // external attrs
  centralHeader.writeUInt32LE(offset >>> 0, 42);
  nameBuf.copy(centralHeader, 46);

  return { localHeader, payload, centralHeader };
}

function buildEocd(entryCount: number, centralDirSize: number, centralDirOffset: number): Buffer {
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entryCount & 0xffff, 8);
  eocd.writeUInt16LE(entryCount & 0xffff, 10);
  eocd.writeUInt32LE(centralDirSize >>> 0, 12);
  eocd.writeUInt32LE(centralDirOffset >>> 0, 16);
  eocd.writeUInt16LE(0, 20);
  return eocd;
}

/**
 * Erstellt ein vollstaendiges ZIP-Archiv als Buffer im Speicher (ideal fuer DOCX/XLSX/ODF/PPTX & kleine Downloads).
 */
export function createZipBuffer(entries: ZipInputEntry[]): Buffer {
  const chunks: Buffer[] = [];
  const centralHeaders: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = normalizeZipEntryName(entry.name);
    if (!safeName) continue;
    let rawData: Buffer;
    if (entry.filePath) {
      rawData = fs.readFileSync(entry.filePath);
    } else if (typeof entry.data === 'string') {
      rawData = Buffer.from(entry.data, 'utf-8');
    } else if (entry.data) {
      rawData = entry.data;
    } else {
      rawData = Buffer.alloc(0);
    }

    const { localHeader, payload, centralHeader } = encodeLocalAndCentral(
      safeName,
      rawData,
      Boolean(entry.store),
      entry.mtime || new Date(),
      offset
    );

    chunks.push(localHeader, payload);
    centralHeaders.push(centralHeader);
    offset += localHeader.length + payload.length;
  }

  const centralDirOffset = offset;
  let centralDirSize = 0;
  for (const ch of centralHeaders) {
    chunks.push(ch);
    centralDirSize += ch.length;
  }

  chunks.push(buildEocd(centralHeaders.length, centralDirSize, centralDirOffset));
  return Buffer.concat(chunks);
}

/**
 * Schreibt ein ZIP-Archiv speicherschonend Eintrag fuer Eintrag direkt auf die Festplatte (ideal fuer Cloud-Backups).
 */
export async function writeZipToFile(
  outputPath: string,
  entries: ZipInputEntry[]
): Promise<{ bytes: number; entryCount: number }> {
  const fh = await fsp.open(outputPath, 'w');
  const centralHeaders: Buffer[] = [];
  let offset = 0;

  try {
    for (const entry of entries) {
      const safeName = normalizeZipEntryName(entry.name);
      if (!safeName) continue;

      let rawData: Buffer;
      let mtime = entry.mtime || new Date();
      if (entry.filePath) {
        const st = await fsp.stat(entry.filePath);
        mtime = st.mtime;
        rawData = await fsp.readFile(entry.filePath);
      } else if (typeof entry.data === 'string') {
        rawData = Buffer.from(entry.data, 'utf-8');
      } else if (entry.data) {
        rawData = entry.data;
      } else {
        rawData = Buffer.alloc(0);
      }

      const { localHeader, payload, centralHeader } = encodeLocalAndCentral(
        safeName,
        rawData,
        Boolean(entry.store),
        mtime,
        offset
      );

      await fh.write(localHeader);
      if (payload.length > 0) {
        await fh.write(payload);
      }
      centralHeaders.push(centralHeader);
      offset += localHeader.length + payload.length;
    }

    const centralDirOffset = offset;
    let centralDirSize = 0;
    for (const ch of centralHeaders) {
      await fh.write(ch);
      centralDirSize += ch.length;
    }

    const eocd = buildEocd(centralHeaders.length, centralDirSize, centralDirOffset);
    await fh.write(eocd);
    offset += centralDirSize + eocd.length;

    return { bytes: offset, entryCount: centralHeaders.length };
  } finally {
    await fh.close();
  }
}

/**
 * Liest & verifiziert alle Eintraege eines ZIP-Archivs (Store & Deflate + CRC32 + ZIP-Slip-Schutz).
 */
export function parseZipBuffer(buf: Buffer): Map<string, ParsedZipEntry> {
  if (buf.length < 22) {
    throw new Error('Ungueltige ZIP-Datei (zu klein).');
  }

  // End of Central Directory (EOCD) rueckwaerts suchen
  const minPos = Math.max(0, buf.length - 65557);
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) {
    throw new Error('Kein gueltiges ZIP-Archiv (EOCD-Signatur nicht gefunden).');
  }

  const totalEntries = buf.readUInt16LE(eocdPos + 10);
  const centralDirSize = buf.readUInt32LE(eocdPos + 12);
  const centralDirOffset = buf.readUInt32LE(eocdPos + 16);

  if (centralDirOffset + centralDirSize > buf.length) {
    throw new Error('ZIP-Archiv ist beschaedigt oder unvollstaendig.');
  }

  const result = new Map<string, ParsedZipEntry>();
  let pos = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('ZIP Central Directory beschaedigt.');
    }

    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);

    const rawName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf-8');
    pos += 46 + nameLen + extraLen + commentLen;

    const safeName = normalizeZipEntryName(rawName);
    if (!safeName) continue;
    const isDirectory = safeName.endsWith('/');

    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Lokaler ZIP-Header fuer "${safeName}" ungueltig.`);
    }

    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > buf.length) {
      throw new Error(`Datenbereich fuer "${safeName}" ueberschreitet Dateigroesse.`);
    }

    const compressedSlice = buf.subarray(dataStart, dataEnd);
    let data: Buffer;
    if (isDirectory) {
      data = Buffer.alloc(0);
    } else if (method === 0) {
      data = Buffer.from(compressedSlice);
    } else if (method === 8) {
      data = zlib.inflateRawSync(compressedSlice);
    } else {
      throw new Error(`Nicht unterstuetzte ZIP-Kompressionsmethode (${method}) fuer "${safeName}".`);
    }

    if (!isDirectory) {
      const actualCrc = computeCrc32(data);
      if (actualCrc !== expectedCrc) {
        throw new Error(`CRC32-Pruefsummenfehler bei "${safeName}" — Backup-Datei beschaedigt.`);
      }
    }

    result.set(safeName, {
      name: safeName,
      data,
      size: uncompressedSize,
      compressedSize,
      crc32: expectedCrc,
      isDirectory,
    });
  }

  return result;
}

export async function readZipFromFile(filePath: string): Promise<Map<string, ParsedZipEntry>> {
  const buf = await fsp.readFile(filePath);
  return parseZipBuffer(buf);
}

/**
 * Liest gezielt nur eine kleine Einzeldatei (z. B. manifest.json) aus einem ZIP-Archiv auf Disk,
 * ohne riesige Dateien im Archiv zu entpacken.
 */
export async function readSingleEntryFromZipFile(
  filePath: string,
  targetEntryName: string
): Promise<Buffer | null> {
  const st = await fsp.stat(filePath);
  if (st.size < 22) return null;

  const fh = await fsp.open(filePath, 'r');
  try {
    const tailSize = Math.min(st.size, 65557);
    const tailBuf = Buffer.alloc(tailSize);
    await fh.read(tailBuf, 0, tailSize, st.size - tailSize);

    let eocdInTail = -1;
    for (let i = tailSize - 22; i >= 0; i--) {
      if (tailBuf.readUInt32LE(i) === 0x06054b50) {
        eocdInTail = i;
        break;
      }
    }
    if (eocdInTail === -1) return null;

    const totalEntries = tailBuf.readUInt16LE(eocdInTail + 10);
    const centralDirSize = tailBuf.readUInt32LE(eocdInTail + 12);
    const centralDirOffset = tailBuf.readUInt32LE(eocdInTail + 16);
    if (centralDirOffset + centralDirSize > st.size) return null;

    const cdBuf = Buffer.alloc(centralDirSize);
    await fh.read(cdBuf, 0, centralDirSize, centralDirOffset);

    let pos = 0;
    const normalizedTarget = normalizeZipEntryName(targetEntryName);

    for (let i = 0; i < totalEntries; i++) {
      if (pos + 46 > cdBuf.length || cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
      const method = cdBuf.readUInt16LE(pos + 10);
      const compressedSize = cdBuf.readUInt32LE(pos + 20);
      const nameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);
      const rawName = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf-8');
      pos += 46 + nameLen + extraLen + commentLen;

      if (normalizeZipEntryName(rawName) !== normalizedTarget) continue;

      const lhBuf = Buffer.alloc(30);
      await fh.read(lhBuf, 0, 30, localHeaderOffset);
      if (lhBuf.readUInt32LE(0) !== 0x04034b50) return null;
      const lhNameLen = lhBuf.readUInt16LE(26);
      const lhExtraLen = lhBuf.readUInt16LE(28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;

      const compBuf = Buffer.alloc(compressedSize);
      await fh.read(compBuf, 0, compressedSize, dataStart);
      if (method === 0) return compBuf;
      if (method === 8) return zlib.inflateRawSync(compBuf);
      return null;
    }
    return null;
  } finally {
    await fh.close();
  }
}
