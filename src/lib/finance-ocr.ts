import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { promisify } from 'util';
import { getCollections } from '@/lib/db';
import { DEFAULT_PONY_NAMES, SKR42_PONY_CATEGORIES } from '@/lib/finance';
import {
  EffectiveFinanceOcrRuntimeConfig,
  getFinanceOcrRuntimeConfig,
  isLocalOpenAiBaseUrl,
  probeLocalOcrBinaries,
} from '@/lib/finance-ocr-settings';
import {
  FinanceAccountRecord,
  FinanceCostCenterRecord,
  FinanceEntryRecord,
  FinanceEntryStatus,
  FinanceEntryType,
  FinanceOcrDuplicateMatch,
  FinanceOcrEngineUsed,
  FinanceOcrExtractedData,
  FinanceOcrMathCheck,
  FinanceOcrVatSplitItem,
  FinancePaymentMethod,
  FinanceSphere,
} from '@/types';

const execFileAsync = promisify(execFile);

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffDaysAbs(aYmd: string, bYmd: string): number {
  const a = new Date(`${aYmd}T12:00:00`).getTime();
  const b = new Date(`${bYmd}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
  return Math.abs(Math.round((a - b) / 86_400_000));
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

const GERMAN_MONTHS: Record<string, string> = {
  januar: '01',
  jan: '01',
  februar: '02',
  feb: '02',
  maerz: '03',
  märz: '03',
  mrz: '03',
  april: '04',
  apr: '04',
  mai: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  august: '08',
  aug: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  okt: '10',
  november: '11',
  nov: '11',
  dezember: '12',
  dez: '12',
};

function parseGermanDateString(raw: string): string | null {
  const s = raw.trim();
  // YYYY-MM-DD
  let m = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) {
    const [, y, mo, d] = m;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo}-${d}`;
    }
  }
  // YYYYMMDD (ZUGFeRD format 102)
  m = s.match(/^(20\d{2})(\d{2})(\d{2})$/);
  if (m) {
    const [, y, mo, d] = m;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo}-${d}`;
    }
  }
  // DD.MM.YYYY or DD.MM.YY
  m = s.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2}|\d{2})\b/);
  if (m) {
    const day = Number(m[1]);
    const mon = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (year >= 2015 && year <= 2035 && mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // DD. Monat YYYY
  m = s.match(/\b(\d{1,2})\.?\s+([A-Za-zÄÖÜäöüß]{3,12})\s+(20\d{2})\b/);
  if (m) {
    const day = Number(m[1]);
    const monKey = m[2].toLowerCase().replace(/\.$/, '');
    const mon = GERMAN_MONTHS[monKey];
    const year = Number(m[3]);
    if (mon && day >= 1 && day <= 31 && year >= 2015 && year <= 2035) {
      return `${year}-${mon}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function parseAmountToken(raw: string): number | null {
  let clean = raw.replace(/\s+/g, '').replace(/[€$]/g, '').replace(/EUR/gi, '').trim();
  if (!clean) return null;
  if (/^-?\d{1,3}(\.\d{3})+,\d{2}$/.test(clean)) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d{1,2}$/.test(clean)) {
    clean = clean.replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+\.\d{2}$/.test(clean)) {
    clean = clean.replace(/,/g, '');
  } else if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) {
    return null;
  }
  const n = Math.abs(Number(clean));
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return roundMoney(n);
}

function extractAmountsFromLine(line: string): number[] {
  const matches = line.match(/(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}/g) || [];
  const nums: number[] = [];
  for (const tok of matches) {
    const v = parseAmountToken(tok);
    if (v !== null) nums.push(v);
  }
  return nums;
}

function normalizeVendorKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\b(gmbh|ug|ag|kg|ohg|gbr|e\.?\s*v\.?|co\.?|inh\.?|dr\.?|med\.?|vet\.?)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

interface KeywordCategoryRule {
  code: string;
  keywords: string[];
}

const KEYWORD_CATEGORY_RULES: KeywordCategoryRule[] = [
  {
    code: '61000',
    keywords: [
      'heu', 'stroh', 'futter', 'pferdefutter', 'muesli', 'müsli', 'hafer', 'einstreu',
      'späne', 'spaene', 'pellets', 'mineralfutter', 'raiffeisen', 'landhandel', 'baywa',
      'zg raiffeisen', 'futtermittel', 'leckerli', 'karotten', 'moehren', 'möhren',
    ],
  },
  {
    code: '61100',
    keywords: [
      'tierarzt', 'tierärzt', 'tierklinik', 'pferdeklinik', 'impfung', 'wurmkur',
      'medikament', 'vet', 'veterinär', 'veterinaer', 'apotheke', 'arznei', 'blutbild',
      'zahnbehandlung', 'pferdezahn', 'osteo', 'physiotherapie',
    ],
  },
  {
    code: '61150',
    keywords: [
      'hufschmied', 'hufpflege', 'hufbearbeitung', 'hufeisen', 'beschlag', 'barhu',
      'huforthop', 'schmied',
    ],
  },
  {
    code: '61200',
    keywords: [
      'sattel', 'halfter', 'decke', 'trensen', 'trense', 'reitausrüstung', 'reitausruestung',
      'loesdau', 'krämer', 'kraemer', 'reitsport', 'putzzeug', 'strick', 'gamaschen',
      'schabracke', 'longe', 'peitsche',
    ],
  },
  {
    code: '63000',
    keywords: [
      'pacht', 'stallmiete', 'miete', 'strom', 'wasser', 'abwasser', 'stadtwerke',
      'energiedienst', 'enbw', 'nebenkosten', 'grundsteuer', 'abfall', 'müll', 'muell',
    ],
  },
  {
    code: '63200',
    keywords: [
      'zaun', 'weidezaun', 'litze', 'pfahl', 'pfosten', 'reitplatz', 'reparatur',
      'baumarkt', 'obi', 'hornbach', 'bauhaus', 'toom', 'hagebau', 'werkzeug', 'schrauben',
      'holz', 'kies', 'sand', 'handwerker', 'elektriker', 'traktor', 'diesel', 'tankstelle',
      'aral', 'shell', 'esso', 'jet', 'avia',
    ],
  },
  {
    code: '64000',
    keywords: [
      'versicherung', 'haftpflicht', 'tierhalterhaftpflicht', 'allianz', 'huk', 'ergo',
      'r+v', 'ruv', 'axa', 'devk', 'berufsgenossenschaft', 'bg ',
    ],
  },
  {
    code: '64200',
    keywords: [
      'verband', 'reitsportverband', 'fn ', 'landessportbund', 'badischer sportbund',
      'gebühr', 'gebuehr', 'gemeinde', 'stadt ', 'landratsamt', 'finanzamt', 'rundfunk',
    ],
  },
  {
    code: '64400',
    keywords: [
      'kontoführung', 'kontofuehrung', 'porto', 'deutsche post', 'dhl', 'hermes', 'dpd',
      'büro', 'buero', 'drucker', 'patrone', 'papier', 'software', 'domain', 'hosting',
      'telekom', 'vodafone', '1&1', 'ionos', 'steuerberater', 'notar',
    ],
  },
  {
    code: '62000',
    keywords: [
      'getränke', 'getraenke', 'getränkemarkt', 'brauerei', 'rothaus', 'kaufland', 'rewe',
      'edeka', 'aldi', 'lidl', 'norma', 'penny', 'netto', 'dm-drogerie', 'dm ', 'metro',
      'bäckerei', 'baeckerei', 'metzgerei', 'würstchen', 'kuchen', 'kaffee', 'bewirtung',
      'ponyfest', 'sommerfest', 'pfand', 'lebensmittel', 'gastronomie',
    ],
  },
  {
    code: '40400',
    keywords: ['spende', 'zuwendung', 'spendenbescheinigung'],
  },
  {
    code: '51000',
    keywords: ['reitstunde', 'reitbeteiligung', 'voltigier'],
  },
];

function guessCategoryFromText(textLower: string): {
  type: FinanceEntryType;
  sphere: FinanceSphere;
  accountCode: string;
  categoryName: string;
  defaultVat: number;
} | null {
  let bestCode: string | null = null;
  let bestScore = 0;

  for (const rule of KEYWORD_CATEGORY_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (textLower.includes(kw)) {
        score += kw.length >= 7 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCode = rule.code;
    }
  }

  if (!bestCode) return null;
  const preset = SKR42_PONY_CATEGORIES.find((c) => c.code === bestCode);
  if (!preset) return null;

  return {
    type: preset.type,
    sphere: preset.sphere,
    accountCode: preset.code,
    categoryName: preset.name,
    defaultVat: preset.defaultVat,
  };
}

function guessPaymentMethodFromText(textLower: string): FinancePaymentMethod | null {
  if (/\bpaypal\b/.test(textLower)) return 'paypal';
  if (/(sepa[-\s]?lastschrift|lastschrift|einzugserm|abbuchung)/.test(textLower)) return 'lastschrift';
  if (/(girocard|ec[-\s]?cash|ec[-\s]?karte|kartenzahlung|kartenz\.|visa|mastercard|maestro|sumup|kontaktlos|apple\s*pay|google\s*pay)/.test(textLower)) {
    return 'karte';
  }
  if (/(rückgeld|rueckgeld|wechselgeld|barzahlung|\bbar\b.*\d+[,.]\d{2}|gegeben\s+\d+[,.]\d{2})/.test(textLower)) {
    return 'bar';
  }
  if (/(überweisung|ueberweisung|zahlbar\s+bis|iban\s*:?\s*de\d{2}|kontoverbindung|bankverbindung)/.test(textLower)) {
    return 'ueberweisung';
  }
  return null;
}

function detectHorseName(text: string, horseNames: string[]): string | null {
  const lower = text.toLowerCase();
  for (const name of horseNames) {
    const clean = name.trim();
    if (clean.length < 3) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(lower)) {
      return clean;
    }
  }
  return null;
}

function extractCounterparty(lines: string[]): string {
  const knownBrands = [
    'ZG Raiffeisen', 'Raiffeisen', 'BayWa', 'Kaufland', 'REWE', 'EDEKA', 'ALDI', 'LIDL',
    'Norma', 'PENNY', 'Netto', 'dm-drogerie markt', 'Bauhaus', 'OBI', 'HORNBACH', 'toom',
    'Hagebau', 'Loesdau', 'Krämer Pferdesport', 'Aral', 'Shell', 'Esso', 'DHL', 'Deutsche Post',
    'Telekom', 'Vodafone', 'IONOS', 'Allianz', 'EnBW', 'Energiedienst',
  ];
  const fullJoined = lines.slice(0, 20).join('\n');
  for (const brand of knownBrands) {
    const re = new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (re.test(fullJoined)) {
      return brand;
    }
  }

  const skipPattern =
    /^(rechnung|kassenbon|quittung|beleg|gutschrift|lieferschein|datum|rechnungsdatum|rechnungs-?nr|kunden-?nr|seite\s+\d|tel\.?|fax|www\.|http|iban|bic|ust-?id|steuernummer|hrb|amtsgericht|sehr geehrte|herrn?|frau|verein|ponyhof)/i;

  for (const raw of lines.slice(0, 14)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 3 || line.length > 70) continue;
    if (skipPattern.test(line)) continue;
    if (/^\d[\d\s.,:/-]+$/.test(line)) continue;
    if (/\b(gmbh|ug|ag|kg|ohg|gbr|e\.?\s*v\.?|praxis|tierarzt|tierklinik|hufschmied|markt|handel|bau|apotheke|bäckerei|metzgerei|getränke|service|werkstatt)\b/i.test(line)) {
      return line.replace(/^[*#\-•\s]+|[*#\-•\s]+$/g, '').slice(0, 80);
    }
  }

  for (const raw of lines.slice(0, 8)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 3 || line.length > 65) continue;
    if (skipPattern.test(line)) continue;
    if (/^\d{5}\s+[A-ZÄÖÜ]/.test(line)) continue;
    if (/\b(str\.|straße|strasse|weg\s+\d|platz\s+\d)\b/i.test(line)) continue;
    if (/^[\d\s.,:/+\-€$]+$/.test(line)) continue;
    if ((line.match(/[a-zA-ZÄÖÜäöüß]/g) || []).length >= 3) {
      return line.replace(/^[*#\-•\s]+|[*#\-•\s]+$/g, '').slice(0, 80);
    }
  }
  return '';
}

/* ============================================================================
   RECHNERISCHE PLAUSIBILITAETSPRUEFUNG (Netto + MwSt. = Brutto)
   ============================================================================ */

export function verifyReceiptMath(data: FinanceOcrExtractedData): FinanceOcrMathCheck {
  const gross = data.amountGross;
  if (gross === null || gross <= 0) {
    return {
      status: 'mismatch',
      note: 'Kein Bruttobetrag erkannt — bitte Betrag prüfen.',
      expectedGross: null,
    };
  }

  // 1. Wenn MwSt.-Aufschluesselung (vatBreakdown) vorhanden ist -> Summe gegen Brutto pruefen
  if (data.vatBreakdown && data.vatBreakdown.length > 0) {
    const sumGross = roundMoney(data.vatBreakdown.reduce((s, item) => s + item.gross, 0));
    const diff = Math.abs(sumGross - gross);
    if (diff <= 0.04) {
      return {
        status: 'ok',
        note:
          data.vatBreakdown.length > 1
            ? `Rechnerisch geprüft (${data.vatBreakdown.map((v) => `${v.rate}%`).join(' + ')} = ${gross.toFixed(2).replace('.', ',')} €)`
            : `Netto + MwSt. = ${gross.toFixed(2).replace('.', ',')} €`,
        expectedGross: sumGross,
      };
    }
    return {
      status: 'mismatch',
      note: `MwSt.-Summe (${sumGross.toFixed(2).replace('.', ',')} €) weicht vom Bruttobetrag (${gross.toFixed(2).replace('.', ',')} €) ab — bitte kurz prüfen.`,
      expectedGross: sumGross,
    };
  }

  // 2. Wenn Netto & Steuerbetrag erkannt wurden -> Netto + MwSt. vs Brutto
  if (
    typeof data.amountNet === 'number' &&
    data.amountNet > 0 &&
    typeof data.taxAmount === 'number' &&
    data.taxAmount >= 0
  ) {
    const expected = roundMoney(data.amountNet + data.taxAmount);
    const diff = Math.abs(expected - gross);
    if (diff <= 0.03) {
      return {
        status: 'ok',
        note: `Netto (${data.amountNet.toFixed(2).replace('.', ',')} €) + MwSt. (${data.taxAmount.toFixed(2).replace('.', ',')} €) = Brutto`,
        expectedGross: expected,
      };
    }
    return {
      status: 'mismatch',
      note: `Netto + MwSt. ergibt ${expected.toFixed(2).replace('.', ',')} € statt ${gross.toFixed(2).replace('.', ',')} € — bitte prüfen.`,
      expectedGross: expected,
    };
  }

  // 3. Wenn Netto & MwSt.-Satz erkannt wurden
  if (
    typeof data.amountNet === 'number' &&
    data.amountNet > 0 &&
    typeof data.vatRate === 'number' &&
    data.vatRate >= 0
  ) {
    const expected = roundMoney(data.amountNet * (1 + data.vatRate / 100));
    const diff = Math.abs(expected - gross);
    if (diff <= 0.04) {
      return {
        status: 'ok',
        note: `Netto + ${data.vatRate}% MwSt. passt zum Bruttobetrag.`,
        expectedGross: expected,
      };
    }
    return {
      status: 'mismatch',
      note: `Netto + ${data.vatRate}% MwSt. wäre ${expected.toFixed(2).replace('.', ',')} € statt ${gross.toFixed(2).replace('.', ',')} € — ggf. Mischbon.`,
      expectedGross: expected,
    };
  }

  return { status: 'unknown', note: null, expectedGross: null };
}

/* ============================================================================
   ZUGFeRD / Factur-X / XRechnung XML-PARSER (Millisekunden, 100% exakt!)
   ============================================================================ */

function extractFirstXmlTag(xml: string, localTagName: string): string | null {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_.-]+:)?${localTagName}(?:\\s[^>]*)?>([^<]+)<\\/(?:[A-Za-z0-9_.-]+:)?${localTagName}>`,
    'i'
  );
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1]) : null;
}

function extractXmlBlock(xml: string, localTagName: string): string | null {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_.-]+:)?${localTagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_.-]+:)?${localTagName}>`,
    'i'
  );
  const m = xml.match(re);
  return m ? m[1] : null;
}

function extractAllXmlBlocks(xml: string, localTagName: string): string[] {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_.-]+:)?${localTagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_.-]+:)?${localTagName}>`,
    'gi'
  );
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    out.push(m[1]);
  }
  return out;
}

function findEmbeddedInvoiceXmlInPdf(pdfBuffer: Buffer): string | null {
  const isInvoiceXml = (txt: string): boolean =>
    /<(?:[A-Za-z0-9_.-]+:)?(?:CrossIndustryInvoice|Invoice)\b/i.test(txt) &&
    /(?:GrandTotalAmount|PayableAmount|DuePayableAmount|TaxInclusiveAmount)/i.test(txt);

  // 1. Unkomprimierte XML-Einbettung direkt im PDF-Buffer pruefen
  const latin = pdfBuffer.toString('latin1');
  const rawMatch = latin.match(
    /<(?:\?xml[\s\S]*?)?<(?:[A-Za-z0-9_.-]+:)?(?:CrossIndustryInvoice|Invoice)\b[\s\S]*?<\/(?:[A-Za-z0-9_.-]+:)?(?:CrossIndustryInvoice|Invoice)>/i
  );
  if (rawMatch && isInvoiceXml(rawMatch[0])) {
    return Buffer.from(rawMatch[0], 'latin1').toString('utf8');
  }

  // 2. Komprimierte PDF-Streams (FlateDecode) mit nativem Node zlib pruefen
  let searchPos = 0;
  let inspectedStreams = 0;
  const MAX_STREAMS = 120;
  while (inspectedStreams < MAX_STREAMS) {
    const streamIdx = pdfBuffer.indexOf('stream', searchPos, 'latin1');
    if (streamIdx === -1) break;
    const endStreamIdx = pdfBuffer.indexOf('endstream', streamIdx + 6, 'latin1');
    if (endStreamIdx === -1) break;

    inspectedStreams += 1;
    let dataStart = streamIdx + 6;
    if (pdfBuffer[dataStart] === 0x0d && pdfBuffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (pdfBuffer[dataStart] === 0x0a || pdfBuffer[dataStart] === 0x0d) dataStart += 1;

    let dataEnd = endStreamIdx;
    while (dataEnd > dataStart && (pdfBuffer[dataEnd - 1] === 0x0a || pdfBuffer[dataEnd - 1] === 0x0d)) {
      dataEnd -= 1;
    }

    const streamLen = dataEnd - dataStart;
    if (streamLen > 30 && streamLen < 2_500_000) {
      const slice = pdfBuffer.subarray(dataStart, dataEnd);
      // Zlib header check (0x78) oder direkter XML-Anfang
      if (slice[0] === 0x78) {
        try {
          const inflated = zlib.inflateSync(slice).toString('utf8');
          if (isInvoiceXml(inflated)) {
            return inflated;
          }
        } catch {
          // kein gueltiger Flate-Stream oder kein XML
        }
      } else if (slice[0] === 0x3c) {
        const txt = slice.toString('utf8');
        if (isInvoiceXml(txt)) return txt;
      }
    }

    searchPos = endStreamIdx + 9;
  }

  return null;
}

function parseInvoiceXmlString(
  xml: string,
  horseNames: string[]
): FinanceOcrExtractedData | null {
  const isCii = /CrossIndustryInvoice/i.test(xml);
  const isUbl = /<(?:[A-Za-z0-9_.-]+:)?Invoice\b/i.test(xml) && /LegalMonetaryTotal/i.test(xml);
  if (!isCii && !isUbl) return null;

  let counterparty = '';
  let invoiceNumber: string | null = null;
  let date: string | null = null;
  let dueDate: string | null = null;
  let amountGross: number | null = null;
  let amountNet: number | null = null;
  let taxAmount: number | null = null;
  let paymentMethod: FinancePaymentMethod | null = null;
  let isCreditNote = false;
  const vatBreakdown: FinanceOcrVatSplitItem[] = [];
  const itemNames: string[] = [];

  if (isCii) {
    // ZUGFeRD / Factur-X (UN/CEFACT CrossIndustryInvoice)
    const headerDoc = extractXmlBlock(xml, 'ExchangedDocument') || xml;
    invoiceNumber = extractFirstXmlTag(headerDoc, 'ID');
    const typeCode = extractFirstXmlTag(headerDoc, 'TypeCode');
    if (typeCode === '381') isCreditNote = true;

    const issueBlock = extractXmlBlock(headerDoc, 'IssueDateTime') || headerDoc;
    const rawIssueDate = extractFirstXmlTag(issueBlock, 'DateTimeString');
    if (rawIssueDate) date = parseGermanDateString(rawIssueDate);

    const sellerBlock = extractXmlBlock(xml, 'SellerTradeParty') || '';
    counterparty = extractFirstXmlTag(sellerBlock, 'Name') || '';

    const paymentTerms = extractXmlBlock(xml, 'SpecifiedTradePaymentTerms') || '';
    const rawDue = extractFirstXmlTag(paymentTerms, 'DateTimeString');
    if (rawDue) dueDate = parseGermanDateString(rawDue);

    const settlement = extractXmlBlock(xml, 'ApplicableHeaderTradeSettlement') || xml;
    const payMeans = extractXmlBlock(settlement, 'SpecifiedTradeSettlementPaymentMeans') || '';
    const payCode = extractFirstXmlTag(payMeans, 'TypeCode');
    if (payCode === '59') paymentMethod = 'lastschrift';
    else if (payCode === '10') paymentMethod = 'bar';
    else if (payCode === '48' || payCode === '54' || payCode === '55') paymentMethod = 'karte';
    else if (payCode === '30' || payCode === '58') paymentMethod = 'ueberweisung';

    const monetary = extractXmlBlock(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation') || settlement;
    const rawGross =
      extractFirstXmlTag(monetary, 'DuePayableAmount') ||
      extractFirstXmlTag(monetary, 'GrandTotalAmount');
    const rawNet =
      extractFirstXmlTag(monetary, 'TaxBasisTotalAmount') ||
      extractFirstXmlTag(monetary, 'LineTotalAmount');
    const rawTax = extractFirstXmlTag(monetary, 'TaxTotalAmount');

    if (rawGross) amountGross = parseAmountToken(rawGross);
    if (rawNet) amountNet = parseAmountToken(rawNet);
    if (rawTax) taxAmount = parseAmountToken(rawTax);

    // MwSt.-Aufschluesselung aus ApplicableTradeTax im Settlement
    const taxBlocks = extractAllXmlBlocks(settlement, 'ApplicableTradeTax');
    const byRate = new Map<number, { net: number; tax: number }>();
    for (const tb of taxBlocks) {
      const rateStr =
        extractFirstXmlTag(tb, 'RateApplicablePercent') ||
        extractFirstXmlTag(tb, 'ApplicablePercent');
      const basisStr = extractFirstXmlTag(tb, 'BasisAmount');
      const calcStr = extractFirstXmlTag(tb, 'CalculatedAmount');
      const rate = rateStr !== null ? Math.round(Number(rateStr.replace(',', '.'))) : null;
      const basis = basisStr ? parseAmountToken(basisStr) : null;
      const calc = calcStr ? (Number(calcStr.replace(',', '.')) || 0) : 0;
      if (rate !== null && Number.isFinite(rate) && basis !== null) {
        const cur = byRate.get(rate) || { net: 0, tax: 0 };
        cur.net = roundMoney(cur.net + basis);
        cur.tax = roundMoney(cur.tax + Math.abs(calc));
        byRate.set(rate, cur);
      }
    }
    for (const [rate, vals] of byRate.entries()) {
      vatBreakdown.push({
        rate,
        net: vals.net,
        tax: vals.tax,
        gross: roundMoney(vals.net + vals.tax),
      });
    }

    // Positionen fuer Kategorie- & Pferde-Erkennung
    const products = extractAllXmlBlocks(xml, 'SpecifiedTradeProduct');
    for (const prod of products.slice(0, 12)) {
      const nm = extractFirstXmlTag(prod, 'Name');
      if (nm) itemNames.push(nm);
    }
  } else if (isUbl) {
    // UBL 2.1 XRechnung
    invoiceNumber = extractFirstXmlTag(xml, 'ID');
    const rawDate = extractFirstXmlTag(xml, 'IssueDate');
    if (rawDate) date = parseGermanDateString(rawDate);
    const rawDue = extractFirstXmlTag(xml, 'DueDate');
    if (rawDue) dueDate = parseGermanDateString(rawDue);

    const supplier = extractXmlBlock(xml, 'AccountingSupplierParty') || '';
    counterparty =
      extractFirstXmlTag(supplier, 'RegistrationName') ||
      extractFirstXmlTag(supplier, 'Name') ||
      '';

    const monetary = extractXmlBlock(xml, 'LegalMonetaryTotal') || xml;
    const rawGross =
      extractFirstXmlTag(monetary, 'PayableAmount') ||
      extractFirstXmlTag(monetary, 'TaxInclusiveAmount');
    const rawNet = extractFirstXmlTag(monetary, 'TaxExclusiveAmount');
    if (rawGross) amountGross = parseAmountToken(rawGross);
    if (rawNet) amountNet = parseAmountToken(rawNet);

    const taxTotal = extractXmlBlock(xml, 'TaxTotal') || '';
    const rawTax = extractFirstXmlTag(taxTotal, 'TaxAmount');
    if (rawTax) taxAmount = parseAmountToken(rawTax);

    const subtotals = extractAllXmlBlocks(taxTotal, 'TaxSubtotal');
    const byRate = new Map<number, { net: number; tax: number }>();
    for (const sb of subtotals) {
      const rateStr = extractFirstXmlTag(sb, 'Percent');
      const basisStr = extractFirstXmlTag(sb, 'TaxableAmount');
      const calcStr = extractFirstXmlTag(sb, 'TaxAmount');
      const rate = rateStr !== null ? Math.round(Number(rateStr.replace(',', '.'))) : null;
      const basis = basisStr ? parseAmountToken(basisStr) : null;
      const calc = calcStr ? (Number(calcStr.replace(',', '.')) || 0) : 0;
      if (rate !== null && Number.isFinite(rate) && basis !== null) {
        const cur = byRate.get(rate) || { net: 0, tax: 0 };
        cur.net = roundMoney(cur.net + basis);
        cur.tax = roundMoney(cur.tax + Math.abs(calc));
        byRate.set(rate, cur);
      }
    }
    for (const [rate, vals] of byRate.entries()) {
      vatBreakdown.push({
        rate,
        net: vals.net,
        tax: vals.tax,
        gross: roundMoney(vals.net + vals.tax),
      });
    }

    const items = extractAllXmlBlocks(xml, 'Item');
    for (const it of items.slice(0, 12)) {
      const nm = extractFirstXmlTag(it, 'Name');
      if (nm) itemNames.push(nm);
    }
  }

  if (amountGross === null && !counterparty) return null;

  const combinedText = `${counterparty} ${itemNames.join(' ')}`;
  const catGuess = guessCategoryFromText(combinedText.toLowerCase());
  const horseName = detectHorseName(combinedText, horseNames);

  // Haupt-MwSt-Satz bestimmen (der Anteil mit dem groessten Bruttobetrag)
  let vatRate: number | null = null;
  if (vatBreakdown.length > 0) {
    const sortedVat = [...vatBreakdown].sort((a, b) => b.gross - a.gross);
    vatRate = sortedVat[0].rate;
  } else if (amountNet && amountGross && amountGross > amountNet) {
    const pct = Math.round(((amountGross - amountNet) / amountNet) * 100);
    if (Math.abs(pct - 19) <= 1) vatRate = 19;
    else if (Math.abs(pct - 7) <= 1) vatRate = 7;
    else vatRate = pct;
  } else {
    vatRate = catGuess?.defaultVat ?? 0;
  }

  const today = todayYmd();
  const status: FinanceEntryStatus =
    dueDate && dueDate > today && paymentMethod !== 'bar' && paymentMethod !== 'karte'
      ? 'planned'
      : 'paid';

  const shortCat = catGuess ? catGuess.categoryName.split(',')[0].trim() : '';
  const title = counterparty
    ? horseName
      ? `${counterparty} (${horseName})`
      : shortCat
      ? `${counterparty} – ${shortCat}`
      : counterparty
    : shortCat || 'E-Rechnung';

  const descParts: string[] = [];
  if (invoiceNumber) descParts.push(`Rechnungs-Nr.: ${invoiceNumber}`);
  if (itemNames.length > 0) descParts.push(itemNames.slice(0, 3).join(', ').slice(0, 140));

  const extracted: FinanceOcrExtractedData = {
    engine: 'zugferd',
    confidence: 'hoch',
    type: isCreditNote ? 'income' : catGuess?.type || 'expense',
    status,
    amountGross,
    amountNet,
    taxAmount,
    vatRate,
    vatBreakdown,
    date,
    dueDate,
    counterparty: counterparty.slice(0, 120),
    title: title.slice(0, 140),
    invoiceNumber: invoiceNumber ? invoiceNumber.slice(0, 40) : null,
    description: descParts.join(' • '),
    sphere: catGuess?.sphere || null,
    accountCode: catGuess?.accountCode || null,
    categoryName: catGuess?.categoryName || null,
    costCenterId: null,
    costCenterName: null,
    accountId: null,
    accountName: null,
    paymentMethod: paymentMethod || 'ueberweisung',
    horseName,
    learnedFromHistory: false,
    learnedMatchLabel: null,
    rawTextPreview: `E-Rechnung (ZUGFeRD / XRechnung): ${counterparty} | ${itemNames.slice(0, 4).join(', ')}`.slice(0, 600),
    warnings: [],
  };

  extracted.mathCheck = verifyReceiptMath(extracted);
  return extracted;
}

/* ============================================================================
   REGELBASIERTER DEUTSCHER TEXT-PARSER (fuer pdftotext & Tesseract)
   ============================================================================ */

export function parseGermanReceiptText(
  rawText: string,
  horseNames: string[],
  engine: FinanceOcrEngineUsed
): FinanceOcrExtractedData {
  const warnings: string[] = [];
  const normalizedText = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const textLower = normalizedText.toLowerCase();

  // 1. Bruttobetrag, Netto & Steuer extrahieren
  let amountGross: number | null = null;
  let amountNet: number | null = null;
  let taxAmount: number | null = null;
  let bestAmountScore = -1;

  for (const line of lines) {
    const amounts = extractAmountsFromLine(line);
    if (amounts.length === 0) continue;
    const low = line.toLowerCase();

    if (/(nettobetrag|nettosumme|summe\s+netto|^netto\b|zwischensumme\s+netto)/.test(low)) {
      if (amountNet === null) amountNet = amounts[amounts.length - 1];
      continue;
    }
    if (/(mwst\.?\s*(?:betrag|gesamt|summe)?|umsatzsteuer|ust\.?\s*\d{1,2}\s*%)/.test(low) && !/(brutto|gesamt|summe|zu\s+zahlen)/.test(low)) {
      const candidateTax = amounts[amounts.length - 1];
      if (taxAmount === null || candidateTax < (amountGross ?? 999999)) {
        taxAmount = candidateTax;
      }
      continue;
    }

    if (/(rückgeld|rueckgeld|wechselgeld|gegeben|rabatt|ersparnis|punkte|treuepunkte|zwischensumme|subtotal|einzelpreis)/.test(low)) {
      continue;
    }

    let score = 1;
    if (/(gesamtbetrag|endbetrag|rechnungsbetrag|zu\s+zahlen|zahlbetrag|summe\s+eur|total\s+eur|gesamt\s+eur|betrag\s+eur|bruttobetrag)/.test(low)) {
      score = 12;
    } else if (/(^|\s)(summe|gesamt|total|brutto)(\s|:|$)/.test(low)) {
      score = 9;
    } else if (/(ec[-\s]?cash|girocard|kartenzahlung|bar\s+eur|karte\s+eur|zahlung|bezahlt)/.test(low)) {
      score = 7;
    } else if (/€|\beur\b/.test(low)) {
      score = 4;
    }

    const candidate = amounts[amounts.length - 1];
    if (score > bestAmountScore || (score === bestAmountScore && amountGross !== null && candidate > amountGross)) {
      bestAmountScore = score;
      amountGross = candidate;
    }
  }

  if (amountGross === null) {
    const allAmounts: number[] = [];
    for (const line of lines) {
      if (/(iban|tel|fax|plz|ust-?id|nr\.|kto)/i.test(line)) continue;
      allAmounts.push(...extractAmountsFromLine(line));
    }
    if (allAmounts.length > 0) {
      amountGross = Math.max(...allAmounts);
      warnings.push('Gesamtbetrag wurde heuristisch geschätzt — bitte kurz prüfen.');
    }
  }

  // 2. MwSt.-Satz
  let vatRate: number | null = null;
  const has19 = /(19[,.]0*\s*%|mwst\.?\s*19|ust\.?\s*19|\b19\s*%)/.test(textLower);
  const has7 = /(7[,.]0*\s*%|mwst\.?\s*7|ust\.?\s*7|\b7\s*%)/.test(textLower);
  const has0 = /(0[,.]0*\s*%|steuerfrei|kleinunternehmer|§\s*19\s*ustg|umsatzsteuerfrei)/.test(textLower);
  if (has19 && !has7) vatRate = 19;
  else if (has7 && !has19) vatRate = 7;
  else if (has19 && has7) vatRate = 19;
  else if (has0) vatRate = 0;

  if (has19 && has7) {
    warnings.push('Beleg enthält 7 % und 19 % MwSt. — für exakten Split ggf. KI-Vision nutzen.');
  }

  // 3. Belegdatum & Faelligkeit
  let date: string | null = null;
  let dueDate: string | null = null;

  for (const line of lines) {
    const low = line.toLowerCase();
    const parsed = parseGermanDateString(line);
    if (parsed) {
      if (/(zahlbar\s+bis|fällig|faellig|zahlungsziel|bis\s+zum)/.test(low)) {
        if (!dueDate) dueDate = parsed;
      } else if (/(rechnungsdatum|belegdatum|datum|vom)/.test(low)) {
        if (!date) date = parsed;
      } else if (!date) {
        date = parsed;
      }
    }
  }

  if (!dueDate && date) {
    const daysMatch = textLower.match(/zahlbar\s+(?:innerhalb\s+(?:von\s+)?)?(\d{1,2})\s+tagen/);
    if (daysMatch) {
      const days = Number(daysMatch[1]);
      if (days > 0 && days <= 90) {
        dueDate = addDaysYmd(date, days);
      }
    }
  }

  // 4. Rechnungsnummer
  let invoiceNumber: string | null = null;
  const invMatch = normalizedText.match(
    /(?:rechnungs?(?:nummer|-?nr\.?)|beleg-?nr\.?|rg-?nr\.?|invoice\s*(?:no\.?|#))\s*:?\s*([A-Z0-9][A-Z0-9\-\/\.]{2,28})/i
  );
  if (invMatch) {
    invoiceNumber = invMatch[1].trim();
  }

  // 5. Geschaeftspartner, Kategorie, Zahlungsart, Pferd
  const counterparty = extractCounterparty(lines);
  const catGuess = guessCategoryFromText(textLower);
  const paymentMethod = guessPaymentMethodFromText(textLower);
  const horseName = detectHorseName(normalizedText, horseNames);

  const isCreditNote = /\b(gutschrift|erstattung|rückerstattung|rueckerstattung)\b/.test(textLower);
  const type: FinanceEntryType = isCreditNote ? 'income' : catGuess?.type || 'expense';

  const today = todayYmd();
  const isPaidExplicit =
    paymentMethod === 'bar' ||
    paymentMethod === 'karte' ||
    /(bezahlt|vielen dank für ihren einkauf|kassenbon|quittung|rückgeld|rueckgeld|girocard|ec-cash)/.test(textLower);
  const status: FinanceEntryStatus =
    dueDate && dueDate > today && !isPaidExplicit ? 'planned' : 'paid';

  const shortCat = catGuess ? catGuess.categoryName.split(',')[0].trim() : '';
  let title = '';
  if (counterparty && horseName) {
    title = `${counterparty} (${horseName})`;
  } else if (counterparty && shortCat) {
    title = `${counterparty} – ${shortCat}`;
  } else if (counterparty) {
    title = counterparty;
  } else if (shortCat) {
    title = horseName ? `${shortCat} (${horseName})` : shortCat;
  }

  const descParts: string[] = [];
  if (invoiceNumber) descParts.push(`Rechnungs-/Beleg-Nr.: ${invoiceNumber}`);
  if (horseName) descParts.push(`Pferd: ${horseName}`);

  const signalsFound = [amountGross !== null, Boolean(date), Boolean(counterparty), Boolean(catGuess)].filter(Boolean).length;
  const confidence: 'hoch' | 'mittel' | 'niedrig' =
    signalsFound >= 3 && amountGross !== null
      ? 'hoch'
      : signalsFound >= 2 || amountGross !== null
      ? 'mittel'
      : 'niedrig';

  const out: FinanceOcrExtractedData = {
    engine,
    confidence,
    type,
    status,
    amountGross,
    amountNet,
    taxAmount,
    vatRate: vatRate !== null ? vatRate : catGuess?.defaultVat ?? null,
    vatBreakdown: [],
    date,
    dueDate,
    counterparty,
    title: title.slice(0, 140),
    invoiceNumber,
    description: descParts.join(' • '),
    sphere: catGuess?.sphere || null,
    accountCode: catGuess?.accountCode || null,
    categoryName: catGuess?.categoryName || null,
    costCenterId: null,
    costCenterName: null,
    accountId: null,
    accountName: null,
    paymentMethod,
    horseName,
    learnedFromHistory: false,
    learnedMatchLabel: null,
    rawTextPreview: normalizedText.slice(0, 1200),
    warnings,
  };

  out.mathCheck = verifyReceiptMath(out);
  return out;
}

/* ============================================================================
   LOKALE OCR-AUSFUEHRUNG (pdftotext / pdftoppm / tesseract)
   ============================================================================ */

async function extractTextViaPdftotext(pdfBuffer: Buffer): Promise<string> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hr-ocr-pdf-'));
  const pdfPath = path.join(tmpDir, 'input.pdf');
  try {
    await fs.writeFile(pdfPath, pdfBuffer);
    const { stdout } = await execFileAsync('pdftotext', ['-layout', pdfPath, '-'], {
      timeout: 12_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return (stdout || '').trim();
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function convertPdfFirstPageToPng(pdfBuffer: Buffer): Promise<Buffer | null> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hr-ocr-ppm-'));
  const pdfPath = path.join(tmpDir, 'input.pdf');
  const outPrefix = path.join(tmpDir, 'page');
  try {
    await fs.writeFile(pdfPath, pdfBuffer);
    await execFileAsync('pdftoppm', ['-png', '-r', '220', '-f', '1', '-l', '1', pdfPath, outPrefix], {
      timeout: 18_000,
    });
    const files = await fs.readdir(tmpDir);
    const pngName = files.find((f) => f.startsWith('page') && f.endsWith('.png'));
    if (!pngName) return null;
    return await fs.readFile(path.join(tmpDir, pngName));
  } catch {
    return null;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function extractTextViaTesseract(imgBuffer: Buffer, ext = '.jpg'): Promise<string> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hr-ocr-img-'));
  const imgPath = path.join(tmpDir, `scan${ext}`);
  try {
    await fs.writeFile(imgPath, imgBuffer);
    const langTries = ['deu+eng', 'deu', ''];
    for (const lang of langTries) {
      const args = lang
        ? [imgPath, 'stdout', '-l', lang, '--psm', '6']
        : [imgPath, 'stdout', '--psm', '6'];
      try {
        const { stdout } = await execFileAsync('tesseract', args, {
          timeout: 22_000,
          maxBuffer: 4 * 1024 * 1024,
        });
        const text = (stdout || '').trim();
        if (text.length > 0) return text;
      } catch {
        // Naechste Sprachoption versuchen
      }
    }
    return '';
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/* ============================================================================
   VISION-KI EXTRAKTION (Gemini mit responseSchema + Adaptive Thinking / OpenAI)
   ============================================================================ */

interface VisionVatRow {
  rate?: number | string | null;
  net?: number | string | null;
  tax?: number | string | null;
  gross?: number | string | null;
}

interface VisionJsonPayload {
  type?: string;
  amountGross?: number | string | null;
  amountNet?: number | string | null;
  taxAmount?: number | string | null;
  vatRate?: number | string | null;
  vatBreakdown?: VisionVatRow[] | null;
  date?: string | null;
  dueDate?: string | null;
  counterparty?: string | null;
  title?: string | null;
  invoiceNumber?: string | null;
  accountCode?: string | null;
  paymentMethod?: string | null;
  horseName?: string | null;
  summary?: string | null;
}

interface LiveBookingContext {
  horseNames: string[];
  costCenters: FinanceCostCenterRecord[];
  accounts: FinanceAccountRecord[];
  frequentSuppliers: Array<{ counterparty: string; accountCode: string; categoryName: string }>;
}

const GEMINI_RECEIPT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    type: { type: 'STRING', enum: ['expense', 'income'] },
    amountGross: { type: 'NUMBER', nullable: true },
    amountNet: { type: 'NUMBER', nullable: true },
    taxAmount: { type: 'NUMBER', nullable: true },
    vatRate: { type: 'NUMBER', nullable: true },
    vatBreakdown: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          rate: { type: 'NUMBER' },
          net: { type: 'NUMBER' },
          tax: { type: 'NUMBER' },
          gross: { type: 'NUMBER' },
        },
        required: ['rate', 'net', 'tax', 'gross'],
      },
    },
    date: { type: 'STRING', nullable: true },
    dueDate: { type: 'STRING', nullable: true },
    counterparty: { type: 'STRING', nullable: true },
    title: { type: 'STRING', nullable: true },
    invoiceNumber: { type: 'STRING', nullable: true },
    accountCode: { type: 'STRING', nullable: true },
    paymentMethod: {
      type: 'STRING',
      enum: ['bar', 'karte', 'ueberweisung', 'lastschrift', 'paypal'],
      nullable: true,
    },
    horseName: { type: 'STRING', nullable: true },
    summary: { type: 'STRING', nullable: true },
  },
  required: ['type', 'amountGross', 'counterparty', 'title'],
};

function buildVisionPrompt(ctx: LiveBookingContext, retryHint?: string | null): string {
  const catList = SKR42_PONY_CATEGORIES.map(
    (c) => `${c.code}: ${c.name} (${c.type}, ${c.defaultVat}% USt)`
  ).join('\n');

  const supplierList =
    ctx.frequentSuppliers.length > 0
      ? ctx.frequentSuppliers
          .slice(0, 20)
          .map((s) => `- ${s.counterparty} -> ${s.accountCode} (${s.categoryName})`)
          .join('\n')
      : 'Noch keine bisherigen Lieferanten.';

  const lines = [
    'Du bist ein hochpraeziser deutscher Buchhaltungs-Assistent (SKR 42).',
    'Lies den angehaengten Kassenbon oder die Rechnung exakt aus und gib ausschliesslich gueltiges JSON zurueck.',
    '',
    'WICHTIGE GENAUIGKEITSREGELN:',
    '1. amountGross ist IMMER der finale zu zahlende Brutto-Endbetrag (nicht Rueckgeld, nicht Gegeben, nicht Zwischensumme).',
    '2. Lies wenn sichtbar auch amountNet (Netto) und taxAmount (MwSt.-Summe) sowie bei Mischbons (7% und 19%) das Array vatBreakdown aus, sodass Netto + MwSt = Brutto exakt aufgeht.',
    '3. Datumsformat strikt YYYY-MM-DD (bei 2-stelligem Jahr wie 21.12.26 -> 2026-12-21).',
    '4. Waehle den am besten passenden 5-stelligen SKR-42 Code (bevorzuge bekannte Lieferanten-Zuordnungen unten).',
    '',
    `Bekannte Pferde / Einheiten: ${ctx.horseNames.join(', ')}`,
    '',
    'Bisherige Lieferanten in dieser Buchhaltung:',
    supplierList,
    '',
    'Verfuegbare SKR-42 Kategorien:',
    catList,
  ];

  if (retryHint) {
    lines.push(
      '',
      `KORREKTUR-PRUEFUNG (2. Durchgang): ${retryHint} Pruefe alle Ziffern und die Steuerzeilen unten auf dem Beleg besonders sorgfaeltig!`
    );
  }

  return lines.join('\n');
}

function parseJsonFromLlmOutput(raw: string): VisionJsonPayload | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as VisionJsonPayload;
  } catch {
    return null;
  }
}

function supportsGeminiThinkingConfig(model: string): boolean {
  const m = model.toLowerCase();
  return m.includes('gemini-2.5') || m.includes('gemini-3');
}

async function callGeminiVisionOnce(
  cfg: EffectiveFinanceOcrRuntimeConfig,
  buffer: Buffer,
  mimeType: string,
  ctx: LiveBookingContext,
  thinkingBudget: number | null,
  retryHint?: string | null
): Promise<{ parsed: VisionJsonPayload; rawText: string }> {
  if (!cfg.apiKey) {
    throw new Error('Kein Gemini API-Key konfiguriert.');
  }
  const baseUrl = (cfg.visionBaseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const model = (cfg.visionModel || 'gemini-2.5-flash').trim();
  const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

  const prompt = buildVisionPrompt(ctx, retryHint);

  const buildPayload = (includeThinking: boolean) => {
    const generationConfig: Record<string, unknown> = {
      temperature: 0.05,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RECEIPT_RESPONSE_SCHEMA,
    };
    if (includeThinking && thinkingBudget !== null && supportsGeminiThinkingConfig(model)) {
      generationConfig.thinkingConfig = { thinkingBudget };
    }
    return {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: buffer.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig,
    };
  };

  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildPayload(true)),
    signal: AbortSignal.timeout(28_000),
  });

  // Falls ein aelteres/anderes Gemini-Modell thinkingConfig ablehnt (HTTP 400), sofort ohne thinkingConfig wiederholen
  if (res.status === 400 && thinkingBudget !== null && supportsGeminiThinkingConfig(model)) {
    const errPreview = await res.text().catch(() => '');
    if (errPreview.toLowerCase().includes('thinking')) {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(false)),
        signal: AbortSignal.timeout(28_000),
      });
    } else {
      throw new Error(`Gemini Vision HTTP 400: ${errPreview.slice(0, 180)}`);
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini Vision HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const textOut =
    json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
  const parsed = parseJsonFromLlmOutput(textOut);
  if (!parsed) {
    throw new Error('Gemini Vision lieferte kein lesbares JSON.');
  }
  return { parsed, rawText: textOut };
}

async function callOpenAiCompatibleVision(
  cfg: EffectiveFinanceOcrRuntimeConfig,
  imageBuffer: Buffer,
  mimeType: string,
  ctx: LiveBookingContext,
  retryHint?: string | null
): Promise<{ parsed: VisionJsonPayload; rawText: string }> {
  const baseUrl = (cfg.visionBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  if (!cfg.apiKey && !isLocalOpenAiBaseUrl(baseUrl)) {
    throw new Error('Kein OpenAI API-Key konfiguriert.');
  }

  const model = (cfg.visionModel || 'gpt-4o-mini').trim();
  const endpoint = `${baseUrl}/chat/completions`;
  const dataUrl = `data:${mimeType};base64,${imageBuffer.toString('base64')}`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.05,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildVisionPrompt(ctx, retryHint) },
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(35_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Vision API HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const textOut = json.choices?.[0]?.message?.content?.trim() || '';
  const parsed = parseJsonFromLlmOutput(textOut);
  if (!parsed) {
    throw new Error('Vision API lieferte kein lesbares JSON.');
  }
  return { parsed, rawText: textOut };
}

function toOptionalMoney(v: number | string | null | undefined): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1_000_000) {
    return roundMoney(v);
  }
  if (typeof v === 'string') return parseAmountToken(v);
  return null;
}

function visionPayloadToExtractedData(
  v: VisionJsonPayload,
  engine: 'gemini' | 'openai',
  horseNames: string[]
): FinanceOcrExtractedData {
  const amountGross = toOptionalMoney(v.amountGross);
  const amountNet = toOptionalMoney(v.amountNet);
  const taxAmount = toOptionalMoney(v.taxAmount);

  const rawVat =
    typeof v.vatRate === 'number'
      ? v.vatRate
      : typeof v.vatRate === 'string'
      ? Number(v.vatRate.replace(',', '.'))
      : null;
  const vatRate =
    rawVat !== null && Number.isFinite(rawVat) && rawVat >= 0 && rawVat <= 30
      ? rawVat === 7 || rawVat === 19 || rawVat === 0
        ? rawVat
        : Math.round(rawVat)
      : null;

  const vatBreakdown: FinanceOcrVatSplitItem[] = [];
  if (Array.isArray(v.vatBreakdown)) {
    for (const row of v.vatBreakdown) {
      const rNum =
        typeof row.rate === 'number'
          ? Math.round(row.rate)
          : typeof row.rate === 'string'
          ? Math.round(Number(row.rate.replace(',', '.')))
          : null;
      const gNum = toOptionalMoney(row.gross);
      const nNum = toOptionalMoney(row.net);
      const tNum = toOptionalMoney(row.tax) ?? 0;
      if (rNum !== null && Number.isFinite(rNum) && gNum !== null && gNum > 0) {
        const computedNet = nNum !== null ? nNum : roundMoney(gNum / (1 + rNum / 100));
        const computedTax = tNum > 0 ? tNum : roundMoney(gNum - computedNet);
        vatBreakdown.push({
          rate: rNum,
          net: computedNet,
          tax: computedTax,
          gross: gNum,
        });
      }
    }
  }

  const date = v.date ? parseGermanDateString(String(v.date)) : null;
  const dueDate = v.dueDate ? parseGermanDateString(String(v.dueDate)) : null;

  const matchedCat = v.accountCode
    ? SKR42_PONY_CATEGORIES.find((c) => c.code === String(v.accountCode).trim()) || null
    : null;

  const type: FinanceEntryType =
    v.type === 'income' ? 'income' : matchedCat?.type || 'expense';

  const validMethods: FinancePaymentMethod[] = [
    'ueberweisung',
    'lastschrift',
    'bar',
    'karte',
    'paypal',
  ];
  const paymentMethod =
    v.paymentMethod && validMethods.includes(v.paymentMethod as FinancePaymentMethod)
      ? (v.paymentMethod as FinancePaymentMethod)
      : null;

  const counterparty = (v.counterparty || '').trim().slice(0, 120);
  const title = (v.title || counterparty || '').trim().slice(0, 150);
  const invoiceNumber = v.invoiceNumber ? String(v.invoiceNumber).trim().slice(0, 40) : null;

  let horseName: string | null = null;
  if (v.horseName) {
    const cleanedHorse = String(v.horseName).trim();
    const exactMatch = horseNames.find(
      (h) => h.toLowerCase() === cleanedHorse.toLowerCase()
    );
    horseName = exactMatch || (cleanedHorse.length >= 2 ? cleanedHorse.slice(0, 40) : null);
  }

  const today = todayYmd();
  const status: FinanceEntryStatus =
    dueDate && dueDate > today && paymentMethod !== 'bar' && paymentMethod !== 'karte'
      ? 'planned'
      : 'paid';

  const descParts: string[] = [];
  if (invoiceNumber) descParts.push(`Rechnungs-/Beleg-Nr.: ${invoiceNumber}`);
  if (v.summary && v.summary.trim()) descParts.push(v.summary.trim().slice(0, 200));

  const signals = [amountGross !== null, Boolean(date), Boolean(counterparty), Boolean(matchedCat)].filter(Boolean).length;

  const extracted: FinanceOcrExtractedData = {
    engine,
    confidence: signals >= 3 && amountGross !== null ? 'hoch' : amountGross !== null ? 'mittel' : 'niedrig',
    type,
    status,
    amountGross,
    amountNet,
    taxAmount,
    vatRate:
      vatRate !== null
        ? vatRate
        : vatBreakdown.length > 0
        ? [...vatBreakdown].sort((a, b) => b.gross - a.gross)[0].rate
        : matchedCat?.defaultVat ?? null,
    vatBreakdown,
    date,
    dueDate,
    counterparty,
    title,
    invoiceNumber,
    description: descParts.join(' • '),
    sphere: matchedCat?.sphere || null,
    accountCode: matchedCat?.code || null,
    categoryName: matchedCat?.name || null,
    costCenterId: null,
    costCenterName: null,
    accountId: null,
    accountName: null,
    paymentMethod,
    horseName,
    learnedFromHistory: false,
    learnedMatchLabel: null,
    rawTextPreview: (v.summary || title || '').slice(0, 600),
    warnings: [],
  };

  extracted.mathCheck = verifyReceiptMath(extracted);
  return extracted;
}

/* ============================================================================
   DUPLIKAT-PRUEFUNG & LIEFERANTEN-LERNAUTOMATIK (MongoDB)
   ============================================================================ */

function findDuplicateEntry(
  extracted: FinanceOcrExtractedData,
  recentEntries: FinanceEntryRecord[]
): FinanceOcrDuplicateMatch | null {
  const invClean = (extracted.invoiceNumber || '').trim().toLowerCase();
  if (invClean.length >= 4) {
    for (const e of recentEntries) {
      const hay = `${e.receiptNumber || ''} ${e.title || ''} ${e.description || ''}`.toLowerCase();
      if (hay.includes(invClean)) {
        return {
          _id: e._id,
          receiptNumber: e.receiptNumber,
          title: e.title,
          counterparty: e.counterparty,
          date: e.date,
          amountGross: e.amountGross,
          reason: `Rechnungsnummer „${extracted.invoiceNumber}“ wurde bereits bei ${e.receiptNumber} verbucht.`,
        };
      }
    }
  }

  if (extracted.amountGross !== null && extracted.amountGross > 0 && extracted.date) {
    const targetVendor = normalizeVendorKey(extracted.counterparty || extracted.title);
    for (const e of recentEntries) {
      if (Math.abs(e.amountGross - extracted.amountGross) > 0.02) continue;
      const dayDelta = diffDaysAbs(e.date, extracted.date);
      if (dayDelta > 3) continue;

      const entryVendor = normalizeVendorKey(e.counterparty || e.title);
      const vendorMatches =
        targetVendor.length >= 3 &&
        entryVendor.length >= 3 &&
        (entryVendor.includes(targetVendor) || targetVendor.includes(entryVendor));

      if (dayDelta === 0 || vendorMatches) {
        return {
          _id: e._id,
          receiptNumber: e.receiptNumber,
          title: e.title,
          counterparty: e.counterparty,
          date: e.date,
          amountGross: e.amountGross,
          reason:
            dayDelta === 0
              ? `Identischer Betrag (${e.amountGross.toFixed(2).replace('.', ',')} €) am selben Datum bereits vorhanden (${e.receiptNumber}).`
              : `Gleicher Betrag & Lieferant vor ${dayDelta} Tag(en) bereits gebucht (${e.receiptNumber}).`,
        };
      }
    }
  }

  return null;
}

function enrichWithSupplierHistoryAndDefaults(
  extracted: FinanceOcrExtractedData,
  recentEntries: FinanceEntryRecord[],
  accounts: FinanceAccountRecord[],
  costCenters: FinanceCostCenterRecord[]
): FinanceOcrExtractedData {
  const result: FinanceOcrExtractedData = { ...extracted };

  const targetKey = normalizeVendorKey(result.counterparty || result.title);
  if (targetKey.length >= 3 && recentEntries.length > 0) {
    const targetTokens = targetKey.split(' ').filter((t) => t.length >= 3);
    let bestEntry: FinanceEntryRecord | null = null;
    let bestScore = 0;

    for (const entry of recentEntries) {
      const entryKey = normalizeVendorKey(entry.counterparty || entry.title);
      if (entryKey.length < 3) continue;

      let score = 0;
      if (entryKey === targetKey) {
        score = 100;
      } else if (entryKey.includes(targetKey) || targetKey.includes(entryKey)) {
        score = 80;
      } else if (targetTokens.length > 0) {
        const entryTokens = new Set(entryKey.split(' ').filter((t) => t.length >= 3));
        let hits = 0;
        for (const tok of targetTokens) {
          if (entryTokens.has(tok)) hits += 1;
        }
        if (hits > 0) {
          score = Math.round((hits / Math.max(targetTokens.length, 1)) * 65);
        }
      }

      if (score > bestScore && score >= 55) {
        bestScore = score;
        bestEntry = entry;
      }
    }

    if (bestEntry) {
      result.learnedFromHistory = true;
      result.learnedMatchLabel = bestEntry.counterparty || bestEntry.title;
      if (!result.counterparty && bestEntry.counterparty) {
        result.counterparty = bestEntry.counterparty;
      }
      result.type = bestEntry.type;
      result.sphere = bestEntry.sphere;
      result.accountCode = bestEntry.accountCode;
      result.categoryName = bestEntry.categoryName;
      if (bestEntry.costCenterId) {
        result.costCenterId = bestEntry.costCenterId;
        result.costCenterName = bestEntry.costCenterName || null;
      }
      if (!result.paymentMethod) {
        result.paymentMethod = bestEntry.paymentMethod;
      }
      if (result.vatRate === null && typeof bestEntry.vatRate === 'number') {
        result.vatRate = bestEntry.vatRate;
      }
      if (bestEntry.accountId && accounts.some((a) => a._id === bestEntry.accountId)) {
        result.accountId = bestEntry.accountId;
        result.accountName = bestEntry.accountName;
      }
    }
  }

  // Kostenstelle automatisch anhand von SKR-42 Code oder Sphaere zuordnen
  if (!result.costCenterId && costCenters.length > 0) {
    const byCode = result.accountCode
      ? costCenters.find((cc) => cc.active && cc.defaultAccountCode === result.accountCode)
      : null;
    const bySphere = result.sphere
      ? costCenters.find((cc) => cc.active && cc.sphere === result.sphere)
      : null;
    const matchedCc = byCode || bySphere;
    if (matchedCc) {
      result.costCenterId = matchedCc._id;
      result.costCenterName = matchedCc.name;
    }
  }

  // Konto automatisch anhand der Zahlungsart zuordnen (Bar -> Barkasse, PayPal -> PayPal-Konto, sonst Hauptkonto)
  if (!result.accountId && accounts.length > 0) {
    let matchedAcc: FinanceAccountRecord | undefined;
    if (result.paymentMethod === 'bar') {
      matchedAcc = accounts.find((a) => a.accountKind === 'cash');
    } else if (result.paymentMethod === 'paypal') {
      matchedAcc = accounts.find(
        (a) =>
          a.name.toLowerCase().includes('paypal') ||
          (a.bankName || '').toLowerCase().includes('paypal')
      );
    }
    if (!matchedAcc) {
      matchedAcc = accounts.find((a) => a.isDefault) || accounts[0];
    }
    if (matchedAcc) {
      result.accountId = matchedAcc._id;
      result.accountName = matchedAcc.name;
    }
  }

  if (!result.categoryName && result.accountCode) {
    const preset = SKR42_PONY_CATEGORIES.find((c) => c.code === result.accountCode);
    if (preset) {
      result.categoryName = preset.name;
      if (!result.sphere) result.sphere = preset.sphere;
    }
  }

  // Duplikat-Pruefung gegen bestehende Buchungen
  result.duplicateMatch = findDuplicateEntry(result, recentEntries);

  return result;
}

/* ============================================================================
   HAUPTFUNKTION: QUALITY-FIRST HYBRID BELEG-ANALYSE (v60)
   ============================================================================ */

export async function analyzeFinanceDocument(params: {
  buffer: Buffer;
  mimeType: string;
  filename?: string;
  forceEngine?: 'auto' | 'local' | 'vision';
}): Promise<FinanceOcrExtractedData> {
  const startedAt = Date.now();

  const [cfg, binaries, cols] = await Promise.all([
    getFinanceOcrRuntimeConfig(),
    probeLocalOcrBinaries(false),
    getCollections(),
  ]);

  const [horsesDocs, recentEntries, accounts, costCenters] = await Promise.all([
    cols.ponyHorses.find({ active: true, isFooter: { $ne: true } }).toArray(),
    cols.financeEntries.find({}).sort({ date: -1, createdAt: -1 }).limit(350).toArray(),
    cols.financeAccounts.find({}).toArray(),
    cols.financeCostCenters.find({ active: true }).toArray(),
  ]);

  const horseNames = Array.from(
    new Set([
      ...horsesDocs.map((h) => h.name).filter(Boolean),
      ...DEFAULT_PONY_NAMES,
    ])
  );

  // Top-Lieferanten fuer Live-Buchhaltungskontext im Vision-Prompt zusammenstellen
  const supplierMap = new Map<string, { counterparty: string; accountCode: string; categoryName: string; count: number }>();
  for (const e of recentEntries) {
    const key = normalizeVendorKey(e.counterparty || '');
    if (key.length < 3) continue;
    const prev = supplierMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      supplierMap.set(key, {
        counterparty: e.counterparty,
        accountCode: e.accountCode,
        categoryName: e.categoryName,
        count: 1,
      });
    }
  }
  const frequentSuppliers = Array.from(supplierMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  const liveCtx: LiveBookingContext = {
    horseNames,
    costCenters,
    accounts,
    frequentSuppliers,
  };

  const lowerName = (params.filename || '').toLowerCase();
  const isXml =
    params.mimeType === 'application/xml' ||
    params.mimeType === 'text/xml' ||
    lowerName.endsWith('.xml');
  const isPdf = params.mimeType === 'application/pdf' || lowerName.endsWith('.pdf');

  const canUseVision =
    cfg.visionProvider !== 'none' &&
    (Boolean(cfg.apiKey) ||
      (cfg.visionProvider === 'openai' && isLocalOpenAiBaseUrl(cfg.visionBaseUrl)));

  const effectiveMode =
    params.forceEngine && params.forceEngine !== 'auto'
      ? params.forceEngine
      : cfg.mode;

  const warnings: string[] = [];
  let extracted: FinanceOcrExtractedData | null = null;

  // STUFE 0: E-Rechnung (XRechnung .xml oder ZUGFeRD/Factur-X eingebettet im PDF) -> < 10 ms, 100 % exakt!
  if (isXml) {
    const xmlStr = params.buffer.toString('utf8');
    const parsedXml = parseInvoiceXmlString(xmlStr, horseNames);
    if (parsedXml) {
      extracted = parsedXml;
    } else {
      warnings.push('XML-Datei enthielt keine erkannte ZUGFeRD- oder XRechnung-Struktur.');
    }
  } else if (isPdf && effectiveMode !== 'vision') {
    try {
      const embeddedXml = findEmbeddedInvoiceXmlInPdf(params.buffer);
      if (embeddedXml) {
        const parsedXml = parseInvoiceXmlString(embeddedXml, horseNames);
        if (parsedXml) {
          extracted = parsedXml;
        }
      }
    } catch {
      // Weiter mit pdftotext / Vision
    }
  }

  // STUFE 1: Digitale PDFs lokal via pdftotext (schnell & offline)
  if (!extracted && isPdf && effectiveMode !== 'vision' && binaries.pdftotextAvailable) {
    try {
      const pdfText = await extractTextViaPdftotext(params.buffer);
      if (pdfText.replace(/\s+/g, '').length >= 25) {
        const parsed = parseGermanReceiptText(pdfText, horseNames, 'pdftotext');
        // Nur direkt uebernehmen, wenn Betrag klar erkannt UND kein Mathe-Widerspruch (oder kein Vision verfuegbar)
        const strongLocal =
          parsed.amountGross !== null && parsed.mathCheck?.status !== 'mismatch';
        if (strongLocal || effectiveMode === 'local' || !canUseVision) {
          extracted = parsed;
        }
      }
    } catch (err) {
      console.error('pdftotext error:', err);
    }
  }

  // STUFE 2: KI-Vision (Fast-First mit thinkingBudget=0 + automatischer Deep-Thinking-Retry bei Mathe-Mismatch!)
  const shouldTryVision =
    !extracted &&
    canUseVision &&
    (effectiveMode === 'vision' || effectiveMode === 'hybrid');

  if (shouldTryVision) {
    try {
      if (cfg.visionProvider === 'gemini') {
        const mime = isPdf ? 'application/pdf' : params.mimeType || 'image/jpeg';
        // Pass 1: Schnell (thinkingBudget: 0)
        const pass1 = await callGeminiVisionOnce(cfg, params.buffer, mime, liveCtx, 0, null);
        let candidate = visionPayloadToExtractedData(pass1.parsed, 'gemini', horseNames);

        // Pass 2 (Quality-First Safety Net): Bei fehlendem Betrag oder Mathe-Abweichung automatisch tiefer pruefen
        const needsDeepRetry =
          candidate.amountGross === null ||
          candidate.mathCheck?.status === 'mismatch';

        if (needsDeepRetry && supportsGeminiThinkingConfig(cfg.visionModel || 'gemini-2.5-flash')) {
          try {
            const hint =
              candidate.amountGross === null
                ? 'Im ersten Durchgang wurde kein eindeutiger Brutto-Endbetrag gefunden.'
                : candidate.mathCheck?.note || 'Netto + MwSt. stimmten nicht mit dem Bruttobetrag ueberein.';
            const pass2 = await callGeminiVisionOnce(cfg, params.buffer, mime, liveCtx, 512, hint);
            const retryCandidate = visionPayloadToExtractedData(pass2.parsed, 'gemini', horseNames);
            retryCandidate.usedThinkingRetry = true;

            const scoreCandidate = (c: FinanceOcrExtractedData): number =>
              (c.amountGross !== null ? 4 : 0) +
              (c.mathCheck?.status === 'ok' ? 4 : c.mathCheck?.status === 'unknown' ? 1 : 0) +
              (c.date ? 2 : 0) +
              (c.counterparty ? 2 : 0);

            if (scoreCandidate(retryCandidate) >= scoreCandidate(candidate)) {
              candidate = retryCandidate;
            }
          } catch {
            // Bei Retry-Fehler einfach Ergebnis aus Pass 1 behalten
          }
        }

        extracted = candidate;
      } else if (cfg.visionProvider === 'openai') {
        let imgBuf = params.buffer;
        let imgMime = params.mimeType || 'image/jpeg';
        if (isPdf) {
          const converted = binaries.pdftoppmAvailable
            ? await convertPdfFirstPageToPng(params.buffer)
            : null;
          if (!converted) {
            throw new Error('Für PDF-Vision über OpenAI-API wird poppler-utils (pdftoppm) benötigt.');
          }
          imgBuf = converted;
          imgMime = 'image/png';
        }
        const pass1 = await callOpenAiCompatibleVision(cfg, imgBuf, imgMime, liveCtx, null);
        let candidate = visionPayloadToExtractedData(pass1.parsed, 'openai', horseNames);
        if (candidate.amountGross === null || candidate.mathCheck?.status === 'mismatch') {
          try {
            const hint =
              candidate.mathCheck?.note || 'Betrag oder Steueraufteilung bitte exakt nachrechnen.';
            const pass2 = await callOpenAiCompatibleVision(cfg, imgBuf, imgMime, liveCtx, hint);
            const retryCandidate = visionPayloadToExtractedData(pass2.parsed, 'openai', horseNames);
            retryCandidate.usedThinkingRetry = true;
            if (retryCandidate.amountGross !== null) {
              candidate = retryCandidate;
            }
          } catch {
            // Pass 1 behalten
          }
        }
        extracted = candidate;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vision-KI nicht erreichbar';
      warnings.push(`KI-Vision Hinweis: ${msg} — weiche auf lokales OCR aus.`);
    }
  }

  // STUFE 3: Lokales Tesseract OCR
  if (!extracted && !isXml) {
    if (binaries.tesseractAvailable) {
      let ocrImg = params.buffer;
      let ext = params.mimeType === 'image/png' ? '.png' : '.jpg';
      if (isPdf) {
        if (binaries.pdftoppmAvailable) {
          const pngBuf = await convertPdfFirstPageToPng(params.buffer);
          if (pngBuf) {
            ocrImg = pngBuf;
            ext = '.png';
          } else {
            warnings.push('PDF-Seite konnte nicht in ein Bild für Tesseract umgewandelt werden.');
          }
        } else {
          warnings.push('Für gescannte PDFs bitte poppler-utils auf dem Server installieren.');
        }
      }

      if (!isPdf || ext === '.png') {
        const tessText = await extractTextViaTesseract(ocrImg, ext);
        if (tessText.length > 0) {
          extracted = parseGermanReceiptText(tessText, horseNames, 'tesseract');
        } else {
          warnings.push('Tesseract konnte keinen Text im Bild erkennen — bitte gut beleuchtet fotografieren.');
        }
      }
    } else {
      warnings.push(
        'Lokales OCR (tesseract-ocr) ist auf diesem Server noch nicht installiert. Installiere es mit: sudo apt install -y tesseract-ocr tesseract-ocr-deu poppler-utils — oder hinterlege im Admin-Center unter „Beleg-OCR“ einen Vision-API-Key.'
      );
    }
  }

  // STUFE 4: Fallback
  if (!extracted) {
    extracted = {
      engine: 'fallback',
      confidence: 'niedrig',
      type: 'expense',
      status: 'paid',
      amountGross: null,
      amountNet: null,
      taxAmount: null,
      vatRate: null,
      vatBreakdown: [],
      mathCheck: { status: 'unknown', note: null, expectedGross: null },
      duplicateMatch: null,
      date: todayYmd(),
      dueDate: null,
      counterparty: '',
      title: '',
      invoiceNumber: null,
      description: '',
      sphere: null,
      accountCode: null,
      categoryName: null,
      costCenterId: null,
      costCenterName: null,
      accountId: null,
      accountName: null,
      paymentMethod: null,
      horseName: null,
      learnedFromHistory: false,
      learnedMatchLabel: null,
      rawTextPreview: '',
      warnings: [],
    };
  }

  extracted.warnings = [...warnings, ...extracted.warnings];
  extracted.processingMs = Math.max(1, Date.now() - startedAt);

  // STUFE 5: Lieferanten-Lernautomatik, Standardkonto & Duplikat-Pruefung
  return enrichWithSupplierHistoryAndDefaults(
    extracted,
    recentEntries,
    accounts,
    costCenters
  );
}

/** Kurzer Verbindungstest fuer den Admin-Center Button */
export async function testFinanceVisionConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = await getFinanceOcrRuntimeConfig();
  if (cfg.visionProvider === 'none') {
    return { ok: false, message: 'Kein Vision-Anbieter ausgewählt.' };
  }
  if (cfg.visionProvider === 'gemini') {
    if (!cfg.apiKey) return { ok: false, message: 'Bitte zuerst einen Gemini API-Key speichern.' };
    const baseUrl = (cfg.visionBaseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const model = (cfg.visionModel || 'gemini-2.5-flash').trim();
    const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Antworte nur mit OK.' }] }],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      return { ok: false, message: `Gemini Fehler HTTP ${res.status}: ${t.slice(0, 140)}` };
    }
    return { ok: true, message: `Verbindung zu Gemini (${model}) erfolgreich!` };
  }

  const baseUrl = (cfg.visionBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  if (!cfg.apiKey && !isLocalOpenAiBaseUrl(baseUrl)) {
    return { ok: false, message: 'Bitte zuerst einen API-Key speichern.' };
  }
  const model = (cfg.visionModel || 'gpt-4o-mini').trim();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 8,
      messages: [{ role: 'user', content: 'Antworte nur mit OK.' }],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    return { ok: false, message: `Vision-API Fehler HTTP ${res.status}: ${t.slice(0, 140)}` };
  }
  return { ok: true, message: `Verbindung zu ${model} erfolgreich!` };
}

export function createOcrTempId(): string {
  return crypto.randomUUID();
}
