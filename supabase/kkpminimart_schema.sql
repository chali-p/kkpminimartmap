-- ============================================================================
-- kkpminimart (kookkikpaplern 3D Shop) - Supabase Real-time Schema
-- Run this entire script in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Helper trigger to keep updated_at fresh on every UPDATE
create or replace function public.kkp_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. Table: shop_layout_items
-- รองรับผังร้าน 3D ทั้งหมด:
--   - ห้องกระจก 1 (room1): เชลฟ์ 4 ชั้น A/B/C/D/E/F/G/H/MK/CR1/L/เคาน์เตอร์
--   - ห้องกระจก 2 (room2): เชลฟ์สินค้า 20 บาท M/N/P/Q
--   - โซนด้านนอก (exterior): ตู้แช่เครื่องดื่ม 3 ประตู K1, ชั้นน้ำอัดลม/โซดา/น้ำหวาน K2, ตู้แช่ของสดและไอศกรีม
--   - รองรับ QR ประจำชั้นวาง (qr_path เช่น /?shelf=K1)
-- ============================================================================
create table if not exists public.shop_layout_items (
  id text primary key,
  item_type text not null check (
    item_type in (
      'shelf',
      'fridge',
      'plant',
      'counter',
      'candy',
      'liquor',
      'chest',
      'baskets',
      'futureboard',
      'creamrack'
    )
  ),
  code text not null default '',
  name text not null default '',
  room_zone text not null default 'room1' check (room_zone in ('room1', 'room2', 'exterior')),
  shelf_tiers integer not null default 4 check (shelf_tiers >= 0 and shelf_tiers <= 10),
  door_count integer not null default 0 check (door_count >= 0 and door_count <= 6),
  qr_path text not null default '',
  x double precision not null default 0,
  z double precision not null default 0,
  rot double precision not null default 0,
  sx double precision not null default 1 check (sx > 0 and sx <= 10),
  sz double precision not null default 1 check (sz > 0 and sz <= 10),
  color text not null default '#D8B899',
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_layout_items_code on public.shop_layout_items (upper(code));
create index if not exists idx_shop_layout_items_room_zone on public.shop_layout_items (room_zone);

drop trigger if exists trg_shop_layout_items_updated_at on public.shop_layout_items;
create trigger trg_shop_layout_items_updated_at
  before update on public.shop_layout_items
  for each row execute function public.kkp_set_updated_at();

-- ============================================================================
-- 3. Table: shop_products
-- รองรับสินค้าทุกเชลฟ์ บาร์โค้ด ราคาขาย สต็อก ชั้นวาง 1-4 และตู้แช่ 3 ประตู K1 (บาน 1-3 x ชั้น 1-5)
-- ============================================================================
create table if not exists public.shop_products (
  id text primary key,
  name text not null,
  size text not null default '',
  price numeric(10, 2) not null default 0 check (price >= 0),
  zone text not null,
  category text not null default 'สินค้าทั่วไป',
  shelf_level integer null check (shelf_level is null or (shelf_level >= 1 and shelf_level <= 4)),
  fridge_tier integer null check (fridge_tier is null or (fridge_tier >= 1 and fridge_tier <= 5)),
  barcode text not null default '',
  image_url text not null default '',
  hidden boolean not null default false,
  stock integer not null default 10 check (stock >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_products_zone on public.shop_products (upper(zone));
create index if not exists idx_shop_products_barcode on public.shop_products (barcode) where barcode <> '';

drop trigger if exists trg_shop_products_updated_at on public.shop_products;
create trigger trg_shop_products_updated_at
  before update on public.shop_products
  for each row execute function public.kkp_set_updated_at();

-- ============================================================================
-- 4. Table: shelf_categories
-- หมวดหมู่สินค้าประจำแต่ละเชลฟ์ (รวมหมวดหมู่ที่เจ้าของร้านเพิ่มเอง)
-- ============================================================================
create table if not exists public.shelf_categories (
  zone_code text primary key,
  categories text[] not null default '{}',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_shelf_categories_updated_at on public.shelf_categories;
create trigger trg_shelf_categories_updated_at
  before update on public.shelf_categories
  for each row execute function public.kkp_set_updated_at();

-- ============================================================================
-- 5. Table: stock_rack_counts
-- จำนวนสต็อกยกลังในห้องสต็อกหลังร้าน (ST1-ST8)
-- ============================================================================
create table if not exists public.stock_rack_counts (
  rack_code text primary key,
  name text not null default '',
  target_zones text not null default '',
  cartons integer not null default 0 check (cartons >= 0),
  unit_label text not null default 'ลัง',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_stock_rack_counts_updated_at on public.stock_rack_counts;
create trigger trg_stock_rack_counts_updated_at
  before update on public.stock_rack_counts
  for each row execute function public.kkp_set_updated_at();

-- ============================================================================
-- 6. Table: shop_settings
-- การตั้งค่าร้านส่วนกลาง (เทศกาล, เสียงบรรยากาศ, เปิด/ปิดโหมดนับสต็อก)
-- ============================================================================
create table if not exists public.shop_settings (
  id text primary key default 'default',
  fest text not null default 'normal',
  sound boolean not null default true,
  stock_counting_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_shop_settings_updated_at on public.shop_settings;
create trigger trg_shop_settings_updated_at
  before update on public.shop_settings
  for each row execute function public.kkp_set_updated_at();

insert into public.shop_settings (id, fest, sound, stock_counting_enabled)
values ('default', 'normal', true, false)
on conflict (id) do nothing;

-- ============================================================================
-- 7. สิทธิ์ PostgreSQL (GRANT) + Row Level Security (RLS)
-- (จำเป็นต้อง GRANT สิทธิ์ให้ role anon, authenticated ควบคู่กับ RLS Policy
--  มิฉะนั้น Supabase จะแจ้ง error 42501 permission denied for table)
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant execute on function public.kkp_set_updated_at() to anon, authenticated;

grant select, insert, update, delete on table
  public.shop_layout_items,
  public.shop_products,
  public.shelf_categories,
  public.stock_rack_counts,
  public.shop_settings
to anon, authenticated;

alter table public.shop_layout_items enable row level security;
alter table public.shop_products enable row level security;
alter table public.shelf_categories enable row level security;
alter table public.stock_rack_counts enable row level security;
alter table public.shop_settings enable row level security;

-- shop_layout_items policies
drop policy if exists "kkp_layout_select" on public.shop_layout_items;
create policy "kkp_layout_select" on public.shop_layout_items
  for select to anon, authenticated using (true);

drop policy if exists "kkp_layout_insert" on public.shop_layout_items;
create policy "kkp_layout_insert" on public.shop_layout_items
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_layout_update" on public.shop_layout_items;
create policy "kkp_layout_update" on public.shop_layout_items
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "kkp_layout_delete" on public.shop_layout_items;
create policy "kkp_layout_delete" on public.shop_layout_items
  for delete to anon, authenticated using (true);

-- shop_products policies
drop policy if exists "kkp_products_select" on public.shop_products;
create policy "kkp_products_select" on public.shop_products
  for select to anon, authenticated using (true);

drop policy if exists "kkp_products_insert" on public.shop_products;
create policy "kkp_products_insert" on public.shop_products
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_products_update" on public.shop_products;
create policy "kkp_products_update" on public.shop_products
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "kkp_products_delete" on public.shop_products;
create policy "kkp_products_delete" on public.shop_products
  for delete to anon, authenticated using (true);

-- shelf_categories policies
drop policy if exists "kkp_categories_select" on public.shelf_categories;
create policy "kkp_categories_select" on public.shelf_categories
  for select to anon, authenticated using (true);

drop policy if exists "kkp_categories_insert" on public.shelf_categories;
create policy "kkp_categories_insert" on public.shelf_categories
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_categories_update" on public.shelf_categories;
create policy "kkp_categories_update" on public.shelf_categories
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "kkp_categories_delete" on public.shelf_categories;
create policy "kkp_categories_delete" on public.shelf_categories
  for delete to anon, authenticated using (true);

-- stock_rack_counts policies
drop policy if exists "kkp_racks_select" on public.stock_rack_counts;
create policy "kkp_racks_select" on public.stock_rack_counts
  for select to anon, authenticated using (true);

drop policy if exists "kkp_racks_insert" on public.stock_rack_counts;
create policy "kkp_racks_insert" on public.stock_rack_counts
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_racks_update" on public.stock_rack_counts;
create policy "kkp_racks_update" on public.stock_rack_counts
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "kkp_racks_delete" on public.stock_rack_counts;
create policy "kkp_racks_delete" on public.stock_rack_counts
  for delete to anon, authenticated using (true);

-- shop_settings policies
drop policy if exists "kkp_settings_select" on public.shop_settings;
create policy "kkp_settings_select" on public.shop_settings
  for select to anon, authenticated using (true);

drop policy if exists "kkp_settings_insert" on public.shop_settings;
create policy "kkp_settings_insert" on public.shop_settings
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_settings_update" on public.shop_settings;
create policy "kkp_settings_update" on public.shop_settings
  for update to anon, authenticated using (true) with check (true);

-- ============================================================================
-- 8. เปิดใช้งาน Supabase Realtime ทุกตาราง (รองรับ INSERT / UPDATE / DELETE)
-- ============================================================================
alter table public.shop_layout_items replica identity full;
alter table public.shop_products replica identity full;
alter table public.shelf_categories replica identity full;
alter table public.stock_rack_counts replica identity full;
alter table public.shop_settings replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'shop_layout_items',
    'shop_products',
    'shelf_categories',
    'stock_rack_counts',
    'shop_settings'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 9. Table: shop_members (บ้าน 3D หลังเดียว ปลดล็อกสกิลห้อง & เฟอร์นิเจอร์กาชาปอง)
-- คอลัมน์หลัก: referral_code, invited_by, invited_count, unlocked_rooms, owned_furniture
-- ============================================================================
create table if not exists public.shop_members (
  pin text primary key,
  name text not null default 'สมาชิก',
  member_no text not null default 'KK-0001',
  referral_code text unique not null,
  invited_by text null,
  invited_count integer not null default 0 check (invited_count >= 0),
  unlocked_rooms text[] not null default '{"bedroom"}',
  owned_furniture text[] not null default '{}',
  hidden_furniture text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.shop_members add column if not exists unlocked_rooms text[] not null default '{"bedroom"}';
alter table public.shop_members add column if not exists owned_furniture text[] not null default '{}';
alter table public.shop_members add column if not exists hidden_furniture text[] not null default '{}';

create index if not exists idx_shop_members_referral_code on public.shop_members (upper(referral_code));

drop trigger if exists trg_shop_members_updated_at on public.shop_members;
create trigger trg_shop_members_updated_at
  before update on public.shop_members
  for each row execute function public.kkp_set_updated_at();

grant select, insert, update, delete on table public.shop_members to anon, authenticated;
alter table public.shop_members enable row level security;

drop policy if exists "kkp_members_select" on public.shop_members;
create policy "kkp_members_select" on public.shop_members
  for select to anon, authenticated using (true);

drop policy if exists "kkp_members_insert" on public.shop_members;
create policy "kkp_members_insert" on public.shop_members
  for insert to anon, authenticated with check (true);

drop policy if exists "kkp_members_update" on public.shop_members;
create policy "kkp_members_update" on public.shop_members
  for update to anon, authenticated using (true) with check (true);

alter table public.shop_members replica identity full;
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shop_members'
  ) then
    alter publication supabase_realtime add table public.shop_members;
  end if;
end;
$$;

