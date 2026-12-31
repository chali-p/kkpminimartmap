import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  Loader2,
  RefreshCw,
  ScanBarcode,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ShopProduct } from '../shop3d/createShopEngine';
import { K1_DOOR_CATEGORY_MAP } from '../shop3d/k1FridgeProducts';
import {
  ExtractedPdfBarcodeRow,
  MAX_CLOUD_PDF_BYTES,
  MAX_PDF_FILE_BYTES,
  RenderedPdfPage,
  ShelfBarcodePdfMeta,
  ShelfBarcodePdfRecord,
  extractBarcodesFromPdf,
  formatPdfSize,
  loadShelfBarcodePdf,
  removeShelfBarcodePdf,
  renderPdfPages,
  uploadShelfBarcodePdf,
} from '../shop3d/shelfBarcodePdfStore';

interface EditableExtractedRow extends ExtractedPdfBarcodeRow {
  selected: boolean;
  alreadyExists: boolean;
}

interface ShelfBarcodePdfPanelProps {
  zoneCode: string;
  shelfName: string;
  products: ShopProduct[];
  defaultCategory: string;
  onSaveProducts: (nextProducts: ShopProduct[]) => void;
  onMetaChanged?: (zoneCode: string, meta: ShelfBarcodePdfMeta | null) => void;
}

function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ShelfBarcodePdfPanel({
  zoneCode,
  shelfName,
  products,
  defaultCategory,
  onSaveProducts,
  onMetaChanged,
}: ShelfBarcodePdfPanelProps) {
  const normalizedZone = zoneCode.trim().toUpperCase();
  const isK1 = normalizedZone === 'K1';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [record, setRecord] = useState<ShelfBarcodePdfRecord | null>(null);
  const [cloudMetaOnly, setCloudMetaOnly] = useState<ShelfBarcodePdfMeta | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const [showPreview, setShowPreview] = useState(true);
  const [renderingPages, setRenderingPages] = useState(false);
  const [renderedPages, setRenderedPages] = useState<RenderedPdfPage[]>([]);
  const [totalPdfPages, setTotalPdfPages] = useState(0);

  const [extracting, setExtracting] = useState(false);
  const [extractedRows, setExtractedRows] = useState<EditableExtractedRow[]>([]);
  const [extractAttempted, setExtractAttempted] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const existingZoneBarcodes = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if ((p.zone || '').toUpperCase() === normalizedZone && p.barcode.trim()) {
        set.add(p.barcode.trim());
      }
    }
    return set;
  }, [products, normalizedZone]);

  // Manage object URL lifecycle for download
  useEffect(() => {
    if (!record?.blob) {
      setDownloadUrl(null);
      return;
    }
    const url = URL.createObjectURL(record.blob);
    setDownloadUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [record]);

  // Load saved PDF whenever shelf changes
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setConfirmDelete(false);
    setExtractedRows([]);
    setExtractAttempted(false);
    setRenderedPages([]);
    setTotalPdfPages(0);

    loadShelfBarcodePdf(normalizedZone)
      .then(({ record: loaded, cloudMetaOnly: metaOnly }) => {
        if (!active) return;
        setRecord(loaded);
        setCloudMetaOnly(metaOnly);
      })
      .catch(() => {
        if (!active) return;
        setRecord(null);
        setCloudMetaOnly(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [normalizedZone]);

  // Render preview pages when record & showPreview are active
  useEffect(() => {
    if (!record?.blob || !showPreview) return;
    let active = true;
    setRenderingPages(true);
    renderPdfPages(record.blob, 6, 1.35)
      .then(({ pageCount, pages }) => {
        if (!active) return;
        setTotalPdfPages(pageCount);
        setRenderedPages(pages);
      })
      .catch(() => {
        if (!active) return;
        setRenderedPages([]);
      })
      .finally(() => {
        if (active) setRenderingPages(false);
      });
    return () => {
      active = false;
    };
  }, [record, showPreview]);

  const handleFileSelected = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setUploading(true);
      setErrorMsg(null);
      setStatusMsg(null);
      setConfirmDelete(false);
      setExtractedRows([]);
      setExtractAttempted(false);
      try {
        const result = await uploadShelfBarcodePdf(normalizedZone, file);
        setRecord(result.record);
        setCloudMetaOnly(null);
        setShowPreview(true);
        onMetaChanged?.(normalizedZone, {
          zoneCode: result.record.zoneCode,
          fileName: result.record.fileName,
          fileSize: result.record.fileSize,
          pageCount: result.record.pageCount,
          uploadedAt: result.record.uploadedAt,
          syncedToCloud: result.record.syncedToCloud,
        });
        if (result.cloudStatus === 'synced') {
          setStatusMsg(`อัปโหลดไฟล์ PDF บาร์โค้ดเชลฟ์ ${normalizedZone} และซิงค์ออนไลน์เรียบร้อยแล้ว`);
        } else if (result.cloudStatus === 'local_large') {
          setStatusMsg(
            `อัปโหลดไฟล์ PDF เชลฟ์ ${normalizedZone} สำเร็จ (ไฟล์ใหญ่กว่า ${formatPdfSize(
              MAX_CLOUD_PDF_BYTES
            )} จึงบันทึกเก็บไว้ในเครื่องนี้)`
          );
        } else {
          setStatusMsg(`บันทึกไฟล์ PDF บาร์โค้ดเชลฟ์ ${normalizedZone} ลงในเครื่องนี้เรียบร้อยแล้ว`);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดไฟล์ PDF ได้');
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [normalizedZone, onMetaChanged]
  );

  const handleRemovePdf = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    await removeShelfBarcodePdf(normalizedZone);
    setRecord(null);
    setCloudMetaOnly(null);
    setRenderedPages([]);
    setExtractedRows([]);
    setExtractAttempted(false);
    setConfirmDelete(false);
    onMetaChanged?.(normalizedZone, null);
    setStatusMsg(`ลบไฟล์ PDF บาร์โค้ดของเชลฟ์ ${normalizedZone} เรียบร้อยแล้ว`);
  };

  const handleExtractBarcodes = async () => {
    if (!record?.blob) return;
    setExtracting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setExtractAttempted(true);
    try {
      const rows = await extractBarcodesFromPdf(record.blob);
      const editable: EditableExtractedRow[] = rows.map((row) => {
        const alreadyExists = existingZoneBarcodes.has(row.barcode);
        return {
          ...row,
          alreadyExists,
          selected: !alreadyExists,
        };
      });
      setExtractedRows(editable);
      if (editable.length === 0) {
        setStatusMsg(
          'ไม่พบตัวเลขบาร์โค้ดแบบข้อความในไฟล์ PDF นี้ (หากไฟล์เป็นภาพสแกน ยังสามารถเปิดดูและดาวน์โหลด PDF ได้ตามปกติ)'
        );
      } else {
        setStatusMsg(`ตรวจพบบาร์โค้ดในไฟล์ PDF ทั้งหมด ${editable.length} รายการ`);
      }
    } catch {
      setErrorMsg('ไม่สามารถอ่านข้อความจากไฟล์ PDF นี้ได้');
    } finally {
      setExtracting(false);
    }
  };

  const selectedExtractCount = useMemo(
    () => extractedRows.filter((r) => r.selected).length,
    [extractedRows]
  );

  const handleImportExtractedRows = () => {
    const chosen = extractedRows.filter((r) => r.selected);
    if (chosen.length === 0) return;

    const existingByBarcode = new Map<string, ShopProduct>();
    for (const p of products) {
      if ((p.zone || '').toUpperCase() === normalizedZone && p.barcode.trim()) {
        existingByBarcode.set(p.barcode.trim(), p);
      }
    }

    const updatedProducts = [...products];
    let addedCount = 0;
    let updatedCount = 0;

    for (const row of chosen) {
      const existing = existingByBarcode.get(row.barcode);
      if (existing) {
        const idx = updatedProducts.findIndex((p) => p.id === existing.id);
        if (idx >= 0) {
          updatedProducts[idx] = {
            ...updatedProducts[idx],
            name: row.name.trim() || updatedProducts[idx].name,
            price: row.price > 0 ? row.price : updatedProducts[idx].price,
            shelf_level: row.shelf_level ?? updatedProducts[idx].shelf_level,
          };
          updatedCount += 1;
        }
      } else {
        const newProduct: ShopProduct = {
          id: 'pdf-' + Math.random().toString(36).slice(2, 10),
          name: row.name.trim() || `สินค้า ${row.barcode.slice(-4)}`,
          size: '',
          price: Math.max(0, Number(row.price) || 0),
          zone: normalizedZone,
          category: isK1 ? K1_DOOR_CATEGORY_MAP[1] : defaultCategory || 'สินค้าทั่วไป',
          shelf_level: isK1 ? 1 : row.shelf_level,
          fridge_tier: isK1 ? 1 : null,
          barcode: row.barcode,
          image_url: '',
          hidden: false,
          stock: 10,
        };
        updatedProducts.push(newProduct);
        addedCount += 1;
      }
    }

    onSaveProducts(updatedProducts);
    setExtractedRows([]);
    setExtractAttempted(false);
    const parts: string[] = [];
    if (addedCount > 0) parts.push(`เพิ่มใหม่ ${addedCount} รายการ`);
    if (updatedCount > 0) parts.push(`อัปเดต ${updatedCount} รายการ`);
    setStatusMsg(`นำเข้าบาร์โค้ดเข้าเชลฟ์ ${normalizedZone} เรียบร้อย (${parts.join(' · ')})`);
  };

  return (
    <div className="space-y-4">
      {/* Hidden PDF file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          void handleFileSelected(picked);
        }}
      />

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = e.dataTransfer.files?.[0] || null;
          void handleFileSelected(dropped);
        }}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
          dragOver
            ? 'border-[#5FB894] bg-[#eef9f3]'
            : 'border-[#d9c5ae] bg-white hover:border-[#D96B43]'
        }`}
      >
        <div className="mx-auto w-11 h-11 rounded-2xl bg-[#FAF6F0] border border-[#e7d7c3] flex items-center justify-center text-[#D96B43] mb-2.5">
          {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
        </div>
        <div className="text-sm font-bold text-[#4a3a30]">
          {record
            ? `อัปโหลดไฟล์ PDF บาร์โค้ดใหม่แทนที่ของเดิม (เชลฟ์ ${normalizedZone})`
            : `อัปโหลดไฟล์ PDF บาร์โค้ดเชลฟ์ ${normalizedZone} (${shelfName || 'ชั้นวาง'})`}
        </div>
        <p className="text-xs text-[#7a6252] mt-1">
          ลากไฟล์ .pdf มาวางที่นี่ หรือกดปุ่มด้านล่าง · รองรับขนาดสูงสุด {formatPdfSize(MAX_PDF_FILE_BYTES)}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 active:scale-95 transition disabled:opacity-60 cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            {uploading ? 'กำลังอัปโหลด...' : record ? 'เปลี่ยนไฟล์ PDF' : 'เลือกไฟล์ PDF บาร์โค้ด'}
          </button>
        </div>
      </div>

      {/* Status / Error Banners */}
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-[#fdeeee] border border-[#e7a6a1] text-xs font-semibold text-[#b83227] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-2xl bg-[#eef9f3] border border-[#8fd3b5] text-xs font-semibold text-[#1f6b4e] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="p-6 rounded-2xl bg-white border border-[#e7d7c3] flex items-center justify-center gap-2 text-xs font-semibold text-[#7a6252]">
          <Loader2 className="w-4 h-4 animate-spin text-[#D96B43]" />
          <span>กำลังโหลดไฟล์ PDF บาร์โค้ดของเชลฟ์ {normalizedZone}...</span>
        </div>
      )}

      {/* Remote metadata notice when large file was uploaded on another device */}
      {!loading && !record && cloudMetaOnly && (
        <div className="p-4 rounded-2xl bg-[#fff8ee] border border-[#e8cfa5] text-xs text-[#6b4f3f] space-y-1.5">
          <div className="font-bold text-[#4a3a30] flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-[#D96B43]" />
            <span>เชลฟ์นี้เคยอัปโหลดไฟล์ {cloudMetaOnly.fileName} จากเครื่องอื่น</span>
          </div>
          <p>
            ขนาด {formatPdfSize(cloudMetaOnly.fileSize)} ({cloudMetaOnly.pageCount} หน้า) · อัปเดตเมื่อ{' '}
            {formatThaiDateTime(cloudMetaOnly.uploadedAt)} — ไฟล์ใหญ่กว่า {formatPdfSize(MAX_CLOUD_PDF_BYTES)} จึงเก็บในเครื่องที่อัปโหลด กรุณาอัปโหลดไฟล์ในเครื่องนี้หากต้องการเปิดดู
          </p>
        </div>
      )}

      {/* Active Uploaded PDF Card + Preview + Barcode Extractor */}
      {!loading && record && (
        <div className="rounded-2xl bg-white border border-[#e7d7c3] overflow-hidden">
          {/* File Metadata Header */}
          <div className="p-4 bg-[#FAF6F0] border-b border-[#eadbc8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#D96B43] text-white flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#4a3a30] truncate" title={record.fileName}>
                  {record.fileName}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#7a6252] mt-0.5">
                  <span className="font-semibold">{formatPdfSize(record.fileSize)}</span>
                  <span>·</span>
                  <span>{totalPdfPages || record.pageCount} หน้า</span>
                  <span>·</span>
                  <span>อัปเดต {formatThaiDateTime(record.uploadedAt)}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold ${
                      record.syncedToCloud
                        ? 'bg-[#e6f6ee] text-[#1f6b4e]'
                        : 'bg-[#f4ece2] text-[#7a6252]'
                    }`}
                  >
                    {record.syncedToCloud ? (
                      <>
                        <Cloud className="w-3 h-3" />
                        ซิงค์ออนไลน์
                      </>
                    ) : (
                      <>
                        <HardDrive className="w-3 h-3" />
                        เก็บในเครื่อง
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#D96B43] cursor-pointer"
              >
                {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPreview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่าง'}
              </button>

              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download={record.fileName}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#5FB894] text-xs font-bold text-[#1f6b4e] hover:bg-[#eef9f3]"
                >
                  <Download className="w-3.5 h-3.5" />
                  ดาวน์โหลด
                </a>
              )}

              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtractBarcodes()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 disabled:opacity-60 cursor-pointer"
              >
                {extracting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ScanBarcode className="w-3.5 h-3.5" />
                )}
                ดึงบาร์โค้ดเข้าตาราง
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#e7b5b0] text-xs font-bold text-[#b83227] hover:bg-[#fdeeee] cursor-pointer"
                  aria-label="ลบไฟล์ PDF"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบ
                </button>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleRemovePdf()}
                    className="px-2.5 py-1.5 rounded-xl bg-[#c9413b] text-white text-xs font-bold cursor-pointer"
                  >
                    ยืนยันลบ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#6b4f3f] cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Extracted Barcodes Review Table */}
          {extractedRows.length > 0 && (
            <div className="p-4 bg-[#f5fbf8] border-b border-[#cfe9dc] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1f6b4e]">
                    รายการบาร์โค้ดที่อ่านได้จากไฟล์ PDF ({extractedRows.length} รายการ)
                  </div>
                  <div className="text-[11px] text-[#4b7c68]">
                    ตรวจสอบหรือแก้ไขชื่อสินค้า/ราคาได้ก่อนกดนำเข้าลงเชลฟ์ {normalizedZone}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = selectedExtractCount === extractedRows.length;
                      setExtractedRows((prev) =>
                        prev.map((row) => ({ ...row, selected: !allSelected }))
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-[#9fd4bc] text-[11px] font-bold text-[#1f6b4e] cursor-pointer"
                  >
                    {selectedExtractCount === extractedRows.length ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedExtractCount === 0}
                    onClick={handleImportExtractedRows}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1f6b4e] text-white text-xs font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    นำเข้า {selectedExtractCount} รายการลงเชลฟ์ {normalizedZone}
                  </button>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto kk-scroll rounded-xl border border-[#d6ebe0] bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#eef7f2] text-[#2c624c] sticky top-0">
                    <tr>
                      <th className="py-2 px-2.5 w-8">เลือก</th>
                      <th className="py-2 px-2.5">บาร์โค้ด</th>
                      <th className="py-2 px-2.5">ชื่อสินค้า</th>
                      <th className="py-2 px-2.5 w-24 text-right">ราคา (บาท)</th>
                      <th className="py-2 px-2.5 w-20 text-center">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf4f0]">
                    {extractedRows.map((row, idx) => (
                      <tr key={row.barcode} className={row.selected ? 'bg-white' : 'bg-[#fafaf9] opacity-65'}>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setExtractedRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, selected: checked } : item))
                              );
                            }}
                            className="w-4 h-4 accent-[#5FB894] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-bold text-[#4a3a30] tabular-nums">
                          {row.barcode}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setExtractedRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                              );
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-[#e3d5c3] text-xs text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                          />
                        </td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="number"
                            min={0}
                            value={row.price}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setExtractedRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, price: val } : item))
                              );
                            }}
                            className="w-full px-2 py-1 rounded-lg border border-[#e3d5c3] text-xs text-right font-bold text-[#D96B43] tabular-nums focus:outline-none focus:border-[#5FB894]"
                          />
                        </td>
                        <td className="py-1.5 px-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              row.alreadyExists
                                ? 'bg-[#fdf1e2] text-[#a8621c]'
                                : 'bg-[#e6f6ee] text-[#1f6b4e]'
                            }`}
                          >
                            {row.alreadyExists ? 'มีอยู่แล้ว' : 'ใหม่'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {extractAttempted && extractedRows.length === 0 && !extracting && (
            <div className="px-4 py-2.5 bg-[#fffaf2] border-b border-[#efe2cf] text-[11px] text-[#7a6252] flex items-center justify-between gap-2">
              <span>หากต้องการเพิ่มบาร์โค้ดด้วยมือ สามารถเปิดดูตัวอย่างไฟล์ PDF ด้านล่างแล้วกรอกในแท็บรายการสินค้าได้</span>
              <button
                type="button"
                onClick={() => void handleExtractBarcodes()}
                className="inline-flex items-center gap-1 text-[#D96B43] font-bold shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                ลองอ่านอีกครั้ง
              </button>
            </div>
          )}

          {/* Rendered PDF Preview Pages */}
          {showPreview && (
            <div className="p-4 bg-[#f7f2eb]">
              {renderingPages ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-[#7a6252]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D96B43]" />
                  <span>กำลังแสดงตัวอย่างหน้า PDF...</span>
                </div>
              ) : renderedPages.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#7a6252]">
                    <span>
                      ตัวอย่างเอกสาร PDF บาร์โค้ดเชลฟ์ {normalizedZone} (แสดง {renderedPages.length} จาก{' '}
                      {totalPdfPages} หน้า)
                    </span>
                    {totalPdfPages > renderedPages.length && (
                      <span>ดาวน์โหลดไฟล์เพื่อดูครบทั้ง {totalPdfPages} หน้า</span>
                    )}
                  </div>
                  <div className="space-y-3 max-h-[420px] overflow-y-auto kk-scroll pr-1">
                    {renderedPages.map((page) => (
                      <div
                        key={page.pageNumber}
                        className="rounded-xl bg-white border border-[#e3d5c3] shadow-sm overflow-hidden"
                      >
                        <div className="px-3 py-1 bg-[#FAF6F0] border-b border-[#efe3d4] text-[10px] font-bold text-[#8a7160]">
                          หน้า {page.pageNumber} / {totalPdfPages}
                        </div>
                        <img
                          src={page.dataUrl}
                          alt={`PDF บาร์โค้ดเชลฟ์ ${normalizedZone} หน้า ${page.pageNumber}`}
                          className="w-full h-auto block"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-[#7a6252]">
                  ไม่สามารถแสดงตัวอย่างหน้า PDF ได้ กดปุ่ม &ldquo;ดาวน์โหลด&rdquo; เพื่อเปิดไฟล์
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
