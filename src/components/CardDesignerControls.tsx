import React, { useState } from 'react';
import { Dices, RotateCcw, RotateCw, Shuffle, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CARD_BGS,
  CARD_PATTERNS,
  MAX_STICKERS,
  MemberCardStyle,
  STICKERS,
  StickerTypeId,
} from '../member/memberStore';
import {
  ACCESSORIES,
  ChibiAppearance,
  HAIR_COLORS,
  HAIR_STYLES,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
} from '../shop3d/chibiModel';

interface CardDesignerControlsProps {
  card: MemberCardStyle;
  onChange: (next: MemberCardStyle) => void;
  selectedStickerId: string | null;
  onSelectSticker: (id: string | null) => void;
}

type DesignerTab = 'face' | 'outfit' | 'theme' | 'sticker';

const PRESET_SLOTS: Array<{ x: number; y: number; rotate: number }> = [
  { x: 86, y: 22, rotate: 12 },
  { x: 78, y: 74, rotate: -10 },
  { x: 16, y: 78, rotate: -14 },
  { x: 64, y: 20, rotate: 8 },
  { x: 90, y: 52, rotate: -8 },
  { x: 32, y: 20, rotate: 15 },
];

export const CardDesignerControls: React.FC<CardDesignerControlsProps> = ({
  card,
  onChange,
  selectedStickerId,
  onSelectSticker,
}) => {
  const [tab, setTab] = useState<DesignerTab>('face');

  const selectedSticker = card.stickers.find((s) => s.id === selectedStickerId) || null;

  const updateAvatar = (patch: Partial<ChibiAppearance>) => {
    onChange({
      ...card,
      avatar: { ...card.avatar, ...patch },
    });
  };

  const randomizeAvatar = () => {
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    onChange({
      ...card,
      avatar: {
        skinColor: pick(SKIN_TONES).color,
        hairColor: pick(HAIR_COLORS).color,
        hairStyle: pick(HAIR_STYLES).id,
        shirtColor: pick(SHIRT_COLORS).color,
        pantsColor: pick(PANTS_COLORS).color,
        accessory: pick(ACCESSORIES).id,
      },
    });
  };

  const addSticker = (stickerId: StickerTypeId) => {
    if (card.stickers.length >= MAX_STICKERS) return;
    const slot = PRESET_SLOTS[card.stickers.length % PRESET_SLOTS.length];
    const jitterX = Math.round((Math.random() - 0.5) * 6);
    const jitterY = Math.round((Math.random() - 0.5) * 6);
    const newId = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextStickers = [
      ...card.stickers,
      {
        id: newId,
        stickerId,
        x: Math.min(90, Math.max(10, slot.x + jitterX)),
        y: Math.min(86, Math.max(14, slot.y + jitterY)),
        scale: 1,
        rotate: slot.rotate,
      },
    ];
    onChange({ ...card, stickers: nextStickers });
    onSelectSticker(newId);
  };

  const updateSelectedSticker = (patch: Partial<{ rotate: number; scale: number }>) => {
    if (!selectedStickerId) return;
    onChange({
      ...card,
      stickers: card.stickers.map((s) => (s.id === selectedStickerId ? { ...s, ...patch } : s)),
    });
  };

  const removeSelectedSticker = () => {
    if (!selectedStickerId) return;
    onChange({
      ...card,
      stickers: card.stickers.filter((s) => s.id !== selectedStickerId),
    });
    onSelectSticker(null);
  };

  const shuffleStickers = () => {
    const shuffledSlots = [...PRESET_SLOTS].sort(() => Math.random() - 0.5);
    onChange({
      ...card,
      stickers: card.stickers.map((s, idx) => {
        const slot = shuffledSlots[idx % shuffledSlots.length];
        return {
          ...s,
          x: slot.x,
          y: slot.y,
          rotate: Math.round((Math.random() - 0.5) * 32),
        };
      }),
    });
  };

  const clearStickers = () => {
    onChange({ ...card, stickers: [] });
    onSelectSticker(null);
  };

  return (
    <div className="space-y-3">
      {/* 4-tab Segmented Bar */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#efe7db] border border-[#d8b899]/60">
        {(
          [
            ['face', 'ผิว & ผม'],
            ['outfit', 'ชุด & ของแต่ง'],
            ['theme', 'สีบัตร'],
            ['sticker', `สติกเกอร์ (${card.stickers.length})`],
          ] as Array<[DesignerTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              tab === id
                ? 'bg-[#5FB894] text-white shadow-sm'
                : 'text-[#4a3a30] hover:bg-white/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Skin Tone, Hair Style & Hair Color */}
      {tab === 'face' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#6b4f3f]">สีผิวตัวละคร</span>
            <button
              type="button"
              onClick={randomizeAvatar}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#D8B899] text-[#4a3a30] text-xs font-bold hover:bg-[#FAF6F0] cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5 text-[#D96B43]" />
              <span>สุ่มแต่งตัว</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {SKIN_TONES.map((tone) => {
              const active = card.avatar.skinColor.toLowerCase() === tone.color.toLowerCase();
              return (
                <button
                  key={tone.color}
                  type="button"
                  onClick={() => updateAvatar({ skinColor: tone.color })}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 transition cursor-pointer ${
                    active
                      ? 'bg-white border-[#D96B43] shadow-sm'
                      : 'bg-white/80 border-[#D8B899]/60 hover:border-[#5FB894]'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-[#4a3a30]/20 shrink-0"
                    style={{ backgroundColor: tone.color }}
                  />
                  <span className="text-xs font-bold text-[#4a3a30] whitespace-nowrap">
                    {tone.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">ทรงผม</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {HAIR_STYLES.map((style) => {
                const active = card.avatar.hairStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => updateAvatar({ hairStyle: style.id })}
                    className={`py-2 px-2 rounded-xl border-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#5FB894] border-[#5FB894] text-white'
                        : 'bg-white border-[#D8B899]/70 text-[#4a3a30] hover:border-[#5FB894]'
                    }`}
                  >
                    {style.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">สีผม</div>
            <div className="flex flex-wrap gap-2">
              {HAIR_COLORS.map((hc) => {
                const active = card.avatar.hairColor.toLowerCase() === hc.color.toLowerCase();
                return (
                  <button
                    key={hc.color}
                    type="button"
                    onClick={() => updateAvatar({ hairColor: hc.color })}
                    title={hc.name}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#D8B899]/60 hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-[#4a3a30]/20 shrink-0"
                      style={{ backgroundColor: hc.color }}
                    />
                    <span className="text-xs font-bold text-[#4a3a30] whitespace-nowrap">
                      {hc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Shirt Color, Pants Color & Accessories */}
      {tab === 'outfit' && (
        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">
              สีเสื้อ (ซิงก์กับตัวละครที่เดินในร้านทันที)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SHIRT_COLORS.map((sc) => {
                const active = card.avatar.shirtColor.toLowerCase() === sc.color.toLowerCase();
                return (
                  <button
                    key={sc.color}
                    type="button"
                    onClick={() => updateAvatar({ shirtColor: sc.color })}
                    className={`flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#D8B899]/60 hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full border border-[#4a3a30]/20 shadow-inner"
                      style={{ backgroundColor: sc.color }}
                    />
                    <span className="text-[11px] font-bold text-[#4a3a30] whitespace-nowrap">
                      {sc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">สีกางเกง / ชุดท่อนล่าง</div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {PANTS_COLORS.map((pc) => {
                const active = card.avatar.pantsColor.toLowerCase() === pc.color.toLowerCase();
                return (
                  <button
                    key={pc.color}
                    type="button"
                    onClick={() => updateAvatar({ pantsColor: pc.color })}
                    className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl border-2 transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#D8B899]/60 hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full border border-[#4a3a30]/20"
                      style={{ backgroundColor: pc.color }}
                    />
                    <span className="text-[10px] font-bold text-[#4a3a30] whitespace-nowrap">
                      {pc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">เครื่องประดับเล็กๆ</div>
            <div className="grid grid-cols-3 gap-1.5">
              {ACCESSORIES.map((acc) => {
                const active = card.avatar.accessory === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => updateAvatar({ accessory: acc.id })}
                    className={`py-2 px-2 rounded-xl border-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#D96B43] border-[#D96B43] text-white'
                        : 'bg-white border-[#D8B899]/70 text-[#4a3a30] hover:border-[#5FB894]'
                    }`}
                  >
                    {acc.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Card Background Color & Pattern */}
      {tab === 'theme' && (
        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-2">เลือกสีพื้นหลังบัตร</div>
            <div className="grid grid-cols-4 gap-2">
              {CARD_BGS.map((bg) => {
                const active = card.bgTheme === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onChange({ ...card, bgTheme: bg.id })}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#D8B899]/60 hover:border-[#D8B899]'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-full shadow-inner border-2"
                      style={{
                        background: `linear-gradient(135deg, ${bg.from}, ${bg.to})`,
                        borderColor: bg.border,
                      }}
                    />
                    <span className="text-[11px] font-bold text-[#4a3a30] whitespace-nowrap">
                      {bg.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-2">เลือกลายพื้นหลัง</div>
            <div className="grid grid-cols-4 gap-2">
              {CARD_PATTERNS.map((pat) => {
                const active = card.pattern === pat.id;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => onChange({ ...card, pattern: pat.id })}
                    className={`py-2 px-2 rounded-xl border-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#D96B43] border-[#D96B43] text-white'
                        : 'bg-white border-[#D8B899]/70 text-[#4a3a30] hover:border-[#5FB894]'
                    }`}
                  >
                    {pat.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Stickers */}
      {tab === 'sticker' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#6b4f3f]">
            <span>แตะเพื่อแปะสติกเกอร์ แล้วลากจัดวางบนบัตรได้ตามใจ</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {card.stickers.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={shuffleStickers}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#D8B899] text-[#4a3a30] font-bold hover:bg-[#FAF6F0] cursor-pointer"
                    title="สุ่มตำแหน่งสติกเกอร์"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>สุ่มวาง</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearStickers}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#D8B899] text-[#b8462c] font-bold hover:bg-[#fff5f2] cursor-pointer"
                    title="ล้างสติกเกอร์ทั้งหมด"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้าง</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {STICKERS.map((st) => {
              const disabled = card.stickers.length >= MAX_STICKERS;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => addSticker(st.id)}
                  className={`flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl border-2 transition-all ${
                    disabled
                      ? 'bg-[#f4eee5] border-[#D8B899]/40 opacity-50 cursor-not-allowed'
                      : 'bg-white border-[#D8B899]/70 hover:border-[#5FB894] active:scale-95 cursor-pointer'
                  }`}
                >
                  <span className="text-xl leading-none">{st.emoji}</span>
                  <span className="text-[11px] font-medium text-[#4a3a30] whitespace-nowrap">
                    {st.label}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedSticker && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border-2 border-[#5FB894]/70">
              <span className="text-xs font-bold text-[#4a3a30]">ปรับแต่งสติกเกอร์ที่เลือก</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedSticker({ rotate: Math.max(-30, selectedSticker.rotate - 8) })
                  }
                  className="p-1.5 rounded-lg border border-[#D8B899] bg-[#FAF6F0] hover:bg-white text-[#4a3a30] cursor-pointer"
                  aria-label="หมุนซ้าย"
                  title="หมุนซ้าย"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedSticker({ rotate: Math.min(30, selectedSticker.rotate + 8) })
                  }
                  className="p-1.5 rounded-lg border border-[#D8B899] bg-[#FAF6F0] hover:bg-white text-[#4a3a30] cursor-pointer"
                  aria-label="หมุนขวา"
                  title="หมุนขวา"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedSticker({
                      scale: Math.max(0.75, Number((selectedSticker.scale - 0.12).toFixed(2))),
                    })
                  }
                  className="p-1.5 rounded-lg border border-[#D8B899] bg-[#FAF6F0] hover:bg-white text-[#4a3a30] cursor-pointer"
                  aria-label="ย่อขนาด"
                  title="ย่อขนาด"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedSticker({
                      scale: Math.min(1.35, Number((selectedSticker.scale + 0.12).toFixed(2))),
                    })
                  }
                  className="p-1.5 rounded-lg border border-[#D8B899] bg-[#FAF6F0] hover:bg-white text-[#4a3a30] cursor-pointer"
                  aria-label="ขยายขนาด"
                  title="ขยายขนาด"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={removeSelectedSticker}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ลบ</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
