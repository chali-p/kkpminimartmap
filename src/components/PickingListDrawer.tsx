import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  QUICK_PRICE_FILTERS,
  buildStoreMapProducts,
  formatBahtTag,
  matchesStoreMapQuery,
  normalizeMainZone,
  resolveStoreMapZones,
} from '../shop3d/storeMapData';

interface PickingListDrawerProps {
  zoneCode: string | null;
  initialSearchQuery?: string;
  items: ShopItem[];
  products: ShopProduct[];
  checkedIds: Set<string>;
  onToggleCheck: (productId: string) => void;
  onResetTicks: () => void;
  onClose: () => void;
}

export function PickingListDrawer({
  zoneCode,
  initialSearchQuery = '',
  items,
  products,
  checkedIds,
  onToggleCheck,
  onResetTicks,
  onClose,
}: PickingListDrawerProps) {
  const [selectedPrice, setSelectedPrice] = useState<number | null>(null);
  const [applySearchFilter, setApplySearchFilter] = useState(false);

  const normalizedZone = zoneCode ? normalizeMainZone(zoneCode) : null;
  const trimmedSearch = initialSearchQuery.trim();

  useEffect(() => {
    setSelectedPrice(null);
    setApplySearchFilter(Boolean(trimmedSearch));
  }, [normalizedZone, trimmedSearch]);

  useEffect(() => {
    if (!normalizedZone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [normalizedZone, onClose]);

  const allMapProducts = useMemo(
    () => buildStoreMapProducts(products, false),
    [products]
  );

  const zones = useMemo(
    () => resolveStoreMapZones(items, allMapProducts),
    [items, allMapProducts]
  );

  const zoneDef = useMemo(() => {
    if (!normalizedZone) return null;
    return (
      zones.find((z) => z.code === normalizedZone) || {
        code: normalizedZone,
        title: `แถว ${normalizedZone}`,
        subtitle: 'สินค้าภายในล็อค',
        area: 'main' as const,
        accentBg: '#FAF7F2',
        accentBorder: '#E5DDD2',
        accentText: '#2D241E',
      }
    );
  }, [zones, normalizedZone]);

  const zoneAllProducts = useMemo(() => {
    if (!normalizedZone) return [];
    return allMapProducts
      .filter((p) => p.mainZone === normalizedZone)
      .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, 'th'));
  }, [allMapProducts, normalizedZone]);

  const subZoneCodes = useMemo(() => {
    if (!normalizedZone) return [];
    const set = new Set<string>();
    for (const p of zoneAllProducts) {
      if (p.zone && p.zone !== normalizedZone) set.add(p.zone);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [zoneAllProducts, normalizedZone]);

  const visibleProducts = useMemo(() => {
    return zoneAllProducts.filter((p) => {
      if (selectedPrice !== null && Math.abs(p.price - selectedPrice) >= 0.001) {
        return false;
      }
      if (applySearchFilter && trimmedSearch && !matchesStoreMapQuery(p, trimmedSearch)) {
        return false;
      }
      return true;
    });
  }, [zoneAllProducts, selectedPrice, applySearchFilter, trimmedSearch]);

  const pickedInVisible = useMemo(() => {
    let count = 0;
    for (const p of visibleProducts) {
      if (checkedIds.has(p.id)) count++;
    }
    return count;
  }, [visibleProducts, checkedIds]);

  const totalPickedStore = useMemo(() => {
    let count = 0;
    for (const p of allMapProducts) {
      if (checkedIds.has(p.id)) count++;
    }
    return count;
  }, [allMapProducts, checkedIds]);

  if (!normalizedZone || !zoneDef) return null;

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none flex items-end sm:items-center sm:justify-end"
      role="dialog"
      aria-modal="false"
      aria-label={`รายการหยิบของ ${zoneDef.title}`}
    >
      {/* Subtle tap-outside scrim on mobile so 3D scene remains gently visible above */}
      <div
        className="fixed inset-0 bg-[#2D241E]/25 sm:bg-transparent pointer-events-auto"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 pointer-events-auto w-full sm:w-[430px] max-h-[82vh] sm:max-h-[86vh] sm:mr-4 sm:mb-4 sm:mt-16 rounded-t-3xl sm:rounded-3xl bg-[#FAF7F2] border-t-2 sm:border-2 border-[#5FB894] shadow-2xl flex flex-col overflow-hidden text-[#2D241E]">
        {/* Mobile grab handle */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden bg-white">
          <div className="w-10 h-1 rounded-full bg-[#DDD3C6]" />
        </div>

        {/* Drawer Header */}
        <header className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 bg-white border-b border-[#EAE2D7] shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-baseline gap-3 min-w-0">
              <span className="text-3xl sm:text-4xl font-black tracking-tight text-[#247A58] leading-none shrink-0">
                {zoneDef.code}
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#2D241E] truncate">
                  {zoneDef.title} · {zoneDef.subtitle}
                </h2>
                <p className="text-xs text-[#7D6C5F] truncate mt-0.5">
                  เรียงราคาจากน้อยไปมาก
                  {subZoneCodes.length > 0 ? ` · รวม ${subZoneCodes.join(', ')}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl border border-[#E5DDD2] bg-[#FAF7F2] hover:bg-[#F1EAE0] flex items-center justify-center text-[#4A3A30] shrink-0 cursor-pointer"
              aria-label="ปิดรายการหยิบของ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Single-tap Quick Price Filters */}
          <div
            className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
            role="tablist"
            aria-label="ปุ่มกรองราคาด่วน"
          >
            {QUICK_PRICE_FILTERS.map((opt) => {
              const active = selectedPrice === opt.price;
              return (
                <button
                  key={opt.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedPrice(opt.price)}
                  className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#247A58] text-white'
                      : 'bg-[#FAF7F2] border border-[#DDD3C6] text-[#3D2E25] hover:border-[#247A58] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {applySearchFilter && trimmedSearch && (
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#78685B]">
              <span>
                กรองคำค้นหา &ldquo;<strong className="text-[#C8552D]">{trimmedSearch}</strong>&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setApplySearchFilter(false)}
                className="font-bold text-[#247A58] underline underline-offset-2 cursor-pointer"
              >
                แสดงทั้งหมดใน{zoneDef.title}
              </button>
            </div>
          )}
        </header>

        {/* Clean Picking List Items */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll px-3.5 sm:px-4 py-3">
          {visibleProducts.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <p className="text-sm font-bold text-[#5A4638]">
                ไม่พบสินค้าในเงื่อนไขราคานี้
              </p>
              {(selectedPrice !== null || applySearchFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPrice(null);
                    setApplySearchFilter(false);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#247A58] text-white text-xs sm:text-sm font-bold hover:brightness-95 cursor-pointer"
                >
                  แสดงทั้งหมดใน{zoneDef.title}
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-2" aria-label={`รายการหยิบของ ${zoneDef.title}`}>
              {visibleProducts.map((product) => {
                const isPicked = checkedIds.has(product.id);
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => onToggleCheck(product.id)}
                      aria-pressed={isPicked}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                        isPicked
                          ? 'bg-[#F3EEE7] border-[#E5DDD2]'
                          : 'bg-white border-[#E5DDD2] hover:border-[#247A58]'
                      }`}
                    >
                      {/* 1. Large Left Checkbox */}
                      <span
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isPicked
                            ? 'bg-[#247A58] text-white'
                            : 'bg-[#FAF7F2] border-2 border-[#CFC3B4] text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-6 h-6 stroke-[3]" />
                      </span>

                      {/* 2. Product Name (Bold) */}
                      <span
                        className={`flex-1 min-w-0 text-[15px] font-bold leading-snug break-words ${
                          isPicked
                            ? 'text-[#9A897C] line-through decoration-[#9A897C]/70'
                            : 'text-[#2D241E]'
                        }`}
                      >
                        {product.name}
                      </span>

                      {/* 3. Large Prominent Price on Right */}
                      <span
                        className={`shrink-0 text-xl font-black tabular-nums tracking-tight pl-1.5 ${
                          isPicked ? 'text-[#B2A295]' : 'text-[#C8552D]'
                        }`}
                      >
                        {formatBahtTag(product.price)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Sticky Bottom Summary & Reset Bar */}
        <footer className="px-4 sm:px-5 py-3 bg-white border-t border-[#EAE2D7] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-black text-[#2D241E] tabular-nums">
              หยิบแล้ว{' '}
              <span className="text-[#247A58]">{pickedInVisible}</span> /{' '}
              {visibleProducts.length} รายการ
            </div>
            {totalPickedStore > pickedInVisible && (
              <div className="text-[11px] text-[#7D6C5F] tabular-nums">
                รวมทั้งร้าน {totalPickedStore} รายการ
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onResetTicks}
            disabled={totalPickedStore === 0}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-[#DDD3C6] bg-[#FAF7F2] hover:bg-[#F1EAE0] disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-[#4A3A30] shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>รีเซ็ตการติ๊ก</span>
          </button>
        </footer>
      </aside>
    </div>
  );
}
