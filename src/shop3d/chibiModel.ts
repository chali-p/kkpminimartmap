import * as THREE from 'three';

export type HairStyleId = 'classic' | 'bob' | 'long' | 'bun' | 'spiky';
export type AccessoryId = 'none' | 'cap' | 'chef' | 'glasses' | 'bow' | 'beret';

export interface ChibiAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyleId;
  shirtColor: string;
  pantsColor: string;
  accessory: AccessoryId;
}

export interface ChibiRig extends THREE.Group {
  legs: THREE.Group[];
  n?: number;
  wait?: number;
}

export const SKIN_TONES: Array<{ color: string; name: string }> = [
  { color: '#ffe4cc', name: 'ขาวอมชมพู' },
  { color: '#ffd7b0', name: 'ครีมอบอุ่น' },
  { color: '#f0be93', name: 'น้ำผึ้งอ่อน' },
  { color: '#d49b6a', name: 'แทนละมุน' },
  { color: '#a6714a', name: 'น้ำตาลเข้ม' },
];

export const HAIR_COLORS: Array<{ color: string; name: string }> = [
  { color: '#6b4f3f', name: 'โกโก้' },
  { color: '#2d2522', name: 'ดำขลับ' },
  { color: '#a86a3d', name: 'คาราเมล' },
  { color: '#e5c068', name: 'บลอนด์ทอง' },
  { color: '#D96B43', name: 'ส้มอิฐ' },
  { color: '#e896ad', name: 'ชมพูพาสเทล' },
  { color: '#5FB894', name: 'เขียวมิ้นต์' },
];

export const HAIR_STYLES: Array<{ id: HairStyleId; name: string }> = [
  { id: 'classic', name: 'ผมสั้นมาตรฐาน' },
  { id: 'bob', name: 'ผมบ๊อบ' },
  { id: 'long', name: 'ผมยาว' },
  { id: 'bun', name: 'มัดจุกคู่' },
  { id: 'spiky', name: 'ผมตั้งเท่ๆ' },
];

export const SHIRT_COLORS: Array<{ color: string; name: string }> = [
  { color: '#5FB894', name: 'เขียวมิ้นต์' },
  { color: '#D96B43', name: 'ส้มอิฐ' },
  { color: '#FAF6F0', name: 'ครีมวานิลลา' },
  { color: '#f6a5b8', name: 'ชมพูพาสเทล' },
  { color: '#ffd86b', name: 'เหลืองพุดดิ้ง' },
  { color: '#a9c8f5', name: 'ฟ้าพาสเทล' },
  { color: '#c7b0ea', name: 'ม่วงลาเวนเดอร์' },
  { color: '#4a3a30', name: 'โกโก้เข้ม' },
];

export const PANTS_COLORS: Array<{ color: string; name: string }> = [
  { color: '#55729a', name: 'ยีนส์น้ำเงิน' },
  { color: '#4a3a30', name: 'น้ำตาลโกโก้' },
  { color: '#D8B899', name: 'ครีมโอ๊ค' },
  { color: '#3f8f6f', name: 'เขียวมิ้นต์เข้ม' },
  { color: '#b55638', name: 'ส้มอิฐเข้ม' },
  { color: '#3b4352', name: 'กรมท่า' },
];

export const ACCESSORIES: Array<{ id: AccessoryId; name: string }> = [
  { id: 'none', name: 'ไม่ใส่' },
  { id: 'cap', name: 'หมวกแก๊ป' },
  { id: 'chef', name: 'หมวกเชฟ' },
  { id: 'glasses', name: 'แว่นตา' },
  { id: 'bow', name: 'โบว์น่ารัก' },
  { id: 'beret', name: 'หมวกเบเร่ต์' },
];

export function createDefaultChibiAppearance(): ChibiAppearance {
  return {
    skinColor: '#ffd7b0',
    hairColor: '#6b4f3f',
    hairStyle: 'classic',
    shirtColor: '#5FB894',
    pantsColor: '#55729a',
    accessory: 'none',
  };
}

// Shared rounded box geometry cache matching the exact `rg()` helper in the 3D shop
const sharedGeoCache: Record<string, THREE.ExtrudeGeometry> = {};
function roundedBoxGeo(w: number, h: number, d: number): THREE.ExtrudeGeometry {
  const k = `${w},${h},${d}`;
  if (sharedGeoCache[k]) return sharedGeoCache[k];
  const b = Math.min(0.05, w / 5, h / 5, d / 5);
  const x = w / 2 - b;
  const y = h / 2 - b;
  const s = new THREE.Shape();
  s.moveTo(-x, -y);
  s.lineTo(x, -y);
  s.lineTo(x, y);
  s.lineTo(-x, y);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * b,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
  });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return (sharedGeoCache[k] = g);
}

function makeMat(
  color: number | string,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  color: number | string | THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow: boolean
): THREE.Mesh {
  const material = typeof color === 'object' ? color : makeMat(color);
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = castShadow && !material.transparent;
  m.receiveShadow = castShadow;
  parent.add(m);
  return m;
}

/**
 * Builds the exact 3D chibi shopper model used in the kookkikminimart 3D scene,
 * customized with the member's skin, hair, outfit, and small accessories.
 */
export function buildChibiModel(
  appearance: ChibiAppearance,
  options?: { castShadow?: boolean }
): ChibiRig {
  const castShadow = options?.castShadow ?? true;
  const g = new THREE.Group() as ChibiRig;
  const legs: THREE.Group[] = [];

  const box = (
    p: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number
  ) => addPart(p, roundedBoxGeo(w, h, d), c, x, y, z, castShadow);

  const cyl = (
    p: THREE.Object3D,
    r: number,
    h: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number,
    r2 = r
  ) => addPart(p, new THREE.CylinderGeometry(r, r2, h, 16), c, x, y, z, castShadow);

  const ball = (
    p: THREE.Object3D,
    r: number,
    c: number | string | THREE.Material,
    x: number,
    y: number,
    z: number
  ) => addPart(p, new THREE.SphereGeometry(r, 14, 10), c, x, y, z, castShadow);

  // Legs (exact proportions from original chibi())
  for (const x of [-0.13, 0.13]) {
    const p = new THREE.Group();
    p.position.set(x, 0.4, 0);
    box(p, 0.18, 0.4, 0.2, appearance.pantsColor, 0, -0.2, 0);
    g.add(p);
    legs.push(p);
  }

  // Torso (shirt)
  box(g, 0.5, 0.5, 0.32, appearance.shirtColor, 0, 0.65, 0);

  // Arms
  for (const x of [-0.34, 0.34]) {
    box(g, 0.14, 0.4, 0.18, appearance.skinColor, x, 0.68, 0);
  }

  // Head
  box(g, 0.55, 0.5, 0.48, appearance.skinColor, 0, 1.18, 0);

  // Eyes (exact original placement)
  for (const x of [-0.13, 0.13]) {
    ball(g, 0.04, 0x332018, x, 1.22, 0.25);
  }

  // Hair styles (base cap matches exact original box(0.6, 0.2, 0.54) at y=1.46)
  box(g, 0.6, 0.2, 0.54, appearance.hairColor, 0, 1.46, 0);

  if (appearance.hairStyle === 'bob') {
    box(g, 0.09, 0.4, 0.42, appearance.hairColor, -0.29, 1.24, -0.04);
    box(g, 0.09, 0.4, 0.42, appearance.hairColor, 0.29, 1.24, -0.04);
    box(g, 0.58, 0.42, 0.1, appearance.hairColor, 0, 1.24, -0.24);
  } else if (appearance.hairStyle === 'long') {
    box(g, 0.09, 0.44, 0.38, appearance.hairColor, -0.29, 1.22, -0.05);
    box(g, 0.09, 0.44, 0.38, appearance.hairColor, 0.29, 1.22, -0.05);
    box(g, 0.58, 0.78, 0.12, appearance.hairColor, 0, 1.04, -0.24);
  } else if (appearance.hairStyle === 'bun') {
    ball(g, 0.13, appearance.hairColor, -0.28, 1.56, -0.04);
    ball(g, 0.13, appearance.hairColor, 0.28, 1.56, -0.04);
  } else if (appearance.hairStyle === 'spiky') {
    const t1 = box(g, 0.14, 0.16, 0.14, appearance.hairColor, -0.14, 1.59, 0.04);
    t1.rotation.z = 0.28;
    const t2 = box(g, 0.15, 0.19, 0.15, appearance.hairColor, 0, 1.61, 0.06);
    t2.rotation.x = 0.15;
    const t3 = box(g, 0.14, 0.16, 0.14, appearance.hairColor, 0.14, 1.59, 0.04);
    t3.rotation.z = -0.28;
  }

  // Accessories
  if (appearance.accessory === 'cap') {
    box(g, 0.62, 0.15, 0.56, '#D96B43', 0, 1.57, 0);
    box(g, 0.52, 0.05, 0.26, '#b8502c', 0, 1.51, 0.34);
    ball(g, 0.045, '#FAF6F0', 0, 1.66, 0);
  } else if (appearance.accessory === 'chef') {
    cyl(g, 0.18, 0.2, 0xffffff, 0, 1.63, 0);
    const puff = ball(g, 0.24, 0xffffff, 0, 1.79, 0);
    puff.scale.y = 0.6;
  } else if (appearance.accessory === 'glasses') {
    const frameColor = 0x4a3a30;
    const lensMat = makeMat(0xe6f7ff, { transparent: true, opacity: 0.35 });
    for (const sx of [-0.13, 0.13]) {
      box(g, 0.19, 0.03, 0.04, frameColor, sx, 1.29, 0.265);
      box(g, 0.19, 0.03, 0.04, frameColor, sx, 1.15, 0.265);
      box(g, 0.03, 0.16, 0.04, frameColor, sx - 0.085, 1.22, 0.265);
      box(g, 0.03, 0.16, 0.04, frameColor, sx + 0.085, 1.22, 0.265);
      box(g, 0.14, 0.11, 0.02, lensMat, sx, 1.22, 0.26);
    }
    box(g, 0.09, 0.03, 0.04, frameColor, 0, 1.23, 0.265);
  } else if (appearance.accessory === 'bow') {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0.22, 1.56, 0.14);
    bowGroup.rotation.z = -0.25;
    bowGroup.rotation.y = 0.2;
    const leftWing = box(bowGroup, 0.14, 0.1, 0.06, '#f07898', -0.09, 0, 0);
    leftWing.rotation.z = 0.25;
    const rightWing = box(bowGroup, 0.14, 0.1, 0.06, '#f07898', 0.09, 0, 0);
    rightWing.rotation.z = -0.25;
    ball(bowGroup, 0.048, '#D96B43', 0, 0, 0.02);
    g.add(bowGroup);
  } else if (appearance.accessory === 'beret') {
    const beretGroup = new THREE.Group();
    beretGroup.position.set(-0.03, 1.58, -0.02);
    beretGroup.rotation.z = 0.18;
    cyl(beretGroup, 0.34, 0.12, '#D96B43', 0, 0, 0, 0.28);
    cyl(beretGroup, 0.025, 0.09, '#4a3a30', 0, 0.09, 0);
    g.add(beretGroup);
  }

  g.legs = legs;
  return g;
}

/**
 * Creates a small floating name badge sprite above the member's walking 3D character in the shop.
 */
export function createMemberNameSprite(name: string): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const text = name.trim() || 'สมาชิก';
    ctx.font = '700 48px Mali, sans-serif';
    const textW = Math.min(420, Math.max(150, ctx.measureText(text).width + 64));
    const x = (512 - textW) / 2;
    const y = 20;
    const h = 84;
    const r = 42;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + textW, y, x + textW, y + h, r);
    ctx.arcTo(x + textW, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + textW, y, r);
    ctx.closePath();

    ctx.fillStyle = '#FAF6F0';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#5FB894';
    ctx.stroke();

    ctx.fillStyle = '#4a3a30';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, y + h / 2 + 2, textW - 36);
  }
  const tex = new THREE.CanvasTexture(cv);
  const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.22, 0);
  sprite.renderOrder = 999;
  return sprite;
}

/**
 * Single shared offscreen WebGL portrait renderer so the exact 3D chibi model
 * renders crisply onto the Digital Member Card and toolbar button without allocating extra WebGL contexts.
 */
let portraitRenderer: THREE.WebGLRenderer | null = null;
let portraitScene: THREE.Scene | null = null;
let portraitCamera: THREE.PerspectiveCamera | null = null;
const portraitCache = new Map<string, string>();

function ensurePortraitPipeline() {
  if (portraitRenderer && portraitScene && portraitCamera) return true;
  try {
    portraitRenderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    portraitRenderer.setSize(224, 224);
    portraitRenderer.setPixelRatio(1);
    portraitRenderer.setClearColor(0x000000, 0);

    portraitScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc9b8a0, 0.92);
    const key = new THREE.DirectionalLight(0xfff4e4, 0.72);
    key.position.set(2.5, 4.5, 4);
    const rim = new THREE.DirectionalLight(0xd9f2e6, 0.28);
    rim.position.set(-2.5, 2.2, -2.5);
    portraitScene.add(hemi, key, rim);

    portraitCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    portraitCamera.position.set(0, 1.08, 3.85);
    portraitCamera.lookAt(0, 0.92, 0);
    return true;
  } catch {
    return false;
  }
}

export function renderChibiPortraitDataUrl(
  appearance: ChibiAppearance,
  yawRad = 0.28
): string | null {
  const roundedYaw = Math.round(yawRad * 100) / 100;
  const key = JSON.stringify(appearance) + '@' + roundedYaw;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  if (!ensurePortraitPipeline() || !portraitRenderer || !portraitScene || !portraitCamera) {
    return null;
  }

  const rig = buildChibiModel(appearance, { castShadow: false });
  rig.rotation.y = roundedYaw;
  // Friendly natural stride pose
  rig.legs[0].rotation.x = 0.12;
  rig.legs[1].rotation.x = -0.12;

  portraitScene.add(rig);
  portraitRenderer.render(portraitScene, portraitCamera);
  let dataUrl = portraitRenderer.domElement.toDataURL('image/webp', 0.8);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = portraitRenderer.domElement.toDataURL('image/png');
  }
  portraitScene.remove(rig);

  // Dispose per-render materials & unique geometries to keep memory flat
  rig.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.material instanceof THREE.Material) obj.material.dispose();
      // Keep shared roundedBoxGeo cached; dispose sphere/cylinder geometries
      if (!(obj.geometry instanceof THREE.ExtrudeGeometry)) {
        obj.geometry.dispose();
      }
    }
  });

  if (portraitCache.size > 60) {
    const firstKey = portraitCache.keys().next().value;
    if (firstKey) portraitCache.delete(firstKey);
  }
  portraitCache.set(key, dataUrl);
  return dataUrl;
}
