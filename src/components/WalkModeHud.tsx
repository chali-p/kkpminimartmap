import { useCallback, useEffect, useState } from 'react';
import type { ShopViewMode, WalkDirection } from '../shop3d/createShopEngine';
import {
  type VirtualMoveInput,
  VirtualJoystickPad,
  detectTouchScreenDevice,
} from './VirtualJoystickPad';

interface WalkModeHudProps {
  viewMode: ShopViewMode;
  showHint: boolean;
  hidden?: boolean;
  onVirtualMove: (dir: WalkDirection, active: boolean) => void;
}

export function WalkModeHud({
  viewMode,
  showHint,
  hidden = false,
  onVirtualMove,
}: WalkModeHudProps) {
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchScreenDevice());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const hoverMq = window.matchMedia('(hover: none)');
    const update = () => setIsTouchDevice(detectTouchScreenDevice());
    update();
    coarseMq.addEventListener?.('change', update);
    hoverMq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      coarseMq.removeEventListener?.('change', update);
      hoverMq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const handleJoystickChange = useCallback(
    (input: VirtualMoveInput) => {
      onVirtualMove('forward', input.forward);
      onVirtualMove('backward', input.backward);
      onVirtualMove('left', input.left);
      onVirtualMove('right', input.right);
    },
    [onVirtualMove]
  );

  return (
    <>
      {/* Fading Walk Mode hint pill */}
      {!hidden && viewMode === 'walk' && (
        <div
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-700 ${
            isTouchDevice ? 'bottom-[154px]' : 'bottom-5'
          } ${showHint ? 'opacity-95' : 'opacity-0'}`}
        >
          <div className="px-3.5 py-1.5 rounded-full bg-[#4a3a30]/80 text-[#FAF6F0] text-xs font-medium shadow-md whitespace-nowrap max-w-[92vw] truncate">
            {isTouchDevice
              ? 'กดปุ่มจอยสติ๊กซ้ายล่างเพื่อเดิน • ลากหน้าจอหันมอง 360°'
              : 'ใช้ปุ่มลูกศรหรือ WASD เพื่อเดิน • ลากเมาส์หันมอง 360°'}
          </div>
        </div>
      )}

      {/* Circular Translucent Virtual Joystick (rendered on touch screens only; WASD/Arrows always active on desktop) */}
      <VirtualJoystickPad
        hidden={hidden}
        ariaLabel="ปุ่มจอยสติ๊กบังคับเดินในร้านมินิมาร์ท"
        onChange={handleJoystickChange}
      />
    </>
  );
}
