import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Member,
  MemberCardStyle,
  MemberStoreState,
  generateMemberNo,
  loadMemberStore,
  saveMemberStore,
} from './member/memberStore';
import { ChibiPortrait } from './components/ChibiPortrait';
import { MemberModal } from './components/MemberModal';
import { ShelfHoverCard } from './components/ShelfHoverCard';
import { StaffPinModal } from './components/StaffPinModal';
import {
  HoveredShelfInfo,
  ShopEngineController,
  ShopProduct,
  createShopEngine,
} from './shop3d/createShopEngine';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const dlgRef = useRef<HTMLDialogElement | null>(null);
  const penBtnRef = useRef<HTMLButtonElement | null>(null);
  const hxBtnRef = useRef<HTMLButtonElement | null>(null);
  const hzBtnRef = useRef<HTMLButtonElement | null>(null);
  const doorBtnRef = useRef<HTMLButtonElement | null>(null);
  const homeBtnRef = useRef<HTMLButtonElement | null>(null);
  const modeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dayBtnRef = useRef<HTMLButtonElement | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  const engineRef = useRef<ShopEngineController | null>(null);

  const [memberStore, setMemberStore] = useState<MemberStoreState>(() => loadMemberStore());
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [staffPinModalOpen, setStaffPinModalOpen] = useState(false);
  const [stockUnlocked, setStockUnlocked] = useState(false);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [webglError, setWebglError] = useState(false);
  const [hoveredShelf, setHoveredShelf] = useState<HoveredShelfInfo | null>(null);

  const memberStoreRef = useRef(memberStore);
  memberStoreRef.current = memberStore;

  const memberModalOpenRef = useRef(memberModalOpen);
  memberModalOpenRef.current = memberModalOpen;

  const staffPinModalOpenRef = useRef(staffPinModalOpen);
  staffPinModalOpenRef.current = staffPinModalOpen;

  const updateMemberStore = useCallback((updater: (prev: MemberStoreState) => MemberStoreState) => {
    setMemberStore((prev) => {
      const next = updater(prev);
      saveMemberStore(next);
      return next;
    });
  }, []);

  const currentMember: Member | null = useMemo(
    () => memberStore.list.find((m) => m.pin === memberStore.cur) || null,
    [memberStore]
  );

  const handleToggleFav = useCallback(
    (productId: string) => {
      updateMemberStore((prev) => {
        if (!prev.cur) return prev;
        return {
          ...prev,
          list: prev.list.map((m) => {
            if (m.pin !== prev.cur) return m;
            const exists = m.favs.includes(productId);
            return {
              ...m,
              favs: exists ? m.favs.filter((id) => id !== productId) : [...m.favs, productId],
            };
          }),
        };
      });
    },
    [updateMemberStore]
  );

  useEffect(() => {
    if (
      !containerRef.current ||
      !barRef.current ||
      !dlgRef.current ||
      !penBtnRef.current ||
      !hxBtnRef.current ||
      !hzBtnRef.current ||
      !doorBtnRef.current ||
      !homeBtnRef.current ||
      !modeBtnRef.current ||
      !dayBtnRef.current ||
      !addBtnRef.current ||
      !settingsBtnRef.current
    ) {
      return;
    }

    const engine = createShopEngine({
      container: containerRef.current,
      barEl: barRef.current,
      dlgEl: dlgRef.current,
      penBtn: penBtnRef.current,
      hxBtn: hxBtnRef.current,
      hzBtn: hzBtnRef.current,
      doorBtn: doorBtnRef.current,
      homeBtn: homeBtnRef.current,
      modeBtn: modeBtnRef.current,
      dayBtn: dayBtnRef.current,
      addBtn: addBtnRef.current,
      settingsBtn: settingsBtnRef.current,
      isExternalModalOpen: () => memberModalOpenRef.current || staffPinModalOpenRef.current,
      getCurrentMemberFavs: () => {
        const cur = memberStoreRef.current.cur;
        if (!cur) return null;
        const found = memberStoreRef.current.list.find((m) => m.pin === cur);
        return found ? found.favs : null;
      },
      onToggleMemberFav: handleToggleFav,
      onProductsChanged: () => {
        if (engineRef.current) {
          setProducts(engineRef.current.getProducts());
        }
      },
      onHoverShelf: (info) => {
        setHoveredShelf(info);
      },
      onRequestStaffPin: () => {
        setHoveredShelf(null);
        setStaffPinModalOpen(true);
      },
      onStockLockChanged: (unlocked) => {
        setStockUnlocked(unlocked);
      },
    });

    engineRef.current = engine;
    if (!engine.isWebGLAvailable()) {
      setWebglError(true);
    } else {
      setProducts(engine.getProducts());
      // Sync initial logged-in member's 3D chibi avatar into the shop immediately
      const cur = memberStoreRef.current.cur;
      const active = cur ? memberStoreRef.current.list.find((m) => m.pin === cur) || null : null;
      engine.syncMemberAvatar(active ? { name: active.name, appearance: active.card.avatar } : null);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [handleToggleFav]);

  // Automatically sync logged-in member's 3D chibi outfit into the walking 3D shop character
  useEffect(() => {
    if (!engineRef.current) return;
    if (currentMember) {
      engineRef.current.syncMemberAvatar({
        name: currentMember.name,
        appearance: currentMember.card.avatar,
      });
    } else {
      engineRef.current.syncMemberAvatar(null);
    }
  }, [currentMember]);

  const handleOpenMemberModal = () => {
    setHoveredShelf(null);
    setStaffPinModalOpen(false);
    engineRef.current?.closeNativeDialog();
    if (engineRef.current) {
      setProducts(engineRef.current.getProducts());
    }
    setMemberModalOpen(true);
  };

  const handleStockButtonClick = () => {
    setHoveredShelf(null);
    engineRef.current?.closeNativeDialog();
    if (stockUnlocked) {
      engineRef.current?.focusStockRoom();
    } else {
      setStaffPinModalOpen(true);
    }
  };

  const handleStaffPinSuccess = () => {
    setStaffPinModalOpen(false);
    engineRef.current?.unlockStockRoom();
  };

  const handleLockStockRoom = () => {
    engineRef.current?.lockStockRoom();
  };

  const handleLogin = (pin: string): string | null => {
    if (!/^\d{4}$/.test(pin)) return 'กรอกตัวเลขให้ครบ 4 หลัก';
    const found = memberStore.list.find((m) => m.pin === pin);
    if (!found) return 'ไม่พบรหัสนี้ ลองใหม่หรือสมัครสมาชิก';
    updateMemberStore((prev) => ({ ...prev, cur: pin }));
    return null;
  };

  const handleSignup = (payload: {
    name: string;
    pin: string;
    card: MemberCardStyle;
  }): string | null => {
    if (!/^\d{4}$/.test(payload.pin)) return 'กรอกตัวเลขให้ครบ 4 หลัก';
    if (!payload.name) return 'กรอกชื่อเล่นก่อน';
    if (memberStore.list.some((m) => m.pin === payload.pin)) {
      return 'รหัสนี้มีคนใช้แล้ว ลองรหัสอื่น';
    }
    const newMember: Member = {
      name: payload.name,
      pin: payload.pin,
      memberNo: generateMemberNo(memberStore.list.length),
      joinedAt: new Date().toISOString(),
      favs: [],
      card: {
        ...payload.card,
        avatar: { ...payload.card.avatar },
        stickers: payload.card.stickers.map((s) => ({ ...s })),
      },
    };
    updateMemberStore((prev) => ({
      list: [...prev.list, newMember],
      cur: payload.pin,
    }));
    return null;
  };

  const handleUpdateProfile = (payload: { name: string; card: MemberCardStyle }) => {
    updateMemberStore((prev) => {
      if (!prev.cur) return prev;
      return {
        ...prev,
        list: prev.list.map((m) =>
          m.pin === prev.cur
            ? {
                ...m,
                name: payload.name,
                card: {
                  ...payload.card,
                  avatar: { ...payload.card.avatar },
                  stickers: payload.card.stickers.map((s) => ({ ...s })),
                },
              }
            : m
        ),
      };
    });
  };

  const handleLogout = () => {
    updateMemberStore((prev) => ({ ...prev, cur: null }));
  };

  const handleGoToZone = (zoneCode: string) => {
    engineRef.current?.goToZone(zoneCode);
  };

  const handleFocusMyAvatar = () => {
    engineRef.current?.focusMemberAvatar();
  };

  return (
    <div ref={containerRef} className="kk-root relative w-full h-full overflow-hidden">
      {webglError && (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-[#FAF6F0] text-[#4a3a30]">
          <div className="max-w-sm text-center space-y-2 p-6 rounded-3xl border-4 border-[#5FB894] bg-white">
            <h1 className="text-lg font-bold">kookkikminimart 3D</h1>
            <p className="text-sm text-[#6b4f3f]">
              อุปกรณ์นี้ไม่รองรับการแสดงผล 3D WebGL แต่คุณยังสามารถใช้งานบัตรสมาชิกได้จากปุ่มด้านบน
            </p>
          </div>
        </div>
      )}

      {/* Top-right toolbar: customers see only navigation & member card signup; all settings unlock via the back stock door */}
      <div id="bar" ref={barRef}>
        <button
          id="door"
          ref={doorBtnRef}
          type="button"
          className="bg-[#2eb86b]! border-[#219453]! text-white! font-bold"
          aria-label="เข้าร้าน (IN)"
        >
          IN
        </button>
        <button
          id="home"
          ref={homeBtnRef}
          type="button"
          className="bg-[#e03e3e]! border-[#b82828]! text-white! font-bold"
          aria-label="ออกจากร้าน / ดูทั้งร้าน (OUT)"
        >
          OUT
        </button>
        <button
          id="member-btn"
          type="button"
          onClick={handleOpenMemberModal}
          className={currentMember ? 'border-[#5FB894]!' : ''}
          aria-label={
            currentMember ? `บัตรสมาชิกคุณ ${currentMember.name}` : 'เข้าสู่ระบบ / สมัครสมาชิก'
          }
        >
          {currentMember ? (
            <>
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#FAF6F0] border border-[#5FB894] overflow-hidden shrink-0">
                <ChibiPortrait
                  appearance={currentMember.card.avatar}
                  className="w-6 h-6 scale-125"
                />
              </span>
              <span>{currentMember.name}</span>
            </>
          ) : (
            '🪪 สมาชิก / บัตรสมาชิก'
          )}
        </button>

        {/* Staff-only store settings & stock controls (hidden until unlocked at the back stock door) */}
        <div className={stockUnlocked ? 'contents' : 'hidden'}>
          <button id="mode" ref={modeBtnRef} type="button">
            🛠️ จัดร้าน
          </button>
          <button id="add" ref={addBtnRef} type="button" hidden>
            + เพิ่มของ
          </button>
          <button id="day" ref={dayBtnRef} type="button" aria-label="กลางวัน/กลางคืน">
            🌙
          </button>
          <button id="settings" ref={settingsBtnRef} type="button" aria-label="ตั้งค่า">
            ⚙️
          </button>
          <button
            id="stock-btn"
            type="button"
            onClick={handleStockButtonClick}
            className="border-[#5FB894]!"
            aria-label="เข้าชมห้องสต็อคสินค้า"
          >
            📦 ห้องสต็อค
          </button>
          <button
            id="stock-lock-btn"
            type="button"
            onClick={handleLockStockRoom}
            className="border-[#D96B43]!"
            aria-label="ล็อกประตูห้องสต็อค"
          >
            🔒 ล็อกสต็อค
          </button>
        </div>
      </div>

      {/* Exact preserved 3D edit handles */}
      <button id="pen" ref={penBtnRef} type="button" aria-label="แก้ไข">
        ✏️
      </button>
      <button className="h" id="hx" ref={hxBtnRef} type="button" aria-label="ยืดกว้าง">
        ↔
      </button>
      <button className="h" id="hz" ref={hzBtnRef} type="button" aria-label="ยืดลึก">
        ↕
      </button>

      {/* Instant hover / touch shelf detail preview card */}
      <ShelfHoverCard info={memberModalOpen || staffPinModalOpen ? null : hoveredShelf} />

      {/* Native dialog for shelves, furniture editor, add item, and festival settings */}
      <dialog id="dlg" ref={dlgRef} />

      {/* Staff-only 6-digit PIN modal for Backroom Stock Area */}
      <StaffPinModal
        open={staffPinModalOpen}
        onClose={() => setStaffPinModalOpen(false)}
        onSuccess={handleStaffPinSuccess}
      />

      {/* Digital Member Card & 4-digit PIN Member Modal */}
      <MemberModal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        members={memberStore.list}
        currentMember={currentMember}
        products={products}
        onLogin={handleLogin}
        onSignup={handleSignup}
        onUpdateProfile={handleUpdateProfile}
        onRemoveFav={handleToggleFav}
        onLogout={handleLogout}
        onGoToZone={handleGoToZone}
        onFocusMyAvatar={handleFocusMyAvatar}
      />
    </div>
  );
}
