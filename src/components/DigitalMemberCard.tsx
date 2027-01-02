import React from 'react';
import { MemberCardStyle, getCardBgMeta } from '../member/memberStore';
import { renderChibiPortraitDataUrl } from '../shop3d/chibiModel';
import { ChibiPortrait } from './ChibiPortrait';

interface DigitalMemberCardProps {
  name: string;
  memberNo: string;
  card: MemberCardStyle;
  showShopName?: boolean;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2, 1];

export const DigitalMemberCard: React.FC<DigitalMemberCardProps> = ({
  name,
  memberNo,
  card,
  showShopName = false,
  cardRef,
}) => {
  const bg = getCardBgMeta(card.bgTheme);

  return (
    <div
      ref={cardRef}
      className="relative w-full aspect-[1.586/1] rounded-2xl overflow-hidden select-none shadow-[0_8px_24px_rgba(45,34,27,0.12)]"
      style={{
        backgroundColor: bg.bg,
        border: `1.5px solid ${bg.border}`,
        color: bg.textColor,
      }}
    >
      <div className="h-full flex flex-col justify-between p-5 sm:p-6">
        {/* Top Row: Brand & Member Number */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-bold tracking-tight leading-none">
            {showShopName ? 'kookkikminimart' : 'MEMBER'}
          </span>
          <span
            className="text-xs sm:text-sm font-semibold tracking-wider tabular-nums"
            style={{ color: bg.subTextColor }}
          >
            {memberNo}
          </span>
        </div>

        {/* Center Row: 3D Avatar & Nickname */}
        <div className="flex items-center gap-4 my-auto">
          <div
            className="relative w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-full flex items-center justify-center shrink-0 overflow-hidden"
            style={{
              backgroundColor: bg.isLight ? '#FFFFFF' : 'rgba(255,255,255,0.92)',
              border: `1.5px solid ${bg.isLight ? '#E0D4C4' : 'rgba(255,255,255,0.5)'}`,
            }}
          >
            <ChibiPortrait
              appearance={card.avatar}
              interactiveRotate
              expandable
              className="w-[72px] h-[72px] sm:w-[84px] sm:h-[84px] scale-110"
              alt={name || 'สมาชิก'}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xl sm:text-2xl font-bold leading-tight truncate">
              {name.trim() || 'ชื่อเล่น'}
            </div>
          </div>
        </div>

        {/* Bottom Row: Minimal Barcode */}
        <div className="flex items-end justify-end">
          <div
            className="flex items-center gap-[1.5px] px-2.5 py-1.5 rounded-lg"
            style={{
              backgroundColor: bg.isLight ? '#FFFFFF' : 'rgba(255,255,255,0.94)',
            }}
            aria-hidden="true"
          >
            {BARCODE_WIDTHS.map((w, idx) => (
              <span
                key={idx}
                className="block h-4 bg-[#3E322B]"
                style={{ width: `${w * 1.4}px` }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export async function downloadMemberCardPng(params: {
  name: string;
  memberNo: string;
  card: MemberCardStyle;
  showShopName?: boolean;
}): Promise<void> {
  const { name, memberNo, card, showShopName = false } = params;
  const W = 952;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = getCardBgMeta(card.bgTheme);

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
  drawRoundedRect(4, 4, W - 8, H - 8, 36);
  ctx.clip();

  // Clean flat solid background
  ctx.fillStyle = bg.bg;
  ctx.fillRect(0, 0, W, H);

  // Top Row: Brand & Member Number
  ctx.fillStyle = bg.textColor;
  ctx.font = '700 36px Mali, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(showShopName ? 'kookkikminimart' : 'MEMBER', 56, 52);

  ctx.textAlign = 'right';
  ctx.fillStyle = bg.subTextColor;
  ctx.font = '600 28px Mali, sans-serif';
  ctx.fillText(memberNo, W - 56, 56);

  // 3D Chibi Portrait Circle
  ctx.textAlign = 'left';
  ctx.save();
  ctx.beginPath();
  ctx.arc(158, 300, 96, 0, Math.PI * 2);
  ctx.fillStyle = bg.isLight ? '#FFFFFF' : 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.clip();

  const portraitUrl = renderChibiPortraitDataUrl(card.avatar, 0.28);
  if (portraitUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 54, 196, 208, 208);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = portraitUrl;
    });
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(158, 300, 96, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = bg.isLight ? '#E0D4C4' : 'rgba(255,255,255,0.5)';
  ctx.stroke();

  // Member Name
  ctx.fillStyle = bg.textColor;
  ctx.font = '700 52px Mali, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.trim() || 'สมาชิก', 292, 300, 580);

  // Barcode box
  const bx = W - 260;
  const by = H - 102;
  drawRoundedRect(bx, by, 204, 52, 12);
  ctx.fillStyle = bg.isLight ? '#FFFFFF' : 'rgba(255,255,255,0.94)';
  ctx.fill();
  ctx.fillStyle = '#3E322B';
  let curX = bx + 18;
  for (const w of BARCODE_WIDTHS) {
    ctx.fillRect(curX, by + 10, w * 3.8, 32);
    curX += w * 3.8 + 4.2;
  }

  ctx.restore();

  // Crisp subtle outer border
  drawRoundedRect(4, 4, W - 8, H - 8, 36);
  ctx.lineWidth = 4;
  ctx.strokeStyle = bg.border;
  ctx.stroke();

  const link = document.createElement('a');
  link.download = `${showShopName ? 'kookkikminimart' : 'member-card'}-${memberNo}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
