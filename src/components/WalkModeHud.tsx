import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import type { ShopViewMode, WalkDirection } from '../shop3d/createShopEngine';

interface WalkModeHudProps {
  viewMode: ShopViewMode;
  showHint: boolean;
  hidden?: boolean;
  onVirtualMove: (dir: WalkDirection, active: boolean) => void;
}

function detectTouchOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrowOrTablet = window.innerWidth <= 1024;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return coarsePointer || (hasTouch && narrowOrTablet) || window.innerWidth < 768;
}

export function WalkModeHud({
  viewMode,
  showHint,
  hidden = false,
  onVirtualMove,
}: WalkModeHudProps) {
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchOrTablet());
  const [activeDir, setActiveDir] = useState<WalkDirection | null>(null);

  useEffect(() => {
    const update = () => setIsTouchDevice(detectTouchOrTablet());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // ปล่อยปุ่มเดินจำลองทั้งหมดเมื่อออกจาก Walk Mode หรือซ่อน HUD
  useEffect(() => {
    if (viewMode !== 'walk' || hidden) {
      setActiveDir(null);
      onVirtualMove('forward', false);
      onVirtualMove('backward', false);
      onVirtualMove('left', false);
      onVirtualMove('right', false);
    }
  }, [viewMode, hidden, onVirtualMove]);

  if (hidden || viewMode !== 'walk') return null;

  const startDir = (dir: WalkDirection) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
    setActiveDir(dir);
    onVirtualMove(dir, true);
  };

  const stopDir = (dir: WalkDirection) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setActiveDir((prev) => (prev === dir ? null : prev));
    onVirtualMove(dir, false);
  };

  const dpadBtnClass = (dir: WalkDirection) =>
    `w-10 h-10 rounded-xl border flex items-center justify-center touch-none select-none transition-colors shadow-sm cursor-pointer ${
      activeDir === dir
        ? 'bg-[#5FB894] border-[#3d9472] text-white'
        : 'bg-[#FAF6F0]/80 border-[#D8B899]/80 text-[#4a3a30] active:bg-[#5FB894] active:text-white'
    }`;

  return (
    <>
      {/* ป้ายแนะนำปุ่มกดแบบโปร่งแสง ค่อย ๆ จางหายไปเมื่อผู้ใช้เริ่มกดเดิน */}
      <div
        aria-live="polite"
        className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-700 ${
          isTouchDevice ? 'bottom-[152px]' : 'bottom-5'
        } ${showHint ? 'opacity-95' : 'opacity-0'}`}
      >
        <div className="px-3.5 py-1.5 rounded-full bg-[#4a3a30]/80 text-[#FAF6F0] text-xs font-medium shadow-md whitespace-nowrap max-w-[92vw] truncate">
          {isTouchDevice
            ? 'แตะลูกศรซ้ายล่างเพื่อเดิน • ลากหน้าจอหันมอง 360°'
            : 'ใช้ปุ่มลูกศรหรือ WASD เพื่อเดิน • ลากเมาส์หันมอง 360°'}
        </div>
      </div>

      {/* ปุ่มลูกศรโปร่งแสงมุมซ้ายล่างสำหรับมือถือและแท็บเล็ตเมื่ออยู่ใน Walk Mode */}
      {isTouchDevice && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed left-3.5 z-20 grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#FAF6F0]/55 border border-[#D8B899]/60 shadow-md touch-none select-none"
          style={{ bottom: 'calc(14px + env(safe-area-inset-bottom))' }}
          role="group"
          aria-label="ปุ่มควบคุมการเดินชมร้าน"
        >
          <div />
          <button
            type="button"
            className={dpadBtnClass('forward')}
            aria-label="เดินหน้า"
            onPointerDown={startDir('forward')}
            onPointerUp={stopDir('forward')}
            onPointerCancel={stopDir('forward')}
            onLostPointerCapture={stopDir('forward')}
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <div />

          <button
            type="button"
            className={dpadBtnClass('left')}
            aria-label="หันซ้าย"
            onPointerDown={startDir('left')}
            onPointerUp={stopDir('left')}
            onPointerCancel={stopDir('left')}
            onLostPointerCapture={stopDir('left')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            className={dpadBtnClass('backward')}
            aria-label="ถอยหลัง"
            onPointerDown={startDir('backward')}
            onPointerUp={stopDir('backward')}
            onPointerCancel={stopDir('backward')}
            onLostPointerCapture={stopDir('backward')}
          >
            <ChevronDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            className={dpadBtnClass('right')}
            aria-label="หันขวา"
            onPointerDown={startDir('right')}
            onPointerUp={stopDir('right')}
            onPointerCancel={stopDir('right')}
            onLostPointerCapture={stopDir('right')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </>
  );
}
