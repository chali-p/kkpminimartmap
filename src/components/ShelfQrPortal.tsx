import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Plus,
  Search,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import type { CartItem } from '../shop3d/catalogStore';
import { getCategoriesForShelf } from '../shop3d/catalogStore';
import {
  K1_DOORS,
  K1_TIERS,
  type K1DoorNumber,
  type K1TierNumber,
  getK1DoorNumber,
  getK1TierNumber,
} from '../shop3d/k1FridgeProducts';

const BarcodePriceScannerModal = lazy(() =>
  import('./BarcodePriceScannerModal').then((m) => ({ default: m.BarcodePriceScannerModal }))
);
const StockRoomShelfModal = lazy(() =>
  import('./StockRoomShelfModal').then((m) => ({ default: m.StockRoomShelfModal }))
);

export type ShelfQrMode = 'welcome' | 'customer' | 'staff';

interface ShelfQrPortalProps {
  shelfCode: string;
  mode: ShelfQrMode;
  items: ShopItem[];
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  showShopName?: boolean;
  cart: CartItem[];
  onChangeMode: (nextMode: ShelfQrMode) => void;
  onRequestStaffPin: () => void;
  onExitStaffToWelcome: () => void;
  onGoTo3DOverview: () => void;
  onAddToCart: (product: ShopProduct, shelfItem: ShopItem) => void;
  onOpenCart: () => void;
  onAddCategory: (zoneCode: string, categoryName: string) => void;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onOpenAllShopSheet: () => void;
  onOpenAssistant?: () => void;
}

type K1DoorFilter = 'all' | K1DoorNumber;
type K1TierFilter = 'all' | K1TierNumber;
type RegularTierFilter = 'all' | 1 | 2 | 3 | 4 | 'none';

export function ShelfQrPortal({
  shelfCode,
  mode,
  items,
  products,
  customCategoriesMap,
  stockCountingEnabled,
  showShopName = false,
  cart,
  onChangeMode,
  onRequestStaffPin,
  onExitStaffToWelcome,
  onGoTo3DOverview,
  onAddToCart,
  onOpenCart,
  onAddCategory,
  onSaveProducts,
  onOpenAllShopSheet,
  onOpenAssistant,
}: ShelfQrPortalProps) {
  const normalizedCode = shelfCode.trim().toUpperCase();
  const isK1 = normalizedCode === 'K1';

  const [searchQuery, setSearchQuery] = useState('');
  const [k1DoorFilter, setK1DoorFilter] = useState<K1DoorFilter>('all');
  const [k1TierFilter, setK1TierFilter] = useState<K1TierFilter>('all');
  const [regularTierFilter, setRegularTierFilter] = useState<RegularTierFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [previewProduct, setPreviewProduct] = useState<ShopProduct | null>(null);
  const QR_PAGE_SIZE = 24;
  const [visibleLimit, setVisibleLimit] = useState(QR_PAGE_SIZE);
  const loadMoreQrRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSearchQuery('');
    setK1DoorFilter('all');
    setK1TierFilter('all');
    setRegularTierFilter('all');
    setSelectedCategory('all');
    setScannerOpen(false);
    setVisibleLimit(QR_PAGE_SIZE);
  }, [normalizedCode]);

  useEffect(() => {
    setVisibleLimit(QR_PAGE_SIZE);
  }, [searchQuery, k1DoorFilter, k1TierFilter, regularTierFilter, selectedCategory]);

  useEffect(() => {
    if (mode !== 'customer') return;
    const el = loadMoreQrRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleLimit((prev) => prev + QR_PAGE_SIZE);
        }
      },
      { rootMargin: '180px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode, visibleLimit, normalizedCode, searchQuery, k1DoorFilter, k1TierFilter, regularTierFilter, selectedCategory]);

  const shelfItem = useMemo(() => {
    const found = items.find(
      (it) => it.code && it.code.trim().toUpperCase() === normalizedCode
    );
    if (found) return found;
    // If products exist for this zone even while items are still loading, build a clean synthetic item
    const hasProducts = products.some(
      (p) => p.zone.trim().toUpperCase() === normalizedCode
    );
    if (hasProducts) {
      const synthetic: ShopItem = {
        id: normalizedCode,
        type: isK1 ? 'fridge' : 'shelf',
        code: normalizedCode,
        name: isK1 ? 'ตู้แช่เครื่องดื่ม' : `เชลฟ์ ${normalizedCode}`,
        x: 0,
        z: 0,
        rot: 0,
        sx: 1,
        sz: 1,
        color: '#5FB894',
      };
      return synthetic;
    }
    return null;
  }, [items, products, normalizedCode, isK1]);

  const visibleZoneProducts = useMemo(() => {
    return products.filter(
      (p) => !p.hidden && p.zone.trim().toUpperCase() === normalizedCode
    );
  }, [products, normalizedCode]);

  const categories = useMemo(() => {
    if (!shelfItem || isK1) return [];
    return getCategoriesForShelf(
      shelfItem.code,
      shelfItem.name,
      products,
      customCategoriesMap,
      false
    );
  }, [shelfItem, isK1, products, customCategoriesMap]);

  const k1DoorCounts = useMemo(() => {
    const counts: Record<K1DoorNumber, number> = { 1: 0, 2: 0, 3: 0 };
    if (!isK1) return counts;
    for (const p of visibleZoneProducts) {
      counts[getK1DoorNumber(p)]++;
    }
    return counts;
  }, [isK1, visibleZoneProducts]);

  const k1DoorScoped = useMemo(() => {
    if (!isK1) return [];
    if (k1DoorFilter === 'all') return visibleZoneProducts;
    return visibleZoneProducts.filter((p) => getK1DoorNumber(p) === k1DoorFilter);
  }, [isK1, visibleZoneProducts, k1DoorFilter]);

  const k1TierCounts = useMemo(() => {
    const counts: Record<K1TierNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (!isK1) return counts;
    for (const p of k1DoorScoped) {
      counts[getK1TierNumber(p)]++;
    }
    return counts;
  }, [isK1, k1DoorScoped]);

  const regularTierCounts = useMemo(() => {
    const counts: Record<'1' | '2' | '3' | '4' | 'none', number> = {
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      none: 0,
    };
    if (isK1) return counts;
    for (const p of visibleZoneProducts) {
      if (p.shelf_level === 1) counts['1']++;
      else if (p.shelf_level === 2) counts['2']++;
      else if (p.shelf_level === 3) counts['3']++;
      else if (p.shelf_level === 4) counts['4']++;
      else counts.none++;
    }
    return counts;
  }, [isK1, visibleZoneProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return visibleZoneProducts.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
      );
    }

    if (isK1) {
      if (k1TierFilter === 'all') return k1DoorScoped;
      return k1DoorScoped.filter((p) => getK1TierNumber(p) === k1TierFilter);
    }

    return visibleZoneProducts.filter((p) => {
      if (selectedCategory !== 'all' && (p.category || 'สินค้าทั่วไป') !== selectedCategory) {
        return false;
      }
      if (regularTierFilter === 'all') return true;
      if (regularTierFilter === 'none') {
        return !p.shelf_level || p.shelf_level < 1 || p.shelf_level > 4;
      }
      return p.shelf_level === regularTierFilter;
    });
  }, [
    searchQuery,
    visibleZoneProducts,
    isK1,
    k1DoorScoped,
    k1TierFilter,
    selectedCategory,
    regularTierFilter,
  ]);

  // Group filtered items cleanly by Shelf Tier (or K1 Door + Interior Tier)
  const groupedProducts = useMemo(() => {
    const map = new Map<string, { key: string; title: string; order: number; list: ShopProduct[] }>();
    for (const p of filteredProducts) {
      if (isK1) {
        const d = getK1DoorNumber(p);
        const t = getK1TierNumber(p);
        const key = `d${d}-t${t}`;
        const doorMeta = K1_DOORS.find((m) => m.door === d);
        const title = `${doorMeta?.label || `บานที่ ${d}`} · ชั้นที่ ${t}`;
        const order = d * 10 + t;
        const entry = map.get(key);
        if (entry) entry.list.push(p);
        else map.set(key, { key, title, order, list: [p] });
      } else {
        const lv =
          typeof p.shelf_level === 'number' && p.shelf_level >= 1 && p.shelf_level <= 4
            ? p.shelf_level
            : 99;
        const key = `lv-${lv}`;
        const title = lv === 99 ? 'สินค้าบนเชลฟ์นี้' : `ชั้นที่ ${lv}`;
        const entry = map.get(key);
        if (entry) entry.list.push(p);
        else map.set(key, { key, title, order: lv, list: [p] });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  }, [filteredProducts, isK1]);

  const cartQtyById = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) map.set(c.productId, c.qty);
    return map;
  }, [cart]);

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, c) => sum + c.qty, 0),
    [cart]
  );

  const cartTotalPrice = useMemo(
    () => cart.reduce((sum, c) => sum + c.price * c.qty, 0),
    [cart]
  );

  const shelfDisplayName = shelfItem
    ? shelfItem.name || (isK1 ? 'ตู้แช่เครื่องดื่ม' : `เชลฟ์ ${normalizedCode}`)
    : '';

  const handleQuickAdd = (product: ShopProduct) => {
    if (!shelfItem) return;
    onAddToCart(product, shelfItem);
    const pid = product.id || `${product.zone}-${product.name}`;
    setJustAddedId(pid);
    window.setTimeout(() => {
      setJustAddedId((cur) => (cur === pid ? null : cur));
    }, 900);
  };

  // Unknown shelf fallback (only after items have loaded)
  if (!shelfItem && items.length > 0) {
    return (
      <div className="fixed inset-0 z-40 bg-[#FAF6F0] text-[#4a3a30] flex flex-col items-center justify-center p-6 kk-no-print">
        <div className="w-full max-w-md rounded-3xl bg-white border-2 border-[#e6d5c1] shadow-lg p-7 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#fdeee9] text-[#D96B43] flex items-center justify-center">
            <Store className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[#4a3a30]">
              ไม่พบเชลฟ์รหัส “{normalizedCode}”
            </h1>
            <p className="text-sm text-[#7a6252]">
              รหัสเชลฟ์นี้อาจถูกเปลี่ยนชื่อหรือยังไม่มีในแผนผังร้าน สามารถดูแผนที่ร้าน 3D เพื่อเลือกเชลฟ์ที่ต้องการได้ค่ะ
            </p>
          </div>
          <button
            type="button"
            onClick={onGoTo3DOverview}
            className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#5FB894] text-white text-base font-bold hover:brightness-95 active:scale-[0.98] transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            🗺️ ดูภาพรวมร้าน (3D)
          </button>
        </div>
      </div>
    );
  }

  // Loading frame before 3D engine finishes first sync
  if (!shelfItem) {
    return (
      <div className="fixed inset-0 z-40 bg-[#FAF6F0] text-[#4a3a30] flex items-center justify-center p-6 kk-no-print">
        <div className="text-sm font-bold text-[#7a6252]">กำลังเปิดข้อมูลเชลฟ์ {normalizedCode}...</div>
      </div>
    );
  }

  // MODE 3: STAFF VIEW (Full shelf management with "กลับหน้าเลือกโหมด" button)
  if (mode === 'staff') {
    return (
      <div className="fixed inset-0 z-40 bg-[#FAF6F0] kk-no-print">
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center text-sm font-bold text-[#7a6252]">
              กำลังเปิดหน้าจัดการสินค้า...
            </div>
          }
        >
          <StockRoomShelfModal
            item={shelfItem}
            products={products}
            customCategoriesMap={customCategoriesMap}
            stockCountingEnabled={stockCountingEnabled}
            onAddCategory={onAddCategory}
            onSaveProducts={onSaveProducts}
            onOpenAllShopSheet={onOpenAllShopSheet}
            backToModeLabel="กลับหน้าเลือกโหมด"
            onBackToMode={onExitStaffToWelcome}
            onClose={onExitStaffToWelcome}
          />
        </Suspense>
      </div>
    );
  }

  // MODE 1: SHELF WELCOME / MODE SELECTOR SCREEN
  if (mode === 'welcome') {
    return (
      <div className="fixed inset-0 z-40 bg-[#FAF6F0] text-[#4a3a30] flex flex-col overflow-y-auto kk-scroll kk-no-print">
        {/* Minimal Top Header with discrete Staff Corner Button */}
        <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#5FB894] tracking-tight">
            <Store className="w-5 h-5" />
            {showShopName && <span>kookkikminimart</span>}
          </div>

          <button
            type="button"
            onClick={onRequestStaffPin}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#e2d2be] text-xs font-bold text-[#7a6252] hover:border-[#D96B43] hover:text-[#D96B43] active:scale-95 transition inline-flex items-center gap-1 cursor-pointer"
          >
            🔑 พนักงาน (จัดการสินค้า)
          </button>
        </header>

        {/* Centered Welcome Card */}
        <main className="flex-1 flex items-center justify-center px-4 py-6 sm:p-8">
          <div className="w-full max-w-lg rounded-3xl bg-white border-2 border-[#eadbc8] shadow-xl p-6 sm:p-9 space-y-7">
            {/* Shelf Identity */}
            <div className="text-center space-y-3">
              <div className="inline-flex items-center justify-center px-5 py-1.5 rounded-2xl bg-[#eaf8f1] border border-[#b9e3cf] text-[#1f6b4e] text-2xl sm:text-3xl font-extrabold tracking-wide">
                {normalizedCode}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#4a3a30] leading-tight">
                {normalizedCode} - {shelfDisplayName}
              </h1>
              <p className="text-sm text-[#7a6252] tabular-nums">
                {visibleZoneProducts.length.toLocaleString('th-TH')} รายการพร้อมเช็กราคา
                {isK1 && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>3 บานประตู · 5 ชั้นวาง</span>
                  </>
                )}
              </p>
            </div>

            {/* Action Buttons: 1. Primary Shelf Price Check, 2. Secondary 3D Store Overview */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => onChangeMode('customer')}
                className="w-full min-h-[60px] px-6 py-4 rounded-2xl bg-[#5FB894] text-white text-lg font-extrabold hover:brightness-95 active:scale-[0.98] transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>🛒 ดูสินค้า / เช็กราคาเชลฟ์นี้</span>
              </button>

              <button
                type="button"
                onClick={onGoTo3DOverview}
                className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-[#FAF6F0] border-2 border-[#dccab5] text-[#4a3a30] text-base font-bold hover:border-[#5FB894] hover:bg-white active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>🗺️ ดูภาพรวมร้าน (3D)</span>
              </button>
            </div>

            {/* Live cart hint if customer already picked items */}
            {cartTotalCount > 0 && (
              <div className="pt-3 border-t border-[#f0e4d6] flex items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-bold text-[#6b4f3f] tabular-nums">
                  ตะกร้าทดราคา: {cartTotalCount} ชิ้น ·{' '}
                  <span className="text-[#D96B43]">
                    {cartTotalPrice.toLocaleString('th-TH')} บาท
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                >
                  เปิดตะกร้า
                </button>
              </div>
            )}
          </div>
        </main>

        {onOpenAssistant && (
          <button
            type="button"
            onClick={onOpenAssistant}
            className="fixed right-3.5 bottom-4 z-40 px-3.5 py-2.5 rounded-2xl bg-white border-2 border-[#5FB894] text-[#4a3a30] text-xs font-extrabold shadow-lg hover:bg-[#eef9f3] active:scale-95 transition cursor-pointer"
            aria-label="เปิดแชทผู้ช่วยพนักงานอัตโนมัติ"
          >
            สอบถามได้นะคะ 💬
          </button>
        )}
      </div>
    );
  }

  // MODE 2: SHELF CUSTOMER VIEW (Fast Price Check + Barcode Scanner + Price-Estimator Cart)
  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="fixed inset-0 z-40 bg-[#FAF6F0] text-[#4a3a30] flex flex-col kk-no-print">
      {/* Compact Sticky Top Bar (56px max) */}
      <header className="h-14 px-3 sm:px-5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onChangeMode('welcome')}
            className="min-w-[40px] min-h-[40px] -ml-1 rounded-xl flex items-center justify-center text-[#5c4639] hover:bg-[#FAF6F0] active:scale-95 transition cursor-pointer shrink-0"
            aria-label="กลับหน้าเลือกโหมดประจำเชลฟ์"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-lg bg-[#5FB894] text-white text-xs font-extrabold shrink-0">
                {normalizedCode}
              </span>
              <h1 className="text-sm sm:text-base font-extrabold text-[#4a3a30] truncate">
                {shelfDisplayName}
              </h1>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onGoTo3DOverview}
          className="min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-[11px] sm:text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>🗺️ ดูภาพรวมร้าน (3D)</span>
        </button>
      </header>

      {/* Scrollable Content Area (Full Desktop Expansion + Clean Mobile Stacking) */}
      <main className="flex-1 min-h-0 overflow-y-auto kk-scroll">
        <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-4">
          {/* Search + Shelf Tier / Door Filters */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#eadbc8] space-y-3">
            {/* Search input */}
            <div className="relative flex items-center bg-[#FAF6F0] border border-[#dccab5] focus-within:border-[#5FB894] focus-within:bg-white rounded-xl transition-colors">
              <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`ค้นหาสินค้าในเชลฟ์ ${normalizedCode} (ชื่อสินค้า หรือเลขบาร์โค้ด)...`}
                className="w-full py-2.5 pl-2.5 pr-10 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* K1 3-Door + 5-Tier Filters */}
            {isK1 ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setK1DoorFilter('all');
                      setSearchQuery('');
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                      k1DoorFilter === 'all' && !isSearching
                        ? 'bg-[#5FB894] text-white border-[#4da683]'
                        : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894]'
                    }`}
                  >
                    ทั้งหมด ({visibleZoneProducts.length})
                  </button>
                  {K1_DOORS.map((doorMeta) => {
                    const active = k1DoorFilter === doorMeta.door && !isSearching;
                    return (
                      <button
                        key={doorMeta.door}
                        type="button"
                        onClick={() => {
                          setK1DoorFilter(doorMeta.door);
                          setK1TierFilter('all');
                          setSearchQuery('');
                        }}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#5FB894] text-white border-[#4da683]'
                            : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894]'
                        }`}
                      >
                        {doorMeta.label} ({k1DoorCounts[doorMeta.door]})
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-[#7a6252] mr-1">ชั้นในตู้:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setK1TierFilter('all');
                      setSearchQuery('');
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                      k1TierFilter === 'all' && !isSearching
                        ? 'bg-[#D96B43] text-white border-[#c35b35]'
                        : 'bg-[#FAF6F0] text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                    }`}
                  >
                    ทุกชั้น ({k1DoorScoped.length})
                  </button>
                  {K1_TIERS.map((tierNum) => {
                    const active = k1TierFilter === tierNum && !isSearching;
                    return (
                      <button
                        key={tierNum}
                        type="button"
                        onClick={() => {
                          setK1TierFilter(tierNum);
                          setSearchQuery('');
                        }}
                        className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#D96B43] text-white border-[#c35b35]'
                            : 'bg-[#FAF6F0] text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                        }`}
                      >
                        ชั้น {tierNum} ({k1TierCounts[tierNum]})
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Regular Shelf Tier & Category Filters */
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRegularTierFilter('all');
                      setSearchQuery('');
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                      regularTierFilter === 'all' && !isSearching
                        ? 'bg-[#5FB894] text-white border-[#4da683]'
                        : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894]'
                    }`}
                  >
                    ทุกชั้น ({visibleZoneProducts.length})
                  </button>
                  {([1, 2, 3, 4] as const).map((tier) => {
                    const count = regularTierCounts[String(tier) as '1' | '2' | '3' | '4'];
                    if (count === 0) return null;
                    const active = regularTierFilter === tier && !isSearching;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          setRegularTierFilter(tier);
                          setSearchQuery('');
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#5FB894] text-white border-[#4da683]'
                            : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894]'
                        }`}
                      >
                        ชั้น {tier} ({count})
                      </button>
                    );
                  })}
                  {regularTierCounts.none > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegularTierFilter('none');
                        setSearchQuery('');
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                        regularTierFilter === 'none' && !isSearching
                          ? 'bg-[#5FB894] text-white border-[#4da683]'
                          : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894]'
                      }`}
                    >
                      อื่นๆ ({regularTierCounts.none})
                    </button>
                  )}
                </div>

                {categories.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'bg-[#D96B43] text-white border-[#c35b35]'
                          : 'bg-[#FAF6F0] text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                      }`}
                    >
                      ทุกหมวด
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-[#D96B43] text-white border-[#c35b35]'
                            : 'bg-[#FAF6F0] text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Product List Grouped by Shelf Tier */}
          {groupedProducts.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-[#eadbc8] text-center space-y-2">
              <div className="text-base font-bold text-[#4a3a30]">
                {isSearching
                  ? `ไม่พบสินค้าที่ตรงกับ “${searchQuery}” ในเชลฟ์นี้`
                  : 'ยังไม่มีรายการสินค้าในชั้นที่เลือก'}
              </div>
              <p className="text-xs text-[#7a6252]">
                ลองเปลี่ยนตัวกรองชั้นวาง หรือกดปุ่มสแกนบาร์โค้ดด้านล่างเพื่อเช็กราคาสินค้าทั้งร้านได้ทันที
              </p>
            </div>
          ) : (
            (() => {
              let remaining = visibleLimit;
              let totalItemsCount = 0;
              const slicedGroups: Array<{ key: string; title: string; totalCount: number; list: ShopProduct[] }> = [];
              for (const g of groupedProducts) {
                totalItemsCount += g.list.length;
                if (remaining <= 0) continue;
                const slice = g.list.slice(0, remaining);
                remaining -= slice.length;
                if (slice.length > 0) {
                  slicedGroups.push({
                    key: g.key,
                    title: g.title,
                    totalCount: g.list.length,
                    list: slice,
                  });
                }
              }
              const shownCount = Math.min(visibleLimit, totalItemsCount);
              const hasMoreQr = shownCount < totalItemsCount;

              return (
                <div className="space-y-4 pb-2">
                  {slicedGroups.map((group) => (
                    <section
                      key={group.key}
                      className="rounded-2xl bg-white border border-[#eadbc8] overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-[#f7efe6] border-b border-[#eadbc8] flex items-center justify-between gap-2">
                        <h2 className="text-xs sm:text-sm font-extrabold text-[#5c4639]">
                          {group.title}
                        </h2>
                        <span className="text-xs font-bold text-[#7a6252] tabular-nums">
                          {group.totalCount} รายการ
                        </span>
                      </div>

                      <div className="divide-y divide-[#f2e8dc]">
                        {group.list.map((p) => {
                          const pid = p.id || `${p.zone}-${p.name}`;
                          const qtyInCart = cartQtyById.get(pid) || 0;
                          const outOfStock = stockCountingEnabled && (p.stock ?? 0) <= 0;
                          const addedNow = justAddedId === pid;
                          return (
                            <div
                              key={pid}
                              className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#fcfaf7] transition-colors"
                            >
                              {/* Product Thumbnail + Title & Quiet Metadata */}
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                {p.image_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewProduct(p)}
                                    className="w-12 h-12 rounded-xl overflow-hidden border border-[#eadbc8] shrink-0 bg-[#FAF6F0] cursor-pointer hover:border-[#5FB894] active:scale-95 transition select-none"
                                    aria-label={`ขยายดูรูปสินค้า ${p.name}`}
                                  >
                                    <img
                                      src={p.image_url}
                                      alt={p.name}
                                      loading="lazy"
                                      decoding="async"
                                      draggable={false}
                                      className="w-full h-full object-cover pointer-events-none select-none"
                                    />
                                  </button>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm sm:text-base font-bold text-[#4a3a30] leading-snug">
                                    {p.name}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#7a6252]">
                                    {p.category && <span>{p.category}</span>}
                                    {p.barcode && (
                                      <>
                                        {p.category && <span aria-hidden="true">·</span>}
                                        <span className="font-mono text-[11px] text-[#9c8473] tabular-nums">
                                          {p.barcode}
                                        </span>
                                      </>
                                    )}
                                    {outOfStock && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-bold text-[#c9413b]">สินค้าหมดชั่วคราว</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Right-Aligned Large Bold Selling Price + Add to Cart CTA */}
                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                <div className="text-right tabular-nums">
                                  <span className="text-xl sm:text-2xl font-extrabold text-[#D96B43]">
                                    {p.price.toLocaleString('th-TH')}
                                  </span>
                                  <span className="text-xs sm:text-sm font-bold text-[#6b4f3f] ml-1">
                                    บาท
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => handleQuickAdd(p)}
                                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition active:scale-95 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                    addedNow
                                      ? 'bg-[#287d5b] text-white'
                                      : qtyInCart > 0
                                      ? 'bg-[#eaf8f1] border-2 border-[#5FB894] text-[#1f6b4e] hover:bg-[#daf3e7]'
                                      : 'bg-[#5FB894] text-white hover:brightness-95'
                                  }`}
                                >
                                  {addedNow ? (
                                    <>
                                      <Check className="w-4 h-4" />
                                      เพิ่มแล้ว
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-4 h-4" />
                                      หยิบใส่ตะกร้าทดราคา
                                      {qtyInCart > 0 && (
                                        <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#5FB894] text-white text-[11px] tabular-nums">
                                          {qtyInCart}
                                        </span>
                                      )}
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}

                  {hasMoreQr && (
                    <div ref={loadMoreQrRef} className="pt-1 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + QR_PAGE_SIZE)}
                        className="min-h-[44px] px-5 py-2 rounded-2xl bg-white border-2 border-[#dccab5] text-xs sm:text-sm font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer tabular-nums"
                      >
                        โหลดสินค้าเพิ่มอีก {Math.min(QR_PAGE_SIZE, totalItemsCount - shownCount)} รายการ (แสดงแล้ว {shownCount}/{totalItemsCount})
                      </button>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </main>

      {/* Pinned Compact Bottom Bar: Cart Total Summary + Camera Barcode Price Scanner CTA */}
      <footer className="px-3 sm:px-5 py-2.5 bg-white border-t border-[#eadbc8] shrink-0">
        <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-2.5">
          {/* Real-time Price-Estimator Cart Summary */}
          <button
            type="button"
            onClick={onOpenCart}
            className={`min-h-[48px] px-3 sm:px-4 py-2 rounded-2xl border-2 text-left transition active:scale-[0.98] flex items-center gap-2.5 cursor-pointer min-w-0 ${
              cartTotalCount > 0
                ? 'bg-[#fff7f3] border-[#D96B43] text-[#4a3a30]'
                : 'bg-[#FAF6F0] border-[#e2d2be] text-[#7a6252]'
            }`}
            aria-label="เปิดตะกร้าทดราคา"
          >
            <div className="relative shrink-0">
              <ShoppingCart
                className={`w-5 h-5 ${
                  cartTotalCount > 0 ? 'text-[#D96B43]' : 'text-[#8a7160]'
                }`}
              />
              {cartTotalCount > 0 && (
                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D96B43] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {cartTotalCount}
                </span>
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-[11px] font-bold text-[#7a6252] truncate">
                ตะกร้าทดราคา {cartTotalCount > 0 ? `(${cartTotalCount} ชิ้น)` : ''}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[#D96B43] tabular-nums whitespace-nowrap">
                {cartTotalPrice.toLocaleString('th-TH')} บาท
              </div>
            </div>
          </button>

          {/* Primary Pinned Barcode Scanner CTA */}
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="flex-1 sm:flex-none min-h-[48px] px-4 sm:px-6 py-2.5 rounded-2xl bg-[#5FB894] text-white text-sm sm:text-base font-extrabold hover:brightness-95 active:scale-[0.98] transition shadow-md inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-5 h-5 shrink-0" />
            <span>📷 สแกนบาร์โค้ดเช็กราคา</span>
          </button>
        </div>
      </footer>

      {onOpenAssistant && (
        <button
          type="button"
          onClick={onOpenAssistant}
          className="fixed right-3 bottom-[76px] z-40 px-3 py-2 rounded-2xl bg-white/95 border-2 border-[#5FB894] text-[#4a3a30] text-xs font-extrabold shadow-md hover:bg-[#eef9f3] active:scale-95 transition cursor-pointer"
          aria-label="เปิดแชทผู้ช่วยพนักงานอัตโนมัติ"
        >
          สอบถามได้นะคะ 💬
        </button>
      )}

      {/* Protected product photo preview modal */}
      {previewProduct && previewProduct.image_url && (
        <div
          className="fixed inset-0 z-50 bg-[#2b2019]/75 flex items-center justify-center p-4"
          onClick={() => setPreviewProduct(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`รูปสินค้า ${previewProduct.name}`}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FAF6F0] border-2 border-[#5FB894] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#4a3a30] truncate">
                  {previewProduct.name}
                </div>
                <div className="text-xs font-extrabold text-[#D96B43] tabular-nums">
                  {previewProduct.price.toLocaleString('th-TH')} บาท
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="w-8 h-8 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
                aria-label="ปิดรูปสินค้า"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              onClick={() => setPreviewProduct(null)}
              className="p-4 flex items-center justify-center bg-white cursor-pointer select-none"
            >
              <img
                src={previewProduct.image_url}
                alt={previewProduct.name}
                draggable={false}
                className="max-h-[60vh] w-auto max-w-full rounded-2xl object-contain pointer-events-none select-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Real Camera Barcode Price Scanner Modal (lazy-loaded on demand) */}
      {scannerOpen && (
        <Suspense fallback={null}>
          <BarcodePriceScannerModal
            open={scannerOpen}
            currentShelfCode={normalizedCode}
            items={items}
            products={products}
            cart={cart}
            onAddToCart={onAddToCart}
            onOpenCart={onOpenCart}
            onClose={() => setScannerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
