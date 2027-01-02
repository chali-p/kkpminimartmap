import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Layers, LayoutGrid, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import { normalizeMainZone } from '../shop3d/storeMapData';
import {
  K1_DOORS,
  type K1DoorNumber,
  getK1DoorNumber,
} from '../shop3d/k1FridgeProducts';

export type ResetProductsScope = 'shelf' | 'zone' | 'all';

export interface BulkDeleteProductsRequest {
  scope: ResetProductsScope;
  idsToDelete: string[];
  deleteAll?: boolean;
  summaryLabel: string;
}

interface ResetProductsModalProps {
  open: boolean;
  items: ShopItem[];
  products: ShopProduct[];
  initialShelfCode?: string;
  initialK1Door?: 'all' | K1DoorNumber;
  onExecuteReset: (req: BulkDeleteProductsRequest) => Promise<void>;
  onClose: () => void;
}

interface PendingConfirmation {
  scope: ResetProductsScope;
  title: string;
  description: string;
  summaryLabel: string;
  idsToDelete: string[];
  deleteAll?: boolean;
}

const K1_DOOR_SIDE_LABELS: Record<K1DoorNumber, string> = {
  1: 'ประตูซ้าย (บานที่ 1)',
  2: 'ประตูกลาง (บานที่ 2)',
  3: 'ประตูขวา (บานที่ 3)',
};

export function ResetProductsModal({
  open,
  items,
  products,
  initialShelfCode,
  initialK1Door = 'all',
  onExecuteReset,
  onClose,
}: ResetProductsModalProps) {
  const [selectedShelfCode, setSelectedShelfCode] = useState<string>('');
  const [selectedK1Door, setSelectedK1Door] = useState<'all' | K1DoorNumber>('all');
  const [selectedMainZone, setSelectedMainZone] = useState<string>('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [resetAllInput, setResetAllInput] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Build sorted list of all sub-shelves (from layout items + any product zone codes)
  const shelfOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();

    for (const it of items) {
      const code = (it.code || '').trim().toUpperCase();
      if (!code) continue;
      if (!map.has(code)) {
        map.set(code, {
          code,
          name: (it.name || '').trim() || `เชลฟ์ ${code}`,
          count: 0,
        });
      }
    }

    for (const p of products) {
      const code = (p.zone || '').trim().toUpperCase();
      if (!code) continue;
      const existing = map.get(code);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(code, {
          code,
          name: `เชลฟ์ ${code}`,
          count: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.code.localeCompare(b.code, undefined, { numeric: true })
    );
  }, [items, products]);

  // Build sorted list of all main zones (e.g. A -> A1, A2, A3; K1 -> K1)
  const mainZoneOptions = useMemo(() => {
    const map = new Map<string, { mainZone: string; subShelves: Set<string>; count: number }>();

    for (const sh of shelfOptions) {
      const main = normalizeMainZone(sh.code);
      if (!main) continue;
      let entry = map.get(main);
      if (!entry) {
        entry = { mainZone: main, subShelves: new Set<string>(), count: 0 };
        map.set(main, entry);
      }
      entry.subShelves.add(sh.code);
      entry.count += sh.count;
    }

    return Array.from(map.values())
      .map((entry) => ({
        mainZone: entry.mainZone,
        subShelves: Array.from(entry.subShelves).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true })
        ),
        count: entry.count,
      }))
      .sort((a, b) => a.mainZone.localeCompare(b.mainZone, undefined, { numeric: true }));
  }, [shelfOptions]);

  // Initialize defaults when opening modal
  useEffect(() => {
    if (!open) return;
    const normalizedInit = (initialShelfCode || '').trim().toUpperCase();
    const defaultShelf =
      (normalizedInit && shelfOptions.some((s) => s.code === normalizedInit)
        ? normalizedInit
        : shelfOptions.find((s) => s.count > 0)?.code || shelfOptions[0]?.code) || '';

    const defaultZone =
      (normalizedInit && normalizeMainZone(normalizedInit)) ||
      mainZoneOptions.find((z) => z.count > 0)?.mainZone ||
      mainZoneOptions[0]?.mainZone ||
      '';

    setSelectedShelfCode(defaultShelf);
    setSelectedK1Door(defaultShelf === 'K1' ? initialK1Door : 'all');
    setSelectedMainZone(defaultZone);
    setPendingConfirm(null);
    setResetAllInput('');
    setIsDeleting(false);
    setErrorMsg(null);
  }, [open, initialShelfCode, initialK1Door, shelfOptions, mainZoneOptions]);

  // Close with Escape key when not actively deleting
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        if (pendingConfirm) {
          setPendingConfirm(null);
          setResetAllInput('');
          setErrorMsg(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isDeleting, pendingConfirm, onClose]);

  const isSelectedK1 = selectedShelfCode === 'K1';

  const k1DoorCounts = useMemo(() => {
    const counts: Record<K1DoorNumber, number> = { 1: 0, 2: 0, 3: 0 };
    for (const p of products) {
      if (p.zone.trim().toUpperCase() === 'K1') {
        counts[getK1DoorNumber(p)] += 1;
      }
    }
    return counts;
  }, [products]);

  const shelfTargetProducts = useMemo(() => {
    if (!selectedShelfCode) return [];
    return products.filter((p) => {
      if (p.zone.trim().toUpperCase() !== selectedShelfCode) return false;
      if (isSelectedK1 && selectedK1Door !== 'all') {
        return getK1DoorNumber(p) === selectedK1Door;
      }
      return true;
    });
  }, [products, selectedShelfCode, isSelectedK1, selectedK1Door]);

  const zoneTargetProducts = useMemo(() => {
    if (!selectedMainZone) return [];
    return products.filter((p) => normalizeMainZone(p.zone) === selectedMainZone);
  }, [products, selectedMainZone]);

  const selectedShelfMeta = shelfOptions.find((s) => s.code === selectedShelfCode) || null;
  const selectedZoneMeta = mainZoneOptions.find((z) => z.mainZone === selectedMainZone) || null;

  const isResetAllUnlocked = useMemo(() => {
    const trimmed = resetAllInput.trim();
    return trimmed.toUpperCase() === 'RESET' || trimmed === 'ยืนยัน';
  }, [resetAllInput]);

  if (!open) return null;

  const openShelfConfirmation = () => {
    if (shelfTargetProducts.length === 0) return;
    const targetName =
      isSelectedK1 && selectedK1Door !== 'all'
        ? `ตู้แช่ K1 ${K1_DOOR_SIDE_LABELS[selectedK1Door]}`
        : `เชลฟ์ ${selectedShelfCode}${
            selectedShelfMeta?.name && selectedShelfMeta.name !== `เชลฟ์ ${selectedShelfCode}`
              ? ` (${selectedShelfMeta.name})`
              : ''
          }`;

    setErrorMsg(null);
    setResetAllInput('');
    setPendingConfirm({
      scope: 'shelf',
      title: `ยืนยันลบสินค้าทั้งหมดใน${targetName} จำนวน ${shelfTargetProducts.length.toLocaleString()} รายการ?`,
      description:
        'รายการสินค้าทั้งหมดในเชลฟ์ย่อยที่เลือกจะถูกลบออกจากฐานข้อมูล Supabase ถาวร โดยเชลฟ์อื่นและโครงสร้างร้าน 3D จะไม่ได้รับผลกระทบ',
      summaryLabel: `ล้างรายการ${targetName}`,
      idsToDelete: shelfTargetProducts
        .map((p) => p.id)
        .filter((id): id is string => Boolean(id)),
    });
  };

  const openZoneConfirmation = () => {
    if (zoneTargetProducts.length === 0 || !selectedMainZone) return;
    const subListText =
      selectedZoneMeta && selectedZoneMeta.subShelves.length > 0
        ? ` (${selectedZoneMeta.subShelves.join(', ')})`
        : '';
    const zoneLabel =
      selectedMainZone === 'K1'
        ? 'ตู้แช่ K1 ทั้งหมด'
        : `แถว ${selectedMainZone}${subListText}`;

    setErrorMsg(null);
    setResetAllInput('');
    setPendingConfirm({
      scope: 'zone',
      title: `ยืนยันลบสินค้าทั้งหมดใน${zoneLabel} จำนวน ${zoneTargetProducts.length.toLocaleString()} รายการ?`,
      description:
        'สินค้าทุกชิ้นในทุกเชลฟ์ย่อยภายใต้แถวหลักนี้จะถูกลบออกจากฐานข้อมูล Supabase ถาวร และไม่สามารถกู้คืนได้',
      summaryLabel: `ล้างรายการทั้ง${zoneLabel}`,
      idsToDelete: zoneTargetProducts
        .map((p) => p.id)
        .filter((id): id is string => Boolean(id)),
    });
  };

  const openAllConfirmation = () => {
    if (products.length === 0) return;
    setErrorMsg(null);
    setResetAllInput('');
    setPendingConfirm({
      scope: 'all',
      title: `ยืนยันลบสินค้าทั้งหมดในร้าน จำนวน ${products.length.toLocaleString()} รายการ?`,
      description:
        'ข้อมูลสินค้าทั้งหมดในฐานข้อมูลของร้านจะถูกล้างออกเป็น 0 รายการ เพื่อเริ่มต้นลงข้อมูลใหม่ทั้งหมด (ผังร้าน 3D และตัวเชลฟ์ยังคงอยู่เหมือนเดิม)',
      summaryLabel: 'ล้างรายการสินค้าทั้งหมดในร้าน',
      idsToDelete: products
        .map((p) => p.id)
        .filter((id): id is string => Boolean(id)),
      deleteAll: true,
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingConfirm || isDeleting) return;
    if (pendingConfirm.scope === 'all' && !isResetAllUnlocked) return;

    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await onExecuteReset({
        scope: pendingConfirm.scope,
        idsToDelete: pendingConfirm.idsToDelete,
        deleteAll: pendingConfirm.deleteAll,
        summaryLabel: pendingConfirm.summaryLabel,
      });
      setPendingConfirm(null);
      setResetAllInput('');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถลบข้อมูลใน Supabase ได้ กรุณาลองใหม่อีกครั้ง';
      setErrorMsg(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-55 flex items-center justify-center p-3 sm:p-4 bg-[#2e2018]/55"
      role="dialog"
      aria-modal="true"
      aria-label="จัดการข้อมูลขั้นสูงและรีเซตรายการสินค้า"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting && !pendingConfirm) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-2 border-[#e6cfc5] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#efe3d8] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#fff1f0] border border-[#f5c2c0] text-[#b42318] flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#3f2e26] truncate">
                จัดการข้อมูลขั้นสูง · รีเซตรายการสินค้า
              </h2>
              <p className="text-xs text-[#7a6252] mt-0.5">
                สำหรับผู้ดูแลหลังร้านเท่านั้น · ปัจจุบันมีสินค้าทั้งหมด{' '}
                <span className="font-bold text-[#4a3a30] tabular-nums">
                  {products.length.toLocaleString()}
                </span>{' '}
                รายการ
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] disabled:opacity-50 shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างรีเซตรายการสินค้า"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5 space-y-4">
          {/* Level 1: Reset Shelf */}
          <section className="p-4 rounded-2xl bg-white border border-[#e8d9cb] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#fff5f5] border border-[#f5c9c6] text-[#b42318] flex items-center justify-center shrink-0 mt-0.5">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#3f2e26]">
                    1. รีเซตเฉพาะเชลฟ์ / ชั้นวางย่อย (Reset Shelf)
                  </h3>
                  <p className="text-xs text-[#7a6252] mt-0.5">
                    ล้างรายการสินค้าทั้งหมดเฉพาะในเชลฟ์ย่อยที่เลือก เช่น A1, A2 หรือเลือกเฉพาะบานประตูตู้แช่ K1
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#b42318] bg-[#fff5f5] border border-[#f5c9c6] px-2.5 py-1 rounded-lg tabular-nums whitespace-nowrap">
                {shelfTargetProducts.length.toLocaleString()} รายการ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="reset-shelf-select"
                  className="block text-xs font-bold text-[#6b5344] mb-1"
                >
                  เลือกเชลฟ์ / ชั้นวางย่อย
                </label>
                <select
                  id="reset-shelf-select"
                  value={selectedShelfCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setSelectedShelfCode(nextCode);
                    if (nextCode !== 'K1') setSelectedK1Door('all');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-sm font-semibold text-[#3f2e26] focus:outline-none focus:border-[#D96B43]"
                >
                  {shelfOptions.map((sh) => (
                    <option key={sh.code} value={sh.code}>
                      {sh.code} · {sh.name} ({sh.count} รายการ)
                    </option>
                  ))}
                </select>
              </div>

              {isSelectedK1 && (
                <div>
                  <label
                    htmlFor="reset-k1-door-select"
                    className="block text-xs font-bold text-[#6b5344] mb-1"
                  >
                    เลือกบานประตูตู้แช่ K1
                  </label>
                  <select
                    id="reset-k1-door-select"
                    value={String(selectedK1Door)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedK1Door(
                        val === 'all' ? 'all' : (Number(val) as K1DoorNumber)
                      );
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-sm font-semibold text-[#3f2e26] focus:outline-none focus:border-[#D96B43]"
                  >
                    <option value="all">
                      ตู้แช่ K1 ทั้งหมด ({selectedShelfMeta?.count ?? 0} รายการ)
                    </option>
                    {K1_DOORS.map((d) => (
                      <option key={d.door} value={String(d.door)}>
                        {K1_DOOR_SIDE_LABELS[d.door]} · {d.label} ({k1DoorCounts[d.door]} รายการ)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={shelfTargetProducts.length === 0 || isDeleting}
                onClick={openShelfConfirmation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fff3f2] border border-[#f3b6b2] text-[#b42318] text-xs font-bold hover:bg-[#ffe4e2] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {isSelectedK1 && selectedK1Door !== 'all'
                    ? `ล้างรายการ K1 ${K1_DOOR_SIDE_LABELS[selectedK1Door]} (${shelfTargetProducts.length})`
                    : `ล้างรายการเฉพาะเชลฟ์ ${selectedShelfCode || '-'} (${shelfTargetProducts.length})`}
                </span>
              </button>
            </div>
          </section>

          {/* Level 2: Reset Zone */}
          <section className="p-4 rounded-2xl bg-white border border-[#e8d9cb] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#fff5f5] border border-[#f5c9c6] text-[#b42318] flex items-center justify-center shrink-0 mt-0.5">
                  <LayoutGrid className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#3f2e26]">
                    2. รีเซตทั้งโซน / แถวหลัก (Reset Zone)
                  </h3>
                  <p className="text-xs text-[#7a6252] mt-0.5">
                    ล้างรายการสินค้าทั้งหมดที่อยู่ในโซนหรือแถวหลักเดียวกัน เช่น รีเซตแถว A จะลบทั้ง A1, A2, A3
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#b42318] bg-[#fff5f5] border border-[#f5c9c6] px-2.5 py-1 rounded-lg tabular-nums whitespace-nowrap">
                {zoneTargetProducts.length.toLocaleString()} รายการ
              </span>
            </div>

            <div>
              <label
                htmlFor="reset-zone-select"
                className="block text-xs font-bold text-[#6b5344] mb-1"
              >
                เลือกโซน / แถวหลัก
              </label>
              <select
                id="reset-zone-select"
                value={selectedMainZone}
                onChange={(e) => setSelectedMainZone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-sm font-semibold text-[#3f2e26] focus:outline-none focus:border-[#D96B43]"
              >
                {mainZoneOptions.map((z) => (
                  <option key={z.mainZone} value={z.mainZone}>
                    {z.mainZone === 'K1'
                      ? `ตู้แช่ K1 (${z.count} รายการ)`
                      : `แถว ${z.mainZone} · รวม ${z.subShelves.join(', ')} (${z.count} รายการ)`}
                  </option>
                ))}
              </select>

              {selectedZoneMeta && selectedZoneMeta.subShelves.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#7a6252]">
                  <span className="font-semibold">เชลฟ์ย่อยที่จะถูกล้าง:</span>
                  {selectedZoneMeta.subShelves.map((code) => (
                    <span
                      key={code}
                      className="px-2 py-0.5 rounded-md bg-[#FAF6F0] border border-[#e2d2be] font-bold text-[#4a3a30]"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={zoneTargetProducts.length === 0 || isDeleting}
                onClick={openZoneConfirmation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fff3f2] border border-[#f3b6b2] text-[#b42318] text-xs font-bold hover:bg-[#ffe4e2] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {selectedMainZone === 'K1'
                    ? `ล้างรายการตู้แช่ K1 ทั้งหมด (${zoneTargetProducts.length})`
                    : `ล้างรายการทั้งแถว ${selectedMainZone || '-'} (${zoneTargetProducts.length})`}
                </span>
              </button>
            </div>
          </section>

          {/* Level 3: Reset All */}
          <section className="p-4 rounded-2xl bg-[#fff7f6] border-2 border-[#f3c6c3] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#fee4e2] border border-[#f3b6b2] text-[#b42318] flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#912018]">
                    3. รีเซตทั้งหมดในร้าน (Reset All)
                  </h3>
                  <p className="text-xs text-[#8f413a] mt-0.5">
                    ล้างรายการสินค้าทั้งหมดในฐานข้อมูลของร้าน เพื่อเริ่มต้นลงข้อมูลใหม่ทั้งหมด (ผังร้าน 3D และชั้นวางไม่ถูกลบ)
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#912018] bg-white border border-[#f3b6b2] px-2.5 py-1 rounded-lg tabular-nums whitespace-nowrap">
                {products.length.toLocaleString()} รายการ
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[#8f413a]">
                * ต้องพิมพ์คำว่า &quot;RESET&quot; หรือ &quot;ยืนยัน&quot; ในขั้นตอนถัดไปเพื่อปลดล็อก
              </span>
              <button
                type="button"
                disabled={products.length === 0 || isDeleting}
                onClick={openAllConfirmation}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#d92d20] text-white text-xs font-bold hover:bg-[#b42318] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>ล้างสินค้าทั้งหมดในร้าน ({products.length.toLocaleString()})</span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-[#efe3d8] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#8a7160]">
            ทุกการรีเซตจะซิงค์ลบใน Supabase และอัปเดตหน้า 3D กับ Picking List ทันที
          </span>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-bold text-[#5c4639] hover:bg-[#efe5d8] disabled:opacity-50 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>

        {/* Step 2: Safety Confirmation Overlay */}
        {pendingConfirm && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-[#2e2018]/65"
            role="alertdialog"
            aria-modal="true"
            aria-label="ยืนยันการลบข้อมูลสินค้า"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border-2 border-[#f3b6b2] shadow-2xl overflow-hidden">
              <div className="p-5 space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#fee4e2] text-[#d92d20] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm sm:text-base font-bold text-[#3f2e26] leading-snug">
                      {pendingConfirm.title}
                    </h4>
                    <p className="text-xs text-[#6f5749] mt-1.5 leading-relaxed">
                      {pendingConfirm.description}
                    </p>
                  </div>
                </div>

                {pendingConfirm.scope === 'all' && (
                  <div className="p-3 rounded-xl bg-[#fff7f6] border border-[#f3c6c3] space-y-2">
                    <label
                      htmlFor="confirm-reset-all-input"
                      className="block text-xs font-bold text-[#912018]"
                    >
                      พิมพ์คำว่า <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#f3b6b2]">RESET</span> หรือ{' '}
                      <span className="bg-white px-1.5 py-0.5 rounded border border-[#f3b6b2]">ยืนยัน</span> เพื่อปลดล็อกปุ่มลบ
                    </label>
                    <input
                      id="confirm-reset-all-input"
                      type="text"
                      value={resetAllInput}
                      onChange={(e) => setResetAllInput(e.target.value)}
                      placeholder="พิมพ์ RESET หรือ ยืนยัน"
                      autoFocus
                      disabled={isDeleting}
                      className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#f3b6b2] focus:border-[#d92d20] text-sm font-bold text-[#3f2e26] focus:outline-none"
                    />
                  </div>
                )}

                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-[#fee4e2] border border-[#f3b6b2] text-xs font-semibold text-[#912018]">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-[#FAF6F0] border-t border-[#efe3d8] flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => {
                    setPendingConfirm(null);
                    setResetAllInput('');
                    setErrorMsg(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-white border border-[#dccab5] text-xs font-bold text-[#5c4639] hover:bg-[#f4ece3] disabled:opacity-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={
                    isDeleting ||
                    (pendingConfirm.scope === 'all' && !isResetAllUnlocked)
                  }
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d92d20] text-white text-xs font-bold hover:bg-[#b42318] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>กำลังลบใน Supabase...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ยืนยันลบถาวร</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
