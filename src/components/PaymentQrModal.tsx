import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Power,
  Printer,
  QrCode,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  PaymentQrPrintSize,
  SHOP_PROMPTPAY_DISPLAY,
  SHOP_PROMPTPAY_PHONE,
  buildPromptPayPayload,
  downloadPaymentQrPdf,
  getPaymentQrA4Spec,
} from '../shop3d/promptPayQr';

interface PaymentQrModalProps {
  open: boolean;
  enabled: boolean;
  isStaffMode: boolean;
  showShopName: boolean;
  cartTotal: number;
  onToggleEnabled: (nextEnabled: boolean) => void;
  onClose: () => void;
}

const SIZE_OPTIONS: Array<{
  id: PaymentQrPrintSize;
  label: string;
  sub: string;
}> = [
  { id: 'tag9', label: 'ป้ายห้อย', sub: '9 ป้าย / 1 A4' },
  { id: 'small', label: 'เล็ก', sub: '4 ป้าย / 1 A4' },
  { id: 'medium', label: 'กลาง', sub: '2 ป้าย / 1 A4' },
  { id: 'large', label: 'ใหญ่', sub: '1 ป้ายเต็ม A4' },
];

export function PaymentQrModal({
  open,
  enabled,
  isStaffMode,
  showShopName,
  cartTotal,
  onToggleEnabled,
  onClose,
}: PaymentQrModalProps) {
  const [amountInput, setAmountInput] = useState('');
  const [printSize, setPrintSize] = useState<PaymentQrPrintSize>('medium');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setCopied(false);
    // Pre-fill amount for customers if they have items in cart (can be cleared anytime)
    if (!isStaffMode && cartTotal > 0) {
      setAmountInput(String(cartTotal));
    } else {
      setAmountInput('');
    }
  }, [open, isStaffMode, cartTotal]);

  const parsedAmount = useMemo(() => {
    const clean = amountInput.replace(/,/g, '').trim();
    if (!clean) return null;
    const n = Number(clean);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n * 100) / 100;
  }, [amountInput]);

  const qrPayload = useMemo(
    () => buildPromptPayPayload(SHOP_PROMPTPAY_PHONE, parsedAmount),
    [parsedAmount]
  );

  const spec = useMemo(() => getPaymentQrA4Spec(printSize), [printSize]);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(SHOP_PROMPTPAY_PHONE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrintA4 = () => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setNotice(null);
    try {
      const res = await downloadPaymentQrPdf({
        size: printSize,
        phone: SHOP_PROMPTPAY_PHONE,
        amount: parsedAmount,
        showShopName,
      });
      setNotice({
        kind: 'success',
        text: `ดาวน์โหลด ${res.fileName} เรียบร้อยแล้ว (ขนาด${res.spec.labelTh} · ${res.spec.description} · ขอบ 10 มม.)`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้',
      });
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  const printIndices = Array.from({ length: spec.countPerPage }, (_, idx) => idx);

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="kk-print-only" aria-hidden="true">
            <div className={`kk-payqr-print-page kk-payqr-size-${printSize}`}>
              {printIndices.map((idx) => {
                if (printSize === 'tag9') {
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
                      <div style={{ fontSize: '9.5pt', fontWeight: 800, color: '#113566', lineHeight: 1.05 }}>
                        สแกนจ่ายเงิน
                      </div>
                      <div className="kk-payqr-box">
                        <QRCodeSVG
                          value={qrPayload}
                          size={128}
                          bgColor="#ffffff"
                          fgColor="#111827"
                          level="M"
                          style={{ width: '32mm', height: '32mm', display: 'block' }}
                        />
                      </div>
                      <div className="kk-payqr-phone-pill">{SHOP_PROMPTPAY_DISPLAY}</div>
                      {parsedAmount !== null ? (
                        <div style={{ fontSize: '8.5pt', fontWeight: 800, color: '#D96B43', lineHeight: 1.1 }}>
                          {parsedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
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

                if (printSize === 'medium') {
                  return (
                    <div key={`pay-med-${idx}`} className="kk-payqr-card kk-payqr-card-medium">
                      <div className="kk-payqr-header">THAI QR PAYMENT · พร้อมเพย์</div>
                      <div className="kk-payqr-med-body">
                        <div className="kk-payqr-box">
                          <QRCodeSVG
                            value={qrPayload}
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
                          {parsedAmount !== null ? (
                            <div style={{ fontSize: '15pt', fontWeight: 800, color: '#D96B43' }}>
                              ยอดชำระ {parsedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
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

                const isLarge = printSize === 'large';
                return (
                  <div
                    key={`pay-card-${idx}`}
                    className={`kk-payqr-card ${isLarge ? 'kk-payqr-card-large' : 'kk-payqr-card-small'}`}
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
                        value={qrPayload}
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
                    {parsedAmount !== null ? (
                      <div
                        style={{
                          fontSize: isLarge ? '22pt' : '11.5pt',
                          fontWeight: 800,
                          color: '#D96B43',
                        }}
                      >
                        ยอดชำระ {parsedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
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
        aria-label="คิวอาร์โค้ดรับเงินพร้อมเพย์"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#113566] shadow-2xl text-[#4a3a30] overflow-hidden">
          {/* Header */}
          <div className="px-5 py-3.5 bg-[#113566] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  คิวอาร์โค้ดรับเงิน · พร้อมเพย์ (PromptPay)
                </h2>
                <p className="text-xs text-blue-100 truncate">
                  จอคอมเคาเตอร์แคชเชียร์ · รองรับการสแกนจ่ายเงินออนไลน์อัตโนมัติ
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
              aria-label="ปิดหน้าต่างคิวอาร์โค้ดรับเงิน"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5 space-y-4">
            {/* Staff Mode ON/OFF Toggle Banner */}
            {isStaffMode && (
              <div
                className={`p-3.5 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-3 ${
                  enabled
                    ? 'bg-[#eef9f3] border-[#5FB894]'
                    : 'bg-[#fdf4f0] border-[#e6b9a6]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      enabled ? 'bg-[#5FB894] text-white' : 'bg-[#d9c4b6] text-[#5c4639]'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#4a3a30]">
                      โหมดคิวอาร์โค้ดรับเงินที่จอคอมเคาเตอร์:{' '}
                      <span className={enabled ? 'text-[#1f6b4e]' : 'text-[#b84c25]'}>
                        {enabled ? 'เปิดแสดงอยู่' : 'ปิดซ่อนอยู่'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#7a6252]">
                      {enabled
                        ? 'ลูกค้าสามารถเห็นคิวอาร์พร้อมเพย์บนจอคอมเคาเตอร์และคลิกขยายสแกนได้'
                        : 'หน้าจอคอมเคาเตอร์แสดงเป็นหน้าจอแคชเชียร์ปกติ (ไม่แสดงคิวอาร์รับเงินให้ลูกค้า)'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleEnabled(!enabled)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 shrink-0 cursor-pointer ${
                    enabled
                      ? 'bg-[#c9413b] text-white hover:brightness-95'
                      : 'bg-[#1f6b4e] text-white hover:brightness-110'
                  }`}
                >
                  {enabled ? 'ปิดคิวอาร์รับเงิน' : 'เปิดคิวอาร์รับเงิน'}
                </button>
              </div>
            )}

            {/* Main Live PromptPay QR Card */}
            <div className="rounded-2xl bg-white border-2 border-[#d3e2f4] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
              {/* Scannable QR Preview */}
              <div className="flex flex-col items-center shrink-0">
                <div className="px-4 py-1.5 rounded-t-xl bg-[#113566] text-white text-[11px] font-extrabold tracking-wide w-full text-center">
                  THAI QR PAYMENT · พร้อมเพย์
                </div>
                <div className="p-3.5 bg-white border-2 border-t-0 border-[#cfe0f5] rounded-b-2xl shadow-sm">
                  <QRCodeSVG
                    value={qrPayload}
                    size={196}
                    bgColor="#ffffff"
                    fgColor="#111827"
                    level="M"
                  />
                </div>
              </div>

              {/* Right Details & Amount Input */}
              <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                <div>
                  <div className="text-xs font-bold text-[#475569]">หมายเลขพร้อมเพย์รับเงิน</div>
                  <div className="mt-1 flex items-center justify-center sm:justify-start gap-2">
                    <span className="text-xl sm:text-2xl font-extrabold text-[#113566] tracking-wide tabular-nums">
                      {SHOP_PROMPTPAY_DISPLAY}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPhone()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef6ff] border border-[#b9d7f5] text-[11px] font-bold text-[#0f3d75] hover:bg-[#e1effd] cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#1f6b4e]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
                    </button>
                  </div>
                </div>

                {/* Optional Amount Input (generates dynamic EMVCo PromptPay QR with exact amount) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="promptpay-amount-input"
                    className="block text-xs font-bold text-[#5c4639]"
                  >
                    ระบุยอดเงิน (บาท) — ไม่บังคับ (เว้นว่างให้ลูกค้ากรอกเอง)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="promptpay-amount-input"
                      type="number"
                      min="0"
                      step="0.25"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="เช่น 120.00"
                      className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#d9c5ae] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#113566] tabular-nums"
                    />
                    {amountInput && (
                      <button
                        type="button"
                        onClick={() => setAmountInput('')}
                        className="px-3 py-2 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#7a6252] hover:bg-[#f3eae0] shrink-0 cursor-pointer"
                      >
                        ล้างยอด
                      </button>
                    )}
                  </div>

                  {cartTotal > 0 && parsedAmount !== cartTotal && (
                    <button
                      type="button"
                      onClick={() => setAmountInput(String(cartTotal))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef9f3] border border-[#8fd3b5] text-xs font-bold text-[#1f6b4e] hover:bg-[#e1f5ea] cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      ใช้ยอดรวมจากตะกร้า ({cartTotal.toLocaleString()} บาท)
                    </button>
                  )}
                </div>

                <div className="text-[11px] text-[#64748b]">
                  {parsedAmount !== null
                    ? `คิวอาร์โค้ดนี้ระบุยอดชำระ ${parsedAmount.toLocaleString('th-TH', {
                        minimumFractionDigits: 2,
                      })} บาท อัตโนมัติเมื่อสแกนผ่านแอปธนาคาร`
                    : 'สแกนได้ทันทีผ่านแอปธนาคารทุกธนาคาร (Thai QR Standard)'}
                </div>
              </div>
            </div>

            {/* Print & Download A4 Section (Small / Medium / Large per 1 A4) */}
            {isStaffMode && (
              <div className="rounded-2xl bg-white border border-[#e3d3bf] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-[#4a3a30]">
                      พิมพ์ / ดาวน์โหลดป้ายคิวอาร์รับเงิน (1 หน้า A4)
                    </div>
                    <div className="text-[11px] text-[#7a6252]">
                      เลือกขนาดป้ายที่ต้องการต่อกระดาษ A4 1 แผ่น (ขอบกระดาษปลอดภัย {spec.marginMm} มม. รอบด้าน ไม่ล้นหน้า 2)
                    </div>
                  </div>
                </div>

                {/* Tag9 / Small / Medium / Large Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="ขนาดป้ายคิวอาร์รับเงินต่อ 1 หน้า A4">
                  {SIZE_OPTIONS.map((opt) => {
                    const active = printSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPrintSize(opt.id)}
                        className={`p-2.5 rounded-xl border-2 text-center transition cursor-pointer ${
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

                {/* Exact Spec Info */}
                <div className="px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#eadbc8] text-[11px] font-semibold text-[#6b4f3f] tabular-nums">
                  รูปแบบที่เลือก: <strong className="text-[#113566]">ขนาด{spec.labelTh}</strong> ({spec.description}) · ขนาดป้าย{' '}
                  {spec.cardWidthMm.toFixed(1)}×{spec.cardHeightMm.toFixed(1)} มม. · ขอบ A4 รอบด้าน{' '}
                  {spec.marginMm} มม.
                </div>

                {notice && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                      notice.kind === 'success'
                        ? 'bg-[#eef9f3] border-[#8fd3b5] text-[#1f6b4e]'
                        : 'bg-[#fdeeee] border-[#e7a6a1] text-[#b83227]'
                    }`}
                  >
                    {notice.kind === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{notice.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownloadPdf()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1f6b4e] text-white text-xs font-extrabold hover:brightness-110 active:scale-95 disabled:opacity-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {downloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    ดาวน์โหลด PDF (ขนาด{spec.labelTh} · 1 A4)
                  </button>

                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handlePrintA4}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D96B43] text-white text-xs font-extrabold hover:brightness-95 active:scale-95 disabled:opacity-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    สั่งพิมพ์ (ขนาด{spec.labelTh} · 1 A4)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Single-Page A4 Print Portal (Small 4/A4, Medium 2/A4, Large 1/A4) */}
      {printPortal}
    </>
  );
}
