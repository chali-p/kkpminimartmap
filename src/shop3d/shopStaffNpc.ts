import * as THREE from 'three';

export interface StaffWaypoint {
  x: number;
  z: number;
  /** Seconds to stop and tidy/restock shelves (0 = transit waypoint) */
  restockSec?: number;
  /** World X/Z of shelf to face while restocking */
  faceX?: number;
  faceZ?: number;
}

/**
 * Axis-aligned clear aisle loop visiting each shelf row in the main minimart hall:
 * Aisle 3 (E2) -> Back wall (B2) -> Aisle 1 (A2) -> Aisle 2 (C5) ->
 * Aisle 4 (F1) -> Aisle 5 (G1) -> Aisle 6 (MED1 & H1/H2) -> loop.
 */
export const SHOP_STAFF_WAYPOINTS: StaffWaypoint[] = [
  { x: -4.45, z: 3.15 },
  { x: -4.45, z: -0.9, restockSec: 4.5, faceX: -3.2, faceZ: -0.9 }, // Shelf E2
  { x: -4.45, z: -5.4 },
  { x: -7.7, z: -5.4, restockSec: 4.5, faceX: -7.7, faceZ: -6.6 }, // Shelf B2
  { x: -9.4, z: -5.4 },
  { x: -9.4, z: -0.5, restockSec: 4.6, faceX: -10.55, faceZ: -0.5 }, // Shelf A2
  { x: -9.4, z: 3.25 },
  { x: -6.95, z: 3.25 },
  { x: -6.95, z: -0.9, restockSec: 4.5, faceX: -8.2, faceZ: -0.9 }, // Shelf C5
  { x: -6.95, z: -5.4 },
  { x: -1.95, z: -5.4 },
  { x: -1.95, z: -2.1, restockSec: 4.4, faceX: -0.7, faceZ: -2.1 }, // Shelf F1
  { x: -1.95, z: -5.4 },
  { x: 0.55, z: -5.4 },
  { x: 0.55, z: -2.1, restockSec: 4.5, faceX: 1.8, faceZ: -2.1 }, // Shelf G1
  { x: 0.55, z: 1.35 },
  { x: 4.05, z: 1.35 },
  { x: 4.15, z: 2.35, restockSec: 4.6, faceX: 5.55, faceZ: 2.35 }, // Medicine MED1
  { x: 4.1, z: -1.9, restockSec: 4.5, faceX: 5.55, faceZ: -1.9 }, // Shelf H1/H2
  { x: 4.1, z: -5.4 },
  { x: -4.45, z: -5.4 },
];

export const SHOP_STAFF_GREETING_TEXT =
  'ยินดีต้อนรับค่ะ หาสินค้าไม่เจอ กดสแกนหรือพิมพ์ค้นหาได้เลยนะคะ!';

interface ShopStaffRig {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  headGroup: THREE.Group;
  legs: [THREE.Group, THREE.Group];
  arms: [THREE.Group, THREE.Group];
  nameSprite: THREE.Sprite;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

function createRoundedVoxelBox(w: number, h: number, d: number): THREE.ExtrudeGeometry {
  const b = Math.min(0.045, w / 5, h / 5, d / 5);
  const x = w / 2 - b;
  const y = h / 2 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - 2 * b,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -(d - 2 * b) / 2);
  return geo;
}

function createStaffNameBadge(label: string): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
} {
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 104;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.font = '700 40px Mali, sans-serif';
    const textW = Math.min(340, Math.max(196, ctx.measureText(label).width + 68));
    const x = (384 - textW) / 2;
    const y = 14;
    const h = 74;
    const r = 37;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + textW, y, x + textW, y + h, r);
    ctx.arcTo(x + textW, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + textW, y, r);
    ctx.closePath();

    // Soft pastel cream fill + mint green staff border
    ctx.fillStyle = '#FAF6F0';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#5FB894';
    ctx.stroke();

    // Small mint staff badge dot on the left
    const dotX = x + 32;
    const dotY = y + h / 2;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#5FB894';
    ctx.fill();

    ctx.fillStyle = '#4a3a30';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 192 + 11, y + h / 2 + 2, textW - 56);
  }

  const texture = new THREE.CanvasTexture(cv);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.42, 0.38, 1);
  sprite.position.set(0, 2.24, 0);
  sprite.renderOrder = 995;
  sprite.raycast = () => {};
  return { sprite, texture, material };
}

function buildShopStaffRig(castShadow: boolean): ShopStaffRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // Shared pastel palette matching kookkikminimart (Mint, Cream, Warm Wood)
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getMat = (hex: number, roughness = 0.72): THREE.MeshStandardMaterial => {
    const key = `${hex}:${roughness}`;
    const existing = matCache.get(key);
    if (existing) return existing;
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness });
    matCache.set(key, m);
    materials.push(m);
    return m;
  };

  const MINT = getMat(0x5fb894, 0.68);
  const MINT_DARK = getMat(0x469c79, 0.7);
  const CREAM = getMat(0xfaf6f0, 0.72);
  const WOOD_BROWN = getMat(0x6b4f3f, 0.75);
  const HAIR_COCOA = getMat(0x5c4033, 0.78);
  const SKIN = getMat(0xffd9b8, 0.72);
  const EYE = getMat(0x332018, 0.45);
  const BLUSH = getMat(0xf5a6b8, 0.8);
  const CORAL_TAG = getMat(0xd96b43, 0.62);

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const geo = createRoundedVoxelBox(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    parent.add(mesh);
    return mesh;
  };

  const addSphere = (
    parent: THREE.Object3D,
    r: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const geo = new THREE.SphereGeometry(r, 10, 8);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    parent.add(mesh);
    return mesh;
  };

  // 1. Legs (pivoted at hip y = 0.40) — warm wood trousers + cream shoes
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.4, 0);
  addBox(leftLeg, 0.17, 0.31, 0.19, WOOD_BROWN, 0, -0.15, 0);
  addBox(leftLeg, 0.18, 0.11, 0.23, CREAM, 0, -0.34, 0.02);
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.4, 0);
  addBox(rightLeg, 0.17, 0.31, 0.19, WOOD_BROWN, 0, -0.15, 0);
  addBox(rightLeg, 0.18, 0.11, 0.23, CREAM, 0, -0.34, 0.02);
  bodyRoot.add(rightLeg);

  // 2. Torso — cream blouse + pastel mint uniform apron + cream pocket + coral name pin
  addBox(bodyRoot, 0.5, 0.5, 0.32, CREAM, 0, 0.65, 0);
  // Mint collar trim
  addBox(bodyRoot, 0.36, 0.07, 0.34, MINT, 0, 0.9, 0);
  // Mint apron front bib & skirt
  addBox(bodyRoot, 0.39, 0.46, 0.05, MINT, 0, 0.63, 0.185);
  // Mint waist wrap strap
  addBox(bodyRoot, 0.53, 0.07, 0.36, MINT, 0, 0.68, 0);
  // Cream apron pocket
  addBox(bodyRoot, 0.22, 0.13, 0.04, CREAM, 0, 0.53, 0.21);
  // Mint apron shoulder straps
  addBox(bodyRoot, 0.055, 0.17, 0.045, MINT_DARK, -0.125, 0.86, 0.175);
  addBox(bodyRoot, 0.055, 0.17, 0.045, MINT_DARK, 0.125, 0.86, 0.175);
  // Cream tie bow at back of waist
  addBox(bodyRoot, 0.18, 0.075, 0.05, CREAM, 0, 0.68, -0.195);
  // Tiny terracotta/coral employee pin on chest
  addBox(bodyRoot, 0.11, 0.055, 0.03, CORAL_TAG, 0.11, 0.77, 0.215);

  // 3. Pivoted Arms (pivoted at shoulder y = 0.84) for smooth walking & shelf-arranging animations
  const makeArm = (sideX: number) => {
    const arm = new THREE.Group();
    arm.position.set(sideX, 0.84, 0);
    // Cream uniform short sleeve + mint cuff
    addBox(arm, 0.15, 0.17, 0.19, CREAM, 0, -0.07, 0);
    addBox(arm, 0.155, 0.045, 0.195, MINT, 0, -0.15, 0);
    // Forearm & hand
    addBox(arm, 0.13, 0.22, 0.16, SKIN, 0, -0.27, 0);
    bodyRoot.add(arm);
    return arm;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);

  // 4. Head Group (pivoted at neck y = 0.94)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.94, 0);
  bodyRoot.add(headGroup);

  // Face voxel
  addBox(headGroup, 0.55, 0.49, 0.48, SKIN, 0, 0.25, 0);
  // Cute eyes & rosy cheeks
  addSphere(headGroup, 0.04, EYE, -0.13, 0.28, 0.245);
  addSphere(headGroup, 0.04, EYE, 0.13, 0.28, 0.245);
  addBox(headGroup, 0.08, 0.04, 0.02, BLUSH, -0.18, 0.2, 0.244);
  addBox(headGroup, 0.08, 0.04, 0.02, BLUSH, 0.18, 0.2, 0.244);

  // Warm cocoa bob hair
  addBox(headGroup, 0.6, 0.19, 0.54, HAIR_COCOA, 0, 0.52, -0.01);
  addBox(headGroup, 0.09, 0.36, 0.4, HAIR_COCOA, -0.29, 0.31, -0.05);
  addBox(headGroup, 0.09, 0.36, 0.4, HAIR_COCOA, 0.29, 0.31, -0.05);
  addBox(headGroup, 0.58, 0.39, 0.11, HAIR_COCOA, 0, 0.3, -0.24);
  // Cute low hair bun at back
  addSphere(headGroup, 0.12, HAIR_COCOA, 0, 0.24, -0.31);

  // Pastel mint minimart staff cap with cream visor trim
  addBox(headGroup, 0.61, 0.15, 0.55, MINT, 0, 0.62, 0);
  addBox(headGroup, 0.52, 0.048, 0.24, CREAM, 0, 0.56, 0.33);
  addBox(headGroup, 0.15, 0.06, 0.03, CREAM, 0, 0.62, 0.28);

  // 5. Invisible slightly wider hit cylinder for easy mobile tapping
  const hitGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.85, 8);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  geometries.push(hitGeo);
  materials.push(hitMat);
  const hitCylinder = new THREE.Mesh(hitGeo, hitMat);
  hitCylinder.position.set(0, 0.92, 0);
  root.add(hitCylinder);

  // 6. Floating "พนักงานร้าน" nameplate above head
  const badge = createStaffNameBadge('พนักงานร้าน');
  textures.push(badge.texture);
  materials.push(badge.material);
  root.add(badge.sprite);

  return {
    root,
    bodyRoot,
    headGroup,
    legs: [leftLeg, rightLeg],
    arms: [leftArm, rightArm],
    nameSprite: badge.sprite,
    geometries,
    materials,
    textures,
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export interface ShopStaffUpdateContext {
  playerPos?: THREE.Vector3 | null;
  walkCamPos?: THREE.Vector3 | null;
  isWalkMode: boolean;
  isEditMode: boolean;
  isModalOpen: boolean;
  resolveCollision?: (pos: THREE.Vector3, radius: number) => void;
}

export interface ShopStaffGreetingState {
  visible: boolean;
  opacity: number;
  anchorPos: THREE.Vector3;
}

export interface ShopStaffNpcController {
  group: THREE.Group;
  update: (dt: number, elapsed: number, ctx: ShopStaffUpdateContext) => void;
  triggerGreeting: (faceTarget?: { x: number; z: number } | null) => void;
  getGreetingState: () => ShopStaffGreetingState;
  dispose: () => void;
}

const GREETING_TOTAL_SEC = 3.0;
const GREETING_FADE_SEC = 0.75;
const PROXIMITY_COOLDOWN_SEC = 10.0;
const WALK_SPEED = 0.95; // slow & gentle

export function createShopStaffNpc(options?: {
  castShadow?: boolean;
}): ShopStaffNpcController {
  const rig = buildShopStaffRig(options?.castShadow ?? true);

  // Start smoothly at waypoint 0
  const startWp = SHOP_STAFF_WAYPOINTS[0];
  rig.root.position.set(startWp.x, 0, startWp.z);
  rig.root.rotation.y = Math.PI; // facing into Aisle 3

  let waypointIdx = 1;
  let state: 'walk' | 'restock' = 'walk';
  let restockTimer = 0;
  let restockFaceYaw = Math.PI;
  let walkCycle = 0;
  let restockPhase = 0;

  let greetingTimer = 0;
  let waveTimer = 0;
  let greetFaceYaw: number | null = null;
  let proximityCooldown = 2.0; // slight grace period right after page load

  const _colPos = new THREE.Vector3();
  const _anchorPos = new THREE.Vector3();

  const triggerGreeting = (faceTarget?: { x: number; z: number } | null) => {
    greetingTimer = GREETING_TOTAL_SEC;
    waveTimer = 1.65;
    if (faceTarget) {
      const dx = faceTarget.x - rig.root.position.x;
      const dz = faceTarget.z - rig.root.position.z;
      if (dx * dx + dz * dz > 0.01) {
        greetFaceYaw = Math.atan2(dx, dz);
      }
    } else {
      greetFaceYaw = null;
    }
  };

  const update = (dt: number, elapsed: number, ctx: ShopStaffUpdateContext) => {
    // 1. Update timers
    if (greetingTimer > 0) {
      greetingTimer = Math.max(0, greetingTimer - dt);
    }
    if (waveTimer > 0) {
      waveTimer = Math.max(0, waveTimer - dt);
      if (waveTimer <= 0) greetFaceYaw = null;
    }
    if (proximityCooldown > 0) {
      proximityCooldown = Math.max(0, proximityCooldown - dt);
    }

    // 2. Proximity auto-greeting when customer avatar or walk-mode player comes near
    if (!ctx.isEditMode && !ctx.isModalOpen && proximityCooldown <= 0 && greetingTimer <= 0) {
      const npcX = rig.root.position.x;
      const npcZ = rig.root.position.z;
      if (ctx.isWalkMode && ctx.walkCamPos) {
        const dSq =
          (ctx.walkCamPos.x - npcX) * (ctx.walkCamPos.x - npcX) +
          (ctx.walkCamPos.z - npcZ) * (ctx.walkCamPos.z - npcZ);
        if (dSq < 2.15 * 2.15) {
          proximityCooldown = PROXIMITY_COOLDOWN_SEC;
          triggerGreeting({ x: ctx.walkCamPos.x, z: ctx.walkCamPos.z });
        }
      } else if (ctx.playerPos) {
        const dSq =
          (ctx.playerPos.x - npcX) * (ctx.playerPos.x - npcX) +
          (ctx.playerPos.z - npcZ) * (ctx.playerPos.z - npcZ);
        if (dSq < 1.7 * 1.7) {
          proximityCooldown = PROXIMITY_COOLDOWN_SEC;
          triggerGreeting({ x: ctx.playerPos.x, z: ctx.playerPos.z });
        }
      }
    }

    const lerpFast = Math.min(1, dt * 8.5);
    const lerpYaw = Math.min(1, dt * 5.2);

    // 3. Pause walking briefly while waving hello if tapped
    if (waveTimer > 0) {
      if (greetFaceYaw !== null) {
        rig.root.rotation.y += shortestAngleDiff(rig.root.rotation.y, greetFaceYaw) * lerpYaw;
      }
      // Legs settle to neutral
      rig.legs[0].rotation.x += (0 - rig.legs[0].rotation.x) * lerpFast;
      rig.legs[1].rotation.x += (0 - rig.legs[1].rotation.x) * lerpFast;
      // Right arm waves gently, left arm rests
      const waveSwing = Math.sin(elapsed * 11.5) * 0.28;
      rig.arms[0].rotation.x += (0 - rig.arms[0].rotation.x) * lerpFast;
      rig.arms[0].rotation.z += (0 - rig.arms[0].rotation.z) * lerpFast;
      rig.arms[1].rotation.x += (-2.25 - rig.arms[1].rotation.x) * lerpFast;
      rig.arms[1].rotation.z += (0.28 + waveSwing - rig.arms[1].rotation.z) * lerpFast;
      rig.bodyRoot.position.y += (Math.abs(Math.sin(elapsed * 4.5)) * 0.035 - rig.bodyRoot.position.y) * lerpFast;
      rig.bodyRoot.rotation.z += (0 - rig.bodyRoot.rotation.z) * lerpFast;
      rig.headGroup.rotation.x += (-0.06 - rig.headGroup.rotation.x) * lerpFast;
      return;
    }

    // 4. Restocking state: face shelf and gently move arms up/down for 4-5 seconds
    if (state === 'restock') {
      restockTimer -= dt;
      restockPhase += dt;

      // Smoothly turn to face the shelf
      rig.root.rotation.y += shortestAngleDiff(rig.root.rotation.y, restockFaceYaw) * lerpYaw;

      // Legs stay planted
      rig.legs[0].rotation.x += (0 - rig.legs[0].rotation.x) * lerpFast;
      rig.legs[1].rotation.x += (0 - rig.legs[1].rotation.x) * lerpFast;

      // Gentle shelf-arranging arm motions (alternating up-down reach)
      const leftReach = -1.05 + Math.sin(restockPhase * 4.6) * 0.26;
      const rightReach = -1.05 + Math.sin(restockPhase * 4.6 + Math.PI * 0.85) * 0.26;
      rig.arms[0].rotation.x += (leftReach - rig.arms[0].rotation.x) * lerpFast;
      rig.arms[1].rotation.x += (rightReach - rig.arms[1].rotation.x) * lerpFast;
      rig.arms[0].rotation.z += (-0.08 - rig.arms[0].rotation.z) * lerpFast;
      rig.arms[1].rotation.z += (0.08 - rig.arms[1].rotation.z) * lerpFast;

      // Subtle body bob and head nod like inspecting & tidying shelf tiers
      const bobY = Math.sin(restockPhase * 3.1) * 0.025 + 0.025;
      rig.bodyRoot.position.y += (bobY - rig.bodyRoot.position.y) * lerpFast;
      rig.bodyRoot.rotation.z += (Math.sin(restockPhase * 2.2) * 0.035 - rig.bodyRoot.rotation.z) * lerpFast;
      rig.headGroup.rotation.x += (Math.sin(restockPhase * 2.4) * 0.09 - rig.headGroup.rotation.x) * lerpFast;

      if (restockTimer <= 0) {
        state = 'walk';
        waypointIdx = (waypointIdx + 1) % SHOP_STAFF_WAYPOINTS.length;
      }
      return;
    }

    // 5. Walking state: glide slowly and smoothly toward current waypoint
    const wp = SHOP_STAFF_WAYPOINTS[waypointIdx];
    const dx = wp.x - rig.root.position.x;
    const dz = wp.z - rig.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.08) {
      rig.root.position.x = wp.x;
      rig.root.position.z = wp.z;
      if (wp.restockSec && wp.restockSec > 0) {
        state = 'restock';
        restockTimer = wp.restockSec;
        restockPhase = 0;
        if (wp.faceX !== undefined && wp.faceZ !== undefined) {
          restockFaceYaw = Math.atan2(wp.faceX - wp.x, wp.faceZ - wp.z);
        }
      } else {
        waypointIdx = (waypointIdx + 1) % SHOP_STAFF_WAYPOINTS.length;
      }
    } else {
      const step = Math.min(dist, dt * WALK_SPEED);
      const nextX = rig.root.position.x + (dx / dist) * step;
      const nextZ = rig.root.position.z + (dz / dist) * step;

      if (ctx.resolveCollision) {
        _colPos.set(nextX, 1.0, nextZ);
        ctx.resolveCollision(_colPos, 0.34);
        rig.root.position.x = _colPos.x;
        rig.root.position.z = _colPos.z;
      } else {
        rig.root.position.x = nextX;
        rig.root.position.z = nextZ;
      }

      const targetYaw = Math.atan2(dx, dz);
      rig.root.rotation.y += shortestAngleDiff(rig.root.rotation.y, targetYaw) * lerpYaw;

      walkCycle += dt * 7.2;
      const swing = Math.sin(walkCycle) * 0.48;
      rig.legs[0].rotation.x = swing;
      rig.legs[1].rotation.x = -swing;
      rig.arms[0].rotation.x += (-swing * 0.62 - rig.arms[0].rotation.x) * lerpFast;
      rig.arms[1].rotation.x += (swing * 0.62 - rig.arms[1].rotation.x) * lerpFast;
      rig.arms[0].rotation.z += (0 - rig.arms[0].rotation.z) * lerpFast;
      rig.arms[1].rotation.z += (0 - rig.arms[1].rotation.z) * lerpFast;
      rig.bodyRoot.position.y += (Math.abs(Math.sin(walkCycle)) * 0.032 - rig.bodyRoot.position.y) * lerpFast;
      rig.bodyRoot.rotation.z += (swing * 0.055 - rig.bodyRoot.rotation.z) * lerpFast;
      rig.headGroup.rotation.x += (0 - rig.headGroup.rotation.x) * lerpFast;
    }
  };

  const getGreetingState = (): ShopStaffGreetingState => {
    _anchorPos.set(
      rig.root.position.x,
      2.52 + rig.bodyRoot.position.y,
      rig.root.position.z
    );
    if (greetingTimer <= 0) {
      return { visible: false, opacity: 0, anchorPos: _anchorPos };
    }
    const opacity =
      greetingTimer < GREETING_FADE_SEC ? Math.max(0, greetingTimer / GREETING_FADE_SEC) : 1;
    return {
      visible: true,
      opacity,
      anchorPos: _anchorPos,
    };
  };

  const dispose = () => {
    for (const geo of rig.geometries) geo.dispose();
    for (const mat of rig.materials) mat.dispose();
    for (const tex of rig.textures) tex.dispose();
  };

  return {
    group: rig.root,
    update,
    triggerGreeting,
    getGreetingState,
    dispose,
  };
}
