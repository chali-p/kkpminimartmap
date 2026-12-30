import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  Check,
  Keyboard,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import type { CartItem } from '../shop3d/catalogStore';
import { getK1DoorNumber, getK1TierNumber } from '../shop3d/k1FridgeProducts';

interface BarcodePriceScannerModalProps {
  open: boolean;
  currentShelfCode?: string;
  items: ShopItem[];
  products: ShopProduct[];
  cart: CartItem[];
  onAddToCart: (product: ShopProduct, shelfItem: ShopItem) => void;
  onOpenCart: () => void;
  onClose: () => void;
}

type ScanResultState =
  | { status: 'scanning' }
  | { status: 'found'; code: string; product: ShopProduct; shelfItem: ShopItem }
  | { status: 'not_found'; code: string };

const RETAIL_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

function normalizeBarcode(raw: string): string {
  return raw.replace(/\s+/g, '').trim();
}

export function BarcodePriceScannerModal({
  open,
  currentShelfCode,
  items,
  products,
  cart,
  onAddToCart,
  onOpenCart,
  onClose,
}: BarcodePriceScannerModalProps) {
  const uniqueId = useId().replace(/:/g, '');
  const scannerRegionId = `kk-barcode-reader-${uniqueId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const pausedRef = useRef(false);
  const runningRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResultState>({ status: 'scanning' });
  const [manualCode, setManualCode] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [fallbackQuery, setFallbackQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const visibleProducts = useMemo(
    () => products.filter((p) => !p.hidden),
    [products]
  );

  const shelfByCode = useMemo(() => {
    const map = new Map<string, ShopItem>();
    for (const it of items) {
      if (it.code) map.set(it.code.toUpperCase(), it);
    }
    return map;
  }, [items]);

  const cartQtyById = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) map.set(c.productId, c.qty);
    return map;
  }, [cart]);

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, c) => sum + c.qty, 0),
    [cart]
  );

  const cartTotalPrice = useMemo(
    () => cart.reduce((sum, c) => sum + c.price * c.qty, 0),
    [cart]
  );

  const lookupBarcode = useCallback(
    (rawCode: string) => {
      const clean = normalizeBarcode(rawCode);
      if (!clean) return;
      const cleanNoLeadingZero = clean.replace(/^0+/, '');
      const upperShelf = (currentShelfCode || '').toUpperCase();

      const matchesBarcode = (p: ShopProduct): boolean => {
        const pb = normalizeBarcode(p.barcode || '');
        if (!pb) return false;
        if (pb === clean) return true;
        if (cleanNoLeadingZero && pb.replace(/^0+/, '') === cleanNoLeadingZero) return true;
        return false;
      };

      // Prefer a match on the current shelf first, then search across the entire shop
      const matched =
        (upperShelf
          ? visibleProducts.find(
              (p) => p.zone.toUpperCase() === upperShelf && matchesBarcode(p)
            )
          : undefined) || visibleProducts.find(matchesBarcode);

      pausedRef.current = true;
      try {
        if (scannerRef.current && runningRef.current) {
          scannerRef.current.pause(true);
        }
      } catch {
        // ignore if camera is not active
      }

      if (matched) {
        const zone = matched.zone.toUpperCase();
        const shelfItem: ShopItem =
          shelfByCode.get(zone) || {
            id: zone,
            type: zone === 'K1' ? 'fridge' : 'shelf',
            code: zone,
            name: `เชลฟ์ ${zone}`,
            x: 0,
            z: 0,
            rot: 0,
            sx: 1,
            sz: 1,
            color: '#5FB894',
          };
        setResult({ status: 'found', code: clean, product: matched, shelfItem });
      } else {
        setFallbackQuery('');
        setResult({ status: 'not_found', code: clean });
      }
    },
    [currentShelfCode, shelfByCode, visibleProducts]
  );

  // Keep latest lookup callback for the camera decode listener
  const lookupRef = useRef(lookupBarcode);
  lookupRef.current = lookupBarcode;

  const resumeScanning = useCallback(() => {
    setResult({ status: 'scanning' });
    setFallbackQuery('');
    setJustAddedId(null);
    pausedRef.current = false;
    try {
      if (scannerRef.current && runningRef.current) {
        scannerRef.current.resume();
      }
    } catch {
      // ignore if camera was not running
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    pausedRef.current = false;
    runningRef.current = false;
    setResult({ status: 'scanning' });
    setCameraStatus('starting');
    setCameraErrorMsg(null);
    setManualCode('');
    setShowManualInput(false);
    setFallbackQuery('');
    setJustAddedId(null);

    const startCamera = async () => {
      // Wait 1 frame so the DOM mount node exists
      await new Promise((r) => setTimeout(r, 60));
      if (cancelled) return;

      const host = document.getElementById(scannerRegionId);
      if (!host) return;

      const qr = new Html5Qrcode(scannerRegionId, {
        formatsToSupport: RETAIL_FORMATS,
        verbose: false,
      });
      scannerRef.current = qr;

      const config = {
        fps: 12,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const width = Math.max(180, Math.min(290, Math.floor(viewfinderWidth * 0.84)));
          const height = Math.max(110, Math.min(165, Math.floor(viewfinderHeight * 0.46)));
          return { width, height };
        },
        aspectRatio: 1.333,
      };

      const onDecoded = (decodedText: string) => {
        if (pausedRef.current || cancelled) return;
        lookupRef.current(decodedText);
      };

      try {
        await qr.start({ facingMode: 'environment' }, config, onDecoded, () => {});
        if (cancelled) {
          await qr.stop().catch(() => {});
          try {
            qr.clear();
          } catch {
            // ignore
          }
          return;
        }
        runningRef.current = true;
        setCameraStatus('ready');
      } catch {
        // Fallback: try first available camera (e.g., laptop webcam)
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cancelled) return;
          if (cameras && cameras.length > 0) {
            const preferred =
              cameras.find((c) => /back|rear|environment/i.test(c.label)) || cameras[0];
            await qr.start(preferred.id, config, onDecoded, () => {});
            if (cancelled) {
              await qr.stop().catch(() => {});
              try {
                qr.clear();
              } catch {
                // ignore
              }
              return;
            }
            runningRef.current = true;
            setCameraStatus('ready');
            return;
          }
        } catch {
          // fall through to error state
        }

        if (!cancelled) {
          setCameraStatus('error');
          setShowManualInput(true);
          setCameraErrorMsg(
            'ไม่สามารถเปิดกล้องได้ (กรุณาอนุญาตการใช้กล้องบนเบราว์เซอร์ หรือพิมพ์เลขบาร์โค้ด / ค้นหาชื่อสินค้าด้านล่าง)'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      const qr = scannerRef.current;
      scannerRef.current = null;
      const wasRunning = runningRef.current;
      runningRef.current = false;
      if (qr) {
        const cleanup = async () => {
          if (wasRunning) {
            await qr.stop().catch(() => {});
          }
          try {
            qr.clear();
          } catch {
            // ignore
          }
        };
        void cleanup();
      }
    };
  }, [open, scannerRegionId]);

  const fallbackMatches = useMemo(() => {
    const q = fallbackQuery.trim().toLowerCase();
    if (!q) return [];
    const upperShelf = (currentShelfCode || '').toUpperCase();
    return visibleProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aCur = a.zone.toUpperCase() === upperShelf ? 0 : 1;
        const bCur = b.zone.toUpperCase() === upperShelf ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        return a.name.localeCompare(b.name, 'th');
      })
      .slice(0, 12);
  }, [fallbackQuery, visibleProducts, currentShelfCode]);

  if (!open) return null;

  const formatLocation = (p: ShopProduct) => {
    const zone = p.zone.toUpperCase();
    if (zone === 'K1') {
      return `K1 · บานที่ ${getK1DoorNumber(p)} · ชั้น ${getK1TierNumber(p)}`;
    }
    return p.shelf_level ? `เชลฟ์ ${zone} · ชั้น ${p.shelf_level}` : `เชลฟ์ ${zone}`;
  };

  const handleAddFoundToCart = (product: ShopProduct, shelfItem: ShopItem) => {
    onAddToCart(product, shelfItem);
    const pid = product.id || `${product.zone}-${product.name}`;
    setJustAddedId(pid);
    window.setTimeout(() => {
      setJustAddedId((cur) => (cur === pid ? null : cur));
    }, 1200);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    lookupBarcode(manualCode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#221a15]/75 backdrop-blur-xs kk-no-print"
      role="dialog"
      aria-modal="true"
      aria-label="สแกนบาร์โค้ดเช็กราคาสินค้า"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FAF6F0] border-t-4 sm:border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Compact Header */}
        <div className="px-4 py-3 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#eaf8f1] text-[#287d5b] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#4a3a30] truncate">
                สแกนบาร์โค้ดเช็กราคา
              </h2>
              <p className="text-xs text-[#7a6252] truncate">
                จ่อกล้องที่บาร์โค้ดบนซองหรือขวดสินค้าได้เลย
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างสแกนบาร์โค้ด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 space-y-3.5">
          {/* Camera Viewport */}
          <div
            className={`relative rounded-2xl overflow-hidden bg-[#1e1916] border-2 border-[#d8c4ae] ${
              result.status !== 'scanning' ? 'hidden' : 'block'
            }`}
          >
            <div id={scannerRegionId} className="w-full min-h-[240px]" />

            {cameraStatus === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1e1916]/90 text-white p-4 text-center">
                <Camera className="w-8 h-8 text-[#5FB894]" />
                <div className="text-sm font-bold">กำลังเปิดกล้องสแกนบาร์โค้ด...</div>
                <div className="text-xs text-white/75">
                  หากระบบถามสิทธิ์การใช้กล้อง กรุณากด “อนุญาต”
                </div>
              </div>
            )}

            {cameraStatus === 'error' && (
              <div className="p-5 text-center bg-[#fff8f3] text-[#5c4639] space-y-2">
                <Camera className="w-8 h-8 text-[#D96B43] mx-auto" />
                <div className="text-sm font-bold text-[#4a3a30]">เปิดกล้องไม่สำเร็จ</div>
                <p className="text-xs text-[#7a6252] leading-relaxed">{cameraErrorMsg}</p>
              </div>
            )}
          </div>

          {/* Scanning Controls (Manual Barcode / Quick Name Search Toggle) */}
          {result.status === 'scanning' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#7a6252]">
                  รองรับบาร์โค้ดสินค้าไทย (EAN-13 / EAN-8 / UPC)
                </span>
                <button
                  type="button"
                  onClick={() => setShowManualInput((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:border-[#5FB894] cursor-pointer"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  {showManualInput ? 'ซ่อนช่องพิมพ์' : 'พิมพ์เลขบาร์โค้ด'}
                </button>
              </div>

              {showManualInput && (
                <form
                  onSubmit={handleManualSubmit}
                  className="p-3 rounded-2xl bg-white border border-[#e7d7c3] flex items-center gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="พิมพ์เลขบาร์โค้ด เช่น 8850388546469"
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-sm font-mono tabular-nums focus:outline-none focus:border-[#5FB894]"
                  />
                  <button
                    type="submit"
                    disabled={!manualCode.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#5FB894] text-white text-sm font-bold hover:brightness-95 disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    เช็กราคา
                  </button>
                </form>
              )}
            </div>
          )}

          {/* RESULT 1: Product Found Popup */}
          {result.status === 'found' && (
            <div className="p-4 sm:p-5 rounded-3xl bg-white border-2 border-[#5FB894] shadow-md space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-bold text-[#287d5b]">
                    พบข้อมูลสินค้าในระบบร้าน
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#4a3a30] leading-snug">
                    {result.product.name}
                  </h3>
                  <div className="text-xs text-[#7a6252] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{formatLocation(result.product)}</span>
                    {result.product.category && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{result.product.category}</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#9c8473] tabular-nums">
                    บาร์โค้ด: {result.code}
                  </div>
                </div>
              </div>

              {/* Huge Bold Selling Price Display */}
              <div className="px-4 py-4 rounded-2xl bg-[#FAF6F0] border border-[#eadbc8] flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-[#6b4f3f]">ราคาขาย</span>
                <div className="text-right tabular-nums">
                  <span className="text-4xl font-extrabold text-[#D96B43]">
                    {result.product.price.toLocaleString('th-TH')}
                  </span>
                  <span className="text-lg font-bold text-[#6b4f3f] ml-1.5">บาท</span>
                </div>
              </div>

              {/* Primary & Secondary Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(() => {
                  const pid = result.product.id || `${result.product.zone}-${result.product.name}`;
                  const qtyInCart = cartQtyById.get(pid) || 0;
                  const addedNow = justAddedId === pid;
                  return (
                    <button
                      type="button"
                      onClick={() => handleAddFoundToCart(result.product, result.shelfItem)}
                      className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#5FB894] text-white text-sm font-bold hover:brightness-95 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                    >
                      {addedNow ? (
                        <>
                          <Check className="w-5 h-5" />
                          เพิ่มแล้ว ({qtyInCart})
                        </>
                      ) : (
                        <>
                          <Plus className="w-5 h-5" />
                          เพิ่มลงตะกร้าทดราคา
                          {qtyInCart > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-white/25 text-xs tabular-nums">
                              {qtyInCart}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={resumeScanning}
                  className="min-h-[48px] px-4 py-3 rounded-2xl bg-white border-2 border-[#dccab5] text-[#4a3a30] text-sm font-bold hover:bg-[#FAF6F0] active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  สแกนต่อ
                </button>
              </div>
            </div>
          )}

          {/* RESULT 2: Not Found + Instant Name Search Fallback */}
          {result.status === 'not_found' && (
            <div className="p-4 sm:p-5 rounded-3xl bg-white border-2 border-[#e8b4ae] space-y-4">
              <div className="space-y-1.5 text-center">
                <div className="text-base font-bold text-[#b83d1c]">
                  ยังไม่มีข้อมูลราคาสินค้านี้ กรุณาสอบถามหน้าร้าน
                </div>
                <div className="text-xs font-mono text-[#8a7160] tabular-nums">
                  รหัสที่สแกนได้: {result.code}
                </div>
              </div>

              {/* Fallback Search by Product Name */}
              <div className="space-y-2.5 pt-2 border-t border-[#f0e4d6]">
                <label className="block text-xs font-bold text-[#5c4639]">
                  หรือลองค้นหาด้วยชื่อสินค้าแทน:
                </label>
                <div className="relative flex items-center bg-[#FAF6F0] border border-[#dccab5] focus-within:border-[#5FB894] focus-within:bg-white rounded-xl transition-colors">
                  <Search className="w-4 h-4 text-[#7a6252] ml-3 shrink-0" />
                  <input
                    type="text"
                    value={fallbackQuery}
                    onChange={(e) => setFallbackQuery(e.target.value)}
                    placeholder="พิมพ์ชื่อสินค้า เช่น โค้ก, น้ำดื่ม, มาม่า..."
                    className="w-full py-2.5 pl-2.5 pr-9 text-sm bg-transparent text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none"
                    autoFocus
                  />
                  {fallbackQuery && (
                    <button
                      type="button"
                      onClick={() => setFallbackQuery('')}
                      className="absolute right-2 p-1.5 text-[#8a7160] hover:text-[#4a3a30] cursor-pointer"
                      aria-label="ล้างคำค้นหา"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {fallbackQuery.trim() && (
                  <div className="max-h-56 overflow-y-auto kk-scroll divide-y divide-[#f1e6d8] rounded-2xl border border-[#eadbc8] bg-[#FAF6F0]">
                    {fallbackMatches.length === 0 ? (
                      <div className="py-5 px-3 text-center text-xs text-[#8a7160]">
                        ไม่พบสินค้าชื่อ “{fallbackQuery}” ในระบบ
                      </div>
                    ) : (
                      fallbackMatches.map((p) => {
                        const pid = p.id || `${p.zone}-${p.name}`;
                        const zone = p.zone.toUpperCase();
                        const shelfItem: ShopItem =
                          shelfByCode.get(zone) || {
                            id: zone,
                            type: zone === 'K1' ? 'fridge' : 'shelf',
                            code: zone,
                            name: `เชลฟ์ ${zone}`,
                            x: 0,
                            z: 0,
                            rot: 0,
                            sx: 1,
                            sz: 1,
                            color: '#5FB894',
                          };
                        const qty = cartQtyById.get(pid) || 0;
                        return (
                          <div
                            key={pid}
                            className="px-3 py-2.5 bg-white flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#4a3a30] truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-[#7a6252]">
                                {formatLocation(p)}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-base font-extrabold text-[#D96B43] tabular-nums whitespace-nowrap">
                                {p.price.toLocaleString('th-TH')} บาท
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddFoundToCart(p, shelfItem)}
                                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 active:scale-95 transition cursor-pointer whitespace-nowrap"
                              >
                                {qty > 0 ? `+ (${qty})` : '+ ใส่ตะกร้า'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={resumeScanning}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#5FB894] text-white text-sm font-bold hover:brightness-95 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                สแกนต่อ
              </button>
            </div>
          )}
        </div>

        {/* Compact Bottom Cart Summary Strip when cart has items */}
        {cartTotalCount > 0 && (
          <div className="px-4 py-2.5 bg-white border-t border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
            <div className="text-xs sm:text-sm font-bold text-[#4a3a30] tabular-nums">
              ตะกร้าทดราคา: {cartTotalCount} ชิ้น ·{' '}
              <span className="text-[#D96B43]">
                {cartTotalPrice.toLocaleString('th-TH')} บาท
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCart();
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#D96B43] text-white text-xs font-bold hover:brightness-95 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              ดูตะกร้า
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
