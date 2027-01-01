import { getSupabaseClient } from '../lib/supabaseClient';

export type HouseRoomId = 'bedroom' | 'living' | 'bathroom' | 'floor2';

export type HouseFurnitureId =
  | 'sofa'
  | 'tv'
  | 'rug'
  | 'lamp'
  | 'fridge'
  | 'bathtub'
  | 'sink';

export interface HouseRoomMeta {
  id: HouseRoomId;
  title: string;
  shortTitle: string;
  requiredInvites: number;
  starCost: number;
  description: string;
  furnitureHint: string;
}

export interface HouseFurnitureMeta {
  id: HouseFurnitureId;
  name: string;
  room: HouseRoomId;
  roomLabel: string;
  cost: number;
  swatch: string;
  actionHint?: string;
}

export const ALL_HOUSE_ROOMS: HouseRoomId[] = ['bedroom', 'living', 'bathroom', 'floor2'];

export const HOUSE_ROOMS: HouseRoomMeta[] = [
  {
    id: 'bedroom',
    title: 'ห้องนอน',
    shortTitle: 'ห้องนอน',
    requiredInvites: 0,
    starCost: 0,
    description: 'ห้องเริ่มต้นฟรีเมื่อสมัครสมาชิก มีเตียงนอน เก้าอี้ โต๊ะ และประตูไปร้านค้า',
    furnitureHint: 'วางโคมไฟตั้งพื้นจากกาชาปองได้',
  },
  {
    id: 'living',
    title: 'ห้องนั่งเล่น',
    shortTitle: 'ห้องนั่งเล่น',
    requiredInvites: 1,
    starCost: 3,
    description: 'ขยายปีกห้องนั่งเล่นด้านข้าง สำหรับตกแต่งโซฟา ทีวี พรม และตู้เย็น',
    furnitureHint: 'ปลดล็อกเมื่อชวนเพื่อน 1 คน หรือใช้ 3 ดาว',
  },
  {
    id: 'bathroom',
    title: 'ห้องน้ำ',
    shortTitle: 'ห้องน้ำ',
    requiredInvites: 2,
    starCost: 5,
    description: 'ต่อเติมห้องน้ำกระเบื้องเขียวมิ้นต์ สำหรับวางอ่างอาบน้ำและอ่างล้างหน้า',
    furnitureHint: 'ปลดล็อกเมื่อชวนเพื่อน 2 คน หรือใช้ 5 ดาว',
  },
  {
    id: 'floor2',
    title: 'ชั้น 2 + บันได',
    shortTitle: 'ชั้น 2',
    requiredInvites: 3,
    starCost: 8,
    description: 'ต่อเติมชั้นลอยพร้อมบันไดไม้เดินขึ้น-ลงได้จริง และมุมพักผ่อนชมวิวชั้นบน',
    furnitureHint: 'ปลดล็อกเมื่อชวนเพื่อน 3 คน หรือใช้ 8 ดาว',
  },
];

export const HOUSE_FURNITURE_CATALOG: HouseFurnitureMeta[] = [
  {
    id: 'sofa',
    name: 'โซฟาพาสเทล',
    room: 'living',
    roomLabel: 'ห้องนั่งเล่น',
    cost: 3,
    swatch: '#4FB088',
    actionHint: 'ปลดล็อกท่า: นั่งโซฟา',
  },
  {
    id: 'tv',
    name: 'ทีวีมินิมอล',
    room: 'living',
    roomLabel: 'ห้องนั่งเล่น',
    cost: 3,
    swatch: '#4D79A8',
    actionHint: 'ปลดล็อกท่า: เปิดทีวีดู',
  },
  {
    id: 'rug',
    name: 'พรมพาสเทลนุ่ม',
    room: 'living',
    roomLabel: 'ห้องนั่งเล่น',
    cost: 2,
    swatch: '#EB9AB4',
  },
  {
    id: 'lamp',
    name: 'โคมไฟตั้งพื้น',
    room: 'bedroom',
    roomLabel: 'ห้องนอน',
    cost: 2,
    swatch: '#F4C65D',
    actionHint: 'ส่องแสงอบอุ่นตอนปิดไฟห้อง',
  },
  {
    id: 'fridge',
    name: 'ตู้เย็นมินิบาร์',
    room: 'living',
    roomLabel: 'ห้องนั่งเล่น',
    cost: 3,
    swatch: '#72C2AE',
  },
  {
    id: 'bathtub',
    name: 'อ่างอาบน้ำสปา',
    room: 'bathroom',
    roomLabel: 'ห้องน้ำ',
    cost: 4,
    swatch: '#5EBBD6',
    actionHint: 'ปลดล็อกท่า: แช่น้ำฟองสบู่',
  },
  {
    id: 'sink',
    name: 'อ่างล้างหน้า & กระจก',
    room: 'bathroom',
    roomLabel: 'ห้องน้ำ',
    cost: 2,
    swatch: '#94D1BE',
  },
];

export const VALID_ROOM_IDS = new Set<HouseRoomId>(ALL_HOUSE_ROOMS);
export const VALID_FURNITURE_IDS = new Set<HouseFurnitureId>(
  HOUSE_FURNITURE_CATALOG.map((item) => item.id)
);

export function getHouseRoomMeta(id: HouseRoomId): HouseRoomMeta {
  return HOUSE_ROOMS.find((r) => r.id === id) || HOUSE_ROOMS[0];
}

export function getHouseFurnitureMeta(id: string): HouseFurnitureMeta | null {
  return HOUSE_FURNITURE_CATALOG.find((item) => item.id === id) || null;
}

export function sanitizeUnlockedRooms(raw: unknown): HouseRoomId[] {
  const set = new Set<HouseRoomId>(['bedroom']);
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string' && VALID_ROOM_IDS.has(entry as HouseRoomId)) {
        set.add(entry as HouseRoomId);
      }
    }
  }
  return ALL_HOUSE_ROOMS.filter((id) => set.has(id));
}

export function sanitizeFurnitureList(raw: unknown): HouseFurnitureId[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<HouseFurnitureId>();
  for (const entry of raw) {
    if (typeof entry === 'string' && VALID_FURNITURE_IDS.has(entry as HouseFurnitureId)) {
      set.add(entry as HouseFurnitureId);
    }
  }
  return HOUSE_FURNITURE_CATALOG.map((f) => f.id).filter((id) => set.has(id));
}

export function computeUnlockedRooms(
  invitedCount: number,
  existing?: HouseRoomId[]
): HouseRoomId[] {
  const set = new Set<HouseRoomId>(['bedroom']);
  if (Array.isArray(existing)) {
    for (const room of existing) {
      if (VALID_ROOM_IDS.has(room)) set.add(room);
    }
  }
  if (invitedCount >= 1) set.add('living');
  if (invitedCount >= 2) set.add('bathroom');
  if (invitedCount >= 3) set.add('floor2');
  return ALL_HOUSE_ROOMS.filter((id) => set.has(id));
}

export function getReferralProgressInfo(invitedCount: number, unlockedRooms: HouseRoomId[]) {
  const count = Math.max(0, Math.floor(invitedCount));
  if (!unlockedRooms.includes('living')) {
    return {
      current: Math.min(count, 1),
      target: 1,
      nextRoom: 'living' as HouseRoomId,
      nextTitle: 'ห้องนั่งเล่น',
      label: `ชวนเพื่อนแล้ว ${Math.min(count, 1)}/1 คน เพื่อปลดล็อกห้องนั่งเล่น`,
      completed: false,
      percent: Math.min(100, Math.round((Math.min(count, 1) / 1) * 100)),
    };
  }
  if (!unlockedRooms.includes('bathroom')) {
    return {
      current: Math.min(count, 2),
      target: 2,
      nextRoom: 'bathroom' as HouseRoomId,
      nextTitle: 'ห้องน้ำ',
      label: `ชวนเพื่อนแล้ว ${Math.min(count, 2)}/2 คน เพื่อปลดล็อกห้องน้ำ`,
      completed: false,
      percent: Math.min(100, Math.round((Math.min(count, 2) / 2) * 100)),
    };
  }
  if (!unlockedRooms.includes('floor2')) {
    return {
      current: Math.min(count, 3),
      target: 3,
      nextRoom: 'floor2' as HouseRoomId,
      nextTitle: 'ชั้น 2 + บันได',
      label: `ชวนเพื่อนแล้ว ${Math.min(count, 3)}/3 คน เพื่อปลดล็อกชั้น 2`,
      completed: false,
      percent: Math.min(100, Math.round((Math.min(count, 3) / 3) * 100)),
    };
  }
  return {
    current: count,
    target: 3,
    nextRoom: null,
    nextTitle: null,
    label: `ชวนเพื่อนแล้ว ${count} คน · ปลดล็อกห้องครบทั้ง 4 โซนแล้ว`,
    completed: true,
    percent: 100,
  };
}

/** Rolls a random unowned house furniture item from the gachapon capsule pool */
export function rollUnownedHouseFurniture(
  ownedFurniture: HouseFurnitureId[]
): HouseFurnitureMeta | null {
  const remaining = HOUSE_FURNITURE_CATALOG.filter((item) => !ownedFurniture.includes(item.id));
  if (remaining.length === 0) return null;
  const idx = Math.floor(Math.random() * remaining.length);
  return remaining[idx];
}

export function sanitizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

/** Deterministic-friendly unique referral code like KIK482 based on PIN & memberNo */
export function generateReferralCode(
  pin: string,
  memberNo?: string,
  existingCodes?: Set<string>
): string {
  const pinDigits = pin.replace(/\D/g, '');
  const noDigits = (memberNo || '').replace(/\D/g, '');
  const seed = Number(pinDigits || '101') * 17 + Number(noDigits || '1') * 31;
  const suffix3 = String((seed % 899) + 100);
  let candidate = `KIK${suffix3}`;
  if (!existingCodes || !existingCodes.has(candidate)) {
    return candidate;
  }
  for (let i = 1; i <= 99; i++) {
    candidate = `KIK${String(((seed + i * 37) % 8999) + 1000)}`;
    if (!existingCodes.has(candidate)) return candidate;
  }
  return `KIK${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function buildReferralShareUrl(referralCode: string): string {
  const clean = sanitizeReferralCode(referralCode);
  if (typeof window === 'undefined') return `/?ref=${encodeURIComponent(clean)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (clean) {
    url.searchParams.set('ref', clean);
  }
  return url.toString();
}

const PENDING_REF_STORAGE_KEY = 'kookkik-pending-ref';

export function readAndRememberReferralFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const rawParam = new URLSearchParams(window.location.search).get('ref');
    const cleanParam = sanitizeReferralCode(rawParam);
    if (cleanParam) {
      sessionStorage.setItem(PENDING_REF_STORAGE_KEY, cleanParam);
      return cleanParam;
    }
    return sanitizeReferralCode(sessionStorage.getItem(PENDING_REF_STORAGE_KEY));
  } catch {
    return '';
  }
}

export function clearRememberedReferral(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface MemberHouseRemoteProfile {
  pin: string;
  name: string;
  memberNo: string;
  referral_code: string;
  invited_by: string | null;
  invited_count: number;
  unlocked_rooms: HouseRoomId[];
  owned_furniture: HouseFurnitureId[];
  hidden_furniture: HouseFurnitureId[];
  updatedAt: string;
}

const HOUSE_ROW_PREFIX = 'member_house_';
const REF_INDEX_PREFIX = 'member_ref_';

function houseRowId(pin: string): string {
  return `${HOUSE_ROW_PREFIX}${pin.trim()}`;
}

function refIndexRowId(code: string): string {
  return `${REF_INDEX_PREFIX}${sanitizeReferralCode(code)}`;
}

function parseRemoteProfile(raw: unknown): MemberHouseRemoteProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const pin = typeof obj.pin === 'string' ? obj.pin.trim() : '';
  if (!/^\d{4}$/.test(pin)) return null;
  const invitedCount = Math.max(0, Math.floor(Number(obj.invited_count) || 0));

  // Migrate legacy unlocked_houses if present
  const legacyRooms: HouseRoomId[] = ['bedroom'];
  if (Array.isArray(obj.unlocked_houses)) {
    const nums = obj.unlocked_houses.map(Number);
    if (nums.includes(2)) legacyRooms.push('living');
    if (nums.includes(3)) legacyRooms.push('living', 'bathroom', 'floor2');
  }
  const rawRooms = Array.isArray(obj.unlocked_rooms)
    ? sanitizeUnlockedRooms(obj.unlocked_rooms)
    : legacyRooms;

  const unlockedRooms = computeUnlockedRooms(invitedCount, rawRooms);
  const ownedFurniture = sanitizeFurnitureList(obj.owned_furniture);
  const hiddenFurniture = sanitizeFurnitureList(obj.hidden_furniture).filter((id) =>
    ownedFurniture.includes(id)
  );
  const referralCode = sanitizeReferralCode(
    typeof obj.referral_code === 'string' ? obj.referral_code : ''
  );

  return {
    pin,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'สมาชิก',
    memberNo: typeof obj.memberNo === 'string' ? obj.memberNo : 'KK-0001',
    referral_code: referralCode || generateReferralCode(pin),
    invited_by:
      typeof obj.invited_by === 'string' && sanitizeReferralCode(obj.invited_by)
        ? sanitizeReferralCode(obj.invited_by)
        : null,
    invited_count: invitedCount,
    unlocked_rooms: unlockedRooms,
    owned_furniture: ownedFurniture,
    hidden_furniture: hiddenFurniture,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };
}

/**
 * Fetches a member's single-house rooms, gachapon furniture, and referral state from Supabase.
 */
export async function fetchMemberHouseFromSupabase(
  pin: string
): Promise<MemberHouseRemoteProfile | null> {
  if (!/^\d{4}$/.test(pin)) return null;
  try {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('shop_settings')
      .select('id,fest')
      .eq('id', houseRowId(pin))
      .maybeSingle();

    if (!error && data && typeof data.fest === 'string') {
      const parsed = parseRemoteProfile(JSON.parse(data.fest));
      if (parsed) return parsed;
    }

    const { data: memberRow, error: memberErr } = await sb
      .from('shop_members')
      .select(
        'pin,name,member_no,referral_code,invited_by,invited_count,unlocked_rooms,owned_furniture,hidden_furniture,updated_at'
      )
      .eq('pin', pin)
      .maybeSingle();

    if (!memberErr && memberRow) {
      return parseRemoteProfile({
        pin: memberRow.pin,
        name: memberRow.name,
        memberNo: memberRow.member_no,
        referral_code: memberRow.referral_code,
        invited_by: memberRow.invited_by,
        invited_count: memberRow.invited_count,
        unlocked_rooms: memberRow.unlocked_rooms,
        owned_furniture: memberRow.owned_furniture,
        hidden_furniture: memberRow.hidden_furniture,
        updatedAt: memberRow.updated_at,
      });
    }
  } catch {
    // offline or table not provisioned
  }
  return null;
}

/**
 * Saves member's unlocked_rooms, owned_furniture, hidden_furniture, and referral data to Supabase.
 */
export async function saveMemberHouseToSupabase(
  profile: Omit<MemberHouseRemoteProfile, 'updatedAt'>
): Promise<boolean> {
  if (!/^\d{4}$/.test(profile.pin)) return false;
  const cleanCode = sanitizeReferralCode(profile.referral_code) || generateReferralCode(profile.pin);
  const unlockedRooms = computeUnlockedRooms(profile.invited_count, profile.unlocked_rooms);
  const ownedFurniture = sanitizeFurnitureList(profile.owned_furniture);
  const hiddenFurniture = sanitizeFurnitureList(profile.hidden_furniture).filter((id) =>
    ownedFurniture.includes(id)
  );

  const fullProfile: MemberHouseRemoteProfile = {
    pin: profile.pin,
    name: profile.name,
    memberNo: profile.memberNo,
    referral_code: cleanCode,
    invited_by: profile.invited_by ? sanitizeReferralCode(profile.invited_by) : null,
    invited_count: Math.max(0, Math.floor(profile.invited_count)),
    unlocked_rooms: unlockedRooms,
    owned_furniture: ownedFurniture,
    hidden_furniture: hiddenFurniture,
    updatedAt: new Date().toISOString(),
  };

  try {
    const sb = getSupabaseClient();
    const { error } = await sb.from('shop_settings').upsert(
      [
        {
          id: houseRowId(fullProfile.pin),
          fest: JSON.stringify(fullProfile),
          sound: false,
          stock_counting_enabled: false,
        },
        {
          id: refIndexRowId(fullProfile.referral_code),
          fest: JSON.stringify({
            pin: fullProfile.pin,
            referral_code: fullProfile.referral_code,
            name: fullProfile.name,
          }),
          sound: false,
          stock_counting_enabled: false,
        },
      ],
      { onConflict: 'id' }
    );

    // Opportunistically mirror into dedicated shop_members table if provisioned
    void sb
      .from('shop_members')
      .upsert(
        {
          pin: fullProfile.pin,
          name: fullProfile.name,
          member_no: fullProfile.memberNo,
          referral_code: fullProfile.referral_code,
          invited_by: fullProfile.invited_by,
          invited_count: fullProfile.invited_count,
          unlocked_rooms: fullProfile.unlocked_rooms,
          owned_furniture: fullProfile.owned_furniture,
          hidden_furniture: fullProfile.hidden_furniture,
        },
        { onConflict: 'pin' }
      )
      .then(() => {});

    return !error;
  } catch {
    return false;
  }
}

/**
 * Credits inviter +1 on Supabase and auto-unlocks Living Room (1), Bathroom (2), and Floor 2 (3).
 */
export async function creditReferralInviterInSupabase(
  referralCode: string,
  newMemberPin: string
): Promise<{
  credited: boolean;
  inviterPin?: string;
  inviterName?: string;
  newCount?: number;
  unlockedRooms?: HouseRoomId[];
}> {
  const cleanCode = sanitizeReferralCode(referralCode);
  if (!cleanCode) return { credited: false };

  try {
    const sb = getSupabaseClient();
    const { data: idxRow } = await sb
      .from('shop_settings')
      .select('id,fest')
      .eq('id', refIndexRowId(cleanCode))
      .maybeSingle();

    let inviterPin: string | null = null;
    if (idxRow && typeof idxRow.fest === 'string') {
      const idxParsed = JSON.parse(idxRow.fest) as { pin?: string };
      if (idxParsed.pin && /^\d{4}$/.test(idxParsed.pin)) {
        inviterPin = idxParsed.pin;
      }
    }

    if (!inviterPin) {
      const { data: memberRow } = await sb
        .from('shop_members')
        .select('pin')
        .eq('referral_code', cleanCode)
        .maybeSingle();
      if (memberRow && typeof memberRow.pin === 'string' && /^\d{4}$/.test(memberRow.pin)) {
        inviterPin = memberRow.pin;
      }
    }

    if (!inviterPin || inviterPin === newMemberPin) {
      return { credited: false };
    }

    const inviterProfile = await fetchMemberHouseFromSupabase(inviterPin);
    if (!inviterProfile) {
      return { credited: false };
    }

    const nextCount = inviterProfile.invited_count + 1;
    const nextRooms = computeUnlockedRooms(nextCount, inviterProfile.unlocked_rooms);
    const saved = await saveMemberHouseToSupabase({
      ...inviterProfile,
      invited_count: nextCount,
      unlocked_rooms: nextRooms,
    });

    return {
      credited: saved,
      inviterPin,
      inviterName: inviterProfile.name,
      newCount: nextCount,
      unlockedRooms: nextRooms,
    };
  } catch {
    return { credited: false };
  }
}
