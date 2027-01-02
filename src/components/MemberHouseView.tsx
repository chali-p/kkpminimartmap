import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Gift,
  RotateCcw,
  Store,
} from 'lucide-react';
import type { Member } from '../member/memberStore';
import type { ChibiAppearance } from '../shop3d/chibiModel';
import {
  type MemberHouseEngineController,
  type MemberHouseStatus,
  createMemberHouseEngine,
} from '../shop3d/createMemberHouseEngine';
import { type VirtualMoveInput, VirtualJoystickPad } from './VirtualJoystickPad';
import { WardrobeModal } from './WardrobeModal';

interface MemberHouseViewProps {
  member: Member;
  externalModalOpen?: boolean;
  onOpenMyHouseModal: () => void;
  onOpenMemberCard: () => void;
  onWarpToShop: () => void;
  onUpdateAppearance: (nextAppearance: ChibiAppearance) => void;
}

export const MemberHouseView: React.FC<MemberHouseViewProps> = ({
  member,
  externalModalOpen = false,
  onOpenMyHouseModal,
  onOpenMemberCard,
  onWarpToShop,
  onUpdateAppearance,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MemberHouseEngineController | null>(null);
  const onWarpToShopRef = useRef(onWarpToShop);
  onWarpToShopRef.current = onWarpToShop;
  const handleManualMove = useCallback((input: VirtualMoveInput) => {
    engineRef.current?.setManualMoveInput(input);
  }, []);
  const latestAppearanceRef = useRef(member.card.avatar);
  latestAppearanceRef.current = member.card.avatar;
  const latestRoomsRef = useRef(member.unlockedRooms);
  latestRoomsRef.current = member.unlockedRooms;
  const latestOwnedRef = useRef(member.ownedFurniture);
  latestOwnedRef.current = member.ownedFurniture;
  const latestHiddenRef = useRef(member.hiddenFurniture);
  latestHiddenRef.current = member.hiddenFurniture;
  const lastSyncedAvatarKeyRef = useRef<string>('');

  const [webglError, setWebglError] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [status, setStatus] = useState<MemberHouseStatus>({
    floor: 1,
    pose: 'idle',
    lightOn: true,
    tvOn: false,
    hint: 'แตะพื้น เก้าอี้ เตียง ตู้เสื้อผ้า หรือประตูไปร้านค้าเพื่อโต้ตอบได้เลยค่ะ',
  });

  // Mount isolated 3D House engine (destroyed completely on unmount before shop loads)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialAppearance = latestAppearanceRef.current;
    lastSyncedAvatarKeyRef.current = JSON.stringify(initialAppearance);

    const controller = createMemberHouseEngine({
      container: mountEl,
      memberName: member.name,
      appearance: initialAppearance,
      unlockedRooms: latestRoomsRef.current,
      ownedFurniture: latestOwnedRef.current,
      hiddenFurniture: latestHiddenRef.current,
      onWarpToShop: () => onWarpToShopRef.current(),
      onOpenWardrobe: () => setWardrobeOpen(true),
      onStatusChange: (nextStatus) => setStatus(nextStatus),
    });

    engineRef.current = controller;
    if (!controller.isWebGLAvailable()) {
      setWebglError(true);
    }

    return () => {
      controller.destroy();
      engineRef.current = null;
    };
    // Recreate engine only if member identity changes; avatar, rooms & furniture update in-place
  }, [member.pin, member.name]);

  // Swap 3D character outfit/accessories live in-place without reloading the house scene
  useEffect(() => {
    const nextKey = JSON.stringify(member.card.avatar);
    if (!engineRef.current || nextKey === lastSyncedAvatarKeyRef.current) return;
    lastSyncedAvatarKeyRef.current = nextKey;
    engineRef.current.syncAvatar(member.card.avatar);
  }, [member.card.avatar]);

  // Toggle rooms & gachapon furniture visibility in-place (visible = true/false) without reloading scene
  useEffect(() => {
    engineRef.current?.syncHouseState(
      member.unlockedRooms,
      member.ownedFurniture,
      member.hiddenFurniture
    );
  }, [member.unlockedRooms, member.ownedFurniture, member.hiddenFurniture]);

  const hasFloor2 = member.unlockedRooms.includes('floor2');
  const hasBathtub =
    member.unlockedRooms.includes('bathroom') &&
    member.ownedFurniture.includes('bathtub') &&
    !member.hiddenFurniture.includes('bathtub');
  const hasLivingTvOrSofa =
    member.unlockedRooms.includes('living') &&
    ((member.ownedFurniture.includes('sofa') && !member.hiddenFurniture.includes('sofa')) ||
      (member.ownedFurniture.includes('tv') && !member.hiddenFurniture.includes('tv')));

  return (
    <div className="fixed inset-0 z-30 bg-[#1B2450] text-[#4a3a30] overflow-hidden">
      {/* Isolated WebGL canvas mount */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {webglError && (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-[#1B2450]">
          <div className="max-w-sm text-center space-y-3 p-6 rounded-3xl border-2 border-[#5FB894] bg-[#FAF6F0]">
            <h1 className="text-lg font-extrabold text-[#4a3a30]">
              บ้าน 3D ของคุณ {member.name}
            </h1>
            <p className="text-sm text-[#6b4f3f]">
              อุปกรณ์นี้ไม่รองรับการแสดงผล 3D WebGL แต่คุณยังจัดการห้อง ชวนเพื่อน และสุ่มเฟอร์นิเจอร์ได้ตามปกติค่ะ
            </p>
            <button
              type="button"
              onClick={onWarpToShop}
              className="px-4 py-2.5 rounded-xl bg-[#5FB894] text-white text-sm font-bold cursor-pointer"
            >
              กลับหน้าร้านมินิมาร์ท
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top HUD (Zero backdrop-blur over WebGL) */}
      <header className="fixed top-0 left-0 right-0 z-20 px-3 sm:px-5 pt-3 flex items-start justify-end gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMyHouseModal}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF6F0] border-2 border-[#5FB894] text-[#1f6b4e] text-xs sm:text-sm font-extrabold shadow-md hover:bg-[#eaf7f1] active:scale-95 transition whitespace-nowrap cursor-pointer"
          >
            <Gift className="w-4 h-4 shrink-0" />
            <span>ชวนเพื่อน</span>
          </button>

          <button
            type="button"
            onClick={onOpenMemberCard}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF6F0] border-2 border-[#D8B899] text-[#4a3a30] text-xs sm:text-sm font-extrabold shadow-md hover:bg-[#f3ecdd] active:scale-95 transition whitespace-nowrap cursor-pointer"
          >
            <CreditCard className="w-4 h-4 shrink-0 text-[#D96B43]" />
            <span>บัตรสมาชิก</span>
          </button>

          <button
            type="button"
            onClick={onWarpToShop}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D96B43] border-2 border-[#b9532f] text-white text-xs sm:text-sm font-extrabold shadow-md hover:brightness-95 active:scale-95 transition whitespace-nowrap cursor-pointer"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span>ไปร้านค้า</span>
          </button>
        </div>
      </header>

      {/* Bottom-Right Collapsible Vertical Actions Menu */}
      <div className="fixed bottom-4 right-3 sm:right-5 z-20 flex flex-col items-end gap-2">
        {actionsOpen && (
          <div className="rounded-2xl bg-[#FAF6F0] border-2 border-[#D8B899] shadow-xl p-2 flex flex-col items-stretch gap-1.5 max-h-[64vh] overflow-y-auto overscroll-contain min-w-[154px]">
            {/* Basic Actions (always available) */}
            <button
              type="button"
              onClick={() => engineRef.current?.sitOnChair()}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] text-left hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🪑 นั่งเก้าอี้
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.sleepOnBed()}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] text-left hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🛏️ นอนเตียง
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerWave()}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] text-left hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              👋 โบกมือ
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerJump()}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] text-left hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🎉 กระโดด
            </button>

            {/* Unlockable Room & Gachapon Furniture Actions */}
            {hasLivingTvOrSofa && (
              <button
                type="button"
                onClick={() => engineRef.current?.watchTv()}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#eef9f3] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] text-left hover:bg-[#def3e8] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                📺 นั่งโซฟา / ดูทีวี
              </button>
            )}
            {hasBathtub && (
              <button
                type="button"
                onClick={() => engineRef.current?.takeBath()}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#eaf7fb] border border-[#5ebbd6] text-xs font-bold text-[#1d647a] text-left hover:bg-[#d8eff7] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                🛁 แช่น้ำ
              </button>
            )}
            {hasFloor2 && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleStairsFloor()}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#eef9f3] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] text-left hover:bg-[#def3e8] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                🪜 {status.floor === 1 ? 'ขึ้นชั้น 2' : 'ลงชั้น 1'}
              </button>
            )}

            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#6b4f3f] hover:border-[#D96B43] active:scale-95 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              title="รีเซ็ตมุมกล้อง"
              aria-label="รีเซ็ตมุมกล้อง"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>รีเซ็ตมุมกล้อง</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setActionsOpen((v) => !v)}
          aria-expanded={actionsOpen}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FAF6F0] border-2 border-[#5FB894] text-[#1f6b4e] text-xs sm:text-sm font-extrabold shadow-lg hover:bg-[#eaf7f1] active:scale-95 transition whitespace-nowrap cursor-pointer"
        >
          <span>คำสั่งท่าทาง</span>
          {actionsOpen ? (
            <ChevronDown className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronUp className="w-4 h-4 shrink-0" />
          )}
        </button>
      </div>

      {/* Bottom-Left Circular Translucent 4-Direction Virtual Joystick */}
      <VirtualJoystickPad
        hidden={webglError || wardrobeOpen || externalModalOpen}
        ariaLabel="ปุ่มจอยสติ๊กบังคับเดินในบ้าน 3 มิติ"
        onChange={handleManualMove}
      />

      {/* Interactive Wardrobe Modal opened by clicking the 3D wardrobe */}
      <WardrobeModal
        open={wardrobeOpen}
        member={member}
        onUpdateAppearance={onUpdateAppearance}
        onClose={() => setWardrobeOpen(false)}
      />
    </div>
  );
};
