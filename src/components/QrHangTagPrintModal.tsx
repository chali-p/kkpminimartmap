import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  QrCode,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  downloadQrHangTagsPdf,
  getA4HangTagSpec,
  type HangTagLayoutMode,
} from '../shop3d/qrHangTagPdf';

interface QrHangTagPrintModalProps {
  open: boolean;
  items: ShopItem[];
  products: ShopProduct[];
  showShopName?: boolean;
  onPreviewShelfUrl: (shelfCode: string) => void;
  onClose: () => void;
}

interface ShelfTagEntry {
  code: string;
  name: string;
  productCount: number;
  url: string;
}

function compareShelfCode(a: string, b: string): number {
  const re = /^([A-Za-z]+)(\d+)(.*)$/;
  const ma = a.match(re);
  const mb = b.match(re);
  if (ma && mb) {
    if (ma[1] !== mb[1]) return ma[1].localeCompare(mb[1], 'en');
    const na = Number(ma[2]);
    const nb = Number(mb[2]);
    if (na !== nb) return na - nb;
    return ma[3].localeCompare(mb[3], 'en');
  }
  return a.localeCompare(b, 'en', { numeric: true });
}

function chunkArray<T>(list: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size));
  }
  return chunks;
}

export function QrHangTagPrintModal({
  open,
  items,
  products,
  showShopName = false,
  onPreviewShelfUrl,
  onClose,
}: QrHangTagPrintModalProps) {
  const [tagsPerPage, setTagsPerPage] = useState<HangTagLayoutMode>(9);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [printMode, setPrintMode] = useState<'selected' | 'all'>('selected');
  const [downloadingMode, setDownloadingMode] = useState<'selected' | 'all' | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const qrSvgMapRef = useRef<Map<string, SVGSVGElement>>(new Map());

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';

  // Deduplicated, naturally sorted list of all coded shelves & fridges in the shop
  const shelves = useMemo<ShelfTagEntry[]>(() => {
    const countByZone = new Map<string, number>();
    for (const p of products) {
      if (p.hidden) continue;
      const z = (p.zone || '').trim().toUpperCase();
      if (!z) continue;
      countByZone.set(z, (countByZone.get(z) || 0) + 1);
    }

    const byCode = new Map<string, ShelfTagEntry>();
    for (const it of items) {
      const code = (it.code || '').trim().toUpperCase();
      if (!code) continue;
      if (byCode.has(code)) continue;
      byCode.set(code, {
        code,
        name: it.name?.trim() || (code === 'K1' ? 'ตู้แช่เครื่องดื่ม' : `เชลฟ์ ${code}`),
        productCount: countByZone.get(code) || 0,
        url: `${originUrl}/?shelf=${encodeURIComponent(code)}`,
      });
    }

    // Also include any zone present in products even if not matched by an item
    for (const [code, count] of countByZone.entries()) {
      if (!byCode.has(code)) {
        byCode.set(code, {
          code,
          name: code === 'K1' ? 'ตู้แช่เครื่องดื่ม' : `เชลฟ์ ${code}`,
          productCount: count,
          url: `${originUrl}/?shelf=${encodeURIComponent(code)}`,
        });
      }
    }

    return Array.from(byCode.values()).sort((a, b) => compareShelfCode(a.code, b.code));
  }, [items, products, originUrl]);

  // Select all shelves by default each time the modal opens
  useEffect(() => {
    if (!open) return;
    setSelectedCodes(new Set(shelves.map((s) => s.code)));
    setSearchQuery('');
    setPrintMode('selected');
    setDownloadNotice(null);
  }, [open, shelves]);

  const filteredShelves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return shelves;
    return shelves.filter(
      (s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [shelves, searchQuery]);

  const selectedShelves = useMemo(
    () => shelves.filter((s) => selectedCodes.has(s.code)),
    [shelves, selectedCodes]
  );

  const shelvesToPrint = printMode === 'all' ? shelves : selectedShelves;
  const printPages = useMemo(
    () => chunkArray(shelvesToPrint, tagsPerPage),
    [shelvesToPrint, tagsPerPage]
  );

  const pageSpec = useMemo(() => getA4HangTagSpec(tagsPerPage), [tagsPerPage]);

  const toggleShelf = (code: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedCodes(new Set(shelves.map((s) => s.code)));
  };

  const clearSelection = () => {
    setSelectedCodes(new Set());
  };

  const triggerPrint = (mode: 'selected' | 'all') => {
    if (mode === 'selected' && selectedShelves.length === 0) return;
    if (mode === 'all' && shelves.length === 0) return;
    setPrintMode(mode);
    // Allow React portal to flush updated print sheet DOM before invoking browser print
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 80);
    });
  };

  const triggerDownloadPdf = async (mode: 'selected' | 'all') => {
    const targetTags = mode === 'all' ? shelves : selectedShelves;
    if (targetTags.length === 0) return;
    setDownloadingMode(mode);
    setDownloadNotice(null);
    try {
      const result = await downloadQrHangTagsPdf({
        tags: targetTags,
        tagsPerPage,
        showShopName,
        qrSvgLookup: qrSvgMapRef.current,
      });
      setDownloadNotice({
        kind: 'success',
        text: `ดาวน์โหลดไฟล์ ${result.fileName} เรียบร้อยแล้ว (${result.pageCount} หน้า A4 · ขอบกระดาษ ${pageSpec.marginMm} มม. รอบด้าน)`,
      });
    } catch (err) {
      setDownloadNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setDownloadingMode(null);
    }
  };

  if (!open) return null;

  const totalSelectedPages = Math.max(1, Math.ceil(selectedShelves.length / tagsPerPage));
  const isNine = tagsPerPage === 9;

  const printSheetPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="kk-print-only" aria-hidden="true">
            {printPages.map((pageItems, pageIdx) => (
              <div
                key={`page-${pageIdx}`}
                className={`kk-print-page ${
                  isNine ? 'kk-print-page-9' : 'kk-print-page-6'
                }`}
              >
                {pageItems.map((tag) => (
                  <div key={tag.code} className="kk-print-tag">
                    {/* Top Punch Hole Circle */}
                    <div
                      style={{
                        width: isNine ? '5.8mm' : '7.5mm',
                        height: isNine ? '5.8mm' : '7.5mm',
                        borderRadius: '9999px',
                        border: '1.4px solid #8a7160',
                        backgroundColor: '#ffffff',
                        flexShrink: 0,
                      }}
                    />

                    {/* Shelf Code & Zone Name */}
                    <div style={{ textAlign: 'center', width: '100%' }}>
                      <div
                        style={{
                          fontSize: isNine ? '15pt' : '21pt',
                          fontWeight: 800,
                          lineHeight: 1.05,
                          color: '#1f6b4e',
                          letterSpacing: '0.02em',
                        }}
                      >
                        {tag.code}
                      </div>
                      <div
                        style={{
                          fontSize: isNine ? '8.5pt' : '10.5pt',
                          fontWeight: 700,
                          color: '#4a3a30',
                          marginTop: isNine ? '1mm' : '1.5mm',
                          lineHeight: 1.2,
                          maxHeight: isNine ? '7.8mm' : '10mm',
                          overflow: 'hidden',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                        }}
                      >
                        {tag.name}
                      </div>
                    </div>

                    {/* Crisp Vector QR Code */}
                    <div
                      style={{
                        padding: isNine ? '1.8mm' : '2.6mm',
                        borderRadius: '9px',
                        border: '1.4px solid #d9ebe2',
                        backgroundColor: '#ffffff',
                        lineHeight: 0,
                        flexShrink: 0,
                      }}
                    >
                      <QRCodeSVG
                        value={tag.url}
                        size={isNine ? 92 : 136}
                        bgColor="#ffffff"
                        fgColor="#2b211b"
                        level="M"
                      />
                    </div>

                    {/* Bottom Scan Caption */}
                    <div style={{ textAlign: 'center', width: '100%' }}>
                      <div
                        style={{
                          fontSize: isNine ? '8pt' : '10pt',
                          fontWeight: 800,
                          color: '#2b211b',
                          lineHeight: 1.15,
                        }}
                      >
                        สแกนดูสินค้าและเช็กราคา
                      </div>
                      {showShopName && (
                        <div
                          style={{
                            fontSize: isNine ? '6.2pt' : '7.5pt',
                            fontWeight: 600,
                            color: '#8a7160',
                            marginTop: '0.6mm',
                            lineHeight: 1.1,
                          }}
                        >
                          kookkikminimart
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#2d221b]/55 kk-no-print"
        role="dialog"
        aria-modal="true"
        aria-label="พิมพ์ป้ายห้อย QR ประจำเชลฟ์"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Offscreen full QR SVG registry so PDF download works for all shelves regardless of search filter */}
        <div
          aria-hidden="true"
          className="fixed -left-[9999px] -top-[9999px] w-0 h-0 overflow-hidden pointer-events-none"
        >
          {shelves.map((tag) => (
            <QRCodeSVG
              key={`pdf-src-${tag.code}`}
              value={tag.url}
              size={256}
              bgColor="#ffffff"
              fgColor="#2b211b"
              level="M"
              ref={(el) => {
                if (el) qrSvgMapRef.current.set(tag.code, el);
                else qrSvgMapRef.current.delete(tag.code);
              }}
            />
          ))}
        </div>

        <div className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-[#eaf8f1] text-[#1f6b4e] flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#4a3a30] truncate">
                  🏷️ พิมพ์ / ดาวน์โหลดป้ายห้อย QR ประจำเชลฟ์ (A4)
                </h2>
                <p className="text-xs text-[#7a6252] truncate">
                  1 QR ใช้ได้ทั้งลูกค้าและพนักงาน · ลิงก์อัตโนมัติ:{' '}
                  <span className="font-mono text-[#1f6b4e]">{originUrl}/?shelf=...</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
              aria-label="ปิดหน้าพิมพ์ป้าย QR"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Controls Toolbar */}
          <div className="px-4 sm:px-6 py-3 bg-[#f5ede3] border-b border-[#eadbc8] space-y-2.5 shrink-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              {/* Search & Selection Helpers */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center bg-white border border-[#dccab5] focus-within:border-[#5FB894] rounded-xl min-w-[200px] flex-1 sm:flex-none">
                  <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ค้นหารหัสหรือชื่อเชลฟ์..."
                    className="w-full py-2 pl-2 pr-8 text-xs sm:text-sm bg-transparent focus:outline-none text-[#4a3a30]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 p-1 text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
                      aria-label="ล้างคำค้นหาเชลฟ์"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={selectAll}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#5FB894]" />
                  เลือกทั้งหมด ({shelves.length})
                </button>

                <button
                  type="button"
                  onClick={clearSelection}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#7a6252] hover:border-[#D96B43] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  ล้างที่เลือก
                </button>
              </div>

              {/* A4 Layout Toggle */}
              <div
                className="inline-flex rounded-xl bg-white border border-[#dccab5] p-0.5 self-start lg:self-auto"
                role="group"
                aria-label="จำนวนป้ายต่อหน้า A4"
              >
                <button
                  type="button"
                  onClick={() => setTagsPerPage(6)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    tagsPerPage === 6
                      ? 'bg-[#5FB894] text-white'
                      : 'text-[#6b4f3f] hover:bg-[#FAF6F0]'
                  }`}
                >
                  6 ป้าย / หน้า (2×3)
                </button>
                <button
                  type="button"
                  onClick={() => setTagsPerPage(9)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    tagsPerPage === 9
                      ? 'bg-[#5FB894] text-white'
                      : 'text-[#6b4f3f] hover:bg-[#FAF6F0]'
                  }`}
                >
                  9 ป้าย / หน้า (3×3)
                </button>
              </div>
            </div>

            {/* Download PDF & Print Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e7d7c3]">
              {/* Exact Page & Margin Specification Summary */}
              <div className="text-[11px] font-semibold text-[#6b4f3f] tabular-nums">
                กระดาษ A4 แนวตั้ง ({pageSpec.pageWidthMm}×{pageSpec.pageHeightMm} มม.) · ขอบกระดาษ{' '}
                <strong className="text-[#1f6b4e]">{pageSpec.marginMm} มม. รอบด้าน</strong> · ช่องไฟ{' '}
                {pageSpec.gapXMm}×{pageSpec.gapYMm} มม. · ขนาดป้าย{' '}
                {pageSpec.cardWidthMm.toFixed(1)}×{pageSpec.cardHeightMm.toFixed(1)} มม. (พอดี 1 หน้า/ชุด ไม่ล้นหน้า 2)
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={selectedShelves.length === 0 || downloadingMode !== null}
                  onClick={() => void triggerDownloadPdf('selected')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1f6b4e] text-white text-xs font-extrabold hover:brightness-110 active:scale-95 disabled:opacity-45 transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {downloadingMode === 'selected' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  ดาวน์โหลด PDF ที่เลือก ({selectedShelves.length})
                </button>

                <button
                  type="button"
                  disabled={shelves.length === 0 || downloadingMode !== null}
                  onClick={() => void triggerDownloadPdf('all')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border-2 border-[#1f6b4e] text-[#1f6b4e] text-xs font-extrabold hover:bg-[#eaf8f1] disabled:opacity-45 transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {downloadingMode === 'all' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  ดาวน์โหลด PDF ทั้งหมด
                </button>

                <button
                  type="button"
                  disabled={selectedShelves.length === 0 || downloadingMode !== null}
                  onClick={() => triggerPrint('selected')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border-2 border-[#5FB894] text-[#1f6b4e] text-xs font-extrabold hover:bg-[#eaf8f1] disabled:opacity-45 transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  พิมพ์ที่เลือก ({selectedShelves.length})
                </button>

                <button
                  type="button"
                  disabled={shelves.length === 0 || downloadingMode !== null}
                  onClick={() => triggerPrint('all')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-extrabold hover:brightness-95 active:scale-95 disabled:opacity-45 transition shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  พิมพ์ทั้งหมด
                </button>
              </div>
            </div>
          </div>

          {/* Preview Grid of Hang-Tag Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-6">
            {downloadNotice && (
              <div
                className={`mb-3 p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                  downloadNotice.kind === 'success'
                    ? 'bg-[#eef9f3] border-[#8fd3b5] text-[#1f6b4e]'
                    : 'bg-[#fdeeee] border-[#e7a6a1] text-[#b83227]'
                }`}
              >
                {downloadNotice.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{downloadNotice.text}</span>
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7a6252]">
              <span className="font-semibold tabular-nums">
                เลือกไว้ {selectedShelves.length} จาก {shelves.length} เชลฟ์ · จัดหน้ากระดาษ A4 ได้{' '}
                {selectedShelves.length > 0 ? totalSelectedPages : 0} หน้า (แบบ {tagsPerPage}{' '}
                ป้าย/หน้า มีวงกลมเจาะรูและเส้นประตัด)
              </span>
              <span className="text-[#1f6b4e] font-bold">
                คลิกที่ป้ายเพื่อติ๊กเลือก / ยกเลิกการพิมพ์หรือดาวน์โหลด
              </span>
            </div>

            {filteredShelves.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#8a7160] bg-white rounded-2xl border border-[#eadbc8]">
                ไม่พบเชลฟ์ที่ตรงกับคำค้นหา “{searchQuery}”
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  tagsPerPage === 6
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                }`}
              >
                {filteredShelves.map((tag) => {
                  const isSelected = selectedCodes.has(tag.code);
                  return (
                    <div
                      key={tag.code}
                      onClick={() => toggleShelf(tag.code)}
                      className={`group relative rounded-2xl bg-white p-4 border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-[#5FB894] shadow-md ring-2 ring-[#5FB894]/25'
                          : 'border-[#d6c4b2] opacity-65 hover:opacity-100 hover:border-[#b9a491]'
                      }`}
                    >
                      {/* Checkbox Corner Indicator */}
                      <div className="w-full flex items-center justify-between">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border-2 transition ${
                            isSelected
                              ? 'bg-[#5FB894] border-[#5FB894] text-white'
                              : 'bg-white border-[#ccb8a4] text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>

                        {/* Top Punch-Hole Circle Preview */}
                        <span
                          className="w-6 h-6 rounded-full border-2 border-[#a58c78] bg-[#FAF6F0]"
                          title="ตำแหน่งเจาะรูสำหรับห้อยเชลฟ์"
                          aria-hidden="true"
                        />

                        {/* Quick preview button for this shelf's /?shelf=CODE flow */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPreviewShelfUrl(tag.code);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF6F0] border border-[#e2d2be] text-[11px] font-bold text-[#6b4f3f] hover:border-[#5FB894] hover:text-[#1f6b4e] cursor-pointer"
                          title={`ทดสอบเปิดหน้า /?shelf=${tag.code}`}
                        >
                          <ExternalLink className="w-3 h-3" />
                          ทดสอบ
                        </button>
                      </div>

                      {/* Shelf Code & Zone Name */}
                      <div className="text-center space-y-0.5 px-1">
                        <div className="text-2xl font-extrabold text-[#1f6b4e] tracking-wide leading-tight">
                          {tag.code}
                        </div>
                        <div className="text-sm font-bold text-[#4a3a30] line-clamp-2 min-h-[2.25rem] flex items-center justify-center">
                          {tag.name}
                        </div>
                      </div>

                      {/* Crisp Scannable QR Code */}
                      <div className="p-3 rounded-2xl bg-white border-2 border-[#e0efe8]">
                        <QRCodeSVG
                          value={tag.url}
                          size={136}
                          bgColor="#ffffff"
                          fgColor="#2b211b"
                          level="M"
                        />
                      </div>

                      {/* Clean Caption */}
                      <div className="text-center space-y-0.5">
                        <div className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">
                          สแกนดูสินค้าและเช็กราคา
                        </div>
                        <div className="text-[11px] text-[#8a7160] tabular-nums">
                          {showShopName
                            ? `kookkikminimart · ${tag.productCount} รายการ`
                            : `${tag.productCount} รายการ`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Print-Only Multi-Page A4 Sheet Portal */}
      {printSheetPortal}
    </>
  );
}
