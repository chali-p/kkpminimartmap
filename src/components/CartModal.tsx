import { MapPin, Minus, Plus, ShoppingBasket, Trash2, X } from 'lucide-react';
import type { CartItem } from '../shop3d/catalogStore';

interface CartModalProps {
  open: boolean;
  items: CartItem[];
  onIncrement: (productId: string) => void;
  onDecrement: (productId: string) => void;
  onRemove: (productId: string) => void;
  onClearAll: () => void;
  onNavigateToShelf: (zoneCode: string, category?: string, productId?: string) => void;
  onClose: () => void;
}

export function CartModal({
  open,
  items,
  onIncrement,
  onDecrement,
  onRemove,
  onClearAll,
  onNavigateToShelf,
  onClose,
}: CartModalProps) {
  if (!open) return null;

  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#2d221b]/45"
      role="dialog"
      aria-modal="true"
      aria-label="ตะกร้าจำลองทดราคา"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#eef9f3] border border-[#cde8dc] flex items-center justify-center text-[#5FB894] shrink-0">
              <ShoppingBasket className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#4a3a30] truncate">
                ตะกร้าจำลองทดราคา
              </h2>
              <div className="text-xs text-[#7a6252] tabular-nums">
                {totalQty} ชิ้น · {items.length} รายการ
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-bold text-[#b85348] hover:underline px-2 py-1 cursor-pointer"
              >
                ล้างทั้งหมด
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] cursor-pointer"
              aria-label="ปิดตะกร้าสินค้า"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Item list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-4xl">🧺</div>
              <div className="text-sm font-bold text-[#5c4639]">ยังไม่มีสินค้าในตะกร้าทดราคา</div>
              <p className="text-xs text-[#8a7160]">
                คลิกที่เชลฟ์ในร้านหรือค้นหาสินค้า แล้วกด "+ ใส่ตะกร้า" เพื่อลองคำนวณยอดรวม
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.productId}
                className="p-3.5 rounded-2xl bg-white border border-[#e7d7c3] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#4a3a30] leading-snug">{item.name}</div>
                    <div className="text-xs text-[#7a6252] mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                      <span>{item.price.toLocaleString()} บาท / ชิ้น</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#2f8b67]">
                        {item.zone.toUpperCase() === 'K1' ? 'ตู้แช่ K1' : `เชลฟ์ ${item.zone}`}
                        {item.shelfLevel
                          ? item.zone.toUpperCase() === 'K1'
                            ? ` (บานที่ ${item.shelfLevel})`
                            : ` (ชั้น ${item.shelfLevel})`
                          : ''}
                        {item.shelfName ? ` · ${item.shelfName}` : ''}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(item.productId)}
                    className="p-1.5 rounded-lg text-[#9c8473] hover:text-[#d94848] hover:bg-[#fff1f1] transition-colors shrink-0 cursor-pointer"
                    aria-label={`ลบ ${item.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#f3eae0]">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToShelf(item.zone, item.category, item.productId);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#5FB894] hover:underline cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    เดินไปดูเชลฟ์ {item.zone}
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="inline-flex items-center rounded-xl border border-[#e2d2be] bg-[#FAF6F0]">
                      <button
                        type="button"
                        onClick={() => onDecrement(item.productId)}
                        className="w-7 h-7 flex items-center justify-center text-[#5c4639] hover:bg-[#efe5d8] rounded-l-xl cursor-pointer"
                        aria-label="ลดจำนวน"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-8 text-center text-xs font-bold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onIncrement(item.productId)}
                        className="w-7 h-7 flex items-center justify-center text-[#5c4639] hover:bg-[#efe5d8] rounded-r-xl cursor-pointer"
                        aria-label="เพิ่มจำนวน"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-sm font-bold text-[#D96B43] tabular-nums min-w-[68px] text-right">
                      {(item.price * item.qty).toLocaleString()} บาท
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary footer (NO checkout/payment/online transfer/delivery buttons) */}
        <div className="px-5 py-4 bg-white border-t border-[#eadbc8] space-y-3 shrink-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-[#5c4639]">ยอดรวมสุทธิ (Total)</span>
            <span className="text-2xl font-bold text-[#D96B43] tabular-nums">
              {totalAmount.toLocaleString()} บาท
            </span>
          </div>

          <p className="text-xs text-[#6b4f3f] bg-[#FAF6F0] border border-[#e7d7c3] rounded-xl px-3.5 py-2.5 leading-relaxed">
            รายการนี้สำหรับคำนวณราคาและช่วยตัดสินใจเท่านั้น กรุณาชำระเงินที่เคาน์เตอร์หน้าร้าน
          </p>
        </div>
      </div>
    </div>
  );
}
