import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRESS_UP_CATALOG,
  DRESS_UP_CATEGORIES,
  DressUpItemMeta,
  DressUpSlot,
  getTodayBangkokYmd,
  rollGachaponStars,
} from '../member/gachaponStore';
import {
  HOUSE_FURNITURE_CATALOG,
  HouseFurnitureId,
  HouseFurnitureMeta,
  rollUnownedHouseFurniture,
} from '../member/houseStore';
import { Member } from '../member/memberStore';
import { ChibiPortrait } from './ChibiPortrait';

interface GachaponModalProps {
  open: boolean;
  members: Member[];
  currentMember: Member | null;
  onClose: () => void;
  onOpenMemberSignup: () => void;
  onVerifyMemberPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onRecordSpinReward: (
    pin: string,
    wonStars: 1 | 2 | 3,
    dateYmd: string,
    bonusFurnitureId?: HouseFurnitureId
  ) => Promise<void>;
  onUnlockDressUpItem: (pin: string, item: DressUpItemMeta) => Promise<{ ok: boolean; error?: string }>;
  onToggleEquipDressUp: (pin: string, item: DressUpItemMeta) => Promise<void>;
  onUnlockHouseFurniture: (
    pin: string,
    item: HouseFurnitureMeta,
    customCost?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleFurnitureVisibility: (pin: string, furnitureId: HouseFurnitureId) => void;
  onEnterHouse3D: () => void;
  onTrigger3DSpinAnim: () => void;
}

type ModalTab = 'spin' | 'shop' | 'furniture';

function StarIcon({ filled = true, className = 'w-4 h-4' }: { filled?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? '#F2B830' : 'none'}
      stroke={filled ? '#D99B16' : '#C8B8A8'}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5" />
    </svg>
  );
}

function SlotIcon({ slot, swatch }: { slot: DressUpSlot; swatch: string }) {
  return (
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[#e8d9cb]"
      style={{ backgroundColor: `${swatch}33` }}
    >
      {slot === 'head' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#5b463a" strokeWidth="1.8">
          <path d="M4 15c0-4.4 3.6-8 8-8s8 3.6 8 8" fill={swatch} />
          <path d="M2.5 16h19" strokeLinecap="round" />
        </svg>
      )}
      {slot === 'face' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#5b463a" strokeWidth="1.8">
          <circle cx="8" cy="12" r="3.5" fill={swatch} />
          <circle cx="16" cy="12" r="3.5" fill={swatch} />
          <path d="M11.5 12h1" strokeLinecap="round" />
        </svg>
      )}
      {slot === 'outfit' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#5b463a" strokeWidth="1.8">
          <path d="M7 5h10l1.5 14h-13L7 5z" fill={swatch} strokeLinejoin="round" />
          <path d="M9 12h6v3H9z" fill="#FAF6F0" />
        </svg>
      )}
      {slot === 'handheld' && (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#5b463a" strokeWidth="1.8">
          <rect x="6" y="8" width="12" height="11" rx="2" fill={swatch} />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

export function GachaponModal({
  open,
  members,
  currentMember,
  onClose,
  onOpenMemberSignup,
  onVerifyMemberPin,
  onRecordSpinReward,
  onUnlockDressUpItem,
  onToggleEquipDressUp,
  onUnlockHouseFurniture,
  onToggleFurnitureVisibility,
  onEnterHouse3D,
  onTrigger3DSpinAnim,
}: GachaponModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);

  const [tab, setTab] = useState<ModalTab>('spin');
  const [shopSlot, setShopSlot] = useState<DressUpSlot>('head');
  const [spinning, setSpinning] = useState(false);
  const [wonStars, setWonStars] = useState<1 | 2 | 3 | null>(null);
  const [wonFurniture, setWonFurniture] = useState<HouseFurnitureMeta | null>(null);
  const [showLimitRule, setShowLimitRule] = useState(false);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [furnitureNotice, setFurnitureNotice] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      setSpinning(false);
      setWonStars(null);
      setWonFurniture(null);
      setShowLimitRule(false);
      setPinError(null);
      setShopNotice(null);
      setFurnitureNotice(null);
      setVerifiedPin(null);
      setPinInput('');
      setTab('spin');
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !spinning) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, [open, onClose, spinning]);

  const activeMember = useMemo(() => {
    if (!verifiedPin) return null;
    return members.find((m) => m.pin === verifiedPin) || currentMember;
  }, [verifiedPin, members, currentMember]);

  const todayYmd = getTodayBangkokYmd();
  const alreadySpunToday = Boolean(activeMember && activeMember.lastGachaDate === todayYmd);

  const categoryItems = useMemo(
    () => DRESS_UP_CATALOG.filter((item) => item.slot === shopSlot),
    [shopSlot]
  );

  if (!open) return null;

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(clean)) {
      setPinError('กรุณากรอกรหัสผ่านสมาชิก 4 หลัก');
      return;
    }
    setVerifying(true);
    setPinError(null);
    const res = await onVerifyMemberPin(clean);
    setVerifying(false);
    if (!res.ok) {
      setPinError(res.error || 'ไม่พบรหัสผ่านสมาชิกนี้');
      return;
    }
    setVerifiedPin(clean);
    setPinInput('');
    setWonStars(null);
    setShowLimitRule(false);
  };

  const handleSpin = () => {
    if (!activeMember || spinning) return;
    if (alreadySpunToday) {
      setShowLimitRule(true);
      return;
    }
    setShowLimitRule(false);
    setSpinning(true);
    setWonStars(null);
    setWonFurniture(null);
    setShopNotice(null);
    onTrigger3DSpinAnim();

    const reward = rollGachaponStars();
    const spinDate = getTodayBangkokYmd();
    // Surprise house furniture capsule drop on daily spin (guaranteed on first furniture, 70% otherwise)
    const shouldDropFurniture =
      activeMember.ownedFurniture.length === 0 || Math.random() < 0.7;
    const droppedFurniture = shouldDropFurniture
      ? rollUnownedHouseFurniture(activeMember.ownedFurniture)
      : null;

    spinTimerRef.current = window.setTimeout(async () => {
      spinTimerRef.current = null;
      await onRecordSpinReward(activeMember.pin, reward, spinDate, droppedFurniture?.id);
      setWonStars(reward);
      setWonFurniture(droppedFurniture);
      setSpinning(false);
    }, 1250);
  };

  const handleUnlock = async (item: DressUpItemMeta) => {
    if (!activeMember || busyItemId) return;
    setBusyItemId(item.id);
    setShopNotice(null);
    const res = await onUnlockDressUpItem(activeMember.pin, item);
    setBusyItemId(null);
    if (!res.ok) {
      setShopNotice(res.error || 'ไม่สามารถแลกของชิ้นนี้ได้');
    } else {
      setShopNotice(`ปลดล็อกและสวมใส่ "${item.name}" แล้ว`);
    }
  };

  const handleToggleEquip = async (item: DressUpItemMeta) => {
    if (!activeMember || busyItemId) return;
    setBusyItemId(item.id);
    setShopNotice(null);
    await onToggleEquipDressUp(activeMember.pin, item);
    setBusyItemId(null);
  };

  const handleRollFurnitureCapsule = async () => {
    if (!activeMember || busyItemId || spinning) return;
    const nextItem = rollUnownedHouseFurniture(activeMember.ownedFurniture);
    if (!nextItem) {
      setFurnitureNotice('คุณสะสมเฟอร์นิเจอร์ครบทุกชิ้นแล้วค่ะ!');
      return;
    }
    if (activeMember.stars < 2) {
      setFurnitureNotice('ต้องใช้ 2 ดาวในการสุ่มกาชาปองเฟอร์นิเจอร์ค่ะ');
      return;
    }
    setSpinning(true);
    setFurnitureNotice(null);
    onTrigger3DSpinAnim();
    spinTimerRef.current = window.setTimeout(async () => {
      spinTimerRef.current = null;
      const res = await onUnlockHouseFurniture(activeMember.pin, nextItem, 2);
      setSpinning(false);
      if (!res.ok) {
        setFurnitureNotice(res.error || 'ไม่สามารถสุ่มเฟอร์นิเจอร์ได้');
      } else {
        setFurnitureNotice(
          `สุ่มได้ "${nextItem.name}" (${nextItem.roomLabel}) วางในบ้าน 3D ให้อัตโนมัติแล้วค่ะ!`
        );
      }
    }, 900);
  };

  const handleUnlockFurnitureDirect = async (item: HouseFurnitureMeta) => {
    if (!activeMember || busyItemId) return;
    setBusyItemId(item.id);
    setFurnitureNotice(null);
    const res = await onUnlockHouseFurniture(activeMember.pin, item);
    setBusyItemId(null);
    if (!res.ok) {
      setFurnitureNotice(res.error || 'ไม่สามารถแลกเฟอร์นิเจอร์ชิ้นนี้ได้');
    } else {
      setFurnitureNotice(`ได้รับ "${item.name}" แล้ว! แสดงในห้อง${item.roomLabel}อัตโนมัติค่ะ`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#3b2d24]/55"
      onClick={(e) => {
        if (e.target === e.currentTarget && !spinning) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ตู้หมุนกาชาปอง 3D และร้านแลกของแต่งตัวละคร"
    >
      <div
        className="w-full max-w-[540px] max-h-[92vh] overflow-y-auto rounded-[28px] bg-[#FAF6F0] border-4 border-[#F2A7BD] shadow-[0_24px_60px_rgba(62,46,38,0.34)] text-[#4a3a30]"
        style={{ fontFamily: "'Mali', sans-serif" }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 bg-[#FDF5F7] border-b border-[#f0d8e0] rounded-t-[24px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-[#F5A8BF] text-white shrink-0">
              <StarIcon filled className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold text-[#4a3a30] leading-tight truncate">
                ตู้หมุนกาชาปอง
              </h2>
              {activeMember && (
                <p className="text-[11.5px] text-[#856b60] truncate">{activeMember.name}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeMember && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7DF] border border-[#F0D38A] text-[13px] font-bold text-[#7a5612] tabular-nums">
                <StarIcon filled className="w-4 h-4" />
                <span>{activeMember.stars}</span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={spinning}
              className="w-8 h-8 rounded-full bg-white border border-[#e6d2c5] text-[#6b4f3f] hover:bg-[#f5ece4] flex items-center justify-center text-sm font-bold cursor-pointer disabled:opacity-40"
              aria-label="ปิดหน้าต่างกาชาปอง"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        {!activeMember ? (
          /* Clean Member PIN Gate */
          <div className="p-6 space-y-5">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-20 h-20 rounded-3xl bg-[#FDF2F5] border-2 border-[#f3ccd7] flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
                  <rect x="16" y="34" width="32" height="24" rx="5" fill="#F7B2C6" />
                  <rect x="20" y="37" width="24" height="18" rx="3" fill="#FDF8F1" />
                  <circle cx="32" cy="44" r="5" fill="#F7B2C6" />
                  <rect x="28" y="43" width="8" height="2" rx="1" fill="#FFFFFF" />
                  <rect x="26" y="51" width="12" height="5" rx="2" fill="#5C463D" />
                  <circle cx="32" cy="22" r="14" fill="#FFFFFF" fillOpacity="0.88" stroke="#F2A7BD" strokeWidth="2.5" />
                  <circle cx="27" cy="25" r="4" fill="#F7A8C0" />
                  <circle cx="36" cy="26" r="4" fill="#8AD6B8" />
                  <circle cx="32" cy="19" r="4" fill="#FFE382" />
                  <circle cx="25" cy="18" r="3.2" fill="#9FD0F5" />
                  <rect x="23" y="7" width="18" height="4" rx="2" fill="#F59BB6" />
                </svg>
              </div>
              <h3 className="text-[15.5px] font-bold text-[#4a3a30]">รหัสสมาชิก</h3>
            </div>

            <form onSubmit={handlePinSubmit} className="space-y-3 max-w-[260px] mx-auto">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  placeholder="รหัส 4 หลัก"
                  autoFocus
                  className="w-full text-center tracking-[0.45em] placeholder:tracking-normal placeholder:text-[14px] placeholder:font-medium text-lg font-bold px-4 py-3 rounded-2xl bg-white border-2 border-[#e5d2c5] focus:border-[#F2A7BD] focus:outline-none text-[#4a3a30]"
                />
                {pinError && (
                  <p className="mt-1.5 text-center text-[12px] font-semibold text-[#d14d4d]">
                    {pinError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={verifying || pinInput.length < 4}
                className="w-full py-2.5 rounded-2xl bg-[#E885A3] hover:brightness-95 active:scale-[0.99] text-white text-[14px] font-bold transition cursor-pointer disabled:opacity-50"
              >
                {verifying ? 'กำลังตรวจสอบ...' : 'ยืนยัน'}
              </button>
            </form>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMemberSignup();
                }}
                className="text-[12.5px] font-bold text-[#4a9c7a] hover:underline cursor-pointer"
              >
                สมัครสมาชิก
              </button>
            </div>
          </div>
        ) : (
          /* Authenticated Member View: Spin + Avatar Dress-Up Shop */
          <div className="p-4 sm:p-5 space-y-4">
            {/* Segmented Mode Switch */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#EFE6DC]">
              <button
                type="button"
                onClick={() => setTab('spin')}
                className={`py-2 px-2 rounded-xl text-[12.5px] font-bold transition cursor-pointer ${
                  tab === 'spin'
                    ? 'bg-white text-[#4a3a30] shadow-sm'
                    : 'text-[#7c6658] hover:text-[#4a3a30]'
                }`}
              >
                หมุนรายวัน
              </button>
              <button
                type="button"
                onClick={() => setTab('furniture')}
                className={`py-2 px-2 rounded-xl text-[12.5px] font-bold transition cursor-pointer ${
                  tab === 'furniture'
                    ? 'bg-white text-[#1f6b4e] shadow-sm'
                    : 'text-[#7c6658] hover:text-[#4a3a30]'
                }`}
              >
                🛋️ ของแต่งบ้าน
              </button>
              <button
                type="button"
                onClick={() => setTab('shop')}
                className={`py-2 px-2 rounded-xl text-[12.5px] font-bold transition cursor-pointer ${
                  tab === 'shop'
                    ? 'bg-white text-[#4a3a30] shadow-sm'
                    : 'text-[#7c6658] hover:text-[#4a3a30]'
                }`}
              >
                แต่งตัวละคร
              </button>
            </div>

            {tab === 'spin' ? (
              <div className="space-y-4">
                {/* Machine visual + reward display */}
                <div className="rounded-3xl bg-white border-2 border-[#f1dbe2] p-5 flex flex-col items-center text-center space-y-4">
                  {/* Animated Pastel Gachapon Illustration */}
                  <div className="relative flex flex-col items-center">
                    <div
                      className={`w-32 h-32 rounded-full bg-[#FDF3F6] border-2 border-[#f4cbd8] flex items-center justify-center transition-transform duration-300 ${
                        spinning ? 'scale-105' : ''
                      }`}
                    >
                      <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
                        {/* Base cabinet */}
                        <rect x="20" y="42" width="40" height="30" rx="6" fill="#F7B2C6" />
                        <rect x="24" y="45" width="32" height="24" rx="4" fill="#FDF8F1" />
                        {/* Turning Knob */}
                        <g
                          style={{
                            transformOrigin: '40px 54px',
                            transition: 'transform 1.1s cubic-bezier(0.35, 0.1, 0.25, 1)',
                            transform: spinning ? 'rotate(360deg)' : 'rotate(0deg)',
                          }}
                        >
                          <circle cx="40" cy="54" r="6.5" fill="#E88EA9" />
                          <rect x="34.5" y="52.5" width="11" height="3" rx="1.5" fill="#FFFFFF" />
                        </g>
                        {/* Chute */}
                        <rect x="32" y="63" width="16" height="5.5" rx="2" fill="#5C463D" />
                        {/* Clear Dome */}
                        <circle
                          cx="40"
                          cy="27"
                          r="17"
                          fill="#FFFFFF"
                          fillOpacity="0.92"
                          stroke="#F2A7BD"
                          strokeWidth="2.5"
                        />
                        {/* Capsules inside */}
                        <g className={spinning ? 'animate-bounce' : ''}>
                          <circle cx="33" cy="31" r="4.8" fill="#F7A8C0" />
                          <circle cx="45" cy="32" r="4.8" fill="#8AD6B8" />
                          <circle cx="40" cy="24" r="4.8" fill="#FFE382" />
                          <circle cx="31" cy="23" r="4.2" fill="#9FD0F5" />
                          <circle cx="48" cy="24" r="4.2" fill="#CBB4EE" />
                        </g>
                        {/* Top lid + star */}
                        <rect x="29" y="8" width="22" height="4.5" rx="2.2" fill="#F59BB6" />
                        <polygon
                          points="40,1.5 41.6,4.8 45.2,5.3 42.6,7.8 43.2,11.4 40,9.7 36.8,11.4 37.4,7.8 34.8,5.3 38.4,4.8"
                          fill="#F4C95D"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Result Banner or Tier Info */}
                  {wonStars !== null ? (
                    <div className="w-full rounded-2xl bg-[#FFF9E6] border-2 border-[#F3D27A] px-4 py-3.5 space-y-2">
                      <div className="flex items-center justify-center gap-1.5">
                        {Array.from({ length: wonStars }).map((_, i) => (
                          <StarIcon key={i} filled className="w-7 h-7" />
                        ))}
                      </div>
                      <div className="text-[16px] font-bold text-[#6e4c10]">
                        ยินดีด้วย! ได้รับ +{wonStars} ดาว
                      </div>
                      <div className="text-[12.5px] text-[#8a6a2a]">
                        ยอดดาวสะสมปัจจุบัน: {activeMember.stars} ดาว
                      </div>
                      {wonFurniture && (
                        <div className="rounded-xl bg-[#eefaf4] border border-[#8fd3b7] px-3 py-2 text-[12.5px] font-bold text-[#1f6b4e]">
                          🎁 โบนัสกาชาปอง! ได้เฟอร์นิเจอร์บ้าน &ldquo;{wonFurniture.name}&rdquo; ({wonFurniture.roomLabel})
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setTab('furniture')}
                          className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl bg-[#5FB894] text-white text-[12px] font-bold hover:brightness-95 transition cursor-pointer"
                        >
                          🛋️ สุ่ม/ดูของแต่งบ้าน
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('shop')}
                          className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-[#4a3a30] text-[12px] font-bold hover:bg-[#f7f0e8] transition cursor-pointer"
                        >
                          แลกของแต่งตัวละคร
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full space-y-2">
                      <div className="text-[13px] font-bold text-[#6c5548]">
                        รางวัลแต้มสะสม 3 ระดับ
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { count: 1, label: '1 ดาว' },
                          { count: 2, label: '2 ดาว' },
                          { count: 3, label: '3 ดาว' },
                        ].map((tier) => (
                          <div
                            key={tier.count}
                            className="rounded-2xl bg-[#FAF6F0] border border-[#eadbd0] py-2 px-2 flex flex-col items-center gap-1"
                          >
                            <div className="flex items-center gap-0.5">
                              {Array.from({ length: tier.count }).map((_, i) => (
                                <StarIcon key={i} filled className="w-3.5 h-3.5" />
                              ))}
                            </div>
                            <span className="text-[12px] font-bold text-[#5a4539]">
                              {tier.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Spin Action Button & Limit Rule (shown only when trying to play again) */}
                  <div className="w-full space-y-2.5">
                    <button
                      type="button"
                      onClick={handleSpin}
                      disabled={spinning}
                      className={`w-full py-3.5 rounded-2xl text-[15px] font-bold shadow-sm transition cursor-pointer disabled:opacity-60 ${
                        alreadySpunToday && showLimitRule
                          ? 'bg-[#e3d4ca] text-[#7a675c]'
                          : 'bg-[#E885A3] hover:brightness-95 active:scale-[0.99] text-white'
                      }`}
                    >
                      {spinning ? 'กำลังหมุน...' : 'หมุนกาชาปอง'}
                    </button>
                    {showLimitRule && alreadySpunToday && !spinning && (
                      <div className="rounded-2xl bg-[#FDF4F6] border border-[#f0ccd7] px-3.5 py-2.5 text-center space-y-0.5">
                        <div className="text-[12.5px] font-bold text-[#a94d6a]">
                          จำกัดสิทธิ์ 1 รหัสสมาชิก หมุนได้ 1 ครั้งต่อวัน
                        </div>
                        <p className="text-[11.5px] text-[#846960]">
                          วันนี้คุณใช้สิทธิ์ครบแล้ว กลับมาหมุนใหม่พรุ่งนี้นะคะ
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : tab === 'furniture' ? (
              /* House Furniture Gachapon Tab */
              <div className="space-y-3.5">
                <div className="rounded-3xl bg-white border-2 border-[#cbe9dc] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14.5px] font-bold text-[#245943]">
                        ตู้สุ่มเฟอร์นิเจอร์บ้าน 3D
                      </h3>
                      <p className="text-[11.5px] text-[#5c786a]">
                        สะสมแล้ว {activeMember.ownedFurniture.length} / {HOUSE_FURNITURE_CATALOG.length} ชิ้น · ของที่ได้จะปรากฏในบ้านอัตโนมัติ
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEnterHouse3D();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#D96B43] text-white text-[11.5px] font-bold hover:brightness-95 transition shrink-0 cursor-pointer"
                    >
                      🏠 ไปดูในบ้าน
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={
                        spinning ||
                        activeMember.stars < 2 ||
                        activeMember.ownedFurniture.length >= HOUSE_FURNITURE_CATALOG.length
                      }
                      onClick={() => void handleRollFurnitureCapsule()}
                      className="flex-1 py-2.5 px-4 rounded-2xl bg-[#5FB894] text-white text-[13px] font-bold hover:brightness-95 transition cursor-pointer disabled:bg-[#dfd5cc] disabled:text-[#8a796e] disabled:cursor-not-allowed"
                    >
                      {spinning
                        ? 'กำลังสุ่มกาชาปอง...'
                        : activeMember.ownedFurniture.length >= HOUSE_FURNITURE_CATALOG.length
                          ? '🎉 สะสมเฟอร์นิเจอร์ครบทุกชิ้นแล้ว'
                          : '🎁 สุ่มกาชาปองเฟอร์นิเจอร์ (ใช้ 2 ดาว · ไม่ซ้ำ)'}
                    </button>
                  </div>

                  {furnitureNotice && (
                    <p className="text-[12px] font-bold text-[#1f6b4e] bg-[#eefaf4] border border-[#9fdac0] px-3 py-2 rounded-xl">
                      {furnitureNotice}
                    </p>
                  )}
                </div>

                {/* Furniture Collection & Direct Star Redeem */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {HOUSE_FURNITURE_CATALOG.map((item) => {
                    const owned = activeMember.ownedFurniture.includes(item.id);
                    const hidden = activeMember.hiddenFurniture.includes(item.id);
                    const roomUnlocked = activeMember.unlockedRooms.includes(item.room);
                    const canAfford = activeMember.stars >= item.cost;
                    const isBusy = busyItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3 border-2 transition flex items-start gap-3 ${
                          owned
                            ? 'bg-[#F0FAF5] border-[#5FB894]'
                            : 'bg-white border-[#ece0d5]'
                        }`}
                      >
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[#e2d4c6] text-base font-bold"
                          style={{ backgroundColor: `${item.swatch}33`, color: '#4a3a30' }}
                        >
                          {item.id === 'sofa' && '🛋️'}
                          {item.id === 'tv' && '📺'}
                          {item.id === 'rug' && '🧶'}
                          {item.id === 'lamp' && '💡'}
                          {item.id === 'fridge' && '🧊'}
                          {item.id === 'bathtub' && '🛁'}
                          {item.id === 'sink' && '🪥'}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[13px] font-bold text-[#4a3a30] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#7a6355]">
                            วางใน: {item.roomLabel}
                            {!roomUnlocked && ' (ยังล็อกห้อง)'}
                          </div>
                          {item.actionHint && (
                            <div className="text-[10.5px] font-semibold text-[#2d7a5a]">
                              ✨ {item.actionHint}
                            </div>
                          )}

                          {owned ? (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-[11px] font-semibold text-[#3f8f6e]">
                                {hidden ? 'ซ่อนอยู่' : 'แสดงในบ้าน'}
                              </span>
                              <button
                                type="button"
                                onClick={() => onToggleFurnitureVisibility(activeMember.pin, item.id)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-[#8fd3b7] text-[#1f6b4e] text-[11px] font-bold hover:bg-[#e5f6ee] cursor-pointer"
                              >
                                {hidden ? 'แสดงในบ้าน' : 'ซ่อนไว้'}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#8a6518] tabular-nums">
                                <StarIcon filled className="w-3.5 h-3.5" />
                                {item.cost} ดาว
                              </span>
                              <button
                                type="button"
                                disabled={!canAfford || isBusy}
                                onClick={() => void handleUnlockFurnitureDirect(item)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#E885A3] text-white hover:brightness-95 transition cursor-pointer disabled:bg-[#e7dcd2] disabled:text-[#9c887b] disabled:cursor-not-allowed"
                              >
                                {canAfford ? `แลก ${item.cost} ดาว` : 'ดาวไม่พอ'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Avatar Dress-Up Shop Tab */
              <div className="space-y-3.5">
                {/* Live 3D Avatar Preview Strip */}
                <div className="rounded-3xl bg-white border border-[#e9dbd0] p-3.5 flex items-center gap-4">
                  <div className="w-24 h-24 rounded-2xl bg-[#FAF6F0] border border-[#ebd9cb] flex items-center justify-center shrink-0 overflow-hidden">
                    <ChibiPortrait
                      appearance={activeMember.card.avatar}
                      className="w-24 h-24"
                      interactiveRotate
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14.5px] font-bold text-[#4a3a30] truncate">
                        ตัวละครของ {activeMember.name}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7DF] border border-[#F0D38A] text-[12px] font-bold text-[#7a5612] tabular-nums shrink-0">
                        <StarIcon filled className="w-3.5 h-3.5" />
                        {activeMember.stars} ดาว
                      </span>
                    </div>
                    <p className="text-[12px] text-[#7c6559]">
                      ปลดล็อกถาวรแล้ว {activeMember.unlockedDressUp.length} / {DRESS_UP_CATALOG.length} ชิ้น
                    </p>
                    {shopNotice && (
                      <p className="text-[12px] font-bold text-[#3f8f6e]">{shopNotice}</p>
                    )}
                  </div>
                </div>

                {/* 4 Category Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {DRESS_UP_CATEGORIES.map((cat) => {
                    const active = shopSlot === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setShopSlot(cat.id);
                          setShopNotice(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[12px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#5FB894] border-[#5FB894] text-white'
                            : 'bg-white border-[#e5d6c9] text-[#6d574a] hover:bg-[#f6efe8]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Dress-up Item Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {categoryItems.map((item) => {
                    const unlocked = activeMember.unlockedDressUp.includes(item.id);
                    const equipped = activeMember.card.avatar.dressUp?.[item.slot] === item.id;
                    const canAfford = activeMember.stars >= item.cost;
                    const isBusy = busyItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3 border-2 transition flex items-center gap-3 ${
                          equipped
                            ? 'bg-[#F0FAF5] border-[#5FB894]'
                            : 'bg-white border-[#ece0d5]'
                        }`}
                      >
                        <SlotIcon slot={item.slot} swatch={item.swatch} />

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-[13px] font-bold text-[#4a3a30] truncate">
                            {item.name}
                          </div>

                          {unlocked ? (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#4a9375]">
                                {equipped ? 'กำลังสวมใส่' : 'ปลดล็อกแล้ว'}
                              </span>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleEquip(item)}
                                className={`px-3 py-1 rounded-xl text-[11.5px] font-bold transition cursor-pointer ${
                                  equipped
                                    ? 'bg-[#FAF6F0] border border-[#d6c5b7] text-[#6e5648] hover:bg-[#efe6dc]'
                                    : 'bg-[#5FB894] text-white hover:brightness-95'
                                }`}
                              >
                                {equipped ? 'ถอดออก' : 'สวมใส่'}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#8a6518] tabular-nums">
                                <StarIcon filled className="w-3.5 h-3.5" />
                                {item.cost} ดาว
                              </span>
                              <button
                                type="button"
                                disabled={!canAfford || isBusy}
                                onClick={() => void handleUnlock(item)}
                                className="px-3 py-1 rounded-xl text-[11.5px] font-bold bg-[#E885A3] text-white hover:brightness-95 transition cursor-pointer disabled:bg-[#e7dcd2] disabled:text-[#9c887b] disabled:cursor-not-allowed"
                              >
                                {canAfford ? `แลก ${item.cost} ดาว` : 'ดาวไม่พอ'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
