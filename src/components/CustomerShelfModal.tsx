import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ArrowLeft, ArrowUpNarrowWide, Heart, Plus, ShoppingBasket, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import type { CartItem } from '../shop3d/catalogStore';
import { getCategoriesForShelf } from '../shop3d/catalogStore';

type SortOrder = 'default' | 'asc' | 'desc';
type LevelFilter = 'all' | 1 | 2 | 3 | 4;

interface CustomerShelfModalProps {
  item: ShopItem | null;
  initialCategory?: string;
  highlightProductId?: string;
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  cart: CartItem[];
  memberFavs: string[] | null;
  onAddToCart: (product: ShopProduct, shelfItem: ShopItem) => void;
  onToggleFav: (productId: string) => void;
  onOpenCart: () => void;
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
  onAddToCart,
  onToggleFav,
  onOpenCart,
  onClose,
}: CustomerShelfModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('default');
  const highlightRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!item) {
      setSelectedCategory(null);
      setLevelFilter('all');
      setSortOrder('default');
      return;
    }
    setSelectedCategory(initialCategory || null);
    setLevelFilter('all');
    setSortOrder('default');
  }, [item, initialCategory, highlightProductId]);

  useEffect(() => {
    if (highlightProductId && highlightRowRef.current) {
      highlightRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightProductId, selectedCategory]);

  const zoneCode = item?.code.toUpperCase() || '';

  const visibleZoneProducts = useMemo(() => {
    if (!zoneCode) return [];
    return products.filter((p) => p.zone.toUpperCase() === zoneCode && !p.hidden);
  }, [products, zoneCode]);

  const categories = useMemo(() => {
    if (!item) return [];
    return getCategoriesForShelf(item.code, item.name, products, customCategoriesMap, false);
  }, [item, products, customCategoriesMap]);

  const categoryProducts = useMemo(() => {
    if (!selectedCategory) return [];
    if (selectedCategory === '__ALL__') return visibleZoneProducts;
    return visibleZoneProducts.filter((p) => (p.category || 'สินค้าทั่วไป') === selectedCategory);
  }, [visibleZoneProducts, selectedCategory]);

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
  }, [categoryProducts, levelFilter, sortOrder]);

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

  return (
    <aside
      className="fixed right-3 top-16 bottom-16 sm:bottom-5 z-30 w-[min(430px,calc(100vw-24px))] flex flex-col rounded-2xl bg-[#FAF6F0] border-3 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden"
      role="dialog"
      aria-label={`สินค้าเชลฟ์ ${item.code}`}
    >
      {/* Header */}
      <div className="px-4 py-3.5 bg-white border-b border-[#eadbc8] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          {selectedCategory ? (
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
            <div className="text-xs font-semibold text-[#7a6252] mb-0.5">
              เชลฟ์ {item.code} · {visibleZoneProducts.length} รายการ
            </div>
          )}
          <h2 className="text-base font-bold text-[#4a3a30] truncate">
            {selectedCategory
              ? selectedCategory === '__ALL__'
                ? `สินค้าทั้งหมดในเชลฟ์ ${item.code}`
                : selectedCategory
              : item.name || `เชลฟ์ ${item.code}`}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
          aria-label="ปิดหน้าต่างเชลฟ์"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Step 1: Category Selector */}
      {!selectedCategory ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {displayedProducts.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#8a7160]">
                {levelFilter === 'all'
                  ? 'ยังไม่มีสินค้าในหมวดหมู่นี้'
                  : `ยังไม่มีสินค้าในชั้น ${levelFilter} ของหมวดนี้`}
              </div>
            ) : (
              displayedProducts.map((p) => {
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
              })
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
    </aside>
  );
}
