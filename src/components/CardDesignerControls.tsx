import React, { useState } from 'react';
import { Dices } from 'lucide-react';
import { CARD_BGS, MemberCardStyle } from '../member/memberStore';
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
}

type DesignerTab = 'face' | 'outfit' | 'theme';

export const CardDesignerControls: React.FC<CardDesignerControlsProps> = ({
  card,
  onChange,
}) => {
  const [tab, setTab] = useState<DesignerTab>('face');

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

  return (
    <div className="space-y-3">
      {/* 3-tab Segmented Bar */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#efe7db] border border-[#e0d4c4]">
        {(
          [
            ['face', 'ผิว & ผม'],
            ['outfit', 'ชุด & ของแต่ง'],
            ['theme', 'สีบัตร'],
          ] as Array<[DesignerTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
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
            <span className="text-xs font-bold text-[#6b4f3f]">สีผิว</span>
            <button
              type="button"
              onClick={randomizeAvatar}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#D8B899] text-[#4a3a30] text-xs font-bold hover:bg-[#FAF6F0] cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5 text-[#D96B43]" />
              <span>สุ่ม</span>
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
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-white border-[#D96B43] shadow-sm'
                      : 'bg-white/80 border-[#e0d4c4] hover:border-[#5FB894]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-[#4a3a30]/20 shrink-0"
                    style={{ backgroundColor: tone.color }}
                  />
                  <span className="text-xs font-semibold text-[#4a3a30] whitespace-nowrap">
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
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#5FB894] border-[#5FB894] text-white'
                        : 'bg-white border-[#e0d4c4] text-[#4a3a30] hover:border-[#5FB894]'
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
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#e0d4c4] hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-[#4a3a30]/20 shrink-0"
                      style={{ backgroundColor: hc.color }}
                    />
                    <span className="text-xs font-semibold text-[#4a3a30] whitespace-nowrap">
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
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">สีเสื้อ</div>
            <div className="grid grid-cols-4 gap-1.5">
              {SHIRT_COLORS.map((sc) => {
                const active = card.avatar.shirtColor.toLowerCase() === sc.color.toLowerCase();
                return (
                  <button
                    key={sc.color}
                    type="button"
                    onClick={() => updateAvatar({ shirtColor: sc.color })}
                    className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#e0d4c4] hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full border border-[#4a3a30]/20"
                      style={{ backgroundColor: sc.color }}
                    />
                    <span className="text-[11px] font-semibold text-[#4a3a30] whitespace-nowrap">
                      {sc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">สีกางเกง</div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {PANTS_COLORS.map((pc) => {
                const active = card.avatar.pantsColor.toLowerCase() === pc.color.toLowerCase();
                return (
                  <button
                    key={pc.color}
                    type="button"
                    onClick={() => updateAvatar({ pantsColor: pc.color })}
                    className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#D96B43] shadow-sm'
                        : 'bg-white/80 border-[#e0d4c4] hover:border-[#5FB894]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-[#4a3a30]/20"
                      style={{ backgroundColor: pc.color }}
                    />
                    <span className="text-[10px] font-semibold text-[#4a3a30] whitespace-nowrap">
                      {pc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#6b4f3f] mb-1.5">ของแต่ง</div>
            <div className="grid grid-cols-3 gap-1.5">
              {ACCESSORIES.map((acc) => {
                const active = card.avatar.accessory === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => updateAvatar({ accessory: acc.id })}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#D96B43] border-[#D96B43] text-white'
                        : 'bg-white border-[#e0d4c4] text-[#4a3a30] hover:border-[#5FB894]'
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

      {/* Tab 3: Flat Card Tone */}
      {tab === 'theme' && (
        <div>
          <div className="text-xs font-bold text-[#6b4f3f] mb-2">สีบัตร</div>
          <div className="grid grid-cols-4 gap-2">
            {CARD_BGS.map((bg) => {
              const active = card.bgTheme === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => onChange({ ...card, bgTheme: bg.id, pattern: 'none', stickers: [] })}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-white border-[#D96B43] shadow-sm'
                      : 'bg-white/80 border-[#e0d4c4] hover:border-[#5FB894]'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-full border"
                    style={{
                      backgroundColor: bg.bg,
                      borderColor: bg.border,
                    }}
                  />
                  <span className="text-[11px] font-semibold text-[#4a3a30] whitespace-nowrap">
                    {bg.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
