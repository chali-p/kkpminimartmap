import type { ShopItem, ShopProduct } from './createShopEngine';
import { scoreProductKeywordMatch } from './catalogStore';

export interface StoreMapProduct {
  id: string;
  name: string;
  price: number;
  barcode: string;
  /** Raw sub-zone or main zone (e.g. "A1", "A2", "A", "B5", "K1") */
  zone: string;
  /** Grouped top-level Makro-style zone (e.g. "A", "B", "K1") */
  mainZone: string;
  isDemoSample?: boolean;
}

export interface StoreMapZoneDef {
  code: string;
  title: string;
  subtitle: string;
  area: 'back' | 'main' | 'room2' | 'front';
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

export const QUICK_PRICE_FILTERS: ReadonlyArray<{ label: string; price: number | null }> = [
  { label: 'ทั้งหมด', price: null },
  { label: '5 บาท', price: 5 },
  { label: '10 บาท', price: 10 },
  { label: '12 บาท', price: 12 },
  { label: '18 บาท', price: 18 },
  { label: '20 บาท', price: 20 },
];

/**
 * Normalizes any shelf sub-zone (e.g. A1, A2, A3, B5, C4, MK2) into its main top-level zone group.
 * Preserves distinct named units like K1, K2, CR1, MED1.
 */
export function normalizeMainZone(rawZone: string): string {
  const clean = String(rawZone ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!clean) return 'OTHER';

  if (clean === 'K1' || clean === 'K2' || clean === 'CR1' || clean === 'MED1') {
    return clean;
  }
  if (/^MK\d*$/.test(clean)) return 'MK';

  const prefixMatch = clean.match(/^([A-Z]+)\d+$/);
  if (prefixMatch) {
    return prefixMatch[1];
  }
  return clean;
}

/**
 * Top-down Makro-style store zone catalog ordered to mirror the physical store layout.
 */
export const STORE_MAP_ZONES: StoreMapZoneDef[] = [
  // Back wall
  {
    code: 'B',
    title: 'แถว B',
    subtitle: 'ซักผ้า · เครื่องใช้ · ผ้าห่ม',
    area: 'back',
    accentBg: '#F4F9F6',
    accentBorder: '#C7E2D4',
    accentText: '#23664C',
  },
  // Main Room 1 Aisles
  {
    code: 'A',
    title: 'แถว A',
    subtitle: 'ของใช้ส่วนตัว · น้ำอัดลม',
    area: 'main',
    accentBg: '#FFF8F2',
    accentBorder: '#EED3BE',
    accentText: '#9C4D26',
  },
  {
    code: 'C',
    title: 'แถว C',
    subtitle: 'เครื่องดื่ม · ซอส · ของแห้ง',
    area: 'main',
    accentBg: '#F4F9F6',
    accentBorder: '#C7E2D4',
    accentText: '#23664C',
  },
  {
    code: 'D',
    title: 'แถว D',
    subtitle: 'เส้นแห้ง · ขนมขบเคี้ยว',
    area: 'main',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  {
    code: 'E',
    title: 'แถว E',
    subtitle: 'ขนม · กาแฟ · มาม่า · ทิชชู่',
    area: 'main',
    accentBg: '#FFF6F4',
    accentBorder: '#EFCBC2',
    accentText: '#9E3E30',
  },
  {
    code: 'F',
    title: 'แถว F',
    subtitle: 'สบู่ · ยาสีฟัน · ผ้าอนามัย',
    area: 'main',
    accentBg: '#F4F7FC',
    accentBorder: '#CAD8EE',
    accentText: '#2F558A',
  },
  {
    code: 'G',
    title: 'แถว G',
    subtitle: 'แชมพู · เครื่องเขียน · ถุงเท้า',
    area: 'main',
    accentBg: '#F8F5FC',
    accentBorder: '#D8CBEB',
    accentText: '#5B3F87',
  },
  {
    code: 'H',
    title: 'แถว H',
    subtitle: 'สมุด · แฟ้ม · ฟิวเจอร์บอร์ด',
    area: 'main',
    accentBg: '#F4F9F6',
    accentBorder: '#C7E2D4',
    accentText: '#23664C',
  },
  {
    code: 'MK',
    title: 'โซน MK',
    subtitle: 'นมกล่อง UHT · นมถั่วเหลือง',
    area: 'main',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  {
    code: 'CR1',
    title: 'โซน CR1',
    subtitle: 'ครีมซอง · เซรั่ม · กันแดด',
    area: 'main',
    accentBg: '#FFF5F8',
    accentBorder: '#EFC8D5',
    accentText: '#96385A',
  },
  {
    code: 'L',
    title: 'โซน L',
    subtitle: 'เครื่องดื่มแอลกอฮอล์ · มิกเซอร์',
    area: 'main',
    accentBg: '#F7F4F0',
    accentBorder: '#DDD0C2',
    accentText: '#5B4638',
  },
  {
    code: 'MED1',
    title: 'โซน MED1',
    subtitle: 'ตู้ยาสามัญประจำบ้าน',
    area: 'main',
    accentBg: '#F3FAF7',
    accentBorder: '#BFE3D3',
    accentText: '#1F6B4E',
  },
  // Room 2 (20-baht zone)
  {
    code: 'M',
    title: 'แถว M',
    subtitle: 'สินค้า 20 บาทขึ้นไป',
    area: 'room2',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  {
    code: 'N',
    title: 'แถว N',
    subtitle: 'สินค้า 20 บาทขึ้นไป',
    area: 'room2',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  {
    code: 'P',
    title: 'แถว P',
    subtitle: 'สินค้า 20 บาทขึ้นไป',
    area: 'room2',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  {
    code: 'Q',
    title: 'แถว Q',
    subtitle: 'สินค้า 20 บาทขึ้นไป',
    area: 'room2',
    accentBg: '#FDF9F0',
    accentBorder: '#E9D9B5',
    accentText: '#85601E',
  },
  // Front / Exterior Cold Zone
  {
    code: 'K1',
    title: 'ตู้แช่ K1',
    subtitle: 'ตู้แช่เครื่องดื่มเย็น 3 ประตู',
    area: 'front',
    accentBg: '#EFF8FC',
    accentBorder: '#BCE0EE',
    accentText: '#1C627D',
  },
  {
    code: 'K2',
    title: 'โซน K2',
    subtitle: 'น้ำอัดลมขวด · โซดา · น้ำหวาน',
    area: 'front',
    accentBg: '#F4F9F6',
    accentBorder: '#C7E2D4',
    accentText: '#23664C',
  },
];

/**
 * Built-in mock products for zones A (A1/A2/A3), B (B1/B5/B6), and K1
 * so searching, quick price filtering (5 / 10 / 12 / 18 / 20 บาท), and picking ticks work immediately.
 * Kept strictly in-memory for the Store Map UI (never written to Supabase).
 */
export const STORE_MAP_MOCK_PRODUCTS: Array<{
  id: string;
  name: string;
  price: number;
  barcode: string;
  zone: string;
}> = [
  // แถว A (รวม A1, A2, A3 -> แถว A)
  { id: 'mock-a-1', name: 'สบู่นกแก้ว สีเขียว ก้อนเล็ก', price: 10, barcode: '8851929010101', zone: 'A1' },
  { id: 'mock-a-2', name: 'แชมพูซันซิล ซอง (แพ็คเดี่ยว)', price: 5, barcode: '8851932050011', zone: 'A1' },
  { id: 'mock-a-3', name: 'สบู่ลักส์ ก้อนเล็ก กลิ่นกุหลาบ', price: 12, barcode: '8851932012022', zone: 'A1' },
  { id: 'mock-a-4', name: 'แป้งเย็นตรางู กระป๋องเล็ก', price: 18, barcode: '8852086018033', zone: 'A2' },
  { id: 'mock-a-5', name: 'ยาสีฟันคอลเกต หลอดเล็ก 40 กรัม', price: 20, barcode: '8850006020044', zone: 'A2' },
  { id: 'mock-a-6', name: 'สำลีก้านคอตตอนบัด ซองพกพา', price: 10, barcode: '8850321010055', zone: 'A2' },
  { id: 'mock-a-7', name: 'ทิชชู่เปียกพกพา 10 แผ่น', price: 12, barcode: '8850411012066', zone: 'A3' },
  { id: 'mock-a-8', name: 'โฟมล้างหน้าซอง การ์นิเย่', price: 20, barcode: '8992304020077', zone: 'A3' },

  // แถว B (รวม B1, B5, B6 -> แถว B)
  { id: 'mock-b-1', name: 'น้ำยาปรับผ้านุ่มไฮยีน ซอง 20 มล.', price: 5, barcode: '8850092005011', zone: 'B6' },
  { id: 'mock-b-2', name: 'ผงซักฟอกโอโม พลัส ซองเล็ก', price: 10, barcode: '8851932010022', zone: 'B5' },
  { id: 'mock-b-3', name: 'น้ำยาปรับผ้านุ่มดาวน์นี่ ซองชมพู', price: 12, barcode: '4902430012033', zone: 'B6' },
  { id: 'mock-b-4', name: 'น้ำยาล้างจานซันไลต์ ถุงเติมเล็ก', price: 18, barcode: '8851932018044', zone: 'B5' },
  { id: 'mock-b-5', name: 'ผงซักฟอกบรีส เอกเซล ซองกลาง', price: 20, barcode: '8851932020055', zone: 'B5' },
  { id: 'mock-b-6', name: 'ผ้าเช็ดมือไมโครไฟเบอร์ผืนเล็ก', price: 20, barcode: '8859001020066', zone: 'B7' },

  // ตู้แช่เครื่องดื่ม K1
  { id: 'mock-k1-1', name: 'น้ำดื่มถ้วยเย็น 220 มล.', price: 5, barcode: '8850999005101', zone: 'K1' },
  { id: 'mock-k1-2', name: 'น้ำดื่มคริสตัล ขวด 600 มล.', price: 10, barcode: '8851952350102', zone: 'K1' },
  { id: 'mock-k1-3', name: 'สปอนเซอร์ เครื่องดื่มเกลือแร่ ขวดแก้ว', price: 12, barcode: '8850228000123', zone: 'K1' },
  { id: 'mock-k1-4', name: 'เอ็ม-150 เครื่องดื่มชูกำลัง', price: 12, barcode: '8851123212124', zone: 'K1' },
  { id: 'mock-k1-5', name: 'เป๊ปซี่ ขวด 430 มล. แช่เย็น', price: 18, barcode: '8858998581185', zone: 'K1' },
  { id: 'mock-k1-6', name: 'อิชิตัน ชาเขียว รสน้ำผึ้งมะนาว', price: 20, barcode: '8858891302206', zone: 'K1' },
  { id: 'mock-k1-7', name: 'โออิชิ กรีนที รสต้นตำรับ 380 มล.', price: 20, barcode: '8854698002207', zone: 'K1' },
];

/**
 * Merges live shop products (excluding hidden items) with optional built-in demo products
 * for A, B, and K1 without creating duplicate names/IDs.
 */
export function buildStoreMapProducts(
  liveProducts: ShopProduct[],
  includeMockSamples: boolean
): StoreMapProduct[] {
  const result: StoreMapProduct[] = [];
  const seenIds = new Set<string>();
  const seenNameZone = new Set<string>();

  for (const p of liveProducts) {
    if (p.hidden) continue;
    const name = String(p.name ?? '').trim();
    if (!name) continue;
    const id = String(p.id || `live-${result.length}`);
    const zone = String(p.zone ?? '').trim().toUpperCase();
    const mainZone = normalizeMainZone(zone);
    seenIds.add(id);
    seenNameZone.add(`${mainZone}::${name.toLowerCase()}`);
    result.push({
      id,
      name,
      price: Number.isFinite(Number(p.price)) ? Number(p.price) : 0,
      barcode: String(p.barcode ?? '').trim(),
      zone,
      mainZone,
      isDemoSample: false,
    });
  }

  if (includeMockSamples) {
    for (const m of STORE_MAP_MOCK_PRODUCTS) {
      const mainZone = normalizeMainZone(m.zone);
      const nameKey = `${mainZone}::${m.name.trim().toLowerCase()}`;
      if (seenIds.has(m.id) || seenNameZone.has(nameKey)) continue;
      seenIds.add(m.id);
      seenNameZone.add(nameKey);
      result.push({
        id: m.id,
        name: m.name,
        price: m.price,
        barcode: m.barcode,
        zone: m.zone,
        mainZone,
        isDemoSample: true,
      });
    }
  }

  return result;
}

/**
 * Matches a Store Map search query against product name, barcode, zone code, OR numeric price
 * (e.g. "10", "20 บาท", "18.-", "สบู่ เขียว", "โค้ก").
 */
export function matchesStoreMapQuery(product: StoreMapProduct, rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return true;

  // Check if query looks like a price lookup (e.g. "10", "20 บาท", "12.-", "฿18")
  const priceOnlyMatch = q.match(/^(?:฿\s*)?(\d+(?:\.\d+)?)\s*(?:บาท|บ\.|฿|\.-)?$/i);
  if (priceOnlyMatch) {
    const targetPrice = Number(priceOnlyMatch[1]);
    if (Number.isFinite(targetPrice) && Math.abs(product.price - targetPrice) < 0.001) {
      return true;
    }
    // Also allow matching barcode digits if user typed a longer number
    if (product.barcode && product.barcode.includes(priceOnlyMatch[1])) {
      return true;
    }
    return false;
  }

  // Standard smart multi-keyword name/barcode match
  if (scoreProductKeywordMatch({ name: product.name, barcode: product.barcode, size: '' }, q) > 0) {
    return true;
  }

  // Allow typing zone code directly (e.g. "K1", "A1", "แถว A")
  const qUpper = q.toUpperCase().replace(/^แถว\s*/, '').trim();
  if (qUpper && (product.mainZone === qUpper || product.zone.toUpperCase() === qUpper)) {
    return true;
  }

  // Support combined text + price queries like "สบู่ 10" or "น้ำ 20"
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    return tokens.every((tk) => {
      const cleanedNum = tk.replace(/(?:บาท|บ\.|฿|\.-)$/i, '');
      if (/^\d+(?:\.\d+)?$/.test(cleanedNum) && Math.abs(product.price - Number(cleanedNum)) < 0.001) {
        return true;
      }
      return (
        product.name.toLowerCase().includes(tk) ||
        product.barcode.toLowerCase().includes(tk) ||
        product.zone.toLowerCase() === tk ||
        product.mainZone.toLowerCase() === tk
      );
    });
  }

  return false;
}

/**
 * Builds the list of zone definitions including any extra zones discovered from live shop items/products.
 */
export function resolveStoreMapZones(
  shopItems: ShopItem[],
  mapProducts: StoreMapProduct[]
): StoreMapZoneDef[] {
  const knownMap = new Map<string, StoreMapZoneDef>();
  for (const z of STORE_MAP_ZONES) {
    knownMap.set(z.code, z);
  }

  const extras: StoreMapZoneDef[] = [];
  const seenExtras = new Set<string>();

  const considerCode = (rawCode: string, fallbackName?: string) => {
    const main = normalizeMainZone(rawCode);
    if (!main || main === 'OTHER' || knownMap.has(main) || seenExtras.has(main)) return;
    seenExtras.add(main);
    extras.push({
      code: main,
      title: `โซน ${main}`,
      subtitle: fallbackName?.trim() || 'สินค้าทั่วไป',
      area: 'main',
      accentBg: '#F7F4F0',
      accentBorder: '#DDD0C2',
      accentText: '#5B4638',
    });
  };

  for (const it of shopItems) {
    if (it.code) considerCode(it.code, it.name);
  }
  for (const p of mapProducts) {
    considerCode(p.zone);
  }

  return [...STORE_MAP_ZONES, ...extras];
}

export function formatBahtTag(price: number): string {
  if (!Number.isFinite(price)) return '0.-';
  const rounded = Math.round(price * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}.-` : `${rounded.toFixed(2)}.-`;
}
