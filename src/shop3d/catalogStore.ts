import type { ShopProduct } from './createShopEngine';
import { K1_DOORS, K1_FRIDGE_PRODUCTS } from './k1FridgeProducts';

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  zone: string;
  shelfName: string;
  category: string;
  shelfLevel: number | null;
}

export interface ShopSettingsState {
  fest: string;
  sound: boolean;
  stockCountingEnabled: boolean;
  showShopName: boolean;
  paymentQrEnabled: boolean;
}

const CATEGORIES_KEY = 'kookkik-shelf-categories';
const CART_KEY = 'kookkik-cart';
const SETTINGS_KEY = 'kookkik-set';
const SEED_FLAG_KEY = 'kookkik-catalog-seeded-v1';
const K1_DOORS_MIGRATION_KEY = 'kookkik-k1-doors-v3';
const K2_SEED_FLAG_KEY = 'kookkik-k2-seeded-v1';
const MED1_SEED_FLAG_KEY = 'kookkik-med1-seeded-v1';

export const DEFAULT_SHELF_CATEGORIES: Record<string, string[]> = {
  A1: ['น้ำอัดลม', 'โซดาและน้ำหวาน'],
  A2: ['น้ำอัดลม', 'น้ำอัดลมขนาดครอบครัว'],
  A3: ['น้ำอัดลม', 'น้ำดื่มและโซดา'],
  B1: ['พัดลมไฟฟ้า', 'หม้อหุงข้าวและกระติกน้ำร้อน'],
  B2: ['เครื่องใช้ไฟฟ้าในครัว', 'หม้อไฟฟ้าและหม้อสุกี้'],
  B5: ['ผงซักฟอก'],
  B6: ['น้ำยาปรับผ้านุ่ม'],
  B7: ['ผ้านวมและเครื่องนอน', 'ผ้าเช็ดตัว', 'ผ้าอเนกประสงค์'],
  B8: ['ผ้านวมและเครื่องนอน', 'ผ้าเช็ดตัว', 'ผ้าอเนกประสงค์'],
  C1: ['เครื่องดื่มชูกำลัง', 'น้ำหวานและเครื่องดื่ม'],
  C2: ['เครื่องดื่มชูกำลัง', 'น้ำหวานและเครื่องดื่ม'],
  C3: ['เครื่องดื่มชูกำลัง', 'น้ำผลไม้และชาพร้อมดื่ม'],
  C4: ['น้ำมันพืชและกะทิ', 'แป้งทำขนมและวัตถุดิบ'],
  C5: ['เครื่องปรุงและซอส', 'น้ำปลาและปลาร้า'],
  C6: ['ปลากระป๋อง', 'ผงปรุงรสและน้ำตาล'],
  D1: ['เส้นหมี่และวุ้นเส้น', 'มาม่าแบบลัง'],
  D2: ['เส้นหมี่และวุ้นเส้น', 'มาม่าแบบลัง'],
  D3: ['บะหมี่กึ่งสำเร็จรูปและเส้นแห้ง'],
  D4: ['ขนมห่อและมันฝรั่งทอด'],
  D5: ['ขนมห่อและขนมอบกรอบ'],
  D6: ['ขนมห่อและคุกกี้'],
  E1: ['ขนมห่อและสาหร่าย'],
  E2: ['ขนมห่อและบิสกิต'],
  E3: ['ขนมห่อและเยลลี่'],
  E4: ['กาแฟและเครื่องดื่มชง', 'อาหารแมว', 'น้ำยาทำความสะอาด'],
  E5: ['นมผงและซีรีแล็ค', 'กาแฟซอง', 'น้ำยาล้างจาน'],
  E6: ['มาม่าคัพและโจ๊กคัพ', 'มาม่าซอง', 'กระดาษทิชชู่'],
  F1: ['ผ้าอนามัย', 'ยาสีฟัน', 'แปรงสีฟัน', 'โฟมล้างหน้า'],
  F2: ['สบู่และครีมอาบน้ำ', 'โรลออนและครีมทาผิว', 'ผ้าอนามัย'],
  F3: ['แพมเพิสเด็กและผู้ใหญ่'],
  F4: ['แป้งเด็กและแป้งเย็น'],
  G1: ['ครีมย้อมผม'],
  G2: ['แชมพูและครีมนวด'],
  G3: ['อุปกรณ์เครื่องเขียน'],
  G4: ['ถุงเท้านักเรียน'],
  H1: ['เครื่องเขียนและสมุด'],
  H2: ['แฟ้มและอุปกรณ์การเรียน'],
  H3: ['แผ่นฟิวเจอร์บอร์ด'],
  CR1: ['ครีมซองและเซรั่ม', 'กันแดดและบีบีซอง', 'มาส์กหน้าและเจลแต้มสิว'],
  MED1: ['ยาสามัญประจำบ้าน', 'ยาดมและยาหม่อง', 'อุปกรณ์ปฐมพยาบาล'],
  MK1: ['นมกล่อง UHT'],
  MK2: ['นมถั่วเหลืองและนมเปรี้ยว'],
  MK3: ['นมแพ็คและนมข้นหวาน'],
  K1: K1_DOORS.map((d) => d.category),
  K2: ['น้ำอัดลมขวด (ไม่แช่)', 'โซดา', 'เฮลซ์บลูบอยและน้ำหวาน'],
  L1: ['เครื่องดื่มแอลกอฮอล์และมิกเซอร์'],
  L2: ['เครื่องดื่มแอลกอฮอล์และมิกเซอร์'],
  L3: ['เครื่องดื่มแอลกอฮอล์และมิกเซอร์'],
};

export const STARTER_PRODUCTS: ShopProduct[] = [
  // A1 - A3 น้ำอัดลม
  { id: 'seed-a1-1', name: 'โค้ก ออริจินัล 325 มล.', size: '325 มล.', price: 16, zone: 'A1', category: 'น้ำอัดลม', shelf_level: 1, barcode: '8851959132012', image_url: '', hidden: false, stock: 24 },
  { id: 'seed-a1-2', name: 'เป๊ปซี่ 430 มล.', size: '430 มล.', price: 18, zone: 'A1', category: 'น้ำอัดลม', shelf_level: 2, barcode: '8858998581018', image_url: '', hidden: false, stock: 18 },
  { id: 'seed-a1-3', name: 'แฟนต้า น้ำส้ม 500 มล.', size: '500 มล.', price: 20, zone: 'A1', category: 'น้ำอัดลม', shelf_level: 3, barcode: '8851959135020', image_url: '', hidden: false, stock: 15 },
  { id: 'seed-a1-4', name: 'สไปรท์ 1.25 ลิตร', size: '1.25 ลิตร', price: 32, zone: 'A1', category: 'น้ำอัดลม', shelf_level: 4, barcode: '8851959141250', image_url: '', hidden: false, stock: 10 },
  { id: 'seed-a1-5', name: 'เอสโคล่า 1 ลิตร', size: '1 ลิตร', price: 25, zone: 'A1', category: 'โซดาและน้ำหวาน', shelf_level: 3, barcode: '8851952350123', image_url: '', hidden: false, stock: 14 },
  { id: 'seed-a2-1', name: 'โค้ก ไม่มีน้ำตาล 1.5 ลิตร', size: '1.5 ลิตร', price: 36, zone: 'A2', category: 'น้ำอัดลมขนาดครอบครัว', shelf_level: 4, barcode: '8851959141502', image_url: '', hidden: false, stock: 12 },
  { id: 'seed-a2-2', name: 'แฟนต้า น้ำแดง 1.25 ลิตร', size: '1.25 ลิตร', price: 32, zone: 'A2', category: 'น้ำอัดลม', shelf_level: 3, barcode: '8851959141267', image_url: '', hidden: false, stock: 9 },

  // F1 - ผ้าอนามัย ยาสีฟัน แปรงสีฟัน โฟมล้างหน้า
  { id: 'seed-f1-1', name: 'โซฟี คูลลิ่งเฟรช แบบมีปีก 23 ซม. (14 ชิ้น)', size: '14 ชิ้น', price: 59, zone: 'F1', category: 'ผ้าอนามัย', shelf_level: 4, barcode: '8851111402315', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-f1-2', name: 'ลอรีเอะ ซูเปอร์อัลตร้าสลิม 25 ซม. (16 ชิ้น)', size: '16 ชิ้น', price: 65, zone: 'F1', category: 'ผ้าอนามัย', shelf_level: 4, barcode: '8851818112508', image_url: '', hidden: false, stock: 12 },
  { id: 'seed-f1-3', name: 'โซฟี แบบกลางคืน 35 ซม. (8 ชิ้น)', size: '8 ชิ้น', price: 49, zone: 'F1', category: 'ผ้าอนามัย', shelf_level: 4, barcode: '8851111403503', image_url: '', hidden: false, stock: 11 },
  { id: 'seed-f1-4', name: 'คอลเกต รสยอดนิยม 150 กรัม', size: '150 กรัม', price: 55, zone: 'F1', category: 'ยาสีฟัน', shelf_level: 2, barcode: '8850006341502', image_url: '', hidden: false, stock: 20 },
  { id: 'seed-f1-5', name: 'ดอกบัวคู่ สูตรดั้งเดิม 100 กรัม', size: '100 กรัม', price: 45, zone: 'F1', category: 'ยาสีฟัน', shelf_level: 2, barcode: '8850769001001', image_url: '', hidden: false, stock: 14 },
  { id: 'seed-f1-6', name: 'ซิสเท็มมา แปรงสีฟันขนแปรงนุ่มพิเศษ', size: '1 ด้าม', price: 39, zone: 'F1', category: 'แปรงสีฟัน', shelf_level: 1, barcode: '8850002011201', image_url: '', hidden: false, stock: 18 },
  { id: 'seed-f1-7', name: 'การ์นิเย่ ไบรท์ คอมพลีท โฟมล้างหน้า 100 มล.', size: '100 มล.', price: 119, zone: 'F1', category: 'โฟมล้างหน้า', shelf_level: 3, barcode: '8992304011009', image_url: '', hidden: false, stock: 10 },

  // F2 - สบู่ ครีมอาบน้ำ โรลออน
  { id: 'seed-f2-1', name: 'สบู่ก้อนอิงอร มะขามแท้ 160 กรัม', size: '160 กรัม', price: 35, zone: 'F2', category: 'สบู่และครีมอาบน้ำ', shelf_level: 3, barcode: '8852008160015', image_url: '', hidden: false, stock: 22 },
  { id: 'seed-f2-2', name: 'ครีมอาบน้ำลักส์ ซอฟท์โรส 450 มล.', size: '450 มล.', price: 129, zone: 'F2', category: 'สบู่และครีมอาบน้ำ', shelf_level: 2, barcode: '8851932384506', image_url: '', hidden: false, stock: 9 },
  { id: 'seed-f2-3', name: 'นีเวีย โรลออน เอ็กซ์ตร้า ไบรท์ 50 มล.', size: '50 มล.', price: 89, zone: 'F2', category: 'โรลออนและครีมทาผิว', shelf_level: 1, barcode: '8850029015019', image_url: '', hidden: false, stock: 12 },

  // CR1 - เชลล์ตะแกรงครีมซอง
  { id: 'seed-cr1-1', name: 'สมูทโตะ เซรั่มมะเขือเทศเข้มข้น 10 กรัม', size: '10 กรัม', price: 39, zone: 'CR1', category: 'ครีมซองและเซรั่ม', shelf_level: 1, barcode: '8859497300105', image_url: '', hidden: false, stock: 25 },
  { id: 'seed-cr1-2', name: 'การ์นิเย่ ไบรท์ คอมพลีท วิตามินซี เซรั่มซอง 7.5 มล.', size: '7.5 มล.', price: 29, zone: 'CR1', category: 'ครีมซองและเซรั่ม', shelf_level: 1, barcode: '8992304075018', image_url: '', hidden: false, stock: 30 },
  { id: 'seed-cr1-3', name: 'นามิ เมคอัพ โปร บีบี เวท ทู พาวเดอร์ ซอง', size: '7 กรัม', price: 49, zone: 'CR1', category: 'กันแดดและบีบีซอง', shelf_level: 2, barcode: '8858899200491', image_url: '', hidden: false, stock: 18 },
  { id: 'seed-cr1-4', name: 'เคลียร์โนส ยูวี ซัน เซรั่ม กันแดดซอง SPF50+', size: '7 มล.', price: 49, zone: 'CR1', category: 'กันแดดและบีบีซอง', shelf_level: 2, barcode: '8858911600490', image_url: '', hidden: false, stock: 20 },
  { id: 'seed-cr1-5', name: 'เจลแต้มสิวดาวเรือง จุฬาเฮิร์บ 8 มล.', size: '8 มล.', price: 39, zone: 'CR1', category: 'มาส์กหน้าและเจลแต้มสิว', shelf_level: 3, barcode: '8858882900391', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-cr1-6', name: 'โรจูคิส แผ่นมาส์กหน้า เซรั่ม 5X', size: '1 แผ่น', price: 49, zone: 'CR1', category: 'มาส์กหน้าและเจลแต้มสิว', shelf_level: 4, barcode: '8809551200492', image_url: '', hidden: false, stock: 22 },

  // C5 - เครื่องปรุงและซอส
  { id: 'seed-c5-1', name: 'ซอสปรุงรสภูเขาทอง ฝาเขียว 600 มล.', size: '600 มล.', price: 42, zone: 'C5', category: 'เครื่องปรุงและซอส', shelf_level: 2, barcode: '8850038106001', image_url: '', hidden: false, stock: 15 },
  { id: 'seed-c5-2', name: 'ซอสหอยนางรมแม่ครัว 600 มล.', size: '600 มล.', price: 48, zone: 'C5', category: 'เครื่องปรุงและซอส', shelf_level: 2, barcode: '8850206006009', image_url: '', hidden: false, stock: 12 },
  { id: 'seed-c5-3', name: 'น้ำจิ้มสุกี้พันท้ายนรสิงห์ 330 กรัม', size: '330 กรัม', price: 39, zone: 'C5', category: 'เครื่องปรุงและซอส', shelf_level: 1, barcode: '8850547103305', image_url: '', hidden: false, stock: 14 },
  { id: 'seed-c5-4', name: 'น้ำปลาแท้ตราคนแบกกุ้ง 700 มล.', size: '700 มล.', price: 38, zone: 'C5', category: 'น้ำปลาและปลาร้า', shelf_level: 3, barcode: '8850256107008', image_url: '', hidden: false, stock: 18 },

  // D4 / E1 - ขนม
  { id: 'seed-d4-1', name: 'เลย์ รสมันฝรั่งแท้ แผ่นเรียบ 48 กรัม', size: '48 กรัม', price: 22, zone: 'D4', category: 'ขนมห่อและมันฝรั่งทอด', shelf_level: 2, barcode: '8850718801482', image_url: '', hidden: false, stock: 24 },
  { id: 'seed-d4-2', name: 'เลย์ รสโนริสาหร่าย 73 กรัม', size: '73 กรัม', price: 32, zone: 'D4', category: 'ขนมห่อและมันฝรั่งทอด', shelf_level: 3, barcode: '8850718801734', image_url: '', hidden: false, stock: 18 },
  { id: 'seed-e1-1', name: 'เถ้าแก่น้อย สาหร่ายทอด รสคลาสสิก 32 กรัม', size: '32 กรัม', price: 39, zone: 'E1', category: 'ขนมห่อและสาหร่าย', shelf_level: 1, barcode: '8858702400321', image_url: '', hidden: false, stock: 20 },

  // E6 - มาม่า / ทิชชู่
  { id: 'seed-e6-1', name: 'มาม่า รสต้มยำกุ้ง ซอง 55 กรัม', size: '55 กรัม', price: 7, zone: 'E6', category: 'มาม่าซอง', shelf_level: 3, barcode: '8850987101059', image_url: '', hidden: false, stock: 60 },
  { id: 'seed-e6-2', name: 'มาม่าคัพ รสหมูสับ 60 กรัม', size: '60 กรัม', price: 15, zone: 'E6', category: 'มาม่าคัพและโจ๊กคัพ', shelf_level: 1, barcode: '8850987141604', image_url: '', hidden: false, stock: 30 },

  // B5 - B7
  { id: 'seed-b5-1', name: 'บรีส เอกเซล ผงซักฟอก 1,400 กรัม', size: '1,400 กรัม', price: 139, zone: 'B5', category: 'ผงซักฟอก', shelf_level: 3, barcode: '8851932321402', image_url: '', hidden: false, stock: 10 },
  { id: 'seed-b6-1', name: 'ดาวน์นี่ น้ำยาปรับผ้านุ่ม ซันไรส์ เฟรช 500 มล.', size: '500 มล.', price: 69, zone: 'B6', category: 'น้ำยาปรับผ้านุ่ม', shelf_level: 2, barcode: '4902430885003', image_url: '', hidden: false, stock: 14 },
  { id: 'seed-b7-1', name: 'ผ้านวมลายพาสเทล ขนาด 6 ฟุต', size: '6 ฟุต', price: 399, zone: 'B7', category: 'ผ้านวมและเครื่องนอน', shelf_level: 1, barcode: '8859001006001', image_url: '', hidden: false, stock: 6 },
  { id: 'seed-b7-2', name: 'ผ้าเช็ดตัวคอตตอน 100% นุ่มซับน้ำ', size: '27x54 นิ้ว', price: 149, zone: 'B7', category: 'ผ้าเช็ดตัว', shelf_level: 2, barcode: '8859001002751', image_url: '', hidden: false, stock: 12 },

  // MK1 - นม
  { id: 'seed-mk1-1', name: 'โฟร์โมสต์ นมโค UHT รสจืด 225 มล. (แพ็ค 4)', size: 'แพ็ค 4 กล่อง', price: 48, zone: 'MK1', category: 'นมกล่อง UHT', shelf_level: 2, barcode: '8850188225045', image_url: '', hidden: false, stock: 16 },
];

export const K2_STARTER_PRODUCTS: ShopProduct[] = [
  // ชั้น 1: โซดา
  { id: 'seed-k2-1', name: 'โซดาสิงห์ ขวด 325 มล.', size: '325 มล.', price: 11, zone: 'K2', category: 'โซดา', shelf_level: 1, barcode: '8850999320004', image_url: '', hidden: false, stock: 36 },
  { id: 'seed-k2-2', name: 'โซดาช้าง ขวด 325 มล.', size: '325 มล.', price: 11, zone: 'K2', category: 'โซดา', shelf_level: 1, barcode: '8851993616011', image_url: '', hidden: false, stock: 30 },
  { id: 'seed-k2-3', name: 'โซดาลีโอ ขวด 325 มล.', size: '325 มล.', price: 11, zone: 'K2', category: 'โซดา', shelf_level: 1, barcode: '8850999006410', image_url: '', hidden: false, stock: 24 },
  // ชั้น 2: เฮลซ์บลูบอยและน้ำหวาน
  { id: 'seed-k2-4', name: 'เฮลซ์บลูบอย น้ำหวานเข้มข้น กลิ่นสละ (น้ำแดง) 710 มล.', size: '710 มล.', price: 62, zone: 'K2', category: 'เฮลซ์บลูบอยและน้ำหวาน', shelf_level: 2, barcode: '8850516000017', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-k2-5', name: 'เฮลซ์บลูบอย น้ำหวานเข้มข้น กลิ่นครีมโซดา (น้ำเขียว) 710 มล.', size: '710 มล.', price: 62, zone: 'K2', category: 'เฮลซ์บลูบอยและน้ำหวาน', shelf_level: 2, barcode: '8850516000024', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-k2-6', name: 'เฮลซ์บลูบอย น้ำหวานเข้มข้น กลิ่นองุ่น 710 มล.', size: '710 มล.', price: 62, zone: 'K2', category: 'เฮลซ์บลูบอยและน้ำหวาน', shelf_level: 2, barcode: '8850516000031', image_url: '', hidden: false, stock: 10 },
  { id: 'seed-k2-7', name: 'เฮลซ์บลูบอย น้ำหวานเข้มข้น กลิ่นแคนตาลูป 710 มล.', size: '710 มล.', price: 62, zone: 'K2', category: 'เฮลซ์บลูบอยและน้ำหวาน', shelf_level: 2, barcode: '8850516000055', image_url: '', hidden: false, stock: 8 },
  // ชั้น 3: น้ำอัดลมขวดกลาง (ยังไม่แช่)
  { id: 'seed-k2-8', name: 'โค้ก ออริจินัล ขวด 500 มล. (ไม่แช่)', size: '500 มล.', price: 18, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 3, barcode: '8851959135013', image_url: '', hidden: false, stock: 24 },
  { id: 'seed-k2-9', name: 'แฟนต้า น้ำส้ม ขวด 500 มล. (ไม่แช่)', size: '500 มล.', price: 18, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 3, barcode: '8851959135037', image_url: '', hidden: false, stock: 20 },
  { id: 'seed-k2-10', name: 'แฟนต้า น้ำเขียว ขวด 500 มล. (ไม่แช่)', size: '500 มล.', price: 18, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 3, barcode: '8851959135044', image_url: '', hidden: false, stock: 20 },
  // ชั้น 4: น้ำอัดลมขวดใหญ่ (ยังไม่แช่)
  { id: 'seed-k2-11', name: 'โค้ก ออริจินัล ขวด 1.25 ลิตร (ไม่แช่)', size: '1.25 ลิตร', price: 32, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 4, barcode: '8851959141205', image_url: '', hidden: false, stock: 18 },
  { id: 'seed-k2-12', name: 'เป๊ปซี่ ขวด 1.45 ลิตร (ไม่แช่)', size: '1.45 ลิตร', price: 34, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 4, barcode: '8858998581452', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-k2-13', name: 'สไปรท์ ขวด 1.25 ลิตร (ไม่แช่)', size: '1.25 ลิตร', price: 32, zone: 'K2', category: 'น้ำอัดลมขวด (ไม่แช่)', shelf_level: 4, barcode: '8851959141274', image_url: '', hidden: false, stock: 14 },
];

export const MED1_STARTER_PRODUCTS: ShopProduct[] = [
  { id: 'seed-med1-1', name: 'ยาพาราเซตามอล 500 มก. (แผง 10 เม็ด)', size: '10 เม็ด', price: 15, zone: 'MED1', category: 'ยาสามัญประจำบ้าน', shelf_level: 1, barcode: '', image_url: '', hidden: false, stock: 24 },
  { id: 'seed-med1-2', name: 'ยาธาตุน้ำขาว ตรากระต่ายบิน 50 มล.', size: '50 มล.', price: 25, zone: 'MED1', category: 'ยาสามัญประจำบ้าน', shelf_level: 2, barcode: '', image_url: '', hidden: false, stock: 16 },
  { id: 'seed-med1-3', name: 'ยาแก้ไอน้ำดำ ตราเสือดาว 60 มล.', size: '60 มล.', price: 30, zone: 'MED1', category: 'ยาสามัญประจำบ้าน', shelf_level: 2, barcode: '', image_url: '', hidden: false, stock: 14 },
  { id: 'seed-med1-4', name: 'ยาดมโป๊ยเซียน มาร์ค ทู', size: '2 มล.', price: 25, zone: 'MED1', category: 'ยาดมและยาหม่อง', shelf_level: 3, barcode: '', image_url: '', hidden: false, stock: 30 },
  { id: 'seed-med1-5', name: 'ยาหม่องน้ำ เซียงเพียวอิ๊ว 3 ซีซี', size: '3 ซีซี', price: 29, zone: 'MED1', category: 'ยาดมและยาหม่อง', shelf_level: 3, barcode: '', image_url: '', hidden: false, stock: 20 },
  { id: 'seed-med1-6', name: 'พลาสเตอร์ปิดแผลและผงเกลือแร่ ORS', size: '1 ชุด', price: 15, zone: 'MED1', category: 'อุปกรณ์ปฐมพยาบาล', shelf_level: 4, barcode: '', image_url: '', hidden: false, stock: 25 },
];

export function normalizeProduct(p: ShopProduct, fallbackZoneName?: string): ShopProduct {
  const levelRaw = p.shelf_level;
  const parsedLevel =
    levelRaw === null || levelRaw === undefined || levelRaw === 0
      ? null
      : Math.min(4, Math.max(1, Math.round(Number(levelRaw)) || 1));

  const tierRaw = p.fridge_tier;
  const parsedTier =
    tierRaw === null || tierRaw === undefined || tierRaw === 0
      ? undefined
      : Math.min(5, Math.max(1, Math.round(Number(tierRaw)) || 1));

  return {
    ...p,
    id: p.id || 'prod-' + Math.random().toString(36).slice(2, 10),
    name: String(p.name ?? '').trim(),
    size: String(p.size ?? '').trim(),
    price: Math.max(0, Number(p.price) || 0),
    zone: String(p.zone ?? '').toUpperCase().trim(),
    category:
      String(p.category ?? '').trim() ||
      DEFAULT_SHELF_CATEGORIES[String(p.zone ?? '').toUpperCase().trim()]?.[0] ||
      fallbackZoneName ||
      'สินค้าทั่วไป',
    shelf_level: parsedLevel,
    ...(parsedTier !== undefined ? { fridge_tier: parsedTier } : {}),
    barcode: String(p.barcode ?? '').trim(),
    image_url: String(p.image_url ?? '').trim(),
    hidden: Boolean(p.hidden),
    stock: typeof p.stock === 'number' && !Number.isNaN(p.stock) ? Math.max(0, Math.round(p.stock)) : 10,
  };
}

export function ensureStarterProducts(existing: ShopProduct[]): { products: ShopProduct[]; changed: boolean } {
  let alreadySeeded = false;
  let k1DoorsMigrated = false;
  let k2Seeded = false;
  let med1Seeded = false;
  try {
    alreadySeeded = localStorage.getItem(SEED_FLAG_KEY) === '1';
    k1DoorsMigrated = localStorage.getItem(K1_DOORS_MIGRATION_KEY) === '1';
    k2Seeded = localStorage.getItem(K2_SEED_FLAG_KEY) === '1';
    med1Seeded = localStorage.getItem(MED1_SEED_FLAG_KEY) === '1';
  } catch {
    alreadySeeded = false;
    k1DoorsMigrated = false;
    k2Seeded = false;
    med1Seeded = false;
  }

  const normalized = existing.map((p) => normalizeProduct(p));
  if (alreadySeeded && k1DoorsMigrated && k2Seeded && med1Seeded) {
    return { products: normalized, changed: false };
  }

  const existingIds = new Set(normalized.map((p) => p.id));
  const merged = [...normalized];
  let changed = false;

  if (!alreadySeeded) {
    for (const seed of STARTER_PRODUCTS) {
      if (!existingIds.has(seed.id)) {
        merged.push(normalizeProduct(seed));
        if (seed.id) existingIds.add(seed.id);
        changed = true;
      }
    }
    try {
      localStorage.setItem(SEED_FLAG_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  if (!k1DoorsMigrated) {
    const k1ByBarcode = new Map<string, ShopProduct>();
    const k1ByName = new Map<string, ShopProduct>();
    for (const item of K1_FRIDGE_PRODUCTS) {
      if (item.barcode) k1ByBarcode.set(item.barcode.trim(), item);
      k1ByName.set(item.name.trim(), item);
    }

    const matchedBarcodes = new Set<string>();
    const matchedNames = new Set<string>();

    // อัปเดตสินค้า K1 ที่มีอยู่แล้วให้ตรงบานประตูที่ 1 / 2 / 3 โดยคงราคา บาร์โค้ด และสต็อกเดิมไว้ครบถ้วน
    for (let i = 0; i < merged.length; i++) {
      const p = merged[i];
      if (p.zone.toUpperCase() !== 'K1') continue;
      const bc = (p.barcode || '').trim();
      const nm = p.name.trim();
      const spec = (bc && k1ByBarcode.get(bc)) || k1ByName.get(nm);
      if (spec) {
        if (spec.barcode) matchedBarcodes.add(spec.barcode.trim());
        matchedNames.add(spec.name.trim());
        if (
          p.shelf_level !== spec.shelf_level ||
          p.category !== spec.category ||
          p.fridge_tier !== spec.fridge_tier
        ) {
          merged[i] = {
            ...p,
            shelf_level: spec.shelf_level,
            category: spec.category,
            fridge_tier: spec.fridge_tier,
          };
          changed = true;
        }
      }
    }

    // เติมรายการ K1 ที่ยังไม่มีให้ครบทั้ง 99 รายการ
    for (const item of K1_FRIDGE_PRODUCTS) {
      const bc = (item.barcode || '').trim();
      if ((bc && matchedBarcodes.has(bc)) || matchedNames.has(item.name.trim())) {
        continue;
      }
      merged.push(normalizeProduct(item));
      if (bc) matchedBarcodes.add(bc);
      matchedNames.add(item.name.trim());
      changed = true;
    }

    try {
      localStorage.setItem(K1_DOORS_MIGRATION_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  if (!k2Seeded) {
    const hasK2 = merged.some((p) => p.zone.toUpperCase() === 'K2');
    if (!hasK2) {
      for (const seed of K2_STARTER_PRODUCTS) {
        if (!existingIds.has(seed.id)) {
          merged.push(normalizeProduct(seed));
          if (seed.id) existingIds.add(seed.id);
          changed = true;
        }
      }
    }
    try {
      localStorage.setItem(K2_SEED_FLAG_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  if (!med1Seeded) {
    const hasMed1 = merged.some((p) => p.zone.toUpperCase() === 'MED1');
    if (!hasMed1) {
      for (const seed of MED1_STARTER_PRODUCTS) {
        if (!existingIds.has(seed.id)) {
          merged.push(normalizeProduct(seed));
          if (seed.id) existingIds.add(seed.id);
          changed = true;
        }
      }
    }
    try {
      localStorage.setItem(MED1_SEED_FLAG_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  return { products: merged, changed };
}

export function loadShelfCategoriesMap(): Record<string, string[]> {
  try {
    const raw = JSON.parse(localStorage.getItem(CATEGORIES_KEY) || 'null');
    if (raw && typeof raw === 'object') return raw as Record<string, string[]>;
  } catch {
    // ignore
  }
  return {};
}

export function saveShelfCategoriesMap(map: Record<string, string[]>): void {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getCategoriesForShelf(
  zoneCode: string,
  shelfName: string,
  products: ShopProduct[],
  customMap: Record<string, string[]>,
  includeHiddenProducts: boolean
): string[] {
  const code = zoneCode.toUpperCase();
  const set = new Set<string>();

  for (const p of products) {
    if (p.zone.toUpperCase() !== code) continue;
    if (!includeHiddenProducts && p.hidden) continue;
    if (p.category && p.category.trim()) set.add(p.category.trim());
  }

  const customList = customMap[code] || [];
  for (const c of customList) {
    if (c.trim()) set.add(c.trim());
  }

  if (set.size === 0 || includeHiddenProducts) {
    const defaults = DEFAULT_SHELF_CATEGORIES[code] || (shelfName ? [shelfName] : ['สินค้าทั่วไป']);
    for (const d of defaults) {
      if (d.trim()) set.add(d.trim());
    }
  }

  return Array.from(set);
}

export function loadCart(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
    if (Array.isArray(raw)) {
      return raw.filter((item) => item && typeof item.productId === 'string' && item.qty > 0);
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveCart(items: CartItem[]): void {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadShopSettings(): ShopSettingsState {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        fest: typeof raw.fest === 'string' && raw.fest ? raw.fest : 'auto',
        sound: Boolean(raw.sound),
        stockCountingEnabled: Boolean(raw.stockCountingEnabled),
        showShopName: raw.showShopName === true,
        paymentQrEnabled: raw.paymentQrEnabled !== false,
      };
    }
  } catch {
    // ignore
  }
  return {
    fest: 'auto',
    sound: false,
    stockCountingEnabled: false,
    showShopName: false,
    paymentQrEnabled: true,
  };
}

export function saveShopSettings(next: ShopSettingsState): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function normalizeBarcodeDigits(val: string): string {
  return val.replace(/\D/g, '').replace(/^0+/, '');
}

export function tokenizeSearchQuery(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/**
 * Smart keyword + barcode matcher for minimart products.
 * - Supports space-separated multi-keyword queries (e.g. "สบู่ เขียว" or "นกแก้ว เขียว" -> "สบู่นกแก้วสีเขียว")
 * - Supports partial substring matching in product name and barcode
 * - Ranks exact barcode > exact/prefix name > contiguous name > all keywords in order > all keywords any order > partial barcode
 */
export function scoreProductKeywordMatch(
  product: Pick<ShopProduct, 'name' | 'barcode' | 'size'>,
  rawQuery: string
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;

  const nameLower = (product.name || '').trim().toLowerCase();
  const sizeLower = (product.size || '').trim().toLowerCase();
  const barcodeLower = (product.barcode || '').trim().toLowerCase();
  const qDigits = normalizeBarcodeDigits(q);
  const bcDigits = normalizeBarcodeDigits(barcodeLower);

  // 1. Exact barcode match (highest priority)
  if (barcodeLower) {
    if (barcodeLower === q) return 1000;
    if (qDigits.length >= 6 && bcDigits.length >= 6 && bcDigits === qDigits) {
      return 980;
    }
  }

  // 2. Exact / prefix / contiguous product name match
  if (nameLower === q) return 920;
  if (nameLower.startsWith(q)) return 850;
  if (nameLower.includes(q)) return 760;

  // 3. Partial barcode match
  if (barcodeLower) {
    if (barcodeLower.startsWith(q)) return 740;
    if (barcodeLower.includes(q)) return 680;
    if (qDigits.length >= 4 && bcDigits.includes(qDigits)) return 660;
  }

  // 4. Multi-keyword space-separated partial matching (every keyword must match)
  const tokens = tokenizeSearchQuery(q);
  if (tokens.length === 0) return 0;

  const combinedText = `${nameLower} ${sizeLower} ${barcodeLower}`;
  const allMatchCombined = tokens.every((token) => {
    if (combinedText.includes(token)) return true;
    const tkDigits = normalizeBarcodeDigits(token);
    if (tkDigits.length >= 4 && bcDigits.includes(tkDigits)) return true;
    return false;
  });

  if (!allMatchCombined) return 0;

  const allInName = tokens.every((token) => nameLower.includes(token));
  if (allInName) {
    // Check if tokens appear sequentially in order inside product name
    let cursor = 0;
    let inOrder = true;
    for (const token of tokens) {
      const idx = nameLower.indexOf(token, cursor);
      if (idx === -1) {
        inOrder = false;
        break;
      }
      cursor = idx + token.length;
    }
    const startsBonus = nameLower.startsWith(tokens[0]) ? 20 : 0;
    return (inOrder ? 700 : 630) + startsBonus;
  }

  return 560;
}

export function matchesProductKeywords(
  product: Pick<ShopProduct, 'name' | 'barcode' | 'size'>,
  rawQuery: string
): boolean {
  return scoreProductKeywordMatch(product, rawQuery) > 0;
}

