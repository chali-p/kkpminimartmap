import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, ScanBarcode, Search, Tag, X } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabaseClient';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { getCategoriesForShelf, normalizeProduct } from '../shop3d/catalogStore';
import { SearchBarcodeScannerModal } from './SearchBarcodeScannerModal';

export interface SearchNavigationTarget {
  zone: string;
  category?: string;
  productId?: string;
}

interface ShopSearchBarProps {
  items: ShopItem[];
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  disabled?: boolean;
  onSelectTarget: (target: SearchNavigationTarget) => void;
  onScannerOpenChange?: (open: boolean) => void;
}

interface CategoryMatch {
  zone: string;
  shelfName: string;
  category: string;
  count: number;
}

interface ProductMatch {
  product: ShopProduct;
  shelfName: string;
}

function extractScannedSearchText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // If scanning one of the shop's shelf QR tags (e.g. https://.../?shelf=A2), extract the shelf code
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?shelf=')) {
      const url = new URL(trimmed, window.location.origin);
      const shelfParam = url.searchParams.get('shelf')?.trim();
      if (shelfParam) return shelfParam.toUpperCase();
    }
  } catch {
    // not a URL, treat as direct barcode or text
  }
  return trimmed;
}

function normalizeDigits(val: string): string {
  return val.replace(/\D/g, '').replace(/^0+/, '');
}

export function ShopSearchBar({
  items,
  products,
  customCategoriesMap,
  disabled,
  onSelectTarget,
  onScannerOpenChange,
}: ShopSearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [remoteLookupMatch, setRemoteLookupMatch] = useState<ShopProduct | null>(null);
  const [isCheckingSupabase, setIsCheckingSupabase] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const setScannerModalState = useCallback(
    (nextOpen: boolean) => {
      setScannerOpen(nextOpen);
      onScannerOpenChange?.(nextOpen);
    },
    [onScannerOpenChange]
  );

  useEffect(() => {
    return () => {
      onScannerOpenChange?.(false);
    };
  }, [onScannerOpenChange]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const shelfNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const it of items) {
      if (it.code) map.set(it.code.toUpperCase(), it.name || `เชลฟ์ ${it.code}`);
    }
    return map;
  }, [items]);

  const { categoryMatches, productMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { categoryMatches: [] as CategoryMatch[], productMatches: [] as ProductMatch[] };
    }

    const qDigits = normalizeDigits(q);
    const catResults: CategoryMatch[] = [];
    const seenCatKey = new Set<string>();
    const visibleProducts = products.filter((p) => !p.hidden);

    for (const it of items) {
      if (!it.code) continue;
      const code = it.code.toUpperCase();
      const cats = getCategoriesForShelf(code, it.name, products, customCategoriesMap, false);
      for (const cat of cats) {
        const key = `${code}::${cat}`;
        if (seenCatKey.has(key)) continue;
        const match =
          cat.toLowerCase().includes(q) ||
          code.toLowerCase().includes(q) ||
          (it.name || '').toLowerCase().includes(q);
        if (match) {
          seenCatKey.add(key);
          const count = visibleProducts.filter(
            (p) => p.zone.toUpperCase() === code && (p.category || 'สินค้าทั่วไป') === cat
          ).length;
          catResults.push({
            zone: code,
            shelfName: it.name || `เชลฟ์ ${code}`,
            category: cat,
            count,
          });
        }
      }
    }

    const prodResults: ProductMatch[] = [];
    const seenProductIds = new Set<string>();
    const pushIfMatched = (p: ShopProduct) => {
      if (!p.zone || p.hidden) return;
      const key = p.id || `${p.zone}-${p.name}`;
      if (seenProductIds.has(key)) return;
      const code = p.zone.toUpperCase();
      const shelfName = shelfNameMap.get(code) || `เชลฟ์ ${code}`;
      const bc = (p.barcode || '').trim().toLowerCase();
      const bcDigits = normalizeDigits(bc);
      const hit =
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (bc && bc.includes(q)) ||
        (qDigits.length >= 6 && bcDigits.length >= 6 && bcDigits === qDigits) ||
        code.toLowerCase() === q;
      if (hit) {
        seenProductIds.add(key);
        prodResults.push({ product: p, shelfName });
      }
    };

    for (const p of visibleProducts) {
      pushIfMatched(p);
    }
    if (remoteLookupMatch) {
      pushIfMatched(remoteLookupMatch);
    }

    return {
      categoryMatches: catResults.slice(0, 6),
      productMatches: prodResults.slice(0, 8),
    };
  }, [query, items, products, customCategoriesMap, shelfNameMap, remoteLookupMatch]);

  const quickSuggestions = ['ตู้ยา', 'ผ้าอนามัย', 'ยาสีฟัน', 'ครีมซอง', 'น้ำอัดลม', 'ขนม', 'เครื่องปรุง'];

  const handleChoose = useCallback(
    (target: SearchNavigationTarget) => {
      setOpen(false);
      onSelectTarget(target);
    },
    [onSelectTarget]
  );

  const handleScanSuccess = useCallback(
    async (decodedText: string) => {
      setScannerModalState(false);
      const resolved = extractScannedSearchText(decodedText);
      if (!resolved) return;

      setRemoteLookupMatch(null);
      setQuery(resolved);
      setOpen(true);

      const qLower = resolved.toLowerCase();
      const qDigits = normalizeDigits(resolved);
      const visibleProducts = products.filter((p) => !p.hidden && Boolean(p.zone));

      // 1. Exact barcode match in local Supabase-synced catalog -> immediately point to shelf in 3D
      const exactBarcodeProduct = visibleProducts.find((p) => {
        const bc = (p.barcode || '').trim().toLowerCase();
        if (!bc) return false;
        if (bc === qLower) return true;
        if (qDigits.length >= 6) {
          return normalizeDigits(bc) === qDigits;
        }
        return false;
      });
      if (exactBarcodeProduct) {
        handleChoose({
          zone: exactBarcodeProduct.zone,
          category: exactBarcodeProduct.category || 'สินค้าทั่วไป',
          productId: exactBarcodeProduct.id,
        });
        return;
      }

      // 2. Exact shelf code match (e.g. scanning shelf QR code A1 / K1 / MED1)
      const exactShelf = items.find(
        (it) => it.code && it.code.trim().toUpperCase() === resolved.toUpperCase()
      );
      if (exactShelf && exactShelf.code) {
        handleChoose({ zone: exactShelf.code.toUpperCase() });
        return;
      }

      // 3. Partial product text match locally
      const textMatchedProducts = visibleProducts.filter(
        (p) =>
          p.name.toLowerCase().includes(qLower) ||
          (p.category || '').toLowerCase().includes(qLower) ||
          (p.barcode || '').toLowerCase().includes(qLower)
      );
      if (textMatchedProducts.length === 1) {
        const only = textMatchedProducts[0];
        handleChoose({
          zone: only.zone,
          category: only.category || 'สินค้าทั่วไป',
          productId: only.id,
        });
        return;
      }
      if (textMatchedProducts.length > 1) {
        return;
      }

      // 4. Live fallback query directly against Supabase shop_products (for freshly added barcodes/items)
      const safeTerm = resolved.replace(/[,()\\*%]/g, '').trim();
      if (!safeTerm) return;
      setIsCheckingSupabase(true);
      try {
        const sb = getSupabaseClient();
        const { data } = await sb
          .from('shop_products')
          .select('id,name,size,price,zone,category,shelf_level,fridge_tier,barcode,image_url,hidden,stock')
          .eq('hidden', false)
          .or(`barcode.eq.${safeTerm},barcode.ilike.%${safeTerm}%,name.ilike.%${safeTerm}%`)
          .limit(5);

        if (Array.isArray(data) && data.length > 0) {
          const matchedRow =
            data.find(
              (row) =>
                typeof row.barcode === 'string' &&
                (row.barcode.trim().toLowerCase() === qLower ||
                  (qDigits.length >= 6 && normalizeDigits(row.barcode) === qDigits))
            ) || data[0];
          const normalized = normalizeProduct({
            id: typeof matchedRow.id === 'string' ? matchedRow.id : '',
            name: String(matchedRow.name || ''),
            size: typeof matchedRow.size === 'string' ? matchedRow.size : '',
            price: Number(matchedRow.price) || 0,
            zone: String(matchedRow.zone || ''),
            category: typeof matchedRow.category === 'string' ? matchedRow.category : '',
            shelf_level:
              typeof matchedRow.shelf_level === 'number' ? matchedRow.shelf_level : null,
            fridge_tier:
              typeof matchedRow.fridge_tier === 'number' ? matchedRow.fridge_tier : null,
            barcode: typeof matchedRow.barcode === 'string' ? matchedRow.barcode : '',
            image_url: typeof matchedRow.image_url === 'string' ? matchedRow.image_url : '',
            hidden: Boolean(matchedRow.hidden),
            stock: typeof matchedRow.stock === 'number' ? matchedRow.stock : 0,
          });
          if (normalized.zone) {
            setRemoteLookupMatch(normalized);
            handleChoose({
              zone: normalized.zone,
              category: normalized.category || 'สินค้าทั่วไป',
              productId: normalized.id,
            });
          }
        }
      } catch {
        // ignore network errors and keep dropdown feedback visible
      } finally {
        setIsCheckingSupabase(false);
      }
    },
    [handleChoose, items, products, setScannerModalState]
  );

  if (disabled && !scannerOpen) return null;

  return (
    <>
      {!disabled && (
        <div
          ref={rootRef}
          className="fixed left-2.5 top-[calc(58px+env(safe-area-inset-top))] md:top-[calc(10px+env(safe-area-inset-top))] z-25 w-[min(320px,calc(100vw-20px))] md:w-[270px] lg:w-[310px]"
        >
          <div className="relative flex items-center bg-white border-2 border-[#D8B899] focus-within:border-[#5FB894] rounded-xl shadow-sm transition-colors pr-1.5">
            <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
            <input
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setRemoteLookupMatch(null);
                setQuery(e.target.value);
                setOpen(true);
              }}
              placeholder="ค้นหาสินค้า หรือสแกนบาร์โค้ด"
              className="w-full py-2 pl-2 pr-1 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none min-w-0"
              aria-label="ค้นหาสินค้า"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setRemoteLookupMatch(null);
                  setQuery('');
                  setOpen(true);
                }}
                className="p-1.5 text-[#8a7160] hover:text-[#4a3a30] shrink-0 cursor-pointer"
                aria-label="ล้างคำค้นหา"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setScannerModalState(true);
              }}
              className="w-8 h-8 rounded-lg bg-[#eef9f3] border border-[#b7e2ce] text-[#1f6b4e] hover:bg-[#def3e8] active:scale-95 transition flex items-center justify-center shrink-0 cursor-pointer"
              title="สแกน QR Code / บาร์โค้ดค้นหาสินค้า"
              aria-label="สแกน QR Code หรือบาร์โค้ดค้นหาสินค้า"
            >
              <ScanBarcode className="w-4 h-4" />
            </button>
          </div>

          {open && (
            <div className="mt-1.5 rounded-2xl bg-[#FAF6F0] border-2 border-[#5FB894] shadow-xl overflow-hidden max-h-[62vh] overflow-y-auto">
              {!query.trim() ? (
                <div className="p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#7a6252]">
                    คำค้นหายอดนิยม (เลือกเพื่อให้ตัวละครเดินนำทาง)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickSuggestions.map((word) => (
                      <button
                        key={word}
                        type="button"
                        onClick={() => setQuery(word)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#e2d2be] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] transition-colors cursor-pointer"
                      >
                        {word}
                      </button>
                    ))}
                  </div>
                </div>
              ) : isCheckingSupabase ? (
                <div className="p-4 text-center text-xs font-semibold text-[#5FB894]">
                  กำลังค้นหารหัส "{query}" ในฐานข้อมูลร้าน...
                </div>
              ) : categoryMatches.length === 0 && productMatches.length === 0 ? (
                <div className="p-4 text-center space-y-2.5">
                  <div className="text-xs text-[#8a7160]">
                    ไม่พบสินค้าหรือเชลฟ์สำหรับ "{query}" ในร้าน
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setScannerModalState(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef9f3] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] hover:bg-[#dff4ea] cursor-pointer"
                  >
                    <ScanBarcode className="w-3.5 h-3.5" />
                    <span>สแกนใหม่อีกครั้ง</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#eadbc8]">
                  {categoryMatches.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-bold text-[#5FB894]">หมวดหมู่สินค้า</div>
                      {categoryMatches.map((m) => (
                        <button
                          key={`${m.zone}-${m.category}`}
                          type="button"
                          onClick={() =>
                            handleChoose({
                              zone: m.zone,
                              category: m.category,
                            })
                          }
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-white transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#4a3a30] flex items-center gap-1.5 truncate">
                              <Tag className="w-3.5 h-3.5 text-[#5FB894] shrink-0" />
                              <span className="truncate">{m.category}</span>
                            </div>
                            <div className="text-xs text-[#7a6252] mt-0.5 truncate">
                              เชลฟ์ {m.zone} · {m.count} รายการ
                            </div>
                          </div>
                          <span className="text-xs font-bold text-[#5FB894] whitespace-nowrap shrink-0">
                            เดินไปดู →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {productMatches.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-bold text-[#D96B43]">สินค้าที่พบ</div>
                      {productMatches.map(({ product }) => (
                        <button
                          key={product.id || `${product.zone}-${product.name}`}
                          type="button"
                          onClick={() =>
                            handleChoose({
                              zone: product.zone,
                              category: product.category || 'สินค้าทั่วไป',
                              productId: product.id,
                            })
                          }
                          className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-white transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold text-[#4a3a30] truncate">
                              {product.name}
                            </div>
                            <div className="text-xs text-[#7a6252] mt-0.5 flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 text-[#5FB894] shrink-0" />
                              <span>
                                {product.zone.toUpperCase() === 'K1'
                                  ? `ตู้แช่ K1${product.category ? ` · ${product.category}` : product.shelf_level ? ` · บานที่ ${product.shelf_level}` : ''}`
                                  : `เชลฟ์ ${product.zone}${product.shelf_level ? ` · ชั้น ${product.shelf_level}` : ''}${product.category ? ` · ${product.category}` : ''}`}
                              </span>
                            </div>
                          </div>
                          <div className="text-sm font-bold text-[#D96B43] tabular-nums whitespace-nowrap shrink-0">
                            {product.price.toLocaleString()} บ.
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Back-Camera QR Code & Barcode Scanner Modal */}
      <SearchBarcodeScannerModal
        open={scannerOpen}
        onScanSuccess={(code) => {
          void handleScanSuccess(code);
        }}
        onClose={() => setScannerModalState(false)}
      />
    </>
  );
}
