import { Footprints, KeyRound } from 'lucide-react';

interface RoleSelectionModalProps {
  open: boolean;
  onSelectCustomer: () => void;
  onSelectStaff: () => void;
}

export function RoleSelectionModal({
  open,
  onSelectCustomer,
  onSelectStaff,
}: RoleSelectionModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="เลือกบทบาท"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2e231c]/20"
    >
      <div className="w-full max-w-[340px] rounded-3xl bg-[#FAF6F0]/92 border-2 border-[#D8B899] shadow-[0_16px_44px_rgba(45,30,20,0.22)] p-4">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onSelectCustomer}
            className="min-h-[88px] px-4 py-4 rounded-2xl bg-[#5FB894] hover:bg-[#52a683] active:scale-[0.97] text-white border-2 border-[#479977] shadow-sm transition flex flex-col items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#479977]"
          >
            <Footprints className="w-6 h-6 shrink-0" />
            <span className="text-lg font-bold whitespace-nowrap">ลูกค้า</span>
          </button>

          <button
            type="button"
            onClick={onSelectStaff}
            className="min-h-[88px] px-4 py-4 rounded-2xl bg-white hover:bg-[#fff5ef] active:scale-[0.97] text-[#4a3a30] border-2 border-[#D96B43] shadow-sm transition flex flex-col items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D96B43]"
          >
            <KeyRound className="w-6 h-6 text-[#D96B43] shrink-0" />
            <span className="text-lg font-bold whitespace-nowrap">พนักงาน</span>
          </button>
        </div>
      </div>
    </div>
  );
}
