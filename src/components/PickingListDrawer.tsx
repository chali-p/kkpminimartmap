import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus, RotateCcw, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  QUICK_PRICE_FILTERS,
  buildStoreMapProducts,
  formatBahtTag,
  matchesStoreMapQuery,
  normalizeMainZone,
  resolveStoreMapZones,
} from '../shop3d/storeMapData';

export interface QuickAddBalloonProductInput {
  mainZone: string;
  subZone?: string;
  name: string;
  price: number;
  barcode?: string;
}

interface PickingListDrawerProps {
  zoneCode: string | null;
  initialSearchQuery?: string;
  items: ShopItem[];
  products: ShopProduct[];
  checkedIds: Set<string>;
  isStaffMode?: boolean;
  onQuickAddProduct?: (payload: QuickAddBalloonProductInput) => Promise<void>;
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
  isStaffMode = false,
  onQuickAddProduct,
  onToggleCheck,
  onResetTicks,
  onClose,
}: PickingListDrawerProps) {
  const [selectedPrice, setSelectedPrice] = useState<number | null>(null);
  const [applySearchFilter, setApplySearchFilter] = useState(false);

  // Staff-only Quick Add form state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftSubZone, setDraftSubZone] = useState('');
  const [isSavingQuickAdd, setIsSavingQuickAdd] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [quickAddSuccessMsg, setQuickAddSuccessMsg] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedZone = zoneCode ? normalizeMainZone(zoneCode) : null;
  const trimmedSearch = initialSearchQuery.trim();
  const canStaffQuickAdd = Boolean(isStaffMode && onQuickAddProduct);

  useEffect(() => {
    setSelectedPrice(null);
    setApplySearchFilter(Boolean(trimmedSearch));
    setQuickAddOpen(false);
    setDraftName('');
    setDraftPrice('');
    setDraftBarcode('');
    setDraftSubZone('');
    setQuickAddError(null);
    setQuickAddSuccessMsg(null);
  }, [normalizedZone, trimmedSearch]);

  // Close Quick Add form immediately if user leaves Staff Mode
  useEffect(() => {
    if (!canStaffQuickAdd) {
      setQuickAddOpen(false);
      setQuickAddError(null);
    }
  }, [canStaffQuickAdd]);

  useEffect(() => {
    if (!quickAddOpen) return;
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [quickAddOpen]);

  useEffect(() => {
    if (!normalizedZone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickAddOpen && !isSavingQuickAdd) {
          setQuickAddOpen(false);
          setQuickAddError(null);
        } else if (!isSavingQuickAdd) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [normalizedZone, quickAddOpen, isSavingQuickAdd, onClose]);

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

  // Gather sub-shelf codes (e.g. A1, A2, A3) from both 3D layout items and existing products
  const subZoneCodes = useMemo(() => {
    if (!normalizedZone) return [];
    const set = new Set<string>();
    for (const it of items) {
      const code = (it.code || '').trim().toUpperCase();
      if (!code || code === normalizedZone) continue;
      if (normalizeMainZone(code) === normalizedZone) {
        set.add(code);
      }
    }
    for (const p of zoneAllProducts) {
      if (p.zone && p.zone !== normalizedZone) set.add(p.zone);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [items, zoneAllProducts, normalizedZone]);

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

  const handleOpenQuickAdd = () => {
    setQuickAddError(null);
    setQuickAddSuccessMsg(null);
    setQuickAddOpen(true);
  };

  const handleSubmitQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canStaffQuickAdd || !onQuickAddProduct || isSavingQuickAdd) return;

    const cleanName = draftName.trim();
    if (!cleanName) {
      setQuickAddError('กรุณากรอกชื่อสินค้า');
      nameInputRef.current?.focus();
      return;
    }

    const parsedPrice = Number(draftPrice.replace(/,/g, '').trim());
    if (!draftPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setQuickAddError('กรุณากรอกราคาเป็นตัวเลขที่ถูกต้อง');
      return;
    }

    const cleanSubZone = draftSubZone.trim().toUpperCase();
    const cleanBarcode = draftBarcode.trim();

    setIsSavingQuickAdd(true);
    setQuickAddError(null);
    try {
      await onQuickAddProduct({
        mainZone: zoneDef.code,
        subZone: cleanSubZone || undefined,
        name: cleanName,
        price: parsedPrice,
        barcode: cleanBarcode || undefined,
      });

      // Reset price/search filter if it would hide the newly added item
      if (selectedPrice !== null && Math.abs(parsedPrice - selectedPrice) >= 0.001) {
        setSelectedPrice(null);
      }
      if (applySearchFilter) {
        setApplySearchFilter(false);
      }

      setDraftName('');
      setDraftPrice('');
      setDraftBarcode('');
      setQuickAddOpen(false);
      setQuickAddSuccessMsg(
        `เพิ่ม "${cleanName}" (${formatBahtTag(parsedPrice)}) ในโซน ${cleanSubZone || zoneDef.code} แล้ว`
      );
    } catch (err) {
      setQuickAddError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกสินค้าได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsSavingQuickAdd(false);
    }
  };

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
        onClick={() => {
          if (!isSavingQuickAdd) onClose();
        }}
        aria-hidden="true"
      />

      <aside className="relative z-10 pointer-events-auto w-full sm:w-[430px] max-h-[84vh] sm:max-h-[88vh] sm:mr-4 sm:mb-4 sm:mt-16 rounded-t-3xl sm:rounded-3xl bg-[#FAF7F2] border-t-2 sm:border-2 border-[#5FB894] shadow-2xl flex flex-col overflow-hidden text-[#2D241E]">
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
              disabled={isSavingQuickAdd}
              onClick={onClose}
              className="w-10 h-10 rounded-xl border border-[#E5DDD2] bg-[#FAF7F2] hover:bg-[#F1EAE0] disabled:opacity-45 flex items-center justify-center text-[#4A3A30] shrink-0 cursor-pointer"
              aria-label="ปิดรายการหยิบของ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Staff-Only Primary Quick Add Trigger */}
          {canStaffQuickAdd && (
            <div className="mt-3">
              {!quickAddOpen ? (
                <button
                  type="button"
                  onClick={handleOpenQuickAdd}
                  className="w-full h-11 px-4 rounded-xl bg-[#247A58] hover:bg-[#1d6649] active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.8]" />
                  <span>เพิ่มสินค้าในโซน {zoneDef.code}</span>
                </button>
              ) : (
                <form
                  onSubmit={(e) => void handleSubmitQuickAdd(e)}
                  className="p-3.5 rounded-2xl bg-[#FAF7F2] border-2 border-[#5FB894] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#1f6b4e]">
                        เพิ่มสินค้าด่วน
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-[#e6f6ee] border border-[#b4e0cb] text-[11px] font-black text-[#1f6b4e]">
                        โซน: {zoneDef.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isSavingQuickAdd}
                      onClick={() => {
                        setQuickAddOpen(false);
                        setQuickAddError(null);
                      }}
                      className="text-xs font-bold text-[#7D6C5F] hover:text-[#2D241E] cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </div>

                  {/* Product Name */}
                  <div>
                    <label
                      htmlFor="balloon-quick-add-name"
                      className="block text-[11px] font-bold text-[#5A4638] mb-1"
                    >
                      ชื่อสินค้า <span className="text-[#d92d20]">*</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      id="balloon-quick-add-name"
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="เช่น เลย์รสดั้งเดิม 20 บาท"
                      disabled={isSavingQuickAdd}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#D8C7B4] focus:border-[#247A58] text-sm font-semibold text-[#2D241E] placeholder:text-[#A49385] focus:outline-none"
                    />
                  </div>

                  {/* Price & Barcode */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="balloon-quick-add-price"
                        className="block text-[11px] font-bold text-[#5A4638] mb-1"
                      >
                        ราคา (บาท) <span className="text-[#d92d20]">*</span>
                      </label>
                      <input
                        id="balloon-quick-add-price"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={draftPrice}
                        onChange={(e) => setDraftPrice(e.target.value)}
                        placeholder="เช่น 20"
                        disabled={isSavingQuickAdd}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#D8C7B4] focus:border-[#247A58] text-sm font-bold text-[#C8552D] placeholder:text-[#A49385] tabular-nums focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="balloon-quick-add-barcode"
                        className="block text-[11px] font-bold text-[#5A4638] mb-1"
                      >
                        บาร์โค้ด <span className="font-normal text-[#8E7C6E]">(ถ้ามี)</span>
                      </label>
                      <input
                        id="balloon-quick-add-barcode"
                        type="text"
                        inputMode="numeric"
                        value={draftBarcode}
                        onChange={(e) => setDraftBarcode(e.target.value)}
                        placeholder="885..."
                        disabled={isSavingQuickAdd}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#D8C7B4] focus:border-[#247A58] text-sm font-mono text-[#2D241E] placeholder:text-[#A49385] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Optional Sub-Zone */}
                  <div>
                    <label
                      htmlFor="balloon-quick-add-subzone"
                      className="block text-[11px] font-bold text-[#5A4638] mb-1"
                    >
                      ตำแหน่งย่อย{' '}
                      <span className="font-normal text-[#8E7C6E]">
                        (ไม่บังคับ — เว้นว่างจะบันทึกเป็น {zoneDef.code})
                      </span>
                    </label>
                    <input
                      id="balloon-quick-add-subzone"
                      type="text"
                      value={draftSubZone}
                      onChange={(e) => setDraftSubZone(e.target.value)}
                      placeholder={
                        subZoneCodes.length > 0
                          ? `เช่น ${subZoneCodes.slice(0, 2).join(', ')} หรือเว้นว่างได้`
                          : `เว้นว่างเพื่อใช้โซน ${zoneDef.code}`
                      }
                      disabled={isSavingQuickAdd}
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8C7B4] focus:border-[#247A58] text-xs font-semibold text-[#2D241E] placeholder:text-[#A49385] focus:outline-none"
                    />
                    {subZoneCodes.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={isSavingQuickAdd}
                          onClick={() => setDraftSubZone('')}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            !draftSubZone.trim()
                              ? 'bg-[#247A58] text-white border-[#247A58]'
                              : 'bg-white text-[#5A4638] border-[#DDD3C6] hover:border-[#247A58]'
                          }`}
                        >
                          {zoneDef.code} (หลัก)
                        </button>
                        {subZoneCodes.map((code) => {
                          const active = draftSubZone.trim().toUpperCase() === code;
                          return (
                            <button
                              key={code}
                              type="button"
                              disabled={isSavingQuickAdd}
                              onClick={() => setDraftSubZone(code)}
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                active
                                  ? 'bg-[#247A58] text-white border-[#247A58]'
                                  : 'bg-white text-[#5A4638] border-[#DDD3C6] hover:border-[#247A58]'
                              }`}
                            >
                              {code}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {quickAddError && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#fee4e2] border border-[#f3b6b2] text-xs font-semibold text-[#912018]">
                      {quickAddError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={isSavingQuickAdd}
                      onClick={() => {
                        setQuickAddOpen(false);
                        setQuickAddError(null);
                      }}
                      className="h-9 px-3.5 rounded-xl bg-white border border-[#DDD3C6] text-xs font-bold text-[#5A4638] hover:bg-[#F3ECE2] disabled:opacity-45 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingQuickAdd}
                      className="h-9 px-4 rounded-xl bg-[#247A58] hover:bg-[#1d6649] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-55 cursor-pointer"
                    >
                      {isSavingQuickAdd ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>กำลังบันทึก...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                          <span>บันทึก</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {quickAddSuccessMsg && !quickAddOpen && (
                <div className="mt-2 px-3 py-1.5 rounded-xl bg-[#eefaf4] border border-[#b4e0cb] flex items-center justify-between gap-2 text-xs font-semibold text-[#1f6b4e]">
                  <span className="truncate">{quickAddSuccessMsg}</span>
                  <button
                    type="button"
                    onClick={() => setQuickAddSuccessMsg(null)}
                    className="p-0.5 text-[#1f6b4e]/70 hover:text-[#1f6b4e] shrink-0 cursor-pointer"
                    aria-label="ปิดข้อความแจ้งเตือน"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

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
                {zoneAllProducts.length === 0
                  ? `ยังไม่มีรายการสินค้าในโซน ${zoneDef.code}`
                  : 'ไม่พบสินค้าในเงื่อนไขราคานี้'}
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
              {canStaffQuickAdd && zoneAllProducts.length === 0 && !quickAddOpen && (
                <div>
                  <button
                    type="button"
                    onClick={handleOpenQuickAdd}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#247A58] text-white text-xs sm:text-sm font-bold hover:brightness-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.6]" />
                    <span>เพิ่มสินค้าแรกในโซน {zoneDef.code}</span>
                  </button>
                </div>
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
                      <span className="flex-1 min-w-0">
                        <span
                          className={`block text-[15px] font-bold leading-snug break-words ${
                            isPicked
                              ? 'text-[#9A897C] line-through decoration-[#9A897C]/70'
                              : 'text-[#2D241E]'
                          }`}
                        >
                          {product.name}
                        </span>
                        {product.zone && product.zone !== zoneDef.code && (
                          <span className="inline-block mt-0.5 text-[11px] font-semibold text-[#8A7768]">
                            เชลฟ์ {product.zone}
                          </span>
                        )}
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
