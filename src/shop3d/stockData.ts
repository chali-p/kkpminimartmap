export const STAFF_STOCK_PIN = '160607';

export interface StockRackSpec {
  code: string;
  name: string;
  targetZones: string;
  defaultCartons: number;
  unitLabel: string;
  items: string[];
}

export const STOCK_RACKS: StockRackSpec[] = [
  {
    code: 'ST1',
    name: 'สต็อคเครื่องดื่ม & น้ำอัดลมยกลัง',
    targetZones: 'เติมโซน A1–A3, C1–C3, K1, K2',
    defaultCartons: 24,
    unitLabel: 'แพ็ค/ลัง',
    items: [
      'น้ำอัดลมขวดเล็ก-ใหญ่ (โคล่า ส้ม เขียว แดง)',
      'เครื่องดื่มชูกำลังยกลัง (M-150 / คาราบาว)',
      'น้ำหวานเฮลซ์บลูบอย & ชาเขียวแพ็ค',
    ],
  },
  {
    code: 'ST2',
    name: 'สต็อคขนมห่อ & มาม่าแบบลัง',
    targetZones: 'เติมโซน D1–D6, E1–E3, E6',
    defaultCartons: 32,
    unitLabel: 'ลัง',
    items: [
      'ขนมห่อขนาดใหญ่ / กลาง / เล็ก / ซองยาว',
      'มาม่าแบบลัง (ต้มยำกุ้ง / หมูสับ)',
      'มาม่าคัพ โจ๊กคัพ เส้นหมี่ และวุ้นเส้นแห้ง',
    ],
  },
  {
    code: 'ST3',
    name: 'สต็อคของแห้ง น้ำมัน & เครื่องปรุง',
    targetZones: 'เติมโซน C4, C5, C6',
    defaultCartons: 18,
    unitLabel: 'ลัง',
    items: [
      'น้ำมันพืชขวดเล็ก-ใหญ่ & กะทิกล่อง',
      'ปลากระป๋อง คนอร์ รสดี ผงชูรส น้ำตาลทราย',
      'น้ำจิ้มสุกี้ ซอสปรุงรส น้ำปลา ปลาร้า',
    ],
  },
  {
    code: 'ST4',
    name: 'สต็อคทิชชู่ & แพมเพิสแพ็คใหญ่',
    targetZones: 'เติมโซน E6, F3',
    defaultCartons: 20,
    unitLabel: 'แพ็คใหญ่',
    items: [
      'กระดาษทิชชู่ห่อใหญ่ / แพ็คโหล',
      'แพมเพิสเด็ก (ไซส์ S–XXL)',
      'แพมเพิสผู้ใหญ่ (ไซส์ M–XL)',
    ],
  },
  {
    code: 'ST5',
    name: 'สต็อคซักล้าง & น้ำยาทำความสะอาด',
    targetZones: 'เติมโซน B5, B6, E4, E5',
    defaultCartons: 22,
    unitLabel: 'ลัง',
    items: [
      'ผงซักฟอกถุงใหญ่ยกลัง',
      'น้ำยาปรับผ้านุ่ม & น้ำยารีดผ้าเรียบ',
      'ซันไลต์ น้ำยาถูพื้น และน้ำยาล้างห้องน้ำ',
    ],
  },
  {
    code: 'ST6',
    name: 'สต็อคของใช้ส่วนตัว & แป้ง',
    targetZones: 'เติมโซน F1, F2, F4, G1, G2',
    defaultCartons: 19,
    unitLabel: 'ลัง',
    items: [
      'แปรงสีฟัน ยาสีฟัน สบู่ล้างหน้า ผ้าอนามัย',
      'โรลออน ครีมอาบน้ำ สบู่ แป้งเด็ก แป้งเย็น',
      'แชมพู ครีมนวดผม และครีมย้อมผม',
    ],
  },
  {
    code: 'ST7',
    name: 'สต็อคนมกล่อง UHT & เครื่องดื่มชง',
    targetZones: 'เติมโซน MK1–MK3, E4, E5',
    defaultCartons: 26,
    unitLabel: 'ลัง',
    items: [
      'นมกล่อง UHT ยกลัง (รสจืด / ช็อกโกแลต / สตรอว์เบอร์รี)',
      'นมผง & ซีรีแล็ค',
      'กาแฟห่อใหญ่ กาแฟซอง ไมโล และโอวัลติน',
    ],
  },
  {
    code: 'ST8',
    name: 'สต็อคเครื่องใช้ไฟฟ้า & เครื่องเขียน',
    targetZones: 'เติมโซน B1–B2, G3–G4, H1–H3, ห้อง 2',
    defaultCartons: 14,
    unitLabel: 'กล่อง',
    items: [
      'พัดลม หม้อหุงข้าว กระติกน้ำร้อน หม้อไฟฟ้า',
      'เครื่องเขียน ฟิวเจอร์บอร์ด ถุงเท้านักเรียน',
      'สินค้าเบ็ดเตล็ด 20 บาทขึ้นไป (ห้อง 2)',
    ],
  },
];

const STOCK_COUNT_KEY = 'kookkik-stock-counts-v1';

export function loadStockCounts(): Record<string, number> {
  const defaults: Record<string, number> = {};
  for (const r of STOCK_RACKS) defaults[r.code] = r.defaultCartons;
  try {
    const raw = JSON.parse(localStorage.getItem(STOCK_COUNT_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      for (const r of STOCK_RACKS) {
        const val = (raw as Record<string, unknown>)[r.code];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          defaults[r.code] = Math.floor(val);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

export function saveStockCounts(counts: Record<string, number>) {
  try {
    localStorage.setItem(STOCK_COUNT_KEY, JSON.stringify(counts));
  } catch {
    // ignore storage errors
  }
}
