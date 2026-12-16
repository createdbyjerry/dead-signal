/**
 * main.js: Dead Signal entry point. Gameplay and the Three.js scene.
 * ES module. Three.js 0.187.0 and its addons come from the importmap in index.html.
 * Every color is read from the CSS tokens (tokens/tokens.json -> assets/css/tokens.css).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addPanelCorners } from './panel-corners.js';

addPanelCorners();

// Keep the r128 colour pipeline: hex values from tokens are used as-is and the
// output is sRGB-encoded, so the scene looks the same as before the upgrade.
THREE.ColorManagement.enabled = false;

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- COLORS (all values come from the CSS :root tokens) ---
const rootStyles = getComputedStyle(document.documentElement);
const cssVar = (name) => rootStyles.getPropertyValue(name).trim();
const SCENE_COLORS = {
  signal: cssVar('--scene-signal'),
  skyZenith: cssVar('--scene-sky-zenith'),
  skyHorizon: cssVar('--scene-sky-horizon'),
  groundNear: cssVar('--scene-ground-near'),
  groundFar: cssVar('--scene-ground-far'),
  mountains: cssVar('--scene-mountains'),
  lightAmbient: cssVar('--scene-light-ambient'),
  lightHemiSky: cssVar('--scene-light-hemi-sky'),
  lightHemiGround: cssVar('--scene-light-hemi-ground'),
  lightSun: cssVar('--scene-light-sun'),
  spark: cssVar('--scene-spark'),
  boundary: cssVar('--scene-boundary'),
};
// --- CONFIG ---
const TILE_SIZE = 2;
const MAX_QUEUE_LENGTH = 10;
const DIRECTIONS = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];
const HAZARD_TYPES = { RUST: 1, SLATE: 2, CRIMSON: 3 };
const { RUST, SLATE, CRIMSON } = HAZARD_TYPES;
const H = (x, z, type) => ({ x, z, type });
// wall(z, x0, x1): a row of hazards along row z from column x0 to x1.
const wall = (z, x0, x1) =>
  Array.from({ length: x1 - x0 + 1 }, (_, i) => H(x0 + i, z, [RUST, SLATE, CRIMSON][i % 3]));
// Tower sits on `end`; the broken power source sits on the tile north of it.
const LEVELS = [
  {
    name: 'Level 1',
    size: 8,
    start: { x: 0, z: 0 },
    end: { x: 7, z: 7 },
    hazards: [
      H(4, 0, RUST), H(1, 1, SLATE), H(4, 1, RUST), H(4, 2, CRIMSON), H(6, 2, SLATE),
      H(4, 3, RUST), H(4, 4, CRIMSON), H(4, 5, RUST), H(7, 5, SLATE), H(4, 6, CRIMSON),
    ],
  },
  {
    // Zig-zag: row 2 opens at the east end, row 5 at the west end.
    name: 'Level 2',
    size: 8,
    start: { x: 0, z: 0 },
    end: { x: 7, z: 7 },
    hazards: [...wall(2, 0, 6), ...wall(5, 1, 7)],
  },
];
let levelIndex = 0;
let level = LEVELS[0];
let hazardMap = new Map();
function buildHazardMap(lvl) {
  const map = new Map();
  lvl.hazards.forEach((h) => {
    map.set(`${h.x},${h.z}`, Object.values(HAZARD_TYPES).includes(h.type) ? h.type : HAZARD_TYPES.RUST);
  });
  return map;
}
// --- 3D ASSETS ---
// Models live in this repo; path is relative to index.html, so it works locally and on GitHub Pages.
const MODEL_BASE = 'assets/models/';
const ASSET_SOURCES = {
  groundTile: { url: MODEL_BASE + 'main-cube.glb' },
  hazard1: { url: MODEL_BASE + 'block-cube-1.glb' },
  hazard2: { url: MODEL_BASE + 'block-cube-2.glb' },
  hazard3: { url: MODEL_BASE + 'block-cube-3.glb' },
  rover: { url: MODEL_BASE + 'rover.glb' },
  tower: { url: MODEL_BASE + 'tower.glb' },
  wireForward: { url: MODEL_BASE + 'wire-forward.glb' },
  wireLeftTurn: { url: MODEL_BASE + 'wire-left-turn.glb' },
  wireRightTurn: { url: MODEL_BASE + 'wire-right-turn.glb' },
  brokenPowerSource: { url: MODEL_BASE + 'broken-power-source.glb' },
  batteryContainer: { url: MODEL_BASE + 'battery-container-box.glb' },
};
const HAZARD_MODEL_KEYS = {
  [HAZARD_TYPES.RUST]: 'hazard1',
  [HAZARD_TYPES.SLATE]: 'hazard2',
  [HAZARD_TYPES.CRIMSON]: 'hazard3',
};
function hazardModelKeyForType(type) {
  return HAZARD_MODEL_KEYS[type] || 'hazard1';
}
const GROUND_Y_OFFSET = 1;
const ROVER_Y_OFFSET = 0.824;
const TILE_TOP_Y = GROUND_Y_OFFSET - 0.8;
const ROVER_MODEL_YAW_OFFSET = Math.PI / 2;
const TOWER_MODEL_YAW_OFFSET = Math.PI / 2;
const gltfLoader = new GLTFLoader();
const modelTemplates = {};
function loadAsset(key, source) {
  return new Promise((resolve) => {
    gltfLoader.load(
      source.url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        console.error(`Asset "${key}" failed:`, err);
        resolve(new THREE.Group());
      }
    );
  });
}
function applyFlatShading(root) {
  root.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((mat) => {
        mat.flatShading = true;
        mat.needsUpdate = true;
      });
    }
  });
}
async function loadAllModels() {
  const keys = Object.keys(ASSET_SOURCES);
  const results = await Promise.all(keys.map((key) => loadAsset(key, ASSET_SOURCES[key])));
  keys.forEach((key, i) => {
    modelTemplates[key] = results[i];
    applyFlatShading(modelTemplates[key]);
  });
}
function cloneModel(key) {
  const template = modelTemplates[key];
  if (!template) return new THREE.Group();
  const clone = template.clone(true);
  clone.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return clone;
}
// --- STATE ---
let gridOffset = ((level.size - 1) * TILE_SIZE) / 2;
let facingIndex = 1;
let roverGrid = { x: level.start.x, z: level.start.z };
let tileEntryFacing = facingIndex;
const commandQueue = [];
let isExecuting = false;
let movesUsed = 0;
// --- DOM REFS ---
const container = document.getElementById('canvas-container');
const queueListEl = document.getElementById('queue-list');
const queueTitleEl = document.getElementById('queue-title');
const toastEl = document.getElementById('toast');
const btnForward = document.getElementById('btn-forward');
const btnLeft = document.getElementById('btn-left');
const btnRight = document.getElementById('btn-right');
const btnExecute = document.getElementById('btn-execute');
const btnClear = document.getElementById('btn-clear');
const btnReset = document.getElementById('btn-reset');
const btnResetView = document.getElementById('btn-reset-view');
const successModal = document.getElementById('success-modal');
const modalMovesEl = document.getElementById('modal-moves');
const modalTitleEl = document.getElementById('modal-title');
const modalLevelsBtn = document.getElementById('modal-levels');
const modalNextBtn = document.getElementById('modal-next');
const btnLevels = document.getElementById('btn-levels');
const levelModal = document.getElementById('level-modal');
const levelListEl = document.getElementById('level-list');
const levelLabelEl = document.getElementById('level-label');
const titleScreen = document.getElementById('title-screen');
const btnStartGame = document.getElementById('btn-start-game');
const sidebarEl = document.getElementById('sidebar');
// While an overlay is open, the sidebar behind it can't be focused or clicked.
function setSidebarInert(inert) {
  sidebarEl.inert = inert;
}
// --- THREE SETUP ---
const scene = new THREE.Scene();
let aspect = container.clientWidth / container.clientHeight;
let FRUSTUM = gridOffset + 4;
const camera = new THREE.OrthographicCamera(
  -FRUSTUM * aspect, FRUSTUM * aspect, FRUSTUM, -FRUSTUM, 0.1, 400
);
const ISO_DIST = 20;
camera.position.set(ISO_DIST, ISO_DIST, ISO_DIST);
camera.lookAt(0, 0, 0);
function updateCameraProjection() {
  aspect = container.clientWidth / container.clientHeight;
  // Shift the view right so the board centers in the area beside the sidebar.
  const reservedPx = sidebarEl.getBoundingClientRect().right + (parseFloat(cssVar('--space-sidebar')) || 0);
  const worldPerPx = (2 * FRUSTUM) / container.clientHeight;
  const shift = (reservedPx / 2) * worldPerPx;
  camera.left = -FRUSTUM * aspect - shift;
  camera.right = FRUSTUM * aspect - shift;
  camera.top = FRUSTUM;
  camera.bottom = -FRUSTUM;
  camera.updateProjectionMatrix();
}
updateCameraProjection();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // 0.187 no longer supports PCFSoftShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.target.set(0, 0, 0);
orbitControls.enablePan = false;
orbitControls.enableZoom = false;
orbitControls.enableDamping = !REDUCED_MOTION;
orbitControls.dampingFactor = 0.1;
orbitControls.rotateSpeed = 0.6;
orbitControls.minPolarAngle = 0.15;
orbitControls.maxPolarAngle = 1.309;
orbitControls.update();
const DEFAULT_CAMERA_POSITION = new THREE.Vector3(ISO_DIST, ISO_DIST, ISO_DIST);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0, 0);
let viewResetAnimating = false;
function animateResetView(duration = REDUCED_MOTION ? 0 : 500) {
  if (viewResetAnimating) return;
  viewResetAnimating = true;
  orbitControls.enabled = false;
  const startPos = camera.position.clone();
  const startTarget = orbitControls.target.clone();
  let startTime = null;
  function step(ts) {
    if (startTime === null) startTime = ts;
    const t = duration > 0 ? Math.min((ts - startTime) / duration, 1) : 1;
    const eased = easeInOutQuad(t);
    camera.position.lerpVectors(startPos, DEFAULT_CAMERA_POSITION, eased);
    orbitControls.target.lerpVectors(startTarget, DEFAULT_CAMERA_TARGET, eased);
    orbitControls.update();
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      camera.position.copy(DEFAULT_CAMERA_POSITION);
      orbitControls.target.copy(DEFAULT_CAMERA_TARGET);
      orbitControls.update();
      orbitControls.enabled = true;
      viewResetAnimating = false;
    }
  }
  requestAnimationFrame(step);
}
btnResetView.addEventListener('click', () => {
  animateResetView();
});
// Light intensities are physically based since Three.js r155: x PI keeps the r128 brightness.
const ambientLight = new THREE.AmbientLight(SCENE_COLORS.lightAmbient, 0.75 * Math.PI);
scene.add(ambientLight);
const hemiLight = new THREE.HemisphereLight(SCENE_COLORS.lightHemiSky, SCENE_COLORS.lightHemiGround, 0.45 * Math.PI);
scene.add(hemiLight);
const dirLight = new THREE.DirectionalLight(SCENE_COLORS.lightSun, 1.0 * Math.PI);
dirLight.position.set(12, 20, 8);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.bias = -0.001;
dirLight.shadow.normalBias = 0.02;
dirLight.shadow.camera.left = -18;
dirLight.shadow.camera.right = 18;
dirLight.shadow.camera.top = 18;
dirLight.shadow.camera.bottom = -18;
scene.add(dirLight);
// --- GRID / WORLD HELPERS ---
function gridToWorld(x, z, y = 0) {
  return new THREE.Vector3(x * TILE_SIZE - gridOffset, y, z * TILE_SIZE - gridOffset);
}
function isInBounds(x, z) {
  return x >= 0 && x < level.size && z >= 0 && z < level.size;
}
let brokenPowerTileCoord = null;
function isBlocked(x, z) {
  if (brokenPowerTileCoord && x === brokenPowerTileCoord.x && z === brokenPowerTileCoord.z) return true;
  return hazardMap.has(`${x},${z}`);
}
function clearGroup(group) {
  while (group.children.length) {
    group.remove(group.children[0]);
  }
}
// --- TILES ---
const tileGroup = new THREE.Group();
scene.add(tileGroup);
function buildTiles() {
  clearGroup(tileGroup);
  for (let z = 0; z < level.size; z++) {
    for (let x = 0; x < level.size; x++) {
      if (brokenPowerTileCoord && x === brokenPowerTileCoord.x && z === brokenPowerTileCoord.z) continue;
      const hazardType = hazardMap.get(`${x},${z}`);
      const blocked = hazardType !== undefined;
      if (blocked) {
        const hazard = cloneModel(hazardModelKeyForType(hazardType));
        hazard.position.copy(gridToWorld(x, z, GROUND_Y_OFFSET));
        hazard.rotation.y = ((x * 3 + z * 7) % 4) * (Math.PI / 2);
        tileGroup.add(hazard);
      } else {
        const tile = cloneModel('groundTile');
        tile.position.copy(gridToWorld(x, z, GROUND_Y_OFFSET));
        tileGroup.add(tile);
      }
    }
  }
}
// --- TERRAIN EXTENSION ---
const EXTENSION_RING_COUNT = 6;
const EXTENSION_MAX_DROP = 1.4;
const extensionGroup = new THREE.Group();
scene.add(extensionGroup);
const ringMaterialCache = new Map();
function getFadedMaterialsForRing(ring) {
  if (ringMaterialCache.has(ring)) return ringMaterialCache.get(ring);
  const t = ring / (EXTENSION_RING_COUNT + 1);
  const opacity = Math.max(0, 1 - t * t);
  const map = new Map();
  const template = modelTemplates.groundTile;
  if (template) {
    template.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (!map.has(mat)) {
            const faded = mat.clone();
            faded.transparent = true;
            faded.opacity = opacity;
            faded.depthWrite = opacity > 0.7;
            map.set(mat, faded);
          }
        });
      }
    });
  }
  ringMaterialCache.set(ring, map);
  return map;
}
function applyMaterialMap(root, materialMap) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => materialMap.get(m) || m);
      } else if (materialMap.has(obj.material)) {
        obj.material = materialMap.get(obj.material);
      }
    }
  });
}
function buildTerrainExtension() {
  clearGroup(extensionGroup);
  const size = level.size;
  const span = EXTENSION_RING_COUNT;
  for (let z = -span; z < size + span; z++) {
    for (let x = -span; x < size + span; x++) {
      const inPlayableGrid = x >= 0 && x < size && z >= 0 && z < size;
      if (inPlayableGrid) continue;
      const dx = x < 0 ? -x : x >= size ? x - size + 1 : 0;
      const dz = z < 0 ? -z : z >= size ? z - size + 1 : 0;
      const ring = Math.max(dx, dz);
      if (ring > span) continue;
      const t = ring / span;
      const yDrop = t * t * EXTENSION_MAX_DROP;
      const tile = cloneModel('groundTile');
      applyMaterialMap(tile, getFadedMaterialsForRing(ring));
      tile.position.copy(gridToWorld(x, z, GROUND_Y_OFFSET - yDrop));
      tile.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = false;
      });
      extensionGroup.add(tile);
    }
  }
}
// --- BOUNDARY LINE (grid outline) ---
const BOUNDARY_WIDTH = 0.1;
const boundaryGroup = new THREE.Group();
scene.add(boundaryGroup);
const boundaryMat = new THREE.MeshBasicMaterial({ color: SCENE_COLORS.boundary });
function buildBoundary() {
  clearGroup(boundaryGroup);
  const h = (level.size * TILE_SIZE) / 2;
  const len = h * 2 + BOUNDARY_WIDTH;
  // Tile-top height, measured from the ground-tile model.
  const top = new THREE.Box3().setFromObject(modelTemplates.groundTile || new THREE.Group()).max.y;
  const y = GROUND_Y_OFFSET + (isFinite(top) ? top : 0) + 0.01;
  [[0, -h, len, BOUNDARY_WIDTH], [0, h, len, BOUNDARY_WIDTH], [-h, 0, BOUNDARY_WIDTH, len], [h, 0, BOUNDARY_WIDTH, len]]
    .forEach(([x, z, w, d]) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), boundaryMat);
      edge.position.set(x, y, z);
      boundaryGroup.add(edge);
    });
}
// --- SKY & HORIZON ---
const GROUND_GRADIENT_NEAR = new THREE.Color(SCENE_COLORS.groundNear);
const GROUND_GRADIENT_FAR = new THREE.Color(SCENE_COLORS.groundFar);
const SKY_HORIZON_COLOR = new THREE.Color(SCENE_COLORS.skyHorizon);
const SKY_ZENITH_COLOR = new THREE.Color(SCENE_COLORS.skyZenith);
scene.background = new THREE.Color(SKY_ZENITH_COLOR.getHex());
scene.fog = new THREE.Fog(SKY_HORIZON_COLOR.getHex(), 55, 140);
function buildSkydome() {
  const radius = 300;
  const geo = new THREE.SphereGeometry(radius, 32, 16);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y / radius + 1) / 2, 0, 1);
    const bias = Math.pow(t, 0.45);
    tmp.copy(SKY_HORIZON_COLOR).lerp(SKY_ZENITH_COLOR, bias);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  scene.add(new THREE.Mesh(geo, mat));
}
buildSkydome();
function buildGroundGradient() {
  const size = 600;
  const segments = 48;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const maxDist = size / 2;
  for (let i = 0; i < pos.count; i++) {
    const dist = Math.sqrt(pos.getX(i) ** 2 + pos.getZ(i) ** 2);
    const tLinear = THREE.MathUtils.clamp(dist / maxDist, 0, 1);
    const t = Math.pow(tLinear, 0.5);
    tmp.copy(GROUND_GRADIENT_NEAR).lerp(GROUND_GRADIENT_FAR, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = TILE_TOP_Y - EXTENSION_MAX_DROP - 0.05;
  scene.add(mesh);
}
buildGroundGradient();
function mountainNoise(seed) {
  return (
    Math.sin(seed * 1.7) * 0.5 +
    Math.sin(seed * 4.3 + 1.3) * 0.3 +
    Math.sin(seed * 9.1 + 2.7) * 0.2
  );
}
function buildMountains() {
  const segments = 64;
  const radius = 85;
  const baseY = TILE_TOP_Y - EXTENSION_MAX_DROP - 0.1;
  const minHeight = 5;
  const maxHeight = 16;
  const positions = [];
  const basePoints = [];
  const peakPoints = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const noise = (mountainNoise(i) + 1) / 2;
    const height = minHeight + noise * (maxHeight - minHeight);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    basePoints.push(new THREE.Vector3(x, baseY, z));
    peakPoints.push(new THREE.Vector3(x, baseY + height, z));
  }
  for (let i = 0; i < segments; i++) {
    const b0 = basePoints[i], b1 = basePoints[i + 1];
    const p0 = peakPoints[i], p1 = peakPoints[i + 1];
    positions.push(b0.x, b0.y, b0.z, p0.x, p0.y, p0.z, b1.x, b1.y, b1.z);
    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, b1.x, b1.y, b1.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: SCENE_COLORS.mountains, side: THREE.DoubleSide, fog: true });
  scene.add(new THREE.Mesh(geo, mat));
}
buildMountains();
const towerGroup = new THREE.Group();
scene.add(towerGroup);
// --- SPRITE FX ---
const animatedEffects = [];
function createCanvasSpriteTexture(draw, size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}
function makeSprite(draw, size, color) {
  const texture = createCanvasSpriteTexture((ctx, s) => draw(ctx, s, color));
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 999;
  return sprite;
}
function drawBolt(ctx, size, color) {
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size * 0.55, size * 0.04);
  ctx.lineTo(size * 0.28, size * 0.55);
  ctx.lineTo(size * 0.46, size * 0.55);
  ctx.lineTo(size * 0.34, size * 0.96);
  ctx.lineTo(size * 0.72, size * 0.42);
  ctx.lineTo(size * 0.52, size * 0.42);
  ctx.lineTo(size * 0.66, size * 0.04);
  ctx.closePath();
  ctx.fill();
}
function drawSpark(ctx, size, color) {
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;
  const spikes = 6, outerR = size * 0.46, innerR = size * 0.13;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / spikes) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
function hexToRgbString(hex) {
  const c = new THREE.Color(hex);
  return `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
}
function drawGlow(ctx, size, color) {
  const rgb = hexToRgbString(color);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
  gradient.addColorStop(0, `rgba(${rgb}, 1)`);
  gradient.addColorStop(0.5, `rgba(${rgb}, 0.45)`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
  ctx.fill();
}
function registerPulse(sprite, { speed = 3, minScale = 0.35, maxScale = 0.55, minOpacity = 0.5, maxOpacity = 1 } = {}) {
  if (REDUCED_MOTION) {
    sprite.scale.set(maxScale, maxScale, 1);
    sprite.material.opacity = maxOpacity;
    return;
  }
  animatedEffects.push((elapsed) => {
    const s = (Math.sin(elapsed * speed) + 1) / 2;
    const scale = minScale + s * (maxScale - minScale);
    sprite.scale.set(scale, scale, 1);
    sprite.material.opacity = minOpacity + s * (maxOpacity - minOpacity);
  });
}
function registerFlicker(sprite, { onChance = 0.15, minOn = 0.05, maxOn = 0.15 } = {}) {
  let visibleUntil = 0;
  sprite.visible = false;
  if (REDUCED_MOTION) return; // no flicker
  animatedEffects.push((elapsed) => {
    if (elapsed > visibleUntil) {
      if (Math.random() < onChance) {
        sprite.visible = true;
        sprite.material.opacity = 0.8 + Math.random() * 0.2;
        const scale = 0.22 + Math.random() * 0.15;
        sprite.scale.set(scale, scale, 1);
        visibleUntil = elapsed + minOn + Math.random() * (maxOn - minOn);
      } else {
        sprite.visible = false;
        visibleUntil = elapsed + 0.03;
      }
    }
  });
}
let towerSignalActive = false;
function registerTowerSignal(sprite) {
  sprite.visible = false;
  animatedEffects.push((elapsed) => {
    sprite.visible = towerSignalActive;
    if (!towerSignalActive) return;
    const s = REDUCED_MOTION ? 1 : (Math.sin(elapsed * 2.2) + 1) / 2;
    const scale = 1.1 + s * 0.6;
    sprite.scale.set(scale, scale, 1);
    sprite.material.opacity = 0.55 + s * 0.45;
  });
}
const towerSignalSprite = makeSprite(drawGlow, 96, SCENE_COLORS.signal);
towerSignalSprite.position.set(0, 5.1, 0);
towerGroup.add(towerSignalSprite);
registerTowerSignal(towerSignalSprite);
const BATTERY_HEIGHT = 1.0;
const batteryContainerGroup = new THREE.Group();
scene.add(batteryContainerGroup);
const batteryBoltSprite = makeSprite(drawBolt, 64, SCENE_COLORS.signal);
batteryBoltSprite.position.set(0, BATTERY_HEIGHT + 0.35, 0);
batteryContainerGroup.add(batteryBoltSprite);
registerPulse(batteryBoltSprite, { speed: 3.2, minScale: 0.3, maxScale: 0.46, minOpacity: 0.55, maxOpacity: 1 });
const BROKEN_POWER_HEIGHT = 0.8;
const brokenPowerGroup = new THREE.Group();
scene.add(brokenPowerGroup);
[
  new THREE.Vector3(0.5, BROKEN_POWER_HEIGHT * 1.1, 0.3),
  new THREE.Vector3(-0.4, BROKEN_POWER_HEIGHT * 1.0, -0.35),
].forEach((offset) => {
  const spark = makeSprite(drawSpark, 48, SCENE_COLORS.spark);
  spark.position.copy(offset);
  brokenPowerGroup.add(spark);
  registerFlicker(spark, { onChance: 0.18, minOn: 0.04, maxOn: 0.12 });
});
// --- CONNECTIVITY TRAIL (WIRE CABLE) ---
const trailGroup = new THREE.Group();
scene.add(trailGroup);
const WIRE_MODEL_KEYS = { forward: 'wireForward', right: 'wireRightTurn', left: 'wireLeftTurn' };
function placeTrailMarker(gx, gz, entryDir, exitDir) {
  const entryVec = DIRECTIONS[entryDir];
  const diff = (exitDir - entryDir + 4) % 4;
  let modelKey;
  if (diff === 0) modelKey = WIRE_MODEL_KEYS.forward;
  else if (diff === 1) modelKey = WIRE_MODEL_KEYS.right;
  else if (diff === 3) modelKey = WIRE_MODEL_KEYS.left;
  else {
    modelKey = WIRE_MODEL_KEYS.right;
  }
  const piece = cloneModel(modelKey);
  piece.position.copy(gridToWorld(gx, gz, GROUND_Y_OFFSET));
  piece.rotation.y = Math.atan2(entryVec.x, entryVec.z);
  trailGroup.add(piece);
}
// --- ROVER ---
const roverGroup = new THREE.Group();
scene.add(roverGroup);
// --- STATIC PROPS ---
function setupStaticProps() {
  const towerModel = cloneModel('tower');
  towerModel.rotation.y = TOWER_MODEL_YAW_OFFSET;
  towerGroup.add(towerModel);
  const roverModel = cloneModel('rover');
  roverModel.position.y = ROVER_Y_OFFSET;
  roverModel.rotation.y = ROVER_MODEL_YAW_OFFSET;
  roverGroup.add(roverModel);
  const batteryModel = cloneModel('batteryContainer');
  batteryModel.rotation.y = Math.PI / 2;
  batteryContainerGroup.add(batteryModel);
  brokenPowerGroup.add(cloneModel('brokenPowerSource'));
}
// --- RESIZE ---
function onResize() {
  updateCameraProjection();
  renderer.setSize(container.clientWidth, container.clientHeight);
}
window.addEventListener('resize', onResize);
// --- RENDER LOOP ---
function animate(nowMs) {
  requestAnimationFrame(animate);
  const elapsed = (nowMs || 0) / 1000;
  animatedEffects.forEach((update) => update(elapsed));
  orbitControls.update();
  renderer.render(scene, camera);
}
animate();
// --- GAMEPLAY LOGIC ---
function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
function tweenPosition(targetPos, duration = 380) {
  return new Promise((resolve) => {
    const startPos = roverGroup.position.clone();
    let startTime = null;
    function step(ts) {
      if (startTime === null) startTime = ts;
      const t = Math.min((ts - startTime) / duration, 1);
      roverGroup.position.lerpVectors(startPos, targetPos, easeInOutQuad(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    }
    requestAnimationFrame(step);
  });
}
function tweenRotationDelta(deltaAngle, duration = 300) {
  return new Promise((resolve) => {
    const startY = roverGroup.rotation.y;
    const endY = startY + deltaAngle;
    let startTime = null;
    function step(ts) {
      if (startTime === null) startTime = ts;
      const t = Math.min((ts - startTime) / duration, 1);
      roverGroup.rotation.y = startY + (endY - startY) * easeInOutQuad(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    }
    requestAnimationFrame(step);
  });
}
async function doForward() {
  const dir = DIRECTIONS[facingIndex];
  const nx = roverGrid.x + dir.x;
  const nz = roverGrid.z + dir.z;
  if (!isInBounds(nx, nz) || isBlocked(nx, nz)) {
    return { ok: false, reason: 'blocked' };
  }
  const leavingX = roverGrid.x;
  const leavingZ = roverGrid.z;
  const entryDirForTrail = tileEntryFacing;
  const exitDirForTrail = facingIndex;
  roverGrid = { x: nx, z: nz };
  await tweenPosition(gridToWorld(nx, nz, TILE_TOP_Y));
  placeTrailMarker(leavingX, leavingZ, entryDirForTrail, exitDirForTrail);
  tileEntryFacing = facingIndex;
  return { ok: true };
}
async function doTurnRight() {
  facingIndex = (facingIndex + 1) % 4;
  await tweenRotationDelta(-Math.PI / 2);
  return { ok: true };
}
async function doTurnLeft() {
  facingIndex = (facingIndex + 3) % 4;
  await tweenRotationDelta(Math.PI / 2);
  return { ok: true };
}
// --- QUEUE / UI ---
const COMMAND_LABEL = { forward: '↑ Forward', left: '↺ Turn Left', right: '↻ Turn Right' };
function renderQueue(activeIndex = -1) {
  queueTitleEl.textContent = `Command Queue (${commandQueue.length}/${MAX_QUEUE_LENGTH})`;
  queueListEl.innerHTML = '';
  commandQueue.forEach((cmd, i) => {
    const li = document.createElement('li');
    li.className = 'queue-item' + (i === activeIndex ? ' active' : '');
    const label = document.createElement('span');
    label.textContent = `${i + 1}. ${COMMAND_LABEL[cmd.type]}`;
    li.appendChild(label);
    if (!isExecuting) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'queue-remove';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', `Remove command ${i + 1}`);
      remove.onclick = () => {
        commandQueue.splice(i, 1);
        renderQueue();
      };
      li.appendChild(remove);
    }
    queueListEl.appendChild(li);
  });
}
let toastTimer = null;
function showToast(text, isError = false) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('visible');
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2200);
}
function setButtonsDisabled(disabled) {
  [btnForward, btnLeft, btnRight, btnExecute, btnClear, btnReset, btnLevels].forEach((b) => (b.disabled = disabled));
}
function tryEnqueue(type) {
  if (isExecuting) return;
  if (commandQueue.length >= MAX_QUEUE_LENGTH) {
    showToast(`Queue full (${MAX_QUEUE_LENGTH}/${MAX_QUEUE_LENGTH}). Execute or clear first.`, true);
    return;
  }
  commandQueue.push({ type });
  renderQueue();
}
btnForward.addEventListener('click', () => tryEnqueue('forward'));
btnLeft.addEventListener('click', () => tryEnqueue('left'));
btnRight.addEventListener('click', () => tryEnqueue('right'));
btnClear.addEventListener('click', () => {
  if (isExecuting) return;
  commandQueue.length = 0;
  renderQueue();
});
btnReset.addEventListener('click', () => {
  if (isExecuting) return;
  resetRoverToStart();
  showToast('Rover reset to landing pad.');
});
function resetRoverToStart() {
  roverGrid = { x: level.start.x, z: level.start.z };
  facingIndex = 1;
  tileEntryFacing = facingIndex;
  roverGroup.position.copy(gridToWorld(level.start.x, level.start.z, TILE_TOP_Y));
  roverGroup.rotation.y = 0;
  commandQueue.length = 0;
  movesUsed = 0;
  clearGroup(trailGroup);
  renderQueue();
}
// --- LEVEL SETUP ---
function buildLevel(index) {
  levelIndex = index;
  level = LEVELS[index];
  hazardMap = buildHazardMap(level);
  gridOffset = ((level.size - 1) * TILE_SIZE) / 2;
  FRUSTUM = gridOffset + 4;
  updateCameraProjection();
  brokenPowerTileCoord = { x: level.end.x, z: level.end.z - 1 };
  buildTiles();
  buildTerrainExtension();
  buildBoundary();
  towerSignalActive = false;
  towerGroup.position.copy(gridToWorld(level.end.x, level.end.z, GROUND_Y_OFFSET));
  batteryContainerGroup.position.copy(gridToWorld(level.start.x - 1, level.start.z, GROUND_Y_OFFSET));
  brokenPowerGroup.position.copy(gridToWorld(brokenPowerTileCoord.x, brokenPowerTileCoord.z, GROUND_Y_OFFSET));
  isExecuting = false;
  setButtonsDisabled(false);
  resetRoverToStart();
  levelLabelEl.textContent = `${level.name} of ${LEVELS.length}`;
}
function startLevel(index) {
  successModal.classList.remove('visible');
  buildLevel(index);
  showToast(`${level.name} — ${level.size}×${level.size} grid.`);
}
btnStartGame.addEventListener('click', () => {
  titleScreen.classList.remove('visible');
  openLevelSelect();
});
// --- LEVEL SELECT ---
const completed = LEVELS.map(() => false);
function openLevelSelect() {
  if (isExecuting) return;
  levelListEl.innerHTML = '';
  LEVELS.forEach((lvl, i) => {
    const locked = i > 0 && !completed[i - 1];
    const b = document.createElement('button');
    b.className = `btn ${i === levelIndex ? 'btn-primary' : 'btn-secondary'}`;
    b.textContent = `${locked ? '🔒' : completed[i] ? '✓' : '▶'} ${lvl.name} — ${lvl.size}×${lvl.size}`;
    b.disabled = locked;
    b.onclick = () => {
      levelModal.classList.remove('visible');
      setSidebarInert(false);
      startLevel(i);
      btnForward.focus();
    };
    levelListEl.appendChild(b);
  });
  successModal.classList.remove('visible');
  levelModal.classList.add('visible');
  setSidebarInert(true);
  // Move keyboard focus into the dialog: the current level, or the first unlocked one.
  (levelListEl.querySelector('.btn-primary:not(:disabled)') || levelListEl.querySelector('button:not(:disabled)'))?.focus();
}
function closeLevelSelect() {
  levelModal.classList.remove('visible');
  if (titleScreen.classList.contains('visible')) return;
  setSidebarInert(false);
  btnLevels.focus();
}
btnLevels.addEventListener('click', openLevelSelect);
modalLevelsBtn.addEventListener('click', openLevelSelect);
document.getElementById('level-close').addEventListener('click', closeLevelSelect);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && levelModal.classList.contains('visible')) closeLevelSelect();
});
// --- SUCCESS MODAL ---
function showSuccessModal() {
  const isLast = levelIndex === LEVELS.length - 1;
  modalMovesEl.textContent = String(movesUsed);
  modalTitleEl.textContent = isLast ? '🏆 All Signals Restored' : '📡 Signal Restored';
  modalNextBtn.textContent = isLast ? '↻ Restart Game' : 'Next Level →';
  successModal.classList.add('visible');
  setSidebarInert(true);
  modalNextBtn.focus();
}
modalNextBtn.addEventListener('click', () => {
  setSidebarInert(false);
  startLevel((levelIndex + 1) % LEVELS.length);
  btnForward.focus();
});
// --- EXECUTE ---
btnExecute.addEventListener('click', async () => {
  if (isExecuting || commandQueue.length === 0) return;
  isExecuting = true;
  setButtonsDisabled(true);
  showToast('Executing sequence…');
  try {
    for (let i = 0; i < commandQueue.length; i++) {
      renderQueue(i);
      const cmd = commandQueue[i];
      let result;
      if (cmd.type === 'forward') result = await doForward();
      else if (cmd.type === 'left') result = await doTurnLeft();
      else if (cmd.type === 'right') result = await doTurnRight();
      if (result && result.ok === false) {
        showToast('COLLISION — path blocked. Mission failed.', true);
        isExecuting = false;
        setButtonsDisabled(false);
        commandQueue.length = 0;
        renderQueue();
        return;
      }
      movesUsed++;
      // Reached the tower: stop and drop leftover commands.
      if (roverGrid.x === level.end.x && roverGrid.z === level.end.z) break;
    }
    isExecuting = false;
    setButtonsDisabled(false);
    commandQueue.length = 0;
    renderQueue();
    if (roverGrid.x === level.end.x && roverGrid.z === level.end.z) {
      towerSignalActive = true;
      completed[levelIndex] = true;
      showSuccessModal();
    } else {
      showToast('Sequence complete. Tower not yet reached.');
    }
  } catch (err) {
    console.error(err);
    isExecuting = false;
    setButtonsDisabled(false);
    commandQueue.length = 0;
    renderQueue();
    showToast('Sequence error — see console.', true);
  }
});
// --- INIT ---
showToast('Loading 3D assets…');
async function initGame() {
  await loadAllModels();
  setupStaticProps();
  buildLevel(0);
}
initGame().catch((err) => {
  console.error(err);
  showToast('Failed to load 3D assets.', true);
});
