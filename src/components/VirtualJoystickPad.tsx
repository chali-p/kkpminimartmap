import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface VirtualMoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

const EMPTY_INPUT: VirtualMoveInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
};

interface VirtualJoystickPadProps {
  hidden?: boolean;
  enableKeyboard?: boolean;
  ariaLabel?: string;
  onChange: (input: VirtualMoveInput) => void;
}

export function detectTouchScreenDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const hasCoarsePrimary =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasHoverNone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none)').matches;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return hasCoarsePrimary || (hasTouchPoints && hasHoverNone);
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

function sameInput(a: VirtualMoveInput, b: VirtualMoveInput): boolean {
  return (
    a.forward === b.forward &&
    a.backward === b.backward &&
    a.left === b.left &&
    a.right === b.right
  );
}

export const VirtualJoystickPad: React.FC<VirtualJoystickPadProps> = ({
  hidden = false,
  enableKeyboard = true,
  ariaLabel = 'ปุ่มจอยสติ๊กบังคับเดิน 4 ทิศทาง',
  onChange,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const activePointerIdRef = useRef<number | null>(null);
  const pointerInputRef = useRef<VirtualMoveInput>({ ...EMPTY_INPUT });
  const keyInputRef = useRef<VirtualMoveInput>({ ...EMPTY_INPUT });
  const lastEmittedRef = useRef<VirtualMoveInput>({ ...EMPTY_INPUT });

  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchScreenDevice());
  const [displayInput, setDisplayInput] = useState<VirtualMoveInput>({ ...EMPTY_INPUT });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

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

  const emitMerged = useCallback(() => {
    const p = pointerInputRef.current;
    const k = keyInputRef.current;
    const merged: VirtualMoveInput = {
      forward: p.forward || k.forward,
      backward: p.backward || k.backward,
      left: p.left || k.left,
      right: p.right || k.right,
    };
    if (!sameInput(merged, lastEmittedRef.current)) {
      lastEmittedRef.current = merged;
      setDisplayInput(merged);
      onChangeRef.current(merged);
    }
  }, []);

  const resetAllInputs = useCallback(() => {
    activePointerIdRef.current = null;
    pointerInputRef.current = { ...EMPTY_INPUT };
    keyInputRef.current = { ...EMPTY_INPUT };
    setKnobOffset({ x: 0, y: 0 });
    if (!sameInput(EMPTY_INPUT, lastEmittedRef.current)) {
      lastEmittedRef.current = { ...EMPTY_INPUT };
      setDisplayInput({ ...EMPTY_INPUT });
      onChangeRef.current({ ...EMPTY_INPUT });
    }
  }, []);

  // Clear inputs whenever hidden or unmounted so the character never gets stuck walking
  useEffect(() => {
    if (hidden) {
      resetAllInputs();
    }
  }, [hidden, resetAllInputs]);

  useEffect(() => {
    return () => {
      resetAllInputs();
    };
  }, [resetAllInputs]);

  // Keyboard W/A/S/D and Arrow keys support alongside touch/mouse joystick
  useEffect(() => {
    if (hidden || !enableKeyboard) return;

    const mapCodeToDir = (code: string): keyof VirtualMoveInput | null => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          return 'forward';
        case 'KeyS':
        case 'ArrowDown':
          return 'backward';
        case 'KeyA':
        case 'ArrowLeft':
          return 'left';
        case 'KeyD':
        case 'ArrowRight':
          return 'right';
        default:
          return null;
      }
    };

    const syncKnobFromKeys = () => {
      if (activePointerIdRef.current !== null) return;
      const k = keyInputRef.current;
      const kx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      const ky = (k.backward ? 1 : 0) - (k.forward ? 1 : 0);
      const len = Math.hypot(kx, ky);
      if (len > 0) {
        setKnobOffset({ x: (kx / len) * 14, y: (ky / len) * 14 });
      } else {
        setKnobOffset({ x: 0, y: 0 });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
      const dir = mapCodeToDir(e.code);
      if (!dir) return;
      e.preventDefault();
      if (!keyInputRef.current[dir]) {
        keyInputRef.current = { ...keyInputRef.current, [dir]: true };
        syncKnobFromKeys();
        emitMerged();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const dir = mapCodeToDir(e.code);
      if (!dir) return;
      if (keyInputRef.current[dir]) {
        keyInputRef.current = { ...keyInputRef.current, [dir]: false };
        syncKnobFromKeys();
        emitMerged();
      }
    };

    const onBlur = () => {
      resetAllInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hidden, enableKeyboard, emitMerged, resetAllInputs]);

  const updateFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const maxKnob = 16;

      if (dist < 10) {
        pointerInputRef.current = { ...EMPTY_INPUT };
        setKnobOffset({ x: 0, y: 0 });
        emitMerged();
        return;
      }

      const clampedDist = Math.min(dist, maxKnob);
      setKnobOffset({
        x: (dx / dist) * clampedDist,
        y: (dy / dist) * clampedDist,
      });

      // Clean 8-way sector decoding (generous cardinal zones so straight Up/Down/Left/Right feel crisp)
      const angle = Math.atan2(dy, dx); // -PI..PI (0 = right, PI/2 = down, -PI/2 = up)
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const threshold = 0.38;

      pointerInputRef.current = {
        forward: sin < -threshold,
        backward: sin > threshold,
        left: cos < -threshold,
        right: cos > threshold,
      };
      emitMerged();
    },
    [emitMerged]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerIdRef.current = null;
    pointerInputRef.current = { ...EMPTY_INPUT };
    const k = keyInputRef.current;
    const kx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const ky = (k.backward ? 1 : 0) - (k.forward ? 1 : 0);
    const len = Math.hypot(kx, ky);
    setKnobOffset(len > 0 ? { x: (kx / len) * 14, y: (ky / len) * 14 } : { x: 0, y: 0 });
    emitMerged();
  };

  if (hidden || !isTouchDevice) return null;

  const arrowBtnStyle = (active: boolean) =>
    `pointer-events-none absolute w-8 h-8 rounded-full flex items-center justify-center transition-transform duration-75 ${
      active
        ? 'bg-[#5FB894]/95 text-white scale-110 shadow-md'
        : 'bg-white/45 text-[#2d3648]'
    }`;

  return (
    <div
      ref={padRef}
      role="group"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed left-4 z-20 w-[124px] h-[124px] sm:w-[132px] sm:h-[132px] rounded-full bg-white/28 border-2 border-white/65 shadow-[0_8px_22px_rgba(14,20,44,0.22)] touch-none select-none cursor-pointer [@media(pointer:fine)]:hidden"
      style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
    >
      {/* Subtle inner guide ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-full border border-white/40"
      />

      {/* Up Arrow */}
      <div
        aria-hidden="true"
        className={`${arrowBtnStyle(displayInput.forward)} top-1.5 left-1/2 -translate-x-1/2`}
      >
        <ChevronUp className="w-5 h-5 stroke-[2.6]" />
      </div>

      {/* Down Arrow */}
      <div
        aria-hidden="true"
        className={`${arrowBtnStyle(displayInput.backward)} bottom-1.5 left-1/2 -translate-x-1/2`}
      >
        <ChevronDown className="w-5 h-5 stroke-[2.6]" />
      </div>

      {/* Left Arrow */}
      <div
        aria-hidden="true"
        className={`${arrowBtnStyle(displayInput.left)} left-1.5 top-1/2 -translate-y-1/2`}
      >
        <ChevronLeft className="w-5 h-5 stroke-[2.6]" />
      </div>

      {/* Right Arrow */}
      <div
        aria-hidden="true"
        className={`${arrowBtnStyle(displayInput.right)} right-1.5 top-1/2 -translate-y-1/2`}
      >
        <ChevronRight className="w-5 h-5 stroke-[2.6]" />
      </div>

      {/* Tactile floating center thumb knob */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 w-9 h-9 -ml-[18px] -mt-[18px] rounded-full bg-white/75 border-2 border-white/95 shadow-sm transition-transform duration-75"
        style={{
          transform: `translate3d(${knobOffset.x.toFixed(1)}px, ${knobOffset.y.toFixed(1)}px, 0)`,
        }}
      />
    </div>
  );
};
