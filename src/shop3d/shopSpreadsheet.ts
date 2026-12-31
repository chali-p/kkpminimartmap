import type * as XLSXTypes from 'xlsx';
import type { ShopItem, ShopProduct } from './createShopEngine';
import { getCategoriesForShelf, normalizeProduct } from './catalogStore';
import {
  K1_DOORS,
  K1_DOOR_CATEGORY_MAP,
  K1_TIERS,
  type K1DoorNumber,
  type K1TierNumber,
  getK1DoorNumber,
  getK1TierNumber,
} from './k1FridgeProducts';

export const ALL_SHOP_SHEET_HEADERS = [
  'รหัสเชลฟ์',
  'ชื่อเชลฟ์',
  'หมวดหมู่',
  'ชั้นที่วาง',
  'ชั้นในตู้แช่',
  'ชื่อสินค้า',
  'ราคาขาย',
  'บาร์โค้ด',
  'จำนวนคงเหลือ',
  'สถานะแสดง',
] as const;

export interface AllShopExportRow {
  zone: string;
  shelfName: string;
  category: string;
  shelfLevelLabel: string;
  fridgeTierLabel: string;
  name: string;
  price: number | '';
  barcode: string;
  stock: number | '';
  statusLabel: string;
  isPlaceholder?: boolean;
}

export interface ParsedAllShopRow {
  rowNumber: number;
  zone: string;
  shelfName: string;
  category: string;
  shelf_level: number | null;
  fridge_tier: number | null;
  name: string;
  price: number;
  barcode: string;
  stock: number;
  hidden: boolean;
  warning?: string;
  /** True when imported from 4-column horizontal layout (preserves existing category/stock/hidden on matched items) */
  preserveExistingMeta?: boolean;
  /** True when a K1 row did not specify door/tier so existing K1 door/tier should be preserved */
  k1LevelUnparsed?: boolean;
}

export const HORIZONTAL_SUB_HEADERS = ['ชื่อสินค้า', 'ราคาขาย', 'บาร์โค้ด', 'ชั้นที่วาง'] as const;

export const SHELF_LEVEL_DROPDOWN_OPTIONS = [
  'ไม่ระบุชั้น',
  'ชั้น 1',
  'ชั้น 2',
  'ชั้น 3',
  'ชั้น 4',
] as const;

export interface HorizontalShelfBlock {
  zone: string;
  shelfName: string;
  headerLabel: string;
  isK1: boolean;
  rows: Array<{
    name: string;
    price: number | '';
    barcode: string;
    levelLabel: string;
    isEmptyPlaceholder?: boolean;
  }>;
}

export interface AllShopImportResult {
  nextProducts: ShopProduct[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  touchedZones: string[];
  newCategoriesByZone: Record<string, string[]>;
}

const ALL_SHOP_HEADER_ALIASES = {
  zone: ['รหัสเชลฟ์', 'เชลฟ์', 'รหัสโซน', 'โซน', 'zone', 'shelf', 'shelf_code', 'zone_code'],
  shelfName: ['ชื่อเชลฟ์', 'ชื่อชั้นวาง', 'ชื่อโซน', 'shelf_name', 'zone_name'],
  category: ['หมวดหมู่', 'หมวด', 'ประเภท', 'category', 'group'],
  level: ['ชั้นที่วาง', 'บานประตู', 'ชั้นวาง', 'บาน', 'ชั้น', 'level', 'shelf_level', 'door'],
  fridgeTier: ['ชั้นในตู้แช่', 'ชั้นในตู้', 'ชั้นตู้แช่', 'fridge_tier', 'cooler_tier', 'tier_in_fridge'],
  name: ['ชื่อสินค้า', 'สินค้า', 'ชื่อ', 'product', 'name', 'product_name', 'item'],
  price: ['ราคาขาย', 'ราคา', 'price', 'selling_price', 'unit_price'],
  barcode: ['บาร์โค้ด', 'รหัสบาร์โค้ด', 'barcode', 'ean', 'sku'],
  stock: ['จำนวนคงเหลือ', 'คงเหลือ', 'สต็อก', 'สต็อค', 'จำนวน', 'stock', 'qty', 'quantity'],
  status: ['สถานะแสดง', 'สถานะ', 'แสดงซ่อน', 'แสดง/ซ่อน', 'status', 'hidden', 'visible'],
};

function compareZoneCode(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

function normalizeHeader(cell: string): string {
  return String(cell ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[()[\]{}]/g, '');
}

function matchColumnIndex(
  headers: string[],
  aliases: string[],
  excludedIndices: Set<number> = new Set()
): number {
  const normAliases = aliases.map((a) => normalizeHeader(a));
  // Pass 1: exact match
  for (let i = 0; i < headers.length; i++) {
    if (excludedIndices.has(i)) continue;
    const h = normalizeHeader(headers[i]);
    if (!h) continue;
    if (normAliases.some((a) => h === a)) return i;
  }
  // Pass 2: partial match
  for (let i = 0; i < headers.length; i++) {
    if (excludedIndices.has(i)) continue;
    const h = normalizeHeader(headers[i]);
    if (!h) continue;
    if (normAliases.some((a) => h.includes(a))) return i;
  }
  return -1;
}

function parsePriceValue(raw: unknown): number {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return Math.max(0, raw);
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function parseStockValue(raw: unknown): number {
  const str = String(raw ?? '').trim();
  if (!str) return 10;
  const num = Number(str.replace(/[^0-9]/g, ''));
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 10;
}

function parseLevelValue(raw: unknown, isK1: boolean): number | null {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === 'ไม่ระบุ') return null;
  if (isK1) {
    const match = str.match(/[1-3]/);
    return match ? Number(match[0]) : null;
  }
  const match = str.match(/[1-5]/);
  return match ? Number(match[0]) : null;
}

function parseFridgeTierValue(raw: unknown): K1TierNumber | null {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === 'ไม่ระบุ') return null;
  const match = str.match(/[1-5]/);
  if (!match) return null;
  return Number(match[0]) as K1TierNumber;
}

function parseHiddenValue(raw: unknown): boolean {
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return false;
  return (
    str.includes('ซ่อน') ||
    str === 'hidden' ||
    str === 'false' ||
    str === '0' ||
    str === 'no' ||
    str === 'off'
  );
}

function formatBarcodeCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Prevent scientific notation if Excel saved barcode as numeric
    return Math.round(raw).toLocaleString('en-US', { useGrouping: false });
  }
  return String(raw).trim();
}

function getShelfTierCount(item?: ShopItem): number {
  if (!item) return 4;
  if (item.code.toUpperCase() === 'K1') return 5;
  if (
    item.type === 'shelf' ||
    item.type === 'creamrack' ||
    item.type === 'fridge' ||
    item.type === 'medicine'
  ) {
    return 4;
  }
  return 1;
}

export function buildAllShopExportRows(
  items: ShopItem[],
  products: ShopProduct[],
  customCategoriesMap: Record<string, string[]>,
  options: { includeEmptyTiers: boolean } = { includeEmptyTiers: true }
): AllShopExportRow[] {
  const shelfByCode = new Map<string, ShopItem>();
  for (const it of items) {
    const code = (it.code || '').trim().toUpperCase();
    if (!code) continue;
    if (!shelfByCode.has(code)) {
      shelfByCode.set(code, it);
    }
  }

  const productsByZone = new Map<string, ShopProduct[]>();
  for (const p of products) {
    const zone = (p.zone || '').trim().toUpperCase();
    if (!zone) continue;
    const list = productsByZone.get(zone) || [];
    list.push(p);
    productsByZone.set(zone, list);
  }

  const allZoneCodes = Array.from(
    new Set([...shelfByCode.keys(), ...productsByZone.keys()])
  ).sort(compareZoneCode);

  const rows: AllShopExportRow[] = [];

  for (const zone of allZoneCodes) {
    const shelfItem = shelfByCode.get(zone);
    const shelfName = shelfItem?.name || `เชลฟ์ ${zone}`;
    const zoneProducts = productsByZone.get(zone) || [];

    if (zone === 'K1') {
      // K1: 3 doors x 5 shelves
      for (const doorMeta of K1_DOORS) {
        const doorProducts = zoneProducts.filter((p) => getK1DoorNumber(p) === doorMeta.door);
        for (const tierNum of K1_TIERS) {
          const tierProducts = doorProducts
            .filter((p) => getK1TierNumber(p) === tierNum)
            .sort((a, b) => a.name.localeCompare(b.name, 'th'));

          if (tierProducts.length > 0) {
            for (const p of tierProducts) {
              rows.push({
                zone: 'K1',
                shelfName,
                category: p.category || doorMeta.category,
                shelfLevelLabel: `บาน ${doorMeta.door}`,
                fridgeTierLabel: String(tierNum),
                name: p.name,
                price: p.price,
                barcode: p.barcode || '',
                stock: p.stock ?? 0,
                statusLabel: p.hidden ? 'ซ่อน' : 'แสดง',
              });
            }
          } else if (options.includeEmptyTiers) {
            rows.push({
              zone: 'K1',
              shelfName,
              category: doorMeta.category,
              shelfLevelLabel: `บาน ${doorMeta.door}`,
              fridgeTierLabel: String(tierNum),
              name: '',
              price: '',
              barcode: '',
              stock: '',
              statusLabel: 'แสดง',
              isPlaceholder: true,
            });
          }
        }
      }
      continue;
    }

    // Standard shelf / fixture
    const cats = getCategoriesForShelf(zone, shelfName, products, customCategoriesMap, true);
    const fallbackCategory = cats[0] || shelfName || 'สินค้าทั่วไป';
    const tierCount = getShelfTierCount(shelfItem);
    const tierList = Array.from({ length: tierCount }, (_, idx) => idx + 1);

    for (const tierNum of tierList) {
      const tierProducts = zoneProducts
        .filter((p) => p.shelf_level === tierNum)
        .sort((a, b) => {
          const catCmp = (a.category || '').localeCompare(b.category || '', 'th');
          if (catCmp !== 0) return catCmp;
          return a.name.localeCompare(b.name, 'th');
        });

      if (tierProducts.length > 0) {
        for (const p of tierProducts) {
          rows.push({
            zone,
            shelfName,
            category: p.category || fallbackCategory,
            shelfLevelLabel: String(tierNum),
            fridgeTierLabel: '',
            name: p.name,
            price: p.price,
            barcode: p.barcode || '',
            stock: p.stock ?? 0,
            statusLabel: p.hidden ? 'ซ่อน' : 'แสดง',
          });
        }
      } else if (options.includeEmptyTiers) {
        rows.push({
          zone,
          shelfName,
          category: fallbackCategory,
          shelfLevelLabel: String(tierNum),
          fridgeTierLabel: '',
          name: '',
          price: '',
          barcode: '',
          stock: '',
          statusLabel: 'แสดง',
          isPlaceholder: true,
        });
      }
    }

    // Include products on this shelf that don't have a shelf_level assigned (or > tierCount)
    const otherTierProducts = zoneProducts
      .filter((p) => p.shelf_level == null || !tierList.includes(p.shelf_level))
      .sort((a, b) => {
        const catCmp = (a.category || '').localeCompare(b.category || '', 'th');
        if (catCmp !== 0) return catCmp;
        return a.name.localeCompare(b.name, 'th');
      });

    for (const p of otherTierProducts) {
      rows.push({
        zone,
        shelfName,
        category: p.category || fallbackCategory,
        shelfLevelLabel: p.shelf_level != null ? String(p.shelf_level) : '',
        fridgeTierLabel: '',
        name: p.name,
        price: p.price,
        barcode: p.barcode || '',
        stock: p.stock ?? 0,
        statusLabel: p.hidden ? 'ซ่อน' : 'แสดง',
      });
    }
  }

  return rows;
}

function toMatrix(rows: AllShopExportRow[]): Array<Array<string | number>> {
  return [
    [...ALL_SHOP_SHEET_HEADERS],
    ...rows.map((r) => [
      r.zone,
      r.shelfName,
      r.category,
      r.shelfLevelLabel,
      r.fridgeTierLabel,
      r.name,
      r.price,
      r.barcode,
      r.stock,
      r.statusLabel,
    ]),
  ];
}

function getDateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function exportAllShopToExcel(
  items: ShopItem[],
  products: ShopProduct[],
  customCategoriesMap: Record<string, string[]>,
  options: { includeEmptyTiers: boolean } = { includeEmptyTiers: true }
): Promise<number> {
  const XLSX = await import('xlsx');
  const exportRows = buildAllShopExportRows(items, products, customCategoriesMap, options);
  const matrix = toMatrix(exportRows);
  const ws = XLSX.utils.aoa_to_sheet(matrix);

  // Force barcode column (index 7 / column H) to string cells so 13-digit barcodes stay exact
  for (let r = 1; r < matrix.length; r++) {
    const cellRef = XLSX.utils.encode_cell({ r, c: 7 });
    const cell = ws[cellRef];
    if (cell && cell.v !== '') {
      cell.t = 's';
      cell.v = String(cell.v);
      cell.z = '@';
    }
  }

  ws['!cols'] = [
    { wch: 12 }, // รหัสเชลฟ์
    { wch: 24 }, // ชื่อเชลฟ์
    { wch: 24 }, // หมวดหมู่
    { wch: 12 }, // ชั้นที่วาง
    { wch: 12 }, // ชั้นในตู้แช่
    { wch: 42 }, // ชื่อสินค้า
    { wch: 12 }, // ราคาขาย
    { wch: 18 }, // บาร์โค้ด
    { wch: 14 }, // จำนวนคงเหลือ
    { wch: 12 }, // สถานะแสดง
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'สินค้าทั้งหมด');
  XLSX.writeFile(wb, `kookkikminimart-all-shelves-${getDateStamp()}.xlsx`);
  return exportRows.length;
}

export function exportAllShopToCsv(
  items: ShopItem[],
  products: ShopProduct[],
  customCategoriesMap: Record<string, string[]>,
  options: { includeEmptyTiers: boolean } = { includeEmptyTiers: true }
): number {
  const exportRows = buildAllShopExportRows(items, products, customCategoriesMap, options);
  const matrix = toMatrix(exportRows);
  const csvContent =
    '\uFEFF' +
    matrix
      .map((r) =>
        r
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kookkikminimart-all-shelves-${getDateStamp()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return exportRows.length;
}

export function buildAllShopTsv(
  items: ShopItem[],
  products: ShopProduct[],
  customCategoriesMap: Record<string, string[]>,
  options: { includeEmptyTiers: boolean } = { includeEmptyTiers: true }
): { tsv: string; rowCount: number } {
  const exportRows = buildAllShopExportRows(items, products, customCategoriesMap, options);
  const matrix = toMatrix(exportRows);
  const tsv = matrix
    .map((r) =>
      r
        .map((cell) => String(cell ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' '))
        .join('\t')
    )
    .join('\n');
  return { tsv, rowCount: exportRows.length };
}

export async function downloadAllShopTemplateExcel(): Promise<void> {
  const XLSX = await import('xlsx');
  const sampleMatrix: Array<Array<string | number>> = [
    [...ALL_SHOP_SHEET_HEADERS],
    ['A1', 'น้ำอัดลม', 'น้ำอัดลม', '1', '', 'โค้ก ออริจินัล 325 มล.', 16, '8851959132012', 24, 'แสดง'],
    ['A1', 'น้ำอัดลม', 'น้ำอัดลม', '2', '', 'เป๊ปซี่ 430 มล.', 18, '8858998581018', 18, 'แสดง'],
    ['F1', 'ผ้าอนามัย / ยาสีฟัน', 'ผ้าอนามัย', '4', '', 'โซฟี คูลลิ่งเฟรช 23 ซม. (14 ชิ้น)', 59, '8851111402315', 16, 'แสดง'],
    ['K1', 'ตู้แช่เครื่องดื่ม', 'นม / น้ำผลไม้', 'บาน 1', '1', 'ยูนิฟ เฟรช น้ำแครอทผสมผลไม้รวม', 10, '8850388546469', 15, 'แสดง'],
    ['K1', 'ตู้แช่เครื่องดื่ม', 'น้ำอัดลม / ชา / โยเกิร์ต', 'บาน 2', '3', 'อิชิตัน ชาเขียว รสน้ำผึ้งผสมมะนาว', 15, '8858891300105', 20, 'แสดง'],
    ['K1', 'ตู้แช่เครื่องดื่ม', 'ชูกำลัง / กาแฟ / แอลกอฮอล์', 'บาน 3', '1', 'เอ็ม-150 เครื่องดื่มชูกำลัง', 12, '8851123212021', 30, 'แสดง'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(sampleMatrix);
  for (let r = 1; r < sampleMatrix.length; r++) {
    const ref = XLSX.utils.encode_cell({ r, c: 7 });
    if (ws[ref]) {
      ws[ref].t = 's';
      ws[ref].z = '@';
    }
  }
  ws['!cols'] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 24 },
    { wch: 12 },
    { wch: 12 },
    { wch: 42 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'สินค้าทั้งหมด');
  XLSX.writeFile(wb, 'kookkikminimart-all-shelves-template.xlsx');
}

/* ============================================================================
 * HORIZONTAL SIDE-BY-SIDE SINGLE-SHEET EXPORT (All Shelves Left -> Right)
 * - 4 columns per shelf: ชื่อสินค้า | ราคาขาย | บาร์โค้ด | ชั้นที่วาง + 1 blank gap column
 * - Non-K1 shelves: Excel/Google Sheets Data Validation Dropdown List
 *   ("ไม่ระบุชั้น,ชั้น 1,ชั้น 2,ชั้น 3,ชั้น 4") with default "ไม่ระบุชั้น"
 * - K1 (ตู้แช่เครื่องดื่ม): Preserves existing door & 5-shelf tier intact (no reset)
 * ============================================================================ */

function formatShelfHeaderLabel(zone: string, shelfName: string): string {
  const cleanName = (shelfName || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanName || cleanName.toUpperCase() === zone.toUpperCase()) return zone;
  if (cleanName.toUpperCase().startsWith(`${zone.toUpperCase()}_`)) return cleanName;
  if (cleanName.toUpperCase().startsWith(`${zone.toUpperCase()} `)) {
    return `${zone}_${cleanName.slice(zone.length).trim()}`;
  }
  return `${zone}_${cleanName}`;
}

export function buildHorizontalShelfBlocks(
  items: ShopItem[],
  products: ShopProduct[]
): HorizontalShelfBlock[] {
  const shelfByCode = new Map<string, ShopItem>();
  for (const it of items) {
    const code = (it.code || '').trim().toUpperCase();
    if (!code) continue;
    if (!shelfByCode.has(code)) {
      shelfByCode.set(code, it);
    }
  }

  const productsByZone = new Map<string, ShopProduct[]>();
  for (const p of products) {
    const zone = (p.zone || '').trim().toUpperCase();
    if (!zone) continue;
    const list = productsByZone.get(zone) || [];
    list.push(p);
    productsByZone.set(zone, list);
  }

  const allZoneCodes = Array.from(
    new Set([...shelfByCode.keys(), ...productsByZone.keys()])
  ).sort(compareZoneCode);

  const blocks: HorizontalShelfBlock[] = [];

  for (const zone of allZoneCodes) {
    const shelfItem = shelfByCode.get(zone);
    const shelfName =
      zone === 'K1'
        ? shelfItem?.name || 'ตู้แช่เครื่องดื่ม'
        : shelfItem?.name || `เชลฟ์ ${zone}`;
    const isK1 = zone === 'K1';
    const zoneProducts = productsByZone.get(zone) || [];

    const rows: HorizontalShelfBlock['rows'] = [];

    if (isK1) {
      // คงข้อมูลบานประตู (1-3) และชั้นในตู้ (1-5) เดิมของ K1 ครบถ้วน ไม่รีเซ็ตค่า
      const sortedK1 = [...zoneProducts].sort((a, b) => {
        const doorDiff = getK1DoorNumber(a) - getK1DoorNumber(b);
        if (doorDiff !== 0) return doorDiff;
        const tierDiff = getK1TierNumber(a) - getK1TierNumber(b);
        if (tierDiff !== 0) return tierDiff;
        return a.name.localeCompare(b.name, 'th');
      });
      for (const p of sortedK1) {
        const doorNum = getK1DoorNumber(p);
        const tierNum = getK1TierNumber(p);
        rows.push({
          name: p.name,
          price: p.price,
          barcode: p.barcode || '',
          levelLabel: `บาน ${doorNum} / ชั้น ${tierNum}`,
        });
      }
    } else {
      const sorted = [...zoneProducts].sort((a, b) => {
        const la = a.shelf_level ?? 99;
        const lb = b.shelf_level ?? 99;
        if (la !== lb) return la - lb;
        return a.name.localeCompare(b.name, 'th');
      });
      for (const p of sorted) {
        const levelLabel =
          p.shelf_level != null && p.shelf_level >= 1 && p.shelf_level <= 4
            ? `ชั้น ${p.shelf_level}`
            : 'ไม่ระบุชั้น';
        rows.push({
          name: p.name,
          price: p.price,
          barcode: p.barcode || '',
          levelLabel,
        });
      }
      // หากเชลฟ์ยังไม่มีสินค้า ให้ใส่แถวเริ่มต้นพร้อมค่าเริ่มต้น "ไม่ระบุชั้น" ไว้ให้กรอกได้ทันที
      if (rows.length === 0) {
        for (let k = 0; k < 3; k++) {
          rows.push({
            name: '',
            price: '',
            barcode: '',
            levelLabel: 'ไม่ระบุชั้น',
            isEmptyPlaceholder: true,
          });
        }
      }
    }

    blocks.push({
      zone,
      shelfName,
      headerLabel: formatShelfHeaderLabel(zone, shelfName),
      isK1,
      rows,
    });
  }

  return blocks;
}

function buildHorizontalSingleSheetData(items: ShopItem[], products: ShopProduct[]) {
  const blocks = buildHorizontalShelfBlocks(items, products);
  const totalCols = blocks.length > 0 ? blocks.length * 5 - 1 : 4;
  const maxDataRows = blocks.reduce((max, b) => Math.max(max, b.rows.length), 0);
  const totalRows = 2 + Math.max(maxDataRows, 3);

  const matrix: Array<Array<string | number>> = Array.from({ length: totalRows }, () =>
    Array<string | number>(totalCols).fill('')
  );

  const merges: XLSXTypes.Range[] = [];
  const colWidths: Array<{ wch: number }> = [];
  const barcodeColIndices: number[] = [];
  const nonK1LevelColIndices: number[] = [];

  blocks.forEach((block, blockIdx) => {
    const c0 = blockIdx * 5;

    // Row 0: Merged Shelf Header (e.g. A1_น้ำอัดลม, K1_ตู้แช่เครื่องดื่ม)
    matrix[0][c0] = block.headerLabel;
    merges.push({ s: { r: 0, c: c0 }, e: { r: 0, c: c0 + 3 } });

    // Row 1: Sub-headers
    matrix[1][c0 + 0] = HORIZONTAL_SUB_HEADERS[0];
    matrix[1][c0 + 1] = HORIZONTAL_SUB_HEADERS[1];
    matrix[1][c0 + 2] = HORIZONTAL_SUB_HEADERS[2];
    matrix[1][c0 + 3] = HORIZONTAL_SUB_HEADERS[3];

    // Product rows starting at Row 2 (Excel Row 3)
    block.rows.forEach((r, rIdx) => {
      const rowIdx = 2 + rIdx;
      matrix[rowIdx][c0 + 0] = r.name;
      matrix[rowIdx][c0 + 1] = r.price;
      matrix[rowIdx][c0 + 2] = r.barcode;
      matrix[rowIdx][c0 + 3] = r.levelLabel;
    });

    barcodeColIndices.push(c0 + 2);
    if (!block.isK1) {
      nonK1LevelColIndices.push(c0 + 3);
    }

    colWidths.push(
      { wch: 34 }, // ชื่อสินค้า
      { wch: 11 }, // ราคาขาย
      { wch: 17 }, // บาร์โค้ด
      { wch: block.isK1 ? 18 : 15 } // ชั้นที่วาง
    );
    if (blockIdx < blocks.length - 1) {
      colWidths.push({ wch: 3 }); // คอลัมน์ว่างคั่น 1 คอลัมน์ระหว่างแต่ละเชลฟ์
    }
  });

  // ใส่ Dropdown ให้ยาวลงไปอีกอย่างน้อย 30 แถว เพื่อรองรับการพิมพ์เพิ่มสินค้าในอนาคต
  const validationEndRow = Math.max(totalRows + 30, 80);

  return {
    blocks,
    matrix,
    merges,
    colWidths,
    barcodeColIndices,
    nonK1LevelColIndices,
    validationEndRow,
    totalProducts: products.length,
  };
}

async function injectShelfLevelDropdownValidations(
  xlsxArrayBuffer: ArrayBuffer,
  levelColIndices: number[],
  startRow1Based: number,
  endRow1Based: number
): Promise<Blob> {
  if (levelColIndices.length === 0) {
    return new Blob([xlsxArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  const [{ default: JSZip }, XLSX] = await Promise.all([import('jszip'), import('xlsx')]);
  const zip = await JSZip.loadAsync(xlsxArrayBuffer);
  const sheetFile = zip.file('xl/worksheets/sheet1.xml');
  if (!sheetFile) {
    return new Blob([xlsxArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  const xml = await sheetFile.async('string');
  const formulaList = `"${SHELF_LEVEL_DROPDOWN_OPTIONS.join(',')}"`;
  const dvEntries = levelColIndices
    .map((colIdx) => {
      const colLetter = XLSX.utils.encode_col(colIdx);
      const sqref = `${colLetter}${startRow1Based}:${colLetter}${endRow1Based}`;
      return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${sqref}"><formula1>${formulaList}</formula1></dataValidation>`;
    })
    .join('');

  const dvBlock = `<dataValidations count="${levelColIndices.length}">${dvEntries}</dataValidations>`;

  // แทรก <dataValidations> ในตำแหน่งมาตรฐาน ECMA-376 (หลัง mergeCells และก่อน pageMargins / </worksheet>)
  const anchorRegex =
    /(<(?:hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|drawing|legacyDrawing|extLst)\b|<\/worksheet>)/;
  const updatedXml = anchorRegex.test(xml)
    ? xml.replace(anchorRegex, `${dvBlock}$1`)
    : xml.replace('</worksheet>', `${dvBlock}</worksheet>`);

  zip.file('xl/worksheets/sheet1.xml', updatedXml);
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function exportHorizontalSingleSheetExcel(
  items: ShopItem[],
  products: ShopProduct[]
): Promise<{ shelfCount: number; productCount: number }> {
  const XLSX = await import('xlsx');
  const {
    blocks,
    matrix,
    merges,
    colWidths,
    barcodeColIndices,
    nonK1LevelColIndices,
    validationEndRow,
    totalProducts,
  } = buildHorizontalSingleSheetData(items, products);

  const ws = XLSX.utils.aoa_to_sheet(matrix);
  ws['!merges'] = merges;
  ws['!cols'] = colWidths;

  // บังคับคอลัมน์บาร์โค้ดทุกเชลฟ์เป็นข้อความ (@) เพื่อไม่ให้ Excel เปลี่ยนเป็น 8.85E+12
  for (const colIdx of barcodeColIndices) {
    for (let r = 2; r < matrix.length; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: colIdx });
      const cell = ws[ref];
      if (cell && cell.v !== '') {
        cell.t = 's';
        cell.v = String(cell.v);
        cell.z = '@';
      }
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'รวมทุกเชลฟ์');

  const rawBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = await injectShelfLevelDropdownValidations(
    rawBuffer,
    nonK1LevelColIndices,
    3,
    validationEndRow
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kookkikminimart-single-sheet-horizontal-${getDateStamp()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { shelfCount: blocks.length, productCount: totalProducts };
}

export function exportHorizontalSingleSheetCsv(
  items: ShopItem[],
  products: ShopProduct[]
): { shelfCount: number; productCount: number } {
  const { blocks, matrix, totalProducts } = buildHorizontalSingleSheetData(items, products);
  const csvContent =
    '\uFEFF' +
    matrix
      .map((r) =>
        r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kookkikminimart-single-sheet-horizontal-${getDateStamp()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { shelfCount: blocks.length, productCount: totalProducts };
}

export function buildHorizontalSingleSheetTsv(
  items: ShopItem[],
  products: ShopProduct[]
): { tsv: string; shelfCount: number; productCount: number } {
  const { blocks, matrix, totalProducts } = buildHorizontalSingleSheetData(items, products);
  const tsv = matrix
    .map((r) =>
      r
        .map((cell) => String(cell ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' '))
        .join('\t')
    )
    .join('\n');
  return { tsv, shelfCount: blocks.length, productCount: totalProducts };
}

function extractZoneCodeFromGroupHeader(rawHeader: string): string {
  const cleaned = String(rawHeader ?? '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!cleaned) return '';
  // Match leading shelf code such as A1_น้ำอัดลม, K1_ตู้แช่เครื่องดื่ม, CR1_ครีมซอง, MK2, F1 - ผ้าอนามัย
  const codeMatch = cleaned.match(/^([A-Za-z]{1,4}\d{1,3})(?:[\s_\-:–—/]|$)/);
  if (codeMatch) return codeMatch[1].toUpperCase();
  const token = cleaned.split(/[\s_\-:–—/]+/)[0] || '';
  return token.trim().toUpperCase();
}

function parseK1CombinedLevel(raw: unknown): {
  door: K1DoorNumber | null;
  tier: K1TierNumber | null;
} {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === 'ไม่ระบุชั้น' || str === 'ไม่ระบุ') {
    return { door: null, tier: null };
  }
  const doorMatch = str.match(/บาน(?:ที่)?\s*([1-3])/i);
  const tierMatch = str.match(/ชั้น(?:ที่)?\s*([1-5])/i);
  if (doorMatch || tierMatch) {
    return {
      door: doorMatch ? (Number(doorMatch[1]) as K1DoorNumber) : null,
      tier: tierMatch ? (Number(tierMatch[1]) as K1TierNumber) : null,
    };
  }
  const plainDigit = str.match(/^[1-3]$/);
  if (plainDigit) {
    return { door: Number(plainDigit[0]) as K1DoorNumber, tier: null };
  }
  return { door: null, tier: null };
}

function parseHorizontalNonK1Level(raw: unknown): number | null {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str.includes('ไม่ระบุ')) return null;
  const match = str.match(/[1-4]/);
  return match ? Number(match[0]) : null;
}

interface HorizontalDetectedBlock {
  zone: string;
  headerText: string;
  nameCol: number;
  priceCol: number;
  barcodeCol: number;
  levelCol: number;
}

function detectHorizontalBlocks(
  cleanedRows: unknown[][]
): { subHeaderRowIdx: number; blocks: HorizontalDetectedBlock[] } | null {
  if (cleanedRows.length < 2) return null;

  const isNameHeader = (val: string) => {
    const n = normalizeHeader(val);
    return (
      n === 'ชื่อสินค้า' ||
      n === 'product' ||
      n === 'productname' ||
      n === 'name'
    );
  };
  const isPriceHeader = (val: string) => {
    const n = normalizeHeader(val);
    return n === 'ราคาขาย' || n === 'ราคา' || n === 'price';
  };

  // ค้นหาแถวหัวคอลัมน์ย่อย (ปกติคือแถว index 1 โดยมีชื่อเชลฟ์อยู่แถว index 0)
  for (let rIdx = 1; rIdx <= Math.min(2, cleanedRows.length - 1); rIdx++) {
    const subRow = cleanedRows[rIdx].map((c) => String(c ?? '').trim());
    const groupRow = cleanedRows[rIdx - 1].map((c) => String(c ?? '').trim());

    const blocks: HorizontalDetectedBlock[] = [];
    for (let c = 0; c < subRow.length; c++) {
      if (!isNameHeader(subRow[c])) continue;
      // ตรวจว่าคอลัมน์ถัดไปเป็นราคาขาย
      if (c + 1 < subRow.length && !isPriceHeader(subRow[c + 1])) continue;

      // หาข้อความหัวกลุ่มเชลฟ์จากแถวด้านบน (รองรับทั้งเซลล์ซ้ายสุดของ merge หรืออยู่ในช่วง 4 คอลัมน์)
      let headerText = '';
      for (let k = 0; k < 4 && c + k < groupRow.length; k++) {
        if (groupRow[c + k]) {
          headerText = groupRow[c + k];
          break;
        }
      }
      const zone = extractZoneCodeFromGroupHeader(headerText);
      if (!zone) continue;

      blocks.push({
        zone,
        headerText,
        nameCol: c,
        priceCol: c + 1,
        barcodeCol: c + 2,
        levelCol: c + 3,
      });
    }

    if (blocks.length >= 1) {
      return { subHeaderRowIdx: rIdx, blocks };
    }
  }

  return null;
}

export function detectAllShopMatrixLayout(matrix: unknown[][]): 'horizontal' | 'vertical' {
  const cleanedRows = matrix
    .map((r) => (Array.isArray(r) ? r.map((c) => c ?? '') : []))
    .filter((r) => r.some((cell) => String(cell).trim().length > 0));
  return detectHorizontalBlocks(cleanedRows) ? 'horizontal' : 'vertical';
}

function parseHorizontalSingleSheetMatrix(
  cleanedRows: unknown[][],
  items: ShopItem[]
): ParsedAllShopRow[] | null {
  const detected = detectHorizontalBlocks(cleanedRows);
  if (!detected) return null;

  const shelfNameByCode = new Map<string, string>();
  for (const it of items) {
    const code = (it.code || '').trim().toUpperCase();
    if (code && !shelfNameByCode.has(code)) {
      shelfNameByCode.set(code, it.name || `เชลฟ์ ${code}`);
    }
  }

  const { subHeaderRowIdx, blocks } = detected;
  const parsed: ParsedAllShopRow[] = [];

  for (const block of blocks) {
    const zone = block.zone;
    const isK1 = zone === 'K1';
    const knownShelfName = shelfNameByCode.get(zone) || '';
    const shelfName = knownShelfName || block.headerText || `เชลฟ์ ${zone}`;

    for (let r = subHeaderRowIdx + 1; r < cleanedRows.length; r++) {
      const row = cleanedRows[r];
      const name = String(row[block.nameCol] ?? '').trim();
      if (!name) continue;

      const price = parsePriceValue(row[block.priceCol]);
      const barcode = formatBarcodeCell(row[block.barcodeCol]);
      const rawLevelCell = row[block.levelCol];

      let shelf_level: number | null = null;
      let fridge_tier: number | null = null;
      let category = knownShelfName || 'สินค้าทั่วไป';
      let k1LevelUnparsed = false;

      if (isK1) {
        const k1Parsed = parseK1CombinedLevel(rawLevelCell);
        if (k1Parsed.door != null) {
          shelf_level = k1Parsed.door;
          category = K1_DOOR_CATEGORY_MAP[k1Parsed.door];
          fridge_tier = k1Parsed.tier ?? 1;
        } else {
          // ไม่ระบุบานในช่อง -> ให้คงข้อมูลเดิมของ K1 ไว้ตอน applyAllShopImport
          k1LevelUnparsed = true;
          shelf_level = 1;
          fridge_tier = k1Parsed.tier ?? 1;
          category = K1_DOOR_CATEGORY_MAP[1];
        }
      } else {
        shelf_level = parseHorizontalNonK1Level(rawLevelCell);
      }

      const warnings: string[] = [];
      if (shelfNameByCode.size > 0 && !shelfNameByCode.has(zone)) {
        warnings.push(`ไม่พบเชลฟ์ ${zone} ในผังร้าน`);
      }
      if (price <= 0) {
        warnings.push('ราคา 0฿');
      }

      parsed.push({
        rowNumber: r + 1,
        zone,
        shelfName,
        category,
        shelf_level,
        fridge_tier,
        name,
        price,
        barcode,
        stock: 10,
        hidden: false,
        warning: warnings.length > 0 ? warnings.join(' · ') : undefined,
        preserveExistingMeta: true,
        k1LevelUnparsed,
      });
    }
  }

  return parsed;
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

export function parseAllShopMatrix(
  matrix: unknown[][],
  items: ShopItem[]
): ParsedAllShopRow[] {
  const cleanedRows = matrix
    .map((r) => (Array.isArray(r) ? r.map((c) => c ?? '') : []))
    .filter((r) => r.some((cell) => String(cell).trim().length > 0));

  if (cleanedRows.length === 0) return [];

  // ตรวจจับอัตโนมัติหากเป็นชีทเดียวแบบเรียงทุกเชลฟ์แนวนอน (Horizontal Side-by-Side)
  const horizontalParsed = parseHorizontalSingleSheetMatrix(cleanedRows, items);
  if (horizontalParsed !== null) {
    return horizontalParsed;
  }

  const shelfNameByCode = new Map<string, string>();
  for (const it of items) {
    const code = (it.code || '').trim().toUpperCase();
    if (code && !shelfNameByCode.has(code)) {
      shelfNameByCode.set(code, it.name || `เชลฟ์ ${code}`);
    }
  }

  const firstRowStrings = cleanedRows[0].map((c) => String(c ?? '').trim());
  const usedCols = new Set<number>();

  const idxZone = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.zone, usedCols);
  if (idxZone >= 0) usedCols.add(idxZone);
  const idxShelfName = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.shelfName, usedCols);
  if (idxShelfName >= 0) usedCols.add(idxShelfName);
  const idxFridgeTier = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.fridgeTier, usedCols);
  if (idxFridgeTier >= 0) usedCols.add(idxFridgeTier);
  const idxName = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.name, usedCols);
  if (idxName >= 0) usedCols.add(idxName);
  const idxPrice = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.price, usedCols);
  if (idxPrice >= 0) usedCols.add(idxPrice);
  const idxBarcode = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.barcode, usedCols);
  if (idxBarcode >= 0) usedCols.add(idxBarcode);
  const idxCategory = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.category, usedCols);
  if (idxCategory >= 0) usedCols.add(idxCategory);
  const idxLevel = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.level, usedCols);
  if (idxLevel >= 0) usedCols.add(idxLevel);
  const idxStock = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.stock, usedCols);
  if (idxStock >= 0) usedCols.add(idxStock);
  const idxStatus = matchColumnIndex(firstRowStrings, ALL_SHOP_HEADER_ALIASES.status, usedCols);
  if (idxStatus >= 0) usedCols.add(idxStatus);

  const hasHeader =
    idxZone !== -1 ||
    idxName !== -1 ||
    idxPrice !== -1 ||
    idxBarcode !== -1 ||
    idxCategory !== -1;

  // Positional fallback matches ALL_SHOP_SHEET_HEADERS order when no header row
  const colZone = hasHeader ? idxZone : 0;
  const colShelfName = hasHeader ? idxShelfName : 1;
  const colCategory = hasHeader ? idxCategory : 2;
  const colLevel = hasHeader ? idxLevel : 3;
  const colFridgeTier = hasHeader ? idxFridgeTier : 4;
  const colName = hasHeader ? (idxName !== -1 ? idxName : 5) : 5;
  const colPrice = hasHeader ? (idxPrice !== -1 ? idxPrice : 6) : 6;
  const colBarcode = hasHeader ? idxBarcode : 7;
  const colStock = hasHeader ? idxStock : 8;
  const colStatus = hasHeader ? idxStatus : 9;

  const dataStart = hasHeader ? 1 : 0;
  const parsed: ParsedAllShopRow[] = [];

  for (let i = dataStart; i < cleanedRows.length; i++) {
    const row = cleanedRows[i];
    const name = String(row[colName] ?? '').trim();
    // Skip empty template rows (e.g., blank placeholder rows for empty tiers)
    if (!name) continue;

    const rawZone = colZone >= 0 ? String(row[colZone] ?? '').trim().toUpperCase() : '';
    const zone = rawZone.replace(/\s+/g, '');
    const isK1 = zone === 'K1';

    const knownShelfName = shelfNameByCode.get(zone) || '';
    const shelfName =
      (colShelfName >= 0 ? String(row[colShelfName] ?? '').trim() : '') ||
      knownShelfName ||
      (zone ? `เชลฟ์ ${zone}` : 'ไม่ระบุเชลฟ์');

    const rawCategory = colCategory >= 0 ? String(row[colCategory] ?? '').trim() : '';
    const rawLevel = colLevel >= 0 ? parseLevelValue(row[colLevel], isK1) : null;
    const rawFridgeTier =
      isK1 && colFridgeTier >= 0 ? parseFridgeTierValue(row[colFridgeTier]) : null;

    let shelf_level: number | null = rawLevel;
    let fridge_tier: number | null = rawFridgeTier;
    let category = rawCategory || knownShelfName || 'สินค้าทั่วไป';

    if (isK1) {
      const doorNum: K1DoorNumber = getK1DoorNumber({
        shelf_level: rawLevel,
        category: rawCategory,
      });
      shelf_level = doorNum;
      category = K1_DOOR_CATEGORY_MAP[doorNum];
      fridge_tier = rawFridgeTier ?? 1;
    }

    const price = parsePriceValue(row[colPrice]);
    const barcode = colBarcode >= 0 ? formatBarcodeCell(row[colBarcode]) : '';
    const stock = colStock >= 0 ? parseStockValue(row[colStock]) : 10;
    const hidden = colStatus >= 0 ? parseHiddenValue(row[colStatus]) : false;

    const warnings: string[] = [];
    if (!zone) {
      warnings.push('ไม่ระบุรหัสเชลฟ์');
    } else if (shelfNameByCode.size > 0 && !shelfNameByCode.has(zone)) {
      warnings.push(`ไม่พบเชลฟ์ ${zone} ในผังร้าน`);
    }
    if (price <= 0) {
      warnings.push('ราคา 0฿');
    }

    parsed.push({
      rowNumber: i + 1,
      zone,
      shelfName,
      category,
      shelf_level,
      fridge_tier,
      name,
      price,
      barcode,
      stock,
      hidden,
      warning: warnings.length > 0 ? warnings.join(' · ') : undefined,
    });
  }

  return parsed;
}

export function parseAllShopPastedText(text: string, items: ShopItem[]): ParsedAllShopRow[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];
  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const sample = lines[0];
  let delimiter = '\t';
  if (sample.includes('\t')) delimiter = '\t';
  else if (sample.includes('|')) delimiter = '|';
  else delimiter = ',';

  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseAllShopMatrix(matrix, items);
}

export async function parseAllShopUploadedFile(
  file: File,
  items: ShopItem[]
): Promise<ParsedAllShopRow[]> {
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = await file.text();
    return parseAllShopPastedText(text, items);
  }

  const [buffer, XLSX] = await Promise.all([file.arrayBuffer(), import('xlsx')]);
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
  return parseAllShopMatrix(matrix, items);
}

export function applyAllShopImport(
  existingProducts: ShopProduct[],
  parsedRows: ParsedAllShopRow[],
  mode: 'merge' | 'replace',
  items: ShopItem[]
): AllShopImportResult {
  const shelfNameByCode = new Map<string, string>();
  for (const it of items) {
    const code = (it.code || '').trim().toUpperCase();
    if (code && !shelfNameByCode.has(code)) {
      shelfNameByCode.set(code, it.name || '');
    }
  }

  const validRows = parsedRows.filter((r) => r.zone.length > 0 && r.name.length > 0);
  const skippedCount = parsedRows.length - validRows.length;

  const touchedZoneSet = new Set<string>();
  const newCategoriesByZone: Record<string, string[]> = {};

  const recordZoneCat = (zone: string, category: string) => {
    touchedZoneSet.add(zone);
    if (!category) return;
    if (!newCategoriesByZone[zone]) newCategoriesByZone[zone] = [];
    if (!newCategoriesByZone[zone].includes(category)) {
      newCategoriesByZone[zone].push(category);
    }
  };

  const findExistingMatch = (
    list: ShopProduct[],
    zone: string,
    barcode: string,
    name: string
  ): number => {
    const normBarcode = barcode.trim();
    const normName = name.trim().toLowerCase();
    if (normBarcode) {
      const byBarcode = list.findIndex(
        (p) => p.zone.toUpperCase() === zone && (p.barcode || '').trim() === normBarcode
      );
      if (byBarcode >= 0) return byBarcode;
    }
    return list.findIndex(
      (p) => p.zone.toUpperCase() === zone && p.name.trim().toLowerCase() === normName
    );
  };

  if (mode === 'replace') {
    const nextProducts: ShopProduct[] = validRows.map((row, idx) => {
      const prevIdx = row.preserveExistingMeta
        ? findExistingMatch(existingProducts, row.zone, row.barcode, row.name)
        : -1;
      const prev = prevIdx >= 0 ? existingProducts[prevIdx] : null;

      let finalCategory = prev && row.preserveExistingMeta ? prev.category || row.category : row.category;
      let finalLevel = row.shelf_level;
      let finalFridgeTier = row.zone === 'K1' ? row.fridge_tier ?? 1 : null;

      if (row.zone === 'K1' && prev && row.k1LevelUnparsed) {
        // คงข้อมูลบาน/ชั้น/หมวดหมู่เดิมของ K1 ไว้ครบถ้วน
        finalLevel = prev.shelf_level;
        finalFridgeTier = prev.fridge_tier ?? 1;
        finalCategory = prev.category || finalCategory;
      }

      recordZoneCat(row.zone, finalCategory);
      return normalizeProduct(
        {
          id:
            prev?.id ||
            `sheet-${row.zone.toLowerCase()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
          name: row.name,
          size: prev?.size || '',
          price: row.price,
          zone: row.zone,
          category: finalCategory,
          shelf_level: finalLevel,
          fridge_tier: finalFridgeTier,
          barcode: row.barcode || prev?.barcode || '',
          image_url: prev?.image_url || '',
          hidden: prev && row.preserveExistingMeta ? Boolean(prev.hidden) : row.hidden,
          stock: prev && row.preserveExistingMeta ? prev.stock ?? 10 : row.stock,
        },
        shelfNameByCode.get(row.zone)
      );
    });

    return {
      nextProducts,
      addedCount: nextProducts.length,
      updatedCount: 0,
      skippedCount,
      touchedZones: Array.from(touchedZoneSet).sort(compareZoneCode),
      newCategoriesByZone,
    };
  }

  // Merge / upsert mode
  const nextProducts = existingProducts.map((p) => ({ ...p }));
  let addedCount = 0;
  let updatedCount = 0;

  for (const row of validRows) {
    const matchIdx = findExistingMatch(nextProducts, row.zone, row.barcode, row.name);

    if (matchIdx >= 0) {
      const prev = nextProducts[matchIdx];
      let finalCategory = row.preserveExistingMeta
        ? prev.category || row.category
        : row.category;
      let finalLevel = row.shelf_level;
      let finalFridgeTier =
        row.zone === 'K1' ? row.fridge_tier ?? prev.fridge_tier ?? 1 : null;

      if (row.zone === 'K1' && row.k1LevelUnparsed) {
        finalLevel = prev.shelf_level;
        finalFridgeTier = prev.fridge_tier ?? 1;
        finalCategory = prev.category || finalCategory;
      }

      recordZoneCat(row.zone, finalCategory);
      nextProducts[matchIdx] = normalizeProduct(
        {
          ...prev,
          name: row.name,
          price: row.price,
          zone: row.zone,
          category: finalCategory,
          shelf_level: finalLevel,
          fridge_tier: finalFridgeTier,
          barcode: row.barcode || prev.barcode,
          hidden: row.preserveExistingMeta ? Boolean(prev.hidden) : row.hidden,
          stock: row.preserveExistingMeta ? prev.stock ?? 10 : row.stock,
        },
        shelfNameByCode.get(row.zone)
      );
      updatedCount++;
    } else {
      recordZoneCat(row.zone, row.category);
      nextProducts.push(
        normalizeProduct(
          {
            id: `sheet-${row.zone.toLowerCase()}-${Math.random().toString(36).slice(2, 9)}`,
            name: row.name,
            size: '',
            price: row.price,
            zone: row.zone,
            category: row.category,
            shelf_level: row.shelf_level,
            fridge_tier: row.zone === 'K1' ? row.fridge_tier ?? 1 : null,
            barcode: row.barcode,
            image_url: '',
            hidden: row.hidden,
            stock: row.stock,
          },
          shelfNameByCode.get(row.zone)
        )
      );
      addedCount++;
    }
  }

  return {
    nextProducts,
    addedCount,
    updatedCount,
    skippedCount,
    touchedZones: Array.from(touchedZoneSet).sort(compareZoneCode),
    newCategoriesByZone,
  };
}
