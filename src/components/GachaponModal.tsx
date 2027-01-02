import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DRESS_UP_CATALOG,
  DressUpItemMeta,
  DressUpSlot,
  getTodayBangkokYmd,
  rollGachaponStars,
} from '../member/gachaponStore';
import {
  HOUSE_FURNITURE_CATALOG,
  HouseFurnitureId,
  HouseFurnitureMeta,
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
    bonusFurnitureId?: HouseFurnitureId,
    bonusDressUpItem?: DressUpItemMeta
  ) => Promise<void>;
  onUnlockDressUpItem: (
    pin: string,
    item: DressUpItemMeta,
    customCost?: number
  ) => Promise<{ ok: boolean; error?: string }>;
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

type ModalTab = 'spin' | 'collection';

type MysteryPrize =
  | { kind: 'dressup'; item: DressUpItemMeta }
  | { kind: 'furniture'; item: HouseFurnitureMeta };

interface SpinResultState {
  starsWon: number | null;
  prize: MysteryPrize | null;
}

const SPIN_DURATION_MS = 2000;
const EXTRA_SPIN_STAR_COST = 2;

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

function getFurnitureEmoji(id: HouseFurnitureId): string {
  switch (id) {
    case 'sofa':
      return '🛋️';
    case 'tv':
      return '📺';
    case 'rug':
      return '🧶';
    case 'lamp':
      return '💡';
    case 'fridge':
      return '🧊';
    case 'bathtub':
      return '🛁';
    case 'sink':
      return '🪥';
  }
}

function rollUnifiedMysteryPrize(member: Member): MysteryPrize | null {
  const unownedDressUp: MysteryPrize[] = DRESS_UP_CATALOG.filter(
    (item) => !member.unlockedDressUp.includes(item.id)
  ).map((item) => ({ kind: 'dressup', item }));

  const unownedFurniture: MysteryPrize[] = HOUSE_FURNITURE_CATALOG.filter(
    (item) => !member.ownedFurniture.includes(item.id)
  ).map((item) => ({ kind: 'furniture', item }));

  const combinedPool = [...unownedDressUp, ...unownedFurniture];
  if (combinedPool.length === 0) return null;
  const idx = Math.floor(Math.random() * combinedPool.length);
  return combinedPool[idx];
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
  const [verifiedPin, setVerifiedPin] = useState<string | null>(() => currentMember?.pin ?? null);

  const [tab, setTab] = useState<ModalTab>('spin');
  const [spinning, setSpinning] = useState(false);
  const [spinResult, setSpinResult] = useState<SpinResultState | null>(null);
  const [alreadyDoneTodayNotice, setAlreadyDoneTodayNotice] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const spinTimerRef = useRef<number | null>(null);
  const autoSpinTriggeredRef = useRef(false);

  const activeMember = useMemo(() => {
    const pin = verifiedPin || currentMember?.pin || null;
    if (!pin) return null;
    return members.find((m) => m.pin === pin) || currentMember;
  }, [verifiedPin, members, currentMember]);

  const startDailySpin = useCallback(
    (member: Member) => {
      const todayYmd = getTodayBangkokYmd();
      if (member.lastGachaDate === todayYmd) {
        setAlreadyDoneTodayNotice(true);
        return;
      }

      setAlreadyDoneTodayNotice(false);
      setSpinning(true);
      setSpinResult(null);
      onTrigger3DSpinAnim();

      const rewardStars = rollGachaponStars();
      const mysteryPrize = rollUnifiedMysteryPrize(member);
      const pin = member.pin;

      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
      spinTimerRef.current = window.setTimeout(() => {
        spinTimerRef.current = null;
        void onRecordSpinReward(
          pin,
          rewardStars,
          todayYmd,
          mysteryPrize?.kind === 'furniture' ? mysteryPrize.item.id : undefined,
          mysteryPrize?.kind === 'dressup' ? mysteryPrize.item : undefined
        );
        setSpinResult({
          starsWon: rewardStars,
          prize: mysteryPrize,
        });
        setSpinning(false);
      }, SPIN_DURATION_MS);
    },
    [onRecordSpinReward, onTrigger3DSpinAnim]
  );

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, []);

  // Reset modal state on close, or immediately authenticate logged-in member on open
  useEffect(() => {
    if (!open) {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      autoSpinTriggeredRef.current = false;
      setSpinning(false);
      setSpinResult(null);
      setAlreadyDoneTodayNotice(false);
      setPinError(null);
      setVerifiedPin(null);
      setPinInput('');
      setTab('spin');
      return;
    }

    if (currentMember?.pin && !verifiedPin) {
      setVerifiedPin(currentMember.pin);
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !spinning) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, currentMember?.pin, verifiedPin, onClose, spinning]);

  // Auto-spin immediately once authenticated (either already logged in or PIN verified)
  useEffect(() => {
    if (!open || !activeMember) return;
    if (autoSpinTriggeredRef.current) return;
    autoSpinTriggeredRef.current = true;
    startDailySpin(activeMember);
  }, [open, activeMember, startDailySpin]);

  const ownedDressUpItems = useMemo(
    () =>
      activeMember
        ? DRESS_UP_CATALOG.filter((item) => activeMember.unlockedDressUp.includes(item.id))
        : [],
    [activeMember]
  );

  const ownedFurnitureItems = useMemo(
    () =>
      activeMember
        ? HOUSE_FURNITURE_CATALOG.filter((item) => activeMember.ownedFurniture.includes(item.id))
        : [],
    [activeMember]
  );

  const totalPrizeCount = DRESS_UP_CATALOG.length + HOUSE_FURNITURE_CATALOG.length;
  const totalOwnedCount = ownedDressUpItems.length + ownedFurnitureItems.length;
  const allPrizesCollected = totalOwnedCount >= totalPrizeCount;

  if (!open) return null;

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(clean)) {
      setPinError('กรุณากรอกรหัสสมาชิก 4 หลัก');
      return;
    }
    setVerifying(true);
    setPinError(null);
    const res = await onVerifyMemberPin(clean);
    setVerifying(false);
    if (!res.ok) {
      setPinError(res.error || 'ไม่พบรหัสสมาชิกนี้');
      return;
    }
    autoSpinTriggeredRef.current = false;
    setVerifiedPin(clean);
    setPinInput('');
    setSpinResult(null);
    setAlreadyDoneTodayNotice(false);
  };

  // Extra mystery spin using 2 stars (strictly 2 seconds; random unowned prize)
  const handleExtraMysterySpin = () => {
    if (!activeMember || spinning) return;
    const mysteryPrize = rollUnifiedMysteryPrize(activeMember);
    if (!mysteryPrize || activeMember.stars < EXTRA_SPIN_STAR_COST) return;

    setAlreadyDoneTodayNotice(false);
    setSpinning(true);
    setSpinResult(null);
    onTrigger3DSpinAnim();
    const pin = activeMember.pin;

    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      spinTimerRef.current = null;
      if (mysteryPrize.kind === 'furniture') {
        void onUnlockHouseFurniture(pin, mysteryPrize.item, EXTRA_SPIN_STAR_COST);
      } else {
        void onUnlockDressUpItem(pin, mysteryPrize.item, EXTRA_SPIN_STAR_COST);
      }
      setSpinResult({
        starsWon: null,
        prize: mysteryPrize,
      });
      setSpinning(false);
    }, SPIN_DURATION_MS);
  };

  const handleToggleEquip = async (item: DressUpItemMeta) => {
    if (!activeMember || busyItemId) return;
    setBusyItemId(item.id);
    await onToggleEquipDressUp(activeMember.pin, item);
    setBusyItemId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#3b2d24]/55"
      onClick={(e) => {
        if (e.target === e.currentTarget && !spinning) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ตู้หมุนกาชาปอง"
    >
      <div
        className="w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-[28px] bg-[#FAF6F0] border-4 border-[#F2A7BD] shadow-[0_24px_60px_rgba(62,46,38,0.34)] text-[#4a3a30]"
        style={{ fontFamily: "'Mali', sans-serif" }}
      >
        {/* Compact Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 bg-[#FDF5F7] border-b border-[#f0d8e0] rounded-t-[24px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#F5A8BF] text-white shrink-0">
              <StarIcon filled className="w-4 h-4" />
            </span>
            <h2 className="text-[15.5px] font-bold text-[#4a3a30] truncate">
              {activeMember ? `ตู้กาชาปอง · ${activeMember.name}` : 'ตู้กาชาปอง'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeMember && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF7DF] border border-[#F0D38A] text-[12.5px] font-bold text-[#7a5612] tabular-nums">
                <StarIcon filled className="w-3.5 h-3.5" />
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
          /* Step 1: Enter 4-digit Member PIN -> auto spins immediately */
          <div className="p-6 space-y-4">
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="w-20 h-20 rounded-3xl bg-[#FDF2F5] border-2 border-[#f3ccd7] flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
                  <rect x="16" y="34" width="32" height="24" rx="5" fill="#F7B2C6" />
                  <rect x="20" y="37" width="24" height="18" rx="3" fill="#FDF8F1" />
                  <circle cx="32" cy="44" r="5" fill="#F7B2C6" />
                  <rect x="28" y="43" width="8" height="2" rx="1" fill="#FFFFFF" />
                  <rect x="26" y="51" width="12" height="5" rx="2" fill="#5C463D" />
                  <circle
                    cx="32"
                    cy="22"
                    r="14"
                    fill="#FFFFFF"
                    fillOpacity="0.88"
                    stroke="#F2A7BD"
                    strokeWidth="2.5"
                  />
                  <circle cx="27" cy="25" r="4" fill="#F7A8C0" />
                  <circle cx="36" cy="26" r="4" fill="#8AD6B8" />
                  <circle cx="32" cy="19" r="4" fill="#FFE382" />
                  <circle cx="25" cy="18" r="3.2" fill="#9FD0F5" />
                  <rect x="23" y="7" width="18" height="4" rx="2" fill="#F59BB6" />
                </svg>
              </div>
              <h3 className="text-[15px] font-bold text-[#4a3a30]">กรอกรหัสสมาชิก</h3>
            </div>

            <form onSubmit={handlePinSubmit} className="space-y-3 max-w-[240px] mx-auto">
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
                className="w-full py-2.5 rounded-2xl bg-[#E885A3] hover:brightness-95 active:scale-[0.99] text-white text-[14.5px] font-bold transition cursor-pointer disabled:opacity-50"
              >
                {verifying ? 'กำลังตรวจสอบ...' : 'หมุนเลย'}
              </button>
            </form>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMemberSignup();
                }}
                className="text-[12.5px] font-bold text-[#4a9c7a] hover:underline cursor-pointer"
              >
                สมัครบัตรสมาชิกฟรี
              </button>
            </div>
          </div>
        ) : (
          /* Step 2: Auto-Spin (2s) & Instant Prize Reveal */
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EFE6DC]">
              <button
                type="button"
                onClick={() => setTab('spin')}
                disabled={spinning}
                className={`py-2 px-3 rounded-xl text-[13px] font-bold transition cursor-pointer ${
                  tab === 'spin'
                    ? 'bg-white text-[#4a3a30] shadow-sm'
                    : 'text-[#7c6658] hover:text-[#4a3a30]'
                }`}
              >
                ตู้กาชาปอง
              </button>
              <button
                type="button"
                onClick={() => setTab('collection')}
                disabled={spinning}
                className={`py-2 px-3 rounded-xl text-[13px] font-bold transition cursor-pointer ${
                  tab === 'collection'
                    ? 'bg-white text-[#1f6b4e] shadow-sm'
                    : 'text-[#7c6658] hover:text-[#4a3a30]'
                }`}
              >
                ของรางวัลของฉัน ({totalOwnedCount})
              </button>
            </div>

            {tab === 'spin' ? (
              <div className="rounded-3xl bg-white border-2 border-[#f1dbe2] p-5 flex flex-col items-center text-center space-y-4">
                {/* Animated Pastel Gachapon (Exact 2s spin) */}
                <div
                  className={`w-32 h-32 rounded-full bg-[#FDF3F6] border-2 border-[#f4cbd8] flex items-center justify-center transition-transform duration-300 ${
                    spinning ? 'scale-105' : ''
                  }`}
                >
                  <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
                    <rect x="20" y="42" width="40" height="30" rx="6" fill="#F7B2C6" />
                    <rect x="24" y="45" width="32" height="24" rx="4" fill="#FDF8F1" />
                    <g
                      style={{
                        transformOrigin: '40px 54px',
                        transition: spinning
                          ? 'transform 2s cubic-bezier(0.25, 0.1, 0.25, 1)'
                          : 'none',
                        transform: spinning ? 'rotate(720deg)' : 'rotate(0deg)',
                      }}
                    >
                      <circle cx="40" cy="54" r="6.5" fill="#E88EA9" />
                      <rect x="34.5" y="52.5" width="11" height="3" rx="1.5" fill="#FFFFFF" />
                    </g>
                    <rect x="32" y="63" width="16" height="5.5" rx="2" fill="#5C463D" />
                    <circle
                      cx="40"
                      cy="27"
                      r="17"
                      fill="#FFFFFF"
                      fillOpacity="0.92"
                      stroke="#F2A7BD"
                      strokeWidth="2.5"
                    />
                    <g className={spinning ? 'animate-bounce' : ''}>
                      <circle cx="33" cy="31" r="4.8" fill="#F7A8C0" />
                      <circle cx="45" cy="32" r="4.8" fill="#8AD6B8" />
                      <circle cx="40" cy="24" r="4.8" fill="#FFE382" />
                      <circle cx="31" cy="23" r="4.2" fill="#9FD0F5" />
                      <circle cx="48" cy="24" r="4.2" fill="#CBB4EE" />
                    </g>
                    <rect x="29" y="8" width="22" height="4.5" rx="2.2" fill="#F59BB6" />
                    <polygon
                      points="40,1.5 41.6,4.8 45.2,5.3 42.6,7.8 43.2,11.4 40,9.7 36.8,11.4 37.4,7.8 34.8,5.3 38.4,4.8"
                      fill="#F4C95D"
                    />
                  </svg>
                </div>

                {spinning ? (
                  <div className="text-[16px] font-bold text-[#c45b7c]">กำลังหมุน...</div>
                ) : spinResult ? (
                  <div className="w-full rounded-2xl bg-[#FFF9E6] border-2 border-[#F3D27A] px-4 py-3.5 space-y-2.5">
                    {spinResult.prize && (
                      <div className="rounded-xl bg-[#eefaf4] border border-[#8fd3b7] px-3 py-2.5 space-y-0.5">
                        <div className="text-[16.5px] font-extrabold text-[#1f6b4e]">
                          🎁{' '}
                          {spinResult.prize.kind === 'furniture'
                            ? `${getFurnitureEmoji(spinResult.prize.item.id)} ${spinResult.prize.item.name}`
                            : spinResult.prize.item.name}
                        </div>
                      </div>
                    )}

                    {spinResult.starsWon !== null && (
                      <div className="flex items-center justify-center gap-1.5 text-[15px] font-bold text-[#6e4c10]">
                        {Array.from({ length: spinResult.starsWon }).map((_, i) => (
                          <StarIcon key={i} filled className="w-5 h-5" />
                        ))}
                        <span>+{spinResult.starsWon} ดาว</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setTab('collection')}
                        className="px-3.5 py-2 rounded-xl bg-[#5FB894] text-white text-[12.5px] font-bold hover:brightness-95 transition cursor-pointer"
                      >
                        ของรางวัลของฉัน
                      </button>
                      {spinResult.prize?.kind === 'furniture' && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEnterHouse3D();
                          }}
                          className="px-3.5 py-2 rounded-xl bg-[#D96B43] text-white text-[12.5px] font-bold hover:brightness-95 transition cursor-pointer"
                        >
                          🏠 ไปดูในบ้าน
                        </button>
                      )}
                    </div>
                  </div>
                ) : alreadyDoneTodayNotice ? (
                  <div className="text-[13.5px] font-bold text-[#a94d6a]">
                    วันนี้หมุนฟรีแล้ว (1 ครั้ง/วัน)
                  </div>
                ) : null}

                {/* Extra Random Spin with 2 Stars */}
                {!spinning && !allPrizesCollected && activeMember.stars >= EXTRA_SPIN_STAR_COST && (
                  <button
                    type="button"
                    onClick={handleExtraMysterySpin}
                    className="w-full py-3 rounded-2xl bg-[#E885A3] hover:brightness-95 active:scale-[0.99] text-white text-[14px] font-bold shadow-sm transition cursor-pointer"
                  >
                    หมุนสุ่มอีก ({EXTRA_SPIN_STAR_COST} ดาว)
                  </button>
                )}
              </div>
            ) : (
              /* Owned Prizes Collection */
              <div className="space-y-3.5">
                <div className="rounded-2xl bg-white border border-[#e9dbd0] p-3 flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-xl bg-[#FAF6F0] border border-[#ebd9cb] flex items-center justify-center shrink-0 overflow-hidden">
                    <ChibiPortrait
                      appearance={activeMember.card.avatar}
                      className="w-16 h-16"
                      interactiveRotate
                      expandable
                    />
                  </div>
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <div className="text-[13px] font-bold text-[#4a3a30]">
                      สะสม {totalOwnedCount}/{totalPrizeCount} ชิ้น
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEnterHouse3D();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#D96B43] text-white text-[12px] font-bold hover:brightness-95 transition cursor-pointer shrink-0"
                    >
                      🏠 ไปดูในบ้าน
                    </button>
                  </div>
                </div>

                {totalOwnedCount === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#e9dbd0] p-5 text-center text-[13px] font-bold text-[#7c6559]">
                    ยังไม่มีของรางวัล
                  </div>
                ) : (
                  <div className="space-y-3">
                    {ownedDressUpItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ownedDressUpItems.map((item) => {
                          const equipped = activeMember.card.avatar.dressUp?.[item.slot] === item.id;
                          const isBusy = busyItemId === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`rounded-2xl p-2.5 border-2 flex items-center gap-2.5 ${
                                equipped
                                  ? 'bg-[#F0FAF5] border-[#5FB894]'
                                  : 'bg-white border-[#ece0d5]'
                              }`}
                            >
                              <SlotIcon slot={item.slot} swatch={item.swatch} />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-[12.5px] font-bold text-[#4a3a30] truncate">
                                  {item.name}
                                </div>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleEquip(item)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                    equipped
                                      ? 'bg-[#FAF6F0] border border-[#d6c5b7] text-[#6e5648]'
                                      : 'bg-[#5FB894] text-white'
                                  }`}
                                >
                                  {equipped ? 'ถอดออก' : 'สวมใส่'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {ownedFurnitureItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ownedFurnitureItems.map((item) => {
                          const hidden = activeMember.hiddenFurniture.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl p-2.5 border-2 bg-[#F0FAF5] border-[#5FB894] flex items-center gap-2.5"
                            >
                              <div
                                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[#e2d4c6] text-base"
                                style={{ backgroundColor: `${item.swatch}33` }}
                              >
                                {getFurnitureEmoji(item.id)}
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-[12.5px] font-bold text-[#4a3a30] truncate">
                                  {item.name}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onToggleFurnitureVisibility(activeMember.pin, item.id)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#8fd3b7] text-[#1f6b4e] text-[11px] font-bold hover:bg-[#e5f6ee] cursor-pointer"
                                >
                                  {hidden ? 'แสดงในบ้าน' : 'ซ่อนไว้'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
