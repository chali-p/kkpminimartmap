import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ClipboardPaste,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { QuickPasteProductsModal } from './QuickPasteProductsModal';
import { ShelfBarcodePdfPanel } from './ShelfBarcodePdfPanel';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { getCategoriesForShelf } from '../shop3d/catalogStore';
import { compressImageFile, formatKbLabel } from '../lib/imageCompressor';
import {
  ParsedImportRow,
  downloadImportTemplateCsv,
  parsePastedSpreadsheetText,
  parseUploadedSpreadsheetFile,
} from '../shop3d/bulkImport';
import {
  K1_DOORS,
  K1_DOOR_CATEGORY_MAP,
  K1_TIERS,
  type K1DoorNumber,
  type K1TierNumber,
  getK1DoorNumber,
  getK1TierNumber,
} from '../shop3d/k1FridgeProducts';

interface StockRoomShelfModalProps {
  item: ShopItem | null;
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  onAddCategory: (zoneCode: string, categoryName: string) => void;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onOpenAllShopSheet?: () => void;
  backToModeLabel?: string;
  onBackToMode?: () => void;
  onClose: () => void;
}

type ModalTab = 'categories' | 'products' | 'import' | 'barcode_pdf';
type K1DoorFilter = 'all' | K1DoorNumber;
type K1TierFilter = 'all' | K1TierNumber;

const K1_DOOR_BADGE_STYLES: Record<K1DoorNumber, string> = {
  1: 'bg-[#e6f6ee] text-[#1f6b4e] border-[#b4e0cb]',
  2: 'bg-[#fdf1e6] text-[#9c5221] border-[#ecc9a8]',
  3: 'bg-[#f2ece4] text-[#5c4639] border-[#d9c5af]',
};

export function StockRoomShelfModal({
  item,
  products,
  customCategoriesMap,
  stockCountingEnabled,
  onAddCategory,
  onSaveProducts,
  onOpenAllShopSheet,
  backToModeLabel,
  onBackToMode,
  onClose,
}: StockRoomShelfModalProps) {
  const [tab, setTab] = useState<ModalTab>('categories');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');

  // K1 3-door & 5-shelf filter + cross-door search state
  const [k1DoorFilter, setK1DoorFilter] = useState<K1DoorFilter>('all');
  const [k1TierFilter, setK1TierFilter] = useState<K1TierFilter>('all');
  const [k1Search, setK1Search] = useState('');

  // Quick-add row state
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftLevel, setDraftLevel] = useState<string>('');
  const [draftTier, setDraftTier] = useState<string>('1');
  const [draftStock, setDraftStock] = useState('10');
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [imageCompressNote, setImageCompressNote] = useState<string | null>(null);
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);

  // Progressive pagination for large tables (e.g. K1 99+ drinks)
  const TABLE_PAGE_SIZE = 25;
  const [visibleRowCount, setVisibleRowCount] = useState(TABLE_PAGE_SIZE);
  const loadMoreRowsRef = useRef<HTMLDivElement | null>(null);

  // Bulk import state
  const [pasteText, setPasteText] = useState('');
  const [previewRows, setPreviewRows] = useState<ParsedImportRow[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [quickPasteOpen, setQuickPasteOpen] = useState(false);
  const [quickPasteSuccessMsg, setQuickPasteSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftNameRef = useRef<HTMLInputElement | null>(null);

  const zoneCode = item?.code.toUpperCase() || '';
  const isK1 = zoneCode === 'K1';

  useEffect(() => {
    const openingK1 = item?.code.toUpperCase() === 'K1';
    setTab(openingK1 ? 'products' : 'categories');
    setSelectedCategory(null);
    setNewCategoryName('');
    setK1DoorFilter('all');
    setK1TierFilter('all');
    setK1Search('');
    setDraftLevel(openingK1 ? '1' : '');
    setDraftTier('1');
    setDraftImageUrl('');
    setImageCompressNote(null);
    setVisibleRowCount(TABLE_PAGE_SIZE);
    setPasteText('');
    setPreviewRows([]);
    setImportError(null);
    setImportSuccessMsg(null);
    setQuickPasteOpen(false);
    setQuickPasteSuccessMsg(null);
  }, [item]);

  const zoneProducts = useMemo(() => {
    if (!zoneCode) return [];
    return products.filter((p) => p.zone.toUpperCase() === zoneCode);
  }, [products, zoneCode]);

  const k1DoorCounts = useMemo(() => {
    const counts: Record<K1DoorNumber, number> = { 1: 0, 2: 0, 3: 0 };
    if (!isK1) return counts;
    for (const p of zoneProducts) {
      counts[getK1DoorNumber(p)]++;
    }
    return counts;
  }, [isK1, zoneProducts]);

  const k1DoorScopedProducts = useMemo(() => {
    if (!isK1) return [];
    if (k1DoorFilter === 'all') return zoneProducts;
    return zoneProducts.filter((p) => getK1DoorNumber(p) === k1DoorFilter);
  }, [isK1, zoneProducts, k1DoorFilter]);

  const k1TierCounts = useMemo(() => {
    const counts: Record<K1TierNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (!isK1) return counts;
    for (const p of k1DoorScopedProducts) {
      counts[getK1TierNumber(p)]++;
    }
    return counts;
  }, [isK1, k1DoorScopedProducts]);

  const k1FilteredProducts = useMemo(() => {
    if (!isK1) return [];
    const q = k1Search.trim().toLowerCase();
    if (q) {
      // Search across ALL 3 doors & 5 shelves immediately by name or barcode
      return zoneProducts.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
      );
    }
    if (k1TierFilter === 'all') return k1DoorScopedProducts;
    return k1DoorScopedProducts.filter((p) => getK1TierNumber(p) === k1TierFilter);
  }, [isK1, zoneProducts, k1DoorScopedProducts, k1TierFilter, k1Search]);

  const categories = useMemo(() => {
    if (!item) return [];
    return getCategoriesForShelf(item.code, item.name, products, customCategoriesMap, true);
  }, [item, products, customCategoriesMap]);

  const categoryProducts = useMemo(() => {
    if (isK1) return k1FilteredProducts;
    if (!selectedCategory) return [];
    return zoneProducts.filter((p) => (p.category || 'สินค้าทั่วไป') === selectedCategory);
  }, [isK1, k1FilteredProducts, zoneProducts, selectedCategory]);

  useEffect(() => {
    setVisibleRowCount(TABLE_PAGE_SIZE);
  }, [selectedCategory, k1DoorFilter, k1TierFilter, k1Search, tab]);

  const visibleCategoryProducts = useMemo(
    () => categoryProducts.slice(0, visibleRowCount),
    [categoryProducts, visibleRowCount]
  );
  const hasMoreRows = visibleRowCount < categoryProducts.length;

  useEffect(() => {
    if (!hasMoreRows || tab !== 'products') return;
    const sentinel = loadMoreRowsRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleRowCount((prev) => Math.min(categoryProducts.length, prev + TABLE_PAGE_SIZE));
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreRows, tab, categoryProducts.length]);

  if (!item) return null;

  const activeCategoryLabel = isK1
    ? k1DoorFilter === 'all'
      ? K1_DOOR_CATEGORY_MAP[1]
      : K1_DOOR_CATEGORY_MAP[k1DoorFilter]
    : selectedCategory || categories[0] || item.name || 'สินค้าทั่วไป';

  const isK1Searching = isK1 && k1Search.trim().length > 0;

  const handleCreateCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    onAddCategory(zoneCode, trimmed);
    setNewCategoryName('');
    setSelectedCategory(trimmed);
    setTab('products');
  };

  const handleAddProduct = () => {
    const name = draftName.trim();
    if (!name) return;

    const k1DoorNum: K1DoorNumber =
      draftLevel === '2' ? 2 : draftLevel === '3' ? 3 : 1;
    const parsedTier = Number(draftTier);
    const k1TierNum: K1TierNumber =
      parsedTier >= 1 && parsedTier <= 5 ? (Math.round(parsedTier) as K1TierNumber) : 1;

    const newProduct: ShopProduct = {
      id: 'prod-' + Math.random().toString(36).slice(2, 10),
      name,
      size: '',
      price: Math.max(0, Number(draftPrice) || 0),
      zone: zoneCode,
      category: isK1 ? K1_DOOR_CATEGORY_MAP[k1DoorNum] : activeCategoryLabel,
      shelf_level: isK1 ? k1DoorNum : draftLevel ? Number(draftLevel) : null,
      fridge_tier: isK1 ? k1TierNum : null,
      barcode: draftBarcode.trim(),
      image_url: draftImageUrl,
      hidden: false,
      stock: Math.max(0, Math.round(Number(draftStock) || 0)),
    };
    onSaveProducts([...products, newProduct]);
    setDraftName('');
    setDraftPrice('');
    setDraftBarcode('');
    setDraftImageUrl('');
    setDraftLevel(isK1 ? String(k1DoorFilter === 'all' ? k1DoorNum : k1DoorFilter) : '');
    if (isK1) {
      setDraftTier(String(k1TierFilter === 'all' ? k1TierNum : k1TierFilter));
    }
    setDraftStock('10');
    draftNameRef.current?.focus();
  };

  const handleConfirmQuickPaste = (payload: {
    rows: Array<{ barcode: string; name: string; price: number }>;
    shelfLevel: number | null;
    k1Door: K1DoorNumber;
    k1Tier: K1TierNumber;
  }) => {
    if (payload.rows.length === 0) return;

    const targetCategory = isK1
      ? K1_DOOR_CATEGORY_MAP[payload.k1Door]
      : selectedCategory || activeCategoryLabel;

    const timestamp = Date.now().toString(36);
    const createdProducts: ShopProduct[] = payload.rows.map((row, idx) => ({
      id: `qpaste-${timestamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name: row.name,
      size: '',
      price: Math.max(0, Number(row.price) || 0),
      zone: zoneCode,
      category: targetCategory,
      shelf_level: isK1 ? payload.k1Door : payload.shelfLevel,
      fridge_tier: isK1 ? payload.k1Tier : null,
      barcode: row.barcode.trim(),
      image_url: '',
      hidden: false,
      stock: 10,
    }));

    if (!isK1 && targetCategory) {
      onAddCategory(zoneCode, targetCategory);
    }

    onSaveProducts([...products, ...createdProducts]);
    setQuickPasteOpen(false);
    setQuickPasteSuccessMsg(
      `บันทึกสินค้าเข้าเชลฟ์ ${zoneCode} เรียบร้อยแล้ว ${createdProducts.length} รายการ`
    );

    if (!isK1) {
      setSelectedCategory(targetCategory);
      setTab('products');
    } else if (tab !== 'products') {
      setTab('products');
    }
  };

  const handleUpdateProduct = (productId: string, patch: Partial<ShopProduct>) => {
    onSaveProducts(
      products.map((p) => (p.id === productId ? { ...p, ...patch } : p))
    );
  };

  const handleCompressedImagePick = async (
    file: File | null,
    target: { kind: 'draft' } | { kind: 'row'; productId: string }
  ) => {
    if (!file) return;
    const key = target.kind === 'draft' ? '__draft__' : target.productId;
    setUploadingImageKey(key);
    setImageCompressNote('กำลังย่อขนาดรูป...');
    try {
      const result = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.7,
        maxBytes: 150 * 1024,
      });
      if (target.kind === 'draft') {
        setDraftImageUrl(result.dataUrl);
      } else {
        handleUpdateProduct(target.productId, { image_url: result.dataUrl });
      }
      const extLabel = result.mimeType === 'image/webp' ? 'WebP' : 'JPEG';
      setImageCompressNote(
        `ย่อและบีบอัดรูปอัตโนมัติสำเร็จ (${extLabel} ${result.width}×${result.height}px · ${formatKbLabel(
          result.compressedBytes
        )})`
      );
    } catch {
      setImageCompressNote('ไม่สามารถย่อขนาดรูปภาพนี้ได้ กรุณาลองไฟล์รูปภาพอื่น');
    } finally {
      setUploadingImageKey(null);
    }
  };

  const handleDeleteProduct = (productId: string) => {
    onSaveProducts(products.filter((p) => p.id !== productId));
  };

  const handlePasteChange = (value: string) => {
    setPasteText(value);
    setImportError(null);
    setImportSuccessMsg(null);
    if (!value.trim()) {
      setPreviewRows([]);
      return;
    }
    const parsed = parsePastedSpreadsheetText(value, activeCategoryLabel);
    setPreviewRows(parsed);
    if (parsed.length === 0) {
      setImportError('ไม่พบแถวข้อมูลสินค้าที่อ่านได้ กรุณาตรวจสอบรูปแบบคอลัมน์');
    }
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    setImportSuccessMsg(null);
    try {
      const parsed = await parseUploadedSpreadsheetFile(file, activeCategoryLabel);
      setPreviewRows(parsed);
      if (parsed.length === 0) {
        setImportError('ไม่พบข้อมูลสินค้าในไฟล์นี้ กรุณาตรวจสอบหัวตารางหรือใช้ไฟล์เทมเพลต');
      }
    } catch {
      setImportError('ไม่สามารถอ่านไฟล์นี้ได้ กรุณาใช้ไฟล์ .xlsx, .xls หรือ .csv');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = () => {
    if (previewRows.length === 0) return;
    const importedProducts: ShopProduct[] = previewRows.map((row) => {
      if (isK1) {
        const doorNum = getK1DoorNumber({
          shelf_level: row.shelf_level,
          category: row.category || activeCategoryLabel,
        });
        return {
          id: 'imp-' + Math.random().toString(36).slice(2, 10),
          name: row.name,
          size: '',
          price: row.price,
          zone: zoneCode,
          category: K1_DOOR_CATEGORY_MAP[doorNum],
          shelf_level: doorNum,
          fridge_tier: 1,
          barcode: row.barcode,
          image_url: '',
          hidden: false,
          stock: row.stock,
        };
      }
      return {
        id: 'imp-' + Math.random().toString(36).slice(2, 10),
        name: row.name,
        size: '',
        price: row.price,
        zone: zoneCode,
        category: row.category || activeCategoryLabel,
        shelf_level: row.shelf_level,
        barcode: row.barcode,
        image_url: '',
        hidden: false,
        stock: row.stock,
      };
    });

    // Register any new categories found in the imported file
    const uniqueCats = new Set(importedProducts.map((p) => p.category || activeCategoryLabel));
    uniqueCats.forEach((cat) => onAddCategory(zoneCode, cat));

    onSaveProducts([...products, ...importedProducts]);
    setImportSuccessMsg(`บันทึกเข้าเชลฟ์ ${zoneCode} เรียบร้อยแล้ว ${importedProducts.length} รายการ`);
    setPreviewRows([]);
    setPasteText('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#2d221b]/45"
      role="dialog"
      aria-modal="true"
      aria-label={`จัดการสินค้าห้องสต็อค เชลฟ์ ${zoneCode}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#D96B43] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D96B43]">
              <span>โหมดเจ้าของร้าน</span>
              <span aria-hidden="true">·</span>
              <span>{isK1 ? 'K1 - ตู้แช่เครื่องดื่ม (3 บานประตู · 5 ชั้น/บาน)' : `เชลฟ์ ${zoneCode}`}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7a6252] font-semibold">
                {stockCountingEnabled ? 'เปิดโหมดนับสต็อก' : 'โหมดไม่นับสต็อก'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#4a3a30] truncate mt-0.5">
              {tab === 'barcode_pdf'
                ? `ไฟล์ PDF บาร์โค้ดเชลฟ์ ${zoneCode} (${item.name || 'ชั้นวาง'})`
                : tab === 'import'
                ? `นำเข้าสินค้าจำนวนมากเข้าเชลฟ์ ${zoneCode}`
                : isK1
                ? `จัดการสินค้า K1 - ตู้แช่เครื่องดื่ม (${zoneProducts.length} รายการ)`
                : tab === 'categories'
                ? `หมวดหมู่สินค้าทั้งหมดในเชลฟ์ ${zoneCode} (${item.name || 'ชั้นวาง'})`
                : `จัดการสินค้า: ${selectedCategory}`}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onBackToMode && (
              <button
                type="button"
                onClick={onBackToMode}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FAF6F0] border-2 border-[#D96B43] text-[#b84c25] text-xs font-bold hover:bg-[#fdeee9] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {backToModeLabel || 'กลับหน้าเลือกโหมด'}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToMode || onClose}
              className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
              aria-label="ปิดหน้าต่างจัดการเชลฟ์"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation bar */}
        <div className="px-5 py-2.5 bg-[#f5ede3] border-b border-[#eadbc8] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {isK1 ? (
              (tab === 'import' || tab === 'barcode_pdf') && (
                <button
                  type="button"
                  onClick={() => setTab('products')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#D96B43] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  กลับไปรายการตู้แช่ K1
                </button>
              )
            ) : (
              tab !== 'categories' && (
                <button
                  type="button"
                  onClick={() => {
                    if ((tab === 'import' || tab === 'barcode_pdf') && selectedCategory) {
                      setTab('products');
                    } else {
                      setTab('categories');
                      setSelectedCategory(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#D96B43] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {(tab === 'import' || tab === 'barcode_pdf') && selectedCategory
                    ? `กลับไปหมวด ${selectedCategory}`
                    : 'หมวดหมู่ทั้งหมด'}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === 'categories' && (
              <button
                type="button"
                onClick={() => {
                  setQuickPasteSuccessMsg(null);
                  setQuickPasteOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fff3e6] border border-[#e8a86b] text-[#a34d14] text-xs font-extrabold hover:bg-[#ffe8d1] transition whitespace-nowrap cursor-pointer"
              >
                ⚡ เพิ่มรวดเดียว (วางข้อความ)
              </button>
            )}
            {onOpenAllShopSheet && (
              <button
                type="button"
                onClick={onOpenAllShopSheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#5FB894] text-[#1f6b4e] text-xs font-bold hover:bg-[#eef9f3] transition whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                ส่งออก/นำเข้าทั้งร้าน (1 ชีต)
              </button>
            )}
            {tab !== 'barcode_pdf' && (
              <button
                type="button"
                onClick={() => setTab('barcode_pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 transition whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF บาร์โค้ดเชลฟ์
              </button>
            )}
            {tab !== 'import' && (
              <button
                type="button"
                onClick={() => {
                  setTab('import');
                  setImportError(null);
                  setImportSuccessMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 transition whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                นำเข้าเฉพาะเชลฟ์นี้
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5">
          {/* TAB 1: Categories List (Non-K1 shelves only) */}
          {!isK1 && tab === 'categories' && (
            <div className="space-y-4">
              {/* Create new category */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#e7d7c3] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="flex items-center gap-2 flex-1">
                  <FolderPlus className="w-4 h-4 text-[#D96B43] shrink-0" />
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateCategory();
                    }}
                    placeholder={`สร้างหมวดหมู่ใหม่ในเชลฟ์ ${zoneCode} เช่น เครื่องปรุง, ผ้าอนามัย`}
                    className="w-full text-sm bg-transparent focus:outline-none text-[#4a3a30] placeholder:text-[#9c8473]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCreateCategory}
                  disabled={!newCategoryName.trim()}
                  className="px-4 py-2 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  + สร้างหมวดหมู่ใหม่
                </button>
              </div>

              {/* Categories Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {categories.map((cat) => {
                  const itemsInCat = zoneProducts.filter((p) => (p.category || 'สินค้าทั่วไป') === cat);
                  const hiddenCount = itemsInCat.filter((p) => p.hidden).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setTab('products');
                      }}
                      className="text-left p-4 rounded-2xl bg-white border border-[#e7d7c3] hover:border-[#D96B43] hover:bg-[#fffaf6] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#4a3a30] truncate">{cat}</div>
                        <div className="text-xs text-[#7a6252] mt-1 tabular-nums">
                          {itemsInCat.length} รายการ
                          {hiddenCount > 0 && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#c9413b]">ซ่อนชั่วคราว {hiddenCount}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#D96B43] whitespace-nowrap shrink-0">
                        จัดการ →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: Single-Table Product Editor (K1 3-Door View OR Non-K1 Category View) */}
          {tab === 'products' && (isK1 || selectedCategory) && (
            <div className="space-y-4">
              {/* K1-specific: 4 Mint & Cream Door Tabs + Cross-Door Search */}
              {isK1 && (
                <div className="p-3.5 rounded-2xl bg-white border border-[#e7d7c3] space-y-3">
                  {/* 4 Door Tabs */}
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="tablist"
                    aria-label="กรองตามบานประตูตู้แช่ K1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={k1DoorFilter === 'all' && !isK1Searching}
                      onClick={() => {
                        setK1DoorFilter('all');
                        setK1Search('');
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                        k1DoorFilter === 'all' && !isK1Searching
                          ? 'bg-[#5FB894] text-white border-[#4da683] shadow-xs'
                          : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894] hover:bg-[#eef9f3]'
                      }`}
                    >
                      ทั้งหมด ({zoneProducts.length})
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
                            setDraftLevel(String(doorMeta.door));
                            setK1Search('');
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                            isActive
                              ? 'bg-[#5FB894] text-white border-[#4da683] shadow-xs'
                              : 'bg-[#FAF6F0] text-[#4a3a30] border-[#e2d2be] hover:border-[#5FB894] hover:bg-[#eef9f3]'
                          }`}
                        >
                          {doorMeta.label} ({k1DoorCounts[doorMeta.door]})
                        </button>
                      );
                    })}
                  </div>

                  {/* 5-Shelf Tier Filter inside K1 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#7a6252] mr-0.5">ชั้นในตู้ (5 ชั้น):</span>
                    <button
                      type="button"
                      onClick={() => {
                        setK1TierFilter('all');
                        setK1Search('');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer tabular-nums ${
                        k1TierFilter === 'all' && !isK1Searching
                          ? 'bg-[#D96B43] text-white border-[#c35b35]'
                          : 'bg-[#FAF6F0] text-[#5c4639] border-[#e2d2be] hover:border-[#D96B43]'
                      }`}
                    >
                      ทุกชั้น ({k1DoorScopedProducts.length})
                    </button>
                    {K1_TIERS.map((tierNum) => {
                      const active = k1TierFilter === tierNum && !isK1Searching;
                      return (
                        <button
                          key={tierNum}
                          type="button"
                          onClick={() => {
                            setK1TierFilter(tierNum);
                            setDraftTier(String(tierNum));
                            setK1Search('');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer tabular-nums ${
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

                  {/* Cross-door Search Input (name & barcode across all 3 doors immediately) */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1 flex items-center bg-[#FAF6F0] border border-[#dccab5] focus-within:border-[#5FB894] focus-within:bg-white rounded-xl transition-colors">
                      <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
                      <input
                        type="text"
                        value={k1Search}
                        onChange={(e) => setK1Search(e.target.value)}
                        placeholder="ค้นหาชื่อสินค้า หรือยิง/พิมพ์เลขบาร์โค้ด (ค้นหาข้ามทุกบานทันที)..."
                        className="w-full py-2 pl-2 pr-8 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none"
                        aria-label="ค้นหาสินค้าหรือบาร์โค้ดข้ามทุกบานในตู้แช่ K1"
                      />
                      {k1Search && (
                        <button
                          type="button"
                          onClick={() => setK1Search('')}
                          className="absolute right-2 p-1 text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
                          aria-label="ล้างคำค้นหา"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#7a6252] whitespace-nowrap tabular-nums">
                      {isK1Searching
                        ? `ค้นข้ามทุกบาน · พบ ${categoryProducts.length} จาก ${zoneProducts.length} รายการ`
                        : `แสดง ${categoryProducts.length} รายการ`}
                    </div>
                  </div>
                </div>
              )}

              {quickPasteSuccessMsg && (
                <div className="px-4 py-2.5 rounded-2xl bg-[#eaf8f1] border border-[#5FB894] text-xs sm:text-sm font-bold text-[#1f6b4e] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    {quickPasteSuccessMsg}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickPasteSuccessMsg(null)}
                    className="p-1 rounded-lg hover:bg-[#d7f0e3] text-[#1f6b4e] cursor-pointer"
                    aria-label="ปิดข้อความแจ้งเตือน"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Quick Add Form (supports barcode scanner Enter key) */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#e7d7c3] space-y-2.5">
                <div className="text-xs font-bold text-[#5FB894]">
                  {isK1
                    ? 'เพิ่มสินค้าใหม่เข้าตู้แช่ K1 (เลือกบานประตูและชั้น 1–5 ได้ทันที ไม่บังคับรูปภาพ)'
                    : `เพิ่มสินค้าใหม่ในหมวด "${selectedCategory}" (ไม่บังคับรูปภาพ)`}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    ref={draftNameRef}
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddProduct();
                    }}
                    placeholder="ชื่อสินค้า *"
                    className={`${
                      isK1
                        ? stockCountingEnabled
                          ? 'sm:col-span-4'
                          : 'sm:col-span-5'
                        : stockCountingEnabled
                        ? 'sm:col-span-5'
                        : 'sm:col-span-6'
                    } px-3 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm focus:outline-none focus:border-[#5FB894]`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={draftPrice}
                    onChange={(e) => setDraftPrice(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddProduct();
                    }}
                    placeholder="ราคาขาย (บาท)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm tabular-nums focus:outline-none focus:border-[#5FB894]"
                  />
                  <input
                    type="text"
                    value={draftBarcode}
                    onChange={(e) => setDraftBarcode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddProduct();
                    }}
                    placeholder="บาร์โค้ด (พิมพ์หรือยิง)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm tabular-nums focus:outline-none focus:border-[#5FB894]"
                  />
                  {isK1 ? (
                    <>
                      <select
                        value={draftLevel || '1'}
                        onChange={(e) => setDraftLevel(e.target.value)}
                        className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm focus:outline-none focus:border-[#5FB894]"
                        aria-label="เลือกบานประตูตู้แช่ K1"
                      >
                        <option value="1">บานที่ 1</option>
                        <option value="2">บานที่ 2</option>
                        <option value="3">บานที่ 3</option>
                      </select>
                      <select
                        value={draftTier || '1'}
                        onChange={(e) => setDraftTier(e.target.value)}
                        className="sm:col-span-1 px-2 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm focus:outline-none focus:border-[#5FB894]"
                        aria-label="เลือกชั้นในตู้แช่ K1"
                      >
                        {K1_TIERS.map((tierNum) => (
                          <option key={tierNum} value={String(tierNum)}>
                            ชั้น {tierNum}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <select
                      value={draftLevel}
                      onChange={(e) => setDraftLevel(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm focus:outline-none focus:border-[#5FB894]"
                      aria-label="ชั้นที่วาง"
                    >
                      <option value="">ไม่ระบุชั้น</option>
                      <option value="1">ชั้น 1 (บนสุด)</option>
                      <option value="2">ชั้น 2</option>
                      <option value="3">ชั้น 3</option>
                      <option value="4">ชั้น 4 (ล่างสุด)</option>
                    </select>
                  )}
                  {stockCountingEnabled && (
                    <input
                      type="number"
                      min={0}
                      value={draftStock}
                      onChange={(e) => setDraftStock(e.target.value)}
                      placeholder="คงเหลือ"
                      className="sm:col-span-1 px-2.5 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm tabular-nums focus:outline-none focus:border-[#5FB894]"
                    />
                  )}
                </div>

                {/* Action Row: Photo upload + Normal Add Button + Quick Paste Bulk Add Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#f3eadf]">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Small Preview / Default Placeholder Frame */}
                    <div className="w-10 h-10 rounded-xl border border-dashed border-[#d5c1aa] bg-[#FAF6F0] flex items-center justify-center overflow-hidden shrink-0">
                      {uploadingImageKey === '__draft__' ? (
                        <span className="text-[10px] font-bold text-[#5FB894] animate-pulse">
                          ย่อ...
                        </span>
                      ) : draftImageUrl ? (
                        <img
                          src={draftImageUrl}
                          alt="ตัวอย่างรูปสินค้า"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-4 h-4 text-[#a9917f]" />
                      )}
                    </div>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF6F0] border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer">
                      <Camera className="w-3.5 h-3.5 text-[#5FB894]" />
                      {uploadingImageKey === '__draft__'
                        ? 'กำลังย่อขนาดรูป...'
                        : draftImageUrl
                        ? 'เปลี่ยนรูป'
                        : 'อัปโหลดรูปสินค้า'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          e.target.value = '';
                          void handleCompressedImagePick(file, { kind: 'draft' });
                        }}
                      />
                    </label>
                    {draftImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftImageUrl('');
                          setImageCompressNote(null);
                        }}
                        className="px-2 py-1.5 rounded-lg border border-[#ecc4be] bg-[#fff5f3] text-[11px] font-bold text-[#c9413b] hover:bg-[#ffe9e5] cursor-pointer"
                      >
                        ลบรูป
                      </button>
                    )}
                    {imageCompressNote && (
                      <span
                        className={`text-[11px] font-semibold ${
                          uploadingImageKey
                            ? 'text-[#D96B43]'
                            : imageCompressNote.includes('ไม่สามารถ')
                            ? 'text-[#c9413b]'
                            : 'text-[#1f6b4e]'
                        }`}
                      >
                        {imageCompressNote}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={handleAddProduct}
                      disabled={!draftName.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      เพิ่มสินค้า
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickPasteSuccessMsg(null);
                        setQuickPasteOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fff3e6] border-2 border-[#D96B43] text-[#a34d14] text-xs font-extrabold hover:bg-[#ffe8d1] active:scale-[0.98] transition whitespace-nowrap cursor-pointer"
                    >
                      ⚡ เพิ่มรวดเดียว (วางข้อความ)
                    </button>
                  </div>
                </div>
              </div>

              {/* Single Editable Table */}
              <div className="rounded-2xl bg-white border border-[#e7d7c3] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-[#f7efe6] text-xs font-bold text-[#6b4f3f] border-b border-[#eadbc8]">
                      <th className="py-2.5 px-2.5 w-28 text-center">รูปสินค้า</th>
                      <th className="py-2.5 px-3">ชื่อสินค้า</th>
                      <th className="py-2.5 px-2.5 w-24">ราคาขาย</th>
                      <th className="py-2.5 px-2.5 w-36">บาร์โค้ด</th>
                      <th className="py-2.5 px-2.5 w-28">ชั้นที่วาง</th>
                      {isK1 && <th className="py-2.5 px-2.5 w-24">ชั้นในตู้</th>}
                      {stockCountingEnabled && <th className="py-2.5 px-2.5 w-24">คงเหลือ</th>}
                      <th className="py-2.5 px-2.5 w-32 text-center">แสดง / ซ่อน</th>
                      <th className="py-2.5 px-2.5 w-14 text-center">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1e6d8] text-sm">
                    {categoryProducts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={(stockCountingEnabled ? 8 : 7) + (isK1 ? 1 : 0)}
                          className="py-8 text-center text-xs text-[#8a7160]"
                        >
                          {isK1Searching
                            ? `ไม่พบสินค้าหรือบาร์โค้ดที่ตรงกับ "${k1Search}" ในตู้แช่ K1`
                            : 'ยังไม่มีสินค้าในหมวดนี้ เพิ่มจากช่องด้านบนหรือกด "⚡ เพิ่มรวดเดียว (วางข้อความ)" ได้เลย'}
                        </td>
                      </tr>
                    ) : (
                      visibleCategoryProducts.map((p) => {
                        const pid = p.id || p.name;
                        const k1DoorNum = isK1 ? getK1DoorNumber(p) : null;
                        const k1TierNum = isK1 ? getK1TierNumber(p) : null;
                        const isCompressingRow = uploadingImageKey === pid;
                        return (
                          <tr
                            key={pid}
                            className={p.hidden ? 'bg-[#fbf6f4] opacity-75' : 'bg-white'}
                          >
                            <td className="py-2 px-2">
                              <div className="flex items-center gap-1.5">
                                <label
                                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-dashed border-[#d9c5af] bg-[#FAF6F0] hover:border-[#5FB894] overflow-hidden cursor-pointer shrink-0 relative"
                                  title={
                                    p.image_url
                                      ? 'คลิกเพื่อเปลี่ยนรูปสินค้า (ย่อขนาดอัตโนมัติไม่เกิน 800px)'
                                      : 'คลิกเพื่ออัปโหลด/ถ่ายรูปสินค้า (ย่อขนาดอัตโนมัติไม่เกิน 800px)'
                                  }
                                >
                                  {isCompressingRow ? (
                                    <span className="text-[9px] font-bold text-[#D96B43] animate-pulse">
                                      ย่อ...
                                    </span>
                                  ) : p.image_url ? (
                                    <img
                                      src={p.image_url}
                                      alt={p.name}
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Camera className="w-4 h-4 text-[#a9917f]" />
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0] || null;
                                      e.target.value = '';
                                      void handleCompressedImagePick(file, {
                                        kind: 'row',
                                        productId: pid,
                                      });
                                    }}
                                  />
                                </label>

                                <div className="flex flex-col gap-0.5 min-w-0">
                                  {isCompressingRow ? (
                                    <span className="text-[10px] font-bold text-[#D96B43] whitespace-nowrap">
                                      กำลังย่อ...
                                    </span>
                                  ) : (
                                    <>
                                      <label className="text-[10px] font-bold text-[#287d5b] hover:underline whitespace-nowrap cursor-pointer">
                                        {p.image_url ? 'เปลี่ยนรูป' : 'อัปโหลด'}
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0] || null;
                                            e.target.value = '';
                                            void handleCompressedImagePick(file, {
                                              kind: 'row',
                                              productId: pid,
                                            });
                                          }}
                                        />
                                      </label>
                                      {p.image_url && (
                                        <button
                                          type="button"
                                          onClick={() => handleUpdateProduct(pid, { image_url: '' })}
                                          className="text-left text-[10px] font-bold text-[#c9413b] hover:underline whitespace-nowrap cursor-pointer"
                                        >
                                          ลบรูป
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2">
                                {k1DoorNum !== null && (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap shrink-0 ${K1_DOOR_BADGE_STYLES[k1DoorNum]}`}
                                  >
                                    บาน {k1DoorNum}
                                  </span>
                                )}
                                <input
                                  type="text"
                                  value={p.name}
                                  onChange={(e) => handleUpdateProduct(pid, { name: e.target.value })}
                                  className="w-full px-2 py-1.5 rounded-lg border border-transparent hover:border-[#e2d2be] focus:border-[#5FB894] focus:bg-[#FAF6F0] focus:outline-none font-semibold text-[#4a3a30]"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="number"
                                min={0}
                                value={p.price}
                                onChange={(e) =>
                                  handleUpdateProduct(pid, {
                                    price: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-right font-bold text-[#D96B43] tabular-nums focus:outline-none focus:border-[#5FB894]"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                value={p.barcode}
                                onChange={(e) =>
                                  handleUpdateProduct(pid, { barcode: e.target.value })
                                }
                                placeholder="-"
                                className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-xs font-mono tabular-nums focus:outline-none focus:border-[#5FB894]"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              {isK1 && k1DoorNum !== null ? (
                                <select
                                  value={String(k1DoorNum)}
                                  onChange={(e) => {
                                    const nextDoor: K1DoorNumber =
                                      e.target.value === '2'
                                        ? 2
                                        : e.target.value === '3'
                                        ? 3
                                        : 1;
                                    handleUpdateProduct(pid, {
                                      shelf_level: nextDoor,
                                      category: K1_DOOR_CATEGORY_MAP[nextDoor],
                                    });
                                  }}
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-xs font-semibold focus:outline-none focus:border-[#5FB894]"
                                  aria-label={`เปลี่ยนบานประตูของ ${p.name}`}
                                >
                                  <option value="1">บานที่ 1</option>
                                  <option value="2">บานที่ 2</option>
                                  <option value="3">บานที่ 3</option>
                                </select>
                              ) : (
                                <select
                                  value={p.shelf_level ?? ''}
                                  onChange={(e) =>
                                    handleUpdateProduct(pid, {
                                      shelf_level: e.target.value ? Number(e.target.value) : null,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-xs font-semibold focus:outline-none focus:border-[#5FB894]"
                                >
                                  <option value="">ไม่ระบุ</option>
                                  <option value="1">ชั้น 1</option>
                                  <option value="2">ชั้น 2</option>
                                  <option value="3">ชั้น 3</option>
                                  <option value="4">ชั้น 4</option>
                                </select>
                              )}
                            </td>
                            {isK1 && k1TierNum !== null && (
                              <td className="py-2 px-2.5">
                                <select
                                  value={String(k1TierNum)}
                                  onChange={(e) => {
                                    const nextTier = Math.min(
                                      5,
                                      Math.max(1, Math.round(Number(e.target.value) || 1))
                                    ) as K1TierNumber;
                                    handleUpdateProduct(pid, {
                                      fridge_tier: nextTier,
                                    });
                                  }}
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-xs font-semibold focus:outline-none focus:border-[#5FB894]"
                                  aria-label={`เปลี่ยนชั้นในตู้แช่ของ ${p.name}`}
                                >
                                  {K1_TIERS.map((tierNum) => (
                                    <option key={tierNum} value={String(tierNum)}>
                                      ชั้น {tierNum}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            )}
                            {stockCountingEnabled && (
                              <td className="py-2 px-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={p.stock ?? 0}
                                  onChange={(e) =>
                                    handleUpdateProduct(pid, {
                                      stock: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#eadbc8] bg-[#FAF6F0] text-right font-bold text-[#4a3a30] tabular-nums focus:outline-none focus:border-[#5FB894]"
                                />
                              </td>
                            )}
                            <td className="py-2 px-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleUpdateProduct(pid, { hidden: !p.hidden })}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border whitespace-nowrap cursor-pointer ${
                                  p.hidden
                                    ? 'bg-[#fff2f0] border-[#e8b4ae] text-[#c9413b]'
                                    : 'bg-[#eef9f3] border-[#bce3d1] text-[#287d5b]'
                                }`}
                              >
                                {p.hidden ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    ซ่อนชั่วคราว
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    แสดงอยู่
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(pid)}
                                className="p-1.5 rounded-lg text-[#9c8473] hover:text-[#d94848] hover:bg-[#fff1f1] cursor-pointer"
                                aria-label={`ลบ ${p.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                {hasMoreRows && (
                  <div
                    ref={loadMoreRowsRef}
                    className="py-3 px-4 border-t border-[#f1e6d8] bg-[#fcf9f4] flex items-center justify-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleRowCount((prev) =>
                          Math.min(categoryProducts.length, prev + TABLE_PAGE_SIZE)
                        )
                      }
                      className="px-4 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer tabular-nums"
                    >
                      โหลดเพิ่มอีก {Math.min(TABLE_PAGE_SIZE, categoryProducts.length - visibleRowCount)} รายการ (แสดงแล้ว {visibleCategoryProducts.length}/{categoryProducts.length})
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Bulk Data Import (Excel / CSV / Google Sheets Copy & Paste + Preview) */}
          {tab === 'import' && (
            <div className="space-y-4">
              {importSuccessMsg && (
                <div className="p-3.5 rounded-2xl bg-[#eaf8f1] border border-[#5FB894] text-sm font-bold text-[#226e4f] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Check className="w-4 h-4" />
                    {importSuccessMsg}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab(isK1 || selectedCategory ? 'products' : 'categories')}
                    className="text-xs underline cursor-pointer"
                  >
                    ดูรายการในเชลฟ์
                  </button>
                </div>
              )}

              {/* Actions row: Upload Excel/CSV + Download CSV Template */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#4a3a30]">
                    1. เลือกไฟล์ Excel (.xlsx / .xls) หรือ CSV
                  </div>
                  <div className="text-xs text-[#7a6252]">
                    คอลัมน์ที่รองรับ: ชื่อสินค้า | ราคาขาย | บาร์โค้ด | หมวดหมู่ | ชั้นที่วาง (1-4 ไม่บังคับ)
                    {stockCountingEnabled ? ' | จำนวนคงเหลือ' : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.txt"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    นำเข้าจาก Excel / CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadImportTemplateCsv(zoneCode, activeCategoryLabel)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-[#5c4639] text-xs font-bold hover:border-[#D96B43] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    ดาวน์โหลดไฟล์เทมเพลต (.csv)
                  </button>
                </div>
              </div>

              {/* Google Sheets Copy & Paste Box */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#4a3a30]">
                  <ClipboardPaste className="w-4 h-4 text-[#D96B43]" />
                  2. หรือวางข้อมูลจาก Google Sheets / Excel (Copy & Paste)
                </div>
                <textarea
                  value={pasteText}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  rows={5}
                  placeholder={
                    'คัดลอกตารางจาก Google Sheets แล้วกดวางที่นี่ได้เลย เช่น:\nชื่อสินค้า\tราคาขาย\tบาร์โค้ด\tหมวดหมู่\tชั้นที่วาง\nโซฟี คูลลิ่งเฟรช\t59\t8851111402315\tผ้าอนามัย\t4'
                  }
                  className="w-full p-3 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-mono text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none focus:border-[#5FB894]"
                />
                {importError && <div className="text-xs font-bold text-[#c9413b]">{importError}</div>}
              </div>

              {/* Preview Table */}
              {previewRows.length > 0 && (
                <div className="rounded-2xl bg-white border-2 border-[#5FB894] overflow-hidden">
                  <div className="px-4 py-3 bg-[#eef9f3] border-b border-[#cde8dc] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-[#226e4f] tabular-nums">
                      ตัวอย่างข้อมูลที่จะนำเข้าเชลฟ์ {zoneCode} ({previewRows.length} รายการ)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewRows([]);
                          setPasteText('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#6b4f3f] cursor-pointer"
                      >
                        ล้างตัวอย่าง
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        ยืนยันบันทึกเข้าเชลฟ์ {zoneCode}
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs min-w-[560px]">
                      <thead>
                        <tr className="bg-[#FAF6F0] border-b border-[#eadbc8] text-[#6b4f3f]">
                          <th className="py-2 px-3 w-12">#</th>
                          <th className="py-2 px-3">ชื่อสินค้า</th>
                          <th className="py-2 px-3 text-right">ราคาขาย</th>
                          <th className="py-2 px-3">บาร์โค้ด</th>
                          <th className="py-2 px-3">หมวดหมู่</th>
                          <th className="py-2 px-3">ชั้นที่วาง</th>
                          {stockCountingEnabled && <th className="py-2 px-3 text-right">คงเหลือ</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1e6d8]">
                        {previewRows.map((row, idx) => (
                          <tr key={`${row.rowNumber}-${idx}`}>
                            <td className="py-2 px-3 text-[#8a7160] tabular-nums">{idx + 1}</td>
                            <td className="py-2 px-3 font-bold text-[#4a3a30]">
                              {row.name}
                              {row.warning && (
                                <span className="ml-2 text-[11px] font-semibold text-[#c9413b]">
                                  ({row.warning})
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[#D96B43] tabular-nums">
                              {row.price.toLocaleString()} บาท
                            </td>
                            <td className="py-2 px-3 font-mono text-[#6b4f3f] tabular-nums">
                              {row.barcode || '-'}
                            </td>
                            <td className="py-2 px-3 text-[#4a3a30]">{row.category}</td>
                            <td className="py-2 px-3 text-[#6b4f3f]">
                              {row.shelf_level ? `ชั้น ${row.shelf_level}` : 'ไม่ระบุ'}
                            </td>
                            {stockCountingEnabled && (
                              <td className="py-2 px-3 text-right tabular-nums text-[#4a3a30]">
                                {row.stock}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Shelf Barcode PDF Upload, Viewer & Barcode Extractor */}
          {tab === 'barcode_pdf' && (
            <ShelfBarcodePdfPanel
              zoneCode={zoneCode}
              shelfName={item.name || 'ชั้นวางสินค้า'}
              products={products}
              defaultCategory={activeCategoryLabel}
              onSaveProducts={onSaveProducts}
            />
          )}
        </div>
      </div>

      <QuickPasteProductsModal
        open={quickPasteOpen}
        zoneCode={zoneCode}
        shelfName={item.name || `เชลฟ์ ${zoneCode}`}
        isK1={isK1}
        defaultCategory={activeCategoryLabel}
        defaultShelfLevel={!isK1 && draftLevel ? Number(draftLevel) : null}
        defaultK1Door={
          k1DoorFilter !== 'all'
            ? k1DoorFilter
            : draftLevel === '2'
            ? 2
            : draftLevel === '3'
            ? 3
            : 1
        }
        defaultK1Tier={
          k1TierFilter !== 'all'
            ? k1TierFilter
            : (Math.min(5, Math.max(1, Number(draftTier) || 1)) as K1TierNumber)
        }
        onConfirmSave={handleConfirmQuickPaste}
        onClose={() => setQuickPasteOpen(false)}
      />
    </div>
  );
}
