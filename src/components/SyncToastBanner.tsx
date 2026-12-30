import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type { SyncToastPayload } from '../lib/supabaseShopSync';

interface SyncToastBannerProps {
  toast: SyncToastPayload | null;
  onDismiss: () => void;
}

export function SyncToastBanner({ toast, onDismiss }: SyncToastBannerProps) {
  if (!toast) return null;

  const isLoading = toast.kind === 'loading';
  const isSuccess = toast.kind === 'success';
  const isError = toast.kind === 'error';

  return (
    <div
      className="fixed top-16 sm:top-4 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] sm:max-w-md pointer-events-auto kk-no-print"
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <div
        className={`flex items-start gap-2.5 px-4 py-2.5 rounded-2xl border-2 shadow-lg text-sm font-bold ${
          isLoading
            ? 'bg-[#FAF6F0] border-[#D8B899] text-[#4a3a30]'
            : isSuccess
            ? 'bg-[#eef9f3] border-[#5FB894] text-[#1f6b4e]'
            : 'bg-[#fff2f0] border-[#e06d5b] text-[#a32b1c]'
        }`}
      >
        <span className="mt-0.5 shrink-0" aria-hidden="true">
          {isLoading && <Loader2 className="w-4 h-4 animate-spin text-[#D96B43]" />}
          {isSuccess && <CheckCircle2 className="w-4 h-4 text-[#5FB894]" />}
          {isError && <AlertCircle className="w-4 h-4 text-[#d9483b]" />}
        </span>

        <div className="min-w-0 flex-1 leading-snug">
          <div>{toast.message}</div>
          {toast.detail && (
            <div className="text-xs font-medium opacity-85 mt-0.5 break-words">
              {toast.detail}
            </div>
          )}
        </div>

        {!isLoading && (
          <button
            type="button"
            onClick={onDismiss}
            className="p-0.5 rounded-lg opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
