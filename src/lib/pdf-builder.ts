/**
 * Reiner, abhaengigkeitsfreier PDF-1.4-Generator fuer gescannte JPEG-Seiten.
 * Laeuft direkt im Smartphone-Browser und erzeugt standardkonforme A4-PDFs
 * (automatisch Hoch- oder Querformat je Seite) ohne externe Bibliotheken.
 */

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const PAGE_MARGIN_PT = 16;

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function buildPdfFromJpegs(pages: PdfJpegPage[]): Uint8Array {
  if (!pages || pages.length === 0) {
    throw new Error('Mindestens eine gescannte Seite fuer PDF erforderlich.');
  }

  // Objektnummern:
  // 1 = Catalog
  // 2 = Pages
  // Fuer jede Seite i (0..N-1):
  //   pageObjId    = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId   = 5 + i * 3
  const pageObjIds: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(3 + i * 3);
  }

  const totalObjects = 2 + pages.length * 3;
  const chunks: Uint8Array[] = [];
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  let cursor = 0;

  const pushChunk = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };

  // PDF Header mit Binaer-Kommentar (empfohlen laut PDF-Spec)
  pushChunk(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // 1: Catalog
  offsets[1] = cursor;
  pushChunk(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));

  // 2: Pages
  offsets[2] = cursor;
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  pushChunk(
    asciiBytes(
      `2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [ ${kidsStr} ] >>\nendobj\n`
    )
  );

  // Seiten + Content-Streams + Bild-Objekte
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;

    const imgW = Math.max(1, Math.round(page.width));
    const imgH = Math.max(1, Math.round(page.height));
    const isLandscape = imgW > imgH * 1.12;

    const pageW = isLandscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
    const pageH = isLandscape ? A4_WIDTH_PT : A4_HEIGHT_PT;

    const availW = pageW - PAGE_MARGIN_PT * 2;
    const availH = pageH - PAGE_MARGIN_PT * 2;
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;

    // Page Object
    offsets[pageObjId] = cursor;
    pushChunk(
      asciiBytes(
        `${pageObjId} 0 obj\n` +
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
          `/Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\n` +
          `endobj\n`
      )
    );

    // Content Stream (bildet das JPEG skaliert und zentriert auf A4 ab)
    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
    const contentBytes = asciiBytes(contentStream);
    offsets[contentObjId] = cursor;
    pushChunk(
      asciiBytes(
        `${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`
      )
    );
    pushChunk(contentBytes);
    pushChunk(asciiBytes('endstream\nendobj\n'));

    // Image XObject (DCTDecode = direktes JPEG ohne Qualitaetsverlust)
    offsets[imageObjId] = cursor;
    pushChunk(
      asciiBytes(
        `${imageObjId} 0 obj\n` +
          `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\n` +
          `stream\n`
      )
    );
    pushChunk(page.jpegBytes);
    pushChunk(asciiBytes('\nendstream\nendobj\n'));
  }

  // Cross-Reference Table (xref)
  const xrefOffset = cursor;
  let xrefStr = `xref\n0 ${totalObjects + 1}\n`;
  xrefStr += '0000000000 65535 f \n';
  for (let id = 1; id <= totalObjects; id++) {
    xrefStr += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pushChunk(asciiBytes(xrefStr));

  // Trailer
  pushChunk(
    asciiBytes(
      `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    )
  );

  return concatChunks(chunks);
}
