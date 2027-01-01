import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Gift,
  Heart,
  Home,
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
import {
  HOUSE_FURNITURE_CATALOG,
  getReferralProgressInfo,
  sanitizeReferralCode,
} from '../member/houseStore';
import { ShopProduct } from '../shop3d/createShopEngine';
import { CardDesignerControls } from './CardDesignerControls';
import { DigitalMemberCard, downloadMemberCardPng } from './DigitalMemberCard';

interface MemberModalProps {
  open: boolean;
  onClose: () => void;
  members: Member[];
  currentMember: Member | null;
  products: ShopProduct[];
  showShopName?: boolean;
  pendingRefCode?: string;
  onLogin: (pin: string) => string | null;
  onSignup: (payload: {
    name: string;
    pin: string;
    card: MemberCardStyle;
    referralCode?: string;
  }) => string | null;
  onUpdateProfile: (payload: { name: string; card: MemberCardStyle }) => void;
  onRemoveFav: (productId: string) => void;
  onLogout: () => void;
  onGoToZone: (zoneCode: string) => void;
  onFocusMyAvatar: () => void;
  onOpenMyHouse: () => void;
  onEnterHouse3D: () => void;
}

export const MemberModal: React.FC<MemberModalProps> = ({
  open,
  onClose,
  members,
  currentMember,
  products,
  showShopName = false,
  pendingRefCode = '',
  onLogin,
  onSignup,
  onUpdateProfile,
  onRemoveFav,
  onLogout,
  onGoToZone,
  onFocusMyAvatar,
  onOpenMyHouse,
  onEnterHouse3D,
}) => {
  const [authTab, setAuthTab] = useState<'in' | 'up'>('in');
  const [pin, setPin] = useState('');
  const [nickname, setNickname] = useState('');
  const [refCodeInput, setRefCodeInput] = useState('');
  const [draftCard, setDraftCard] = useState<MemberCardStyle>(createDefaultCardStyle);
  const [errorMsg, setErrorMsg] = useState('');

  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCard, setEditCard] = useState<MemberCardStyle>(createDefaultCardStyle);
  const [downloading, setDownloading] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [justSignedUpGift, setJustSignedUpGift] = useState(false);

  const cardPreviewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setJustSignedUpGift(false);
      return;
    }
    setErrorMsg('');
    setSavedToast(false);
    if (currentMember) {
      setEditingProfile(false);
      setEditName(currentMember.name);
      setEditCard({
        ...currentMember.card,
        avatar: { ...currentMember.card.avatar },
        pattern: 'none',
        stickers: [],
      });
    } else {
      setPin('');
      setNickname('');
      setRefCodeInput('');
      setDraftCard(createDefaultCardStyle());
      setAuthTab(pendingRefCode || members.length === 0 ? 'up' : 'in');
    }
  }, [open, currentMember, members.length, pendingRefCode]);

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
      const cleanRef = sanitizeReferralCode(refCodeInput);
      const err = onSignup({
        name: nickname.trim(),
        pin,
        card: draftCard,
        referralCode: cleanRef || undefined,
      });
      if (err) setErrorMsg(err);
      else {
        setPin('');
        setNickname('');
        setRefCodeInput('');
        setJustSignedUpGift(true);
      }
    }
  };

  const startEditProfile = () => {
    if (!currentMember) return;
    setEditName(currentMember.name);
    setEditCard({
      ...currentMember.card,
      avatar: { ...currentMember.card.avatar },
      pattern: 'none',
      stickers: [],
    });
    setErrorMsg('');
    setEditingProfile(true);
  };

  const handleSaveProfileEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) {
      setErrorMsg('กรอกชื่อเล่นก่อนบันทึก');
      return;
    }
    onUpdateProfile({ name: trimmed, card: editCard });
    setEditingProfile(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleDownloadCard = async () => {
    if (!currentMember || downloading) return;
    setDownloading(true);
    try {
      await downloadMemberCardPng({
        name: currentMember.name,
        memberNo: currentMember.memberNo,
        card: currentMember.card,
        showShopName,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#2d221b]/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="บัตรสมาชิก"
    >
      <div
        className="w-full max-w-[480px] max-h-[88vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#D8B899] bg-[#FAF6F0] text-[#4a3a30] shadow-[0_20px_48px_rgba(45,34,27,0.24)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 px-5 py-3.5 bg-[#FAF6F0] border-b border-[#e5d8c8]">
          <h2 className="text-base font-bold leading-snug truncate">
            {currentMember
              ? editingProfile
                ? 'แก้ไขบัตร'
                : 'บัตรสมาชิก'
              : authTab === 'up'
                ? 'สมัครสมาชิก'
                : 'เข้าสู่ระบบ'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-white border border-[#D8B899] text-[#4a3a30] hover:bg-[#f3ecdd] shrink-0 cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {currentMember ? (
            editingProfile ? (
              <form onSubmit={handleSaveProfileEdit} className="space-y-4">
                <DigitalMemberCard
                  name={editName}
                  memberNo={currentMember.memberNo}
                  card={editCard}
                  showShopName={showShopName}
                />

                <div>
                  <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                    ชื่อเล่น
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    maxLength={20}
                    placeholder="ชื่อเล่น"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#D8B899] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                  />
                </div>

                <CardDesignerControls card={editCard} onChange={setEditCard} />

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
                    <span>บันทึก</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfile(false);
                      setErrorMsg('');
                    }}
                    className="py-2.5 px-4 rounded-xl bg-white border border-[#D8B899] text-[#4a3a30] font-bold text-sm hover:bg-[#f5eee4] cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <DigitalMemberCard
                  name={currentMember.name}
                  memberNo={currentMember.memberNo}
                  card={currentMember.card}
                  showShopName={showShopName}
                  cardRef={cardPreviewRef}
                />

                {justSignedUpGift && (
                  <div className="flex items-start gap-2 text-xs font-bold text-[#24664a] bg-[#e2f5ec] border border-[#5FB894]/50 py-2.5 px-3 rounded-xl">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#389b72]" />
                    <span>
                      ยินดีต้อนรับค่ะ! คุณได้รับของขวัญต้อนรับ &ldquo;บ้านชั้นเดียว 3D&rdquo; ฟรีแล้ว กดวาร์ปเข้าไปชมได้เลย
                    </span>
                  </div>
                )}

                {savedToast && (
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#2d7a5a] bg-[#e2f5ec] border border-[#5FB894]/40 py-2 px-3 rounded-xl">
                    <Check className="w-4 h-4" />
                    <span>บันทึกแล้ว</span>
                  </div>
                )}

                {/* My 3D House & Referral Quick Card */}
                {(() => {
                  const refProgress = getReferralProgressInfo(
                    currentMember.invitedCount,
                    currentMember.unlockedRooms
                  );
                  return (
                    <div className="rounded-xl border border-[#8fd3b7] bg-[#eefaf4] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Home className="w-4 h-4 text-[#2f7d5d] shrink-0" />
                          <span className="text-xs font-bold text-[#245943] truncate">
                            บ้าน 3D ส่วนตัว · ปลดล็อก {currentMember.unlockedRooms.length}/4 ห้อง
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[#3d8b6b] shrink-0 tabular-nums">
                          เฟอร์นิเจอร์ {currentMember.ownedFurniture.length}/
                          {HOUSE_FURNITURE_CATALOG.length}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#447560] leading-snug">
                        {refProgress.label}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEnterHouse3D();
                          }}
                          className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#5FB894] text-white font-bold text-xs hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                        >
                          <Home className="w-3.5 h-3.5 shrink-0" />
                          <span>บ้านของฉัน (3D)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenMyHouse();
                          }}
                          className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white border border-[#8fd3b7] text-[#28634a] font-bold text-xs hover:bg-[#e1f5ec] transition cursor-pointer whitespace-nowrap"
                        >
                          <Gift className="w-3.5 h-3.5 shrink-0" />
                          <span>ชวนเพื่อนปลดล็อก</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startEditProfile}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#5FB894] text-white font-bold text-xs sm:text-sm hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                  >
                    <Palette className="w-4 h-4 shrink-0" />
                    <span>แก้ไขบัตร</span>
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
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-[#D8B899] text-[#4a3a30] font-bold text-xs sm:text-sm hover:bg-[#f4ede2] transition cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{downloading ? 'กำลังบันทึก...' : 'บันทึกรูปบัตร'}</span>
                </button>

                <hr className="border-[#e5d8c8]" />

                {/* Wishlist */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-1.5 text-[#4a3a30]">
                      <Heart className="w-4 h-4 text-[#D96B43]" />
                      <span>รายการอยากซื้อ</span>
                    </h3>
                    <span className="text-xs text-[#7a6252] tabular-nums">
                      {favProducts.length}
                    </span>
                  </div>

                  {favProducts.length > 0 ? (
                    <div className="space-y-2">
                      {favProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-[#e5d8c8]"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#e6f5ee] text-[#2f7d5d] text-xs font-bold hover:bg-[#d4eee2] cursor-pointer whitespace-nowrap"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>ไปดู</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => p.id && onRemoveFav(p.id)}
                              className="p-1.5 rounded-lg bg-[#FAF6F0] border border-[#e0d4c4] text-[#9c5a44] hover:bg-[#fdece8] cursor-pointer"
                              aria-label="เอาออก"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-4 px-3 rounded-xl bg-white/70 border border-[#e5d8c8] text-center text-xs text-[#8a7566]">
                      ยังไม่มีรายการอยากซื้อ
                    </div>
                  )}
                </div>

                {/* Logout */}
                <div className="flex justify-end pt-2 border-t border-[#e5d8c8]">
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-white border border-[#D8B899] text-[#4a3a30] text-xs font-bold hover:bg-[#fdece8] hover:border-[#D96B43] hover:text-[#b8462c] transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#efe7db] border border-[#e0d4c4]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('in');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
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
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                    authTab === 'up'
                      ? 'bg-[#D96B43] text-white shadow-sm'
                      : 'text-[#4a3a30] hover:bg-white/70'
                  }`}
                >
                  สมัครสมาชิก
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authTab === 'up' ? (
                  <>
                    <DigitalMemberCard
                      name={nickname}
                      memberNo={generateMemberNo(members.length)}
                      card={draftCard}
                      showShopName={showShopName}
                    />

                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#eefaf4] border border-[#9fdac0] text-xs font-bold text-[#28634a]">
                      <Gift className="w-4 h-4 shrink-0 text-[#3c9c74]" />
                      <span>สมัครสมาชิกใหม่ รับของขวัญฟรี &ldquo;บ้านชั้นเดียว 3D&rdquo; ทันที!</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                          ชื่อเล่น
                        </label>
                        <input
                          type="text"
                          value={nickname}
                          onChange={(e) => {
                            setNickname(e.target.value);
                            if (errorMsg) setErrorMsg('');
                          }}
                          maxLength={20}
                          placeholder="ชื่อเล่น"
                          className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#D8B899] text-sm font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                          PIN 4 หลัก
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          autoComplete="off"
                          value={pin}
                          onChange={(e) => handlePinInput(e.target.value)}
                          placeholder="••••"
                          className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#D8B899] text-sm font-bold tracking-[0.35em] text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#6b4f3f] mb-1">
                        รหัสผู้แนะนำ (ไม่บังคับ)
                      </label>
                      <input
                        type="text"
                        value={refCodeInput}
                        onChange={(e) => {
                          setRefCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12));
                          if (errorMsg) setErrorMsg('');
                        }}
                        maxLength={12}
                        placeholder={
                          pendingRefCode
                            ? `จดจำอัตโนมัติ: ${pendingRefCode}`
                            : 'เช่น KK7A2B (เว้นว่างได้)'
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#D8B899] text-sm font-bold tracking-wider text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                      />
                      {pendingRefCode && !refCodeInput && (
                        <p className="mt-1 text-[11px] font-bold text-[#2f7d5d]">
                          ✨ ระบบจดจำลิงก์ชวนเพื่อน ({pendingRefCode}) ให้อัตโนมัติแล้วค่ะ
                        </p>
                      )}
                    </div>

                    <CardDesignerControls card={draftCard} onChange={setDraftCard} />

                    {errorMsg && (
                      <p className="text-xs font-bold text-[#c24124] bg-[#fdece8] px-3 py-2 rounded-xl border border-[#f5c2b6]">
                        {errorMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-xl bg-[#D96B43] text-white font-bold text-sm hover:brightness-95 transition cursor-pointer"
                    >
                      สมัครสมาชิก &amp; รับบ้าน 3D ฟรี
                    </button>
                  </>
                ) : (
                  <div className="space-y-3 py-1">
                    <div className="p-4 rounded-xl bg-white border border-[#e5d8c8] space-y-2.5">
                      <label className="block text-xs font-bold text-[#6b4f3f]">
                        PIN 4 หลัก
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
                          className="flex-1 min-w-0 px-4 py-2 rounded-xl bg-[#FAF6F0] border border-[#D8B899] text-lg font-bold tracking-[0.45em] text-center text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                        />
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-xl bg-[#D96B43] text-white font-bold text-sm hover:brightness-95 transition cursor-pointer whitespace-nowrap"
                        >
                          เข้าสู่ระบบ
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="text-xs font-bold text-[#c24124] bg-[#fdece8] px-3 py-2 rounded-xl border border-[#f5c2b6]">
                        {errorMsg}
                      </p>
                    )}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
