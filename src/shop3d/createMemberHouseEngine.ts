import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { HouseFurnitureId, HouseRoomId } from '../member/houseStore';
import {
  type ChibiAppearance,
  type ChibiRig,
  buildChibiModel,
  createMemberNameSprite,
} from './chibiModel';

export type HouseCharacterPose =
  | 'idle'
  | 'walking'
  | 'sitting'
  | 'sleeping'
  | 'waving'
  | 'jumping'
  | 'bathing'
  | 'watching_tv';

export interface MemberHouseStatus {
  floor: 1 | 2;
  pose: HouseCharacterPose;
  lightOn: boolean;
  tvOn: boolean;
  hint: string;
}

export interface MemberHouseEngineOptions {
  container: HTMLElement;
  memberName: string;
  appearance: ChibiAppearance;
  unlockedRooms: HouseRoomId[];
  ownedFurniture: HouseFurnitureId[];
  hiddenFurniture: HouseFurnitureId[];
  onWarpToShop: () => void;
  onOpenWardrobe?: () => void;
  onStatusChange?: (status: MemberHouseStatus) => void;
}

export interface HouseMoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export interface MemberHouseEngineController {
  syncHouseState: (
    unlockedRooms: HouseRoomId[],
    ownedFurniture: HouseFurnitureId[],
    hiddenFurniture: HouseFurnitureId[]
  ) => void;
  syncAvatar: (nextAppearance: ChibiAppearance) => void;
  setManualMoveInput: (input: HouseMoveInput) => void;
  sitOnChair: () => void;
  sleepOnBed: () => void;
  triggerWave: () => void;
  triggerJump: () => void;
  toggleRoomLight: () => void;
  takeBath: () => void;
  watchTv: () => void;
  toggleStairsFloor: () => void;
  resetCamera: () => void;
  isWebGLAvailable: () => boolean;
  destroy: () => void;
}

interface Waypoint {
  x: number;
  y: number;
  z: number;
  isStair?: boolean;
}

interface SeatSpec {
  id: string;
  label: string;
  floor: 1 | 2;
  approach: THREE.Vector3;
  seatPos: THREE.Vector3;
  faceYaw: number;
}

const FLOOR2_Y = 2.65;

// Rich, balanced pastel kookkikminimart palette contrasting sharply against deep navy backdrop
const COL = {
  bg: 0x1b2450,
  creamWall: 0xeee1cc,
  creamTrim: 0xd5bfa3,
  woodLight: 0xc99665,
  woodMid: 0xa47144,
  woodDark: 0x5c3c24,
  woodPlinth: 0x7b5539,
  mint: 0x3ea37b,
  mintSoft: 0x7fc9ad,
  mintPale: 0xb1dfcc,
  terracotta: 0xd15a33,
  coral: 0xe684a3,
  coralSoft: 0xf2a8bf,
  pillow: 0xf5e9d6,
  lampGlow: 0xffdc96,
  grass: 0x5da15a,
  grassLight: 0x78bd6e,
  water: 0x4fb4d1,
  ceramic: 0xf4f7f8,
  tvBody: 0x323b4c,
  fridgeBody: 0x7cc8b4,
  chrome: 0xc8d2dc,
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function isObjectVisibleInTree(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function createVoxelTileTexture(
  baseHex: string,
  lineHex: string,
  gridCount = 6,
  isPlank = false
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    const step = 512 / gridCount;
    ctx.strokeStyle = lineHex;
    ctx.lineWidth = isPlank ? 3 : 3;
    if (isPlank) {
      for (let i = 0; i <= gridCount; i++) {
        const y = i * step;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.24;
      for (let r = 0; r < gridCount; r++) {
        const offset = (r % 2) * (step * 1.4);
        for (let x = offset; x < 512; x += step * 2.5) {
          ctx.beginPath();
          ctx.moveTo(x, r * step);
          ctx.lineTo(x, (r + 1) * step);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i <= gridCount; i++) {
        const pos = i * step;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(512, pos);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPortalVortexMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        // Center coordinates with slight vertical elongation to fit the rectangular doorway
        vec2 p = vUv - 0.5;
        p.y *= 1.38;

        float r = length(p);
        float a = atan(p.y, p.x);

        // Hypnotic multi-arm rainbow vortex swirling inward like a dimensional portal
        float arms = 3.0;
        float twist = r * 11.5 - uTime * 2.4 + sin(r * 12.0 - uTime * 3.2) * 0.28;
        float phase = a * arms + twist;

        // Vibrant pastel-friendly rainbow spectrum
        vec3 col = 0.56 + 0.44 * cos(phase + vec3(0.0, 2.094395, 4.18879));
        // Slight vibrancy boost
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(luma), col, 1.18);

        // Concentric inward-moving dimensional energy ripples
        float ripple = 0.84 + 0.16 * sin(r * 34.0 + uTime * 5.2 - a * arms);
        col *= ripple;

        // Luminous shimmering energy arcs
        float arc = smoothstep(0.76, 1.0, sin(a * 6.0 + r * 16.0 - uTime * 3.6));
        col += vec3(0.22, 0.20, 0.26) * arc * smoothstep(0.06, 0.45, r);

        // Subtle orbiting starlight twinkles inside the portal
        float starField = pow(max(0.0, sin(a * 9.0 - uTime * 1.4) * sin(r * 22.0 + uTime * 2.6)), 8.0);
        col += vec3(0.95, 0.96, 1.0) * starField * 0.55;

        // Glowing dimensional core pulling inward
        float corePulse = 0.86 + 0.14 * sin(uTime * 3.8);
        float coreGlow = exp(-r * r * 17.5) * corePulse;
        col = mix(col, vec3(1.0, 0.98, 1.0), coreGlow * 0.92);

        // Soft recessed edge vignette inside the stationary wooden door frame
        float edgeX = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float edgeY = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float frameMask = 0.72 + 0.28 * (edgeX * edgeY);
        col *= frameMask;

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  });
}

function createPortalSignTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 120;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FAF6F0';
    ctx.strokeStyle = '#5FB894';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 100, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1f6b4e';
    ctx.font = '700 48px Mali, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ไปร้านค้า', 256, 62);
  }
  return new THREE.CanvasTexture(cv);
}

function createLightSwitchBadgeTexture(isOn: boolean): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 112;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isOn ? '#fff7df' : '#2a3568';
    ctx.strokeStyle = isOn ? '#e8b94f' : '#6c7ec7';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 96, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isOn ? '#7a5210' : '#fff6df';
    ctx.font = '700 40px Mali, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isOn ? '💡 ปิดไฟ' : '🌙 เปิดไฟ', 128, 58);
  }
  return new THREE.CanvasTexture(cv);
}

function createFloatingBadgeSprite(text: string, colorHex: string): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = colorHex;
    ctx.font = '700 58px Mali, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#FAF6F0';
    ctx.lineWidth = 10;
    ctx.strokeText(text, 128, 66);
    ctx.fillText(text, 128, 66);
  }
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.56, 1);
  sprite.renderOrder = 998;
  sprite.visible = false;
  return sprite;
}

function disposeObjectTree(root: THREE.Object3D, preserveExtrudeGeo = false): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!(preserveExtrudeGeo && obj.geometry instanceof THREE.ExtrudeGeometry)) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  });
}

export function createMemberHouseEngine(
  opts: MemberHouseEngineOptions
): MemberHouseEngineController {
  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    return {
      syncHouseState: () => {},
      syncAvatar: () => {},
      setManualMoveInput: () => {},
      sitOnChair: () => {},
      sleepOnBed: () => {},
      triggerWave: () => {},
      triggerJump: () => {},
      toggleRoomLight: () => {},
      takeBath: () => {},
      watchTv: () => {},
      toggleStairsFloor: () => {},
      resetCamera: () => {},
      isWebGLAvailable: () => false,
      destroy: () => {},
    };
  }

  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(
    opts.container.clientWidth || window.innerWidth,
    opts.container.clientHeight || window.innerHeight
  );
  renderer.domElement.className = 'w-full h-full block';
  opts.container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Deep navy backdrop matching kookkikminimart (zero fog haze)
  scene.background = new THREE.Color(COL.bg);
  scene.fog = null;

  const camera = new THREE.PerspectiveCamera(
    34,
    (opts.container.clientWidth || window.innerWidth) /
      Math.max(1, opts.container.clientHeight || window.innerHeight),
    0.1,
    110
  );

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.minPolarAngle = 0.28;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minDistance = 6.2;
  controls.maxDistance = 28;
  controls.panSpeed = 0.7;

  // Balanced low-glare studio lighting (~45% dimmer, crisp shadows for room depth)
  const ambient = new THREE.AmbientLight(0xd8e2ff, 0.2);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xfff7ea, 0x6f5946, 0.42);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d6, 0.66);
  sun.position.set(10, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 1.5;
  sun.shadow.camera.far = 40;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x9bc4e8, 0.16);
  rim.position.set(-9, 7, -10);
  scene.add(rim);

  // Warm interior point light (boosted when room lamp/night mode is toggled)
  const cozyLampLight = new THREE.PointLight(0xffcb78, 0.0, 9.5, 1.8);
  cozyLampLight.position.set(-2.2, 1.8, -2.1);
  scene.add(cozyLampLight);

  // Dark grounding shadow below the house island
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0, 'rgba(8, 12, 30, 0.58)');
    grad.addColorStop(0.65, 'rgba(8, 12, 30, 0.22)');
    grad.addColorStop(1, 'rgba(8, 12, 30, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
  }
  const contactTex = new THREE.CanvasTexture(shadowCanvas);
  const contactPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 19),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.set(1.2, -0.44, 1.2);
  scene.add(contactPlane);

  // Reusable material & voxel mesh builders
  const makeMat = (
    color: number,
    roughness = 0.74,
    extra?: THREE.MeshStandardMaterialParameters
  ) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.03, ...extra });

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    castShadow = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addCyl = (
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    segs = 12
  ) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  function tagInteractive(obj: THREE.Object3D, kind: string, meta?: Record<string, unknown>) {
    obj.traverse((child) => {
      child.userData.houseAction = kind;
      if (meta) child.userData.houseMeta = meta;
    });
  }

  // Shared house materials
  const wallMat = makeMat(COL.creamWall, 0.86);
  const wallMintMat = makeMat(COL.mintPale, 0.86);
  const wallTrimMat = makeMat(COL.creamTrim, 0.8);
  const plinthMat = makeMat(COL.woodPlinth, 0.78);
  const woodLightMat = makeMat(COL.woodLight, 0.7);
  const woodMidMat = makeMat(COL.woodMid, 0.68);
  const woodDarkMat = makeMat(COL.woodDark, 0.64);
  const mintMat = makeMat(COL.mint, 0.6);
  const mintSoftMat = makeMat(COL.mintSoft, 0.86);
  const terracottaMat = makeMat(COL.terracotta, 0.68);

  const woodFloorTex = createVoxelTileTexture('#D4A373', '#A8784B', 6, true);
  woodFloorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const woodFloorMat = makeMat(0xffffff, 0.78, { map: woodFloorTex });

  const bathTileTex = createVoxelTileTexture('#BFE4D7', '#89BCA9', 6, false);
  bathTileTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bathFloorMat = makeMat(0xffffff, 0.65, { map: bathTileTex });

  const houseRoot = new THREE.Group();
  scene.add(houseRoot);

  const interactables: THREE.Object3D[] = [];

  // Shared glowing materials we can modulate when room light / TV toggles
  const windowGlassMats: THREE.MeshStandardMaterial[] = [];
  const lampShadeMats: THREE.MeshStandardMaterial[] = [];
  const tvScreenMat = new THREE.MeshStandardMaterial({
    color: 0x1d2535,
    roughness: 0.25,
    metalness: 0.1,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  function buildWindow(parent: THREE.Object3D, x: number, y: number, z: number, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const glass = makeMat(0x9cd4f2, 0.28, {
      emissive: 0x8bc8eb,
      emissiveIntensity: 0.14,
    });
    windowGlassMats.push(glass);
    addBox(g, 1.46, 1.14, 0.12, woodMidMat, 0, 0, 0);
    addBox(g, 1.28, 0.96, 0.14, glass, 0, 0, 0.01);
    addBox(g, 0.06, 0.98, 0.16, woodMidMat, 0, 0, 0.02);
    addBox(g, 1.3, 0.06, 0.16, woodMidMat, 0, 0, 0.02);
    addBox(g, 0.22, 1.06, 0.08, mintSoftMat, -0.6, -0.02, 0.08);
    addBox(g, 0.22, 1.06, 0.08, mintSoftMat, 0.6, -0.02, 0.08);
    parent.add(g);
  }

  function buildPottedPlant(x: number, y: number, z: number, tall = false): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const leaf1 = makeMat(COL.mint, 0.82);
    const leaf2 = makeMat(COL.grass, 0.84);
    addCyl(g, 0.22, 0.16, 0.32, terracottaMat, 0, 0.16, 0, 8);
    addCyl(g, 0.19, 0.19, 0.04, woodDarkMat, 0, 0.31, 0, 8);
    if (tall) {
      addBox(g, 0.08, 0.46, 0.08, woodDarkMat, 0, 0.52, 0);
      addBox(g, 0.44, 0.38, 0.44, leaf1, 0, 0.86, 0);
      addBox(g, 0.3, 0.28, 0.3, leaf2, 0.12, 1.1, -0.06);
    } else {
      addBox(g, 0.36, 0.28, 0.36, leaf1, 0, 0.46, 0);
      addBox(g, 0.24, 0.2, 0.24, leaf2, -0.08, 0.62, 0.05);
    }
    return g;
  }

  function buildBasicChair(x: number, y: number, z: number, rotY = 0): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    for (const lx of [-0.26, 0.26]) {
      for (const lz of [-0.26, 0.26]) {
        addBox(g, 0.08, 0.42, 0.08, woodDarkMat, lx, 0.21, lz);
      }
    }
    addBox(g, 0.66, 0.08, 0.66, woodMidMat, 0, 0.44, 0);
    addBox(g, 0.58, 0.08, 0.58, mintMat, 0, 0.51, 0);
    addBox(g, 0.08, 0.55, 0.08, woodDarkMat, -0.26, 0.72, -0.26);
    addBox(g, 0.08, 0.55, 0.08, woodDarkMat, 0.26, 0.72, -0.26);
    addBox(g, 0.62, 0.3, 0.07, wallTrimMat, 0, 0.82, -0.26);
    return g;
  }

  const portalVortexMat = createPortalVortexMaterial();

  function buildPortalDoor(x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    addBox(g, 1.48, 0.08, 0.52, woodLightMat, 0, 0.04, 0.12);
    addBox(g, 0.16, 2.02, 0.26, woodDarkMat, -0.62, 1.01, 0);
    addBox(g, 0.16, 2.02, 0.26, woodDarkMat, 0.62, 1.01, 0);
    addBox(g, 1.48, 0.2, 0.3, woodDarkMat, 0, 2.06, 0);
    addBox(g, 1.32, 0.1, 0.32, mintMat, 0, 1.94, 0.02);

    // Stationary rectangular doorway with an animated dimensional rainbow vortex inside
    const portalPane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 1.82),
      portalVortexMat
    );
    portalPane.position.set(0, 1.0, 0.05);
    g.add(portalPane);

    // Clean minimal signboard: ไปร้านค้า
    const signTex = createPortalSignTexture();
    signTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.34),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
    );
    signMesh.position.set(0, 2.38, 0.06);
    g.add(signMesh);

    tagInteractive(g, 'portal');
    return g;
  }

  // =========================================================================
  // ROOM 1: BEDROOM (Free welcome gift — always visible)
  // Coordinates: x in [-3, 3], z in [-3, 3]
  // =========================================================================
  const bedroomGroup = new THREE.Group();
  houseRoot.add(bedroomGroup);

  addBox(bedroomGroup, 6.4, 0.36, 6.4, plinthMat, 0, -0.22, 0);
  const bedroomFloor = addBox(bedroomGroup, 6.0, 0.12, 6.0, woodFloorMat, 0, -0.06, 0, false);
  tagInteractive(bedroomFloor, 'floor', { floor: 1 });
  interactables.push(bedroomFloor);

  // Bedroom cutaway walls (back Z=-3, left X=-3)
  addBox(bedroomGroup, 6.24, 2.75, 0.22, wallMat, 0, 1.375, -3.05);
  addBox(bedroomGroup, 0.22, 2.75, 6.24, wallMat, -3.05, 1.375, 0);
  addBox(bedroomGroup, 6.02, 0.92, 0.05, wallMintMat, 0, 0.46, -2.93, false);
  addBox(bedroomGroup, 0.05, 0.92, 6.02, wallMintMat, -2.93, 0.46, 0, false);
  // Roof cornice trim for 1-story state (hidden when floor2 extends walls upward)
  const bedroomRoofTrim = new THREE.Group();
  addBox(bedroomRoofTrim, 6.32, 0.14, 0.3, mintMat, 0, 2.78, -3.05);
  addBox(bedroomRoofTrim, 0.3, 0.14, 6.32, mintMat, -3.05, 2.78, 0);
  bedroomGroup.add(bedroomRoofTrim);

  addBox(bedroomGroup, 6.0, 0.14, 0.07, wallTrimMat, 0, 0.07, -2.91);
  addBox(bedroomGroup, 0.07, 0.14, 6.0, wallTrimMat, -2.91, 0.07, 0);
  addBox(bedroomGroup, 6.0, 0.07, 0.08, wallTrimMat, 0, 0.94, -2.91);
  addBox(bedroomGroup, 0.08, 0.07, 6.0, wallTrimMat, -2.91, 0.94, 0);

  buildWindow(bedroomGroup, -2.92, 1.54, -0.35, Math.PI / 2);

  // Basic Wooden Bed (free with bedroom)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-1.85, 0, -1.72);
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.88, 0.88]) {
      addBox(bedGroup, 0.12, 0.24, 0.12, woodDarkMat, lx, 0.12, lz);
    }
  }
  addBox(bedGroup, 1.42, 0.16, 1.94, woodLightMat, 0, 0.28, 0);
  addBox(bedGroup, 1.42, 0.68, 0.12, woodLightMat, 0, 0.56, -0.92);
  addBox(bedGroup, 1.18, 0.36, 0.05, wallMintMat, 0, 0.62, -0.84);
  addBox(bedGroup, 1.28, 0.2, 1.78, makeMat(COL.pillow, 0.88), 0, 0.45, 0.02);
  addBox(bedGroup, 1.31, 0.14, 1.16, mintMat, 0, 0.56, 0.34);
  addBox(bedGroup, 0.94, 0.14, 0.42, makeMat(0xfff5e4, 0.88), 0, 0.6, -0.54);
  tagInteractive(bedGroup, 'bed');
  bedroomGroup.add(bedGroup);
  interactables.push(bedGroup);

  // Basic Desk + Clickable Chair (free with bedroom)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(-1.92, 0, 1.42);
  addBox(deskGroup, 1.44, 0.1, 0.82, woodLightMat, 0, 0.74, 0);
  for (const lx of [-0.6, 0.6]) {
    for (const lz of [-0.3, 0.3]) {
      addBox(deskGroup, 0.1, 0.72, 0.1, woodDarkMat, lx, 0.36, lz);
    }
  }
  addBox(deskGroup, 0.34, 0.05, 0.26, mintMat, 0.08, 0.815, 0.04);
  addCyl(deskGroup, 0.075, 0.065, 0.14, terracottaMat, 0.44, 0.86, 0.06);
  bedroomGroup.add(deskGroup);

  const basicChair = buildBasicChair(-0.98, 0, 1.42, -Math.PI / 2);
  tagInteractive(basicChair, 'chair', { seatId: 'bedroom-chair' });
  bedroomGroup.add(basicChair);
  interactables.push(basicChair);

  bedroomGroup.add(buildPottedPlant(-2.45, 0, 2.42, true));

  // Stationary Rainbow Magic Portal Door on back wall
  const portalGroup = buildPortalDoor(0.45, 0, -2.86);
  bedroomGroup.add(portalGroup);
  interactables.push(portalGroup);

  // Interactive 3D Wall Light Switch on the left of the Magic Portal Door (near headboard)
  const lightSwitchGroup = new THREE.Group();
  lightSwitchGroup.position.set(-0.68, 1.24, -2.91);
  // Mint trim backplate & cream switch plate
  addBox(lightSwitchGroup, 0.36, 0.46, 0.03, mintMat, 0, 0, 0, false);
  addBox(lightSwitchGroup, 0.3, 0.4, 0.05, makeMat(0xfaf6f0, 0.72), 0, 0, 0.02, false);
  // Tactile rocker toggle (tilts up/down on click)
  const switchRockerMat = makeMat(0xefe4d4, 0.65);
  const switchRockerMesh = addBox(
    lightSwitchGroup,
    0.15,
    0.2,
    0.05,
    switchRockerMat,
    0,
    -0.03,
    0.055,
    false
  );
  switchRockerMesh.rotation.x = -0.26;
  // Glowing LED indicator dot at top of switch (visible even when room is dark)
  const switchIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0xffd66b,
    emissive: 0xffc947,
    emissiveIntensity: 0.95,
    roughness: 0.4,
  });
  addBox(lightSwitchGroup, 0.1, 0.045, 0.03, switchIndicatorMat, 0, 0.13, 0.05, false);
  // Compact crisp badge above the wall switch
  const switchBadgeOnTex = createLightSwitchBadgeTexture(true);
  const switchBadgeOffTex = createLightSwitchBadgeTexture(false);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  switchBadgeOnTex.anisotropy = maxAniso;
  switchBadgeOffTex.anisotropy = maxAniso;
  const switchBadgeMat = new THREE.MeshBasicMaterial({
    map: switchBadgeOnTex,
    transparent: true,
  });
  const switchBadgeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.27),
    switchBadgeMat
  );
  switchBadgeMesh.position.set(0, 0.42, 0.06);
  lightSwitchGroup.add(switchBadgeMesh);
  // Generous invisible tap hitbox for easy mobile/desktop clicking
  const switchHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.88, 0.28),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  switchHitbox.position.set(0, 0.14, 0.06);
  lightSwitchGroup.add(switchHitbox);

  tagInteractive(lightSwitchGroup, 'lamp');
  bedroomGroup.add(lightSwitchGroup);
  interactables.push(lightSwitchGroup);

  // Cozy Pastel 3D Voxel Wardrobe in the back-right corner (beside the Magic Portal Door)
  const wardrobeGroup = new THREE.Group();
  wardrobeGroup.position.set(2.08, 0, -2.42);
  // 4 short wooden feet
  for (const fx of [-0.52, 0.52]) {
    for (const fz of [-0.26, 0.26]) {
      addBox(wardrobeGroup, 0.11, 0.12, 0.11, woodDarkMat, fx, 0.06, fz);
    }
  }
  // Main warm wood cabinet body
  addBox(wardrobeGroup, 1.24, 1.84, 0.68, woodLightMat, 0, 1.04, 0);
  // Top crown cornice & mint accent strip
  addBox(wardrobeGroup, 1.32, 0.1, 0.74, woodMidMat, 0, 2.0, 0);
  addBox(wardrobeGroup, 1.26, 0.06, 0.7, mintMat, 0, 1.91, 0.01);
  // Two cream panelled doors with subtle center gap
  const wardrobeDoorMat = makeMat(0xf4eadb, 0.76);
  addBox(wardrobeGroup, 0.54, 1.26, 0.045, wardrobeDoorMat, -0.29, 1.24, 0.34);
  addBox(wardrobeGroup, 0.54, 1.26, 0.045, wardrobeDoorMat, 0.29, 1.24, 0.34);
  // Inset mint panels inside each door
  addBox(wardrobeGroup, 0.38, 1.04, 0.02, wallMintMat, -0.29, 1.24, 0.365, false);
  addBox(wardrobeGroup, 0.38, 1.04, 0.02, wallMintMat, 0.29, 1.24, 0.365, false);
  // Center vertical trim line & cute round door knobs
  addBox(wardrobeGroup, 0.03, 1.28, 0.04, woodDarkMat, 0, 1.24, 0.345, false);
  addCyl(wardrobeGroup, 0.04, 0.04, 0.06, terracottaMat, -0.09, 1.18, 0.38);
  addCyl(wardrobeGroup, 0.04, 0.04, 0.06, terracottaMat, 0.09, 1.18, 0.38);
  // Wide bottom storage drawer with two wooden handles
  addBox(wardrobeGroup, 1.12, 0.34, 0.05, wallMintMat, 0, 0.36, 0.345);
  addBox(wardrobeGroup, 0.16, 0.045, 0.045, woodDarkMat, -0.28, 0.38, 0.38);
  addBox(wardrobeGroup, 0.16, 0.045, 0.045, woodDarkMat, 0.28, 0.38, 0.38);

  tagInteractive(wardrobeGroup, 'wardrobe');
  bedroomGroup.add(wardrobeGroup);
  interactables.push(wardrobeGroup);

  // =========================================================================
  // ROOM 2: LIVING ROOM (Unlock at 1 invite or 3 stars — visible = true/false)
  // Coordinates: x in [3.0, 8.2], z in [-3.0, 3.0]
  // =========================================================================
  const livingGroup = new THREE.Group();
  houseRoot.add(livingGroup);

  addBox(livingGroup, 5.4, 0.36, 6.4, plinthMat, 5.7, -0.22, 0);
  const livingFloor = addBox(livingGroup, 5.2, 0.12, 6.0, woodFloorMat, 5.6, -0.06, 0, false);
  tagInteractive(livingFloor, 'floor', { floor: 1 });
  interactables.push(livingFloor);

  // Living room back wall connecting seamlessly to bedroom back wall
  addBox(livingGroup, 5.32, 2.75, 0.22, wallMat, 5.66, 1.375, -3.05);
  addBox(livingGroup, 5.2, 0.92, 0.05, wallMintMat, 5.6, 0.46, -2.93, false);
  addBox(livingGroup, 5.38, 0.14, 0.3, mintMat, 5.68, 2.78, -3.05);
  addBox(livingGroup, 5.2, 0.14, 0.07, wallTrimMat, 5.6, 0.07, -2.91);
  addBox(livingGroup, 5.2, 0.07, 0.08, wallTrimMat, 5.6, 0.94, -2.91);
  // Subtle wood archway pillar dividing bedroom & living room
  addBox(livingGroup, 0.18, 2.75, 0.24, woodDarkMat, 3.0, 1.375, -2.92);

  buildWindow(livingGroup, 5.55, 1.54, -2.92, 0);
  livingGroup.add(buildPottedPlant(7.65, 0, -2.4, true));

  // =========================================================================
  // ROOM 3: BATHROOM (Unlock at 2 invites or 5 stars — visible = true/false)
  // Coordinates: x in [-3.0, 3.0], z in [3.0, 7.2]
  // =========================================================================
  const bathroomGroup = new THREE.Group();
  houseRoot.add(bathroomGroup);

  addBox(bathroomGroup, 6.4, 0.36, 4.4, plinthMat, 0, -0.22, 5.2);
  const bathFloor = addBox(bathroomGroup, 6.0, 0.12, 4.2, bathFloorMat, 0, -0.06, 5.1, false);
  tagInteractive(bathFloor, 'floor', { floor: 1 });
  interactables.push(bathFloor);

  // Bathroom left wall extending seamlessly along X=-3
  addBox(bathroomGroup, 0.22, 2.75, 4.32, wallMat, -3.05, 1.375, 5.16);
  addBox(bathroomGroup, 0.05, 1.25, 4.2, makeMat(COL.mintSoft, 0.72), -2.93, 0.625, 5.1, false);
  addBox(bathroomGroup, 0.3, 0.14, 4.38, mintMat, -3.05, 2.78, 5.18);
  addBox(bathroomGroup, 0.08, 0.08, 4.2, wallTrimMat, -2.91, 1.27, 5.1);
  // Half divider partition between bedroom & bathroom leaving wide walking doorway
  addBox(bathroomGroup, 2.6, 1.32, 0.16, wallMat, -1.7, 0.66, 3.04);
  addBox(bathroomGroup, 2.65, 0.09, 0.22, woodMidMat, -1.7, 1.34, 3.04);
  addBox(bathroomGroup, 0.18, 2.75, 0.22, woodDarkMat, -2.94, 1.375, 3.04);

  // =========================================================================
  // ROOM 4: FLOOR 2 + WALKABLE STAIRS (Unlock at 3 invites or 8 stars — visible = true/false)
  // Coordinates: y = FLOOR2_Y above Bedroom (x in [-3, 3], z in [-3, 3])
  // =========================================================================
  const floor2Group = new THREE.Group();
  houseRoot.add(floor2Group);

  // Upper walls extending bedroom back & left walls for Floor 2
  addBox(floor2Group, 6.24, FLOOR2_Y + 0.15, 0.22, wallMat, 0, 2.75 + (FLOOR2_Y + 0.15) / 2, -3.05);
  addBox(floor2Group, 0.22, FLOOR2_Y + 0.15, 6.24, wallMat, -3.05, 2.75 + (FLOOR2_Y + 0.15) / 2, 0);
  addBox(floor2Group, 6.02, 0.85, 0.05, wallMintMat, 0, FLOOR2_Y + 0.425, -2.93, false);
  addBox(floor2Group, 0.05, 0.85, 6.02, wallMintMat, -2.93, FLOOR2_Y + 0.425, 0, false);
  const f2TopY = 2.75 + FLOOR2_Y + 0.15;
  addBox(floor2Group, 6.32, 0.16, 0.3, mintMat, 0, f2TopY + 0.04, -3.05);
  addBox(floor2Group, 0.3, 0.16, 6.32, mintMat, -3.05, f2TopY + 0.04, 0);
  addBox(floor2Group, 6.18, 0.12, 0.26, woodDarkMat, 0, FLOOR2_Y - 0.05, -3.05);
  addBox(floor2Group, 0.26, 0.12, 6.18, woodDarkMat, -3.05, FLOOR2_Y - 0.05, 0);

  // Floor 2 wooden deck with stairwell cutout on right edge x in [1.45, 3.0], z in [-0.7, 2.55]
  const f2Left = addBox(floor2Group, 4.45, 0.14, 6.0, woodFloorMat, -0.775, FLOOR2_Y - 0.07, 0);
  const f2BackRight = addBox(
    floor2Group,
    1.55,
    0.14,
    2.35,
    woodFloorMat,
    2.225,
    FLOOR2_Y - 0.07,
    -1.825
  );
  tagInteractive(f2Left, 'floor', { floor: 2 });
  tagInteractive(f2BackRight, 'floor', { floor: 2 });
  interactables.push(f2Left, f2BackRight);

  // Support column & stairwell safety balustrade
  addBox(floor2Group, 0.18, FLOOR2_Y, 0.18, woodDarkMat, 2.86, FLOOR2_Y / 2, 2.86);
  addBox(floor2Group, 0.08, 0.62, 3.4, woodDarkMat, 1.48, FLOOR2_Y + 0.31, 1.15);
  addBox(floor2Group, 0.1, 0.08, 3.45, mintMat, 1.48, FLOOR2_Y + 0.64, 1.15);

  buildWindow(floor2Group, -2.92, FLOOR2_Y + 1.42, 0.15, Math.PI / 2);
  buildWindow(floor2Group, 0.0, FLOOR2_Y + 1.42, -2.92, 0);

  // Cozy Floor 2 reading chair & plant
  const f2Chair = buildBasicChair(-1.65, FLOOR2_Y, -1.35, Math.PI / 4);
  tagInteractive(f2Chair, 'chair', { seatId: 'floor2-chair' });
  floor2Group.add(f2Chair);
  interactables.push(f2Chair);
  floor2Group.add(buildPottedPlant(-2.35, FLOOR2_Y, 2.15, true));

  // Walkable 8-step Voxel Staircase (x = 2.18, zBottom = 2.15 -> zTop = -0.65)
  const stairsGroup = new THREE.Group();
  const stairX = 2.18;
  const stairZBottom = 2.15;
  const stairZTop = -0.65;
  const stepCount = 8;
  const stairRun = stairZBottom - stairZTop;
  const stepDepth = stairRun / stepCount;
  const stepRise = FLOOR2_Y / stepCount;
  const stairW = 1.04;
  for (let i = 0; i < stepCount; i++) {
    const h = (i + 1) * stepRise;
    const cz = stairZBottom - (i + 0.5) * stepDepth;
    addBox(stairsGroup, stairW, stepRise * 0.92, stepDepth + 0.04, woodLightMat, stairX, h - stepRise * 0.46, cz);
    if (i > 0) {
      addBox(
        stairsGroup,
        stairW - 0.14,
        h - stepRise,
        stepDepth * 0.72,
        woodDarkMat,
        stairX,
        (h - stepRise) / 2,
        cz
      );
    }
  }
  for (const frac of [0.1, 0.5, 0.92]) {
    const pz = THREE.MathUtils.lerp(stairZBottom, stairZTop, frac);
    const py = THREE.MathUtils.lerp(0, FLOOR2_Y, frac);
    addBox(stairsGroup, 0.07, 0.68, 0.07, woodDarkMat, stairX - stairW / 2 - 0.04, py + 0.34, pz);
  }
  const railLen = Math.hypot(stairRun, FLOOR2_Y);
  const rail = addBox(
    stairsGroup,
    0.08,
    0.07,
    railLen,
    mintMat,
    stairX - stairW / 2 - 0.04,
    FLOOR2_Y / 2 + 0.68,
    (stairZBottom + stairZTop) / 2
  );
  rail.rotation.x = Math.atan2(FLOOR2_Y, stairRun);
  const stairHit = new THREE.Mesh(
    new THREE.BoxGeometry(stairW + 0.25, FLOOR2_Y + 0.4, stairRun + 0.35),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  stairHit.position.set(stairX, FLOOR2_Y / 2 + 0.15, (stairZBottom + stairZTop) / 2);
  stairsGroup.add(stairHit);
  tagInteractive(stairsGroup, 'stairs');
  floor2Group.add(stairsGroup);
  interactables.push(stairsGroup);

  const stairsSpec = {
    bottomApproach: new THREE.Vector3(stairX, 0, stairZBottom + 0.52),
    bottomFoot: new THREE.Vector3(stairX, 0, stairZBottom + 0.05),
    topFoot: new THREE.Vector3(stairX, FLOOR2_Y, stairZTop - 0.08),
    topLanding: new THREE.Vector3(stairX, FLOOR2_Y, stairZTop - 0.55),
  };

  // =========================================================================
  // SEPARATE GACHAPON FURNITURE SLOTS (visible only when owned & not hidden!)
  // =========================================================================
  const furnitureGroups: Record<HouseFurnitureId, THREE.Group> = {
    lamp: new THREE.Group(),
    rug: new THREE.Group(),
    sofa: new THREE.Group(),
    tv: new THREE.Group(),
    fridge: new THREE.Group(),
    bathtub: new THREE.Group(),
    sink: new THREE.Group(),
  };

  // 1. Floor Lamp (Bedroom)
  {
    const g = furnitureGroups.lamp;
    g.position.set(-2.35, 0, -2.35);
    const shadeMat = makeMat(COL.lampGlow, 0.42, {
      emissive: 0xffc864,
      emissiveIntensity: 0.35,
    });
    lampShadeMats.push(shadeMat);
    addCyl(g, 0.22, 0.25, 0.07, woodDarkMat, 0, 0.035, 0, 10);
    addCyl(g, 0.04, 0.045, 1.38, woodMidMat, 0, 0.74, 0, 8);
    addCyl(g, 0.18, 0.3, 0.36, shadeMat, 0, 1.54, 0, 10);
    tagInteractive(g, 'lamp');
    bedroomGroup.add(g);
    interactables.push(g);
  }

  // 2. Pastel Rug (Living Room)
  {
    const g = furnitureGroups.rug;
    g.position.set(5.45, 0, 0.55);
    addBox(g, 3.2, 0.03, 2.5, makeMat(COL.coralSoft, 0.92), 0, 0.02, 0, false);
    addBox(g, 2.7, 0.035, 2.0, makeMat(COL.pillow, 0.94), 0, 0.024, 0, false);
    addBox(g, 1.7, 0.04, 1.2, mintSoftMat, 0, 0.028, 0, false);
    livingGroup.add(g);
  }

  // 3. Pastel Sofa (Living Room — clickable to sit / watch TV)
  {
    const g = furnitureGroups.sofa;
    g.position.set(5.45, 0, 1.75);
    g.rotation.y = Math.PI; // facing TV on back wall (-Z)
    for (const lx of [-0.92, 0.92]) {
      for (const lz of [-0.36, 0.36]) {
        addBox(g, 0.1, 0.18, 0.1, woodDarkMat, lx, 0.09, lz);
      }
    }
    addBox(g, 2.15, 0.28, 0.92, mintMat, 0, 0.3, 0);
    addBox(g, 2.15, 0.62, 0.22, mintMat, 0, 0.68, -0.35);
    addBox(g, 0.22, 0.44, 0.9, mintSoftMat, -0.98, 0.56, 0);
    addBox(g, 0.22, 0.44, 0.9, mintSoftMat, 0.98, 0.56, 0);
    addBox(g, 0.42, 0.3, 0.18, makeMat(COL.coral, 0.85), -0.58, 0.6, -0.15);
    addBox(g, 0.42, 0.3, 0.18, makeMat(COL.lampGlow, 0.85), 0.58, 0.6, -0.15);
    tagInteractive(g, 'sofa');
    livingGroup.add(g);
    interactables.push(g);
  }

  // 4. Minimalist TV + Console (Living Room — clickable to watch TV)
  {
    const g = furnitureGroups.tv;
    g.position.set(5.45, 0, -2.35);
    // Low wood media console
    addBox(g, 1.9, 0.48, 0.58, woodLightMat, 0, 0.24, 0);
    addBox(g, 0.78, 0.32, 0.04, woodMidMat, -0.46, 0.24, 0.29);
    addBox(g, 0.78, 0.32, 0.04, woodMidMat, 0.46, 0.24, 0.29);
    // TV stand + screen
    addBox(g, 0.48, 0.06, 0.26, makeMat(COL.tvBody, 0.5), 0, 0.51, 0);
    addBox(g, 0.1, 0.16, 0.08, makeMat(COL.tvBody, 0.5), 0, 0.6, 0);
    addBox(g, 1.54, 0.92, 0.1, makeMat(COL.tvBody, 0.45), 0, 1.08, 0);
    const screen = addBox(g, 1.4, 0.78, 0.04, tvScreenMat, 0, 1.08, 0.05, false);
    screen.castShadow = false;
    tagInteractive(g, 'tv');
    livingGroup.add(g);
    interactables.push(g);
  }

  // 5. Mini Fridge (Living Room)
  {
    const g = furnitureGroups.fridge;
    g.position.set(7.48, 0, -0.95);
    g.rotation.y = -Math.PI / 2;
    const fBody = makeMat(COL.fridgeBody, 0.42);
    const chrome = makeMat(COL.chrome, 0.3, { metalness: 0.45 });
    addBox(g, 0.86, 1.46, 0.78, fBody, 0, 0.73, 0);
    addBox(g, 0.82, 0.44, 0.06, mintSoftMat, 0, 1.18, 0.39);
    addBox(g, 0.82, 0.86, 0.06, mintSoftMat, 0, 0.48, 0.39);
    addBox(g, 0.05, 0.22, 0.06, chrome, -0.3, 1.16, 0.44);
    addBox(g, 0.05, 0.34, 0.06, chrome, -0.3, 0.64, 0.44);
    // Cute jar topper
    addCyl(g, 0.11, 0.11, 0.18, terracottaMat, 0.18, 1.55, 0, 8);
    livingGroup.add(g);
  }

  // 6. Spa Bathtub (Bathroom — clickable to soak with floating soap bubbles!)
  {
    const g = furnitureGroups.bathtub;
    g.position.set(-1.55, 0, 5.55);
    const ceramic = makeMat(COL.ceramic, 0.35);
    const chrome = makeMat(COL.chrome, 0.28, { metalness: 0.5 });
    const waterMat = makeMat(COL.water, 0.2, { transparent: true, opacity: 0.84 });
    // Tub outer walls (hollow basin look)
    addBox(g, 2.05, 0.14, 1.18, ceramic, 0, 0.07, 0);
    addBox(g, 2.05, 0.56, 0.14, ceramic, 0, 0.36, -0.52);
    addBox(g, 2.05, 0.56, 0.14, ceramic, 0, 0.36, 0.52);
    addBox(g, 0.14, 0.56, 0.9, ceramic, -0.955, 0.36, 0);
    addBox(g, 0.14, 0.56, 0.9, ceramic, 0.955, 0.36, 0);
    // Shimmering bath water
    addBox(g, 1.76, 0.08, 0.9, waterMat, 0, 0.48, 0, false);
    // Cute faucet + rubber duck accent
    addCyl(g, 0.04, 0.05, 0.3, chrome, -0.84, 0.72, 0, 8);
    addBox(g, 0.2, 0.05, 0.05, chrome, -0.74, 0.84, 0);
    addBox(g, 0.16, 0.14, 0.16, makeMat(0xffd24c, 0.6), 0.52, 0.56, 0.18);
    tagInteractive(g, 'bathtub');
    bathroomGroup.add(g);
    interactables.push(g);
  }

  // 7. Sink Vanity & Mirror (Bathroom)
  {
    const g = furnitureGroups.sink;
    g.position.set(-2.45, 0, 3.85);
    g.rotation.y = Math.PI / 2;
    const ceramic = makeMat(COL.ceramic, 0.35);
    const chrome = makeMat(COL.chrome, 0.28, { metalness: 0.5 });
    const mirror = makeMat(0xcdeaf7, 0.12, { metalness: 0.35 });
    addBox(g, 0.96, 0.76, 0.56, woodLightMat, 0, 0.38, 0);
    addBox(g, 1.0, 0.12, 0.6, ceramic, 0, 0.8, 0);
    addBox(g, 0.62, 0.04, 0.36, makeMat(COL.water, 0.25), 0, 0.86, 0.02, false);
    addCyl(g, 0.03, 0.035, 0.22, chrome, 0, 0.95, -0.18, 8);
    // Wall mirror above sink
    addBox(g, 0.82, 0.78, 0.07, woodMidMat, 0, 1.62, -0.26);
    addBox(g, 0.7, 0.66, 0.08, mirror, 0, 1.62, -0.25, false);
    bathroomGroup.add(g);
  }

  // =========================================================================
  // POOLED LIGHTWEIGHT VOXEL FX (Bubbles for Bath + Sparkles for Wave/Jump)
  // Zero allocations in animation loop!
  // =========================================================================
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);

  interface PooledFx {
    mesh: THREE.Mesh;
    age: number;
    life: number;
    vx: number;
    vy: number;
    vz: number;
    active: boolean;
  }

  const bubblePool: PooledFx[] = [];
  const bubbleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(
      bubbleGeo,
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xffffff : 0xbef0ff,
        roughness: 0.2,
        transparent: true,
        opacity: 0.85,
      })
    );
    m.visible = false;
    fxGroup.add(m);
    bubblePool.push({ mesh: m, age: 0, life: 1.5, vx: 0, vy: 0.65, vz: 0, active: false });
  }

  const sparklePool: PooledFx[] = [];
  const sparkleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  const sparkleColors = [0xffd85e, 0xff8fb1, 0x62d9a8, 0x74c6ff];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(
      sparkleGeo,
      new THREE.MeshBasicMaterial({
        color: sparkleColors[i % sparkleColors.length],
        transparent: true,
        opacity: 0.95,
      })
    );
    m.visible = false;
    fxGroup.add(m);
    sparklePool.push({ mesh: m, age: 0, life: 0.9, vx: 0, vy: 1.1, vz: 0, active: false });
  }

  function emitSparkles(origin: THREE.Vector3, count = 6) {
    let spawned = 0;
    for (const p of sparklePool) {
      if (spawned >= count) break;
      p.active = true;
      p.age = 0;
      p.life = 0.75 + Math.random() * 0.45;
      const ang = (Math.PI * 2 * spawned) / count + Math.random() * 0.5;
      p.vx = Math.cos(ang) * (0.45 + Math.random() * 0.45);
      p.vz = Math.sin(ang) * (0.45 + Math.random() * 0.45);
      p.vy = 1.05 + Math.random() * 0.55;
      p.mesh.position.set(origin.x, origin.y + 1.35, origin.z);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      spawned++;
    }
  }

  // =========================================================================
  // MEMBER 3D CHIBI AVATAR + FLOATING BADGES
  // =========================================================================
  const avatarGroup = new THREE.Group();
  let chibiRig: ChibiRig = buildChibiModel(opts.appearance, { castShadow: true });
  const nameSprite = createMemberNameSprite(opts.memberName);
  const zzzSprite = createFloatingBadgeSprite('Zzz...', '#5FB894');
  const waveSprite = createFloatingBadgeSprite('สวัสดี 👋', '#F4C65D');
  avatarGroup.add(chibiRig);
  avatarGroup.add(nameSprite);
  avatarGroup.add(zzzSprite);
  avatarGroup.add(waveSprite);
  scene.add(avatarGroup);

  const clickMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.28, 20),
    new THREE.MeshBasicMaterial({
      color: COL.mint,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  clickMarker.rotation.x = -Math.PI / 2;
  scene.add(clickMarker);

  // =========================================================================
  // HOUSE STATE & VISIBILITY MANAGEMENT
  // =========================================================================
  let unlockedRooms: HouseRoomId[] = [...opts.unlockedRooms];
  let ownedFurniture: HouseFurnitureId[] = [...opts.ownedFurniture];
  let hiddenFurniture: HouseFurnitureId[] = [...opts.hiddenFurniture];

  let currentFloor: 1 | 2 = 1;
  let pose: HouseCharacterPose = 'idle';
  let lightOn = true;
  let tvOn = false;
  let actionTimer = 0;
  let bubbleSpawnAccum = 0;
  let tvColorTimer = 0;
  let tvColorIdx = 0;
  let waypoints: Waypoint[] = [];
  let onArrivalAction: (() => void) | null = null;
  let walkCycle = 0;
  let clickMarkerAlpha = 0;
  const manualMove: HouseMoveInput = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };
  let wasManualWalking = false;

  let camTargetPos: THREE.Vector3 | null = null;
  let camTargetLook: THREE.Vector3 | null = null;

  const seatsById: Record<string, SeatSpec> = {
    'bedroom-chair': {
      id: 'bedroom-chair',
      label: 'เก้าอี้ห้องนอน',
      floor: 1,
      approach: new THREE.Vector3(-0.32, 0, 1.42),
      seatPos: new THREE.Vector3(-0.98, 0.52, 1.42),
      faceYaw: -Math.PI / 2,
    },
    'floor2-chair': {
      id: 'floor2-chair',
      label: 'เก้าอี้ชั้น 2',
      floor: 2,
      approach: new THREE.Vector3(-0.95, FLOOR2_Y, -1.35),
      seatPos: new THREE.Vector3(-1.65, FLOOR2_Y + 0.52, -1.35),
      faceYaw: Math.PI / 4,
    },
    sofa: {
      id: 'sofa',
      label: 'โซฟาห้องนั่งเล่น',
      floor: 1,
      approach: new THREE.Vector3(5.45, 0, 0.85),
      seatPos: new THREE.Vector3(5.45, 0.44, 1.65),
      faceYaw: Math.PI,
    },
  };

  const bedSpec = {
    floor: 1 as const,
    approach: new THREE.Vector3(-0.82, 0, -1.55),
    // Chibi head sits at local y=1.18 -> after R_x(-PI/2), head is at z'=-1.18,
    // so sleepPos.z = -1.04 places head center at world z = -2.22 right on the pillow (-2.26)
    sleepPos: new THREE.Vector3(-1.85, 0.65, -1.04),
  };

  const bathSpec = {
    approach: new THREE.Vector3(-0.2, 0, 5.55),
    bathPos: new THREE.Vector3(-1.42, 0.24, 5.55),
  };

  const emitStatus = (hint: string) => {
    opts.onStatusChange?.({
      floor: currentFloor,
      pose,
      lightOn,
      tvOn,
      hint,
    });
  };

  const isFurnitureActive = (id: HouseFurnitureId): boolean => {
    if (!ownedFurniture.includes(id) || hiddenFurniture.includes(id)) return false;
    if (id === 'sofa' || id === 'tv' || id === 'rug' || id === 'fridge') {
      return unlockedRooms.includes('living');
    }
    if (id === 'bathtub' || id === 'sink') {
      return unlockedRooms.includes('bathroom');
    }
    return true;
  };

  const computeIdealCamera = (): { pos: THREE.Vector3; target: THREE.Vector3 } => {
    const hasLiving = unlockedRooms.includes('living');
    const hasBath = unlockedRooms.includes('bathroom');
    const hasF2 = unlockedRooms.includes('floor2');

    const cx = hasLiving ? 2.15 : -0.15;
    const cy = hasF2 ? 2.15 : 1.15;
    const cz = hasBath ? 1.55 : -0.15;
    const dist =
      hasLiving && hasBath
        ? hasF2
          ? 15.8
          : 14.6
        : hasLiving || hasBath
          ? hasF2
            ? 13.4
            : 12.2
          : hasF2
            ? 11.4
            : 9.6;

    return {
      pos: new THREE.Vector3(cx + dist * 0.88, cy + dist * 0.78, cz + dist * 0.9),
      target: new THREE.Vector3(cx, cy, cz),
    };
  };

  const applyHouseCamera = (instant = false) => {
    const { pos, target } = computeIdealCamera();
    if (instant) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      camTargetPos = null;
      camTargetLook = null;
    } else {
      camTargetPos = pos;
      camTargetLook = target;
    }
  };

  const applyRoomLighting = () => {
    if (lightOn) {
      ambient.intensity = 0.2;
      hemi.intensity = 0.42;
      sun.intensity = 0.66;
      rim.intensity = 0.16;
      cozyLampLight.intensity = isFurnitureActive('lamp') ? 0.25 : 0;
      for (const m of windowGlassMats) m.emissiveIntensity = 0.14;
      for (const m of lampShadeMats) m.emissiveIntensity = 0.35;
      switchRockerMesh.rotation.x = -0.26;
      switchIndicatorMat.color.setHex(0xffd66b);
      switchIndicatorMat.emissive.setHex(0xffc947);
      switchIndicatorMat.emissiveIntensity = 0.95;
      switchBadgeMat.map = switchBadgeOnTex;
      switchBadgeMat.needsUpdate = true;
    } else {
      // Cozy dimmed evening room mode
      ambient.intensity = 0.08;
      hemi.intensity = 0.14;
      sun.intensity = 0.14;
      rim.intensity = 0.09;
      cozyLampLight.intensity = isFurnitureActive('lamp') ? 1.15 : 0.45;
      for (const m of windowGlassMats) m.emissiveIntensity = 0.42;
      for (const m of lampShadeMats) m.emissiveIntensity = 0.92;
      switchRockerMesh.rotation.x = 0.26;
      switchIndicatorMat.color.setHex(0x88a2ff);
      switchIndicatorMat.emissive.setHex(0x6c88ff);
      switchIndicatorMat.emissiveIntensity = 0.75;
      switchBadgeMat.map = switchBadgeOffTex;
      switchBadgeMat.needsUpdate = true;
    }
  };

  const applyVisibilityState = (refitCamera = false) => {
    const hasLiving = unlockedRooms.includes('living');
    const hasBath = unlockedRooms.includes('bathroom');
    const hasF2 = unlockedRooms.includes('floor2');

    bedroomGroup.visible = true;
    livingGroup.visible = hasLiving;
    bathroomGroup.visible = hasBath;
    floor2Group.visible = hasF2;
    bedroomRoofTrim.visible = !hasF2;

    (Object.keys(furnitureGroups) as HouseFurnitureId[]).forEach((fid) => {
      furnitureGroups[fid].visible = isFurnitureActive(fid);
    });

    if (!isFurnitureActive('tv')) {
      tvOn = false;
      tvScreenMat.emissive.setHex(0x000000);
      tvScreenMat.emissiveIntensity = 0;
    }
    if (!hasF2 && currentFloor === 2) {
      applyStandingAt(new THREE.Vector3(0.45, 0, 0.45), 1);
    }
    applyRoomLighting();
    if (refitCamera) applyHouseCamera(false);
  };

  const resetAvatarPose = () => {
    chibiRig.rotation.set(0, 0, 0);
    chibiRig.position.set(0, 0, 0);
    chibiRig.scale.set(1, 1, 1);
    chibiRig.visible = true;
    for (const leg of chibiRig.legs) leg.rotation.set(0, 0, 0);
    zzzSprite.visible = false;
    waveSprite.visible = false;
    nameSprite.visible = true;
    nameSprite.position.set(0, 2.22, 0);
    for (const b of bubblePool) {
      b.active = false;
      b.mesh.visible = false;
    }
  };

  const applyStandingAt = (pos: THREE.Vector3, floor: 1 | 2) => {
    resetAvatarPose();
    avatarGroup.position.copy(pos);
    currentFloor = floor;
    pose = 'idle';
    waypoints = [];
    onArrivalAction = null;
  };

  // Smooth walk-through-doorway state for the Magic Portal Door at (0.45, 0, -2.86)
  let portalWalkThrough = {
    active: false,
    elapsed: 0,
    duration: 0.72,
    startX: 0.45,
    startZ: -2.12,
    sparkledMid: false,
    warped: false,
  };

  function enqueueRouteTo(
    dest: THREE.Vector3,
    destFloor: 1 | 2,
    arrivalHint: string,
    afterArrival?: () => void
  ) {
    if (portalWalkThrough.active) return;
    if (destFloor === 2 && !unlockedRooms.includes('floor2')) {
      emitStatus('ปลดล็อกชั้น 2 ก่อนจึงจะขึ้นบันไดได้ค่ะ');
      return;
    }
    resetAvatarPose();
    // If leaving bed / bath / chair / sofa, step cleanly onto valid floor first
    const curY = currentFloor === 2 ? FLOOR2_Y : 0;
    if (pose === 'bathing') {
      avatarGroup.position.set(bathSpec.approach.x, 0, bathSpec.approach.z);
    } else if (pose === 'sleeping') {
      avatarGroup.position.set(bedSpec.approach.x, 0, bedSpec.approach.z);
    } else {
      avatarGroup.position.y = curY;
    }

    const nextWps: Waypoint[] = [];
    if (currentFloor !== destFloor && unlockedRooms.includes('floor2')) {
      if (currentFloor === 1 && destFloor === 2) {
        nextWps.push(
          { x: stairsSpec.bottomApproach.x, y: 0, z: stairsSpec.bottomApproach.z },
          { x: stairsSpec.bottomFoot.x, y: 0, z: stairsSpec.bottomFoot.z },
          { x: stairsSpec.topFoot.x, y: FLOOR2_Y, z: stairsSpec.topFoot.z, isStair: true },
          { x: stairsSpec.topLanding.x, y: FLOOR2_Y, z: stairsSpec.topLanding.z }
        );
      } else {
        nextWps.push(
          { x: stairsSpec.topLanding.x, y: FLOOR2_Y, z: stairsSpec.topLanding.z },
          { x: stairsSpec.topFoot.x, y: FLOOR2_Y, z: stairsSpec.topFoot.z },
          { x: stairsSpec.bottomFoot.x, y: 0, z: stairsSpec.bottomFoot.z, isStair: true },
          { x: stairsSpec.bottomApproach.x, y: 0, z: stairsSpec.bottomApproach.z }
        );
      }
    }

    nextWps.push({ x: dest.x, y: destFloor === 2 ? FLOOR2_Y : 0, z: dest.z });
    waypoints = nextWps;
    pose = 'walking';
    onArrivalAction = () => {
      currentFloor = destFloor;
      if (afterArrival) {
        afterArrival();
      } else {
        pose = 'idle';
        emitStatus(arrivalHint);
      }
    };
    emitStatus('กำลังเดินไป...');
  }

  function commandSitSeat(seat: SeatSpec, watchingTv = false) {
    enqueueRouteTo(seat.approach, seat.floor, `นั่งพักที่${seat.label}`, () => {
      resetAvatarPose();
      avatarGroup.position.copy(seat.seatPos);
      avatarGroup.rotation.y = seat.faceYaw;
      chibiRig.legs[0].rotation.x = -Math.PI * 0.44;
      chibiRig.legs[1].rotation.x = -Math.PI * 0.44;
      nameSprite.position.set(0, 2.02, 0);
      if (watchingTv) {
        tvOn = true;
        pose = 'watching_tv';
        emitStatus('กำลังนั่งดูทีวีในห้องนั่งเล่น 📺');
      } else {
        pose = 'sitting';
        emitStatus(`กำลังนั่งพักที่${seat.label}ค่ะ`);
      }
    });
  }

  function commandSleepOnBed() {
    enqueueRouteTo(bedSpec.approach, 1, 'นอนหลับพักผ่อนบนเตียง', () => {
      resetAvatarPose();
      avatarGroup.position.copy(bedSpec.sleepPos);
      avatarGroup.rotation.y = 0;
      chibiRig.rotation.x = -Math.PI / 2;
      chibiRig.position.y = 0.24;
      zzzSprite.visible = true;
      zzzSprite.position.set(0.24, 0.88, -1.16);
      nameSprite.position.set(0, 1.38, -0.92);
      pose = 'sleeping';
      emitStatus('กำลังนอนหลับฝันดี Zzz...');
    });
  }

  function commandWave() {
    if (portalWalkThrough.active) return;
    if (pose === 'walking') {
      waypoints = [];
      onArrivalAction = null;
    }
    if (pose === 'sleeping' || pose === 'bathing' || pose === 'sitting' || pose === 'watching_tv') {
      const y = currentFloor === 2 ? FLOOR2_Y : 0;
      avatarGroup.position.y = y;
    }
    resetAvatarPose();
    pose = 'waving';
    actionTimer = 2.6;
    avatarGroup.rotation.y = Math.PI * 0.22;
    waveSprite.visible = true;
    waveSprite.position.set(0, 2.48, 0);
    emitSparkles(avatarGroup.position, 6);
    emitStatus('โบกมือทักทาย สวัสดีค่ะ! 👋');
  }

  function commandJump() {
    if (portalWalkThrough.active) return;
    if (pose === 'walking') {
      waypoints = [];
      onArrivalAction = null;
    }
    if (pose === 'sleeping' || pose === 'bathing' || pose === 'sitting' || pose === 'watching_tv') {
      const y = currentFloor === 2 ? FLOOR2_Y : 0;
      avatarGroup.position.y = y;
    }
    resetAvatarPose();
    pose = 'jumping';
    actionTimer = 1.45;
    emitSparkles(avatarGroup.position, 8);
    emitStatus('กระโดดดีใจ เย้! 🎉');
  }

  function commandToggleLight() {
    const switchStandPos = new THREE.Vector3(-0.68, 0, -2.28);
    enqueueRouteTo(
      switchStandPos,
      1,
      lightOn ? 'กำลังเดินไปปิดไฟ...' : 'กำลังเดินไปเปิดไฟ...',
      () => {
        resetAvatarPose();
        avatarGroup.rotation.y = Math.PI;
        lightOn = !lightOn;
        applyRoomLighting();
        emitSparkles(new THREE.Vector3(-0.68, 0.0, -2.75), 4);
        pose = 'idle';
        emitStatus(
          lightOn ? 'เปิดไฟในห้องสว่างสดใสแล้ว 💡' : 'ปิดไฟห้อง เปิดโหมดบรรยากาศอบอุ่น 🌙'
        );
      }
    );
  }

  function commandCheckWardrobe() {
    enqueueRouteTo(
      new THREE.Vector3(2.08, 0, -1.52),
      1,
      'กำลังเดินไปที่ตู้เสื้อผ้า...',
      () => {
        resetAvatarPose();
        avatarGroup.rotation.y = Math.PI;
        emitSparkles(new THREE.Vector3(2.08, 0.3, -2.0), 6);
        pose = 'idle';
        emitStatus('เปิดตู้เสื้อผ้าเปลี่ยนชุดแล้วค่ะ ✨');
        opts.onOpenWardrobe?.();
      }
    );
  }

  function commandTakeBath() {
    if (!isFurnitureActive('bathtub')) {
      emitStatus('ต้องปลดล็อกห้องน้ำและสุ่มได้อ่างอาบน้ำจากกาชาปองก่อนค่ะ 🛁');
      return;
    }
    enqueueRouteTo(bathSpec.approach, 1, 'แช่น้ำอุ่นในอ่างอาบน้ำ', () => {
      resetAvatarPose();
      avatarGroup.position.copy(bathSpec.bathPos);
      avatarGroup.rotation.y = Math.PI * 0.5;
      chibiRig.legs[0].rotation.x = -Math.PI * 0.42;
      chibiRig.legs[1].rotation.x = -Math.PI * 0.42;
      nameSprite.position.set(0, 2.02, 0);
      pose = 'bathing';
      bubbleSpawnAccum = 0.25;
      emitStatus('กำลังแช่น้ำฟองสบู่ผ่อนคลาย 🛁🫧');
    });
  }

  function commandWatchTv() {
    const hasSofa = isFurnitureActive('sofa');
    const hasTv = isFurnitureActive('tv');
    if (!unlockedRooms.includes('living') || (!hasSofa && !hasTv)) {
      emitStatus('ต้องปลดล็อกห้องนั่งเล่นและมีโซฟาหรือทีวีจากกาชาปองก่อนค่ะ 📺');
      return;
    }
    if (hasSofa) {
      commandSitSeat(seatsById.sofa, hasTv);
    } else {
      // Stand facing TV and switch it on
      enqueueRouteTo(new THREE.Vector3(5.45, 0, -0.8), 1, 'เปิดทีวีดู', () => {
        resetAvatarPose();
        avatarGroup.rotation.y = Math.PI;
        tvOn = true;
        pose = 'watching_tv';
        emitStatus('เปิดทีวีดูรายการโปรดแล้ว 📺');
      });
    }
  }

  function commandToggleStairs() {
    if (!unlockedRooms.includes('floor2')) {
      emitStatus('ชวนเพื่อนครบ 3 คน หรือใช้ดาวเพื่อปลดล็อกชั้น 2 ก่อนค่ะ 🪜');
      return;
    }
    if (currentFloor === 1) {
      enqueueRouteTo(new THREE.Vector3(0.1, FLOOR2_Y, -0.45), 2, 'เดินขึ้นมาบนชั้น 2 แล้วค่ะ 🪜');
    } else {
      enqueueRouteTo(new THREE.Vector3(0.35, 0, 0.55), 1, 'เดินลงมาที่ชั้น 1 แล้วค่ะ 🪜');
    }
  }

  function commandEnterPortal() {
    if (portalWalkThrough.active) return;

    const portalEntryPos = new THREE.Vector3(0.45, 0, -2.12);
    const beginWalkThrough = () => {
      resetAvatarPose();
      wasManualWalking = false;
      pose = 'walking';
      portalWalkThrough = {
        active: true,
        elapsed: 0,
        duration: 0.72,
        startX: avatarGroup.position.x,
        startZ: avatarGroup.position.z,
        sparkledMid: false,
        warped: false,
      };
      emitSparkles(new THREE.Vector3(0.45, 0.55, -2.72), 8);
      emitStatus('กำลังเดินทะลุประตูวาร์ปไปร้านมินิมาร์ท... ✨');
    };

    const canStepStraightIn =
      currentFloor === 1 &&
      pose !== 'sleeping' &&
      pose !== 'bathing' &&
      pose !== 'sitting' &&
      pose !== 'watching_tv' &&
      Math.hypot(
        avatarGroup.position.x - portalEntryPos.x,
        avatarGroup.position.z - portalEntryPos.z
      ) < 0.28;

    if (canStepStraightIn) {
      waypoints = [];
      onArrivalAction = null;
      beginWalkThrough();
      return;
    }

    const startX = avatarGroup.position.x;
    const startZ = avatarGroup.position.z;
    const startFloor = currentFloor;

    enqueueRouteTo(
      portalEntryPos,
      1,
      'กำลังเดินไปที่ประตูวาร์ปไปร้านค้า...',
      beginWalkThrough
    );

    // Step around wardrobe or bed cleanly when approaching from the sides near the back wall
    if (
      startFloor === 1 &&
      waypoints.length > 0 &&
      (startX > 1.35 || startX < -1.05) &&
      startZ < -1.25
    ) {
      waypoints.unshift({ x: 0.45, y: 0, z: -1.15 });
    }

    emitStatus('กำลังเดินไปที่ประตูวาร์ปไปร้านค้า...');
  }

  // Clamp floor walk clicks within unlocked room footprint
  function clampFloorPoint(pt: THREE.Vector3, targetFloor: 1 | 2): THREE.Vector3 {
    if (targetFloor === 2) {
      return new THREE.Vector3(
        THREE.MathUtils.clamp(pt.x, -2.55, 2.55),
        FLOOR2_Y,
        THREE.MathUtils.clamp(pt.z, -2.45, 2.55)
      );
    }
    const maxX = unlockedRooms.includes('living') ? 7.65 : 2.55;
    const maxZ = unlockedRooms.includes('bathroom') ? 6.7 : 2.55;
    let cx = THREE.MathUtils.clamp(pt.x, -2.55, maxX);
    let cz = THREE.MathUtils.clamp(pt.z, -2.45, maxZ);
    // Avoid empty corner outside living+bathroom L-shape (x > 2.6 && z > 2.6)
    if (cx > 2.6 && cz > 2.6) {
      if (cx - 2.6 < cz - 2.6) cx = 2.55;
      else cz = 2.55;
    }
    return new THREE.Vector3(cx, 0, cz);
  }

  // Push character cleanly out of an axis-aligned box collider (circle vs AABB)
  function pushOutAABB(
    pos: THREE.Vector3,
    cx: number,
    cz: number,
    hx: number,
    hz: number,
    radius: number
  ) {
    const clx = Math.max(cx - hx, Math.min(cx + hx, pos.x));
    const clz = Math.max(cz - hz, Math.min(cz + hz, pos.z));
    const dx = pos.x - clx;
    const dz = pos.z - clz;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) return;
    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    } else {
      const penX = hx - Math.abs(pos.x - cx);
      const penZ = hz - Math.abs(pos.z - cz);
      if (penX < penZ) {
        pos.x += (pos.x >= cx ? 1 : -1) * (penX + radius);
      } else {
        pos.z += (pos.z >= cz ? 1 : -1) * (penZ + radius);
      }
    }
  }

  // Strict room wall & furniture collision boundary so the character never walks through walls or outside the house
  function resolveHouseCollision(pos: THREE.Vector3, floor: 1 | 2) {
    const charR = 0.34;
    if (floor === 2) {
      pos.x = THREE.MathUtils.clamp(pos.x, -2.56, 2.56);
      pos.z = THREE.MathUtils.clamp(pos.z, -2.56, 2.56);
      pos.y = FLOOR2_Y;
      return;
    }

    const hasLiving = unlockedRooms.includes('living');
    const hasBath = unlockedRooms.includes('bathroom');
    const minX = -2.56;
    const minZ = -2.56;
    const maxX = hasLiving ? 7.7 : 2.56;
    const maxZ = hasBath ? 6.72 : 2.56;

    for (let pass = 0; pass < 2; pass++) {
      // Bedroom fixed furniture colliders
      pushOutAABB(pos, -1.85, -1.72, 0.72, 0.94, charR); // Bed
      pushOutAABB(pos, -1.92, 1.42, 0.46, 0.58, charR); // Desk
      pushOutAABB(pos, 2.08, -2.42, 0.65, 0.36, charR); // Wardrobe
      pushOutAABB(pos, -2.45, 2.42, 0.28, 0.28, charR); // Corner plant

      // Bathroom half-divider wall (leaves wide doorway at x > -0.15)
      if (hasBath) {
        pushOutAABB(pos, -1.7, 3.04, 1.32, 0.12, charR);
      }

      // Active gachapon furniture colliders
      if (isFurnitureActive('sofa')) pushOutAABB(pos, 5.45, 1.75, 1.08, 0.48, charR);
      if (isFurnitureActive('tv')) pushOutAABB(pos, 5.45, -2.35, 0.96, 0.32, charR);
      if (isFurnitureActive('fridge')) pushOutAABB(pos, 7.48, -0.95, 0.42, 0.44, charR);
      if (isFurnitureActive('bathtub')) pushOutAABB(pos, -1.55, 5.55, 1.04, 0.6, charR);
      if (isFurnitureActive('sink')) pushOutAABB(pos, -2.45, 3.85, 0.32, 0.5, charR);

      // Outer room boundary walls
      pos.x = THREE.MathUtils.clamp(pos.x, minX, maxX);
      pos.z = THREE.MathUtils.clamp(pos.z, minZ, maxZ);

      // L-shape exterior void outside living + bathroom (x > 2.56 && z > 2.56)
      if (pos.x > 2.56 && pos.z > 2.56) {
        if (pos.x - 2.56 < pos.z - 2.56) {
          pos.x = 2.56;
        } else {
          pos.z = 2.56;
        }
      }
    }
    pos.y = 0;
  }

  // Initial setup
  applyVisibilityState(false);
  applyStandingAt(new THREE.Vector3(0.45, 0, 0.45), 1);
  applyHouseCamera(true);
  emitStatus('แตะพื้น เฟอร์นิเจอร์ หรือประตูไปร้านค้าเพื่อโต้ตอบได้เลยค่ะ');

  const onOrbitStart = () => {
    camTargetPos = null;
    camTargetLook = null;
  };
  controls.addEventListener('start', onOrbitStart);

  // =========================================================================
  // POINTER RAYCAST INTERACTION (strictly ignores hidden rooms/furniture)
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const downPos = { x: 0, y: 0 };

  function updatePointerNdc(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function findHouseHit(e: PointerEvent): THREE.Intersection | null {
    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(interactables, true);
    for (const h of hits) {
      if (isObjectVisibleInTree(h.object)) {
        return h;
      }
    }
    return null;
  }

  const onPointerMove = (e: PointerEvent) => {
    const hit = findHouseHit(e);
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  };

  const onPointerDown = (e: PointerEvent) => {
    downPos.x = e.clientX;
    downPos.y = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    if (portalWalkThrough.active) return;
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 9) return;
    const hit = findHouseHit(e);
    if (!hit) return;

    const action = hit.object.userData.houseAction as string | undefined;
    const meta = (hit.object.userData.houseMeta || {}) as Record<string, unknown>;

    if (action === 'portal') {
      commandEnterPortal();
      return;
    }
    if (action === 'bed') {
      commandSleepOnBed();
      return;
    }
    if (action === 'chair') {
      const seat = seatsById[String(meta.seatId || 'bedroom-chair')] || seatsById['bedroom-chair'];
      commandSitSeat(seat, false);
      return;
    }
    if (action === 'sofa') {
      commandSitSeat(seatsById.sofa, isFurnitureActive('tv'));
      return;
    }
    if (action === 'tv') {
      commandWatchTv();
      return;
    }
    if (action === 'bathtub') {
      commandTakeBath();
      return;
    }
    if (action === 'lamp') {
      commandToggleLight();
      return;
    }
    if (action === 'wardrobe') {
      commandCheckWardrobe();
      return;
    }
    if (action === 'stairs') {
      commandToggleStairs();
      return;
    }
    if (action === 'floor') {
      const targetFloor = (meta.floor === 2 ? 2 : 1) as 1 | 2;
      const dest = clampFloorPoint(hit.point, targetFloor);
      clickMarker.position.set(dest.x, dest.y + 0.03, dest.z);
      clickMarkerAlpha = 0.9;
      enqueueRouteTo(
        dest,
        targetFloor,
        targetFloor === 2 ? 'ยืนอยู่บนชั้น 2 ค่ะ' : 'เดินมาถึงจุดที่เลือกแล้วค่ะ'
      );
    }
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  const onResize = () => {
    const w = opts.container.clientWidth || window.innerWidth;
    const h = Math.max(1, opts.container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  const onContextLost = (e: Event) => e.preventDefault();
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  // =========================================================================
  // LIGHTWEIGHT ANIMATION LOOP (mobile-friendly, zero GC allocations)
  // =========================================================================
  let destroyed = false;
  let frameId = 0;
  const clock = new THREE.Clock();
  const _stepVec = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _moveDir = new THREE.Vector3();
  const tvPalette = [0x68d4ff, 0xff9ec4, 0x8ef0b8, 0xffdc7d, 0xb8a3ff];

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 40);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 40);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (destroyed) return;
    const dt = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.elapsedTime;

    // 0. Animate dimensional rainbow vortex inside the stationary door frame
    portalVortexMat.uniforms.uTime.value = elapsed;

    // 1. Camera interpolation
    if (camTargetPos && camTargetLook) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 5.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 5.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 5.5, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, 5.5, dt);
      if (
        camera.position.distanceToSquared(camTargetPos) < 0.004 &&
        controls.target.distanceToSquared(camTargetLook) < 0.004
      ) {
        camTargetPos = null;
        camTargetLook = null;
      }
    }
    controls.update();

    // 2. TV soft colorful flicker when ON
    if (tvOn && isFurnitureActive('tv')) {
      tvColorTimer += dt;
      if (tvColorTimer >= 0.45) {
        tvColorTimer = 0;
        tvColorIdx = (tvColorIdx + 1) % tvPalette.length;
        tvScreenMat.emissive.setHex(tvPalette[tvColorIdx]);
      }
      tvScreenMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 5.0) * 0.14;
    } else if (tvScreenMat.emissiveIntensity !== 0) {
      tvScreenMat.emissive.setHex(0x000000);
      tvScreenMat.emissiveIntensity = 0;
    }

    // 3. Character movement & lightweight pose animations
    if (portalWalkThrough.active) {
      portalWalkThrough.elapsed += dt;
      const t = Math.min(1, portalWalkThrough.elapsed / portalWalkThrough.duration);
      const targetZ = -3.04;
      avatarGroup.position.x = THREE.MathUtils.lerp(
        portalWalkThrough.startX,
        0.45,
        Math.min(1, t * 2.2)
      );
      avatarGroup.position.z = THREE.MathUtils.lerp(portalWalkThrough.startZ, targetZ, t);
      avatarGroup.position.y = avatarGroup.position.z < -2.42 ? 0.06 : 0;

      // Face straight into the portal doorway (-Z)
      let diff = Math.PI - avatarGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      avatarGroup.rotation.y += diff * Math.min(1, dt * 16);

      // Keep smooth walking stride while stepping across the threshold and through the rainbow vortex
      walkCycle += dt * 11.5;
      const swing = Math.sin(walkCycle) * 0.56;
      chibiRig.legs[0].rotation.x = swing;
      chibiRig.legs[1].rotation.x = -swing;
      chibiRig.position.y = Math.abs(Math.sin(walkCycle)) * 0.05;

      // As character crosses the glowing rainbow plane (z = -2.81), burst sparkles and dissolve into the portal
      if (avatarGroup.position.z < -2.72) {
        if (!portalWalkThrough.sparkledMid) {
          portalWalkThrough.sparkledMid = true;
          emitSparkles(new THREE.Vector3(0.45, 0.85, -2.78), 10);
        }
        nameSprite.visible = false;
        const dissolveT = THREE.MathUtils.clamp((-2.72 - avatarGroup.position.z) / 0.3, 0, 1);
        const s = Math.max(0.06, 1 - dissolveT * 0.94);
        chibiRig.scale.setScalar(s);
      }

      if (t >= 1 && !portalWalkThrough.warped) {
        portalWalkThrough.warped = true;
        chibiRig.visible = false;
        opts.onWarpToShop();
      }
    }

    const manualFwd = portalWalkThrough.active
      ? 0
      : (manualMove.forward ? 1 : 0) - (manualMove.backward ? 1 : 0);
    const manualRight = portalWalkThrough.active
      ? 0
      : (manualMove.right ? 1 : 0) - (manualMove.left ? 1 : 0);
    const hasManualInput = manualFwd !== 0 || manualRight !== 0;

    if (hasManualInput) {
      // Cancel seated/sleeping/auto-walk state cleanly when player steers with joystick/keyboard
      if (pose !== 'walking' || waypoints.length > 0) {
        waypoints = [];
        onArrivalAction = null;
        if (pose === 'sleeping') {
          avatarGroup.position.copy(bedSpec.approach);
        } else if (pose === 'bathing') {
          avatarGroup.position.copy(bathSpec.approach);
        } else if (pose === 'sitting' || pose === 'watching_tv') {
          avatarGroup.position.y = currentFloor === 2 ? FLOOR2_Y : 0;
        }
        resetAvatarPose();
        pose = 'walking';
      }

      // Compute horizontal movement vector relative to the current camera view
      camera.getWorldDirection(_camFwd);
      _camFwd.y = 0;
      if (_camFwd.lengthSq() < 1e-6) {
        _camFwd.set(0, 0, -1);
      } else {
        _camFwd.normalize();
      }
      _camRight.set(-_camFwd.z, 0, _camFwd.x);

      _moveDir
        .set(0, 0, 0)
        .addScaledVector(_camFwd, manualFwd)
        .addScaledVector(_camRight, manualRight);
      const dirLen = _moveDir.length();
      if (dirLen > 1e-5) {
        _moveDir.divideScalar(dirLen);
        const speed = 3.15;
        avatarGroup.position.x += _moveDir.x * speed * dt;
        avatarGroup.position.z += _moveDir.z * speed * dt;
        resolveHouseCollision(avatarGroup.position, currentFloor);

        const desiredYaw = Math.atan2(_moveDir.x, _moveDir.z);
        let diff = desiredYaw - avatarGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        avatarGroup.rotation.y += diff * Math.min(1, dt * 14);

        walkCycle += dt * 11.2;
        const swing = Math.sin(walkCycle) * 0.56;
        chibiRig.legs[0].rotation.x = swing;
        chibiRig.legs[1].rotation.x = -swing;
        chibiRig.position.y = Math.abs(Math.sin(walkCycle)) * 0.05;
      }
      wasManualWalking = true;
    } else if (wasManualWalking) {
      wasManualWalking = false;
      if (waypoints.length === 0 && pose === 'walking') {
        pose = 'idle';
      }
    }

    if (!hasManualInput && pose === 'walking' && waypoints.length > 0) {
      const targetWp = waypoints[0];
      _stepVec.set(
        targetWp.x - avatarGroup.position.x,
        targetWp.y - avatarGroup.position.y,
        targetWp.z - avatarGroup.position.z
      );
      const dist = _stepVec.length();
      const speed = targetWp.isStair ? 2.55 : 3.25;
      const move = speed * dt;

      if (dist <= move + 0.02) {
        avatarGroup.position.set(targetWp.x, targetWp.y, targetWp.z);
        waypoints.shift();
        currentFloor = avatarGroup.position.y > FLOOR2_Y * 0.5 ? 2 : 1;
        if (waypoints.length === 0) {
          for (const leg of chibiRig.legs) leg.rotation.x = 0;
          const cb = onArrivalAction;
          onArrivalAction = null;
          cb?.();
        }
      } else {
        _stepVec.divideScalar(dist).multiplyScalar(move);
        avatarGroup.position.add(_stepVec);
        const horizLen = Math.hypot(_stepVec.x, _stepVec.z);
        if (horizLen > 0.001) {
          const desiredYaw = Math.atan2(_stepVec.x, _stepVec.z);
          let diff = desiredYaw - avatarGroup.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          avatarGroup.rotation.y += diff * Math.min(1, dt * 12);
        }
        walkCycle += dt * (targetWp.isStair ? 12.5 : 10.5);
        const swing = Math.sin(walkCycle) * 0.55;
        chibiRig.legs[0].rotation.x = swing;
        chibiRig.legs[1].rotation.x = -swing;
        chibiRig.position.y = Math.abs(Math.sin(walkCycle)) * 0.05;
      }
    } else if (!hasManualInput && pose === 'idle') {
      chibiRig.position.y = Math.sin(elapsed * 2.4) * 0.018;
      chibiRig.legs[0].rotation.x = THREE.MathUtils.damp(chibiRig.legs[0].rotation.x, 0, 10, dt);
      chibiRig.legs[1].rotation.x = THREE.MathUtils.damp(chibiRig.legs[1].rotation.x, 0, 10, dt);
    } else if (pose === 'sitting' || pose === 'watching_tv') {
      chibiRig.position.y = Math.sin(elapsed * 2.1) * 0.016;
    } else if (pose === 'sleeping') {
      zzzSprite.position.y = 0.88 + Math.sin(elapsed * 2.2) * 0.09;
      zzzSprite.material.opacity = 0.65 + Math.sin(elapsed * 2.2) * 0.3;
    } else if (pose === 'waving') {
      actionTimer -= dt;
      chibiRig.rotation.z = Math.sin(elapsed * 11.5) * 0.18;
      chibiRig.position.y = Math.abs(Math.sin(elapsed * 5.8)) * 0.05;
      waveSprite.position.y = 2.48 + Math.sin(elapsed * 4.5) * 0.08;
      if (actionTimer <= 0) {
        resetAvatarPose();
        pose = 'idle';
        emitStatus('พร้อมเดินเล่นในบ้านต่อแล้วค่ะ');
      }
    } else if (pose === 'jumping') {
      actionTimer -= dt;
      const t = 1 - Math.max(0, actionTimer) / 1.45;
      const hopPhase = t * Math.PI * 2;
      chibiRig.position.y = Math.abs(Math.sin(hopPhase)) * 0.65;
      chibiRig.rotation.y = t * Math.PI * 2;
      if (actionTimer <= 0) {
        resetAvatarPose();
        pose = 'idle';
        emitStatus('กระโดดเสร็จแล้ว พร้อมเล่นต่อค่ะ!');
      }
    } else if (pose === 'bathing') {
      chibiRig.position.y = Math.sin(elapsed * 2.6) * 0.03;
      chibiRig.rotation.z = Math.sin(elapsed * 1.8) * 0.05;
      bubbleSpawnAccum += dt;
      if (bubbleSpawnAccum >= 0.22) {
        bubbleSpawnAccum = 0;
        const slot = bubblePool.find((b) => !b.active);
        if (slot) {
          slot.active = true;
          slot.age = 0;
          slot.life = 1.2 + Math.random() * 0.6;
          slot.vx = (Math.random() - 0.5) * 0.22;
          slot.vz = (Math.random() - 0.5) * 0.22;
          slot.vy = 0.52 + Math.random() * 0.28;
          slot.mesh.position.set(
            bathSpec.bathPos.x + (Math.random() - 0.5) * 1.2,
            0.56,
            bathSpec.bathPos.z + (Math.random() - 0.5) * 0.55
          );
          slot.mesh.scale.setScalar(0.75 + Math.random() * 0.65);
          slot.mesh.visible = true;
        }
      }
    }

    // 4. Update pooled soap bubbles & cheer sparkles
    for (const b of bubblePool) {
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        b.mesh.visible = false;
      } else {
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.y += dt * 1.4;
        const frac = 1 - b.age / b.life;
        (b.mesh.material as THREE.MeshStandardMaterial).opacity = frac * 0.85;
      }
    }

    for (const s of sparklePool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 4;
        s.mesh.rotation.y += dt * 5;
        const frac = 1 - s.age / s.life;
        s.mesh.scale.setScalar(Math.max(0.05, frac));
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
      }
    }

    // 5. Fade floor click indicator ring
    if (clickMarkerAlpha > 0) {
      clickMarkerAlpha = Math.max(0, clickMarkerAlpha - dt * 1.8);
      (clickMarker.material as THREE.MeshBasicMaterial).opacity = clickMarkerAlpha;
      clickMarker.scale.setScalar(1 + (0.9 - clickMarkerAlpha) * 0.6);
    }

    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    syncHouseState: (nextRooms, nextOwned, nextHidden) => {
      const roomsChanged =
        nextRooms.length !== unlockedRooms.length ||
        nextRooms.some((r, idx) => r !== unlockedRooms[idx]);
      unlockedRooms = [...nextRooms];
      ownedFurniture = [...nextOwned];
      hiddenFurniture = [...nextHidden];
      applyVisibilityState(roomsChanged);
    },
    syncAvatar: (nextAppearance) => {
      const prevPos = chibiRig.position.clone();
      const prevRot = chibiRig.rotation.clone();
      const prevLeg0X = chibiRig.legs[0]?.rotation.x ?? 0;
      const prevLeg1X = chibiRig.legs[1]?.rotation.x ?? 0;

      avatarGroup.remove(chibiRig);
      disposeObjectTree(chibiRig, true);

      const nextRig = buildChibiModel(nextAppearance, { castShadow: true });
      nextRig.position.copy(prevPos);
      nextRig.rotation.copy(prevRot);
      if (nextRig.legs[0]) nextRig.legs[0].rotation.x = prevLeg0X;
      if (nextRig.legs[1]) nextRig.legs[1].rotation.x = prevLeg1X;

      chibiRig = nextRig;
      avatarGroup.add(chibiRig);
      emitSparkles(avatarGroup.position, 6);
    },
    setManualMoveInput: (input) => {
      manualMove.forward = input.forward;
      manualMove.backward = input.backward;
      manualMove.left = input.left;
      manualMove.right = input.right;
    },
    sitOnChair: () => {
      const seat = currentFloor === 2 && unlockedRooms.includes('floor2')
        ? seatsById['floor2-chair']
        : seatsById['bedroom-chair'];
      commandSitSeat(seat, false);
    },
    sleepOnBed: commandSleepOnBed,
    triggerWave: commandWave,
    triggerJump: commandJump,
    toggleRoomLight: commandToggleLight,
    takeBath: commandTakeBath,
    watchTv: commandWatchTv,
    toggleStairsFloor: commandToggleStairs,
    resetCamera: () => applyHouseCamera(false),
    isWebGLAvailable: () => true,
    destroy: () => {
      destroyed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onOrbitStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      disposeObjectTree(houseRoot, false);
      disposeObjectTree(avatarGroup, true);
      disposeObjectTree(fxGroup, false);
      contactPlane.geometry.dispose();
      (contactPlane.material as THREE.MeshBasicMaterial).map?.dispose();
      (contactPlane.material as THREE.Material).dispose();
      clickMarker.geometry.dispose();
      (clickMarker.material as THREE.Material).dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    },
  };
}
