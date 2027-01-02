import { Suspense, lazy, type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Member,
  MemberCardStyle,
  MemberStoreState,
  generateMemberNo,
  loadMemberStore,
  saveMemberStore,
} from './member/memberStore';
import { CartModal } from './components/CartModal';
import { ChibiPortrait } from './components/ChibiPortrait';
import { CustomerShelfModal } from './components/CustomerShelfModal';
import { GachaponModal } from './components/GachaponModal';
import { MemberHouseView } from './components/MemberHouseView';
import { MemberModal } from './components/MemberModal';
import { MyHouseModal } from './components/MyHouseModal';
import type { ChibiAppearance } from './shop3d/chibiModel';
import { ShelfHoverCard } from './components/ShelfHoverCard';
import type { ShelfQrMode } from './components/ShelfQrPortal';
import { SearchNavigationTarget, ShopSearchBar } from './components/ShopSearchBar';
import { ShopAssistantModal } from './components/ShopAssistantModal';
import {
  PickingListDrawer,
  type QuickAddBalloonProductInput,
} from './components/PickingListDrawer';
import { StaffPinModal } from './components/StaffPinModal';
import { SyncToastBanner } from './components/SyncToastBanner';
import { WalkModeHud } from './components/WalkModeHud';
import { RoleSelectionModal } from './components/RoleSelectionModal';

import {
  DressUpItemMeta,
  EquippedDressUp,
  fetchMemberGachaponFromSupabase,
  saveMemberGachaponToSupabase,
} from './member/gachaponStore';
import {
  HouseFurnitureId,
  HouseFurnitureMeta,
  HouseRoomId,
  clearRememberedReferral,
  computeUnlockedRooms,
  creditReferralInviterInSupabase,
  fetchMemberHouseFromSupabase,
  generateReferralCode,
  getHouseRoomMeta,
  readAndRememberReferralFromUrl,
  sanitizeFurnitureList,
  sanitizeReferralCode,
  saveMemberHouseToSupabase,
} from './member/houseStore';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const delays = [400, 1000, 2000];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < delays.length) {
          await new Promise((resolve) => window.setTimeout(resolve, delays[attempt]));
        }
      }
    }
    throw lastError;
  });
}

const PaymentQrModal = lazyWithRetry(() =>
  import('./components/PaymentQrModal').then((m) => ({ default: m.PaymentQrModal }))
);
const QrHangTagPrintModal = lazyWithRetry(() =>
  import('./components/QrHangTagPrintModal').then((m) => ({ default: m.QrHangTagPrintModal }))
);
const ShelfQrPortal = lazyWithRetry(() =>
  import('./components/ShelfQrPortal').then((m) => ({ default: m.ShelfQrPortal }))
);
const ShopSpreadsheetModal = lazyWithRetry(() =>
  import('./components/ShopSpreadsheetModal').then((m) => ({ default: m.ShopSpreadsheetModal }))
);
const StaffShelfPdfModal = lazyWithRetry(() =>
  import('./components/StaffShelfPdfModal').then((m) => ({ default: m.StaffShelfPdfModal }))
);
const StockRoomShelfModal = lazyWithRetry(() =>
  import('./components/StockRoomShelfModal').then((m) => ({ default: m.StockRoomShelfModal }))
);
const ResetProductsModal = lazyWithRetry(() =>
  import('./components/ResetProductsModal').then((m) => ({ default: m.ResetProductsModal }))
);
import type { BulkDeleteProductsRequest } from './components/ResetProductsModal';
import {
  SyncToastPayload,
  deleteProductsFromSupabase,
  fetchAndBootstrapSupabase,
  fetchCategoriesFromSupabase,
  fetchLayoutItemsFromSupabase,
  fetchProductsFromSupabase,
  fetchSettingsFromSupabase,
  formatSupabaseError,
  subscribeShopRealtime,
  syncCategoriesToSupabase,
  syncLayoutItemsToSupabase,
  syncProductsToSupabase,
  syncSettingsToSupabase,
  unsubscribeShopRealtime,
  upsertSingleProductToSupabase,
} from './lib/supabaseShopSync';
import {
  CartItem,
  ShopSettingsState,
  loadCart,
  loadShelfCategoriesMap,
  loadShopSettings,
  saveCart,
  saveShelfCategoriesMap,
} from './shop3d/catalogStore';
import {
  FocusedObjectInfo,
  HoveredShelfInfo,
  OpenShelfPayload,
  ShopEngineController,
  ShopItem,
  ShopProduct,
  ShopViewMode,
  WalkDirection,
  createShopEngine,
} from './shop3d/createShopEngine';
import type { K1DoorNumber } from './shop3d/k1FridgeProducts';

function readShelfParamFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('shelf');
  const clean = (raw || '').trim().toUpperCase();
  return clean || null;
}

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
  const staffBubbleBtnRef = useRef<HTMLButtonElement | null>(null);
  const npcGreetingElRef = useRef<HTMLDivElement | null>(null);

  const engineRef = useRef<ShopEngineController | null>(null);

  const [memberStore, setMemberStore] = useState<MemberStoreState>(() => loadMemberStore());
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [myHouseModalOpen, setMyHouseModalOpen] = useState(false);
  const [activeScene, setActiveScene] = useState<'shop' | 'house'>('shop');
  const [pendingRefCode, setPendingRefCode] = useState<string>(() => readAndRememberReferralFromUrl());
  const [gachaponOpen, setGachaponOpen] = useState(false);
  const [staffPinModalOpen, setStaffPinModalOpen] = useState(false);
  const [stockUnlocked, setStockUnlocked] = useState(false);
  const [stockRoomMode, setStockRoomMode] = useState(false);
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const ownerMenuRef = useRef<HTMLDivElement | null>(null);
  const [shopSettings, setShopSettings] = useState<ShopSettingsState>(() => loadShopSettings());

  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [customCategoriesMap, setCustomCategoriesMap] = useState<Record<string, string[]>>(() =>
    loadShelfCategoriesMap()
  );

  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [spreadsheetModalOpen, setSpreadsheetModalOpen] = useState(false);
  const [qrPrintModalOpen, setQrPrintModalOpen] = useState(false);
  const [qrPrintInitialTab, setQrPrintInitialTab] = useState<'shelf' | 'payment'>('shelf');
  const [staffPdfModalOpen, setStaffPdfModalOpen] = useState(false);
  const [resetProductsModal, setResetProductsModal] = useState<{
    open: boolean;
    initialShelfCode?: string;
    initialK1Door?: 'all' | 1 | 2 | 3;
  }>({ open: false });
  const [paymentQrModalOpen, setPaymentQrModalOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [storeMapOpen, setStoreMapOpen] = useState(false);
  const [searchBalloonState, setSearchBalloonState] = useState<{
    active: boolean;
    zones: string[];
  }>({ active: false, zones: [] });
  const [pickingZoneCode, setPickingZoneCode] = useState<string | null>(null);
  const [pickingSearchQuery, setPickingSearchQuery] = useState('');
  const [pickingCheckedIds, setPickingCheckedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('kkp-picking-checked-v1');
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  });
  const [qrShelfCode, setQrShelfCode] = useState<string | null>(() => readShelfParamFromUrl());
  const [qrShelfMode, setQrShelfMode] = useState<ShelfQrMode>('welcome');
  const [roleModalOpen, setRoleModalOpen] = useState<boolean>(() => {
    if (readShelfParamFromUrl()) return false;
    const initialMember =
      memberStore.cur && memberStore.list.some((m) => m.pin === memberStore.cur);
    return !initialMember;
  });
  const [pinOpenedFromRoleModal, setPinOpenedFromRoleModal] = useState(false);
  const [staffPinTarget, setStaffPinTarget] = useState<'backroom' | 'qrShelf'>('backroom');
  const [activeShelfPanel, setActiveShelfPanel] = useState<OpenShelfPayload | null>(null);

  const [webglError, setWebglError] = useState(false);
  const [hoveredShelf, setHoveredShelf] = useState<HoveredShelfInfo | null>(null);
  const [focusedObject, setFocusedObject] = useState<FocusedObjectInfo | null>(null);
  const [viewMode, setViewMode] = useState<ShopViewMode>('overview');
  const [walkHintVisible, setWalkHintVisible] = useState(false);
  const [nativeDialogOpen, setNativeDialogOpen] = useState(false);
  const [searchScannerOpen, setSearchScannerOpen] = useState(false);
  const walkHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    const syncOpen = () => setNativeDialogOpen(Boolean(dlg.open));
    syncOpen();
    const observer = new MutationObserver(syncOpen);
    observer.observe(dlg, { attributes: true, attributeFilter: ['open'] });
    dlg.addEventListener('close', syncOpen);
    return () => {
      observer.disconnect();
      dlg.removeEventListener('close', syncOpen);
    };
  }, []);
  const [fridgeDoors, setFridgeDoors] = useState<Record<K1DoorNumber, boolean>>({
    1: false,
    2: false,
    3: false,
  });
  const [syncToast, setSyncToast] = useState<SyncToastPayload | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const knownLayoutIdsRef = useRef<Set<string>>(new Set());
  const knownProductIdsRef = useRef<Set<string>>(new Set());
  const productSyncTimerRef = useRef<number | null>(null);
  const pendingProductsRef = useRef<ShopProduct[] | null>(null);
  const queuedProductsRef = useRef<ShopProduct[] | null>(null);
  const queuedLayoutRef = useRef<ShopItem[] | null>(null);
  const supabaseReadyRef = useRef(false);
  const inFlightWritesRef = useRef({
    layout: 0,
    products: 0,
    categories: 0,
    settings: 0,
  });
  const lastLocalWriteRef = useRef({
    layout: 0,
    products: 0,
    categories: 0,
    settings: 0,
  });
  const realtimeDebounceRef = useRef<{
    layout: number | null;
    products: number | null;
    categories: number | null;
    settings: number | null;
  }>({
    layout: null,
    products: null,
    categories: null,
    settings: null,
  });

  const showSyncToast = useCallback((payload: SyncToastPayload) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setSyncToast(payload);
    if (payload.kind === 'success') {
      toastTimerRef.current = window.setTimeout(() => {
        setSyncToast(null);
        toastTimerRef.current = null;
      }, 2800);
    } else if (payload.kind === 'error') {
      toastTimerRef.current = window.setTimeout(() => {
        setSyncToast(null);
        toastTimerRef.current = null;
      }, 7500);
    }
  }, []);

  const dismissSyncToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setSyncToast(null);
  }, []);

  const pushLayoutToSupabase = useCallback(
    async (nextItems: ShopItem[]) => {
      if (inFlightWritesRef.current.layout > 0) {
        queuedLayoutRef.current = nextItems;
        return;
      }

      let currentItems: ShopItem[] | null = nextItems;
      while (currentItems) {
        const snapshot = currentItems;
        currentItems = null;
        inFlightWritesRef.current.layout += 1;
        lastLocalWriteRef.current.layout = Date.now();
        showSyncToast({
          kind: 'loading',
          message: 'กำลังบันทึกผังร้าน 3D ขึ้น Supabase...',
        });
        try {
          knownLayoutIdsRef.current = await syncLayoutItemsToSupabase(
            snapshot,
            knownLayoutIdsRef.current
          );
          lastLocalWriteRef.current.layout = Date.now();
          supabaseReadyRef.current = true;
          showSyncToast({
            kind: 'success',
            message: 'อัปเดตผังร้าน 3D บน Supabase สำเร็จ',
          });
        } catch (err) {
          showSyncToast({
            kind: 'error',
            message: 'บันทึกผังร้าน 3D ขึ้น Supabase ไม่สำเร็จ',
            detail: formatSupabaseError(err),
          });
        } finally {
          inFlightWritesRef.current.layout = Math.max(0, inFlightWritesRef.current.layout - 1);
        }

        if (queuedLayoutRef.current) {
          currentItems = queuedLayoutRef.current;
          queuedLayoutRef.current = null;
        }
      }
    },
    [showSyncToast]
  );

  const flushProductsToSupabase = useCallback(
    async (nextProducts: ShopProduct[]) => {
      if (inFlightWritesRef.current.products > 0) {
        queuedProductsRef.current = nextProducts;
        return;
      }

      let currentProducts: ShopProduct[] | null = nextProducts;
      while (currentProducts) {
        const snapshot = currentProducts;
        currentProducts = null;
        inFlightWritesRef.current.products += 1;
        lastLocalWriteRef.current.products = Date.now();
        showSyncToast({
          kind: 'loading',
          message: 'กำลังบันทึกข้อมูลสินค้าและสต็อกขึ้น Supabase...',
        });
        try {
          knownProductIdsRef.current = await syncProductsToSupabase(
            snapshot,
            knownProductIdsRef.current
          );
          lastLocalWriteRef.current.products = Date.now();
          supabaseReadyRef.current = true;
          showSyncToast({
            kind: 'success',
            message: 'บันทึกข้อมูลสินค้าขึ้น Supabase สำเร็จ',
          });
        } catch (err) {
          showSyncToast({
            kind: 'error',
            message: 'บันทึกข้อมูลสินค้าขึ้น Supabase ไม่สำเร็จ',
            detail: formatSupabaseError(err),
          });
        } finally {
          inFlightWritesRef.current.products = Math.max(0, inFlightWritesRef.current.products - 1);
        }

        if (queuedProductsRef.current) {
          currentProducts = queuedProductsRef.current;
          queuedProductsRef.current = null;
        }
      }
    },
    [showSyncToast]
  );

  const scheduleProductsSyncToSupabase = useCallback(
    (nextProducts: ShopProduct[]) => {
      pendingProductsRef.current = nextProducts;
      if (productSyncTimerRef.current !== null) {
        window.clearTimeout(productSyncTimerRef.current);
      }
      productSyncTimerRef.current = window.setTimeout(() => {
        productSyncTimerRef.current = null;
        const latest = pendingProductsRef.current;
        pendingProductsRef.current = null;
        if (latest) {
          void flushProductsToSupabase(latest);
        }
      }, 300);
    },
    [flushProductsToSupabase]
  );

  const pushCategoriesToSupabase = useCallback(
    async (nextMap: Record<string, string[]>) => {
      inFlightWritesRef.current.categories += 1;
      showSyncToast({
        kind: 'loading',
        message: 'กำลังบันทึกหมวดหมู่สินค้าขึ้น Supabase...',
      });
      lastLocalWriteRef.current.categories = Date.now();
      try {
        await syncCategoriesToSupabase(nextMap);
        lastLocalWriteRef.current.categories = Date.now();
        supabaseReadyRef.current = true;
        showSyncToast({
          kind: 'success',
          message: 'บันทึกหมวดหมู่สินค้าขึ้น Supabase สำเร็จ',
        });
      } catch (err) {
        showSyncToast({
          kind: 'error',
          message: 'บันทึกหมวดหมู่สินค้าขึ้น Supabase ไม่สำเร็จ',
          detail: formatSupabaseError(err),
        });
      } finally {
        inFlightWritesRef.current.categories = Math.max(
          0,
          inFlightWritesRef.current.categories - 1
        );
      }
    },
    [showSyncToast]
  );

  const pushSettingsToSupabase = useCallback(
    async (nextSettings: ShopSettingsState) => {
      inFlightWritesRef.current.settings += 1;
      showSyncToast({
        kind: 'loading',
        message: 'กำลังบันทึกการตั้งค่าร้านขึ้น Supabase...',
      });
      lastLocalWriteRef.current.settings = Date.now();
      try {
        await syncSettingsToSupabase(nextSettings);
        lastLocalWriteRef.current.settings = Date.now();
        supabaseReadyRef.current = true;
        showSyncToast({
          kind: 'success',
          message: 'บันทึกการตั้งค่าร้านขึ้น Supabase สำเร็จ',
        });
      } catch (err) {
        showSyncToast({
          kind: 'error',
          message: 'บันทึกการตั้งค่าร้านขึ้น Supabase ไม่สำเร็จ',
          detail: formatSupabaseError(err),
        });
      } finally {
        inFlightWritesRef.current.settings = Math.max(
          0,
          inFlightWritesRef.current.settings - 1
        );
      }
    },
    [showSyncToast]
  );

  const memberStoreRef = useRef(memberStore);
  memberStoreRef.current = memberStore;

  const memberModalOpenRef = useRef(memberModalOpen);
  memberModalOpenRef.current = memberModalOpen;

  const gachaponOpenRef = useRef(gachaponOpen);
  gachaponOpenRef.current = gachaponOpen;

  const staffPinModalOpenRef = useRef(staffPinModalOpen);
  staffPinModalOpenRef.current = staffPinModalOpen;

  const cartOpenRef = useRef(cartOpen);
  cartOpenRef.current = cartOpen;

  const stockRoomModeRef = useRef(stockRoomMode);
  stockRoomModeRef.current = stockRoomMode;

  const activeShelfPanelRef = useRef(activeShelfPanel);
  activeShelfPanelRef.current = activeShelfPanel;

  const spreadsheetModalOpenRef = useRef(spreadsheetModalOpen);
  spreadsheetModalOpenRef.current = spreadsheetModalOpen;

  const qrPrintModalOpenRef = useRef(qrPrintModalOpen);
  qrPrintModalOpenRef.current = qrPrintModalOpen;

  const staffPdfModalOpenRef = useRef(staffPdfModalOpen);
  staffPdfModalOpenRef.current = staffPdfModalOpen;

  const resetProductsModalOpenRef = useRef(resetProductsModal.open);
  resetProductsModalOpenRef.current = resetProductsModal.open;

  const paymentQrModalOpenRef = useRef(paymentQrModalOpen);
  paymentQrModalOpenRef.current = paymentQrModalOpen;

  const assistantOpenRef = useRef(assistantOpen);
  assistantOpenRef.current = assistantOpen;

  useEffect(() => {
    try {
      localStorage.setItem('kkp-picking-checked-v1', JSON.stringify(Array.from(pickingCheckedIds)));
    } catch {
      // ignore storage errors
    }
  }, [pickingCheckedIds]);

  const handleTogglePickingCheck = useCallback((productId: string) => {
    setPickingCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }, []);

  const handleResetPickingTicks = useCallback(() => {
    setPickingCheckedIds(new Set());
  }, []);

  // Show 3D aisle balloons when toggled on via Store Map button or while actively searching
  useEffect(() => {
    const visible = storeMapOpen || searchBalloonState.active;
    engineRef.current?.setAisleBalloonsVisible(visible);
    if (searchBalloonState.active) {
      engineRef.current?.setHighlightedAisles(searchBalloonState.zones);
    } else {
      engineRef.current?.setHighlightedAisles([]);
    }
  }, [storeMapOpen, searchBalloonState]);

  const qrShelfCodeRef = useRef(qrShelfCode);
  qrShelfCodeRef.current = qrShelfCode;

  const roleModalOpenRef = useRef(roleModalOpen);
  roleModalOpenRef.current = roleModalOpen;

  const myHouseModalOpenRef = useRef(myHouseModalOpen);
  myHouseModalOpenRef.current = myHouseModalOpen;

  const updateMemberStore = useCallback((updater: (prev: MemberStoreState) => MemberStoreState) => {
    setMemberStore((prev) => {
      const next = updater(prev);
      saveMemberStore(next);
      return next;
    });
  }, []);

  const updateCart = useCallback((updater: (prev: CartItem[]) => CartItem[]) => {
    setCart((prev) => {
      const next = updater(prev);
      saveCart(next);
      return next;
    });
  }, []);

  const currentMember: Member | null = useMemo(
    () => memberStore.list.find((m) => m.pin === memberStore.cur) || null,
    [memberStore]
  );

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  useEffect(() => {
    document.title = shopSettings.showShopName
      ? 'kookkikminimart - 3D Interactive Game Map'
      : '3D Interactive Shop Map';
  }, [shopSettings.showShopName]);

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

  // Sync updated product prices/names into the customer's cart whenever owner edits catalog
  const syncCartWithProducts = useCallback(
    (nextProducts: ShopProduct[], items: ShopItem[]) => {
      const productById = new Map<string, ShopProduct>();
      for (const p of nextProducts) {
        if (p.id) productById.set(p.id, p);
      }
      const shelfNameByCode = new Map<string, string>();
      for (const it of items) {
        if (it.code) shelfNameByCode.set(it.code.toUpperCase(), it.name || `เชลฟ์ ${it.code}`);
      }
      updateCart((prev) => {
        let changed = false;
        const next: CartItem[] = [];
        for (const c of prev) {
          const live = productById.get(c.productId);
          if (!live) {
            changed = true;
            continue;
          }
          const nextZone = live.zone.toUpperCase();
          const nextShelfName = shelfNameByCode.get(nextZone) || c.shelfName;
          const nextCategory = live.category || c.category;
          if (
            c.name !== live.name ||
            c.price !== live.price ||
            c.zone !== nextZone ||
            c.shelfName !== nextShelfName ||
            c.shelfLevel !== live.shelf_level ||
            c.category !== nextCategory
          ) {
            changed = true;
            next.push({
              ...c,
              name: live.name,
              price: live.price,
              zone: nextZone,
              shelfName: nextShelfName,
              shelfLevel: live.shelf_level,
              category: nextCategory,
            });
          } else {
            next.push(c);
          }
        }
        return changed ? next : prev;
      });
    },
    [updateCart]
  );

  useEffect(() => {
    if (activeScene !== 'shop') return;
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
      staffBubbleBtn: staffBubbleBtnRef.current,
      npcGreetingEl: npcGreetingElRef.current,
      isExternalModalOpen: () =>
        roleModalOpenRef.current ||
        memberModalOpenRef.current ||
        myHouseModalOpenRef.current ||
        gachaponOpenRef.current ||
        staffPinModalOpenRef.current ||
        cartOpenRef.current ||
        spreadsheetModalOpenRef.current ||
        qrPrintModalOpenRef.current ||
        staffPdfModalOpenRef.current ||
        resetProductsModalOpenRef.current ||
        paymentQrModalOpenRef.current ||
        assistantOpenRef.current ||
        Boolean(qrShelfCodeRef.current) ||
        Boolean(activeShelfPanelRef.current?.isStockRoomMode),
      isStockRoomMode: () => stockRoomModeRef.current,
      getCurrentMemberFavs: () => {
        const cur = memberStoreRef.current.cur;
        if (!cur) return null;
        const found = memberStoreRef.current.list.find((m) => m.pin === cur);
        return found ? found.favs : null;
      },
      onToggleMemberFav: handleToggleFav,
      onProductsChanged: () => {
        if (engineRef.current) {
          const nextProducts = engineRef.current.getProducts();
          const nextItems = engineRef.current.getItems();
          setProducts(nextProducts);
          setShopItems(nextItems);
          syncCartWithProducts(nextProducts, nextItems);
        }
      },
      onLayoutMutated: (nextItems) => {
        void pushLayoutToSupabase(nextItems);
      },
      onProductsMutated: (nextProducts) => {
        scheduleProductsSyncToSupabase(nextProducts);
      },
      onOpenShelf: (payload) => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setPickingZoneCode(null);
        setActiveShelfPanel(payload);
      },
      onOpenAislePicking: (mainZoneCode) => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setActiveShelfPanel(null);
        setPickingSearchQuery('');
        setPickingZoneCode(mainZoneCode);
      },
      onSettingsChanged: (nextSettings, isRemote) => {
        setShopSettings(nextSettings);
        if (!isRemote) {
          void pushSettingsToSupabase(nextSettings);
        }
      },
      onHoverShelf: (info) => {
        setHoveredShelf(info);
      },
      onFocusChange: (info) => {
        setFocusedObject(info);
      },
      onWalkOutShop: () => {
        setActiveShelfPanel(null);
        setHoveredShelf(null);
      },
      onRequestStaffPin: () => {
        setHoveredShelf(null);
        setActiveShelfPanel(null);
        setStaffPinTarget('backroom');
        setStaffPinModalOpen(true);
      },
      onStockLockChanged: (unlocked) => {
        setStockUnlocked(unlocked);
        if (!unlocked) {
          setStockRoomMode(false);
          setActiveShelfPanel((prev) => (prev?.isStockRoomMode ? null : prev));
        }
      },
      onEnterOwnerMode: () => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setActiveShelfPanel(null);
        setOwnerMenuOpen(false);
        setStockRoomMode(true);
      },
      onExitOwnerMode: () => {
        setOwnerMenuOpen(false);
        setStockRoomMode(false);
        setActiveShelfPanel(null);
        setHoveredShelf(null);
        engineRef.current?.exitEditMode();
      },
      onFridgeDoorsChanged: (doors) => {
        setFridgeDoors(doors);
      },
      onViewModeChange: (mode) => {
        setViewMode(mode);
        if (walkHintTimerRef.current !== null) {
          window.clearTimeout(walkHintTimerRef.current);
          walkHintTimerRef.current = null;
        }
        if (mode === 'walk') {
          setWalkHintVisible(true);
          walkHintTimerRef.current = window.setTimeout(() => {
            setWalkHintVisible(false);
            walkHintTimerRef.current = null;
          }, 9000);
        } else {
          setWalkHintVisible(false);
        }
      },
      onWalkActivity: () => {
        if (walkHintTimerRef.current !== null) {
          window.clearTimeout(walkHintTimerRef.current);
          walkHintTimerRef.current = null;
        }
        setWalkHintVisible(false);
      },
      onOpenGachapon: () => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setActiveShelfPanel(null);
        setGachaponOpen(true);
      },
      onOpenPaymentQr: () => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setActiveShelfPanel(null);
        if (stockRoomModeRef.current) {
          setQrPrintInitialTab('payment');
          setQrPrintModalOpen(true);
        } else {
          setPaymentQrModalOpen(true);
        }
      },
      onOpenAssistant: () => {
        setHoveredShelf(null);
        setCartOpen(false);
        setMemberModalOpen(false);
        setAssistantOpen(true);
      },
    });

    engineRef.current = engine;
    if (!engine.isWebGLAvailable()) {
      setWebglError(true);
    } else {
      setProducts(engine.getProducts());
      setShopItems(engine.getItems());
      setShopSettings(engine.getSettings());
      // Sync initial logged-in member's 3D chibi avatar into the shop immediately
      const cur = memberStoreRef.current.cur;
      const active = cur ? memberStoreRef.current.list.find((m) => m.pin === cur) || null : null;
      engine.syncMemberAvatar(active ? { name: active.name, appearance: active.card.avatar } : null);
    }

    return () => {
      if (walkHintTimerRef.current !== null) {
        window.clearTimeout(walkHintTimerRef.current);
        walkHintTimerRef.current = null;
      }
      if (staffBubbleBtnRef.current) staffBubbleBtnRef.current.style.display = 'none';
      if (npcGreetingElRef.current) npcGreetingElRef.current.style.display = 'none';
      if (penBtnRef.current) penBtnRef.current.style.display = 'none';
      if (hxBtnRef.current) hxBtnRef.current.style.display = 'none';
      if (hzBtnRef.current) hzBtnRef.current.style.display = 'none';
      engine.destroy();
      engineRef.current = null;
    };
  }, [
    activeScene,
    handleToggleFav,
    syncCartWithProducts,
    pushLayoutToSupabase,
    scheduleProductsSyncToSupabase,
    pushSettingsToSupabase,
  ]);

  // Initial Supabase bootstrap + live Real-time subscription across devices
  const syncFromSupabase = useCallback(
    async (manualTrigger = false) => {
      const engine = engineRef.current;
      if (!engine) return;

      showSyncToast({
        kind: 'loading',
        message: manualTrigger
          ? 'กำลังซิงค์ข้อมูลล่าสุดจาก Supabase...'
          : 'กำลังเชื่อมต่อฐานข้อมูล Supabase (kkpminimart)...',
      });

      try {
        const snapshot = await fetchAndBootstrapSupabase(
          {
            items: engine.getItems(),
            products: engine.getProducts(),
            categoriesMap: loadShelfCategoriesMap(),
            settings: engine.getSettings(),
          },
          { forceRefresh: manualTrigger }
        );

        knownLayoutIdsRef.current = new Set(snapshot.items.map((i) => i.id).filter(Boolean));
        knownProductIdsRef.current = new Set(
          snapshot.products.map((p) => String(p.id || '').trim()).filter(Boolean)
        );
        supabaseReadyRef.current = true;

        if (!snapshot.seededFresh) {
          if (snapshot.items.length > 0) {
            let mergedItems = snapshot.items;
            let medChanged = false;
            try {
              const defaultMed = engine.getItems().find((i) => i.type === 'medicine');
              const existingIdx = mergedItems.findIndex(
                (i) => i.type === 'medicine' || String(i.code || '').toUpperCase() === 'MED1'
              );
              if (existingIdx === -1 && defaultMed) {
                mergedItems = [...mergedItems, { ...defaultMed }];
                medChanged = true;
              } else if (existingIdx !== -1 && defaultMed) {
                const cur = mergedItems[existingIdx];
                const isOldSpot =
                  Math.abs(cur.x - -0.8) < 0.25 && Math.abs(cur.z - 1.08) < 0.25;
                const isOutOfBounds =
                  !Number.isFinite(cur.x) ||
                  !Number.isFinite(cur.z) ||
                  cur.x < -10.8 ||
                  cur.x > 5.85 ||
                  cur.z < -6.8 ||
                  cur.z > 4.85;
                const needsCodeOrName =
                  String(cur.code || '').toUpperCase() !== 'MED1' || cur.type !== 'medicine';
                if (isOldSpot || isOutOfBounds || needsCodeOrName) {
                  mergedItems = mergedItems.map((it, idx) =>
                    idx === existingIdx
                      ? {
                          ...it,
                          type: 'medicine',
                          code: 'MED1',
                          name: it.name || defaultMed.name || 'ตู้ขายยาสามัญประจำบ้าน',
                          ...(isOldSpot || isOutOfBounds
                            ? {
                                x: defaultMed.x,
                                z: defaultMed.z,
                                rot: defaultMed.rot,
                                sx: defaultMed.sx,
                                sz: defaultMed.sz,
                              }
                            : {}),
                        }
                      : it
                  );
                  medChanged = true;
                }
              }
              engine.applyRemoteLayoutItems(mergedItems);
              if (medChanged) {
                void pushLayoutToSupabase(mergedItems);
              }
            } catch {
              engine.applyRemoteLayoutItems(mergedItems);
            }
          }
          engine.applyRemoteProducts(snapshot.products);
          if (snapshot.settings) {
            const migratedKey = 'kookkik-fest-auto-migrated-v1';
            let nextSettings = snapshot.settings;
            try {
              if (!localStorage.getItem(migratedKey) && nextSettings.fest === 'normal') {
                localStorage.setItem(migratedKey, '1');
                nextSettings = { ...nextSettings, fest: 'auto' };
                engine.applyRemoteSettings(nextSettings);
                void syncSettingsToSupabase(nextSettings);
              } else {
                localStorage.setItem(migratedKey, '1');
                engine.applyRemoteSettings(nextSettings);
              }
            } catch {
              engine.applyRemoteSettings(nextSettings);
            }
          }
        }

        if (Object.keys(snapshot.categoriesMap).length > 0) {
          setCustomCategoriesMap(snapshot.categoriesMap);
          saveShelfCategoriesMap(snapshot.categoriesMap);
        }

        showSyncToast({
          kind: 'success',
          message: snapshot.seededFresh
            ? 'เชื่อมต่อและนำเข้าผังร้าน 3D + สินค้าขึ้น Supabase สำเร็จ'
            : manualTrigger
            ? 'ซิงค์ข้อมูลล่าสุดจาก Supabase สำเร็จ'
            : 'เชื่อมต่อ Supabase Real-time (kkpminimart) สำเร็จ',
        });
      } catch (err) {
        showSyncToast({
          kind: 'error',
          message: 'เชื่อมต่อ Supabase ไม่สำเร็จ',
          detail: formatSupabaseError(err),
        });
      }
    },
    [showSyncToast]
  );

  useEffect(() => {
    void syncFromSupabase(false);

    const hasLocalWritePending = (key: 'layout' | 'products' | 'categories' | 'settings') => {
      if (inFlightWritesRef.current[key] > 0) return true;
      if (key === 'products' && (pendingProductsRef.current !== null || queuedProductsRef.current !== null)) {
        return true;
      }
      if (key === 'layout' && queuedLayoutRef.current !== null) {
        return true;
      }
      return Date.now() - lastLocalWriteRef.current[key] < 1800;
    };

    const scheduleRemoteRefresh = (
      key: 'layout' | 'products' | 'categories' | 'settings',
      task: () => Promise<void>
    ) => {
      if (hasLocalWritePending(key)) return;
      const existing = realtimeDebounceRef.current[key];
      if (existing !== null) window.clearTimeout(existing);
      realtimeDebounceRef.current[key] = window.setTimeout(() => {
        realtimeDebounceRef.current[key] = null;
        if (hasLocalWritePending(key)) return;
        void task();
      }, 280);
    };

    const channel = subscribeShopRealtime({
      onLayoutChanged: () =>
        scheduleRemoteRefresh('layout', async () => {
          try {
            const remoteItems = await fetchLayoutItemsFromSupabase();
            if (hasLocalWritePending('layout')) return;
            if (remoteItems.length > 0) {
              knownLayoutIdsRef.current = new Set(remoteItems.map((i) => i.id).filter(Boolean));
              engineRef.current?.applyRemoteLayoutItems(remoteItems);
              showSyncToast({
                kind: 'success',
                message: 'อัปเดตผังร้าน 3D แบบ Real-time แล้ว',
              });
            }
          } catch {
            // silent retry on next event
          }
        }),
      onProductsChanged: () =>
        scheduleRemoteRefresh('products', async () => {
          try {
            const remoteProducts = await fetchProductsFromSupabase();
            if (hasLocalWritePending('products')) return;
            knownProductIdsRef.current = new Set(
              remoteProducts.map((p) => String(p.id || '').trim()).filter(Boolean)
            );
            engineRef.current?.applyRemoteProducts(remoteProducts);
            showSyncToast({
              kind: 'success',
              message: 'อัปเดตข้อมูลสินค้าและสต็อกแบบ Real-time แล้ว',
            });
          } catch {
            // silent retry on next event
          }
        }),
      onCategoriesChanged: () =>
        scheduleRemoteRefresh('categories', async () => {
          try {
            const remoteMap = await fetchCategoriesFromSupabase();
            if (hasLocalWritePending('categories')) return;
            setCustomCategoriesMap(remoteMap);
            saveShelfCategoriesMap(remoteMap);
          } catch {
            // ignore
          }
        }),
      onSettingsChanged: () =>
        scheduleRemoteRefresh('settings', async () => {
          try {
            const remoteSettings = await fetchSettingsFromSupabase();
            if (hasLocalWritePending('settings')) return;
            if (remoteSettings) {
              engineRef.current?.applyRemoteSettings(remoteSettings);
            }
          } catch {
            // ignore
          }
        }),
    });

    return () => {
      unsubscribeShopRealtime(channel);
      if (productSyncTimerRef.current !== null) {
        window.clearTimeout(productSyncTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      (['layout', 'products', 'categories', 'settings'] as const).forEach((k) => {
        const t = realtimeDebounceRef.current[k];
        if (t !== null) window.clearTimeout(t);
      });
    };
  }, [syncFromSupabase, showSyncToast]);

  // Close owner settings dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!ownerMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ownerMenuRef.current && !ownerMenuRef.current.contains(e.target as Node)) {
        setOwnerMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOwnerMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ownerMenuOpen]);

  // Sync URL ?shelf= changes on browser Back/Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const nextCode = readShelfParamFromUrl();
      setQrShelfCode(nextCode);
      setQrShelfMode('welcome');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
    setCartOpen(false);
    setMyHouseModalOpen(false);
    setActiveShelfPanel(null);
    engineRef.current?.closeNativeDialog();
    if (engineRef.current) {
      setProducts(engineRef.current.getProducts());
    }
    setMemberModalOpen(true);
  };

  const handleOpenCart = () => {
    setHoveredShelf(null);
    setStaffPinModalOpen(false);
    setMemberModalOpen(false);
    engineRef.current?.closeNativeDialog();
    setCartOpen(true);
  };

  const handleOpenSpreadsheetModal = () => {
    setOwnerMenuOpen(false);
    setHoveredShelf(null);
    setActiveShelfPanel(null);
    engineRef.current?.closeNativeDialog();
    if (engineRef.current) {
      setShopItems(engineRef.current.getItems());
      setProducts(engineRef.current.getProducts());
    }
    setSpreadsheetModalOpen(true);
  };

  const handleOpenQrPrintModal = () => {
    setOwnerMenuOpen(false);
    setHoveredShelf(null);
    setActiveShelfPanel(null);
    engineRef.current?.closeNativeDialog();
    if (engineRef.current) {
      setShopItems(engineRef.current.getItems());
      setProducts(engineRef.current.getProducts());
    }
    setQrPrintInitialTab('shelf');
    setQrPrintModalOpen(true);
  };

  const handleOpenStaffPdfModal = () => {
    setOwnerMenuOpen(false);
    setHoveredShelf(null);
    setActiveShelfPanel(null);
    engineRef.current?.closeNativeDialog();
    if (engineRef.current) {
      setShopItems(engineRef.current.getItems());
      setProducts(engineRef.current.getProducts());
    }
    setStaffPdfModalOpen(true);
  };

  const handlePreviewShelfUrl = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setQrPrintModalOpen(false);
    setOwnerMenuOpen(false);
    setStockRoomMode(false);
    setActiveShelfPanel(null);
    setHoveredShelf(null);
    engineRef.current?.exitEditMode();
    try {
      const nextUrl = `${window.location.pathname}?shelf=${encodeURIComponent(clean)}`;
      window.history.pushState({}, '', nextUrl);
    } catch {
      // ignore history errors in restricted frames
    }
    setQrShelfCode(clean);
    setQrShelfMode('welcome');
  };

  const handleGoTo3DOverviewFromQr = () => {
    setRoleModalOpen(false);
    setQrShelfCode(null);
    setQrShelfMode('welcome');
    setActiveShelfPanel(null);
    setHoveredShelf(null);
    engineRef.current?.exitFocusView();
    engineRef.current?.setViewMode('overview');
    try {
      if (window.location.search) {
        window.history.pushState({}, '', window.location.pathname);
      }
    } catch {
      // ignore history errors
    }
  };

  const handleRequestQrStaffPin = () => {
    setStaffPinTarget('qrShelf');
    setStaffPinModalOpen(true);
  };

  const handleExitQrStaffToWelcome = () => {
    setQrShelfMode('welcome');
  };

  const handleExitStockRoomMode = () => {
    setOwnerMenuOpen(false);
    setSpreadsheetModalOpen(false);
    setQrPrintModalOpen(false);
    setStaffPdfModalOpen(false);
    setResetProductsModal({ open: false });
    setPaymentQrModalOpen(false);
    setStockRoomMode(false);
    setActiveShelfPanel(null);
    setHoveredShelf(null);
    engineRef.current?.exitEditMode();
  };

  const handleStaffPinSuccess = () => {
    setStaffPinModalOpen(false);
    setPinOpenedFromRoleModal(false);
    if (staffPinTarget === 'qrShelf') {
      setQrShelfMode('staff');
      return;
    }
    setOwnerMenuOpen(false);
    engineRef.current?.setViewMode('overview');
    engineRef.current?.unlockStockRoom();
  };

  const handleCloseStaffPinModal = () => {
    setStaffPinModalOpen(false);
    if (pinOpenedFromRoleModal) {
      setPinOpenedFromRoleModal(false);
      setRoleModalOpen(true);
    }
  };

  const handleSelectCustomerRole = useCallback(() => {
    setRoleModalOpen(false);
    setPinOpenedFromRoleModal(false);
    setOwnerMenuOpen(false);
    setStockRoomMode(false);
    setHoveredShelf(null);
    setActiveShelfPanel(null);
    engineRef.current?.exitEditMode();
    engineRef.current?.setViewMode('walk');
  }, []);

  const handleSelectStaffRole = useCallback(() => {
    setRoleModalOpen(false);
    setHoveredShelf(null);
    setActiveShelfPanel(null);
    if (stockUnlocked) {
      setPinOpenedFromRoleModal(false);
      engineRef.current?.setViewMode('overview');
      setStockRoomMode(true);
    } else {
      setPinOpenedFromRoleModal(true);
      setStaffPinTarget('backroom');
      setStaffPinModalOpen(true);
    }
  }, [stockUnlocked]);

  const handleLockStockRoom = () => {
    setOwnerMenuOpen(false);
    setSpreadsheetModalOpen(false);
    setQrPrintModalOpen(false);
    setStaffPdfModalOpen(false);
    setResetProductsModal({ open: false });
    setPaymentQrModalOpen(false);
    setStockRoomMode(false);
    setActiveShelfPanel(null);
    engineRef.current?.lockStockRoom();
  };

  const handleAddToCart = useCallback(
    (product: ShopProduct, shelfItem: ShopItem) => {
      const pid = product.id || `${product.zone}-${product.name}`;
      const zone = (product.zone || shelfItem.code || '').toUpperCase();
      updateCart((prev) => {
        const existing = prev.find((c) => c.productId === pid);
        if (existing) {
          return prev.map((c) => (c.productId === pid ? { ...c, qty: c.qty + 1 } : c));
        }
        return [
          ...prev,
          {
            productId: pid,
            name: product.name,
            price: product.price,
            qty: 1,
            zone,
            shelfName: shelfItem.name || `เชลฟ์ ${zone}`,
            shelfLevel: product.shelf_level,
            category: product.category || 'สินค้าทั่วไป',
          },
        ];
      });
    },
    [updateCart]
  );

  const handleIncrementCart = useCallback(
    (productId: string) => {
      updateCart((prev) =>
        prev.map((c) => (c.productId === productId ? { ...c, qty: c.qty + 1 } : c))
      );
    },
    [updateCart]
  );

  const handleDecrementCart = useCallback(
    (productId: string) => {
      updateCart((prev) =>
        prev
          .map((c) => (c.productId === productId ? { ...c, qty: c.qty - 1 } : c))
          .filter((c) => c.qty > 0)
      );
    },
    [updateCart]
  );

  const handleRemoveCartItem = useCallback(
    (productId: string) => {
      updateCart((prev) => prev.filter((c) => c.productId !== productId));
    },
    [updateCart]
  );

  const handleClearCart = useCallback(() => {
    updateCart(() => []);
  }, [updateCart]);

  const handleSearchSelect = useCallback((target: SearchNavigationTarget) => {
    setHoveredShelf(null);
    setCartOpen(false);
    setMemberModalOpen(false);
    setActiveShelfPanel(null);
    engineRef.current?.navigateCharacterToShelf(target.zone, {
      category: target.category,
      productId: target.productId,
      openPanel: true,
    });
  }, []);

  const handleOpenAssistant = useCallback(() => {
    setHoveredShelf(null);
    setCartOpen(false);
    setMemberModalOpen(false);
    setAssistantOpen(true);
  }, []);

  const handleNavigateFromAssistant = useCallback(
    (target: { zone: string; category?: string; productId?: string }) => {
      const normalizedZone = target.zone.trim().toUpperCase();
      setAssistantOpen(false);
      setHoveredShelf(null);
      if (qrShelfCodeRef.current) {
        setQrShelfCode(normalizedZone);
        setQrShelfMode('customer');
        try {
          const nextUrl = `${window.location.pathname}?shelf=${encodeURIComponent(normalizedZone)}`;
          window.history.replaceState({}, '', nextUrl);
        } catch {
          // ignore
        }
        return;
      }
      setCartOpen(false);
      setMemberModalOpen(false);
      setActiveShelfPanel(null);
      engineRef.current?.navigateCharacterToShelf(normalizedZone, {
        category: target.category,
        productId: target.productId,
        openPanel: true,
      });
    },
    []
  );

  const handleNavigateFromCart = useCallback(
    (zoneCode: string, category?: string, productId?: string) => {
      setCartOpen(false);
      setActiveShelfPanel(null);
      if (qrShelfCodeRef.current) {
        setQrShelfCode(null);
        setQrShelfMode('welcome');
        try {
          if (window.location.search) {
            window.history.pushState({}, '', window.location.pathname);
          }
        } catch {
          // ignore
        }
      }
      engineRef.current?.navigateCharacterToShelf(zoneCode, {
        category,
        productId,
        openPanel: true,
      });
    },
    []
  );

  const handleAddCustomCategory = useCallback(
    (zoneCode: string, categoryName: string) => {
      const code = zoneCode.toUpperCase().trim();
      const clean = categoryName.trim();
      if (!code || !clean) return;
      setCustomCategoriesMap((prev) => {
        const existing = prev[code] || [];
        if (existing.includes(clean)) return prev;
        const next = { ...prev, [code]: [...existing, clean] };
        saveShelfCategoriesMap(next);
        void pushCategoriesToSupabase(next);
        return next;
      });
    },
    [pushCategoriesToSupabase]
  );

  const handleAddCategoriesBatch = useCallback(
    (categoriesByZone: Record<string, string[]>) => {
      const entries = Object.entries(categoriesByZone);
      if (entries.length === 0) return;
      setCustomCategoriesMap((prev) => {
        let changed = false;
        const next: Record<string, string[]> = { ...prev };
        for (const [rawZone, cats] of entries) {
          const zone = rawZone.toUpperCase().trim();
          if (!zone || !cats.length) continue;
          const existing = next[zone] ? [...next[zone]] : [];
          for (const rawCat of cats) {
            const clean = rawCat.trim();
            if (clean && !existing.includes(clean)) {
              existing.push(clean);
              changed = true;
            }
          }
          next[zone] = existing;
        }
        if (!changed) return prev;
        saveShelfCategoriesMap(next);
        void pushCategoriesToSupabase(next);
        return next;
      });
    },
    [pushCategoriesToSupabase]
  );

  const handleSaveProducts = useCallback((nextProducts: ShopProduct[]) => {
    engineRef.current?.setProducts(nextProducts);
  }, []);

  const handleOpenResetProductsModal = useCallback(
    (opts?: { shelfCode?: string; k1Door?: 'all' | 1 | 2 | 3 }) => {
      if (!stockUnlocked) return;
      setOwnerMenuOpen(false);
      setHoveredShelf(null);
      setResetProductsModal({
        open: true,
        initialShelfCode: opts?.shelfCode,
        initialK1Door: opts?.k1Door ?? 'all',
      });
    },
    [stockUnlocked]
  );

  const handleExecuteBulkResetProducts = useCallback(
    async (req: BulkDeleteProductsRequest) => {
      if (!stockUnlocked) return;

      // Cancel any pending debounced product sync so stale rows cannot overwrite the delete
      if (productSyncTimerRef.current !== null) {
        window.clearTimeout(productSyncTimerRef.current);
        productSyncTimerRef.current = null;
      }
      pendingProductsRef.current = null;
      queuedProductsRef.current = null;

      inFlightWritesRef.current.products += 1;
      lastLocalWriteRef.current.products = Date.now();
      showSyncToast({
        kind: 'loading',
        message: 'กำลังรีเซตข้อมูลสินค้าใน Supabase...',
      });

      try {
        const result = await deleteProductsFromSupabase(req.idsToDelete, {
          deleteAll: req.deleteAll,
        });
        knownProductIdsRef.current = result.remainingIds;
        lastLocalWriteRef.current.products = Date.now();
        supabaseReadyRef.current = true;

        const deletedIdSet = new Set(req.idsToDelete);
        const liveCurrent = engineRef.current?.getProducts() ?? products;
        const nextProducts = req.deleteAll
          ? []
          : liveCurrent.filter((p) => !(p.id && deletedIdSet.has(p.id)));

        if (engineRef.current) {
          engineRef.current.applyRemoteProducts(nextProducts);
        } else {
          setProducts(nextProducts);
          syncCartWithProducts(nextProducts, shopItems);
        }

        // Remove deleted product IDs from Picking List checked state
        setPickingCheckedIds((prev) => {
          if (prev.size === 0) return prev;
          if (req.deleteAll) return new Set<string>();
          let changed = false;
          const next = new Set<string>();
          prev.forEach((id) => {
            if (deletedIdSet.has(id)) {
              changed = true;
            } else {
              next.add(id);
            }
          });
          return changed ? next : prev;
        });

        const countText = (result.deletedCount || req.idsToDelete.length).toLocaleString();
        showSyncToast({
          kind: 'success',
          message: 'รีเซตข้อมูลเรียบร้อยแล้ว',
          detail: `${req.summaryLabel} (${countText} รายการ)`,
        });
      } catch (err) {
        const formatted = formatSupabaseError(err);
        showSyncToast({
          kind: 'error',
          message: 'รีเซตข้อมูลสินค้าใน Supabase ไม่สำเร็จ',
          detail: formatted,
        });
        throw new Error(formatted);
      } finally {
        inFlightWritesRef.current.products = Math.max(0, inFlightWritesRef.current.products - 1);
      }
    },
    [products, shopItems, showSyncToast, stockUnlocked, syncCartWithProducts]
  );

  const handleQuickAddBalloonProduct = useCallback(
    async (payload: QuickAddBalloonProductInput) => {
      if (!stockUnlocked || !stockRoomMode) return;

      const targetZone = (payload.subZone?.trim() || payload.mainZone).trim().toUpperCase();
      const matchedShelf = shopItems.find(
        (it) => it.code && it.code.trim().toUpperCase() === targetZone
      );
      const newProduct: ShopProduct = {
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: payload.name.trim(),
        size: '',
        price: Math.max(0, Number(payload.price) || 0),
        zone: targetZone,
        category: matchedShelf?.name?.trim() || `โซน ${payload.mainZone.toUpperCase()}`,
        shelf_level: targetZone === 'K1' ? 1 : null,
        fridge_tier: targetZone === 'K1' ? 1 : null,
        barcode: (payload.barcode || '').trim(),
        image_url: '',
        hidden: false,
        stock: 10,
      };

      inFlightWritesRef.current.products += 1;
      lastLocalWriteRef.current.products = Date.now();
      showSyncToast({
        kind: 'loading',
        message: 'กำลังบันทึกสินค้าใหม่ขึ้น Supabase...',
      });

      try {
        const saved = await upsertSingleProductToSupabase(newProduct);
        if (saved.id) {
          knownProductIdsRef.current.add(saved.id);
        }
        lastLocalWriteRef.current.products = Date.now();
        supabaseReadyRef.current = true;

        const liveCurrent = engineRef.current?.getProducts() ?? products;
        const nextProducts = [...liveCurrent, saved];
        if (engineRef.current) {
          engineRef.current.applyRemoteProducts(nextProducts);
        } else {
          setProducts(nextProducts);
          syncCartWithProducts(nextProducts, shopItems);
        }

        showSyncToast({
          kind: 'success',
          message: 'เพิ่มสินค้าเรียบร้อยแล้ว',
          detail: `${saved.name} (${saved.price.toLocaleString()} บ.) · โซน ${saved.zone}`,
        });
      } catch (err) {
        const formatted = formatSupabaseError(err);
        showSyncToast({
          kind: 'error',
          message: 'บันทึกสินค้าใหม่ไม่สำเร็จ',
          detail: formatted,
        });
        throw new Error(formatted);
      } finally {
        inFlightWritesRef.current.products = Math.max(0, inFlightWritesRef.current.products - 1);
      }
    },
    [products, shopItems, showSyncToast, stockRoomMode, stockUnlocked, syncCartWithProducts]
  );

  const refreshMemberHouseFromSupabase = useCallback(
    async (pin: string) => {
      const localMember = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!localMember) return;
      const remote = await fetchMemberHouseFromSupabase(pin);
      if (!remote) {
        await saveMemberHouseToSupabase({
          pin: localMember.pin,
          name: localMember.name,
          memberNo: localMember.memberNo,
          referral_code: localMember.referralCode,
          invited_by: localMember.invitedBy,
          invited_count: localMember.invitedCount,
          unlocked_rooms: localMember.unlockedRooms,
          owned_furniture: localMember.ownedFurniture,
          hidden_furniture: localMember.hiddenFurniture,
        });
        return;
      }
      const mergedCount = Math.max(localMember.invitedCount, remote.invited_count);
      const mergedRooms = computeUnlockedRooms(mergedCount, [
        ...localMember.unlockedRooms,
        ...remote.unlocked_rooms,
      ]);
      const mergedOwned = sanitizeFurnitureList([
        ...localMember.ownedFurniture,
        ...remote.owned_furniture,
      ]);
      const baseHidden = remote.updatedAt
        ? sanitizeFurnitureList(remote.hidden_furniture)
        : sanitizeFurnitureList(localMember.hiddenFurniture);
      const mergedHidden = baseHidden.filter((id) => mergedOwned.includes(id));

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin
            ? {
                ...m,
                referralCode: remote.referral_code || m.referralCode,
                invitedBy: m.invitedBy || remote.invited_by,
                invitedCount: mergedCount,
                unlockedRooms: mergedRooms,
                ownedFurniture: mergedOwned,
                hiddenFurniture: mergedHidden,
              }
            : m
        ),
      }));
    },
    [updateMemberStore]
  );

  // Sync current logged-in member's house & referral progress with Supabase
  // and ensure the Customer/Staff role prompt never shows once logged in
  useEffect(() => {
    if (!currentMember?.pin) return;
    setRoleModalOpen(false);
    setPinOpenedFromRoleModal(false);
    void refreshMemberHouseFromSupabase(currentMember.pin);
  }, [currentMember?.pin, refreshMemberHouseFromSupabase]);

  const handleLogin = (pin: string): string | null => {
    if (!/^\d{4}$/.test(pin)) return 'กรอกตัวเลขให้ครบ 4 หลัก';
    const found = memberStore.list.find((m) => m.pin === pin);
    if (!found) return 'ไม่พบรหัสนี้ ลองใหม่หรือสมัครสมาชิก';
    updateMemberStore((prev) => ({ ...prev, cur: pin }));
    setRoleModalOpen(false);
    setPinOpenedFromRoleModal(false);
    setHoveredShelf(null);
    setFocusedObject(null);
    setActiveShelfPanel(null);
    setCartOpen(false);
    setMemberModalOpen(false);
    setMyHouseModalOpen(false);
    setGachaponOpen(false);
    setAssistantOpen(false);
    setOwnerMenuOpen(false);
    setActiveScene('house');
    void refreshMemberHouseFromSupabase(pin);
    return null;
  };

  const handleSignup = (payload: {
    name: string;
    pin: string;
    card: MemberCardStyle;
    referralCode?: string;
  }): string | null => {
    if (!/^\d{4}$/.test(payload.pin)) return 'กรอกตัวเลขให้ครบ 4 หลัก';
    if (!payload.name) return 'กรอกชื่อเล่นก่อน';
    if (memberStore.list.some((m) => m.pin === payload.pin)) {
      return 'รหัสนี้มีคนใช้แล้ว ลองรหัสอื่น';
    }
    const memberNo = generateMemberNo(memberStore.list.length);
    const existingCodes = new Set(memberStore.list.map((m) => m.referralCode));
    const referralCode = generateReferralCode(payload.pin, memberNo, existingCodes);
    const appliedRef = sanitizeReferralCode(payload.referralCode) || pendingRefCode;

    const newMember: Member = {
      name: payload.name,
      pin: payload.pin,
      memberNo,
      joinedAt: new Date().toISOString(),
      favs: [],
      stars: 0,
      lastGachaDate: null,
      unlockedDressUp: [],
      referralCode,
      invitedBy: appliedRef || null,
      invitedCount: 0,
      unlockedRooms: ['bedroom'],
      ownedFurniture: [],
      hiddenFurniture: [],
      card: {
        ...payload.card,
        avatar: { ...payload.card.avatar },
        pattern: 'none',
        stickers: [],
      },
    };
    updateMemberStore((prev) => {
      const updatedList = appliedRef
        ? prev.list.map((m) => {
            if (m.referralCode.toUpperCase() !== appliedRef || m.pin === payload.pin) return m;
            const nextCount = m.invitedCount + 1;
            return {
              ...m,
              invitedCount: nextCount,
              unlockedRooms: computeUnlockedRooms(nextCount, m.unlockedRooms),
            };
          })
        : prev.list;
      return {
        list: [...updatedList, newMember],
        cur: payload.pin,
      };
    });

    void saveMemberHouseToSupabase({
      pin: newMember.pin,
      name: newMember.name,
      memberNo: newMember.memberNo,
      referral_code: newMember.referralCode,
      invited_by: newMember.invitedBy,
      invited_count: 0,
      unlocked_rooms: ['bedroom'],
      owned_furniture: [],
      hidden_furniture: [],
    });

    if (appliedRef) {
      void creditReferralInviterInSupabase(appliedRef, payload.pin);
      clearRememberedReferral();
      setPendingRefCode('');
    }

    setHoveredShelf(null);
    setFocusedObject(null);
    setActiveShelfPanel(null);
    setCartOpen(false);
    setMemberModalOpen(false);
    setMyHouseModalOpen(false);
    setGachaponOpen(false);
    setAssistantOpen(false);
    setOwnerMenuOpen(false);
    setActiveScene('house');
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
                  avatar: {
                    ...payload.card.avatar,
                    ...(m.card.avatar.dressUp ? { dressUp: m.card.avatar.dressUp } : {}),
                  },
                  pattern: 'none',
                  stickers: [],
                },
              }
            : m
        ),
      };
    });
  };

  const handleLogout = () => {
    setMyHouseModalOpen(false);
    setActiveScene('shop');
    updateMemberStore((prev) => ({ ...prev, cur: null }));
  };

  const handleUnlockRoomWithStars = useCallback(
    async (roomId: HouseRoomId): Promise<{ ok: boolean; error?: string }> => {
      const cur = memberStoreRef.current.cur;
      if (!cur) return { ok: false, error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนค่ะ' };
      const target = memberStoreRef.current.list.find((m) => m.pin === cur);
      if (!target) return { ok: false, error: 'ไม่พบข้อมูลสมาชิก' };
      if (target.unlockedRooms.includes(roomId)) return { ok: true };

      const roomMeta = getHouseRoomMeta(roomId);
      if (target.stars < roomMeta.starCost) {
        return { ok: false, error: `ต้องใช้ ${roomMeta.starCost} ดาว (ตอนนี้มี ${target.stars} ดาว)` };
      }

      const nextStars = target.stars - roomMeta.starCost;
      const nextRooms = computeUnlockedRooms(target.invitedCount, [
        ...target.unlockedRooms,
        roomId,
      ]);

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === cur
            ? {
                ...m,
                stars: nextStars,
                unlockedRooms: nextRooms,
              }
            : m
        ),
      }));

      await Promise.all([
        saveMemberHouseToSupabase({
          pin: target.pin,
          name: target.name,
          memberNo: target.memberNo,
          referral_code: target.referralCode,
          invited_by: target.invitedBy,
          invited_count: target.invitedCount,
          unlocked_rooms: nextRooms,
          owned_furniture: target.ownedFurniture,
          hidden_furniture: target.hiddenFurniture,
        }),
        saveMemberGachaponToSupabase(target.pin, {
          stars: nextStars,
          lastGachaDate: target.lastGachaDate,
          unlockedDressUp: target.unlockedDressUp,
          equippedDressUp: target.card.avatar.dressUp || {},
        }),
      ]);

      return { ok: true };
    },
    [updateMemberStore]
  );

  const handleToggleFurnitureVisibility = useCallback(
    (pin: string, furnitureId: HouseFurnitureId) => {
      const target = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!target || !target.ownedFurniture.includes(furnitureId)) return;

      const isCurrentlyHidden = target.hiddenFurniture.includes(furnitureId);
      const nextHidden = isCurrentlyHidden
        ? target.hiddenFurniture.filter((id) => id !== furnitureId)
        : sanitizeFurnitureList([...target.hiddenFurniture, furnitureId]);

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin ? { ...m, hiddenFurniture: nextHidden } : m
        ),
      }));

      void saveMemberHouseToSupabase({
        pin: target.pin,
        name: target.name,
        memberNo: target.memberNo,
        referral_code: target.referralCode,
        invited_by: target.invitedBy,
        invited_count: target.invitedCount,
        unlocked_rooms: target.unlockedRooms,
        owned_furniture: target.ownedFurniture,
        hidden_furniture: nextHidden,
      });
    },
    [updateMemberStore]
  );

  const handleUnlockHouseFurniture = useCallback(
    async (
      pin: string,
      item: HouseFurnitureMeta,
      customCost?: number
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!target) return { ok: false, error: 'ไม่พบข้อมูลสมาชิก' };
      if (target.ownedFurniture.includes(item.id)) return { ok: true };
      const cost = typeof customCost === 'number' ? customCost : item.cost;
      if (target.stars < cost) {
        return { ok: false, error: 'จำนวนดาวสะสมไม่เพียงพอค่ะ' };
      }

      const nextStars = target.stars - cost;
      const nextOwned = sanitizeFurnitureList([...target.ownedFurniture, item.id]);
      const nextHidden = target.hiddenFurniture.filter((id) => id !== item.id);

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin
            ? {
                ...m,
                stars: nextStars,
                ownedFurniture: nextOwned,
                hiddenFurniture: nextHidden,
              }
            : m
        ),
      }));

      await Promise.all([
        saveMemberHouseToSupabase({
          pin: target.pin,
          name: target.name,
          memberNo: target.memberNo,
          referral_code: target.referralCode,
          invited_by: target.invitedBy,
          invited_count: target.invitedCount,
          unlocked_rooms: target.unlockedRooms,
          owned_furniture: nextOwned,
          hidden_furniture: nextHidden,
        }),
        saveMemberGachaponToSupabase(pin, {
          stars: nextStars,
          lastGachaDate: target.lastGachaDate,
          unlockedDressUp: target.unlockedDressUp,
          equippedDressUp: target.card.avatar.dressUp || {},
        }),
      ]);

      return { ok: true };
    },
    [updateMemberStore]
  );

  const handleOpenMyHouseModal = useCallback(() => {
    if (!currentMember) {
      setMemberModalOpen(true);
      return;
    }
    setHoveredShelf(null);
    setMemberModalOpen(false);
    setCartOpen(false);
    setActiveShelfPanel(null);
    setMyHouseModalOpen(true);
    void refreshMemberHouseFromSupabase(currentMember.pin);
  }, [currentMember, refreshMemberHouseFromSupabase]);

  const handleEnterHouse3D = useCallback(() => {
    const cur = memberStoreRef.current.cur;
    const member = cur ? memberStoreRef.current.list.find((m) => m.pin === cur) || null : null;
    if (!member) {
      setMemberModalOpen(true);
      return;
    }
    setHoveredShelf(null);
    setFocusedObject(null);
    setActiveShelfPanel(null);
    setCartOpen(false);
    setMemberModalOpen(false);
    setMyHouseModalOpen(false);
    setGachaponOpen(false);
    setAssistantOpen(false);
    setOwnerMenuOpen(false);
    setActiveScene('house');
    void refreshMemberHouseFromSupabase(member.pin);
  }, [refreshMemberHouseFromSupabase]);

  const handleOpenGachaponFromHouse = useCallback(() => {
    setMyHouseModalOpen(false);
    setHoveredShelf(null);
    setFocusedObject(null);
    setActiveScene('shop');
    setGachaponOpen(true);
  }, []);

  const handleWarpToShop = useCallback(() => {
    setMyHouseModalOpen(false);
    setHoveredShelf(null);
    setFocusedObject(null);
    setActiveScene('shop');
  }, []);

  const handleVerifyGachaponPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = pin.trim();
      if (!/^\d{4}$/.test(clean)) {
        return { ok: false, error: 'กรุณากรอกรหัสผ่านสมาชิก 4 หลัก' };
      }
      const existing = memberStoreRef.current.list.find((m) => m.pin === clean);
      if (!existing) {
        return { ok: false, error: 'ไม่พบรหัสผ่านสมาชิกนี้ กรุณาสมัครสมาชิกก่อนค่ะ' };
      }

      const remote = await fetchMemberGachaponFromSupabase(clean);
      updateMemberStore((prev) => ({
        cur: clean,
        list: prev.list.map((m) => {
          if (m.pin !== clean) return m;
          if (!remote) return m;

          // Enforce strictest (latest) daily spin date across devices
          const mergedDate =
            m.lastGachaDate && remote.lastGachaDate
              ? m.lastGachaDate > remote.lastGachaDate
                ? m.lastGachaDate
                : remote.lastGachaDate
              : remote.lastGachaDate || m.lastGachaDate;

          const mergedUnlocked = Array.from(
            new Set([...m.unlockedDressUp, ...remote.unlockedDressUp])
          );
          const mergedStars = remote.updatedAt
            ? remote.stars
            : Math.max(m.stars, remote.stars);
          const mergedEquipped: EquippedDressUp =
            Object.keys(remote.equippedDressUp).length > 0
              ? remote.equippedDressUp
              : m.card.avatar.dressUp || {};

          return {
            ...m,
            stars: mergedStars,
            lastGachaDate: mergedDate,
            unlockedDressUp: mergedUnlocked,
            card: {
              ...m.card,
              avatar: {
                ...m.card.avatar,
                ...(Object.keys(mergedEquipped).length > 0 ? { dressUp: mergedEquipped } : {}),
              },
            },
          };
        }),
      }));

      void refreshMemberHouseFromSupabase(clean);
      return { ok: true };
    },
    [refreshMemberHouseFromSupabase, updateMemberStore]
  );

  const handleRecordGachaponSpin = useCallback(
    async (
      pin: string,
      wonStars: 1 | 2 | 3,
      dateYmd: string,
      bonusFurnitureId?: HouseFurnitureId,
      bonusDressUpItem?: DressUpItemMeta
    ) => {
      const target = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!target) return;
      const nextStars = target.stars + wonStars;
      const hasNewFurniture =
        Boolean(bonusFurnitureId) && !target.ownedFurniture.includes(bonusFurnitureId!);
      const nextOwned = hasNewFurniture
        ? sanitizeFurnitureList([...target.ownedFurniture, bonusFurnitureId!])
        : target.ownedFurniture;
      const nextHidden = hasNewFurniture
        ? target.hiddenFurniture.filter((id) => id !== bonusFurnitureId)
        : target.hiddenFurniture;

      const hasNewDressUp =
        Boolean(bonusDressUpItem) && !target.unlockedDressUp.includes(bonusDressUpItem!.id);
      const nextUnlockedDressUp = hasNewDressUp
        ? [...target.unlockedDressUp, bonusDressUpItem!.id]
        : target.unlockedDressUp;
      const nextEquippedDressUp: EquippedDressUp = hasNewDressUp
        ? {
            ...(target.card.avatar.dressUp || {}),
            [bonusDressUpItem!.slot]: bonusDressUpItem!.id,
          }
        : target.card.avatar.dressUp || {};

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin
            ? {
                ...m,
                stars: nextStars,
                lastGachaDate: dateYmd,
                unlockedDressUp: nextUnlockedDressUp,
                ownedFurniture: nextOwned,
                hiddenFurniture: nextHidden,
                card: hasNewDressUp
                  ? {
                      ...m.card,
                      avatar: {
                        ...m.card.avatar,
                        dressUp: nextEquippedDressUp,
                      },
                    }
                  : m.card,
              }
            : m
        ),
      }));

      const syncTasks: Promise<unknown>[] = [
        saveMemberGachaponToSupabase(pin, {
          stars: nextStars,
          lastGachaDate: dateYmd,
          unlockedDressUp: nextUnlockedDressUp,
          equippedDressUp: nextEquippedDressUp,
        }),
      ];
      if (hasNewFurniture) {
        syncTasks.push(
          saveMemberHouseToSupabase({
            pin: target.pin,
            name: target.name,
            memberNo: target.memberNo,
            referral_code: target.referralCode,
            invited_by: target.invitedBy,
            invited_count: target.invitedCount,
            unlocked_rooms: target.unlockedRooms,
            owned_furniture: nextOwned,
            hidden_furniture: nextHidden,
          })
        );
      }
      await Promise.all(syncTasks);
    },
    [updateMemberStore]
  );

  const handleUnlockDressUpItem = useCallback(
    async (
      pin: string,
      item: DressUpItemMeta,
      customCost?: number
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!target) return { ok: false, error: 'ไม่พบข้อมูลสมาชิก' };
      if (target.unlockedDressUp.includes(item.id)) return { ok: true };
      const cost = typeof customCost === 'number' ? customCost : item.cost;
      if (target.stars < cost) {
        return { ok: false, error: 'จำนวนดาวสะสมไม่เพียงพอค่ะ' };
      }

      const nextStars = target.stars - cost;
      const nextUnlocked = [...target.unlockedDressUp, item.id];
      const nextEquipped: EquippedDressUp = {
        ...(target.card.avatar.dressUp || {}),
        [item.slot]: item.id,
      };

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin
            ? {
                ...m,
                stars: nextStars,
                unlockedDressUp: nextUnlocked,
                card: {
                  ...m.card,
                  avatar: {
                    ...m.card.avatar,
                    dressUp: nextEquipped,
                  },
                },
              }
            : m
        ),
      }));

      await saveMemberGachaponToSupabase(pin, {
        stars: nextStars,
        lastGachaDate: target.lastGachaDate,
        unlockedDressUp: nextUnlocked,
        equippedDressUp: nextEquipped,
      });

      return { ok: true };
    },
    [updateMemberStore]
  );

  const handleToggleEquipDressUp = useCallback(
    async (pin: string, item: DressUpItemMeta) => {
      const target = memberStoreRef.current.list.find((m) => m.pin === pin);
      if (!target || !target.unlockedDressUp.includes(item.id)) return;

      const currentEquipped: EquippedDressUp = { ...(target.card.avatar.dressUp || {}) };
      if (currentEquipped[item.slot] === item.id) {
        delete currentEquipped[item.slot];
      } else {
        currentEquipped[item.slot] = item.id;
      }

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === pin
            ? {
                ...m,
                card: {
                  ...m.card,
                  avatar: {
                    ...m.card.avatar,
                    dressUp: Object.keys(currentEquipped).length > 0 ? currentEquipped : undefined,
                  },
                },
              }
            : m
        ),
      }));

      await saveMemberGachaponToSupabase(pin, {
        stars: target.stars,
        lastGachaDate: target.lastGachaDate,
        unlockedDressUp: target.unlockedDressUp,
        equippedDressUp: currentEquipped,
      });
    },
    [updateMemberStore]
  );

  const handleUpdateAvatarAppearance = useCallback(
    (nextAppearance: ChibiAppearance) => {
      const cur = memberStoreRef.current.cur;
      if (!cur) return;
      const target = memberStoreRef.current.list.find((m) => m.pin === cur);
      if (!target) return;

      const nextDressUp: EquippedDressUp = nextAppearance.dressUp
        ? { ...nextAppearance.dressUp }
        : {};
      const cleanedAppearance: ChibiAppearance = {
        ...nextAppearance,
        dressUp: Object.keys(nextDressUp).length > 0 ? nextDressUp : undefined,
      };

      updateMemberStore((prev) => ({
        ...prev,
        list: prev.list.map((m) =>
          m.pin === cur
            ? {
                ...m,
                card: {
                  ...m.card,
                  avatar: cleanedAppearance,
                },
              }
            : m
        ),
      }));

      void saveMemberGachaponToSupabase(cur, {
        stars: target.stars,
        lastGachaDate: target.lastGachaDate,
        unlockedDressUp: target.unlockedDressUp,
        equippedDressUp: nextDressUp,
      });
    },
    [updateMemberStore]
  );

  const handleGoToZone = (zoneCode: string) => {
    setActiveScene('shop');
    engineRef.current?.navigateCharacterToShelf(zoneCode, { openPanel: true });
  };

  const handleFocusMyAvatar = () => {
    setActiveScene('shop');
    engineRef.current?.focusMemberAvatar();
  };

  const handleVirtualWalkMove = useCallback((dir: WalkDirection, active: boolean) => {
    engineRef.current?.setVirtualWalkInput(dir, active);
  }, []);

  const anyBlockingModalOpen =
    activeScene === 'house' ||
    roleModalOpen ||
    memberModalOpen ||
    myHouseModalOpen ||
    gachaponOpen ||
    staffPinModalOpen ||
    cartOpen ||
    spreadsheetModalOpen ||
    qrPrintModalOpen ||
    staffPdfModalOpen ||
    resetProductsModal.open ||
    paymentQrModalOpen ||
    assistantOpen ||
    searchScannerOpen ||
    Boolean(qrShelfCode) ||
    Boolean(activeShelfPanel?.isStockRoomMode);

  // Protect customer views from text copy / right-click / image drag-save without affecting Admin/Staff screens or screenshots
  const isStaffAdminActive =
    (stockRoomMode && stockUnlocked) ||
    (Boolean(qrShelfCode) && qrShelfMode === 'staff') ||
    Boolean(activeShelfPanel?.isStockRoomMode) ||
    spreadsheetModalOpen ||
    qrPrintModalOpen ||
    staffPdfModalOpen ||
    resetProductsModal.open;
  const isCustomerProtectActive = !isStaffAdminActive;

  useEffect(() => {
    const body = document.body;
    if (!isCustomerProtectActive) {
      body.classList.remove('kk-customer-protect');
      return;
    }

    body.classList.add('kk-customer-protect');

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
      return (
        target.isContentEditable ||
        Boolean(target.closest('input, textarea, [contenteditable="true"]'))
      );
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      if (e.target instanceof HTMLImageElement || !isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'c' || key === 'x' || e.code === 'KeyC' || e.code === 'KeyX') {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      body.classList.remove('kk-customer-protect');
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCustomerProtectActive]);

  const handleRootContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isCustomerProtectActive) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('input, textarea, [contenteditable="true"]')))
      ) {
        return;
      }
      e.preventDefault();
    },
    [isCustomerProtectActive]
  );

  const handleRootCopy = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (!isCustomerProtectActive) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('input, textarea, [contenteditable="true"]')))
      ) {
        return;
      }
      e.preventDefault();
    },
    [isCustomerProtectActive]
  );

  return (
    <div
      ref={containerRef}
      onContextMenu={handleRootContextMenu}
      onCopy={handleRootCopy}
      className={`kk-root relative w-full h-full overflow-hidden${
        isCustomerProtectActive ? ' kk-customer-protect' : ''
      }`}
    >
      {webglError && (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-[#FAF6F0] text-[#4a3a30]">
          <div className="max-w-sm text-center space-y-2 p-6 rounded-3xl border-4 border-[#5FB894] bg-white">
            <h1 className="text-lg font-bold">
              {shopSettings.showShopName ? 'kookkikminimart 3D' : 'แผนที่ร้าน 3D'}
            </h1>
            <p className="text-sm text-[#6b4f3f]">
              อุปกรณ์นี้ไม่รองรับการแสดงผล 3D WebGL แต่คุณยังสามารถใช้งานบัตรสมาชิกได้จากปุ่มด้านบน
            </p>
          </div>
        </div>
      )}

      {/* Top-left customer product/category search + QR/Barcode scanner with 3D character auto-walk */}
      {activeScene === 'shop' && !stockRoomMode && !webglError && (
        <ShopSearchBar
          items={shopItems}
          products={products}
          customCategoriesMap={customCategoriesMap}
          disabled={anyBlockingModalOpen}
          onSelectTarget={handleSearchSelect}
          onScannerOpenChange={setSearchScannerOpen}
          onSearchBalloonsChange={setSearchBalloonState}
        />
      )}

      {/* Top-right toolbar: front page shows only navigation, member card (+ cart when items added); Owner Mode collapses all settings into a clean dropdown */}
      <div id="bar" ref={barRef} className={activeScene === 'shop' ? undefined : 'hidden!'}>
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
          id="sound-toggle-btn"
          type="button"
          onClick={() => {
            engineRef.current?.setSoundEnabled(!shopSettings.sound, stockRoomMode && stockUnlocked);
          }}
          className={shopSettings.sound ? 'border-[#5FB894]!' : ''}
          aria-label={shopSettings.sound ? 'ปิดเสียงบรรยากาศ' : 'เปิดเสียงบรรยากาศ'}
          aria-pressed={shopSettings.sound}
          title={shopSettings.sound ? 'เสียง: เปิดอยู่ (คลิกเพื่อปิด)' : 'เสียง: ปิดอยู่ (คลิกเพื่อเปิด)'}
        >
          {shopSettings.sound ? '🔊' : '🔇'}
        </button>
        <button
          id="store-map-btn"
          type="button"
          onClick={() => {
            setStoreMapOpen((prev) => !prev);
          }}
          className={
            storeMapOpen
              ? 'border-[#144e37]! bg-[#1f6b4e]! text-white! ring-2 ring-[#5FB894]/70 font-bold shadow-sm'
              : 'border-[#5FB894]! bg-[#eefaf4]! text-[#1f6b4e]! font-bold'
          }
          aria-label={
            storeMapOpen
              ? 'ซ่อนลูกโป่งบอกตำแหน่งล็อคสินค้าในฉาก 3D'
              : 'แสดงลูกโป่งบอกตำแหน่งล็อคสินค้าในฉาก 3D'
          }
          title={
            storeMapOpen
              ? 'แผนผังร้าน: เปิดอยู่ (คลิกเพื่อซ่อนลูกโป่ง 3D)'
              : 'แผนผังร้าน: ปิดอยู่ (คลิกเพื่อแสดงลูกโป่ง 3D)'
          }
          aria-pressed={storeMapOpen}
        >
          🗺️ แผนผังร้าน
        </button>
        {!stockRoomMode && cartTotalCount > 0 && (
          <button
            id="cart-btn"
            type="button"
            onClick={handleOpenCart}
            className="border-[#D96B43]!"
            aria-label={`ตะกร้าจำลองทดราคา (${cartTotalCount} ชิ้น)`}
          >
            <span>🛒 ตะกร้า</span>
            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#D96B43] text-white text-[11px] font-bold tabular-nums">
              {cartTotalCount}
            </span>
          </button>
        )}
        {!stockRoomMode && currentMember && (
          <button
            id="my-house-btn"
            type="button"
            onClick={handleEnterHouse3D}
            className="border-[#5FB894]! bg-[#eefaf4]! text-[#245943]! font-bold"
            aria-label="เข้าสู่บ้านของฉัน 3D ทันที"
          >
            🏠 บ้านของฉัน
          </button>
        )}
        {!stockRoomMode && (
          <button
            id="member-btn"
            type="button"
            onClick={handleOpenMemberModal}
            className={currentMember ? 'border-[#5FB894]!' : ''}
            aria-label={
              currentMember ? `บัตรสมาชิกคุณ ${currentMember.name}` : 'เข้าสู่ระบบสมาชิก'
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
              '🪪 เข้าสู่ระบบสมาชิก'
            )}
          </button>
        )}

        {/* Owner back-of-shop settings dropdown (always mounted for engine button refs, visible only in Owner Mode) */}
        <div
          ref={ownerMenuRef}
          className={
            stockRoomMode && stockUnlocked ? 'relative pointer-events-auto' : 'hidden'
          }
        >
          <button
            type="button"
            onClick={() => setOwnerMenuOpen((v) => !v)}
            className="bg-[#D96B43]! border-[#b84c25]! text-white! font-bold"
            aria-expanded={ownerMenuOpen}
            aria-haspopup="menu"
          >
            <span>⚙️ ตั้งค่าหลังร้าน</span>
            <span className="text-xs ml-0.5">{ownerMenuOpen ? '▲' : '▼'}</span>
          </button>

          <div
            role="menu"
            aria-label="เมนูตั้งค่าหลังร้าน"
            className={`kk-owner-dropdown absolute right-0 mt-2 w-60 rounded-2xl bg-white border-2 border-[#D8B899] shadow-xl p-1.5 flex-col gap-0.5 z-30 ${
              ownerMenuOpen ? 'flex' : 'hidden'
            }`}
          >
            <div className="px-2.5 py-1.5 text-[11px] font-bold text-[#8a7160] border-b border-[#efe3d4] mb-0.5">
              เมนูเจ้าของร้าน
            </div>

            <button
              id="mode"
              ref={modeBtnRef}
              type="button"
              role="menuitem"
            >
              🛠️ จัดร้าน
            </button>
            <button
              id="add"
              ref={addBtnRef}
              type="button"
              role="menuitem"
              hidden
            >
              + เพิ่มของ
            </button>
            <button
              id="day"
              ref={dayBtnRef}
              type="button"
              role="menuitem"
              aria-label="สลับกลางวัน/กลางคืน"
            >
              🌙 กลางวัน / กลางคืน
            </button>
            <button
              type="button"
              role="menuitem"
              className={shopSettings.sound ? 'kk-mint' : ''}
              onClick={() => {
                engineRef.current?.setSoundEnabled(!shopSettings.sound, true);
              }}
              aria-label="สลับเปิด/ปิดเสียงบรรยากาศ"
            >
              {shopSettings.sound ? '🔊 เสียงบรรยากาศ: เปิดอยู่' : '🔇 เสียงบรรยากาศ: ปิดอยู่'}
            </button>
            <button
              type="button"
              role="menuitem"
              className={shopSettings.showShopName ? 'kk-mint' : ''}
              onClick={() => {
                engineRef.current?.setShowShopName(!shopSettings.showShopName);
              }}
              aria-label="สลับเปิด/ปิดชื่อร้าน"
            >
              {shopSettings.showShopName ? '🏪 ชื่อร้าน: เปิดแสดง' : '🙈 ชื่อร้าน: ปิดซ่อน'}
            </button>
            <button
              id="settings"
              ref={settingsBtnRef}
              type="button"
              role="menuitem"
              onClick={() => setOwnerMenuOpen(false)}
              aria-label="ตั้งค่าร้านและระบบนับสต็อก"
            >
              ⚙️ ตั้งค่าร้าน &amp; นับสต็อก
            </button>
            <button
              type="button"
              role="menuitem"
              className="kk-mint"
              onClick={handleOpenSpreadsheetModal}
              aria-label="ส่งออกและนำเข้าข้อมูลทุกเชลฟ์ในชีตเดียว"
            >
              📊 ส่งออก / นำเข้าทั้งร้าน
            </button>
            <button
              type="button"
              role="menuitem"
              className="kk-mint"
              onClick={handleOpenQrPrintModal}
              aria-label="พิมพ์ป้ายห้อย QR ประจำเชลฟ์และตั้งค่าคิวอาร์รับเงิน"
            >
              🏷️ ป้าย QR เชลฟ์ &amp; รับเงิน
            </button>
            <button
              type="button"
              role="menuitem"
              className="kk-mint"
              onClick={handleOpenStaffPdfModal}
              aria-label="อัปโหลดและจัดการไฟล์ PDF บาร์โค้ดเชลฟ์ชั้นวาง"
            >
              📄 อัปโหลด PDF บาร์โค้ดเชลฟ์
            </button>
            <button
              type="button"
              role="menuitem"
              className="kk-mint"
              onClick={() => {
                setOwnerMenuOpen(false);
                void syncFromSupabase(true);
              }}
              aria-label="ซิงค์ข้อมูลล่าสุดจาก Supabase"
            >
              🔄 ซิงค์ Supabase ทันที
            </button>

            <div className="my-1 border-t border-[#efe3d4]" />
            <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold text-[#a35c56]">
              จัดการข้อมูลขั้นสูง
            </div>
            <button
              type="button"
              role="menuitem"
              className="bg-[#fff5f5]! text-[#b42318]! border! border-[#f5c2c0]! hover:bg-[#ffe8e6]! font-semibold"
              onClick={() => handleOpenResetProductsModal()}
              aria-label="จัดการข้อมูลขั้นสูงและรีเซตรายการสินค้า"
            >
              🗑️ รีเซตรายการสินค้า
            </button>

            <div className="my-1 border-t border-[#efe3d4]" />

            <button
              type="button"
              role="menuitem"
              className="kk-mint"
              onClick={handleExitStockRoomMode}
            >
              👁️ กลับหน้าแรกลูกค้า
            </button>
            <button
              id="stock-lock-btn"
              type="button"
              role="menuitem"
              className="kk-danger"
              onClick={handleLockStockRoom}
              aria-label="ล็อกหลังร้านและกลับหน้าแรก"
            >
              🔒 ล็อกหลังร้าน
            </button>
          </div>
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

      {/* Floating pastel speech bubble above 3D staff character */}
      <button
        id="staff-chat-bubble"
        ref={staffBubbleBtnRef}
        type="button"
        onClick={handleOpenAssistant}
        aria-label="เปิดแชทผู้ช่วยพนักงานอัตโนมัติ"
      >
        <span>สอบถามได้นะคะ 💬</span>
      </button>

      {/* Floating pastel greeting bubble above walking Voxel Shop Staff NPC (fades out in 3s) */}
      <div
        id="npc-greeting-bubble"
        ref={npcGreetingElRef}
        role="status"
        aria-live="polite"
      >
        <span>ยินดีต้อนรับค่ะ หาสินค้าไม่เจอ กดสแกนหรือพิมพ์ค้นหาได้เลยนะคะ!</span>
      </div>

      {/* Instant hover / touch shelf detail preview card */}
      <ShelfHoverCard
        info={anyBlockingModalOpen || activeShelfPanel ? null : hoveredShelf}
      />

      {/* Bottom-Left Circular Virtual Joystick & Walk Mode Hint */}
      <WalkModeHud
        viewMode={viewMode}
        showHint={walkHintVisible}
        hidden={
          webglError ||
          anyBlockingModalOpen ||
          nativeDialogOpen ||
          Boolean(activeShelfPanel) ||
          stockRoomMode ||
          ownerMenuOpen
        }
        onVirtualMove={handleVirtualWalkMove}
      />

      {/* Compact bottom-center focus dock when inspecting a clicked object */}
      {focusedObject && !anyBlockingModalOpen && !activeShelfPanel && !pickingZoneCode && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 max-w-[94vw] px-3.5 py-2 rounded-full bg-[#FAF6F0] border-2 border-[#e6d5c1] shadow-lg text-[#4a3a30]"
          role="region"
          aria-label="มุมมองเฉพาะจุด"
        >
          {focusedObject.code && (
            <span className="px-2 py-0.5 rounded-full bg-[#5FB894] text-white text-xs font-bold shrink-0">
              {focusedObject.code}
            </span>
          )}
          <span className="text-sm font-bold truncate max-w-[42vw] sm:max-w-[260px]">
            {focusedObject.title}
          </span>
          {focusedObject.canOpenModal && (
            <button
              type="button"
              onClick={() => engineRef.current?.openFocusedModal()}
              className="px-3 py-1 rounded-full bg-[#5FB894] text-white text-xs font-bold hover:brightness-95 active:scale-95 transition shrink-0 cursor-pointer"
            >
              {stockRoomMode ? '📦 จัดการสินค้า' : '📋 ดูสินค้า'}
            </button>
          )}
          <button
            type="button"
            onClick={() => engineRef.current?.exitFocusView()}
            className="px-3 py-1 rounded-full bg-white border border-[#dccab5] text-[#6b4f3f] text-xs font-bold hover:bg-[#f3eae0] active:scale-95 transition shrink-0 cursor-pointer"
          >
            ✕ ภาพรวม
          </button>
        </div>
      )}

      {/* Customer category-first shelf drawer */}
      {activeShelfPanel && !activeShelfPanel.isStockRoomMode && (
        <CustomerShelfModal
          item={activeShelfPanel.item}
          initialCategory={activeShelfPanel.initialCategory}
          highlightProductId={activeShelfPanel.highlightProductId}
          products={products}
          customCategoriesMap={customCategoriesMap}
          stockCountingEnabled={shopSettings.stockCountingEnabled}
          cart={cart}
          memberFavs={currentMember ? currentMember.favs : null}
          fridgeDoors={fridgeDoors}
          onToggleFridgeDoor={(doorNum) => engineRef.current?.toggleFridgeDoor(doorNum)}
          onSetFridgeDoorOpen={(doorNum, open) =>
            engineRef.current?.setFridgeDoorOpen(doorNum, open)
          }
          onSetAllFridgeDoorsOpen={(open) => engineRef.current?.setAllFridgeDoorsOpen(open)}
          onAddToCart={handleAddToCart}
          onToggleFav={handleToggleFav}
          onOpenCart={handleOpenCart}
          onGoTo3DOverview={handleGoTo3DOverviewFromQr}
          onClose={() => setActiveShelfPanel(null)}
        />
      )}

      {/* Compact bottom-right assistant trigger while browsing a shelf drawer in 3D view */}
      {activeShelfPanel && !activeShelfPanel.isStockRoomMode && !anyBlockingModalOpen && (
        <button
          type="button"
          onClick={handleOpenAssistant}
          className={`fixed right-3 z-40 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#fffdf9] border-2 border-[#8fd3b7] text-[#2f5e4b] text-xs font-bold shadow-lg hover:bg-[#eefaf4] active:scale-95 transition-transform cursor-pointer ${
            cartTotalCount > 0 ? 'bottom-16' : 'bottom-4'
          }`}
          aria-label="สอบถามผู้ช่วยพนักงานอัตโนมัติ"
        >
          <span>สอบถามได้นะคะ 💬</span>
        </button>
      )}

      {/* Owner Stock Room Mode shelf category + table editor + bulk import modal (lazy-loaded) */}
      {activeShelfPanel && activeShelfPanel.isStockRoomMode && (
        <Suspense fallback={null}>
          <StockRoomShelfModal
            item={activeShelfPanel.item}
            products={products}
            customCategoriesMap={customCategoriesMap}
            stockCountingEnabled={shopSettings.stockCountingEnabled}
            onAddCategory={handleAddCustomCategory}
            onSaveProducts={handleSaveProducts}
            onOpenAllShopSheet={handleOpenSpreadsheetModal}
            onOpenResetProducts={handleOpenResetProductsModal}
            onClose={() => setActiveShelfPanel(null)}
          />
        </Suspense>
      )}

      {/* Dedicated QR Shelf Portal when opened via /?shelf=[CODE] (lazy-loaded) */}
      {qrShelfCode && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-40 bg-[#FAF6F0] flex items-center justify-center text-sm font-bold text-[#7a6252]">
              กำลังเปิดข้อมูลเชลฟ์ {qrShelfCode}...
            </div>
          }
        >
          <ShelfQrPortal
            shelfCode={qrShelfCode}
            mode={qrShelfMode}
            items={shopItems}
            products={products}
            customCategoriesMap={customCategoriesMap}
            stockCountingEnabled={shopSettings.stockCountingEnabled}
            showShopName={shopSettings.showShopName}
            cart={cart}
            onChangeMode={setQrShelfMode}
            onRequestStaffPin={handleRequestQrStaffPin}
            onExitStaffToWelcome={handleExitQrStaffToWelcome}
            onGoTo3DOverview={handleGoTo3DOverviewFromQr}
            onAddToCart={handleAddToCart}
            onOpenCart={handleOpenCart}
            onAddCategory={handleAddCustomCategory}
            onSaveProducts={handleSaveProducts}
            onOpenAllShopSheet={handleOpenSpreadsheetModal}
            onOpenResetProducts={handleOpenResetProductsModal}
            onOpenAssistant={handleOpenAssistant}
          />
        </Suspense>
      )}

      {/* Printable A4 QR Hang-Tag & Counter Payment QR Studio (lazy-loaded) */}
      {qrPrintModalOpen && (
        <Suspense fallback={null}>
          <QrHangTagPrintModal
            open={qrPrintModalOpen}
            initialTab={qrPrintInitialTab}
            items={shopItems}
            products={products}
            showShopName={shopSettings.showShopName}
            paymentQrEnabled={shopSettings.paymentQrEnabled}
            onTogglePaymentQrEnabled={(nextEnabled) => {
              engineRef.current?.setPaymentQrEnabled(nextEnabled);
            }}
            onPreviewShelfUrl={handlePreviewShelfUrl}
            onClose={() => setQrPrintModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Staff-Only All-Shelves Barcode PDF Upload & Viewer Modal (lazy-loaded) */}
      {staffPdfModalOpen && (
        <Suspense fallback={null}>
          <StaffShelfPdfModal
            open={staffPdfModalOpen}
            items={shopItems}
            products={products}
            customCategoriesMap={customCategoriesMap}
            onSaveProducts={handleSaveProducts}
            onClose={() => setStaffPdfModalOpen(false)}
          />
        </Suspense>
      )}

      {/* PromptPay Counter Payment QR Modal + ON/OFF Toggle + Small/Medium/Large 1-A4 Print/PDF */}
      {paymentQrModalOpen && (
        <Suspense fallback={null}>
          <PaymentQrModal
            open={paymentQrModalOpen}
            enabled={shopSettings.paymentQrEnabled}
            isStaffMode={stockRoomMode && stockUnlocked}
            showShopName={shopSettings.showShopName}
            cartTotal={cart.reduce((sum, item) => sum + item.price * item.qty, 0)}
            onToggleEnabled={(nextEnabled) => {
              engineRef.current?.setPaymentQrEnabled(nextEnabled);
            }}
            onClose={() => setPaymentQrModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Smart Shop Assistant Auto-Reply Chat Modal */}
      {assistantOpen && (
        <ShopAssistantModal
          open={assistantOpen}
          items={shopItems}
          products={products}
          onNavigateToShelf={handleNavigateFromAssistant}
          onClose={() => setAssistantOpen(false)}
        />
      )}

      {/* Unified All-Shelves Single-Sheet Excel & Google Sheets Export/Import Modal (lazy-loaded) */}
      {spreadsheetModalOpen && (
        <Suspense fallback={null}>
          <ShopSpreadsheetModal
            open={spreadsheetModalOpen}
            items={shopItems}
            products={products}
            customCategoriesMap={customCategoriesMap}
            stockCountingEnabled={shopSettings.stockCountingEnabled}
            onSaveProducts={handleSaveProducts}
            onAddCategoriesBatch={handleAddCategoriesBatch}
            onClose={() => setSpreadsheetModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Price-Estimator Cart Modal */}
      {cartOpen && (
        <CartModal
          open={cartOpen}
          items={cart}
          onIncrement={handleIncrementCart}
          onDecrement={handleDecrementCart}
          onRemove={handleRemoveCartItem}
          onClearAll={handleClearCart}
          onNavigateToShelf={handleNavigateFromCart}
          onClose={() => setCartOpen(false)}
        />
      )}

      {/* Native dialog for furniture editor, add item, stock racks, and festival/stock-counting settings */}
      <dialog id="dlg" ref={dlgRef} />

      {/* Startup Role Selection Modal (Only shown when opening the site without a logged-in member) */}
      <RoleSelectionModal
        open={roleModalOpen && !qrShelfCode && !currentMember}
        onSelectCustomer={handleSelectCustomerRole}
        onSelectStaff={handleSelectStaffRole}
      />

      {/* Staff-only 6-digit PIN modal for Backroom Stock Area */}
      {staffPinModalOpen && (
        <StaffPinModal
          open={staffPinModalOpen}
          onClose={handleCloseStaffPinModal}
          onSuccess={handleStaffPinSuccess}
        />
      )}

      {/* Isolated 3D Voxel Member House Scene (strictly single-scene: mounts only after 3D shop is destroyed) */}
      {activeScene === 'house' && currentMember && (
        <MemberHouseView
          member={currentMember}
          externalModalOpen={myHouseModalOpen || memberModalOpen || gachaponOpen}
          onOpenMyHouseModal={handleOpenMyHouseModal}
          onOpenMemberCard={handleOpenMemberModal}
          onWarpToShop={handleWarpToShop}
          onUpdateAppearance={handleUpdateAvatarAppearance}
        />
      )}

      {/* My House & Friend Referral Unlock Modal */}
      {myHouseModalOpen && currentMember && (
        <MyHouseModal
          open={myHouseModalOpen}
          member={currentMember}
          inHouseScene={activeScene === 'house'}
          showShopName={shopSettings.showShopName}
          onUnlockRoomWithStars={handleUnlockRoomWithStars}
          onToggleFurnitureVisibility={(furnitureId) =>
            handleToggleFurnitureVisibility(currentMember.pin, furnitureId)
          }
          onEnterHouse3D={handleEnterHouse3D}
          onOpenGachaponFromHouse={handleOpenGachaponFromHouse}
          onRefreshFromSupabase={() => refreshMemberHouseFromSupabase(currentMember.pin)}
          onClose={() => setMyHouseModalOpen(false)}
        />
      )}

      {/* Digital Member Card & 4-digit PIN Member Modal */}
      {memberModalOpen && (
        <MemberModal
          open={memberModalOpen}
          onClose={() => setMemberModalOpen(false)}
          members={memberStore.list}
          currentMember={currentMember}
          products={products}
          showShopName={shopSettings.showShopName}
          pendingRefCode={pendingRefCode}
          onLogin={handleLogin}
          onSignup={handleSignup}
          onUpdateProfile={handleUpdateProfile}
          onRemoveFav={handleToggleFav}
          onLogout={handleLogout}
          onGoToZone={handleGoToZone}
          onFocusMyAvatar={handleFocusMyAvatar}
          onOpenMyHouse={handleOpenMyHouseModal}
          onEnterHouse3D={handleEnterHouse3D}
        />
      )}

      {/* 3D Gachapon Machine & Star-Based Avatar Dress-Up + House Furniture Shop */}
      {gachaponOpen && (
        <GachaponModal
          open={gachaponOpen}
          members={memberStore.list}
          currentMember={currentMember}
          onClose={() => setGachaponOpen(false)}
          onOpenMemberSignup={handleOpenMemberModal}
          onVerifyMemberPin={handleVerifyGachaponPin}
          onRecordSpinReward={handleRecordGachaponSpin}
          onUnlockDressUpItem={handleUnlockDressUpItem}
          onToggleEquipDressUp={handleToggleEquipDressUp}
          onUnlockHouseFurniture={handleUnlockHouseFurniture}
          onToggleFurnitureVisibility={handleToggleFurnitureVisibility}
          onEnterHouse3D={handleEnterHouse3D}
          onTrigger3DSpinAnim={() => engineRef.current?.triggerGachaponSpinAnim()}
        />
      )}

      {/* Direct 3D Aisle Picking List Drawer (opens on clicking any 3D aisle balloon or shelf) */}
      {activeScene === 'shop' && pickingZoneCode && (
        <PickingListDrawer
          zoneCode={pickingZoneCode}
          initialSearchQuery={pickingSearchQuery}
          items={shopItems}
          products={products}
          checkedIds={pickingCheckedIds}
          isStaffMode={stockRoomMode && stockUnlocked}
          onQuickAddProduct={
            stockRoomMode && stockUnlocked ? handleQuickAddBalloonProduct : undefined
          }
          onToggleCheck={handleTogglePickingCheck}
          onResetTicks={handleResetPickingTicks}
          onClose={() => {
            setPickingZoneCode(null);
            if (!searchBalloonState.active) {
              engineRef.current?.setHighlightedAisles([]);
            }
          }}
        />
      )}

      {/* Admin/Staff-Only 3-Level Reset / Bulk Delete Products Modal (lazy-loaded) */}
      {stockUnlocked && resetProductsModal.open && (
        <Suspense fallback={null}>
          <ResetProductsModal
            open={resetProductsModal.open}
            items={shopItems}
            products={products}
            initialShelfCode={resetProductsModal.initialShelfCode}
            initialK1Door={resetProductsModal.initialK1Door}
            onExecuteReset={handleExecuteBulkResetProducts}
            onClose={() => setResetProductsModal({ open: false })}
          />
        </Suspense>
      )}

      {/* Real-time Supabase Loading / Success / Error Notification Toast (Staff Mode only) */}
      {stockUnlocked && (stockRoomMode || (Boolean(qrShelfCode) && qrShelfMode === 'staff')) && (
        <SyncToastBanner toast={syncToast} onDismiss={dismissSyncToast} />
      )}
    </div>
  );
}
