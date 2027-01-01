import type { ShopItem, ShopProduct } from './createShopEngine';
import { getK1DoorNumber, getK1TierNumber } from './k1FridgeProducts';

export interface AssistantProductMatch {
  productId: string;
  name: string;
  price: number;
  zone: string;
  shelfName: string;
  category: string;
  locationNote: string;
}

export interface AssistantShelfMatch {
  zone: string;
  shelfName: string;
  category?: string;
  productCount: number;
}

export interface AssistantReplyPayload {
  text: string;
  productMatches?: AssistantProductMatch[];
  shelfMatches?: AssistantShelfMatch[];
}

export interface AssistantQuickChip {
  id: 'price_barcode' | 'cart' | 'wifi' | 'counter_location';
  label: string;
}

export const ASSISTANT_WELCOME_MESSAGE =
  'สวัสดีค่ะ ยินดีต้อนรับสู่ร้าน kookkikminimart 😊 มีอะไรให้ช่วยไหมคะ กดเลือกหัวข้อด้านล่าง หรือพิมพ์ถามชื่อสินค้าที่หาอยู่ได้เลยค่ะ';

export const ASSISTANT_FALLBACK_MESSAGE =
  'ขออภัยค่ะ ตอนนี้ยังไม่เจอข้อมูลนี้ ลองพิมพ์เฉพาะชื่อสินค้า หรือสอบถามพนักงานที่เคาน์เตอร์ได้เลยนะคะ 😊';

export const ASSISTANT_QUICK_CHIPS: AssistantQuickChip[] = [
  { id: 'price_barcode', label: '🔍 วิธีเช็กราคา / สแกนบาร์โค้ด' },
  { id: 'cart', label: '🛒 วิธีใช้ตะกร้าทดราคา' },
  { id: 'wifi', label: '📶 วิธีต่อ Wi-Fi ฟรี' },
  { id: 'counter_location', label: '📍 เคาน์เตอร์คิดเงิน / ของอยู่ไหน' },
];

export function getQuickChipReply(chipId: AssistantQuickChip['id']): AssistantReplyPayload {
  switch (chipId) {
    case 'price_barcode':
      return {
        text:
          'เช็กราคาสินค้าในร้านได้ง่ายๆ 2 วิธีค่ะ:\n' +
          '1) สแกนป้าย QR ประจำเชลฟ์ที่ห้อยอยู่หน้าชั้นวาง เพื่อดูรายชื่อสินค้าและราคาแยกตามชั้นทันที\n' +
          '2) กดปุ่ม "📷 สแกนบาร์โค้ดเช็กราคา" ด้านล่างหน้าจอ เพื่อใช้กล้องมือถือยิงบาร์โค้ดบนซอง/ขวดสินค้า ดูราคาตัวใหญ่ชัดเจนได้เลยค่ะ',
      };
    case 'cart':
      return {
        text:
          'วิธีใช้ตะกร้าทดราคาค่ะ:\n' +
          'กดปุ่ม "+ หยิบใส่ตะกร้าทดราคา" ที่รายการสินค้าที่ต้องการ ระบบจะช่วยรวมยอดเงินให้ล่วงหน้าแบบเรียลไทม์ ปรับเพิ่ม-ลดจำนวน หรือลบออกได้ตลอดเวลาก่อนเดินไปชำระเงินที่เคาน์เตอร์ค่ะ 🛒',
      };
    case 'wifi':
      return {
        text:
          'ลูกค้าสามารถต่อ Wi-Fi ฟรีของทางร้านได้เลยค่ะ:\n' +
          '• ชื่อ Wi-Fi: Kookik 1_2.4G\n' +
          '• วิธีเชื่อมต่อ: สแกนป้าย QR Wi-Fi ที่ติดไว้บริเวณหน้าร้าน หรือเลือกชื่อ "Kookik 1_2.4G" แล้วดูรหัสผ่านจากป้ายหน้าร้านได้เลยค่ะ 📶',
      };
    case 'counter_location':
      return {
        text:
          'เคาน์เตอร์คิดเงินอยู่ด้านหน้าตรงกลางของห้องหลัก (ตรงจุดที่น้องพนักงานยืนอยู่ พร้อมจอคิวอาร์โค้ดพร้อมเพย์สำหรับสแกนจ่ายเงิน) ค่ะ\n' +
          'หากกำลังหาสินค้าชิ้นไหน พิมพ์ชื่อสินค้าลงในช่องด้านล่างได้เลยนะคะ เช่น "มาม่า", "โค้ก", "น้ำเปล่า" หรือ "พารา" เพื่อเช็กว่าอยู่เชลฟ์ไหนค่ะ 📍',
      };
  }
}

function cleanProductSearchTerm(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[?!؟.,'"()[\]{}]/g, ' ')
    .replace(
      /\b(ราคาเท่าไหร่|ราคาเท่าไร|กี่บาท|อยู่ตรงไหน|อยู่เชลฟ์ไหน|อยู่ชั้นไหน|อยู่ไหน|เชลฟ์ไหน|ขายไหม|ขายมั้ย|มีไหม|มีมั้ย|อยู่ที่ไหน|หน่อย|ด้วย|นะคะ|นะค่ะ|นะครับ|ครับ|ค่ะ|คะ|จ้า|จ๊ะ|ช่วยหา|อยากได้|ต้องการ|กำลังหา|หาซื้อ|มีขาย|ขอทราบราคา|ขอถาม|ราคา)\b/g,
      ' '
    )
    .replace(
      /(ราคาเท่าไหร่|ราคาเท่าไร|กี่บาท|อยู่ตรงไหน|อยู่เชลฟ์ไหน|อยู่ชั้นไหน|อยู่ไหน|เชลฟ์ไหน|ขายไหม|ขายมั้ย|มีไหม|มีมั้ย|อยู่ที่ไหน|นะคะ|นะค่ะ|นะครับ|ครับ|ค่ะ|คะ|จ้า|จ๊ะ)/g,
      ' '
    )
    .replace(/^(มี|หา|ซื้อ|เอา|อยากได้|ขอ|ช่วยหา|ตามหา)\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatLocationNote(p: ShopProduct): string {
  const zone = p.zone.toUpperCase();
  if (zone === 'K1') {
    const door = getK1DoorNumber(p);
    const tier = getK1TierNumber(p);
    return `ตู้แช่ K1 · บานที่ ${door} ชั้น ${tier}`;
  }
  const parts = [`เชลฟ์ ${zone}`];
  if (p.shelf_level && p.shelf_level >= 1 && p.shelf_level <= 4) {
    parts.push(`ชั้น ${p.shelf_level}`);
  }
  if (p.category) {
    parts.push(p.category);
  }
  return parts.join(' · ');
}

function searchStoreProducts(
  query: string,
  items: ShopItem[],
  products: ShopProduct[]
): { products: AssistantProductMatch[]; shelves: AssistantShelfMatch[] } {
  const cleaned = cleanProductSearchTerm(query);
  const rawLower = query.trim().toLowerCase();
  const term = cleaned.length >= 2 ? cleaned : rawLower;
  if (!term || term.length < 2) {
    return { products: [], shelves: [] };
  }

  const tokens = term.split(/\s+/).filter((t) => t.length >= 2);
  const shelfMap = new Map<string, ShopItem>();
  for (const it of items) {
    if (it.code) shelfMap.set(it.code.toUpperCase(), it);
  }

  const visibleProducts = products.filter((p) => !p.hidden && p.zone);
  const scoredProducts: Array<{ score: number; match: AssistantProductMatch }> = [];

  for (const p of visibleProducts) {
    const nameLower = p.name.toLowerCase();
    const catLower = (p.category || '').toLowerCase();
    const barcodeLower = (p.barcode || '').toLowerCase();
    const zoneUpper = p.zone.toUpperCase();
    const zoneLower = zoneUpper.toLowerCase();
    const shelfItem = shelfMap.get(zoneUpper);
    const shelfName = shelfItem?.name || `เชลฟ์ ${zoneUpper}`;
    const shelfNameLower = shelfName.toLowerCase();

    let score = 0;
    if (barcodeLower && barcodeLower === term) score += 120;
    else if (nameLower === term) score += 100;
    else if (nameLower.startsWith(term)) score += 85;
    else if (nameLower.includes(term)) score += 70;
    else if (catLower.includes(term)) score += 45;
    else if (zoneLower === term) score += 40;
    else if (shelfNameLower.includes(term)) score += 30;
    else if (tokens.length > 1 && tokens.every((tk) => nameLower.includes(tk) || catLower.includes(tk))) {
      score += 60;
    }

    if (score > 0) {
      scoredProducts.push({
        score,
        match: {
          productId: p.id || `${zoneUpper}-${p.name}`,
          name: p.name,
          price: p.price,
          zone: zoneUpper,
          shelfName,
          category: p.category || shelfName,
          locationNote: formatLocationNote(p),
        },
      });
    }
  }

  scoredProducts.sort((a, b) => b.score - a.score || a.match.price - b.match.price);
  const topProducts = scoredProducts.slice(0, 5).map((entry) => entry.match);

  if (topProducts.length > 0) {
    return { products: topProducts, shelves: [] };
  }

  // Fallback: match shelves by code or shelf name (e.g., "ตู้ยา", "เครื่องเขียน", "ตู้แช่", "20 บาท")
  const matchedShelves: AssistantShelfMatch[] = [];
  const seenZones = new Set<string>();
  for (const it of items) {
    if (!it.code) continue;
    const zoneUpper = it.code.toUpperCase();
    if (seenZones.has(zoneUpper)) continue;
    const nameLower = (it.name || '').toLowerCase();
    const codeLower = zoneUpper.toLowerCase();
    const isHit =
      codeLower === term ||
      nameLower.includes(term) ||
      (term.includes('ตู้ยา') && zoneUpper === 'MED1') ||
      (term.includes('โซนยา') && zoneUpper === 'MED1') ||
      (term.includes('ตู้แช่') && zoneUpper === 'K1');

    if (isHit) {
      seenZones.add(zoneUpper);
      const count = visibleProducts.filter((p) => p.zone.toUpperCase() === zoneUpper).length;
      matchedShelves.push({
        zone: zoneUpper,
        shelfName: it.name || `เชลฟ์ ${zoneUpper}`,
        productCount: count,
      });
    }
  }

  return { products: [], shelves: matchedShelves.slice(0, 4) };
}

export function generateAssistantReply(
  userInput: string,
  items: ShopItem[],
  products: ShopProduct[]
): AssistantReplyPayload {
  const q = userInput.trim();
  const lower = q.toLowerCase();

  if (!q) {
    return { text: ASSISTANT_WELCOME_MESSAGE };
  }

  // 1. Direct quick-chip exact match or unmistakable utility FAQ intent first
  if (/(wi-?fi|ไวไฟ|อินเทอร์เน็ต|ต่อเน็ต|รหัสเน็ต|รหัสไวไฟ)/i.test(lower)) {
    return getQuickChipReply('wifi');
  }
  if (/(สแกนบาร์โค้ด|ยิงบาร์โค้ด|วิธีเช็กราคา|เช็กราคา.*ยังไง|เช็กราคา.*อย่างไร)/i.test(lower)) {
    return getQuickChipReply('price_barcode');
  }
  if (/(ตะกร้าทดราคา|วิธีใช้ตะกร้า|รวมยอด.*ตะกร้า|ตะกร้า.*ใช้ยังไง)/i.test(lower)) {
    return getQuickChipReply('cart');
  }
  if (/(เปิดกี่โมง|ปิดกี่โมง|เวลาเปิด|เวลาปิด|เปิดวันไหน|หยุดวันไหน|เปิด-ปิด)/i.test(lower)) {
    return {
      text:
        'ร้าน kookkikminimart เปิดให้บริการทุกวันค่ะ เวลาทำการอาจปรับเปลี่ยนตามวันหยุดพิเศษ สามารถสอบถามเวลาเปิด-ปิดล่าสุดกับพนักงานที่เคาน์เตอร์ได้เลยนะคะ 🏪',
    };
  }
  if (/(จ่ายเงิน|ชำระเงิน|พร้อมเพย์|สแกนจ่าย|โอนเงิน|เงินสด|คิวอาร์โค้ดรับเงิน|qr.*จ่าย)/i.test(lower)) {
    return {
      text:
        'ทางร้านรับชำระทั้งเงินสดและสแกนจ่ายผ่าน Thai QR Payment (พร้อมเพย์) ค่ะ สามารถสแกนคิวอาร์โค้ดรับเงินได้ที่หน้าจอคอมพิวเตอร์ตรงเคาน์เตอร์แคชเชียร์ หรือคลิกที่จอคอมเคาน์เตอร์ในหน้า 3D เพื่อเปิดดูคิวอาร์โค้ดได้เลยค่ะ 💳',
    };
  }
  if (/(วิธีใช้เว็บ|ใช้งานยังไง|เดินยังไง|เดินชมร้าน|แผนที่ 3d|วิธีดูสินค้า)/i.test(lower)) {
    return {
      text:
        'วิธีใช้งานแผนที่ร้าน 3D ค่ะ:\n' +
        '• แตะหรือคลิกที่เชลฟ์ใดก็ได้ เพื่อดูรายการสินค้าและราคาแยกตามชั้น\n' +
        '• พิมพ์ชื่อสินค้าในช่องค้นหาด้านบนซ้าย หรือถามในแชทนี้ เพื่อให้ระบบพาไปดูเชลฟ์นั้นทันที\n' +
        '• กดปุ่ม "เดินชมร้าน" เพื่อเดินสำรวจด้านในร้านแบบ 3 มิติได้เลยค่ะ ✨',
    };
  }
  if (/(เคาน์เตอร์|แคชเชียร์|คิดเงินที่ไหน|จ่ายตังค์ตรงไหน)/i.test(lower)) {
    return getQuickChipReply('counter_location');
  }

  // 2. Real-time store product & shelf lookup
  const search = searchStoreProducts(q, items, products);
  if (search.products.length === 1) {
    const item = search.products[0];
    return {
      text: `เจอแล้วค่ะ! ${item.name} ราคา ${item.price.toLocaleString('th-TH')} บาท อยู่ที่เชลฟ์ ${item.zone}`,
      productMatches: search.products,
    };
  }
  if (search.products.length > 1) {
    const first = search.products[0];
    return {
      text: `เจอแล้วค่ะ! เช่น ${first.name} ราคา ${first.price.toLocaleString('th-TH')} บาท อยู่ที่เชลฟ์ ${first.zone} (พบทั้งหมด ${search.products.length} รายการที่ตรงกันค่ะ)`,
      productMatches: search.products,
    };
  }
  if (search.shelves.length > 0) {
    const firstShelf = search.shelves[0];
    return {
      text: `เจอโซนที่ต้องการแล้วค่ะ! ${firstShelf.shelfName} อยู่ที่เชลฟ์ ${firstShelf.zone} กดปุ่มด้านล่างเพื่อดูรายการสินค้าในเชลฟ์นี้ได้เลยนะคะ`,
      shelfMatches: search.shelves,
    };
  }

  // 3. Friendly greeting / thanks
  if (/^(สวัสดี|หวัดดี|ดีจ้า|ดีค่ะ|ดีครับ|hello|hi|ทักทาย)/i.test(lower)) {
    return { text: ASSISTANT_WELCOME_MESSAGE };
  }
  if (/(ขอบคุณ|แต้งกิ้ว|thank)/i.test(lower)) {
    return {
      text: 'ยินดีให้บริการค่ะ 😊 หากต้องการหาสินค้าเพิ่มเติม พิมพ์ชื่อสินค้าถามได้ตลอดเลยนะคะ',
    };
  }

  // 4. Polite fallback
  return { text: ASSISTANT_FALLBACK_MESSAGE };
}
