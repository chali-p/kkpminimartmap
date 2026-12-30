import { getSupabaseClient } from '../lib/supabaseClient';

export type DressUpSlot = 'head' | 'face' | 'outfit' | 'handheld';

export type EquippedDressUp = Partial<Record<DressUpSlot, string>>;

export interface DressUpItemMeta {
  id: string;
  slot: DressUpSlot;
  name: string;
  cost: number;
  swatch: string;
}

export interface DressUpCategoryMeta {
  id: DressUpSlot;
  label: string;
}

export const DRESS_UP_CATEGORIES: DressUpCategoryMeta[] = [
  { id: 'head', label: 'หมวก / ที่คาดผม' },
  { id: 'face', label: 'แว่นตา / หน้า' },
  { id: 'outfit', label: 'เสื้อผ้า / ผ้ากันเปื้อน' },
  { id: 'handheld', label: 'ของถือเล็ก ๆ' },
];

export const DRESS_UP_CATALOG: DressUpItemMeta[] = [
  // หมวก / ที่คาดผม
  { id: 'pink_bow', slot: 'head', name: 'โบว์ชมพู', cost: 2, swatch: '#F59BB6' },
  { id: 'cat_ears', slot: 'head', name: 'ที่คาดผมหูแมว', cost: 3, swatch: '#E9A7B8' },
  { id: 'bucket_hat', slot: 'head', name: 'หมวกบักเก็ตครีม', cost: 3, swatch: '#EFE3CE' },
  { id: 'mini_crown', slot: 'head', name: 'มงกุฎจิ๋วสีทอง', cost: 5, swatch: '#F4C95D' },

  // แว่นตา / ของประดับหน้า
  { id: 'round_glasses', slot: 'face', name: 'แว่นกลมสีทอง', cost: 2, swatch: '#D6A84E' },
  { id: 'pastel_shades', slot: 'face', name: 'แว่นกันแดดพาสเทล', cost: 3, swatch: '#F39CB7' },
  { id: 'star_blush', slot: 'face', name: 'สติกเกอร์แก้มดาว', cost: 2, swatch: '#F7C948' },

  // เสื้อผ้า / ผ้ากันเปื้อน
  { id: 'mint_apron', slot: 'outfit', name: 'ผ้ากันเปื้อนเขียวมิ้นต์', cost: 3, swatch: '#5FB894' },
  { id: 'coral_apron', slot: 'outfit', name: 'ผ้ากันเปื้อนชมพูพีช', cost: 3, swatch: '#EC9385' },
  { id: 'cream_scarf', slot: 'outfit', name: 'ผ้าพันคอครีม', cost: 2, swatch: '#F6E8D0' },

  // ของถือเล็ก ๆ
  { id: 'tote_bag', slot: 'handheld', name: 'ถุงผ้ามินิมอล', cost: 2, swatch: '#EFE4D2' },
  { id: 'boba_cup', slot: 'handheld', name: 'แก้วน้ำชานม', cost: 2, swatch: '#D8A47F' },
  { id: 'flower_bouquet', slot: 'handheld', name: 'ช่อดอกไม้จิ๋ว', cost: 3, swatch: '#F38BA8' },
];

export const VALID_DRESS_UP_IDS = new Set(DRESS_UP_CATALOG.map((item) => item.id));

export function getDressUpItem(id?: string | null): DressUpItemMeta | null {
  if (!id) return null;
  return DRESS_UP_CATALOG.find((item) => item.id === id) || null;
}

export function sanitizeEquippedDressUp(raw: unknown): EquippedDressUp {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: EquippedDressUp = {};
  const slots: DressUpSlot[] = ['head', 'face', 'outfit', 'handheld'];
  for (const slot of slots) {
    const val = obj[slot];
    if (typeof val === 'string') {
      const meta = getDressUpItem(val);
      if (meta && meta.slot === slot) {
        out[slot] = val;
      }
    }
  }
  return out;
}

export function sanitizeUnlockedDressUp(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const entry of raw) {
    if (typeof entry === 'string' && VALID_DRESS_UP_IDS.has(entry)) {
      unique.add(entry);
    }
  }
  return Array.from(unique);
}

/** Returns current date in Asia/Bangkok timezone as YYYY-MM-DD */
export function getTodayBangkokYmd(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC+7 offset calculation
  }
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().slice(0, 10);
}

/** Randomly rolls 1, 2, or 3 stars (3 tiers only) */
export function rollGachaponStars(): 1 | 2 | 3 {
  const r = Math.random();
  if (r < 0.5) return 1;
  if (r < 0.85) return 2;
  return 3;
}

export interface MemberGachaponProfile {
  stars: number;
  lastGachaDate: string | null;
  unlockedDressUp: string[];
  equippedDressUp: EquippedDressUp;
  updatedAt?: string;
}

const GACHA_ROW_PREFIX = 'gacha_member_';

function gachaRowId(pin: string): string {
  return `${GACHA_ROW_PREFIX}${pin.trim()}`;
}

export async function fetchMemberGachaponFromSupabase(
  pin: string
): Promise<MemberGachaponProfile | null> {
  if (!/^\d{4}$/.test(pin)) return null;
  try {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('shop_settings')
      .select('id,fest')
      .eq('id', gachaRowId(pin))
      .maybeSingle();
    if (error || !data || typeof data.fest !== 'string') return null;
    const parsed = JSON.parse(data.fest) as Partial<MemberGachaponProfile>;
    if (!parsed || typeof parsed !== 'object') return null;
    const stars = Math.max(0, Math.floor(Number(parsed.stars) || 0));
    const lastGachaDate =
      typeof parsed.lastGachaDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastGachaDate)
        ? parsed.lastGachaDate
        : null;
    return {
      stars,
      lastGachaDate,
      unlockedDressUp: sanitizeUnlockedDressUp(parsed.unlockedDressUp),
      equippedDressUp: sanitizeEquippedDressUp(parsed.equippedDressUp),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export async function saveMemberGachaponToSupabase(
  pin: string,
  profile: MemberGachaponProfile
): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  try {
    const sb = getSupabaseClient();
    const payload: MemberGachaponProfile = {
      stars: Math.max(0, Math.floor(Number(profile.stars) || 0)),
      lastGachaDate:
        profile.lastGachaDate && /^\d{4}-\d{2}-\d{2}$/.test(profile.lastGachaDate)
          ? profile.lastGachaDate
          : null,
      unlockedDressUp: sanitizeUnlockedDressUp(profile.unlockedDressUp),
      equippedDressUp: sanitizeEquippedDressUp(profile.equippedDressUp),
      updatedAt: new Date().toISOString(),
    };
    const { error } = await sb.from('shop_settings').upsert(
      {
        id: gachaRowId(pin),
        fest: JSON.stringify(payload),
        sound: false,
        stock_counting_enabled: false,
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}
