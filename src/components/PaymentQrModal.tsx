import { useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X } from 'lucide-react';
import { SHOP_PROMPTPAY_PHONE, buildPromptPayPayload } from '../shop3d/promptPayQr';

interface PaymentQrModalProps {
  open: boolean;
  enabled: boolean;
  isStaffMode: boolean;
  showShopName: boolean;
  cartTotal: number;
  onToggleEnabled: (nextEnabled: boolean) => void;
  onClose: () => void;
}

export function PaymentQrModal({ open, onClose }: PaymentQrModalProps) {
  const qrPayload = useMemo(() => buildPromptPayPayload(SHOP_PROMPTPAY_PHONE), []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2d221b]/55 kk-no-print"
      role="dialog"
      aria-modal="true"
      aria-label="คิวอาร์โค้ดรับเงิน"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[330px] rounded-3xl bg-white border-4 border-[#113566] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-[#113566] text-white flex items-center justify-between gap-2">
          <span className="text-sm font-extrabold tracking-wide">
            THAI QR PAYMENT · พร้อมเพย์
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
            aria-label="ปิดคิวอาร์โค้ดรับเงิน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex items-center justify-center bg-white">
          <QRCodeSVG
            value={qrPayload}
            size={244}
            bgColor="#ffffff"
            fgColor="#111827"
            level="M"
          />
        </div>
      </div>
    </div>
  );
}
