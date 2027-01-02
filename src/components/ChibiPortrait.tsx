import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, RotateCw, X, ZoomIn } from 'lucide-react';
import { ChibiAppearance, renderChibiPortraitDataUrl } from '../shop3d/chibiModel';

interface ChibiPortraitProps {
  appearance: ChibiAppearance;
  className?: string;
  interactiveRotate?: boolean;
  expandable?: boolean;
  alt?: string;
}

export const ChibiPortrait: React.FC<ChibiPortraitProps> = ({
  appearance,
  className = 'w-16 h-16',
  interactiveRotate = false,
  expandable = false,
  alt = 'ตัวละคร 3D ประจำตัวสมาชิก',
}) => {
  const [yaw, setYaw] = useState(0.28);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomYaw, setZoomYaw] = useState(0.28);

  const dragRef = useRef<{ startX: number; startYaw: number; moved: boolean } | null>(null);
  const zoomDragRef = useRef<{ startX: number; startYaw: number } | null>(null);

  const dataUrl = useMemo(
    () => renderChibiPortraitDataUrl(appearance, yaw),
    [appearance, yaw]
  );

  const zoomedDataUrl = useMemo(
    () => (zoomOpen ? renderChibiPortraitDataUrl(appearance, zoomYaw) : null),
    [appearance, zoomYaw, zoomOpen]
  );

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setZoomOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [zoomOpen]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!interactiveRotate && !expandable) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startYaw: yaw, moved: false };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) >= 6) {
      dragRef.current.moved = true;
    }
    if (interactiveRotate && dragRef.current.moved) {
      e.stopPropagation();
      setYaw(dragRef.current.startYaw + dx * 0.025);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    const wasTap = !dragRef.current.moved;
    dragRef.current = null;
    if (wasTap && expandable) {
      setZoomYaw(yaw);
      setZoomOpen(true);
    }
  };

  const handleZoomPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    zoomDragRef.current = { startX: e.clientX, startYaw: zoomYaw };
  };

  const handleZoomPointerMove = (e: React.PointerEvent) => {
    if (!zoomDragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - zoomDragRef.current.startX;
    setZoomYaw(zoomDragRef.current.startYaw + dx * 0.02);
  };

  const handleZoomPointerUp = (e: React.PointerEvent) => {
    if (!zoomDragRef.current) return;
    e.stopPropagation();
    zoomDragRef.current = null;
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
    <>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`${className} relative inline-flex items-center justify-center select-none ${
          expandable
            ? 'cursor-zoom-in touch-none'
            : interactiveRotate
              ? 'cursor-ew-resize touch-none'
              : ''
        }`}
        title={
          expandable
            ? 'แตะเพื่อขยายดูตัวละคร หรือลากซ้าย-ขวาเพื่อหมุน'
            : interactiveRotate
              ? 'ลากซ้าย-ขวาเพื่อหมุนดูตัวละคร 3D'
              : undefined
        }
      >
        <img
          src={dataUrl}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="w-full h-full object-contain pointer-events-none select-none"
        />
        {expandable && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 right-1 w-5 h-5 rounded-full bg-white/90 border border-[#D8B899] text-[#5c4639] flex items-center justify-center shadow-sm"
          >
            <ZoomIn className="w-3 h-3" />
          </span>
        )}
      </div>

      {zoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#1B2450]/70"
            onClick={() => setZoomOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="ขยายภาพตัวละคร"
          >
            <div
              className="relative w-full max-w-[360px] rounded-[28px] bg-[#FAF6F0] border-4 border-[#5FB894] shadow-[0_24px_60px_rgba(16,22,48,0.45)] p-5 flex flex-col items-center gap-3 text-[#4a3a30]"
              style={{ fontFamily: "'Mali', sans-serif" }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white border border-[#D8B899] text-[#4a3a30] hover:bg-[#f3ecdd] flex items-center justify-center cursor-pointer"
                aria-label="ปิดภาพขยาย"
              >
                <X className="w-4 h-4" />
              </button>

              <div
                onPointerDown={handleZoomPointerDown}
                onPointerMove={handleZoomPointerMove}
                onPointerUp={handleZoomPointerUp}
                onPointerCancel={handleZoomPointerUp}
                className="w-[268px] h-[268px] sm:w-[300px] sm:h-[300px] rounded-3xl bg-white border-2 border-[#e5d8c8] flex items-center justify-center cursor-ew-resize touch-none select-none overflow-hidden"
                title="ลากซ้าย-ขวาเพื่อหมุนดูรอบตัว"
              >
                {zoomedDataUrl && (
                  <img
                    src={zoomedDataUrl}
                    alt={alt}
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                )}
              </div>

              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomYaw((v) => v - 0.55)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#D8B899] text-xs font-bold text-[#4a3a30] hover:bg-[#f3ecdd] cursor-pointer"
                  aria-label="หมุนซ้าย"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>หมุนซ้าย</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoomYaw(0.28)}
                  className="px-3 py-1.5 rounded-xl bg-[#eefaf4] border border-[#5FB894] text-xs font-bold text-[#1f6b4e] hover:bg-[#dff4ea] cursor-pointer"
                >
                  ด้านหน้า
                </button>
                <button
                  type="button"
                  onClick={() => setZoomYaw((v) => v + 0.55)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#D8B899] text-xs font-bold text-[#4a3a30] hover:bg-[#f3ecdd] cursor-pointer"
                  aria-label="หมุนขวา"
                >
                  <span>หมุนขวา</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
