import React, { useMemo, useState } from 'react';
import { Check, Lock, Shirt, Sparkles, Trash2, X } from 'lucide-react';
import {
  DRESS_UP_CATALOG,
  type DressUpItemMeta,
  type DressUpSlot,
  type EquippedDressUp,
  getDressUpItem,
} from '../member/gachaponStore';
import type { Member } from '../member/memberStore';
import {
  ACCESSORIES,
  type AccessoryId,
  type ChibiAppearance,
  HAIR_COLORS,
  HAIR_STYLES,
  PANTS_COLORS,
  SHIRT_COLORS,
} from '../shop3d/chibiModel';
import { ChibiPortrait } from './ChibiPortrait';

interface WardrobeModalProps {
  open: boolean;
  member: Member;
  onUpdateAppearance: (nextAppearance: ChibiAppearance) => void;
  onClose: () => void;
}

type WardrobeTab = 'outfit' | 'accessories';

const ACCESSORY_SLOTS: Array<{ slot: DressUpSlot; label: string }> = [
  { slot: 'head', label: 'หมวก / ที่คาดผม (กาชาปอง)' },
  { slot: 'face', label: 'แว่นตา / หน้า (กาชาปอง)' },
  { slot: 'handheld', label: 'ของถือเล็ก ๆ (กาชาปอง)' },
];

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  open,
  member,
  onUpdateAppearance,
  onClose,
}) => {
  const [tab, setTab] = useState<WardrobeTab>('outfit');

  const appearance = member.card.avatar;
  const equippedDressUp: EquippedDressUp = appearance.dressUp || {};
  const unlockedSet = useMemo(
    () => new Set(member.unlockedDressUp || []),
    [member.unlockedDressUp]
  );

  const outfitGachaItems = useMemo(
    () => DRESS_UP_CATALOG.filter((item) => item.slot === 'outfit'),
    []
  );

  const equippedList = useMemo(() => {
    const items: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (appearance.accessory && appearance.accessory !== 'none') {
      const meta = ACCESSORIES.find((a) => a.id === appearance.accessory);
      if (meta) {
        items.push({
          key: `base-${meta.id}`,
          label: meta.name,
          onRemove: () =>
            onUpdateAppearance({
              ...appearance,
              accessory: 'none',
            }),
        });
      }
    }
    const slots: DressUpSlot[] = ['head', 'face', 'outfit', 'handheld'];
    for (const slot of slots) {
      const id = equippedDressUp[slot];
      const meta = getDressUpItem(id);
      if (meta) {
        items.push({
          key: `gacha-${slot}-${meta.id}`,
          label: meta.name,
          onRemove: () => {
            const nextDressUp: EquippedDressUp = { ...equippedDressUp };
            delete nextDressUp[slot];
            onUpdateAppearance({
              ...appearance,
              dressUp: Object.keys(nextDressUp).length > 0 ? nextDressUp : undefined,
            });
          },
        });
      }
    }
    return items;
  }, [appearance, equippedDressUp, onUpdateAppearance]);

  if (!open) return null;

  const hasAnyAccessory = equippedList.length > 0;

  const handleSelectBaseAccessory = (accId: AccessoryId) => {
    const nextAcc: AccessoryId = appearance.accessory === accId ? 'none' : accId;
    onUpdateAppearance({
      ...appearance,
      accessory: nextAcc,
    });
  };

  const handleToggleDressUpItem = (item: DressUpItemMeta) => {
    if (!unlockedSet.has(item.id)) return;
    const nextDressUp: EquippedDressUp = { ...equippedDressUp };
    if (nextDressUp[item.slot] === item.id) {
      delete nextDressUp[item.slot];
    } else {
      nextDressUp[item.slot] = item.id;
    }
    onUpdateAppearance({
      ...appearance,
      dressUp: Object.keys(nextDressUp).length > 0 ? nextDressUp : undefined,
    });
  };

  const handleClearSlot = (slot: DressUpSlot) => {
    if (!equippedDressUp[slot]) return;
    const nextDressUp: EquippedDressUp = { ...equippedDressUp };
    delete nextDressUp[slot];
    onUpdateAppearance({
      ...appearance,
      dressUp: Object.keys(nextDressUp).length > 0 ? nextDressUp : undefined,
    });
  };

  const handleRemoveAllAccessories = () => {
    if (!hasAnyAccessory) return;
    onUpdateAppearance({
      ...appearance,
      accessory: 'none',
      dressUp: undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#12193b]/72"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ตู้เสื้อผ้า"
    >
      <div
        className="w-full max-w-[740px] max-h-[90vh] rounded-[28px] bg-[#FAF6F0] border-[3px] border-[#5FB894] shadow-[0_24px_60px_rgba(12,18,46,0.48)] flex flex-col overflow-hidden text-[#4a3a30]"
        style={{ fontFamily: "'Mali', sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#f2ebe0] border-b border-[#e3d6c4] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#5FB894] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Shirt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#3e3028] leading-tight truncate">
                ตู้เสื้อผ้าของ {member.name}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#7b6658]">
                เลือกเปลี่ยนชุดและใส่หรือถอดเครื่องประดับได้ทันทีค่ะ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white border border-[#d8c7b3] text-[#5c483b] hover:bg-[#f7f1e7] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="ปิดตู้เสื้อผ้า"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-[228px_1fr] gap-4 sm:gap-5 items-start">
            {/* Left Column: Live 3D Mirror Preview & Equipped Accessories */}
            <div className="rounded-2xl bg-white border-2 border-[#e4d8c8] p-3.5 flex flex-col items-center gap-3">
              <div className="w-full rounded-2xl bg-[#f7f2ea] border border-[#e7dccb] py-2.5 flex flex-col items-center">
                <ChibiPortrait
                  appearance={appearance}
                  className="w-36 h-36 sm:w-40 sm:h-40"
                  interactiveRotate
                  expandable
                  alt={`ตัวละครของ ${member.name}`}
                />
                <span className="text-[11px] text-[#8a7566] mt-0.5">
                  ลากเพื่อหมุน หรือแตะเพื่อขยายดู
                </span>
              </div>

              {/* Currently Worn Accessories List with One-Tap Remove */}
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#4a3a30]">
                    กำลังสวมใส่ ({equippedList.length})
                  </span>
                  {hasAnyAccessory && (
                    <button
                      type="button"
                      onClick={handleRemoveAllAccessories}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#fff0ec] border border-[#e6a491] text-[#b84c2b] text-[11px] font-bold hover:bg-[#ffe4dc] active:scale-95 transition cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3 shrink-0" />
                      <span>ถอดทั้งหมด</span>
                    </button>
                  )}
                </div>

                {equippedList.length === 0 ? (
                  <p className="text-[11px] text-[#8b7768] bg-[#faf6f0] border border-dashed border-[#dfd2c0] rounded-xl px-2.5 py-2 text-center">
                    ยังไม่ได้ใส่เครื่องประดับเสริมค่ะ
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {equippedList.map((eq) => (
                      <div
                        key={eq.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#f4fbf7] border border-[#b9e1ce]"
                      >
                        <span className="text-xs font-bold text-[#25634b] truncate">
                          {eq.label}
                        </span>
                        <button
                          type="button"
                          onClick={eq.onRemove}
                          className="px-2 py-0.5 rounded-lg bg-white border border-[#dfb7a8] text-[#b84c2b] text-[11px] font-bold hover:bg-[#fff1ec] active:scale-95 transition shrink-0 cursor-pointer"
                        >
                          ถอด
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Tabs & Controls */}
            <div className="space-y-4">
              {/* Tab Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#ede4d6] border border-[#dfd1be]">
                <button
                  type="button"
                  onClick={() => setTab('outfit')}
                  className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === 'outfit'
                      ? 'bg-[#5FB894] text-white shadow-sm'
                      : 'text-[#5b473b] hover:bg-white/60'
                  }`}
                >
                  <Shirt className="w-4 h-4 shrink-0" />
                  <span>เปลี่ยนชุด</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('accessories')}
                  className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === 'accessories'
                      ? 'bg-[#D96B43] text-white shadow-sm'
                      : 'text-[#5b473b] hover:bg-white/60'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>เครื่องประดับ</span>
                </button>
              </div>

              {tab === 'outfit' ? (
                <div className="space-y-4">
                  {/* Shirt Color */}
                  <section className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">สีเสื้อ</h3>
                      <span className="text-[11px] font-bold text-[#7c6658]">
                        {SHIRT_COLORS.find((c) => c.color === appearance.shirtColor)?.name || ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {SHIRT_COLORS.map((swatch) => {
                        const active = appearance.shirtColor === swatch.color;
                        return (
                          <button
                            key={swatch.color}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ ...appearance, shirtColor: swatch.color })
                            }
                            title={swatch.name}
                            aria-label={`เสื้อสี${swatch.name}`}
                            className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center transition active:scale-95 cursor-pointer ${
                              active
                                ? 'border-[#2f8b67] ring-2 ring-[#5FB894]/40 scale-105'
                                : 'border-[#d6c6b3] hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.color }}
                          >
                            {active && (
                              <Check
                                className={`w-4 h-4 ${
                                  swatch.color === '#FAF6F0' || swatch.color === '#ffd86b'
                                    ? 'text-[#4a3a30]'
                                    : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Pants Color */}
                  <section className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">สีกางเกง</h3>
                      <span className="text-[11px] font-bold text-[#7c6658]">
                        {PANTS_COLORS.find((c) => c.color === appearance.pantsColor)?.name || ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {PANTS_COLORS.map((swatch) => {
                        const active = appearance.pantsColor === swatch.color;
                        return (
                          <button
                            key={swatch.color}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ ...appearance, pantsColor: swatch.color })
                            }
                            title={swatch.name}
                            aria-label={`กางเกงสี${swatch.name}`}
                            className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center transition active:scale-95 cursor-pointer ${
                              active
                                ? 'border-[#2f8b67] ring-2 ring-[#5FB894]/40 scale-105'
                                : 'border-[#d6c6b3] hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.color }}
                          >
                            {active && (
                              <Check
                                className={`w-4 h-4 ${
                                  swatch.color === '#D8B899' ? 'text-[#4a3a30]' : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Gachapon Outfit Overlays (Apron / Scarf) */}
                  <section className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">
                        ชุดเสริมจากกาชาปอง
                      </h3>
                      {equippedDressUp.outfit && (
                        <button
                          type="button"
                          onClick={() => handleClearSlot('outfit')}
                          className="px-2.5 py-1 rounded-lg bg-[#fff0ec] border border-[#e6a491] text-[#b84c2b] text-[11px] font-bold hover:bg-[#ffe4dc] cursor-pointer"
                        >
                          ถอดชุดเสริม
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {outfitGachaItems.map((item) => {
                        const unlocked = unlockedSet.has(item.id);
                        const equipped = equippedDressUp.outfit === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleToggleDressUpItem(item)}
                            className={`px-3 py-2.5 rounded-xl border-2 text-left transition flex items-center gap-2 ${
                              equipped
                                ? 'bg-[#eefaf4] border-[#5FB894] text-[#1f6b4e] cursor-pointer'
                                : unlocked
                                  ? 'bg-[#faf6f0] border-[#dfd2c0] text-[#4a3a30] hover:border-[#5FB894] cursor-pointer'
                                  : 'bg-[#f4f0ea] border-[#e7dfd4] text-[#9e8d7f] opacity-75 cursor-not-allowed'
                            }`}
                          >
                            <span
                              className="w-5 h-5 rounded-md border border-black/10 shrink-0"
                              style={{ backgroundColor: item.swatch }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold truncate">{item.name}</div>
                              <div className="text-[10px] font-bold opacity-80">
                                {equipped
                                  ? 'กำลังใส่ (กดเพื่อถอด)'
                                  : unlocked
                                    ? 'กดเพื่อใส่'
                                    : 'สุ่มจากกาชาปอง'}
                              </div>
                            </div>
                            {!unlocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Hair Style & Color */}
                  <section className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">
                      ทรงผมและสีผม
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {HAIR_STYLES.map((style) => {
                        const active = appearance.hairStyle === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ ...appearance, hairStyle: style.id })
                            }
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              active
                                ? 'bg-[#5FB894] border-[#4aa17e] text-white'
                                : 'bg-[#faf6f0] border-[#dcccb9] text-[#554237] hover:border-[#5FB894]'
                            }`}
                          >
                            {style.name}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {HAIR_COLORS.map((swatch) => {
                        const active = appearance.hairColor === swatch.color;
                        return (
                          <button
                            key={swatch.color}
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({ ...appearance, hairColor: swatch.color })
                            }
                            title={swatch.name}
                            aria-label={`ผมสี${swatch.name}`}
                            className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center transition cursor-pointer ${
                              active
                                ? 'border-[#2f8b67] ring-2 ring-[#5FB894]/40 scale-105'
                                : 'border-[#d6c6b3] hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.color }}
                          >
                            {active && <Check className="w-3.5 h-3.5 text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Base Accessories (can wear or remove anytime) */}
                  <section className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">
                        เครื่องประดับพื้นฐาน
                      </h3>
                      {appearance.accessory !== 'none' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAppearance({ ...appearance, accessory: 'none' })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#fff0ec] border border-[#e6a491] text-[#b84c2b] text-[11px] font-bold hover:bg-[#ffe4dc] cursor-pointer"
                        >
                          ถอดออก
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ACCESSORIES.map((acc) => {
                        const active = appearance.accessory === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => handleSelectBaseAccessory(acc.id)}
                            className={`min-h-[40px] px-3 py-2 rounded-xl border-2 text-xs font-extrabold transition flex items-center justify-between gap-1.5 cursor-pointer ${
                              active
                                ? acc.id === 'none'
                                  ? 'bg-[#f4eee5] border-[#8b7464] text-[#4a3a30]'
                                  : 'bg-[#eefaf4] border-[#5FB894] text-[#1f6b4e]'
                                : 'bg-[#faf6f0] border-[#dfd2c0] text-[#554237] hover:border-[#D96B43]'
                            }`}
                          >
                            <span className="truncate">{acc.name}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Gachapon Accessories by Slot */}
                  {ACCESSORY_SLOTS.map(({ slot, label }) => {
                    const slotItems = DRESS_UP_CATALOG.filter((item) => item.slot === slot);
                    const equippedInSlot = equippedDressUp[slot];
                    return (
                      <section
                        key={slot}
                        className="rounded-2xl bg-white border border-[#e4d8c8] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs sm:text-sm font-extrabold text-[#4a3a30]">
                            {label}
                          </h3>
                          {equippedInSlot && (
                            <button
                              type="button"
                              onClick={() => handleClearSlot(slot)}
                              className="px-2.5 py-1 rounded-lg bg-[#fff0ec] border border-[#e6a491] text-[#b84c2b] text-[11px] font-bold hover:bg-[#ffe4dc] cursor-pointer"
                            >
                              ถอดออก
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {slotItems.map((item) => {
                            const unlocked = unlockedSet.has(item.id);
                            const equipped = equippedInSlot === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={!unlocked}
                                onClick={() => handleToggleDressUpItem(item)}
                                className={`px-3 py-2.5 rounded-xl border-2 text-left transition flex items-center gap-2.5 ${
                                  equipped
                                    ? 'bg-[#eefaf4] border-[#5FB894] text-[#1f6b4e] cursor-pointer'
                                    : unlocked
                                      ? 'bg-[#faf6f0] border-[#dfd2c0] text-[#4a3a30] hover:border-[#D96B43] cursor-pointer'
                                      : 'bg-[#f4f0ea] border-[#e7dfd4] text-[#9e8d7f] opacity-75 cursor-not-allowed'
                                }`}
                              >
                                <span
                                  className="w-5 h-5 rounded-md border border-black/10 shrink-0"
                                  style={{ backgroundColor: item.swatch }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-extrabold truncate">{item.name}</div>
                                  <div className="text-[10px] font-bold opacity-80">
                                    {equipped
                                      ? 'กำลังใส่ (กดเพื่อถอด)'
                                      : unlocked
                                        ? 'กดเพื่อใส่'
                                        : 'สุ่มจากกาชาปอง'}
                                  </div>
                                </div>
                                {!unlocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-[#f2ebe0] border-t border-[#e3d6c4] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#5FB894] hover:bg-[#4fa884] text-white text-sm font-extrabold shadow-sm active:scale-95 transition cursor-pointer"
          >
            เสร็จสิ้น
          </button>
        </div>
      </div>
    </div>
  );
};
