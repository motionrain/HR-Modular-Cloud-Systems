/**
 * Reiner, offline-faehiger ISO/IEC 18004 QR-Code-Generator (Byte-Modus, ECC Level L, Version 1–6).
 * Keine externen Pakete, keine externen Bild-APIs — 100 % datensouveraen im Browser/Server.
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if ((x & 0x100) !== 0) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenPoly(deg: number): number[] {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGenPoly(ecLen);
  const rem = new Array<number>(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) {
        rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return rem;
}

interface QrVersionDef {
  size: number;
  totalDataCw: number;
  ecPerBlock: number;
  numBlocks: number;
  align: number[];
}

const VERSIONS_L: QrVersionDef[] = [
  { size: 21, totalDataCw: 19, ecPerBlock: 7, numBlocks: 1, align: [] },
  { size: 25, totalDataCw: 34, ecPerBlock: 10, numBlocks: 1, align: [6, 18] },
  { size: 29, totalDataCw: 55, ecPerBlock: 15, numBlocks: 1, align: [6, 22] },
  { size: 33, totalDataCw: 80, ecPerBlock: 20, numBlocks: 1, align: [6, 26] },
  { size: 37, totalDataCw: 108, ecPerBlock: 26, numBlocks: 1, align: [6, 30] },
  { size: 41, totalDataCw: 136, ecPerBlock: 18, numBlocks: 2, align: [6, 34] },
];

export function generateQrMatrix(text: string): number[][] {
  const raw = new TextEncoder().encode(text);
  const ver = VERSIONS_L.find((v) => raw.length <= v.totalDataCw - 2);
  if (!ver) {
    throw new Error('Text fuer QR-Code ist zu lang (max. 134 Bytes).');
  }

  const { size, totalDataCw, ecPerBlock, numBlocks, align } = ver;
  const bits: number[] = [];
  const pushBits = (val: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(raw.length, 8);
  for (const b of raw) pushBits(b, 8);

  const remBits = totalDataCw * 8 - bits.length;
  pushBits(0, Math.min(4, remBits));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let k = 0; k < 8; k++) byte = (byte << 1) | bits[i + k];
    dataCw.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < totalDataCw) {
    dataCw.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const blkSize = Math.floor(totalDataCw / numBlocks);
  const blocks: number[][] = [];
  for (let b = 0; b < numBlocks; b++) {
    blocks.push(dataCw.slice(b * blkSize, (b + 1) * blkSize));
  }
  const ecBlocks = blocks.map((blk) => rsRemainder(blk, ecPerBlock));

  const codewords: number[] = [];
  for (let i = 0; i < blkSize; i++) {
    for (const blk of blocks) codewords.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) codewords.push(ec[i]);
  }

  const modules: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const isFunc: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = true;
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r >= 0 && r < size && c >= 0 && c < size) {
          const dark =
            dr >= 0 &&
            dr <= 6 &&
            dc >= 0 &&
            dc <= 6 &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  for (const r0 of align) {
    for (const c0 of align) {
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  const cwBits: number[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) cwBits.push((cw >> i) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  let col = size - 1;
  while (col > 0) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (let dx = 0; dx <= 1; dx++) {
        const c = col - dx;
        if (!isFunc[r][c]) {
          let val = bitIdx < cwBits.length ? cwBits[bitIdx] : 0;
          bitIdx += 1;
          if ((r + c) % 2 === 0) val ^= 1; // Mask 0
          modules[r][c] = val;
        }
      }
    }
    col -= 2;
    upward = !upward;
  }

  // Format Info: ECC Level L (01) + Mask 0 (000)
  const fmtData = (0b01 << 3) | 0b000;
  let rem = fmtData << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem & (1 << (i + 10))) !== 0) rem ^= 0x537 << i;
  }
  const fmtBits = ((fmtData << 10) | rem) ^ 0x5412;

  for (let i = 0; i < 6; i++) modules[i][8] = (fmtBits >> i) & 1;
  modules[7][8] = (fmtBits >> 6) & 1;
  modules[8][8] = (fmtBits >> 7) & 1;
  modules[8][7] = (fmtBits >> 8) & 1;
  for (let i = 9; i < 15; i++) modules[8][14 - i] = (fmtBits >> i) & 1;

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (fmtBits >> i) & 1;
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (fmtBits >> i) & 1;

  return modules;
}
