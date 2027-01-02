import * as THREE from 'three';
import type { ShopItem } from './createShopEngine';
import { normalizeMainZone } from './storeMapData';

interface BalloonPaletteColor {
  bodyHex: number;
}

/**
 * Bright & luminous pastel balloon palette (clean, vivid, never muddy against the 3D shop).
 */
const PASTEL_BALLOON_PALETTE: BalloonPaletteColor[] = [
  { bodyHex: 0xff99b8 }, // ชมพูซากุระสว่าง (#FF99B8)
  { bodyHex: 0xffe57f }, // เหลืองครีมสว่าง (#FFE57F)
  { bodyHex: 0x7ce8c8 }, // มิ้นต์สดใส (#7CE8C8)
  { bodyHex: 0x80c8ff }, // ฟ้าพาสเทลใส (#80C8FF)
  { bodyHex: 0xc4a3ff }, // ลาเวนเดอร์สว่าง (#C4A3FF)
  { bodyHex: 0xffb085 }, // ส้มพีชสดใส (#FFB085)
];

const BALLOON_LABEL_COLOR = '#4A3F3B';

const ZONE_COLOR_ORDER = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H',
  'MK', 'CR1', 'L', 'MED1', 'M', 'N', 'P', 'Q', 'K1', 'K2',
];

function getPaletteForZone(zoneCode: string): BalloonPaletteColor {
  const idx = ZONE_COLOR_ORDER.indexOf(zoneCode);
  if (idx >= 0) {
    return PASTEL_BALLOON_PALETTE[idx % PASTEL_BALLOON_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < zoneCode.length; i++) {
    hash = (hash * 31 + zoneCode.charCodeAt(i)) >>> 0;
  }
  return PASTEL_BALLOON_PALETTE[hash % PASTEL_BALLOON_PALETTE.length];
}

export interface AisleBalloonEntry {
  zoneCode: string;
  root: THREE.Group;
  balloonPivot: THREE.Group;
  balloonMesh: THREE.Mesh;
  balloonMat: THREE.MeshStandardMaterial;
  knotMesh: THREE.Mesh;
  stringMesh: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelTexture: THREE.CanvasTexture;
  anchorY: number;
  baseFloatOffset: number;
  centerX: number;
  centerZ: number;
  phase: number;
  currentScale: number;
  sampleItem: ShopItem;
}

export interface AisleSignageController {
  group: THREE.Group;
  rebuild: (items: ShopItem[]) => void;
  setVisible: (visible: boolean) => void;
  isVisible: () => boolean;
  setHighlightedZones: (zoneCodes: string[]) => void;
  setHoveredZone: (zoneCode: string | null) => void;
  getZoneAnchor: (zoneCode: string) => { x: number; z: number; sampleItem: ShopItem } | null;
  update: (elapsed: number, dt: number, isWalkMode: boolean, cameraPos?: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Draws clean Medium-weight (500) English aisle letters in soft warm cocoa (#4A3F3B)
 * so every bright luminous pastel balloon stays super crisp and legible from all angles.
 */
function createBalloonLetterTexture(zoneCode: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);

    const len = zoneCode.length;
    const fontSize = len === 1 ? 120 : len === 2 ? 94 : len === 3 ? 72 : 56;

    ctx.font = `500 ${fontSize}px Mali, "Prompt", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = BALLOON_LABEL_COLOR;
    ctx.fillText(zoneCode, 128, 130);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

export function createAisleSignage3D(): AisleSignageController {
  const group = new THREE.Group();
  group.name = 'aisle-balloons-3d';
  group.visible = false;

  let isShown = false;
  let popElapsed = 0;

  // Shared lightweight geometries across all aisle balloons
  const balloonBodyGeo = new THREE.SphereGeometry(0.44, 24, 18);
  const balloonKnotGeo = new THREE.ConeGeometry(0.08, 0.12, 10);
  const stringGeo = new THREE.CylinderGeometry(0.009, 0.009, 1.0, 6);
  const pearlSheenGeo = new THREE.SphereGeometry(0.08, 10, 8);

  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2ea,
    roughness: 0.72,
    metalness: 0.0,
  });
  const pearlSheenMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  // Reusable math temporaries (zero per-frame GC allocations)
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _stringDir = new THREE.Vector3();
  const _balloonWorldPos = new THREE.Vector3();
  const _toCam = new THREE.Vector3();

  let entries: AisleBalloonEntry[] = [];
  const highlightedZones = new Set<string>();
  let hoveredZone: string | null = null;

  function clearEntries() {
    for (const e of entries) {
      group.remove(e.root);
      e.balloonMat.dispose();
      (e.labelSprite.material as THREE.SpriteMaterial).dispose();
      e.labelTexture.dispose();
    }
    entries = [];
  }

  function inferShelfTopY(list: ShopItem[], zoneCode: string): number {
    if (zoneCode === 'K1') return 2.18;
    if (zoneCode === 'MED1') return 2.08;
    if (zoneCode === 'CR1') return 1.82;
    const first = list[0];
    if (first?.type === 'fridge') return 2.18;
    if (first?.type === 'chest') return 1.05;
    if (first?.type === 'liquor') return 1.92;
    return 1.86;
  }

  function rebuild(items: ShopItem[]) {
    clearEntries();

    // Group coded shop items into their top-level zone (A1, A2, A3 -> A)
    const buckets = new Map<string, ShopItem[]>();
    for (const it of items) {
      const rawCode = String(it.code || '').trim().toUpperCase();
      if (!rawCode) continue;
      const mainZone = normalizeMainZone(rawCode);
      if (!mainZone || mainZone === 'OTHER') continue;
      const list = buckets.get(mainZone) || [];
      list.push(it);
      buckets.set(mainZone, list);
    }

    let index = 0;
    buckets.forEach((list, zoneCode) => {
      if (list.length === 0) return;

      let sumX = 0;
      let sumZ = 0;
      for (const it of list) {
        sumX += it.x;
        sumZ += it.z;
      }
      const centerX = sumX / list.length;
      const centerZ = sumZ / list.length;

      let sampleItem = list[0];
      let bestDistSq = Infinity;
      for (const it of list) {
        const dSq = (it.x - centerX) ** 2 + (it.z - centerZ) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          sampleItem = it;
        }
      }

      const palette = getPaletteForZone(zoneCode);
      const anchorY = inferShelfTopY(list, zoneCode);
      // Slight gentle height variation between neighbors so the ceiling feels airy and lively
      const baseFloatOffset = 1.08 + (index % 3) * 0.12;
      const phase = index * 1.17;
      index += 1;

      const root = new THREE.Group();
      root.position.set(centerX, anchorY, centerZ);
      root.userData.isAisleSign = true;
      root.userData.aisleZoneCode = zoneCode;

      // Thin string tied from top edge of shelf up to the balloon knot
      const stringMesh = new THREE.Mesh(stringGeo, stringMat);
      stringMesh.position.set(0, baseFloatOffset * 0.5, 0);
      stringMesh.scale.set(1, baseFloatOffset, 1);
      stringMesh.raycast = () => {};
      root.add(stringMesh);

      // Floating balloon body + knot pivot
      const balloonPivot = new THREE.Group();
      balloonPivot.position.set(0, baseFloatOffset, 0);
      root.add(balloonPivot);

      const balloonMat = new THREE.MeshStandardMaterial({
        color: palette.bodyHex,
        emissive: palette.bodyHex,
        emissiveIntensity: 0.3,
        roughness: 0.28,
        metalness: 0.04,
        transparent: false,
        opacity: 1.0,
      });

      const balloonMesh = new THREE.Mesh(balloonBodyGeo, balloonMat);
      balloonMesh.scale.set(1.0, 1.15, 1.0);
      balloonMesh.castShadow = false;
      balloonMesh.receiveShadow = false;
      balloonMesh.userData.isAisleSign = true;
      balloonMesh.userData.aisleZoneCode = zoneCode;
      balloonPivot.add(balloonMesh);

      // Gentle soft pearl sheen on upper curve for a clean luminous finish
      const pearlSheen = new THREE.Mesh(pearlSheenGeo, pearlSheenMat);
      pearlSheen.position.set(-0.17, 0.23, 0.29);
      pearlSheen.scale.set(0.8, 1.3, 0.6);
      pearlSheen.raycast = () => {};
      balloonPivot.add(pearlSheen);

      // Little balloon neck knot at bottom
      const knotMesh = new THREE.Mesh(balloonKnotGeo, balloonMat);
      knotMesh.position.set(0, -0.51, 0);
      knotMesh.userData.isAisleSign = true;
      knotMesh.userData.aisleZoneCode = zoneCode;
      balloonPivot.add(knotMesh);

      // Clean Medium-weight English-letter-only label centered on viewer-facing side of the balloon
      const labelTexture = createBalloonLetterTexture(zoneCode);
      const labelMat = new THREE.SpriteMaterial({
        map: labelTexture,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.position.set(0, baseFloatOffset, 0.48);
      labelSprite.scale.set(0.74, 0.74, 1);
      labelSprite.renderOrder = 22;
      labelSprite.userData.isAisleSign = true;
      labelSprite.userData.aisleZoneCode = zoneCode;
      root.add(labelSprite);

      group.add(root);
      entries.push({
        zoneCode,
        root,
        balloonPivot,
        balloonMesh,
        balloonMat,
        knotMesh,
        stringMesh,
        labelSprite,
        labelTexture,
        anchorY,
        baseFloatOffset,
        centerX,
        centerZ,
        phase,
        currentScale: 1.0,
        sampleItem,
      });
    });

    applyVisualStates();
  }

  function applyVisualStates() {
    const hasActiveHighlights = highlightedZones.size > 0;
    for (const e of entries) {
      const isHl = highlightedZones.has(e.zoneCode);
      const isHov = hoveredZone === e.zoneCode;
      const dimmed = hasActiveHighlights && !isHl;

      e.balloonMat.emissiveIntensity = isHl ? 0.45 : isHov ? 0.37 : 0.3;
      e.balloonMat.transparent = dimmed;
      e.balloonMat.opacity = dimmed ? 0.28 : 1.0;
      e.balloonMat.needsUpdate = true;

      const labelMat = e.labelSprite.material as THREE.SpriteMaterial;
      labelMat.opacity = dimmed ? 0.3 : 1.0;
      e.labelSprite.renderOrder = isHl || isHov ? 28 : 22;
    }
  }

  function setVisible(nextVisible: boolean) {
    const target = Boolean(nextVisible);
    if (isShown === target) return;
    isShown = target;
    group.visible = target;

    if (target) {
      popElapsed = 0;
      for (const e of entries) {
        e.currentScale = 0.01;
        e.balloonPivot.scale.setScalar(0.01);
        e.stringMesh.scale.set(1, 0.01, 1);
        e.labelSprite.scale.set(0.01, 0.01, 1);
      }
      applyVisualStates();
    } else {
      highlightedZones.clear();
      hoveredZone = null;
      applyVisualStates();
    }
  }

  function isVisible(): boolean {
    return isShown;
  }

  function setHighlightedZones(zoneCodes: string[]) {
    highlightedZones.clear();
    for (const code of zoneCodes) {
      const norm = normalizeMainZone(code);
      if (norm && norm !== 'OTHER') highlightedZones.add(norm);
    }
    applyVisualStates();
  }

  function setHoveredZone(zoneCode: string | null) {
    const next = zoneCode ? normalizeMainZone(zoneCode) : null;
    if (hoveredZone === next) return;
    hoveredZone = next;
    applyVisualStates();
  }

  function getZoneAnchor(zoneCode: string): { x: number; z: number; sampleItem: ShopItem } | null {
    const norm = normalizeMainZone(zoneCode);
    const found = entries.find((e) => e.zoneCode === norm);
    if (!found) return null;
    return { x: found.centerX, z: found.centerZ, sampleItem: found.sampleItem };
  }

  function update(elapsed: number, dt: number, isWalkMode: boolean, cameraPos?: THREE.Vector3) {
    if (!isShown) return;

    const clampedDt = Math.min(dt, 0.08);
    popElapsed += clampedDt;
    const damp = 1 - Math.exp(-11 * clampedDt);

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const isHl = highlightedZones.has(e.zoneCode);
      const isHov = hoveredZone === e.zoneCode;

      // Gentle staggered spring pop-up bounce when Store Map mode opens
      const staggerDelay = i * 0.022;
      const localPopT = Math.max(0, Math.min(1, (popElapsed - staggerDelay) / 0.42));
      // Smooth ease-out-back overshoot curve (0 -> ~1.14 -> 1.0)
      const c1 = 1.75;
      const c3 = c1 + 1;
      const inv = localPopT - 1;
      const popMul =
        localPopT <= 0
          ? 0.01
          : localPopT >= 1
            ? 1.0
            : Math.max(0.01, 1 + c3 * inv * inv * inv + c1 * inv * inv);

      // Gentle breeze floating motion (vertical bob + soft horizontal drift)
      const bobY = Math.sin(elapsed * 1.85 + e.phase) * 0.085;
      const swayX = Math.sin(elapsed * 1.15 + e.phase * 1.25) * 0.06;
      const swayZ = Math.cos(elapsed * 0.92 + e.phase * 0.85) * 0.05;

      const walkMul = isWalkMode ? 0.78 : 1.0;
      const highlightLift = isHl ? 0.24 + Math.sin(elapsed * 4.8) * 0.06 : isHov ? 0.1 : 0;
      const desiredScale =
        walkMul *
        (isHl ? 1.24 + Math.sin(elapsed * 5.2) * 0.06 : isHov ? 1.18 : 1.0);

      if (localPopT < 1) {
        e.currentScale = desiredScale * popMul;
      } else {
        e.currentScale += (desiredScale - e.currentScale) * damp;
      }

      const fullFloatY = (isWalkMode ? e.baseFloatOffset * 0.78 : e.baseFloatOffset) + bobY + highlightLift;
      const floatY = fullFloatY * Math.min(1.06, Math.max(0.2, popMul));

      // Position and scale the floating balloon
      e.balloonPivot.position.set(swayX, floatY, swayZ);
      e.balloonPivot.scale.setScalar(e.currentScale);
      e.balloonPivot.rotation.set(swayZ * 1.15, 0, -swayX * 1.15);

      // Connect thin tied string smoothly from shelf top (0,0,0) up to balloon knot
      const knotOffsetY = floatY - 0.52 * e.currentScale;
      const knotY = Math.max(0.12, knotOffsetY);
      _stringDir.set(swayX, knotY, swayZ);
      const stringLen = _stringDir.length();
      e.stringMesh.position.set(swayX * 0.5, knotY * 0.5, swayZ * 0.5);
      e.stringMesh.scale.set(1, stringLen, 1);
      if (stringLen > 0.001) {
        _stringDir.divideScalar(stringLen);
        e.stringMesh.quaternion.setFromUnitVectors(_upAxis, _stringDir);
      }

      // Place Medium-weight English letter sprite cleanly centered on the viewer-facing belly of the balloon
      const labelScale = 0.74 * e.currentScale;
      e.labelSprite.scale.set(labelScale, labelScale, 1);

      if (cameraPos) {
        _balloonWorldPos.set(e.centerX + swayX, e.anchorY + floatY, e.centerZ + swayZ);
        _toCam.copy(cameraPos).sub(_balloonWorldPos);
        const dist = _toCam.length();
        if (dist > 0.01) {
          _toCam.divideScalar(dist);
          const surfaceOffset = 0.52 * e.currentScale;
          e.labelSprite.position.set(
            swayX + _toCam.x * surfaceOffset,
            floatY + _toCam.y * surfaceOffset,
            swayZ + _toCam.z * surfaceOffset
          );
        }
      } else {
        e.labelSprite.position.set(swayX, floatY, swayZ + 0.52 * e.currentScale);
      }
    }
  }

  function dispose() {
    clearEntries();
    balloonBodyGeo.dispose();
    balloonKnotGeo.dispose();
    stringGeo.dispose();
    pearlSheenGeo.dispose();
    stringMat.dispose();
    pearlSheenMat.dispose();
  }

  return {
    group,
    rebuild,
    setVisible,
    isVisible,
    setHighlightedZones,
    setHoveredZone,
    getZoneAnchor,
    update,
    dispose,
  };
}
