import { useEffect, useRef, useState } from 'react';
import { MapPin, MessageCircle, Send, Sparkles, Store, X } from 'lucide-react';
import type { ShopItem, ShopProduct } from '../shop3d/createShopEngine';
import {
  ASSISTANT_QUICK_CHIPS,
  ASSISTANT_WELCOME_MESSAGE,
  type AssistantProductMatch,
  type AssistantQuickChip,
  type AssistantShelfMatch,
  generateAssistantReply,
  getQuickChipReply,
} from '../shop3d/shopAssistant';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  productMatches?: AssistantProductMatch[];
  shelfMatches?: AssistantShelfMatch[];
}

interface ShopAssistantModalProps {
  open: boolean;
  items: ShopItem[];
  products: ShopProduct[];
  onNavigateToShelf: (target: { zone: string; category?: string; productId?: string }) => void;
  onClose: () => void;
}

export function ShopAssistantModal({
  open,
  items,
  products,
  onNavigateToShelf,
  onClose,
}: ShopAssistantModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      sender: 'assistant',
      text: ASSISTANT_WELCOME_MESSAGE,
    },
  ]);
  const [inputText, setInputText] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, messages]);

  if (!open) return null;

  const appendExchange = (userText: string, reply: ReturnType<typeof generateAssistantReply>) => {
    const now = Date.now().toString(36);
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}-${Math.random().toString(36).slice(2, 5)}`, sender: 'user', text: userText },
      {
        id: `a-${now}-${Math.random().toString(36).slice(2, 5)}`,
        sender: 'assistant',
        text: reply.text,
        productMatches: reply.productMatches,
        shelfMatches: reply.shelfMatches,
      },
    ]);
  };

  const handleQuickChip = (chip: AssistantQuickChip) => {
    const reply = getQuickChipReply(chip.id);
    appendExchange(chip.label, reply);
  };

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    const reply = generateAssistantReply(trimmed, items, products);
    appendExchange(trimmed, reply);
    setInputText('');
    inputRef.current?.focus();
  };

  const handleGoToShelf = (target: { zone: string; category?: string; productId?: string }) => {
    onClose();
    onNavigateToShelf(target);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end p-0 sm:p-4 bg-[#2d221b]/45 kk-no-print"
      role="dialog"
      aria-modal="true"
      aria-label="ผู้ช่วยพนักงานตอบคำถามลูกค้าอัตโนมัติ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:w-[410px] h-[84vh] sm:h-[min(640px,88vh)] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FAF6F0] border-t-4 sm:border-4 border-[#5FB894] shadow-2xl text-[#4a3a30] overflow-hidden">
        {/* Pastel Header */}
        <div className="px-4 py-3.5 bg-white border-b border-[#eadbc8] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#eaf8f1] border-2 border-[#bce3d1] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-[#287d5b]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-extrabold text-[#4a3a30] truncate">
                  น้องผู้ช่วยร้าน kookkikminimart
                </h2>
                <Sparkles className="w-3.5 h-3.5 text-[#D96B43] shrink-0" />
              </div>
              <p className="text-[11px] font-semibold text-[#5FB894] truncate">
                ตอบคำถามอัตโนมัติ · ค้นหาสินค้าและเชลฟ์ได้ทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#e2d2be] bg-[#FAF6F0] flex items-center justify-center text-[#6b4f3f] hover:bg-[#efe5d8] shrink-0 cursor-pointer"
            aria-label="ปิดหน้าต่างแชทผู้ช่วยร้าน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 min-h-0 overflow-y-auto kk-scroll px-4 py-3.5 space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line shadow-2xs ${
                  msg.sender === 'user'
                    ? 'bg-[#5FB894] text-white rounded-br-md font-semibold'
                    : 'bg-white border border-[#eadbc8] text-[#4a3a30] rounded-bl-md'
                }`}
              >
                {msg.text}

                {/* Matched Products with "พาไปดูเชลฟ์นี้" CTA */}
                {msg.productMatches && msg.productMatches.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {msg.productMatches.map((m) => (
                      <div
                        key={`${msg.id}-${m.productId}`}
                        className="p-2.5 rounded-xl bg-[#FAF6F0] border border-[#e2d2be] flex flex-col gap-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#4a3a30] leading-snug">
                              {m.name}
                            </div>
                            <div className="text-[11px] font-semibold text-[#7a6252] flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-[#5FB894] shrink-0" />
                              <span className="truncate">{m.locationNote}</span>
                            </div>
                          </div>
                          <div className="text-sm font-extrabold text-[#D96B43] tabular-nums whitespace-nowrap shrink-0">
                            {m.price.toLocaleString('th-TH')} บาท
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleGoToShelf({
                              zone: m.zone,
                              category: m.category,
                              productId: m.productId,
                            })
                          }
                          className="w-full py-1.5 px-3 rounded-lg bg-[#5FB894] text-white text-xs font-extrabold hover:brightness-95 active:scale-[0.98] transition cursor-pointer"
                        >
                          พาไปดูเชลฟ์นี้ ({m.zone}) →
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Matched Shelves with "พาไปดูเชลฟ์นี้" CTA */}
                {msg.shelfMatches && msg.shelfMatches.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {msg.shelfMatches.map((s) => (
                      <div
                        key={`${msg.id}-shelf-${s.zone}`}
                        className="p-2.5 rounded-xl bg-[#FAF6F0] border border-[#e2d2be] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#4a3a30] truncate">
                            เชลฟ์ {s.zone} · {s.shelfName}
                          </div>
                          <div className="text-[11px] text-[#7a6252] tabular-nums">
                            {s.productCount} รายการ
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleGoToShelf({ zone: s.zone, category: s.category })}
                          className="px-3 py-1.5 rounded-lg bg-[#5FB894] text-white text-xs font-extrabold hover:brightness-95 active:scale-[0.98] transition whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          พาไปดูเชลฟ์นี้ →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={listEndRef} />
        </div>

        {/* Quick Reply Chips */}
        <div className="px-3.5 py-2.5 bg-[#f5ede3] border-t border-[#eadbc8] shrink-0">
          <div className="text-[11px] font-bold text-[#7a6252] mb-1.5 flex items-center gap-1">
            <MessageCircle className="w-3 h-3 text-[#5FB894]" />
            <span>เลือกคำถามด่วน</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ASSISTANT_QUICK_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleQuickChip(chip)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-[#dccab5] hover:border-[#5FB894] hover:bg-[#eef9f3] text-[11px] sm:text-xs font-bold text-[#4a3a30] active:scale-[0.98] transition cursor-pointer text-left"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Free-Text Input Bar */}
        <div className="px-3.5 py-3 bg-white border-t border-[#eadbc8] flex items-center gap-2 shrink-0">
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend();
            }}
            placeholder='พิมพ์ชื่อสินค้า เช่น "มาม่า", "โค้ก", "น้ำเปล่า"...'
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#dccab5] bg-[#FAF6F0] text-sm text-[#4a3a30] placeholder:text-[#9c8473] focus:outline-none focus:border-[#5FB894] focus:bg-white"
            aria-label="พิมพ์คำถามหรือชื่อสินค้าที่ต้องการหา"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!inputText.trim()}
            className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-[#D96B43] text-white flex items-center justify-center hover:brightness-95 active:scale-95 disabled:opacity-45 transition shrink-0 cursor-pointer"
            aria-label="ส่งข้อความ"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
