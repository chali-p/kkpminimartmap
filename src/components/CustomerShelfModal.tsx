import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowUpNarrowWide,
  DoorClosed,
  DoorOpen,
  Heart,
  Plus,
  Search,
  ShoppingBasket,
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

type SortOrder = 'default' | 'asc' | 'desc';
type LevelFilter = 'all' | 1 | 2 | 3 | 4;
type K1DoorFilter = 'all' | K1DoorNumber;
type K1TierFilter = 'all' | K1TierNumber;

const K1_DOOR_BADGE_STYLES: Record<K1DoorNumber, string> = {
  1: 'bg-[#e6f6ee] text-[#1f6b4e] border-[#b4e0cb]',
  2: 'bg-[#fdf1e6] text-[#9c5221] border-[#ecc9a8]',
  3: 'bg-[#f2ece4] text-[#5c4639] border-[#d9c5af]',
};

interface CustomerShelfModalProps {
  item: ShopItem | null;
  initialCategory?: string;
  highlightProductId?: string;
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  cart: CartItem[];
  memberFavs: string[] | null;
  fridgeDoors?: Record<K1DoorNumber, boolean>;
  onToggleFridgeDoor?: (door: K1DoorNumber) => void;
  onSetFridgeDoorOpen?: (door: K1DoorNumber, open: boolean) => void;
  onSetAllFridgeDoorsOpen?: (open: boolean) => void;
  onAddToCart: (product: ShopProduct, shelfItem: ShopItem) => void;
  onToggleFav: (productId: string) => void;
  onOpenCart: () => void;
  onGoTo3DOverview?: () => void;
  onClose: () => void;
}

export function CustomerShelfModal({
  item,
  initialCategory,
  highlightProductId,
  products,
  customCategoriesMap,
  stockCountingEnabled,
  cart,
  memberFavs,
  fridgeDoors,
  onToggleFridgeDoor,
  onSetFridgeDoorOpen,
  onSetAllFridgeDoorsOpen,
  onAddToCart,
  onToggleFav,
  onOpenCart,
  onGoTo3DOverview,
  onClose,
}: CustomerShelfModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [k1DoorFilter, setK1DoorFilter] = useState<K1DoorFilter>('all');
  const [k1TierFilter, setK1TierFilter] = useState<K1TierFilter>('all');
  const [k1Search, setK1Search] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('default');
  const [previewProduct, setPreviewProduct] = useState<ShopProduct | null>(null);
  const LIST_PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const highlightRowRef = useRef<HTMLDivElement | null>(null);

  const zoneCode = item?.code.toUpperCase() || '';
  const isK1 = zoneCode === 'K1';

  useEffect(() => {
    if (!item) {
      setSelectedCategory(null);
      setLevelFilter('all');
      setK1DoorFilter('all');
      setK1TierFilter('all');
      setK1Search('');
      setSortOrder('default');
      return;
    }
    if (item.code.toUpperCase() === 'K1') {
      const matchedDoor = initialCategory
        ? K1_DOORS.find((d) => d.category === initialCategory || d.label === initialCategory)
        : undefined;
      setK1DoorFilter(matchedDoor ? matchedDoor.door : 'all');
      setK1TierFilter('all');
      setK1Search('');
      setSelectedCategory(null);
      setLevelFilter('all');
      setSortOrder('default');
      return;
    }
    setSelectedCategory(initialCategory || null);
    setLevelFilter('all');
    setK1DoorFilter('all');
    setK1TierFilter('all');
    setK1Search('');
    setSortOrder('default');
  }, [item, initialCategory, highlightProductId]);

  useEffect(() => {
    if (highlightProductId && highlightRowRef.current) {
      highlightRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightProductId, selectedCategory, k1DoorFilter, k1TierFilter]);

  const visibleZoneProducts = useMemo(() => {
    if (!zoneCode) return [];
    return products.filter((p) => p.zone.toUpperCase() === zoneCode && !p.hidden);
  }, [products, zoneCode]);

  const k1DoorCounts = useMemo(() => {
    const counts: Record<K1DoorNumber, number> = { 1: 0, 2: 0, 3: 0 };
    if (!isK1) return counts;
    for (const p of visibleZoneProducts) {
      counts[getK1DoorNumber(p)]++;
    }
    return counts;
  }, [isK1, visibleZoneProducts]);

  const k1DoorScopedProducts = useMemo(() => {
    if (!isK1) return [];
    if (k1DoorFilter === 'all') return visibleZoneProducts;
    return visibleZoneProducts.filter((p) => getK1DoorNumber(p) === k1DoorFilter);
  }, [isK1, visibleZoneProducts, k1DoorFilter]);

  const k1TierCounts = useMemo(() => {
    const counts: Record<K1TierNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (!isK1) return counts;
    for (const p of k1DoorScopedProducts) {
      counts[getK1TierNumber(p)]++;
    }
    return counts;
  }, [isK1, k1DoorScopedProducts]);

  const k1DisplayedProducts = useMemo(() => {
    if (!isK1) return [];
    const q = k1Search.trim().toLowerCase();
    const filtered = q
      ? visibleZoneProducts.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q)
        )
      : k1TierFilter === 'all'
      ? k1DoorScopedProducts
      : k1DoorScopedProducts.filter((p) => getK1TierNumber(p) === k1TierFilter);

    if (sortOrder === 'asc') {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortOrder === 'desc') {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    return filtered;
  }, [isK1, visibleZoneProducts, k1DoorScopedProducts, k1TierFilter, k1Search, sortOrder]);

  const categories = useMemo(() => {
    if (!item || isK1) return [];
    return getCategoriesForShelf(item.code, item.name, products, customCategoriesMap, false);
  }, [item, isK1, products, customCategoriesMap]);

  const categoryProducts = useMemo(() => {
    if (isK1 || !selectedCategory) return [];
    if (selectedCategory === '__ALL__') return visibleZoneProducts;
    return visibleZoneProducts.filter((p) => (p.category || 'สินค้าทั่วไป') === selectedCategory);
  }, [isK1, visibleZoneProducts, selectedCategory]);

  const levelCounts = useMemo(() => {
    const counts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const p of categoryProducts) {
      if (p.shelf_level === 1 || p.shelf_level === 2 || p.shelf_level === 3 || p.shelf_level === 4) {
        counts[p.shelf_level]++;
      }
    }
    return counts;
  }, [categoryProducts]);

  const displayedProducts = useMemo(() => {
    if (isK1) return k1DisplayedProducts;
    const filtered =
      levelFilter === 'all'
        ? categoryProducts
        : categoryProducts.filter((p) => p.shelf_level === levelFilter);

    if (sortOrder === 'asc') {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortOrder === 'desc') {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    return filtered;
  }, [isK1, k1DisplayedProducts, categoryProducts, levelFilter, sortOrder]);

  useEffect(() => {
    if (highlightProductId) {
      const idx = displayedProducts.findIndex((p) => (p.id || p.name) === highlightProductId);
      if (idx >= LIST_PAGE_SIZE) {
        setVisibleCount(idx + 8);
        return;
      }
    }
    setVisibleCount(LIST_PAGE_SIZE);
  }, [item, selectedCategory, levelFilter, k1DoorFilter, k1TierFilter, k1Search, sortOrder, highlightProductId, displayedProducts]);

  const paginatedProducts = useMemo(
    () => displayedProducts.slice(0, visibleCount),
    [displayedProducts, visibleCount]
  );
  const hasMoreProducts = visibleCount < displayedProducts.length;

  useEffect(() => {
    if (!hasMoreProducts) return;
    const el = loadMoreRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(displayedProducts.length, prev + LIST_PAGE_SIZE));
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreProducts, displayedProducts.length]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(c.productId, c.qty);
    }
    return map;
  }, [cart]);

  if (!item) return null;

  const totalCartItems = cart.reduce((sum, c) => sum + c.qty, 0);
  const totalCartBaht = cart.reduce((sum, c) => sum + c.price * c.qty, 0);
  const isK1Searching = isK1 && k1Search.trim().length > 0;
  const anyDoorOpen = Boolean(fridgeDoors && (fridgeDoors[1] || fridgeDoors[2] || fridgeDoors[3]));
  const allDoorsOpen = Boolean(fridgeDoors && fridgeDoors[1] && fridgeDoors[2] && fridgeDoors[3]);

  return (
    <aside
      className={`fixed right-3 top-16 bottom-4 sm:bottom-5 z-30 ${
        isK1 ? 'w-[min(460px,calc(100vw-24px))]' : 'w-[min(430px,calc(100vw-24px))]'
      } flex flex-col rounded-2xl bg-[#FAF6F0] border-3 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden`}
      role="dialog"
      aria-label={`สินค้าเชลฟ์ ${item.code}`}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-white border-b border-[#eadbc8] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          {!isK1 && selectedCategory ? (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setLevelFilter('all');
                setSortOrder('default');
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#5FB894] hover:underline mb-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับไปเลือกหมวดหมู่ในเชลฟ์ {item.code}
            </button>
          ) : (
            <div className="text-xs font-semibold text-[#7a6252] mb-0.5 tabular-nums">
              {isK1
                ? `โซนเครื่องดื่มแช่เย็น · 3 บาน · 5 ชั้น/บาน · ${visibleZoneProducts.length} รายการ`
                : `เชลฟ์ ${item.code} · ${visibleZoneProducts.length} รายการ`}
            </div>
          )}
          <h2 className="text-base font-bold text-[#4a3a30] truncate">
            {isK1
              ? 'K1 - ตู้แช่เครื่องดื่ม'
              : selectedCategory
              ? selectedCategory === '__ALL__'
                ? `สินค้าทั้งหมดในเชลฟ์ ${item.code}`
                : selectedCategory
              : item.name || `เชลฟ์ ${item.code}`}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onGoTo3DOverview && (
            <button
              type="button"
              onClick={onGoTo3DOverview}
              className="h-8 px-2.5 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-[11px] font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
              aria-label="กลับไปยังหน้าภาพรวมร้าน 3D"
            >
              🗺️ ดูภาพรวมร้าน (3D)
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างเชลฟ์"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* K1 3-Door View */}
      {isK1 ? (
        <>
          <div className="px-3.5 pt-2.5 pb-2 bg-[#FAF6F0] border-b border-[#eadbc8] space-y-2 shrink-0">
            {/* 4 Mint & Cream Door Switcher Tabs */}
            <div
              className="grid grid-cols-2 gap-1.5"
              role="tablist"
              aria-label="เลือกบานประตูตู้แช่ K1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={k1DoorFilter === 'all' && !isK1Searching}
                onClick={() => {
                  setK1DoorFilter('all');
                  setK1TierFilter('all');
                  setK1Search('');
                }}
                className={`text-left px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition-colors cursor-pointer tabular-nums leading-snug ${
                  k1DoorFilter === 'all' && !isK1Searching
                    ? 'bg-[#5FB894] text-white border-[#4da683] shadow-xs'
                    : 'bg-white text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894] hover:bg-[#eef9f3]'
                }`}
              >
                ทั้งหมด ({visibleZoneProducts.length})
              </button>
              {K1_DOORS.map((doorMeta) => {
                const isActive = k1DoorFilter === doorMeta.door && !isK1Searching;
                return (
                  <button
                    key={doorMeta.door}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setK1DoorFilter(doorMeta.door);
                      setK1TierFilter('all');
                      setK1Search('');
                      onSetFridgeDoorOpen?.(doorMeta.door, true);
                    }}
                    className={`text-left px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition-colors cursor-pointer tabular-nums leading-snug ${
                      isActive
                        ? 'bg-[#5FB894] text-white border-[#4da683] shadow-xs'
                        : 'bg-white text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894] hover:bg-[#eef9f3]'
                    }`}
                  >
                    {doorMeta.label} ({k1DoorCounts[doorMeta.door]})
                  </button>
                );
              })}
            </div>

            {/* Real 3D Door Open/Close Controls */}
            {fridgeDoors && onToggleFridgeDoor && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {K1_DOORS.map((doorMeta) => {
                  const isOpen = fridgeDoors[doorMeta.door];
                  return (
                    <button
                      key={doorMeta.door}
                      type="button"
                      onClick={() => {
                        onToggleFridgeDoor(doorMeta.door);
                        if (!isOpen) {
                          setK1DoorFilter(doorMeta.door);
                          setK1TierFilter('all');
                          setK1Search('');
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isOpen
                          ? 'bg-[#eaf8f1] text-[#1f6b4e] border-[#5FB894]'
                          : 'bg-white text-[#6b4f3f] border-[#e2d2be] hover:border-[#5FB894]'
                      }`}
                    >
                      {isOpen ? (
                        <DoorOpen className="w-3.5 h-3.5 text-[#2f8b67]" />
                      ) : (
                        <DoorClosed className="w-3.5 h-3.5 text-[#8a7160]" />
                      )}
                      {isOpen ? `ปิดบาน ${doorMeta.door}` : `เปิดบาน ${doorMeta.door}`}
                    </button>
                  );
                })}
                {onSetAllFridgeDoorsOpen && (
                  <button
                    type="button"
                    onClick={() => onSetAllFridgeDoorsOpen(!allDoorsOpen)}
                    className={`ml-auto px-2 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      anyDoorOpen
                        ? 'bg-[#fff3ed] text-[#b84c25] border-[#e8bba6] hover:bg-[#fde8dd]'
                        : 'bg-[#eef9f3] text-[#1f6b4e] border-[#b4e0cb] hover:bg-[#dff4ea]'
                    }`}
                  >
                    {allDoorsOpen ? 'ปิดทั้ง 3 บาน' : 'เปิดทั้ง 3 บาน'}
                  </button>
                )}
              </div>
            )}

            {/* 5-Shelf Tier Filter Strip (ทุกชั้น + ชั้น 1-5) */}
            {!isK1Searching && (
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#efe6da] overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setK1TierFilter('all')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                    k1TierFilter === 'all'
                      ? 'bg-[#5FB894] text-white shadow-xs'
                      : 'text-[#6b4f3f] hover:text-[#4a3a30]'
                  }`}
                >
                  ทุกชั้น ({k1DoorScopedProducts.length})
                </button>
                {K1_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setK1TierFilter(tier)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                      k1TierFilter === tier
                        ? 'bg-[#5FB894] text-white shadow-xs'
                        : 'text-[#6b4f3f] hover:text-[#4a3a30]'
                    }`}
                  >
                    ชั้น {tier} ({k1TierCounts[tier]})
                  </button>
                ))}
              </div>
            )}

            {/* Cross-door Search Input + Price Sort */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 flex items-center bg-white border border-[#dccab5] focus-within:border-[#5FB894] rounded-xl transition-colors">
                <Search className="w-3.5 h-3.5 text-[#7a6252] ml-2.5 shrink-0" />
                <input
                  type="text"
                  value={k1Search}
                  onChange={(e) => setK1Search(e.target.value)}
                  placeholder="ค้นหาชื่อ หรือบาร์โค้ดข้ามทุกบาน..."
                  className="w-full py-1.5 pl-1.5 pr-7 text-xs bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none"
                  aria-label="ค้นหาเครื่องดื่มในตู้แช่ K1"
                />
                {k1Search && (
                  <button
                    type="button"
                    onClick={() => setK1Search('')}
                    className="absolute right-1.5 p-1 text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
                    aria-label="ล้างคำค้นหา"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'default' : 'asc'))}
                className={`inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortOrder === 'asc'
                    ? 'bg-[#D96B43] text-white border-[#D96B43]'
                    : 'bg-white text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                }`}
                title="เรียงราคาต่ำไปสูง"
              >
                <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                ต่ำ→สูง
              </button>
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'default' : 'desc'))}
                className={`inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortOrder === 'desc'
                    ? 'bg-[#D96B43] text-white border-[#D96B43]'
                    : 'bg-white text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                }`}
                title="เรียงราคาสูงไปต่ำ"
              >
                <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                สูง→ต่ำ
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#7a6252] tabular-nums">
              <span>
                {isK1Searching
                  ? `ค้นหาข้ามทุกบาน · พบ ${displayedProducts.length} รายการ`
                  : `แสดง ${displayedProducts.length} รายการ`}
              </span>
              {displayedProducts.length > 4 && (
                <span className="text-[#5FB894] font-semibold">↕ เลื่อนลงเพื่อดูรายการเพิ่มเติม</span>
              )}
            </div>
          </div>

          {/* K1 Scrollable Product List */}
          <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-3 space-y-2">
            {displayedProducts.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#8a7160]">
                {isK1Searching
                  ? `ไม่พบสินค้าที่ตรงกับ "${k1Search}" ในตู้แช่ K1`
                  : k1TierFilter !== 'all'
                  ? `ยังไม่มีสินค้าในชั้น ${k1TierFilter} ของบานนี้`
                  : 'ยังไม่มีสินค้าในบานประตูนี้'}
              </div>
            ) : (
              <>
                {paginatedProducts.map((p) => {
                  const pid = p.id || p.name;
                  const isHighlighted = Boolean(highlightProductId && pid === highlightProductId);
                  const inCartQty = cartQtyMap.get(pid) || 0;
                  const isFav = Boolean(memberFavs && p.id && memberFavs.includes(p.id));
                  const outOfStock = stockCountingEnabled && (p.stock ?? 0) <= 0;
                  const doorNum = getK1DoorNumber(p);
                  const tierNum = getK1TierNumber(p);

                  return (
                    <div
                      key={pid}
                      ref={isHighlighted ? highlightRowRef : undefined}
                      className={`p-3 rounded-xl border transition-colors ${
                        isHighlighted
                          ? 'bg-[#eaf8f1] border-[#5FB894]'
                          : 'bg-white border-[#e8d9c7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        {p.image_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(p)}
                            className="w-12 h-12 rounded-lg overflow-hidden border border-[#eadbc8] shrink-0 bg-[#FAF6F0] cursor-pointer hover:border-[#5FB894] active:scale-95 transition select-none"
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
                          <div className="flex items-start gap-1.5">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 mt-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap shrink-0 ${K1_DOOR_BADGE_STYLES[doorNum]}`}
                            >
                              บาน {doorNum}
                            </span>
                            <div className="text-sm font-bold text-[#4a3a30] leading-snug">
                              {p.name}
                            </div>
                          </div>
                          <div className="text-xs text-[#7a6252] mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="font-semibold text-[#5FB894]">ชั้น {tierNum}</span>
                            <span aria-hidden="true">·</span>
                            <span>{K1_DOORS[doorNum - 1].label}</span>
                            {p.barcode && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[11px] text-[#8a7160] tabular-nums">
                                  {p.barcode}
                                </span>
                              </>
                            )}
                            {stockCountingEnabled && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    outOfStock ? 'text-[#c9413b] font-bold' : 'text-[#2f8b67] font-semibold'
                                  }
                                >
                                  {outOfStock
                                    ? 'หมดชั่วคราว'
                                    : `คงเหลือ ${(p.stock ?? 0).toLocaleString()} ชิ้น`}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-bold text-[#D96B43] tabular-nums whitespace-nowrap">
                            {p.price.toLocaleString()} บาท
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#f3eae0]">
                        <div>
                          {memberFavs && p.id && (
                            <button
                              type="button"
                              onClick={() => onToggleFav(p.id!)}
                              className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                                isFav
                                  ? 'text-[#d94862] bg-[#fff0f3]'
                                  : 'text-[#8a7160] hover:bg-[#f6efe7]'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                              {isFav ? 'ถูกใจแล้ว' : 'บันทึก'}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onAddToCart(p, item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          ใส่ตะกร้า{inCartQty > 0 ? ` (${inCartQty})` : ''}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {hasMoreProducts && (
                  <div ref={loadMoreRef} className="pt-1 pb-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) =>
                          Math.min(displayedProducts.length, prev + LIST_PAGE_SIZE)
                        )
                      }
                      className="px-4 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer tabular-nums"
                    >
                      โหลดเพิ่ม ({paginatedProducts.length}/{displayedProducts.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      ) : !selectedCategory ? (
        /* Step 1: Category Selector (Non-K1 shelves) */
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#6b4f3f]">
              เลือกหมวดหมู่สินค้าบนเชลฟ์ {item.code}
            </p>
            {visibleZoneProducts.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCategory('__ALL__')}
                className="text-xs font-bold text-[#D96B43] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                ดูรวมทั้งหมด ({visibleZoneProducts.length})
              </button>
            )}
          </div>

          <div className="space-y-2">
            {categories.map((cat) => {
              const count = visibleZoneProducts.filter(
                (p) => (p.category || 'สินค้าทั่วไป') === cat
              ).length;
              const minPrice = visibleZoneProducts
                .filter((p) => (p.category || 'สินค้าทั่วไป') === cat && p.price > 0)
                .reduce((min, p) => Math.min(min, p.price), Infinity);

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setLevelFilter('all');
                  }}
                  className="w-full text-left px-4 py-3.5 rounded-xl bg-white border border-[#e5d5c1] hover:border-[#5FB894] hover:bg-[#f4fbf7] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#4a3a30] truncate">{cat}</div>
                    <div className="text-xs text-[#7a6252] mt-0.5 tabular-nums">
                      {count > 0 ? (
                        <>
                          {count} รายการ
                          {Number.isFinite(minPrice) && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              เริ่มต้น {minPrice.toLocaleString()} บาท
                            </>
                          )}
                        </>
                      ) : (
                        'ยังไม่มีรายการสินค้า'
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#5FB894] whitespace-nowrap shrink-0">
                    ดูราคา →
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Step 2: Product List (Default = ทั้งหมด + Level 1-4 Tabs + Price Sort) */
        <>
          <div className="px-4 pt-3 pb-2.5 bg-[#FAF6F0] border-b border-[#eadbc8] space-y-2.5 shrink-0">
            {/* Level filter tabs: ทั้งหมด (default) + ชั้น 1-4 */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#efe6da] overflow-x-auto">
              <button
                type="button"
                onClick={() => setLevelFilter('all')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  levelFilter === 'all'
                    ? 'bg-[#5FB894] text-white shadow-xs'
                    : 'text-[#6b4f3f] hover:text-[#4a3a30]'
                }`}
              >
                ทั้งหมด ({categoryProducts.length})
              </button>
              {([1, 2, 3, 4] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevelFilter(lv)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    levelFilter === lv
                      ? 'bg-[#5FB894] text-white shadow-xs'
                      : 'text-[#6b4f3f] hover:text-[#4a3a30]'
                  }`}
                >
                  ชั้น {lv}
                  {levelCounts[lv] > 0 ? ` (${levelCounts[lv]})` : ''}
                </button>
              ))}
            </div>

            {/* Price sort buttons */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#7a6252] tabular-nums">
                แสดง {displayedProducts.length} รายการ
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'default' : 'asc'))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sortOrder === 'asc'
                      ? 'bg-[#D96B43] text-white border-[#D96B43]'
                      : 'bg-white text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                  }`}
                >
                  <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                  ต่ำ → สูง
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'default' : 'desc'))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sortOrder === 'desc'
                      ? 'bg-[#D96B43] text-white border-[#D96B43]'
                      : 'bg-white text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                  }`}
                >
                  <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                  สูง → ต่ำ
                </button>
              </div>
            </div>
          </div>

          {/* Product list */}
          <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-3 space-y-2">
            {displayedProducts.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#8a7160]">
                {levelFilter === 'all'
                  ? 'ยังไม่มีสินค้าในหมวดหมู่นี้'
                  : `ยังไม่มีสินค้าในชั้น ${levelFilter} ของหมวดนี้`}
              </div>
            ) : (
              <>
                {paginatedProducts.map((p) => {
                  const pid = p.id || p.name;
                  const isHighlighted = Boolean(highlightProductId && pid === highlightProductId);
                  const inCartQty = cartQtyMap.get(pid) || 0;
                  const isFav = Boolean(memberFavs && p.id && memberFavs.includes(p.id));
                  const outOfStock = stockCountingEnabled && (p.stock ?? 0) <= 0;

                  return (
                    <div
                      key={pid}
                      ref={isHighlighted ? highlightRowRef : undefined}
                      className={`p-3 rounded-xl border transition-colors ${
                        isHighlighted
                          ? 'bg-[#eaf8f1] border-[#5FB894]'
                          : 'bg-white border-[#e8d9c7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        {p.image_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(p)}
                            className="w-12 h-12 rounded-lg overflow-hidden border border-[#eadbc8] shrink-0 bg-[#FAF6F0] cursor-pointer hover:border-[#5FB894] active:scale-95 transition select-none"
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
                          <div className="text-sm font-bold text-[#4a3a30] leading-snug">
                            {p.name}
                          </div>
                          <div className="text-xs text-[#7a6252] mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span>
                              {p.shelf_level ? `ชั้น ${p.shelf_level}` : 'ไม่ได้ระบุชั้น'}
                            </span>
                            {p.size && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{p.size}</span>
                              </>
                            )}
                            {selectedCategory === '__ALL__' && p.category && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{p.category}</span>
                              </>
                            )}
                            {stockCountingEnabled && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    outOfStock ? 'text-[#c9413b] font-bold' : 'text-[#2f8b67] font-semibold'
                                  }
                                >
                                  {outOfStock
                                    ? 'หมดชั่วคราว'
                                    : `คงเหลือ ${(p.stock ?? 0).toLocaleString()} ชิ้น`}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-bold text-[#D96B43] tabular-nums whitespace-nowrap">
                            {p.price.toLocaleString()} บาท
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#f3eae0]">
                        <div>
                          {memberFavs && p.id && (
                            <button
                              type="button"
                              onClick={() => onToggleFav(p.id!)}
                              className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                                isFav
                                  ? 'text-[#d94862] bg-[#fff0f3]'
                                  : 'text-[#8a7160] hover:bg-[#f6efe7]'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                              {isFav ? 'ถูกใจแล้ว' : 'บันทึก'}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onAddToCart(p, item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          ใส่ตะกร้า{inCartQty > 0 ? ` (${inCartQty})` : ''}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {hasMoreProducts && (
                  <div ref={loadMoreRef} className="pt-1 pb-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) =>
                          Math.min(displayedProducts.length, prev + LIST_PAGE_SIZE)
                        )
                      }
                      className="px-4 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer tabular-nums"
                    >
                      โหลดเพิ่ม ({paginatedProducts.length}/{displayedProducts.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Footer quick link to price-estimator cart */}
      {totalCartItems > 0 && (
        <div className="px-4 py-2.5 bg-white border-t border-[#eadbc8] flex items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-[#6b4f3f] tabular-nums">
            ในตะกร้าทดราคา <strong className="text-[#4a3a30]">{totalCartItems} ชิ้น</strong> ·{' '}
            <strong className="text-[#D96B43]">{totalCartBaht.toLocaleString()} บาท</strong>
          </div>
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBasket className="w-3.5 h-3.5" />
            ดูตะกร้า
          </button>
        </div>
      )}

      {/* Protected product photo preview modal (clickable wrapper/close, image itself cannot be dragged or long-press saved) */}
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
    </aside>
  );
}
