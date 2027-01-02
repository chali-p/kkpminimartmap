import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, ScanBarcode, Search, X } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabaseClient';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  normalizeBarcodeDigits,
  normalizeProduct,
  scoreProductKeywordMatch,
} from '../shop3d/catalogStore';
import { getK1DoorNumber, getK1TierNumber } from '../shop3d/k1FridgeProducts';
import { normalizeMainZone } from '../shop3d/storeMapData';
import { SearchBarcodeScannerModal } from './SearchBarcodeScannerModal';

export interface SearchNavigationTarget {
  zone: string;
  category?: string;
  productId?: string;
}

interface ShopSearchBarProps {
  items: ShopItem[];
  products: ShopProduct[];
  customCategoriesMap?: Record<string, string[]>;
  disabled?: boolean;
  onSelectTarget: (target: SearchNavigationTarget) => void;
  onScannerOpenChange?: (open: boolean) => void;
  onSearchBalloonsChange?: (state: { active: boolean; zones: string[] }) => void;
}

interface ProductMatch {
  product: ShopProduct;
  shelfName: string;
  score: number;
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

function formatShelfLocation(product: ShopProduct): string {
  const code = product.zone.toUpperCase();
  if (code === 'K1') {
    const door = getK1DoorNumber(product);
    const tier = getK1TierNumber(product);
    return `ตู้แช่ K1 · บานที่ ${door} ชั้น ${tier}`;
  }
  return product.shelf_level && product.shelf_level >= 1 && product.shelf_level <= 4
    ? `เชลฟ์ ${code} · ชั้น ${product.shelf_level}`
    : `เชลฟ์ ${code}`;
}

export function ShopSearchBar({
  items,
  products,
  disabled,
  onSelectTarget,
  onScannerOpenChange,
  onSearchBalloonsChange,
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

  const productMatches = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [] as ProductMatch[];

    const qLower = trimmed.toLowerCase();
    const visibleProducts = products.filter((p) => !p.hidden && Boolean(p.zone));
    const scored: ProductMatch[] = [];
    const seenProductIds = new Set<string>();

    const evaluateProduct = (p: ShopProduct) => {
      if (!p.zone || p.hidden) return;
      const key = p.id || `${p.zone}-${p.name}`;
      if (seenProductIds.has(key)) return;

      const code = p.zone.toUpperCase();
      let score = scoreProductKeywordMatch(p, trimmed);

      // Allow searching directly by shelf code (e.g. A1, K1, MED1)
      if (score === 0 && code.toLowerCase() === qLower) {
        score = 300;
      }

      if (score > 0) {
        seenProductIds.add(key);
        scored.push({
          product: p,
          shelfName: shelfNameMap.get(code) || `เชลฟ์ ${code}`,
          score,
        });
      }
    };

    for (const p of visibleProducts) {
      evaluateProduct(p);
    }
    if (remoteLookupMatch) {
      evaluateProduct(remoteLookupMatch);
    }

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.product.name.localeCompare(b.product.name, 'th')
    );

    return scored.slice(0, 12);
  }, [query, products, shelfNameMap, remoteLookupMatch]);

  // Show and highlight matching 3D aisle balloons only while actively searching
  useEffect(() => {
    if (!onSearchBalloonsChange) return;
    const isActivelySearching = !disabled && open && query.trim().length > 0;
    if (!isActivelySearching) {
      onSearchBalloonsChange({ active: false, zones: [] });
      return;
    }
    const zoneSet = new Set<string>();
    for (const m of productMatches) {
      const mainZone = normalizeMainZone(m.product.zone);
      if (mainZone) zoneSet.add(mainZone);
    }
    onSearchBalloonsChange({ active: true, zones: Array.from(zoneSet) });
  }, [disabled, open, query, productMatches, onSearchBalloonsChange]);

  useEffect(() => {
    return () => {
      onSearchBalloonsChange?.({ active: false, zones: [] });
    };
  }, [onSearchBalloonsChange]);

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
      const qDigits = normalizeBarcodeDigits(resolved);
      const visibleProducts = products.filter((p) => !p.hidden && Boolean(p.zone));

      // 1. Exact barcode match in local Supabase-synced catalog -> immediately point to 3D shelf
      const exactBarcodeProduct = visibleProducts.find((p) => {
        const bc = (p.barcode || '').trim().toLowerCase();
        if (!bc) return false;
        if (bc === qLower) return true;
        if (qDigits.length >= 6) {
          return normalizeBarcodeDigits(bc) === qDigits;
        }
        return false;
      });
      if (exactBarcodeProduct) {
        handleChoose({
          zone: exactBarcodeProduct.zone,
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

      // 3. Direct live query against Supabase shop_products barcode column first
      const safeTerm = resolved.replace(/[,()\\*%]/g, '').trim();
      if (safeTerm) {
        setIsCheckingSupabase(true);
        try {
          const sb = getSupabaseClient();
          const { data } = await sb
            .from('shop_products')
            .select('id,name,size,price,zone,category,shelf_level,fridge_tier,barcode,image_url,hidden,stock')
            .eq('hidden', false)
            .or(`barcode.eq.${safeTerm},barcode.ilike.%${safeTerm}%`)
            .limit(5);

          if (Array.isArray(data) && data.length > 0) {
            const matchedRow =
              data.find(
                (row) =>
                  typeof row.barcode === 'string' &&
                  (row.barcode.trim().toLowerCase() === qLower ||
                    (qDigits.length >= 6 && normalizeBarcodeDigits(row.barcode) === qDigits))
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
                productId: normalized.id,
              });
              return;
            }
          }
        } catch {
          // ignore network errors and fall back to local keyword matches
        } finally {
          setIsCheckingSupabase(false);
        }
      }

      // 4. Keyword match fallback if QR code contains a product name instead of a numeric barcode
      const keywordMatched = visibleProducts
        .map((p) => ({ p, score: scoreProductKeywordMatch(p, resolved) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);

      if (keywordMatched.length === 1) {
        const only = keywordMatched[0].p;
        handleChoose({
          zone: only.zone,
          productId: only.id,
        });
      }
    },
    [handleChoose, items, products, setScannerModalState]
  );

  if (disabled && !scannerOpen) return null;

  const showBarcodeHint = normalizeBarcodeDigits(query).length >= 4;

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
              onKeyDown={(e) => {
                if (e.key === 'Enter' && productMatches.length > 0) {
                  e.preventDefault();
                  const top = productMatches[0].product;
                  handleChoose({
                    zone: top.zone,
                    productId: top.id,
                  });
                }
              }}
              placeholder="ค้นหาชื่อสินค้า หรือสแกนบาร์โค้ด"
              className="w-full py-2 pl-2 pr-1 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none min-w-0"
              aria-label="ค้นหาสินค้า"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setRemoteLookupMatch(null);
                  setQuery('');
                  setOpen(false);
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

          {open && query.trim().length > 0 && (
            <div className="mt-1.5 rounded-2xl bg-[#FAF6F0] border-2 border-[#5FB894] shadow-xl overflow-hidden max-h-[62vh] overflow-y-auto kk-scroll">
              {isCheckingSupabase ? (
                <div className="p-4 text-center text-xs font-semibold text-[#5FB894]">
                  กำลังค้นหารหัส "{query}" ในฐานข้อมูลร้าน...
                </div>
              ) : productMatches.length === 0 ? (
                <div className="p-4 text-center space-y-2.5">
                  <div className="text-xs text-[#8a7160]">
                    ไม่พบสินค้าที่ตรงกับ "{query}" ในร้าน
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
                    <span>สแกนบาร์โค้ด / QR Code</span>
                  </button>
                </div>
              ) : (
                <div className="p-2">
                  <div className="px-2 py-1 flex items-center justify-between text-xs font-bold text-[#D96B43]">
                    <span>สินค้าที่ตรงกัน ({productMatches.length})</span>
                    <span className="text-[11px] font-semibold text-[#5FB894]">กดเพื่อชี้เป้าเชลฟ์ 3D</span>
                  </div>
                  <div className="space-y-0.5">
                    {productMatches.map(({ product }) => (
                      <button
                        key={product.id || `${product.zone}-${product.name}`}
                        type="button"
                        onClick={() =>
                          handleChoose({
                            zone: product.zone,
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
                            <span className="truncate">{formatShelfLocation(product)}</span>
                            {showBarcodeHint && product.barcode && (
                              <span className="text-[11px] font-mono text-[#8a7160] shrink-0">
                                · {product.barcode}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-[#D96B43] tabular-nums whitespace-nowrap">
                            {product.price.toLocaleString()} บ.
                          </div>
                          <div className="text-[10px] font-bold text-[#5FB894] whitespace-nowrap">
                            ชี้เป้า →
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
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
