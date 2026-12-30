import { useCallback, useEffect, useState } from 'react';
import { STAFF_STOCK_PIN } from '../shop3d/stockData';

interface StaffPinModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function StaffPinModal({ open, onClose, onSuccess }: StaffPinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);

  const reset = useCallback(() => {
    setPin('');
    setError(null);
    setShaking(false);
  }, []);

  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  const submitPin = useCallback(
    (candidate: string) => {
      if (candidate === STAFF_STOCK_PIN) {
        setError(null);
        onSuccess();
      } else {
        setError('รหัสพนักงานไม่ถูกต้อง (เฉพาะพนักงานเท่านั้น)');
        setShaking(true);
        setTimeout(() => {
          setShaking(false);
          setPin('');
        }, 420);
      }
    },
    [onSuccess]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (shaking) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        const next = prev + digit;
        if (next.length === 6) {
          setTimeout(() => submitPin(next), 90);
        }
        return next;
      });
    },
    [shaking, submitPin]
  );

  const handleBackspace = useCallback(() => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length === 6) {
        e.preventDefault();
        submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, appendDigit, handleBackspace, submitPin, pin]);

  if (!open) return null;

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3a2a20]/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-[356px] rounded-3xl bg-[#FAF6F0] border-[3px] border-[#D96B43] shadow-[0_24px_60px_rgba(45,30,20,0.38)] p-5 text-[#4a3a30] transition-transform ${
          shaking ? 'translate-x-1.5' : ''
        }`}
        style={{ fontFamily: "'Mali', sans-serif" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#D96B43] text-white flex items-center justify-center text-xl shadow-sm shrink-0">
              🔐
            </div>
            <div>
              <h3 className="text-[18px] font-bold text-[#4a3a30] leading-tight">
                โหมดเจ้าของร้าน / จัดการสินค้า
              </h3>
              <p className="text-[12.5px] font-bold text-[#D96B43] mt-0.5">
                เฉพาะเจ้าของร้านและพนักงาน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-8 h-8 rounded-full bg-[#efe4d6] hover:bg-[#e5d5c1] text-[#6b4f3f] font-bold flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* 6-digit PIN dots */}
        <div className="mt-4 flex items-center justify-center gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-10 h-11 rounded-xl border-2 flex items-center justify-center text-lg font-bold transition-all ${
                  error
                    ? 'border-[#d94343] bg-[#ffefef] text-[#d94343]'
                    : filled
                      ? 'border-[#5FB894] bg-[#e3f4ec] text-[#28634c] scale-105'
                      : 'border-[#d8c3ae] bg-white text-[#b5a394]'
                }`}
              >
                {filled ? '●' : ''}
              </div>
            );
          })}
        </div>

        {/* Status / Error message */}
        <div className="min-h-[24px] mt-2 text-center">
          {error ? (
            <span className="text-[12px] font-bold text-[#d94343]">{error}</span>
          ) : (
            <span className="text-[11.5px] text-[#8a7566]">
              กรอกรหัสผ่าน {pin.length}/6 หลัก
            </span>
          )}
        </div>

        {/* Numeric keypad */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendDigit(d)}
              className="h-12 rounded-2xl bg-white hover:bg-[#edf8f2] active:scale-95 border-2 border-[#e5d6c5] hover:border-[#5FB894] text-[18px] font-bold text-[#4a3a30] shadow-xs transition cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={reset}
            className="h-12 rounded-2xl bg-[#f3e9dd] hover:bg-[#ead9c6] active:scale-95 border-2 border-[#dfd0be] text-[13px] font-bold text-[#6b4f3f] transition cursor-pointer"
          >
            ล้าง
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-12 rounded-2xl bg-white hover:bg-[#edf8f2] active:scale-95 border-2 border-[#e5d6c5] hover:border-[#5FB894] text-[18px] font-bold text-[#4a3a30] shadow-xs transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-12 rounded-2xl bg-[#f3e9dd] hover:bg-[#ead9c6] active:scale-95 border-2 border-[#dfd0be] text-[15px] font-bold text-[#6b4f3f] transition cursor-pointer"
          >
            ⌫
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3.5 w-full py-2.5 rounded-2xl bg-[#efe4d6] hover:bg-[#e5d5c1] text-[13px] font-bold text-[#5c483b] transition cursor-pointer"
        >
          ยกเลิก (กลับหน้าร้าน)
        </button>
      </div>
    </div>
  );
}
