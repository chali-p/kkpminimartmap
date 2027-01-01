import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Home,
  Lock,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { Member } from '../member/memberStore';
import {
  HOUSE_FURNITURE_CATALOG,
  HOUSE_ROOMS,
  type HouseFurnitureId,
  type HouseRoomId,
  buildReferralShareUrl,
  getReferralProgressInfo,
} from '../member/houseStore';

interface MyHouseModalProps {
  open: boolean;
  member: Member | null;
  inHouseScene: boolean;
  showShopName?: boolean;
  onUnlockRoomWithStars: (roomId: HouseRoomId) => Promise<{ ok: boolean; error?: string }>;
  onToggleFurnitureVisibility: (furnitureId: HouseFurnitureId) => void;
  onEnterHouse3D: () => void;
  onOpenGachaponFromHouse?: () => void;
  onRefreshFromSupabase?: () => Promise<void>;
  onClose: () => void;
}

export const MyHouseModal: React.FC<MyHouseModalProps> = ({
  open,
  member,
  inHouseScene,
  showShopName = false,
  onUnlockRoomWithStars,
  onToggleFurnitureVisibility,
  onEnterHouse3D,
  onOpenGachaponFromHouse,
  onRefreshFromSupabase,
  onClose,
}) => {
  const [copiedState, setCopiedState] = useState<'idle' | 'link' | 'code' | 'shared'>('idle');
  const [refreshing, setRefreshing] = useState(false);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);
  const [busyRoom, setBusyRoom] = useState<HouseRoomId | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopiedState('idle');
    setUnlockNotice(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !member) return null;

  const shareUrl = buildReferralShareUrl(member.referralCode);
  const progress = getReferralProgressInfo(member.invitedCount, member.unlockedRooms);
  const shopTitle = showShopName ? 'kookkikminimart' : 'มินิมาร์ท 3D';

  const copyText = async (text: string, kind: 'link' | 'code' | 'shared') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedState(kind);
      window.setTimeout(() => setCopiedState('idle'), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareNative = async () => {
    const shareData = {
      title: `มาสมัครสมาชิก ${shopTitle} รับบ้าน 3D ฟรี!`,
      text: `ชวนมาเล่น ${shopTitle} ด้วยกัน! สมัครสมาชิกวันนี้รับห้องนอน 3D ฟรีทันที (รหัสชวนเพื่อน: ${member.referralCode})`,
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        setCopiedState('shared');
        window.setTimeout(() => setCopiedState('idle'), 2200);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await copyText(shareUrl, 'link');
  };

  const handleRefresh = async () => {
    if (!onRefreshFromSupabase || refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshFromSupabase();
    } finally {
      setRefreshing(false);
    }
  };

  const handleStarUnlock = async (roomId: HouseRoomId) => {
    if (busyRoom) return;
    setBusyRoom(roomId);
    setUnlockNotice(null);
    const res = await onUnlockRoomWithStars(roomId);
    setBusyRoom(null);
    if (!res.ok) {
      setUnlockNotice(res.error || 'ดาวสะสมไม่เพียงพอค่ะ');
    } else {
      const room = HOUSE_ROOMS.find((r) => r.id === roomId);
      setUnlockNotice(`ปลดล็อก "${room?.title || roomId}" เรียบร้อยแล้ว! เปิดแสดงในบ้าน 3D ทันทีค่ะ`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#2d221b]/55"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="บ้านของฉัน ปลดล็อกห้อง และชวนเพื่อน"
    >
      <div
        className="w-full max-w-[520px] max-h-[88vh] overflow-y-auto overscroll-contain rounded-2xl border-2 border-[#D8B899] bg-[#FAF6F0] text-[#4a3a30] shadow-[0_20px_48px_rgba(45,34,27,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 py-3.5 bg-[#FAF6F0] border-b border-[#e5d8c8]">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold leading-snug text-[#4a3a30] truncate">
              บ้านของฉัน · {member.name}
            </h2>
            <p className="text-xs text-[#7a6252] tabular-nums">
              ห้อง {member.unlockedRooms.length}/4 · เฟอร์นิเจอร์ {member.ownedFurniture.length}/
              {HOUSE_FURNITURE_CATALOG.length} · ⭐ {member.stars} ดาว
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRefreshFromSupabase && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white border border-[#D8B899] text-[#5c4639] hover:bg-[#f3ecdd] cursor-pointer disabled:opacity-50"
                aria-label="อัปเดตสถานะการชวนเพื่อนล่าสุด"
                title="เช็กยอดชวนเพื่อนล่าสุด"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center bg-white border border-[#D8B899] text-[#4a3a30] hover:bg-[#f3ecdd] cursor-pointer"
              aria-label="ปิดหน้าต่างบ้านของฉัน"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {/* 1. Referral Progress & Share Link */}
          <section className="rounded-2xl bg-white border border-[#e5d8c8] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#4a3a30]">
                <Users className="w-4 h-4 text-[#5FB894] shrink-0" />
                <span>ชวนเพื่อนปลดล็อกห้องใหม่</span>
              </div>
              <button
                type="button"
                onClick={() => copyText(member.referralCode, 'code')}
                className="text-xs font-mono font-bold text-[#1f6b4e] hover:underline cursor-pointer tabular-nums"
                title="คลิกเพื่อคัดลอกรหัสชวนเพื่อน"
              >
                รหัส: {member.referralCode}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[#4a3a30]">{progress.label}</span>
                <span className="text-[#5FB894] tabular-nums shrink-0">{progress.percent}%</span>
              </div>
              <div className="w-full h-3 rounded-full bg-[#EFE7DB] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#5FB894] transition-[width] duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="ลิงก์ชวนเพื่อนของคุณ"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#e2d2be] text-xs font-mono text-[#5c4639] focus:outline-none focus:border-[#5FB894]"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => copyText(shareUrl, 'link')}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#D8B899] text-[#4a3a30] text-xs sm:text-sm font-bold hover:bg-[#f2e9dc] active:scale-[0.98] transition whitespace-nowrap cursor-pointer"
                >
                  {copiedState === 'link' ? (
                    <>
                      <Check className="w-4 h-4 text-[#2e8562] shrink-0" />
                      <span className="text-[#2e8562]">คัดลอกลิงก์แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#6b4f3f] shrink-0" />
                      <span>คัดลอกลิงก์ชวนเพื่อน</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleShareNative}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#5FB894] text-white text-xs sm:text-sm font-bold hover:brightness-95 active:scale-[0.98] transition whitespace-nowrap cursor-pointer"
                >
                  {copiedState === 'shared' ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>แชร์เรียบร้อย</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>แชร์เลย</span>
                    </>
                  )}
                </button>
              </div>
              {copiedState === 'code' && (
                <p className="text-xs font-bold text-[#2e8562] text-center">
                  คัดลอกรหัสชวนเพื่อน {member.referralCode} แล้วค่ะ
                </p>
              )}
            </div>
          </section>

          {/* 2. Expandable Single House — 4 Room Skills */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#4a3a30] flex items-center gap-1.5">
                <Home className="w-4 h-4 text-[#D96B43]" />
                <span>ปลดล็อกสกิลห้องในบ้าน 3D (1 หลังขยายได้)</span>
              </h3>
            </div>

            {unlockNotice && (
              <div className="rounded-xl bg-[#eefaf4] border border-[#8fd3b7] px-3 py-2 text-xs font-bold text-[#1f6b4e]">
                {unlockNotice}
              </div>
            )}

            <div className="space-y-2">
              {HOUSE_ROOMS.map((room) => {
                const unlocked = member.unlockedRooms.includes(room.id);
                const remainingInvites = Math.max(0, room.requiredInvites - member.invitedCount);
                const canBuyWithStars = room.starCost > 0 && member.stars >= room.starCost;

                return (
                  <div
                    key={room.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      unlocked
                        ? 'bg-[#eef9f3] border-[#5FB894]'
                        : 'bg-white border-[#e5d8c8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#4a3a30]">
                          <span>{room.title}</span>
                          {unlocked && (
                            <span className="text-[11px] font-bold text-[#1f6b4e]">· เปิดใช้งานแล้ว</span>
                          )}
                        </div>
                        <p className="text-xs text-[#5c4639] leading-relaxed">{room.description}</p>
                        {!unlocked && (
                          <p className="text-[11px] text-[#7a6252]">
                            ชวนเพื่อนอีก {remainingInvites} คน หรือใช้ {room.starCost} ดาวสะสม
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {unlocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold whitespace-nowrap">
                            <Check className="w-3.5 h-3.5" />
                            <span>ปลดล็อกแล้ว</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canBuyWithStars || busyRoom === room.id}
                            onClick={() => void handleStarUnlock(room.id)}
                            className={`min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                              canBuyWithStars
                                ? 'bg-[#D96B43] text-white hover:brightness-95 cursor-pointer'
                                : 'bg-[#f4ece2] border border-[#e0d2c0] text-[#8a7160] cursor-not-allowed'
                            }`}
                          >
                            {canBuyWithStars ? (
                              <>
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>ปลดล็อก {room.starCost} ดาว</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>{room.starCost} ดาว / {room.requiredInvites} เพื่อน</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Gachapon Furniture Inventory (Auto-placed & Show/Hide) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#4a3a30] flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-[#E885A3]" />
                <span>เฟอร์นิเจอร์จากตู้กาชาปอง</span>
              </h3>
              {onOpenGachaponFromHouse && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGachaponFromHouse();
                  }}
                  className="text-xs font-bold text-[#c9567a] hover:underline cursor-pointer"
                >
                  ไปสุ่มที่ตู้กาชาปอง →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {HOUSE_FURNITURE_CATALOG.map((item) => {
                const owned = member.ownedFurniture.includes(item.id);
                const hidden = member.hiddenFurniture.includes(item.id);
                const roomOpen = member.unlockedRooms.includes(item.room);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                      owned ? 'bg-white border-[#8fd3b7]' : 'bg-[#f5efe6] border-[#e5d8c8] opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#4a3a30] truncate">{item.name}</div>
                      <div className="text-[11px] text-[#7a6252] truncate">
                        {item.roomLabel}
                        {!roomOpen ? ' (ล็อกห้อง)' : owned ? (hidden ? ' · ซ่อนอยู่' : ' · แสดงอยู่') : ' · สุ่มจากกาชาปอง'}
                      </div>
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        onClick={() => onToggleFurnitureVisibility(item.id)}
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          hidden
                            ? 'bg-[#FAF6F0] border-[#D8B899] text-[#6b4f3f] hover:bg-white'
                            : 'bg-[#eefaf4] border-[#5FB894] text-[#1f6b4e] hover:bg-[#dff4ea]'
                        }`}
                        title={hidden ? 'กดเพื่อแสดงเฟอร์นิเจอร์ในบ้าน' : 'กดเพื่อซ่อนเฟอร์นิเจอร์'}
                      >
                        {hidden ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>ซ่อน</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>แสดง</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="shrink-0 text-[10.5px] font-bold text-[#9a8272] px-2 py-1 rounded-lg bg-white border border-[#e5d8c8]">
                        กาชาปอง
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Primary Warp CTA */}
          <button
            type="button"
            onClick={() => onEnterHouse3D()}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#D96B43] text-white text-sm sm:text-base font-extrabold hover:brightness-95 active:scale-[0.98] transition shadow-md cursor-pointer"
          >
            {inHouseScene ? (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>กลับไปเล่นในบ้าน 3D</span>
              </>
            ) : (
              <>
                <Home className="w-4 h-4 shrink-0" />
                <span>วาร์ปไปที่บ้าน 3D ของฉัน</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
