export interface ParsedImportRow {
  rowNumber: number;
  name: string;
  price: number;
  barcode: string;
  category: string;
  shelf_level: number | null;
  stock: number;
  warning?: string;
}

const HEADER_ALIASES = {
  name: ['ชื่อสินค้า', 'ชื่อ', 'สินค้า', 'product', 'name', 'product_name', 'item'],
  price: ['ราคาขาย', 'ราคา', 'price', 'selling_price', 'unit_price'],
  barcode: ['บาร์โค้ด', 'รหัสบาร์โค้ด', 'barcode', 'ean', 'sku', 'code'],
  category: ['หมวดหมู่', 'หมวด', 'ประเภท', 'category', 'group'],
  level: ['ชั้นที่วาง', 'ชั้นวาง', 'ชั้น', 'level', 'shelf_level', 'tier'],
  stock: ['จำนวนคงเหลือ', 'คงเหลือ', 'สต็อก', 'สต็อค', 'จำนวน', 'stock', 'qty', 'quantity'],
};

function normalizeHeader(cell: string): string {
  return String(cell ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[()[\]{}]/g, '');
}

function matchColumnIndex(headers: string[], aliases: string[]): number {
  const normAliases = aliases.map((a) => normalizeHeader(a));
  for (let i = 0; i < headers.length; i++) {
    const h = normalizeHeader(headers[i]);
    if (!h) continue;
    if (normAliases.some((a) => h === a || h.includes(a))) {
      return i;
    }
  }
  return -1;
}

function parsePriceValue(raw: unknown): number {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return Math.max(0, raw);
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function parseLevelValue(raw: unknown): number | null {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === 'ไม่ระบุ') return null;
  const match = str.match(/[1-4]/);
  if (!match) return null;
  return Number(match[0]);
}

function parseStockValue(raw: unknown): number {
  const str = String(raw ?? '').trim();
  if (!str) return 10;
  const num = Number(str.replace(/[^0-9]/g, ''));
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 10;
}

export function parseMatrixToImportRows(
  matrix: unknown[][],
  defaultCategory: string
): ParsedImportRow[] {
  const cleanedRows = matrix
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
    .filter((r) => r.some((cell) => cell.length > 0));

  if (cleanedRows.length === 0) return [];

  const firstRow = cleanedRows[0];
  const idxName = matchColumnIndex(firstRow, HEADER_ALIASES.name);
  const idxPrice = matchColumnIndex(firstRow, HEADER_ALIASES.price);
  const idxBarcode = matchColumnIndex(firstRow, HEADER_ALIASES.barcode);
  const idxCategory = matchColumnIndex(firstRow, HEADER_ALIASES.category);
  const idxLevel = matchColumnIndex(firstRow, HEADER_ALIASES.level);
  const idxStock = matchColumnIndex(firstRow, HEADER_ALIASES.stock);

  const hasHeader = idxName !== -1 || idxPrice !== -1 || idxCategory !== -1 || idxBarcode !== -1;

  const colName = hasHeader ? (idxName !== -1 ? idxName : 0) : 0;
  const colPrice = hasHeader ? (idxPrice !== -1 ? idxPrice : 1) : 1;
  const colBarcode = hasHeader ? idxBarcode : 2;
  const colCategory = hasHeader ? idxCategory : 3;
  const colLevel = hasHeader ? idxLevel : 4;
  const colStock = hasHeader ? idxStock : 5;

  const dataStart = hasHeader ? 1 : 0;
  const result: ParsedImportRow[] = [];

  for (let i = dataStart; i < cleanedRows.length; i++) {
    const row = cleanedRows[i];
    const name = stripLeadingListMarkers(String(row[colName] ?? ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (!name) continue;

    const price = parsePriceValue(row[colPrice]);
    const barcode = colBarcode >= 0 ? String(row[colBarcode] ?? '').trim() : '';
    const category =
      (colCategory >= 0 ? String(row[colCategory] ?? '').trim() : '') || defaultCategory || 'สินค้าทั่วไป';
    const shelf_level = colLevel >= 0 ? parseLevelValue(row[colLevel]) : null;
    const stock = colStock >= 0 ? parseStockValue(row[colStock]) : 10;

    let warning: string | undefined;
    if (price <= 0) {
      warning = 'ราคาเป็น 0 บาท';
    }

    result.push({
      rowNumber: i + 1,
      name,
      price,
      barcode,
      category,
      shelf_level,
      stock,
      warning,
    });
  }

  return result;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parsePastedSpreadsheetText(text: string, defaultCategory: string): ParsedImportRow[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];
  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Auto-detect tab (Google Sheets / Excel copy-paste), pipe, or comma delimiter
  const sample = lines[0];
  let delimiter = '\t';
  if (sample.includes('\t')) delimiter = '\t';
  else if (sample.includes('|')) delimiter = '|';
  else delimiter = ',';

  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseMatrixToImportRows(matrix, defaultCategory);
}

export async function parseUploadedSpreadsheetFile(
  file: File,
  defaultCategory: string
): Promise<ParsedImportRow[]> {
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = await file.text();
    return parsePastedSpreadsheetText(text, defaultCategory);
  }

  const [buffer, XLSX] = await Promise.all([file.arrayBuffer(), import('xlsx')]);
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  return parseMatrixToImportRows(matrix, defaultCategory);
}

export function downloadImportTemplateCsv(shelfCode: string, _defaultCategory = ''): void {
  const rows = [
    ['ชื่อสินค้า', 'ราคาขาย', 'บาร์โค้ด', 'ชั้นที่วาง', 'จำนวนคงเหลือ'],
    ['โซฟี คูลลิ่งเฟรช 23 ซม. (14 ชิ้น)', '59', '8851111402315', '4', '15'],
    ['ยาสีฟันคอลเกต 150 กรัม', '55', '8850006341502', '2', '20'],
    ['ครีมซองเซรั่มวิตามินซี', '39', '8859497300105', '1', '25'],
  ];
  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kookkikminimart-template-${shelfCode || 'shelf'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface QuickPastePreviewRow {
  id: string;
  barcode: string;
  name: string;
  price: number;
  missingPrice?: boolean;
}

export interface QuickPasteParseResult {
  rows: QuickPastePreviewRow[];
  skippedCount: number;
}

const THAI_DIGIT_MAP: Record<string, string> = {
  '๐': '0',
  '๑': '1',
  '๒': '2',
  '๓': '3',
  '๔': '4',
  '๕': '5',
  '๖': '6',
  '๗': '7',
  '๘': '8',
  '๙': '9',
};

function convertThaiDigits(input: string): string {
  return input.replace(/[๐-๙]/g, (ch) => THAI_DIGIT_MAP[ch] ?? ch);
}

export function stripLeadingListMarkers(raw: string): string {
  let cleaned = raw.trim();
  let prev = '';
  while (cleaned !== prev) {
    prev = cleaned;
    cleaned = cleaned
      .replace(/^([*\-–—•▪▫‣◦·]+|\d+[.)])\s*/, '')
      .trim();
  }
  return cleaned;
}

function cleanParsedProductName(rawName: string): string {
  return stripLeadingListMarkers(rawName)
    .replace(/^[\s|\t]+/, '')
    .replace(/[\s\-:=–—|\t,*]+$/, '')
    .replace(/\s+ราคา$/, '')
    .replace(/[\s\-:=–—|\t,*]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumericPrice(rawNum: string): number {
  const num = Number(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

export function parseQuickPasteProductLines(rawText: string): QuickPasteParseResult {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const rows: QuickPastePreviewRow[] = [];
  let skippedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = stripLeadingListMarkers(convertThaiDigits(lines[i]));
    if (!line) {
      skippedCount++;
      continue;
    }

    // Step 1: Check if the line starts with an 8-13 digit barcode (with or without "|" or tab/comma separator)
    let barcode = '';
    let remainder = line;
    const leadingBarcodeMatch = line.match(/^(\d{8,13})(?:\s*\|\s*|\s*[\t,;]\s*|\s+)(.+)$/);
    if (leadingBarcodeMatch) {
      barcode = leadingBarcodeMatch[1];
      remainder = stripLeadingListMarkers(leadingBarcodeMatch[2]);
    } else if (/^\d{8,13}$/.test(line)) {
      // Barcode-only line with no product name -> skip
      skippedCount++;
      continue;
    }

    // Step 2: Primary rule — last number group at end of remainder (with or without "บาท")
    const trailingMatch = remainder.match(
      /^(.*?)(\d[\d,]*(?:\.\d+)?)\s*(?:บาท|บ\.|฿|\.-|baht|thb)?\s*$/i
    );

    if (trailingMatch) {
      const name = cleanParsedProductName(trailingMatch[1]);
      if (!name) {
        skippedCount++;
        continue;
      }
      rows.push({
        id: `qp-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        barcode,
        name,
        price: parseNumericPrice(trailingMatch[2]),
        missingPrice: false,
      });
      continue;
    }

    // Step 3: Fallback — find the last number group anywhere in remainder
    const allNumbers = Array.from(remainder.matchAll(/(\d[\d,]*(?:\.\d+)?)/g));
    if (allNumbers.length > 0) {
      const last = allNumbers[allNumbers.length - 1];
      const matchIndex = last.index ?? 0;
      const name = cleanParsedProductName(remainder.slice(0, matchIndex));
      if (!name) {
        skippedCount++;
        continue;
      }
      rows.push({
        id: `qp-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        barcode,
        name,
        price: parseNumericPrice(last[1]),
        missingPrice: false,
      });
      continue;
    }

    // Step 4: No number found — keep product name (and optional barcode) with price 0 so staff can edit or delete
    const fallbackName = cleanParsedProductName(remainder);
    if (!fallbackName) {
      skippedCount++;
      continue;
    }
    rows.push({
      id: `qp-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      barcode,
      name: fallbackName,
      price: 0,
      missingPrice: true,
    });
  }

  return { rows, skippedCount };
}

