import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Columns3,
  Download,
  FileSpreadsheet,
  Rows3,
  Upload,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  HORIZONTAL_SUB_HEADERS,
  type ParsedAllShopRow,
  applyAllShopImport,
  buildAllShopExportRows,
  buildAllShopTsv,
  buildHorizontalShelfBlocks,
  buildHorizontalSingleSheetTsv,
  downloadAllShopTemplateExcel,
  exportAllShopToCsv,
  exportAllShopToExcel,
  exportHorizontalSingleSheetCsv,
  exportHorizontalSingleSheetExcel,
  parseAllShopPastedText,
  parseAllShopUploadedFile,
} from '../shop3d/shopSpreadsheet';

interface ShopSpreadsheetModalProps {
  open: boolean;
  items: ShopItem[];
  products: ShopProduct[];
  customCategoriesMap: Record<string, string[]>;
  stockCountingEnabled: boolean;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onAddCategoriesBatch: (categoriesByZone: Record<string, string[]>) => void;
  onClose: () => void;
}

type SheetTab = 'export' | 'import';
type ExportLayout = 'horizontal' | 'vertical';
type ImportMode = 'merge' | 'replace';

export function ShopSpreadsheetModal({
  open,
  items,
  products,
  customCategoriesMap,
  stockCountingEnabled,
  onSaveProducts,
  onAddCategoriesBatch,
  onClose,
}: ShopSpreadsheetModalProps) {
  const [tab, setTab] = useState<SheetTab>('export');
  const [exportLayout, setExportLayout] = useState<ExportLayout>('horizontal');
  const [includeEmptyTiers, setIncludeEmptyTiers] = useState(true);
  const [previewZoneFilter, setPreviewZoneFilter] = useState<string>('ALL');
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Import states
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [pasteText, setPasteText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedAllShopRow[]>([]);
  const [detectedHorizontalImport, setDetectedHorizontalImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setExportFeedback(null);
    setImportError(null);
    setImportSuccess(null);
  }, [open]);

  const horizontalBlocks = useMemo(() => {
    if (!open) return [];
    return buildHorizontalShelfBlocks(items, products);
  }, [open, items, products]);

  const exportRows = useMemo(() => {
    if (!open) return [];
    return buildAllShopExportRows(items, products, customCategoriesMap, {
      includeEmptyTiers,
    });
  }, [open, items, products, customCategoriesMap, includeEmptyTiers]);

  const allZoneOptions = useMemo(() => {
    const zones = new Set<string>();
    for (const b of horizontalBlocks) zones.add(b.zone);
    return Array.from(zones);
  }, [horizontalBlocks]);

  const filteredHorizontalBlocks = useMemo(() => {
    if (previewZoneFilter === 'ALL') return horizontalBlocks;
    return horizontalBlocks.filter((b) => b.zone === previewZoneFilter);
  }, [horizontalBlocks, previewZoneFilter]);

  const filteredExportRows = useMemo(() => {
    if (previewZoneFilter === 'ALL') return exportRows;
    return exportRows.filter((r) => r.zone === previewZoneFilter);
  }, [exportRows, previewZoneFilter]);

  const horizontalPreviewMaxRows = useMemo(() => {
    const maxLen = filteredHorizontalBlocks.reduce((m, b) => Math.max(m, b.rows.length), 0);
    return Math.min(Math.max(maxLen, 3), 18);
  }, [filteredHorizontalBlocks]);

  const parsedZoneCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of parsedRows) {
      if (r.zone) set.add(r.zone);
    }
    return set.size;
  }, [parsedRows]);

  const parsedValidCount = useMemo(
    () => parsedRows.filter((r) => r.zone.length > 0 && r.name.length > 0).length,
    [parsedRows]
  );

  if (!open) return null;

  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      if (exportLayout === 'horizontal') {
        const res = await exportHorizontalSingleSheetExcel(items, products);
        setExportFeedback(
          `ดาวน์โหลดไฟล์ Excel ชีทเดียวเรียงแนวนอน (.xlsx) เรียบร้อยแล้ว (${res.shelfCount} เชลฟ์เรียงไปทางขวา · ${res.productCount} รายการ · มี Dropdown ชั้นที่วางครบทุกเชลฟ์ยกเว้น K1 ที่คงค่าเดิมไว้)`
        );
      } else {
        const count = await exportAllShopToExcel(items, products, customCategoriesMap, {
          includeEmptyTiers,
        });
        setExportFeedback(
          `ดาวน์โหลดไฟล์ Excel แนวตั้ง (.xlsx) เรียบร้อยแล้ว (${allZoneOptions.length} เชลฟ์ · ${count} แถว ในชีตเดียว)`
        );
      }
    } catch {
      setExportFeedback('เกิดข้อผิดพลาดในการสร้างไฟล์ Excel กรุณาลองใหม่อีกครั้งค่ะ');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportCsv = () => {
    if (exportLayout === 'horizontal') {
      const res = exportHorizontalSingleSheetCsv(items, products);
      setExportFeedback(
        `ดาวน์โหลดไฟล์ CSV ชีทเดียวเรียงแนวนอนเรียบร้อยแล้ว (${res.shelfCount} เชลฟ์ · ${res.productCount} รายการ) แนะนำไฟล์ .xlsx หากต้องการ Dropdown เลือกชั้นอัตโนมัติใน Excel / Google Sheets`
      );
    } else {
      const count = exportAllShopToCsv(items, products, customCategoriesMap, {
        includeEmptyTiers,
      });
      setExportFeedback(
        `ดาวน์โหลดไฟล์ CSV สำหรับ Google Sheets เรียบร้อยแล้ว (${allZoneOptions.length} เชลฟ์ · ${count} แถว)`
      );
    }
  };

  const handleCopyForGoogleSheets = async () => {
    if (exportLayout === 'horizontal') {
      const { tsv, shelfCount, productCount } = buildHorizontalSingleSheetTsv(items, products);
      const ok = await copyToClipboard(tsv);
      setExportFeedback(
        ok
          ? `คัดลอกตารางชีทเดียวแนวนอนครบ ${shelfCount} เชลฟ์ (${productCount} รายการ) แล้ว! เปิด Google Sheets แล้วกดวาง (Ctrl+V / Cmd+V) ที่ช่อง A1 ได้เลย`
          : 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณากดดาวน์โหลดไฟล์ .xlsx หรือ .csv แทนค่ะ'
      );
    } else {
      const { tsv, rowCount } = buildAllShopTsv(items, products, customCategoriesMap, {
        includeEmptyTiers,
      });
      const ok = await copyToClipboard(tsv);
      setExportFeedback(
        ok
          ? `คัดลอกข้อมูลครบทุกเชลฟ์ (${rowCount} แถว) แล้ว! เปิด Google Sheets แล้วกดวาง (Ctrl+V / Cmd+V) ที่ช่อง A1 ได้เลย`
          : 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณากดดาวน์โหลดไฟล์ CSV หรือ Excel แทนค่ะ'
      );
    }
  };

  const handlePasteChange = (value: string) => {
    setPasteText(value);
    setImportError(null);
    setImportSuccess(null);
    if (!value.trim()) {
      setParsedRows([]);
      setDetectedHorizontalImport(false);
      return;
    }
    const rows = parseAllShopPastedText(value, items);
    setParsedRows(rows);
    setDetectedHorizontalImport(rows.some((r) => r.preserveExistingMeta));
    if (rows.length === 0) {
      setImportError(
        'ไม่พบรายการสินค้าที่อ่านได้ กรุณาคัดลอกตั้งแต่แถวชื่อเชลฟ์ (เช่น A1_น้ำอัดลม) และหัวตารางลงมาค่ะ'
      );
    }
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const rows = await parseAllShopUploadedFile(file, items);
      setParsedRows(rows);
      setDetectedHorizontalImport(rows.some((r) => r.preserveExistingMeta));
      if (rows.length === 0) {
        setImportError(
          'ไม่พบรายการสินค้าในไฟล์นี้ (แถวที่เว้นว่างชื่อสินค้าจะถูกข้ามอัตโนมัติ) กรุณาตรวจสอบข้อมูลหรือใช้ไฟล์ที่ส่งออกจากระบบ'
        );
      }
    } catch {
      setImportError('ไม่สามารถอ่านไฟล์นี้ได้ กรุณาใช้ไฟล์ .xlsx, .xls หรือ .csv');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = () => {
    if (parsedValidCount === 0) {
      setImportError('ไม่พบแถวที่ระบุรหัสเชลฟ์และชื่อสินค้าครบถ้วน กรุณาตรวจสอบตารางตัวอย่างด้านล่าง');
      return;
    }
    const result = applyAllShopImport(products, parsedRows, importMode, items);
    onAddCategoriesBatch(result.newCategoriesByZone);
    onSaveProducts(result.nextProducts);

    const summaryParts: string[] = [];
    if (importMode === 'replace') {
      summaryParts.push(`แทนที่ข้อมูลทั้งร้านด้วย ${result.nextProducts.length} รายการ`);
    } else {
      if (result.updatedCount > 0) summaryParts.push(`อัปเดต ${result.updatedCount} รายการ`);
      if (result.addedCount > 0) summaryParts.push(`เพิ่มใหม่ ${result.addedCount} รายการ`);
    }
    summaryParts.push(`ครอบคลุม ${result.touchedZones.length} เชลฟ์`);
    if (result.skippedCount > 0) {
      summaryParts.push(`ข้าม ${result.skippedCount} แถวที่ไม่ระบุรหัสเชลฟ์`);
    }

    setImportSuccess(`นำเข้าสำเร็จ: ${summaryParts.join(' · ')}`);
    setParsedRows([]);
    setPasteText('');
    setDetectedHorizontalImport(false);
  };

  const visibleHorizontalPreviewBlocks = filteredHorizontalBlocks.slice(0, 12);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#2d221b]/50"
      role="dialog"
      aria-modal="true"
      aria-label="ส่งออกและนำเข้าข้อมูลสินค้าทุกเชลฟ์ในชีทเดียว"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5FB894]">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Excel &amp; Google Sheets · ชีทเดียวรวมทั้งร้าน</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#4a3a30] truncate mt-0.5">
              ส่งออก / นำเข้าสินค้าทุกเชลฟ์ ทุกชั้น ใน Sheet เดียวกัน
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างส่งออกและนำเข้า"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-5 py-2.5 bg-[#f5ede3] border-b border-[#eadbc8] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'export'}
              onClick={() => {
                setTab('export');
                setImportError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                tab === 'export'
                  ? 'bg-[#5FB894] text-white border-[#4da683] shadow-xs'
                  : 'bg-white text-[#5c4639] border-[#dccab5] hover:border-[#5FB894]'
              }`}
            >
              <Download className="w-4 h-4" />
              ส่งออกทุกเชลฟ์ (Export)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'import'}
              onClick={() => {
                setTab('import');
                setExportFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                tab === 'import'
                  ? 'bg-[#D96B43] text-white border-[#c35b35] shadow-xs'
                  : 'bg-white text-[#5c4639] border-[#dccab5] hover:border-[#D96B43]'
              }`}
            >
              <Upload className="w-4 h-4" />
              นำเข้าทั้งร้าน (Import)
            </button>
          </div>

          <div className="text-xs font-bold text-[#7a6252] tabular-nums">
            ในระบบตอนนี้: {allZoneOptions.length} เชลฟ์ · {products.length} รายการสินค้า
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5 space-y-4">
          {tab === 'export' && (
            <>
              {/* Export Layout Selector (Horizontal Side-by-Side vs Vertical List) */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] space-y-3.5">
                <div className="text-xs font-bold text-[#6b4f3f]">
                  เลือกรูปแบบการจัดเรียงในชีทเดียว (Single Sheet)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setExportLayout('horizontal');
                      setExportFeedback(null);
                    }}
                    className={`text-left p-3.5 rounded-xl border-2 transition-colors cursor-pointer ${
                      exportLayout === 'horizontal'
                        ? 'border-[#5FB894] bg-[#eef9f3]'
                        : 'border-[#e7d7c3] bg-[#FAF6F0] hover:border-[#c8b29b]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#1f6b4e]">
                      <Columns3 className="w-4 h-4 shrink-0" />
                      <span>เรียงกลุ่มเชลฟ์แนวนอนไปทางขวา (แนะนำ)</span>
                    </div>
                    <div className="text-[11px] text-[#5c4639] mt-1 leading-relaxed">
                      แยกกลุ่มคอลัมน์ทีละเชลฟ์ต่อกันไปทางขวา (เว้นคั่น 1 คอลัมน์) พร้อม 4 ช่อง{' '}
                      <strong className="text-[#4a3a30]">ชื่อสินค้า | ราคาขาย | บาร์โค้ด | ชั้นที่วาง</strong>{' '}
                      และมี <strong>Dropdown เลือกชั้น</strong> (ค่าเริ่มต้น &ldquo;ไม่ระบุชั้น&rdquo;) ให้ทุกเชลฟ์ยกเว้น K1 ที่คงค่าบาน/ชั้นเดิมไว้
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportLayout('vertical');
                      setExportFeedback(null);
                    }}
                    className={`text-left p-3.5 rounded-xl border-2 transition-colors cursor-pointer ${
                      exportLayout === 'vertical'
                        ? 'border-[#5FB894] bg-[#eef9f3]'
                        : 'border-[#e7d7c3] bg-[#FAF6F0] hover:border-[#c8b29b]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#4a3a30]">
                      <Rows3 className="w-4 h-4 shrink-0 text-[#D96B43]" />
                      <span>ตารางแนวตั้งรวมทุกเชลฟ์ (10 คอลัมน์ครบ)</span>
                    </div>
                    <div className="text-[11px] text-[#6b4f3f] mt-1 leading-relaxed">
                      เรียงทุกรายการลงด้านล่างในตารางเดียว พร้อมคอลัมน์รหัสเชลฟ์ หมวดหมู่ ชั้น/บาน สต็อก และสถานะแสดง/ซ่อน
                    </div>
                  </button>
                </div>

                {/* Layout-specific details / toggle */}
                {exportLayout === 'horizontal' ? (
                  <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#e7d7c3] text-xs text-[#5c4639] space-y-1">
                    <div className="font-bold text-[#1f6b4e]">
                      รายละเอียด Dropdown ชั้นที่วางในไฟล์ Excel (.xlsx):
                    </div>
                    <div>
                      • <strong>เชลฟ์ทั่วไปทั้งหมด:</strong> มี Dropdown ให้กดเลือกทันที (
                      <span className="font-semibold">ไม่ระบุชั้น / ชั้น 1 / ชั้น 2 / ชั้น 3 / ชั้น 4</span>) โดยตั้งค่าเริ่มต้นเป็น{' '}
                      <span className="font-bold text-[#D96B43]">ไม่ระบุชั้น</span>
                    </div>
                    <div>
                      • <strong>K1_ตู้แช่เครื่องดื่ม:</strong> คงข้อมูลบาน 1–3 และชั้น 1–5 เดิมไว้ครบถ้วน (ไม่รีเซ็ตและไม่ทับด้วย Dropdown ของเชลฟ์อื่น)
                    </div>
                  </div>
                ) : (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF6F0] border border-[#e7d7c3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeEmptyTiers}
                      onChange={(e) => setIncludeEmptyTiers(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#5FB894] cursor-pointer shrink-0"
                    />
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-[#4a3a30]">
                        รวมทุกเชลฟ์และทุกชั้นที่ยังไม่มีสินค้า (สร้างแถวว่างพร้อมกรอกให้ครบทั้งร้าน)
                      </div>
                      <div className="text-[#7a6252]">
                        แถวที่ไม่ได้กรอกชื่อสินค้าจะถูกข้ามอัตโนมัติตอนนำเข้ากลับ
                      </div>
                    </div>
                  </label>
                )}

                {/* 3 Export Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    disabled={isExporting}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5FB894] text-white text-xs sm:text-sm font-bold hover:brightness-95 disabled:opacity-60 transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    {isExporting
                      ? 'กำลังสร้างไฟล์ Excel...'
                      : exportLayout === 'horizontal'
                      ? 'ดาวน์โหลด Excel (.xlsx พร้อม Dropdown)'
                      : 'ดาวน์โหลด Excel (.xlsx)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF6F0] border-2 border-[#5FB894] text-[#1f6b4e] text-xs sm:text-sm font-bold hover:bg-[#eef9f3] transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    ดาวน์โหลด CSV (Google Sheets)
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyForGoogleSheets}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D96B43] text-white text-xs sm:text-sm font-bold hover:brightness-95 transition cursor-pointer"
                  >
                    <ClipboardCopy className="w-4 h-4" />
                    คัดลอกไปวางใน Google Sheets
                  </button>
                </div>

                {exportFeedback && (
                  <div className="p-3 rounded-xl bg-[#eaf8f1] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{exportFeedback}</span>
                  </div>
                )}
              </div>

              {/* Single-Sheet Live Preview Table */}
              <div className="rounded-2xl bg-white border border-[#e7d7c3] overflow-hidden">
                <div className="px-4 py-3 bg-[#f7efe6] border-b border-[#eadbc8] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#5c4639] tabular-nums">
                    {exportLayout === 'horizontal'
                      ? `ตัวอย่างชีทเดียว "รวมทุกเชลฟ์" แบบเรียงแนวนอน (${filteredHorizontalBlocks.length} เชลฟ์เรียงไปทางขวา · เลื่อนซ้าย-ขวาได้)`
                      : `ตัวอย่างชีทเดียว "สินค้าทั้งหมด" แบบแนวตั้ง (${filteredExportRows.length} แถว)`}
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="sheet-zone-filter"
                      className="text-xs font-semibold text-[#7a6252]"
                    >
                      ดูเฉพาะเชลฟ์:
                    </label>
                    <select
                      id="sheet-zone-filter"
                      value={previewZoneFilter}
                      onChange={(e) => setPreviewZoneFilter(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-[#dccab5] bg-white text-xs font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                    >
                      <option value="ALL">ทุกเชลฟ์ ({allZoneOptions.length})</option>
                      {allZoneOptions.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {exportLayout === 'horizontal' ? (
                  <div className="overflow-x-auto max-h-[38vh] overflow-y-auto kk-scroll">
                    <table className="border-collapse text-xs text-left whitespace-nowrap">
                      <thead className="sticky top-0 z-10">
                        {/* Row 1: Merged Shelf Group Headers */}
                        <tr>
                          {visibleHorizontalPreviewBlocks.map((block, bIdx) => (
                            <FragmentBlockHeader
                              key={block.zone}
                              headerLabel={block.headerLabel}
                              isK1={block.isK1}
                              hasGapAfter={bIdx < visibleHorizontalPreviewBlocks.length - 1}
                            />
                          ))}
                        </tr>
                        {/* Row 2: 4 Sub-Headers per shelf */}
                        <tr className="bg-[#FAF6F0] text-[#6b4f3f] border-b border-[#eadbc8]">
                          {visibleHorizontalPreviewBlocks.map((block, bIdx) => (
                            <FragmentSubHeader
                              key={`${block.zone}-sub`}
                              hasGapAfter={bIdx < visibleHorizontalPreviewBlocks.length - 1}
                            />
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1e6d8]">
                        {Array.from({ length: horizontalPreviewMaxRows }, (_, rIdx) => (
                          <tr key={`hrow-${rIdx}`} className="bg-white">
                            {visibleHorizontalPreviewBlocks.map((block, bIdx) => {
                              const cell = block.rows[rIdx];
                              const hasGapAfter =
                                bIdx < visibleHorizontalPreviewBlocks.length - 1;
                              return (
                                <FragmentDataCells
                                  key={`${block.zone}-r${rIdx}`}
                                  cell={cell}
                                  isK1={block.isK1}
                                  hasGapAfter={hasGapAfter}
                                />
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredHorizontalBlocks.length > visibleHorizontalPreviewBlocks.length && (
                      <div className="py-2.5 px-4 text-xs font-semibold text-[#7a6252] bg-[#FAF6F0] border-t border-[#eadbc8]">
                        แสดงตัวอย่าง {visibleHorizontalPreviewBlocks.length} เชลฟ์แรกจากทั้งหมด{' '}
                        {filteredHorizontalBlocks.length} เชลฟ์ (เมื่อดาวน์โหลดหรือคัดลอกจะได้ครบทุกเชลฟ์เรียงต่อกันไปทางขวาครบทั้งหมด รวม K1_ตู้แช่เครื่องดื่ม)
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[38vh] overflow-y-auto kk-scroll">
                    <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                      <thead className="sticky top-0 z-10 bg-[#FAF6F0] border-b border-[#eadbc8] text-[#6b4f3f]">
                        <tr>
                          <th className="py-2 px-2.5 w-16">เชลฟ์</th>
                          <th className="py-2 px-2.5 w-32">ชื่อเชลฟ์</th>
                          <th className="py-2 px-2.5 w-32">หมวดหมู่</th>
                          <th className="py-2 px-2.5 w-20">ชั้น/บาน</th>
                          <th className="py-2 px-2.5 w-16">ชั้นตู้แช่</th>
                          <th className="py-2 px-2.5">ชื่อสินค้า</th>
                          <th className="py-2 px-2.5 w-20 text-right">ราคา</th>
                          <th className="py-2 px-2.5 w-32">บาร์โค้ด</th>
                          {stockCountingEnabled && (
                            <th className="py-2 px-2.5 w-16 text-right">คงเหลือ</th>
                          )}
                          <th className="py-2 px-2.5 w-16 text-center">สถานะ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1e6d8]">
                        {filteredExportRows.slice(0, 250).map((row, idx) => (
                          <tr
                            key={`${row.zone}-${row.shelfLevelLabel}-${row.fridgeTierLabel}-${row.name || 'empty'}-${idx}`}
                            className={
                              row.isPlaceholder
                                ? 'bg-[#fcf9f5] text-[#9c8473]'
                                : row.statusLabel === 'ซ่อน'
                                ? 'bg-[#fff7f5]'
                                : 'bg-white'
                            }
                          >
                            <td className="py-1.5 px-2.5 font-bold text-[#1f6b4e]">{row.zone}</td>
                            <td className="py-1.5 px-2.5 truncate max-w-[140px]">
                              {row.shelfName}
                            </td>
                            <td className="py-1.5 px-2.5 truncate max-w-[140px]">
                              {row.category}
                            </td>
                            <td className="py-1.5 px-2.5 tabular-nums whitespace-nowrap">
                              {row.shelfLevelLabel || '-'}
                            </td>
                            <td className="py-1.5 px-2.5 tabular-nums text-center">
                              {row.fridgeTierLabel ? `ชั้น ${row.fridgeTierLabel}` : '-'}
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold text-[#4a3a30]">
                              {row.name || (
                                <span className="italic text-[#b09a88]">(แถวว่างพร้อมกรอก)</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-bold text-[#D96B43] tabular-nums">
                              {row.price !== '' ? `${row.price}฿` : '-'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-[11px] tabular-nums">
                              {row.barcode || '-'}
                            </td>
                            {stockCountingEnabled && (
                              <td className="py-1.5 px-2.5 text-right tabular-nums">
                                {row.stock !== '' ? row.stock : '-'}
                              </td>
                            )}
                            <td className="py-1.5 px-2.5 text-center">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  row.statusLabel === 'ซ่อน'
                                    ? 'bg-[#fdeceb] text-[#c9413b]'
                                    : 'bg-[#eaf8f1] text-[#226e4f]'
                                }`}
                              >
                                {row.statusLabel}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {filteredExportRows.length > 250 && (
                          <tr>
                            <td
                              colSpan={stockCountingEnabled ? 10 : 9}
                              className="py-2.5 text-center text-xs font-semibold text-[#7a6252] bg-[#FAF6F0]"
                            >
                              แสดงตัวอย่าง 250 แถวแรก (เมื่อดาวน์โหลดหรือคัดลอกจะได้ครบทั้งหมด{' '}
                              {filteredExportRows.length} แถว)
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'import' && (
            <>
              {importSuccess && (
                <div className="p-3.5 rounded-2xl bg-[#eaf8f1] border border-[#5FB894] text-sm font-bold text-[#1f6b4e] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{importSuccess}</span>
                </div>
              )}

              {/* Import Mode Selector */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] space-y-2.5">
                <div className="text-xs font-bold text-[#6b4f3f]">
                  เลือกรูปแบบการนำเข้า (ระบบตรวจจับอัตโนมัติทั้งแบบชีทเดียวเรียงแนวนอนและตารางแนวตั้ง)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`text-left p-3 rounded-xl border-2 transition-colors cursor-pointer ${
                      importMode === 'merge'
                        ? 'border-[#5FB894] bg-[#eef9f3]'
                        : 'border-[#e7d7c3] bg-[#FAF6F0] hover:border-[#c8b29b]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#226e4f]">
                      1. อัปเดตและเพิ่มสินค้า (แนะนำ)
                    </div>
                    <div className="text-[11px] text-[#6b4f3f] mt-0.5">
                      อัปเดตราคา บาร์โค้ด และชั้นที่วางของสินค้าเดิมที่ตรงกัน และเพิ่มรายการใหม่ โดยคงข้อมูล K1 เดิมและไม่ลบเชลฟ์อื่น
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`text-left p-3 rounded-xl border-2 transition-colors cursor-pointer ${
                      importMode === 'replace'
                        ? 'border-[#D96B43] bg-[#fff4ee]'
                        : 'border-[#e7d7c3] bg-[#FAF6F0] hover:border-[#c8b29b]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#b54720]">
                      2. แทนที่สินค้าทั้งร้านด้วยชีทนี้
                    </div>
                    <div className="text-[11px] text-[#6b4f3f] mt-0.5">
                      ใช้ข้อมูลจากไฟล์/ชีทนี้เป็นชุดหลักของทั้งร้าน เหมาะเมื่อส่งออกไปจัดระเบียบ เลือกชั้น หรือลบรายการแล้วนำกลับเข้ามา
                    </div>
                  </button>
                </div>
              </div>

              {/* Upload File */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#4a3a30]">
                    1. อัปโหลดไฟล์ Excel (.xlsx / .xls) หรือ CSV ที่แก้ไขแล้ว
                  </div>
                  <div className="text-xs text-[#7a6252]">
                    รองรับทั้งไฟล์ชีทเดียวแบบเรียงแนวนอน (A1 | A2 | ... | K1) ที่เลือกชั้นจาก Dropdown แล้ว และไฟล์แนวตั้ง (แถวว่างจะถูกข้ามอัตโนมัติ)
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    เลือกไฟล์ Excel / CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadAllShopTemplateExcel()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-[#5c4639] text-xs font-bold hover:border-[#D96B43] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    ไฟล์ตัวอย่าง (.xlsx)
                  </button>
                </div>
              </div>

              {/* Copy & Paste from Google Sheets */}
              <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#4a3a30]">
                  <ClipboardPaste className="w-4 h-4 text-[#D96B43]" />
                  2. หรือคัดลอกจาก Google Sheets / Excel แล้ววางที่นี่ (Copy &amp; Paste)
                </div>
                <textarea
                  value={pasteText}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  rows={5}
                  placeholder={
                    'คลุมตารางใน Google Sheets (ตั้งแต่แถวชื่อเชลฟ์ A1_... ลงมา) แล้วกดคัดลอก (Ctrl+C) มาวาง (Ctrl+V) ที่นี่ได้เลย'
                  }
                  className="w-full p-3 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-mono text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none focus:border-[#5FB894] kk-scroll"
                />
                {importError && (
                  <div className="text-xs font-bold text-[#c9413b] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{importError}</span>
                  </div>
                )}
              </div>

              {/* Import Preview Table */}
              {parsedRows.length > 0 && (
                <div className="rounded-2xl bg-white border-2 border-[#D96B43] overflow-hidden">
                  <div className="px-4 py-3 bg-[#fff4ee] border-b border-[#f0d1c2] flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs sm:text-sm font-bold text-[#9c3e1b] tabular-nums">
                        ตรวจสอบข้อมูลก่อนนำเข้า: พบ {parsedValidCount} รายการสินค้า ·{' '}
                        {parsedZoneCount} เชลฟ์
                        {parsedRows.length > parsedValidCount && (
                          <span className="ml-2 text-[#c9413b]">
                            (มี {parsedRows.length - parsedValidCount} แถวที่ไม่ระบุรหัสเชลฟ์)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-[#1f6b4e]">
                        {detectedHorizontalImport
                          ? 'ตรวจพบโครงสร้าง: ชีทเดียวเรียงทุกเชลฟ์แนวนอน (คงข้อมูล K1 และหมวดหมู่เดิมอัตโนมัติ)'
                          : 'ตรวจพบโครงสร้าง: ตารางแนวตั้งรวมทั้งร้าน'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setParsedRows([]);
                          setPasteText('');
                          setDetectedHorizontalImport(false);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#6b4f3f] cursor-pointer"
                      >
                        ล้างข้อมูล
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={parsedValidCount === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 disabled:opacity-45 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        ยืนยันนำเข้าทั้งร้าน ({parsedValidCount} รายการ)
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-64 overflow-y-auto kk-scroll">
                    <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                      <thead className="sticky top-0 z-10 bg-[#FAF6F0] border-b border-[#eadbc8] text-[#6b4f3f]">
                        <tr>
                          <th className="py-2 px-2.5 w-16">เชลฟ์</th>
                          <th className="py-2 px-2.5">ชื่อสินค้า</th>
                          <th className="py-2 px-2.5 w-20 text-right">ราคา</th>
                          <th className="py-2 px-2.5 w-32">บาร์โค้ด</th>
                          <th className="py-2 px-2.5 w-28">ชั้นที่วาง</th>
                          <th className="py-2 px-2.5 w-28">หมายเหตุ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1e6d8]">
                        {parsedRows.slice(0, 200).map((row, idx) => (
                          <tr
                            key={`${row.rowNumber}-${idx}`}
                            className={!row.zone ? 'bg-[#fff2f0]' : 'bg-white'}
                          >
                            <td className="py-1.5 px-2.5 font-bold text-[#1f6b4e]">
                              {row.zone || '-'}
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold text-[#4a3a30]">
                              {row.name}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-bold text-[#D96B43] tabular-nums">
                              {row.price}฿
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-[11px] tabular-nums">
                              {row.barcode || '-'}
                            </td>
                            <td className="py-1.5 px-2.5 tabular-nums whitespace-nowrap">
                              {row.zone === 'K1'
                                ? row.k1LevelUnparsed
                                  ? 'คงค่า K1 เดิม'
                                  : `บาน ${row.shelf_level ?? 1} / ชั้น ${row.fridge_tier ?? 1}`
                                : row.shelf_level != null
                                ? `ชั้น ${row.shelf_level}`
                                : 'ไม่ระบุชั้น'}
                            </td>
                            <td className="py-1.5 px-2.5 text-[11px] text-[#b54720]">
                              {row.warning || (row.hidden ? 'ซ่อน' : 'พร้อมนำเข้า')}
                            </td>
                          </tr>
                        ))}
                        {parsedRows.length > 200 && (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-2 text-center text-xs font-semibold text-[#7a6252] bg-[#FAF6F0]"
                            >
                              แสดงตัวอย่าง 200 แถวแรก (จะนำเข้าครบทั้งหมด {parsedValidCount} รายการ)
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FragmentBlockHeader({
  headerLabel,
  isK1,
  hasGapAfter,
}: {
  headerLabel: string;
  isK1: boolean;
  hasGapAfter: boolean;
}) {
  return (
    <>
      <th
        colSpan={4}
        className={`py-2 px-3 text-center font-bold border border-[#dccab5] ${
          isK1
            ? 'bg-[#D96B43] text-white'
            : 'bg-[#5FB894] text-white'
        }`}
      >
        {headerLabel}
        {isK1 ? ' (คงค่าเดิม)' : ''}
      </th>
      {hasGapAfter && <th className="w-5 bg-[#f2e8dc] border-x border-[#eadbc8]" />}
    </>
  );
}

function FragmentSubHeader({ hasGapAfter }: { hasGapAfter: boolean }) {
  return (
    <>
      <th className="py-1.5 px-2.5 border-x border-[#eadbc8] min-w-[165px]">
        {HORIZONTAL_SUB_HEADERS[0]}
      </th>
      <th className="py-1.5 px-2 border-r border-[#eadbc8] text-right min-w-[64px]">
        {HORIZONTAL_SUB_HEADERS[1]}
      </th>
      <th className="py-1.5 px-2 border-r border-[#eadbc8] min-w-[108px]">
        {HORIZONTAL_SUB_HEADERS[2]}
      </th>
      <th className="py-1.5 px-2 border-r border-[#dccab5] min-w-[96px]">
        {HORIZONTAL_SUB_HEADERS[3]}
      </th>
      {hasGapAfter && <th className="w-5 bg-[#f2e8dc]" />}
    </>
  );
}

function FragmentDataCells({
  cell,
  isK1,
  hasGapAfter,
}: {
  cell?: {
    name: string;
    price: number | '';
    barcode: string;
    levelLabel: string;
    isEmptyPlaceholder?: boolean;
  };
  isK1: boolean;
  hasGapAfter: boolean;
}) {
  return (
    <>
      <td className="py-1.5 px-2.5 border-l border-r border-[#f1e6d8] max-w-[190px] truncate font-medium text-[#4a3a30]">
        {cell?.name || (cell?.isEmptyPlaceholder ? <span className="italic text-[#b6a08e]">(ว่าง)</span> : '')}
      </td>
      <td className="py-1.5 px-2 border-r border-[#f1e6d8] text-right font-bold text-[#D96B43] tabular-nums">
        {cell && cell.price !== '' ? `${cell.price}฿` : ''}
      </td>
      <td className="py-1.5 px-2 border-r border-[#f1e6d8] font-mono text-[11px] tabular-nums text-[#6b4f3f]">
        {cell?.barcode || ''}
      </td>
      <td className="py-1.5 px-2 border-r border-[#dccab5] tabular-nums">
        {cell?.levelLabel ? (
          <span
            className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold ${
              isK1
                ? 'bg-[#fdf1e6] text-[#9c5221]'
                : cell.levelLabel === 'ไม่ระบุชั้น'
                ? 'bg-[#f4ede4] text-[#7a6252]'
                : 'bg-[#e6f6ee] text-[#1f6b4e]'
            }`}
          >
            {cell.levelLabel}
            {!isK1 ? ' ▾' : ''}
          </span>
        ) : (
          ''
        )}
      </td>
      {hasGapAfter && <td className="w-5 bg-[#faf4ec]" />}
    </>
  );
}
