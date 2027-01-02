import * as THREE from 'three';

import type { EquippedDressUp } from '../member/gachaponStore';

export type HairStyleId = 'classic' | 'bob' | 'long' | 'bun' | 'spiky';
export type AccessoryId = 'none' | 'cap' | 'chef' | 'glasses' | 'bow' | 'beret';

export interface ChibiAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyleId;
  shirtColor: string;
  pantsColor: string;
  accessory: AccessoryId;
  dressUp?: EquippedDressUp;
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

  // --- Gachapon Star Dress-Up Accessories (head, face, outfit, handheld) ---
  const du = appearance.dressUp;
  if (du) {
    // 1. Headwear
    if (du.head === 'pink_bow') {
      const bowG = new THREE.Group();
      bowG.position.set(0.2, 1.57, 0.15);
      bowG.rotation.set(0.08, 0.2, -0.22);
      const lWing = box(bowG, 0.17, 0.11, 0.06, '#f69bb8', -0.1, 0, 0);
      lWing.rotation.z = 0.24;
      const rWing = box(bowG, 0.17, 0.11, 0.06, '#f69bb8', 0.1, 0, 0);
      rWing.rotation.z = -0.24;
      ball(bowG, 0.052, '#fff5f8', 0, 0, 0.02);
      g.add(bowG);
    } else if (du.head === 'cat_ears') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.028, 8, 18, Math.PI),
        makeMat('#f7b5c8')
      );
      band.position.set(0, 1.38, 0.02);
      g.add(band);
      for (const sx of [-0.18, 0.18]) {
        const earG = new THREE.Group();
        earG.position.set(sx, 1.58, 0.03);
        earG.rotation.z = sx < 0 ? 0.28 : -0.28;
        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.19, 4), makeMat('#fff7f2'));
        outer.rotation.y = Math.PI / 4;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.125, 4), makeMat('#f59ab6'));
        inner.rotation.y = Math.PI / 4;
        inner.position.set(0, -0.015, 0.022);
        earG.add(outer, inner);
        g.add(earG);
      }
    } else if (du.head === 'bucket_hat') {
      const hatG = new THREE.Group();
      hatG.position.set(0, 1.52, 0);
      cyl(hatG, 0.44, 0.045, '#f2e6d0', 0, 0, 0, 0.34);
      cyl(hatG, 0.28, 0.2, '#f5ebda', 0, 0.11, 0, 0.32);
      cyl(hatG, 0.325, 0.045, '#5FB894', 0, 0.04, 0, 0.33);
      g.add(hatG);
    } else if (du.head === 'mini_crown') {
      const crownG = new THREE.Group();
      crownG.position.set(0, 1.59, 0.02);
      cyl(crownG, 0.145, 0.09, '#f4c95d', 0, 0, 0, 0.13);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 4), makeMat('#f4c95d'));
        tip.position.set(Math.cos(ang) * 0.11, 0.085, Math.sin(ang) * 0.11);
        crownG.add(tip);
        ball(crownG, 0.024, '#fff8e2', Math.cos(ang) * 0.11, 0.14, Math.sin(ang) * 0.11);
      }
      ball(crownG, 0.032, '#f2789f', 0, 0.01, 0.135);
      g.add(crownG);
    }

    // 2. Facewear
    if (du.face === 'round_glasses') {
      const goldMat = makeMat('#d4a648');
      const lensMat = makeMat('#eef9ff', { transparent: true, opacity: 0.32 });
      for (const sx of [-0.125, 0.125]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 18), goldMat);
        ring.position.set(sx, 1.22, 0.27);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), lensMat);
        lens.position.set(sx, 1.22, 0.265);
        g.add(ring, lens);
      }
      box(g, 0.08, 0.018, 0.02, goldMat, 0, 1.23, 0.27);
    } else if (du.face === 'pastel_shades') {
      const frameMat = makeMat('#f6a5bc');
      const tintMat = makeMat('#4d3948', { transparent: true, opacity: 0.72 });
      for (const sx of [-0.13, 0.13]) {
        box(g, 0.2, 0.13, 0.035, frameMat, sx, 1.22, 0.265);
        box(g, 0.16, 0.095, 0.04, tintMat, sx, 1.22, 0.27);
      }
      box(g, 0.09, 0.026, 0.035, frameMat, 0, 1.24, 0.268);
    } else if (du.face === 'star_blush') {
      for (const sx of [-0.165, 0.165]) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), makeMat('#ffd24c'));
        star.scale.set(1, 1, 0.35);
        star.position.set(sx, 1.135, 0.265);
        g.add(star);
      }
    }

    // 3. Outfit / Apron / Scarf
    if (du.outfit === 'mint_apron' || du.outfit === 'coral_apron') {
      const apronColor = du.outfit === 'mint_apron' ? '#5FB894' : '#ef9a8a';
      const trimColor = '#FAF6F0';
      // Front bib & skirt
      box(g, 0.36, 0.44, 0.05, apronColor, 0, 0.66, 0.205);
      // Pocket
      box(g, 0.22, 0.13, 0.04, trimColor, 0, 0.57, 0.225);
      // Waist wrap band
      box(g, 0.54, 0.06, 0.42, apronColor, 0, 0.72, 0);
      // Back bow tie
      box(g, 0.18, 0.08, 0.05, trimColor, 0, 0.72, -0.22);
      // Shoulder straps
      for (const sx of [-0.12, 0.12]) {
        box(g, 0.045, 0.16, 0.04, trimColor, sx, 0.9, 0.19);
      }
    } else if (du.outfit === 'cream_scarf') {
      const scarfColor = '#f7ebd5';
      const stripeColor = '#f29cb5';
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.062, 8, 18), makeMat(scarfColor));
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.94, 0.01);
      g.add(collar);
      box(g, 0.12, 0.28, 0.055, scarfColor, 0.13, 0.78, 0.21).rotation.z = -0.1;
      box(g, 0.125, 0.045, 0.06, stripeColor, 0.14, 0.69, 0.212).rotation.z = -0.1;
    }

    // 4. Handheld items (attached to right hand area)
    if (du.handheld === 'tote_bag') {
      const bagG = new THREE.Group();
      bagG.position.set(0.45, 0.44, 0.06);
      bagG.rotation.y = -0.18;
      box(bagG, 0.12, 0.28, 0.26, '#f4ead8', 0, 0, 0);
      box(bagG, 0.13, 0.055, 0.265, '#5FB894', 0, 0.03, 0);
      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.014, 6, 14, Math.PI),
        makeMat('#d8c4a6')
      );
      handle.rotation.y = Math.PI / 2;
      handle.position.set(0, 0.14, 0);
      bagG.add(handle);
      g.add(bagG);
    } else if (du.handheld === 'boba_cup') {
      const cupG = new THREE.Group();
      cupG.position.set(0.42, 0.56, 0.17);
      cupG.rotation.x = 0.12;
      cyl(cupG, 0.062, 0.18, '#e3b58c', 0, 0, 0, 0.075);
      cyl(cupG, 0.066, 0.04, '#5a3b2c', 0, -0.068, 0, 0.064);
      cyl(cupG, 0.08, 0.03, '#fff9f2', 0, 0.095, 0);
      cyl(cupG, 0.014, 0.11, '#5FB894', 0.015, 0.14, 0).rotation.z = -0.12;
      g.add(cupG);
    } else if (du.handheld === 'flower_bouquet') {
      const flG = new THREE.Group();
      flG.position.set(0.41, 0.57, 0.17);
      flG.rotation.set(0.24, 0, -0.2);
      const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), makeMat('#f8e6d4'));
      wrap.rotation.x = Math.PI;
      flG.add(wrap);
      ball(flG, 0.055, '#f68ca8', -0.045, 0.11, 0.02);
      ball(flG, 0.055, '#ffd86b', 0.045, 0.12, 0.015);
      ball(flG, 0.052, '#fff9f0', 0, 0.135, -0.03);
      ball(flG, 0.042, '#69b887', -0.06, 0.07, -0.02);
      ball(flG, 0.042, '#69b887', 0.06, 0.075, -0.01);
      g.add(flG);
    }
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
    portraitRenderer.setSize(384, 384);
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
