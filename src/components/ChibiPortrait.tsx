import React, { useMemo, useRef, useState } from 'react';
import { ChibiAppearance, renderChibiPortraitDataUrl } from '../shop3d/chibiModel';

interface ChibiPortraitProps {
  appearance: ChibiAppearance;
  className?: string;
  interactiveRotate?: boolean;
  alt?: string;
}

export const ChibiPortrait: React.FC<ChibiPortraitProps> = ({
  appearance,
  className = 'w-16 h-16',
  interactiveRotate = false,
  alt = 'ตัวละคร 3D ประจำตัวสมาชิก',
}) => {
  const [yaw, setYaw] = useState(0.28);
  const dragRef = useRef<{ startX: number; startYaw: number } | null>(null);

  const dataUrl = useMemo(
    () => renderChibiPortraitDataUrl(appearance, yaw),
    [appearance, yaw]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!interactiveRotate) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startYaw: yaw };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!interactiveRotate || !dragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    setYaw(dragRef.current.startYaw + dx * 0.025);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
  };

  if (!dataUrl) {
    return (
      <div
        className={`${className} rounded-full flex items-center justify-center`}
        style={{ backgroundColor: appearance.shirtColor }}
        aria-label={alt}
      >
        <span className="text-lg">🧍</span>
      </div>
    );
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`${className} inline-flex items-center justify-center select-none ${
        interactiveRotate ? 'cursor-ew-resize touch-none' : ''
      }`}
      title={interactiveRotate ? 'ลากซ้าย-ขวาเพื่อหมุนดูตัวละคร 3D' : undefined}
    >
      <img
        src={dataUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none"
      />
    </div>
  );
};
