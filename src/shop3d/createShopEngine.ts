import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ChibiAppearance,
  buildChibiModel,
  createMemberNameSprite,
} from './chibiModel';
import { HoveredShelfInfo, getShelfDetails } from './shelfDetails';
import {
  ShopSettingsState,
  ensureStarterProducts,
  normalizeProduct,
} from './catalogStore';
import { K1_DOOR_CATEGORY_MAP, type K1DoorNumber } from './k1FridgeProducts';
import { compressImageFile, formatKbLabel } from '../lib/imageCompressor';
import {
  FESTIVAL_CATALOG,
  FESTIVAL_OPTIONS,
  getNextUpcomingFestival,
  resolveActiveFestival,
  type ConcreteFestivalId,
} from './festivalCalendar';
import { drawCounterMonitorScreen } from './promptPayQr';
import { createShopStaffNpc } from './shopStaffNpc';
import { createAisleSignage3D } from './aisleSignage3d';
import { normalizeMainZone } from './storeMapData';

export type { HoveredShelfInfo };

export interface ShopProduct {
  id?: string;
  name: string;
  size: string;
  price: number;
  zone: string;
  category?: string;
  shelf_level: number | null;
  fridge_tier?: number | null;
  barcode: string;
  image_url: string;
  hidden?: boolean;
  stock?: number;
}

export interface ShopItem {
  id: string;
  type: keyof typeof NAMES;
  x: number;
  z: number;
  rot: number;
  sx: number;
  sz: number;
  code: string;
  name: string;
  color: string;
}

export interface FocusedObjectInfo {
  id: string;
  code: string;
  title: string;
  categoryLabel: string;
  canOpenModal: boolean;
}

export interface OpenShelfPayload {
  item: ShopItem;
  initialCategory?: string;
  highlightProductId?: string;
  isStockRoomMode: boolean;
}

export type ShopViewMode = 'overview' | 'walk';
export type WalkDirection = 'forward' | 'backward' | 'left' | 'right';

export interface ShopEngineOptions {
  container: HTMLElement;
  barEl: HTMLElement;
  dlgEl: HTMLDialogElement;
  penBtn: HTMLButtonElement;
  hxBtn: HTMLButtonElement;
  hzBtn: HTMLButtonElement;
  doorBtn: HTMLButtonElement;
  homeBtn: HTMLButtonElement;
  modeBtn: HTMLButtonElement;
  dayBtn: HTMLButtonElement;
  addBtn: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  staffBubbleBtn?: HTMLButtonElement | null;
  npcGreetingEl?: HTMLDivElement | null;
  isExternalModalOpen: () => boolean;
  isStockRoomMode?: () => boolean;
  getCurrentMemberFavs: () => string[] | null;
  onToggleMemberFav: (productId: string) => void;
  onProductsChanged?: () => void;
  onLayoutMutated?: (items: ShopItem[]) => void;
  onProductsMutated?: (products: ShopProduct[]) => void;
  onHoverShelf?: (info: HoveredShelfInfo | null) => void;
  onFocusChange?: (info: FocusedObjectInfo | null) => void;
  onOpenShelf?: (payload: OpenShelfPayload) => void;
  onOpenAislePicking?: (mainZoneCode: string, anchorItem?: ShopItem) => void;
  onSettingsChanged?: (settings: ShopSettingsState, isRemote?: boolean) => void;
  onRequestStaffPin?: () => void;
  onStockLockChanged?: (unlocked: boolean) => void;
  onEnterOwnerMode?: () => void;
  onExitOwnerMode?: () => void;
  onFridgeDoorsChanged?: (doors: Record<K1DoorNumber, boolean>) => void;
  onWalkOutShop?: () => void;
  onViewModeChange?: (mode: ShopViewMode) => void;
  onWalkActivity?: () => void;
  onOpenGachapon?: () => void;
  onOpenPaymentQr?: () => void;
  onOpenAssistant?: () => void;
}

export interface ShopEngineController {
  destroy: () => void;
  getProducts: () => ShopProduct[];
  setProducts: (nextProducts: ShopProduct[]) => void;
  getItems: () => ShopItem[];
  applyRemoteLayoutItems: (remoteItems: ShopItem[]) => void;
  applyRemoteProducts: (remoteProducts: ShopProduct[]) => void;
  applyRemoteSettings: (remoteSettings: ShopSettingsState) => void;
  getSettings: () => ShopSettingsState;
  setStockCountingEnabled: (enabled: boolean) => void;
  setShowShopName: (enabled: boolean) => void;
  setPaymentQrEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean, syncRemote?: boolean) => void;
  goToZone: (zoneCode: string) => boolean;
  focusAisleZone: (zoneCode: string) => boolean;
  setHighlightedAisles: (zoneCodes: string[]) => void;
  setAisleBalloonsVisible: (visible: boolean) => void;
  navigateCharacterToShelf: (
    zoneCode: string,
    options?: { category?: string; productId?: string; openPanel?: boolean }
  ) => boolean;
  syncMemberAvatar: (member: { name: string; appearance: ChibiAppearance } | null) => void;
  focusMemberAvatar: () => void;
  unlockStockRoom: () => void;
  lockStockRoom: () => void;
  exitEditMode: () => void;
  enterStockRoomShopView: () => void;
  openFocusedModal: () => void;
  exitFocusView: () => void;
  closeNativeDialog: () => void;
  getFridgeDoors: () => Record<K1DoorNumber, boolean>;
  setFridgeDoorOpen: (door: K1DoorNumber, open: boolean) => void;
  toggleFridgeDoor: (door: K1DoorNumber) => void;
  setAllFridgeDoorsOpen: (open: boolean) => void;
  setViewMode: (mode: ShopViewMode) => void;
  getViewMode: () => ShopViewMode;
  resetWalkView: () => void;
  setVirtualWalkInput: (dir: WalkDirection, active: boolean) => void;
  triggerGachaponSpinAnim: () => void;
  isWebGLAvailable: () => boolean;
}

const NAMES = {
  shelf: 'ชั้นวางสินค้า',
  fridge: 'ตู้แช่',
  plant: 'ต้นไม้',
  counter: 'เคาน์เตอร์',
  candy: 'ชั้นลูกอม',
  liquor: 'ตู้เครื่องดื่มแอลกอฮอล์',
  chest: 'ตู้แช่ของสด',
  baskets: 'ตะกร้า',
  futureboard: 'ชั้นวางฟิวเจอร์บอร์ด',
  creamrack: 'เชลล์ตะแกรงครีมซอง',
  medicine: 'ตู้ขายยา',
} as const;

const FEST_SETTING_LABEL_MAP: Record<string, string> = Object.fromEntries(
  FESTIVAL_OPTIONS.map((o) => [o.id, o.label])
);

const KEYS: Array<[keyof ShopProduct, string]> = [
  ['name', 'ชื่อสินค้า'],
  ['size', 'ขนาด'],
  ['price', 'ราคา'],
  ['barcode', 'บาร์โค้ด'],
  ['image_url', 'ลิงก์รูป'],
];

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

const loadJson = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) || 'null') as T) || d;
  } catch {
    return d;
  }
};

const putJson = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // ignore storage quota errors
  }
};

export function createShopEngine(opts: ShopEngineOptions): ShopEngineController {
  const T = THREE;
  const MI = 0x5fb894;
  const OR = 0xd96b43;
  const CR = 0xfaf6f0;
  const OAK = 0xd8b899;
  const DK = 0x6b4f3f;
  const PAS = [0xf6a5b8, 0xffd86b, 0x8fd6c0, 0xf4a261, 0xa9c8f5, 0xc7b0ea];

  const isSoftwareGl = (() => {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  })();

  const isMobileOrTablet = (() => {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const uaTouch = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '');
    const ipadDesktopUa =
      navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
    return coarse || uaTouch || ipadDesktopUa;
  })();

  let R: THREE.WebGLRenderer;
  try {
    R = new T.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobileOrTablet,
      powerPreference: 'high-performance',
    });
  } catch {
    return {
      destroy: () => {},
      getProducts: () => [],
      setProducts: () => {},
      getItems: () => [],
      applyRemoteLayoutItems: () => {},
      applyRemoteProducts: () => {},
      applyRemoteSettings: () => {},
      getSettings: () => ({
        fest: 'auto',
        sound: false,
        stockCountingEnabled: false,
        showShopName: false,
        paymentQrEnabled: true,
      }),
      setStockCountingEnabled: () => {},
      setShowShopName: () => {},
      setPaymentQrEnabled: () => {},
      setSoundEnabled: () => {},
      goToZone: () => false,
      focusAisleZone: () => false,
      setHighlightedAisles: () => {},
      setAisleBalloonsVisible: () => {},
      navigateCharacterToShelf: () => false,
      syncMemberAvatar: () => {},
      focusMemberAvatar: () => {},
      unlockStockRoom: () => {},
      lockStockRoom: () => {},
      exitEditMode: () => {},
      enterStockRoomShopView: () => {},
      openFocusedModal: () => {},
      exitFocusView: () => {},
      closeNativeDialog: () => {},
      getFridgeDoors: () => ({ 1: false, 2: false, 3: false }),
      setFridgeDoorOpen: () => {},
      toggleFridgeDoor: () => {},
      setAllFridgeDoorsOpen: () => {},
      setViewMode: () => {},
      getViewMode: () => 'overview',
      resetWalkView: () => {},
      setVirtualWalkInput: () => {},
      triggerGachaponSpinAnim: () => {},
      isWebGLAvailable: () => false,
    };
  }

  const shadowEnabled = !isSoftwareGl && !isMobileOrTablet;
  const maxTexAniso = isMobileOrTablet ? 1 : Math.min(4, R.capabilities.getMaxAnisotropy());

  R.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileOrTablet ? 1.35 : 1.75)
  );
  R.setSize(window.innerWidth, window.innerHeight);
  R.shadowMap.enabled = shadowEnabled;
  if (shadowEnabled) {
    R.shadowMap.type = T.PCFShadowMap;
  }
  opts.container.prepend(R.domElement);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  R.domElement.addEventListener('webglcontextlost', onContextLost, false);

  const S = new T.Scene();
  const cam = new T.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);
  cam.position.set(-13, 18, 23);
  if (window.innerWidth < window.innerHeight) cam.position.multiplyScalar(1.6);

  const oc = new OrbitControls(cam, R.domElement);
  oc.enableDamping = !isSoftwareGl;
  oc.dampingFactor = 0.08;
  oc.rotateSpeed = 0.6;
  oc.maxPolarAngle = 1.52;
  oc.minDistance = 1.05;
  oc.maxDistance = 80;

  const hemi = new T.HemisphereLight(0xffffff, 0xc9b8a0, shadowEnabled ? 0.75 : 0.84);
  const sun = new T.DirectionalLight(0xfff1dd, 0.6);
  sun.position.set(6, 14, 9);
  sun.castShadow = shadowEnabled;
  if (shadowEnabled) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17 });
  }
  S.add(hemi, sun);

  const MC: Record<string, THREE.MeshStandardMaterial> = {};
  const mat = (c: number | string, o?: THREE.MeshStandardMaterialParameters) =>
    o
      ? new T.MeshStandardMaterial({ color: c, roughness: 0.7, ...o })
      : MC[String(c)] || (MC[String(c)] = new T.MeshStandardMaterial({ color: c, roughness: 0.7 }));

  // Low-poly geometry cache: small props & mobile/tablet use 12-triangle BoxGeometry;
  // large desktop furniture uses lightweight 1-segment bevel for identical silhouette at ~65% fewer triangles.
  const GC: Record<string, THREE.BufferGeometry> = {};
  function rg(w: number, h: number, d: number): THREE.BufferGeometry {
    const rw = Math.round(w * 1000) / 1000;
    const rh = Math.round(h * 1000) / 1000;
    const rd = Math.round(d * 1000) / 1000;
    const k = `${rw},${rh},${rd}`;
    if (GC[k]) return GC[k];

    const useSimpleBox =
      isMobileOrTablet || Math.max(rw, rh, rd) <= 0.65 || Math.min(rw, rh, rd) <= 0.07;
    if (useSimpleBox) {
      return (GC[k] = new T.BoxGeometry(rw, rh, rd));
    }

    const b = Math.min(0.05, rw / 5, rh / 5, rd / 5);
    const x = rw / 2 - b;
    const y = rh / 2 - b;
    const s = new T.Shape();
    s.moveTo(-x, -y);
    s.lineTo(x, -y);
    s.lineTo(x, y);
    s.lineTo(-x, y);
    const g = new T.ExtrudeGeometry(s, {
      depth: rd - 2 * b,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
    });
    g.translate(0, 0, -(rd - 2 * b) / 2);
    return (GC[k] = g);
  }

  const CYLC: Record<string, THREE.CylinderGeometry> = {};
  const BALLC: Record<string, THREE.SphereGeometry> = {};
  const cylSegs = isMobileOrTablet ? 8 : 10;
  const ballSegW = isMobileOrTablet ? 8 : 10;
  const ballSegH = isMobileOrTablet ? 6 : 7;

  function mesh(
    p: THREE.Object3D,
    g: THREE.BufferGeometry,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number
  ) {
    const material = typeof c === 'object' ? c : mat(c);
    const m = new T.Mesh(g, material);
    m.position.set(x, y, z);
    if (shadowEnabled) {
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      const maxDim = bb
        ? Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z)
        : 1;
      const allowShadow = maxDim >= 0.72;
      m.castShadow = allowShadow && !material.transparent;
      m.receiveShadow = allowShadow;
    } else {
      m.castShadow = false;
      m.receiveShadow = false;
    }
    p.add(m);
    return m;
  }

  const box = (
    p: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number
  ) => mesh(p, rg(w, h, d), c, x, y, z);

  const cyl = (
    p: THREE.Object3D,
    r: number,
    h: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number,
    r2 = r
  ) => {
    const key = `${Math.round(r * 1000)},${Math.round(r2 * 1000)},${Math.round(h * 1000)}`;
    const geo = CYLC[key] || (CYLC[key] = new T.CylinderGeometry(r, r2, h, cylSegs));
    return mesh(p, geo, c, x, y, z);
  };

  const ball = (
    p: THREE.Object3D,
    r: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const key = String(Math.round(r * 1000));
    const geo = BALLC[key] || (BALLC[key] = new T.SphereGeometry(r, ballSegW, ballSegH));
    return mesh(p, geo, c, x, y, z);
  };

  /* อาคาร (คงโครงสร้างและพิกัดเดิม 100%) */
  const CREAM = 0xf3ecdd;
  const BR = 0xc4684a;
  box(S, 27, 0.3, 19, 0xe6e0d5, 0, -0.3, 1.5);
  box(S, 27, 0.04, 3, 0x77777d, 0, -0.13, 9.5);
  for (let i = 0; i < 9; i++) box(S, 1.4, 0.02, 0.14, 0xffffff, -12 + i * 3, -0.1, 9.5);

  // Replace 264 individual beveled floor tile meshes with 1 single textured checkerboard mesh (saves 263 draw calls & ~15k tris)
  const floorCv = document.createElement('canvas');
  floorCv.width = 64;
  floorCv.height = 64;
  const floorCtx = floorCv.getContext('2d');
  if (floorCtx) {
    floorCtx.fillStyle = '#faf6f0';
    floorCtx.fillRect(0, 0, 64, 64);
    floorCtx.fillStyle = '#bfe0d2';
    floorCtx.fillRect(32, 0, 32, 32);
    floorCtx.fillRect(0, 32, 32, 32);
  }
  const floorTex = new T.CanvasTexture(floorCv);
  floorTex.wrapS = T.RepeatWrapping;
  floorTex.wrapT = T.RepeatWrapping;
  floorTex.repeat.set(11, 6);
  floorTex.magFilter = T.NearestFilter;
  floorTex.minFilter = T.LinearFilter;
  floorTex.generateMipmaps = false;
  const floorMesh = mesh(
    S,
    new T.BoxGeometry(22, 0.1, 12),
    mat(0xffffff, { map: floorTex, roughness: 0.72 }),
    0,
    -0.04,
    -1
  );
  floorMesh.castShadow = false;
  floorMesh.receiveShadow = shadowEnabled;

  const glass = mat(0xcfefff, { transparent: true, opacity: 0.14, depthWrite: false });
  const bulb = mat(0xfff0c8, { emissive: 0xffc870, emissiveIntensity: 0.2 });
  const lamps: THREE.PointLight[] = [];
  const doors = new T.Group();
  S.add(doors);

  // กลุ่มผนังห้อง กระจก เสา และโครงอาคารสำหรับเป็นตัวบังการคลิก (Occluder) และคำนวณการชน
  const occluderGroup = new T.Group();
  occluderGroup.userData.isOccluder = true;
  occluderGroup.userData.stopPropagation = true;
  S.add(occluderGroup);

  interface ColliderOBB {
    cx: number;
    cz: number;
    hx: number;
    hz: number;
    cos: number;
    sin: number;
  }

  const makeAxisCollider = (cx: number, cz: number, hx: number, hz: number): ColliderOBB => ({
    cx,
    cz,
    hx,
    hz,
    cos: 1,
    sin: 0,
  });

  // ตัวตรวจจับการชนของผนังอาคารทุกด้านและเสา (เว้นช่องประตูเลื่อนเข้า-ออกไว้ที่ x=-4.4 และ x=8.2)
  const STATIC_WALL_COLLIDERS: ColliderOBB[] = [
    // ผนังด้านหลัง (z = -7)
    makeAxisCollider(0, -7, 11.1, 0.12),
    // ผนังกระจกด้านซ้าย (x = -11)
    makeAxisCollider(-11, -1, 0.12, 6.1),
    // ผนังด้านขวาสุด (x = 11)
    makeAxisCollider(11, -1, 0.12, 6.1),
    // ผนังกั้นระหว่างห้องหลักและห้อง 20 บาท (x = 6)
    makeAxisCollider(6, -1, 0.12, 6.1),
    // ผนังกระจกด้านหน้าช่วงที่ 1 (-11 ถึง -5.55)
    makeAxisCollider(-8.275, 5, 2.725, 0.12),
    // ผนังกระจกด้านหน้าช่วงที่ 2 (-3.25 ถึง 6.0)
    makeAxisCollider(1.375, 5, 4.625, 0.12),
    // ผนังกระจกด้านหน้าช่วงที่ 3 (6.0 ถึง 7.05)
    makeAxisCollider(6.525, 5, 0.525, 0.12),
    // ผนังกระจกด้านหน้าช่วงที่ 4 (9.35 ถึง 11.0)
    makeAxisCollider(10.175, 5, 0.825, 0.12),
    // เสาหน้าร้านทั้ง 5 ต้น
    makeAxisCollider(-11, 5, 0.2, 0.2),
    makeAxisCollider(-5.6, 5, 0.2, 0.2),
    makeAxisCollider(-3.2, 5, 0.2, 0.2),
    makeAxisCollider(6, 5, 0.2, 0.2),
    makeAxisCollider(11, 5, 0.2, 0.2),
    // ตู้หมุนกาชาปอง 3D ด้านขวาหน้าประตูทางเข้าหลัก
    makeAxisCollider(-3.14, 5.56, 0.3, 0.28),
  ];

  function wall(x: number, z: number, w: number, ry: number) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.userData.isOccluder = true;
    g.userData.stopPropagation = true;
    occluderGroup.add(g);
    box(g, w, 2.2, 0.04, glass, 0, 1.55, 0);
    box(g, w, 0.16, 0.18, MI, 0, 2.72, 0);
    box(g, w, 0.1, 0.16, MI, 0, 0.55, 0);
    const n = Math.ceil(w / 2.5);
    for (let i = 0; i <= n; i++) box(g, 0.1, 2.2, 0.12, MI, -w / 2 + (i * w) / n, 1.6, 0);
    const b = Math.round(w / 0.6);
    const u = w / b;
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < b; i++) {
        box(g, u - 0.05, 0.21, 0.18, BR, -w / 2 + (i + 0.5) * u, 0.14 + r * 0.24, 0);
      }
    }
  }

  wall(-8.25, 5, 5.5, 0);
  wall(1.35, 5, 9.3, 0);
  wall(6.55, 5, 1.1, 0);
  wall(10.15, 5, 1.7, 0);
  wall(-11, -1, 12, Math.PI / 2);

  // ผนังหลัง (z = -7) ปิดทึบเรียบร้อย (ไม่มีห้องสต็อคต่อเติมด้านหลัง)
  box(occluderGroup, 22, 2.8, 0.2, CREAM, 0, 1.4, -7);
  box(occluderGroup, 22.1, 0.18, 0.3, MI, 0, 2.88, -7);

  for (const [w, d, x, z] of [
    [0.2, 12, 11, -1],
    [0.2, 12, 6, -1],
  ]) {
    box(occluderGroup, w, 2.8, d, CREAM, x, 1.4, z);
    box(occluderGroup, w + 0.1, 0.18, d + 0.1, MI, x, 2.88, z);
  }
  for (const x of [-11, -5.6, -3.2, 6, 11]) box(occluderGroup, 0.4, 3, 0.4, CREAM, x, 1.5, 5);
  const entranceDoors: Array<{
    idx: number;
    x: number;
    group: THREE.Group;
    leftLeaf: THREE.Group;
    rightLeaf: THREE.Group;
    hitbox: THREE.Mesh;
    slide: number;
  }> = [];
  const doorHitboxMat = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: T.DoubleSide,
  });
  [-4.4, 8.2].forEach((X, idx) => {
    const doorGroup = new T.Group();
    doorGroup.userData.entranceDoorIdx = idx;
    doorGroup.userData.entranceDoorX = X;
    doors.add(doorGroup);

    // วงกบด้านข้าง รางเลื่อนด้านบน และพรมหน้าประตู (โครงสร้างเดิม)
    for (const k of [-1, 1]) {
      box(doorGroup, 0.08, 2.5, 0.12, 0xe8ecec, X + k * 1.12, 1.3, 5);
    }
    box(doorGroup, 2.3, 0.1, 0.14, 0xe8ecec, X, 2.55, 5);
    box(doorGroup, 1.8, 0.04, 0.8, OR, X, 0, 5.55);

    // บานประตูกระจกเลื่อนซ้าย-ขวา (เลื่อนเปิด-ปิดจริงเมื่อเดินเข้า/ออกร้าน)
    const leftLeaf = new T.Group();
    box(leftLeaf, 1.05, 2.4, 0.05, glass, X - 0.56, 1.25, 5);
    box(leftLeaf, 0.06, 0.7, 0.08, 0x999999, X - 0.14, 1.2, 5.09);
    box(leftLeaf, 0.06, 0.7, 0.08, 0x999999, X - 0.14, 1.2, 4.91);
    doorGroup.add(leftLeaf);

    const rightLeaf = new T.Group();
    box(rightLeaf, 1.05, 2.4, 0.05, glass, X + 0.56, 1.25, 5);
    box(rightLeaf, 0.06, 0.7, 0.08, 0x999999, X + 0.14, 1.2, 5.09);
    box(rightLeaf, 0.06, 0.7, 0.08, 0x999999, X + 0.14, 1.2, 4.91);
    doorGroup.add(rightLeaf);

    // พื้นที่รับการคลิกเต็มช่องประตู (กดได้แม้บานกระจกกำลังเลื่อนเปิดอยู่)
    const hitbox = new T.Mesh(new T.BoxGeometry(2.24, 2.5, 0.28), doorHitboxMat);
    hitbox.position.set(X, 1.25, 5);
    hitbox.userData.isDoorHitbox = true;
    hitbox.userData.entranceDoorIdx = idx;
    doorGroup.add(hitbox);

    entranceDoors.push({ idx, x: X, group: doorGroup, leftLeaf, rightLeaf, hitbox, slide: 0 });
  });

  // --- Low-Poly Pastel 3D Gachapon Machine (วางหน้าประตูด้านขวาทางเข้าหลัก) ---
  const gachaponGroup = new T.Group();
  gachaponGroup.position.set(-3.14, 0, 5.56);
  gachaponGroup.userData.isGachapon = true;
  S.add(gachaponGroup);

  const gachaPink = 0xf7b2c6;
  const gachaPinkDeep = 0xe88ea9;
  const gachaCream = 0xfdf8f1;
  const gachaWhite = 0xffffff;
  const gachaGold = 0xf6c95e;
  const gachaGlassMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    metalness: 0.05,
    depthWrite: false,
  });

  // ขาตั้ง 4 มุม + ฐานสีขาว
  for (const [fx, fz] of [
    [-0.21, -0.18],
    [0.21, -0.18],
    [-0.21, 0.18],
    [0.21, 0.18],
  ]) {
    cyl(gachaponGroup, 0.036, 0.05, gachaPinkDeep, fx, 0.025, fz);
  }
  box(gachaponGroup, 0.54, 0.07, 0.48, gachaWhite, 0, 0.08, 0);

  // ตัวตู้ทรงมินิมอลโทนครีม + แผงหน้าสีชมพูพาสเทล
  box(gachaponGroup, 0.5, 0.78, 0.44, gachaCream, 0, 0.5, 0);
  box(gachaponGroup, 0.42, 0.68, 0.03, gachaPink, 0, 0.5, 0.215);
  // ขอบตกแต่งด้านบนของตัวตู้
  box(gachaponGroup, 0.54, 0.07, 0.48, gachaPink, 0, 0.91, 0);
  box(gachaponGroup, 0.46, 0.03, 0.42, gachaWhite, 0, 0.955, 0);

  // แผ่นหน้าปัดสีขาว + ช่องหยอดเหรียญ
  const dialPlate = new T.Mesh(
    new T.CylinderGeometry(0.125, 0.125, 0.025, 16),
    mat(gachaWhite)
  );
  dialPlate.rotation.x = Math.PI / 2;
  dialPlate.position.set(-0.02, 0.62, 0.235);
  gachaponGroup.add(dialPlate);
  // ช่องหยอดเหรียญเล็กด้านขวา
  box(gachaponGroup, 0.045, 0.075, 0.025, gachaWhite, 0.15, 0.65, 0.235);
  box(gachaponGroup, 0.012, 0.045, 0.03, 0x5c463d, 0.15, 0.65, 0.24);

  // ลูกบิดหมุนด้านหน้า (หมุนได้จริงตอนสุ่มกาชาปอง)
  const gachaponKnob = new T.Group();
  gachaponKnob.position.set(-0.02, 0.62, 0.255);
  const knobHub = new T.Mesh(
    new T.CylinderGeometry(0.055, 0.06, 0.038, 12),
    mat(gachaPinkDeep)
  );
  knobHub.rotation.x = Math.PI / 2;
  gachaponKnob.add(knobHub);
  box(gachaponKnob, 0.155, 0.034, 0.038, gachaCream, 0, 0, 0.02);
  gachaponGroup.add(gachaponKnob);

  // ช่องรับลูกกาชาปองด้านล่าง
  box(gachaponGroup, 0.2, 0.17, 0.04, gachaWhite, 0, 0.27, 0.228);
  box(gachaponGroup, 0.15, 0.12, 0.045, 0x4c3b34, 0, 0.265, 0.232);
  box(gachaponGroup, 0.22, 0.03, 0.09, gachaCream, 0, 0.18, 0.25);

  // ลูกบอลรางวัลที่เด้งออกมาในช่องรับตอนหมุน
  const gachaponDropBall = new T.Mesh(
    new T.SphereGeometry(0.046, 8, 6),
    mat(0xffe17d)
  );
  gachaponDropBall.position.set(0, 0.24, 0.255);
  gachaponDropBall.visible = false;
  gachaponGroup.add(gachaponDropBall);

  // โดมใสใส่ลูกบอลหลากสีสไตล์ Low-poly
  const gachaponCapsulesGroup = new T.Group();
  gachaponCapsulesGroup.position.set(0, 0.97, 0);
  gachaponGroup.add(gachaponCapsulesGroup);

  const capsuleColors = [
    0xf7a8c0, 0x8ad6b8, 0xffe382, 0x9fd0f5, 0xcbb4ee, 0xfbb196, 0xfff4d6,
  ];
  const capsuleGeo = new T.SphereGeometry(0.064, 8, 6);
  const capsuleCoords: Array<[number, number, number]> = [
    [-0.12, 0.07, 0.07],
    [0.01, 0.07, 0.11],
    [0.12, 0.07, 0.05],
    [-0.08, 0.07, -0.09],
    [0.07, 0.07, -0.1],
    [0.0, 0.07, -0.01],
    [-0.11, 0.18, -0.02],
    [0.02, 0.18, 0.07],
    [0.11, 0.18, -0.04],
    [-0.02, 0.18, -0.1],
    [-0.06, 0.29, 0.04],
    [0.07, 0.29, 0.02],
    [0.0, 0.29, -0.07],
    [0.01, 0.38, 0.0],
  ];
  capsuleCoords.forEach(([cx, cy, cz], idx) => {
    const cap = new T.Mesh(capsuleGeo, mat(capsuleColors[idx % capsuleColors.length]));
    cap.position.set(cx, cy, cz);
    gachaponCapsulesGroup.add(cap);
  });

  // โดมแก้วใส Low-poly (ทรงกระบอก + ครึ่งทรงกลม)
  const domeCyl = new T.Mesh(
    new T.CylinderGeometry(0.225, 0.225, 0.38, 16, 1, true),
    gachaGlassMat
  );
  domeCyl.position.set(0, 1.155, 0);
  const domeTop = new T.Mesh(
    new T.SphereGeometry(0.225, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    gachaGlassMat
  );
  domeTop.position.set(0, 1.345, 0);
  gachaponGroup.add(domeCyl, domeTop);

  // ฝาครอบโดมสีชมพูพาสเทล + ดาวทองจิ๋วด้านบน
  cyl(gachaponGroup, 0.19, 0.065, gachaPink, 0, 1.54, 0, 0.215);
  cyl(gachaponGroup, 0.07, 0.035, gachaCream, 0, 1.585, 0);
  const gachaponStarTop = new T.Mesh(
    new T.OctahedronGeometry(0.062, 0),
    mat(gachaGold, { emissive: 0xf4c44e, emissiveIntensity: 0.25 })
  );
  gachaponStarTop.scale.set(1, 1.1, 0.52);
  gachaponStarTop.position.set(0, 1.665, 0);
  gachaponGroup.add(gachaponStarTop);

  let gachaponSpinTimer = 0;
  const GACHA_SPIN_DURATION = 2.0;
  function triggerGachaponSpinAnim() {
    gachaponSpinTimer = GACHA_SPIN_DURATION;
    gachaponDropBall.visible = false;
  }

  const initialStoredSet = loadJson<Partial<ShopSettingsState>>('kookkik-set', {});
  let showShopNameFlag = initialStoredSet.showShopName === true;
  let paymentQrEnabledFlag = initialStoredSet.paymentQrEnabled !== false;

  const counterScreenCanvas = document.createElement('canvas');
  counterScreenCanvas.width = 512;
  counterScreenCanvas.height = 320;
  const counterScreenTex = new T.CanvasTexture(counterScreenCanvas);
  counterScreenTex.anisotropy = maxTexAniso;
  const counterScreenMat = new T.MeshBasicMaterial({ map: counterScreenTex });

  function updateCounterMonitorTexture() {
    drawCounterMonitorScreen(counterScreenCanvas, paymentQrEnabledFlag, showShopNameFlag);
    counterScreenTex.needsUpdate = true;
  }
  updateCounterMonitorTexture();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => updateCounterMonitorTexture()).catch(() => {});
  }

  const signScale = isMobileOrTablet ? 0.5 : 0.65;
  const cv = document.createElement('canvas');
  cv.width = Math.round(1024 * signScale);
  cv.height = Math.round(192 * signScale);
  const tx = new T.CanvasTexture(cv);
  tx.anisotropy = maxTexAniso;
  function sign() {
    const c = cv.getContext('2d');
    if (!c) return;
    c.save();
    c.scale(signScale, signScale);
    c.fillStyle = '#5FB894';
    c.fillRect(0, 0, 1024, 192);
    if (showShopNameFlag) {
      c.font = '700 100px Mali,sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#fff';
      c.fillText('kookkikminimart', 512, 100, 960);
    }
    c.restore();
    tx.needsUpdate = true;
  }
  sign();
  if (document.fonts) document.fonts.load('700 100px Mali').then(sign, sign);
  const signM = mat(0xffffff, { map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0 });
  box(S, 2.9, 0.08, 1, MI, -4.4, 3.12, 5.4).rotation.x = 0.3;
  box(S, 2.9, 0.55, 0.1, MI, -4.4, 2.75, 5.86);
  mesh(S, new T.PlaneGeometry(2.8, 0.52), signM, -4.4, 2.75, 5.92);

  const c20 = document.createElement('canvas');
  c20.width = Math.round(1024 * signScale);
  c20.height = Math.round(192 * signScale);
  const t20 = new T.CanvasTexture(c20);
  t20.anisotropy = maxTexAniso;
  function sign20() {
    const c = c20.getContext('2d');
    if (!c) return;
    c.save();
    c.scale(signScale, signScale);
    c.fillStyle = '#D96B43';
    c.fillRect(0, 0, 1024, 192);
    c.font = '700 90px Mali,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.fillText('ทุกอย่าง 20 บาทขึ้นไป', 512, 100, 970);
    c.restore();
    t20.needsUpdate = true;
  }
  sign20();
  if (document.fonts) document.fonts.load('700 90px Mali', 'ทุก').then(sign20, sign20);
  mesh(S, new T.PlaneGeometry(2.8, 0.52), mat(0xffffff, { map: t20 }), 8.2, 2.9, 5.25);

  /* ประตูหลังร้านสำหรับกดเข้าสู่มุมมองเจ้าของร้าน (รหัส 6 หลัก) */
  let stockUnlocked = false;
  const backDoorInteract = new T.Group();
  S.add(backDoorInteract);

  // วงกบประตูหลังร้าน (x = -4.7, z = -6.92)
  box(backDoorInteract, 0.14, 2.55, 0.22, MI, -5.7, 1.275, -6.92);
  box(backDoorInteract, 0.14, 2.55, 0.22, MI, -3.7, 1.275, -6.92);
  box(backDoorInteract, 2.14, 0.14, 0.22, MI, -4.7, 2.52, -6.92);

  // บานประตูหลังร้านแบบปิดแนบผนัง
  const backDoorPivot = new T.Group();
  backDoorPivot.position.set(-5.65, 0, -6.9);
  backDoorInteract.add(backDoorPivot);
  box(backDoorPivot, 1.9, 2.44, 0.08, OAK, 0.95, 1.22, 0);
  for (const py of [0.62, 1.72]) {
    box(backDoorPivot, 1.42, 0.78, 0.03, 0xc9a37e, 0.95, py, 0.048);
  }
  // มือจับทองเหลืองด้านในร้าน
  box(backDoorPivot, 0.09, 0.42, 0.08, 0xd9b24c, 1.66, 1.18, 0.07);
  ball(backDoorPivot, 0.075, 0xd9b24c, 1.66, 1.4, 0.09);

  // แป้นกดรหัส 6 หลักติดผนังข้างประตูหลังร้าน
  box(backDoorInteract, 0.28, 0.4, 0.07, 0x353c45, -3.42, 1.38, -6.86);
  box(backDoorInteract, 0.22, 0.08, 0.02, 0x1e252b, -3.42, 1.5, -6.82);
  const keypadLedMat = mat(0xff3b30, { emissive: 0xff3b30, emissiveIntensity: 0.9 });
  ball(backDoorInteract, 0.026, keypadLedMat, -3.35, 1.5, -6.8);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      box(
        backDoorInteract,
        0.042,
        0.036,
        0.025,
        0xeaf0f5,
        -3.48 + c * 0.06,
        1.4 - r * 0.055,
        -6.815
      );
    }
  }

  // ป้ายไฟ 3D สีแดงคำว่า "EXIT" ติดตรงหน้าประตูสต็อค (แสดงเฉพาะตอนเจ้าของร้านล็อกอินเข้าโหมดหลังร้านแล้วเท่านั้น)
  const ownerExitSignGroup = new T.Group();
  ownerExitSignGroup.position.set(-4.7, 1.72, -6.805);
  ownerExitSignGroup.visible = false;
  S.add(ownerExitSignGroup);

  const exitSignFrameGeo = new T.BoxGeometry(1.24, 0.48, 0.06);
  const exitSignFrameMat = new T.MeshStandardMaterial({
    color: 0xb82828,
    roughness: 0.38,
    metalness: 0.12,
  });
  const exitSignFrame = new T.Mesh(exitSignFrameGeo, exitSignFrameMat);
  ownerExitSignGroup.add(exitSignFrame);

  const exitCv = document.createElement('canvas');
  exitCv.width = 512;
  exitCv.height = 196;
  const exitTx = new T.CanvasTexture(exitCv);
  function drawExitSign() {
    const c = exitCv.getContext('2d');
    if (!c) return;
    c.fillStyle = '#e03e3e';
    c.fillRect(0, 0, 512, 196);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 10;
    c.strokeRect(12, 12, 488, 172);
    c.font = '800 112px Mali, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.fillText('EXIT', 256, 102);
    exitTx.needsUpdate = true;
  }
  drawExitSign();
  if (document.fonts) document.fonts.load('800 112px Mali', 'EXIT').then(drawExitSign, drawExitSign);

  const exitFaceGeo = new T.PlaneGeometry(1.14, 0.4);
  const exitFaceMat = new T.MeshStandardMaterial({
    map: exitTx,
    emissive: 0xffffff,
    emissiveMap: exitTx,
    emissiveIntensity: 0.42,
    roughness: 0.32,
  });
  const exitFaceMesh = new T.Mesh(exitFaceGeo, exitFaceMat);
  exitFaceMesh.position.set(0, 0, 0.036);
  ownerExitSignGroup.add(exitFaceMesh);

  /* ทางเท้า & เสาไฟถนน */
  box(S, 27, 0.3, 1.2, 0xe6e0d5, 0, -0.3, 11.6);
  for (const x of [-9, 9]) {
    cyl(S, 0.08, 4.4, 0x55606a, x, 2.05, 11.5, 0.12);
    box(S, 0.1, 0.1, 1.5, 0x55606a, x, 4.25, 10.8);
    box(S, 0.55, 0.18, 0.45, 0x55606a, x, 4.2, 10);
    ball(S, 0.17, bulb, x, 4.06, 10);
    const l = new T.PointLight(0xffd58a, 0, 12);
    l.position.set(x, 3.8, 9.6);
    S.add(l);
    lamps.push(l);
  }
  for (const x of [-7, 0, 8]) {
    const l = new T.PointLight(0xffc880, 0, 9);
    l.position.set(x, 2.4, 0);
    S.add(l);
    lamps.push(l);
  }

  /* ลายถุงผงซักฟอกห่อใหญ่พร้อมรูปเครื่องซักผ้า (แคชตามสี) */
  const detergentFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getDetergentFrontMat(hex: string): THREE.MeshStandardMaterial {
    if (detergentFrontMatCache[hex]) return detergentFrontMatCache[hex];
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 280;
    const ctx = c.getContext('2d');
    if (ctx) {
      // พื้นถุงสีสด + แถบโค้งด้านบน
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 256, 280);

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(128, 30, 150, 0, Math.PI, false);
      ctx.fill();

      // แถบหัวถุงสีขาว/เหลือง
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(18, 16, 220, 30);
      ctx.fillStyle = hex;
      ctx.fillRect(36, 24, 184, 14);

      // กรอบวงกลมรองหลังเครื่องซักผ้า
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(128, 158, 86, 0, Math.PI * 2);
      ctx.fill();

      // ตัวเครื่องซักผ้าฝาหน้า (วาดชัดๆ กลางถุง)
      const wx = 58;
      const wy = 78;
      const ww = 140;
      const wh = 160;
      const r = 18;
      ctx.beginPath();
      ctx.moveTo(wx + r, wy);
      ctx.arcTo(wx + ww, wy, wx + ww, wy + wh, r);
      ctx.arcTo(wx + ww, wy + wh, wx, wy + wh, r);
      ctx.arcTo(wx, wy + wh, wx, wy, r);
      ctx.arcTo(wx, wy, wx + ww, wy, r);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#3f5168';
      ctx.stroke();

      // แผงปุ่มด้านบนเครื่องซักผ้า
      ctx.fillStyle = '#e7eef7';
      ctx.fillRect(wx + 6, wy + 6, ww - 12, 30);
      ctx.strokeStyle = '#b4c4d8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + 6, wy + 36);
      ctx.lineTo(wx + ww - 6, wy + 36);
      ctx.stroke();

      // ช่องใส่ผงซักฟอก + ปุ่มหมุน
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx + 16, wy + 13, 40, 14);
      ctx.strokeStyle = '#7e93ad';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(wx + 16, wy + 13, 40, 14);

      ctx.fillStyle = '#3f5168';
      ctx.beginPath();
      ctx.arc(wx + 92, wy + 20, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5FB894';
      ctx.beginPath();
      ctx.arc(wx + 114, wy + 20, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D96B43';
      ctx.beginPath();
      ctx.arc(wx + 127, wy + 20, 5, 0, Math.PI * 2);
      ctx.fill();

      // ฝาถังซักทรงกลม + น้ำวนสีฟ้า + ฟองสบู่
      const cx = 128;
      const cy = 166;
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.fillStyle = '#cfdbe8';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#3f5168';
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 37, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#d9f2ff';
      ctx.fillRect(cx - 40, cy - 40, 80, 80);
      // คลื่นน้ำซักผ้า
      ctx.fillStyle = '#4da9f0';
      ctx.beginPath();
      ctx.moveTo(cx - 42, cy + 4);
      ctx.quadraticCurveTo(cx - 18, cy - 12, cx, cy + 4);
      ctx.quadraticCurveTo(cx + 18, cy + 18, cx + 42, cy + 2);
      ctx.lineTo(cx + 42, cy + 42);
      ctx.lineTo(cx - 42, cy + 42);
      ctx.closePath();
      ctx.fill();
      // ฟองสบู่ในถังซัก
      for (const [bx, by, br] of [
        [-14, -8, 9],
        [10, -12, 7],
        [2, 2, 8],
        [-18, 12, 6],
        [18, 8, 7],
      ]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + bx, cy + by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ฟองสบู่รอบเครื่องซักผ้าบนหน้าถุง
      for (const [bx, by, br] of [
        [34, 92, 11],
        [222, 98, 10],
        [38, 226, 9],
        [220, 220, 12],
        [204, 66, 7],
      ]) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.55 });
    detergentFrontMatCache[hex] = m;
    return m;
  }

  /* ลายถุงน้ำยาปรับผ้านุ่ม (ผ้าพับนุ่ม + ดอกไม้ + ตัววิงค์) และถุงน้ำยารีดผ้าเรียบ (รูปเตารีด) */
  const softenerFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getSoftenerFrontMat(
    hex: string,
    petalHex: string,
    variant: 'flower' | 'iron'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + petalHex + '|' + variant;
    if (softenerFrontMatCache[key]) return softenerFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 280;
    const ctx = c.getContext('2d');
    if (ctx) {
      // พื้นถุงสีพาสเทล + แถบหัวถุงเหมือนถุงซักฟอก
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 256, 280);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(128, 34, 148, 0, Math.PI, false);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(20, 16, 216, 26);
      ctx.fillStyle = hex;
      ctx.fillRect(42, 23, 172, 12);

      // วงกลมรองพื้นด้านหลังให้ลายเด่นชัด
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.arc(128, 158, 92, 0, Math.PI * 2);
      ctx.fill();

      const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      const drawWink = (x: number, y: number, r: number) => {
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x + r * 0.22, y - r * 0.22, x + r, y);
        ctx.quadraticCurveTo(x + r * 0.22, y + r * 0.22, x, y + r);
        ctx.quadraticCurveTo(x - r * 0.22, y + r * 0.22, x - r, y);
        ctx.quadraticCurveTo(x - r * 0.22, y - r * 0.22, x, y - r);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      };

      if (variant === 'flower') {
        // กองผ้าพับนุ่มๆ 3 ชั้นด้านล่างกลางถุง
        const folds: Array<[number, string]> = [
          [200, '#ffffff'],
          [172, '#fff5fa'],
          [144, '#ffffff'],
        ];
        for (const [fy, fcol] of folds) {
          drawRoundedRect(46, fy, 164, 34, 16);
          ctx.fillStyle = fcol;
          ctx.fill();
          ctx.lineWidth = 4.5;
          ctx.strokeStyle = '#5c4b51';
          ctx.stroke();
          // รอยพับผ้าด้านข้าง
          ctx.beginPath();
          ctx.moveTo(76, fy + 17);
          ctx.lineTo(186, fy + 17);
          ctx.strokeStyle = 'rgba(92,75,81,0.22)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // ใบไม้และดอกไม้บาน 5 กลีบวางบนกองผ้าพับ (ไม่มีเส้นไอระเหย)
        const cx = 132;
        const cy = 112;
        ctx.fillStyle = '#5FB894';
        ctx.save();
        ctx.translate(cx - 42, cy + 28);
        ctx.rotate(-0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(cx + 42, cy + 28);
        ctx.rotate(0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        for (let k = 0; k < 5; k++) {
          const ang = (k * Math.PI * 2) / 5 - Math.PI / 2;
          const px = cx + Math.cos(ang) * 28;
          const py = cy + Math.sin(ang) * 28;
          ctx.beginPath();
          ctx.arc(px, py, 22, 0, Math.PI * 2);
          ctx.fillStyle = petalHex;
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd859';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#fff7d1';
        ctx.stroke();

        // ตัววิงค์วิบวับ (ไม่มีไอระเหย)
        drawWink(46, 94, 15);
        drawWink(210, 92, 16);
        drawWink(214, 168, 12);
        drawWink(40, 174, 11);
      } else {
        // แถวล่าง: น้ำยาฉีดก่อนรีดผ้า — รูปผ้าเรียบด้านล่าง + รูปเตารีดชัดๆ ตรงกลาง
        drawRoundedRect(42, 198, 172, 36, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#475569';
        ctx.stroke();
        // เส้นปกเสื้อเรียบกริบ
        ctx.beginPath();
        ctx.moveTo(96, 198);
        ctx.lineTo(128, 220);
        ctx.lineTo(160, 198);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.stroke();

        // ตัวเตารีดหันซ้ายวางรีดบนผ้า
        // แผ่นความร้อนด้านล่างเตารีด
        ctx.beginPath();
        ctx.moveTo(54, 192);
        ctx.lineTo(202, 192);
        ctx.lineTo(202, 178);
        ctx.lineTo(66, 178);
        ctx.closePath();
        ctx.fillStyle = '#cbd5e1';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#334155';
        ctx.stroke();

        // ตัวบอดี้เตารีดโค้งมน
        ctx.beginPath();
        ctx.moveTo(62, 178);
        ctx.quadraticCurveTo(86, 124, 154, 122);
        ctx.lineTo(198, 122);
        ctx.lineTo(202, 178);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = '#334155';
        ctx.stroke();

        // แถบสีตรงกลางตัวเตารีด + ช่องน้ำ
        ctx.beginPath();
        ctx.moveTo(80, 174);
        ctx.quadraticCurveTo(104, 144, 154, 142);
        ctx.lineTo(188, 142);
        ctx.lineTo(190, 174);
        ctx.closePath();
        ctx.fillStyle = hex;
        ctx.fill();

        // ด้ามจับเตารีดด้านบน
        ctx.beginPath();
        ctx.moveTo(116, 124);
        ctx.quadraticCurveTo(126, 86, 184, 88);
        ctx.lineTo(196, 122);
        ctx.lineTo(176, 122);
        ctx.lineTo(170, 104);
        ctx.quadraticCurveTo(138, 104, 134, 124);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#334155';
        ctx.stroke();

        // ตัววิงค์วิบวับรอบเตารีด (สื่อถึงผ้าเรียบวิ้ง)
        drawWink(54, 114, 16);
        drawWink(94, 78, 13);
        drawWink(216, 106, 14);
        drawWink(42, 162, 11);
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.52 });
    softenerFrontMatCache[key] = m;
    return m;
  }

  /* ลายหน้ากล่องครีมย้อมผม (โซน G1) แสดงทรงผมสีเฉดต่างๆ + เบอร์สี */
  const hairDyeFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getHairDyeFrontMat(
    boxHex: string,
    hairHex: string,
    shadeCode: string
  ): THREE.MeshStandardMaterial {
    const key = boxHex + '|' + hairHex + '|' + shadeCode;
    if (hairDyeFrontMatCache[key]) return hairDyeFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 280;
    const ctx = c.getContext('2d');
    if (ctx) {
      // พื้นกล่องสีเรียบหรู + แถบหัวกล่องสีครีม/ทอง
      ctx.fillStyle = boxHex;
      ctx.fillRect(0, 0, 200, 280);

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(14, 14, 172, 34);
      ctx.fillStyle = boxHex;
      ctx.fillRect(26, 25, 96, 12);

      // ป้ายเบอร์เฉดสีมุมขวาบน
      ctx.fillStyle = hairHex;
      ctx.beginPath();
      ctx.arc(156, 31, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shadeCode, 156, 32);

      // กรอบวงรีโชว์แบบทรงผมสีสวยกลางกล่อง
      ctx.fillStyle = '#fff9f2';
      ctx.beginPath();
      ctx.ellipse(100, 146, 70, 82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();

      // ผมด้านหลังยาวสลวย (สีตามเฉดของกล่อง)
      ctx.fillStyle = hairHex;
      ctx.beginPath();
      ctx.moveTo(46, 134);
      ctx.quadraticCurveTo(44, 74, 100, 74);
      ctx.quadraticCurveTo(156, 74, 154, 134);
      ctx.quadraticCurveTo(160, 186, 142, 214);
      ctx.lineTo(58, 214);
      ctx.quadraticCurveTo(40, 186, 46, 134);
      ctx.closePath();
      ctx.fill();

      // ใบหน้าการ์ตูนน่ารักด้านใน
      ctx.fillStyle = '#ffe0c2';
      ctx.beginPath();
      ctx.arc(100, 154, 34, 0, Math.PI * 2);
      ctx.fill();

      // ตาและแก้มชมพู
      ctx.fillStyle = '#3b2820';
      ctx.beginPath();
      ctx.arc(88, 154, 4, 0, Math.PI * 2);
      ctx.arc(112, 154, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(244,132,152,0.55)';
      ctx.beginPath();
      ctx.ellipse(80, 163, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(120, 163, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b4236';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(100, 162, 6, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // ผมหน้าม้า + ปอยข้าง
      ctx.fillStyle = hairHex;
      ctx.beginPath();
      ctx.moveTo(62, 144);
      ctx.quadraticCurveTo(64, 104, 100, 104);
      ctx.quadraticCurveTo(136, 104, 138, 144);
      ctx.quadraticCurveTo(118, 132, 100, 140);
      ctx.quadraticCurveTo(82, 132, 62, 144);
      ctx.closePath();
      ctx.fill();

      // ประกายเงาผมสลวย (Hair Gloss Highlight)
      ctx.strokeStyle = 'rgba(255,255,255,0.58)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(100, 128, 44, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();

      // แถบตัวอย่างสีผมด้านล่างกล่อง
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(16, 238, 168, 26);
      ctx.fillStyle = hairHex;
      ctx.fillRect(24, 244, 152, 14);
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.45 });
    hairDyeFrontMatCache[key] = m;
    return m;
  }

  /* ลายฉลากขวดแชมพู & ครีมนวด (โซน G2) */
  const shampooLabelMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getShampooLabelMat(accentHex: string, isCond: boolean): THREE.MeshStandardMaterial {
    const key = accentHex + '|' + (isCond ? 'c' : 's');
    if (shampooLabelMatCache[key]) return shampooLabelMatCache[key];
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = isCond ? '#ffffff' : 'rgba(255,255,255,0.94)';
      ctx.fillRect(0, 0, 160, 220);

      // แถบสีด้านบนและล่างฉลาก
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, 160, 34);
      ctx.fillRect(0, 188, 160, 32);

      // สัญลักษณ์หยดเซรั่มบำรุงผม + เส้นผมสลวย
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.moveTo(80, 56);
      ctx.bezierCurveTo(114, 96, 114, 134, 80, 136);
      ctx.bezierCurveTo(46, 134, 46, 96, 80, 56);
      ctx.closePath();
      ctx.fill();

      // ไฮไลต์เงาบนหยดน้ำ
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(68, 92);
      ctx.quadraticCurveTo(64, 108, 72, 120);
      ctx.stroke();

      // เส้นคลื่นผมนุ่มลื่นด้านล่างหยดน้ำ
      ctx.strokeStyle = isCond ? '#f59e0b' : accentHex;
      ctx.lineWidth = 4;
      for (let k = 0; k < 2; k++) {
        const yy = 154 + k * 14;
        ctx.beginPath();
        ctx.moveTo(30, yy);
        ctx.quadraticCurveTo(55, yy - 8, 80, yy);
        ctx.quadraticCurveTo(105, yy + 8, 130, yy);
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.4 });
    shampooLabelMatCache[key] = m;
    return m;
  }

  /* ลายหน้าห่อแพมเพิสเด็ก & แพมเพิสผู้ใหญ่ (โซน F3) */
  const diaperFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getDiaperFrontMat(
    hex: string,
    variant: 'baby' | 'adult',
    sizeLabel: string
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant + '|' + sizeLabel;
    if (diaperFrontMatCache[key]) return diaperFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      // พื้นห่อแพมเพิส + แถบสีขาวนุ่มด้านข้าง
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 320, 220);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(160, 18, 175, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      // ป้ายไซส์มุมขวาบน (S / M / L / XL)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(276, 44, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.stroke();
      ctx.fillStyle = hex;
      ctx.font = '700 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sizeLabel, 276, 45);

      if (variant === 'baby') {
        // กรอบวงกลมด้านซ้าย: น้องเบบี๋ยิ้มแก้มยุ้ย
        ctx.fillStyle = '#fff9f2';
        ctx.beginPath();
        ctx.arc(106, 118, 66, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // หัวและแก้มน้องเบบี๋
        ctx.fillStyle = '#ffe0c2';
        ctx.beginPath();
        ctx.arc(106, 124, 42, 0, Math.PI * 2);
        ctx.fill();
        // ปอยผมม้วนเล็กๆ ด้านบนหัวเบบี๋
        ctx.strokeStyle = '#5c4033';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(106, 78, 11, Math.PI * 0.25, Math.PI * 1.55);
        ctx.stroke();
        // ตา แก้มชมพู และรอยยิ้ม
        ctx.fillStyle = '#3b2820';
        ctx.beginPath();
        ctx.arc(91, 122, 4.5, 0, Math.PI * 2);
        ctx.arc(121, 122, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(246,135,160,0.6)';
        ctx.beginPath();
        ctx.ellipse(81, 134, 8, 5, 0, 0, Math.PI * 2);
        ctx.ellipse(131, 134, 8, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7c4a3a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(106, 134, 9, 0.15, Math.PI - 0.15);
        ctx.stroke();

        // ไอคอนกางเกงผ้าอ้อมสีขาวนุ่มด้านขวา
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(192, 108);
        ctx.lineTo(278, 108);
        ctx.lineTo(278, 140);
        ctx.quadraticCurveTo(256, 146, 252, 174);
        ctx.lineTo(218, 174);
        ctx.quadraticCurveTo(214, 146, 192, 140);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#cbd5e1';
        ctx.stroke();
        // แถบยางยืดขอบเอวผ้าอ้อม
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(194, 110, 82, 12);

        // ดาวเล็กๆ น่ารัก
        ctx.fillStyle = '#fff7c2';
        for (const [sx, sy, sr] of [
          [200, 74, 7],
          [226, 56, 5],
          [294, 166, 6],
        ]) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // แพมเพิสผู้ใหญ่: กรอบวงกลมด้านซ้ายรูปคุณตา/คุณยายยิ้มใจดี + โล่ซึมซับด้านขวา
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(102, 118, 64, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // ผมสีเงินด้านบน
        ctx.fillStyle = '#d1d9e0';
        ctx.beginPath();
        ctx.arc(102, 110, 42, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(68, 116, 12, 0, Math.PI * 2);
        ctx.arc(136, 116, 12, 0, Math.PI * 2);
        ctx.fill();

        // ใบหน้าคุณตา/คุณยาย
        ctx.fillStyle = '#f8d4b4';
        ctx.beginPath();
        ctx.arc(102, 124, 36, 0, Math.PI * 2);
        ctx.fill();

        // แว่นตากลม + ตายิ้ม
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(88, 122, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(116, 122, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(98, 122);
        ctx.lineTo(106, 122);
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(88, 122, 3, 0, Math.PI * 2);
        ctx.arc(116, 122, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7c4a3a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(102, 136, 10, 0.15, Math.PI - 0.15);
        ctx.stroke();

        // โล่ซึมซับแห้งสบาย + หยดน้ำสีฟ้าด้านขวา
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(234, 86);
        ctx.lineTo(278, 102);
        ctx.lineTo(274, 146);
        ctx.quadraticCurveTo(256, 174, 234, 184);
        ctx.quadraticCurveTo(212, 174, 194, 146);
        ctx.lineTo(190, 102);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(234, 104);
        ctx.bezierCurveTo(254, 128, 254, 154, 234, 156);
        ctx.bezierCurveTo(214, 154, 214, 128, 234, 104);
        ctx.closePath();
        ctx.fill();

        // แถบสะอาดด้านล่างห่อ
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(182, 192, 118, 14);
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.48 });
    diaperFrontMatCache[key] = m;
    return m;
  }

  /* ลายฉลากแป้งเย็น (เกล็ดหิมะ), แป้งเด็ก (ก้อนเมฆนุ่ม), แป้งฝุ่น (ดอกไม้/พัฟ) โซน F4 */
  const powderFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getPowderFrontMat(
    hex: string,
    variant: 'cool' | 'baby' | 'loose'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (powderFrontMatCache[key]) return powderFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (variant === 'cool') {
        // กระป๋องแป้งเย็น: พื้นสีสด + แถบน้ำแข็ง + เกล็ดหิมะชัดๆ
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 160, 220);

        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(0, 18, 160, 26);
        ctx.fillStyle = hex;
        ctx.fillRect(24, 25, 112, 12);

        // วงกลมน้ำแข็งกลางกระป๋อง
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.arc(80, 116, 52, 0, Math.PI * 2);
        ctx.fill();

        // เกล็ดหิมะ 6 แฉก
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(80 - Math.cos(a) * 38, 116 - Math.sin(a) * 38);
          ctx.lineTo(80 + Math.cos(a) * 38, 116 + Math.sin(a) * 38);
          ctx.stroke();
        }
        ctx.fillStyle = '#e0f7ff';
        ctx.beginPath();
        ctx.arc(80, 116, 12, 0, Math.PI * 2);
        ctx.fill();

        // คลื่นความเย็นด้านล่าง
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(0, 188);
        ctx.quadraticCurveTo(40, 174, 80, 188);
        ctx.quadraticCurveTo(120, 202, 160, 188);
        ctx.lineTo(160, 220);
        ctx.lineTo(0, 220);
        ctx.closePath();
        ctx.fill();
      } else if (variant === 'baby') {
        // แป้งเด็ก: ฉลากขาวสะอาด + ก้อนเมฆนุ่ม + หัวใจพาสเทล
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 160, 220);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 160, 34);
        ctx.fillRect(0, 188, 160, 32);

        // ก้อนเมฆนุ่มละมุน
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.arc(58, 112, 24, 0, Math.PI * 2);
        ctx.arc(82, 98, 28, 0, Math.PI * 2);
        ctx.arc(106, 114, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(56, 112, 50, 24);

        // หน้ายิ้มเล็กๆ บนก้อนเมฆ
        ctx.fillStyle = '#4a3a30';
        ctx.beginPath();
        ctx.arc(72, 112, 3.5, 0, Math.PI * 2);
        ctx.arc(92, 112, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4a3a30';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(82, 116, 6, 0.2, Math.PI - 0.2);
        ctx.stroke();

        // ดาวเล็กๆ รอบก้อนเมฆ
        ctx.fillStyle = '#ffd859';
        ctx.beginPath();
        ctx.arc(36, 72, 6, 0, Math.PI * 2);
        ctx.arc(124, 76, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // แป้งฝุ่นทาหน้า: พื้นสีมุกอ่อน + ดอกไม้และประกายเนียนใส
        ctx.fillStyle = '#fffaf7';
        ctx.fillRect(0, 0, 160, 220);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 160, 28);
        ctx.fillRect(0, 192, 160, 28);

        // วงกลมพัฟแป้ง + ดอกไม้ละมุน
        ctx.fillStyle = hex;
        for (let k = 0; k < 5; k++) {
          const ang = (k * Math.PI * 2) / 5 - Math.PI / 2;
          ctx.beginPath();
          ctx.arc(80 + Math.cos(ang) * 24, 110 + Math.sin(ang) * 24, 18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(80, 110, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    powderFrontMatCache[key] = m;
    return m;
  }

  /* ลายหน้ากล่องยาสีฟัน (โซน F1 ชั้น 2) — แถบสีสด + คลื่นมิ้นต์ + รูปฟันขาววิ้ง */
  const toothpasteFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getToothpasteFrontMat(hex: string, stripeHex: string): THREE.MeshStandardMaterial {
    const key = hex + '|' + stripeHex;
    if (toothpasteFrontMatCache[key]) return toothpasteFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 280;
    c.height = 100;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 280, 100);

      // แถบขาวโค้งด้านขวาเหมือนกล่องยาสีฟัน
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(155, 0);
      ctx.quadraticCurveTo(132, 50, 165, 100);
      ctx.lineTo(280, 100);
      ctx.lineTo(280, 0);
      ctx.closePath();
      ctx.fill();

      // แถบคลื่นมิ้นต์สดชื่น
      ctx.strokeStyle = stripeHex;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(18, 66);
      ctx.quadraticCurveTo(64, 40, 114, 62);
      ctx.quadraticCurveTo(154, 78, 190, 56);
      ctx.stroke();

      // แถบแบรนด์สีขาวด้านซ้ายบน
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(20, 18, 104, 20);

      // รูปฟันขาวสะอาดด้านขวา
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(212, 22);
      ctx.quadraticCurveTo(222, 16, 232, 24);
      ctx.quadraticCurveTo(242, 16, 252, 22);
      ctx.quadraticCurveTo(260, 44, 250, 74);
      ctx.quadraticCurveTo(244, 84, 236, 70);
      ctx.quadraticCurveTo(232, 62, 228, 70);
      ctx.quadraticCurveTo(220, 84, 214, 74);
      ctx.quadraticCurveTo(204, 44, 212, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // ตัววิงค์ประกายฟันขาว
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.moveTo(260, 12);
      ctx.lineTo(263, 21);
      ctx.lineTo(272, 24);
      ctx.lineTo(263, 27);
      ctx.lineTo(260, 36);
      ctx.lineTo(257, 27);
      ctx.lineTo(248, 24);
      ctx.lineTo(257, 21);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    toothpasteFrontMatCache[key] = m;
    return m;
  }

  /* ลายสบู่/โฟมล้างหน้า (โซน F1 ชั้น 3) — ฟองครีมนุ่มฟู + หยดน้ำใส */
  const faceWashFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getFaceWashFrontMat(hex: string, isBar: boolean): THREE.MeshStandardMaterial {
    const key = hex + '|' + (isBar ? 'bar' : 'tube');
    if (faceWashFrontMatCache[key]) return faceWashFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = isBar ? 180 : 140;
    c.height = isBar ? 120 : 180;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = isBar ? hex : '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);

      if (isBar) {
        // กล่องสบู่ล้างหน้า: กรอบครีม + ก้อนสบู่โค้งมน + ฟองสบู่
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(14, 14, 152, 92);
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.ellipse(90, 62, 46, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        // ฟองสบู่รอบก้อน
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = hex;
        ctx.lineWidth = 3;
        for (const [bx, by, br] of [
          [44, 42, 12],
          [134, 44, 10],
          [140, 78, 12],
          [48, 82, 9],
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // หลอดโฟมล้างหน้า: แถบสี + ก้อนฟองวิปโฟมหนานุ่ม
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 140, 32);
        ctx.fillRect(0, 152, 140, 28);

        ctx.fillStyle = hex;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(70, 92, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // ฟองวิปโฟมสีขาวปุยๆ
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = hex;
        ctx.lineWidth = 4;
        for (const [bx, by, br] of [
          [52, 98, 18],
          [88, 98, 18],
          [70, 82, 22],
          [70, 108, 18],
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // ตัววิงค์ความสะอาด
        ctx.fillStyle = '#ffd859';
        ctx.beginPath();
        ctx.arc(104, 62, 7, 0, Math.PI * 2);
        ctx.arc(36, 66, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    faceWashFrontMatCache[key] = m;
    return m;
  }

  /* ลายห่อผ้าอนามัย (โซน F1 ชั้น 4) — แบบกลางวัน (ดอกไม้/นุ่มสบาย) & กลางคืน (พระจันทร์+ดาว) */
  const sanitaryPadFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getSanitaryPadFrontMat(
    hex: string,
    isNight: boolean,
    lenLabel: string
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + (isNight ? 'n' : 'd') + '|' + lenLabel;
    if (sanitaryPadFrontMatCache[key]) return sanitaryPadFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 220, 220);

      // แถบหัวห่อสีขาวนุ่ม
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(14, 14, 192, 34);
      ctx.fillStyle = hex;
      ctx.fillRect(24, 24, 96, 14);

      // ป้ายความยาว (23cm / 25cm / 29cm / 35cm)
      ctx.fillStyle = isNight ? '#312e81' : '#ffffff';
      ctx.beginPath();
      ctx.arc(176, 31, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNight ? '#fde68a' : hex;
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lenLabel, 176, 32);

      // วงกลมรองพื้นนุ่มๆ กลางห่อ
      ctx.fillStyle = isNight ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.arc(110, 128, 66, 0, Math.PI * 2);
      ctx.fill();

      // รูปแผ่นผ้าอนามัยมีปีกสีขาวนุ่มตรงกลาง
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = isNight ? '#c4b5fd' : '#f472b6';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(110, 128, 22, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // ปีกด้านข้างซ้าย-ขวา
      ctx.beginPath();
      ctx.ellipse(80, 128, 16, 15, 0, 0, Math.PI * 2);
      ctx.ellipse(140, 128, 16, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // ลายร่องซึมซับด้านใน
      ctx.strokeStyle = isNight ? '#818cf8' : '#f9a8d4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(110, 128, 11, 30, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (isNight) {
        // พระจันทร์เสี้ยว + ดาว (สูตรกลางคืน)
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(54, 86, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.arc(62, 81, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        for (const [sx, sy, sr] of [
          [168, 84, 6],
          [178, 108, 4.5],
          [48, 168, 5],
        ]) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // ดอกไม้เล็กๆ + ประกาย (สูตรกลางวัน)
        ctx.fillStyle = '#fff5c8';
        for (const [fx, fy] of [
          [52, 86],
          [168, 164],
        ]) {
          for (let k = 0; k < 5; k++) {
            const a = (k * Math.PI * 2) / 5;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(a) * 9, fy + Math.sin(a) * 9, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffd859';
          ctx.beginPath();
          ctx.arc(fx, fy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff5c8';
        }
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.48 });
    sanitaryPadFrontMatCache[key] = m;
    return m;
  }

  /* ลายฉลากครีมทาผิว, ครีมอาบน้ำ และสบู่ก้อนถูตัว (โซน F2) */
  const bodyCareFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getBodyCareFrontMat(
    hex: string,
    variant: 'lotion' | 'bodywash' | 'soap'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (bodyCareFrontMatCache[key]) return bodyCareFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = variant === 'soap' ? 220 : 160;
    c.height = variant === 'soap' ? 120 : 210;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (variant === 'lotion') {
        // ครีมทาผิว/โลชั่น: ฉลากสีอ่อนหรู + หยดครีมบำรุงผิว + ใบไม้/แดดอ่อน
        ctx.fillStyle = '#fffdf9';
        ctx.fillRect(0, 0, 160, 210);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 160, 32);
        ctx.fillRect(0, 180, 160, 30);

        // หยดโลชั่นนุ่มเนียนตรงกลาง
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.moveTo(80, 52);
        ctx.bezierCurveTo(114, 92, 114, 130, 80, 132);
        ctx.bezierCurveTo(46, 130, 46, 92, 80, 52);
        ctx.closePath();
        ctx.fill();

        // ใบไม้ธรรมชาติเล็กๆ ด้านข้างหยดครีม
        ctx.fillStyle = '#5FB894';
        ctx.save();
        ctx.translate(104, 134);
        ctx.rotate(-0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // ประกายวิงค์ผิวนุ่มใส
        ctx.fillStyle = '#ffd859';
        ctx.beginPath();
        ctx.arc(46, 68, 6, 0, Math.PI * 2);
        ctx.arc(118, 72, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (variant === 'bodywash') {
        // ครีมอาบน้ำ: ฉลากขาวสดชื่น + ฟองอาบน้ำฟูๆ + ละอองน้ำ
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 160, 210);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 160, 36);
        ctx.fillRect(0, 176, 160, 34);

        // คลื่นฟองครีมอาบน้ำด้านล่าง
        ctx.fillStyle = hex;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(80, 108, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // กลุ่มฟองสบู่อาบน้ำหลายขนาด
        for (const [bx, by, br, fill] of [
          [62, 114, 22, '#ffffff'],
          [98, 112, 20, '#ffffff'],
          [80, 88, 24, '#ffffff'],
          [48, 78, 11, '#e0f7ff'],
          [114, 76, 12, '#e0f7ff'],
          [112, 140, 10, '#fff5f8'],
        ] as Array<[number, number, number, string]>) {
          ctx.fillStyle = fill;
          ctx.strokeStyle = hex;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // กล่องสบู่ถูตัว: พื้นกล่องสีสด + กรอบขาว + รูปก้อนสบู่โค้งมนพร้อมดอกไม้และฟอง
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 220, 120);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(14, 14, 192, 92);

        // ก้อนสบู่โค้งมนกลางกล่อง
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.ellipse(98, 62, 54, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(98, 62, 38, 16, 0, 0, Math.PI * 2);
        ctx.stroke();

        // ดอกไม้หอมๆ มุมขวากล่องสบู่
        const fx = 166;
        const fy = 54;
        ctx.fillStyle = '#f9a8d4';
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * 12, fy + Math.sin(a) * 12, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(fx, fy, 7, 0, Math.PI * 2);
        ctx.fill();

        // ฟองสบู่มุมซ้าย
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = hex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(36, 40, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(46, 82, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    bodyCareFrontMatCache[key] = m;
    return m;
  }

  /* ลายมาม่าคัพ โจ๊กคัพ และมาม่าซอง (โซน E6) */
  const noodleFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getNoodleFrontMat(
    hex: string,
    accentHex: string,
    variant: 'cup' | 'jok' | 'pack'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + accentHex + '|' + variant;
    if (noodleFrontMatCache[key]) return noodleFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 200;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 200, 200);

      // แถบหัวซอง/ขอบถ้วยสีสด
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, 200, 38);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(22, 12, 156, 14);

      if (variant === 'jok') {
        // โจ๊กคัพ: ชามข้าวต้มอุ่นๆ สีครีม + ไข่ลวก + ต้นหอมซอย + ช้อน
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(100, 118, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3d6';
        ctx.beginPath();
        ctx.arc(100, 118, 52, 0, Math.PI * 2);
        ctx.fill();
        // ไข่แดงเยิ้มกลางชามโจ๊ก
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(100, 114, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(94, 108, 6, 0, Math.PI * 2);
        ctx.fill();
        // ต้นหอมและหมูสับ
        ctx.fillStyle = '#38a169';
        for (const [gx, gy] of [
          [72, 98],
          [126, 104],
          [82, 138],
          [122, 136],
        ]) {
          ctx.fillRect(gx, gy, 10, 6);
        }
        ctx.fillStyle = '#d48b6a';
        for (const [mx, my] of [
          [74, 124],
          [126, 122],
        ]) {
          ctx.beginPath();
          ctx.arc(mx, my, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // มาม่าคัพ & มาม่าซอง: ชามบะหมี่เส้นหยักสีทอง + กุ้ง/ไข่ + ตะเกียบคีบเส้น
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(100, 122, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e76f51';
        ctx.beginPath();
        ctx.arc(100, 122, 53, 0, Math.PI * 2);
        ctx.fill();
        // เส้นบะหมี่สีเหลืองทองหยักๆ
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        for (let r = 0; r < 4; r++) {
          const yy = 100 + r * 15;
          ctx.beginPath();
          ctx.moveTo(60, yy);
          ctx.quadraticCurveTo(75, yy - 9, 90, yy);
          ctx.quadraticCurveTo(105, yy + 9, 120, yy);
          ctx.quadraticCurveTo(132, yy - 8, 142, yy);
          ctx.stroke();
        }
        // กุ้งสีส้มสด & ผักสีเขียว
        ctx.fillStyle = '#ff6b35';
        ctx.beginPath();
        ctx.arc(124, 106, 14, 0, Math.PI * 1.4);
        ctx.lineWidth = 9;
        ctx.strokeStyle = '#ff5722';
        ctx.stroke();
        ctx.fillStyle = '#48bb78';
        ctx.beginPath();
        ctx.arc(74, 112, 9, 0, Math.PI * 2);
        ctx.fill();
        // ตะเกียบคู่เอียงด้านบน
        ctx.strokeStyle = '#5c3a21';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(106, 98);
        ctx.lineTo(174, 48);
        ctx.moveTo(116, 108);
        ctx.lineTo(182, 64);
        ctx.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.44 });
    noodleFrontMatCache[key] = m;
    return m;
  }

  /* ลายนมผง & ซีรีแล็ค (โซน E5 แถว 1-2) */
  const babyFoodFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getBabyFoodFrontMat(hex: string, variant: 'milk' | 'cerelac'): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (babyFoodFrontMatCache[key]) return babyFoodFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = variant === 'cerelac' ? '#f7cf46' : hex;
      ctx.fillRect(0, 0, 200, 220);

      // แถบหัวกระป๋อง/กล่อง
      ctx.fillStyle = variant === 'cerelac' ? '#1d4ed8' : '#ffffff';
      ctx.fillRect(14, 14, 172, 36);
      ctx.fillStyle = variant === 'cerelac' ? '#ffffff' : hex;
      ctx.fillRect(30, 24, 140, 16);

      // วงกลมขาวกลางกระป๋อง
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(100, 130, 64, 0, Math.PI * 2);
      ctx.fill();

      if (variant === 'milk') {
        // ขวดนมเบบี๋ + หยดน้ำนมขาว + ดาวทอง
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect?.(76, 102, 48, 72, 12);
        if (!ctx.roundRect) ctx.rect(76, 102, 48, 72);
        ctx.fill();
        ctx.stroke();
        // ระดับน้ำนมสีขาวครีม
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(80, 124, 40, 46);
        // ฝาเกลียว + จุกนม
        ctx.fillStyle = hex;
        ctx.fillRect(78, 92, 44, 12);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(100, 86, 12, Math.PI, Math.PI * 2);
        ctx.fill();
        // ขีดวัดออนซ์
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 3;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.moveTo(86, 122 + k * 14);
          ctx.lineTo(100, 122 + k * 14);
          ctx.stroke();
        }
      } else {
        // ซีรีแล็ค: ถ้วยข้าวบดเด็ก + ช้อนป้อน + หน้ายิ้มน้องหมี/เบบี๋ + รวงข้าวสาลี
        ctx.fillStyle = '#ffe0c2';
        ctx.beginPath();
        ctx.arc(100, 108, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3b2820';
        ctx.beginPath();
        ctx.arc(90, 106, 3.5, 0, Math.PI * 2);
        ctx.arc(110, 106, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7c4a3a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(100, 114, 8, 0.15, Math.PI - 0.15);
        ctx.stroke();
        // ชามซีเรียลสีฟ้าด้านล่าง
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(100, 146, 34, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.ellipse(100, 146, 34, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.45 });
    babyFoodFrontMatCache[key] = m;
    return m;
  }

  /* ลายกาแฟซองเล็ก, กาแฟห่อใหญ่มากๆ, ไมโล & โอวัลตินห่อใหญ่ (โซน E5/E4) */
  const coffeeMaltFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getCoffeeMaltFrontMat(
    hex: string,
    variant: 'coffeeSmall' | 'coffeeJumbo' | 'milo' | 'ovaltine'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (coffeeMaltFrontMatCache[key]) return coffeeMaltFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = variant === 'coffeeSmall' ? 180 : 280;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      const W = c.width;
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, W, 220);

      // แถบหัวถุง
      ctx.fillStyle = variant === 'ovaltine' ? '#fff3b0' : '#ffffff';
      ctx.fillRect(14, 14, W - 28, 32);
      ctx.fillStyle = hex;
      ctx.fillRect(28, 23, W - 80, 14);

      if (variant === 'coffeeJumbo') {
        // ป้ายห่อใหญ่มากๆ (60 ซอง)
        ctx.fillStyle = '#ffd859';
        ctx.beginPath();
        ctx.arc(W - 44, 30, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7c2d12';
        ctx.font = '700 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('60', W - 44, 31);
      }

      const cx = W / 2;
      // กรอบวงกลมกลางถุง
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(cx, 132, 68, 0, Math.PI * 2);
      ctx.fill();

      if (variant === 'coffeeSmall' || variant === 'coffeeJumbo') {
        // ถ้วยกาแฟร้อนมีหูจับ + เมล็ดกาแฟคั่ว
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx - 38, 108);
        ctx.lineTo(cx + 38, 108);
        ctx.lineTo(cx + 28, 166);
        ctx.quadraticCurveTo(cx, 176, cx - 28, 166);
        ctx.closePath();
        ctx.fill();
        // หูถ้วย
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx + 34, 134, 16, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        // น้ำกาแฟด้านบนถ้วย
        ctx.fillStyle = '#5c3317';
        ctx.beginPath();
        ctx.ellipse(cx, 108, 36, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        // เมล็ดกาแฟคั่ว
        ctx.fillStyle = '#4a2511';
        for (const [bx, by] of [
          [cx - 46, 166],
          [cx + 46, 168],
        ]) {
          ctx.beginPath();
          ctx.ellipse(bx, by, 12, 8, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        // ไอหอมกาแฟ
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (const dx of [-14, 0, 14]) {
          ctx.beginPath();
          ctx.moveTo(cx + dx, 94);
          ctx.quadraticCurveTo(cx + dx - 6, 82, cx + dx + 2, 70);
          ctx.stroke();
        }
      } else {
        // ไมโล (เขียว) & โอวัลติน (ส้ม): แก้วโกโก้มอลต์สาดกระจาย + รวงมอลต์สีทอง
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx - 34, 92);
        ctx.lineTo(cx + 34, 92);
        ctx.lineTo(cx + 26, 174);
        ctx.lineTo(cx - 26, 174);
        ctx.closePath();
        ctx.fill();
        // เครื่องดื่มช็อกโกแลตมอลต์เต็มแก้ว
        ctx.fillStyle = '#6b3e26';
        ctx.beginPath();
        ctx.moveTo(cx - 29, 104);
        ctx.lineTo(cx + 29, 104);
        ctx.lineTo(cx + 22, 168);
        ctx.lineTo(cx - 22, 168);
        ctx.closePath();
        ctx.fill();
        // ฟองนมมอลต์ด้านบน
        ctx.fillStyle = '#f5deb3';
        ctx.beginPath();
        ctx.ellipse(cx, 104, 29, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        // ดาวพลังสีทองด้านข้าง
        ctx.fillStyle = '#ffd859';
        for (const [sx, sy, sr] of [
          [cx - 56, 106, 12],
          [cx + 58, 118, 10],
          [cx + 50, 164, 8],
        ]) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
        // รวงข้าวบาร์เลย์/มอลต์ด้านซ้าย
        ctx.fillStyle = '#fcd34d';
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.ellipse(cx - 54, 134 + k * 12, 10, 5, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.48 });
    coffeeMaltFrontMatCache[key] = m;
    return m;
  }

  /* ลายซันไลต์ (มะนาว+จานวิ้ง), อาหารแมว (น้องแมว+ปลา), น้ำยาถูพื้น & น้ำยาล้างห้องน้ำ (โซน E5/E4) */
  const householdFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getHouseholdFrontMat(
    hex: string,
    variant: 'sunlight' | 'catfood' | 'floor' | 'toilet'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (householdFrontMatCache[key]) return householdFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 240;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 220, 240);

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(16, 14, 188, 30);
      ctx.fillStyle = hex;
      ctx.fillRect(32, 22, 156, 14);

      const drawSparkle = (x: number, y: number, r: number) => {
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x + r * 0.25, y - r * 0.25, x + r, y);
        ctx.quadraticCurveTo(x + r * 0.25, y + r * 0.25, x, y + r);
        ctx.quadraticCurveTo(x - r * 0.25, y + r * 0.25, x - r, y);
        ctx.quadraticCurveTo(x - r * 0.25, y - r * 0.25, x, y - r);
        ctx.fill();
      };

      if (variant === 'sunlight') {
        // จานขาววิ้ง + มะนาวฝานสีเหลืองสด
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(98, 134, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(98, 134, 42, 0, Math.PI * 2);
        ctx.stroke();

        // ซีกมะนาวสดมุมขวาล่าง
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#65a30d';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(146, 160, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(146 - Math.cos(a) * 26, 160 - Math.sin(a) * 26);
          ctx.lineTo(146 + Math.cos(a) * 26, 160 + Math.sin(a) * 26);
          ctx.stroke();
        }
        drawSparkle(64, 96, 16);
        drawSparkle(162, 86, 13);
      } else if (variant === 'catfood') {
        // หน้าแมวเหมียวน่ารัก + ปลาทู + ชามอาหารเม็ด
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.arc(110, 128, 72, 0, Math.PI * 2);
        ctx.fill();

        // หูแมวซ้าย-ขวา
        ctx.fillStyle = '#fff5eb';
        ctx.strokeStyle = '#5c4033';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(68, 108);
        ctx.lineTo(64, 68);
        ctx.lineTo(96, 90);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(152, 108);
        ctx.lineTo(156, 68);
        ctx.lineTo(124, 90);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // หัวแมวกลมน่ารัก
        ctx.fillStyle = '#fff5eb';
        ctx.beginPath();
        ctx.ellipse(110, 122, 48, 40, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // ตา จมูกชมพู หนวดแมว
        ctx.fillStyle = '#2d1e17';
        ctx.beginPath();
        ctx.arc(93, 118, 5, 0, Math.PI * 2);
        ctx.arc(127, 118, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(110, 128, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5c4033';
        ctx.lineWidth = 3;
        for (const dy of [-5, 5]) {
          ctx.beginPath();
          ctx.moveTo(52, 124 + dy);
          ctx.lineTo(76, 126 + dy * 0.5);
          ctx.moveTo(168, 124 + dy);
          ctx.lineTo(144, 126 + dy * 0.5);
          ctx.stroke();
        }
        // ปลาสีฟ้าด้านล่าง
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.ellipse(104, 196, 30, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(130, 196);
        ctx.lineTo(152, 182);
        ctx.lineTo(152, 210);
        ctx.closePath();
        ctx.fill();
      } else if (variant === 'floor') {
        // น้ำยาถูพื้น: ลายตารางกระเบื้องพื้นสะอาดเงาวับ + ตัววิงค์
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(110, 138, 66, 0, Math.PI * 2);
        ctx.fill();
        // ตารางกระเบื้องเอียง perspective
        ctx.strokeStyle = hex;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(64, 152);
        ctx.lineTo(156, 152);
        ctx.moveTo(74, 128);
        ctx.lineTo(146, 128);
        ctx.moveTo(110, 106);
        ctx.lineTo(110, 178);
        ctx.moveTo(86, 108);
        ctx.lineTo(72, 174);
        ctx.moveTo(134, 108);
        ctx.lineTo(148, 174);
        ctx.stroke();
        drawSparkle(76, 104, 18);
        drawSparkle(146, 114, 15);
        drawSparkle(110, 178, 13);
      } else {
        // น้ำยาล้างห้องน้ำ: โล่สะอาด + คลื่นน้ำสีฟ้า + ตัววิงค์
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(110, 68);
        ctx.lineTo(166, 88);
        ctx.lineTo(160, 152);
        ctx.quadraticCurveTo(138, 192, 110, 204);
        ctx.quadraticCurveTo(82, 192, 60, 152);
        ctx.lineTo(54, 88);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(110, 92);
        ctx.bezierCurveTo(140, 126, 140, 166, 110, 168);
        ctx.bezierCurveTo(80, 166, 80, 126, 110, 92);
        ctx.closePath();
        ctx.fill();
        drawSparkle(76, 108, 14);
        drawSparkle(146, 154, 14);
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.45 });
    householdFrontMatCache[key] = m;
    return m;
  }

  /* ลายหน้าถุงขนมห่อ (โซน E1-E3, D4-D6) — มันฝรั่งทอด, วงกรอบ, สาหร่าย, ข้าวเกรียบ, เวเฟอร์ซองยาว */
  const snackBagFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getSnackBagFrontMat(
    hex: string,
    accentHex: string,
    kind: 'chips' | 'rings' | 'seaweed' | 'prawn' | 'wafer',
    isLong: boolean
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + accentHex + '|' + kind + '|' + (isLong ? 'L' : 'N');
    if (snackBagFrontMatCache[key]) return snackBagFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = isLong ? 128 : 200;
    c.height = isLong ? 260 : 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      const W = c.width;
      const H = c.height;
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, W, H);

      // แฉกความอร่อยด้านหลัง
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.56, W * 0.46, 0, Math.PI * 2);
      ctx.fill();

      // แถบหัวถุงสีสดตัดกัน
      ctx.fillStyle = accentHex;
      ctx.fillRect(10, 14, W - 20, 32);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(20, 22, W - 40, 14);

      const cx = W / 2;
      const cy = H * 0.6;

      if (kind === 'chips') {
        // แผ่นมันฝรั่งทอดกรอบสีทองหลายแผ่น
        const chips: Array<[number, number, number, number]> = isLong
          ? [
              [cx, cy - 30, 26, 16],
              [cx - 8, cy + 4, 28, 17],
              [cx + 8, cy + 38, 26, 16],
            ]
          : [
              [cx - 26, cy - 16, 30, 20],
              [cx + 24, cy - 12, 28, 18],
              [cx, cy + 16, 34, 22],
              [cx - 22, cy + 30, 24, 16],
            ];
        for (const [x, y, rx, ry] of chips) {
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(x, y, rx, ry, -0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // รอยหยักมันฝรั่ง
          ctx.strokeStyle = 'rgba(202,138,4,0.45)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x - rx * 0.6, y);
          ctx.lineTo(x + rx * 0.6, y);
          ctx.stroke();
        }
      } else if (kind === 'rings') {
        // ขนมวงกรอบสีส้มชีส/ข้าวโพด
        const pts: Array<[number, number]> = isLong
          ? [
              [cx, cy - 34],
              [cx - 6, cy + 6],
              [cx + 6, cy + 44],
            ]
          : [
              [cx - 28, cy - 14],
              [cx + 26, cy - 10],
              [cx, cy + 20],
            ];
        for (const [x, y] of pts) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(x, y, 20, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, 26, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (kind === 'seaweed') {
        // แผ่นสาหร่ายอบกรอบสีเขียวเข้ม + เม็ดงาขาว
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.15);
        const sw = isLong ? 54 : 84;
        const sh = isLong ? 116 : 92;
        ctx.fillStyle = '#14532d';
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 4;
        ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
        ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
        ctx.fillStyle = '#fef3c7';
        for (const [sx, sy] of [
          [-14, -22],
          [12, -10],
          [-8, 12],
          [14, 24],
          [0, -4],
        ]) {
          ctx.beginPath();
          ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (kind === 'prawn') {
        // ข้าวเกรียบแท่ง/กุ้งกรอบ
        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 4;
        const sticks = isLong ? [-18, 0, 18] : [-30, -10, 10, 30];
        for (const dx of sticks) {
          ctx.save();
          ctx.translate(cx + dx, cy);
          ctx.rotate(dx * 0.012);
          ctx.fillRect(-8, -42, 16, 84);
          ctx.strokeRect(-8, -42, 16, 84);
          ctx.restore();
        }
      } else {
        // ขนมเวเฟอร์/แท่งเคลือบซองยาว (เหมาะกับชั้น 4 ซองยาว)
        ctx.fillStyle = '#f5deb3';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        for (const dx of [-18, 0, 18]) {
          ctx.fillRect(cx + dx - 7, cy - 56, 14, 112);
          ctx.strokeRect(cx + dx - 7, cy - 56, 14, 112);
          // ปลายเคลือบช็อกโกแลต/สตรอว์เบอร์รี
          ctx.fillStyle = accentHex;
          ctx.fillRect(cx + dx - 7, cy - 56, 14, 48);
          ctx.fillStyle = '#f5deb3';
        }
      }

      // แถบด้านล่างถุง
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(14, H - 24, W - 28, 10);
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    snackBagFrontMatCache[key] = m;
    return m;
  }

  /* ลายปลากระป๋อง, คนอร์, รสดี, ผงชูรส, น้ำตาลทราย (โซน C4) */
  const pantryFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getPantryFrontMat(
    hex: string,
    variant: 'cannedFish' | 'knorr' | 'rosdee' | 'msg' | 'sugar'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (pantryFrontMatCache[key]) return pantryFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = variant === 'knorr' ? 200 : 200;
    c.height = variant === 'knorr' ? 130 : 210;
    const ctx = c.getContext('2d');
    if (ctx) {
      const W = c.width;
      const H = c.height;
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, W, H);

      if (variant === 'cannedFish') {
        // ปลากระป๋องในซอสมะเขือเทศ: พื้นแดง-เหลือง + ปลาแมคเคอเรลอวบๆ + มะเขือเทศ
        ctx.fillStyle = '#fde047';
        ctx.fillRect(0, 14, W, 28);
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(28, 22, 144, 12);

        // จานซอสมะเขือเทศตรงกลาง
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(100, 124, 68, 52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.ellipse(100, 124, 58, 42, 0, 0, Math.PI * 2);
        ctx.fill();
        // ตัวปลาสีเงินอวบๆ ในซอสแดง
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(92, 124, 38, 17, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(126, 122);
        ctx.lineTo(148, 106);
        ctx.lineTo(148, 138);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(68, 120, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (variant === 'knorr') {
        // กล่องคนอร์ซุปก้อน: สีเขียวสด + แถบเหลือง + ชามน้ำซุปร้อนๆ + ก้อนซุปสีทอง
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, 0, W, 32);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(18, 9, 104, 14);
        // ชามน้ำซุปสีขาว
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(118, 84, 38, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.ellipse(118, 84, 38, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        // ซุปก้อนสีทองมุมซ้าย
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 3;
        ctx.fillRect(24, 62, 34, 34);
        ctx.strokeRect(24, 62, 34, 34);
      } else if (variant === 'rosdee') {
        // ซองรสดี: พื้นแดงส้มสด + ป้ายเหลือง + ช้อนผงปรุงรสวิ้งๆ
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(14, 14, 172, 36);
        ctx.fillStyle = hex;
        ctx.fillRect(30, 24, 140, 16);

        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.arc(100, 128, 60, 0, Math.PI * 2);
        ctx.fill();
        // ช้อนผงปรุงรส
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.ellipse(86, 134, 34, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(116, 134);
        ctx.lineTo(166, 118);
        ctx.stroke();
        // ประกายความอร่อย
        ctx.fillStyle = '#fff9c4';
        for (const [sx, sy, sr] of [
          [72, 92, 9],
          [102, 82, 7],
          [126, 98, 6],
        ]) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (variant === 'msg') {
        // ถุงผงชูรส (อายิโนะโมะโต๊ะ): แดงสดด้านบน + ช่องขาวใสเกล็ดผลึกด้านล่าง + ถ้วยสีแดง
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 74, W, 136);
        // โค้งสีแดงด้านบน
        ctx.fillStyle = '#d92626';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(W, 0);
        ctx.lineTo(W, 82);
        ctx.quadraticCurveTo(100, 114, 0, 82);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(30, 24, 140, 18);
        // ชามอูมามิสีแดง + เกล็ดผลึกขาววิ้ง
        ctx.fillStyle = '#d92626';
        ctx.beginPath();
        ctx.arc(100, 148, 36, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        for (let k = 0; k < 10; k++) {
          ctx.fillRect(46 + (k % 5) * 24, 114 + Math.floor(k / 5) * 18, 12, 4);
        }
      } else {
        // ถุงน้ำตาลทราย (ขาว / น้ำตาลทรายแดง): แถบสี + ลำอ้อย + เกล็ดน้ำตาล
        const isBrown = hex === '#c88d55';
        ctx.fillStyle = isBrown ? '#f5e1c8' : '#f8fcff';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = isBrown ? '#92400e' : '#2563eb';
        ctx.fillRect(0, 0, W, 44);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(28, 15, 144, 14);
        // กองเกล็ดน้ำตาล
        ctx.fillStyle = isBrown ? '#b4692c' : '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(36, 174);
        ctx.quadraticCurveTo(100, 88, 164, 174);
        ctx.closePath();
        ctx.fill();
        // ใบอ้อยสีเขียว
        ctx.fillStyle = '#22c55e';
        ctx.save();
        ctx.translate(148, 108);
        ctx.rotate(-0.6);
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.45 });
    pantryFrontMatCache[key] = m;
    return m;
  }

  /* ลายฉลากขวดน้ำจิ้มสุกี้, ซอสปรุงรส, น้ำปลา, น้ำปลาร้า (โซน C5) */
  const sauceFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getSauceFrontMat(
    hex: string,
    variant: 'suki' | 'sauce' | 'fishSauce' | 'plara'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (sauceFrontMatCache[key]) return sauceFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 180;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(0, 0, 160, 180);
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 160, 34);
      ctx.fillRect(0, 152, 160, 28);

      if (variant === 'suki') {
        // หม้อสุกี้ร้อนๆ + พริกแดง + งาขาว
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(80, 102, 38, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.ellipse(80, 102, 38, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        for (const [gx, gy] of [
          [66, 98],
          [82, 104],
          [94, 99],
        ]) {
          ctx.beginPath();
          ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (variant === 'fishSauce') {
        // ปลากระโดดสีทองบนคลื่นทะเลสีฟ้า (น้ำปลา)
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, 114, 160, 38);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(76, 86, 32, 15, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(104, 80);
        ctx.lineTo(124, 64);
        ctx.lineTo(122, 92);
        ctx.closePath();
        ctx.fill();
      } else if (variant === 'plara') {
        // น้ำปลาร้า: พื้นเหลืองแดงแซ่บ + พริกแดง + มะนาวเขียว + ปลา
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(0, 34, 160, 118);
        // พริกแดงโค้ง
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(76, 96, 28, 0.3, Math.PI * 0.95);
        ctx.stroke();
        // มะนาวเขียว
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(110, 88, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dcfce7';
        ctx.beginPath();
        ctx.arc(110, 88, 11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // ซอสปรุงรส / ซีอิ๊ว / ซอสหอย: ตราภูเขา/หยดซอสสีทอง
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.moveTo(40, 128);
        ctx.lineTo(80, 56);
        ctx.lineTo(120, 128);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(80, 102, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.42 });
    sauceFrontMatCache[key] = m;
    return m;
  }

  /* ลายน้ำมันพืช, กะทิกล่อง, แป้งทำขนม, ถั่วลิสง, น้ำตาลกรวด, น้ำซุปก๋วยเตี๋ยวสำเร็จรูป (โซน C6) */
  const cookingFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getCookingFrontMat(
    hex: string,
    variant: 'oil' | 'coconut' | 'flour' | 'peanut' | 'rockSugar' | 'soupBase'
  ): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (cookingFrontMatCache[key]) return cookingFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      if (variant === 'oil') {
        // ฉลากน้ำมันพืช: สีเขียว/แดงสด + หยดน้ำมันสีทอง + ดอกไม้/ปาล์ม
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 200, 40);
        ctx.fillRect(0, 184, 200, 36);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(100, 54);
        ctx.bezierCurveTo(142, 102, 142, 154, 100, 158);
        ctx.bezierCurveTo(58, 154, 58, 102, 100, 54);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (variant === 'coconut') {
        // กะทิกล่อง: พื้นขาวครีม + แถบเขียว/น้ำเงิน/แดง + มะพร้าวผ่าซีก + น้ำกะทิกระเซ็น
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 200, 44);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(28, 14, 144, 16);
        // ซีกมะพร้าวเปลือกน้ำตาล เนื้อขาว
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(82, 142, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(82, 142, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(82, 142, 22, 0, Math.PI * 2);
        ctx.fill();
        // ใบมะพร้าวสีเขียว
        ctx.fillStyle = '#22c55e';
        ctx.save();
        ctx.translate(142, 126);
        ctx.rotate(-0.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (variant === 'flour') {
        // ถุงแป้งทำขนม: พื้นครีมขาว + แถบสี + รวงข้าวสาลี + คัพเค้ก
        ctx.fillStyle = '#fffbf2';
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 200, 42);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(26, 14, 148, 14);
        // คัพเค้กน่ารักตรงกลาง
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(68, 136);
        ctx.lineTo(132, 136);
        ctx.lineTo(122, 180);
        ctx.lineTo(78, 180);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f9a8d4';
        ctx.beginPath();
        ctx.arc(84, 124, 22, 0, Math.PI * 2);
        ctx.arc(116, 124, 22, 0, Math.PI * 2);
        ctx.arc(100, 108, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(100, 82, 9, 0, Math.PI * 2);
        ctx.fill();
      } else if (variant === 'peanut') {
        // ถุงถั่วลิสง: เม็ดถั่วลิสงสีน้ำตาลทองเต็มถุง
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(0, 0, 200, 36);
        for (const [px, py, rot] of [
          [66, 94, 0.3],
          [132, 98, -0.4],
          [98, 132, 0.15],
          [64, 166, -0.3],
          [136, 164, 0.4],
        ]) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.fillStyle = '#b45309';
          ctx.beginPath();
          ctx.ellipse(-12, 0, 16, 13, 0, 0, Math.PI * 2);
          ctx.ellipse(12, 0, 16, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (variant === 'rockSugar') {
        // ถุงน้ำตาลกรวด: ก้อนผลึกน้ำตาลกรวดสีขาวเหลี่ยมๆ วิบวับ
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, 0, 200, 36);
        for (const [cx, cy, s] of [
          [62, 102, 24],
          [116, 92, 26],
          [88, 140, 28],
          [138, 148, 22],
          [56, 162, 20],
        ]) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy - s);
          ctx.lineTo(cx + s * 0.9, cy - s * 0.2);
          ctx.lineTo(cx + s * 0.6, cy + s * 0.8);
          ctx.lineTo(cx - s * 0.7, cy + s * 0.7);
          ctx.lineTo(cx - s * 0.9, cy - s * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // น้ำซุปก๋วยเตี๋ยวสำเร็จรูป: พื้นสีน้ำตาลเข้ม/แดง + หม้อน้ำซุปก๋วยเตี๋ยว + โป๊ยกั๊ก
        ctx.fillStyle = hex;
        ctx.fillRect(0, 0, 200, 220);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(14, 14, 172, 32);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(100, 134, 58, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(100, 134, 58, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        // เส้นก๋วยเตี๋ยว & ลูกชิ้นในชาม
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(82, 132, 11, 0, Math.PI * 2);
        ctx.arc(116, 134, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(92, 124, 16, 8);
        // ไอหอมน้ำซุป
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 4;
        for (const dx of [-18, 0, 18]) {
          ctx.beginPath();
          ctx.moveTo(100 + dx, 108);
          ctx.quadraticCurveTo(100 + dx - 6, 90, 100 + dx + 4, 72);
          ctx.stroke();
        }
      }
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.45 });
    cookingFrontMatCache[key] = m;
    return m;
  }

  /* ลายห่อเส้นหมี่แห้ง & วุ้นเส้นแห้ง (โซน D1-D3 แถวบน) */
  const dryNoodleFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getDryNoodleFrontMat(hex: string, variant: 'senmee' | 'wunsen'): THREE.MeshStandardMaterial {
    const key = hex + '|' + variant;
    if (dryNoodleFrontMatCache[key]) return dryNoodleFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 220;
    const ctx = c.getContext('2d');
    if (ctx) {
      // ถุงพลาสติกใสอมฟ้าอ่อนมองเห็นเส้นด้านใน
      ctx.fillStyle = '#f4f8fb';
      ctx.fillRect(0, 0, 200, 220);

      // แถบหัวถุงสีแบรนด์
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 200, 44);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(28, 15, 144, 14);

      if (variant === 'senmee') {
        // แพเส้นหมี่แห้งสีขาวครีมเรียงเส้นละเอียดพับเป็นแผ่นสี่เหลี่ยม
        ctx.fillStyle = '#fffdf7';
        ctx.strokeStyle = '#e2d9c8';
        ctx.lineWidth = 4;
        ctx.fillRect(26, 60, 148, 134);
        ctx.strokeRect(26, 60, 148, 134);

        // เส้นหมี่เรียงถี่ๆ แนวนอน/หยักเบาๆ
        ctx.strokeStyle = '#e5dccb';
        ctx.lineWidth = 2.5;
        for (let yy = 68; yy <= 186; yy += 7) {
          ctx.beginPath();
          ctx.moveTo(32, yy);
          ctx.quadraticCurveTo(66, yy - 2.5, 100, yy);
          ctx.quadraticCurveTo(134, yy + 2.5, 168, yy);
          ctx.stroke();
        }
        // แถบคาดกลางห่อเส้นหมี่
        ctx.fillStyle = hex;
        ctx.fillRect(26, 114, 148, 22);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(58, 121, 84, 8);
      } else {
        // วุ้นเส้นแห้ง: ขดมัดวุ้นเส้นสีขาวเงินเป็นวงรี/เลข 8 มัดด้วยแถบสีตรงกลาง
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3.2;
        for (let k = 0; k < 7; k++) {
          const rx = 56 - k * 5;
          const ry = 66 - k * 4;
          ctx.beginPath();
          ctx.ellipse(100, 128, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 6; k++) {
          const rx = 52 - k * 5;
          const ry = 62 - k * 4;
          ctx.beginPath();
          ctx.ellipse(100, 128, rx, ry, 0.08, 0, Math.PI * 2);
          ctx.stroke();
        }
        // แถบรัดมัดวุ้นเส้นตรงกลาง + โลโก้ต้นสน/มังกร
        ctx.fillStyle = hex;
        ctx.fillRect(36, 118, 128, 20);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(100, 128, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.arc(100, 128, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // เงาพลาสติกใสพาดเฉียงบนถุง
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(16, 52);
      ctx.lineTo(48, 52);
      ctx.lineTo(16, 160);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.36 });
    dryNoodleFrontMatCache[key] = m;
    return m;
  }

  /* ลายหน้าลังมาม่ากระดาษลูกฟูก (โซน D1-D3 แถวล่าง) */
  const noodleCartonFrontMatCache: Record<string, THREE.MeshStandardMaterial> = {};
  function getNoodleCartonFrontMat(flavorHex: string, packCount: string): THREE.MeshStandardMaterial {
    const key = flavorHex + '|' + packCount;
    if (noodleCartonFrontMatCache[key]) return noodleCartonFrontMatCache[key];
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 190;
    const ctx = c.getContext('2d');
    if (ctx) {
      // พื้นกล่องกระดาษลังสีน้ำตาลคราฟท์
      ctx.fillStyle = '#d3a572';
      ctx.fillRect(0, 0, 320, 190);

      // กรอบเส้นพิมพ์ข้างลัง
      ctx.strokeStyle = '#7c4a21';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, 300, 170);

      // แถบสีรสมาม่าพาดด้านบนกล่อง
      ctx.fillStyle = flavorHex;
      ctx.fillRect(14, 14, 292, 46);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(28, 28, 170, 18);

      // ป้ายจำนวนซองในลัง (x30 / x15)
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(268, 37, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.font = '700 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(packCount, 268, 38);

      // ชามบะหมี่ลายพิมพ์ข้างลังด้านซ้าย
      ctx.fillStyle = '#fff9ec';
      ctx.strokeStyle = flavorHex;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(92, 122, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // เส้นบะหมี่ + ตะเกียบ
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let r = 0; r < 3; r++) {
        const yy = 110 + r * 12;
        ctx.beginPath();
        ctx.moveTo(64, yy);
        ctx.quadraticCurveTo(78, yy - 6, 92, yy);
        ctx.quadraticCurveTo(106, yy + 6, 120, yy);
        ctx.stroke();
      }
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(96, 108);
      ctx.lineTo(138, 78);
      ctx.moveTo(102, 116);
      ctx.lineTo(142, 90);
      ctx.stroke();

      // แถบข้อมูลรสชาติ + สัญลักษณ์ลูกศรตั้งกล่องขึ้นด้านขวา
      ctx.fillStyle = flavorHex;
      ctx.fillRect(156, 86, 130, 26);
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(156, 124, 92, 8);
      ctx.fillRect(156, 140, 74, 8);

      // ลูกศรชี้ขึ้นมุมขวาล่างข้างลัง (This Side Up)
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(276, 158);
      ctx.lineTo(276, 132);
      ctx.moveTo(268, 140);
      ctx.lineTo(276, 132);
      ctx.lineTo(284, 140);
      ctx.stroke();
    }
    const tex = new T.CanvasTexture(c);
    const m = mat(0xffffff, { map: tex, roughness: 0.78 });
    noodleCartonFrontMatCache[key] = m;
    return m;
  }

  /* รูปทรงขวดน้ำอัดลมโค้งเว้า (Low-poly LatheGeometry สำหรับโซน A1-A3 และ K2) */
  const bottleSegs = isMobileOrTablet ? 8 : 10;
  const capSegs = isMobileOrTablet ? 6 : 8;
  const sodaBottleGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0, 0.0),
      new T.Vector2(0.044, 0.004),
      new T.Vector2(0.057, 0.025),
      new T.Vector2(0.057, 0.075),
      new T.Vector2(0.048, 0.115),
      new T.Vector2(0.056, 0.162),
      new T.Vector2(0.049, 0.204),
      new T.Vector2(0.024, 0.238),
      new T.Vector2(0.017, 0.256),
      new T.Vector2(0.021, 0.264),
      new T.Vector2(0.016, 0.273),
      new T.Vector2(0.0, 0.273),
    ],
    bottleSegs
  );
  const sodaLabelGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0582, 0.074),
      new T.Vector2(0.0496, 0.115),
      new T.Vector2(0.0572, 0.156),
    ],
    bottleSegs
  );
  const sodaStripeGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0532, 0.114),
      new T.Vector2(0.0558, 0.132),
    ],
    bottleSegs
  );
  const sodaCapGeo = new T.CylinderGeometry(0.019, 0.02, 0.022, capSegs);

  /* รูปทรงขวดน้ำหวานเฮลซ์บลูบอย (ขวดแก้วทรงสูงคอยาว) และขวดโซดา (สำหรับโซน K2 ข้างตู้แช่) */
  const syrupBottleGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0, 0.0),
      new T.Vector2(0.042, 0.004),
      new T.Vector2(0.045, 0.018),
      new T.Vector2(0.045, 0.165),
      new T.Vector2(0.036, 0.212),
      new T.Vector2(0.019, 0.248),
      new T.Vector2(0.016, 0.296),
      new T.Vector2(0.019, 0.304),
      new T.Vector2(0.016, 0.312),
      new T.Vector2(0.0, 0.312),
    ],
    bottleSegs
  );
  const syrupLabelGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0462, 0.052),
      new T.Vector2(0.0465, 0.145),
    ],
    bottleSegs
  );
  const syrupBandGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0472, 0.088),
      new T.Vector2(0.0472, 0.112),
    ],
    bottleSegs
  );
  const syrupCapGeo = new T.CylinderGeometry(0.0175, 0.018, 0.024, capSegs);

  const sparklingSodaGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0, 0.0),
      new T.Vector2(0.035, 0.004),
      new T.Vector2(0.039, 0.018),
      new T.Vector2(0.038, 0.112),
      new T.Vector2(0.031, 0.15),
      new T.Vector2(0.017, 0.188),
      new T.Vector2(0.015, 0.222),
      new T.Vector2(0.018, 0.23),
      new T.Vector2(0.0, 0.23),
    ],
    bottleSegs
  );
  const sparklingLabelGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.04, 0.042),
      new T.Vector2(0.0395, 0.102),
    ],
    bottleSegs
  );
  const sparklingNeckFoilGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.0195, 0.18),
      new T.Vector2(0.0162, 0.218),
    ],
    bottleSegs
  );
  const sparklingCapGeo = new T.CylinderGeometry(0.017, 0.018, 0.014, capSegs);

  /* เฟอร์นิเจอร์ */
  const B: Record<keyof typeof NAMES, (g: THREE.Group, it: ShopItem) => void> = {
    shelf(g, it) {
      for (const x of [-1, 1]) box(g, 0.08, 1.7, 0.6, OAK, x, 0.85, 0);
      box(g, 2, 1.7, 0.05, 0xcfa982, 0, 0.85, -0.28);
      for (let l = 0; l < 4; l++) {
        const y = 0.12 + l * 0.42;
        box(g, 2, 0.06, 0.6, OAK, 0, y, 0);
        box(g, 2, 0.07, 0.03, it.color || OAK, 0, y, 0.31);
        if (/^A[1-3]$/.test(it.code)) {
          // โซน A1, A2, A3: ขวดน้ำอัดลมทรงโค้งมีเอวคอด ไหล่โค้ง คอขวด และฝาเกลียวครบทุกชั้น
          const aSeed = ['A1', 'A2', 'A3'].indexOf(it.code);
          const sodaPal = [
            { body: 0x26120c, label: 0xe02028, stripe: 0xffffff, cap: 0xe02028 }, // โคล่าแดง
            { body: 0x1e1312, label: 0x1659b8, stripe: 0xe8333a, cap: 0x1659b8 }, // โคล่าน้ำเงิน
            { body: 0xff7f14, label: 0xffa826, stripe: 0x1f6fd6, cap: 0xf06500 }, // น้ำส้ม
            { body: 0x22b34c, label: 0x5ce07d, stripe: 0xffffff, cap: 0x168737 }, // น้ำเขียว
            { body: 0xe6293f, label: 0xff7088, stripe: 0xffffff, cap: 0xc2152a }, // น้ำแดง
            { body: 0xd4f2e1, label: 0x1ea853, stripe: 0xffe047, cap: 0x1ea853 }, // เลมอนไลม์ใส
            { body: 0x7c35b0, label: 0xb67be8, stripe: 0xfff0b5, cap: 0x5d1e8c }, // น้ำองุ่น
            { body: 0xffd22e, label: 0xffe875, stripe: 0x2a8c52, cap: 0xe6a800 }, // น้ำเลมอน
          ];
          // ไล่ขนาดขวด: ชั้น 1 บนสุด (l=3) ขวดเล็ก -> ชั้น 2 (l=2) ขวดกลาง -> ชั้น 3 (l=1) ขวด 1 ลิตร -> ชั้น 4 ล่างสุด (l=0) ขวดใหญ่ 1.5 ลิตร
          const levelCfg = [
            { scaleY: 1.12, scaleR: 1.14, frontCount: 6, backCount: 5, frontStep: 0.3, frontStart: -0.75, backStart: -0.6 },
            { scaleY: 1.0, scaleR: 0.98, frontCount: 7, backCount: 6, frontStep: 0.25, frontStart: -0.75, backStart: -0.625 },
            { scaleY: 0.86, scaleR: 0.86, frontCount: 8, backCount: 7, frontStep: 0.22, frontStart: -0.77, backStart: -0.66 },
            { scaleY: 0.74, scaleR: 0.76, frontCount: 9, backCount: 8, frontStep: 0.195, frontStart: -0.78, backStart: -0.6825 },
          ][l];
          const invSx = 1 / (it.sx || 1);
          const bottleBaseY = y + 0.03;

          for (const rowSpec of [
            { z: 0.13, count: levelCfg.frontCount, start: levelCfg.frontStart, offset: 0 },
            { z: -0.08, count: levelCfg.backCount, start: levelCfg.backStart, offset: 3 },
          ]) {
            for (let i = 0; i < rowSpec.count; i++) {
              const p = sodaPal[(i + aSeed * 3 + l * 2 + rowSpec.offset) % sodaPal.length];
              const bx = rowSpec.start + i * levelCfg.frontStep;
              const bz = rowSpec.z;
              const sx = levelCfg.scaleR * invSx;
              const sy = levelCfg.scaleY;
              const sz = levelCfg.scaleR;

              const bodyMesh = mesh(g, sodaBottleGeo, p.body, bx, bottleBaseY, bz);
              bodyMesh.scale.set(sx, sy, sz);

              const labelMesh = mesh(g, sodaLabelGeo, p.label, bx, bottleBaseY, bz);
              labelMesh.scale.set(sx, sy, sz);

              const stripeMesh = mesh(g, sodaStripeGeo, p.stripe, bx, bottleBaseY, bz);
              stripeMesh.scale.set(sx, sy, sz);

              const capMesh = mesh(g, sodaCapGeo, p.cap, bx, bottleBaseY + 0.283 * sy, bz);
              capMesh.scale.set(sx, sy, sz);
            }
          }
          continue;
        }
        if (it.code === 'K2') {
          // โซน K2 ข้างตู้แช่: ชั้นโชว์น้ำอัดลมขวดยังไม่แช่ โซดา เฮลซ์บลูบอย และน้ำหวานต่างๆ
          const invSx = 1 / (it.sx || 1);
          const bottleBaseY = y + 0.03;

          if (l === 0 || l === 1) {
            // ชั้น 4 ล่างสุด (l=0): น้ำอัดลมขวดใหญ่ 1.25-1.5 ลิตร (ยังไม่แช่)
            // ชั้น 3 (l=1): น้ำอัดลมขวดกลาง (ยังไม่แช่)
            const softDrinkPal = [
              { body: 0x26120c, label: 0xe02028, stripe: 0xffffff, cap: 0xe02028 }, // โคล่าแดง
              { body: 0x1d1414, label: 0x1659b8, stripe: 0xe8333a, cap: 0x1659b8 }, // โคล่าน้ำเงิน
              { body: 0xff7f14, label: 0xffa826, stripe: 0x1f6fd6, cap: 0xf06500 }, // น้ำส้ม
              { body: 0x22b34c, label: 0x5ce07d, stripe: 0xffffff, cap: 0x168737 }, // น้ำเขียว
              { body: 0xe6293f, label: 0xff7088, stripe: 0xffffff, cap: 0xc2152a }, // น้ำแดง
              { body: 0xd8f5e5, label: 0x1ea853, stripe: 0xffe047, cap: 0x1ea853 }, // เลมอนไลม์ใส
              { body: 0x7c35b0, label: 0xb67be8, stripe: 0xfff0b5, cap: 0x5d1e8c }, // น้ำองุ่น
            ];
            const cfg =
              l === 0
                ? { scaleY: 1.12, scaleR: 1.1, frontCount: 6, backCount: 5, step: 0.295, frontStart: -0.74, backStart: -0.59 }
                : { scaleY: 0.96, scaleR: 0.94, frontCount: 7, backCount: 6, step: 0.245, frontStart: -0.74, backStart: -0.61 };

            for (const rowSpec of [
              { z: 0.13, count: cfg.frontCount, start: cfg.frontStart, offset: 0 },
              { z: -0.09, count: cfg.backCount, start: cfg.backStart, offset: 2 },
            ]) {
              for (let i = 0; i < rowSpec.count; i++) {
                const p = softDrinkPal[(i + l * 3 + rowSpec.offset) % softDrinkPal.length];
                const bx = rowSpec.start + i * cfg.step;
                const sx = cfg.scaleR * invSx;
                const sy = cfg.scaleY;
                const sz = cfg.scaleR;

                const bodyMesh = mesh(g, sodaBottleGeo, p.body, bx, bottleBaseY, rowSpec.z);
                bodyMesh.scale.set(sx, sy, sz);
                const labelMesh = mesh(g, sodaLabelGeo, p.label, bx, bottleBaseY, rowSpec.z);
                labelMesh.scale.set(sx, sy, sz);
                const stripeMesh = mesh(g, sodaStripeGeo, p.stripe, bx, bottleBaseY, rowSpec.z);
                stripeMesh.scale.set(sx, sy, sz);
                const capMesh = mesh(g, sodaCapGeo, p.cap, bx, bottleBaseY + 0.283 * sy, rowSpec.z);
                capMesh.scale.set(sx, sy, sz);
              }
            }
          } else if (l === 2) {
            // ชั้น 2: เฮลซ์บลูบอย (น้ำแดงสละ / น้ำเขียวครีมโซดา) และน้ำหวานเข้มข้นหลากรส
            const syrupPal = [
              { body: 0xd9142a, label: 0xfff8eb, band: 0xd9142a, cap: 0xf4f0e4 }, // เฮลซ์บลูบอย น้ำแดงสละ
              { body: 0xd9142a, label: 0xfff8eb, band: 0xd9142a, cap: 0xf4f0e4 }, // เฮลซ์บลูบอย น้ำแดงสละ
              { body: 0x169c46, label: 0xfff8eb, band: 0x169c46, cap: 0xf4f0e4 }, // เฮลซ์บลูบอย น้ำเขียวครีมโซดา
              { body: 0x169c46, label: 0xfff8eb, band: 0x169c46, cap: 0xf4f0e4 }, // เฮลซ์บลูบอย น้ำเขียวครีมโซดา
              { body: 0x8b31a8, label: 0xfff7ee, band: 0x762491, cap: 0xf2c94c }, // น้ำหวานกลิ่นองุ่น
              { body: 0xf28718, label: 0xfff8eb, band: 0xd96b0b, cap: 0xf2c94c }, // น้ำหวานกลิ่นแคนตาลูป/ส้ม
              { body: 0xe6b81c, label: 0xfff8eb, band: 0xc9920e, cap: 0xf4f0e4 }, // น้ำหวานกลิ่นสับปะรด/มะลิ
              { body: 0x9e3c1b, label: 0xfff5e6, band: 0x73280f, cap: 0xe8b948 }, // น้ำหวานกลิ่นซาสี่
            ];
            const sy = 1.04;
            const scaleR = 1.02;
            const sx = scaleR * invSx;
            for (const rowSpec of [
              { z: 0.13, count: 8, start: -0.77, step: 0.22, offset: 0 },
              { z: -0.09, count: 7, start: -0.66, step: 0.22, offset: 1 },
            ]) {
              for (let i = 0; i < rowSpec.count; i++) {
                const p = syrupPal[(i + rowSpec.offset) % syrupPal.length];
                const bx = rowSpec.start + i * rowSpec.step;
                const bodyMesh = mesh(
                  g,
                  syrupBottleGeo,
                  mat(p.body, { roughness: 0.18, metalness: 0.08 }),
                  bx,
                  bottleBaseY,
                  rowSpec.z
                );
                bodyMesh.scale.set(sx, sy, scaleR);
                const labelMesh = mesh(g, syrupLabelGeo, p.label, bx, bottleBaseY, rowSpec.z);
                labelMesh.scale.set(sx, sy, scaleR);
                const bandMesh = mesh(g, syrupBandGeo, p.band, bx, bottleBaseY, rowSpec.z);
                bandMesh.scale.set(sx, sy, scaleR);
                const capMesh = mesh(
                  g,
                  syrupCapGeo,
                  mat(p.cap, { roughness: 0.28, metalness: 0.35 }),
                  bx,
                  bottleBaseY + 0.32 * sy,
                  rowSpec.z
                );
                capMesh.scale.set(sx, sy, scaleR);
              }
            }
          } else {
            // ชั้น 1 บนสุด (l=3): โซดา (โซดาสิงห์ / โซดาช้าง / โซดาลีโอ / โซดาผลไม้)
            const sparklingPal = [
              { body: 0xdff5f0, label: 0xf7c92a, foil: 0xe6b21a, cap: 0xd9a012 }, // โซดาขวดใส-ทอง
              { body: 0xdff5f0, label: 0xf7c92a, foil: 0xe6b21a, cap: 0xd9a012 }, // โซดาขวดใส-ทอง
              { body: 0x1d7a46, label: 0xfff8e6, foil: 0xd4a42a, cap: 0x1b6e3f }, // โซดาขวดเขียว
              { body: 0x1d7a46, label: 0xfff8e6, foil: 0xd4a42a, cap: 0x1b6e3f }, // โซดาขวดเขียว
              { body: 0xe6f2fa, label: 0xd62828, foil: 0xf5f5f5, cap: 0xc21e1e }, // โซดาฉลากแดง
              { body: 0xdcf7e4, label: 0x35b563, foil: 0x5ce07d, cap: 0x2a944e }, // โซดามะนาว
              { body: 0xfbe3e8, label: 0xe84a6f, foil: 0xff8fab, cap: 0xd6335c }, // โซดาลิ้นจี่/พีช
            ];
            const sy = 1.06;
            const scaleR = 1.04;
            const sx = scaleR * invSx;
            for (const rowSpec of [
              { z: 0.13, count: 9, start: -0.78, step: 0.195, offset: 0 },
              { z: -0.09, count: 8, start: -0.68, step: 0.195, offset: 2 },
            ]) {
              for (let i = 0; i < rowSpec.count; i++) {
                const p = sparklingPal[(i + rowSpec.offset) % sparklingPal.length];
                const bx = rowSpec.start + i * rowSpec.step;
                const bodyMesh = mesh(
                  g,
                  sparklingSodaGeo,
                  mat(p.body, { roughness: 0.14, metalness: 0.1 }),
                  bx,
                  bottleBaseY,
                  rowSpec.z
                );
                bodyMesh.scale.set(sx, sy, scaleR);
                const labelMesh = mesh(g, sparklingLabelGeo, p.label, bx, bottleBaseY, rowSpec.z);
                labelMesh.scale.set(sx, sy, scaleR);
                const foilMesh = mesh(
                  g,
                  sparklingNeckFoilGeo,
                  mat(p.foil, { roughness: 0.25, metalness: 0.45 }),
                  bx,
                  bottleBaseY,
                  rowSpec.z
                );
                foilMesh.scale.set(sx, sy, scaleR);
                const capMesh = mesh(
                  g,
                  sparklingCapGeo,
                  mat(p.cap, { roughness: 0.25, metalness: 0.5 }),
                  bx,
                  bottleBaseY + 0.236 * sy,
                  rowSpec.z
                );
                capMesh.scale.set(sx, sy, scaleR);
              }
            }
          }
          continue;
        }
        if (it.code === 'B1' || it.code === 'B2') {
          // โซน B1 & B2: เครื่องใช้ไฟฟ้า
          // ชั้น 1 บนสุด (l === 3): พัดลม
          // ชั้น 2 (l === 2): กระติกน้ำร้อนไฟฟ้า
          // ชั้น 3 (l === 1): หม้อหุงข้าวไฟฟ้า
          // ชั้น 4 ล่างสุด (l === 0): หม้อไฟฟ้า / หม้อสุกี้ไฟฟ้า
          const bSeed = it.code === 'B1' ? 0 : 2;
          if (l === 3) {
            // ชั้น 1 บนสุด: พัดลมตั้งโต๊ะ 3 ตัวต่อเชลล์
            const fanPal = [
              { body: 0xf7f7f7, accent: 0x5ab7e6, blade: 0x7fd2f7 },
              { body: 0xfff9f5, accent: 0xf28db2, blade: 0xffb6d0 },
              { body: 0xf6fbf8, accent: 0x5fb894, blade: 0x8be0bc },
              { body: 0xfaf6f0, accent: 0xf4a259, blade: 0xffc482 },
              { body: 0xf8f6fc, accent: 0x9b82dc, blade: 0xc2b0f2 },
            ];
            const guardMat = mat(0xe8eff5, { transparent: true, opacity: 0.28, roughness: 0.3 });
            for (let i = 0; i < 3; i++) {
              const p = fanPal[(i + bSeed) % fanPal.length];
              const fx = -0.6 + i * 0.6;
              const fz = 0.05;
              // ฐานพัดลม + แผงปุ่มกดความเร็ว 1-2-3
              cyl(g, 0.145, 0.035, p.body, fx, y + 0.048, fz, 0.165);
              box(g, 0.13, 0.022, 0.065, p.accent, fx, y + 0.068, fz + 0.095);
              const btnColors = [0xe85a5a, 0xf5d451, 0x5fb894, 0xffffff];
              for (let b = 0; b < 4; b++) {
                box(g, 0.02, 0.015, 0.02, btnColors[b], fx - 0.042 + b * 0.028, y + 0.082, fz + 0.105);
              }
              // เสาคอพัดลม + หัวมอเตอร์ด้านหลัง
              cyl(g, 0.032, 0.21, p.body, fx, y + 0.165, fz - 0.03, 0.04);
              const motor = cyl(g, 0.058, 0.12, p.accent, fx, y + 0.31, fz - 0.05, 0.048);
              motor.rotation.x = Math.PI / 2;
              // โครงตะแกรงวงกลม + แผ่นตะแกรงโปร่งแสง
              const cy = y + 0.32;
              const cz = fz + 0.035;
              mesh(g, new T.TorusGeometry(0.185, 0.013, 8, 24), p.accent, fx, cy, cz);
              mesh(g, new T.TorusGeometry(0.135, 0.006, 6, 20), 0xd8e2ea, fx, cy, cz + 0.018);
              const disc = cyl(g, 0.18, 0.012, guardMat, fx, cy, cz + 0.014);
              disc.rotation.x = Math.PI / 2;
              // ใบพัด 3 แฉก + ฝาครอบกลาง
              for (let bl = 0; bl < 3; bl++) {
                const ang = bl * ((Math.PI * 2) / 3) + i * 0.4;
                const blade = box(g, 0.068, 0.135, 0.012, p.blade, fx + Math.sin(ang) * 0.075, cy + Math.cos(ang) * 0.075, cz);
                blade.rotation.z = -ang;
              }
              const hub = cyl(g, 0.036, 0.024, p.body, fx, cy, cz + 0.016);
              hub.rotation.x = Math.PI / 2;
              const logoDot = cyl(g, 0.018, 0.028, p.accent, fx, cy, cz + 0.018);
              logoDot.rotation.x = Math.PI / 2;
            }
          } else if (l === 2) {
            // ชั้น 2: กระติกน้ำร้อนไฟฟ้า 4 ใบต่อเชลล์
            const kettlePal = [
              { body: 0xf9fafb, accent: 0x4ca6d8, band: 0x87ceeb },
              { body: 0xfff8f6, accent: 0xe66f8d, band: 0xf7b2c4 },
              { body: 0xf7fbf9, accent: 0x5fb894, band: 0xa5e0c6 },
              { body: 0xd9e0e6, accent: 0x3f4e5e, band: 0x8ea0b2 },
              { body: 0xfdf8ef, accent: 0xe38b47, band: 0xf7c593 },
            ];
            for (let i = 0; i < 4; i++) {
              const p = kettlePal[(i + bSeed) % kettlePal.length];
              const kx = -0.66 + i * 0.44;
              const kz = 0.05;
              // ฐานหมุน + ตัวกระติกทรงกระบอก + แถบสีประดับ
              cyl(g, 0.118, 0.025, 0x444b54, kx, y + 0.042, kz);
              cyl(g, 0.112, 0.22, p.body, kx, y + 0.16, kz, 0.118);
              cyl(g, 0.114, 0.045, p.band, kx, y + 0.15, kz, 0.116);
              // แถบวัดระดับน้ำใส + ขีดระดับสีฟ้าด้านหน้า
              box(g, 0.032, 0.15, 0.018, 0xd8f1ff, kx, y + 0.16, kz + 0.112);
              box(g, 0.018, 0.1, 0.02, 0x3b9be0, kx, y + 0.135, kz + 0.114);
              // ปากกาน้ำด้านหน้าบน + ฝาปิด + ปุ่มกดรินน้ำ
              box(g, 0.042, 0.038, 0.052, p.accent, kx, y + 0.252, kz + 0.112);
              cyl(g, 0.115, 0.036, p.accent, kx, y + 0.286, kz, 0.112);
              cyl(g, 0.052, 0.018, 0xffffff, kx, y + 0.308, kz - 0.01);
              // ไฟสถานะต้มเดือด/อุ่น
              ball(g, 0.008, 0xe84a4a, kx - 0.038, y + 0.232, kz + 0.115);
              ball(g, 0.008, 0x44c767, kx + 0.038, y + 0.232, kz + 0.115);
              // หูหิ้วโค้งด้านบน
              const handle = mesh(
                g,
                new T.TorusGeometry(0.088, 0.009, 6, 16, Math.PI),
                0x5a626a,
                kx,
                y + 0.292,
                kz
              );
              handle.rotation.x = -0.35;
            }
          } else if (l === 1) {
            // ชั้น 3: หม้อหุงข้าวไฟฟ้า 4 ใบต่อเชลล์
            const cookerPal = [
              { body: 0xffffff, accent: 0xe6657f, lid: 0xdce3ea },
              { body: 0xfbf9f4, accent: 0x5fb894, lid: 0xf2f4f7 },
              { body: 0xf7fbff, accent: 0x4c9be0, lid: 0xdbe4ec },
              { body: 0xfff8f0, accent: 0xe6843d, lid: 0xf4eee6 },
              { body: 0xf9f6fd, accent: 0x9b7bd8, lid: 0xe3dff0 },
            ];
            for (let i = 0; i < 4; i++) {
              const p = cookerPal[(i + bSeed) % cookerPal.length];
              const rx = -0.66 + i * 0.44;
              const rz = 0.05;
              // ขาฐาน + ตัวหม้อทรงกลมอวบ + แถบลวดลายหน้าหม้อ
              cyl(g, 0.125, 0.02, 0x3b4048, rx, y + 0.04, rz);
              cyl(g, 0.132, 0.175, p.body, rx, y + 0.136, rz, 0.135);
              cyl(g, 0.134, 0.036, p.accent, rx, y + 0.18, rz, 0.134);
              // หูจับด้านข้างซ้าย-ขวา
              box(g, 0.042, 0.032, 0.058, 0x3b4048, rx - 0.148, y + 0.178, rz);
              box(g, 0.042, 0.032, 0.058, 0x3b4048, rx + 0.148, y + 0.178, rz);
              // ฝาหม้อโค้ง + จุกจับฝา + ช่องระบายไอน้ำ
              cyl(g, 0.122, 0.022, p.lid, rx, y + 0.233, rz, 0.135);
              const dome = ball(g, 0.118, p.lid, rx, y + 0.238, rz);
              dome.scale.y = 0.32;
              cyl(g, 0.03, 0.028, 0x333840, rx, y + 0.282, rz, 0.022);
              cyl(g, 0.014, 0.012, 0x7b8694, rx + 0.055, y + 0.262, rz - 0.02);
              // แผงสวิตช์หุง/อุ่นด้านหน้า + ไฟสถานะ
              box(g, 0.078, 0.068, 0.022, 0xf0ece6, rx, y + 0.112, rz + 0.132);
              box(g, 0.038, 0.022, 0.024, p.accent, rx, y + 0.098, rz + 0.138);
              ball(g, 0.008, 0xe84848, rx - 0.018, y + 0.13, rz + 0.144);
              ball(g, 0.008, 0xf4b63d, rx + 0.018, y + 0.13, rz + 0.144);
            }
          } else {
            // ชั้น 4 ล่างสุด (l === 0): หม้อไฟฟ้าอเนกประสงค์ / หม้อสุกี้ไฟฟ้า 3 ใบต่อเชลล์
            const potPal = [
              { base: 0xd94b4b, bowl: 0xcfd7df, knob: 0x2f343a },
              { base: 0x5fb894, bowl: 0xf7f5f0, knob: 0x3a322d },
              { base: 0xf29f4b, bowl: 0xd8dfe6, knob: 0x2f343a },
              { base: 0x569bd6, bowl: 0xf5f7fa, knob: 0x2f343a },
              { base: 0xe67a9b, bowl: 0xd8dfe6, knob: 0x3a322d },
            ];
            const glassLidMat = mat(0xdff5ff, {
              transparent: true,
              opacity: 0.52,
              roughness: 0.15,
              metalness: 0.1,
            });
            for (let i = 0; i < 3; i++) {
              const p = potPal[(i + bSeed) % potPal.length];
              const px = -0.6 + i * 0.6;
              const pz = 0.04;
              // ฐานทำความร้อนไฟฟ้า + ปุ่มเลื่อนปรับอุณหภูมิด้านหน้า
              cyl(g, 0.17, 0.068, p.base, px, y + 0.066, pz, 0.18);
              box(g, 0.11, 0.036, 0.034, 0xf7f5f0, px, y + 0.064, pz + 0.172);
              box(g, 0.032, 0.022, 0.028, p.knob, px - 0.014, y + 0.064, pz + 0.186);
              ball(g, 0.009, 0xff3b30, px + 0.032, y + 0.064, pz + 0.188);
              // ตัวหม้อสุกี้/ต้มผัด + ขอบหม้อสเตนเลส + หูจับกันร้อนซ้าย-ขวา
              cyl(g, 0.172, 0.095, p.bowl, px, y + 0.145, pz, 0.165);
              cyl(g, 0.162, 0.012, 0x3b4046, px, y + 0.194, pz);
              box(g, 0.062, 0.028, 0.068, p.knob, px - 0.2, y + 0.158, pz);
              box(g, 0.062, 0.028, 0.068, p.knob, px + 0.2, y + 0.158, pz);
              // ฝาแก้วใส + ขอบสเตนเลส + จุกจับด้านบน
              const rim = mesh(g, new T.TorusGeometry(0.168, 0.009, 8, 22), 0xbec7d1, px, y + 0.198, pz);
              rim.rotation.x = Math.PI / 2;
              const lid = ball(g, 0.162, glassLidMat, px, y + 0.198, pz);
              lid.scale.y = 0.34;
              cyl(g, 0.034, 0.028, p.knob, px, y + 0.262, pz, 0.024);
            }
          }
          continue;
        }
        if (it.code === 'C1' || it.code === 'C2' || it.code === 'C3') {
          // โซน C1, C2, C3: เครื่องดื่มชูกำลัง น้ำหวาน และเครื่องดื่มต่างๆ สีสันสดใส
          // เรียงตามขนาดขวด: ชั้น 1 บนสุด (l=3) ขวดเล็ก -> ชั้น 2-3 (l=2,1) ขวดกลาง -> ชั้น 4 ล่างสุด (l=0) ขวดใหญ่
          const cSeed = ['C1', 'C2', 'C3'].indexOf(it.code);
          if (l === 3) {
            // ชั้น 1 บนสุด: ขวดเล็ก (เครื่องดื่มชูกำลัง / วิตามินช็อต) เรียง 2 แถวหน้า-หลัง
            const smallPal = [
              { body: 0x6b3a19, label: 0xf7c92e, cap: 0xd92525, stripe: 0xfff3b0 }, // M-150 / กระทิงแดง
              { body: 0x5c2f14, label: 0x1d9c5a, cap: 0xf5c42f, stripe: 0xffffff }, // คาราบาว
              { body: 0x6e3b18, label: 0xd92b3a, cap: 0xf7d047, stripe: 0xffe4b5 }, // ลิโพ / ชูกำลังแดง
              { body: 0xf5b82e, label: 0xffdf5e, cap: 0xff8c1a, stripe: 0xffffff }, // วิตามิน C เลมอน
              { body: 0x4db8e8, label: 0x268bd2, cap: 0xffffff, stripe: 0xd4f1ff }, // วิตามินสีฟ้า
              { body: 0xe85a82, label: 0xff8fb1, cap: 0xd92b5a, stripe: 0xfff0f5 }, // เบอร์รีช็อต
              { body: 0xf27d24, label: 0xffa64d, cap: 0xfff0c2, stripe: 0xffffff }, // วิตามินส้ม
              { body: 0x7b4fc4, label: 0xa682e8, cap: 0xffe066, stripe: 0xf3ebff }, // องุ่นช็อต
            ];
            for (const rowCfg of [
              { z: 0.14, count: 10, start: -0.81, step: 0.18, offset: 0 },
              { z: -0.05, count: 9, start: -0.72, step: 0.18, offset: 3 },
            ]) {
              for (let i = 0; i < rowCfg.count; i++) {
                const p = smallPal[(i + cSeed * 3 + rowCfg.offset) % smallPal.length];
                const bx = rowCfg.start + i * rowCfg.step;
                const bz = rowCfg.z;
                // ขวดเล็กกะทัดรัด (สูงรวม ~0.165)
                cyl(g, 0.035, 0.105, p.body, bx, y + 0.083, bz, 0.036);
                cyl(g, 0.0365, 0.054, p.label, bx, y + 0.082, bz);
                cyl(g, 0.0372, 0.012, p.stripe, bx, y + 0.095, bz);
                cyl(g, 0.014, 0.034, p.body, bx, y + 0.152, bz, 0.035);
                cyl(g, 0.013, 0.014, p.body, bx, y + 0.174, bz);
                cyl(g, 0.016, 0.015, p.cap, bx, y + 0.186, bz);
              }
            }
          } else if (l === 2) {
            // ชั้น 2 (ชั้นกลางบน): ขวดกลาง (น้ำหวาน ชาเขียว น้ำผลไม้ สีสันสดใส)
            const med1Pal = [
              { body: 0xff8c24, label: 0xffe4b8, cap: 0xff6b00 }, // น้ำส้ม
              { body: 0x67b846, label: 0xdff5c8, cap: 0x2e8535 }, // ชาเขียวมัทฉะ
              { body: 0xe63b4c, label: 0xffd1d8, cap: 0xc21d2d }, // น้ำสตรอว์เบอร์รี / น้ำแดง
              { body: 0x8e4ec6, label: 0xe8d5fa, cap: 0x642b9c }, // น้ำองุ่น
              { body: 0xffcf33, label: 0xfff6cc, cap: 0xf09c14 }, // น้ำมะนาว / ชามะนาว
              { body: 0xf26398, label: 0xffe0ec, cap: 0xd13870 }, // น้ำลิ้นจี่ / ชมพู
              { body: 0x35aee8, label: 0xd1f0ff, cap: 0x167bb8 }, // บลูฮาวาย / บลูเลมอน
              { body: 0xc96b2b, label: 0xfce0c5, cap: 0x8c3f14 }, // ชานม / ชาไทย
            ];
            for (const rowCfg of [
              { z: 0.13, count: 8, start: -0.77, step: 0.22, offset: 0 },
              { z: -0.07, count: 7, start: -0.66, step: 0.22, offset: 4 },
            ]) {
              for (let i = 0; i < rowCfg.count; i++) {
                const p = med1Pal[(i + cSeed * 2 + rowCfg.offset) % med1Pal.length];
                const bx = rowCfg.start + i * rowCfg.step;
                const bz = rowCfg.z;
                // ขวดกลางทรงเพรียว (สูงรวม ~0.225)
                cyl(g, 0.046, 0.155, p.body, bx, y + 0.108, bz, 0.048);
                cyl(g, 0.048, 0.068, p.label, bx, y + 0.112, bz);
                cyl(g, 0.049, 0.018, p.cap, bx, y + 0.125, bz);
                cyl(g, 0.018, 0.042, p.body, bx, y + 0.205, bz, 0.046);
                cyl(g, 0.017, 0.014, 0xf2f7fa, bx, y + 0.232, bz);
                cyl(g, 0.02, 0.018, p.cap, bx, y + 0.246, bz);
              }
            }
          } else if (l === 1) {
            // ชั้น 3 (ชั้นกลางล่าง): ขวดกลางทรงสูง (เครื่องดื่มเกลือแร่ น้ำสมุนไพร โซดาผลไม้)
            const med2Pal = [
              { body: 0x26b6e8, label: 0xffffff, cap: 0x0f7cb0, band: 0xffd23f }, // เกลือแร่ฟ้า
              { body: 0xe33b54, label: 0xfff0f2, cap: 0xb81832, band: 0xff9eb0 }, // น้ำกระเจี๊ยบ / พั้นช์
              { body: 0x35b878, label: 0xe4faee, cap: 0x1d8250, band: 0xffe066 }, // น้ำกีวี / เลมอนไลม์
              { body: 0xf7b928, label: 0xfff8db, cap: 0xd98014, band: 0x5fb894 }, // เก๊กฮวย / น้ำผึ้งมะนาว
              { body: 0xf57931, label: 0xffe7d6, cap: 0xcc4e10, band: 0xffd452 }, // เสาวรส / ส้มซ่า
              { body: 0x9b6be0, label: 0xf0e6ff, cap: 0x6938b0, band: 0xffa6d0 }, // มิกซ์เบอร์รี
              { body: 0xf26d99, label: 0xffe6ef, cap: 0xc9386b, band: 0x8be0bc }, // พีช / ลิ้นจี่โซดา
            ];
            for (const rowCfg of [
              { z: 0.12, count: 7, start: -0.75, step: 0.25, offset: 0 },
              { z: -0.09, count: 6, start: -0.625, step: 0.25, offset: 3 },
            ]) {
              for (let i = 0; i < rowCfg.count; i++) {
                const p = med2Pal[(i + cSeed * 2 + rowCfg.offset) % med2Pal.length];
                const bx = rowCfg.start + i * rowCfg.step;
                const bz = rowCfg.z;
                // ขวดกลางใหญ่ (สูงรวม ~0.27)
                cyl(g, 0.055, 0.19, p.body, bx, y + 0.125, bz, 0.056);
                cyl(g, 0.057, 0.082, p.label, bx, y + 0.128, bz);
                cyl(g, 0.058, 0.022, p.band, bx, y + 0.145, bz);
                cyl(g, 0.021, 0.048, p.body, bx, y + 0.244, bz, 0.055);
                cyl(g, 0.02, 0.015, 0xeef5fa, bx, y + 0.275, bz);
                cyl(g, 0.023, 0.02, p.cap, bx, y + 0.29, bz);
              }
            }
          } else {
            // ชั้น 4 ล่างสุด (l === 0): ขวดใหญ่ (น้ำหวานเฮลซ์บลูบอย น้ำผลไม้ และเครื่องดื่มขวดใหญ่ 1-1.5 ลิตร)
            const largePal = [
              { body: 0xd91c34, label: 0xfff8f0, cap: 0xb01025, accent: 0xf7c948 }, // น้ำหวานสีแดง (สละ)
              { body: 0x1ea853, label: 0xf4fff7, cap: 0x127839, accent: 0xffe066 }, // น้ำหวานสีเขียว (ครีมโซดา)
              { body: 0xf57c1f, label: 0xfff5e6, cap: 0xd45608, accent: 0x45b864 }, // น้ำส้มขวดใหญ่
              { body: 0x7c3eb8, label: 0xf7f0ff, cap: 0x56218a, accent: 0xffc857 }, // น้ำองุ่นขวดใหญ่
              { body: 0x2496e0, label: 0xedf8ff, cap: 0x1266a3, accent: 0xffd23f }, // บลูโซดา / น้ำดื่มขวดใหญ่
              { body: 0xeb5a8c, label: 0xfff0f5, cap: 0xc22b61, accent: 0xffd966 }, // น้ำลิ้นจี่ / ชมพูขวดใหญ่
              { body: 0xf2b705, label: 0xfffbe6, cap: 0xd18a00, accent: 0xe64833 }, // น้ำมะม่วง / สับปะรดขวดใหญ่
              { body: 0x3b2318, label: 0xe02835, cap: 0xe02835, accent: 0xffffff }, // โคล่าขวดใหญ่
            ];
            for (const rowCfg of [
              { z: 0.12, count: 6, start: -0.75, step: 0.3, offset: 0 },
              { z: -0.1, count: 5, start: -0.6, step: 0.3, offset: 4 },
            ]) {
              for (let i = 0; i < rowCfg.count; i++) {
                const p = largePal[(i + cSeed * 2 + rowCfg.offset) % largePal.length];
                const bx = rowCfg.start + i * rowCfg.step;
                const bz = rowCfg.z;
                // ขวดใหญ่จัมโบ้ (สูงรวม ~0.325, กว้างอวบ)
                cyl(g, 0.07, 0.22, p.body, bx, y + 0.14, bz, 0.073);
                cyl(g, 0.0735, 0.102, p.label, bx, y + 0.145, bz);
                cyl(g, 0.0748, 0.024, p.accent, bx, y + 0.172, bz);
                cyl(g, 0.024, 0.062, p.body, bx, y + 0.281, bz, 0.07);
                cyl(g, 0.022, 0.018, 0xf2f7fa, bx, y + 0.32, bz);
                cyl(g, 0.026, 0.024, p.cap, bx, y + 0.34, bz);
              }
            }
          }
          continue;
        }
        if (it.code === 'B5') {
          // ผงซักฟอกห่อใหญ่ พร้อมรูปเครื่องซักผ้าหน้าถุง (5 ห่อใหญ่ต่อชั้น)
          const detPal = [
            { num: 0x2b70d6, hex: '#2b70d6' },
            { num: 0x2ea861, hex: '#2ea861' },
            { num: 0xe54c73, hex: '#e54c73' },
            { num: 0xf27c2c, hex: '#f27c2c' },
            { num: 0x8a54cc, hex: '#8a54cc' },
          ];
          for (let i = 0; i < 5; i++) {
            const p = detPal[(i + l) % detPal.length];
            const bx = -0.74 + i * 0.37;
            // ห่อใหญ่ทรงอวบ + แถบซีลปากถุงด้านบน + ลายเครื่องซักผ้าด้านหน้า
            box(g, 0.31, 0.32, 0.21, p.num, bx, y + 0.19, 0.09);
            box(g, 0.31, 0.04, 0.06, p.num, bx, y + 0.365, 0.09);
            mesh(
              g,
              new T.PlaneGeometry(0.275, 0.285),
              getDetergentFrontMat(p.hex),
              bx,
              y + 0.19,
              0.198
            );
          }
          continue;
        }
        if (it.code === 'B6') {
          // น้ำยาปรับผ้านุ่ม (ชั้น 2-4: ถุงทรงเดียวกับผงซักฟอก ลายผ้าพับ+ดอกไม้+วิงค์)
          // ชั้นล่างสุด (l === 0): น้ำยารีดผ้าเรียบ ลายเตารีด+ผ้าเรียบ+วิงค์
          const softPal = [
            { num: 0xf494b8, hex: '#f494b8', petal: '#ffe3ee' },
            { num: 0x86c1f5, hex: '#86c1f5', petal: '#ffffff' },
            { num: 0xbe9eed, hex: '#be9eed', petal: '#f7ecff' },
            { num: 0x7ad3b8, hex: '#7ad3b8', petal: '#fff5c8' },
            { num: 0xffc478, hex: '#ffc478', petal: '#fff6e0' },
          ];
          const variant = l === 0 ? 'iron' : 'flower';
          for (let i = 0; i < 5; i++) {
            const p = softPal[(i + l) % softPal.length];
            const bx = -0.74 + i * 0.37;
            // ทรงถุงใหญ่มีแถบซีลปากถุงด้านบนเหมือนถุงซักฟอก
            box(g, 0.31, 0.32, 0.21, p.num, bx, y + 0.19, 0.09);
            box(g, 0.31, 0.04, 0.06, p.num, bx, y + 0.365, 0.09);
            mesh(
              g,
              new T.PlaneGeometry(0.275, 0.285),
              getSoftenerFrontMat(p.hex, p.petal, variant),
              bx,
              y + 0.19,
              0.198
            );
          }
          continue;
        }
        if (it.code === 'B7' || it.code === 'B8') {
          // โซน B7 & B8: ผ้านวม (ด้านบน), ผ้าเช็ดตัว (ชั้นกลาง), ผ้าต่างๆ (ชั้นล่าง)
          const b78Seed = it.code === 'B7' ? 0 : 2;
          if (l === 3) {
            // ชั้น 1 บนสุด: ผ้านวมพับแพ็คถุงซิปหนานุ่ม 3 แพ็คใหญ่ต่อเชลล์
            const quiltPal = [
              { main: 0xf6a5be, trim: 0xffe4ed, band: 0xe36b92 }, // ชมพูพาสเทล
              { main: 0x8ec8f5, trim: 0xe0f2ff, band: 0x4b97d6 }, // ฟ้าพาสเทล
              { main: 0x7ed6b7, trim: 0xe2faef, band: 0x43a884 }, // มิ้นต์
              { main: 0xc3a8ee, trim: 0xf2ebff, band: 0x8b69cc }, // ลาเวนเดอร์
              { main: 0xf7c598, trim: 0xfff1e2, band: 0xe08d4f }, // พีชครีม
              { main: 0xfae08a, trim: 0xfff9de, band: 0xd9a834 }, // เหลืองเนย
            ];
            const bagSheenMat = mat(0xffffff, { transparent: true, opacity: 0.2, roughness: 0.2 });
            for (let i = 0; i < 3; i++) {
              const p = quiltPal[(i + b78Seed) % quiltPal.length];
              const qx = -0.6 + i * 0.6;
              const qz = 0.05;
              // ตัวผ้านวมพับหนานุ่มทรงอวบ + ขอบโค้งพองด้านบน-ล่าง-ข้าง
              box(g, 0.5, 0.36, 0.3, p.main, qx, y + 0.21, qz);
              const topPuff = cyl(g, 0.145, 0.5, p.main, qx, y + 0.38, qz);
              topPuff.rotation.z = Math.PI / 2;
              topPuff.scale.set(0.55, 1, 1);
              // ลายเย็บผ้านวม & แถบขอบสีหวานด้านหน้า
              box(g, 0.51, 0.07, 0.31, p.trim, qx, y + 0.21, qz);
              box(g, 0.24, 0.12, 0.02, 0xffffff, qx, y + 0.22, qz + 0.155);
              box(g, 0.2, 0.035, 0.022, p.band, qx, y + 0.25, qz + 0.158);
              // ตะเข็บลายตารางผ้านวมด้านหน้า
              for (const sx of [-0.15, 0.15]) {
                box(g, 0.012, 0.32, 0.012, p.trim, qx + sx, y + 0.21, qz + 0.15);
              }
              // ถุงพลาสติกซิปใสหุ้มผ้านวม + ขอบซิป + หูหิ้วด้านบน
              box(g, 0.52, 0.39, 0.32, bagSheenMat, qx, y + 0.225, qz);
              box(g, 0.525, 0.018, 0.325, p.band, qx, y + 0.415, qz);
              mesh(g, new T.TorusGeometry(0.085, 0.011, 6, 16, Math.PI), p.band, qx, y + 0.42, qz);
            }
          } else if (l === 2) {
            // ชั้น 2 (ชั้นกลางบน): ผ้าเช็ดตัวผืนใหญ่พับซ้อนหนานุ่ม (4 กอง กองละ 3 ผืน)
            const towelPal = [
              { main: 0xfffaf2, stripe: 0xd8b899 }, // ขาวครีม
              { main: 0x7bc2e8, stripe: 0x3b8bc2 }, // ฟ้าอ่อน
              { main: 0xf49eb8, stripe: 0xd96289 }, // ชมพู
              { main: 0x75cfa8, stripe: 0x3f9c76 }, // เขียวมิ้นต์
              { main: 0xf5cd6b, stripe: 0xd1982e }, // เหลืองมัสตาร์ด
              { main: 0xbfa3e8, stripe: 0x8663c2 }, // ม่วงอ่อน
              { main: 0xc89d7c, stripe: 0x8c6244 }, // โกโก้
              { main: 0xf7a97c, stripe: 0xd67440 }, // ส้มพีช
            ];
            for (let i = 0; i < 4; i++) {
              const tx = -0.69 + i * 0.46;
              for (let stack = 0; stack < 3; stack++) {
                const p = towelPal[(i * 2 + stack + b78Seed) % towelPal.length];
                const ty = y + 0.072 + stack * 0.094;
                // ตัวผ้าพับ + สันพับโค้งมนด้านหน้า + แถบทอขอบผ้าเช็ดตัว
                box(g, 0.37, 0.082, 0.34, p.main, tx, ty, 0.02);
                const foldEdge = cyl(g, 0.041, 0.37, p.main, tx, ty, 0.19);
                foldEdge.rotation.z = Math.PI / 2;
                box(g, 0.372, 0.016, 0.02, p.stripe, tx, ty, 0.225);
              }
            }
          } else if (l === 1) {
            // ชั้น 3 (ชั้นกลางล่าง): ผ้าเช็ดตัวแบบม้วนเรียงเป็นพีระมิด 3 ม้วนต่อกอง (4 กอง)
            const rollPal = [
              { main: 0xf49eb8, core: 0xd96a8c, ribbon: 0xfff5f8 },
              { main: 0x7bc2e8, core: 0x458fc4, ribbon: 0xeef8ff },
              { main: 0x75cfa8, core: 0x3e9b74, ribbon: 0xf0fff7 },
              { main: 0xfff8eb, core: 0xd8c3a5, ribbon: 0xd96b43 },
              { main: 0xbfa3e8, core: 0x8767bf, ribbon: 0xf7f2ff },
              { main: 0xf5cd6b, core: 0xc99632, ribbon: 0xfffbe6 },
            ];
            const rollOffsets: Array<[number, number]> = [
              [-0.085, 0.095],
              [0.085, 0.095],
              [0, 0.235],
            ];
            for (let i = 0; i < 4; i++) {
              const rx = -0.69 + i * 0.46;
              rollOffsets.forEach(([ox, oy], idx) => {
                const p = rollPal[(i + idx + b78Seed) % rollPal.length];
                const roll = cyl(g, 0.076, 0.38, p.main, rx + ox, y + oy, 0.04);
                roll.rotation.x = Math.PI / 2;
                const core = cyl(g, 0.036, 0.386, p.core, rx + ox, y + oy, 0.04);
                core.rotation.x = Math.PI / 2;
                const ribbon = cyl(g, 0.079, 0.04, p.ribbon, rx + ox, y + oy, 0.06);
                ribbon.rotation.x = Math.PI / 2;
              });
            }
          } else {
            // ชั้น 4 ล่างสุด (l === 0): ผ้าต่างๆ (ผ้าขาวม้า ผ้าถุง ผ้าผืน ผ้าปู พับเป็นพับพร้อมสายคาด)
            const clothPal = [
              { main: 0xd94848, stripe: 0xfff3d1, band: 0xfaf6f0 }, // ผ้าขาวม้าแดง
              { main: 0x2e6cb8, stripe: 0x8fd6ff, band: 0xfff5d6 }, // ผ้าขาวม้าน้ำเงิน
              { main: 0x2f9e66, stripe: 0xffe066, band: 0xfaf6f0 }, // ผ้าขาวม้าเขียว
              { main: 0x914bb8, stripe: 0xf7b2d9, band: 0xfff2cc }, // ผ้าถุงม่วงลายดอก
              { main: 0xe6843d, stripe: 0xffe4b5, band: 0xfaf6f0 }, // ผ้าถุงส้มทอง
              { main: 0xc95a84, stripe: 0xffd6e6, band: 0xfff5d6 }, // ผ้าถุงชมพูบานเย็น
              { main: 0x5c7c99, stripe: 0xdce8f2, band: 0xfaf6f0 }, // ผ้าผืนฟ้าเทา
            ];
            for (let i = 0; i < 5; i++) {
              const cx = -0.74 + i * 0.37;
              const p = clothPal[(i + b78Seed) % clothPal.length];
              // กองผ้าพับ 4 ชั้น + ลายตาราง/แถบสี + สายกระดาษคาดกลางพับ
              for (let fl = 0; fl < 4; fl++) {
                const fy = y + 0.06 + fl * 0.068;
                const layerCol = fl % 2 === 0 ? p.main : p.stripe;
                box(g, 0.31, 0.056, 0.36, layerCol, cx, fy, 0.04);
                box(g, 0.312, 0.014, 0.02, fl % 2 === 0 ? p.stripe : p.main, cx, fy, 0.222);
              }
              // สายกระดาษคาดรัดกองผ้าตรงกลาง
              box(g, 0.085, 0.278, 0.375, p.band, cx, y + 0.165, 0.04);
              box(g, 0.065, 0.055, 0.015, p.main, cx, y + 0.17, 0.23);
            }
          }
          continue;
        }
        if (it.code === 'G1') {
          // ครีมย้อมผม (กล่องทรงสูง 7 กล่องต่อชั้น พร้อมรูปเฉดสีผมหน้ากล่อง)
          const dyePal = [
            { boxNum: 0x3b2f35, boxHex: '#3b2f35', hairHex: '#1f1a1c', code: '01' },
            { boxNum: 0x7c4a36, boxHex: '#7c4a36', hairHex: '#4b2a1c', code: '02' },
            { boxNum: 0xc87d4b, boxHex: '#c87d4b', hairHex: '#9c5a2b', code: '03' },
            { boxNum: 0xd9a441, boxHex: '#d9a441', hairHex: '#c78c28', code: '04' },
            { boxNum: 0xa63a50, boxHex: '#a63a50', hairHex: '#7d1e32', code: '05' },
            { boxNum: 0x7a5195, boxHex: '#7a5195', hairHex: '#593375', code: '06' },
            { boxNum: 0xe3849c, boxHex: '#e3849c', hairHex: '#cf5f7d', code: '07' },
          ];
          for (let i = 0; i < 7; i++) {
            const p = dyePal[(i + l * 2) % dyePal.length];
            const bx = -0.78 + i * 0.26;
            box(g, 0.21, 0.3, 0.13, p.boxNum, bx, y + 0.18, 0.1);
            mesh(
              g,
              new T.PlaneGeometry(0.185, 0.275),
              getHairDyeFrontMat(p.boxHex, p.hairHex, p.code),
              bx,
              y + 0.18,
              0.168
            );
          }
          continue;
        }
        if (it.code === 'G2') {
          // แชมพู & ครีมนวดผม (จัดเป็นคู่ แชมพู + ครีมนวด: ชั้นล่าง 2 ชั้นเป็นขวดปั๊มใหญ่, ชั้นบน 2 ชั้นเป็นขวดฝาเปิดคู่หลอดบีบครีมนวด)
          const hairCarePal = [
            { mainNum: 0xf06292, mainHex: '#f06292', condNum: 0xfce4ec },
            { mainNum: 0x4db6ac, mainHex: '#4db6ac', condNum: 0xe0f2f1 },
            { mainNum: 0x42a5f5, mainHex: '#42a5f5', condNum: 0xe3f2fd },
            { mainNum: 0xffa726, mainHex: '#ffa726', condNum: 0xfff3e0 },
            { mainNum: 0xab47bc, mainHex: '#ab47bc', condNum: 0xf3e5f5 },
          ];
          for (let i = 0; i < 8; i++) {
            const pairIdx = Math.floor(i / 2);
            const isCond = i % 2 === 1;
            const p = hairCarePal[(pairIdx + l) % hairCarePal.length];
            const x = -0.84 + i * 0.24;
            if (l < 2) {
              // ขวดปั๊มแชมพู & ครีมนวดขนาดใหญ่
              const bodyColor = isCond ? p.condNum : p.mainNum;
              const pumpColor = isCond ? p.mainNum : 0xffffff;
              box(g, 0.16, 0.23, 0.11, bodyColor, x, y + 0.145, 0.1);
              cyl(g, 0.028, 0.03, pumpColor, x, y + 0.275, 0.1);
              cyl(g, 0.011, 0.03, 0xffffff, x, y + 0.305, 0.1);
              cyl(g, 0.022, 0.024, pumpColor, x, y + 0.33, 0.1);
              box(g, 0.06, 0.016, 0.016, pumpColor, x + 0.03, y + 0.334, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.128, 0.19),
                getShampooLabelMat(p.mainHex, isCond),
                x,
                y + 0.145,
                0.158
              );
            } else if (!isCond) {
              // ขวดแชมพูฝาเปิดด้านบน
              box(g, 0.15, 0.24, 0.095, p.mainNum, x, y + 0.15, 0.1);
              box(g, 0.085, 0.055, 0.065, 0xffffff, x, y + 0.298, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.12, 0.195),
                getShampooLabelMat(p.mainHex, false),
                x,
                y + 0.15,
                0.151
              );
            } else {
              // หลอดครีมนวดผมหัวคว่ำ (ฝาเปิดด้านล่าง + หลอดเรียว + ซีลปลายหลอดด้านบน)
              cyl(g, 0.044, 0.045, p.mainNum, x, y + 0.053, 0.1);
              cyl(g, 0.068, 0.215, p.condNum, x, y + 0.183, 0.1, 0.042);
              cyl(g, 0.062, 0.072, p.mainNum, x, y + 0.19, 0.1, 0.053);
              box(g, 0.138, 0.024, 0.024, p.condNum, x, y + 0.3, 0.1);
            }
          }
          continue;
        }
        if (it.code === 'F3') {
          // แพมเพิสเด็ก (2 ชั้นบน) และแพมเพิสผู้ใหญ่ห่อใหญ่ (2 ชั้นล่าง) พร้อมหูหิ้วด้านบน
          if (l < 2) {
            const adultPal = [
              { num: 0x3b78b8, hex: '#3b78b8', size: 'M' },
              { num: 0x3b9d8f, hex: '#3b9d8f', size: 'L' },
              { num: 0x7e68b8, hex: '#7e68b8', size: 'XL' },
            ];
            for (let i = 0; i < 3; i++) {
              const p = adultPal[(i + l) % adultPal.length];
              const bx = -0.6 + i * 0.6;
              box(g, 0.54, 0.3, 0.25, p.num, bx, y + 0.18, 0.09);
              // หูหิ้วแพ็คใหญ่ด้านบน
              box(g, 0.2, 0.032, 0.04, 0xffffff, bx, y + 0.345, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.49, 0.265),
                getDiaperFrontMat(p.hex, 'adult', p.size),
                bx,
                y + 0.18,
                0.218
              );
            }
          } else {
            const babyPal = [
              { num: 0x7ec8f8, hex: '#7ec8f8', size: 'S' },
              { num: 0xf7a6c2, hex: '#f7a6c2', size: 'M' },
              { num: 0x7dd6b8, hex: '#7dd6b8', size: 'L' },
              { num: 0xffd266, hex: '#ffd266', size: 'XL' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = babyPal[(i + l) % babyPal.length];
              const bx = -0.69 + i * 0.46;
              box(g, 0.41, 0.29, 0.23, p.num, bx, y + 0.175, 0.09);
              box(g, 0.16, 0.03, 0.035, 0xffffff, bx, y + 0.335, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.37, 0.255),
                getDiaperFrontMat(p.hex, 'baby', p.size),
                bx,
                y + 0.175,
                0.208
              );
            }
          }
          continue;
        }
        if (it.code === 'F4') {
          // แป้งเย็น (ชั้น 1-2 กระป๋องทรงกระบอกลายเกล็ดหิมะ), แป้งเด็ก (ชั้น 3 ขวดทรงมน), แป้งฝุ่น (ชั้น 4 ขวดสลิม + ตลับ/กระปุกแป้งฝุ่น)
          if (l < 2) {
            const coolPal = [
              { num: 0xd9383a, hex: '#d9383a' },
              { num: 0x2f8de0, hex: '#2f8de0' },
              { num: 0x2ea885, hex: '#2ea885' },
              { num: 0xec6f9e, hex: '#ec6f9e' },
              { num: 0x8b67d6, hex: '#8b67d6' },
            ];
            const rad = l === 0 ? 0.08 : 0.072;
            const h = l === 0 ? 0.25 : 0.22;
            for (let i = 0; i < 8; i++) {
              const p = coolPal[(i + l * 2) % coolPal.length];
              const x = -0.84 + i * 0.24;
              const cy = y + 0.03 + h / 2;
              cyl(g, rad, h, p.num, x, cy, 0.1);
              // ขอบโลหะด้านบน + ฝาหมุนโรยแป้ง
              cyl(g, rad + 0.003, 0.016, 0xd8e0e6, x, y + 0.03 + h + 0.006, 0.1);
              cyl(g, rad * 0.66, 0.032, 0xffffff, x, y + 0.03 + h + 0.028, 0.1);
              // ฉลากโค้งหุ้มด้านหน้ากระป๋องลายเกล็ดหิมะ
              mesh(
                g,
                new T.CylinderGeometry(
                  rad + 0.003,
                  rad + 0.003,
                  h * 0.82,
                  14,
                  1,
                  true,
                  -Math.PI * 0.44,
                  Math.PI * 0.88
                ),
                getPowderFrontMat(p.hex, 'cool'),
                x,
                cy,
                0.1
              );
            }
          } else if (l === 2) {
            // แป้งเด็กขวดทรงมนสีพาสเทลพร้อมฝาหมุน
            const babyPowPal = [
              { num: 0xf7a8c4, hex: '#f7a8c4' },
              { num: 0x8ecdf7, hex: '#8ecdf7' },
              { num: 0x89d6b5, hex: '#89d6b5' },
              { num: 0xc5a8f0, hex: '#c5a8f0' },
            ];
            for (let i = 0; i < 8; i++) {
              const p = babyPowPal[i % babyPowPal.length];
              const x = -0.84 + i * 0.24;
              box(g, 0.155, 0.24, 0.095, 0xffffff, x, y + 0.15, 0.1);
              cyl(g, 0.038, 0.044, p.num, x, y + 0.292, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.128, 0.2),
                getPowderFrontMat(p.hex, 'baby'),
                x,
                y + 0.15,
                0.151
              );
            }
          } else {
            // แป้งฝุ่นทาหน้า (สลับขวดแป้งฝุ่นทรงสลิม กับกระปุกแป้งฝุ่นทรงกลมวางซ้อน 2 ชั้น)
            const loosePal = [
              { num: 0xf4a6b8, hex: '#f4a6b8', lid: 0xe6b86a },
              { num: 0xf6c5a3, hex: '#f6c5a3', lid: 0xffffff },
              { num: 0xd4b5f5, hex: '#d4b5f5', lid: 0xe6b86a },
              { num: 0xa7d8f0, hex: '#a7d8f0', lid: 0xffffff },
            ];
            for (let i = 0; i < 8; i++) {
              const p = loosePal[i % loosePal.length];
              const x = -0.84 + i * 0.24;
              if (i % 2 === 0) {
                box(g, 0.125, 0.22, 0.085, p.num, x, y + 0.14, 0.1);
                cyl(g, 0.032, 0.04, p.lid, x, y + 0.27, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.102, 0.18),
                  getPowderFrontMat(p.hex, 'loose'),
                  x,
                  y + 0.14,
                  0.146
                );
              } else {
                // กระปุกแป้งฝุ่นทรงกลม 2 กระปุกซ้อนกัน
                for (let s = 0; s < 2; s++) {
                  const jy = y + 0.08 + s * 0.125;
                  cyl(g, 0.082, 0.095, 0xfff8f2, x, jy, 0.1);
                  cyl(g, 0.085, 0.03, p.num, x, jy + 0.06, 0.1);
                  cyl(g, 0.038, 0.012, p.lid, x, jy + 0.078, 0.1);
                }
              }
            }
          }
          continue;
        }
        if (it.code === 'F1') {
          // F1: ชั้น 1 (บนสุด l=3) แปรงสีฟัน, ชั้น 2 (l=2) ยาสีฟัน, ชั้น 3 (l=1) สบู่ล้างหน้า, ชั้น 4 (ล่างสุด l=0) ผ้าอนามัย
          if (l === 3) {
            // ชั้น 1: แปรงสีฟันแบบแผงแพ็คตั้งเรียง 8 แพ็ค (เห็นด้ามจับและหัวขนแปรง 3D ชัดๆ)
            const brushPal = [
              { handle: 0x38b6ff, card: 0xe3f5ff },
              { handle: 0xf472b6, card: 0xfce7f3 },
              { handle: 0x5fb894, card: 0xe4f7ef },
              { handle: 0xf59e0b, card: 0xfef3c7 },
              { handle: 0xa78bfa, card: 0xede9fe },
              { handle: 0xef4444, card: 0xfee2e2 },
            ];
            for (let i = 0; i < 8; i++) {
              const p = brushPal[i % brushPal.length];
              const x = -0.84 + i * 0.24;
              // แผ่นการ์ดรองหลังแพ็คแปรงสีฟัน
              box(g, 0.145, 0.295, 0.022, p.card, x, y + 0.18, 0.07);
              box(g, 0.145, 0.055, 0.024, p.handle, x, y + 0.3, 0.07);
              // ตัวแปรงสีฟัน 3D ด้านหน้าการ์ด: ด้ามจับ + ยางกันลื่น + คอแปรง + หัวขนแปรง
              box(g, 0.028, 0.155, 0.018, p.handle, x, y + 0.125, 0.1);
              box(g, 0.032, 0.055, 0.021, 0xffffff, x, y + 0.115, 0.102);
              box(g, 0.016, 0.06, 0.014, p.handle, x, y + 0.225, 0.1);
              box(g, 0.032, 0.052, 0.026, 0xffffff, x, y + 0.272, 0.106);
              box(g, 0.033, 0.016, 0.027, p.handle, x, y + 0.285, 0.108);
            }
          } else if (l === 2) {
            // ชั้น 2: ยาสีฟัน (กล่องแนวนอนซ้อน 2 ชั้น เรียง 5 แถว พร้อมลายฟันขาววิ้ง)
            const pastePal = [
              { num: 0xd9383a, hex: '#d9383a', stripe: '#38bdf8' },
              { num: 0x2ea87e, hex: '#2ea87e', stripe: '#a7f3d0' },
              { num: 0x2563eb, hex: '#2563eb', stripe: '#7dd3fc' },
              { num: 0x3b8a57, hex: '#3b8a57', stripe: '#fde047' },
              { num: 0xe66494, hex: '#e66494', stripe: '#fbcfe8' },
            ];
            for (let i = 0; i < 5; i++) {
              const p = pastePal[i % pastePal.length];
              const bx = -0.74 + i * 0.37;
              for (let s = 0; s < 2; s++) {
                const by = y + 0.09 + s * 0.125;
                box(g, 0.33, 0.11, 0.12, p.num, bx, by, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.305, 0.094),
                  getToothpasteFrontMat(p.hex, p.stripe),
                  bx,
                  by,
                  0.163
                );
              }
            }
          } else if (l === 1) {
            // ชั้น 3: สบู่ล้างหน้า (หลอดโฟมล้างหน้าหัวคว่ำ 5 หลอด + กล่องสบู่ล้างหน้าวางซ้อน 3 แถว)
            const washPal = [
              { num: 0x4db6ac, hex: '#4db6ac' },
              { num: 0xf48fb1, hex: '#f48fb1' },
              { num: 0x64b5f6, hex: '#64b5f6' },
              { num: 0x81c784, hex: '#81c784' },
              { num: 0x546e7a, hex: '#546e7a' },
            ];
            for (let i = 0; i < 5; i++) {
              const p = washPal[i % washPal.length];
              const x = -0.84 + i * 0.24;
              // หลอดโฟมล้างหน้าหัวคว่ำ
              cyl(g, 0.04, 0.042, p.num, x, y + 0.052, 0.1);
              cyl(g, 0.064, 0.205, 0xffffff, x, y + 0.178, 0.1, 0.038);
              box(g, 0.13, 0.022, 0.022, p.num, x, y + 0.29, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.066,
                  0.044,
                  0.165,
                  14,
                  1,
                  true,
                  -Math.PI * 0.42,
                  Math.PI * 0.84
                ),
                getFaceWashFrontMat(p.hex, false),
                x,
                y + 0.18,
                0.1
              );
            }
            const soapPal = [
              { num: 0xf6a5b8, hex: '#f6a5b8' },
              { num: 0x5fb894, hex: '#5fb894' },
              { num: 0xf4a261, hex: '#f4a261' },
            ];
            for (let i = 0; i < 3; i++) {
              const p = soapPal[i % soapPal.length];
              const bx = 0.36 + i * 0.24;
              for (let s = 0; s < 2; s++) {
                const by = y + 0.095 + s * 0.13;
                box(g, 0.195, 0.115, 0.11, p.num, bx, by, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.175, 0.098),
                  getFaceWashFrontMat(p.hex, true),
                  bx,
                  by,
                  0.158
                );
              }
            }
          } else {
            // ชั้น 4 (ล่างสุด): ผ้าอนามัย (ห่อพาสเทลนุ่มๆ 6 ห่อ มีทั้งสูตรกลางวันดอกไม้และสูตรกลางคืนสีม่วงเข้ม)
            const padPal = [
              { num: 0xf69ab8, hex: '#f69ab8', night: false, len: '23cm' },
              { num: 0x7ec8f2, hex: '#7ec8f2', night: false, len: '25cm' },
              { num: 0x7dd4b4, hex: '#7dd4b4', night: false, len: '25cm' },
              { num: 0xf8b4c8, hex: '#f8b4c8', night: false, len: '23cm' },
              { num: 0x6b5bb8, hex: '#6b5bb8', night: true, len: '29cm' },
              { num: 0x4b4294, hex: '#4b4294', night: true, len: '35cm' },
            ];
            for (let i = 0; i < 6; i++) {
              const p = padPal[i % padPal.length];
              const bx = -0.77 + i * 0.308;
              box(g, 0.265, 0.275, 0.2, p.num, bx, y + 0.17, 0.09);
              box(g, 0.265, 0.028, 0.05, p.num, bx, y + 0.32, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.238, 0.242),
                getSanitaryPadFrontMat(p.hex, p.night, p.len),
                bx,
                y + 0.17,
                0.193
              );
            }
          }
          continue;
        }
        if (it.code === 'F2') {
          // F2: แถว 1 (บนสุด l=3) โรลออนและครีมทาผิว, แถว 2 (l=2) ครีมอาบน้ำ, แถว 3 (l=1) สบู่ถูตัว, แถว 4 (ล่างสุด l=0) ผ้าอนามัย
          if (l === 3) {
            // แถว 1 ครึ่งซ้าย: ขวดโรลออนทรงเว้าพร้อมฝาโค้งมน (4 ขวด)
            const rollPal = [
              { body: 0x2563eb, cap: 0xffffff },
              { body: 0xf472b6, cap: 0xfce7f3 },
              { body: 0x4db6ac, cap: 0xffffff },
              { body: 0x334155, cap: 0x64748b },
            ];
            for (let i = 0; i < 4; i++) {
              const p = rollPal[i % rollPal.length];
              const x = -0.84 + i * 0.24;
              // ฐานขวดแก้ว/พลาสติกโรลออน + ช่วงเอวคอด + ฝาหมุนทรงโดม
              cyl(g, 0.044, 0.115, 0xf8fafc, x, y + 0.09, 0.1, 0.056);
              cyl(g, 0.048, 0.055, p.body, x, y + 0.11, 0.1, 0.052);
              cyl(g, 0.044, 0.06, p.cap, x, y + 0.175, 0.1, 0.044);
              ball(g, 0.044, p.cap, x, y + 0.205, 0.1);
            }
            // แถว 1 ครึ่งขวา: ขวดครีมทาผิว/โลชั่นหัวปั๊ม (4 ขวด)
            const lotionPal = [
              { num: 0xf6a5b8, hex: '#f6a5b8' },
              { num: 0xf6c453, hex: '#f6c453' },
              { num: 0x6bc9a2, hex: '#6bc9a2' },
              { num: 0x89c4f4, hex: '#89c4f4' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = lotionPal[i % lotionPal.length];
              const x = 0.12 + i * 0.24;
              box(g, 0.15, 0.215, 0.09, p.num, x, y + 0.138, 0.1);
              cyl(g, 0.024, 0.028, 0xffffff, x, y + 0.258, 0.1);
              cyl(g, 0.01, 0.026, 0xffffff, x, y + 0.285, 0.1);
              cyl(g, 0.02, 0.022, p.num, x, y + 0.308, 0.1);
              box(g, 0.055, 0.015, 0.015, p.num, x + 0.028, y + 0.312, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.122, 0.175),
                getBodyCareFrontMat(p.hex, 'lotion'),
                x,
                y + 0.138,
                0.148
              );
            }
          } else if (l === 2) {
            // แถว 2: ครีมอาบน้ำขวดปั๊มใหญ่ทรงอวบ 8 ขวด
            const bwPal = [
              { num: 0xf06292, hex: '#f06292' },
              { num: 0x4db6ac, hex: '#4db6ac' },
              { num: 0x42a5f5, hex: '#42a5f5' },
              { num: 0xffb74d, hex: '#ffb74d' },
              { num: 0x9575cd, hex: '#9575cd' },
              { num: 0x81c784, hex: '#81c784' },
            ];
            for (let i = 0; i < 8; i++) {
              const p = bwPal[i % bwPal.length];
              const x = -0.84 + i * 0.24;
              box(g, 0.17, 0.225, 0.12, p.num, x, y + 0.143, 0.1);
              cyl(g, 0.028, 0.03, 0xffffff, x, y + 0.27, 0.1);
              cyl(g, 0.012, 0.028, 0xffffff, x, y + 0.298, 0.1);
              cyl(g, 0.022, 0.024, 0xffffff, x, y + 0.322, 0.1);
              box(g, 0.062, 0.016, 0.016, 0xffffff, x + 0.03, y + 0.326, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.138, 0.188),
                getBodyCareFrontMat(p.hex, 'bodywash'),
                x,
                y + 0.143,
                0.163
              );
            }
          } else if (l === 1) {
            // แถว 3: สบู่ถูตัวแบบกล่องวางซ้อน 2 ชั้น เรียง 6 แถว (สีพฤกษา/พิงค์/ส้ม/ฟ้า/เหลือง/ม่วง)
            const bodySoapPal = [
              { num: 0x3ba87a, hex: '#3ba87a' },
              { num: 0xf47ca6, hex: '#f47ca6' },
              { num: 0xf28b3c, hex: '#f28b3c' },
              { num: 0x4ca3e0, hex: '#4ca3e0' },
              { num: 0xf2c249, hex: '#f2c249' },
              { num: 0xa179d9, hex: '#a179d9' },
            ];
            for (let i = 0; i < 6; i++) {
              const p = bodySoapPal[i % bodySoapPal.length];
              const bx = -0.77 + i * 0.308;
              for (let s = 0; s < 2; s++) {
                const by = y + 0.095 + s * 0.132;
                box(g, 0.255, 0.118, 0.13, p.num, bx, by, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.23, 0.102),
                  getBodyCareFrontMat(p.hex, 'soap'),
                  bx,
                  by,
                  0.168
                );
              }
            }
          } else {
            // แถว 4 (ล่างสุด): ผ้าอนามัยต่อเนื่องจาก F1 (สูตรกลางวัน + กลางคืนยาวพิเศษ)
            const padPal2 = [
              { num: 0x7ec8f2, hex: '#7ec8f2', night: false, len: '25cm' },
              { num: 0xf69ab8, hex: '#f69ab8', night: false, len: '23cm' },
              { num: 0x7dd4b4, hex: '#7dd4b4', night: false, len: '25cm' },
              { num: 0x6b5bb8, hex: '#6b5bb8', night: true, len: '29cm' },
              { num: 0x4b4294, hex: '#4b4294', night: true, len: '35cm' },
              { num: 0x312e81, hex: '#312e81', night: true, len: '42cm' },
            ];
            for (let i = 0; i < 6; i++) {
              const p = padPal2[i % padPal2.length];
              const bx = -0.77 + i * 0.308;
              box(g, 0.265, 0.275, 0.2, p.num, bx, y + 0.17, 0.09);
              box(g, 0.265, 0.028, 0.05, p.num, bx, y + 0.32, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.238, 0.242),
                getSanitaryPadFrontMat(p.hex, p.night, p.len),
                bx,
                y + 0.17,
                0.193
              );
            }
          }
          continue;
        }
        if (it.code === 'E6') {
          // E6: แถว 1 (บนสุด l=3) มาม่าคัพ & โจ๊กคัพ, แถว 2-3 (l=2,1) มาม่าซอง, แถว 4 (ล่างสุด l=0) กระดาษเช็ดชู่
          if (l === 3) {
            // แถว 1 ครึ่งซ้าย: มาม่าคัพ 4 ถ้วย
            const cupPal = [
              { num: 0xe85d26, hex: '#e85d26', acc: '#ffd166' },
              { num: 0xc92a2a, hex: '#c92a2a', acc: '#ffedd5' },
              { num: 0xf2b929, hex: '#f2b929', acc: '#b91c1c' },
              { num: 0x38a169, hex: '#38a169', acc: '#fef08a' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = cupPal[i % cupPal.length];
              const x = -0.84 + i * 0.24;
              cyl(g, 0.088, 0.21, p.num, x, y + 0.135, 0.1, 0.06);
              cyl(g, 0.092, 0.016, 0xfaf6f0, x, y + 0.246, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.086,
                  0.066,
                  0.165,
                  14,
                  1,
                  true,
                  -Math.PI * 0.45,
                  Math.PI * 0.9
                ),
                getNoodleFrontMat(p.hex, p.acc, 'cup'),
                x,
                y + 0.135,
                0.1
              );
            }
            // แถว 1 ครึ่งขวา: โจ๊กคัพ 4 ถ้วย (ถ้วยกว้างทรงชาม + ฝาปิด)
            const jokPal = [
              { num: 0xf6c453, hex: '#f6c453', acc: '#d96b43' },
              { num: 0xf4845f, hex: '#f4845f', acc: '#fff3b0' },
              { num: 0x5fb894, hex: '#5fb894', acc: '#fff3b0' },
              { num: 0xf6a5b8, hex: '#f6a5b8', acc: '#d96b43' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = jokPal[i % jokPal.length];
              const x = 0.12 + i * 0.24;
              cyl(g, 0.096, 0.16, p.num, x, y + 0.11, 0.1, 0.068);
              cyl(g, 0.102, 0.022, 0xffffff, x, y + 0.198, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.094,
                  0.074,
                  0.13,
                  14,
                  1,
                  true,
                  -Math.PI * 0.45,
                  Math.PI * 0.9
                ),
                getNoodleFrontMat(p.hex, p.acc, 'jok'),
                x,
                y + 0.11,
                0.1
              );
            }
          } else if (l === 2 || l === 1) {
            // แถว 2 และ แถว 3: มาม่าซอง (7 ซองต่อชั้น ลายชามบะหมี่และตะเกียบ)
            const noodlePal = [
              { num: 0xe85d26, hex: '#e85d26', acc: '#ffd166' },
              { num: 0xf2b929, hex: '#f2b929', acc: '#c92a2a' },
              { num: 0xc92a2a, hex: '#c92a2a', acc: '#fde047' },
              { num: 0xe65c8a, hex: '#e65c8a', acc: '#fce7f3' },
              { num: 0x38a169, hex: '#38a169', acc: '#fef08a' },
              { num: 0x9c5a2b, hex: '#9c5a2b', acc: '#fde68a' },
            ];
            for (let i = 0; i < 7; i++) {
              const p = noodlePal[(i + l * 2) % noodlePal.length];
              const bx = -0.78 + i * 0.26;
              box(g, 0.225, 0.255, 0.11, p.num, bx, y + 0.165, 0.1);
              box(g, 0.225, 0.025, 0.03, p.num, bx, y + 0.305, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.205, 0.228),
                getNoodleFrontMat(p.hex, p.acc, 'pack'),
                bx,
                y + 0.165,
                0.158
              );
            }
          } else {
            // แถว 4 (ล่างสุด): กระดาษเช็ดชู่ (แพ็คม้วนใหญ่ 3 แพ็คด้านซ้าย + กล่อง/ห่อทิชชู่วางซ้อน 3 แถวด้านขวา)
            const rollWrap = [0xf6a5b8, 0x8fd6c0, 0x8ecdf7];
            for (let i = 0; i < 3; i++) {
              const bx = -0.74 + i * 0.34;
              // แพ็คทิชชู่ม้วน (ม้วนกระดาษสีขาว 2x2 มองเห็นชัด + แถบห่อพาสเทล)
              for (let r = 0; r < 2; r++) {
                for (let c2 = 0; c2 < 2; c2++) {
                  const rx = bx + (c2 === 0 ? -0.072 : 0.072);
                  const ry = y + 0.095 + r * 0.135;
                  cyl(g, 0.066, 0.125, 0xffffff, rx, ry, 0.09);
                  cyl(g, 0.02, 0.128, 0xd8c8b8, rx, ry, 0.09);
                }
              }
              box(g, 0.295, 0.085, 0.175, rollWrap[i], bx, y + 0.16, 0.09);
            }
            const boxTissuePal = [0xf7a8c4, 0x7dd6b8, 0xffd266];
            for (let i = 0; i < 3; i++) {
              const bx = 0.28 + i * 0.31;
              for (let s = 0; s < 2; s++) {
                const by = y + 0.088 + s * 0.125;
                box(g, 0.27, 0.11, 0.18, boxTissuePal[(i + s) % 3], bx, by, 0.09);
                box(g, 0.16, 0.015, 0.04, 0xffffff, bx, by + 0.06, 0.09);
                if (s === 1) {
                  // แผ่นทิชชู่สีขาวโผล่ขึ้นมาจากช่องดึงด้านบน
                  box(g, 0.12, 0.065, 0.018, 0xffffff, bx, by + 0.09, 0.09).rotation.z = 0.18;
                }
              }
            }
          }
          continue;
        }
        if (it.code === 'E5') {
          // E5: แถว 1 (บนสุด l=3) นมผง, แถว 2 (l=2) ซีรีแล็ค, แถว 3 (l=1) กาแฟซองเล็ก, แถว 4 (ล่างสุด l=0) ซันไลต์ซองและขวด
          if (l === 3) {
            // แถว 1: นมผง (กระป๋องนมผง 4 กระป๋อง + กล่องนมผง 2 กล่องใหญ่)
            const milkPal = [
              { num: 0x3b82f6, hex: '#3b82f6', lid: 0xfacc15 },
              { num: 0xf59e0b, hex: '#f59e0b', lid: 0x1d4ed8 },
              { num: 0xec6f9e, hex: '#ec6f9e', lid: 0xffffff },
              { num: 0x38a169, hex: '#38a169', lid: 0xfde047 },
            ];
            for (let i = 0; i < 4; i++) {
              const p = milkPal[i % milkPal.length];
              const x = -0.78 + i * 0.31;
              cyl(g, 0.105, 0.245, p.num, x, y + 0.153, 0.09);
              cyl(g, 0.11, 0.032, p.lid, x, y + 0.29, 0.09);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.108,
                  0.108,
                  0.21,
                  16,
                  1,
                  true,
                  -Math.PI * 0.45,
                  Math.PI * 0.9
                ),
                getBabyFoodFrontMat(p.hex, 'milk'),
                x,
                y + 0.153,
                0.09
              );
            }
            for (let i = 0; i < 2; i++) {
              const p = milkPal[i];
              const bx = 0.48 + i * 0.34;
              box(g, 0.27, 0.285, 0.15, p.num, bx, y + 0.175, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.24, 0.255),
                getBabyFoodFrontMat(p.hex, 'milk'),
                bx,
                y + 0.175,
                0.168
              );
            }
          } else if (l === 2) {
            // แถว 2: ซีรีแล็ค (กระป๋องและกล่องซีรีแล็คสีเหลืองทอง-น้ำเงิน เรียง 7 ชิ้น)
            for (let i = 0; i < 7; i++) {
              const x = -0.78 + i * 0.26;
              if (i < 4) {
                cyl(g, 0.092, 0.23, 0xf7cf46, x, y + 0.145, 0.1);
                cyl(g, 0.096, 0.03, 0x1d4ed8, x, y + 0.275, 0.1);
                mesh(
                  g,
                  new T.CylinderGeometry(
                    0.095,
                    0.095,
                    0.195,
                    14,
                    1,
                    true,
                    -Math.PI * 0.45,
                    Math.PI * 0.9
                  ),
                  getBabyFoodFrontMat('#f7cf46', 'cerelac'),
                  x,
                  y + 0.145,
                  0.1
                );
              } else {
                box(g, 0.21, 0.26, 0.12, 0xf7cf46, x, y + 0.16, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.188, 0.235),
                  getBabyFoodFrontMat('#f7cf46', 'cerelac'),
                  x,
                  y + 0.16,
                  0.163
                );
              }
            }
          } else if (l === 1) {
            // แถว 3: กาแฟซองเล็ก (7 ซองตั้งขนาดกะทัดรัด สีแดง/น้ำตาล/ทอง/เขียว)
            const cofSmallPal = [
              { num: 0xb91c1c, hex: '#b91c1c' },
              { num: 0x6f452d, hex: '#6f452d' },
              { num: 0xc98a2c, hex: '#c98a2c' },
              { num: 0x2f855a, hex: '#2f855a' },
              { num: 0x991b1b, hex: '#991b1b' },
              { num: 0x854d27, hex: '#854d27' },
              { num: 0xb07d4f, hex: '#b07d4f' },
            ];
            for (let i = 0; i < 7; i++) {
              const p = cofSmallPal[i % cofSmallPal.length];
              const bx = -0.78 + i * 0.26;
              box(g, 0.21, 0.235, 0.095, p.num, bx, y + 0.15, 0.1);
              box(g, 0.21, 0.025, 0.03, p.num, bx, y + 0.28, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.185, 0.21),
                getCoffeeMaltFrontMat(p.hex, 'coffeeSmall'),
                bx,
                y + 0.15,
                0.15
              );
            }
          } else {
            // แถว 4 (ล่างสุด): ซันไลต์ซองเติม (ครึ่งซ้าย 4 ถุง) และ ซันไลต์ขวด (ครึ่งขวา 4 ขวด)
            const sunPal = [
              { num: 0xffd629, hex: '#ffd629', cap: 0xd9383a },
              { num: 0xffd629, hex: '#ffd629', cap: 0xd9383a },
              { num: 0x7cc938, hex: '#7cc938', cap: 0x15803d },
              { num: 0xf48fb1, hex: '#f48fb1', cap: 0xbe185d },
            ];
            for (let i = 0; i < 4; i++) {
              const p = sunPal[i];
              const bx = -0.82 + i * 0.245;
              // ซันไลต์แบบถุงเติมมีจุกฝาเกลียวมุมบน
              box(g, 0.21, 0.255, 0.11, p.num, bx, y + 0.16, 0.1);
              box(g, 0.21, 0.024, 0.035, p.num, bx, y + 0.3, 0.1);
              const spout = cyl(g, 0.02, 0.04, p.cap, bx + 0.072, y + 0.31, 0.1);
              spout.rotation.z = -0.45;
              mesh(
                g,
                new T.PlaneGeometry(0.185, 0.225),
                getHouseholdFrontMat(p.hex, 'sunlight'),
                bx,
                y + 0.16,
                0.158
              );
            }
            for (let i = 0; i < 4; i++) {
              const p = sunPal[i];
              const x = 0.14 + i * 0.235;
              // ซันไลต์แบบขวดใสสีเหลือง/เขียว/ชมพู + ฝาจุกเปิดแดง
              cyl(g, 0.068, 0.22, p.num, x, y + 0.14, 0.1, 0.076);
              cyl(g, 0.036, 0.045, p.num, x, y + 0.27, 0.1, 0.066);
              cyl(g, 0.028, 0.042, p.cap, x, y + 0.31, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.075,
                  0.079,
                  0.17,
                  14,
                  1,
                  true,
                  -Math.PI * 0.45,
                  Math.PI * 0.9
                ),
                getHouseholdFrontMat(p.hex, 'sunlight'),
                x,
                y + 0.14,
                0.1
              );
            }
          }
          continue;
        }
        if (it.code === 'E4') {
          // E4: แถว 1 (บนสุด l=3) กาแฟห่อใหญ่มากๆ, แถว 2 (l=2) ไมโลโอวัลตินห่อใหญ่, แถว 3 (l=1) อาหารแมว, แถว 4 (ล่างสุด l=0) น้ำยาถูพื้น & น้ำยาล้างห้องน้ำ
          if (l === 3) {
            // แถว 1: กาแฟห่อใหญ่มากๆ (4 ห่อยักษ์เต็มชั้น 60 ซอง)
            const jumboCofPal = [
              { num: 0xb91c1c, hex: '#b91c1c' },
              { num: 0x6f452d, hex: '#6f452d' },
              { num: 0x2f855a, hex: '#2f855a' },
              { num: 0xc98a2c, hex: '#c98a2c' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = jumboCofPal[i % jumboCofPal.length];
              const bx = -0.69 + i * 0.46;
              box(g, 0.43, 0.315, 0.22, p.num, bx, y + 0.19, 0.09);
              box(g, 0.43, 0.035, 0.055, p.num, bx, y + 0.362, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.39, 0.28),
                getCoffeeMaltFrontMat(p.hex, 'coffeeJumbo'),
                bx,
                y + 0.19,
                0.203
              );
            }
          } else if (l === 2) {
            // แถว 2: ไมโล (สีเขียว) & โอวัลติน (สีส้ม) ห่อใหญ่ (4 ห่อใหญ่)
            for (let i = 0; i < 4; i++) {
              const isMilo = i < 2;
              const num = isMilo ? 0x1f8a4c : 0xe86f1c;
              const hex = isMilo ? '#1f8a4c' : '#e86f1c';
              const bx = -0.69 + i * 0.46;
              box(g, 0.42, 0.3, 0.2, num, bx, y + 0.18, 0.09);
              box(g, 0.42, 0.032, 0.05, num, bx, y + 0.345, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.38, 0.268),
                getCoffeeMaltFrontMat(hex, isMilo ? 'milo' : 'ovaltine'),
                bx,
                y + 0.18,
                0.193
              );
            }
          } else if (l === 1) {
            // แถว 3: อาหารแมว (5 ถุงใหญ่ ลายน้องแมวเหมียว + ปลาทู)
            const catPal = [
              { num: 0x7c3aed, hex: '#7c3aed' },
              { num: 0x2b82d6, hex: '#2b82d6' },
              { num: 0xec5f8a, hex: '#ec5f8a' },
              { num: 0x2e9e6f, hex: '#2e9e6f' },
              { num: 0xeb7b2d, hex: '#eb7b2d' },
            ];
            for (let i = 0; i < 5; i++) {
              const p = catPal[i % catPal.length];
              const bx = -0.74 + i * 0.37;
              box(g, 0.32, 0.3, 0.19, p.num, bx, y + 0.18, 0.09);
              box(g, 0.32, 0.032, 0.05, p.num, bx, y + 0.345, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.285, 0.268),
                getHouseholdFrontMat(p.hex, 'catfood'),
                bx,
                y + 0.18,
                0.188
              );
            }
          } else {
            // แถว 4 (ล่างสุด): น้ำยาถูพื้น (แกลลอนมีหูหิ้ว 4 ขวดด้านซ้าย) & น้ำยาล้างห้องน้ำ (ขวดคอเป็ดเอียง 4 ขวดด้านขวา)
            const floorPal = [
              { num: 0xf06292, hex: '#f06292' },
              { num: 0x9c6ade, hex: '#9c6ade' },
              { num: 0x34b88d, hex: '#34b88d' },
              { num: 0x3b8eea, hex: '#3b8eea' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = floorPal[i];
              const x = -0.82 + i * 0.245;
              // แกลลอนน้ำยาถูพื้น + หูหิ้วด้านข้าง + ฝาตวง
              box(g, 0.165, 0.245, 0.125, p.num, x, y + 0.153, 0.1);
              box(g, 0.03, 0.13, 0.032, p.num, x + 0.092, y + 0.18, 0.1);
              box(g, 0.05, 0.025, 0.032, p.num, x + 0.075, y + 0.24, 0.1);
              box(g, 0.05, 0.025, 0.032, p.num, x + 0.075, y + 0.12, 0.1);
              cyl(g, 0.036, 0.048, 0xffffff, x - 0.015, y + 0.298, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.142, 0.205),
                getHouseholdFrontMat(p.hex, 'floor'),
                x,
                y + 0.153,
                0.166
              );
            }
            const toiletPal = [
              { num: 0x6d28d9, hex: '#6d28d9', cap: 0xfacc15 },
              { num: 0xdb2777, hex: '#db2777', cap: 0xffffff },
              { num: 0x1d4ed8, hex: '#1d4ed8', cap: 0xfacc15 },
              { num: 0x0d9488, hex: '#0d9488', cap: 0xffffff },
            ];
            for (let i = 0; i < 4; i++) {
              const p = toiletPal[i];
              const x = 0.15 + i * 0.235;
              // ขวดน้ำยาล้างห้องน้ำคอเป็ดเอียงอันเป็นเอกลักษณ์
              box(g, 0.145, 0.215, 0.105, p.num, x, y + 0.138, 0.1);
              const neck = cyl(g, 0.022, 0.095, p.num, x + 0.02, y + 0.28, 0.1, 0.034);
              neck.rotation.z = -0.45;
              const cap = cyl(g, 0.024, 0.042, p.cap, x + 0.045, y + 0.328, 0.1);
              cap.rotation.z = -0.45;
              mesh(
                g,
                new T.PlaneGeometry(0.122, 0.175),
                getHouseholdFrontMat(p.hex, 'toilet'),
                x,
                y + 0.138,
                0.156
              );
            }
          }
          continue;
        }
        if (/^(E[1-3]|D[4-6])$/.test(it.code)) {
          // โซนขนมห่อทั้งหมด (E1-E3, D4-D6):
          // ชั้น 1 (บนสุด l=3) ห่อใหญ่, ชั้น 2 (l=2) ห่อขนาดกลาง, ชั้น 3 (l=1) ขนาดห่อเล็ก, ชั้น 4 (ล่างสุด l=0) ขนาดเล็กซองยาว
          const snackPal: Array<{
            num: number;
            hex: string;
            acc: string;
            kind: 'chips' | 'rings' | 'seaweed' | 'prawn' | 'wafer';
          }> = [
            { num: 0xf2c230, hex: '#f2c230', acc: '#d9383a', kind: 'chips' },
            { num: 0x2ea861, hex: '#2ea861', acc: '#fde047', kind: 'seaweed' },
            { num: 0xe5484d, hex: '#e5484d', acc: '#fff3b0', kind: 'prawn' },
            { num: 0xf27c2c, hex: '#f27c2c', acc: '#fef08a', kind: 'rings' },
            { num: 0x3b82f6, hex: '#3b82f6', acc: '#fde047', kind: 'chips' },
            { num: 0xec5f94, hex: '#ec5f94', acc: '#fce7f3', kind: 'wafer' },
            { num: 0x8b5cf6, hex: '#8b5cf6', acc: '#fde68a', kind: 'rings' },
            { num: 0x16a34a, hex: '#16a34a', acc: '#ffffff', kind: 'chips' },
          ];
          const shelfSeed = ['D4', 'D5', 'D6', 'E1', 'E2', 'E3'].indexOf(it.code);

          if (l === 3) {
            // ชั้น 1: ห่อใหญ่ (5 ห่อใหญ่ทรงอวบ)
            for (let i = 0; i < 5; i++) {
              const p = snackPal[(i + shelfSeed * 2) % snackPal.length];
              const bx = -0.74 + i * 0.37;
              box(g, 0.33, 0.31, 0.19, p.num, bx, y + 0.185, 0.09);
              box(g, 0.33, 0.028, 0.04, p.num, bx, y + 0.352, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.295, 0.278),
                getSnackBagFrontMat(p.hex, p.acc, p.kind, false),
                bx,
                y + 0.185,
                0.188
              );
            }
          } else if (l === 2) {
            // ชั้น 2: ห่อขนาดกลาง (7 ห่อขนาดกลาง)
            for (let i = 0; i < 7; i++) {
              const p = snackPal[(i + shelfSeed + 1) % snackPal.length];
              const bx = -0.78 + i * 0.26;
              box(g, 0.23, 0.255, 0.14, p.num, bx, y + 0.16, 0.1);
              box(g, 0.23, 0.024, 0.032, p.num, bx, y + 0.298, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.205, 0.228),
                getSnackBagFrontMat(p.hex, p.acc, p.kind, false),
                bx,
                y + 0.16,
                0.173
              );
            }
          } else if (l === 1) {
            // ชั้น 3: ขนาดห่อเล็ก (9 ห่อเล็กกะทัดรัด)
            for (let i = 0; i < 9; i++) {
              const p = snackPal[(i + shelfSeed * 3 + 2) % snackPal.length];
              const bx = -0.84 + i * 0.21;
              box(g, 0.18, 0.2, 0.105, p.num, bx, y + 0.132, 0.11);
              box(g, 0.18, 0.02, 0.026, p.num, bx, y + 0.24, 0.11);
              mesh(
                g,
                new T.PlaneGeometry(0.158, 0.176),
                getSnackBagFrontMat(p.hex, p.acc, p.kind, false),
                bx,
                y + 0.132,
                0.166
              );
            }
          } else {
            // ชั้น 4 (ล่างสุด): ขนาดเล็กซองยาว (10 ซองทรงผอมสูง)
            for (let i = 0; i < 10; i++) {
              const p = snackPal[(i + shelfSeed * 2 + 3) % snackPal.length];
              const bx = -0.855 + i * 0.19;
              const longKind = i % 2 === 0 ? 'wafer' : p.kind;
              box(g, 0.145, 0.295, 0.085, p.num, bx, y + 0.18, 0.11);
              box(g, 0.145, 0.022, 0.024, p.num, bx, y + 0.338, 0.11);
              mesh(
                g,
                new T.PlaneGeometry(0.125, 0.268),
                getSnackBagFrontMat(p.hex, p.acc, longKind, true),
                bx,
                y + 0.18,
                0.156
              );
            }
          }
          continue;
        }
        if (it.code === 'C6') {
          // C6: แถว 1 (l=3) ปลากระป๋อง, แถว 2 (l=2) คนอร์ รสดี, แถว 3 (l=1) ผงชูรส, แถว 4 (l=0) น้ำตาลทราย
          if (l === 3) {
            // แถว 1: ปลากระป๋องวางซ้อน 2 ชั้น เรียง 7 แถว
            const fishCanPal = [
              { num: 0xd92626, hex: '#d92626' },
              { num: 0xe6482e, hex: '#e6482e' },
              { num: 0xb91c1c, hex: '#b91c1c' },
            ];
            for (let i = 0; i < 7; i++) {
              const p = fishCanPal[i % fishCanPal.length];
              const x = -0.78 + i * 0.26;
              for (let s = 0; s < 2; s++) {
                const cy = y + 0.098 + s * 0.14;
                cyl(g, 0.088, 0.132, p.num, x, cy, 0.1);
                cyl(g, 0.09, 0.012, 0xd8e0e6, x, cy + 0.068, 0.1);
                box(g, 0.036, 0.008, 0.018, 0x94a3b8, x, cy + 0.075, 0.1);
                mesh(
                  g,
                  new T.CylinderGeometry(
                    0.09,
                    0.09,
                    0.115,
                    14,
                    1,
                    true,
                    -Math.PI * 0.45,
                    Math.PI * 0.9
                  ),
                  getPantryFrontMat(p.hex, 'cannedFish'),
                  x,
                  cy,
                  0.1
                );
              }
            }
          } else if (l === 2) {
            // แถว 2 ครึ่งซ้าย: กล่องคนอร์ซุปก้อน (วางซ้อน 2 ชั้น 4 แถว)
            for (let i = 0; i < 4; i++) {
              const bx = -0.82 + i * 0.24;
              for (let s = 0; s < 2; s++) {
                const by = y + 0.095 + s * 0.13;
                box(g, 0.2, 0.118, 0.095, 0x228b3c, bx, by, 0.1);
                mesh(
                  g,
                  new T.PlaneGeometry(0.18, 0.104),
                  getPantryFrontMat('#228b3c', 'knorr'),
                  bx,
                  by,
                  0.15
                );
              }
            }
            // แถว 2 ครึ่งขวา: ซองรสดี 4 ซองตั้ง (หมูแดง, ไก่ส้ม, ต้มยำ)
            const rosPal = [
              { num: 0xdc2626, hex: '#dc2626' },
              { num: 0xe11d48, hex: '#e11d48' },
              { num: 0xea580c, hex: '#ea580c' },
              { num: 0xdc2626, hex: '#dc2626' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = rosPal[i];
              const bx = 0.14 + i * 0.235;
              box(g, 0.205, 0.255, 0.095, p.num, bx, y + 0.16, 0.1);
              box(g, 0.205, 0.022, 0.028, p.num, bx, y + 0.298, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.182, 0.228),
                getPantryFrontMat(p.hex, 'rosdee'),
                bx,
                y + 0.16,
                0.15
              );
            }
          } else if (l === 1) {
            // แถว 3: ผงชูรส (ถุงแดง-ขาว อายิโนะโมะโต๊ะ เรียง 7 ถุง)
            for (let i = 0; i < 7; i++) {
              const bx = -0.78 + i * 0.26;
              box(g, 0.23, 0.255, 0.125, 0xffffff, bx, y + 0.16, 0.1);
              box(g, 0.23, 0.03, 0.035, 0xd92626, bx, y + 0.3, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.205, 0.23),
                getPantryFrontMat('#d92626', 'msg'),
                bx,
                y + 0.16,
                0.165
              );
            }
          } else {
            // แถว 4 (ล่างสุด): น้ำตาลทรายถุง 1 กก. (สลับน้ำตาลทรายขาว & น้ำตาลทรายแดง 6 ถุง)
            for (let i = 0; i < 6; i++) {
              const isBrown = i >= 3;
              const num = isBrown ? 0xd49a5a : 0xe8f4fc;
              const hex = isBrown ? '#c88d55' : '#2563eb';
              const bx = -0.77 + i * 0.308;
              box(g, 0.27, 0.28, 0.17, num, bx, y + 0.175, 0.09);
              box(g, 0.27, 0.025, 0.04, isBrown ? 0x92400e : 0x2563eb, bx, y + 0.326, 0.09);
              mesh(
                g,
                new T.PlaneGeometry(0.242, 0.25),
                getPantryFrontMat(hex, 'sugar'),
                bx,
                y + 0.175,
                0.178
              );
            }
          }
          continue;
        }
        if (it.code === 'C5') {
          // C5: แถว 1 (l=3) น้ำจิ้มสุกี้, แถว 2 (l=2) เครื่องปรุงซอสขวดเล็ก, แถว 3 (l=1) ซอสขวดใหญ่, แถว 4 (l=0) ซอสขวดใหญ่ น้ำปลา ปลาร้า
          if (l === 3) {
            // แถว 1: น้ำจิ้มสุกี้ (ขวดแก้วซอสสีส้มแดง 8 ขวด)
            const sukiPal = [
              { cap: 0xdc2626, hex: '#dc2626' },
              { cap: 0xfacc15, hex: '#ea580c' },
              { cap: 0x16a34a, hex: '#b91c1c' },
              { cap: 0xdc2626, hex: '#dc2626' },
            ];
            for (let i = 0; i < 8; i++) {
              const p = sukiPal[i % sukiPal.length];
              const x = -0.84 + i * 0.24;
              cyl(g, 0.068, 0.185, 0xc83226, x, y + 0.123, 0.1);
              cyl(g, 0.025, 0.08, 0xc83226, x, y + 0.255, 0.1, 0.062);
              cyl(g, 0.028, 0.032, p.cap, x, y + 0.31, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.071,
                  0.071,
                  0.135,
                  14,
                  1,
                  true,
                  -Math.PI * 0.44,
                  Math.PI * 0.88
                ),
                getSauceFrontMat(p.hex, 'suki'),
                x,
                y + 0.123,
                0.1
              );
            }
          } else if (l === 2) {
            // แถว 2: เครื่องปรุงซอสขวดเล็ก (9 ขวดเล็กหลากฝา: ฝาเขียว ฝาเหลือง ฝาแดง ซอสหอย ซอสพริก)
            const smSaucePal = [
              { body: 0x3b1f14, cap: 0x16a34a, hex: '#16a34a' },
              { body: 0x4a2511, cap: 0xeab308, hex: '#eab308' },
              { body: 0xd92626, cap: 0xdc2626, hex: '#dc2626' },
              { body: 0x2c160d, cap: 0x78350f, hex: '#92400e' },
              { body: 0xea580c, cap: 0xfacc15, hex: '#ea580c' },
            ];
            for (let i = 0; i < 9; i++) {
              const p = smSaucePal[i % smSaucePal.length];
              const x = -0.84 + i * 0.21;
              cyl(g, 0.056, 0.14, p.body, x, y + 0.1, 0.11);
              cyl(g, 0.021, 0.06, p.body, x, y + 0.198, 0.11, 0.05);
              cyl(g, 0.024, 0.028, p.cap, x, y + 0.24, 0.11);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.059,
                  0.059,
                  0.105,
                  12,
                  1,
                  true,
                  -Math.PI * 0.44,
                  Math.PI * 0.88
                ),
                getSauceFrontMat(p.hex, 'sauce'),
                x,
                y + 0.1,
                0.11
              );
            }
          } else if (l === 1) {
            // แถว 3: เครื่องปรุงซอสขวดใหญ่ (8 ขวดใหญ่สูงเด่น)
            const lgSaucePal = [
              { body: 0x3b1f14, cap: 0x16a34a, hex: '#16a34a' },
              { body: 0x4a2511, cap: 0xeab308, hex: '#eab308' },
              { body: 0x2c160d, cap: 0xb91c1c, hex: '#92400e' },
              { body: 0xd92626, cap: 0xdc2626, hex: '#dc2626' },
            ];
            for (let i = 0; i < 8; i++) {
              const p = lgSaucePal[i % lgSaucePal.length];
              const x = -0.84 + i * 0.24;
              cyl(g, 0.074, 0.195, p.body, x, y + 0.128, 0.1);
              cyl(g, 0.026, 0.082, p.body, x, y + 0.264, 0.1, 0.068);
              cyl(g, 0.03, 0.034, p.cap, x, y + 0.32, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(
                  0.077,
                  0.077,
                  0.145,
                  14,
                  1,
                  true,
                  -Math.PI * 0.44,
                  Math.PI * 0.88
                ),
                getSauceFrontMat(p.hex, 'sauce'),
                x,
                y + 0.128,
                0.1
              );
            }
          } else {
            // แถว 4 (ล่างสุด): ซอสขวดใหญ่ (ซ้าย 2), น้ำปลา (กลาง 3), น้ำปลาร้าปรุงสุก (ขวา 3)
            for (let i = 0; i < 8; i++) {
              const x = -0.84 + i * 0.24;
              if (i < 2) {
                // ซอสปรุงรสขวดใหญ่
                cyl(g, 0.074, 0.195, 0x3b1f14, x, y + 0.128, 0.1);
                cyl(g, 0.026, 0.082, 0x3b1f14, x, y + 0.264, 0.1, 0.068);
                cyl(g, 0.03, 0.034, 0x16a34a, x, y + 0.32, 0.1);
                mesh(
                  g,
                  new T.CylinderGeometry(0.077, 0.077, 0.145, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
                  getSauceFrontMat('#16a34a', 'sauce'),
                  x,
                  y + 0.128,
                  0.1
                );
              } else if (i < 5) {
                // น้ำปลาขวดใหญ่ (สีอำพัน + ฝาฟ้า/แดง/เขียว + ฉลากปลากระโดด)
                const fishCaps = [0x0284c7, 0xdc2626, 0x16a34a];
                const fishHex = ['#0284c7', '#dc2626', '#16a34a'][i - 2];
                cyl(g, 0.072, 0.2, 0x9a4a16, x, y + 0.13, 0.1);
                cyl(g, 0.025, 0.082, 0x9a4a16, x, y + 0.268, 0.1, 0.066);
                cyl(g, 0.029, 0.034, fishCaps[i - 2], x, y + 0.324, 0.1);
                mesh(
                  g,
                  new T.CylinderGeometry(0.075, 0.075, 0.15, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
                  getSauceFrontMat(fishHex, 'fishSauce'),
                  x,
                  y + 0.13,
                  0.1
                );
              } else {
                // น้ำปลาร้าปรุงสุก (ขวดน้ำตาลเข้ม + ฝาเหลือง/แดง/ส้ม + ฉลากพริกมะนาวแซ่บๆ)
                const plaraCaps = [0xfacc15, 0xdc2626, 0xf97316];
                const plaraHex = ['#dc2626', '#b91c1c', '#ea580c'][i - 5];
                cyl(g, 0.074, 0.195, 0x5c341d, x, y + 0.128, 0.1);
                cyl(g, 0.026, 0.08, 0x5c341d, x, y + 0.264, 0.1, 0.068);
                cyl(g, 0.032, 0.035, plaraCaps[i - 5], x, y + 0.32, 0.1);
                mesh(
                  g,
                  new T.CylinderGeometry(0.077, 0.077, 0.145, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
                  getSauceFrontMat(plaraHex, 'plara'),
                  x,
                  y + 0.128,
                  0.1
                );
              }
            }
          }
          continue;
        }
        if (it.code === 'C4') {
          // C4: แถว 1 (l=3) น้ำมันพืชขวดเล็กขวดใหญ่, แถว 2 (l=2) กะทิกล่องเล็กกล่องใหญ่, แถว 3 (l=1) แป้งทำขนม, แถว 4 (l=0) ถั่วลิสง น้ำตาลกรวด น้ำซุปก๋วยเตี๋ยวสำเร็จรูป
          if (l === 3) {
            // แถว 1: น้ำมันพืชขวดเล็ก (4 ขวดซ้าย) & น้ำมันพืชขวดใหญ่ 1 ลิตร (4 ขวดขวา)
            const oilCaps = [
              { cap: 0x16a34a, hex: '#16a34a' },
              { cap: 0xdc2626, hex: '#dc2626' },
              { cap: 0x7c3aed, hex: '#7c3aed' },
              { cap: 0x2563eb, hex: '#2563eb' },
            ];
            for (let i = 0; i < 4; i++) {
              const p = oilCaps[i];
              const x = -0.84 + i * 0.22;
              // น้ำมันพืชขวดเล็ก
              cyl(g, 0.06, 0.16, 0xf6c938, x, y + 0.11, 0.1);
              cyl(g, 0.024, 0.052, 0xf6c938, x, y + 0.215, 0.1, 0.054);
              cyl(g, 0.028, 0.028, p.cap, x, y + 0.252, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(0.063, 0.063, 0.115, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
                getCookingFrontMat(p.hex, 'oil'),
                x,
                y + 0.11,
                0.1
              );
            }
            for (let i = 0; i < 4; i++) {
              const p = oilCaps[i];
              const x = 0.08 + i * 0.255;
              // น้ำมันพืชขวดใหญ่ 1 ลิตร
              cyl(g, 0.082, 0.225, 0xf7cf3c, x, y + 0.143, 0.1);
              cyl(g, 0.03, 0.062, 0xf7cf3c, x, y + 0.285, 0.1, 0.075);
              cyl(g, 0.034, 0.032, p.cap, x, y + 0.33, 0.1);
              mesh(
                g,
                new T.CylinderGeometry(0.085, 0.085, 0.16, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
                getCookingFrontMat(p.hex, 'oil'),
                x,
                y + 0.143,
                0.1
              );
            }
          } else if (l === 2) {
            // แถว 2: กะทิกล่องเล็ก 250ml (ซ้าย 5 กล่อง) & กะทิกล่องใหญ่ 1000ml (ขวา 3 กล่อง)
            const cocoHex = ['#16a34a', '#2563eb', '#dc2626'];
            for (let i = 0; i < 5; i++) {
              const hex = cocoHex[i % cocoHex.length];
              const bx = -0.84 + i * 0.195;
              box(g, 0.145, 0.175, 0.1, 0xffffff, bx, y + 0.118, 0.1);
              cyl(g, 0.018, 0.02, 0xffffff, bx + 0.03, y + 0.215, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.128, 0.155),
                getCookingFrontMat(hex, 'coconut'),
                bx,
                y + 0.118,
                0.153
              );
            }
            for (let i = 0; i < 3; i++) {
              const hex = cocoHex[i % cocoHex.length];
              const bx = 0.24 + i * 0.285;
              box(g, 0.225, 0.295, 0.145, 0xffffff, bx, y + 0.178, 0.095);
              cyl(g, 0.024, 0.026, 0xffffff, bx + 0.045, y + 0.338, 0.095);
              mesh(
                g,
                new T.PlaneGeometry(0.2, 0.265),
                getCookingFrontMat(hex, 'coconut'),
                bx,
                y + 0.178,
                0.171
              );
            }
          } else if (l === 1) {
            // แถว 3: แป้งทำขนม (6 ถุงแป้งสาลี/แป้งเค้ก/แป้งทอดกรอบ)
            const flourPal = ['#dc2626', '#2563eb', '#16a34a', '#ea580c', '#db2777', '#0284c7'];
            for (let i = 0; i < 6; i++) {
              const hex = flourPal[i % flourPal.length];
              const bx = -0.77 + i * 0.308;
              box(g, 0.265, 0.28, 0.155, 0xfffbf2, bx, y + 0.172, 0.095);
              box(g, 0.265, 0.026, 0.04, 0xfffbf2, bx, y + 0.324, 0.095);
              mesh(
                g,
                new T.PlaneGeometry(0.238, 0.25),
                getCookingFrontMat(hex, 'flour'),
                bx,
                y + 0.172,
                0.176
              );
            }
          } else {
            // แถว 4 (ล่างสุด): ถั่วลิสง (ซ้าย 3 ถุง), น้ำตาลกรวด (กลาง 2 ถุง), น้ำซุปก๋วยเตี๋ยวสำเร็จรูป (ขวา 3 ชิ้น)
            for (let i = 0; i < 3; i++) {
              const bx = -0.82 + i * 0.245;
              box(g, 0.215, 0.25, 0.135, 0xfef3c7, bx, y + 0.158, 0.1);
              box(g, 0.215, 0.022, 0.032, 0xd97706, bx, y + 0.294, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.19, 0.224),
                getCookingFrontMat('#d97706', 'peanut'),
                bx,
                y + 0.158,
                0.17
              );
            }
            for (let i = 0; i < 2; i++) {
              const bx = -0.06 + i * 0.245;
              box(g, 0.215, 0.25, 0.135, 0xe0f2fe, bx, y + 0.158, 0.1);
              box(g, 0.215, 0.022, 0.032, 0x0284c7, bx, y + 0.294, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.19, 0.224),
                getCookingFrontMat('#0284c7', 'rockSugar'),
                bx,
                y + 0.158,
                0.17
              );
            }
            const soupPal = [
              { num: 0x9a3412, hex: '#9a3412' },
              { num: 0xb45309, hex: '#b45309' },
              { num: 0xb91c1c, hex: '#b91c1c' },
            ];
            for (let i = 0; i < 3; i++) {
              const p = soupPal[i];
              const bx = 0.42 + i * 0.235;
              box(g, 0.195, 0.265, 0.115, p.num, bx, y + 0.165, 0.1);
              cyl(g, 0.022, 0.032, 0xfacc15, bx + 0.055, y + 0.312, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.174, 0.238),
                getCookingFrontMat(p.hex, 'soupBase'),
                bx,
                y + 0.165,
                0.16
              );
            }
          }
          continue;
        }
        if (/^D[1-3]$/.test(it.code)) {
          // D1, D2, D3: แถว 1 (l=3) เส้นหมี่แห้ง, แถว 2 (l=2) วุ้นเส้นแห้ง, แถว 3-4 (l=1,0) มาม่าแบบลัง
          const dSeed = ['D1', 'D2', 'D3'].indexOf(it.code);
          if (l === 3) {
            // แถว 1: เส้นหมี่แห้ง (6 ห่อใสเห็นแพเส้นหมี่ขาวเรียงละเอียด)
            const meePal = ['#dc2626', '#ea580c', '#2563eb', '#16a34a', '#d97706', '#dc2626'];
            for (let i = 0; i < 6; i++) {
              const hex = meePal[(i + dSeed) % meePal.length];
              const bx = -0.77 + i * 0.308;
              box(g, 0.265, 0.265, 0.14, 0xf8fafc, bx, y + 0.165, 0.095);
              box(g, 0.265, 0.024, 0.036, 0xf1f5f9, bx, y + 0.308, 0.095);
              mesh(
                g,
                new T.PlaneGeometry(0.24, 0.24),
                getDryNoodleFrontMat(hex, 'senmee'),
                bx,
                y + 0.165,
                0.168
              );
            }
          } else if (l === 2) {
            // แถว 2: วุ้นเส้นแห้ง (7 ห่อใสเห็นมัดวุ้นเส้นขดขาวเงิน ป้ายเขียว/แดง/ฟ้า)
            const wunPal = ['#16a34a', '#15803d', '#dc2626', '#0284c7', '#16a34a', '#ea580c', '#2563eb'];
            for (let i = 0; i < 7; i++) {
              const hex = wunPal[(i + dSeed * 2) % wunPal.length];
              const bx = -0.78 + i * 0.26;
              box(g, 0.225, 0.275, 0.13, 0xf4f8fb, bx, y + 0.17, 0.1);
              box(g, 0.225, 0.024, 0.034, 0xe2e8f0, bx, y + 0.318, 0.1);
              mesh(
                g,
                new T.PlaneGeometry(0.205, 0.248),
                getDryNoodleFrontMat(hex, 'wunsen'),
                bx,
                y + 0.17,
                0.168
              );
            }
          } else {
            // แถว 3 (ลังกลาง x15) และ แถว 4 ล่างสุด (ลังใหญ่ x30): มาม่าแบบลังกระดาษลูกฟูกสีน้ำตาล
            const cartonPal = [
              { hex: '#e85d26', count: l === 0 ? 'x30' : 'x15' },
              { hex: '#f2b929', count: l === 0 ? 'x30' : 'x15' },
              { hex: '#c92a2a', count: l === 0 ? 'x30' : 'x15' },
              { hex: '#e65c8a', count: l === 0 ? 'x30' : 'x15' },
              { hex: '#38a169', count: l === 0 ? 'x30' : 'x15' },
            ];
            const cw = l === 0 ? 0.58 : 0.55;
            const ch = l === 0 ? 0.31 : 0.275;
            const cd = l === 0 ? 0.38 : 0.34;
            for (let i = 0; i < 3; i++) {
              const p = cartonPal[(i + dSeed + (l === 0 ? 0 : 2)) % cartonPal.length];
              const bx = -0.62 + i * 0.62;
              const cy = y + 0.03 + ch / 2;
              // ตัวลังกระดาษสีน้ำตาลคราฟท์ + เทปใสคาดกลางด้านบน
              box(g, cw, ch, cd, 0xd3a572, bx, cy, 0.06);
              box(g, cw * 0.96, 0.008, 0.055, 0xead4b4, bx, y + 0.03 + ch + 0.004, 0.06);
              mesh(
                g,
                new T.PlaneGeometry(cw * 0.94, ch * 0.9),
                getNoodleCartonFrontMat(p.hex, p.count),
                bx,
                cy,
                0.06 + cd / 2 + 0.004
              );
            }
          }
          continue;
        }
        for (let i = 0; i < 8; i++) {
          const c = PAS[(i + l * 2) % 6];
          const x = -0.84 + i * 0.24;
          if (/^[MNPQ]\d/.test(it.code)) {
            const k = (i + l * 3) % 4;
            if (k === 0) {
              cyl(g, 0.1, 0.1, c, x, y + 0.08, 0.12, 0.06);
              cyl(g, 0.1, 0.1, c, x, y + 0.19, 0.12, 0.06);
            } else if (k === 1) {
              ball(g, 0.1, c, x, y + 0.13, 0.12);
            } else if (k === 2) {
              box(g, 0.2, 0.16, 0.24, c, x, y + 0.11, 0.1);
              box(g, 0.22, 0.04, 0.26, 0xffffff, x, y + 0.21, 0.1);
            } else {
              cyl(g, 0.07, 0.28, c, x, y + 0.17, 0.12);
              cyl(g, 0.03, 0.06, 0xffffff, x, y + 0.34, 0.12);
            }
          } else if (/^(H\d|G3)$/.test(it.code)) {
            const k = (i + l) % 4;
            if (k === 0) {
              for (let j = 0; j < 3; j++) {
                box(g, 0.05, 0.27, 0.22, PAS[(i + j + l) % 6], x - 0.06 + j * 0.06, y + 0.17, 0.1);
              }
            } else if (k === 1) {
              cyl(g, 0.08, 0.12, c, x, y + 0.09, 0.12);
              for (let j = -1; j < 2; j++) {
                cyl(g, 0.015, 0.2, [0xffd21f, 0xe0262f, 0x2f6fd0][j + 1], x + j * 0.04, y + 0.23, 0.12).rotation.z =
                  -j * 0.18;
                ball(g, 0.018, 0xf2c9a0, x + j * 0.058, y + 0.33, 0.12);
              }
            } else if (k === 2) {
              for (let j = 0; j < 4; j++) {
                box(g, 0.2, 0.045, 0.24, PAS[(i + j) % 6], x, y + 0.06 + j * 0.052, 0.1);
                box(g, 0.03, 0.047, 0.242, 0xffffff, x - 0.07, y + 0.06 + j * 0.052, 0.1);
              }
            } else {
              box(g, 0.05, 0.3, 0.02, 0xffd86b, x - 0.05, y + 0.18, 0.16).rotation.z = 0.25;
              cyl(g, 0.05, 0.15, 0xffffff, x + 0.04, y + 0.11, 0.1);
              cyl(g, 0.025, 0.06, 0xe0262f, x + 0.04, y + 0.21, 0.1);
            }
          } else if (it.code === 'G4') {
            // ถุงเท้านักเรียน (ขาวพื้นเทา, ขาวล้วน, น้ำตาลลูกเสือ, ดำ/กรมท่า)
            const sockColor = l === 0 ? 0x8b5a3c : l === 1 ? 0x3b424c : 0xffffff;
            const soleColor = l === 0 ? 0x6f452d : l === 1 ? 0x2a2f36 : i % 2 ? 0x737a82 : 0xf2f2f0;
            const bandColor = [0x2f6fd0, 0xd96b43, 0x5fb894, 0xe0262f][(i + l) % 4];
            // คู่ถุงเท้าพับทรงตัว L พร้อมแถบกระดาษคาดและป้ายแขวน
            box(g, 0.15, 0.22, 0.08, sockColor, x, y + 0.16, 0.07);
            box(g, 0.15, 0.065, 0.17, soleColor, x, y + 0.065, 0.12);
            box(g, 0.16, 0.055, 0.095, bandColor, x, y + 0.19, 0.07);
            box(g, 0.11, 0.05, 0.02, 0xfaf6f0, x, y + 0.29, 0.07);
          } else if (String(it.code).startsWith('MK')) {
            box(g, 0.17, 0.24, 0.2, i % 2 ? 0xffffff : 0xbfdcf7, x, y + 0.15, 0.1);
            box(g, 0.17, 0.06, 0.2, 0x4a7fd0, x, y + 0.3, 0.1);
          } else if (((l + i) >> 1) % 2) {
            cyl(g, 0.08, 0.26, c, x, y + 0.16, 0.1);
            cyl(g, 0.035, 0.07, 0xffffff, x, y + 0.32, 0.1);
          } else {
            box(g, 0.18, 0.22, 0.22, c, x, y + 0.14, 0.1);
          }
        }
      }
    },
    fridge(g, it) {
      // ตู้แช่เครื่องดื่มเชิงพาณิชย์ 3 บานประตู (เปิด-ปิดได้จริง) ภายในมีชั้นวาง 5 ชั้นครบทุกบาน
      const W = 1.62;
      const D = 0.78;
      const baseH = 0.22;
      const cavBottom = 0.24;
      const cavTop = 2.02;
      const cavH = cavTop - cavBottom;
      const canopyH = 0.22;
      const totalH = cavTop + canopyH;
      const bayCenters = [-0.525, 0, 0.525];
      const bayW = 0.49;

      const bodyMat = mat(0xf6f9fa, { roughness: 0.38, metalness: 0.14 });
      const mintTrimMat = mat(0x5fb894, { roughness: 0.32, metalness: 0.12 });
      const darkGrilleMat = mat(0x2c3639, { roughness: 0.72, metalness: 0.25 });
      const frameChromeMat = mat(0xdce5ea, { roughness: 0.22, metalness: 0.68 });
      const handleMetalMat = mat(0xeff5f8, { roughness: 0.18, metalness: 0.78 });
      const backGlowMat = mat(0xeaf9ff, {
        emissive: 0xa8e2ff,
        emissiveIntensity: 0.52,
        roughness: 0.4,
      });
      const ledStripMat = mat(0xffffff, {
        emissive: 0xdff6ff,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      });
      const shelfWhiteMat = mat(0xffffff, { roughness: 0.35, metalness: 0.15 });
      const shelfRailMat = mat(0x5fb894, { roughness: 0.35, metalness: 0.08 });
      const doorGlassMat = new T.MeshStandardMaterial({
        color: 0xd9f4ff,
        transparent: true,
        opacity: 0.2,
        roughness: 0.08,
        metalness: 0.12,
        depthWrite: false,
      });

      // 1. ฐานคอมเพรสเซอร์พร้อมช่องระบายอากาศและขาตั้งติดพื้น (y = 0)
      box(g, W, baseH, D, bodyMat, 0, baseH / 2, 0);
      box(g, W - 0.1, baseH - 0.06, 0.03, darkGrilleMat, 0, baseH / 2, D / 2 - 0.005);
      for (let i = 0; i < 4; i++) {
        box(g, W - 0.16, 0.014, 0.018, frameChromeMat, 0, 0.055 + i * 0.034, D / 2 + 0.008);
      }
      for (const fx of [-W / 2 + 0.08, W / 2 - 0.08]) {
        for (const fz of [-D / 2 + 0.08, D / 2 - 0.08]) {
          cyl(g, 0.035, 0.02, darkGrilleMat, fx, 0.01, fz);
        }
      }

      // 2. โครงตู้ซ้าย-ขวา ผนังหลัง และหัวตู้ไฟด้านบน
      box(g, W, cavH + canopyH, 0.07, bodyMat, 0, cavBottom + (cavH + canopyH) / 2, -D / 2 + 0.035);
      for (const sx of [-1, 1]) {
        box(g, 0.065, totalH - baseH, D, bodyMat, sx * (W / 2 - 0.0325), baseH + (totalH - baseH) / 2, 0);
        box(g, 0.018, totalH - baseH, 0.04, mintTrimMat, sx * (W / 2 - 0.005), baseH + (totalH - baseH) / 2, D / 2 - 0.01);
      }
      // พื้นด้านในตู้ + เพดานด้านในตู้
      box(g, W - 0.12, 0.03, D - 0.08, shelfWhiteMat, 0, cavBottom, -0.01);
      box(g, W, canopyH, D, mintTrimMat, 0, cavTop + canopyH / 2, 0);

      // ป้ายไฟด้านบนตู้แช่ (แยกหัวข้อ 3 บานชัดเจน — ลดขนาด Texture เพื่อความลื่นบนมือถือ/iPad)
      const canopyScale = isMobileOrTablet ? 0.5 : 0.65;
      const canopyCv = document.createElement('canvas');
      canopyCv.width = Math.round(1024 * canopyScale);
      canopyCv.height = Math.round(148 * canopyScale);
      const canopyCtx = canopyCv.getContext('2d');
      if (canopyCtx) {
        canopyCtx.scale(canopyScale, canopyScale);
        canopyCtx.fillStyle = '#FAF6F0';
        canopyCtx.fillRect(0, 0, 1024, 148);
        canopyCtx.fillStyle = '#5FB894';
        canopyCtx.fillRect(0, 0, 1024, 48);
        canopyCtx.fillStyle = '#ffffff';
        canopyCtx.font = '700 28px Mali, sans-serif';
        canopyCtx.textAlign = 'center';
        canopyCtx.textBaseline = 'middle';
        canopyCtx.fillText('K1 · ตู้แช่เครื่องดื่ม 3 บาน (คลิกที่บานประตูเพื่อเปิด-ปิดได้จริง)', 512, 25);

        const headers = [
          { x: 171, title: 'บาน 1', sub: 'นม / น้ำผลไม้' },
          { x: 512, title: 'บาน 2', sub: 'น้ำอัดลม / ชา / โยเกิร์ต' },
          { x: 853, title: 'บาน 3', sub: 'ชูกำลัง / กาแฟ / แอลกอฮอล์' },
        ];
        headers.forEach((h, idx) => {
          if (idx > 0) {
            canopyCtx.fillStyle = '#d9c6b0';
            canopyCtx.fillRect(idx * 341 - 1, 56, 2, 82);
          }
          canopyCtx.fillStyle = '#D96B43';
          canopyCtx.font = '700 30px Mali, sans-serif';
          canopyCtx.fillText(h.title, h.x, 82);
          canopyCtx.fillStyle = '#4a3a30';
          canopyCtx.font = '700 22px Mali, sans-serif';
          canopyCtx.fillText(h.sub, h.x, 118);
        });
      }
      const canopyTex = new T.CanvasTexture(canopyCv);
      canopyTex.anisotropy = maxTexAniso;
      const canopySign = mesh(
        g,
        new T.PlaneGeometry(W - 0.08, canopyH - 0.03),
        mat(0xffffff, {
          map: canopyTex,
          emissive: 0xffffff,
          emissiveMap: canopyTex,
          emissiveIntensity: 0.25,
          roughness: 0.3,
        }),
        0,
        cavTop + canopyH / 2,
        D / 2 + 0.005
      );
      canopySign.castShadow = false;

      // แผงไฟ LED ด้านหลังตู้
      box(g, W - 0.14, cavH - 0.04, 0.02, backGlowMat, 0, cavBottom + cavH / 2, -D / 2 + 0.085);

      // 3. เสาแบ่งช่อง 3 บาน (2 เสาแนวตั้งพร้อมแถบไฟ LED)
      for (const mx of [-0.262, 0.262]) {
        box(g, 0.036, cavH, 0.06, frameChromeMat, mx, cavBottom + cavH / 2, D / 2 - 0.03);
        box(g, 0.02, cavH - 0.04, D - 0.14, shelfWhiteMat, mx, cavBottom + cavH / 2, -0.02);
        box(g, 0.012, cavH - 0.08, 0.014, ledStripMat, mx, cavBottom + cavH / 2, D / 2 - 0.065);
      }

      // 4. ชั้นวาง 5 ชั้นครบทั้ง 3 บาน + แยกสินค้าแต่ละบานอย่างชัดเจน
      // ชั้น 1 = บนสุด (y = 1.62) ... ชั้น 5 = ล่างสุด (y = 0.30)
      const tierYs = [1.62, 1.29, 0.96, 0.63, 0.30];

      const tagBay = (obj: THREE.Object3D, doorNum: K1DoorNumber, tierNum: number) => {
        obj.userData.fridgeBay = doorNum;
        obj.userData.fridgeTier = tierNum;
      };

      const addDrinkCarton = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        color: number,
        capColor: number,
        doorNum: K1DoorNumber,
        tierNum: number
      ) => {
        const body = box(parent, w, h, d, color, x, y + h / 2, z);
        tagBay(body, doorNum, tierNum);
        const cap = box(parent, w * 0.45, 0.018, d * 0.45, capColor, x, y + h + 0.009, z + d * 0.15);
        tagBay(cap, doorNum, tierNum);
      };

      const addDrinkBottle = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        r: number,
        bodyH: number,
        neckH: number,
        color: number,
        capColor: number,
        labelColor: number | null,
        doorNum: K1DoorNumber,
        tierNum: number
      ) => {
        const b = cyl(parent, r, bodyH, color, x, y + bodyH / 2, z);
        tagBay(b, doorNum, tierNum);
        if (labelColor !== null) {
          const lb = cyl(parent, r + 0.0025, bodyH * 0.42, labelColor, x, y + bodyH * 0.52, z);
          tagBay(lb, doorNum, tierNum);
        }
        const n = cyl(parent, r * 0.42, neckH, color, x, y + bodyH + neckH / 2, z, r * 0.78);
        tagBay(n, doorNum, tierNum);
        const cap = cyl(parent, r * 0.46, 0.022, capColor, x, y + bodyH + neckH + 0.011, z);
        tagBay(cap, doorNum, tierNum);
      };

      const addDrinkCan = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        r: number,
        h: number,
        color: number,
        stripeColor: number,
        doorNum: K1DoorNumber,
        tierNum: number
      ) => {
        const c = cyl(parent, r, h, color, x, y + h / 2, z);
        tagBay(c, doorNum, tierNum);
        const top = cyl(parent, r * 0.92, 0.01, 0xe4eaee, x, y + h + 0.005, z);
        tagBay(top, doorNum, tierNum);
        const st = cyl(parent, r + 0.002, h * 0.34, stripeColor, x, y + h * 0.55, z);
        tagBay(st, doorNum, tierNum);
      };

      const addYogurtCup = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        color: number,
        lidColor: number,
        doorNum: K1DoorNumber,
        tierNum: number
      ) => {
        const cup = cyl(parent, 0.036, 0.085, color, x, y + 0.0425, z, 0.027);
        tagBay(cup, doorNum, tierNum);
        const lid = cyl(parent, 0.039, 0.012, lidColor, x, y + 0.091, z);
        tagBay(lid, doorNum, tierNum);
      };

      // สีสินค้าแยกชัดเจนตามหมวดหมู่ของแต่ละบานและทั้ง 5 ชั้นวาง
      const door1Colors = [
        [0xf58220, 0x8e3b7a, 0xd83f5b, 0xf28fa0, 0xf7a233, 0xf4687d], // ชั้น 1: ยูนิฟ/ไอวี่ น้ำผลไม้+นมเปรี้ยว
        [0x4f78c4, 0x6b442a, 0xd9c28c, 0x7b56a0, 0x90c5e8, 0x3b3b42], // ชั้น 2: ดัชมิลล์/ดีน่า/โฟร์โมสต์
        [0xf7f7f7, 0x2c6bb0, 0x2e8b57, 0xe67e22, 0x65b878, 0xf3e4b2], // ชั้น 3: ดีมอลต์/ไมโล/โอวัลติน/ตราหมี
        [0xf49334, 0xe85a70, 0xf47a93, 0x5ea8df, 0x8e59b5, 0x52b768], // ชั้น 4: ดัชมิลล์ 4in1 + กล่องเล็ก 5 บาท
        [0xf7d86e, 0x89c7eb, 0x3d3b40, 0xf5f5f5, 0xf28b30, 0x4b9cd3], // ชั้น 5: ไวตามิ้ลค์/แลคตาซอย กล่องใหญ่
      ];
      const door2Colors = [
        [0xf7f7f7, 0xf4a5b8, 0x85c8ea, 0xf3d778, 0x5e3468, 0x2f7d4d], // ชั้น 1: บีทาเก้น/โยเกิร์ตดัชชี่/ตราหมีโกลด์/แบรนด์
        [0xf6a5c0, 0xc9e265, 0xe85a6f, 0xd8a848, 0x4ca64c, 0x5ec25e], // ชั้น 2: เซียโล/โออิชิ/อิชิตันใหญ่
        [0xf4c542, 0xf28c38, 0x4da84d, 0x7b4aa8, 0xf4d03f, 0xf06d88], // ชั้น 3: อิชิตัน/โออิชิ ขวดเล็ก-ใหญ่
        [0xf48424, 0x35b359, 0xd62828, 0x1d5bbf, 0xe63956, 0x7c439e], // ชั้น 4: บิ๊ก/สไปรท์/โค้ก/เป๊ปซี่/เอสเล็ก
        [0xd62828, 0xd62828, 0x1d5bbf, 0x1d5bbf, 0x7a4218, 0x7a4218], // ชั้น 5: โค้ก/เป๊ปซี่ 640ml + ลีโอใหญ่
      ];
      const door3Colors = [
        [0x6b3a12, 0x754015, 0x6b3a12, 0x6b3a12, 0x5e3310, 0x2c6eb5], // ชั้น 1: คาราบาว/โสม/M-150/เสือ 11 ตัว/สปอนเซอร์
        [0x2a7d46, 0xc82828, 0x1f6e3d, 0xd43559, 0xf5d027, 0xf08524], // ชั้น 2: เบอร์ดี้/เนสกาแฟ/ซี-วิท/เลิฟซ่า/แมนซั่ม
        [0xf2cc38, 0x824ca6, 0x4ca85a, 0xf28aa8, 0x5ca6e6, 0xd94358], // ชั้น 3: ชากุซ่า/โซจู/สปาย/เรด
        [0xf2d16b, 0xd42c2c, 0x1f7a3e, 0xf2d16b, 0xd42c2c, 0x1f7a3e], // ชั้น 4: เบียร์กระป๋องยาว-สั้น (สิงห์/ลีโอ/ช้าง)
        [0x6e3a12, 0x6e3a12, 0x1f6b36, 0x1f6b36, 0x7a4518, 0x7a4518], // ชั้น 5: เบียร์ขวดใหญ่ + ขวดแก้วสีชา
      ];

      bayCenters.forEach((bx, bayIdx) => {
        const doorNum = (bayIdx + 1) as K1DoorNumber;
        tierYs.forEach((sy, tierIdx) => {
          const tierNum = tierIdx + 1;
          // แผ่นชั้นวางแต่ละชั้น + แถบขอบป้ายราคาด้านหน้า
          const deck = box(g, bayW, 0.024, D - 0.16, shelfWhiteMat, bx, sy, -0.02);
          tagBay(deck, doorNum, tierNum);
          const rail = box(g, bayW, 0.032, 0.014, shelfRailMat, bx, sy - 0.002, D / 2 - 0.095);
          tagBay(rail, doorNum, tierNum);

          // วางสินค้า 2 แถว (หน้า-หลัง) 6 คอลัมน์ต่อชั้น เพื่อความสมจริงเมื่อเปิดประตูตู้แช่
          const cols = doorNum === 1 ? 6 : tierNum === 5 ? 5 : 6;
          const colStep = (bayW - 0.08) / Math.max(1, cols - 1);
          const startX = bx - (bayW - 0.08) / 2;

          for (const rz of [0.16, -0.02]) {
            for (let c = 0; c < cols; c++) {
              const px = startX + c * colStep;
              const py = sy + 0.012;

              if (doorNum === 1) {
                const col = door1Colors[tierIdx][c % 6];
                const isSmall = tierNum === 4;
                const isLarge = tierNum === 5;
                const cw = isSmall ? 0.044 : isLarge ? 0.058 : 0.05;
                const ch = isSmall ? 0.115 : isLarge ? 0.195 : 0.155;
                const cd = isSmall ? 0.04 : 0.05;
                addDrinkCarton(g, px, py, rz, cw, ch, cd, col, 0xffffff, doorNum, tierNum);
              } else if (doorNum === 2) {
                const col = door2Colors[tierIdx][c % 6];
                if (tierNum === 1 && c < 3) {
                  addYogurtCup(g, px, py, rz, col, c === 1 ? 0xf27d9c : 0x5fb894, doorNum, tierNum);
                } else if (tierNum === 1) {
                  addDrinkBottle(g, px, py, rz, 0.024, 0.11, 0.03, col, 0xd4a438, 0xffffff, doorNum, tierNum);
                } else if (tierNum === 5) {
                  addDrinkBottle(g, px, py, rz, 0.034, 0.175, 0.065, col, c >= 4 ? 0xd93838 : 0xffffff, 0xfaf6f0, doorNum, tierNum);
                } else {
                  const tall = tierNum === 2;
                  addDrinkBottle(
                    g,
                    px,
                    py,
                    rz,
                    tall ? 0.028 : 0.025,
                    tall ? 0.155 : 0.135,
                    0.045,
                    col,
                    tierNum === 3 && c % 2 === 1 ? 0xf5d027 : 0xffffff,
                    0xfaf6f0,
                    doorNum,
                    tierNum
                  );
                }
              } else {
                const col = door3Colors[tierIdx][c % 6];
                if (tierNum === 1) {
                  const capCol = [0xd62828, 0xf5c830, 0xf284a8, 0xf5c830, 0xf27c24, 0xffffff][c % 6];
                  addDrinkBottle(g, px, py, rz, 0.023, 0.115, 0.04, col, capCol, 0xf7d854, doorNum, tierNum);
                } else if (tierNum === 2 && c < 3) {
                  addDrinkCan(g, px, py, rz, 0.026, 0.125, col, 0xf7f2e8, doorNum, tierNum);
                } else if (tierNum === 2) {
                  addDrinkBottle(g, px, py, rz, 0.024, 0.125, 0.035, col, 0xffffff, 0xffffff, doorNum, tierNum);
                } else if (tierNum === 3 && c < 2) {
                  addDrinkCan(g, px, py, rz, 0.026, 0.145, col, 0xffffff, doorNum, tierNum);
                } else if (tierNum === 3) {
                  addDrinkBottle(g, px, py, rz, 0.026, 0.145, 0.055, col, 0xfaf6f0, 0xffffff, doorNum, tierNum);
                } else if (tierNum === 4) {
                  const isLong = c < 3;
                  addDrinkCan(g, px, py, rz, 0.027, isLong ? 0.175 : 0.125, col, 0xfaf6f0, doorNum, tierNum);
                } else {
                  addDrinkBottle(
                    g,
                    px,
                    py,
                    rz,
                    0.034,
                    0.18,
                    0.075,
                    col,
                    c < 2 ? 0xe5b828 : c < 4 ? 0x2a8c4a : 0xd96b43,
                    0xfaf6f0,
                    doorNum,
                    tierNum
                  );
                }
              }
            }
          }
        });
      });

      // 5. บานประตูกระจก 3 บานแบบบานพับเปิด-ปิดได้จริง
      const doorConfigs: Array<{
        door: K1DoorNumber;
        hingeX: number;
        dir: 1 | -1; // +1 = บานขยายไปทางขวาจากบานพับซ้าย, -1 = บานขยายไปทางซ้ายจากบานพับขวา
        openAngle: number;
      }> = [
        { door: 1, hingeX: -0.78, dir: 1, openAngle: -1.72 },
        { door: 2, hingeX: -0.255, dir: 1, openAngle: -1.62 },
        { door: 3, hingeX: 0.78, dir: -1, openAngle: 1.72 },
      ];

      const doorW = 0.505;
      const doorH = cavH + 0.02;
      const doorY = cavBottom + cavH / 2;
      const isMainK1 = String(it.code || '').toUpperCase() === 'K1';

      if (isMainK1) {
        k1FridgeDoorPivots.clear();
      }

      doorConfigs.forEach((cfgDoor) => {
        const pivot = new T.Group();
        pivot.position.set(cfgDoor.hingeX, doorY, D / 2 - 0.005);
        g.add(pivot);

        const cx = cfgDoor.dir * (doorW / 2);
        const frameT = 0.032;
        const frameD = 0.034;

        const tagDoor = (obj: THREE.Object3D) => {
          obj.userData.fridgeDoor = cfgDoor.door;
          obj.userData.isFridgeDoorMesh = true;
        };

        // กรอบประตูอลูมิเนียม 4 ด้าน
        tagDoor(box(pivot, doorW, frameT, frameD, frameChromeMat, cx, doorH / 2 - frameT / 2, 0));
        tagDoor(box(pivot, doorW, frameT, frameD, frameChromeMat, cx, -doorH / 2 + frameT / 2, 0));
        tagDoor(box(pivot, frameT, doorH, frameD, frameChromeMat, cfgDoor.dir * (frameT / 2), 0, 0));
        tagDoor(box(pivot, frameT, doorH, frameD, frameChromeMat, cfgDoor.dir * (doorW - frameT / 2), 0, 0));

        // กระจกใสบานประตู
        const pane = mesh(
          pivot,
          new T.BoxGeometry(doorW - frameT * 1.8, doorH - frameT * 1.8, 0.012),
          doorGlassMat,
          cx,
          0,
          0
        );
        pane.castShadow = false;
        pane.renderOrder = 4;
        tagDoor(pane);

        // มือจับประตูแนวตั้งที่ขอบด้านเปิด
        const handleX = cfgDoor.dir * (doorW - 0.045);
        tagDoor(cyl(pivot, 0.011, 0.44, handleMetalMat, handleX, 0.04, 0.052));
        tagDoor(cyl(pivot, 0.013, 0.14, mintTrimMat, handleX, 0.04, 0.052));
        for (const hy of [-0.15, 0.23]) {
          tagDoor(box(pivot, 0.016, 0.018, 0.042, handleMetalMat, handleX, hy, 0.028));
        }

        // ป้ายหมายเลขบานเล็กด้านบนกระจก (บาน 1 / บาน 2 / บาน 3)
        const badgeCv = document.createElement('canvas');
        badgeCv.width = 256;
        badgeCv.height = 96;
        const bctx = badgeCv.getContext('2d');
        if (bctx) {
          bctx.fillStyle = 'rgba(250,246,240,0.92)';
          bctx.beginPath();
          if (typeof bctx.roundRect === 'function') {
            bctx.roundRect(8, 8, 240, 80, 20);
          } else {
            bctx.rect(8, 8, 240, 80);
          }
          bctx.fill();
          bctx.lineWidth = 6;
          bctx.strokeStyle = '#5FB894';
          bctx.stroke();
          bctx.fillStyle = '#4a3a30';
          bctx.font = '700 42px Mali, sans-serif';
          bctx.textAlign = 'center';
          bctx.textBaseline = 'middle';
          bctx.fillText(`บาน ${cfgDoor.door}`, 128, 50);
        }
        const badgeTex = new T.CanvasTexture(badgeCv);
        const badgeMesh = mesh(
          pivot,
          new T.PlaneGeometry(0.18, 0.068),
          mat(0xffffff, { map: badgeTex, transparent: true, roughness: 0.3 }),
          cx,
          doorH / 2 - 0.1,
          0.022
        );
        badgeMesh.castShadow = false;
        tagDoor(badgeMesh);

        // ตั้งมุมเริ่มต้นตามสถานะปัจจุบันของประตู
        const initialAngle = k1FridgeDoorOpenState[cfgDoor.door] ? cfgDoor.openAngle : 0;
        pivot.rotation.y = initialAngle;

        if (isMainK1) {
          k1FridgeDoorPivots.set(cfgDoor.door, {
            door: cfgDoor.door,
            pivot,
            openAngle: cfgDoor.openAngle,
            currentAngle: initialAngle,
          });
        }
      });
    },
    counter(g) {
      for (const [w, d, x, z] of [
        [2.4, 0.7, 0, 0],
        [0.7, 1, -0.85, -0.8],
      ]) {
        box(g, w, 0.85, d, OAK, x, 0.43, z);
        box(g, w + 0.1, 0.08, d + 0.1, CR, x, 0.9, z);
      }
      for (let i = 0; i < 12; i++) box(g, 0.08, 0.7, 0.05, OR, -1.05 + i * 0.19, 0.43, 0.37);
      // จอคอมพิวเตอร์เคาเตอร์แคชเชียร์ พร้อมหน้าจอแสดง QR รับเงินพร้อมเพย์ (083-759-6411)
      const monitorBezel = box(g, 0.52, 0.34, 0.06, 0x2d2a2e, 0.4, 1.22, 0);
      monitorBezel.userData.isCounterPaymentScreen = true;
      const frontScreen = new T.Mesh(new T.PlaneGeometry(0.47, 0.295), counterScreenMat);
      frontScreen.position.set(0.4, 1.22, 0.032);
      frontScreen.userData.isCounterPaymentScreen = true;
      g.add(frontScreen);
      const backScreen = new T.Mesh(new T.PlaneGeometry(0.47, 0.295), counterScreenMat);
      backScreen.position.set(0.4, 1.22, -0.032);
      backScreen.rotation.y = Math.PI;
      backScreen.userData.isCounterPaymentScreen = true;
      g.add(backScreen);
      box(g, 0.06, 0.15, 0.06, 0x2d2a2e, 0.4, 1.0, 0);
      box(g, 0.18, 0.025, 0.14, 0x2d2a2e, 0.4, 0.945, 0);
      box(g, 0.14, 0.1, 0.2, DK, -0.05, 1, 0.1);
      box(g, 0.22, 0.28, 0.03, 0xffffff, -0.4, 1.08, 0.15);
      box(g, 0.12, 0.12, 0.01, DK, -0.4, 1.1, 0.17);
      box(g, 0.24, 0.14, 0.18, 0xa9c8f5, 0.9, 1, 0.05);
      box(g, 0.4, 0.18, 0.3, OR, -0.85, 1.02, -0.9);
      cyl(g, 0.1, 0.16, OR, -0.85, 1.02, 0);
      ball(g, 0.15, MI, -0.85, 1.22, 0);
    },
    candy(g) {
      for (let l = 0; l < 2; l++) {
        box(g, 1.6, 0.05, 0.4, OAK, 0, 0.2 + l * 0.3, -l * 0.08);
        for (let i = 0; i < 7; i++) {
          cyl(
            g,
            0.09,
            0.17,
            [0xf6a5b8, 0xffd86b, 0x8fd6c0, 0xf4a261][(i + l) % 4],
            -0.66 + i * 0.22,
            0.32 + l * 0.3,
            -l * 0.08
          );
        }
      }
      for (const x of [-0.82, 0.82]) box(g, 0.05, 0.65, 0.4, DK, x, 0.33, 0);
    },
    liquor(g) {
      box(g, 1.4, 2.1, 0.08, DK, 0, 1.05, -0.22);
      for (const x of [-0.7, 0.7]) box(g, 0.08, 2.1, 0.5, DK, x, 1.05, 0);
      box(g, 1.3, 0.04, 0.04, bulb, 0, 2, -0.15);
      for (let l = 0; l < 4; l++) {
        box(g, 1.4, 0.05, 0.5, DK, 0, 0.2 + l * 0.5, 0);
        for (let i = 0; i < 6; i++) {
          const c = [0x4c8c5a, 0x7a4a2a, 0xd69a3a, 0xcfe8ee][(i + l) % 4];
          const h = i % 2 ? 0.22 : 0.3;
          const x = -0.53 + i * 0.21;
          const y = 0.22 + l * 0.5;
          cyl(g, 0.07, h, c, x, y + h / 2, 0);
          cyl(g, 0.025, 0.1, c, x, y + h + 0.05, 0);
        }
      }
    },
    medicine(g) {
      const medWhite = 0xfafbf9;
      const medFrame = 0xe7eeea;
      const medGreen = 0x3b9b76;
      const medMint = 0x72c5a3;
      const medGlass = mat(0xe6f8f4, { transparent: true, opacity: 0.22, depthWrite: false });

      // ฐานตู้เก็บสต็อกยาด้านล่าง (ความกว้าง 1.42m x ลึก 0.60m ต่อชิดเคาเตอร์ตัวแอลและเชลฟ์ขายของ)
      box(g, 1.42, 0.06, 0.58, 0xd3dfd9, 0, 0.03, 0);
      box(g, 1.42, 0.48, 0.6, medWhite, 0, 0.3, 0);
      // บานตู้บานเลื่อนด้านล่าง 2 บาน + มือจับสีเขียวมิ้นต์
      box(g, 0.66, 0.4, 0.03, 0xf2f6f4, -0.34, 0.3, 0.3);
      box(g, 0.66, 0.4, 0.03, 0xf2f6f4, 0.34, 0.3, 0.3);
      box(g, 0.03, 0.16, 0.04, medMint, -0.06, 0.32, 0.32);
      box(g, 0.03, 0.16, 0.04, medMint, 0.06, 0.32, 0.32);
      // ท็อปขั้นกลางสีเขียวมิ้นต์อ่อน
      box(g, 1.44, 0.04, 0.62, medMint, 0, 0.55, 0);

      // โครงตู้กระจกด้านบน (สูง 0.57 .. 1.67m)
      box(g, 1.42, 1.12, 0.05, medWhite, 0, 1.12, -0.28);
      for (const sx of [-0.69, 0.69]) {
        box(g, 0.05, 1.12, 0.58, medFrame, sx, 1.12, 0);
      }
      box(g, 1.42, 0.05, 0.58, medFrame, 0, 1.68, 0);
      // แถบไฟ LED ด้านบนในตู้ยา
      box(g, 1.28, 0.03, 0.05, bulb, 0, 1.64, 0.02);

      // ชั้นวางยา 4 ชั้นภายในตู้กระจก (l=0 ล่างสุด -> l=3 บนสุด)
      const tierYs = [0.59, 0.86, 1.13, 1.4];
      for (let l = 0; l < 4; l++) {
        const y = tierYs[l];
        if (l > 0) {
          box(g, 1.34, 0.025, 0.5, medFrame, 0, y, -0.02);
        }
        if (l === 3) {
          // ชั้น 1 (บนสุด): กล่องยาพาราเซตามอล / ยาลดไข้แก้ปวด
          const boxCols = [0x3b82c4, 0x4ca97e, 0xe87b59, 0x5ca7d8, 0xf2b84b, 0x3b82c4, 0x4ca97e];
          for (let i = 0; i < 7; i++) {
            const px = -0.54 + i * 0.18;
            box(g, 0.13, 0.15, 0.12, 0xffffff, px, y + 0.09, 0.02);
            box(g, 0.132, 0.045, 0.124, boxCols[i], px, y + 0.135, 0.02);
            box(g, 0.11, 0.12, 0.1, 0xf8faf9, px, y + 0.075, -0.14);
          }
        } else if (l === 2) {
          // ชั้น 2: ยาน้ำเชื่อมแก้ไอ & ยาธาตุน้ำขาว
          const bCols = [0x8c4a27, 0xffffff, 0x9c552c, 0x499b76, 0x8c4a27, 0xffffff, 0x5d8fc4, 0x8c4a27];
          for (let i = 0; i < 8; i++) {
            const px = -0.56 + i * 0.16;
            const c = bCols[i];
            cyl(g, 0.042, 0.15, c, px, y + 0.09, 0.04);
            cyl(g, 0.024, 0.04, 0xffffff, px, y + 0.18, 0.04);
            cyl(g, 0.04, 0.14, c, px, y + 0.085, -0.12);
          }
        } else if (l === 1) {
          // ชั้น 3: ยาดม ยาหม่อง & น้ำมันเหลือง
          const balmCols = [0x4ca97e, 0xf2cb4f, 0xffffff, 0x62b788, 0xf2cb4f, 0x4ca97e, 0xe88b5a, 0x62b788];
          for (let i = 0; i < 8; i++) {
            const px = -0.56 + i * 0.16;
            if (i % 2 === 0) {
              // หลอดยาดม
              cyl(g, 0.022, 0.11, 0xffffff, px, y + 0.07, 0.06);
              cyl(g, 0.023, 0.038, balmCols[i], px, y + 0.11, 0.06);
            } else {
              // กระปุกยาหม่อง
              cyl(g, 0.045, 0.075, balmCols[i], px, y + 0.055, 0.05);
              cyl(g, 0.046, 0.022, 0xffffff, px, y + 0.098, 0.05);
            }
            box(g, 0.11, 0.12, 0.09, 0xf4f8f6, px, y + 0.075, -0.13);
          }
        } else {
          // ชั้น 4 (ล่างสุดในตู้กระจก): พลาสเตอร์ปิดแผล แอลกอฮอล์ล้างแผล & ผงเกลือแร่
          for (let i = 0; i < 4; i++) {
            const px = -0.52 + i * 0.17;
            box(g, 0.13, 0.16, 0.11, i % 2 === 0 ? 0xf5d6c6 : 0xffffff, px, y + 0.09, 0.04);
            box(g, 0.06, 0.018, 0.114, 0xd94848, px, y + 0.11, 0.04);
            box(g, 0.018, 0.06, 0.114, 0xd94848, px, y + 0.11, 0.04);
          }
          for (let i = 0; i < 3; i++) {
            const px = 0.22 + i * 0.16;
            cyl(g, 0.045, 0.16, 0x56a3e0, px, y + 0.09, 0.04);
            cyl(g, 0.026, 0.036, 0xffffff, px, y + 0.18, 0.04);
          }
        }
      }

      // บานกระจกเลื่อนด้านหน้า 2 บาน + รางจับอะลูมิเนียม
      box(g, 0.67, 1.06, 0.02, medGlass, -0.33, 1.12, 0.275);
      box(g, 0.67, 1.06, 0.02, medGlass, 0.33, 1.12, 0.295);
      box(g, 0.022, 0.2, 0.028, 0xbecbc5, -0.6, 1.08, 0.29);
      box(g, 0.022, 0.2, 0.028, 0xbecbc5, 0.6, 1.08, 0.31);

      // ป้ายหัวตู้ขายยาสีเขียวสะอาดพร้อมข้อความ "โซนขายยาสามัญ · MED1" ชัดเจนมองเห็นได้ง่ายจากทั่วร้าน
      box(g, 1.44, 0.28, 0.54, medGreen, 0, 1.84, 0);

      const medSignScale = isMobileOrTablet ? 0.55 : 0.75;
      const medSignCv = document.createElement('canvas');
      medSignCv.width = Math.round(640 * medSignScale);
      medSignCv.height = Math.round(128 * medSignScale);
      const mctx = medSignCv.getContext('2d');
      const medSignTex = new T.CanvasTexture(medSignCv);
      medSignTex.anisotropy = maxTexAniso;
      const drawMedSign = () => {
        if (!mctx) return;
        mctx.save();
        mctx.scale(medSignScale, medSignScale);
        mctx.fillStyle = '#24875f';
        mctx.fillRect(0, 0, 640, 128);
        mctx.strokeStyle = 'rgba(255,255,255,0.85)';
        mctx.lineWidth = 6;
        mctx.strokeRect(8, 8, 624, 112);

        // กล่องสัญลักษณ์กากบาทสีขาว-เขียวด้านซ้าย
        mctx.fillStyle = '#ffffff';
        mctx.fillRect(28, 26, 76, 76);
        mctx.fillStyle = '#1f8a5b';
        mctx.fillRect(57, 38, 18, 52);
        mctx.fillRect(40, 55, 52, 18);

        // ข้อความป้ายชัดเจน
        mctx.fillStyle = '#ffffff';
        mctx.font = '700 44px Mali, sans-serif';
        mctx.textAlign = 'left';
        mctx.textBaseline = 'middle';
        mctx.fillText('โซนขายยาสามัญ', 124, 52, 488);
        mctx.fillStyle = '#d9fff0';
        mctx.font = '700 26px Mali, sans-serif';
        mctx.fillText('MED1 · ตู้ยาสามัญประจำบ้าน', 124, 94, 488);
        mctx.restore();
        medSignTex.needsUpdate = true;
      };
      drawMedSign();
      if (document.fonts) document.fonts.load('700 44px Mali').then(drawMedSign, drawMedSign);

      const medSignMat = mat(0xffffff, {
        map: medSignTex,
        emissive: 0x1d6b4c,
        emissiveIntensity: 0.22,
        roughness: 0.4,
        metalness: 0.02,
      });
      const medFrontSign = new T.Mesh(new T.PlaneGeometry(1.38, 0.25), medSignMat);
      medFrontSign.position.set(0, 1.84, 0.275);
      g.add(medFrontSign);
      const medBackSign = new T.Mesh(new T.PlaneGeometry(1.38, 0.25), medSignMat);
      medBackSign.position.set(0, 1.84, -0.275);
      medBackSign.rotation.y = Math.PI;
      g.add(medBackSign);
    },
    chest(g, it) {
      box(g, 1.6, 0.75, 0.85, 0xffffff, 0, 0.4, 0);
      box(g, 1.66, 0.1, 0.9, MI, 0, 0.82, 0);
      for (let i = 0; i < 10; i++) {
        const x = -0.58 + (i % 5) * 0.29;
        const z = i < 5 ? -0.2 : 0.18;
        if (String(it.name).includes('ไอศ')) {
          box(g, 0.13, 0.09, 0.26, [0xf6a5b8, 0x8b5a3c, 0xfff1c9, 0x8fd6c0, 0xc7b0ea][i % 5], x, 0.91, z);
          box(g, 0.04, 0.05, 0.12, OAK, x, 0.91, z + 0.17);
        } else if (i % 3 === 0) {
          box(g, 0.24, 0.1, 0.28, 0xd9534f, x, 0.9, z);
          box(g, 0.18, 0.02, 0.06, 0xffffff, x, 0.96, z);
        } else if (i % 3 === 1) {
          ball(g, 0.11, 0x57a84a, x, 0.91, z);
        } else {
          box(g, 0.24, 0.1, 0.28, 0xa9c8f5, x, 0.9, z);
          ball(g, 0.07, 0xf4845f, x, 0.96, z).scale.set(1.5, 0.6, 1);
        }
      }
      if (String(it.name).includes('ไอศ')) {
        cyl(g, 0.16, 0.45, 0xd9a05b, 0, 1.3, -0.35, 0.02);
        ball(g, 0.18, 0xf6a5b8, 0, 1.6, -0.35);
        ball(g, 0.14, 0xfff1c9, 0, 1.83, -0.35);
      }
      box(g, 1.5, 0.03, 0.78, glass, 0, 1.02, 0);
      box(g, 1, 0.1, 0.02, OR, 0, 0.45, 0.44);
    },
    plant(g) {
      cyl(g, 0.28, 0.45, OR, 0, 0.23, 0, 0.2);
      cyl(g, 0.03, 0.5, DK, 0, 0.65, 0);
      for (let i = 0; i < 9; i++) {
        ball(g, 0.2, i % 2 ? MI : 0x3f9672, Math.sin(i * 2.4) * 0.25, 0.75 + i * 0.07, Math.cos(i * 2.4) * 0.25).scale.y =
          0.55;
      }
    },
    baskets(g) {
      for (let i = 0; i < 5; i++) box(g, 0.55, 0.16, 0.4, i % 2 ? MI : OR, 0, 0.1 + i * 0.14, 0);
      box(g, 0.4, 0.04, 0.04, DK, 0, 0.85, 0);
    },
    futureboard(g, it) {
      // โครงชั้นวางฟิวเจอร์บอร์ดแบบช่องเสียบแนวตั้ง
      box(g, 1.32, 0.14, 0.64, OAK, 0, 0.07, 0);
      for (const x of [-0.63, 0.63]) box(g, 0.06, 1.56, 0.6, OAK, x, 0.84, 0);
      box(g, 1.28, 1.48, 0.05, 0xcfa982, 0, 0.82, -0.28);
      for (const y of [0.46, 1.04]) {
        box(g, 1.32, 0.055, 0.04, it.color || MI, 0, y, 0.28);
      }
      // แผ่นฟิวเจอร์บอร์ดหลากสีเรียงในช่อง
      const boardColors = [
        0xffffff,
        0xffd84d,
        0xf692b0,
        0x5db7f5,
        0x5fb894,
        0xf48c42,
        0xe5484d,
        0xa88be0,
        0x333840,
      ];
      for (let i = 0; i < boardColors.length; i++) {
        const bx = -0.52 + i * 0.13;
        const sheet = box(g, 0.045, 1.42, 0.46, boardColors[i], bx, 0.85, -0.02);
        sheet.rotation.x = -0.06;
        if (i > 0 && i % 3 === 0) {
          box(g, 0.025, 1.12, 0.52, OAK, bx - 0.065, 0.66, 0);
        }
      }
    },
    creamrack(g, it) {
      // เชลล์ตะแกรงขายครีมซองขนาดเล็ก (วางติดกระจกด้านใน ช่วงระหว่างตู้ไอศกรีม)
      const frameMat = mat(0xf4f7fa, { roughness: 0.34, metalness: 0.42 });
      const wireMat = mat(0xe6ecf2, { roughness: 0.32, metalness: 0.55 });
      const hookMat = mat(0xd2dae2, { roughness: 0.2, metalness: 0.85 });
      const footMat = mat(0x3a3e44, { roughness: 0.88, metalness: 0.05 });
      const capMat = mat(0xffffff, { roughness: 0.28, metalness: 0.05 });
      const labelWhite = mat(0xfffdfd, { roughness: 0.42, metalness: 0.02 });
      const accentPink = mat(0xf58ca8, { roughness: 0.4, metalness: 0.05 });

      const W = 0.92;
      const H = 1.48;
      const backZ = -0.1;

      // 1. ขาตั้งรูปตัว L และปุ่มยางกันลื่นวางชิดพื้น (y = 0)
      for (const sx of [-1, 1]) {
        const px = sx * (W / 2 - 0.02);
        // ฐานขาแนวนอน
        box(g, 0.036, 0.032, 0.28, frameMat, px, 0.032, 0.01);
        // ปุ่มยางกันลื่นหน้า-หลัง
        cyl(g, 0.022, 0.018, footMat, px, 0.009, -0.11);
        cyl(g, 0.022, 0.018, footMat, px, 0.009, 0.13);
        // เสาตั้งด้านข้างซ้าย-ขวา
        cyl(g, 0.018, H, frameMat, px, H / 2 + 0.02, backZ);
        // ตัวค้ำเอียงเชื่อมฐานกับเสา
        const brace = box(g, 0.022, 0.16, 0.022, frameMat, px, 0.11, -0.02);
        brace.rotation.x = -0.62;
      }
      // คานล่าง-บนและกรอบล้อมแผงตะแกรง
      box(g, W, 0.03, 0.03, frameMat, 0, 0.25, backZ);
      box(g, W, 0.032, 0.032, frameMat, 0, H + 0.01, backZ);
      box(g, W - 0.04, 0.024, 0.024, frameMat, 0, 0.045, backZ);

      // 2. แผงตะแกรงเหล็กแนวตั้งและแนวนอน (ให้แสงลอดผ่านกระจกได้สมจริง)
      const gridBottom = 0.27;
      const gridTop = H - 0.02;
      const gridH = gridTop - gridBottom;
      const gridY = (gridBottom + gridTop) / 2;
      const vCols = 11;
      for (let c = 0; c < vCols; c++) {
        const vx = -0.4 + (c * 0.8) / (vCols - 1);
        box(g, 0.008, gridH, 0.008, wireMat, vx, gridY, backZ);
      }
      const hRows = 13;
      for (let r = 0; r < hRows; r++) {
        const hy = gridBottom + (r * gridH) / (hRows - 1);
        box(g, 0.84, 0.008, 0.008, wireMat, 0, hy, backZ);
      }

      // 3. ป้ายหัวเชลล์ขนาดเล็กด้านบน ("ครีมซอง")
      const creamSignScale = isMobileOrTablet ? 0.55 : 0.75;
      const signCv = document.createElement('canvas');
      signCv.width = Math.round(512 * creamSignScale);
      signCv.height = Math.round(112 * creamSignScale);
      const sctx = signCv.getContext('2d');
      const signTex = new T.CanvasTexture(signCv);
      signTex.anisotropy = maxTexAniso;
      const drawCreamSign = () => {
        if (!sctx) return;
        sctx.save();
        sctx.scale(creamSignScale, creamSignScale);
        const grad = sctx.createLinearGradient(0, 0, 512, 0);
        grad.addColorStop(0, '#ff8fb1');
        grad.addColorStop(0.5, '#f7a58c');
        grad.addColorStop(1, '#6ec9a8');
        sctx.fillStyle = grad;
        sctx.fillRect(0, 0, 512, 112);
        sctx.strokeStyle = 'rgba(255,255,255,0.65)';
        sctx.lineWidth = 6;
        sctx.strokeRect(8, 8, 496, 96);
        sctx.fillStyle = '#ffffff';
        sctx.font = '700 44px Mali, sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText('✨ ครีมซอง สกินแคร์ ✨', 256, 58, 470);
        sctx.restore();
        signTex.needsUpdate = true;
      };
      drawCreamSign();
      if (document.fonts) document.fonts.load('700 44px Mali').then(drawCreamSign, drawCreamSign);
      const headerSignMat = mat(0xffffff, { map: signTex, roughness: 0.45, metalness: 0.02 });
      box(g, W - 0.04, 0.16, 0.024, accentPink, 0, H + 0.1, backZ);
      const frontSign = new T.Mesh(new T.PlaneGeometry(W - 0.07, 0.14), headerSignMat);
      frontSign.position.set(0, H + 0.1, backZ + 0.014);
      g.add(frontSign);
      const backSign = new T.Mesh(new T.PlaneGeometry(W - 0.07, 0.14), headerSignMat);
      backSign.position.set(0, H + 0.1, backZ - 0.014);
      backSign.rotation.y = Math.PI;
      g.add(backSign);

      // 4. ฮุคเหล็กแขวน + ครีมซองหลากสีพร้อมฝาจุกเกลียว 4 แถว x 6 คอลัมน์
      const rowColors: number[][] = [
        // แถว 1 (บนสุด): เซรั่มวิตซี / มะเขือเทศ / ว่านหางจระเข้ / คอลลาเจน / ไฮยา
        [0xff9a3c, 0xf05c64, 0x54c78c, 0xf78fb3, 0xffd859, 0x62bff5],
        // แถว 2: กันแดด / ซีซี / บีบีครีม / โทนอัพ
        [0xffb84d, 0xf0cca5, 0xc39ef0, 0xf599b2, 0x58c6e8, 0xffa782],
        // แถว 3: เจลแต้มสิว / เซรั่มลดรอย / เคลียร์สิว
        [0x3fb883, 0x72d6b5, 0x4b8ee6, 0xcdeee6, 0xa584e0, 0xf27b70],
        // แถว 4: มาส์กหน้า / สครับ / เจลบำรุงผิว
        [0xffb0c4, 0xf5c85b, 0x7ad07a, 0xb57edc, 0xd8ecff, 0xffad82],
      ];
      const rowY = [1.29, 1.01, 0.73, 0.45];

      for (let r = 0; r < rowY.length; r++) {
        const yHook = rowY[r];
        const palette = rowColors[r];
        for (let c = 0; c < 6; c++) {
          const x = -0.35 + c * 0.14;
          const color = palette[c % palette.length];
          const sachetMat = mat(color, { roughness: 0.26, metalness: 0.08 });

          // แกนฮุคเหล็กยื่นออกจากตะแกรง + ปลายงอนกันหลุด
          const hookPin = cyl(g, 0.0055, 0.15, hookMat, x, yHook, backZ + 0.075);
          hookPin.rotation.x = Math.PI / 2;
          box(g, 0.011, 0.028, 0.011, hookMat, x, yHook + 0.01, backZ + 0.152);
          // แป้นเกี่ยวหลังตะแกรง
          box(g, 0.028, 0.036, 0.012, hookMat, x, yHook - 0.006, backZ + 0.006);

          // แขวนครีมซองซ้อน 3 ซองต่อฮุค (หน้าสุดชัดเจน + 2 ซองซ้อนด้านหลัง)
          for (let s = 0; s < 3; s++) {
            const sz = backZ + 0.036 + s * 0.034;
            const sy = yHook - 0.086;
            // ตัวซองครีม (สี่เหลี่ยมบางมุมมน)
            box(g, 0.104, 0.152, 0.018, sachetMat, x, sy, sz);
            // ขอบซีลบน-ล่างของซอง
            box(g, 0.106, 0.012, 0.008, sachetMat, x, sy + 0.078, sz);
            box(g, 0.106, 0.01, 0.008, sachetMat, x, sy - 0.078, sz);
            // ฝาจุกเกลียวสีขาวด้านบนซอง (เอกลักษณ์ครีมซองไทย)
            const capOffsetX = (c + r) % 2 === 0 ? 0.022 : 0;
            cyl(g, 0.009, 0.018, capMat, x + capOffsetX, sy + 0.091, sz, 0.011);
            // ลายแถบฉลากและวงกลมไอคอนด้านหน้าเฉพาะซองหน้าสุด
            if (s === 2) {
              box(g, 0.084, 0.044, 0.004, labelWhite, x, sy + 0.016, sz + 0.01);
              cyl(g, 0.016, 0.004, it.color || MI, x, sy - 0.032, sz + 0.01).rotation.x = Math.PI / 2;
            }
          }
        }
      }

      // 5. ตะกร้าตะแกรงด้านล่างวางซองมาส์กหน้าและกล่องครีมเล็ก
      const bY = 0.15;
      box(g, W - 0.08, 0.014, 0.18, wireMat, 0, bY - 0.05, 0.02);
      // ขอบตะกร้าหน้า-ข้าง
      box(g, W - 0.06, 0.012, 0.012, frameMat, 0, bY + 0.04, 0.11);
      box(g, W - 0.06, 0.01, 0.01, wireMat, 0, bY - 0.005, 0.11);
      for (const sx of [-1, 1]) {
        box(g, 0.012, 0.095, 0.2, frameMat, sx * (W / 2 - 0.04), bY, 0.01);
      }
      for (let i = 0; i < 9; i++) {
        box(g, 0.007, 0.09, 0.007, wireMat, -0.38 + i * 0.095, bY - 0.005, 0.11);
      }
      // ซองมาส์กและกล่องสกินแคร์ขนาดเล็กในตะกร้าล่าง
      const basketColors = [0xffb6c9, 0x8fd6c0, 0xffe07a, 0xa8c8f5, 0xf7a47c, 0xc9aef2, 0xffd1dc];
      for (let i = 0; i < 7; i++) {
        const bx = -0.33 + i * 0.11;
        const pack = box(
          g,
          0.082,
          0.11,
          0.036,
          mat(basketColors[i % basketColors.length], { roughness: 0.32 }),
          bx,
          bY + 0.01,
          0.02
        );
        pack.rotation.x = -0.14;
      }
    },
  };

  const F = (
    type: keyof typeof NAMES,
    x: number,
    z: number,
    rot = 0,
    code = '',
    name = '',
    color = '#5FB894'
  ): ShopItem => ({
    id: Math.random().toString(36).slice(2),
    type,
    x,
    z,
    rot,
    sx: 1,
    sz: 1,
    code,
    name,
    color,
  });

  const layout = (): ShopItem[] => {
    const H = Math.PI / 2;
    const a: ShopItem[] = [];
    const put = (
      t: keyof typeof NAMES,
      x: number,
      z: number,
      rot: number,
      sx: number,
      c: string,
      n: string
    ) => {
      const o = F(t, x, z, rot, c, n, '#D8B899');
      o.sx = sx;
      a.push(o);
    };
    const row = (
      c: string,
      n: number,
      x: number,
      z: number,
      dx: number,
      dz: number,
      rot: number,
      sx: number,
      name: string,
      k = 1
    ) => {
      for (let i = 0; i < n; i++) put('shelf', x + dx * i, z + dz * i, rot, sx, c + (i + k), name);
    };
    row('A', 3, -10.55, -3.2, 0, 2.7, H, 1.2, 'ฝั่งซ้าย');
    row('B', 2, -9.7, -6.6, 2, 0, 0, 1, 'ผนังหลัง');
    row('B', 4, -1.7, -6.6, 2, 0, 0, 1, 'ผนังหลัง', 5);
    [-8.2, -5.7, -3.2, -0.7, 1.8].forEach((x, i) => {
      const c = 'CDEFG'[i];
      const n = i < 3 ? 3 : 2;
      row(c, n, x - 0.31, -3.45, 0, 2.5, -H, 1.25, 'แถวกลาง');
      row(c, n, x + 0.31, -3.45, 0, 2.5, H, 1.25, 'แถวกลาง', n + 1);
    });
    row('H', 2, 5.55, -3.3, 0, 2.8, -H, 1.4, 'ติดผนังกั้น');
    put('futureboard', 5.52, -5.55, -H, 1, 'H3', 'ชั้นวางฟิวเจอร์บอร์ด');
    row('M', 2, 7.4, -6.6, 2.2, 0, 0, 1.1, 'ห้อง 2 ผนังหลัง');
    row('N', 3, 8.19, -3.45, 0, 2.5, -H, 1.25, 'ห้อง 2 แถวกลาง');
    row('N', 3, 8.81, -3.45, 0, 2.5, H, 1.25, 'ห้อง 2 แถวกลาง', 4);
    row('Q', 3, 6.45, -3.45, 0, 2.5, H, 1.25, 'สินค้า 20 บาทขึ้นไป');
    row('P', 3, 10.55, -3.45, 0, 2.5, -H, 1.25, 'ห้อง 2 ฝั่งขวา');
    [1.35, 3.05, 4.75].forEach((x, i) => put('liquor', x, 4.68, 2 * H, 1.2, 'L' + (i + 1), 'เครื่องดื่มแอลกอฮอล์'));
    [-9.95, -8.2, -6.45].forEach((x, i) => put('shelf', x, 4.65, 2 * H, 0.85, 'MK' + (i + 1), 'นม'));
    put('counter', -0.8, 3, -H, 1, '', '');
    put('medicine', 5.55, 2.45, -H, 1.45, 'MED1', 'ตู้ขายยาสามัญประจำบ้าน');
    put('candy', -1.45, 3, -H, 1, '', '');
    put('plant', -10.4, 3.9, 0, 1, '', '');
    put('fridge', -9.45, 5.6, 0, 1.4, 'K1', 'ตู้แช่เครื่องดื่ม');
    put('shelf', -7.08, 5.5, 0, 0.92, 'K2', 'น้ำอัดลมขวด โซดา เฮลซ์บลูบอย น้ำหวาน');
    for (let i = 0; i < 4; i++) put('chest', -1.9 + i * 1.9, 5.7, 0, 1.1, '', 'ตู้แช่ของสด');
    put('creamrack', -1.95, 4.74, 2 * H, 1, 'CR1', 'เชลล์ตะแกรงครีมซอง');
    return a;
  };

  interface ShopData {
    v: number;
    base: string;
    items: ShopItem[];
    products: ShopProduct[];
  }

  let data: ShopData = {
    v: 6,
    base: '',
    items: layout(),
    products: [
      {
        id: 'prod-ingon-soap',
        name: 'สบู่ก้อนอิงอร (ทุกสูตร)',
        size: '160 กรัม',
        price: 35,
        zone: 'A1',
        shelf_level: 2,
        barcode: '',
        image_url: '',
      },
    ],
  };

  try {
    const s = JSON.parse(localStorage.getItem('kookkik') || 'null');
    if (s && s.items) data = s;
  } catch {
    // ignore
  }
  if (data.v === 4) {
    data.items = data.items
      .filter((i) => i.code !== 'B3' && i.code !== 'B4' && i.type !== 'liquor')
      .concat(layout().filter((i) => i.type === 'liquor'));
    data.v = 5;
  }
  if (data.v === 5) {
    data.items.push(...layout().filter((i) => String(i.code).startsWith('MK')));
    data.items.forEach((i) => {
      if (i.type === 'plant' && i.z === 4.4) i.z = 3.9;
    });
    data.v = 6;
  }
  if (data.v !== 6) {
    data.v = 6;
    data.items = layout();
  }
  data.items.forEach((i) => {
    if (/^A[1-3]$/.test(i.code) && i.name === 'ฝั่งซ้าย') i.name = 'น้ำอัดลม';
  });
  data.items.forEach((i) => {
    if (/^H\d/.test(i.code) && i.name === 'ติดผนังกั้น') i.name = 'เครื่องเขียน';
    if (/^C[1-3]$/.test(i.code) && i.name === 'แถวกลาง') {
      i.name = 'เครื่องดื่มชูกำลัง น้ำหวาน เครื่องดื่มต่างๆ';
    }
    if (i.code === 'C4' && (i.name === 'แถวกลาง' || i.name === 'ปลากระป๋อง คนอร์ รสดี ผงชูรส น้ำตาลทราย')) {
      i.name = 'น้ำมันพืช กะทิ แป้งทำขนม ถั่วลิสง น้ำตาลกรวด น้ำซุป';
    }
    if (i.code === 'C5' && i.name === 'แถวกลาง') i.name = 'น้ำจิ้มสุกี้ ซอสปรุงรส น้ำปลา ปลาร้า';
    if (
      i.code === 'C6' &&
      (i.name === 'แถวกลาง' || i.name === 'น้ำมันพืช กะทิ แป้งทำขนม ถั่วลิสง น้ำตาลกรวด น้ำซุป')
    ) {
      i.name = 'ปลากระป๋อง คนอร์ รสดี ผงชูรส น้ำตาลทราย';
    }
    if (/^D[1-3]$/.test(i.code) && i.name === 'แถวกลาง') i.name = 'เส้นหมี่ วุ้นเส้นแห้ง มาม่าแบบลัง';
    if (/^(E[1-3]|D[4-6])$/.test(i.code) && i.name === 'แถวกลาง') i.name = 'ขนมห่อ';
    if (i.code === 'E4' && i.name === 'แถวกลาง') i.name = 'กาแฟห่อใหญ่ ไมโล โอวัลติน อาหารแมว น้ำยาทำความสะอาด';
    if (i.code === 'E5' && i.name === 'แถวกลาง') i.name = 'นมผง ซีรีแล็ค กาแฟซอง ซันไลต์';
    if (i.code === 'E6' && i.name === 'แถวกลาง') i.name = 'มาม่าคัพ โจ๊กคัพ มาม่าซอง กระดาษทิชชู่';
    if (i.code === 'F1' && i.name === 'แถวกลาง') i.name = 'แปรงสีฟัน ยาสีฟัน ล้างหน้า ผ้าอนามัย';
    if (i.code === 'F2' && i.name === 'แถวกลาง') i.name = 'โรลออน ครีมทาผิว ครีมอาบน้ำ สบู่ ผ้าอนามัย';
    if (i.code === 'F3' && i.name === 'แถวกลาง') i.name = 'แพมเพิสเด็กและผู้ใหญ่';
    if (i.code === 'F4' && i.name === 'แถวกลาง') i.name = 'แป้งเด็ก แป้งเย็น แป้งฝุ่น';
    if (i.code === 'G1' && i.name === 'แถวกลาง') i.name = 'ครีมย้อมผม';
    if (i.code === 'G2' && i.name === 'แถวกลาง') i.name = 'แชมพูและครีมนวด';
    if (i.code === 'G3' && i.name === 'แถวกลาง') i.name = 'อุปกรณ์เครื่องเขียน';
    if (i.code === 'G4' && i.name === 'แถวกลาง') i.name = 'ถุงเท้านักเรียน';
    if ((i.code === 'B1' || i.code === 'B2') && i.name === 'ผนังหลัง') {
      i.name = 'เครื่องใช้ไฟฟ้า (พัดลม หม้อหุงข้าว กระติกน้ำ หม้อไฟฟ้า)';
    }
    if (i.code === 'B5' && i.name === 'ผนังหลัง') i.name = 'ผงซักฟอก';
    if (i.code === 'B6' && i.name === 'ผนังหลัง') i.name = 'น้ำยาปรับผ้านุ่ม';
    if ((i.code === 'B7' || i.code === 'B8') && i.name === 'ผนังหลัง') {
      i.name = 'ผ้านวม ผ้าเช็ดตัว และผ้าต่างๆ';
    }
  });
  data.items.forEach((i) => {
    if (/^[MNP]\d/.test(i.code) && String(i.name).startsWith('ห้อง 2')) i.name = 'สินค้า 20 บาทขึ้นไป';
  });
  if (!data.items.some((i) => i.type === 'chest' && String(i.name).includes('ไอศ'))) {
    const f = data.items.filter((i) => i.type === 'chest').sort((a, b) => a.x - b.x)[0];
    if (f) f.name = 'ตู้แช่ไอศกรีม';
  }
  if (!data.items.some((i) => /^Q\d/.test(i.code))) {
    data.items.forEach((i) => {
      if (/^N\d/.test(i.code) && (i.x === 7.89 || i.x === 8.51)) i.x += 0.3;
    });
    data.items.push(...layout().filter((i) => /^Q\d/.test(i.code)));
  }
  if (!data.items.some((i) => i.type === 'futureboard')) {
    data.items.push(...layout().filter((i) => i.type === 'futureboard'));
  }
  if (!data.items.some((i) => i.type === 'creamrack')) {
    data.items.push(...layout().filter((i) => i.type === 'creamrack'));
  }
  if (!data.items.some((i) => i.type === 'medicine' || String(i.code || '').toUpperCase() === 'MED1')) {
    data.items.push(...layout().filter((i) => i.type === 'medicine'));
  } else {
    data.items.forEach((i) => {
      if (i.type === 'medicine' || String(i.code || '').toUpperCase() === 'MED1') {
        i.type = 'medicine';
        i.code = 'MED1';
        if (!i.name) i.name = 'ตู้ขายยาสามัญประจำบ้าน';
        const isOldSpot = Math.abs(i.x - -0.8) < 0.25 && Math.abs(i.z - 1.08) < 0.25;
        const isOutOfBounds =
          !Number.isFinite(i.x) ||
          !Number.isFinite(i.z) ||
          i.x < -10.8 ||
          i.x > 5.85 ||
          i.z < -6.8 ||
          i.z > 4.85;
        if (isOldSpot || isOutOfBounds) {
          i.x = 5.55;
          i.z = 2.45;
          i.rot = -Math.PI / 2;
          i.sx = 1.45;
          i.sz = 1;
        }
      }
    });
  }
  if (!data.items.some((i) => String(i.code || '').toUpperCase() === 'K2')) {
    data.items.forEach((i) => {
      if (String(i.code || '').toUpperCase() === 'K1' && Math.abs(i.x - -7) < 0.25) {
        i.x = -9.45;
      }
    });
    data.items.push(...layout().filter((i) => i.code === 'K2'));
  }

  const seeded = ensureStarterProducts(data.products);
  data.products = seeded.products.map((p) => {
    const matchedItem = data.items.find((it) => it.code && it.code.toUpperCase() === p.zone.toUpperCase());
    return normalizeProduct(p, matchedItem?.name);
  });

  const save = (scope: 'local' | 'layout' | 'products' | 'both' = 'local') => {
    putJson('kookkik', data);
    opts.onProductsChanged?.();
    if (scope === 'layout' || scope === 'both') {
      opts.onLayoutMutated?.(data.items.map((it) => ({ ...it })));
    }
    if (scope === 'products' || scope === 'both') {
      opts.onProductsMutated?.(data.products.map((p) => ({ ...p })));
    }
  };
  save('local');

  let steam: THREE.Object3D[] = [];
  let groups: THREE.Group[] = [];
  let sel: ShopItem | null = null;
  let edit = false;
  let fly: { p: THREE.Vector3; t: THREE.Vector3; it?: ShopItem } | null = null;

  // สถานะประตูตู้แช่เครื่องดื่ม K1 ทั้ง 3 บาน (เปิด-ปิดได้จริง)
  const k1FridgeDoorOpenState: Record<K1DoorNumber, boolean> = {
    1: false,
    2: false,
    3: false,
  };
  const k1FridgeDoorPivots = new Map<
    K1DoorNumber,
    { door: K1DoorNumber; pivot: THREE.Group; openAngle: number; currentAngle: number }
  >();

  function emitFridgeDoors() {
    opts.onFridgeDoorsChanged?.({ ...k1FridgeDoorOpenState });
  }

  function setFridgeDoorOpen(doorNum: K1DoorNumber, open: boolean) {
    if (k1FridgeDoorOpenState[doorNum] === open) return;
    k1FridgeDoorOpenState[doorNum] = open;
    emitFridgeDoors();
  }

  function toggleFridgeDoor(doorNum: K1DoorNumber) {
    k1FridgeDoorOpenState[doorNum] = !k1FridgeDoorOpenState[doorNum];
    emitFridgeDoors();
  }

  function setAllFridgeDoorsOpen(open: boolean) {
    k1FridgeDoorOpenState[1] = open;
    k1FridgeDoorOpenState[2] = open;
    k1FridgeDoorOpenState[3] = open;
    emitFridgeDoors();
  }

  function findFridgeHitInfo(obj: THREE.Object3D | null): {
    door: K1DoorNumber | null;
    isDoorMesh: boolean;
  } {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.fridgeDoor === 1 || cur.userData?.fridgeDoor === 2 || cur.userData?.fridgeDoor === 3) {
        return {
          door: cur.userData.fridgeDoor as K1DoorNumber,
          isDoorMesh: Boolean(cur.userData.isFridgeDoorMesh),
        };
      }
      if (cur.userData?.fridgeBay === 1 || cur.userData?.fridgeBay === 2 || cur.userData?.fridgeBay === 3) {
        return {
          door: cur.userData.fridgeBay as K1DoorNumber,
          isDoorMesh: false,
        };
      }
      if (cur.userData?.it) break;
      cur = cur.parent;
    }
    return { door: null, isDoorMesh: false };
  }

  let furnitureColliders: ColliderOBB[] = [];
  const _colliderMeasureBox = new T.Box3();

  function rebuildFurnitureColliders() {
    const list: ColliderOBB[] = [];
    for (const g of groups) {
      const it = g.userData.it as ShopItem | undefined;
      if (!it) continue;
      const lb = g.userData.localFootprint as
        | { minX: number; maxX: number; minZ: number; maxZ: number }
        | undefined;
      if (!lb) continue;
      const localCx = (lb.minX + lb.maxX) * 0.5 * it.sx;
      const localCz = (lb.minZ + lb.maxZ) * 0.5 * it.sz;
      const hx = Math.max(0.12, (lb.maxX - lb.minX) * 0.5 * it.sx);
      const hz = Math.max(0.12, (lb.maxZ - lb.minZ) * 0.5 * it.sz);
      const cos = Math.cos(it.rot);
      const sin = Math.sin(it.rot);
      const cx = it.x + localCx * cos + localCz * sin;
      const cz = it.z - localCx * sin + localCz * cos;
      list.push({ cx, cz, hx, hz, cos, sin });
    }
    furnitureColliders = list;
  }

  function place(g: THREE.Group, skipColliderRebuild = false) {
    const i = g.userData.it as ShopItem;
    g.position.set(i.x, 0, i.z);
    g.rotation.y = i.rot;
    g.scale.set(i.sx, 1, i.sz);
    if (!skipColliderRebuild) rebuildFurnitureColliders();
  }

  const aisleSignage = createAisleSignage3D();
  S.add(aisleSignage.group);

  function draw() {
    groups.forEach((g) => S.remove(g));
    steam = [];
    groups = data.items.map((it) => {
      const g = new T.Group();
      g.userData.it = it;
      g.userData.isOccluder = true;
      g.userData.stopPropagation = true;
      B[it.type](g, it);

      // คำนวณกรอบชนจริงในพิกัดท้องถิ่นก่อนหมุนและวาง (สำหรับตู้แช่ K1 ใช้ขนาดตัวตู้คงที่เพื่อไม่ให้บานประตูที่เปิดอยู่ดีดกล้อง)
      if (it.type === 'fridge') {
        g.userData.localFootprint = { minX: -0.82, maxX: 0.82, minZ: -0.34, maxZ: 0.34 };
      } else if (it.type === 'plant') {
        g.userData.localFootprint = { minX: -0.24, maxX: 0.24, minZ: -0.24, maxZ: 0.24 };
      } else {
        g.updateMatrixWorld(true);
        _colliderMeasureBox.setFromObject(g);
        if (!_colliderMeasureBox.isEmpty()) {
          g.userData.localFootprint = {
            minX: _colliderMeasureBox.min.x,
            maxX: _colliderMeasureBox.max.x,
            minZ: _colliderMeasureBox.min.z,
            maxZ: _colliderMeasureBox.max.z,
          };
        } else {
          g.userData.localFootprint = { minX: -0.5, maxX: 0.5, minZ: -0.3, maxZ: 0.3 };
        }
      }

      place(g, true);
      S.add(g);
      return g;
    });
    rebuildFurnitureColliders();
    aisleSignage.rebuild(data.items);
  }
  draw();

  /* ตัวละคร */
  interface ChibiGroup extends THREE.Group {
    legs: THREE.Group[];
    n?: number;
    wait?: number;
  }

  function chibi(shirt: number, isBear = false): ChibiGroup {
    const g = new T.Group() as ChibiGroup;
    const skin = isBear ? 0xb98560 : 0xffd7b0;
    const legs: THREE.Group[] = [];
    for (const x of [-0.13, 0.13]) {
      const p = new T.Group();
      p.position.set(x, 0.4, 0);
      box(p, 0.18, 0.4, 0.2, isBear ? skin : 0x55729a, 0, -0.2, 0);
      g.add(p);
      legs.push(p);
    }
    box(g, 0.5, 0.5, 0.32, shirt, 0, 0.65, 0);
    box(g, 0.55, 0.5, 0.48, skin, 0, 1.18, 0);
    for (const x of [-0.13, 0.13]) ball(g, 0.04, 0x332018, x, 1.22, 0.25);
    if (isBear) {
      for (const x of [-0.22, 0.22]) ball(g, 0.11, skin, x, 1.45, 0);
      ball(g, 0.1, CR, 0, 1.08, 0.24);
      cyl(g, 0.18, 0.2, 0xffffff, 0, 1.55, 0);
      ball(g, 0.24, 0xffffff, 0, 1.72, 0).scale.y = 0.6;
      box(g, 0.4, 0.42, 0.04, MI, 0, 0.62, 0.18);
    } else {
      box(g, 0.6, 0.2, 0.54, DK, 0, 1.46, 0);
    }
    for (const x of [-0.34, 0.34]) box(g, 0.14, 0.4, 0.18, skin, x, 0.68, 0);
    g.legs = legs;
    S.add(g);
    return g;
  }

  const bear = chibi(CR, true);
  bear.position.set(0.2, 0, 3);
  bear.rotation.y = -Math.PI / 2;

  // Walking & restocking Voxel Shop Staff NPC (pastel mint uniform & apron)
  const shopStaffNpc = createShopStaffNpc({
    castShadow: !isSoftwareGl && !isMobileOrTablet,
  });
  S.add(shopStaffNpc.group);

  const PATH: Array<[number, number]> = [
    [-4.4, 9],
    [-4.4, 4],
    [-6.95, 3.8],
    [-9.4, 3.5],
    [-9.4, -5.4],
    [-6.95, -5.4],
    [-6.95, 3.8],
    [-4.4, 3.8],
    [-4.4, 4.2],
  ];
  const folks: ChibiGroup[] = [0xf6a5b8, 0xa9c8f5, 0xffd86b].map((c, i) => {
    const g = chibi(c);
    g.n = i * 3 + 1;
    g.position.set(PATH[i * 3][0], 0, PATH[i * 3][1]);
    g.wait = 0;
    return g;
  });

  function syncMemberAvatar(member: { name: string; appearance: ChibiAppearance } | null) {
    const prev = folks[0];
    if (!prev) return;
    const savedPos = prev.position.clone();
    const savedRotY = prev.rotation.y;
    const savedN = prev.n ?? 1;
    const savedWait = prev.wait ?? 0;

    S.remove(prev);
    prev.traverse((obj) => {
      if (obj instanceof T.Sprite && obj.material instanceof T.SpriteMaterial) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });

    let next: ChibiGroup;
    if (member) {
      next = buildChibiModel(member.appearance, { castShadow: true });
      next.add(createMemberNameSprite(member.name));
      S.add(next);
    } else {
      next = chibi(0xf6a5b8);
    }

    next.position.copy(savedPos);
    next.rotation.y = savedRotY;
    next.n = savedN;
    next.wait = savedWait;
    folks[0] = next;
  }

  function focusMemberAvatar() {
    const meAvatar = folks[0];
    if (!meAvatar) return;
    setDoor(false);
    if (dlg.open) dlg.close();
    const t = new T.Vector3(meAvatar.position.x, 1.0, meAvatar.position.z);
    const p = new T.Vector3(meAvatar.position.x - 2.6, 3.6, meAvatar.position.z + 4.4);
    fly = { t, p };
  }

  /* 3D Search Navigation: Character Auto-Walk + #5FB894 Mint Highlight Ring (2.6s) */
  interface CharacterWalkTask {
    waypoints: Array<[number, number]>;
    stepIndex: number;
    faceX: number;
    faceZ: number;
    item: ShopItem;
    group: THREE.Group;
    category?: string;
    productId?: string;
    openPanel: boolean;
  }
  let characterWalk: CharacterWalkTask | null = null;

  const navBox = new T.Box3();
  const navSize = new T.Vector3();
  const navCenter = new T.Vector3();
  const navHelper = new T.Box3Helper(navBox, new T.Color(0x5fb894));
  navHelper.visible = false;
  navHelper.raycast = () => {};
  S.add(navHelper);

  const navGlowGeo = new T.BoxGeometry(1, 1, 1);
  const navGlowMat = new T.MeshBasicMaterial({
    color: 0x5fb894,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const navGlow = new T.Mesh(navGlowGeo, navGlowMat);
  navGlow.visible = false;
  navGlow.raycast = () => {};
  S.add(navGlow);

  const navRingGeo = new T.RingGeometry(0.62, 0.92, 40);
  navRingGeo.rotateX(-Math.PI / 2);
  const navRingMat = new T.MeshBasicMaterial({
    color: 0x5fb894,
    transparent: true,
    opacity: 0.72,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const navRing = new T.Mesh(navRingGeo, navRingMat);
  navRing.visible = false;
  navRing.raycast = () => {};
  S.add(navRing);

  let navHighlightTimer = 0;
  const NAV_HIGHLIGHT_DURATION = 2.6;

  function triggerShelfMintHighlight(group: THREE.Object3D) {
    navBox.setFromObject(group);
    navBox.expandByScalar(0.06);
    navBox.getCenter(navCenter);
    navBox.getSize(navSize);
    navHelper.visible = true;
    navGlow.position.copy(navCenter);
    navGlow.scale.copy(navSize);
    navGlow.visible = true;
    const radiusScale = Math.max(0.9, Math.max(navSize.x, navSize.z) * 0.65);
    navRing.position.set(navCenter.x, 0.05, navCenter.z);
    navRing.scale.set(radiusScale, 1, radiusScale);
    navRing.visible = true;
    navHighlightTimer = NAV_HIGHLIGHT_DURATION;
  }

  function buildWalkWaypoints(startX: number, startZ: number, goalX: number, goalZ: number): Array<[number, number]> {
    const pts: Array<[number, number]> = [];
    const startRoom2 = startX > 5.8;
    const goalRoom2 = goalX > 5.8;

    if (startRoom2 !== goalRoom2) {
      // เปลี่ยนห้องผ่านทางเดินด้านหน้าร้าน
      const exitDoorX = startRoom2 ? 8.2 : -4.4;
      const enterDoorX = goalRoom2 ? 8.2 : -4.4;
      pts.push([startX, 3.85], [exitDoorX, 4.1], [exitDoorX, 6.2], [enterDoorX, 6.2], [enterDoorX, 4.0]);
      if (Math.abs(enterDoorX - goalX) > 1.0) {
        const crossZ = goalZ < -1.5 ? -5.35 : 3.85;
        pts.push([enterDoorX, crossZ], [goalX, crossZ]);
      }
      pts.push([goalX, goalZ]);
      return pts;
    }

    if (Math.abs(startX - goalX) > 1.15 && startZ > -5.6 && startZ < 4.5) {
      // เดินอ้อมหัวแถวหรือท้ายแถวของเชลฟ์แถวกลางเพื่อไม่ให้เดินทะลุชั้นวาง
      const distFront = Math.abs(startZ - 3.85) + Math.abs(goalZ - 3.85);
      const distBack = Math.abs(startZ - -5.35) + Math.abs(goalZ - -5.35);
      const crossZ = distFront <= distBack ? 3.85 : -5.35;
      pts.push([startX, crossZ], [goalX, crossZ]);
    }
    pts.push([goalX, goalZ]);
    return pts;
  }

  function navigateCharacterToShelf(
    zoneCode: string,
    options?: { category?: string; productId?: string; openPanel?: boolean }
  ): boolean {
    const code = zoneCode.toUpperCase().trim();
    const it = data.items.find((i) => i.code && i.code.toUpperCase() === code);
    if (!it) return false;
    const targetGroup = groups.find((gr) => gr.userData.it === it);
    if (!targetGroup) return false;

    clearHover();
    if (dlg.open) dlg.close();
    if (door) setDoor(false);

    focusBox.setFromObject(targetGroup);
    focusBox.getCenter(focusCenter);
    focusBox.getSize(focusSize);
    const n = new T.Vector3(Math.sin(it.rot), 0, Math.cos(it.rot)).normalize();
    const frontHalfD = Math.abs(n.x) * focusSize.x * 0.5 + Math.abs(n.z) * focusSize.z * 0.5;

    let standX = focusCenter.x + n.x * (frontHalfD + 0.68);
    let standZ = focusCenter.z + n.z * (frontHalfD + 0.68);

    // ให้อยู่ภายในขอบเขตพื้นที่เดินที่ปลอดภัย
    if (it.x > 5.8) {
      standX = Math.min(10.3, Math.max(6.4, standX));
      standZ = Math.min(4.4, Math.max(-5.8, standZ));
    } else if (it.z > 5.1) {
      standX = Math.min(9.8, Math.max(-10.2, standX));
      standZ = Math.min(7.8, Math.max(5.9, standZ));
    } else {
      standX = Math.min(5.3, Math.max(-10.1, standX));
      standZ = Math.min(4.35, Math.max(-5.9, standZ));
    }

    const meAvatar = folks[0];
    if (meAvatar) {
      meAvatar.wait = 0;
      const waypoints = buildWalkWaypoints(meAvatar.position.x, meAvatar.position.z, standX, standZ);
      characterWalk = {
        waypoints,
        stepIndex: 0,
        faceX: focusCenter.x,
        faceZ: focusCenter.z,
        item: it,
        group: targetGroup,
        category: options?.category,
        productId: options?.productId,
        openPanel: options?.openPanel !== false,
      };
    }

    // แสดงวงแสงไฮไลต์สีเขียวมิ้นที่เชลฟ์ทันทีและให้กล้องโฟกัสตามไปที่หน้าเชลฟ์
    triggerShelfMintHighlight(targetGroup);
    focusItem(it, targetGroup, false);

    if (!meAvatar && options?.openPanel !== false) {
      opts.onOpenShelf?.({
        item: it,
        initialCategory: options?.category,
        highlightProductId: options?.productId,
        isStockRoomMode: Boolean(opts.isStockRoomMode?.()),
      });
    }
    return true;
  }

  /* UI Dialogs (Shelf, Editor, Add, Settings) */
  const dlg = opts.dlgEl;
  let onDialogOpening: (() => void) | null = null;
  const openDialog = (h: string) => {
    onDialogOpening?.();
    dlg.innerHTML = h + '<div class="row"><button data-x>ปิด</button></div>';
    if (!dlg.open) dlg.showModal();
    const closeBtn = dlg.querySelector<HTMLButtonElement>('[data-x]');
    if (closeBtn) closeBtn.onclick = () => dlg.close();
  };

  function shelf(it: ShopItem, lv = 2) {
    data.products.forEach((p) => {
      p.id = p.id || Math.random().toString(36).slice(2);
    });
    const P = data.products.filter((p) => p.zone === it.code);
    const at = (n: number) => P.filter((p) => p.shelf_level === n);
    openDialog(
      `<h3>${esc(it.code)} ${esc(it.name)}</h3>` +
        [1, 2, 3, 4]
          .map(
            (n) =>
              `<button class="lv ${n === lv ? 'on' : ''}" data-l="${n}"><b>ชั้น ${n}</b>${at(n)
                .map((_, i) => `<i style="background:#${PAS[i % 6].toString(16)}"></i>`)
                .join('')}</button>`
          )
          .join('') +
        `<div class="cards">${
          at(lv)
            .map(
              (p) =>
                `<div class="card">${
                  p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy" decoding="async" draggable="false">` : '<div class="ic">🧺</div>'
                }<div>${esc(p.name)}</div><small>${esc(p.size)}</small><h3>${esc(p.price)} บาท</h3>${
                  p.barcode ? `<small>บาร์โค้ด ${esc(p.barcode)}</small>` : ''
                }</div>`
            )
            .join('') || 'ชั้นนี้ยังไม่มีสินค้า'
        }</div>`
    );

    dlg.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) => {
      b.onclick = () => shelf(it, Number(b.dataset.l));
    });
    dlg.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      img.onerror = () => {
        img.outerHTML = '<div class="ic">🧺</div>';
      };
    });

    const favs = opts.getCurrentMemberFavs();
    if (!favs) return;
    const levelProducts = at(lv);
    dlg.querySelectorAll('.card').forEach((c, i) => {
      const p = levelProducts[i];
      if (!p || !p.id) return;
      const pid = p.id;
      const b = document.createElement('button');
      const syncBtn = () => {
        const curFavs = opts.getCurrentMemberFavs() || [];
        b.textContent = curFavs.includes(pid) ? '❤️ บันทึกแล้ว' : '🤍 บันทึก';
      };
      syncBtn();
      b.onclick = () => {
        save();
        opts.onToggleMemberFav(pid);
        syncBtn();
      };
      c.append(b);
    });
  }

  const alertMsg = (e: HTMLInputElement) => {
    e.setCustomValidity('รหัสนี้มีแล้ว');
    e.reportValidity();
    e.setCustomValidity('');
  };

  function editor(it: ShopItem) {
    const P = data.products.filter((p) => p.zone === it.code && it.code);
    const link = (data.base || '') + '#zone-' + it.code;
    openDialog(
      `<h3>แก้ไข${NAMES[it.type]}</h3><div class="row"><input id="code" placeholder="รหัสโซน เช่น A1" value="${esc(
        it.code
      )}"><input id="nm" placeholder="ชื่อโซน" value="${esc(
        it.name
      )}"><input id="col" type="color" value="${it.color}"></div>
<div class="row"><button id="rot">หมุน 90°</button><button id="del">ลบชิ้นนี้</button></div>` +
        (it.code
          ? `${P.map(
              (p, i) =>
                `<fieldset data-i="${i}">${KEYS.map(
                  ([k, l]) =>
                    `<div class="row"><input data-k="${k}" ${
                      k === 'price' ? 'type="number" min="0" step="1"' : ''
                    } placeholder="${l}" value="${esc(p[k])}">${
                      k === 'image_url'
                        ? `<label style="display:inline-flex;align-items:center;padding:6px 10px;border-radius:10px;background:#5FB894;color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">📷 อัปโหลด<input type="file" accept="image/*" data-img-upload style="display:none"></label>`
                        : ''
                    }</div>`
                ).join('')}<div class="row"><select data-k="shelf_level">${[1, 2, 3, 4]
                  .map(
                    (n) =>
                      `<option value="${n}" ${n === p.shelf_level ? 'selected' : ''}>ชั้น ${n}</option>`
                  )
                  .join('')}</select><button data-rm>ลบสินค้า</button></div></fieldset>`
            ).join('')}
<button class="p" id="np">+ เพิ่มสินค้า</button><p>ลิงก์ร้าน (วางลิงก์เว็บครั้งเดียว ใช้ได้ทุกโซน)</p><div class="row"><input id="base" value="${esc(
              data.base
            )}" placeholder="https://..."></div><div class="row"><input id="lk" readonly value="${esc(
              link
            )}"><button id="cp">คัดลอกลิงก์</button></div>`
          : '')
    );

    const q = <T extends HTMLElement>(s: string) => dlg.querySelector<T>(s);
    const re = () => {
      save('both');
      draw();
      editor(it);
    };

    const codeInput = q<HTMLInputElement>('#code');
    if (codeInput) {
      codeInput.onchange = () => {
        const v = codeInput.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (v && data.items.some((o) => o !== it && o.code === v)) {
          codeInput.value = it.code;
          alertMsg(codeInput);
          return;
        }
        P.forEach((p) => {
          p.zone = v;
        });
        it.code = v;
        re();
      };
    }

    const nmInput = q<HTMLInputElement>('#nm');
    if (nmInput) {
      nmInput.onchange = () => {
        it.name = nmInput.value;
        save('layout');
      };
    }

    const colInput = q<HTMLInputElement>('#col');
    if (colInput) {
      colInput.onchange = () => {
        it.color = colInput.value;
        re();
      };
    }

    const rotBtn = q<HTMLButtonElement>('#rot');
    if (rotBtn) {
      rotBtn.onclick = () => {
        it.rot += Math.PI / 2;
        save('layout');
        draw();
      };
    }

    const delBtn = q<HTMLButtonElement>('#del');
    if (delBtn) {
      delBtn.onclick = () => {
        if (!delBtn.dataset.ok) {
          delBtn.dataset.ok = '1';
          delBtn.textContent = 'กดอีกครั้งเพื่อลบ';
          return;
        }
        data.items = data.items.filter((o) => o !== it);
        data.products = data.products.filter((p) => !P.includes(p));
        select(null);
        save('both');
        draw();
        dlg.close();
      };
    }

    if (!it.code) return;

    const npBtn = q<HTMLButtonElement>('#np');
    if (npBtn) {
      npBtn.onclick = () => {
        data.products.push({
          id: Math.random().toString(36).slice(2),
          name: 'สินค้าใหม่',
          size: '',
          price: 0,
          zone: it.code,
          shelf_level: 1,
          barcode: '',
          image_url: '',
        });
        re();
      };
    }

    dlg.querySelectorAll<HTMLFieldSetElement>('fieldset').forEach((f) => {
      const p = P[Number(f.dataset.i)];
      if (!p) return;
      f.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach((el) => {
        el.onchange = () => {
          const k = el.dataset.k as keyof ShopProduct;
          if (k === 'price') {
            p.price = Math.max(0, Math.round(Number(el.value)) || 0);
          } else if (k === 'shelf_level') {
            p.shelf_level = Number(el.value);
          } else if (k === 'name' || k === 'size' || k === 'barcode' || k === 'image_url') {
            p[k] = el.value;
          }
          save('products');
        };
      });
      const imgUpload = f.querySelector<HTMLInputElement>('[data-img-upload]');
      const imgUrlInput = f.querySelector<HTMLInputElement>('[data-k="image_url"]');
      if (imgUpload) {
        imgUpload.onchange = async () => {
          const file = imgUpload.files?.[0];
          imgUpload.value = '';
          if (!file) return;
          try {
            const compressed = await compressImageFile(file, {
              maxWidth: 800,
              quality: 0.75,
              maxBytes: 150 * 1024,
            });
            p.image_url = compressed.dataUrl;
            if (imgUrlInput) {
              imgUrlInput.value = compressed.dataUrl;
              imgUrlInput.title = `บีบอัดแล้ว ${formatKbLabel(compressed.compressedBytes)}`;
            }
            save('products');
          } catch {
            // ignore unreadable file
          }
        };
      }
      const rmBtn = f.querySelector<HTMLButtonElement>('[data-rm]');
      if (rmBtn) {
        rmBtn.onclick = () => {
          data.products.splice(data.products.indexOf(p), 1);
          re();
        };
      }
    });

    const baseInput = q<HTMLInputElement>('#base');
    if (baseInput) {
      baseInput.onchange = () => {
        data.base = baseInput.value.split('#')[0].trim();
        re();
      };
    }

    const cpBtn = q<HTMLButtonElement>('#cp');
    const lkInput = q<HTMLInputElement>('#lk');
    if (cpBtn && lkInput) {
      cpBtn.onclick = () => {
        lkInput.select();
        const ok = () => {
          cpBtn.textContent = 'คัดลอกแล้ว';
        };
        if (navigator.clipboard) {
          navigator.clipboard.writeText(lkInput.value).then(ok, () => {});
        } else if (document.execCommand('copy')) {
          ok();
        }
      };
    }
  }

  function select(g: THREE.Object3D | null) {
    sel = g ? (g.userData.it as ShopItem) : null;
  }

  /* Camera & Pointer Interaction */
  const ray = new T.Raycaster();
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const el = R.domElement;

  /* Instant hover / touch shelf highlight & preview */
  const hoverBox = new T.Box3();
  const hoverSize = new T.Vector3();
  const hoverCenter = new T.Vector3();
  const hoverHelper = new T.Box3Helper(hoverBox, new T.Color(MI));
  hoverHelper.visible = false;
  hoverHelper.raycast = () => {};
  S.add(hoverHelper);

  const hoverGlowGeo = new T.BoxGeometry(1, 1, 1);
  const hoverGlowMat = new T.MeshBasicMaterial({
    color: MI,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const hoverGlow = new T.Mesh(hoverGlowGeo, hoverGlowMat);
  hoverGlow.visible = false;
  hoverGlow.raycast = () => {};
  S.add(hoverGlow);

  let activeHoverId: string | null = null;
  let lastHoverCheck = 0;
  let touchPinned = false;

  function clearHover() {
    hoverHelper.visible = false;
    hoverGlow.visible = false;
    aisleSignage.setHoveredZone(null);
    el.style.cursor = '';
    touchPinned = false;
    if (activeHoverId !== null) {
      activeHoverId = null;
      opts.onHoverShelf?.(null);
    }
  }
  onDialogOpening = clearHover;

  const WALK_EYE_HEIGHT = 1.6;
  const CAMERA_COLLISION_RADIUS = 0.42; // 0.4–0.5m buffer radius preventing clipping into walls/glass/shelves
  const WALK_REACH_DISTANCE = 3.8; // 3–4m realistic arm's-reach interaction limit in Walk Mode
  const WALK_START_X = -4.4;
  const WALK_START_Z = 10.2;
  const WALK_START_PITCH = 0.06;
  const WALK_SPEED = 3.2;
  const WALK_TURN_SPEED = 1.95;

  const isDescendantOf = (obj: THREE.Object3D | null, root: THREE.Object3D): boolean => {
    let cur = obj;
    while (cur) {
      if (cur === root) return true;
      cur = cur.parent;
    }
    return false;
  };

  const findItemGroup = (obj: THREE.Object3D | null): THREE.Object3D | null => {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.it) return cur;
      cur = cur.parent;
    }
    return null;
  };

  type ClosestPickResult =
    | { kind: 'none' }
    | { kind: 'occluder'; hit: THREE.Intersection }
    | { kind: 'backdoor'; hit: THREE.Intersection }
    | { kind: 'gachapon'; hit: THREE.Intersection }
    | { kind: 'staff'; hit: THREE.Intersection }
    | { kind: 'shopNpc'; hit: THREE.Intersection }
    | { kind: 'aisleSign'; hit: THREE.Intersection; zoneCode: string }
    | { kind: 'door'; hit: THREE.Intersection }
    | { kind: 'item'; hit: THREE.Intersection; group: THREE.Object3D; item: ShopItem };

  // ระบบตรวจจับ Raycaster แบบรวมตัวบังทั้งหมด (ผนัง กระจก เคาน์เตอร์ ตู้แช่ ชั้นวาง) และหยุดการแพร่กระจายทันทีที่วัตถุชิ้นแรกสุด (intersects[0])
  function pickClosestTarget(e: PointerEvent): ClosestPickResult {
    aim(e);

    // ในมุมมองภาพรวม (Overview) ให้คลิกลูกโป่งบอกตำแหน่งลอยบนเชลฟ์ได้แม่นยำเมื่อเปิดโหมดแผนผังร้าน
    if (!door && aisleSignage.isVisible() && aisleSignage.group.children.length > 0) {
      const signHits = ray.intersectObjects(aisleSignage.group.children, true);
      if (signHits.length > 0) {
        const zoneCode = String(signHits[0].object.userData?.aisleZoneCode || '');
        if (zoneCode) {
          return { kind: 'aisleSign', hit: signHits[0], zoneCode };
        }
      }
    }

    const targets: THREE.Object3D[] = [
      occluderGroup,
      doors,
      backDoorInteract,
      gachaponGroup,
      bear,
      shopStaffNpc.group,
      ...(aisleSignage.isVisible() ? [aisleSignage.group] : []),
      ...groups,
    ];
    if (ownerExitSignGroup.visible) targets.push(ownerExitSignGroup);

    const intersects = ray.intersectObjects(targets, true);
    let stopped = false;
    let resolved: ClosestPickResult = { kind: 'none' };

    for (let i = 0; i < intersects.length; i++) {
      if (stopped) break;
      const hit = intersects[i];
      const obj = hit.object;

      // ข้ามเส้นไฮไลต์ช่วยเหลือที่ไม่ใช่วัตถุจริง
      if (
        obj === hoverHelper ||
        obj === hoverGlow ||
        obj === navHelper ||
        obj === navGlow ||
        obj === navRing
      ) {
        continue;
      }

      // ในโหมดเดินชมร้าน หากบานประตูเลื่อนเปิดอยู่ ให้ข้าม hitbox ล่องหนกลางช่องประตูเพื่อให้เอื้อมคลิกผ่านช่องประตูที่เปิดอยู่ได้จริง
      if (door && obj.userData?.isDoorHitbox) {
        const doorIdx = obj.userData.entranceDoorIdx as number | undefined;
        const doorEntry = doorIdx !== undefined ? entranceDoors[doorIdx] : undefined;
        if (doorEntry && doorEntry.slide > 0.35) {
          continue;
        }
      }

      // วัตถุจริงชิ้นแรกที่ใกล้กล้องที่สุด (intersects[0]) — หยุดการแพร่กระจาย (stopPropagation) ทันที ห้ามทะลุไปโดนชิ้นหลัง
      const stopPropagation = () => {
        stopped = true;
      };

      if (isDescendantOf(obj, occluderGroup)) {
        stopPropagation();
        resolved = { kind: 'occluder', hit };
        break;
      }

      if (
        (ownerExitSignGroup.visible && isDescendantOf(obj, ownerExitSignGroup)) ||
        isDescendantOf(obj, backDoorInteract)
      ) {
        stopPropagation();
        resolved = { kind: 'backdoor', hit };
        break;
      }

      if (isDescendantOf(obj, gachaponGroup)) {
        stopPropagation();
        resolved = { kind: 'gachapon', hit };
        break;
      }

      if (isDescendantOf(obj, bear)) {
        stopPropagation();
        resolved = { kind: 'staff', hit };
        break;
      }

      if (isDescendantOf(obj, shopStaffNpc.group)) {
        stopPropagation();
        resolved = { kind: 'shopNpc', hit };
        break;
      }

      if (isDescendantOf(obj, aisleSignage.group)) {
        const zoneCode = String(obj.userData?.aisleZoneCode || '');
        if (zoneCode) {
          stopPropagation();
          resolved = { kind: 'aisleSign', hit, zoneCode };
          break;
        }
      }

      if (isDescendantOf(obj, doors)) {
        stopPropagation();
        resolved = { kind: 'door', hit };
        break;
      }

      const itemGroup = findItemGroup(obj);
      if (itemGroup && itemGroup.userData.it) {
        const it = itemGroup.userData.it as ShopItem;
        stopPropagation();
        if (it.type === 'plant') {
          // ต้นไม้บังด้านหน้าถือเป็น Occluder ไม่ให้คลิกทะลุไปโดนเชลฟ์ข้างหลัง
          resolved = { kind: 'occluder', hit };
        } else {
          resolved = { kind: 'item', hit, group: itemGroup, item: it };
        }
        break;
      }

      stopPropagation();
      resolved = { kind: 'occluder', hit };
      break;
    }

    return resolved;
  }

  function inspectShelfAt(e: PointerEvent, force = false): boolean {
    if (edit || drag || isAnyModalOpen()) {
      clearHover();
      return false;
    }
    const now = performance.now();
    if (!force && now - lastHoverCheck < 24) {
      return activeHoverId !== null;
    }
    lastHoverCheck = now;

    const picked = pickClosestTarget(e);
    if (picked.kind === 'none' || picked.kind === 'occluder') {
      clearHover();
      return false;
    }

    // ใน Walk Mode จำกัดระยะเอื้อมถึงไม่เกิน 3.8 เมตร (ยกเว้นป้ายตัวอักษรลอยด้านบนให้แตะได้ไกลขึ้นเล็กน้อย)
    if (
      door &&
      picked.hit.distance > (picked.kind === 'aisleSign' ? 6.5 : WALK_REACH_DISTANCE)
    ) {
      clearHover();
      return false;
    }

    if (picked.kind === 'aisleSign') {
      clearHover();
      aisleSignage.setHoveredZone(picked.zoneCode);
      el.style.cursor = 'pointer';
      return false;
    }

    if (picked.kind === 'backdoor' || picked.kind === 'shopNpc') {
      clearHover();
      el.style.cursor = 'pointer';
      return false;
    }

    if (picked.kind === 'gachapon') {
      hoverBox.setFromObject(gachaponGroup);
      hoverBox.expandByScalar(0.04);
      hoverBox.getSize(hoverSize);
      hoverBox.getCenter(hoverCenter);
      hoverHelper.visible = true;
      hoverGlow.visible = true;
      hoverGlow.position.copy(hoverCenter);
      hoverGlow.scale.copy(hoverSize);
      el.style.cursor = 'pointer';
      activeHoverId = 'gachapon-machine';
      opts.onHoverShelf?.({
        id: 'gachapon-machine',
        code: 'กาชาปอง',
        title: 'ตู้หมุนกาชาปอง 3D',
        categoryLabel: 'สิทธิพิเศษสมาชิก · 1 ครั้ง/วัน',
        itemType: 'gachapon',
        hoveredLevel: null,
        rows: null,
        summary: 'หมุนสุ่มแต้มดาวสะสม (1–3 ดาว) เพื่อแลกของแต่งตัวละครถาวร',
        products: [],
        x: e.clientX,
        y: e.clientY,
        canOpenModal: true,
        isTouch: e.pointerType !== 'mouse',
      });
      return true;
    }

    if (picked.kind === 'staff') {
      hoverBox.setFromObject(bear);
      hoverBox.expandByScalar(0.06);
      hoverBox.getSize(hoverSize);
      hoverBox.getCenter(hoverCenter);
      hoverHelper.visible = true;
      hoverGlow.visible = true;
      hoverGlow.position.copy(hoverCenter);
      hoverGlow.scale.copy(hoverSize);
      el.style.cursor = 'pointer';
      activeHoverId = 'shop-staff-assistant';
      opts.onHoverShelf?.({
        id: 'shop-staff-assistant',
        code: 'สอบถามได้นะคะ',
        title: 'น้องผู้ช่วยร้าน kookkikminimart',
        categoryLabel: 'ผู้ช่วยตอบคำถามลูกค้าอัตโนมัติ',
        itemType: 'staff',
        hoveredLevel: null,
        rows: null,
        summary: 'คลิกเพื่อสอบถามชื่อสินค้า เช็กราคา ตะกร้าทดราคา หรือ Wi-Fi ฟรีได้เลยค่ะ',
        products: [],
        x: e.clientX,
        y: e.clientY,
        canOpenModal: true,
        isTouch: e.pointerType !== 'mouse',
      });
      return true;
    }

    if (picked.kind === 'door') {
      hoverHelper.visible = false;
      hoverGlow.visible = false;
      el.style.cursor = 'pointer';
      const inside = isCameraInsideShop();
      const hitX = picked.hit.point.x;
      const isTwentyDoor = hitX > 2;
      const hoverId = `entrance-door-${isTwentyDoor ? '20' : 'main'}-${inside ? 'out' : 'in'}`;
      activeHoverId = hoverId;
      opts.onHoverShelf?.({
        id: hoverId,
        code: inside ? 'ทางออก' : 'ทางเข้า',
        title: inside
          ? 'ประตูทางเข้า-ออกร้าน'
          : isTwentyDoor
          ? 'ทางเข้าโซนทุกอย่าง 20 บาท'
          : showShopNameFlag
          ? 'ทางเข้าร้าน kookkikminimart'
          : 'ทางเข้าร้าน',
        categoryLabel: inside ? 'มุมมองเดินออกจากร้าน' : 'มุมมองเดินเข้าร้าน',
        itemType: 'door',
        hoveredLevel: null,
        rows: null,
        summary: inside
          ? 'คลิกที่ประตูเพื่อเดินออกจากร้านและเปลี่ยนเป็นมุมกว้างมุมสูง'
          : 'คลิกที่ประตูเพื่อเดินเข้าไปดูสินค้าภายในร้าน',
        products: [],
        x: e.clientX,
        y: e.clientY,
        canOpenModal: false,
        isTouch: e.pointerType !== 'mouse',
      });
      return true;
    }

    const hitGroup = picked.group;
    const hitObj = picked.hit.object;
    const hitPointY = picked.hit.point.y;
    const it = picked.item;

    let hoveredLevel: number | null = null;
    if (it.type === 'fridge') {
      const fHit = findFridgeHitInfo(hitObj);
      hoveredLevel = fHit.door;
    } else if (it.type === 'shelf') {
      if (hitPointY >= 1.32) hoveredLevel = 1;
      else if (hitPointY >= 0.9) hoveredLevel = 2;
      else if (hitPointY >= 0.48) hoveredLevel = 3;
      else hoveredLevel = 4;
    } else if (it.type === 'creamrack') {
      if (hitPointY >= 1.15) hoveredLevel = 1;
      else if (hitPointY >= 0.87) hoveredLevel = 2;
      else if (hitPointY >= 0.59) hoveredLevel = 3;
      else hoveredLevel = 4;
    } else if (it.type === 'medicine') {
      if (hitPointY >= 1.38) hoveredLevel = 1;
      else if (hitPointY >= 1.11) hoveredLevel = 2;
      else if (hitPointY >= 0.84) hoveredLevel = 3;
      else hoveredLevel = 4;
    }

    hoverBox.setFromObject(hitGroup);
    hoverBox.expandByScalar(0.035);
    hoverHelper.visible = true;
    hoverBox.getSize(hoverSize);
    hoverBox.getCenter(hoverCenter);
    hoverGlow.position.copy(hoverCenter);
    hoverGlow.scale.copy(hoverSize);
    hoverGlow.visible = true;
    el.style.cursor = 'pointer';

    const details = getShelfDetails(it);
    const inStockMode = Boolean(opts.isStockRoomMode?.());
    const matchingProducts = it.code
      ? data.products.filter(
          (p) => p.zone.toUpperCase() === it.code.toUpperCase() && (inStockMode || !p.hidden)
        )
      : [];

    if (it.type === 'counter' && (paymentQrEnabledFlag || inStockMode)) {
      activeHoverId = it.id;
      opts.onHoverShelf?.({
        id: it.id,
        code: paymentQrEnabledFlag ? 'QR จ่ายเงิน' : 'เคาน์เตอร์',
        title: paymentQrEnabledFlag
          ? 'คิวอาร์โค้ดรับเงิน'
          : 'จอคอมเคาเตอร์ (ปิด QR รับเงินอยู่)',
        categoryLabel: paymentQrEnabledFlag ? 'พร้อมเพย์' : 'โหมดพนักงาน',
        itemType: it.type,
        hoveredLevel: null,
        rows: null,
        summary: paymentQrEnabledFlag
          ? 'คลิกเพื่อเปิดคิวอาร์โค้ดรับเงิน'
          : 'คลิกเพื่อตั้งค่าคิวอาร์โค้ดรับเงิน',
        products: [],
        x: e.clientX,
        y: e.clientY,
        canOpenModal: true,
        isTouch: e.pointerType !== 'mouse',
      });
      return true;
    }

    activeHoverId = it.id;
    opts.onHoverShelf?.({
      id: it.id,
      code: it.code,
      title: details.title,
      categoryLabel: details.categoryLabel,
      itemType: it.type,
      hoveredLevel,
      rows: details.rows,
      summary: details.summary,
      products: matchingProducts,
      x: e.clientX,
      y: e.clientY,
      canOpenModal: Boolean(it.code),
      isTouch: e.pointerType !== 'mouse',
    });
    return true;
  }

  function aim(e: PointerEvent) {
    ray.setFromCamera(
      { x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 },
      cam
    );
  }
  const onFloor = (e: PointerEvent) => {
    aim(e);
    return ray.ray.intersectPlane(floor, new T.Vector3());
  };

  interface DownState {
    x: number;
    y: number;
    t: number;
    pointerType: string;
    door?: number;
    g?: THREE.Object3D;
    backDoorHit?: boolean;
    gachaponHit?: boolean;
    staffHit?: boolean;
    shopNpcHit?: boolean;
    aisleZoneCode?: string;
    fridgeDoor?: K1DoorNumber;
    fridgeDoorMesh?: boolean;
  }

  let down: DownState | null = null;
  let focusedItemId: string | null = null;
  let focusedItemRef: ShopItem | null = null;
  const focusBox = new T.Box3();
  const focusSize = new T.Vector3();
  const focusCenter = new T.Vector3();
  const focusRay = new T.Raycaster();

  function setFocusedState(
    info: FocusedObjectInfo | null,
    item: ShopItem | null = null
  ) {
    focusedItemId = info ? info.id : null;
    focusedItemRef = item;
    opts.onFocusChange?.(info);
  }

  const onOrbitStart = () => {
    fly = null;
    if (walkOutSeq) {
      walkOutSeq = null;
      oc.enabled = !door;
    }
  };
  oc.addEventListener('start', onOrbitStart);
  let drag: { g: THREE.Group; dx?: number; dz?: number; axis?: 'x' | 'z' } | null = null;
  let door = false;
  let lastX = 0;
  let lastY = 0;
  const DIR = 1;
  const tp = new T.Vector3();
  const sight = () =>
    new T.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
  let yaw = 0;
  let pitch = 0;
  let wy = 0;
  let wp = 0;
  let edge = 0;
  let room = 0;
  let next: THREE.Vector3 | null = null;

  interface WalkOutSequence {
    doorIdx: number;
    elapsed: number;
    duration: number;
    posCurve: THREE.CatmullRomCurve3;
    targetCurve: THREE.CatmullRomCurve3;
    endPos: THREE.Vector3;
    endTarget: THREE.Vector3;
  }
  let walkOutSeq: WalkOutSequence | null = null;
  const _woPos = new T.Vector3();
  const _woTarget = new T.Vector3();

  const cancelWalkOut = () => {
    if (!walkOutSeq) return;
    walkOutSeq = null;
    oc.enabled = !door;
  };

  const isCameraInsideShop = () => {
    const p = cam.position;
    if (door && !next && p.z < 5.15) return true;
    return p.x > -11.4 && p.x < 11.4 && p.z > -7.4 && p.z < 5.05 && p.y < 3.6;
  };

  const isAnyModalOpen = () => dlg.open || opts.isExternalModalOpen();

  let walkEntryGliding = false;
  const _sightVec = new T.Vector3();
  const _lookTargetVec = new T.Vector3();
  const walkKeys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    strafeLeft: false,
    strafeRight: false,
  };
  const virtualWalkKeys: Record<WalkDirection, boolean> = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };
  let walkForwardVel = 0;
  let walkStrafeVel = 0;
  let walkTurnVel = 0;

  const clearAllWalkInputs = () => {
    walkKeys.forward = false;
    walkKeys.backward = false;
    walkKeys.left = false;
    walkKeys.right = false;
    walkKeys.strafeLeft = false;
    walkKeys.strafeRight = false;
    virtualWalkKeys.forward = false;
    virtualWalkKeys.backward = false;
    virtualWalkKeys.left = false;
    virtualWalkKeys.right = false;
    walkForwardVel = 0;
    walkStrafeVel = 0;
    walkTurnVel = 0;
  };

  // ตรวจจับการชนแบบวงกลมกับกล่องเอียง (Circle vs OBB) พร้อมระยะห่างขั้นต่ำ 0.42 เมตร ไม่ให้ทะลุผนัง กระจก เคาน์เตอร์ ตู้แช่ หรือชั้นวาง
  function resolveWalkCollision(pos: THREE.Vector3, radius = CAMERA_COLLISION_RADIUS) {
    for (let pass = 0; pass < 3; pass++) {
      // ชนผนังอาคาร กระจก ผนังกั้นห้อง และเสา
      for (let i = 0; i < STATIC_WALL_COLLIDERS.length; i++) {
        const obb = STATIC_WALL_COLLIDERS[i];
        const dx = pos.x - obb.cx;
        const dz = pos.z - obb.cz;
        const lx = dx * obb.cos - dz * obb.sin;
        const lz = dx * obb.sin + dz * obb.cos;
        const clx = Math.max(-obb.hx, Math.min(obb.hx, lx));
        const clz = Math.max(-obb.hz, Math.min(obb.hz, lz));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;
        if (distSq < radius * radius) {
          let plx = 0;
          let plz = 0;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            plx = (ox / dist) * push;
            plz = (oz / dist) * push;
          } else {
            const penX = obb.hx - Math.abs(lx);
            const penZ = obb.hz - Math.abs(lz);
            if (penX < penZ) {
              plx = (lx >= 0 ? 1 : -1) * (penX + radius);
            } else {
              plz = (lz >= 0 ? 1 : -1) * (penZ + radius);
            }
          }
          pos.x += plx * obb.cos + plz * obb.sin;
          pos.z += -plx * obb.sin + plz * obb.cos;
        }
      }

      // ชนชั้นวางสินค้า ตู้แช่ เคาน์เตอร์ ตู้แช่ของสด และเฟอร์นิเจอร์ทุกชิ้น
      for (let i = 0; i < furnitureColliders.length; i++) {
        const obb = furnitureColliders[i];
        const dx = pos.x - obb.cx;
        const dz = pos.z - obb.cz;
        const lx = dx * obb.cos - dz * obb.sin;
        const lz = dx * obb.sin + dz * obb.cos;
        const clx = Math.max(-obb.hx, Math.min(obb.hx, lx));
        const clz = Math.max(-obb.hz, Math.min(obb.hz, lz));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;
        if (distSq < radius * radius) {
          let plx = 0;
          let plz = 0;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            plx = (ox / dist) * push;
            plz = (oz / dist) * push;
          } else {
            const penX = obb.hx - Math.abs(lx);
            const penZ = obb.hz - Math.abs(lz);
            if (penX < penZ) {
              plx = (lx >= 0 ? 1 : -1) * (penX + radius);
            } else {
              plz = (lz >= 0 ? 1 : -1) * (penZ + radius);
            }
          }
          pos.x += plx * obb.cos + plz * obb.sin;
          pos.z += -plx * obb.sin + plz * obb.cos;
        }
      }
    }

    // ขอบเขตพื้นที่เดินรวมหน้าร้านและภายในร้าน
    pos.x = Math.min(11.6, Math.max(-11.6, pos.x));
    pos.z = Math.min(10.8, Math.max(-6.5, pos.z));
    pos.y = WALK_EYE_HEIGHT;
  }

  // แบ่งระยะเดินเป็นขั้นย่อยเพื่อไม่ให้เดินเร็วแล้วทะลุกระจกบาง
  function moveWalkTarget(dx: number, dz: number) {
    const total = Math.hypot(dx, dz);
    if (total < 1e-5) return;
    const steps = Math.max(1, Math.ceil(total / 0.14));
    const sx = dx / steps;
    const sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      tp.x += sx;
      tp.z += sz;
      resolveWalkCollision(tp);
    }
  }

  const clampIn = () => {
    resolveWalkCollision(tp);
    wp = Math.min(0.58, Math.max(-0.68, wp));
  };

  function unlockStockRoom() {
    stockUnlocked = true;
    keypadLedMat.color.setHex(0x2ecc71);
    keypadLedMat.emissive.setHex(0x2ecc71);
    opts.onStockLockChanged?.(true);
    // เปิดมุมมองเจ้าของร้านบนผังร้าน 3D เดียวกันกับลูกค้าทันที
    opts.onEnterOwnerMode?.();
  }

  function lockStockRoom() {
    stockUnlocked = false;
    keypadLedMat.color.setHex(0xff3b30);
    keypadLedMat.emissive.setHex(0xff3b30);
    if (edit) {
      edit = false;
      select(null);
      opts.modeBtn.textContent = '🛠️ จัดร้าน';
      opts.addBtn.hidden = true;
    }
    clearHover();
    if (dlg.open) dlg.close();
    opts.onStockLockChanged?.(false);
  }

  const syncInOutButtons = () => {
    opts.doorBtn.textContent = 'IN';
    opts.homeBtn.textContent = 'OUT';
    opts.doorBtn.style.background = '#2eb86b';
    opts.doorBtn.style.borderColor = '#219453';
    opts.doorBtn.style.color = '#ffffff';
    opts.doorBtn.style.fontWeight = '700';
    opts.doorBtn.style.boxShadow = door
      ? '0 0 0 2px #b5f2cf, 0 3px 10px rgba(46, 184, 107, 0.35)'
      : '0 2px 6px rgba(46, 184, 107, 0.22)';

    opts.homeBtn.style.background = '#e03e3e';
    opts.homeBtn.style.borderColor = '#b82828';
    opts.homeBtn.style.color = '#ffffff';
    opts.homeBtn.style.fontWeight = '700';
    opts.homeBtn.style.boxShadow = !door
      ? '0 0 0 2px #f9b8b8, 0 3px 10px rgba(224, 62, 62, 0.35)'
      : '0 2px 6px rgba(224, 62, 62, 0.22)';
  };

  function setDoor(on: boolean, move?: boolean, x?: number, startAtEntrance = false) {
    cancelWalkOut();
    next = null;
    clearAllWalkInputs();
    if (on || move) setFocusedState(null);
    if (door && !on) oc.target.copy(cam.position).addScaledVector(sight(), 3);
    const prevDoor = door;
    door = on;
    edge = 0;
    oc.enabled = !on;
    syncInOutButtons();
    if (on) {
      if (edit) {
        edit = false;
        select(null);
        opts.modeBtn.textContent = '🛠️ จัดร้าน';
        opts.addBtn.hidden = true;
      }
      clearHover();
      fly = null;
      room = (x ?? 0) > 5 ? 1 : 0;
      const X = room ? 8.2 : WALK_START_X;
      walkEntryGliding = true;
      if (startAtEntrance) {
        tp.set(X, WALK_EYE_HEIGHT, WALK_START_Z);
        resolveWalkCollision(tp);
        next = null;
        wy = 0;
        wp = WALK_START_PITCH;
      } else {
        tp.set(X, WALK_EYE_HEIGHT, 7.6);
        next = new T.Vector3(X, WALK_EYE_HEIGHT, 3.85);
        wy = 0;
        wp = -0.08;
      }
      // เริ่มค่ามุมกล้องเริ่มต้นจากทิศมองปัจจุบันเพื่อให้เลื่อนลงมาอย่างนุ่มนวลไม่กระตุก
      if (!prevDoor) {
        const lookDir = _lookTargetVec.copy(oc.target).sub(cam.position);
        const horiz = Math.hypot(lookDir.x, lookDir.z);
        if (horiz > 0.01) {
          yaw = Math.atan2(lookDir.x, -lookDir.z);
          pitch = Math.max(-0.68, Math.min(0.58, Math.atan2(lookDir.y, horiz)));
          // ทำให้ระยะหมุนไปหา wy สั้นที่สุด (shortest angular path)
          const diff = Math.atan2(Math.sin(wy - yaw), Math.cos(wy - yaw));
          wy = yaw + diff;
        } else {
          yaw = wy;
          pitch = wp;
        }
      }
    } else if (move) {
      walkEntryGliding = false;
      const p = new T.Vector3(-13, 18, 23).multiplyScalar(window.innerWidth < window.innerHeight ? 1.6 : 1);
      fly = { p, t: new T.Vector3() };
    } else {
      walkEntryGliding = false;
    }
    if (prevDoor !== door) {
      opts.onViewModeChange?.(door ? 'walk' : 'overview');
    }
  }

  function resetWalkView() {
    if (!door) {
      setDoor(true, true, WALK_START_X, true);
      return;
    }
    cancelWalkOut();
    clearAllWalkInputs();
    next = null;
    room = 0;
    walkEntryGliding = true;
    tp.set(WALK_START_X, WALK_EYE_HEIGHT, WALK_START_Z);
    resolveWalkCollision(tp);
    const diff = Math.atan2(Math.sin(0 - yaw), Math.cos(0 - yaw));
    wy = yaw + diff;
    wp = WALK_START_PITCH;
    clearHover();
  }

  function startWalkOut(doorHitX: number) {
    fly = null;
    next = null;
    walkEntryGliding = false;
    clearAllWalkInputs();
    clearHover();
    setFocusedState(null);
    opts.onWalkOutShop?.();

    const startPos = cam.position.clone();
    const startTarget = door
      ? cam.position.clone().addScaledVector(sight(), 3.2)
      : oc.target.clone();

    const wasDoor = door;
    door = false;
    edge = 0;
    oc.enabled = false;
    syncInOutButtons();
    if (wasDoor) {
      opts.onViewModeChange?.('overview');
    }

    const doorIdx = doorHitX > 2 ? 1 : 0;
    const doorX = doorIdx === 1 ? 8.2 : -4.4;
    const portraitScale = window.innerWidth < window.innerHeight ? 1.45 : 1;
    const endPos = new T.Vector3(-14.5, 20.5, 26.5).multiplyScalar(portraitScale);
    const endTarget = new T.Vector3(0, 0.4, 0);

    // ระยะเดินออกจากประตู -> ก้าวออกหน้าประตู -> ยกกล้องสูงเป็นมุมกว้างมุมสูง
    const liftPos =
      doorIdx === 1
        ? new T.Vector3(2.8, 9.2, 18.2).multiplyScalar(portraitScale > 1 ? 1.15 : 1)
        : new T.Vector3(doorX - 4.4, 8.6, 17.2).multiplyScalar(portraitScale > 1 ? 1.15 : 1);

    const needsApproach = startPos.z < 3.35 || Math.abs(startPos.x - doorX) > 1.2;
    const posPoints: THREE.Vector3[] = needsApproach
      ? [
          startPos,
          new T.Vector3(doorX, 1.62, Math.min(3.45, Math.max(startPos.z + 0.5, 2.35))),
          new T.Vector3(doorX, 1.66, 8.8),
          liftPos,
          endPos,
        ]
      : [
          startPos,
          new T.Vector3(doorX, 1.64, 6.2),
          new T.Vector3(doorX, 1.68, 9.3),
          liftPos,
          endPos,
        ];

    const targetPoints: THREE.Vector3[] = [
      startTarget,
      new T.Vector3(doorX, 1.48, 11.5),
      new T.Vector3(doorX * 0.55, 1.38, 14.2),
      new T.Vector3(doorX * 0.25, 1.1, 4.5),
      endTarget,
    ];

    walkOutSeq = {
      doorIdx,
      elapsed: 0,
      duration: 2.85,
      posCurve: new T.CatmullRomCurve3(posPoints, false, 'centripetal', 0.5),
      targetCurve: new T.CatmullRomCurve3(targetPoints, false, 'centripetal', 0.5),
      endPos,
      endTarget,
    };
  }

  function look(dt: number) {
    // ประมวลผลการเดินจากคีย์บอร์ด (WASD / Arrow Keys) และปุ่มลูกศรมือถืออย่างนุ่มนวล (Smooth damping)
    const modalBlocking = isAnyModalOpen();
    const fwdInput = modalBlocking
      ? 0
      : (walkKeys.forward || virtualWalkKeys.forward ? 1 : 0) -
        (walkKeys.backward || virtualWalkKeys.backward ? 1 : 0);
    const turnInput = modalBlocking
      ? 0
      : (walkKeys.right || virtualWalkKeys.right ? 1 : 0) -
        (walkKeys.left || virtualWalkKeys.left ? 1 : 0);
    const strafeInput = modalBlocking
      ? 0
      : (walkKeys.strafeRight ? 1 : 0) - (walkKeys.strafeLeft ? 1 : 0);

    if (fwdInput !== 0 || turnInput !== 0 || strafeInput !== 0) {
      next = null;
      walkEntryGliding = false;
      opts.onWalkActivity?.();
    }

    const velAlpha = 1 - Math.exp(-11 * dt);
    const targetFwdVel = fwdInput > 0 ? WALK_SPEED : fwdInput < 0 ? -WALK_SPEED * 0.85 : 0;
    const targetStrafeVel = strafeInput * WALK_SPEED * 0.8;
    const targetTurnVel = turnInput * WALK_TURN_SPEED;

    walkForwardVel += (targetFwdVel - walkForwardVel) * velAlpha;
    walkStrafeVel += (targetStrafeVel - walkStrafeVel) * velAlpha;
    walkTurnVel += (targetTurnVel - walkTurnVel) * velAlpha;

    if (Math.abs(walkTurnVel) > 0.0005) {
      wy += walkTurnVel * dt;
    }

    if (Math.abs(walkForwardVel) > 0.002 || Math.abs(walkStrafeVel) > 0.002) {
      const sinY = Math.sin(wy);
      const cosY = Math.cos(wy);
      const dx = (sinY * walkForwardVel + cosY * walkStrafeVel) * dt;
      const dz = (-cosY * walkForwardVel + sinY * walkStrafeVel) * dt;
      moveWalkTarget(dx, dz);
    }

    if (next && cam.position.distanceTo(tp) < 0.45) {
      tp.copy(next);
      resolveWalkCollision(tp);
      next = null;
    }

    const posRate = walkEntryGliding || next ? 5.5 : 12.5;
    const rotRate = walkEntryGliding ? 7.5 : 14.0;
    const kp = 1 - Math.exp(-posRate * dt);
    const kr = 1 - Math.exp(-rotRate * dt);

    yaw += (wy - yaw) * kr;
    pitch += (wp - pitch) * kr;
    cam.position.lerp(tp, kp);

    if (walkEntryGliding) {
      if (cam.position.distanceTo(tp) < 0.06) {
        cam.position.copy(tp);
        walkEntryGliding = false;
      }
    } else if (!next && cam.position.y <= 2.2) {
      // ล็อกระยะห่างกล้องจริงกับวัตถุรอบข้างอย่างน้อย 0.42 เมตรทุกเฟรม กันภาพแตก/มองทะลุโมเดล
      resolveWalkCollision(cam.position);
    }

    _sightVec.set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
    _lookTargetVec.copy(cam.position).add(_sightVec);
    cam.lookAt(_lookTargetVec);
  }

  function walk(d: number) {
    next = null;
    walkEntryGliding = false;
    moveWalkTarget(Math.sin(wy) * d, -Math.cos(wy) * d);
    clampIn();
    opts.onWalkActivity?.();
  }

  function focusSpot(e: PointerEvent) {
    aim(e);
    const h = ray
      .intersectObjects(S.children, true)
      .find((hit) => {
        if (hit.object === hoverHelper || hit.object === hoverGlow) return false;
        const m = (hit.object as THREE.Mesh).material as THREE.Material | undefined;
        return !m || !m.transparent;
      });
    if (!h) return;
    cancelWalkOut();
    if (door) setDoor(false);
    const t = h.point.clone();
    t.y = Math.min(2.1, Math.max(0.45, t.y));
    const v = cam.position.clone().sub(t);
    v.y = 0;
    if (v.lengthSq() < 0.001) v.set(0, 0, 1);
    v.normalize();
    const d = 2.6;
    const p = t.clone().addScaledVector(v, d);
    p.y = Math.max(1.15, t.y + 0.55);
    setFocusedState({
      id: `spot-${Math.round(t.x * 10)}-${Math.round(t.z * 10)}`,
      code: '',
      title: 'มุมมองเฉพาะจุดที่เลือก',
      categoryLabel: 'มุมมองใกล้เฉพาะจุด',
      canOpenModal: false,
    });
    fly = { t, p };
  }

  function focusItem(it: ShopItem, group?: THREE.Object3D | null, openModalAfter = false) {
    cancelWalkOut();
    if (door) setDoor(false);
    const targetGroup = group || groups.find((gr) => gr.userData.it === it);
    const n = new T.Vector3(Math.sin(it.rot), 0, Math.cos(it.rot)).normalize();

    if (targetGroup) {
      focusBox.setFromObject(targetGroup);
      focusBox.getCenter(focusCenter);
      focusBox.getSize(focusSize);
    } else {
      focusCenter.set(it.x, 0.95, it.z);
      focusSize.set(1.6, 1.8, 0.6);
    }

    const frontHalfD = Math.abs(n.x) * focusSize.x * 0.5 + Math.abs(n.z) * focusSize.z * 0.5;
    const spanW = Math.abs(n.z) * focusSize.x + Math.abs(n.x) * focusSize.z;
    const spanH = Math.max(0.65, focusSize.y);

    const vFov = T.MathUtils.degToRad(cam.fov);
    const tanHalfV = Math.tan(vFov / 2);
    const tanHalfH = tanHalfV * cam.aspect;
    const distV = (spanH * 0.5) / tanHalfV;
    const distH = (Math.max(0.75, spanW) * 0.5) / tanHalfH;

    let camDist = Math.max(distV, distH) * 1.2 + frontHalfD;
    camDist = Math.min(4.0, Math.max(frontHalfD + 1.15, camDist));

    if (it.type === 'counter') {
      camDist = Math.max(camDist, 2.55);
    } else if (it.type === 'fridge') {
      camDist = Math.max(camDist, 3.25);
    }

    // ตรวจจับชั้นวางฝั่งตรงข้ามเพื่อไม่ให้กล้องถอยเข้าไปติดหรือถูกบัง
    const rayOrigin = focusCenter.clone().addScaledVector(n, frontHalfD + 0.08);
    rayOrigin.y = Math.max(0.7, focusCenter.y);
    focusRay.set(rayOrigin, n);
    focusRay.far = camDist + 0.3;
    const blockers = groups.filter((gr) => {
      if (gr === targetGroup) return false;
      const other = gr.userData.it as ShopItem | undefined;
      if (!other || other.type === 'plant') return false;
      if (it.type === 'counter' && other.type === 'candy') return false;
      return true;
    });
    const blockHit = focusRay.intersectObjects(blockers, true)[0];
    if (blockHit) {
      const safeDist = blockHit.distance + frontHalfD - 0.16;
      camDist = Math.max(1.15, Math.min(camDist, safeDist));
    }

    const t = focusCenter.clone();
    const p = focusCenter.clone().addScaledVector(n, camDist);

    if (it.type === 'chest') {
      t.y = Math.max(0.72, focusCenter.y - 0.05);
      p.y = focusCenter.y + 0.85;
    } else if (it.type === 'counter') {
      t.y = 0.92;
      p.y = 1.68;
    } else if (it.type === 'fridge') {
      t.y = 1.14;
      p.y = 1.26;
    } else if (it.type === 'candy' || it.type === 'baskets') {
      t.y = focusCenter.y;
      p.y = focusCenter.y + 0.5;
    } else if (it.type === 'creamrack' || it.type === 'medicine') {
      t.y = focusCenter.y + 0.04;
      p.y = focusCenter.y + 0.1;
    } else {
      t.y = focusCenter.y;
      p.y = focusCenter.y + 0.1;
    }

    const details = getShelfDetails(it);
    setFocusedState(
      {
        id: it.id,
        code: it.code,
        title: details.title,
        categoryLabel: details.categoryLabel,
        canOpenModal: Boolean(it.code),
      },
      it
    );
    fly = { t, p, it: openModalAfter ? it : undefined };
  }

  function go(it: ShopItem, openModalAfter = false) {
    focusItem(it, null, openModalAfter);
  }

  function route() {
    const c = decodeURIComponent(
      window.location.hash.startsWith('#zone-')
        ? window.location.hash.slice(6)
        : new URLSearchParams(window.location.search).get('zone') || ''
    ).toUpperCase();
    const it = data.items.find((i) => i.code && i.code === c);
    if (it) {
      if (dlg.open) dlg.close();
      go(it, false);
    }
  }

  /* Toolbar handlers */
  syncInOutButtons();
  opts.doorBtn.onclick = () => setDoor(true, true);
  opts.homeBtn.onclick = () => setDoor(false, true);
  opts.penBtn.onclick = () => {
    if (sel) editor(sel);
  };
  opts.modeBtn.onclick = () => {
    if (door) setDoor(false, true);
    edit = !edit;
    clearHover();
    setFocusedState(null);
    select(null);
    opts.modeBtn.textContent = edit ? '🚶 เดินเล่น' : '🛠️ จัดร้าน';
    opts.addBtn.hidden = !edit;
  };
  opts.addBtn.onclick = () => {
    openDialog(
      '<h3>เพิ่มของ</h3><div class="row">' +
        Object.entries(NAMES)
          .map(([k, v]) => `<button data-a="${k}">${v}</button>`)
          .join('') +
        '</div>'
    );
    dlg.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.a as keyof typeof NAMES;
        let n = 1;
        while (data.items.some((i) => i.code === 'N' + n)) n++;
        const it = F(
          k,
          0,
          0,
          0,
          k === 'shelf' || k === 'fridge' || k === 'futureboard' || k === 'creamrack' || k === 'medicine'
            ? 'N' + n
            : '',
          NAMES[k]
        );
        data.items.push(it);
        sel = it;
        save('layout');
        draw();
        dlg.close();
      };
    });
  };

  let night = false;
  let lightMode: 'auto' | 'day' | 'night' = 'auto';
  const dayColor = new T.Color(0xdcf0f5);
  const dawnColor = new T.Color(0xd9c8e6);
  const sunsetColor = new T.Color(0xf2bfa2);
  const darkColor = new T.Color(0x1b2450);
  S.background = dayColor.clone();

  const getThailandTime = () => {
    const now = new Date();
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(now);
      const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '12') % 24;
      const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
      return { h, m, mins: h * 60 + m, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
    } catch {
      const bkk = new Date(now.getTime() + 7 * 3600 * 1000);
      const h = bkk.getUTCHours();
      const m = bkk.getUTCMinutes();
      return { h, m, mins: h * 60 + m, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
    }
  };

  const applyLighting = () => {
    const th = getThailandTime();
    let phase: 'day' | 'dawn' | 'sunset' | 'night';

    if (lightMode === 'day') {
      phase = 'day';
    } else if (lightMode === 'night') {
      phase = 'night';
    } else {
      // เวลาจริงประเทศไทย (Asia/Bangkok)
      // 05:30–06:14 รุ่งเช้า | 06:15–17:29 กลางวัน | 17:30–18:44 ยามเย็น | 18:45–05:29 กลางคืน
      if (th.mins >= 330 && th.mins < 375) phase = 'dawn';
      else if (th.mins >= 375 && th.mins < 1050) phase = 'day';
      else if (th.mins >= 1050 && th.mins < 1125) phase = 'sunset';
      else phase = 'night';
    }

    night = phase === 'night';

    if (phase === 'day') {
      (S.background as THREE.Color).copy(dayColor);
      hemi.intensity = 0.75;
      sun.intensity = 0.6;
      lamps.forEach((l) => {
        l.intensity = 0;
      });
      signM.emissiveIntensity = 0;
      bulb.emissiveIntensity = 0.2;
    } else if (phase === 'dawn' || phase === 'sunset') {
      (S.background as THREE.Color).copy(phase === 'dawn' ? dawnColor : sunsetColor);
      hemi.intensity = 0.52;
      sun.intensity = 0.34;
      lamps.forEach((l) => {
        l.intensity = 0.55;
      });
      signM.emissiveIntensity = 0.45;
      bulb.emissiveIntensity = 0.65;
    } else {
      (S.background as THREE.Color).copy(darkColor);
      hemi.intensity = 0.3;
      sun.intensity = 0.12;
      lamps.forEach((l) => {
        l.intensity = 1.1;
      });
      signM.emissiveIntensity = 0.75;
      bulb.emissiveIntensity = 1;
    }

    if (lightMode === 'auto') {
      const icon = phase === 'night' ? '🌙' : phase === 'day' ? '☀️' : '🌅';
      opts.dayBtn.textContent = `${icon} ${th.label}`;
      opts.dayBtn.title = `อัตโนมัติตามเวลาไทย (${th.label} น.) — คลิกเพื่อสลับทดลองดู${night ? 'กลางวัน' : 'กลางคืน'}`;
    } else if (lightMode === 'day') {
      opts.dayBtn.textContent = '☀️ กลางวัน';
      opts.dayBtn.title = `โหมดกลางวัน (คลิกเพื่อกลับเป็นอัตโนมัติเวลาไทย ${th.label} น.)`;
    } else {
      opts.dayBtn.textContent = '🌙 กลางคืน';
      opts.dayBtn.title = `โหมดกลางคืน (คลิกเพื่อกลับเป็นอัตโนมัติเวลาไทย ${th.label} น.)`;
    }
  };

  const toggleDayNight = () => {
    if (lightMode === 'auto') {
      lightMode = night ? 'day' : 'night';
    } else {
      lightMode = 'auto';
    }
    applyLighting();
  };
  opts.dayBtn.onclick = toggleDayNight;
  applyLighting();
  const thailandClockTimer = setInterval(() => {
    if (lightMode === 'auto') applyLighting();
  }, 30000);

  /* Resize handles */
  const setupHandle = (btn: HTMLButtonElement, axis: 'x' | 'z') => {
    btn.onpointerdown = (e) => {
      e.preventDefault();
      const g = groups.find((gr) => gr.userData.it === sel);
      if (g) {
        drag = { g, axis };
        oc.enabled = false;
      }
    };
  };
  setupHandle(opts.hxBtn, 'x');
  setupHandle(opts.hzBtn, 'z');

  /* Event listeners */
  const onWinPointerMoveDoor = (e: PointerEvent) => {
    if (!door || !down || !e.isPrimary) return;
    const moveX = e.clientX - lastX;
    const moveY = e.clientY - lastY;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) {
      next = null;
      walkEntryGliding = false;
      opts.onWalkActivity?.();
    }
    wy += DIR * moveX * 0.0042;
    wp -= DIR * moveY * 0.0032;
    lastX = e.clientX;
    lastY = e.clientY;
    clampIn();
  };

  const onCanvasPointerMoveEdge = (e: PointerEvent) => {
    edge = 0;

    if (edit || drag || isAnyModalOpen()) {
      clearHover();
      return;
    }
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
        clearHover();
      } else if (e.pointerType !== 'mouse') {
        inspectShelfAt(e);
      }
      return;
    }
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      inspectShelfAt(e);
    }
  };

  const onCanvasPointerLeave = (e: PointerEvent) => {
    edge = 0;
    if (e.pointerType === 'mouse') {
      clearHover();
    }
  };
  const onWinBlur = () => {
    edge = 0;
    clearAllWalkInputs();
    clearHover();
  };

  const isTypingTarget = (target: EventTarget | null): boolean => {
    const elTarget = target as HTMLElement | null;
    if (!elTarget) return false;
    const tag = elTarget.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(elTarget.isContentEditable)
    );
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!door || isAnyModalOpen() || isTypingTarget(e.target)) return;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        walkKeys.forward = true;
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        walkKeys.backward = true;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        walkKeys.left = true;
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        walkKeys.right = true;
        break;
      case 'KeyQ':
        walkKeys.strafeLeft = true;
        break;
      case 'KeyE':
        walkKeys.strafeRight = true;
        break;
      case 'KeyR':
        e.preventDefault();
        resetWalkView();
        break;
      default:
        break;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        walkKeys.forward = false;
        break;
      case 'ArrowDown':
      case 'KeyS':
        walkKeys.backward = false;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        walkKeys.left = false;
        break;
      case 'ArrowRight':
      case 'KeyD':
        walkKeys.right = false;
        break;
      case 'KeyQ':
        walkKeys.strafeLeft = false;
        break;
      case 'KeyE':
        walkKeys.strafeRight = false;
        break;
      default:
        break;
    }
  };

  const onWheel = (e: WheelEvent) => {
    const target = e.target as Node | null;
    if ((target && dlg.contains(target)) || opts.isExternalModalOpen()) return;
    // ให้เลื่อนหน้าต่างรายการสินค้า/ช่องค้นหาได้ตามปกติเมื่อเคอร์เซอร์อยู่นอกแคนวาส 3D
    if (target && target !== el && !el.contains(target)) return;
    e.preventDefault();
    e.stopPropagation();
    clearHover();
    const u = e.deltaMode === 1 ? 16 : 1;
    const c = (v: number) => Math.max(-100, Math.min(100, v * u));
    const dx = c(e.deltaX);
    const dy = c(e.deltaY);
    fly = null;
    cancelWalkOut();
    if (door) {
      if (!e.ctrlKey) wy += dx * 0.0025;
      walk(-dy * (e.ctrlKey ? 0.03 : 0.006));
    } else {
      const v = cam.position.clone().sub(oc.target);
      if (!e.ctrlKey) v.applyAxisAngle(floor.normal, dx * 0.0025);
      v.setLength(Math.min(80, Math.max(1.05, v.length() * Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)))));
      cam.position.copy(oc.target).add(v);
    }
  };

  const onPreventGesture = (e: Event) => e.preventDefault();

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (!e.isPrimary || isAnyModalOpen()) return;
    fly = null;
    cancelWalkOut();
    down = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      pointerType: e.pointerType,
    };
    lastX = e.clientX;
    lastY = e.clientY;
    edge = 0;

    if (edit) {
      aim(e);
      const editHit = ray.intersectObjects(groups, true)[0];
      let o: THREE.Object3D | null = editHit?.object || null;
      while (o && !o.userData.it) o = o.parent;
      clearHover();
      select(o);
      const p = o && onFloor(e);
      if (o && p) {
        drag = { g: o as THREE.Group, dx: o.position.x - p.x, dz: o.position.z - p.z };
        oc.enabled = false;
      }
      return;
    }

    // ตรวจจับจากวัตถุชิ้นแรกที่ใกล้กล้องที่สุดเท่านั้น (intersects[0]) รวมผนัง กระจก เคาน์เตอร์ ตู้แช่ และชั้นวางทุกชิ้นเป็น Occluder
    const picked = pickClosestTarget(e);
    const maxReach = picked.kind === 'aisleSign' ? 6.5 : WALK_REACH_DISTANCE;
    const withinReach = !door || picked.kind === 'none' || picked.hit.distance <= maxReach;

    if (withinReach) {
      if (picked.kind === 'aisleSign') {
        down.aisleZoneCode = picked.zoneCode;
      } else if (picked.kind === 'door') {
        down.door = picked.hit.point.x;
      } else if (picked.kind === 'backdoor') {
        down.backDoorHit = true;
      } else if (picked.kind === 'gachapon') {
        down.gachaponHit = true;
      } else if (picked.kind === 'staff') {
        down.staffHit = true;
      } else if (picked.kind === 'shopNpc') {
        down.shopNpcHit = true;
      } else if (picked.kind === 'item') {
        down.g = picked.group;
        if (picked.item.code?.toUpperCase() === 'K1') {
          const fHit = findFridgeHitInfo(picked.hit.object);
          if (fHit.door) {
            down.fridgeDoor = fHit.door;
            down.fridgeDoorMesh = fHit.isDoorMesh;
          }
        }
      }
    }

    if (e.pointerType !== 'mouse') {
      const hitShelf = inspectShelfAt(e, true);
      touchPinned = hitShelf;
    }
  };

  const onWinPointerMoveDrag = (e: PointerEvent) => {
    if (!drag) return;
    const p = onFloor(e);
    if (!p) return;
    const i = drag.g.userData.it as ShopItem;
    if (drag.axis) {
      const d = p.sub(drag.g.position).applyAxisAngle(floor.normal, -i.rot);
      const val = Math.min(3, Math.max(0.5, Math.abs(d[drag.axis]) / (drag.axis === 'x' ? 1.1 : 0.55)));
      if (drag.axis === 'x') i.sx = val;
      else i.sz = val;
    } else {
      i.x = Math.min(12.5, Math.max(-12.5, p.x + (drag.dx || 0)));
      i.z = Math.min(9, Math.max(-8, p.z + (drag.dz || 0)));
    }
    place(drag.g);
  };

  const onWinPointerEnd = (e: PointerEvent) => {
    if (drag) {
      drag = null;
      oc.enabled = !door;
      save('layout');
    } else if (
      e.type === 'pointerup' &&
      !edit &&
      down &&
      Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6
    ) {
      const heldMs = performance.now() - down.t;
      if (down.pointerType !== 'mouse' && touchPinned && heldMs >= 300) {
        // Touch-and-hold keeps the instant floating shelf card visible without flying/opening modal
        down = null;
        return;
      }
      if (down.backDoorHit) {
        clearHover();
        setFocusedState(null);
        if (!stockUnlocked) {
          opts.onRequestStaffPin?.();
        } else if (opts.isStockRoomMode?.()) {
          // กดป้าย EXIT หรือประตูขณะอยู่ในโหมดเจ้าของร้าน เพื่อออกกลับไปหน้าแรกลูกค้าทันที
          opts.onExitOwnerMode?.();
        } else {
          // กดที่ประตูเมื่อปลดล็อกแล้ว เพื่อสลับเข้ามุมมองเจ้าของร้านทันที
          opts.onEnterOwnerMode?.();
        }
      } else if (down.gachaponHit) {
        clearHover();
        setFocusedState(null);
        opts.onOpenGachapon?.();
      } else if (down.staffHit) {
        clearHover();
        setFocusedState(null);
        opts.onOpenAssistant?.();
      } else if (down.shopNpcHit) {
        clearHover();
        shopStaffNpc.triggerGreeting(door ? cam.position : folks[0]?.position ?? null);
      } else if (down.aisleZoneCode) {
        clearHover();
        const zoneCode = down.aisleZoneCode;
        const anchor = aisleSignage.getZoneAnchor(zoneCode);
        aisleSignage.setHighlightedZones([zoneCode]);
        if (!door && anchor) {
          const t = new T.Vector3(anchor.x, 1.35, anchor.z);
          const p = new T.Vector3(anchor.x + 2.4, 7.2, anchor.z + 6.4);
          fly = { t, p };
        }
        opts.onOpenAislePicking?.(zoneCode, anchor?.sampleItem);
      } else {
        const it = down.g?.userData.it as ShopItem | undefined;
        if (it) {
          clearHover();
          const stayInWalk = door;
          const inStockMode = Boolean(opts.isStockRoomMode?.());
          if (it.code && it.code.toUpperCase() === 'K1') {
            const clickedDoor = down.fridgeDoor;
            if (clickedDoor && down.fridgeDoorMesh && k1FridgeDoorOpenState[clickedDoor] && !inStockMode) {
              // กดซ้ำที่บานประตูกระจกที่เปิดอยู่ เพื่อปิดประตูบานนั้นใน 3D
              setFridgeDoorOpen(clickedDoor, false);
              if (!stayInWalk) focusItem(it, down.g, false);
            } else {
              // เปิดประตูบานที่คลิกใน 3D พร้อมโฟกัสมุมมองและเปิดรายการสินค้าทันที
              if (clickedDoor && !inStockMode) {
                setFridgeDoorOpen(clickedDoor, true);
              }
              if (!stayInWalk) focusItem(it, down.g, false);
              if (!inStockMode && opts.onOpenAislePicking) {
                aisleSignage.setHighlightedZones(['K1']);
                opts.onOpenAislePicking('K1', it);
              } else if (opts.onOpenShelf) {
                opts.onOpenShelf({
                  item: it,
                  initialCategory: clickedDoor ? K1_DOOR_CATEGORY_MAP[clickedDoor] : undefined,
                  isStockRoomMode: inStockMode,
                });
              } else if (focusedItemId === it.id || stayInWalk) {
                shelf(it);
              }
            }
          } else if (it.code) {
            if (!stayInWalk) focusItem(it, down.g, false);
            if (!inStockMode && opts.onOpenAislePicking) {
              const mainZone = normalizeMainZone(it.code);
              aisleSignage.setHighlightedZones([mainZone]);
              opts.onOpenAislePicking(mainZone, it);
            } else if (opts.onOpenShelf) {
              opts.onOpenShelf({
                item: it,
                isStockRoomMode: inStockMode,
              });
            } else if (focusedItemId === it.id || stayInWalk) {
              shelf(it);
            }
          } else if (
            it.type === 'counter' &&
            (paymentQrEnabledFlag || inStockMode)
          ) {
            if (!stayInWalk) focusItem(it, down.g, false);
            opts.onOpenPaymentQr?.();
          } else if (!stayInWalk) {
            focusItem(it, down.g, false);
          }
        } else if (down.door != null) {
          clearHover();
          if (isCameraInsideShop()) {
            startWalkOut(down.door);
          } else {
            setDoor(true, true, down.door);
          }
        } else if (!door) {
          clearHover();
          focusSpot(e);
        } else {
          clearHover();
        }
      }
    }
    down = null;
  };

  const onResize = () => {
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.updateProjectionMatrix();
    R.setSize(window.innerWidth, window.innerHeight);
  };

  window.addEventListener('pointermove', onWinPointerMoveDoor);
  el.addEventListener('pointermove', onCanvasPointerMoveEdge);
  el.addEventListener('pointerleave', onCanvasPointerLeave);
  window.addEventListener('blur', onWinBlur);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('gesturestart', onPreventGesture);
  window.addEventListener('gesturechange', onPreventGesture);
  el.addEventListener('pointerdown', onCanvasPointerDown, true);
  window.addEventListener('pointermove', onWinPointerMoveDrag);
  window.addEventListener('pointerup', onWinPointerEnd);
  window.addEventListener('pointercancel', onWinPointerEnd);
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', onResize);

  route();

  /* เทศกาลอัตโนมัติตามปฏิทิน, เสียงบรรยากาศ & โหมดนับสต็อก */
  const loadedCfg = loadJson<Partial<ShopSettingsState>>('kookkik-set', {});
  const cfg: ShopSettingsState = {
    fest: typeof loadedCfg.fest === 'string' && loadedCfg.fest ? loadedCfg.fest : 'auto',
    sound: Boolean(loadedCfg.sound),
    stockCountingEnabled: Boolean(loadedCfg.stockCountingEnabled),
    showShopName: loadedCfg.showShopName === true,
    paymentQrEnabled: loadedCfg.paymentQrEnabled !== false,
  };
  let fg = new T.Group();
  let drops: THREE.Mesh[] = [];
  let blink: THREE.MeshStandardMaterial[] = [];
  let floatingBalloons: Array<{ obj: THREE.Object3D; baseY: number; phase: number; speed: number; amp: number }> = [];
  let activeConcreteFest: ConcreteFestivalId = 'normal';
  let festForcedNight = false;
  S.add(fg);
  const hat = new T.Group();
  bear.add(hat);

  function disposeObjectTree(root: THREE.Object3D) {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats) {
          if (mt && !disposedMats.has(mt)) {
            disposedMats.add(mt);
            const std = mt as THREE.MeshStandardMaterial;
            if (std.map) std.map.dispose();
            if (std.emissiveMap) std.emissiveMap.dispose();
            mt.dispose();
          }
        }
      }
    });
  }

  const glow = (c: number) => mat(c, { emissive: c, emissiveIntensity: 0.7 });
  const cone = (p: THREE.Object3D, r: number, h: number, c: number | string | THREE.Material, x: number, y: number, z: number) =>
    mesh(p, new T.ConeGeometry(r, h, 14), c, x, y, z);
  const ring = (p: THREE.Object3D, c: number | string | THREE.Material, x: number, y: number, z: number) =>
    mesh(p, new T.TorusGeometry(0.32, 0.09, 8, 20), c, x, y, z);

  function addBalloonBouquet(x: number, z: number, palette: number[], weightColor = 0xe0c088) {
    const bouquet = new T.Group();
    bouquet.position.set(x, 0, z);
    fg.add(bouquet);

    // Weighted decorative stand grounded flush at y = 0
    const weightMat = new T.MeshStandardMaterial({ color: weightColor, roughness: 0.35, metalness: 0.25 });
    const weightMesh = new T.Mesh(new T.CylinderGeometry(0.11, 0.15, 0.16, 12), weightMat);
    weightMesh.position.set(0, 0.08, 0);
    weightMesh.castShadow = false;
    bouquet.add(weightMesh);

    const balloonGeo = new T.SphereGeometry(0.22, 14, 12);
    const knotGeo = new T.ConeGeometry(0.04, 0.055, 8);
    const stringGeo = new T.CylinderGeometry(0.006, 0.006, 1, 5);
    const stringMat = new T.MeshStandardMaterial({ color: 0xf0e8dc, roughness: 0.75 });
    const balloonMats = palette.map(
      (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.2, metalness: 0.12 })
    );

    const offsets: Array<[number, number, number, number]> = [
      [0, 2.28, 0, 1.06],
      [-0.24, 1.98, 0.14, 0.96],
      [0.24, 2.02, 0.1, 0.98],
      [-0.14, 1.78, -0.18, 0.9],
      [0.16, 1.82, -0.16, 0.92],
    ];

    offsets.forEach(([ox, oy, oz, sc], idx) => {
      const m = balloonMats[idx % balloonMats.length];
      const bGroup = new T.Group();
      bGroup.position.set(ox, oy, oz);

      const body = new T.Mesh(balloonGeo, m);
      body.scale.set(0.92 * sc, 1.14 * sc, 0.92 * sc);
      body.castShadow = false;
      bGroup.add(body);

      const knot = new T.Mesh(knotGeo, m);
      knot.position.set(0, -0.25 * sc, 0);
      knot.castShadow = false;
      bGroup.add(knot);

      bouquet.add(bGroup);

      // Thin string connecting weighted base (0, 0.14, 0) up to balloon knot
      const startY = 0.14;
      const endY = oy - 0.26 * sc;
      const dx = ox;
      const dy = endY - startY;
      const dz = oz;
      const len = Math.hypot(dx, dy, dz);
      const str = new T.Mesh(stringGeo, stringMat);
      str.scale.set(1, len, 1);
      str.position.set(dx * 0.5, startY + dy * 0.5, dz * 0.5);
      str.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3(dx / len, dy / len, dz / len)
      );
      str.castShadow = false;
      bouquet.add(str);

      floatingBalloons.push({
        obj: bGroup,
        baseY: oy,
        phase: idx * 1.15 + x * 0.7,
        speed: 1.7 + (idx % 3) * 0.35,
        amp: 0.045,
      });
    });
  }

  function addBalloonArch(centerX: number, z: number, palette: number[]) {
    const archGroup = new T.Group();
    fg.add(archGroup);
    const balloonGeo = new T.SphereGeometry(0.2, 12, 10);
    const balloonMats = palette.map(
      (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.12 })
    );
    const count = 13;
    const halfSpan = 1.56;
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1); // 0..1
      const ang = Math.PI * frac; // 0..PI
      const bx = centerX - Math.cos(ang) * halfSpan;
      const by = 2.52 + Math.sin(ang) * 0.86;
      const bz = z + (i % 2 === 0 ? 0.06 : -0.04);
      const b = new T.Mesh(balloonGeo, balloonMats[i % balloonMats.length]);
      const sc = 0.88 + (i % 3) * 0.1;
      b.scale.set(sc, sc * 1.05, sc);
      b.position.set(bx, by, bz);
      b.castShadow = false;
      archGroup.add(b);
      floatingBalloons.push({
        obj: b,
        baseY: by,
        phase: i * 0.65,
        speed: 1.9,
        amp: 0.022,
      });
    }
  }

  function rain(n: number, colors: number | number[], r: number, speed: number) {
    const palette = Array.isArray(colors) ? colors : [colors];
    const mats = palette.map((c) => mat(c));
    const sharedGeo = new T.SphereGeometry(r, 7, 6);
    const count = isMobileOrTablet ? Math.round(n * 0.65) : n;
    for (let i = 0; i < count; i++) {
      const d = new T.Mesh(sharedGeo, mats[i % mats.length]);
      d.position.set(Math.random() * 24 - 12, Math.random() * 5, 5.6 + Math.random() * 5);
      d.castShadow = false;
      d.userData.v = speed * (0.7 + Math.random() * 0.6);
      fg.add(d);
      drops.push(d);
    }
  }

  function fest(settingKey: string) {
    const k = resolveActiveFestival(settingKey);
    activeConcreteFest = k;

    disposeObjectTree(fg);
    S.remove(fg);
    fg = new T.Group();
    S.add(fg);

    disposeObjectTree(hat);
    hat.clear();

    drops = [];
    blink = [];
    floatingBalloons = [];

    if (festForcedNight && k !== 'loy' && k !== 'halloween') {
      festForcedNight = false;
      lightMode = 'day';
      applyLighting();
    }

    const doorsX = [-4.4, 8.2];

    if (k === 'newyear') {
      const C = [0xffd86b, 0xfff3c4, 0xff9f43, 0x5fb894].map(glow);
      blink = C;
      // Sparkling gold & champagne fairy lights along awning
      for (let i = 0; i < 64; i++) {
        const x = -11 + i * 0.27;
        ball(fg, 0.065, C[i % 4], x, 3.04 - Math.abs(Math.sin(i * 0.42)) * 0.2, 5.22);
      }
      // Gold & champagne balloon pillar stand on far-left pavement beside the fridge
      const nyPillarX = -11.45;
      const nyPillarZ = 6.15;
      cyl(fg, 0.28, 0.1, 0xd9a520, nyPillarX, 0.05, nyPillarZ);
      cyl(fg, 0.05, 1.9, 0xe8c468, nyPillarX, 1.0, nyPillarZ);
      const balloonCols = [0xffd86b, 0xffffff, 0xff9f43, 0x5fb894];
      for (let i = 0; i < 12; i++) {
        const ang = i * 1.15;
        const h = 0.55 + i * 0.13;
        ball(
          fg,
          0.19,
          balloonCols[i % 4],
          nyPillarX + Math.cos(ang) * 0.26,
          h,
          nyPillarZ + Math.sin(ang) * 0.26
        );
      }
      // Glowing star topper on balloon pillar
      ball(fg, 0.2, C[0], nyPillarX, 2.22, nyPillarZ);
      // Festive "2027 / HNY" gold banner plaques beside entrance doors
      const bcv = document.createElement('canvas');
      bcv.width = 256;
      bcv.height = 128;
      const bgx = bcv.getContext('2d');
      if (bgx) {
        bgx.fillStyle = '#2d241e';
        bgx.fillRect(0, 0, 256, 128);
        bgx.strokeStyle = '#ffd86b';
        bgx.lineWidth = 8;
        bgx.strokeRect(8, 8, 240, 112);
        bgx.fillStyle = '#ffd86b';
        bgx.font = '700 34px Mali, sans-serif';
        bgx.textAlign = 'center';
        bgx.textBaseline = 'middle';
        bgx.fillText('HAPPY', 128, 44);
        bgx.fillStyle = '#ffffff';
        bgx.fillText('NEW YEAR', 128, 86);
      }
      const bTex = new T.CanvasTexture(bcv);
      const bMat = mat(0xffffff, { map: bTex });
      [-5.6, -3.2, 7, 9.4].forEach((x) => mesh(fg, new T.PlaneGeometry(0.68, 0.34), bMat, x, 1.8, 5.24));
      // Gold party hat on bear
      cone(hat, 0.28, 0.65, 0xffd86b, 0, 1.82, 0);
      cyl(hat, 0.29, 0.08, 0xffffff, 0, 1.5, 0);
      ball(hat, 0.09, C[0], 0, 2.16, 0);
      rain(95, [0xffd86b, 0xffffff, 0xff9f43], 0.045, 0.9);
    }

    if (k === 'xmas') {
      const C = [0xff3b3b, 0xffd23f, 0x3bd16f, 0x4aa8ff].map(glow);
      blink = C;
      for (let i = 0; i < 70; i++) {
        const x = -11 + i * 0.245;
        ball(fg, 0.07, C[i % 4], x, 3.05 - Math.abs(Math.sin(i * 0.4)) * 0.22, 5.22);
        ball(fg, 0.09, i % 2 ? 0xd9a520 : 0xc0c8d0, x, 3.1, 5.14);
      }
      for (let i = 0; i < 3; i++) cone(fg, 0.75 - i * 0.17, 0.8, 0x2f7d4f, -9.8, 0.7 + i * 0.45, 7);
      ball(fg, 0.14, C[1], -9.8, 2.15, 7);
      for (let i = 0; i < 9; i++) {
        ball(fg, 0.08, C[i % 4], -9.8 + Math.sin(i * 2) * 0.45, 0.6 + i * 0.14, 7 + Math.cos(i * 2) * 0.45);
      }
      [0xd9534f, 0x4a7fd0, 0xffd23f].forEach((c, i) => {
        box(fg, 0.4, 0.35, 0.4, c, -9 + i * 0.5, 0.18, 7.3);
        box(fg, 0.42, 0.36, 0.08, 0xffffff, -9 + i * 0.5, 0.18, 7.3);
      });
      doorsX.forEach((x) => {
        ring(fg, 0x2f7d4f, x, 1.8, 5.16);
        ball(fg, 0.1, 0xd9302c, x, 1.5, 5.26);
      });
      cone(hat, 0.32, 0.7, 0xd9302c, 0, 1.82, 0);
      cyl(hat, 0.33, 0.12, 0xffffff, 0, 1.48, 0);
      ball(hat, 0.1, 0xffffff, 0, 2.18, 0);
      rain(95, 0xffffff, 0.045, 0.8);
    }

    if (k === 'cny') {
      const red = glow(0xc81e1e);
      [-9.5, -7.2, -6.1, -2.7, -0.5, 1.7, 3.9, 6.6, 9.8].forEach((x) => {
        ball(fg, 0.27, red, x, 2.3, 5.5).scale.y = 0.8;
        cyl(fg, 0.12, 0.06, 0xe0b23c, x, 2.53, 5.5);
        cyl(fg, 0.12, 0.06, 0xe0b23c, x, 2.07, 5.5);
        box(fg, 0.05, 0.25, 0.05, 0xe0b23c, x, 1.9, 5.5);
      });
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = '#c81e1e';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#ffd86b';
        g.font = '700 88px serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('福', 64, 68);
      }
      const fTex = new T.CanvasTexture(c);
      const fm = mat(0xffffff, { map: fTex });
      [-5.6, -3.2, 7, 9.4].forEach((x) => mesh(fg, new T.PlaneGeometry(0.5, 0.5), fm, x, 1.7, 5.24));
      cyl(fg, 0.35, 0.5, 0xc81e1e, -9.8, 0.25, 7, 0.25);
      ball(fg, 0.6, 0x2f7d4f, -9.8, 1.05, 7);
      for (let i = 0; i < 16; i++) {
        ball(fg, 0.1, 0xff8a1f, -9.8 + Math.sin(i * 2.4) * 0.55, 0.75 + i * 0.045, 7 + Math.cos(i * 2.4) * 0.55);
      }
      box(fg, 0.5, 0.05, 0.6, 0xe0b23c, -0.8, 0.98, 3.7);
      for (let i = 0; i < 3; i++) {
        ball(fg, 0.11, 0xff8a1f, -0.95 + i * 0.15, 1.1, 3.55);
        box(fg, 0.16, 0.03, 0.25, 0xc81e1e, -0.95 + i * 0.15, 1.03, 3.9);
      }
      box(hat, 0.54, 0.55, 0.42, 0xc81e1e, 0, 0.65, 0);
      box(hat, 0.3, 0.08, 0.44, 0xe0b23c, 0, 0.92, 0);
      for (let i = 0; i < 3; i++) ball(hat, 0.035, 0xe0b23c, 0, 0.8 - i * 0.14, 0.23);
    }

    if (k === 'valentine') {
      const C = [0xff6b9d, 0xe84368, 0xffb8cf].map(glow);
      blink = C;
      // Pink & rose glowing heart garland across storefront
      for (let i = 0; i < 56; i++) {
        const x = -11 + i * 0.31;
        ball(fg, 0.068, C[i % 3], x, 3.04 - Math.abs(Math.sin(i * 0.45)) * 0.22, 5.22);
      }
      // Rose bouquet planter & pastel gift boxes outside left corner
      cyl(fg, 0.32, 0.45, 0xfff0f5, -9.8, 0.23, 7, 0.24);
      ball(fg, 0.52, 0x3b8c5a, -9.8, 0.85, 7);
      for (let i = 0; i < 14; i++) {
        ball(
          fg,
          0.11,
          i % 2 === 0 ? 0xe84368 : 0xff85b3,
          -9.8 + Math.sin(i * 2.1) * 0.42,
          0.7 + i * 0.04,
          7 + Math.cos(i * 2.1) * 0.42
        );
      }
      [0xff85b3, 0xe84368].forEach((c, i) => {
        box(fg, 0.38, 0.32, 0.38, c, -9 + i * 0.48, 0.16, 7.25);
        box(fg, 0.4, 0.33, 0.07, 0xffffff, -9 + i * 0.48, 0.16, 7.25);
      });
      // Pink rose wreaths on both entrance doors
      doorsX.forEach((x) => {
        ring(fg, 0xff6b9d, x, 1.82, 5.16);
        ball(fg, 0.11, 0xe84368, x - 0.11, 1.9, 5.24);
        ball(fg, 0.11, 0xe84368, x + 0.11, 1.9, 5.24);
        cone(fg, 0.16, 0.24, 0xe84368, x, 1.72, 5.24).rotation.x = Math.PI;
      });
      // Bear pink vest & cute bow
      box(hat, 0.54, 0.55, 0.42, 0xff85b3, 0, 0.65, 0);
      ball(hat, 0.12, 0xe84368, -0.11, 1.54, 0.12);
      ball(hat, 0.12, 0xe84368, 0.11, 1.54, 0.12);
      ball(hat, 0.07, 0xffffff, 0, 1.54, 0.16);
      rain(85, [0xff85b3, 0xffd1e3, 0xe84368], 0.045, 0.65);
    }

    if (k === 'songkran') {
      const F5 = [0xff5c8a, 0xffd23f, 0x35c46a, 0x35a7ff, 0xff8a1f];
      for (let i = 0; i < 50; i++) {
        const f = cone(fg, 0.17, 0.34, F5[i % 5], -10.8 + i * 0.44, 2.95 - Math.abs(Math.sin(i * 0.45)) * 0.25, 5.3);
        f.rotation.x = Math.PI;
        f.scale.z = 0.1;
      }
      [0, 1, 2].forEach((i) => {
        cyl(fg, 0.22, 0.2, 0xc7ccd4, -9.6 + i * 0.4, 0.1, 6.6 + i * 0.3, 0.15);
        box(fg, 0.45, 0.13, 0.1, F5[i + 1], -5.9, 0.45 + i * 0.2, 6.3);
        box(fg, 0.1, 0.22, 0.09, F5[i], -6, 0.33 + i * 0.2, 6.3);
      });
      doorsX.forEach((x) => {
        ring(fg, 0xfff6e0, x, 1.8, 5.16);
        for (let i = 0; i < 8; i++) {
          ball(fg, 0.08, F5[i % 2], x + Math.cos(i * 0.79) * 0.32, 1.8 + Math.sin(i * 0.79) * 0.32, 5.22);
        }
        box(fg, 0.1, 0.45, 0.05, 0xffd23f, x, 1.25, 5.18);
      });
      box(hat, 0.54, 0.55, 0.42, 0x35a7ff, 0, 0.65, 0);
      for (let i = 0; i < 9; i++) {
        ball(hat, 0.05, F5[i % 3], -0.17 + (i % 3) * 0.17, 0.47 + ((i / 3) | 0) * 0.18, 0.22);
      }
      rain(90, 0x7fd0ff, 0.04, 2.4);
    }

    if (k === 'mother') {
      const MCols = [0x5dade2, 0xffffff, 0x85c1e9];
      // Light blue & white pennant flags across storefront
      for (let i = 0; i < 48; i++) {
        const f = cone(fg, 0.16, 0.32, MCols[i % 3], -10.8 + i * 0.46, 2.95 - Math.abs(Math.sin(i * 0.45)) * 0.22, 5.3);
        f.rotation.x = Math.PI;
        f.scale.z = 0.1;
      }
      // Jasmine floral wreaths on entrance doors
      doorsX.forEach((x) => {
        ring(fg, 0xffffff, x, 1.8, 5.16);
        for (let i = 0; i < 8; i++) {
          ball(fg, 0.075, 0xffffff, x + Math.cos(i * 0.79) * 0.32, 1.8 + Math.sin(i * 0.79) * 0.32, 5.22);
        }
        box(fg, 0.12, 0.42, 0.05, 0x5dade2, x, 1.28, 5.18);
      });
      // Potted jasmine shrub outside
      cyl(fg, 0.33, 0.46, 0x85c1e9, -9.8, 0.23, 7, 0.24);
      ball(fg, 0.56, 0x2f855a, -9.8, 0.92, 7);
      for (let i = 0; i < 16; i++) {
        ball(fg, 0.085, 0xffffff, -9.8 + Math.sin(i * 2.2) * 0.48, 0.72 + i * 0.04, 7 + Math.cos(i * 2.2) * 0.48);
      }
      // Bear sky-blue shirt & white jasmine badge
      box(hat, 0.54, 0.55, 0.42, 0x5dade2, 0, 0.65, 0);
      ball(hat, 0.07, 0xffffff, 0.14, 0.76, 0.23);
      rain(75, [0xffffff, 0xd6eaf8], 0.04, 0.65);
    }

    if (k === 'halloween') {
      const C = [0xff7f27, 0x9b59b6, 0x7bed9f].map(glow);
      blink = C;
      // Spooky purple & orange fairy lights
      for (let i = 0; i < 58; i++) {
        const x = -11 + i * 0.3;
        ball(fg, 0.07, C[i % 3], x, 3.04 - Math.abs(Math.sin(i * 0.45)) * 0.22, 5.22);
      }
      // Jack-o'-lantern pumpkins outside storefront
      const drawPumpkin = (px: number, py: number, pz: number, r: number) => {
        const body = ball(fg, r, 0xff7f27, px, py, pz);
        body.scale.set(1.12, 0.85, 1.05);
        cyl(fg, r * 0.15, r * 0.35, 0x3b6e22, px, py + r * 0.88, pz);
        // Glowing eyes & smile
        ball(fg, r * 0.14, C[0], px - r * 0.34, py + r * 0.15, pz + r * 0.92);
        ball(fg, r * 0.14, C[0], px + r * 0.34, py + r * 0.15, pz + r * 0.92);
        box(fg, r * 0.72, r * 0.16, r * 0.12, C[0], px, py - r * 0.22, pz + r * 0.94);
      };
      drawPumpkin(-9.8, 0.34, 7, 0.42);
      drawPumpkin(-9.05, 0.24, 7.25, 0.28);
      drawPumpkin(-9.8, 0.92, 7, 0.27);
      drawPumpkin(6.4, 0.26, 6.2, 0.3);
      // Cute hanging white ghosts under awning
      [-7.4, -1.6, 4.2, 10.2].forEach((x) => {
        ball(fg, 0.2, 0xfafafa, x, 2.42, 5.45);
        cyl(fg, 0.2, 0.26, 0xfafafa, x, 2.24, 5.45, 0.22);
        ball(fg, 0.032, 0x222222, x - 0.07, 2.44, 5.63);
        ball(fg, 0.032, 0x222222, x + 0.07, 2.44, 5.63);
      });
      // Cute purple witch hat on bear
      cyl(hat, 0.46, 0.05, 0x4a235a, 0, 1.48, 0);
      cone(hat, 0.28, 0.72, 0x5b2c6f, 0, 1.85, 0);
      cyl(hat, 0.27, 0.08, 0xff7f27, 0, 1.54, 0);
      festForcedNight = true;
      lightMode = 'night';
      applyLighting();
    }

    if (k === 'loy') {
      const a = glow(0xffc46b);
      const b = glow(0xff8a3d);
      for (let i = 0; i < 14; i++) {
        const x = -10 + i * 1.55;
        cyl(fg, 0.18, 0.4, i % 2 ? a : b, x, 2.3, 5.5, 0.14);
        cyl(fg, 0.2, 0.05, 0x7a3b1d, x, 2.53, 5.5);
        box(fg, 0.04, 0.3, 0.02, 0xe0b23c, x, 1.95, 5.5);
      }
      box(fg, 2.2, 0.1, 0.9, OAK, -9.3, 0.7, 7);
      for (const x of [-10.3, -8.3]) box(fg, 0.1, 0.7, 0.7, DK, x, 0.35, 7);
      for (let i = 0; i < 4; i++) {
        const x = -10 + i * 0.48;
        cyl(fg, 0.2, 0.12, 0x3c8c3c, x, 0.82, 7);
        for (let j = 0; j < 7; j++) {
          cone(fg, 0.06, 0.16, 0x57a84a, x + Math.cos(j * 0.9) * 0.18, 0.93, 7 + Math.sin(j * 0.9) * 0.18);
        }
        ball(fg, 0.09, 0xff8fb0, x, 0.92, 7);
        cyl(fg, 0.012, 0.25, a, x, 1.05, 7);
      }
      box(hat, 0.54, 0.55, 0.42, 0x7a2f6b, 0, 0.65, 0);
      box(hat, 0.14, 0.7, 0.45, 0xe0b23c, 0, 0.66, 0).rotation.z = 0.75;
      cone(hat, 0.2, 0.35, 0xe0b23c, 0, 2, 0);
      festForcedNight = true;
      lightMode = 'night';
      applyLighting();
    }

    if (k === 'father') {
      const FCols = [0xf4c430, 0xffa502, 0xfff3b0];
      // Golden marigold yellow pennant flags across storefront
      for (let i = 0; i < 48; i++) {
        const f = cone(fg, 0.16, 0.32, FCols[i % 3], -10.8 + i * 0.46, 2.95 - Math.abs(Math.sin(i * 0.45)) * 0.22, 5.3);
        f.rotation.x = Math.PI;
        f.scale.z = 0.1;
      }
      // Marigold flower garlands on entrance doors
      doorsX.forEach((x) => {
        ring(fg, 0xf4c430, x, 1.8, 5.16);
        for (let i = 0; i < 8; i++) {
          ball(fg, 0.08, i % 2 === 0 ? 0xffa502 : 0xffd84d, x + Math.cos(i * 0.79) * 0.32, 1.8 + Math.sin(i * 0.79) * 0.32, 5.22);
        }
        box(fg, 0.12, 0.42, 0.05, 0xf4c430, x, 1.28, 5.18);
      });
      // Potted golden marigold display outside
      cyl(fg, 0.33, 0.46, 0xd9a520, -9.8, 0.23, 7, 0.24);
      ball(fg, 0.56, 0x2f7d4f, -9.8, 0.92, 7);
      for (let i = 0; i < 16; i++) {
        ball(fg, 0.095, i % 2 === 0 ? 0xffa502 : 0xffd84d, -9.8 + Math.sin(i * 2.3) * 0.48, 0.74 + i * 0.04, 7 + Math.cos(i * 2.3) * 0.48);
      }
      // Bear warm yellow shirt
      box(hat, 0.54, 0.55, 0.42, 0xf4c430, 0, 0.65, 0);
      rain(75, [0xffd84d, 0xffa502], 0.04, 0.7);
    }

    // Storefront 3D helium balloons (color-matched to the active festival or clean pastel palette on regular days)
    const balloonThemeMap: Record<
      ConcreteFestivalId,
      { palette: number[]; weight: number; withArch: boolean; bothDoors: boolean }
    > = {
      normal: {
        palette: [0x5fb894, 0xfaf6f0, 0xd96b43, 0xffd86b, 0x8fd6c0],
        weight: 0xd8b899,
        withArch: false,
        bothDoors: false,
      },
      newyear: {
        palette: [0xffd86b, 0xffffff, 0xff9f43, 0x5fb894],
        weight: 0xd9a520,
        withArch: true,
        bothDoors: true,
      },
      xmas: {
        palette: [0xd9302c, 0x2f7d4f, 0xffd23f, 0xffffff],
        weight: 0xd9a520,
        withArch: true,
        bothDoors: true,
      },
      cny: {
        palette: [0xc81e1e, 0xffd86b, 0xe84343],
        weight: 0xc81e1e,
        withArch: false,
        bothDoors: true,
      },
      valentine: {
        palette: [0xff6b9d, 0xe84368, 0xfff0f5, 0xffb8cf],
        weight: 0xe84368,
        withArch: true,
        bothDoors: true,
      },
      songkran: {
        palette: [0xff5c8a, 0xffd23f, 0x35c46a, 0x35a7ff, 0xff8a1f],
        weight: 0x35a7ff,
        withArch: true,
        bothDoors: true,
      },
      mother: {
        palette: [0x5dade2, 0xffffff, 0x85c1e9],
        weight: 0x5dade2,
        withArch: false,
        bothDoors: true,
      },
      halloween: {
        palette: [0xff7f27, 0x7d3c98, 0x2c2c34, 0xf39c12],
        weight: 0x4a235a,
        withArch: false,
        bothDoors: true,
      },
      loy: {
        palette: [0xffc46b, 0xff8a3d, 0xff8fb0],
        weight: 0xe0b23c,
        withArch: false,
        bothDoors: true,
      },
      father: {
        palette: [0xf4c430, 0xffa502, 0xfff3b0],
        weight: 0xd9a520,
        withArch: false,
        bothDoors: true,
      },
    };
    const bCfg = balloonThemeMap[k];
    addBalloonBouquet(-5.95, 5.65, bCfg.palette, bCfg.weight);
    if (bCfg.bothDoors) {
      addBalloonBouquet(6.55, 5.65, bCfg.palette, bCfg.weight);
      addBalloonBouquet(9.85, 5.65, bCfg.palette, bCfg.weight);
    }
    if (bCfg.withArch) {
      addBalloonArch(-4.4, 6.02, bCfg.palette);
    }
  }
  fest(cfg.fest);

  // Automatic date check every 15 minutes and when returning to tab (switches festival seamlessly at midnight)
  const checkAutoFestivalDate = () => {
    if (cfg.fest !== 'auto') return;
    const nextConcrete = resolveActiveFestival('auto');
    if (nextConcrete !== activeConcreteFest) {
      fest('auto');
      sound();
    }
  };
  const autoFestInterval = window.setInterval(checkAutoFestivalDate, 15 * 60 * 1000);
  const onFestVisibilityChange = () => {
    if (!document.hidden) checkAutoFestivalDate();
  };
  document.addEventListener('visibilitychange', onFestVisibilityChange);

  let ac: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function sound() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (!cfg.sound) {
      ac?.suspend().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    ac = ac || new AudioCtx();
    ac.resume().catch(() => {});
    const notesMap: Record<ConcreteFestivalId, number[]> = {
      normal: [523, 659, 784, 880],
      newyear: [523, 659, 784, 1047],
      xmas: [659, 784, 988, 1319],
      cny: [587, 659, 880, 988],
      valentine: [523, 659, 784, 988],
      songkran: [523, 587, 698, 880],
      mother: [440, 523, 659, 784],
      halloween: [330, 392, 466, 523],
      loy: [392, 440, 523, 659],
      father: [494, 587, 740, 880],
    };
    const N = notesMap[activeConcreteFest] || [523, 659];
    let n = 0;
    const playChime = () => {
      if (!ac || !cfg.sound) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = ac.currentTime;
      o.frequency.value = N[(n++ * 3 + ((Math.random() * 2) | 0)) % N.length];
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 1.3);
    };
    playChime();
    timer = setInterval(playChime, 700);
  }

  const onFirstPointer = () => {
    if (cfg.sound) sound();
  };
  window.addEventListener('pointerdown', onFirstPointer, { once: true, capture: true });

  function settings() {
    const activeInfo = FESTIVAL_CATALOG[activeConcreteFest];
    const upcoming = getNextUpcomingFestival();
    const autoHint =
      cfg.fest === 'auto'
        ? activeConcreteFest === 'normal'
          ? `ระบบอัตโนมัติ: วันนี้เป็นวันปกติ (เทศกาลถัดไป: ${upcoming.info.label} ${upcoming.dateLabel})`
          : `ระบบอัตโนมัติ: วันนี้กำลังตกแต่งธีม ${activeInfo.label}`
        : `เลือกธีมด้วยตนเอง: ${FEST_SETTING_LABEL_MAP[cfg.fest] || activeInfo.label}`;

    openDialog(
      '<h3>หน้าตั้งค่า</h3><p>ธีมเทศกาลของร้าน</p><div class="row">' +
        FESTIVAL_OPTIONS.map(
          ({ id, label }) => `<button data-f="${id}" class="${id === cfg.fest ? 'p' : ''}">${label}</button>`
        ).join('') +
        `</div><small style="display:block;color:#7a6252;margin:6px 0 10px;line-height:1.45">${esc(autoHint)}</small>` +
        `<div class="row"><button id="snd">${
          cfg.sound ? '🔊 เสียงบรรยากาศ: เปิด' : '🔇 เสียงบรรยากาศ: ปิด'
        }</button></div>` +
        `<p style="margin-top:12px">การแสดงชื่อร้าน</p>` +
        `<div class="row"><button id="brand-toggle" class="${cfg.showShopName ? 'p' : ''}">${
          cfg.showShopName ? '🏪 ชื่อร้าน: เปิดแสดง' : '🙈 ชื่อร้าน: ปิดซ่อนอยู่'
        }</button></div>` +
        `<p style="margin-top:12px">ระบบนับสต็อกสินค้า</p>` +
        `<div class="row"><button id="stk-toggle" class="${cfg.stockCountingEnabled ? 'p' : ''}">${
          cfg.stockCountingEnabled
            ? '📦 ระบบนับสต็อกสินค้า: เปิด (โหมดนับสต็อก)'
            : '📋 ระบบนับสต็อกสินค้า: ปิด (โหมดไม่นับสต็อก)'
        }</button></div>` +
        `<small style="display:block;color:#7a6252;margin-bottom:8px;line-height:1.5">${
          cfg.stockCountingEnabled
            ? 'แสดงช่องจำนวนคงเหลือในห้องสต็อค และแสดงสถานะจำนวนคงเหลือให้ลูกค้าเห็น'
            : 'ค่าเริ่มต้น: ซ่อนช่องจำนวนคงเหลือทั้งฝั่งห้องสต็อคและฝั่งลูกค้า เน้นดูตำแหน่งของและลองคำนวณราคา'
        }</small>`
    );
    dlg.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => {
      b.onclick = () => {
        cfg.fest = b.dataset.f || 'auto';
        putJson('kookkik-set', cfg);
        fest(cfg.fest);
        sound();
        opts.onSettingsChanged?.({ ...cfg });
        settings();
      };
    });
    const sndBtn = dlg.querySelector<HTMLButtonElement>('#snd');
    if (sndBtn) {
      sndBtn.onclick = () => {
        cfg.sound = !cfg.sound;
        putJson('kookkik-set', cfg);
        sound();
        opts.onSettingsChanged?.({ ...cfg });
        settings();
      };
    }
    const brandBtn = dlg.querySelector<HTMLButtonElement>('#brand-toggle');
    if (brandBtn) {
      brandBtn.onclick = () => {
        cfg.showShopName = !cfg.showShopName;
        showShopNameFlag = cfg.showShopName;
        putJson('kookkik-set', cfg);
        sign();
        opts.onSettingsChanged?.({ ...cfg });
        settings();
      };
    }
    const stkBtn = dlg.querySelector<HTMLButtonElement>('#stk-toggle');
    if (stkBtn) {
      stkBtn.onclick = () => {
        cfg.stockCountingEnabled = !cfg.stockCountingEnabled;
        putJson('kookkik-set', cfg);
        opts.onSettingsChanged?.({ ...cfg });
        settings();
      };
    }
  }
  opts.settingsBtn.onclick = settings;

  function putHandle(btn: HTMLButtonElement, v: THREE.Vector3) {
    v.project(cam);
    btn.style.display = v.z < 1 ? 'block' : 'none';
    btn.style.left = ((v.x + 1) / 2) * window.innerWidth + 'px';
    btn.style.top = ((1 - v.y) / 2) * window.innerHeight + 'px';
  }

  const clock = new T.Clock();
  const _handleVec = new T.Vector3();
  const _shopCamFwd = new T.Vector3();
  const _shopCamRight = new T.Vector3();
  const _shopMoveDir = new T.Vector3();
  const _chibiColPos = new T.Vector3();
  let manualShopWalkHoldTimer = 0;
  let manualShopWalkCycle = 0;

  R.setAnimationLoop(() => {
    if (document.hidden) {
      clock.getDelta();
      return;
    }
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    const modalBlockedNow = isAnyModalOpen();
    const overviewJoyFwd =
      !door && !edit && !modalBlockedNow
        ? (virtualWalkKeys.forward ? 1 : 0) - (virtualWalkKeys.backward ? 1 : 0)
        : 0;
    const overviewJoyRight =
      !door && !edit && !modalBlockedNow
        ? (virtualWalkKeys.right ? 1 : 0) - (virtualWalkKeys.left ? 1 : 0)
        : 0;
    const hasOverviewManualMove = overviewJoyFwd !== 0 || overviewJoyRight !== 0;

    for (let fi = 0; fi < folks.length; fi++) {
      const f = folks[fi];
      if (fi === 0 && (hasOverviewManualMove || manualShopWalkHoldTimer > 0)) {
        if (hasOverviewManualMove) {
          characterWalk = null;
          manualShopWalkHoldTimer = 5.5;
          cam.getWorldDirection(_shopCamFwd);
          _shopCamFwd.y = 0;
          if (_shopCamFwd.lengthSq() < 1e-6) {
            _shopCamFwd.set(0, 0, -1);
          } else {
            _shopCamFwd.normalize();
          }
          _shopCamRight.set(-_shopCamFwd.z, 0, _shopCamFwd.x);

          _shopMoveDir
            .set(0, 0, 0)
            .addScaledVector(_shopCamFwd, overviewJoyFwd)
            .addScaledVector(_shopCamRight, overviewJoyRight);
          const dirLen = _shopMoveDir.length();
          if (dirLen > 1e-5) {
            _shopMoveDir.divideScalar(dirLen);
            const stepSpeed = 3.45;
            _chibiColPos.set(
              f.position.x + _shopMoveDir.x * stepSpeed * dt,
              WALK_EYE_HEIGHT,
              f.position.z + _shopMoveDir.z * stepSpeed * dt
            );
            resolveWalkCollision(_chibiColPos, 0.36);
            f.position.x = _chibiColPos.x;
            f.position.z = _chibiColPos.z;

            const targetYaw = Math.atan2(_shopMoveDir.x, _shopMoveDir.z);
            let yawDiff = targetYaw - f.rotation.y;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            f.rotation.y += yawDiff * Math.min(1, dt * 14);

            manualShopWalkCycle += dt * 11.5;
            const swing = Math.sin(manualShopWalkCycle) * 0.62;
            f.rotation.z = swing * 0.06;
            f.legs[0].rotation.x = swing;
            f.legs[1].rotation.x = -swing;
          }
        } else {
          manualShopWalkHoldTimer = Math.max(0, manualShopWalkHoldTimer - dt);
          f.rotation.z *= Math.max(0, 1 - dt * 10);
          f.legs[0].rotation.x *= Math.max(0, 1 - dt * 10);
          f.legs[1].rotation.x *= Math.max(0, 1 - dt * 10);
        }
        continue;
      }
      if (fi === 0 && characterWalk) {
        const [wx, wz] = characterWalk.waypoints[characterWalk.stepIndex];
        const dx = wx - f.position.x;
        const dz = wz - f.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.09) {
          f.position.x = wx;
          f.position.z = wz;
          if (characterWalk.stepIndex < characterWalk.waypoints.length - 1) {
            characterWalk.stepIndex++;
          } else {
            // ถึงหน้าเชลฟ์เป้าหมายแล้ว: หันหน้าเข้าหาเชลฟ์ หยุดนิ่ง เปล่งแสงสีเขียวมิ้น และเปิดรายการหมวดนั้น
            f.rotation.y = Math.atan2(characterWalk.faceX - f.position.x, characterWalk.faceZ - f.position.z);
            f.rotation.z = 0;
            f.legs[0].rotation.x = 0;
            f.legs[1].rotation.x = 0;
            f.wait = 7.5;
            const arrived = characterWalk;
            characterWalk = null;
            triggerShelfMintHighlight(arrived.group);
            if (arrived.openPanel) {
              opts.onOpenShelf?.({
                item: arrived.item,
                initialCategory: arrived.category,
                highlightProductId: arrived.productId,
                isStockRoomMode: Boolean(opts.isStockRoomMode?.()),
              });
            }
            continue;
          }
        } else {
          const step = Math.min(d, dt * 4.4);
          f.position.x += (dx / d) * step;
          f.position.z += (dz / d) * step;
          f.rotation.y = Math.atan2(dx, dz);
          const w = Math.sin(t * 14) * 0.72;
          f.rotation.z = w * 0.08;
          f.legs[0].rotation.x = w;
          f.legs[1].rotation.x = -w;
        }
        continue;
      }

      const idx = f.n ?? 0;
      const [x, z] = PATH[idx];
      const dx = x - f.position.x;
      const dz = z - f.position.z;
      const d = Math.hypot(dx, dz);
      let w = 0;
      if ((f.wait ?? 0) > 0) {
        f.wait = (f.wait ?? 0) - dt;
        f.rotation.z = Math.sin(t * 2) * 0.04;
      } else if (d < 0.05) {
        f.n = (idx + 1) % PATH.length;
        f.wait = [3, 5, 6].includes((f.n + 8) % 9) ? 2.5 : 0;
      } else {
        const s = Math.min(d, dt * 1.1);
        f.position.x += (dx / d) * s;
        f.position.z += (dz / d) * s;
        f.rotation.y = Math.atan2(dx, dz);
        w = Math.sin(t * 9) * 0.6;
        f.rotation.z = w * 0.08;
      }
      f.legs[0].rotation.x = w;
      f.legs[1].rotation.x = -w;
    }

    // แอนิเมชันวงแสงไฮไลต์สีเขียวมิ้น (#5FB894) เมื่อนำทางไปที่เชลฟ์ 2-3 วินาที
    if (navHighlightTimer > 0) {
      navHighlightTimer = Math.max(0, navHighlightTimer - dt);
      const progress = 1 - navHighlightTimer / NAV_HIGHLIGHT_DURATION;
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5);
      const fade = navHighlightTimer < 0.55 ? navHighlightTimer / 0.55 : 1;
      navGlowMat.opacity = (0.14 + pulse * 0.16) * fade;
      navRingMat.opacity = (0.45 + pulse * 0.4) * fade;
      const baseScale = Math.max(0.9, Math.max(navSize.x, navSize.z) * 0.65);
      const ringScale = baseScale * (1 + Math.sin(progress * Math.PI * 3) * 0.12);
      navRing.scale.set(ringScale, 1, ringScale);
      if (navHighlightTimer <= 0) {
        navHelper.visible = false;
        navGlow.visible = false;
        navRing.visible = false;
      }
    }

    bear.position.y = Math.abs(Math.sin(t * 2.5)) * 0.06;
    bear.rotation.z = Math.sin(t * 2) * 0.07;

    // Update walking & shelf-restocking Voxel Shop Staff NPC (lightweight per-frame update)
    shopStaffNpc.update(dt, t, {
      playerPos: folks[0]?.position ?? null,
      walkCamPos: cam.position,
      isWalkMode: door,
      isEditMode: edit,
      isModalOpen: modalBlockedNow,
      resolveCollision: resolveWalkCollision,
    });

    // Update 3D floating pastel aisle balloons (wind sway, string tie, camera-facing letter & hover/highlight bounce)
    aisleSignage.update(t, dt, door, cam.position);

    for (const s of steam) {
      const k = (t * 0.4 + s.userData.st) % 1;
      s.position.y = 1.3 + k * 0.9;
      s.position.x = -0.6 + Math.sin(k * 6) * 0.08;
      s.scale.setScalar(0.4 + k * (1 - k) * 3);
    }

    // Festival animation (drops, blinking lights & gently floating 3D balloons)
    for (const d of drops) {
      d.position.y -= (d.userData.v || 1) * dt;
      if (d.position.y < 0) d.position.y = 5;
    }
    blink.forEach((m, i) => {
      m.emissiveIntensity = Math.sin(t * 4 + i * 1.6) > 0 ? 1 : 0.15;
    });
    for (let bi = 0; bi < floatingBalloons.length; bi++) {
      const fb = floatingBalloons[bi];
      fb.obj.position.y = fb.baseY + Math.sin(t * fb.speed + fb.phase) * fb.amp;
      fb.obj.rotation.z = Math.sin(t * (fb.speed * 0.65) + fb.phase) * 0.055;
    }

    // แอนิเมชันตู้หมุนกาชาปอง 3D (ดาวด้านบนหมุนเบาๆ + ลูกบิดหมุนและลูกบอลเด้งตอนสุ่ม)
    gachaponStarTop.rotation.y = t * 1.1;
    if (gachaponSpinTimer > 0) {
      gachaponSpinTimer = Math.max(0, gachaponSpinTimer - dt);
      const u = 1 - gachaponSpinTimer / GACHA_SPIN_DURATION;
      if (u < 0.65) {
        const k = u / 0.65;
        gachaponKnob.rotation.z = -k * Math.PI * 2;
        gachaponCapsulesGroup.position.y = 0.97 + Math.abs(Math.sin(k * Math.PI * 5)) * 0.032;
        gachaponCapsulesGroup.rotation.y = Math.sin(k * Math.PI * 4) * 0.14;
      } else {
        gachaponKnob.rotation.z = 0;
        gachaponCapsulesGroup.position.y = 0.97;
        gachaponCapsulesGroup.rotation.y = 0;
        const dropU = (u - 0.65) / 0.35;
        gachaponDropBall.visible = true;
        gachaponDropBall.position.y = 0.235 + Math.abs(Math.sin(dropU * Math.PI * 2)) * 0.05;
        gachaponDropBall.position.z = 0.23 + Math.min(1, dropU * 1.5) * 0.045;
      }
      if (gachaponSpinTimer <= 0) {
        gachaponKnob.rotation.z = 0;
        gachaponCapsulesGroup.position.y = 0.97;
        gachaponCapsulesGroup.rotation.y = 0;
      }
    }

    // แอนิเมชันเปิด-ปิดประตูตู้แช่เครื่องดื่ม K1 ทั้ง 3 บานอย่างนุ่มนวล
    const doorAlpha = 1 - Math.exp(-9 * dt);
    k1FridgeDoorPivots.forEach((entry) => {
      const targetAngle = k1FridgeDoorOpenState[entry.door] ? entry.openAngle : 0;
      if (Math.abs(targetAngle - entry.currentAngle) > 0.0008) {
        entry.currentAngle += (targetAngle - entry.currentAngle) * doorAlpha;
        entry.pivot.rotation.y = entry.currentAngle;
      } else if (entry.currentAngle !== targetAngle) {
        entry.currentAngle = targetAngle;
        entry.pivot.rotation.y = targetAngle;
      }
    });

    // แอนิเมชันประตูเลื่อนกระจกหน้าทางเข้าร้านทั้ง 2 บาน (เปิดอัตโนมัติเมื่อเดินเข้า/ออก)
    const slideAlpha = 1 - Math.exp(-8.5 * dt);
    const woProgress = walkOutSeq ? walkOutSeq.elapsed / walkOutSeq.duration : 1;
    for (const d of entranceDoors) {
      const walkingThroughOut = walkOutSeq !== null && walkOutSeq.doorIdx === d.idx && woProgress < 0.56;
      const walkingThroughIn = door && next !== null && room === d.idx;
      const nearSensor =
        cam.position.y < 3.2 &&
        Math.abs(cam.position.x - d.x) < 1.8 &&
        Math.abs(cam.position.z - 5) < 2.35;
      const targetSlide = walkingThroughOut || walkingThroughIn || nearSensor ? 0.84 : 0;
      if (Math.abs(targetSlide - d.slide) > 0.0008) {
        d.slide += (targetSlide - d.slide) * slideAlpha;
      } else {
        d.slide = targetSlide;
      }
      d.leftLeaf.position.x = -d.slide;
      d.rightLeaf.position.x = d.slide;
    }

    // แสดงป้าย EXIT เหนือประตูเฉพาะเมื่อเจ้าของร้านล็อกอินเข้าสู่โหมดหลังร้านแล้วเท่านั้น
    ownerExitSignGroup.visible = stockUnlocked && Boolean(opts.isStockRoomMode?.());

    if (walkOutSeq) {
      walkOutSeq.elapsed = Math.min(walkOutSeq.duration, walkOutSeq.elapsed + dt);
      const u = walkOutSeq.elapsed / walkOutSeq.duration;
      // จังหวะเดินออกนุ่มนวลแล้วค่อยๆ ยกมุมมองขึ้นสูงเป็นมุมกว้าง
      const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      walkOutSeq.posCurve.getPoint(eased, _woPos);
      walkOutSeq.targetCurve.getPoint(eased, _woTarget);

      // แรงก้าวเดินเบาๆ ช่วงเดินผ่านประตูออกนอกร้าน
      if (u < 0.45) {
        const walkPhase = u / 0.45;
        const bobEnv = Math.sin(walkPhase * Math.PI);
        _woPos.y += Math.sin(walkPhase * Math.PI * 3.5) * 0.04 * bobEnv;
      }

      cam.position.copy(_woPos);
      oc.target.copy(_woTarget);
      cam.lookAt(_woTarget);

      if (u >= 1) {
        cam.position.copy(walkOutSeq.endPos);
        oc.target.copy(walkOutSeq.endTarget);
        cam.lookAt(walkOutSeq.endTarget);
        walkOutSeq = null;
        oc.enabled = true;
      }
    } else if (fly) {
      const fAlpha = 1 - Math.exp(-9.5 * dt);
      cam.position.lerp(fly.p, fAlpha);
      oc.target.lerp(fly.t, fAlpha);
      if (cam.position.distanceTo(fly.p) < 0.04 && oc.target.distanceTo(fly.t) < 0.04) {
        cam.position.copy(fly.p);
        oc.target.copy(fly.t);
        const i = fly.it;
        fly = null;
        if (i) shelf(i);
      }
    }

    if (walkOutSeq) {
      // กล้องถูกควบคุมโดยแอนิเมชันเดินออกจากร้าน
    } else if (door) {
      look(dt);
    } else {
      oc.update();
    }

    opts.penBtn.style.display = 'none';
    opts.hxBtn.style.display = 'none';
    opts.hzBtn.style.display = 'none';

    if (edit && sel && !isAnyModalOpen()) {
      const a = sel.rot;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const putSelHandle = (btn: HTMLButtonElement, x: number, y: number, z: number) => {
        _handleVec.set(sel!.x + x * cosA + z * sinA, y, sel!.z - x * sinA + z * cosA);
        putHandle(btn, _handleVec);
      };
      putSelHandle(opts.penBtn, 0, 2.4, 0);
      putSelHandle(opts.hxBtn, 1.1 * sel.sx, 0.3, 0);
      putSelHandle(opts.hzBtn, 0, 0.3, 0.55 * sel.sz);
    }

    if (opts.staffBubbleBtn) {
      if (!edit && !isAnyModalOpen()) {
        const bobY = 2.08 + Math.sin(t * 2.5) * 0.08;
        _handleVec.set(bear.position.x, bobY, bear.position.z);
        _handleVec.project(cam);
        const sx = ((_handleVec.x + 1) / 2) * window.innerWidth;
        const sy = ((1 - _handleVec.y) / 2) * window.innerHeight;
        const visible =
          _handleVec.z > -1 &&
          _handleVec.z < 1 &&
          sx > 36 &&
          sx < window.innerWidth - 36 &&
          sy > 54 &&
          sy < window.innerHeight - 24;
        if (visible) {
          opts.staffBubbleBtn.style.display = 'inline-flex';
          opts.staffBubbleBtn.style.left = `${sx}px`;
          opts.staffBubbleBtn.style.top = `${sy}px`;
        } else {
          opts.staffBubbleBtn.style.display = 'none';
        }
      } else {
        opts.staffBubbleBtn.style.display = 'none';
      }
    }

    if (opts.npcGreetingEl) {
      const greeting = shopStaffNpc.getGreetingState();
      if (greeting.visible && !edit && !modalBlockedNow) {
        _handleVec.copy(greeting.anchorPos).project(cam);
        const rawSx = ((_handleVec.x + 1) / 2) * window.innerWidth;
        const rawSy = ((1 - _handleVec.y) / 2) * window.innerHeight;
        const inFront = _handleVec.z > -1 && _handleVec.z < 1;
        const inView =
          inFront &&
          rawSx > -60 &&
          rawSx < window.innerWidth + 60 &&
          rawSy > 54 &&
          rawSy < window.innerHeight - 16;
        if (inView) {
          const margin = Math.min(148, window.innerWidth * 0.42);
          const clampedX = Math.max(margin, Math.min(window.innerWidth - margin, rawSx));
          const clampedY = Math.max(74, Math.min(window.innerHeight - 24, rawSy));
          opts.npcGreetingEl.style.display = 'flex';
          opts.npcGreetingEl.style.left = `${clampedX}px`;
          opts.npcGreetingEl.style.top = `${clampedY}px`;
          opts.npcGreetingEl.style.opacity = greeting.opacity.toFixed(3);
        } else {
          opts.npcGreetingEl.style.display = 'none';
        }
      } else {
        opts.npcGreetingEl.style.display = 'none';
      }
    }

    R.render(S, cam);
  });

  return {
    destroy() {
      R.setAnimationLoop(null);
      clearInterval(thailandClockTimer);
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (ac) {
        ac.close().catch(() => {});
        ac = null;
      }
      window.removeEventListener('pointermove', onWinPointerMoveDoor);
      el.removeEventListener('pointermove', onCanvasPointerMoveEdge);
      el.removeEventListener('pointerleave', onCanvasPointerLeave);
      window.removeEventListener('blur', onWinBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('gesturestart', onPreventGesture);
      window.removeEventListener('gesturechange', onPreventGesture);
      el.removeEventListener('pointerdown', onCanvasPointerDown, true);
      window.removeEventListener('pointermove', onWinPointerMoveDrag);
      window.removeEventListener('pointerup', onWinPointerEnd);
      window.removeEventListener('pointercancel', onWinPointerEnd);
      window.removeEventListener('hashchange', route);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onFirstPointer, true);
      R.domElement.removeEventListener('webglcontextlost', onContextLost);
      clearHover();
      hoverHelper.geometry.dispose();
      (hoverHelper.material as THREE.Material).dispose();
      hoverGlowGeo.dispose();
      hoverGlowMat.dispose();
      navHelper.geometry.dispose();
      (navHelper.material as THREE.Material).dispose();
      navGlowGeo.dispose();
      navGlowMat.dispose();
      navRingGeo.dispose();
      navRingMat.dispose();
      exitSignFrameGeo.dispose();
      exitSignFrameMat.dispose();
      exitFaceGeo.dispose();
      exitFaceMat.dispose();
      exitTx.dispose();
      floorTex.dispose();
      counterScreenTex.dispose();
      counterScreenMat.dispose();
      doorHitboxMat.dispose();
      window.clearInterval(autoFestInterval);
      document.removeEventListener('visibilitychange', onFestVisibilityChange);
      disposeObjectTree(fg);
      disposeObjectTree(hat);
      disposeObjectTree(gachaponGroup);
      S.remove(shopStaffNpc.group);
      shopStaffNpc.dispose();
      S.remove(aisleSignage.group);
      aisleSignage.dispose();
      if (opts.npcGreetingEl) {
        opts.npcGreetingEl.style.display = 'none';
      }
      oc.removeEventListener('start', onOrbitStart);
      oc.dispose();
      R.dispose();
      if (R.domElement.parentElement) {
        R.domElement.parentElement.removeChild(R.domElement);
      }
    },
    getProducts() {
      return data.products.map((p) => ({ ...p }));
    },
    setProducts(nextProducts: ShopProduct[]) {
      data.products = nextProducts.map((p) => {
        const matchedItem = data.items.find((it) => it.code && it.code.toUpperCase() === p.zone.toUpperCase());
        return normalizeProduct(p, matchedItem?.name);
      });
      save('products');
    },
    getItems() {
      return data.items.map((it) => ({ ...it }));
    },
    applyRemoteLayoutItems(remoteItems: ShopItem[]) {
      if (!Array.isArray(remoteItems) || remoteItems.length === 0) return;
      if (drag) return; // Skip replacing while actively dragging a shelf
      const prevSelId = sel?.id || null;
      const nextItems = remoteItems.map((it) => ({ ...it }));
      const hasMed = nextItems.some(
        (i) => i.type === 'medicine' || String(i.code || '').toUpperCase() === 'MED1'
      );
      if (!hasMed) {
        const defaultMed = layout().find((i) => i.type === 'medicine');
        if (defaultMed) nextItems.push(defaultMed);
      } else {
        for (const it of nextItems) {
          if (it.type === 'medicine' || String(it.code || '').toUpperCase() === 'MED1') {
            it.type = 'medicine';
            it.code = 'MED1';
            if (!it.name) it.name = 'ตู้ขายยาสามัญประจำบ้าน';
          }
        }
      }
      data.items = nextItems;
      sel = prevSelId ? data.items.find((i) => i.id === prevSelId) || null : null;
      putJson('kookkik', data);
      draw();
      opts.onProductsChanged?.();
    },
    applyRemoteProducts(remoteProducts: ShopProduct[]) {
      if (!Array.isArray(remoteProducts)) return;
      data.products = remoteProducts.map((p) => {
        const matchedItem = data.items.find((it) => it.code && it.code.toUpperCase() === p.zone.toUpperCase());
        return normalizeProduct(p, matchedItem?.name);
      });
      putJson('kookkik', data);
      opts.onProductsChanged?.();
    },
    applyRemoteSettings(remoteSettings: ShopSettingsState) {
      const nextFest = remoteSettings.fest || 'auto';
      const festChanged = cfg.fest !== nextFest;
      const brandChanged = cfg.showShopName !== Boolean(remoteSettings.showShopName);
      const paymentQrChanged = cfg.paymentQrEnabled !== (remoteSettings.paymentQrEnabled !== false);
      cfg.fest = nextFest;
      cfg.sound = Boolean(remoteSettings.sound);
      cfg.stockCountingEnabled = Boolean(remoteSettings.stockCountingEnabled);
      cfg.showShopName = Boolean(remoteSettings.showShopName);
      cfg.paymentQrEnabled = remoteSettings.paymentQrEnabled !== false;
      showShopNameFlag = cfg.showShopName;
      paymentQrEnabledFlag = cfg.paymentQrEnabled;
      putJson('kookkik-set', cfg);
      if (festChanged) fest(cfg.fest);
      if (brandChanged) sign();
      if (brandChanged || paymentQrChanged) updateCounterMonitorTexture();
      sound();
      opts.onSettingsChanged?.({ ...cfg }, true);
    },
    getSettings() {
      return { ...cfg };
    },
    setStockCountingEnabled(enabled: boolean) {
      cfg.stockCountingEnabled = Boolean(enabled);
      putJson('kookkik-set', cfg);
      opts.onSettingsChanged?.({ ...cfg }, false);
    },
    setShowShopName(enabled: boolean) {
      cfg.showShopName = Boolean(enabled);
      showShopNameFlag = cfg.showShopName;
      putJson('kookkik-set', cfg);
      sign();
      updateCounterMonitorTexture();
      opts.onSettingsChanged?.({ ...cfg }, false);
    },
    setPaymentQrEnabled(enabled: boolean) {
      cfg.paymentQrEnabled = Boolean(enabled);
      paymentQrEnabledFlag = cfg.paymentQrEnabled;
      putJson('kookkik-set', cfg);
      updateCounterMonitorTexture();
      opts.onSettingsChanged?.({ ...cfg }, false);
    },
    setSoundEnabled(enabled: boolean, syncRemote = false) {
      cfg.sound = Boolean(enabled);
      putJson('kookkik-set', cfg);
      sound();
      opts.onSettingsChanged?.({ ...cfg }, !syncRemote);
    },
    goToZone(zoneCode: string) {
      const code = zoneCode.toUpperCase();
      const it = data.items.find((i) => i.code && i.code.toUpperCase() === code);
      if (!it) return false;
      if (dlg.open) dlg.close();
      go(it, false);
      return true;
    },
    focusAisleZone(zoneCode: string) {
      const norm = normalizeMainZone(zoneCode);
      const anchor = aisleSignage.getZoneAnchor(norm);
      if (!anchor) return false;
      if (dlg.open) dlg.close();
      if (door) setDoor(false, false);
      aisleSignage.setHighlightedZones([norm]);
      const t = new T.Vector3(anchor.x, 1.4, anchor.z);
      const p = new T.Vector3(anchor.x + 2.6, 7.6, anchor.z + 6.8);
      fly = { t, p };
      return true;
    },
    setHighlightedAisles(zoneCodes: string[]) {
      aisleSignage.setHighlightedZones(zoneCodes);
    },
    setAisleBalloonsVisible(visible: boolean) {
      aisleSignage.setVisible(visible);
    },
    navigateCharacterToShelf,
    syncMemberAvatar,
    focusMemberAvatar,
    unlockStockRoom,
    lockStockRoom,
    exitEditMode() {
      if (edit) {
        edit = false;
        select(null);
        opts.modeBtn.textContent = '🛠️ จัดร้าน';
        opts.addBtn.hidden = true;
      }
      clearHover();
      if (dlg.open) dlg.close();
    },
    enterStockRoomShopView() {
      clearHover();
      if (dlg.open) dlg.close();
      setFocusedState(null);
      setDoor(false, true);
    },
    openFocusedModal() {
      if (focusedItemRef && focusedItemRef.code) {
        if (opts.onOpenShelf) {
          opts.onOpenShelf({
            item: focusedItemRef,
            isStockRoomMode: Boolean(opts.isStockRoomMode?.()),
          });
        } else {
          shelf(focusedItemRef);
        }
      }
    },
    exitFocusView() {
      clearHover();
      setFocusedState(null);
      setDoor(false, true);
    },
    closeNativeDialog() {
      clearHover();
      if (dlg.open) dlg.close();
    },
    getFridgeDoors() {
      return { ...k1FridgeDoorOpenState };
    },
    setFridgeDoorOpen,
    toggleFridgeDoor,
    setAllFridgeDoorsOpen,
    setViewMode(mode: ShopViewMode) {
      if (mode === 'walk') {
        setDoor(true, true, WALK_START_X, true);
      } else {
        setDoor(false, true);
      }
    },
    getViewMode(): ShopViewMode {
      return door ? 'walk' : 'overview';
    },
    resetWalkView,
    setVirtualWalkInput(dir: WalkDirection, active: boolean) {
      virtualWalkKeys[dir] = active;
      if (active) {
        opts.onWalkActivity?.();
      }
    },
    triggerGachaponSpinAnim,
    isWebGLAvailable() {
      return true;
    },
  };
}
