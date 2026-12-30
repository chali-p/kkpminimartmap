import type { ShopProduct } from './createShopEngine';

export type K1DoorNumber = 1 | 2 | 3;
export type K1TierNumber = 1 | 2 | 3 | 4 | 5;

export const K1_TIERS: K1TierNumber[] = [1, 2, 3, 4, 5];

export interface K1DoorMeta {
  door: K1DoorNumber;
  shortLabel: string;
  label: string;
  category: string;
}

export const K1_DOORS: K1DoorMeta[] = [
  {
    door: 1,
    shortLabel: 'บาน 1',
    label: 'บานที่ 1: นม / น้ำผลไม้',
    category: 'บานที่ 1: นม / น้ำผลไม้',
  },
  {
    door: 2,
    shortLabel: 'บาน 2',
    label: 'บานที่ 2: น้ำอัดลม / ชา / โยเกิร์ต',
    category: 'บานที่ 2: น้ำอัดลม / ชา / โยเกิร์ต',
  },
  {
    door: 3,
    shortLabel: 'บาน 3',
    label: 'บานที่ 3: ชูกำลัง / กาแฟ / แอลกอฮอล์',
    category: 'บานที่ 3: ชูกำลัง / กาแฟ / แอลกอฮอล์',
  },
];

export const K1_DOOR_CATEGORY_MAP: Record<K1DoorNumber, string> = {
  1: K1_DOORS[0].category,
  2: K1_DOORS[1].category,
  3: K1_DOORS[2].category,
};

export function getK1DoorNumber(product: Pick<ShopProduct, 'shelf_level' | 'category'>): K1DoorNumber {
  if (product.shelf_level === 1 || product.shelf_level === 2 || product.shelf_level === 3) {
    return product.shelf_level;
  }
  const cat = (product.category || '').trim();
  if (cat.includes('บานที่ 2') || cat.includes('บาน 2')) return 2;
  if (cat.includes('บานที่ 3') || cat.includes('บาน 3')) return 3;
  return 1;
}

export function getK1TierNumber(product: Pick<ShopProduct, 'fridge_tier'>): K1TierNumber {
  const t = product.fridge_tier;
  if (t === 1 || t === 2 || t === 3 || t === 4 || t === 5) return t;
  return 1;
}

interface RawFridgeEntry {
  name: string;
  price: number;
  barcode: string;
  door: K1DoorNumber;
  tier: K1TierNumber;
}

const RAW_K1_FRIDGE_ENTRIES: RawFridgeEntry[] = [
  // --- บานที่ 1: นม / น้ำผลไม้ (37 รายการ แบ่ง 5 ชั้นวาง) ---
  // ชั้น 1 (บนสุด): น้ำผลไม้ & นมเปรี้ยวกล่อง
  { name: 'ยูนิฟ เฟรช (Unif Fresh) น้ำแครอทผสมผลไม้รวม', price: 10, barcode: '8850388546469', door: 1, tier: 1 },
  { name: 'ยูนิฟ เฟรช (Unif Fresh) น้ำองุ่นแดงผสมผลไม้รวม', price: 10, barcode: '8850388546711', door: 1, tier: 1 },
  { name: 'ไอวี่ (Ivy) น้ำทับทิมผสมผลไม้รวม', price: 10, barcode: '8859645300325', door: 1, tier: 1 },
  { name: 'ไอวี่ (Ivy) นมเปรี้ยว รสผลไม้รวม', price: 10, barcode: '18596458', door: 1, tier: 1 },
  { name: 'ไอวี่ (Ivy) นมเปรี้ยว รสส้ม', price: 10, barcode: '8859645300080', door: 1, tier: 1 },
  { name: 'ไอวี่ (Ivy) นมเปรี้ยว รสสตรอว์เบอร์รี', price: 10, barcode: '8859645300103', door: 1, tier: 1 },
  // ชั้น 2: นมเปรี้ยวกล่องใหญ่ ดีน่า & โฟร์โมสต์
  { name: 'ดัชมิลล์ (Dutch Mill) นมเปรี้ยว รสบลูเบอร์รี (กล่องใหญ่)', price: 10, barcode: '8851717040245', door: 1, tier: 2 },
  { name: 'ดัชมิลล์ (Dutch Mill) ซีเล็คเต็ด นมรสช็อกโกแลต', price: 12, barcode: '8853002305732', door: 1, tier: 2 },
  { name: 'ดีน่า (DNA) นมถั่วเหลือง ผสมจมูกข้าวญี่ปุ่น', price: 12, barcode: '8853002301857', door: 1, tier: 2 },
  { name: 'ดีน่า (DNA) นมถั่วเหลือง งาดำ 2 เท่า (กล่องม่วง)', price: 12, barcode: '8853002308740', door: 1, tier: 2 },
  { name: 'ดีน่า (DNA) นมถั่วเหลือง งาดำ 2 เท่า น้ำตาลน้อย (กล่องขาว-ฟ้า)', price: 12, barcode: '8851717200670', door: 1, tier: 2 },
  { name: 'ดีน่า (DNA) นมถั่วเหลือง งาดำ 2 เท่า สูตรดั้งเดิม (กล่องขาว-ดำ)', price: 12, barcode: '8853002080066', door: 1, tier: 2 },
  { name: 'โฟร์โมสต์ (Foremost) โอเมก้า 369 รสจืด', price: 12, barcode: '8850188800051', door: 1, tier: 2 },
  { name: 'โฟร์โมสต์ (Foremost) นมโคแท้ 100% รสจืด', price: 12, barcode: '8850188242103', door: 1, tier: 2 },
  // ชั้น 3: นมช็อกโกแลตมอลต์ ตราหมี & คาร์เนชัน
  { name: 'ดีมอลต์ (Dmalt) นมรสช็อกโกแลตมอลต์ (กล่องขาว)', price: 12, barcode: '8853002317001', door: 1, tier: 3 },
  { name: 'ดีมอลต์ (Dmalt) นมรสช็อกโกแลตมอลต์ (กล่องน้ำเงิน-เหลือง)', price: 10, barcode: '8853002300454', door: 1, tier: 3 },
  { name: 'ไมโล (Milo) นมช็อกโกแลตมอลต์', price: 10, barcode: '8851012103058', door: 1, tier: 3 },
  { name: 'โอวัลติน (Ovaltine) สมาร์ท นมมอลต์รสช็อกโกแลต', price: 10, barcode: '8850086141669', door: 1, tier: 3 },
  { name: 'ตราหมี (Bear Brand) นมสเตอริไลส์/ยูเอชที รสจืด (กล่องเขียว)', price: 10, barcode: '8850124033697', door: 1, tier: 3 },
  { name: 'ตราหมี (Bear Brand) นมยูเอชที รสน้ำผึ้ง (กล่องครีม)', price: 10, barcode: '8850126000819', door: 1, tier: 3 },
  { name: 'คาร์เนชัน (Carnation) สมาร์ทโก รสจืด/วานิลลา (กล่องน้ำเงิน)', price: 10, barcode: '8850125004009', door: 1, tier: 3 },
  // ชั้น 4: ดัชมิลล์ 4 อิน 1 & กล่องเล็ก 5 บาท
  { name: 'ดัชมิลล์ (Dutch Mill) 4 อิน 1 รสส้ม', price: 10, barcode: '8851717040023', door: 1, tier: 4 },
  { name: 'ดัชมิลล์ (Dutch Mill) 4 อิน 1 รสผลไม้รวม', price: 10, barcode: '8851717040030', door: 1, tier: 4 },
  { name: 'ดัชมิลล์ (Dutch Mill) 4 อิน 1 รสสตรอว์เบอร์รี', price: 10, barcode: '8851717040016', door: 1, tier: 4 },
  { name: 'แลคตาซอย (Lactasoy) ซอยโยเกิร์ต/นมถั่วเหลือง กล่องเล็ก (ฟ้า)', price: 5, barcode: '8850267901303', door: 1, tier: 4 },
  { name: 'ดีโด้ / ฟรุตกุ / น้ำผลไม้กล่องเล็ก (สีม่วง)', price: 5, barcode: '8851717040276', door: 1, tier: 4 },
  { name: 'ดีโด้ / ฟรุตกุ / น้ำผลไม้กล่องเล็ก (สีเขียว)', price: 5, barcode: '8851717040221', door: 1, tier: 4 },
  { name: 'ดีโด้ / ฟรุตกุ / น้ำผลไม้กล่องเล็ก (สีแดง)', price: 5, barcode: '8851717040214', door: 1, tier: 4 },
  { name: 'ดีมอลต์ (Dmalt) กล่องเล็ก (สีน้ำเงิน)', price: 5, barcode: '8853002300560', door: 1, tier: 4 },
  // ชั้น 5 (ล่างสุด): ไวตามิ้ลค์ & แลคตาซอย กล่องกลาง-ใหญ่
  { name: 'ไวตามิ้ลค์ (Vitamilk) ออริจินัล กล่องกลาง', price: 10, barcode: '8851028001577', door: 1, tier: 5 },
  { name: 'ไวตามิ้ลค์ (Vitamilk) โลว์ชูการ์ กล่องกลาง', price: 10, barcode: '8851028006114', door: 1, tier: 5 },
  { name: 'ไวตามิ้ลค์ (Vitamilk) งาดำ กล่องกลาง', price: 10, barcode: '8851028007104', door: 1, tier: 5 },
  { name: 'แลคตาซอย (Lactasoy) สีขาว กล่องใหญ่', price: 12, barcode: '8850267900153', door: 1, tier: 5 },
  { name: 'แลคตาซอย (Lactasoy) สีส้ม กล่องใหญ่', price: 12, barcode: '8850267112143', door: 1, tier: 5 },
  { name: 'แลคตาซอย (Lactasoy) สีฟ้า กล่องใหญ่', price: 12, barcode: '8850267112129', door: 1, tier: 5 },
  { name: 'ไวตามิ้ลค์ (Vitamilk) งาดำ กล่องใหญ่', price: 12, barcode: '8851028001447', door: 1, tier: 5 },
  { name: 'ไวตามิ้ลค์ (Vitamilk) ข้าวบาร์เลย์และมอลต์ กล่องใหญ่', price: 12, barcode: '8851028000709', door: 1, tier: 5 },

  // --- บานที่ 2: น้ำอัดลม / ชา / โยเกิร์ต (31 รายการ แบ่ง 5 ชั้นวาง) ---
  // ชั้น 1 (บนสุด): โยเกิร์ต นมเปรี้ยว & แบรนด์
  { name: 'นมเปรี้ยวบีทาเก้น (Betagen)', price: 10, barcode: '8850393800013', door: 2, tier: 1 },
  { name: 'โยเกิร์ตดัชชี่ (Dutchie) รสวุ้นมะพร้าว (Nata de Coco)', price: 16, barcode: '8851717020148', door: 2, tier: 1 },
  { name: 'โยเกิร์ตดัชชี่ (Dutchie) รสสตรอว์เบอร์รี', price: 16, barcode: '8851717020117', door: 2, tier: 1 },
  { name: 'นมตราหมี (Bear Brand) โกลด์ (ไวท์มอลต์/ถั่วขาว)', price: 16, barcode: '8850124041517', door: 2, tier: 1 },
  { name: 'แบรนด์ วีต้า (Veta) พรุนสกัดเข้มข้น พรุน', price: 38, barcode: '8852001901006', door: 2, tier: 1 },
  { name: 'แบรนด์ วีต้า (Veta) พรุนสกัดเข้มข้น เบอรี่', price: 38, barcode: '8852001128502', door: 2, tier: 1 },
  { name: "แบรนด์ ซุปไก่สกัด (Brand's) กล่องเขียว", price: 38, barcode: '8852001106975', door: 2, tier: 1 },
  // ชั้น 2: สปาร์คกลิ้ง & ชาเขียวขวดกลาง-ใหญ่
  { name: 'เซียโล (CIELO) สปาร์คกลิ้ง รสลิ้นจี่โซดา', price: 15, barcode: '8858638009245', door: 2, tier: 2 },
  { name: 'เซียโล (CIELO) สปาร์คกลิ้ง รสเลมอนไลม์', price: 15, barcode: '8858638009252', door: 2, tier: 2 },
  { name: 'โออิชิ (Oishi) กรีนที รสแตงโม (ขวดกลาง)', price: 15, barcode: '8854698015554', door: 2, tier: 2 },
  { name: 'โออิชิ (Oishi) กรีนที รสข้าวญี่ปุ่น (ขวดกลาง)', price: 15, barcode: '8854698014588', door: 2, tier: 2 },
  { name: 'อิชิตัน (Ichitan) กรีนที รสต้นตำรับ ฝาเขียว (ขวดใหญ่)', price: 20, barcode: '8858891300110', door: 2, tier: 2 },
  // ชั้น 3: ชาเขียวอิชิตัน & โออิชิ
  { name: 'อิชิตัน (Ichitan) กรีนที รสน้ำผึ้งผสมมะนาว ฝาเหลือง (ขวดใหญ่)', price: 20, barcode: '8858891300073', door: 2, tier: 3 },
  { name: 'อิชิตัน (Ichitan) กรีนที รสจมูกข้าวญี่ปุ่น ฝาส้ม (ขวดใหญ่)', price: 20, barcode: '8858891300264', door: 2, tier: 3 },
  { name: 'อิชิตัน (Ichitan) กรีนที รสต้นตำรับ ฝาเขียว (ขวดเล็ก)', price: 10, barcode: '8858891307508', door: 2, tier: 3 },
  { name: 'อิชิตัน (Ichitan) กรีนที รสน้ำผึ้งผสมมะนาว ฝาเหลือง (ขวดเล็ก)', price: 10, barcode: '8858891301872', door: 2, tier: 3 },
  { name: 'อิชิตัน (Ichitan) กรีนที รสจมูกข้าวญี่ปุ่น ฝาส้ม (ขวดเล็ก)', price: 10, barcode: '8858891302411', door: 2, tier: 3 },
  { name: 'โออิชิ (Oishi) กรีนที รสองุ่นเคียวโฮ (ขวดเล็ก)', price: 10, barcode: '8854698018814', door: 2, tier: 3 },
  { name: 'โออิชิ (Oishi) กรีนที รสน้ำผึ้งผสมมะนาว (ขวดเล็ก)', price: 10, barcode: '8854698017527', door: 2, tier: 3 },
  { name: 'โออิชิ (Oishi) กรีนที รสสตรอว์เบอร์รี (ขวดเล็ก)', price: 10, barcode: '8854698016223', door: 2, tier: 3 },
  // ชั้น 4: น้ำอัดลมขวดเล็ก
  { name: 'น้ำอัดลมบิ๊ก (Big) รสส้ม (ขวดเล็ก)', price: 10, barcode: '8858638007074', door: 2, tier: 4 },
  { name: 'สไปรท์ (Sprite) ขวดพลาสติกเล็ก', price: 13, barcode: '8851959127360', door: 2, tier: 4 },
  { name: 'โค้ก (Coca-Cola) ขวดพลาสติกเล็ก', price: 13, barcode: '8851959127018', door: 2, tier: 4 },
  { name: 'เป๊ปซี่ (Pepsi) ขวดแก้ว/ขวดเล็ก', price: 13, barcode: '8858998581221', door: 2, tier: 4 },
  { name: 'น้ำอัดลมบิ๊ก (Big) รสสตรอว์เบอร์รี/น้ำแดง (ขวดเล็ก)', price: 10, barcode: '8858638007098', door: 2, tier: 4 },
  { name: 'น้ำอัดลมบิ๊ก (Big) รสองุ่น (ขวดเล็ก)', price: 10, barcode: '8858638007111', door: 2, tier: 4 },
  { name: 'น้ำอัดลมเอส (est) รสน้ำเขียว (ขวดเล็ก)', price: 10, barcode: '8858638007104', door: 2, tier: 4 },
  { name: 'น้ำอัดลมเอส (est) รสโคล่า (ขวดเล็ก)', price: 10, barcode: '8858638007067', door: 2, tier: 4 },
  // ชั้น 5 (ล่างสุด): ขวดใหญ่ 640 มล. & ลีโอขวดใหญ่
  { name: 'โค้ก (Coca-Cola) 640 มล.', price: 19, barcode: '8851959156018', door: 2, tier: 5 },
  { name: 'เป๊ปซี่ (Pepsi) 640 มล.', price: 19, barcode: '8858998581306', door: 2, tier: 5 },
  { name: 'เบียร์ลีโอ (Leo) ขวดใหญ่', price: 65, barcode: '8850999141008', door: 2, tier: 5 },

  // --- บานที่ 3: ชูกำลัง / กาแฟ / แอลกอฮอล์ (31 รายการ แบ่ง 5 ชั้นวาง) ---
  // ชั้น 1 (บนสุด): เครื่องดื่มชูกำลัง & เกลือแร่
  { name: 'คาราบาวแดง (Carabao)', price: 10, barcode: '8855790000011', door: 3, tier: 1 },
  { name: 'โสมอินซัม (Insam)', price: 10, barcode: '8851123233002', door: 3, tier: 1 },
  { name: 'โสมพลัส (Som Plus) ฝาชมพู', price: 10, barcode: '8850228005248', door: 3, tier: 1 },
  { name: 'โสมโอที (Som OT)', price: 12, barcode: '8852314191798', door: 3, tier: 1 },
  { name: 'เอ็ม-150 (M-150) ฝาเหลือง', price: 10, barcode: '8851123241274', door: 3, tier: 1 },
  { name: 'เอ็ม-150 (M-150) ฝาส้ม / ขวดใหญ่', price: 12, barcode: '8851123212021', door: 3, tier: 1 },
  { name: 'ยาดอง/เครื่องดื่มสมุนไพรเสือ 11 ตัว (ขวดน้ำเงิน)', price: 25, barcode: '8859115900048', door: 3, tier: 1 },
  { name: 'สปอนเซอร์ (Sponsor) ขวดแก้วใหญ่', price: 13, barcode: '8850228000403', door: 3, tier: 1 },
  // ชั้น 2: กาแฟกระป๋อง & เครื่องดื่มวิตามิน
  { name: 'เบอร์ดี้ (Birdy) กระป๋องเขียว (เอสเปรสโซ)', price: 17, barcode: '8850250006015', door: 3, tier: 2 },
  { name: 'เบอร์ดี้ (Birdy) กระป๋องแดง (โรบัสต้า)', price: 17, barcode: '8850250000365', door: 3, tier: 2 },
  { name: 'เนสกาแฟ (Nescafe) กระป๋องเขียว (เอสเปรสโซ โรสต์)', price: 17, barcode: '8851012103706', door: 3, tier: 2 },
  { name: 'ซี-วิท (C-vitt) รสทับทิม', price: 16, barcode: '8851123237062', door: 3, tier: 2 },
  { name: 'ซี-วิท (C-vitt) รสเลมอน', price: 16, barcode: '8851123237000', door: 3, tier: 2 },
  { name: 'เลิฟซ่า สีชมพู', price: 20, barcode: '8855790002671', door: 3, tier: 2 },
  { name: 'แมนซั่ม (Mansome) ขวดสีส้ม', price: 20, barcode: '8850228006092', door: 3, tier: 2 },
  // ชั้น 3: ชากุซ่า โซจู & สปายค็อกเทล
  { name: 'ชากุซ่า (ChakuZa) กระป๋องเหลือง (เลมอน)', price: 15, barcode: '8854698010672', door: 3, tier: 3 },
  { name: 'ชากุซ่า (ChakuZa) กระป๋องม่วง (องุ่น)', price: 15, barcode: '8854698016933', door: 3, tier: 3 },
  { name: 'โซจู กอนเบ (Gunbae) รสองุ่นเขียว', price: 80, barcode: '8855796034591', door: 3, tier: 3 },
  { name: 'โซจู กอนเบ (Gunbae) รสสตรอว์เบอร์รี', price: 80, barcode: '8855796034089', door: 3, tier: 3 },
  { name: 'สปาย (SPY) ค็อกเทล ขวดสีฟ้า (Butterfly Pea / White)', price: 35, barcode: '8850382412012', door: 3, tier: 3 },
  { name: 'สปาย (SPY) คลาสสิก (Classic) ขวดสีแดงชมพู', price: 35, barcode: '8850382130008', door: 3, tier: 3 },
  { name: 'เรด ค็อกเทล (RED) ขวดแดง', price: 35, barcode: '8855796005010', door: 3, tier: 3 },
  // ชั้น 4: เบียร์กระป๋องยาว & กระป๋องสั้น
  { name: 'เบียร์สิงห์ (Singha) กระป๋องยาว', price: 60, barcode: '8850999014616', door: 3, tier: 4 },
  { name: 'เบียร์ลีโอ (Leo) กระป๋องยาว', price: 55, barcode: '8850999009674', door: 3, tier: 4 },
  { name: 'เบียร์ช้าง (Chang) กระป๋องยาว', price: 54, barcode: '8851993625013', door: 3, tier: 4 },
  { name: 'เบียร์สิงห์ (Singha) กระป๋องสั้น', price: 45, barcode: '8850999113005', door: 3, tier: 4 },
  { name: 'เบียร์ลีโอ (Leo) กระป๋องสั้น', price: 42, barcode: '8850999143002', door: 3, tier: 4 },
  { name: 'เบียร์ช้าง (Chang) กระป๋องสั้น', price: 40, barcode: '8851993623019', door: 3, tier: 4 },
  // ชั้น 5 (ล่างสุด): เบียร์ขวดใหญ่ & ขวดแก้วสีชา
  { name: 'เบียร์สิงห์ (Singha) ขวดใหญ่', price: 70, barcode: '8850999111001', door: 3, tier: 5 },
  { name: 'เบียร์ช้าง (Chang) ขวดใหญ่', price: 60, barcode: '8851993616011', door: 3, tier: 5 },
  { name: 'เครื่องดื่มขวดแก้วสีชา (มุมขวาล่าง)', price: 15, barcode: '8850294190336', door: 3, tier: 5 },
];

export const K1_FRIDGE_PRODUCTS: ShopProduct[] = RAW_K1_FRIDGE_ENTRIES.map((item, idx) => ({
  id: `k1-fridge-${idx + 1}`,
  name: item.name,
  size: '',
  price: item.price,
  zone: 'K1',
  category: K1_DOOR_CATEGORY_MAP[item.door],
  shelf_level: item.door,
  fridge_tier: item.tier,
  barcode: item.barcode,
  image_url: '',
  hidden: false,
  stock: 12,
}));
