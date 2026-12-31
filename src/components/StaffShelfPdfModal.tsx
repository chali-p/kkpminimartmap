import { useEffect, useMemo, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { getCategoriesForShelf } from '../shop3d/catalogStore';
import { ShelfBarcodePdfMeta, loadAllShelfPdfMeta } from '../shop3d/shelfBarcodePdfStore';
import { ShelfBarcodePdfPanel } from './ShelfBarcodePdfPanel';

interface StaffShelfPdfModalProps {
  open: boolean;
  items: ShopItem[];
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onClose: () => void;
}

export function StaffShelfPdfModal({
  open,
  items,
  products,
  customCategoriesMap,
  onSaveProducts,
  onClose,
}: StaffShelfPdfModalProps) {
  const shelves = useMemo(() => {
    const seen = new Set<string>();
    return items
      .filter((it) => {
        const code = (it.code || '').trim().toUpperCase();
        if (!code || seen.has(code)) return false;
        seen.add(code);
        return true;
      })
      .sort((a, b) => (a.code || '').localeCompare(b.code || '', undefined, { numeric: true }));
  }, [items]);

  const [searchText, setSearchText] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(() => shelves[0]?.code?.toUpperCase() || '');
  const [pdfMetaMap, setPdfMetaMap] = useState<Record<string, ShelfBarcodePdfMeta>>({});

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadAllShelfPdfMeta()
      .then((map) => {
        if (active) setPdfMetaMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!selectedCode && shelves.length > 0) {
      setSelectedCode((shelves[0].code || '').toUpperCase());
    }
  }, [open, selectedCode, shelves]);

  const productCountByZone = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of products) {
      const z = (p.zone || '').toUpperCase();
      if (!z) continue;
      counts[z] = (counts[z] || 0) + 1;
    }
    return counts;
  }, [products]);

  const filteredShelves = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return shelves;
    return shelves.filter((it) => {
      const code = (it.code || '').toLowerCase();
      const name = (it.name || '').toLowerCase();
      const pdfName = (pdfMetaMap[(it.code || '').toUpperCase()]?.fileName || '').toLowerCase();
      return code.includes(q) || name.includes(q) || pdfName.includes(q);
    });
  }, [shelves, searchText, pdfMetaMap]);

  const uploadedCount = useMemo(
    () => shelves.filter((it) => Boolean(pdfMetaMap[(it.code || '').toUpperCase()])).length,
    [shelves, pdfMetaMap]
  );

  const activeShelf = useMemo(
    () => shelves.find((it) => (it.code || '').toUpperCase() === selectedCode) || shelves[0] || null,
    [shelves, selectedCode]
  );

  const activeZoneCode = (activeShelf?.code || '').toUpperCase();
  const activeDefaultCategory = useMemo(() => {
    if (!activeShelf || !activeZoneCode) return 'สินค้าทั่วไป';
    const cats = getCategoriesForShelf(
      activeShelf.code,
      activeShelf.name,
      products,
      customCategoriesMap,
      true
    );
    return cats[0] || activeShelf.name || 'สินค้าทั่วไป';
  }, [activeZoneCode, products, customCategoriesMap, activeShelf]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#2d221b]/45"
      role="dialog"
      aria-modal="true"
      aria-label="จัดการไฟล์ PDF บาร์โค้ดเชลฟ์ชั้นวาง"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#D96B43] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D96B43]">
              <span>โหมดพนักงาน / หลังร้าน</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#1f6b4e]">
                มีไฟล์ PDF แล้ว {uploadedCount} / {shelves.length} เชลฟ์
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#4a3a30] truncate mt-0.5 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#D96B43] shrink-0" />
              <span>อัปโหลดและจัดการ PDF บาร์โค้ดเชลฟ์ชั้นวาง</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่าง PDF บาร์โค้ดเชลฟ์"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-column content */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left: Shelf Selector List */}
          <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-[#eadbc8] bg-[#f6efe6] flex flex-col shrink-0 max-h-52 md:max-h-none">
            <div className="p-3 border-b border-[#eadbc8]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8a7160] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ค้นหารหัสเชลฟ์ เช่น A1, K1, MED1..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs text-[#4a3a30] focus:outline-none focus:border-[#D96B43]"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-2 space-y-1">
              {filteredShelves.map((shelf) => {
                const code = (shelf.code || '').toUpperCase();
                const isSelected = code === activeZoneCode;
                const hasPdf = Boolean(pdfMetaMap[code]);
                const count = productCountByZone[code] || 0;
                return (
                  <button
                    key={shelf.id}
                    type="button"
                    onClick={() => setSelectedCode(code)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-transparent border-transparent hover:bg-white/70 hover:border-[#e3d3bf]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                            isSelected ? 'bg-[#D96B43] text-white' : 'bg-[#e7d8c5] text-[#5c4639]'
                          }`}
                        >
                          {code}
                        </span>
                        <span className="text-xs font-bold text-[#4a3a30] truncate">
                          {shelf.name || 'ชั้นวางสินค้า'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#8a7160] mt-0.5 truncate">
                        {hasPdf
                          ? pdfMetaMap[code].fileName
                          : `${count} รายการสินค้า · ยังไม่มีไฟล์ PDF`}
                      </div>
                    </div>

                    {hasPdf && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#e6f6ee] text-[#1f6b4e] text-[10px] font-bold shrink-0">
                        PDF
                      </span>
                    )}
                  </button>
                );
              })}

              {filteredShelves.length === 0 && (
                <div className="py-6 text-center text-xs text-[#8a7160]">
                  ไม่พบเชลฟ์ที่ค้นหา
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Shelf PDF Upload & Viewer */}
          <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5">
            {activeShelf ? (
              <ShelfBarcodePdfPanel
                zoneCode={activeZoneCode}
                shelfName={activeShelf.name || 'ชั้นวางสินค้า'}
                products={products}
                defaultCategory={activeDefaultCategory}
                onSaveProducts={onSaveProducts}
                onMetaChanged={(zone, meta) => {
                  setPdfMetaMap((prev) => {
                    const next = { ...prev };
                    if (meta) {
                      next[zone] = meta;
                    } else {
                      delete next[zone];
                    }
                    return next;
                  });
                }}
              />
            ) : (
              <div className="py-12 text-center text-sm text-[#7a6252]">
                ไม่พบรายการเชลฟ์ชั้นวางในร้าน
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
