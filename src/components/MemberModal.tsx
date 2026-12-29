import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Heart,
  LogOut,
  MapPin,
  Palette,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Member,
  MemberCardStyle,
  createDefaultCardStyle,
  generateMemberNo,
} from '../member/memberStore';
import { ShopProduct } from '../shop3d/createShopEngine';
import { CardDesignerControls } from './CardDesignerControls';
import { DigitalMemberCard, downloadMemberCardPng } from './DigitalMemberCard';

interface MemberModalProps {
  open: boolean;
  onClose: () => void;
  members: Member[];
  currentMember: Member | null;
  products: ShopProduct[];
  onLogin: (pin: string) => string | null;
  onSignup: (payload: { name: string; pin: string; card: MemberCardStyle }) => string | null;
  onUpdateProfile: (payload: { name: string; card: MemberCardStyle }) => void;
  onRemoveFav: (productId: string) => void;
  onLogout: () => void;
  onGoToZone: (zoneCode: string) => void;
  onFocusMyAvatar: () => void;
}

export const MemberModal: React.FC<MemberModalProps> = ({
  open,
  onClose,
  members,
  currentMember,
  products,
  onLogin,
  onSignup,
  onUpdateProfile,
  onRemoveFav,
  onLogout,
  onGoToZone,
  onFocusMyAvatar,
}) => {
  const [authTab, setAuthTab] = useState<'in' | 'up'>('in');
  const [pin, setPin] = useState('');
  const [nickname, setNickname] = useState('');
  const [draftCard, setDraftCard] = useState<MemberCardStyle>(createDefaultCardStyle);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Profile edit mode
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCard, setEditCard] = useState<MemberCardStyle>(createDefaultCardStyle);
  const [downloading, setDownloading] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const cardPreviewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSelectedStickerId(null);
    setSavedToast(false);
    if (currentMember) {
      setEditingProfile(false);
      setEditName(currentMember.name);
      setEditCard({
        ...currentMember.card,
        avatar: { ...currentMember.card.avatar },
        stickers: currentMember.card.stickers.map((s) => ({ ...s })),
      });
    } else {
      setPin('');
      setNickname('');
      setDraftCard(createDefaultCardStyle());
      // Default to signup if nobody has registered yet so user sees the card designer right away
      setAuthTab(members.length === 0 ? 'up' : 'in');
    }
  }, [open, currentMember, members.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handlePinInput = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 4);
    setPin(clean);
    if (errorMsg) setErrorMsg('');
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'in') {
      const err = onLogin(pin);
      if (err) setErrorMsg(err);
      else setPin('');
    } else {
      const err = onSignup({ name: nickname.trim(), pin, card: draftCard });
      if (err) setErrorMsg(err);
      else {
        setPin('');
        setNickname('');
      }
    }
  };

  const handleMoveDraftSticker = (id: string, x: number, y: number) => {
    setDraftCard((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, x, y } : s)),
    }));
  };

  const handleMoveEditSticker = (id: string, x: number, y: number) => {
    setEditCard((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, x, y } : s)),
    }));
  };

  const startEditProfile = () => {
    if (!currentMember) return;
    setEditName(currentMember.name);
    setEditCard({
      ...currentMember.card,
      avatar: { ...currentMember.card.avatar },
      stickers: currentMember.card.stickers.map((s) => ({ ...s })),
    });
    setSelectedStickerId(null);
    setErrorMsg('');
    setEditingProfile(true);
  };

  const handleSaveProfileEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) {
      setErrorMsg('กรอกชื่อเล่นก่อนบันทึกนะคะ');
      return;
    }
    onUpdateProfile({ name: trimmed, card: editCard });
    setEditingProfile(false);
    setSelectedStickerId(null);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleDownloadCard = async () => {
    if (!currentMember || downloading) return;
    setDownloading(true);
    try {
      await downloadMemberCardPng({
        name: currentMember.name,
        memberNo: currentMember.memberNo,
        joinedAt: currentMember.joinedAt,
        favCount: currentMember.favs.length,
        card: currentMember.card,
      });
    } finally {
      setDownloading(false);
    }
  };

  const favProducts = currentMember
    ? products.filter((p) => p.id && currentMember.favs.includes(p.id))
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#2d221b]/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ระบบสมาชิก kookkikminimart"
    >
      <div
        className="w-full max-w-[540px] max-h-[88vh] overflow-y-auto overscroll-contain rounded-[24px] border-4 border-[#5FB894] bg-[#FAF6F0] text-[#4a3a30] shadow-[0_24px_56px_rgba(45,34,27,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 px-5 py-3.5 bg-[#FAF6F0]/95 backdrop-blur-sm border-b border-[#D8B899]/50">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold leading-snug truncate">
              {currentMember
                ? editingProfile
                  ? 'แก้ไขโปรไฟล์ & ตกแต่งบัตรสมาชิก'
                  : `โปรไฟล์สมาชิก · คุณ${currentMember.name}`
                : authTab === 'up'
                  ? 'สมัครสมาชิก & ออกแบบบัตรของคุณ'
                  : 'เข้าสู่ระบบสมาชิก kookkikminimart'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-white border-2 border-[#D8B899] text-[#4a3a30] hover:bg-[#f3ecdd] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* ===================== LOGGED IN: PROFILE ===================== */}
          {currentMember ? (
            editingProfile ? (
              <form onSubmit={handleSaveProfileEdit} className="space-y-4">
                <DigitalMemberCard
                  name={editName}
                  memberNo={currentMember.memberNo}
                  joinedAt={currentMember.joinedAt}
                  favCount={currentMember.favs.length}
                  card={editCard}
                  editable
                  selectedStickerId={selectedStickerId}
                  onSelectSticker={setSelectedStickerId}
                  onMoveSticker={handleMoveEditSticker}
                />

                <div>
                  <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                    ชื่อเล่นบนบัตรสมาชิก
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    maxLength={20}
                    placeholder="ชื่อเล่นของคุณ"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#D8B899] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                  />
                </div>

                <CardDesignerControls
                  card={editCard}
                  onChange={setEditCard}
                  selectedStickerId={selectedStickerId}
                  onSelectSticker={setSelectedStickerId}
                />

                {errorMsg && (
                  <p className="text-xs font-bold text-[#c24124] bg-[#fdece8] px-3 py-2 rounded-xl border border-[#f5c2b6]">
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#5FB894] text-white font-bold text-sm hover:brightness-95 transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>บันทึกการเปลี่ยนแปลง</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfile(false);
                      setSelectedStickerId(null);
                      setErrorMsg('');
                    }}
                    className="py-2.5 px-4 rounded-xl bg-white border-2 border-[#D8B899] text-[#4a3a30] font-bold text-sm hover:bg-[#f5eee4] cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                {/* Digital Member Card Showcase */}
                <DigitalMemberCard
                  name={currentMember.name}
                  memberNo={currentMember.memberNo}
                  joinedAt={currentMember.joinedAt}
                  favCount={currentMember.favs.length}
                  card={currentMember.card}
                  cardRef={cardPreviewRef}
                />

                {savedToast && (
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#2d7a5a] bg-[#e2f5ec] border border-[#5FB894]/40 py-2 px-3 rounded-xl">
                    <Check className="w-4 h-4" />
                    <span>อัปเดตบัตรและเปลี่ยนชุดตัวละครในร้าน 3D เรียบร้อยแล้ว</span>
                  </div>
                )}

                {/* Card Quick Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startEditProfile}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#5FB894] text-white font-bold text-xs sm:text-sm hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                  >
                    <Palette className="w-4 h-4 shrink-0" />
                    <span>แต่งตัว / แก้ไขบัตร</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onFocusMyAvatar();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#D96B43] text-white font-bold text-xs sm:text-sm hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>ดูตัวฉันในร้าน 3D</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadCard}
                  disabled={downloading}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border-2 border-[#D8B899] text-[#4a3a30] font-bold text-xs sm:text-sm hover:bg-[#f4ede2] transition cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{downloading ? 'กำลังสร้างรูปบัตร...' : 'บันทึกรูปบัตรสมาชิก (PNG)'}</span>
                </button>

                {/* Divider */}
                <hr className="border-[#D8B899]/50" />

                {/* Wishlist Section (Preserved Feature + Fly-to-Zone) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-1.5 text-[#4a3a30]">
                      <Heart className="w-4 h-4 text-[#D96B43]" />
                      <span>รายการอยากซื้อ</span>
                    </h3>
                    <span className="text-xs text-[#7a6252] tabular-nums">
                      {favProducts.length} รายการ
                    </span>
                  </div>

                  {favProducts.length > 0 ? (
                    <div className="space-y-2">
                      {favProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white border border-[#D8B899]/60"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#4a3a30] truncate">
                              {p.name}
                            </div>
                            <div className="text-xs text-[#7a6252] tabular-nums">
                              {p.price} บาท · โซน {p.zone}
                              {p.size ? ` · ${p.size}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {p.zone && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onGoToZone(p.zone);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#e6f5ee] text-[#2f7d5d] text-xs font-bold hover:bg-[#d4eee2] cursor-pointer whitespace-nowrap"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>ไปดู</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => p.id && onRemoveFav(p.id)}
                              className="p-1.5 rounded-xl bg-[#FAF6F0] border border-[#D8B899]/80 text-[#9c5a44] hover:bg-[#fdece8] cursor-pointer"
                              aria-label="เอาออกจากรายการ"
                              title="เอาออก"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-white/80 border border-dashed border-[#D8B899] text-center text-xs text-[#7a6252]">
                      ยังไม่มีรายการอยากซื้อ · แตะเชลฟ์ในร้านแล้วกด 🤍 บันทึก ที่สินค้าได้เลยค่ะ
                    </div>
                  )}
                </div>

                {/* Footer Logout */}
                <div className="flex items-center justify-between pt-2 border-t border-[#D8B899]/40">
                  <span className="text-[11px] text-[#7a6252]">
                    PIN 4 หลักเก็บในเครื่องนี้เท่านั้น
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-white border-2 border-[#D8B899] text-[#4a3a30] text-xs font-bold hover:bg-[#fdece8] hover:border-[#D96B43] hover:text-[#b8462c] transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            /* ===================== LOGGED OUT: LOGIN / SIGNUP ===================== */
            <div className="space-y-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#efe7db] border border-[#d8b899]/60">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('in');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    authTab === 'in'
                      ? 'bg-[#D96B43] text-white shadow-sm'
                      : 'text-[#4a3a30] hover:bg-white/70'
                  }`}
                >
                  เข้าสู่ระบบ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('up');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    authTab === 'up'
                      ? 'bg-[#D96B43] text-white shadow-sm'
                      : 'text-[#4a3a30] hover:bg-white/70'
                  }`}
                >
                  สมัครสมาชิกใหม่
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authTab === 'up' ? (
                  <>
                    {/* Live Digital Member Card Preview right during Signup */}
                    <DigitalMemberCard
                      name={nickname}
                      memberNo={generateMemberNo(members.length)}
                      joinedAt={new Date().toISOString()}
                      favCount={0}
                      card={draftCard}
                      editable
                      selectedStickerId={selectedStickerId}
                      onSelectSticker={setSelectedStickerId}
                      onMoveSticker={handleMoveDraftSticker}
                    />

                    {/* Name & 4-Digit PIN */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                          ชื่อเล่นของคุณ
                        </label>
                        <input
                          type="text"
                          value={nickname}
                          onChange={(e) => {
                            setNickname(e.target.value);
                            if (errorMsg) setErrorMsg('');
                          }}
                          maxLength={20}
                          placeholder="เช่น น้องกุ๊กกิ๊ก"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#D8B899] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                          ตั้งรหัส PIN 4 หลัก
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          autoComplete="off"
                          value={pin}
                          onChange={(e) => handlePinInput(e.target.value)}
                          placeholder="ตัวเลข 4 หลัก"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#D8B899] text-sm font-bold tracking-[0.35em] text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                      </div>
                    </div>

                    {/* Mascot, Color, Pattern & Sticker Designer */}
                    <CardDesignerControls
                      card={draftCard}
                      onChange={setDraftCard}
                      selectedStickerId={selectedStickerId}
                      onSelectSticker={setSelectedStickerId}
                    />

                    {errorMsg && (
                      <p className="text-xs font-bold text-[#c24124] bg-[#fdece8] px-3 py-2 rounded-xl border border-[#f5c2b6]">
                        {errorMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#D96B43] text-white font-bold text-sm sm:text-base shadow-sm hover:brightness-95 active:scale-[0.99] transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>สมัครและรับบัตรสมาชิก</span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-4 py-1">
                    <div className="p-4 rounded-2xl bg-white border border-[#D8B899]/60 space-y-3">
                      <label className="block text-sm font-bold text-[#4a3a30]">
                        กรอกรหัส PIN 4 หลักเพื่อเปิดบัตรสมาชิก
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          autoComplete="off"
                          autoFocus
                          value={pin}
                          onChange={(e) => handlePinInput(e.target.value)}
                          placeholder="••••"
                          className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-[#FAF6F0] border-2 border-[#D8B899] text-lg font-bold tracking-[0.45em] text-center text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                        <button
                          type="submit"
                          className="px-5 py-2.5 rounded-xl bg-[#D96B43] text-white font-bold text-sm hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                        >
                          เข้าสู่ระบบ
                        </button>
                      </div>

                      {/* 4-dot visual PIN indicator */}
                      <div className="flex items-center justify-center gap-2.5 pt-1" aria-hidden="true">
                        {[0, 1, 2, 3].map((idx) => (
                          <span
                            key={idx}
                            className={`w-3 h-3 rounded-full transition-colors ${
                              pin.length > idx
                                ? 'bg-[#5FB894]'
                                : 'bg-[#e6dfd4] border border-[#D8B899]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="text-xs font-bold text-[#c24124] bg-[#fdece8] px-3 py-2 rounded-xl border border-[#f5c2b6]">
                        {errorMsg}
                      </p>
                    )}

                    {members.length === 0 && (
                      <div className="text-center text-xs text-[#6b4f3f]">
                        ยังไม่มีบัตรสมาชิกในเครื่องนี้?{' '}
                        <button
                          type="button"
                          onClick={() => setAuthTab('up')}
                          className="font-bold text-[#D96B43] underline cursor-pointer"
                        >
                          สร้างบัตรสมาชิกใหม่เลย
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-[#7a6252] text-center">
                  ข้อมูลเก็บในเครื่องนี้เท่านั้น อย่าใช้รหัสเดียวกับบัตรธนาคาร
                </p>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
