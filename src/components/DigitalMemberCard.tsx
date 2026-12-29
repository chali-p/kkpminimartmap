import React, { useRef } from 'react';
import {
  MemberCardStyle,
  StickerPlacement,
  formatThaiDate,
  getAccessoryLabel,
  getCardBgMeta,
  getHairStyleLabel,
  getStickerMeta,
} from '../member/memberStore';
import { renderChibiPortraitDataUrl } from '../shop3d/chibiModel';
import { ChibiPortrait } from './ChibiPortrait';

interface DigitalMemberCardProps {
  name: string;
  memberNo: string;
  joinedAt: string;
  favCount: number;
  card: MemberCardStyle;
  editable?: boolean;
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onMoveSticker?: (id: string, x: number, y: number) => void;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2, 1];

export const DigitalMemberCard: React.FC<DigitalMemberCardProps> = ({
  name,
  memberNo,
  joinedAt,
  favCount,
  card,
  editable = false,
  selectedStickerId = null,
  onSelectSticker,
  onMoveSticker,
  cardRef,
}) => {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ id: string } | null>(null);

  const bg = getCardBgMeta(card.bgTheme);
  const hairLabel = getHairStyleLabel(card.avatar.hairStyle);
  const accLabel = getAccessoryLabel(card.avatar.accessory);
  const avatarSubtitle = accLabel ? `${hairLabel} · ${accLabel}` : `${hairLabel} · ตัวละคร 3D ในร้าน`;

  const setRefs = (node: HTMLDivElement | null) => {
    internalRef.current = node;
    if (cardRef && 'current' in cardRef) {
      (cardRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    }
  };

  const patternClass =
    card.pattern === 'none'
      ? ''
      : `kk-card-pattern-${card.pattern}${bg.isLight ? '-dark' : ''}`;

  const handleStickerPointerDown = (e: React.PointerEvent, sticker: StickerPlacement) => {
    if (!editable) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    draggingRef.current = { id: sticker.id };
    onSelectSticker?.(sticker.id);
  };

  const handleStickerPointerMove = (e: React.PointerEvent) => {
    if (!editable || !draggingRef.current || !internalRef.current) return;
    e.stopPropagation();
    const rect = internalRef.current.getBoundingClientRect();
    const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(88, Math.max(12, ((e.clientY - rect.top) / rect.height) * 100));
    onMoveSticker?.(draggingRef.current.id, Math.round(x), Math.round(y));
  };

  const handleStickerPointerUp = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = null;
  };

  return (
    <div
      ref={setRefs}
      onClick={() => editable && onSelectSticker?.(null)}
      className="relative w-full aspect-[1.586/1] rounded-[22px] overflow-hidden select-none shadow-[0_14px_30px_rgba(74,58,48,0.22)] transition-transform duration-200"
      style={{
        background: `linear-gradient(135deg, ${bg.from} 0%, ${bg.to} 100%)`,
        border: `3px solid ${bg.border}`,
        color: bg.textColor,
      }}
    >
      {/* Pattern Layer */}
      {patternClass && <div className={`absolute inset-0 pointer-events-none ${patternClass}`} />}

      {/* Glossy diagonal highlight */}
      <div className="absolute inset-0 pointer-events-none kk-card-shine" />

      {/* Subtle inner frame */}
      <div
        className="absolute inset-[7px] rounded-[15px] pointer-events-none"
        style={{
          border: bg.isLight
            ? '1.5px dashed rgba(74,58,48,0.18)'
            : '1.5px dashed rgba(255,255,255,0.34)',
        }}
      />

      {/* Card Content */}
      <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5">
        {/* Top Row: Store wordmark & Card label */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base sm:text-lg font-bold tracking-tight leading-none">
              kookkikminimart
            </div>
            <div
              className="text-[11px] sm:text-xs font-medium mt-1"
              style={{ color: bg.subTextColor }}
            >
              บัตรสมาชิกอิเล็กทรอนิกส์ · Member Card
            </div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-xs sm:text-sm font-bold tracking-wider">{memberNo}</div>
            {joinedAt && (
              <div className="text-[10px] sm:text-[11px]" style={{ color: bg.subTextColor }}>
                ตั้งแต่ {formatThaiDate(joinedAt)}
              </div>
            )}
          </div>
        </div>

        {/* Middle Row: 3D Shopper Chibi Portrait Medallion + Member Nickname */}
        <div className="flex items-center gap-3.5 sm:gap-4 my-auto">
          <div
            className="relative w-[82px] h-[82px] sm:w-[96px] sm:h-[96px] rounded-full flex items-center justify-center shrink-0 shadow-inner overflow-hidden"
            style={{
              background: 'radial-gradient(circle at 50% 35%, #ffffff 0%, #FAF6F0 65%, #e8dfd2 100%)',
              border: `3px solid ${bg.isLight ? '#D8B899' : 'rgba(255,255,255,0.88)'}`,
            }}
          >
            <ChibiPortrait
              appearance={card.avatar}
              interactiveRotate
              className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] scale-110"
              alt={`ตัวละคร 3D ของคุณ ${name || 'สมาชิก'}`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium" style={{ color: bg.subTextColor }}>
              คุณสมาชิก
            </div>
            <div className="text-xl sm:text-2xl font-bold leading-tight truncate">
              {name.trim() || 'ชื่อเล่นของคุณ'}
            </div>
            <div className="text-xs font-medium mt-0.5 truncate" style={{ color: bg.subTextColor }}>
              {avatarSubtitle}
            </div>
          </div>
        </div>

        {/* Bottom Row: Wishlist count + Mini Loyalty Barcode */}
        <div className="flex items-end justify-between gap-2">
          <div className="text-[11px] sm:text-xs font-medium" style={{ color: bg.subTextColor }}>
            รายการอยากซื้อ <span className="font-bold tabular-nums">{favCount}</span> ชิ้น
          </div>

          <div
            className="flex items-center gap-[1.5px] px-2.5 py-1.5 rounded-lg"
            style={{
              backgroundColor: bg.isLight ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.92)',
            }}
            aria-hidden="true"
          >
            {BARCODE_WIDTHS.map((w, idx) => (
              <span
                key={idx}
                className="block h-4 sm:h-5 bg-[#4a3a30]"
                style={{ width: `${w * 1.4}px` }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Stickers Layer */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        {card.stickers.map((st) => {
          const meta = getStickerMeta(st.stickerId);
          const isSelected = editable && selectedStickerId === st.id;
          return (
            <div
              key={st.id}
              onPointerDown={(e) => handleStickerPointerDown(e, st)}
              onPointerMove={handleStickerPointerMove}
              onPointerUp={handleStickerPointerUp}
              onPointerCancel={handleStickerPointerUp}
              onClick={(e) => {
                if (editable) {
                  e.stopPropagation();
                  onSelectSticker?.(st.id);
                }
              }}
              className={`absolute flex items-center justify-center leading-none ${
                editable ? 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none' : ''
              }`}
              style={{
                left: `${st.x}%`,
                top: `${st.y}%`,
                transform: `translate(-50%, -50%) rotate(${st.rotate}deg) scale(${st.scale})`,
                fontSize: '28px',
                filter: 'drop-shadow(0 2px 3px rgba(74,58,48,0.28))',
                outline: isSelected ? '2px dashed #ffffff' : 'none',
                borderRadius: '10px',
                padding: isSelected ? '2px' : '0',
                backgroundColor: isSelected ? 'rgba(74,58,48,0.22)' : 'transparent',
              }}
              title={editable ? `ลากเพื่อย้าย ${meta.label}` : meta.label}
            >
              {meta.emoji}
            </div>
          );
        })}
      </div>

      {/* Subtle Hint in Edit Mode */}
      {editable && (
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-[10px] font-medium px-2 py-0.5 rounded-md bg-black/35 text-white whitespace-nowrap">
          ลากที่ตัวละครเพื่อหมุน 3D · ลากสติกเกอร์เพื่อจัดวาง
        </div>
      )}
    </div>
  );
};

/**
 * Exports the member's customized Digital Member Card (with their exact 3D chibi portrait) as a crisp PNG file.
 */
export async function downloadMemberCardPng(params: {
  name: string;
  memberNo: string;
  joinedAt: string;
  favCount: number;
  card: MemberCardStyle;
}): Promise<void> {
  const { name, memberNo, joinedAt, favCount, card } = params;
  const W = 952;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = getCardBgMeta(card.bgTheme);
  const hairLabel = getHairStyleLabel(card.avatar.hairStyle);
  const accLabel = getAccessoryLabel(card.avatar.accessory);
  const subtitle = accLabel ? `${hairLabel} · ${accLabel}` : `${hairLabel} · ตัวละคร 3D ในร้าน`;

  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  ctx.save();
  drawRoundedRect(4, 4, W - 8, H - 8, 42);
  ctx.clip();

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bg.from);
  grad.addColorStop(1, bg.to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Pattern
  if (card.pattern === 'dots') {
    ctx.fillStyle = bg.isLight ? 'rgba(74,58,48,0.11)' : 'rgba(255,255,255,0.22)';
    for (let x = 16; x < W; x += 32) {
      for (let y = 16; y < H; y += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (card.pattern === 'checker') {
    ctx.fillStyle = bg.isLight ? 'rgba(74,58,48,0.06)' : 'rgba(255,255,255,0.12)';
    const step = 44;
    for (let x = 0; x < W; x += step) {
      for (let y = 0; y < H; y += step) {
        if (((x / step + y / step) | 0) % 2 === 0) ctx.fillRect(x, y, step, step);
      }
    }
  } else if (card.pattern === 'stripes') {
    ctx.strokeStyle = bg.isLight ? 'rgba(74,58,48,0.07)' : 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 18;
    for (let i = -H; i < W + H; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - H, H);
      ctx.stroke();
    }
  }

  // Glossy sheen
  const sheen = ctx.createLinearGradient(0, 0, W * 0.8, H * 0.8);
  sheen.addColorStop(0, 'rgba(255,255,255,0.24)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Dashed inner frame
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = bg.isLight ? 'rgba(74,58,48,0.2)' : 'rgba(255,255,255,0.38)';
  drawRoundedRect(20, 20, W - 40, H - 40, 30);
  ctx.stroke();
  ctx.restore();

  // Header text
  ctx.fillStyle = bg.textColor;
  ctx.font = '700 42px Mali, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('kookkikminimart', 54, 48);

  ctx.fillStyle = bg.subTextColor;
  ctx.font = '500 22px Mali, sans-serif';
  ctx.fillText('บัตรสมาชิกอิเล็กทรอนิกส์ · Member Card', 54, 98);

  ctx.textAlign = 'right';
  ctx.fillStyle = bg.textColor;
  ctx.font = '700 30px Mali, sans-serif';
  ctx.fillText(memberNo, W - 54, 52);

  if (joinedAt) {
    ctx.fillStyle = bg.subTextColor;
    ctx.font = '500 20px Mali, sans-serif';
    ctx.fillText(`ตั้งแต่ ${formatThaiDate(joinedAt)}`, W - 54, 92);
  }

  // 3D Chibi Medallion
  ctx.textAlign = 'left';
  ctx.save();
  ctx.beginPath();
  ctx.arc(158, 306, 104, 0, Math.PI * 2);
  ctx.fillStyle = '#FAF6F0';
  ctx.fill();
  ctx.clip();

  const portraitUrl = renderChibiPortraitDataUrl(card.avatar, 0.28);
  if (portraitUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 46, 194, 224, 224);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = portraitUrl;
    });
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(158, 306, 104, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = bg.isLight ? '#D8B899' : 'rgba(255,255,255,0.88)';
  ctx.stroke();

  // Member name & outfit subtitle
  ctx.fillStyle = bg.subTextColor;
  ctx.font = '500 22px Mali, sans-serif';
  ctx.fillText('คุณสมาชิก', 292, 238);

  ctx.fillStyle = bg.textColor;
  ctx.font = '700 50px Mali, sans-serif';
  ctx.fillText(name || 'สมาชิกกุ๊กกิ๊ก', 292, 272, 580);

  ctx.fillStyle = bg.subTextColor;
  ctx.font = '500 24px Mali, sans-serif';
  ctx.fillText(subtitle, 292, 340, 580);

  // Bottom row
  ctx.fillStyle = bg.subTextColor;
  ctx.font = '600 24px Mali, sans-serif';
  ctx.fillText(`รายการอยากซื้อ ${favCount} ชิ้น`, 54, H - 84);

  // Barcode box
  const bx = W - 260;
  const by = H - 102;
  drawRoundedRect(bx, by, 206, 56, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.fillStyle = '#4a3a30';
  let curX = bx + 18;
  for (const w of BARCODE_WIDTHS) {
    ctx.fillRect(curX, by + 10, w * 3.8, 36);
    curX += w * 3.8 + 4.2;
  }

  // Stickers
  for (const st of card.stickers) {
    const meta = getStickerMeta(st.stickerId);
    ctx.save();
    ctx.translate((st.x / 100) * W, (st.y / 100) * H);
    ctx.rotate((st.rotate * Math.PI) / 180);
    ctx.scale(st.scale, st.scale);
    ctx.font = '58px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.emoji, 0, 0);
    ctx.restore();
  }

  ctx.restore();

  // Outer border
  drawRoundedRect(4, 4, W - 8, H - 8, 42);
  ctx.lineWidth = 8;
  ctx.strokeStyle = bg.border;
  ctx.stroke();

  const link = document.createElement('a');
  link.download = `kookkikminimart-${memberNo}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
