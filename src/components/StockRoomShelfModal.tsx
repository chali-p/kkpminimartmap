import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { getCategoriesForShelf } from '../shop3d/catalogStore';
import {
  ParsedImportRow,
  downloadImportTemplateCsv,
  parsePastedSpreadsheetText,
  parseUploadedSpreadsheetFile,
} from '../shop3d/bulkImport';

interface StockRoomShelfModalProps {
  item: ShopItem | null;
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  onAddCategory: (zoneCode: string, categoryName: string) => void;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onClose: () => void;
}

type ModalTab = 'categories' | 'products' | 'import';

export function StockRoomShelfModal({
  item,
  products,
  customCategoriesMap,
  stockCountingEnabled,
  onAddCategory,
  onSaveProducts,
  onClose,
}: StockRoomShelfModalProps) {
  const [tab, setTab] = useState<ModalTab>('categories');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Quick-add row state
  const [draftName, setDraftName] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftLevel, setDraftLevel] = useState<string>('');
  const [draftStock, setDraftStock] = useState('10');

  // Bulk import state
  const [pasteText, setPasteText] = useState('');
  const [previewRows, setPreviewRows] = useState<ParsedImportRow[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftNameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab('categories');
    setSelectedCategory(null);
    setNewCategoryName('');
    setPasteText('');
    setPreviewRows([]);
    setImportError(null);
    setImportSuccessMsg(null);
  }, [item]);

  const zoneCode = item?.code.toUpperCase() || '';

  const zoneProducts = useMemo(() => {
    if (!zoneCode) return [];
    return products.filter((p) => p.zone.toUpperCase() === zoneCode);
  }, [products, zoneCode]);

  const categories = useMemo(() => {
    if (!item) return [];
    return getCategoriesForShelf(item.code, item.name, products, customCategoriesMap, true);
  }, [item, products, customCategoriesMap]);

  const categoryProducts = useMemo(() => {
    if (!selectedCategory) return [];
    return zoneProducts.filter((p) => (p.category || 'สินค้าทั่วไป') === selectedCategory);
  }, [zoneProducts, selectedCategory]);

  if (!item) return null;

  const activeCategoryLabel = selectedCategory || categories[0] || item.name || 'สินค้าทั่วไป';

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
    const newProduct: ShopProduct = {
      id: 'prod-' + Math.random().toString(36).slice(2, 10),
      name,
      size: '',
      price: Math.max(0, Number(draftPrice) || 0),
      zone: zoneCode,
      category: activeCategoryLabel,
      shelf_level: draftLevel ? Number(draftLevel) : null,
      barcode: draftBarcode.trim(),
      image_url: '',
      hidden: false,
      stock: Math.max(0, Math.round(Number(draftStock) || 0)),
    };
    onSaveProducts([...products, newProduct]);
    setDraftName('');
    setDraftPrice('');
    setDraftBarcode('');
    setDraftLevel('');
    setDraftStock('10');
    draftNameRef.current?.focus();
  };

  const handleUpdateProduct = (productId: string, patch: Partial<ShopProduct>) => {
    onSaveProducts(
      products.map((p) => (p.id === productId ? { ...p, ...patch } : p))
    );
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
    const importedProducts: ShopProduct[] = previewRows.map((row) => ({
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
    }));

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
              <span>โหมดห้องสต็อค</span>
              <span aria-hidden="true">·</span>
              <span>เชลฟ์ {zoneCode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7a6252] font-semibold">
                {stockCountingEnabled ? 'เปิดโหมดนับสต็อก' : 'โหมดไม่นับสต็อก'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#4a3a30] truncate mt-0.5">
              {tab === 'categories'
                ? `หมวดหมู่สินค้าทั้งหมดในเชลฟ์ ${zoneCode} (${item.name || 'ชั้นวาง'})`
                : tab === 'products'
                ? `จัดการสินค้า: ${selectedCategory}`
                : `นำเข้าสินค้าจำนวนมากเข้าเชลฟ์ ${zoneCode}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างจัดการเชลฟ์"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation bar */}
        <div className="px-5 py-2.5 bg-[#f5ede3] border-b border-[#eadbc8] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {tab !== 'categories' && (
              <button
                type="button"
                onClick={() => {
                  if (tab === 'import' && selectedCategory) {
                    setTab('products');
                  } else {
                    setTab('categories');
                    setSelectedCategory(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#D96B43] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {tab === 'import' && selectedCategory ? `กลับไปหมวด ${selectedCategory}` : 'หมวดหมู่ทั้งหมด'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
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
                นำเข้าจาก Excel / Google Sheets
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* TAB 1: Categories List */}
          {tab === 'categories' && (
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

          {/* TAB 2: Single-Table Product Editor */}
          {tab === 'products' && selectedCategory && (
            <div className="space-y-4">
              {/* Quick Add Form (supports barcode scanner Enter key) */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#e7d7c3] space-y-2.5">
                <div className="text-xs font-bold text-[#5FB894]">
                  เพิ่มสินค้าใหม่ในหมวด "{selectedCategory}" (ไม่บังคับรูปภาพ)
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
                    className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm focus:outline-none focus:border-[#5FB894]"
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
                  <button
                    type="button"
                    onClick={handleAddProduct}
                    disabled={!draftName.trim()}
                    className={`${
                      stockCountingEnabled ? 'sm:col-span-1' : 'sm:col-span-2'
                    } inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 disabled:opacity-45 whitespace-nowrap cursor-pointer`}
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่ม
                  </button>
                </div>
              </div>

              {/* Single Editable Table */}
              <div className="rounded-2xl bg-white border border-[#e7d7c3] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-[#f7efe6] text-xs font-bold text-[#6b4f3f] border-b border-[#eadbc8]">
                      <th className="py-2.5 px-3">ชื่อสินค้า</th>
                      <th className="py-2.5 px-2.5 w-24">ราคาขาย</th>
                      <th className="py-2.5 px-2.5 w-36">บาร์โค้ด</th>
                      <th className="py-2.5 px-2.5 w-28">ชั้นที่วาง</th>
                      {stockCountingEnabled && <th className="py-2.5 px-2.5 w-24">คงเหลือ</th>}
                      <th className="py-2.5 px-2.5 w-32 text-center">แสดง / ซ่อน</th>
                      <th className="py-2.5 px-2.5 w-14 text-center">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1e6d8] text-sm">
                    {categoryProducts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={stockCountingEnabled ? 7 : 6}
                          className="py-8 text-center text-xs text-[#8a7160]"
                        >
                          ยังไม่มีสินค้าในหมวดนี้ เพิ่มจากช่องด้านบนหรือกด "นำเข้าจาก Excel / Google Sheets" ได้เลย
                        </td>
                      </tr>
                    ) : (
                      categoryProducts.map((p) => {
                        const pid = p.id || p.name;
                        return (
                          <tr
                            key={pid}
                            className={p.hidden ? 'bg-[#fbf6f4] opacity-75' : 'bg-white'}
                          >
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                value={p.name}
                                onChange={(e) => handleUpdateProduct(pid, { name: e.target.value })}
                                className="w-full px-2 py-1.5 rounded-lg border border-transparent hover:border-[#e2d2be] focus:border-[#5FB894] focus:bg-[#FAF6F0] focus:outline-none font-semibold text-[#4a3a30]"
                              />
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
                            </td>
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
                    onClick={() => setTab(selectedCategory ? 'products' : 'categories')}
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
        </div>
      </div>
    </div>
  );
}
