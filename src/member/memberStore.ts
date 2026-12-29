import {
  ACCESSORIES,
  AccessoryId,
  ChibiAppearance,
  HAIR_STYLES,
  HairStyleId,
  createDefaultChibiAppearance,
} from '../shop3d/chibiModel';

export type CardBgId =
  | 'mint'
  | 'terracotta'
  | 'cream'
  | 'berry'
  | 'butter'
  | 'sky'
  | 'lavender'
  | 'matcha';
export type CardPatternId = 'dots' | 'checker' | 'stripes' | 'none';
export type StickerTypeId =
  | 'star'
  | 'heart'
  | 'icecream'
  | 'candy'
  | 'basket'
  | 'clover'
  | 'ribbon'
  | 'flower'
  | 'cupcake'
  | 'boba';

export interface StickerPlacement {
  id: string;
  stickerId: StickerTypeId;
  x: number; // percentage 8..92
  y: number; // percentage 12..88
  scale: number; // 0.8..1.35
  rotate: number; // -25..25 deg
}

export interface MemberCardStyle {
  avatar: ChibiAppearance;
  bgTheme: CardBgId;
  pattern: CardPatternId;
  stickers: StickerPlacement[];
}

export interface Member {
  name: string;
  pin: string;
  memberNo: string;
  joinedAt: string;
  favs: string[];
  card: MemberCardStyle;
}

export interface MemberStoreState {
  list: Member[];
  cur: string | null;
}

export interface CardBgMeta {
  id: CardBgId;
  name: string;
  from: string;
  to: string;
  border: string;
  textColor: string;
  subTextColor: string;
  isLight: boolean;
}

export interface CardPatternMeta {
  id: CardPatternId;
  name: string;
}

export interface StickerMeta {
  id: StickerTypeId;
  label: string;
  emoji: string;
}

export const CARD_BGS: CardBgMeta[] = [
  {
    id: 'mint',
    name: 'เขียวมิ้นต์',
    from: '#5FB894',
    to: '#439a77',
    border: '#3f8f6f',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.88)',
    isLight: false,
  },
  {
    id: 'terracotta',
    name: 'ส้มอิฐอบอุ่น',
    from: '#D96B43',
    to: '#bd522d',
    border: '#a84725',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.88)',
    isLight: false,
  },
  {
    id: 'cream',
    name: 'ครีมวานิลลา',
    from: '#FAF6F0',
    to: '#EFE3D1',
    border: '#D8B899',
    textColor: '#4a3a30',
    subTextColor: '#7b6252',
    isLight: true,
  },
  {
    id: 'berry',
    name: 'ชมพูสตรอว์ฯ',
    from: '#ee8ea6',
    to: '#d86d89',
    border: '#c75c78',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.9)',
    isLight: false,
  },
  {
    id: 'butter',
    name: 'เหลืองพุดดิ้ง',
    from: '#f9d976',
    to: '#ecb846',
    border: '#d6a02e',
    textColor: '#4a3a30',
    subTextColor: '#6f553c',
    isLight: true,
  },
  {
    id: 'sky',
    name: 'ฟ้าโซดา',
    from: '#72aee4',
    to: '#518ec8',
    border: '#437db5',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.9)',
    isLight: false,
  },
  {
    id: 'lavender',
    name: 'ม่วงเผือกนุ่ม',
    from: '#b094e0',
    to: '#8f70c7',
    border: '#7e5fb8',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.9)',
    isLight: false,
  },
  {
    id: 'matcha',
    name: 'มัทฉะลาเต้',
    from: '#88b475',
    to: '#669454',
    border: '#578246',
    textColor: '#ffffff',
    subTextColor: 'rgba(255,255,255,0.9)',
    isLight: false,
  },
];

export const CARD_PATTERNS: CardPatternMeta[] = [
  { id: 'dots', name: 'จุดน่ารัก' },
  { id: 'checker', name: 'ตารางร้าน' },
  { id: 'stripes', name: 'ลายทาง' },
  { id: 'none', name: 'พื้นเรียบ' },
];

export const STICKERS: StickerMeta[] = [
  { id: 'star', label: 'ดาว', emoji: '⭐' },
  { id: 'heart', label: 'หัวใจ', emoji: '💖' },
  { id: 'icecream', label: 'ไอศกรีม', emoji: '🍦' },
  { id: 'candy', label: 'ลูกอม', emoji: '🍬' },
  { id: 'basket', label: 'ตะกร้า', emoji: '🧺' },
  { id: 'clover', label: 'โคลเวอร์', emoji: '🍀' },
  { id: 'ribbon', label: 'โบว์', emoji: '🎀' },
  { id: 'flower', label: 'ดอกไม้', emoji: '🌸' },
  { id: 'cupcake', label: 'คัพเค้ก', emoji: '🧁' },
  { id: 'boba', label: 'ชานม', emoji: '🧋' },
];

export const MAX_STICKERS = 6;
const STORAGE_KEY = 'kookkik-mem';

export function createDefaultCardStyle(): MemberCardStyle {
  return {
    avatar: createDefaultChibiAppearance(),
    bgTheme: 'mint',
    pattern: 'dots',
    stickers: [
      { id: 'st-init-1', stickerId: 'star', x: 86, y: 22, scale: 1, rotate: 12 },
      { id: 'st-init-2', stickerId: 'heart', x: 78, y: 74, scale: 0.95, rotate: -10 },
    ],
  };
}

export function generateMemberNo(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `KK-${num}`;
}

export function getCardBgMeta(id?: string): CardBgMeta {
  return CARD_BGS.find((b) => b.id === id) || CARD_BGS[0];
}

export function getStickerMeta(id?: string): StickerMeta {
  return STICKERS.find((s) => s.id === id) || STICKERS[0];
}

export function getAccessoryLabel(id?: AccessoryId): string {
  const found = ACCESSORIES.find((a) => a.id === id);
  return found && found.id !== 'none' ? found.name : '';
}

export function getHairStyleLabel(id?: HairStyleId): string {
  return HAIR_STYLES.find((h) => h.id === id)?.name || HAIR_STYLES[0].name;
}

const isHexColor = (v: unknown): v is string =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

function normalizeAppearance(raw: Partial<ChibiAppearance> | undefined): ChibiAppearance {
  const def = createDefaultChibiAppearance();
  return {
    skinColor: isHexColor(raw?.skinColor) ? raw!.skinColor : def.skinColor,
    hairColor: isHexColor(raw?.hairColor) ? raw!.hairColor : def.hairColor,
    hairStyle: HAIR_STYLES.some((h) => h.id === raw?.hairStyle)
      ? (raw!.hairStyle as HairStyleId)
      : def.hairStyle,
    shirtColor: isHexColor(raw?.shirtColor) ? raw!.shirtColor : def.shirtColor,
    pantsColor: isHexColor(raw?.pantsColor) ? raw!.pantsColor : def.pantsColor,
    accessory: ACCESSORIES.some((a) => a.id === raw?.accessory)
      ? (raw!.accessory as AccessoryId)
      : def.accessory,
  };
}

function normalizeMember(raw: Partial<Member>, index: number): Member {
  const fallback = createDefaultCardStyle();
  const rawCard = raw.card as Partial<MemberCardStyle> | undefined;
  const avatar = normalizeAppearance(rawCard?.avatar);
  const bgTheme = CARD_BGS.some((b) => b.id === rawCard?.bgTheme)
    ? (rawCard!.bgTheme as CardBgId)
    : fallback.bgTheme;
  const pattern = CARD_PATTERNS.some((p) => p.id === rawCard?.pattern)
    ? (rawCard!.pattern as CardPatternId)
    : fallback.pattern;
  const stickers = Array.isArray(rawCard?.stickers)
    ? rawCard!.stickers
        .filter((s) => s && STICKERS.some((k) => k.id === s.stickerId))
        .slice(0, MAX_STICKERS)
        .map((s, i) => ({
          id: s.id || `st-${i}-${Date.now()}`,
          stickerId: s.stickerId,
          x: Math.min(92, Math.max(8, Number(s.x) || 50)),
          y: Math.min(88, Math.max(12, Number(s.y) || 50)),
          scale: Math.min(1.35, Math.max(0.75, Number(s.scale) || 1)),
          rotate: Math.min(30, Math.max(-30, Number(s.rotate) || 0)),
        }))
    : fallback.stickers;

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'สมาชิกกุ๊กกิ๊ก',
    pin: typeof raw.pin === 'string' ? raw.pin : '0000',
    memberNo:
      typeof raw.memberNo === 'string' && raw.memberNo.trim()
        ? raw.memberNo
        : generateMemberNo(index),
    joinedAt:
      typeof raw.joinedAt === 'string' && raw.joinedAt ? raw.joinedAt : new Date().toISOString(),
    favs: Array.isArray(raw.favs) ? raw.favs.map(String) : [],
    card: {
      avatar,
      bgTheme,
      pattern,
      stickers,
    },
  };
}

export function loadMemberStore(): MemberStoreState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && Array.isArray(raw.list)) {
      const list = raw.list.map((m: Partial<Member>, i: number) => normalizeMember(m, i));
      const cur =
        typeof raw.cur === 'string' && list.some((m: Member) => m.pin === raw.cur)
          ? raw.cur
          : null;
      return { list, cur };
    }
  } catch {
    // ignore corrupted storage
  }
  return { list: [], cur: null };
}

export function saveMemberStore(state: MemberStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function formatThaiDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    });
  } catch {
    return '';
  }
}
