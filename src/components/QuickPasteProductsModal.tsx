import { useEffect, useState } from 'react';
import { ClipboardCheck, Trash2, X, Zap } from 'lucide-react';
import {
  type QuickPastePreviewRow,
  parseQuickPasteProductLines,
  stripLeadingListMarkers,
} from '../shop3d/bulkImport';
import {
  K1_DOORS,
  K1_TIERS,
  type K1DoorNumber,
  type K1TierNumber,
} from '../shop3d/k1FridgeProducts';

interface QuickPasteProductsModalProps {
  open: boolean;
  zoneCode: string;
  shelfName: string;
  isK1: boolean;
  defaultCategory: string;
  defaultShelfLevel: number | null;
  defaultK1Door: K1DoorNumber;
  defaultK1Tier: K1TierNumber;
  onConfirmSave: (payload: {
    rows: Array<{ barcode: string; name: string; price: number }>;
    shelfLevel: number | null;
    k1Door: K1DoorNumber;
    k1Tier: K1TierNumber;
  }) => void;
  onClose: () => void;
}

const SAMPLE_PLACEHOLDER = `โค้กกระป๋อง 15
8850987123456 มาม่าต้มยำกุ้ง 7
8850718801482 | เลย์รสดั้งเดิม 20 บาท
น้ำเปล่าคริสตัล 10`;

export function QuickPasteProductsModal({
  open,
  zoneCode,
  shelfName,
  isK1,
  defaultCategory,
  defaultShelfLevel,
  defaultK1Door,
  defaultK1Tier,
  onConfirmSave,
  onClose,
}: QuickPasteProductsModalProps) {
  const [rawText, setRawText] = useState('');
  const [previewRows, setPreviewRows] = useState<QuickPastePreviewRow[]>([]);
  const [hasChecked, setHasChecked] = useState(false);
  const [skippedCount, setSkippedCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [targetLevel, setTargetLevel] = useState<string>(
    defaultShelfLevel ? String(defaultShelfLevel) : ''
  );
  const [targetK1Door, setTargetK1Door] = useState<K1DoorNumber>(defaultK1Door);
  const [targetK1Tier, setTargetK1Tier] = useState<K1TierNumber>(defaultK1Tier);

  useEffect(() => {
    if (!open) return;
    setRawText('');
    setPreviewRows([]);
    setHasChecked(false);
    setSkippedCount(0);
    setErrorMsg(null);
    setTargetLevel(defaultShelfLevel ? String(defaultShelfLevel) : '');
    setTargetK1Door(defaultK1Door);
    setTargetK1Tier(defaultK1Tier);
  }, [open, zoneCode, defaultShelfLevel, defaultK1Door, defaultK1Tier]);

  if (!open) return null;

  const validRowCount = previewRows.filter((row) => row.name.trim().length > 0).length;

  const handleCheckLines = () => {
    setErrorMsg(null);
    if (!rawText.trim()) {
      setPreviewRows([]);
      setHasChecked(false);
      setSkippedCount(0);
      setErrorMsg('กรุณาวางรายชื่อสินค้าและราคาก่อนกดตรวจสอบรายการ');
      return;
    }

    const parsed = parseQuickPasteProductLines(rawText);
    setPreviewRows(parsed.rows);
    setSkippedCount(parsed.skippedCount);
    setHasChecked(true);

    if (parsed.rows.length === 0) {
      setErrorMsg(
        'ไม่พบรายการสินค้าที่อ่านได้ กรุณาพิมพ์ในรูปแบบ "ชื่อสินค้า ราคา" หรือ "บาร์โค้ด ชื่อสินค้า ราคา"'
      );
    }
  };

  const handleEditRowBarcode = (id: string, nextBarcode: string) => {
    setPreviewRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, barcode: nextBarcode } : row))
    );
  };

  const handleEditRowName = (id: string, nextName: string) => {
    setPreviewRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, name: nextName } : row))
    );
  };

  const handleEditRowPrice = (id: string, nextRaw: string) => {
    const parsedNum = Number(nextRaw);
    const nextPrice = Number.isFinite(parsedNum) && parsedNum >= 0 ? parsedNum : 0;
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              price: nextPrice,
              missingPrice: nextRaw.trim() === '' ? row.missingPrice : false,
            }
          : row
      )
    );
  };

  const handleDeleteRow = (id: string) => {
    setPreviewRows((prev) => prev.filter((row) => row.id !== id));
  };

  const handleConfirm = () => {
    const cleaned = previewRows
      .map((row) => ({
        barcode: row.barcode.trim(),
        name: stripLeadingListMarkers(row.name).replace(/\s+/g, ' ').trim(),
        price: Math.max(0, Number(row.price) || 0),
      }))
      .filter((row) => row.name.length > 0);

    if (cleaned.length === 0) {
      setErrorMsg('ไม่มีรายการสินค้าที่พร้อมบันทึก กรุณาตรวจสอบชื่อสินค้าอีกครั้ง');
      return;
    }

    onConfirmSave({
      rows: cleaned,
      shelfLevel: targetLevel ? Number(targetLevel) : null,
      k1Door: targetK1Door,
      k1Tier: targetK1Tier,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#2d221b]/55"
      role="dialog"
      aria-modal="true"
      aria-label={`เพิ่มรวดเดียว (วางข้อความ) เชลฟ์ ${zoneCode}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-[#FAF6F0] border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#287d5b]">
              <Zap className="w-3.5 h-3.5 text-[#D96B43]" />
              <span>โหมดพนักงาน · เพิ่มสินค้าแบบวางข้อความ</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#4a3a30] truncate mt-0.5">
              ⚡ เพิ่มรวดเดียว (วางข้อความ) — เชลฟ์ {zoneCode}
            </h3>
            <p className="text-xs text-[#7a6252] truncate">
              {isK1
                ? 'K1 - ตู้แช่เครื่องดื่ม · ระบบกำหนดเชลฟ์ K1 ให้อัตโนมัติ'
                : `${shelfName || `เชลฟ์ ${zoneCode}`} · ระบบกำหนดเชลฟ์ ${zoneCode} ให้อัตโนมัติ`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างเพิ่มรวดเดียว"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll p-4 sm:p-5 space-y-4">
          {/* Input Section */}
          <div className="p-4 rounded-2xl bg-white border border-[#e7d7c3] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="quick-paste-textarea"
                className="text-sm font-bold text-[#4a3a30]"
              >
                วางรายชื่อสินค้าทีละบรรทัด (รองรับปนกันทั้งมีและไม่มีบาร์โค้ด 8–13 หลัก)
              </label>
              <span className="text-[11px] font-semibold text-[#7a6252]">
                รองรับทั้งมีและไม่มีคำว่า &quot;บาท&quot; หรือคั่นด้วย |
              </span>
            </div>

            <textarea
              id="quick-paste-textarea"
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              rows={6}
              placeholder={SAMPLE_PLACEHOLDER}
              className="w-full p-3.5 rounded-2xl border-2 border-[#dccab5] bg-[#FAF6F0] text-sm leading-relaxed text-[#4a3a30] placeholder:text-[#a28a79] focus:outline-none focus:border-[#5FB894] focus:bg-white transition-colors"
            />

            {/* Optional Shelf Position Defaults */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b4f3f]">
                {isK1 ? (
                  <>
                    <span className="font-bold">ตำแหน่งในตู้ K1:</span>
                    <select
                      value={String(targetK1Door)}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTargetK1Door(v === '2' ? 2 : v === '3' ? 3 : 1);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                      aria-label="เลือกบานประตูตู้แช่ K1"
                    >
                      {K1_DOORS.map((d) => (
                        <option key={d.door} value={String(d.door)}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={String(targetK1Tier)}
                      onChange={(e) => {
                        const n = Math.min(5, Math.max(1, Number(e.target.value) || 1)) as K1TierNumber;
                        setTargetK1Tier(n);
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                      aria-label="เลือกชั้นในตู้แช่ K1"
                    >
                      {K1_TIERS.map((tier) => (
                        <option key={tier} value={String(tier)}>
                          ชั้น {tier}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <>
                    <span className="font-bold">ชั้นที่วาง (ไม่บังคับ):</span>
                    <select
                      value={targetLevel}
                      onChange={(e) => setTargetLevel(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-xs font-bold text-[#4a3a30] focus:outline-none focus:border-[#5FB894]"
                      aria-label="เลือกชั้นที่วาง"
                    >
                      <option value="">ไม่ระบุชั้น</option>
                      <option value="1">ชั้น 1 (บนสุด)</option>
                      <option value="2">ชั้น 2</option>
                      <option value="3">ชั้น 3</option>
                      <option value="4">ชั้น 4 (ล่างสุด)</option>
                    </select>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {rawText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawText('');
                      setPreviewRows([]);
                      setHasChecked(false);
                      setSkippedCount(0);
                      setErrorMsg(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-xs font-bold text-[#6b4f3f] hover:border-[#D96B43] cursor-pointer"
                  >
                    ล้างข้อความ
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheckLines}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D96B43] text-white text-xs sm:text-sm font-extrabold hover:brightness-95 active:scale-[0.98] transition cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  ตรวจสอบรายการ
                </button>
              </div>
            </div>

            <div className="text-[11px] text-[#8a7160]">
              รูปภาพจะเว้นว่างไว้เป็นค่าเริ่มต้น (อัปโหลดเพิ่มทีหลังได้) · บรรทัดที่ไม่มีบาร์โค้ดจะเว้นช่องบาร์โค้ดว่างไว้ · กำหนดเชลฟ์ {zoneCode} อัตโนมัติ
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-[#fff2f0] border border-[#ebb8b2] text-xs font-bold text-[#c9413b]">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Preview Table */}
          {hasChecked && previewRows.length > 0 && (
            <div className="rounded-2xl bg-white border-2 border-[#5FB894] overflow-hidden">
              <div className="px-4 py-3 bg-[#eef9f3] border-b border-[#cde8dc] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-[#1f6b4e] tabular-nums">
                    ตารางตรวจสอบรายการ ({validRowCount} รายการที่จะบันทึกเข้าเชลฟ์ {zoneCode})
                  </div>
                  <div className="text-[11px] text-[#3c7b61]">
                    สามารถแก้ไขบาร์โค้ด ชื่อสินค้า ราคาขาย หรือกดลบแถวที่ไม่ต้องการได้ก่อนกดยืนยัน
                    {skippedCount > 0 ? ` · ข้ามบรรทัดที่ไม่มีชื่อสินค้า ${skippedCount} บรรทัด` : ''}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto max-h-72 overflow-y-auto kk-scroll">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="bg-[#FAF6F0] border-b border-[#eadbc8] text-xs font-bold text-[#6b4f3f]">
                      <th className="py-2.5 px-2.5 w-10 text-center">#</th>
                      <th className="py-2.5 px-2.5 w-40">บาร์โค้ด</th>
                      <th className="py-2.5 px-2.5">ชื่อสินค้า</th>
                      <th className="py-2.5 px-2.5 w-28 text-right">ราคาขาย</th>
                      <th className="py-2.5 px-2.5 w-12 text-center">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1e6d8] text-sm">
                    {previewRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className={row.missingPrice ? 'bg-[#fffaf3]' : 'bg-white'}
                      >
                        <td className="py-2 px-2.5 text-center text-xs font-bold text-[#8a7160] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="text"
                            value={row.barcode}
                            onChange={(e) => handleEditRowBarcode(row.id, e.target.value)}
                            placeholder="-"
                            aria-label={`บาร์โค้ดของ ${row.name || `แถวที่ ${idx + 1}`}`}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#e7d7c3] bg-[#FAF6F0] focus:bg-white focus:border-[#5FB894] focus:outline-none text-xs font-mono tabular-nums text-[#5c4639]"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) => handleEditRowName(row.id, e.target.value)}
                            placeholder="ระบุชื่อสินค้า..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#e7d7c3] bg-[#FAF6F0] focus:bg-white focus:border-[#5FB894] focus:outline-none font-semibold text-[#4a3a30]"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={row.price}
                            onChange={(e) => handleEditRowPrice(row.id, e.target.value)}
                            aria-label={`ราคาขายของ ${row.name || `แถวที่ ${idx + 1}`}`}
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-right font-extrabold tabular-nums focus:outline-none focus:border-[#5FB894] ${
                              row.missingPrice
                                ? 'border-[#e8a86b] bg-[#fff5e8] text-[#b85a1c]'
                                : 'border-[#e7d7c3] bg-[#FAF6F0] text-[#D96B43]'
                            }`}
                          />
                          {row.missingPrice && (
                            <div className="text-[10px] font-bold text-[#b85a1c] text-right mt-0.5">
                              ไม่พบตัวเลขราคา
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="p-1.5 rounded-lg text-[#9c8473] hover:text-[#d94848] hover:bg-[#fff1f1] cursor-pointer"
                            aria-label={`ลบแถว ${row.name || idx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Confirm Bar */}
        <div className="px-5 py-3.5 bg-white border-t border-[#eadbc8] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#dccab5] text-xs sm:text-sm font-bold text-[#6b4f3f] hover:bg-[#f2e8dc] cursor-pointer"
          >
            ยกเลิก
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!hasChecked || validRowCount === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#5FB894] text-white text-xs sm:text-sm font-extrabold hover:brightness-95 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition shadow-sm cursor-pointer"
          >
            <span>✅ ยืนยันบันทึกทั้งหมดลงเชลฟ์นี้</span>
            {hasChecked && validRowCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[11px] tabular-nums">
                {validRowCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
