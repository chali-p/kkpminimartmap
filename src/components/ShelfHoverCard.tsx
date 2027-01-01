import { useLayoutEffect, useRef, useState } from 'react';
import type { HoveredShelfInfo } from '../shop3d/shelfDetails';

interface ShelfHoverCardProps {
  info: HoveredShelfInfo | null;
}

export function ShelfHoverCard({ info }: ShelfHoverCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    if (!info) return;
    const el = cardRef.current;
    const cardW = el ? el.offsetWidth : 290;
    const cardH = el ? el.offsetHeight : 230;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    let left: number;
    let top: number;

    if (info.isTouch) {
      // On touchscreens, center horizontally around the touch and float above the finger so text stays readable
      left = info.x - cardW / 2;
      top = info.y - cardH - 28;
      if (top < 64) {
        top = Math.min(vh - cardH - margin, info.y + 32);
      }
    } else {
      // On desktop mouse, sit cleanly next to the cursor and flip when near viewport edges
      const offset = 18;
      left = info.x + offset;
      top = info.y + offset;
      if (left + cardW + margin > vw) {
        left = info.x - cardW - offset;
      }
      if (top + cardH + margin > vh) {
        top = info.y - cardH - offset;
      }
    }

    left = Math.max(margin, Math.min(vw - cardW - margin, left));
    top = Math.max(margin, Math.min(vh - cardH - margin, top));

    setPos({ left, top });
  }, [info]);

  if (!info) return null;

  const visibleProducts = info.products.slice(0, 3);
  const extraProducts = Math.max(0, info.products.length - visibleProducts.length);

  return (
    <div
      ref={cardRef}
      role="status"
      aria-live="polite"
      className="fixed z-40 pointer-events-none select-none w-[286px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#FAF6F0] border-2 border-[#5FB894] shadow-[0_12px_32px_rgba(74,58,48,0.22)] px-3.5 py-3 text-[#4a3a30] transition-[opacity,transform] duration-150"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        fontFamily: "'Mali', sans-serif",
      }}
    >
      {/* Header */}
      <div className="flex items-start gap-2.5">
        <span
          className={`shrink-0 inline-flex items-center justify-center min-w-[40px] px-2 py-0.5 rounded-xl text-xs font-bold tracking-wide text-white shadow-sm ${
            info.code ? 'bg-[#5FB894]' : 'bg-[#D96B43]'
          }`}
        >
          {info.code || 'จุดร้าน'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-[#7d685a] leading-tight">
            {info.categoryLabel}
          </div>
          <h4 className="text-[14px] font-bold text-[#4a3a30] leading-snug mt-0.5 break-words">
            {info.title}
          </h4>
        </div>
      </div>

      {/* Row-by-row shelf contents */}
      {info.rows ? (
        <div className="mt-2.5 space-y-1">
          {info.rows.map((row) => {
            const isActive = info.hoveredLevel === row.level;
            const unitLabel = info.code.toUpperCase() === 'K1' ? 'บาน' : 'ชั้น';
            return (
              <div
                key={row.level}
                className={`flex items-center gap-2 px-2 py-1 rounded-xl text-[12px] leading-snug border transition-colors ${
                  isActive
                    ? 'bg-[#CDE8DC] border-[#5FB894] text-[#214f3d] font-bold'
                    : 'bg-white/75 border-[#e7d8c7] text-[#5c483b]'
                }`}
              >
                <span
                  className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-lg ${
                    isActive
                      ? 'bg-[#5FB894] text-white'
                      : 'bg-[#efe4d6] text-[#6b4f3f]'
                  }`}
                >
                  {unitLabel} {row.level}
                </span>
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                {isActive && (
                  <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-[#D96B43]" />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] leading-relaxed text-[#5c483b] bg-white/75 border border-[#e7d8c7] rounded-xl px-2.5 py-2">
          {info.summary}
        </p>
      )}

      {/* Custom saved products preview */}
      {visibleProducts.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-[#e5d6c5]">
          <div className="text-[10.5px] font-bold text-[#7d685a] mb-1">
            สินค้าในระบบ ({info.products.length} รายการ)
          </div>
          <div className="space-y-1">
            {visibleProducts.map((p, idx) => (
              <div
                key={p.id || `${p.name}-${idx}`}
                className="flex items-center justify-between gap-2 text-[11.5px] bg-white/80 rounded-lg px-2 py-1 border border-[#eee0d0]"
              >
                <span className="truncate text-[#4a3a30] font-medium">
                  {p.shelf_level != null
                    ? `${info.code.toUpperCase() === 'K1' ? 'บาน' : 'ชั้น'} ${p.shelf_level} · `
                    : ''}
                  {p.name}
                </span>
                <span className="shrink-0 font-bold text-[#D96B43] tabular-nums">
                  {p.price}฿
                </span>
              </div>
            ))}
            {extraProducts > 0 && (
              <div className="text-[10.5px] text-[#7d685a] text-right">
                + อีก {extraProducts} รายการ
              </div>
            )}
          </div>
        </div>
      )}

      {/* Micro hint */}
      {info.canOpenModal && (
        <div className="mt-2 pt-1.5 border-t border-[#ebdccc] flex items-center justify-between text-[10.5px] text-[#7d685a]">
          <span>
            {info.itemType === 'staff'
              ? info.isTouch
                ? 'แตะเพื่อเปิดแชทสอบถามอัตโนมัติ'
                : 'คลิกเพื่อเปิดแชทสอบถามอัตโนมัติ'
              : info.itemType === 'gachapon'
              ? info.isTouch
                ? 'แตะเพื่อเปิดตู้กาชาปอง'
                : 'คลิกเพื่อเปิดตู้หมุนกาชาปอง'
              : info.code.toUpperCase() === 'K1'
              ? info.isTouch
                ? 'แตะบานประตูเพื่อเปิด-ปิดตู้แช่'
                : 'คลิกบานประตูเพื่อเปิด-ปิดตู้แช่ 3D'
              : info.isTouch
              ? 'แตะสั้นๆ เพื่อเปิดชั้นนี้'
              : 'คลิกเพื่อดูสินค้าในชั้นนี้'}
          </span>
          <span className="font-bold text-[#5FB894]">
            {info.itemType === 'staff'
              ? 'ตอบทันที 💬'
              : info.itemType === 'gachapon'
              ? 'สุ่มดาว 1–3 ดวง'
              : info.hoveredLevel
              ? `กำลังชี้${info.code.toUpperCase() === 'K1' ? 'บาน' : 'ชั้น'} ${info.hoveredLevel}`
              : 'พร้อมดูรายละเอียด'}
          </span>
        </div>
      )}
    </div>
  );
}
