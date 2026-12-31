import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  Power,
  Printer,
  QrCode,
  Search,
  Square,
  Tag,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  downloadQrHangTagsPdf,
  getA4HangTagSpec,
  type HangTagLayoutMode,
} from '../shop3d/qrHangTagPdf';
import {
  PaymentQrPrintSize,
  SHOP_PROMPTPAY_DISPLAY,
  SHOP_PROMPTPAY_PHONE,
  buildPromptPayPayload,
  downloadPaymentQrPdf,
  getPaymentQrA4Spec,
} from '../shop3d/promptPayQr';

export type QrStudioTab = 'shelf' | 'payment';

interface QrHangTagPrintModalProps {
  open: boolean;
  initialTab?: QrStudioTab;
  items: ShopItem[];
  products: ShopProduct[];
  showShopName?: boolean;
  paymentQrEnabled: boolean;
  onTogglePaymentQrEnabled: (nextEnabled: boolean) => void;
  onPreviewShelfUrl: (shelfCode: string) => void;
  onClose: () => void;
}

interface ShelfTagEntry {
  code: string;
  name: string;
  productCount: number;
  url: string;
}

const PAYMENT_SIZE_OPTIONS: Array<{
  id: PaymentQrPrintSize;
  label: string;
  sub: string;
}> = [
  { id: 'tag9', label: 'ป้ายห้อย', sub: '9 ป้าย / 1 A4' },
  { id: 'small', label: 'เล็ก', sub: '4 ป้าย / 1 A4' },
  { id: 'medium', label: 'กลาง', sub: '2 ป้าย / 1 A4' },
  { id: 'large', label: 'ใหญ่', sub: '1 ป้ายเต็ม A4' },
];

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
  initialTab = 'shelf',
  items,
  products,
  showShopName = false,
  paymentQrEnabled,
  onTogglePaymentQrEnabled,
  onPreviewShelfUrl,
  onClose,
}: QrHangTagPrintModalProps) {
  const [activeTab, setActiveTab] = useState<QrStudioTab>(initialTab);

  // Tab 1: Shelf Hang-Tags state
  const [tagsPerPage, setTagsPerPage] = useState<HangTagLayoutMode>(9);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [printMode, setPrintMode] = useState<'selected' | 'all'>('selected');
  const [downloadingMode, setDownloadingMode] = useState<'selected' | 'all' | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 2: PromptPay Payment QR state
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentPrintSize, setPaymentPrintSize] = useState<PaymentQrPrintSize>('medium');
  const [paymentCopied, setPaymentCopied] = useState(false);
  const [paymentDownloading, setPaymentDownloading] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<{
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

  // Reset selections & active tab when modal opens
  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setSelectedCodes(new Set(shelves.map((s) => s.code)));
    setSearchQuery('');
    setPrintMode('selected');
    setDownloadNotice(null);
    setPaymentNotice(null);
    setPaymentCopied(false);
  }, [open, initialTab, shelves]);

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

  // Payment QR computed values
  const parsedPaymentAmount = useMemo(() => {
    const clean = paymentAmountInput.replace(/,/g, '').trim();
    if (!clean) return null;
    const n = Number(clean);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n * 100) / 100;
  }, [paymentAmountInput]);

  const paymentQrPayload = useMemo(
    () => buildPromptPayPayload(SHOP_PROMPTPAY_PHONE, parsedPaymentAmount),
    [parsedPaymentAmount]
  );

  const paymentSpec = useMemo(
    () => getPaymentQrA4Spec(paymentPrintSize),
    [paymentPrintSize]
  );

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

  const handleCopyPromptPay = async () => {
    try {
      await navigator.clipboard.writeText(SHOP_PROMPTPAY_PHONE);
      setPaymentCopied(true);
      window.setTimeout(() => setPaymentCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrintPaymentA4 = () => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  const handleDownloadPaymentPdf = async () => {
    setPaymentDownloading(true);
    setPaymentNotice(null);
    try {
      const res = await downloadPaymentQrPdf({
        size: paymentPrintSize,
        phone: SHOP_PROMPTPAY_PHONE,
        amount: parsedPaymentAmount,
        showShopName,
      });
      setPaymentNotice({
        kind: 'success',
        text: `ดาวน์โหลด ${res.fileName} เรียบร้อยแล้ว (ขนาด${res.spec.labelTh} · ${res.spec.description} · ขอบ 10 มม.)`,
      });
    } catch (err) {
      setPaymentNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้',
      });
    } finally {
      setPaymentDownloading(false);
    }
  };

  if (!open) return null;

  const totalSelectedPages = Math.max(1, Math.ceil(selectedShelves.length / tagsPerPage));
  const isNine = tagsPerPage === 9;
  const paymentPrintIndices = Array.from({ length: paymentSpec.countPerPage }, (_, idx) => idx);

  const shelfPrintPortal =
    typeof document !== 'undefined' && activeTab === 'shelf'
      ? createPortal(
          <div className="kk-print-only" aria-hidden="true">
            {printPages.map((pageItems, pageIdx) => (
              <div
                key={`page-${pageIdx}`}
                className={`kk-print-page ${isNine ? 'kk-print-page-9' : 'kk-print-page-6'}`}
              >
                {pageItems.map((tag) => (
                  <div key={tag.code} className="kk-print-tag">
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

  const paymentPrintPortal =
    typeof document !== 'undefined' && activeTab === 'payment'
      ? createPortal(
          <div className="kk-print-only" aria-hidden="true">
            <div className={`kk-payqr-print-page kk-payqr-size-${paymentPrintSize}`}>
              {paymentPrintIndices.map((idx) => {
                if (paymentPrintSize === 'tag9') {
                  return (
                    <div key={`pay-tag9-${idx}`} className="kk-payqr-card kk-payqr-card-tag9">
                      <div
                        style={{
                          width: '5.8mm',
                          height: '5.8mm',
                          borderRadius: '9999px',
                          border: '1.4px solid #8a7160',
                          backgroundColor: '#ffffff',
                          flexShrink: 0,
                        }}
                      />
                      <div className="kk-payqr-header">THAI QR · พร้อมเพย์</div>
                      <div
                        style={{
                          fontSize: '9.5pt',
                          fontWeight: 800,
                          color: '#113566',
                          lineHeight: 1.05,
                        }}
                      >
                        สแกนจ่ายเงิน
                      </div>
                      <div className="kk-payqr-box">
                        <QRCodeSVG
                          value={paymentQrPayload}
                          size={128}
                          bgColor="#ffffff"
                          fgColor="#111827"
                          level="M"
                          style={{ width: '32mm', height: '32mm', display: 'block' }}
                        />
                      </div>
                      <div className="kk-payqr-phone-pill">{SHOP_PROMPTPAY_DISPLAY}</div>
                      {parsedPaymentAmount !== null ? (
                        <div style={{ fontSize: '8.5pt', fontWeight: 800, color: '#D96B43', lineHeight: 1.1 }}>
                          {parsedPaymentAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                        </div>
                      ) : (
                        <div style={{ fontSize: '7.5pt', fontWeight: 700, color: '#1f6b4e', lineHeight: 1.1 }}>
                          รองรับทุกธนาคาร
                        </div>
                      )}
                      {showShopName && (
                        <div style={{ fontSize: '6.2pt', fontWeight: 700, color: '#7a6252', lineHeight: 1 }}>
                          kookkikminimart
                        </div>
                      )}
                    </div>
                  );
                }

                if (paymentPrintSize === 'medium') {
                  return (
                    <div key={`pay-med-${idx}`} className="kk-payqr-card kk-payqr-card-medium">
                      <div className="kk-payqr-header">THAI QR PAYMENT · พร้อมเพย์</div>
                      <div className="kk-payqr-med-body">
                        <div className="kk-payqr-box">
                          <QRCodeSVG
                            value={paymentQrPayload}
                            size={295}
                            bgColor="#ffffff"
                            fgColor="#111827"
                            level="M"
                            style={{ width: '78mm', height: '78mm', display: 'block' }}
                          />
                        </div>
                        <div className="kk-payqr-med-info">
                          <div style={{ fontSize: '20pt', fontWeight: 800, color: '#113566' }}>
                            สแกนจ่ายเงิน
                          </div>
                          <div style={{ fontSize: '11.5pt', fontWeight: 700, color: '#475569' }}>
                            พร้อมเพย์ (PromptPay)
                          </div>
                          <div className="kk-payqr-phone-pill" style={{ fontSize: '17pt' }}>
                            {SHOP_PROMPTPAY_DISPLAY}
                          </div>
                          {parsedPaymentAmount !== null ? (
                            <div style={{ fontSize: '15pt', fontWeight: 800, color: '#D96B43' }}>
                              ยอดชำระ{' '}
                              {parsedPaymentAmount.toLocaleString('th-TH', {
                                minimumFractionDigits: 2,
                              })}{' '}
                              บาท
                            </div>
                          ) : (
                            <div style={{ fontSize: '11pt', fontWeight: 700, color: '#1f6b4e' }}>
                              รองรับแอปธนาคารทุกธนาคาร
                            </div>
                          )}
                          {showShopName && (
                            <div style={{ fontSize: '10pt', fontWeight: 700, color: '#7a6252' }}>
                              kookkikminimart
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }

                const isLarge = paymentPrintSize === 'large';
                return (
                  <div
                    key={`pay-card-${idx}`}
                    className={`kk-payqr-card ${
                      isLarge ? 'kk-payqr-card-large' : 'kk-payqr-card-small'
                    }`}
                  >
                    <div className="kk-payqr-header">THAI QR PAYMENT · พร้อมเพย์</div>
                    <div
                      style={{
                        fontSize: isLarge ? '28pt' : '14pt',
                        fontWeight: 800,
                        color: '#113566',
                        lineHeight: 1.1,
                      }}
                    >
                      สแกนจ่ายเงิน
                    </div>
                    <div className="kk-payqr-box">
                      <QRCodeSVG
                        value={paymentQrPayload}
                        size={isLarge ? 420 : 210}
                        bgColor="#ffffff"
                        fgColor="#111827"
                        level="M"
                        style={{
                          width: isLarge ? '112mm' : '54mm',
                          height: isLarge ? '112mm' : '54mm',
                          display: 'block',
                        }}
                      />
                    </div>
                    <div
                      className="kk-payqr-phone-pill"
                      style={{ fontSize: isLarge ? '26pt' : '13pt' }}
                    >
                      {SHOP_PROMPTPAY_DISPLAY}
                    </div>
                    {parsedPaymentAmount !== null ? (
                      <div
                        style={{
                          fontSize: isLarge ? '22pt' : '11.5pt',
                          fontWeight: 800,
                          color: '#D96B43',
                        }}
                      >
                        ยอดชำระ{' '}
                        {parsedPaymentAmount.toLocaleString('th-TH', {
                          minimumFractionDigits: 2,
                        })}{' '}
                        บาท
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: isLarge ? '16pt' : '9pt',
                          fontWeight: 700,
                          color: '#1f6b4e',
                        }}
                      >
                        รองรับแอปธนาคารทุกธนาคาร (PromptPay)
                      </div>
                    )}
                    {showShopName && (
                      <div
                        style={{
                          fontSize: isLarge ? '14pt' : '8.5pt',
                          fontWeight: 700,
                          color: '#7a6252',
                        }}
                      >
                        kookkikminimart
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
        aria-label="ศูนย์จัดการและพิมพ์ป้าย QR เชลฟ์และคิวอาร์รับเงิน"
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
              <span
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  activeTab === 'payment'
                    ? 'bg-[#e8f0fb] text-[#113566]'
                    : 'bg-[#eaf8f1] text-[#1f6b4e]'
                }`}
              >
                <QrCode className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#4a3a30] truncate">
                  {activeTab === 'shelf'
                    ? '🏷️ พิมพ์ / ดาวน์โหลดป้ายห้อย QR ประจำเชลฟ์ (A4)'
                    : '💳 ตั้งค่าและพิมพ์คิวอาร์โค้ดรับเงิน พร้อมเพย์ (A4)'}
                </h2>
                <p className="text-xs text-[#7a6252] truncate">
                  {activeTab === 'shelf' ? (
                    <>
                      1 QR ใช้ได้ทั้งลูกค้าและพนักงาน · ลิงก์อัตโนมัติ:{' '}
                      <span className="font-mono text-[#1f6b4e]">{originUrl}/?shelf=...</span>
                    </>
                  ) : (
                    <>
                      แสดงบนจอคอมเคาเตอร์ 3D · หมายเลขพร้อมเพย์{' '}
                      <span className="font-bold text-[#113566]">{SHOP_PROMPTPAY_DISPLAY}</span>
                    </>
                  )}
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

          {/* Unified 2-Tab Bar: Shelf Hang-Tags + Counter Payment QR */}
          <div
            className="px-4 sm:px-6 py-2.5 bg-[#f7efe6] border-b border-[#eadbc8] flex flex-wrap items-center gap-2 shrink-0"
            role="tablist"
            aria-label="ประเภทป้ายคิวอาร์โค้ด"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'shelf'}
              onClick={() => setActiveTab('shelf')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                activeTab === 'shelf'
                  ? 'bg-[#5FB894] text-white shadow-xs'
                  : 'bg-white border border-[#dccab5] text-[#5c4639] hover:border-[#5FB894]'
              }`}
            >
              <Tag className="w-4 h-4" />
              <span>ป้ายห้อย QR เชลฟ์ ({shelves.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'payment'}
              onClick={() => setActiveTab('payment')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                activeTab === 'payment'
                  ? 'bg-[#113566] text-white shadow-xs'
                  : 'bg-white border border-[#dccab5] text-[#5c4639] hover:border-[#113566]'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>คิวอาร์โค้ดรับเงิน (จอคอม &amp; พิมพ์ A4)</span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                  activeTab === 'payment'
                    ? paymentQrEnabled
                      ? 'bg-[#5FB894] text-white'
                      : 'bg-white/20 text-blue-100'
                    : paymentQrEnabled
                    ? 'bg-[#e6f6ee] text-[#1f6b4e]'
                    : 'bg-[#f6ebe5] text-[#b84c25]'
                }`}
              >
                {paymentQrEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
              </span>
            </button>
          </div>

          {/* ================= TAB 1: SHELF QR HANG-TAGS ================= */}
          {activeTab === 'shelf' && (
            <>
              <div className="px-4 sm:px-6 py-3 bg-[#f5ede3] border-b border-[#eadbc8] space-y-2.5 shrink-0">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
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

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e7d7c3]">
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

                            <span
                              className="w-6 h-6 rounded-full border-2 border-[#a58c78] bg-[#FAF6F0]"
                              title="ตำแหน่งเจาะรูสำหรับห้อยเชลฟ์"
                              aria-hidden="true"
                            />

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

                          <div className="text-center space-y-0.5 px-1">
                            <div className="text-2xl font-extrabold text-[#1f6b4e] tracking-wide leading-tight">
                              {tag.code}
                            </div>
                            <div className="text-sm font-bold text-[#4a3a30] line-clamp-2 min-h-[2.25rem] flex items-center justify-center">
                              {tag.name}
                            </div>
                          </div>

                          <div className="p-3 rounded-2xl bg-white border-2 border-[#e0efe8]">
                            <QRCodeSVG
                              value={tag.url}
                              size={136}
                              bgColor="#ffffff"
                              fgColor="#2b211b"
                              level="M"
                            />
                          </div>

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
            </>
          )}

          {/* ================= TAB 2: COUNTER PAYMENT QR (ON/OFF + A4 PRINT/PDF) ================= */}
          {activeTab === 'payment' && (
            <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-6">
              <div className="max-w-3xl mx-auto space-y-4">
                {/* Counter Screen ON/OFF Toggle */}
                <div
                  className={`p-4 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-3 ${
                    paymentQrEnabled
                      ? 'bg-[#eef9f3] border-[#5FB894]'
                      : 'bg-[#fdf4f0] border-[#e6b9a6]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        paymentQrEnabled
                          ? 'bg-[#5FB894] text-white'
                          : 'bg-[#d9c4b6] text-[#5c4639]'
                      }`}
                    >
                      <Power className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#4a3a30]">
                        โหมดคิวอาร์โค้ดรับเงินที่จอคอมเคาเตอร์ 3D:{' '}
                        <span className={paymentQrEnabled ? 'text-[#1f6b4e]' : 'text-[#b84c25]'}>
                          {paymentQrEnabled ? 'เปิดแสดงอยู่' : 'ปิดซ่อนอยู่'}
                        </span>
                      </div>
                      <div className="text-xs text-[#7a6252] mt-0.5">
                        {paymentQrEnabled
                          ? 'ลูกค้าเห็นคิวอาร์พร้อมเพย์บนจอคอมเคาเตอร์และคลิกขยายสแกนจ่ายเงินได้'
                          : 'หน้าจอคอมเคาเตอร์จะแสดงเป็นหน้าจอแคชเชียร์ปกติ (ไม่แสดงคิวอาร์รับเงินให้ลูกค้า)'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onTogglePaymentQrEnabled(!paymentQrEnabled)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 shrink-0 cursor-pointer ${
                      paymentQrEnabled
                        ? 'bg-[#c9413b] text-white hover:brightness-95'
                        : 'bg-[#1f6b4e] text-white hover:brightness-110'
                    }`}
                  >
                    {paymentQrEnabled ? 'ปิดคิวอาร์รับเงิน' : 'เปิดคิวอาร์รับเงิน'}
                  </button>
                </div>

                {/* Live PromptPay QR Preview & Optional Amount */}
                <div className="rounded-2xl bg-white border-2 border-[#d3e2f4] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
                  <div className="flex flex-col items-center shrink-0">
                    <div className="px-4 py-1.5 rounded-t-xl bg-[#113566] text-white text-[11px] font-extrabold tracking-wide w-full text-center">
                      THAI QR PAYMENT · พร้อมเพย์
                    </div>
                    <div className="p-3.5 bg-white border-2 border-t-0 border-[#cfe0f5] rounded-b-2xl shadow-sm">
                      <QRCodeSVG
                        value={paymentQrPayload}
                        size={196}
                        bgColor="#ffffff"
                        fgColor="#111827"
                        level="M"
                      />
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                    <div>
                      <div className="text-xs font-bold text-[#475569]">หมายเลขพร้อมเพย์รับเงิน</div>
                      <div className="mt-1 flex items-center justify-center sm:justify-start gap-2">
                        <span className="text-xl sm:text-2xl font-extrabold text-[#113566] tracking-wide tabular-nums">
                          {SHOP_PROMPTPAY_DISPLAY}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPromptPay()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef6ff] border border-[#b9d7f5] text-[11px] font-bold text-[#0f3d75] hover:bg-[#e1effd] cursor-pointer"
                        >
                          {paymentCopied ? (
                            <Check className="w-3.5 h-3.5 text-[#1f6b4e]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {paymentCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="studio-promptpay-amount"
                        className="block text-xs font-bold text-[#5c4639]"
                      >
                        ระบุยอดเงินล่วงหน้า (บาท) — ไม่บังคับ (เว้นว่างให้ลูกค้ากรอกเอง)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="studio-promptpay-amount"
                          type="number"
                          min="0"
                          step="0.25"
                          value={paymentAmountInput}
                          onChange={(e) => setPaymentAmountInput(e.target.value)}
                          placeholder="เว้นว่างสำหรับป้ายรับเงินทั่วไป"
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#d9c5ae] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#113566] tabular-nums"
                        />
                        {paymentAmountInput && (
                          <button
                            type="button"
                            onClick={() => setPaymentAmountInput('')}
                            className="px-3 py-2 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#7a6252] hover:bg-[#f3eae0] shrink-0 cursor-pointer"
                          >
                            ล้างยอด
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-[#64748b]">
                      {parsedPaymentAmount !== null
                        ? `คิวอาร์นี้ฝังยอดชำระ ${parsedPaymentAmount.toLocaleString('th-TH', {
                            minimumFractionDigits: 2,
                          })} บาท อัตโนมัติเมื่อลูกค้าสแกน`
                        : 'รองรับการสแกนผ่านแอปธนาคารทุกธนาคาร และพร้อมเชื่อมต่อระบบจ่ายเงินออนไลน์อัตโนมัติในอนาคต'}
                    </div>
                  </div>
                </div>

                {/* Small / Medium / Large per 1 A4 Print & PDF Download */}
                <div className="rounded-2xl bg-white border border-[#e3d3bf] p-4 sm:p-5 space-y-3">
                  <div>
                    <div className="text-sm font-extrabold text-[#4a3a30]">
                      พิมพ์ / ดาวน์โหลดป้ายคิวอาร์รับเงิน (1 หน้า A4)
                    </div>
                    <div className="text-xs text-[#7a6252] mt-0.5">
                      รองรับขนาด ป้ายห้อย (9 ป้าย) · เล็ก · กลาง · ใหญ่ ต่อกระดาษ A4 1 แผ่น · ขอบกระดาษปลอดภัย{' '}
                      {paymentSpec.marginMm} มม. รอบด้าน ไม่ล้นหน้า 2
                    </div>
                  </div>

                  <div
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
                    role="radiogroup"
                    aria-label="ขนาดป้ายคิวอาร์รับเงินต่อ 1 หน้า A4"
                  >
                    {PAYMENT_SIZE_OPTIONS.map((opt) => {
                      const active = paymentPrintSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPaymentPrintSize(opt.id)}
                          className={`p-3 rounded-xl border-2 text-center transition cursor-pointer ${
                            active
                              ? 'bg-[#eef6ff] border-[#113566] text-[#113566] shadow-xs'
                              : 'bg-[#FAF6F0] border-[#e5d6c3] text-[#6b4f3f] hover:border-[#b9a491]'
                          }`}
                        >
                          <div className="text-sm font-extrabold">ขนาด{opt.label}</div>
                          <div className="text-[11px] font-semibold mt-0.5 opacity-85">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#eadbc8] text-[11px] font-semibold text-[#6b4f3f] tabular-nums">
                    รูปแบบที่เลือก: <strong className="text-[#113566]">ขนาด{paymentSpec.labelTh}</strong> (
                    {paymentSpec.description}) · ขนาดป้าย {paymentSpec.cardWidthMm.toFixed(1)}×
                    {paymentSpec.cardHeightMm.toFixed(1)} มม. · ขอบ A4 รอบด้าน {paymentSpec.marginMm}{' '}
                    มม.
                  </div>

                  {paymentNotice && (
                    <div
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                        paymentNotice.kind === 'success'
                          ? 'bg-[#eef9f3] border-[#8fd3b5] text-[#1f6b4e]'
                          : 'bg-[#fdeeee] border-[#e7a6a1] text-[#b83227]'
                      }`}
                    >
                      {paymentNotice.kind === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{paymentNotice.text}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={paymentDownloading}
                      onClick={() => void handleDownloadPaymentPdf()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1f6b4e] text-white text-xs font-extrabold hover:brightness-110 active:scale-95 disabled:opacity-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {paymentDownloading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      ดาวน์โหลด PDF (ขนาด{paymentSpec.labelTh} · 1 A4)
                    </button>

                    <button
                      type="button"
                      disabled={paymentDownloading}
                      onClick={handlePrintPaymentA4}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D96B43] text-white text-xs font-extrabold hover:brightness-95 active:scale-95 disabled:opacity-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      สั่งพิมพ์ (ขนาด{paymentSpec.labelTh} · 1 A4)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Print-Only A4 Portal (only active tab mounts to avoid print overlap) */}
      {shelfPrintPortal}
      {paymentPrintPortal}
    </>
  );
}
