import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gift,
  RotateCcw,
  Store,
} from 'lucide-react';
import type { Member } from '../member/memberStore';
import {
  type MemberHouseEngineController,
  type MemberHouseStatus,
  createMemberHouseEngine,
} from '../shop3d/createMemberHouseEngine';

interface MemberHouseViewProps {
  member: Member;
  onOpenMyHouseModal: () => void;
  onWarpToShop: () => void;
}

export const MemberHouseView: React.FC<MemberHouseViewProps> = ({
  member,
  onOpenMyHouseModal,
  onWarpToShop,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MemberHouseEngineController | null>(null);
  const onWarpToShopRef = useRef(onWarpToShop);
  onWarpToShopRef.current = onWarpToShop;

  const [webglError, setWebglError] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [status, setStatus] = useState<MemberHouseStatus>({
    floor: 1,
    pose: 'idle',
    lightOn: true,
    tvOn: false,
    hint: 'แตะพื้น เก้าอี้ เตียง หรือประตูไปร้านค้าเพื่อโต้ตอบได้เลยค่ะ',
  });

  // Mount isolated 3D House engine (destroyed completely on unmount before shop loads)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const controller = createMemberHouseEngine({
      container: mountEl,
      memberName: member.name,
      appearance: member.card.avatar,
      unlockedRooms: member.unlockedRooms,
      ownedFurniture: member.ownedFurniture,
      hiddenFurniture: member.hiddenFurniture,
      onWarpToShop: () => onWarpToShopRef.current(),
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
    // Recreate engine only if member identity/avatar changes; rooms & furniture toggle in-place
  }, [member.pin, member.name, member.card.avatar]);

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
      <header className="fixed top-0 left-0 right-0 z-20 px-3 sm:px-5 pt-3 flex items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto rounded-2xl bg-[#FAF6F0] border-2 border-[#D8B899] px-3.5 py-2 shadow-md max-w-[56vw] sm:max-w-sm">
          <div className="text-xs sm:text-sm font-extrabold text-[#4a3a30] truncate">
            บ้านของ {member.name} · ปลดล็อก {member.unlockedRooms.length}/4 ห้อง
          </div>
          <div className="text-[11px] text-[#7a6252] truncate">
            {hasFloor2 ? `ชั้น ${status.floor} · ` : ''}
            {status.hint}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMyHouseModal}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF6F0] border-2 border-[#5FB894] text-[#1f6b4e] text-xs sm:text-sm font-extrabold shadow-md hover:bg-[#eaf7f1] active:scale-95 transition whitespace-nowrap cursor-pointer"
          >
            <Gift className="w-4 h-4 shrink-0" />
            <span>ห้อง &amp; ชวนเพื่อน</span>
          </button>

          <button
            type="button"
            onClick={onWarpToShop}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D96B43] border-2 border-[#b9532f] text-white text-xs sm:text-sm font-extrabold shadow-md hover:brightness-95 active:scale-95 transition whitespace-nowrap cursor-pointer"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span>ไปร้านค้า</span>
          </button>
        </div>
      </header>

      {/* Unified Collapsible Bottom Action Dock */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF6F0] border border-[#D8B899] text-[11px] font-bold text-[#6b4f3f] shadow-sm hover:bg-white cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>แสดงกิริยาในบ้าน</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>ซ่อนแถบกิริยา</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="rounded-2xl bg-[#FAF6F0] border-2 border-[#D8B899] shadow-xl px-3 py-2.5 flex flex-wrap items-center justify-center gap-1.5">
            {/* Basic Actions (always available) */}
            <button
              type="button"
              onClick={() => engineRef.current?.sitOnChair()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🪑 นั่งเก้าอี้
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.sleepOnBed()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🛏️ นอนเตียง
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerWave()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              👋 โบกมือ
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerJump()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#4a3a30] hover:border-[#5FB894] hover:bg-[#eef9f3] active:scale-95 transition whitespace-nowrap cursor-pointer"
            >
              🎉 กระโดด
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleRoomLight()}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold active:scale-95 transition whitespace-nowrap cursor-pointer ${
                status.lightOn
                  ? 'bg-[#fff7df] border-[#e8c670] text-[#7a5612] hover:bg-[#ffefc2]'
                  : 'bg-[#2a3568] border-[#4d5b9a] text-[#fff6df] hover:bg-[#34417a]'
              }`}
            >
              {status.lightOn ? '💡 ปิดไฟห้อง' : '🌙 เปิดไฟห้อง'}
            </button>

            {/* Unlockable Room & Gachapon Furniture Actions */}
            {hasLivingTvOrSofa && (
              <button
                type="button"
                onClick={() => engineRef.current?.watchTv()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#eef9f3] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] hover:bg-[#def3e8] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                📺 นั่งโซฟา / ดูทีวี
              </button>
            )}
            {hasBathtub && (
              <button
                type="button"
                onClick={() => engineRef.current?.takeBath()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#eaf7fb] border border-[#5ebbd6] text-xs font-bold text-[#1d647a] hover:bg-[#d8eff7] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                🛁 แช่น้ำ
              </button>
            )}
            {hasFloor2 && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleStairsFloor()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#eef9f3] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] hover:bg-[#def3e8] active:scale-95 transition whitespace-nowrap cursor-pointer"
              >
                🪜 {status.floor === 1 ? 'ขึ้นชั้น 2' : 'ลงชั้น 1'}
              </button>
            )}

            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#6b4f3f] hover:border-[#D96B43] active:scale-95 transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              title="รีเซ็ตมุมกล้อง"
              aria-label="รีเซ็ตมุมกล้อง"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
