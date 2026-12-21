import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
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
  FinanceOcrEngineUsed,
  FinanceOcrExtractedData,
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
  // Deutsches Format 1.234,56 -> 1234.56
  if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(clean)) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d{2}$/.test(clean)) {
    clean = clean.replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+\.\d{2}$/.test(clean)) {
    clean = clean.replace(/,/g, '');
  } else if (!/^\d+\.\d{2}$/.test(clean)) {
    return null;
  }
  const n = Number(clean);
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return Math.round(n * 100) / 100;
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

  // Zuerst Zeilen mit typischen Firmen- oder Praxis-Endungen bevorzugen
  for (const raw of lines.slice(0, 14)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 3 || line.length > 70) continue;
    if (skipPattern.test(line)) continue;
    if (/^\d[\d\s.,:/-]+$/.test(line)) continue;
    if (/\b(gmbh|ug|ag|kg|ohg|gbr|e\.?\s*v\.?|praxis|tierarzt|tierklinik|hufschmied|markt|handel|bau|apotheke|bäckerei|metzgerei|getränke|service|werkstatt)\b/i.test(line)) {
      return line.replace(/^[*#\-•\s]+|[*#\-•\s]+$/g, '').slice(0, 80);
    }
  }

  // Sonst erste sinnvolle Kopfzeile ohne reine Zahlen/Adressen
  for (const raw of lines.slice(0, 8)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 3 || line.length > 65) continue;
    if (skipPattern.test(line)) continue;
    if (/^\d{5}\s+[A-ZÄÖÜ]/.test(line)) continue; // PLZ + Ort
    if (/\b(str\.|straße|strasse|weg\s+\d|platz\s+\d)\b/i.test(line)) continue;
    if (/^[\d\s.,:/+\-€$]+$/.test(line)) continue;
    if ((line.match(/[a-zA-ZÄÖÜäöüß]/g) || []).length >= 3) {
      return line.replace(/^[*#\-•\s]+|[*#\-•\s]+$/g, '').slice(0, 80);
    }
  }
  return '';
}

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

  // 1. Bruttobetrag extrahieren (gewichtete Zeilenanalyse)
  let amountGross: number | null = null;
  let bestAmountScore = -1;

  for (const line of lines) {
    const amounts = extractAmountsFromLine(line);
    if (amounts.length === 0) continue;
    const low = line.toLowerCase();

    if (/(rückgeld|rueckgeld|wechselgeld|gegeben|rabatt|ersparnis|punkte|treuepunkte|mwst\s+betrag|ust\s+betrag|steuerbetrag|nettobetrag|netto\s*:|zwischensumme|subtotal|einzelpreis)/.test(low)) {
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

    // Auf Gesamtzeilen steht der Endbetrag meist ganz rechts
    const candidate = amounts[amounts.length - 1];
    if (score > bestAmountScore || (score === bestAmountScore && amountGross !== null && candidate > amountGross)) {
      bestAmountScore = score;
      amountGross = candidate;
    }
  }

  // Fallback: groesster plausibler Betrag im Dokument
  if (amountGross === null) {
    const allAmounts: number[] = [];
    for (const line of lines) {
      if (/(iban|tel|fax|plz|ust-?id|nr\.|kto)/i.test(line)) continue;
      allAmounts.push(...extractAmountsFromLine(line));
    }
    if (allAmounts.length > 0) {
      amountGross = Math.max(...allAmounts);
      warnings.push('Gesamtbetrag wurde heuristisch geschaetzt — bitte kurz pruefen.');
    }
  }

  // 2. MwSt.-Satz
  let vatRate: number | null = null;
  const has19 = /(19[,.]0*\s*%|mwst\.?\s*19|ust\.?\s*19|\b19\s*%)/.test(textLower);
  const has7 = /(7[,.]0*\s*%|mwst\.?\s*7|ust\.?\s*7|\b7\s*%)/.test(textLower);
  const has0 = /(0[,.]0*\s*%|steuerfrei|kleinunternehmer|§\s*19\s*ustg|umsatzsteuerfrei)/.test(textLower);
  if (has19 && !has7) vatRate = 19;
  else if (has7 && !has19) vatRate = 7;
  else if (has19 && has7) vatRate = 19; // Mischbon -> hoeherer Satz als Vorschlag, Hinweis geben
  else if (has0) vatRate = 0;

  if (has19 && has7) {
    warnings.push('Beleg enthaelt 7 % und 19 % MwSt. — Steuersatz bei Bedarf anpassen.');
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

  // Zahlungsziel in Tagen erkennen (z. B. "zahlbar innerhalb von 14 Tagen")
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

  // Titel sinnvoll zusammensetzen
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

  return {
    engine,
    confidence,
    type,
    status,
    amountGross,
    vatRate: vatRate !== null ? vatRate : catGuess?.defaultVat ?? null,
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
    // Erst Deutsch + Englisch versuchen, dann Fallback auf Deutsch oder Standard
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
   VISION-KI EXTRAKTION (Google Gemini oder OpenAI-kompatibel / Ollama)
   ============================================================================ */

interface VisionJsonPayload {
  type?: string;
  amountGross?: number | string | null;
  vatRate?: number | string | null;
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

function buildVisionPrompt(horseNames: string[]): string {
  const catList = SKR42_PONY_CATEGORIES.map(
    (c) => `${c.code}: ${c.name} (${c.type}, ${c.sphere}, ${c.defaultVat}% USt)`
  ).join('\n');

  return [
    'Du bist ein Buchhaltungs-Assistent fuer einen deutschen Verein/Betrieb (SKR 42).',
    'Lies den angehaengten Kassenbon, die Rechnung oder den Beleg exakt aus und antworte AUSSCHLIESSLICH mit einem gueltigen JSON-Objekt (ohne Markdown-Codeblock, ohne Zusatztext).',
    '',
    'JSON-Schema:',
    '{',
    '  "type": "expense" oder "income",',
    '  "amountGross": Brutto-Endbetrag als Zahl mit Punkt (z. B. 48.90) oder null,',
    '  "vatRate": 0, 7 oder 19 (Zahl) oder null,',
    '  "date": "YYYY-MM-DD" (Beleg-/Rechnungsdatum) oder null,',
    '  "dueDate": "YYYY-MM-DD" (Faelligkeitsdatum falls vorhanden) oder null,',
    '  "counterparty": "Name des Ausstellers / Geschaeftspartners" (kurz & sauber),',
    '  "title": "Kurzer Verwendungszweck (z. B. Raiffeisen – Heu & Futter)",',
    '  "invoiceNumber": "Rechnungs- oder Belegnummer" oder null,',
    '  "accountCode": "Passender 5-stelliger SKR-42 Code aus der Liste unten" oder null,',
    '  "paymentMethod": "bar" | "karte" | "ueberweisung" | "lastschrift" | "paypal" | null,',
    '  "horseName": "Pferdename falls im Beleg erwaehnt" oder null,',
    '  "summary": "Kurze Stichpunkte zu den wichtigsten Positionen (max. 160 Zeichen)"',
    '}',
    '',
    `Bekannte Pferde / Einheiten: ${horseNames.join(', ')}`,
    'Verfuegbare SKR-42 Kategorien:',
    catList,
  ].join('\n');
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

async function callGeminiVision(
  cfg: EffectiveFinanceOcrRuntimeConfig,
  buffer: Buffer,
  mimeType: string,
  horseNames: string[]
): Promise<{ parsed: VisionJsonPayload; rawText: string }> {
  if (!cfg.apiKey) {
    throw new Error('Kein Gemini API-Key konfiguriert.');
  }
  const baseUrl = (cfg.visionBaseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const model = (cfg.visionModel || 'gemini-2.5-flash').trim();
  const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

  const prompt = buildVisionPrompt(horseNames);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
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
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });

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
  horseNames: string[]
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
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildVisionPrompt(horseNames) },
            { type: 'image_url', image_url: { url: dataUrl } },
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

function visionPayloadToExtractedData(
  v: VisionJsonPayload,
  engine: 'gemini' | 'openai',
  horseNames: string[]
): FinanceOcrExtractedData {
  const rawAmt =
    typeof v.amountGross === 'number'
      ? v.amountGross
      : typeof v.amountGross === 'string'
      ? parseAmountToken(v.amountGross)
      : null;
  const amountGross =
    rawAmt !== null && Number.isFinite(rawAmt) && rawAmt > 0 && rawAmt < 1_000_000
      ? Math.round(rawAmt * 100) / 100
      : null;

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

  return {
    engine,
    confidence: signals >= 3 && amountGross !== null ? 'hoch' : amountGross !== null ? 'mittel' : 'niedrig',
    type,
    status,
    amountGross,
    vatRate: vatRate !== null ? vatRate : matchedCat?.defaultVat ?? null,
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
}

/* ============================================================================
   LIEFERANTEN-LERNAUTOMATIK AUS BISHERIGEN BUCHUNGEN (MongoDB)
   ============================================================================ */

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

  // Kostenstelle automatisch anhand von SKR-42 Code oder Sphaere zuordnen (falls noch offen)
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

  // Konto automatisch anhand der Zahlungsart zuordnen (Bar -> Barkasse, sonst Haupt-Bankkonto)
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

  // Wenn Kategorie noch fehlt, aber Standard-Ausgabe gesetzt ist -> Default SKR 42 nach Sphaere
  if (!result.categoryName && result.accountCode) {
    const preset = SKR42_PONY_CATEGORIES.find((c) => c.code === result.accountCode);
    if (preset) {
      result.categoryName = preset.name;
      if (!result.sphere) result.sphere = preset.sphere;
    }
  }

  return result;
}

/* ============================================================================
   HAUPTFUNKTION: HYBRID BELEG-ANALYSE
   ============================================================================ */

export async function analyzeFinanceDocument(params: {
  buffer: Buffer;
  mimeType: string;
  filename?: string;
  forceEngine?: 'auto' | 'local' | 'vision';
}): Promise<FinanceOcrExtractedData> {
  const [cfg, binaries, cols] = await Promise.all([
    getFinanceOcrRuntimeConfig(),
    probeLocalOcrBinaries(),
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

  const isPdf =
    params.mimeType === 'application/pdf' ||
    (params.filename || '').toLowerCase().endsWith('.pdf');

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

  // 1. Digitale PDFs zuerst blitzschnell & 100% lokal per pdftotext lesen (ausser forceEngine === 'vision')
  if (isPdf && effectiveMode !== 'vision' && binaries.pdftotextAvailable) {
    try {
      const pdfText = await extractTextViaPdftotext(params.buffer);
      if (pdfText.replace(/\s+/g, '').length >= 25) {
        const parsed = parseGermanReceiptText(pdfText, horseNames, 'pdftotext');
        if (parsed.amountGross !== null || effectiveMode === 'local' || !canUseVision) {
          extracted = parsed;
        }
      }
    } catch (err) {
      console.error('pdftotext error:', err);
    }
  }

  // 2. Vision-KI (bei Modus 'vision' oder 'hybrid' wenn Vision konfiguriert & noch kein starkes lokales Ergebnis)
  const shouldTryVision =
    !extracted &&
    canUseVision &&
    (effectiveMode === 'vision' || effectiveMode === 'hybrid');

  if (shouldTryVision) {
    try {
      if (cfg.visionProvider === 'gemini') {
        const { parsed } = await callGeminiVision(
          cfg,
          params.buffer,
          isPdf ? 'application/pdf' : params.mimeType || 'image/jpeg',
          horseNames
        );
        extracted = visionPayloadToExtractedData(parsed, 'gemini', horseNames);
      } else if (cfg.visionProvider === 'openai') {
        let imgBuf = params.buffer;
        let imgMime = params.mimeType || 'image/jpeg';
        if (isPdf) {
          const converted = binaries.pdftoppmAvailable
            ? await convertPdfFirstPageToPng(params.buffer)
            : null;
          if (!converted) {
            throw new Error('Fuer PDF-Vision ueber OpenAI-API wird poppler-utils (pdftoppm) benoetigt.');
          }
          imgBuf = converted;
          imgMime = 'image/png';
        }
        const { parsed } = await callOpenAiCompatibleVision(cfg, imgBuf, imgMime, horseNames);
        extracted = visionPayloadToExtractedData(parsed, 'openai', horseNames);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vision-KI nicht erreichbar';
      warnings.push(`KI-Vision Hinweis: ${msg} — weiche auf lokales OCR aus.`);
    }
  }

  // 3. Lokales Tesseract OCR (Standard im Local-Modus oder Fallback im Hybrid-Modus)
  if (!extracted) {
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
            warnings.push('PDF-Seite konnte nicht in ein Bild fuer Tesseract umgewandelt werden.');
          }
        } else {
          warnings.push('Fuer gescannte PDFs bitte poppler-utils auf dem Server installieren.');
        }
      }

      if (!isPdf || ext === '.png') {
        const tessText = await extractTextViaTesseract(ocrImg, ext);
        if (tessText.length > 0) {
          extracted = parseGermanReceiptText(tessText, horseNames, 'tesseract');
        } else {
          warnings.push('Tesseract konnte keinen Text im Bild erkennen — versuche den Thermobon-Filter oder bessere Beleuchtung.');
        }
      }
    } else {
      warnings.push(
        'Lokales OCR (tesseract-ocr) ist auf diesem Server noch nicht installiert. Installiere es mit: sudo apt install -y tesseract-ocr tesseract-ocr-deu poppler-utils — oder hinterlege im Admin-Center unter „Beleg-OCR“ einen Vision-API-Key.'
      );
    }
  }

  // 4. Fallback falls weder lokal noch Vision Daten liefern konnte
  if (!extracted) {
    extracted = {
      engine: 'fallback',
      confidence: 'niedrig',
      type: 'expense',
      status: 'paid',
      amountGross: null,
      vatRate: null,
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

  // 5. Lieferanten-Lernautomatik & Standard-Konto/Kostenstelle anreichern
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
    return { ok: false, message: 'Kein Vision-Anbieter ausgewaehlt.' };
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

  // OpenAI-kompatibel / Ollama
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
