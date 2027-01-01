import {
  ACCESSORIES,
  AccessoryId,
  ChibiAppearance,
  HAIR_STYLES,
  HairStyleId,
  createDefaultChibiAppearance,
} from '../shop3d/chibiModel';
import { sanitizeEquippedDressUp, sanitizeUnlockedDressUp } from './gachaponStore';
import {
  HouseFurnitureId,
  HouseRoomId,
  computeUnlockedRooms,
  generateReferralCode,
  sanitizeFurnitureList,
  sanitizeReferralCode,
  sanitizeUnlockedRooms,
} from './houseStore';

export type CardBgId =
  | 'cream'
  | 'mint'
  | 'terracotta'
  | 'matcha'
  | 'sky'
  | 'berry'
  | 'lavender'
  | 'butter';

export type CardPatternId = 'none';

export interface MemberCardStyle {
  avatar: ChibiAppearance;
  bgTheme: CardBgId;
  pattern: CardPatternId;
  stickers: [];
}

export interface Member {
  name: string;
  pin: string;
  memberNo: string;
  joinedAt: string;
  favs: string[];
  stars: number;
  lastGachaDate: string | null;
  unlockedDressUp: string[];
  referralCode: string;
  invitedBy: string | null;
  invitedCount: number;
  unlockedRooms: HouseRoomId[];
  ownedFurniture: HouseFurnitureId[];
  hiddenFurniture: HouseFurnitureId[];
  card: MemberCardStyle;
}

export interface MemberStoreState {
  list: Member[];
  cur: string | null;
}

export interface CardBgMeta {
  id: CardBgId;
  name: string;
  bg: string;
  border: string;
  textColor: string;
  subTextColor: string;
  isLight: boolean;
}

export const CARD_BGS: CardBgMeta[] = [
  {
    id: 'cream',
    name: 'ครีม',
    bg: '#F8F4EE',
    border: '#E0D4C4',
    textColor: '#3E322B',
    subTextColor: '#8B796C',
    isLight: true,
  },
  {
    id: 'mint',
    name: 'เขียวมิ้นต์',
    bg: '#529C7E',
    border: '#44896D',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'terracotta',
    name: 'ส้มอิฐ',
    bg: '#C56A4B',
    border: '#B15A3C',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'matcha',
    name: 'มัทฉะ',
    bg: '#6E8E64',
    border: '#5E7C55',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'sky',
    name: 'ฟ้าหม่น',
    bg: '#628DB5',
    border: '#527BA1',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'berry',
    name: 'ชมพูตุ่น',
    bg: '#B67785',
    border: '#A26573',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'lavender',
    name: 'ม่วงหม่น',
    bg: '#857AA3',
    border: '#746990',
    textColor: '#FFFFFF',
    subTextColor: 'rgba(255,255,255,0.78)',
    isLight: false,
  },
  {
    id: 'butter',
    name: 'โกโก้',
    bg: '#473B34',
    border: '#382E28',
    textColor: '#FAF6F0',
    subTextColor: 'rgba(250,246,240,0.72)',
    isLight: false,
  },
];

const STORAGE_KEY = 'kookkik-mem';

export function createDefaultCardStyle(): MemberCardStyle {
  return {
    avatar: createDefaultChibiAppearance(),
    bgTheme: 'cream',
    pattern: 'none',
    stickers: [],
  };
}

export function generateMemberNo(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `KK-${num}`;
}

export function getCardBgMeta(id?: string): CardBgMeta {
  return CARD_BGS.find((b) => b.id === id) || CARD_BGS[0];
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
  const dressUp = sanitizeEquippedDressUp(raw?.dressUp);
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
    ...(Object.keys(dressUp).length > 0 ? { dressUp } : {}),
  };
}

function normalizeMember(raw: Partial<Member>, index: number): Member {
  const fallback = createDefaultCardStyle();
  const rawCard = raw.card as Partial<MemberCardStyle> | undefined;
  const avatar = normalizeAppearance(rawCard?.avatar);
  const bgTheme = CARD_BGS.some((b) => b.id === rawCard?.bgTheme)
    ? (rawCard!.bgTheme as CardBgId)
    : fallback.bgTheme;
  const lastGachaDate =
    typeof raw.lastGachaDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastGachaDate)
      ? raw.lastGachaDate
      : null;

  const memberPin = typeof raw.pin === 'string' ? raw.pin : '0000';
  const memberNo =
    typeof raw.memberNo === 'string' && raw.memberNo.trim()
      ? raw.memberNo
      : generateMemberNo(index);
  const invitedCount = Math.max(0, Math.floor(Number(raw.invitedCount) || 0));
  const rawRooms = Array.isArray(raw.unlockedRooms)
    ? sanitizeUnlockedRooms(raw.unlockedRooms)
    : (['bedroom'] as HouseRoomId[]);
  const unlockedRooms = computeUnlockedRooms(invitedCount, rawRooms);
  const ownedFurniture = sanitizeFurnitureList(raw.ownedFurniture);
  const hiddenFurniture = sanitizeFurnitureList(raw.hiddenFurniture).filter((id) =>
    ownedFurniture.includes(id)
  );
  const referralCode =
    sanitizeReferralCode(typeof raw.referralCode === 'string' ? raw.referralCode : '') ||
    generateReferralCode(memberPin, memberNo);
  const invitedBy =
    typeof raw.invitedBy === 'string' && sanitizeReferralCode(raw.invitedBy)
      ? sanitizeReferralCode(raw.invitedBy)
      : null;

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'สมาชิก',
    pin: memberPin,
    memberNo,
    joinedAt:
      typeof raw.joinedAt === 'string' && raw.joinedAt ? raw.joinedAt : new Date().toISOString(),
    favs: Array.isArray(raw.favs) ? raw.favs.map(String) : [],
    stars: Math.max(0, Math.floor(Number(raw.stars) || 0)),
    lastGachaDate,
    unlockedDressUp: sanitizeUnlockedDressUp(raw.unlockedDressUp),
    referralCode,
    invitedBy,
    invitedCount,
    unlockedRooms,
    ownedFurniture,
    hiddenFurniture,
    card: {
      avatar,
      bgTheme,
      pattern: 'none',
      stickers: [],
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
