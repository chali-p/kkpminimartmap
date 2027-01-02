import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  normalizeProduct,
  type ShopSettingsState,
} from '../shop3d/catalogStore';
import { STOCK_RACKS } from '../shop3d/stockData';
import { getSupabaseClient } from './supabaseClient';

export type SyncToastKind = 'loading' | 'success' | 'error';

export interface SyncToastPayload {
  kind: SyncToastKind;
  message: string;
  detail?: string;
}

export interface DbLayoutItemRow {
  id: string;
  item_type: string;
  code: string;
  name: string;
  room_zone: 'room1' | 'room2' | 'exterior';
  shelf_tiers: number;
  door_count: number;
  qr_path: string;
  x: number;
  z: number;
  rot: number;
  sx: number;
  sz: number;
  color: string;
}

export interface DbProductRow {
  id: string;
  name: string;
  size: string;
  price: number;
  zone: string;
  category: string;
  shelf_level: number | null;
  fridge_tier: number | null;
  barcode: string;
  image_url: string;
  hidden: boolean;
  stock: number;
}

export interface DbCategoryRow {
  zone_code: string;
  categories: string[];
}

export interface DbSettingsRow {
  id: string;
  fest: string;
  sound: boolean;
  stock_counting_enabled: boolean;
}

// Exact values permitted by Supabase check constraint: shop_layout_items_item_type_check
const DB_ALLOWED_ITEM_TYPES = new Set<string>([
  'shelf',
  'fridge',
  'plant',
  'counter',
  'candy',
  'liquor',
  'chest',
  'baskets',
  'futureboard',
  'creamrack',
]);

// Client-side 3D furniture types supported by the engine (includes 'medicine', stored as 'shelf' in DB)
const CLIENT_ITEM_TYPES = new Set<ShopItem['type']>([
  'shelf',
  'fridge',
  'plant',
  'counter',
  'candy',
  'liquor',
  'chest',
  'baskets',
  'futureboard',
  'creamrack',
  'medicine',
]);

// Frontend-only actors/props (e.g. NPC staff) must never be persisted to shop_layout_items
const NON_PERSISTABLE_ITEM_TYPES = new Set<string>([
  'staff',
  'npc',
  'character',
  'door',
  'gachapon',
]);

export function isPersistableLayoutItem(item: ShopItem | null | undefined): item is ShopItem {
  if (!item) return false;
  const rawType = String((item as { type?: unknown }).type ?? '').trim().toLowerCase();
  if (!rawType || NON_PERSISTABLE_ITEM_TYPES.has(rawType)) return false;
  const rawId = String(item.id ?? '').trim().toLowerCase();
  if (rawId.startsWith('npc-') || rawId.startsWith('staff-')) return false;
  return true;
}

function inferRoomZone(item: ShopItem): 'room1' | 'room2' | 'exterior' {
  if (item.z > 5.05) return 'exterior';
  if (item.x > 5.8) return 'room2';
  return 'room1';
}

function inferShelfTiers(item: ShopItem): number {
  const code = (item.code || '').trim().toUpperCase();
  if (code === 'K1') return 5;
  if (
    item.type === 'shelf' ||
    item.type === 'creamrack' ||
    item.type === 'fridge' ||
    item.type === 'medicine'
  ) {
    return 4;
  }
  return 0;
}

function inferDoorCount(item: ShopItem): number {
  const code = (item.code || '').trim().toUpperCase();
  if (code === 'K1' || item.type === 'fridge') return 3;
  return 0;
}

function sanitizeFiniteNumber(value: unknown, fallback: number, min = -100, max = 100): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function mapShopItemToDbRow(item: ShopItem): DbLayoutItemRow {
  const code = String(item.code ?? '').trim().toUpperCase();
  const rawType = String(item.type ?? '').trim();
  const dbItemType = DB_ALLOWED_ITEM_TYPES.has(rawType) ? rawType : 'shelf';
  return {
    id: String(item.id || `item-${Math.random().toString(36).slice(2, 10)}`),
    item_type: dbItemType,
    code,
    name: String(item.name ?? '').trim(),
    room_zone: inferRoomZone(item),
    shelf_tiers: inferShelfTiers(item),
    door_count: inferDoorCount(item),
    qr_path: code ? `/?shelf=${encodeURIComponent(code)}` : '',
    x: sanitizeFiniteNumber(item.x, 0, -50, 50),
    z: sanitizeFiniteNumber(item.z, 0, -50, 50),
    rot: sanitizeFiniteNumber(item.rot, 0, -Math.PI * 4, Math.PI * 4),
    sx: sanitizeFiniteNumber(item.sx, 1, 0.2, 8),
    sz: sanitizeFiniteNumber(item.sz, 1, 0.2, 8),
    color: String(item.color || '#D8B899').slice(0, 24),
  };
}

export function mapDbRowToShopItem(row: DbLayoutItemRow): ShopItem {
  const code = String(row.code ?? '').trim().toUpperCase();
  const name = String(row.name ?? '').trim();
  const rawType = String(row.item_type ?? '').trim();
  const isMedicineCabinet =
    rawType === 'medicine' ||
    /^MED\d*$/i.test(code) ||
    (rawType === 'shelf' && name.includes('ตู้ขายยา'));

  const safeType: ShopItem['type'] = isMedicineCabinet
    ? 'medicine'
    : CLIENT_ITEM_TYPES.has(rawType as ShopItem['type'])
      ? (rawType as ShopItem['type'])
      : 'shelf';

  return {
    id: String(row.id),
    type: safeType,
    code,
    name,
    x: sanitizeFiniteNumber(row.x, 0, -50, 50),
    z: sanitizeFiniteNumber(row.z, 0, -50, 50),
    rot: sanitizeFiniteNumber(row.rot, 0, -Math.PI * 4, Math.PI * 4),
    sx: sanitizeFiniteNumber(row.sx, 1, 0.2, 8),
    sz: sanitizeFiniteNumber(row.sz, 1, 0.2, 8),
    color: String(row.color || '#D8B899'),
  };
}

export function mapShopProductToDbRow(product: ShopProduct): DbProductRow {
  const norm = normalizeProduct(product);
  const zone = norm.zone.toUpperCase();
  return {
    id: String(norm.id),
    name: norm.name || 'สินค้าไม่มีชื่อ',
    size: norm.size,
    price: Math.max(0, Number(norm.price) || 0),
    zone,
    category: norm.category || 'สินค้าทั่วไป',
    shelf_level: norm.shelf_level,
    fridge_tier: zone === 'K1' ? norm.fridge_tier ?? 1 : null,
    barcode: norm.barcode,
    image_url: norm.image_url,
    hidden: Boolean(norm.hidden),
    stock: Math.max(0, Math.round(Number(norm.stock) || 0)),
  };
}

export function mapDbRowToShopProduct(row: DbProductRow): ShopProduct {
  return normalizeProduct({
    id: String(row.id),
    name: String(row.name ?? ''),
    size: String(row.size ?? ''),
    price: Number(row.price) || 0,
    zone: String(row.zone ?? ''),
    category: String(row.category ?? ''),
    shelf_level: row.shelf_level === null || row.shelf_level === undefined ? null : Number(row.shelf_level),
    fridge_tier: row.fridge_tier === null || row.fridge_tier === undefined ? null : Number(row.fridge_tier),
    barcode: String(row.barcode ?? ''),
    image_url: String(row.image_url ?? ''),
    hidden: Boolean(row.hidden),
    stock: Number(row.stock) || 0,
  });
}

export function formatSupabaseError(err: unknown): string {
  if (!err) return 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ';
  const obj = err as { code?: string; message?: string; details?: string; hint?: string };
  const code = String(obj.code || '');
  const msg = String(obj.message || '');

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    /relation .* does not exist|Could not find the table/i.test(msg)
  ) {
    return 'ยังไม่ได้สร้างตารางใน Supabase (กรุณานำคำสั่ง SQL ไปกด Run ใน SQL Editor ก่อนค่ะ)';
  }
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return 'Supabase ปฏิเสธสิทธิ์เข้าถึงตาราง (42501) กรุณารันคำสั่ง GRANT SELECT, INSERT, UPDATE, DELETE ให้ role anon, authenticated ใน SQL Editor';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
    return 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ Supabase ได้';
  }
  return msg || 'ไม่สามารถเชื่อมต่อ Supabase ได้';
}

const PAGE_SIZE = 200;

const LAYOUT_COLUMNS =
  'id,item_type,code,name,room_zone,shelf_tiers,door_count,qr_path,x,z,rot,sx,sz,color';
const PRODUCT_COLUMNS =
  'id,name,size,price,zone,category,shelf_level,fridge_tier,barcode,image_url,hidden,stock';
const CATEGORY_COLUMNS = 'zone_code,categories';
const SETTINGS_COLUMNS = 'id,fest,sound,stock_counting_enabled';

const CACHE_META_KEY = 'kkp_sb_cache_meta_v1';
const BASELINE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL for low-churn baseline tables

interface CacheMetaState {
  racksSeeded?: boolean;
  categoriesSyncedAt?: number;
  settingsSyncedAt?: number;
}

function readCacheMeta(): CacheMetaState {
  try {
    const raw = localStorage.getItem(CACHE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CacheMetaState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCacheMeta(patch: Partial<CacheMetaState>): void {
  try {
    const next = { ...readCacheMeta(), ...patch };
    localStorage.setItem(CACHE_META_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchAllTableRows<T>(table: 'shop_layout_items' | 'shop_products'): Promise<T[]> {
  const sb = getSupabaseClient();
  const columns: string = table === 'shop_layout_items' ? LAYOUT_COLUMNS : PRODUCT_COLUMNS;
  const rows: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await sb
      .from(table)
      .select(columns)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const batch = (data || []) as unknown as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

async function fetchAllTableIds(table: 'shop_layout_items' | 'shop_products'): Promise<Set<string>> {
  const sb = getSupabaseClient();
  const ids = new Set<string>();
  let from = 0;
  while (true) {
    const { data, error } = await sb
      .from(table)
      .select('id')
      .order('id', { ascending: true })
      .range(from, from + 1000 - 1);
    if (error) throw error;
    const batch = (data || []) as Array<{ id: string | null }>;
    for (const row of batch) {
      const cleanId = String(row.id || '').trim();
      if (cleanId) ids.add(cleanId);
    }
    if (batch.length < 1000) break;
    from += 1000;
  }
  return ids;
}

export interface SupabaseInitialSnapshot {
  items: ShopItem[];
  products: ShopProduct[];
  categoriesMap: Record<string, string[]>;
  settings: ShopSettingsState | null;
  seededFresh: boolean;
}

export async function fetchAndBootstrapSupabase(
  fallback: {
    items: ShopItem[];
    products: ShopProduct[];
    categoriesMap: Record<string, string[]>;
    settings: ShopSettingsState;
  },
  options: { forceRefresh?: boolean } = {}
): Promise<SupabaseInitialSnapshot> {
  const sb = getSupabaseClient();
  const meta = readCacheMeta();
  const now = Date.now();
  const useCachedCategories =
    !options.forceRefresh &&
    Object.keys(fallback.categoriesMap).length > 0 &&
    typeof meta.categoriesSyncedAt === 'number' &&
    now - meta.categoriesSyncedAt < BASELINE_CACHE_TTL_MS;
  const useCachedSettings =
    !options.forceRefresh &&
    typeof meta.settingsSyncedAt === 'number' &&
    now - meta.settingsSyncedAt < BASELINE_CACHE_TTL_MS;

  const [dbLayoutRows, dbProductRows, catRes, setRes] = await Promise.all([
    fetchAllTableRows<DbLayoutItemRow>('shop_layout_items'),
    fetchAllTableRows<DbProductRow>('shop_products'),
    useCachedCategories
      ? Promise.resolve({ data: null, error: null })
      : sb.from('shelf_categories').select(CATEGORY_COLUMNS),
    useCachedSettings
      ? Promise.resolve({ data: null, error: null })
      : sb
          .from('shop_settings')
          .select(SETTINGS_COLUMNS)
          .in('id', ['default', 'brand_visibility', 'payment_qr_mode']),
  ]);

  if (catRes.error) throw catRes.error;
  if (setRes.error) throw setRes.error;

  const dbCatRows = (catRes.data || []) as DbCategoryRow[];
  const dbSettingsRows = (setRes.data || []) as DbSettingsRow[];
  const dbSettingsRow = dbSettingsRows.find((r) => r.id === 'default') || null;
  const dbBrandRow = dbSettingsRows.find((r) => r.id === 'brand_visibility') || null;
  const dbPaymentQrRow = dbSettingsRows.find((r) => r.id === 'payment_qr_mode') || null;

  let seededFresh = false;
  let finalItems: ShopItem[];
  let finalProducts: ShopProduct[];
  let finalCategories: Record<string, string[]> = {};
  let finalSettings: ShopSettingsState | null = null;

  // If this is a brand-new Supabase project with empty layout/products, seed initial 3D shop & catalog automatically
  if (dbLayoutRows.length === 0 && fallback.items.length > 0) {
    const persistableFallback = fallback.items.filter(isPersistableLayoutItem);
    const dedupedPayload = Array.from(
      new Map(persistableFallback.map(mapShopItemToDbRow).map((r) => [r.id, r])).values()
    );
    if (dedupedPayload.length > 0) {
      const { error } = await sb
        .from('shop_layout_items')
        .upsert(dedupedPayload, { onConflict: 'id' });
      if (error) throw error;
    }
    finalItems = persistableFallback;
    seededFresh = true;
  } else {
    finalItems = dbLayoutRows.map(mapDbRowToShopItem);
  }

  // Only auto-seed default products on a truly brand-new empty Supabase project (no layout rows yet).
  // Once the shop exists, an empty shop_products table means staff intentionally reset all products.
  if (dbLayoutRows.length === 0 && dbProductRows.length === 0 && fallback.products.length > 0) {
    const productPayload = fallback.products.map(mapShopProductToDbRow);
    // Upsert in chunks of 100 to stay fast and reliable
    for (let i = 0; i < productPayload.length; i += 100) {
      const chunk = productPayload.slice(i, i + 100);
      const { error } = await sb
        .from('shop_products')
        .upsert(chunk, { onConflict: 'id' });
      if (error) throw error;
    }
    finalProducts = fallback.products;
    seededFresh = true;
  } else {
    finalProducts = dbProductRows.map(mapDbRowToShopProduct);
  }

  if (useCachedCategories) {
    finalCategories = fallback.categoriesMap;
  } else if (dbCatRows.length === 0 && Object.keys(fallback.categoriesMap).length > 0) {
    const catPayload = Object.entries(fallback.categoriesMap).map(([zone_code, categories]) => ({
      zone_code: zone_code.toUpperCase(),
      categories,
    }));
    const { error } = await sb
      .from('shelf_categories')
      .upsert(catPayload, { onConflict: 'zone_code' });
    if (error) throw error;
    finalCategories = fallback.categoriesMap;
    writeCacheMeta({ categoriesSyncedAt: now });
  } else {
    for (const row of dbCatRows) {
      finalCategories[String(row.zone_code).toUpperCase()] = Array.isArray(row.categories)
        ? row.categories.map(String)
        : [];
    }
    writeCacheMeta({ categoriesSyncedAt: now });
  }

  if (useCachedSettings) {
    finalSettings = fallback.settings;
  } else if (!dbSettingsRow) {
    const { error } = await sb.from('shop_settings').upsert(
      [
        {
          id: 'default',
          fest: fallback.settings.fest,
          sound: fallback.settings.sound,
          stock_counting_enabled: fallback.settings.stockCountingEnabled,
        },
        {
          id: 'brand_visibility',
          fest: fallback.settings.showShopName ? 'show' : 'hide',
          sound: Boolean(fallback.settings.showShopName),
          stock_counting_enabled: false,
        },
        {
          id: 'payment_qr_mode',
          fest: fallback.settings.paymentQrEnabled ? 'on' : 'off',
          sound: Boolean(fallback.settings.paymentQrEnabled),
          stock_counting_enabled: false,
        },
      ],
      { onConflict: 'id' }
    );
    if (error) throw error;
    finalSettings = fallback.settings;
    writeCacheMeta({ settingsSyncedAt: now });
  } else {
    finalSettings = {
      fest: String(dbSettingsRow.fest || 'auto'),
      sound: Boolean(dbSettingsRow.sound),
      stockCountingEnabled: Boolean(dbSettingsRow.stock_counting_enabled),
      showShopName: dbBrandRow ? dbBrandRow.fest === 'show' : false,
      paymentQrEnabled: dbPaymentQrRow ? dbPaymentQrRow.fest !== 'off' : true,
    };
    writeCacheMeta({ settingsSyncedAt: now });
  }

  // Seed default backroom stock racks once (skip redundant query once cached in localStorage)
  if (!meta.racksSeeded || options.forceRefresh) {
    const rackCheck = await sb.from('stock_rack_counts').select('rack_code').limit(1);
    if (!rackCheck.error) {
      if ((rackCheck.data || []).length === 0) {
        await sb.from('stock_rack_counts').upsert(
          STOCK_RACKS.map((r) => ({
            rack_code: r.code,
            name: r.name,
            target_zones: r.targetZones,
            cartons: r.defaultCartons,
            unit_label: r.unitLabel,
          })),
          { onConflict: 'rack_code' }
        );
      }
      writeCacheMeta({ racksSeeded: true });
    }
  }

  return {
    items: finalItems,
    products: finalProducts,
    categoriesMap: finalCategories,
    settings: finalSettings,
    seededFresh,
  };
}

export async function syncLayoutItemsToSupabase(
  nextItems: ShopItem[],
  knownDbIds: Set<string>
): Promise<Set<string>> {
  const sb = getSupabaseClient();
  const payload = Array.from(
    new Map(
      nextItems
        .filter(isPersistableLayoutItem)
        .map(mapShopItemToDbRow)
        .map((r) => [r.id, r])
    ).values()
  );
  const nextIds = new Set(payload.map((r) => r.id).filter(Boolean));

  const liveDbIds = await fetchAllTableIds('shop_layout_items');
  const candidateIds = new Set<string>();
  knownDbIds.forEach((id) => {
    const clean = String(id || '').trim();
    if (clean) candidateIds.add(clean);
  });
  liveDbIds.forEach((id) => candidateIds.add(id));

  for (let i = 0; i < payload.length; i += 100) {
    const chunk = payload.slice(i, i + 100);
    const { error } = await sb
      .from('shop_layout_items')
      .upsert(chunk, { onConflict: 'id' });
    if (error) throw error;
  }

  const deletedIds = Array.from(candidateIds).filter((id) => !nextIds.has(id));
  for (let i = 0; i < deletedIds.length; i += 100) {
    const chunk = deletedIds.slice(i, i + 100);
    const { error } = await sb.from('shop_layout_items').delete().in('id', chunk);
    if (error) throw error;
  }

  return nextIds;
}

export async function syncProductsToSupabase(
  nextProducts: ShopProduct[],
  knownDbIds: Set<string>
): Promise<Set<string>> {
  const sb = getSupabaseClient();
  const payload = nextProducts.map(mapShopProductToDbRow);
  const nextIds = new Set(payload.map((r) => r.id).filter(Boolean));

  const liveDbIds = await fetchAllTableIds('shop_products');
  const candidateIds = new Set<string>();
  knownDbIds.forEach((id) => {
    const clean = String(id || '').trim();
    if (clean) candidateIds.add(clean);
  });
  liveDbIds.forEach((id) => candidateIds.add(id));

  for (let i = 0; i < payload.length; i += 100) {
    const chunk = payload.slice(i, i + 100);
    const { error } = await sb.from('shop_products').upsert(chunk, { onConflict: 'id' });
    if (error) throw error;
  }

  const deletedIds = Array.from(candidateIds).filter((id) => !nextIds.has(id));
  for (let i = 0; i < deletedIds.length; i += 100) {
    const chunk = deletedIds.slice(i, i + 100);
    const { error } = await sb.from('shop_products').delete().in('id', chunk);
    if (error) throw error;
  }

  return nextIds;
}

export async function deleteProductsFromSupabase(
  productIds: string[],
  options: { deleteAll?: boolean } = {}
): Promise<{ deletedCount: number; remainingIds: Set<string> }> {
  const sb = getSupabaseClient();
  const liveDbIds = await fetchAllTableIds('shop_products');

  let idsToDelete: string[];
  if (options.deleteAll) {
    idsToDelete = Array.from(liveDbIds);
  } else {
    const requested = new Set(
      productIds.map((id) => String(id || '').trim()).filter(Boolean)
    );
    idsToDelete = Array.from(requested);
  }

  for (let i = 0; i < idsToDelete.length; i += 100) {
    const chunk = idsToDelete.slice(i, i + 100);
    const { error } = await sb.from('shop_products').delete().in('id', chunk);
    if (error) throw error;
  }

  const deletedSet = new Set(idsToDelete);
  const remainingIds = new Set<string>();
  liveDbIds.forEach((id) => {
    if (!deletedSet.has(id)) remainingIds.add(id);
  });

  return {
    deletedCount: idsToDelete.length,
    remainingIds,
  };
}

export async function upsertSingleProductToSupabase(
  product: ShopProduct
): Promise<ShopProduct> {
  const sb = getSupabaseClient();
  const row = mapShopProductToDbRow(product);
  const { error } = await sb.from('shop_products').upsert([row], { onConflict: 'id' });
  if (error) throw error;
  return mapDbRowToShopProduct(row);
}

export async function syncCategoriesToSupabase(
  categoriesMap: Record<string, string[]>
): Promise<void> {
  const sb = getSupabaseClient();
  const payload = Object.entries(categoriesMap).map(([zone_code, categories]) => ({
    zone_code: zone_code.toUpperCase(),
    categories,
  }));
  if (payload.length === 0) return;
  const { error } = await sb
    .from('shelf_categories')
    .upsert(payload, { onConflict: 'zone_code' });
  if (error) throw error;
}

export async function syncSettingsToSupabase(settings: ShopSettingsState): Promise<void> {
  const sb = getSupabaseClient();
  const { error } = await sb.from('shop_settings').upsert(
    [
      {
        id: 'default',
        fest: settings.fest,
        sound: settings.sound,
        stock_counting_enabled: settings.stockCountingEnabled,
      },
      {
        id: 'brand_visibility',
        fest: settings.showShopName ? 'show' : 'hide',
        sound: Boolean(settings.showShopName),
        stock_counting_enabled: false,
      },
      {
        id: 'payment_qr_mode',
        fest: settings.paymentQrEnabled ? 'on' : 'off',
        sound: Boolean(settings.paymentQrEnabled),
        stock_counting_enabled: false,
      },
    ],
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function fetchLayoutItemsFromSupabase(): Promise<ShopItem[]> {
  const rows = await fetchAllTableRows<DbLayoutItemRow>('shop_layout_items');
  return rows.map(mapDbRowToShopItem);
}

export async function fetchProductsFromSupabase(): Promise<ShopProduct[]> {
  const rows = await fetchAllTableRows<DbProductRow>('shop_products');
  return rows.map(mapDbRowToShopProduct);
}

export async function fetchCategoriesFromSupabase(): Promise<Record<string, string[]>> {
  const sb = getSupabaseClient();
  const { data, error } = await sb.from('shelf_categories').select(CATEGORY_COLUMNS);
  if (error) throw error;
  const map: Record<string, string[]> = {};
  for (const row of (data || []) as DbCategoryRow[]) {
    map[String(row.zone_code).toUpperCase()] = Array.isArray(row.categories)
      ? row.categories.map(String)
      : [];
  }
  writeCacheMeta({ categoriesSyncedAt: Date.now() });
  return map;
}

export async function fetchSettingsFromSupabase(): Promise<ShopSettingsState | null> {
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from('shop_settings')
    .select(SETTINGS_COLUMNS)
    .in('id', ['default', 'brand_visibility', 'payment_qr_mode']);
  if (error) throw error;
  const rows = (data || []) as DbSettingsRow[];
  const row = rows.find((r) => r.id === 'default');
  if (!row) return null;
  const brandRow = rows.find((r) => r.id === 'brand_visibility');
  const paymentQrRow = rows.find((r) => r.id === 'payment_qr_mode');
  writeCacheMeta({ settingsSyncedAt: Date.now() });
  return {
    fest: String(row.fest || 'auto'),
    sound: Boolean(row.sound),
    stockCountingEnabled: Boolean(row.stock_counting_enabled),
    showShopName: brandRow ? brandRow.fest === 'show' : false,
    paymentQrEnabled: paymentQrRow ? paymentQrRow.fest !== 'off' : true,
  };
}

export function subscribeShopRealtime(handlers: {
  onLayoutChanged: () => void;
  onProductsChanged: () => void;
  onCategoriesChanged: () => void;
  onSettingsChanged: () => void;
}): RealtimeChannel {
  const sb = getSupabaseClient();
  const channel = sb
    .channel('kkpminimart-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shop_layout_items' },
      () => handlers.onLayoutChanged()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shop_products' },
      () => handlers.onProductsChanged()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shelf_categories' },
      () => handlers.onCategoriesChanged()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shop_settings' },
      () => handlers.onSettingsChanged()
    )
    .subscribe();

  return channel;
}

export function unsubscribeShopRealtime(channel: RealtimeChannel | null): void {
  if (!channel) return;
  const sb = getSupabaseClient();
  void sb.removeChannel(channel);
}
