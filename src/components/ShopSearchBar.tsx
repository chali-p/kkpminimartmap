import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, Tag, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { getCategoriesForShelf } from '../shop3d/catalogStore';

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

export function ShopSearchBar({
  items,
  products,
  customCategoriesMap,
  disabled,
  onSelectTarget,
}: ShopSearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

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
    for (const p of visibleProducts) {
      if (!p.zone) continue;
      const code = p.zone.toUpperCase();
      const shelfName = shelfNameMap.get(code) || `เชลฟ์ ${code}`;
      const hit =
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        code.toLowerCase() === q;
      if (hit) {
        prodResults.push({ product: p, shelfName });
      }
    }

    return {
      categoryMatches: catResults.slice(0, 6),
      productMatches: prodResults.slice(0, 8),
    };
  }, [query, items, products, customCategoriesMap, shelfNameMap]);

  const quickSuggestions = ['ผ้าอนามัย', 'ยาสีฟัน', 'ครีมซอง', 'น้ำอัดลม', 'ขนม', 'เครื่องปรุง'];

  if (disabled) return null;

  const handleChoose = (target: SearchNavigationTarget) => {
    setOpen(false);
    onSelectTarget(target);
  };

  return (
    <div
      ref={rootRef}
      className="fixed left-2.5 top-[calc(58px+env(safe-area-inset-top))] md:top-[calc(10px+env(safe-area-inset-top))] z-25 w-[min(320px,calc(100vw-20px))] md:w-[270px] lg:w-[310px]"
    >
      <div className="relative flex items-center bg-white border-2 border-[#D8B899] focus-within:border-[#5FB894] rounded-xl shadow-sm transition-colors">
        <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="ค้นหาสินค้า / หมวดหมู่ เช่น ผ้าอนามัย"
          className="w-full py-2 pl-2 pr-8 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none"
          aria-label="ค้นหาสินค้าหรือหมวดหมู่ในร้าน"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(true);
            }}
            className="absolute right-2 p-1 text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
            aria-label="ล้างคำค้นหา"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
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
          ) : categoryMatches.length === 0 && productMatches.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#8a7160]">
              ไม่พบสินค้าหรือหมวดหมู่ "{query}" ในร้าน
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
                        <div className="text-sm font-bold text-[#4a3a30] truncate">{product.name}</div>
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
  );
}
