import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, ScanBarcode, X } from 'lucide-react';
import type { Html5Qrcode } from 'html5-qrcode';

interface SearchBarcodeScannerModalProps {
  open: boolean;
  onScanSuccess: (decodedText: string) => void;
  onClose: () => void;
}

type CameraPhase = 'starting' | 'ready' | 'error';

export const SearchBarcodeScannerModal: React.FC<SearchBarcodeScannerModalProps> = ({
  open,
  onScanSuccess,
  onClose,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const scannerRegionId = `kk-search-scanner-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const runningRef = useRef(false);
  const handledScanRef = useRef(false);
  const onScanSuccessRef = useRef(onScanSuccess);
  onScanSuccessRef.current = onScanSuccess;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [cameraPhase, setCameraPhase] = useState<CameraPhase>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Immediately stop camera stream & release hardware tracks to save mobile battery
  const stopCameraImmediately = useCallback(async () => {
    const qr = scannerRef.current;
    scannerRef.current = null;
    const wasRunning = runningRef.current;
    runningRef.current = false;

    if (qr) {
      if (wasRunning) {
        await qr.stop().catch(() => {});
      }
      try {
        qr.clear();
      } catch {
        // ignore clear errors
      }
    }

    // Defensive cleanup: stop any lingering MediaStream tracks on video tags in the region
    const host = document.getElementById(scannerRegionId);
    if (host) {
      const videos = host.querySelectorAll('video');
      videos.forEach((vid) => {
        const stream = vid.srcObject as MediaStream | null;
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
          vid.srcObject = null;
        }
      });
    }
  }, [scannerRegionId]);

  const handleClose = useCallback(() => {
    void stopCameraImmediately();
    onCloseRef.current();
  }, [stopCameraImmediately]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    handledScanRef.current = false;
    runningRef.current = false;
    setCameraPhase('starting');
    setErrorMsg(null);

    const startScanner = async () => {
      await new Promise((r) => window.setTimeout(r, 60));
      if (cancelled) return;

      const host = document.getElementById(scannerRegionId);
      if (!host) return;

      try {
        const { Html5Qrcode: Html5QrcodeCtor, Html5QrcodeSupportedFormats } = await import(
          'html5-qrcode'
        );
        if (cancelled) return;

        const formats = [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.ITF,
        ];

        const qr = new Html5QrcodeCtor(scannerRegionId, {
          formatsToSupport: formats,
          verbose: false,
        });
        scannerRef.current = qr;

        const config = {
          fps: 12,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const w = Math.max(190, Math.min(280, Math.floor(viewfinderWidth * 0.82)));
            const h = Math.max(130, Math.min(210, Math.floor(viewfinderHeight * 0.56)));
            return { width: w, height: h };
          },
          aspectRatio: 1.333,
        };

        const onDecoded = (decodedText: string) => {
          if (handledScanRef.current || cancelled) return;
          const clean = decodedText.trim();
          if (!clean) return;
          handledScanRef.current = true;

          try {
            navigator.vibrate?.(45);
          } catch {
            // ignore on unsupported devices
          }

          void stopCameraImmediately().finally(() => {
            onScanSuccessRef.current(clean);
          });
        };

        try {
          // Prefer mobile back camera
          await qr.start({ facingMode: 'environment' }, config, onDecoded, () => {});
          if (cancelled) {
            await stopCameraImmediately();
            return;
          }
          runningRef.current = true;
          setCameraPhase('ready');
          return;
        } catch {
          // Fallback: pick rear camera or first available camera (e.g. desktop webcam)
          const cameras = await Html5QrcodeCtor.getCameras();
          if (cancelled) return;
          if (cameras && cameras.length > 0) {
            const backCam =
              cameras.find((c) => /back|rear|environment/i.test(c.label)) || cameras[0];
            await qr.start(backCam.id, config, onDecoded, () => {});
            if (cancelled) {
              await stopCameraImmediately();
              return;
            }
            runningRef.current = true;
            setCameraPhase('ready');
            return;
          }
          throw new Error('NO_CAMERA');
        }
      } catch {
        if (!cancelled) {
          setCameraPhase('error');
          setErrorMsg(
            'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้องบนเบราว์เซอร์แล้วลองใหม่อีกครั้งค่ะ'
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void stopCameraImmediately();
    };
  }, [open, retryTick, scannerRegionId, stopCameraImmediately]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3.5 sm:p-5 bg-[#12193b]/75"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="สแกน QR Code หรือบาร์โค้ดเพื่อค้นหาสินค้า"
    >
      <div
        className="w-full max-w-[420px] rounded-[26px] bg-[#FAF6F0] border-[3px] border-[#5FB894] shadow-[0_24px_60px_rgba(12,18,46,0.48)] overflow-hidden text-[#4a3a30]"
        style={{ fontFamily: "'Mali', sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 bg-[#f2ebe0] border-b border-[#e3d6c4] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#5FB894] text-white flex items-center justify-center shrink-0 shadow-sm">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#3e3028] leading-tight truncate">
                สแกน QR Code / บาร์โค้ด
              </h2>
              <p className="text-[11px] text-[#7b6658] truncate">
                ส่องบาร์โค้ดสินค้าหรือ QR เชลฟ์เพื่อชี้เป้าบนแผนที่ 3D
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-xl bg-white border border-[#d8c7b3] text-[#5c483b] hover:bg-[#f7f1e7] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างสแกน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3">
          <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#1a2033] border-2 border-[#d9cab6]">
            <div id={scannerRegionId} className="w-full h-full [&_video]:object-cover" />

            {cameraPhase === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1a2033] text-[#FAF6F0] px-4 text-center">
                <Camera className="w-8 h-8 text-[#5FB894] animate-pulse" />
                <span className="text-xs sm:text-sm font-bold">กำลังเปิดกล้องหลัง...</span>
              </div>
            )}

            {cameraPhase === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#1e2438] text-[#FAF6F0] px-5 text-center">
                <Camera className="w-9 h-9 text-[#D96B43]" />
                <p className="text-xs sm:text-sm font-medium leading-relaxed">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => setRetryTick((v) => v + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5FB894] text-white text-xs font-extrabold hover:brightness-95 active:scale-95 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>ลองเปิดกล้องอีกครั้ง</span>
                </button>
              </div>
            )}

            {/* Corner viewfinder accent when camera is live */}
            {cameraPhase === 'ready' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-[78%] h-[54%] relative">
                  <span className="absolute top-0 left-0 w-5 h-5 border-t-[3px] border-l-[3px] border-[#5FB894] rounded-tl-lg" />
                  <span className="absolute top-0 right-0 w-5 h-5 border-t-[3px] border-r-[3px] border-[#5FB894] rounded-tr-lg" />
                  <span className="absolute bottom-0 left-0 w-5 h-5 border-b-[3px] border-l-[3px] border-[#5FB894] rounded-bl-lg" />
                  <span className="absolute bottom-0 right-0 w-5 h-5 border-b-[3px] border-r-[3px] border-[#5FB894] rounded-br-lg" />
                </div>
              </div>
            )}
          </div>

          <p className="text-center text-xs text-[#7a6252]">
            {cameraPhase === 'ready'
              ? 'จัด QR Code หรือบาร์โค้ดให้อยู่ในกรอบ กล้องจะค้นหาให้อัตโนมัติทันทีค่ะ'
              : 'รองรับทั้ง QR Code เชลฟ์ และบาร์โค้ดสินค้า (EAN-13 / Code 128)'}
          </p>
        </div>

        {/* Footer Cancel Button */}
        <div className="px-4 py-3 bg-[#f2ebe0] border-t border-[#e3d6c4] flex items-center justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white border-2 border-[#d8c7b3] hover:bg-[#f7efe3] text-[#4a3a30] text-sm font-extrabold active:scale-[0.99] transition cursor-pointer"
          >
            ปิด / ยกเลิก
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
