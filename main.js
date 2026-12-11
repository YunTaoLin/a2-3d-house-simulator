/**
 * main.js — A2 戶型 1:1 2026 寫實住宅模擬器核心引擎
 * 保留 floorplan.json 100% 精準主體結構與碰撞尺寸，全面升級至現代建築視覺化（ArchViz）水準：
 * - AgX 色調映射 + 4096 柔和陰影 + 動態 PMREM HDR 環境光 + 窗戶 RectAreaLight 面光源
 * - EffectComposer 後製管線（GTAO 環境光遮蔽 + UnrealBloomPass 微光溢散 + OutputPass）
 * - RoundedBoxGeometry 圓角家具、立體門框、雙層窗簾、間接照明天花、電視主牆、衛浴牆磚與接觸陰影
 * - 3 種頂級裝潢風格（現代極簡 / 日系侘寂 / 義式輕奢）一鍵即時切換
 */
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { DECOR_STYLES } from './styles.js';
import {
  createFloorPBR,
  createWallPBR,
  createStonePBR,
  createBathTilePBR,
  createBacksplashPBR,
  createBalconyTilePBR,
  createWoodFurniturePBR,
  createFabricPBR,
  createRugPBR,
  createArtworkTexture,
  createContactShadowTexture,
  createDynamicTVScreen,
} from './textures.js';
import {
  buildArchVizEnvironment,
  createSkyDome,
  buildExteriorBackdrop,
} from './environment.js';
import { createDetailedHuman } from './human.js';
import { createHumanAIController } from './humanAI.js';

// 初始化矩形面光源（窗戶自然天光必需）
RectAreaLightUniformsLib.init();

// =========================================================
// 全域狀態管理
// =========================================================
const state = {
  floorplan: null,
  decorStyle: 'modern', // 'modern' | 'japandi' | 'luxury'
  highQuality: true, // GTAO + Bloom 後製管線開關
  viewMode: 'fps', // 'fps' | 'tps' | 'orbit' | 'exterior' | 'plan'
  lightMode: 0, // 0: 明亮白天, 1: 溫馨暖黃夜景, 2: 劇院追劇模式
  sunHour: 10.5,
  isCrouching: false,
  isSitting: false,
  sitTarget: null,
  savedStandPos: new THREE.Vector3(),
  showGridAndLabels: false,
  tvInches: 55,
  tvOn: true,
  moveKeys: { w: false, a: false, s: false, d: false, shift: false },
};

const LIGHT_MODES = [
  { key: 'day', name: '明亮白天' },
  { key: 'warm_night', name: '溫馨暖黃夜景' },
  { key: 'cinema', name: '劇院追劇模式' },
];

const PLAYER_RADIUS = 0.23;
const EYE_STAND = 1.65;
const EYE_CROUCH = 1.05;
const EYE_SIT = 1.15;
const INTERACT_RANGE = 2.35;

// =========================================================
// DOM 參考
// =========================================================
const container = document.getElementById('canvas-container');
const labelsLayer = document.getElementById('labels-layer');
const startOverlay = document.getElementById('start-overlay');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const crosshair = document.getElementById('crosshair');
const interactPrompt = document.getElementById('interact-prompt');
const promptKeyEl = document.getElementById('prompt-key');
const promptTextEl = document.getElementById('prompt-text');
const toastEl = document.getElementById('toast');

const infoStyleEl = document.getElementById('info-style');
const infoRoomEl = document.getElementById('info-room');
const infoViewEl = document.getElementById('info-view');
const infoLightEl = document.getElementById('info-light');
const infoTvEl = document.getElementById('info-tv');
const infoAiEl = document.getElementById('info-ai');
const tvAdviceEl = document.getElementById('tv-advice');

const sunSlider = document.getElementById('sun-slider');
const sunTimeLabel = document.getElementById('sun-time-label');
const btnView = document.getElementById('btn-view');
const btnTps = document.getElementById('btn-tps');
const btnAiToggle = document.getElementById('btn-ai-toggle');
const btnAiNext = document.getElementById('btn-ai-next');
const aiTaskSelect = document.getElementById('ai-task-select');
const btnPlan = document.getElementById('btn-plan');
const btnExterior = document.getElementById('btn-exterior');
const btnLight = document.getElementById('btn-light');
const btnTv = document.getElementById('btn-tv');
const btnGrid = document.getElementById('btn-grid');
const btnQuality = document.getElementById('btn-quality');
const btnEnterFps = document.getElementById('btn-enter-fps');
const btnEnterTps = document.getElementById('btn-enter-tps');
const btnEnterOrbit = document.getElementById('btn-enter-orbit');
const btnEnterExterior = document.getElementById('btn-enter-exterior');
const styleButtons = document.querySelectorAll('[data-style]');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2400);
}

// =========================================================
// 1. 渲染器、攝影機、HDR 環境光與後製管線
// =========================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc2d5e8);
scene.fog = new THREE.FogExp2(0xd2e0ee, 0.0026);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Three.js r170 AgX 色調映射：真實建築攝影色彩動態範圍，暖光高光自然不偏黃！
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

// 快取三組 HDR 環境光照（白天／夜景／劇院）
const envTargets = {
  day: buildArchVizEnvironment(renderer, 'day'),
  warm_night: buildArchVizEnvironment(renderer, 'warm_night'),
  cinema: buildArchVizEnvironment(renderer, 'cinema'),
};
scene.environment = envTargets.day.texture;
scene.environmentIntensity = 0.72;

// 程序化天空盒與窗外城市景觀
const skyDome = createSkyDome(scene);
const exteriorBackdrop = buildExteriorBackdrop(scene);

// 攝影機設定（近裁面 0.10m 兼顧室內近看與高深度緩衝精度，遠裁面 360m 呈現 8F 窗外 40m 對面 14F 社區與遠景天際線）
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 360);

function createOrthoCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  const frustumH = 9.6;
  const cam = new THREE.OrthographicCamera(
    (-frustumH * aspect) / 2,
    (frustumH * aspect) / 2,
    frustumH / 2,
    -frustumH / 2,
    0.1,
    60
  );
  cam.position.set(4.1, 18, 2.7);
  cam.up.set(0, 0, -1);
  cam.lookAt(4.1, 0, 2.7);
  return cam;
}
const orthoCamera = createOrthoCamera();
let activeCamera = camera;

// 後製合成管線（GTAO 環境光遮蔽 + 微量電影感 Bloom + OutputPass）
let composer = null;
let renderPass = null;
let gtaoPass = null;
let bloomPass = null;

function initPostProcessing() {
  try {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    composer = new EffectComposer(renderer, rt);
    renderPass = new RenderPass(scene, activeCamera);
    composer.addPass(renderPass);

    // 即時環境光遮蔽（Ground-Truth Ambient Occlusion）：讓牆角與家具落地充滿立體深度
    gtaoPass = new GTAOPass(scene, activeCamera, width, height);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.58;
    gtaoPass.updateGtaoMaterial({
      radius: 0.28,
      distanceExponent: 2.0,
      thickness: 0.85,
      scale: 1.0,
      samples: 16,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      rings: 2,
      samples: 12,
    });
    composer.addPass(gtaoPass);

    // 柔和物理光暈（僅針對高亮度燈帶、窗光與電視溢散，畫面依舊銳利）
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.20, 0.42, 0.95);
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
    composer.setPixelRatio(renderer.getPixelRatio());
  } catch (err) {
    console.warn('後製管線降級為原生渲染：', err);
    composer = null;
  }
}
initPostProcessing();

// 控制器
const fpsControls = new PointerLockControls(camera, renderer.domElement);
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.08;
orbitControls.maxPolarAngle = Math.PI * 0.48;
orbitControls.minDistance = 4.0;
orbitControls.maxDistance = 135;
orbitControls.enabled = false;

const planControls = new OrbitControls(orthoCamera, renderer.domElement);
planControls.enableRotate = false;
planControls.enableDamping = true;
planControls.dampingFactor = 0.1;
planControls.target.set(4.1, 0, 2.7);
planControls.enabled = false;

// 場景群組與實體追蹤
const ceilingGroup = new THREE.Group();
const gridGroup = new THREE.Group();
scene.add(ceilingGroup);
scene.add(gridGroup);
gridGroup.visible = false;

const staticColliders = [];
const cameraObstacleMeshes = []; // 第三人稱攝影機防穿牆射線檢測（牆體、管道間與天花板）
const doorEntities = [];
const interactables = [];
const interactRegistry = {}; // 供 AI 人類與第三人稱手動模式共用之家電控制表
const sittableTargets = [];
const roomLights = [];
const accentCoveLights = []; // 天花與電視牆間接燈帶材質與輔助光源
const windowAreaLights = []; // 窗戶物理矩形面光源
const animatedUpdaters = [];
const roomLabelAnchors = [];

// 精緻 1:1 AI 人類與第三人稱跟隨攝影機系統
let aiHuman = null;
let aiCtrl = null;
let aiBubbleEl = null;
const tpsCam = {
  yaw: Math.PI * 0.85,
  pitch: 0.24,
  targetDist: 2.15,
  currentDist: 2.15,
  pivot: new THREE.Vector3(3.95, 1.44, 3.65),
  isDragging: false,
  lastPointerX: 0,
  lastPointerY: 0,
};
const tpsRaycaster = new THREE.Raycaster();
const tpsDirVec = new THREE.Vector3();
const tpsDesiredPos = new THREE.Vector3();

// 追蹤需隨風格動態更新貼圖重複比例的獨立材質實例
const floorMeshRefs = []; // { mesh, width, depth, floorType }
const bathWallRefs = []; // { mesh, width, height }
const dynamicStyleMeshes = {
  diningTop: null,
  coffeeTop: null,
  artLiving: null,
  artMaster: null,
  bedLampShades: [],
  bedLampLights: [],
};

let tvEntity = null;
let tvScreenCtrl = null;

// =========================================================
// 2. 光照系統（4096 陽光 + 半球光 + 窗戶矩形面光源 + 室內間接光）
// =========================================================
const hemiLight = new THREE.HemisphereLight(0xf2f7ff, 0x8f806e, 0.56);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4df, 2.65);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(4096, 4096);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 32;
// 緊縮陰影投射盒至剛好包覆全戶 8.5m x 7m，大幅提高每公分陰影銳利度！
sunLight.shadow.camera.left = -6.2;
sunLight.shadow.camera.right = 6.2;
sunLight.shadow.camera.top = 5.8;
sunLight.shadow.camera.bottom = -5.8;
sunLight.shadow.bias = -0.00028;
sunLight.shadow.normalBias = 0.018;
sunLight.shadow.radius = 2.4;
sunLight.target.position.set(4.1, 0, 2.8);
scene.add(sunLight);
scene.add(sunLight.target);

// 窗戶矩形面光源（將北側與陽台柔和天光灌進室內，在地板形成真實窗光倒影！）
function addWindowAreaLight(x, y, z, w, h, rotY, baseIntensity) {
  const light = new THREE.RectAreaLight(0xeef5ff, baseIntensity, w, h);
  light.position.set(x, y, z);
  light.rotation.y = rotY;
  scene.add(light);
  windowAreaLights.push({ light, baseIntensity });
}
// 客餐廳北側 213cm 大窗（朝 +Z 室內照射）
addWindowAreaLight(3.865, 1.54, 0.04, 2.05, 1.55, Math.PI, 2.3);
// 主臥北側 140cm 大窗（朝 +Z 室內照射）
addWindowAreaLight(6.40, 1.56, 0.04, 1.32, 1.48, Math.PI, 1.9);
// 陽台落地玻璃門窗（朝 +X 客廳照射）
addWindowAreaLight(2.58, 1.25, 1.78, 1.30, 1.75, -Math.PI / 2, 1.25);

// =========================================================
// 3. PBR 共用材質庫與風格切換快取系統
// =========================================================
const contactShadowTex = createContactShadowTexture();
const contactShadowMat = new THREE.MeshBasicMaterial({
  map: contactShadowTex,
  transparent: true,
  opacity: 0.48,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});

const styleTexCache = {};

function getStyleTextures(styleId) {
  if (styleTexCache[styleId]) return styleTexCache[styleId];
  const s = DECOR_STYLES[styleId];

  const bundle = {
    floor: createFloorPBR(s.floor, 2, 2),
    wall: createWallPBR(s.wall, 2, 1.5),
    tvPanel: createStonePBR(s.tvWall.baseHex, s.tvWall.veinHex, s.tvWall.roughness, s.tvWall.panelStyle, 1, 1),
    bathTile: createBathTilePBR(s.bathTile, 2, 1.4),
    balconyTile: createBalconyTilePBR(s.balconyTile, 3, 2),
    backsplash: createBacksplashPBR(s.kitchenBacksplash, 2.2, 1),
    quartz: createStonePBR(s.quartz.baseHex, s.quartz.veinHex, s.quartz.roughness, 'marble', 1.6, 1),
    woodPrimary: createWoodFurniturePBR(s.woodPrimary, 307),
    woodSecondary: createWoodFurniturePBR(s.woodSecondary, 501),
    doorWood: createWoodFurniturePBR(s.doorWood, 619),
    entryDoor: createWoodFurniturePBR(s.entryDoor, 709),
    sofaFabric: createFabricPBR(s.sofa.baseHex, s.sofa.weaveHex, 7),
    rug: createRugPBR(s.rug),
    bedSheet: createFabricPBR(s.bedding.sheetHex, '#d9d5cc', 6),
    quilt: createFabricPBR(s.bedding.quiltHex, '#3e3c38', 5),
    curtainDrape: createFabricPBR(s.curtain.drapeHex, '#2c2b29', 4),
    artLiving: createArtworkTexture(s.artworkStyle, 0),
    artMaster: createArtworkTexture(s.artworkStyle, 1),
  };

  styleTexCache[styleId] = bundle;
  return bundle;
}

// 建立支援物理透明清漆（Clearcoat）、絲絨光澤（Sheen）與動態替換的共用 PBR 材質集
function createMaterialRegistry() {
  return {
    oakFloor: new THREE.MeshPhysicalMaterial({
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.36,
      normalScale: new THREE.Vector2(0.55, 0.55),
    }),
    wallInterior: new THREE.MeshStandardMaterial({
      roughness: 0.84,
      metalness: 0.0,
      normalScale: new THREE.Vector2(0.22, 0.22),
    }),
    wallExterior: new THREE.MeshStandardMaterial({
      color: 0xb9b8b4,
      roughness: 0.88,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0xf1f0ec,
      roughness: 0.90,
    }),
    skirting: new THREE.MeshStandardMaterial({
      color: 0x2f3237,
      roughness: 0.45,
      metalness: 0.35,
    }),
    tvPanel: new THREE.MeshPhysicalMaterial({
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.24,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
    tvSlat: new THREE.MeshStandardMaterial({
      color: 0x2a2b2e,
      roughness: 0.50,
      metalness: 0.04,
    }),
    tvTrim: new THREE.MeshStandardMaterial({
      color: 0x222428,
      roughness: 0.26,
      metalness: 0.85,
    }),
    coveLed: new THREE.MeshStandardMaterial({
      color: 0xfff8ed,
      emissive: 0xffe8c6,
      emissiveIntensity: 1.85,
      roughness: 0.2,
    }),
    bathFloor: new THREE.MeshPhysicalMaterial({
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.12,
      clearcoatRoughness: 0.30,
      normalScale: new THREE.Vector2(0.6, 0.6),
    }),
    bathWall: new THREE.MeshPhysicalMaterial({
      roughness: 0.36,
      metalness: 0.03,
      clearcoat: 0.18,
      clearcoatRoughness: 0.26,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
    balconyFloor: new THREE.MeshStandardMaterial({
      roughness: 0.80,
      normalScale: new THREE.Vector2(0.65, 0.65),
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x8d8b86,
      roughness: 0.92,
    }),
    woodPrimary: new THREE.MeshPhysicalMaterial({
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.12,
      clearcoatRoughness: 0.35,
      normalScale: new THREE.Vector2(0.4, 0.4),
    }),
    woodSecondary: new THREE.MeshPhysicalMaterial({
      roughness: 0.46,
      metalness: 0.03,
      clearcoat: 0.10,
      clearcoatRoughness: 0.36,
      normalScale: new THREE.Vector2(0.4, 0.4),
    }),
    doorWood: new THREE.MeshStandardMaterial({
      roughness: 0.44,
      metalness: 0.03,
      normalScale: new THREE.Vector2(0.35, 0.35),
    }),
    entryWood: new THREE.MeshStandardMaterial({
      roughness: 0.36,
      metalness: 0.20,
      normalScale: new THREE.Vector2(0.35, 0.35),
    }),
    cabinetUpper: new THREE.MeshPhysicalMaterial({
      color: 0x373a40,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
    }),
    kitchenBacksplash: new THREE.MeshPhysicalMaterial({
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
    quartz: new THREE.MeshPhysicalMaterial({
      roughness: 0.20,
      metalness: 0.03,
      clearcoat: 0.38,
      clearcoatRoughness: 0.18,
      normalScale: new THREE.Vector2(0.22, 0.22),
    }),
    sofaFabric: new THREE.MeshPhysicalMaterial({
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.5,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xa3a8b0),
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
    pillowAccent1: new THREE.MeshPhysicalMaterial({
      color: 0xb36b3f,
      roughness: 0.58,
      sheen: 0.35,
    }),
    pillowAccent2: new THREE.MeshPhysicalMaterial({
      color: 0xd5d2cc,
      roughness: 0.88,
      sheen: 0.45,
    }),
    pillowAccent3: new THREE.MeshPhysicalMaterial({
      color: 0x3a3e44,
      roughness: 0.84,
      sheen: 0.55,
    }),
    rugFabric: new THREE.MeshStandardMaterial({
      roughness: 0.94,
      normalScale: new THREE.Vector2(0.6, 0.6),
    }),
    bedSheet: new THREE.MeshPhysicalMaterial({
      roughness: 0.86,
      sheen: 0.3,
      sheenRoughness: 0.7,
      normalScale: new THREE.Vector2(0.32, 0.32),
    }),
    quilt: new THREE.MeshPhysicalMaterial({
      roughness: 0.88,
      sheen: 0.48,
      sheenRoughness: 0.65,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
    bedThrow: new THREE.MeshPhysicalMaterial({
      color: 0x9b6442,
      roughness: 0.85,
      sheen: 0.55,
    }),
    headboard: new THREE.MeshPhysicalMaterial({
      color: 0x43464b,
      roughness: 0.72,
      sheen: 0.5,
    }),
    pillow: new THREE.MeshPhysicalMaterial({
      color: 0xf4f2ed,
      roughness: 0.82,
      sheen: 0.3,
    }),
    curtainDrape: new THREE.MeshPhysicalMaterial({
      roughness: 0.88,
      sheen: 0.62,
      sheenRoughness: 0.6,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.4, 0.4),
    }),
    curtainSheer: new THREE.MeshPhysicalMaterial({
      color: 0xf7f6f2,
      transparent: true,
      opacity: 0.46,
      roughness: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ceramic: new THREE.MeshPhysicalMaterial({
      color: 0xf7f7f5,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.75,
      clearcoatRoughness: 0.1,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x23262b,
      roughness: 0.32,
      metalness: 0.84,
    }),
    faucetMetal: new THREE.MeshStandardMaterial({
      color: 0x25282d,
      roughness: 0.26,
      metalness: 0.90,
    }),
    accentMetal: new THREE.MeshStandardMaterial({
      color: 0x484d56,
      roughness: 0.24,
      metalness: 0.92,
    }),
    windowFrame: new THREE.MeshStandardMaterial({
      color: 0x202327,
      roughness: 0.34,
      metalness: 0.78,
    }),
    applianceWhite: new THREE.MeshPhysicalMaterial({
      color: 0xf0efec,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    }),
    fridgeMetal: new THREE.MeshPhysicalMaterial({
      color: 0xc8ccd2,
      roughness: 0.26,
      metalness: 0.72,
      clearcoat: 0.25,
      clearcoatRoughness: 0.2,
    }),
    glassWindow: new THREE.MeshPhysicalMaterial({
      color: 0xdff2fa,
      transparent: true,
      opacity: 0.22,
      roughness: 0.04,
      metalness: 0.08,
      reflectivity: 0.95,
      envMapIntensity: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    glassShower: new THREE.MeshPhysicalMaterial({
      color: 0xd9f3f5,
      transparent: true,
      opacity: 0.24,
      roughness: 0.04,
      metalness: 0.06,
      reflectivity: 0.95,
      envMapIntensity: 1.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    mirror: new THREE.MeshPhysicalMaterial({
      color: 0xeaf1f5,
      roughness: 0.03,
      metalness: 0.98,
      envMapIntensity: 1.6,
    }),
    leafGreen: new THREE.MeshPhysicalMaterial({
      color: 0x3f653b,
      roughness: 0.42,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide,
    }),
    leafDark: new THREE.MeshPhysicalMaterial({
      color: 0x2f512d,
      roughness: 0.48,
      clearcoat: 0.2,
      side: THREE.DoubleSide,
    }),
    potMat: new THREE.MeshStandardMaterial({
      color: 0x3b3d40,
      roughness: 0.78,
    }),
    soilMat: new THREE.MeshStandardMaterial({
      color: 0x382c22,
      roughness: 0.96,
    }),
    artLivingMat: new THREE.MeshStandardMaterial({ roughness: 0.58 }),
    artMasterMat: new THREE.MeshStandardMaterial({ roughness: 0.58 }),
  };
}

const mats = createMaterialRegistry();

// =========================================================
// 工具函式
// =========================================================
function addCollider(minX, maxX, minZ, maxZ, tag = '') {
  staticColliders.push({ minX, maxX, minZ, maxZ, tag });
}

function registerInteractable(object3D, config) {
  object3D.traverse((child) => {
    if (child.isMesh) {
      child.userData.interact = config;
      interactables.push(child);
    }
  });
}

function makeBox(w, h, d, material, castShadow = true, receiveShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function makeRoundBox(w, h, d, radius, material, segments = 3, castShadow = true, receiveShadow = true) {
  const maxR = Math.min(w, h, d) * 0.45;
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, maxR)),
    material
  );
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function addContactShadow(x, z, w, d, pad = 0.14) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w + pad, d + pad), contactShadowMat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(x, 0.003, z);
  scene.add(plane);
}

// =========================================================
// 4. 建構空間地板、雙層間接天花板與現代建築燈具
// =========================================================
function buildRooms(fp) {
  const ceilH = fp.meta.ceilingHeight;

  fp.rooms.forEach((r) => {
    let baseMat = mats.oakFloor;
    if (r.floorType === 'tile') baseMat = mats.bathFloor;
    else if (r.floorType === 'balcony_tile') baseMat = mats.balconyFloor;
    else if (r.floorType === 'concrete') baseMat = mats.concrete;

    const matInstance = baseMat.clone();
    const floorMesh = makeBox(r.width, 0.05, r.depth, matInstance, false, true);
    floorMesh.position.set(r.x + r.width / 2, -0.025, r.z + r.depth / 2);
    scene.add(floorMesh);

    floorMeshRefs.push({
      mesh: floorMesh,
      width: r.width,
      depth: r.depth,
      floorType: r.floorType,
    });

    if (r.hasCeiling) {
      const ceilMesh = makeBox(r.width + 0.14, 0.08, r.depth + 0.14, mats.ceiling, false, true);
      ceilMesh.position.set(r.x + r.width / 2, ceilH + 0.04, r.z + r.depth / 2);
      ceilingGroup.add(ceilMesh);
      cameraObstacleMeshes.push(ceilMesh);

      // 客餐廳與主臥室：升級 2026 現代雙層間接照明天花板（跌級燈槽 + 360° 連續 LED 藏光）
      if (r.id === 'living_dining' || r.id === 'master_bedroom') {
        const borderW = 0.34;
        const dropH = 0.105;
        const yCenter = ceilH - dropH / 2;
        const rx = r.x;
        const rz = r.z;
        const rw = r.width;
        const rd = r.depth;

        const northDrop = makeBox(rw, dropH, borderW, mats.ceiling, false, true);
        northDrop.position.set(rx + rw / 2, yCenter, rz + borderW / 2);
        const southDrop = makeBox(rw, dropH, borderW, mats.ceiling, false, true);
        southDrop.position.set(rx + rw / 2, yCenter, rz + rd - borderW / 2);
        const westDrop = makeBox(borderW, dropH, rd - borderW * 2, mats.ceiling, false, true);
        westDrop.position.set(rx + borderW / 2, yCenter, rz + rd / 2);
        const eastDrop = makeBox(borderW, dropH, rd - borderW * 2, mats.ceiling, false, true);
        eastDrop.position.set(rx + rw - borderW / 2, yCenter, rz + rd / 2);
        ceilingGroup.add(northDrop, southDrop, westDrop, eastDrop);

        // 內槽發光 LED 燈條（觸發 Bloom 產生柔美洗牆感！）
        const ledY = ceilH - dropH + 0.028;
        const innerW = rw - borderW * 2;
        const innerD = rd - borderW * 2;
        const stripThick = 0.018;

        const ledN = new THREE.Mesh(new THREE.BoxGeometry(innerW, stripThick, stripThick), mats.coveLed);
        ledN.position.set(rx + rw / 2, ledY, rz + borderW);
        const ledS = new THREE.Mesh(new THREE.BoxGeometry(innerW, stripThick, stripThick), mats.coveLed);
        ledS.position.set(rx + rw / 2, ledY, rz + rd - borderW);
        const ledW = new THREE.Mesh(new THREE.BoxGeometry(stripThick, stripThick, innerD), mats.coveLed);
        ledW.position.set(rx + borderW, ledY, rz + rd / 2);
        const ledE = new THREE.Mesh(new THREE.BoxGeometry(stripThick, stripThick, innerD), mats.coveLed);
        ledE.position.set(rx + rw - borderW, ledY, rz + rd / 2);
        ceilingGroup.add(ledN, ledS, ledW, ledE);

        // 跌級暗角細線
        const trimN = makeBox(innerW, 0.008, 0.012, mats.tvTrim, false, false);
        trimN.position.set(rx + rw / 2, ceilH - dropH, rz + borderW);
        const trimS = makeBox(innerW, 0.008, 0.012, mats.tvTrim, false, false);
        trimS.position.set(rx + rw / 2, ceilH - dropH, rz + rd - borderW);
        ceilingGroup.add(trimN, trimS);
      }
    }

    // 房間現代建築燈具與分區暖光源
    (r.lights || []).forEach((l) => {
      const fixtureGroup = new THREE.Group();
      fixtureGroup.position.set(l.x, ceilH, l.z);

      const isDiningPendant = l.name.includes('吊燈');
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfffaf0,
        emissive: 0xffe6bf,
        emissiveIntensity: 1.3,
        roughness: 0.25,
      });

      if (isDiningPendant) {
        // 現代極簡線性藝術吊燈（搭配 2 根極細金屬吊線與柔光擴散片）
        const canopy = makeBox(0.08, 0.025, 0.36, mats.accentMetal, false, false);
        canopy.position.y = -0.012;
        fixtureGroup.add(canopy);

        [-0.28, 0.28].forEach((cz) => {
          const wire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.003, 0.003, 0.72, 8),
            mats.darkMetal
          );
          wire.position.set(0, -0.37, cz);
          fixtureGroup.add(wire);
        });

        const barBody = makeRoundBox(0.06, 0.042, 0.92, 0.016, mats.accentMetal, 2, true, false);
        barBody.position.y = -0.74;
        fixtureGroup.add(barBody);

        const barDiffuser = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.86), bulbMat);
        barDiffuser.position.y = -0.764;
        fixtureGroup.add(barDiffuser);
      } else {
        // 現代深防眩建築嵌燈組（雙環金屬飾框＋高顯色柔光面）
        const outerRim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.16, 0.032, 32),
          mats.accentMetal
        );
        outerRim.position.y = -0.016;
        const innerBaffle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.115, 0.125, 0.026, 28),
          mats.darkMetal
        );
        innerBaffle.position.y = -0.024;
        const diffuser = new THREE.Mesh(new THREE.CircleGeometry(0.11, 28), bulbMat);
        diffuser.rotation.x = Math.PI / 2;
        diffuser.position.y = -0.034;
        fixtureGroup.add(outerRim, innerBaffle, diffuser);
      }

      ceilingGroup.add(fixtureGroup);

      const pt = new THREE.PointLight(0xffebd0, l.intensity * 0.75, 6.8, 1.7);
      pt.position.set(l.x, isDiningPendant ? ceilH - 0.84 : ceilH - 0.24, l.z);
      scene.add(pt);
      roomLights.push({
        light: pt,
        bulbMat,
        baseIntensity: l.intensity,
        roomId: r.id,
        name: l.name,
      });
    });

    // 3D 房間尺寸懸浮標籤（G 鍵顯示）
    if (!r.hideLabel) {
      const tagEl = document.createElement('div');
      tagEl.className = 'room-tag';
      tagEl.innerHTML = `<div class="r-name">${r.name}</div><div class="r-dim">${r.labelSize}</div>`;
      tagEl.style.display = 'none';
      labelsLayer.appendChild(tagEl);
      roomLabelAnchors.push({
        el: tagEl,
        pos: new THREE.Vector3(r.x + r.width / 2, 0.35, r.z + r.depth / 2),
      });
    }
  });

  // 1 公尺地板輔助網格（G 鍵切換）
  const gridHelper = new THREE.GridHelper(12, 12, 0xe7be89, 0x7c766d);
  gridHelper.position.set(4.0, 0.014, 3.0);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.52;
  gridGroup.add(gridHelper);
}

// =========================================================
// 5. 建構牆體、門洞過梁、窗戶、窗簾、電視主牆、衛浴牆磚與藝術掛畫
// =========================================================
function buildArchitecture(fp) {
  // 主體牆段（100% 沿用 floorplan.json 精準座標與碰撞箱！）
  fp.walls.forEach((w) => {
    const mesh = makeBox(w.w, w.h, w.d, mats.wallInterior, true, true);
    mesh.position.set(w.x + w.w / 2, w.y + w.h / 2, w.z + w.d / 2);
    scene.add(mesh);
    cameraObstacleMeshes.push(mesh);

    // 精緻細踢腳線（非過梁段）
    if (w.y === 0 && w.h >= 0.5) {
      const skirt = makeBox(w.w + 0.008, 0.068, w.d + 0.008, mats.skirting, false, true);
      skirt.position.set(w.x + w.w / 2, 0.034, w.z + w.d / 2);
      scene.add(skirt);
    }

    if (w.y < 1.8) {
      addCollider(w.x, w.x + w.w, w.z, w.z + w.d, `wall:${w.id}`);
    }
  });

  // 窗戶（深灰霧面細鋁框、雙層中空玻璃反光感與精細中梃）
  fp.windows.forEach((win) => {
    const grp = new THREE.Group();
    const isVert = win.orientation === 'vertical';
    const cx = isVert ? win.x : win.x + win.width / 2;
    const cz = isVert ? win.z + win.width / 2 : win.z;
    const cy = win.sillY + win.height / 2;
    grp.position.set(cx, cy, cz);
    if (isVert) grp.rotation.y = Math.PI / 2;

    const frameT = 0.042;
    const frameD = 0.095;

    const topF = makeBox(win.width, frameT, frameD, mats.windowFrame, false, true);
    topF.position.y = win.height / 2 - frameT / 2;
    const botF = makeBox(win.width, frameT, frameD, mats.windowFrame, false, true);
    botF.position.y = -win.height / 2 + frameT / 2;
    const leftF = makeBox(frameT, win.height, frameD, mats.windowFrame, false, true);
    leftF.position.x = -win.width / 2 + frameT / 2;
    const rightF = makeBox(frameT, win.height, frameD, mats.windowFrame, false, true);
    rightF.position.x = win.width / 2 - frameT / 2;

    // 倒角石材窗台板
    const sillBoard = makeRoundBox(win.width + 0.05, 0.032, 0.175, 0.008, mats.quartz, 2, false, true);
    sillBoard.position.y = -win.height / 2 - 0.012;

    // 雙層清玻璃（不投陰影讓自然陽光穿透）
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(win.width - frameT * 2, win.height - frameT * 2),
      mats.glassWindow
    );

    grp.add(topF, botF, leftF, rightF, sillBoard, glass);
    if (win.width >= 1.1) {
      const midF = makeBox(0.032, win.height - frameT * 2, 0.055, mats.windowFrame, false, true);
      const handle = makeBox(0.014, 0.11, 0.035, mats.windowFrame, false, false);
      handle.position.set(0.025, -0.05, 0.035);
      grp.add(midF, handle);
    }
    scene.add(grp);
  });

  // 陽台對天井格柵欄杆
  (fp.railings || []).forEach((rail) => {
    const grp = new THREE.Group();
    const topBar = makeRoundBox(rail.width, 0.036, 0.048, 0.008, mats.windowFrame, 2, true, true);
    topBar.position.set(rail.x + rail.width / 2, rail.baseY + rail.height, rail.z);
    grp.add(topBar);

    const count = Math.floor(rail.width / 0.115);
    for (let i = 0; i <= count; i++) {
      const px = rail.x + (i / count) * rail.width;
      const post = makeBox(0.016, rail.height, 0.016, mats.windowFrame, true, false);
      post.position.set(px, rail.baseY + rail.height / 2, rail.z);
      grp.add(post);
    }
    scene.add(grp);
  });

  // 封閉實牆管道間
  fp.shafts.forEach((sh) => {
    const mesh = makeBox(sh.w, sh.h, sh.d, mats.wallInterior, true, true);
    mesh.position.set(sh.x + sh.w / 2, sh.h / 2, sh.z + sh.d / 2);
    scene.add(mesh);
    cameraObstacleMeshes.push(mesh);

    const cap = makeBox(sh.w - 0.02, 0.02, sh.d - 0.02, mats.concrete, false, true);
    cap.position.set(sh.x + sh.w / 2, sh.h + 0.01, sh.z + sh.d / 2);
    scene.add(cap);

    addCollider(sh.x, sh.x + sh.w, sh.z, sh.z + sh.d, `shaft:${sh.id}`);
  });

  // === 進階室內設計裝修層（100% 貼附原牆面，不改變任何主體尺寸與動線） ===
  buildTVFeatureWall();
  buildCurtains();
  buildBathroomWallTiles();
  buildWallArtworks();
}

/**
 * 客廳精品電視主牆設計（貼附於 x = 5.52 實牆室內側，僅厚 2.5cm，零侵入動線）
 * 包含：大板石材/微水泥背牆 + 立體實木格柵 + 金屬飾條 + 上下隱藏式 LED 洗牆燈帶
 */
function buildTVFeatureWall() {
  const g = new THREE.Group();
  const wallX = 5.52;

  // 主面大板石材／微水泥（涵蓋電視與電視櫃背牆 z: 3.66..5.25）
  const mainW = 1.60;
  const mainH = 2.66;
  const mainPanel = makeRoundBox(0.024, mainH, mainW, 0.006, mats.tvPanel, 2, true, true);
  mainPanel.position.set(wallX - 0.014, 0.07 + mainH / 2, 3.65 + mainW / 2);
  g.add(mainPanel);

  // 右側（北側 z: 3.07..3.63）立體垂直木格柵背板（襯托電視高櫃，光影超立體！）
  const slatBack = makeBox(0.010, mainH, 0.56, mats.tvTrim, false, true);
  slatBack.position.set(wallX - 0.006, 0.07 + mainH / 2, 3.35);
  g.add(slatBack);

  const slatCount = 13;
  for (let i = 0; i < slatCount; i++) {
    const sz = 3.09 + (i / (slatCount - 1)) * 0.52;
    const slat = makeRoundBox(0.022, mainH, 0.020, 0.003, mats.tvSlat, 1, true, true);
    slat.position.set(wallX - 0.019, 0.07 + mainH / 2, sz);
    g.add(slat);
  }

  // 精品金屬鑲邊分割線（垂直與上下收邊條）
  const vTrim1 = makeBox(0.027, mainH, 0.012, mats.tvTrim, false, true);
  vTrim1.position.set(wallX - 0.015, 0.07 + mainH / 2, 3.65);
  const vTrim2 = makeBox(0.027, mainH, 0.012, mats.tvTrim, false, true);
  vTrim2.position.set(wallX - 0.015, 0.07 + mainH / 2, 5.255);
  const vTrimMid = makeBox(0.026, mainH, 0.008, mats.tvTrim, false, true);
  vTrimMid.position.set(wallX - 0.015, 0.07 + mainH / 2, 4.45);
  g.add(vTrim1, vTrim2, vTrimMid);

  // 上方與電視櫃下方隱藏式 LED 洗牆光條
  const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 2.18), mats.coveLed);
  topLed.position.set(wallX - 0.026, 2.735, 4.16);
  const underConsoleLed = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.010, 1.44), mats.coveLed);
  underConsoleLed.position.set(wallX - 0.34, 0.095, 4.47);
  g.add(topLed, underConsoleLed);

  // 電視牆柔和洗牆輔助光源（夜景與劇院模式營造樣品屋級立體氛圍！）
  const washLight = new THREE.PointLight(0xffe8c6, 0.45, 3.4, 2);
  washLight.position.set(wallX - 0.25, 2.48, 4.35);
  g.add(washLight);
  accentCoveLights.push({ light: washLight, baseIntensity: 0.55 });

  scene.add(g);
}

/**
 * 雙層立體波浪摺皺窗簾系統（窗簾盒 + 立體褶皺遮光布簾 + 透光白紗）
 */
function createCurtainSet(xStart, xEnd, zWall, topY, bottomY, foldScale = 1.0) {
  const g = new THREE.Group();
  const totalW = xEnd - xStart;
  const h = topY - bottomY;
  const cx = (xStart + xEnd) / 2;

  // 現代極簡窗簾軌道（俐落藏於天花板跌級槽下方，零重疊閃爍）
  const rail = makeBox(totalW + 0.08, 0.016, 0.022, mats.windowFrame, false, false);
  rail.position.set(cx, topY - 0.008, zWall + 0.075);
  const sheerRail = makeBox(totalW + 0.08, 0.012, 0.014, mats.windowFrame, false, false);
  sheerRail.position.set(cx, topY - 0.006, zWall + 0.042);
  g.add(rail, sheerRail);

  // 中間透光白紗簾（使用正弦波細分平面產生真實波浪垂墜！）
  const sheerGeo = new THREE.PlaneGeometry(totalW, h, 36, 4);
  const sPos = sheerGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const px = sPos.getX(i);
    sPos.setZ(i, Math.sin(px * 26) * 0.014);
  }
  sheerGeo.computeVertexNormals();
  const sheerMesh = new THREE.Mesh(sheerGeo, mats.curtainSheer);
  sheerMesh.position.set(cx, bottomY + h / 2, zWall + 0.045);
  g.add(sheerMesh);

  // 左右兩側厚實立體摺皺遮光布簾
  const panelW = Math.min(0.42, totalW * 0.24) * foldScale;
  [
    xStart + panelW / 2 - 0.02,
    xEnd - panelW / 2 + 0.02,
  ].forEach((pxCenter) => {
    const drapeGeo = new THREE.PlaneGeometry(panelW, h, 22, 6);
    const dPos = drapeGeo.attributes.position;
    for (let i = 0; i < dPos.count; i++) {
      const lx = dPos.getX(i);
      const ly = dPos.getY(i);
      const flare = 1.0 + (0.5 - ly / h) * 0.12;
      dPos.setZ(i, Math.sin(lx * 38) * 0.028 * flare);
    }
    drapeGeo.computeVertexNormals();
    const drapeMesh = new THREE.Mesh(drapeGeo, mats.curtainDrape);
    drapeMesh.position.set(pxCenter, bottomY + h / 2, zWall + 0.085);
    drapeMesh.castShadow = true;
    drapeMesh.receiveShadow = true;
    g.add(drapeMesh);
  });

  scene.add(g);
}

function buildCurtains() {
  // 1. 客餐廳 213cm 北窗（收於窗台下緣避開右側廚房流理台）
  createCurtainSet(2.74, 4.88, 0.0, 2.74, 0.62, 0.9);
  // 2. 主臥室 140cm 北窗（五星飯店級全落地雙層窗簾！）
  createCurtainSet(5.68, 7.16, 0.0, 2.74, 0.03, 1.0);
  // 3. 次臥室面對工作陽台半腰窗（簡潔柔紗與側布簾）
  createCurtainSet(0.54, 1.85, 2.79, 2.26, 0.94, 0.72);
}

/**
 * 主衛浴與次衛浴牆面大板防潮磁磚貼面（精準貼附室內牆面並避開門洞）
 */
function buildBathroomWallTiles() {
  const H = 2.84;

  function addTileWall(x, z, w, d, repeatW, repeatH = 2.2) {
    const matInst = mats.bathWall.clone();
    const mesh = makeBox(w, H, d, matInst, false, true);
    mesh.position.set(x, H / 2, z);
    scene.add(mesh);
    bathWallRefs.push({ mesh, repeatW, repeatH });
  }

  // 主衛浴（x: 5.64..8.14, z: 3.23..4.63）
  addTileWall(5.646, 3.93, 0.008, 1.38, 1.4); // 西牆
  addTileWall(8.134, 3.93, 0.008, 1.38, 1.4); // 東牆（花灑背牆）
  addTileWall(6.89, 4.624, 2.48, 0.008, 2.4); // 南牆（洗手台與馬桶背牆）
  addTileWall(7.29, 3.236, 1.68, 0.008, 1.7); // 北牆右段（避開主衛浴門 x: 5.69..6.44）

  // 次衛浴（x: 5.64..7.26 有效室內, z: 4.78..6.08）
  addTileWall(6.45, 4.786, 1.60, 0.008, 1.6); // 北牆（洗手台與馬桶背牆）
  addTileWall(6.45, 6.074, 1.60, 0.008, 1.6); // 南牆
  addTileWall(7.254, 5.43, 0.008, 1.28, 1.3); // 東側管道間牆面
  addTileWall(5.646, 5.03, 0.008, 0.48, 0.5); // 西牆上段（避開次衛門 z: 5.28..6.03）
}

/**
 * 當代設計師藝術掛畫（客廳沙發背牆 + 主臥床頭主牆，畫作隨 3 種裝潢風格聯動更換！）
 */
function buildWallArtworks() {
  function createFramedArt(w, h, artMat) {
    const g = new THREE.Group();
    const frameThick = 0.024;
    const frameDepth = 0.028;

    const back = makeBox(w + frameThick * 2, h + frameThick * 2, frameDepth, mats.accentMetal, true, true);
    const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artMat);
    canvasMesh.position.z = frameDepth / 2 + 0.002;
    g.add(back, canvasMesh);
    return g;
  }

  // 客廳沙發背牆掛畫（緊貼 x = 2.54 朝 +X）
  const artLiving = createFramedArt(1.08, 0.72, mats.artLivingMat);
  artLiving.rotation.y = Math.PI / 2;
  artLiving.position.set(2.556, 1.56, 4.72);
  scene.add(artLiving);
  dynamicStyleMeshes.artLiving = artLiving;

  // 主臥床頭牆掛畫（緊貼東外牆 x = 8.14 朝 -X）
  const artMaster = createFramedArt(0.96, 0.64, mats.artMasterMat);
  artMaster.rotation.y = -Math.PI / 2;
  artMaster.position.set(8.124, 1.66, 1.21);
  scene.add(artMaster);
  dynamicStyleMeshes.artMaster = artMaster;
}

// =========================================================
// 6. 建構全屋 7 扇可開關門片（新增立體門框套線與精品門把！）
// =========================================================
function buildDoors(fp) {
  fp.doors.forEach((d) => {
    const baseRotY = Math.atan2(-d.closedDir.z, d.closedDir.x);

    // 1. 精緻立體門框套線（精準置中於 wallCenter 騎跨牆厚，淋浴玻璃門除外）
    if (d.style !== 'shower_glass') {
      const frameGrp = new THREE.Group();
      const wc = d.wallCenter || {
        x: d.hinge.x + d.closedDir.x * (d.width / 2),
        z: d.hinge.z + d.closedDir.z * (d.width / 2),
      };
      frameGrp.position.set(wc.x, 0, wc.z);
      frameGrp.rotation.y = baseRotY;

      const fMat = d.style === 'glass_frame' ? mats.windowFrame : mats.doorWood;
      const jambD = d.style === 'entry_wood' ? 0.185 : 0.165;
      const jambT = 0.026;

      const leftJamb = makeBox(jambT, d.height + 0.02, jambD, fMat, false, true);
      leftJamb.position.set(-d.width / 2 - jambT / 2 + 0.006, d.height / 2, 0);
      const rightJamb = makeBox(jambT, d.height + 0.02, jambD, fMat, false, true);
      rightJamb.position.set(d.width / 2 + jambT / 2 - 0.006, d.height / 2, 0);
      const headJamb = makeBox(d.width + jambT * 2, jambT, jambD, fMat, false, true);
      headJamb.position.set(0, d.height + jambT / 2 - 0.006, 0);
      frameGrp.add(leftJamb, rightJamb, headJamb);
      scene.add(frameGrp);
    }

    // 2. 可旋轉門扇
    const pivot = new THREE.Group();
    pivot.position.set(d.hinge.x, 0, d.hinge.z);
    pivot.rotation.y = baseRotY;

    let leafMat = mats.doorWood;
    if (d.style === 'entry_wood') leafMat = mats.entryWood;
    else if (d.style === 'shower_glass') leafMat = mats.glassShower;

    const leafGroup = new THREE.Group();

    if (d.style === 'glass_frame') {
      const frameBorder = 0.068;
      const leftStile = makeBox(frameBorder, d.height, d.thickness, mats.windowFrame);
      leftStile.position.set(frameBorder / 2, d.height / 2, 0);
      const rightStile = makeBox(frameBorder, d.height, d.thickness, mats.windowFrame);
      rightStile.position.set(d.width - frameBorder / 2, d.height / 2, 0);
      const topRail = makeBox(d.width, frameBorder, d.thickness, mats.windowFrame);
      topRail.position.set(d.width / 2, d.height - frameBorder / 2, 0);
      const botRail = makeBox(d.width, 0.26, d.thickness, mats.windowFrame);
      botRail.position.set(d.width / 2, 0.13, 0);
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(d.width - frameBorder * 2, d.height - 0.26 - frameBorder, 0.012),
        mats.glassWindow
      );
      glassPane.position.set(d.width / 2, 0.26 + (d.height - 0.26 - frameBorder) / 2, 0);
      leafGroup.add(leftStile, rightStile, topRail, botRail, glassPane);
    } else if (d.style === 'shower_glass') {
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(d.width - 0.01, d.height, d.thickness),
        mats.glassShower
      );
      glassPane.position.set(d.width / 2, d.height / 2, 0);
      // 精緻玻璃五金鉸鏈
      [0.35, 1.65].forEach((hy) => {
        const hingeClamp = makeBox(0.055, 0.075, 0.028, mats.faucetMetal, false, false);
        hingeClamp.position.set(0.028, hy, 0);
        leafGroup.add(hingeClamp);
      });
      leafGroup.add(glassPane);
    } else {
      const panel = makeRoundBox(d.width - 0.01, d.height - 0.01, d.thickness, 0.006, leafMat, 2, true, true);
      panel.position.set(d.width / 2, d.height / 2, 0);
      leafGroup.add(panel);

      // 現代感極簡金屬線條裝飾（雙面）
      [-1, 1].forEach((side) => {
        const zOff = side * (d.thickness / 2 + 0.002);
        const line1 = makeBox(0.008, d.height - 0.18, 0.004, mats.accentMetal, false, false);
        line1.position.set(d.width * 0.22, d.height / 2, zOff);
        const line2 = makeBox(0.008, d.height - 0.18, 0.004, mats.accentMetal, false, false);
        line2.position.set(d.width * 0.78, d.height / 2, zOff);
        leafGroup.add(line1, line2);
      });
    }

    // 雙面設計師門把手＋鎖座
    const handleMat = d.style === 'shower_glass' ? mats.faucetMetal : mats.accentMetal;
    const handleX = d.width - 0.105;
    const handleY = 1.02;
    [-1, 1].forEach((side) => {
      if (d.style === 'shower_glass') {
        const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.28, 14), handleMat);
        pull.position.set(handleX, handleY, side * 0.036);
        leafGroup.add(pull);
      } else {
        const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 18), handleMat);
        rose.rotation.x = Math.PI / 2;
        rose.position.set(handleX, handleY, side * (d.thickness / 2 + 0.004));
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.044, 12), handleMat);
        stem.rotation.x = Math.PI / 2;
        stem.position.set(handleX, handleY, side * (d.thickness / 2 + 0.022));
        const grip = makeRoundBox(0.125, 0.018, 0.016, 0.006, handleMat, 2, false, false);
        grip.position.set(handleX - 0.048, handleY, side * (d.thickness / 2 + 0.046));
        leafGroup.add(rose, stem, grip);
      }
    });

    pivot.add(leafGroup);
    scene.add(pivot);

    const endX = d.hinge.x + d.closedDir.x * d.width;
    const endZ = d.hinge.z + d.closedDir.z * d.width;
    const pad = 0.06;
    const closedBox = {
      minX: Math.min(d.hinge.x, endX) - (Math.abs(d.closedDir.z) > 0.5 ? pad : 0),
      maxX: Math.max(d.hinge.x, endX) + (Math.abs(d.closedDir.z) > 0.5 ? pad : 0),
      minZ: Math.min(d.hinge.z, endZ) - (Math.abs(d.closedDir.x) > 0.5 ? pad : 0),
      maxZ: Math.max(d.hinge.z, endZ) + (Math.abs(d.closedDir.x) > 0.5 ? pad : 0),
    };

    const entity = {
      id: d.id,
      name: d.name,
      pivot,
      baseRotY,
      openRad: THREE.MathUtils.degToRad(d.openAngleDeg * d.openSign),
      isOpen: false,
      progress: 0,
      closedBox,
    };
    doorEntities.push(entity);

    registerInteractable(leafGroup, {
      type: 'door',
      getPrompt: () => (entity.isOpen ? `關閉${entity.name}` : `打開${entity.name}`),
      action: () => {
        entity.isOpen = !entity.isOpen;
        showToast(entity.isOpen ? `已打開${entity.name}` : `已關閉${entity.name}`);
      },
    });
  });
}

// =========================================================
// 7. 水流粒子工廠
// =========================================================
function createWaterStream(originPos, spread = 0.015, dropHeight = 0.35, count = 52) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    phases[i] = Math.random();
    positions[i * 3] = originPos.x + (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = originPos.y - phases[i] * dropHeight;
    positions[i * 3 + 2] = originPos.z + (Math.random() - 0.5) * spread;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xd4f0ff,
    size: spread > 0.05 ? 0.026 : 0.016,
    transparent: true,
    opacity: 0.78,
  });

  const points = new THREE.Points(geo, mat);
  points.visible = false;
  scene.add(points);

  let active = false;
  animatedUpdaters.push((dt) => {
    points.visible = active;
    if (!active) return;
    const arr = geo.attributes.position.array;
    const speed = dropHeight > 1.0 ? 1.85 : 2.6;
    for (let i = 0; i < count; i++) {
      phases[i] = (phases[i] + dt * speed) % 1;
      const p = phases[i];
      arr[i * 3] = originPos.x + Math.sin(i * 17.3) * spread * (0.4 + p * 0.9);
      arr[i * 3 + 1] = originPos.y - p * dropHeight;
      arr[i * 3 + 2] = originPos.z + Math.cos(i * 11.7) * spread * (0.4 + p * 0.9);
    }
    geo.attributes.position.needsUpdate = true;
  });

  return {
    toggle() {
      active = !active;
      return active;
    },
    isActive() {
      return active;
    },
  };
}

// =========================================================
// 8. 建構 2026 精細圓角家具、軟裝細節與全屋可互動家電
// =========================================================
function buildFurniture(fp) {
  fp.furniture.forEach((f) => {
    const cx = f.x + (f.w || 0) / 2;
    const cz = f.z + (f.d || 0) / 2;

    if (f.collidable) {
      const shrink = f.type === 'chair' ? 0.08 : 0.0;
      addCollider(
        f.x + shrink,
        f.x + f.w - shrink,
        f.z + shrink,
        f.z + f.d - shrink,
        `fur:${f.id}`
      );
    }

    if (f.sittable && f.sitPos) {
      sittableTargets.push({
        id: f.id,
        name: f.name,
        center: new THREE.Vector3(cx, 0.6, cz),
        sitPos: new THREE.Vector3(f.sitPos.x, f.sitPos.y, f.sitPos.z),
        lookAt: new THREE.Vector3(f.sitPos.lookAt.x, f.sitPos.lookAt.y, f.sitPos.lookAt.z),
      });
    }

    switch (f.type) {
      case 'sofa': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.22);

        // 纖細金屬／木質腳架
        [
          [-f.w / 2 + 0.09, -f.d / 2 + 0.09],
          [f.w / 2 - 0.09, -f.d / 2 + 0.09],
          [-f.w / 2 + 0.09, f.d / 2 - 0.09],
          [f.w / 2 - 0.09, f.d / 2 - 0.09],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, 0.11, 12), mats.accentMetal);
          leg.position.set(lx, 0.055, lz);
          leg.castShadow = true;
          g.add(leg);
        });

        // 圓角底座框架
        const base = makeRoundBox(f.w - 0.04, 0.12, f.d - 0.04, 0.03, mats.woodSecondary, 3);
        base.position.y = 0.165;
        g.add(base);

        // 三片獨立蓬鬆圓角坐墊（告別單一大方塊！）
        const innerD = f.d - 0.24;
        const cushionD = innerD / 3 - 0.012;
        for (let i = 0; i < 3; i++) {
          const czOff = -innerD / 2 + (i + 0.5) * (innerD / 3);
          const seatCush = makeRoundBox(f.w - 0.15, 0.175, cushionD, 0.055, mats.sofaFabric, 4);
          seatCush.position.set(0.055, 0.305, czOff);
          g.add(seatCush);

          // 獨立斜傾軟靠墊
          const backCush = makeRoundBox(0.18, 0.38, cushionD - 0.01, 0.06, mats.sofaFabric, 4);
          backCush.position.set(-f.w / 2 + 0.20, 0.56, czOff);
          backCush.rotation.z = 0.14;
          g.add(backCush);
        }

        // 外框靠背與雙側圓角扶手
        const backFrame = makeRoundBox(0.14, 0.58, f.d - 0.04, 0.04, mats.sofaFabric, 3);
        backFrame.position.set(-f.w / 2 + 0.08, 0.49, 0);
        g.add(backFrame);

        [-1, 1].forEach((side) => {
          const arm = makeRoundBox(f.w - 0.04, 0.38, 0.12, 0.045, mats.sofaFabric, 3);
          arm.position.set(0, 0.40, side * (f.d / 2 - 0.06));
          g.add(arm);
        });

        // 三顆質感跳色靠枕（隨風格變色）
        const pil1 = makeRoundBox(0.11, 0.31, 0.33, 0.045, mats.pillowAccent1, 3);
        pil1.position.set(-0.08, 0.51, -0.52);
        pil1.rotation.set(0.08, 0.22, -0.26);
        const pil2 = makeRoundBox(0.10, 0.28, 0.30, 0.042, mats.pillowAccent2, 3);
        pil2.position.set(-0.07, 0.49, 0.50);
        pil2.rotation.set(-0.1, -0.24, -0.24);
        const pil3 = makeRoundBox(0.10, 0.26, 0.28, 0.04, mats.pillowAccent3, 3);
        pil3.position.set(-0.09, 0.49, 0.24);
        pil3.rotation.set(0.06, -0.1, -0.28);
        g.add(pil1, pil2, pil3);

        scene.add(g);
        break;
      }

      case 'rug': {
        const rug = makeRoundBox(f.w, f.h, f.d, 0.005, mats.rugFabric, 2, false, true);
        rug.position.set(cx, f.h / 2 + 0.002, cz);
        scene.add(rug);
        break;
      }

      case 'coffee_table': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.16);

        const r = f.w / 2;
        const topMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.985, 0.032, 48), mats.quartz);
        topMesh.position.y = f.h - 0.016;
        topMesh.castShadow = true;
        topMesh.receiveShadow = true;
        dynamicStyleMeshes.coffeeTop = topMesh;
        g.add(topMesh);

        // 下層金屬環形底座＋三支纖細斜腳
        const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.58, 0.010, 12, 36), mats.accentMetal);
        lowerRing.rotation.x = Math.PI / 2;
        lowerRing.position.y = 0.07;
        g.add(lowerRing);

        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.4;
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, f.h - 0.025, 14), mats.accentMetal);
          leg.position.set(Math.cos(a) * (r * 0.58), (f.h - 0.025) / 2, Math.sin(a) * (r * 0.58));
          leg.castShadow = true;
          g.add(leg);
        }

        // 茶几精品軟裝：兩本精裝建築雜誌 + 石材托盤 + 手工陶瓷杯
        const book1 = makeRoundBox(0.24, 0.020, 0.17, 0.003, mats.pillowAccent2, 1);
        book1.position.set(-0.08, f.h + 0.010, 0.06);
        book1.rotation.y = 0.22;
        const book2 = makeRoundBox(0.20, 0.016, 0.145, 0.003, mats.pillowAccent3, 1);
        book2.position.set(-0.07, f.h + 0.028, 0.05);
        book2.rotation.y = 0.36;
        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.010, 28), mats.woodPrimary);
        tray.position.set(0.12, f.h + 0.005, -0.07);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.075, 22), mats.ceramic);
        cup.position.set(0.10, f.h + 0.046, -0.08);
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.062, 20), mats.potMat);
        candle.position.set(0.16, f.h + 0.04, -0.03);
        g.add(book1, book2, tray, cup, candle);

        scene.add(g);
        break;
      }

      case 'side_cabinet': {
        const g = new THREE.Group();
        g.position.set(cx - 0.022, 0, cz);
        addContactShadow(cx - 0.022, cz, f.w, f.d, 0.10);

        const body = makeRoundBox(f.w, f.h - 0.08, f.d, 0.010, mats.woodPrimary, 2);
        body.position.y = 0.08 + (f.h - 0.08) / 2;
        const plinth = makeBox(f.w - 0.04, 0.08, f.d - 0.04, mats.darkMetal, false, true);
        plinth.position.y = 0.04;
        const topStone = makeRoundBox(f.w + 0.01, 0.022, f.d + 0.01, 0.005, mats.quartz, 2);
        topStone.position.y = f.h;
        // 精緻雕塑陶瓷花瓶
        const vase = new THREE.Mesh(new THREE.LatheGeometry([
          new THREE.Vector2(0.048, 0),
          new THREE.Vector2(0.068, 0.06),
          new THREE.Vector2(0.056, 0.14),
          new THREE.Vector2(0.032, 0.21),
          new THREE.Vector2(0.038, 0.23),
        ], 24), mats.ceramic);
        vase.position.set(0, f.h + 0.011, 0);
        vase.castShadow = true;
        g.add(body, plinth, topStone, vase);
        scene.add(g);
        break;
      }

      case 'tv_console': {
        const g = new THREE.Group();
        g.position.set(cx - 0.022, 0, cz);
        addContactShadow(cx - 0.022, cz, f.w, f.d, 0.16);

        // 懸浮感現代電視櫃（圓角櫃體 + 石材檯面 + 三抽門縫與金屬拉手）
        const body = makeRoundBox(f.w, f.h - 0.12, f.d, 0.012, mats.woodSecondary, 2);
        body.position.y = 0.10 + (f.h - 0.12) / 2;
        const topStone = makeRoundBox(f.w + 0.008, 0.022, f.d + 0.008, 0.005, mats.quartz, 2);
        topStone.position.y = f.h - 0.01;
        g.add(body, topStone);

        // 三抽分割線與金屬細長把手（面對 -X 客廳側）
        [-0.5, 0, 0.5].forEach((dz) => {
          const pull = makeBox(0.012, 0.012, 0.16, mats.accentMetal, false, false);
          pull.position.set(-f.w / 2 - 0.006, f.h - 0.075, dz);
          g.add(pull);
        });
        [-0.25, 0.25].forEach((dz) => {
          const seam = makeBox(0.006, f.h - 0.14, 0.006, mats.darkMetal, false, false);
          seam.position.set(-f.w / 2 - 0.002, 0.10 + (f.h - 0.12) / 2, dz);
          g.add(seam);
        });

        // 纖細金屬腳
        [
          [-f.w / 2 + 0.05, -f.d / 2 + 0.08],
          [f.w / 2 - 0.05, -f.d / 2 + 0.08],
          [-f.w / 2 + 0.05, f.d / 2 - 0.08],
          [f.w / 2 - 0.05, f.d / 2 - 0.08],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.10, 12), mats.accentMetal);
          leg.position.set(lx, 0.05, lz);
          g.add(leg);
        });

        // 聲霸 Soundbar 擺在電視櫃上
        const soundbar = makeRoundBox(0.085, 0.058, 0.88, 0.016, mats.darkMetal, 2);
        soundbar.position.set(-0.04, f.h + 0.030, 0);
        g.add(soundbar);

        scene.add(g);
        break;
      }

      case 'tv': {
        tvScreenCtrl = createDynamicTVScreen();
        const tvGroup = new THREE.Group();
        tvGroup.position.set(f.x, f.y, f.z);

        // 超薄 OLED 窄邊框電視
        const bezel = makeRoundBox(0.026, 0.71, 1.24, 0.006, mats.darkMetal, 2, true, false);
        const screenMat = new THREE.MeshPhysicalMaterial({
          map: tvScreenCtrl.texture,
          emissiveMap: tvScreenCtrl.texture,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.78,
          roughness: 0.08,
          metalness: 0.08,
          clearcoat: 0.85,
          clearcoatRoughness: 0.06,
        });
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.69), screenMat);
        screenMesh.rotation.y = -Math.PI / 2;
        screenMesh.position.x = -0.0145;

        const tvGlow = new THREE.PointLight(0xa6ccf2, 0.38, 4.0, 2);
        tvGlow.position.set(-0.38, 0, 0);

        // 電視機背後氛圍背光燈框（照亮石材電視牆立體感）
        const tvBackLed = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.62, 1.14), mats.coveLed);
        tvBackLed.position.x = 0.016;

        tvGroup.add(bezel, screenMesh, tvBackLed, tvGlow);
        scene.add(tvGroup);

        tvEntity = {
          group: tvGroup,
          bezel,
          screenMesh,
          tvBackLed,
          screenMat,
          tvGlow,
          availableInches: f.availableInches || [55, 65, 75],
        };

        animatedUpdaters.push((_dt, elapsed) => {
          tvScreenCtrl.render(elapsed);
        });

        registerInteractable(tvGroup, {
          type: 'tv',
          getPrompt: () => (state.tvOn ? '關閉客廳電視（或按 T 切換尺寸）' : '開啟客廳電視（或按 T 切換尺寸）'),
          action: () => toggleTVPower(),
        });
        interactRegistry.tv = {
          id: 'tv',
          pos: { x: f.x, z: f.z },
          range: 2.8,
          reachY: 1.15,
          isOn: () => state.tvOn,
          setOn: (val, silent = false) => setTVPower(val, silent),
          getPrompt: () => (state.tvOn ? '關閉客廳電視' : '開啟客廳電視'),
          action: () => toggleTVPower(),
        };
        break;
      }

      case 'dining_table': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.20);

        // 圓潤倒角大板餐桌（現代/輕奢為岩板大理石面，侘寂為原木面）
        const top = makeRoundBox(f.w, 0.036, f.d, 0.014, mats.quartz, 3);
        top.position.y = f.h - 0.018;
        dynamicStyleMeshes.diningTop = top;
        g.add(top);

        // 現代建築感斜撐腳架
        const apron = makeBox(f.w - 0.14, 0.045, f.d - 0.16, mats.woodSecondary, false, true);
        apron.position.y = f.h - 0.055;
        g.add(apron);

        [
          [-f.w / 2 + 0.07, -f.d / 2 + 0.08],
          [f.w / 2 - 0.07, -f.d / 2 + 0.08],
          [-f.w / 2 + 0.07, f.d / 2 - 0.08],
          [f.w / 2 - 0.07, f.d / 2 - 0.08],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.016, f.h - 0.04, 16),
            mats.woodSecondary
          );
          leg.position.set(lx, (f.h - 0.04) / 2, lz);
          leg.castShadow = true;
          g.add(leg);
        });

        // 餐桌中心雕塑花瓶＋立體尤加利綠植枝葉＋餐盤
        const vase = new THREE.Mesh(
          new THREE.LatheGeometry([
            new THREE.Vector2(0.042, 0),
            new THREE.Vector2(0.062, 0.06),
            new THREE.Vector2(0.048, 0.14),
            new THREE.Vector2(0.024, 0.21),
          ], 24),
          mats.ceramic
        );
        vase.position.set(0, f.h, 0);
        vase.castShadow = true;
        g.add(vase);

        for (let b = 0; b < 5; b++) {
          const ang = (b / 5) * Math.PI * 2;
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.26, 6), mats.leafDark);
          stem.position.set(Math.cos(ang) * 0.025, f.h + 0.24, Math.sin(ang) * 0.025);
          stem.rotation.set(Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35);
          g.add(stem);

          const lf = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), mats.leafGreen);
          lf.scale.set(0.85, 1.35, 1);
          lf.position.set(Math.cos(ang) * 0.075, f.h + 0.34 + (b % 2) * 0.03, Math.sin(ang) * 0.075);
          lf.rotation.set(0.6, ang, 0.2);
          g.add(lf);
        }

        scene.add(g);
        break;
      }

      case 'chair': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, 0.42, 0.42, 0.08);
        if (f.facing === '+x') g.rotation.y = Math.PI / 2;
        else if (f.facing === '-x') g.rotation.y = -Math.PI / 2;
        else if (f.facing === '-z') g.rotation.y = Math.PI;

        // 設計師軟包圓角座墊＋弧形包裹靠背
        const seat = makeRoundBox(0.39, 0.048, 0.39, 0.018, mats.sofaFabric, 3);
        seat.position.y = 0.445;
        const back = makeRoundBox(0.38, 0.24, 0.042, 0.018, mats.sofaFabric, 3);
        back.position.set(0, 0.68, -0.175);
        back.rotation.x = -0.1;
        g.add(seat, back);

        // 後側雙支架連至靠背
        [-0.14, 0.14].forEach((lx) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.30, 10), mats.woodSecondary);
          post.position.set(lx, 0.56, -0.165);
          post.rotation.x = -0.08;
          g.add(post);
        });

        [
          [-0.16, -0.16],
          [0.16, -0.16],
          [-0.16, 0.16],
          [0.16, 0.16],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.010, 0.43, 12), mats.woodSecondary);
          leg.position.set(lx, 0.215, lz);
          leg.castShadow = true;
          g.add(leg);
        });
        scene.add(g);
        break;
      }

      case 'fridge': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.12);
        const isEastFacing = f.facing === '+x';
        const bodyW = isEastFacing ? f.d : f.w;
        const bodyD = isEastFacing ? f.w : f.d;
        if (isEastFacing) g.rotation.y = Math.PI / 2;

        const backWall = makeBox(bodyW, f.h, 0.06, mats.fridgeMetal);
        backWall.position.set(0, f.h / 2, -bodyD / 2 + 0.03);
        const leftWall = makeBox(0.05, f.h, bodyD - 0.06, mats.fridgeMetal);
        leftWall.position.set(-bodyW / 2 + 0.025, f.h / 2, -0.03);
        const rightWall = makeBox(0.05, f.h, bodyD - 0.06, mats.fridgeMetal);
        rightWall.position.set(bodyW / 2 - 0.025, f.h / 2, -0.03);
        const topCap = makeBox(bodyW, 0.05, bodyD - 0.06, mats.fridgeMetal);
        topCap.position.set(0, f.h - 0.025, -0.03);
        const freezerBox = makeRoundBox(bodyW, 0.62, bodyD, 0.014, mats.fridgeMetal, 2);
        freezerBox.position.set(0, 0.31, 0);
        g.add(backWall, leftWall, rightWall, topCap, freezerBox);

        const innerBack = makeBox(bodyW - 0.11, f.h - 0.68, 0.02, mats.applianceWhite, false, false);
        innerBack.position.set(0, 0.62 + (f.h - 0.68) / 2, -bodyD / 2 + 0.07);
        g.add(innerBack);

        [0.92, 1.24, 1.54].forEach((sy) => {
          const shelf = makeBox(bodyW - 0.11, 0.014, bodyD - 0.16, mats.glassWindow, false, false);
          shelf.position.set(0, sy, -0.03);
          g.add(shelf);
        });

        // 內部瓶罐食材
        const milk = makeRoundBox(0.075, 0.20, 0.075, 0.008, mats.applianceWhite, 2);
        milk.position.set(-0.14, 1.03, 0.04);
        const juice = new THREE.Mesh(
          new THREE.CylinderGeometry(0.038, 0.038, 0.21, 16),
          new THREE.MeshPhysicalMaterial({ color: 0xea9132, roughness: 0.2, clearcoat: 0.6 })
        );
        juice.position.set(0.08, 1.03, 0.02);
        const greenBottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.034, 0.034, 0.22, 16),
          new THREE.MeshPhysicalMaterial({ color: 0x3b8a52, roughness: 0.18, clearcoat: 0.7 })
        );
        greenBottle.position.set(-0.04, 1.35, -0.02);
        g.add(milk, juice, greenBottle);

        const fridgeLight = new THREE.PointLight(0xeef6ff, 0, 2.5, 2);
        fridgeLight.position.set(0, 1.66, 0.08);
        g.add(fridgeLight);

        const doorPivot = new THREE.Group();
        const doorH = f.h - 0.64;
        if (isEastFacing) {
          doorPivot.position.set(bodyW / 2, 0.63, bodyD / 2 - 0.03);
          const doorMesh = makeRoundBox(bodyW, doorH, 0.058, 0.014, mats.fridgeMetal, 2);
          doorMesh.position.set(-bodyW / 2, doorH / 2, 0);
          const handle = makeRoundBox(0.018, 0.44, 0.032, 0.006, mats.accentMetal, 2);
          handle.position.set(-bodyW + 0.055, doorH * 0.42, 0.044);
          doorPivot.add(doorMesh, handle);
        } else {
          doorPivot.position.set(-bodyW / 2, 0.63, bodyD / 2 - 0.03);
          const doorMesh = makeRoundBox(bodyW, doorH, 0.058, 0.014, mats.fridgeMetal, 2);
          doorMesh.position.set(bodyW / 2, doorH / 2, 0);
          const handle = makeRoundBox(0.018, 0.44, 0.032, 0.006, mats.accentMetal, 2);
          handle.position.set(bodyW - 0.055, doorH * 0.42, 0.044);
          doorPivot.add(doorMesh, handle);
        }
        g.add(doorPivot);
        scene.add(g);

        let fridgeOpen = false;
        let fridgeProg = 0;
        animatedUpdaters.push((dt) => {
          const target = fridgeOpen ? 1 : 0;
          fridgeProg += (target - fridgeProg) * Math.min(1, dt * 8);
          doorPivot.rotation.y = (isEastFacing ? 1 : -1) * fridgeProg * THREE.MathUtils.degToRad(86);
          fridgeLight.intensity = fridgeProg * 1.6;
        });

        const setFridgeOpen = (open, silent = false) => {
          fridgeOpen = open;
          if (!silent) {
            showToast(fridgeOpen ? '已打開冰箱，內部照明亮起' : '已關閉冰箱門');
          }
        };
        registerInteractable(doorPivot, {
          type: 'fridge',
          getPrompt: () => (fridgeOpen ? '關閉冰箱門' : '打開雙門冰箱（內部亮燈）'),
          action: () => setFridgeOpen(!fridgeOpen),
        });
        interactRegistry.fridge = {
          id: 'fridge',
          pos: { x: cx, z: cz },
          range: 1.65,
          reachY: 1.24,
          isOpen: () => fridgeOpen,
          setOpen: setFridgeOpen,
          getPrompt: () => (fridgeOpen ? '關閉冰箱門' : '打開雙門冰箱'),
          action: () => setFridgeOpen(!fridgeOpen),
        };
        break;
      }

      case 'kitchen_counter': {
        const g = new THREE.Group();
        addContactShadow(cx, cz, f.w, f.d, 0.14);

        // 下櫃踢腳＋櫃體＋精緻倒角石英石檯面
        const baseCab = makeRoundBox(f.w - 0.03, f.h - 0.12, f.d, 0.008, mats.woodSecondary, 2);
        baseCab.position.set(cx + 0.015, 0.08 + (f.h - 0.12) / 2, cz);
        const kick = makeBox(f.w - 0.09, 0.08, f.d - 0.02, mats.darkMetal, false, true);
        kick.position.set(cx + 0.04, 0.04, cz);
        const counterTop = makeRoundBox(f.w, 0.042, f.d, 0.008, mats.quartz, 2);
        counterTop.position.set(cx, f.h - 0.021, cz);
        g.add(baseCab, kick, counterTop);

        // 下櫃門縫與拉手
        for (let i = 0; i < 4; i++) {
          const dz = f.z + (i + 0.5) * (f.d / 4);
          const pull = makeBox(0.012, 0.012, 0.18, mats.accentMetal, false, false);
          pull.position.set(f.x + 0.022, f.h - 0.10, dz);
          g.add(pull);
        }

        // 廚房防濺板磁磚（Backsplash，緊貼東側牆面 x = 5.515）
        const backsplash = makeBox(0.010, 0.74, f.d, mats.kitchenBacksplash, false, true);
        backsplash.position.set(f.x + f.w - 0.006, f.h + 0.37, cz);
        g.add(backsplash);

        // 上方極簡吊櫃＋隱藏抽油煙機＋吊櫃下方 LED 工作燈帶！
        const wallCab = makeRoundBox(0.35, 0.80, f.d, 0.008, mats.cabinetUpper, 2);
        wallCab.position.set(f.x + f.w - 0.175, 2.00, cz);
        const hood = makeRoundBox(0.46, 0.11, 0.78, 0.012, mats.fridgeMetal, 2);
        hood.position.set(f.x + f.w - 0.24, 1.56, f.stoveZ);
        const underLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, f.d - 0.12), mats.coveLed);
        underLed.position.set(f.x + f.w - 0.28, 1.596, cz);
        g.add(wallCab, hood, underLed);

        const kitchenTaskLight = new THREE.PointLight(0xfff1dc, 0.5, 2.6, 2);
        kitchenTaskLight.position.set(f.x + f.w - 0.32, 1.48, cz);
        g.add(kitchenTaskLight);
        accentCoveLights.push({ light: kitchenTaskLight, baseIntensity: 0.55 });

        // 檯面精裝細節：膠囊咖啡機與木砧板
        const coffeeMaker = makeRoundBox(0.18, 0.24, 0.14, 0.014, mats.darkMetal, 2);
        coffeeMaker.position.set(cx + 0.12, f.h + 0.12, f.z + 1.06);
        const board = makeRoundBox(0.22, 0.018, 0.32, 0.006, mats.woodPrimary, 2);
        board.position.set(cx - 0.04, f.h + 0.009, f.z + 1.06);
        g.add(coffeeMaker, board);

        // === 雙口黑晶玻璃瓦斯爐 ===
        const stoveGroup = new THREE.Group();
        stoveGroup.position.set(cx - 0.02, f.h + 0.008, f.stoveZ);
        const stoveGlassMat = new THREE.MeshPhysicalMaterial({
          color: 0x16181c,
          roughness: 0.08,
          metalness: 0.15,
          clearcoat: 0.9,
        });
        const stovePlate = makeRoundBox(0.46, 0.018, 0.68, 0.006, stoveGlassMat, 2);
        stoveGroup.add(stovePlate);

        const flames = [];
        [-0.17, 0.17].forEach((bz) => {
          const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.022, 24), mats.darkMetal);
          burner.position.set(0, 0.016, bz);
          stoveGroup.add(burner);

          const flameMat = new THREE.MeshBasicMaterial({
            color: 0x5ab8ff,
            transparent: true,
            opacity: 0.92,
          });
          const flameRing = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.016, 10, 24), flameMat);
          flameRing.rotation.x = Math.PI / 2;
          flameRing.position.set(0, 0.034, bz);
          flameRing.visible = false;
          stoveGroup.add(flameRing);
          flames.push(flameRing);
        });

        const stoveGlow = new THREE.PointLight(0xff8e3c, 0, 2.4, 2);
        stoveGlow.position.set(-0.08, 0.15, 0);
        stoveGroup.add(stoveGlow);
        g.add(stoveGroup);

        let stoveOn = false;
        animatedUpdaters.push((_dt, elapsed) => {
          flames.forEach((fl, idx) => {
            fl.visible = stoveOn;
            if (stoveOn) {
              const s = 0.92 + Math.sin(elapsed * 22 + idx * 2) * 0.12;
              fl.scale.set(s, s, 1 + Math.sin(elapsed * 30) * 0.25);
            }
          });
          stoveGlow.intensity = stoveOn ? 1.25 + Math.sin(elapsed * 18) * 0.18 : 0;
        });

        const setStoveOn = (on, silent = false) => {
          stoveOn = on;
          if (!silent) {
            showToast(stoveOn ? '雙口瓦斯爐已點火' : '已關閉瓦斯爐火源');
          }
        };
        registerInteractable(stoveGroup, {
          type: 'stove',
          getPrompt: () => (stoveOn ? '關閉雙口瓦斯爐' : '點燃雙口瓦斯爐'),
          action: () => setStoveOn(!stoveOn),
        });
        interactRegistry.stove = {
          id: 'stove',
          pos: { x: cx - 0.02, z: f.stoveZ },
          range: 1.45,
          reachY: 0.92,
          isOn: () => stoveOn,
          setOn: setStoveOn,
          getPrompt: () => (stoveOn ? '關閉雙口瓦斯爐' : '點燃雙口瓦斯爐'),
          action: () => setStoveOn(!stoveOn),
        };

        // === 不鏽鋼水槽＋現代高弧鵝頸水龍頭 ===
        const sinkGroup = new THREE.Group();
        sinkGroup.position.set(cx - 0.02, f.h, f.sinkZ);
        const basin = makeRoundBox(0.44, 0.022, 0.58, 0.008, mats.fridgeMetal, 2, false, true);
        basin.position.y = 0.004;
        const basinInner = makeRoundBox(0.38, 0.024, 0.50, 0.008, mats.darkMetal, 2, false, true);
        basinInner.position.y = 0.006;

        const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.28, 16), mats.faucetMetal);
        fStem.position.set(0.24, 0.14, 0);
        const fNeck = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.013, 12, 20, Math.PI), mats.faucetMetal);
        fNeck.position.set(0.16, 0.28, 0);
        sinkGroup.add(basin, basinInner, fStem, fNeck);
        g.add(sinkGroup);

        const kitchenWater = createWaterStream(
          new THREE.Vector3(cx - 0.02 + 0.08, f.h + 0.27, f.sinkZ),
          0.012,
          0.26,
          42
        );
        const setKitchenWater = (on, silent = false) => {
          if (kitchenWater.isActive() !== on) kitchenWater.toggle();
          if (!silent) showToast(on ? '廚房水槽已出水' : '已關閉廚房水龍頭');
        };
        registerInteractable(sinkGroup, {
          type: 'faucet',
          getPrompt: () => (kitchenWater.isActive() ? '關閉廚房水槽水龍頭' : '開啟廚房水槽水龍頭'),
          action: () => setKitchenWater(!kitchenWater.isActive()),
        });
        interactRegistry.kitchen_sink = {
          id: 'kitchen_sink',
          pos: { x: cx - 0.02, z: f.sinkZ },
          range: 1.45,
          reachY: 0.96,
          isOn: () => kitchenWater.isActive(),
          setOn: setKitchenWater,
          getPrompt: () => (kitchenWater.isActive() ? '關閉廚房水槽水龍頭' : '開啟廚房水槽水龍頭'),
          action: () => setKitchenWater(!kitchenWater.isActive()),
        };

        scene.add(g);
        break;
      }

      case 'bed_double':
      case 'bed_single': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.20);
        const isMaster = f.type === 'bed_double';
        const headSign = f.facing === '+x' ? -1 : 1;

        // 精細床框底座（圓角軟包／原木感）
        const frame = makeRoundBox(f.w, 0.23, f.d, 0.025, mats.woodPrimary, 3);
        frame.position.y = 0.155;
        g.add(frame);

        // 軟包大圓角分格床頭板
        const hb = makeRoundBox(0.10, 1.02, f.d + 0.06, 0.032, mats.headboard, 4);
        hb.position.set(headSign * (f.w / 2 - 0.045), 0.52, 0);
        g.add(hb);

        // 飽滿獨立筒圓角床墊
        const mattress = makeRoundBox(f.w - 0.12, 0.23, f.d - 0.06, 0.05, mats.bedSheet, 4);
        mattress.position.set(-headSign * 0.04, 0.365, 0);
        g.add(mattress);

        // 蓬鬆雙層褶皺棉被＋精品床尾針織蓋毯（Bed Runner）
        const quilt = makeRoundBox(f.w * 0.64, 0.09, f.d + 0.01, 0.042, mats.quilt, 4);
        quilt.position.set(-headSign * (f.w * 0.17), 0.485, 0);
        const foldBack = makeRoundBox(0.24, 0.065, f.d + 0.02, 0.03, mats.bedSheet, 3);
        foldBack.position.set(headSign * (f.w * 0.14), 0.495, 0);
        const runner = makeRoundBox(0.36, 0.032, f.d + 0.03, 0.014, mats.bedThrow, 3);
        runner.position.set(-headSign * (f.w * 0.34), 0.525, 0);
        g.add(quilt, foldBack, runner);

        // 蓬鬆立體枕頭（主臥雙層靠枕＋睡枕）
        if (isMaster) {
          [-0.37, 0.37].forEach((pz) => {
            const backPil = makeRoundBox(0.16, 0.34, 0.56, 0.06, mats.pillowAccent2, 4);
            backPil.position.set(headSign * (f.w / 2 - 0.18), 0.62, pz);
            backPil.rotation.z = headSign * 0.22;
            const pil = makeRoundBox(0.34, 0.14, 0.54, 0.06, mats.pillow, 4);
            pil.position.set(headSign * (f.w / 2 - 0.34), 0.535, pz);
            pil.rotation.z = headSign * 0.12;
            g.add(backPil, pil);
          });
        } else {
          const pil = makeRoundBox(0.32, 0.13, 0.52, 0.055, mats.pillow, 4);
          pil.position.set(headSign * (f.w / 2 - 0.28), 0.525, 0);
          pil.rotation.z = headSign * 0.12;
          g.add(pil);
        }

        scene.add(g);
        break;
      }

      case 'nightstand': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.10);

        const body = makeRoundBox(f.w, f.h - 0.10, f.d, 0.014, mats.woodPrimary, 2);
        body.position.y = 0.10 + (f.h - 0.10) / 2;
        const topStone = makeRoundBox(f.w + 0.008, 0.018, f.d + 0.008, 0.005, mats.quartz, 2);
        topStone.position.y = f.h;

        // 精品床頭溫馨檯燈（附真實暖黃光源）
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.13, 20), mats.accentMetal);
        lampBase.position.y = f.h + 0.07;
        const shadeMat = new THREE.MeshStandardMaterial({
          color: 0xfaf2e4,
          emissive: 0xffd596,
          emissiveIntensity: 0.75,
          roughness: 0.72,
          side: THREE.DoubleSide,
        });
        const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.105, 0.14, 24, 1, false), shadeMat);
        lampShade.position.y = f.h + 0.19;

        const lampLight = new THREE.PointLight(0xffd08c, 0.35, 2.2, 2);
        lampLight.position.set(0, f.h + 0.20, 0);
        dynamicStyleMeshes.bedLampShades.push(shadeMat);
        dynamicStyleMeshes.bedLampLights.push(lampLight);

        g.add(body, topStone, lampBase, lampShade, lampLight);
        scene.add(g);
        break;
      }

      case 'wardrobe': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.10);

        const body = makeRoundBox(f.w, f.h, f.d, 0.010, mats.woodPrimary, 2);
        body.position.y = f.h / 2;
        g.add(body);

        // 精品分門縫與長型金屬門把
        const longHoriz = f.w > f.d;
        const doorsCount = 3;
        for (let i = 1; i < doorsCount; i++) {
          const t = -0.5 + i / doorsCount;
          if (longHoriz) {
            const faceZ = f.facing === '-z' ? -f.d / 2 - 0.005 : f.d / 2 + 0.005;
            const seam = makeBox(0.007, f.h - 0.04, 0.008, mats.darkMetal, false, false);
            seam.position.set(t * f.w, f.h / 2, faceZ);
            const pull = makeRoundBox(0.012, 0.56, 0.022, 0.004, mats.accentMetal, 2, false, false);
            pull.position.set(t * f.w - 0.035, 1.18, faceZ + (f.facing === '-z' ? -0.012 : 0.012));
            g.add(seam, pull);
          } else {
            const faceX = f.facing === '+x' ? f.w / 2 + 0.005 : -f.w / 2 - 0.005;
            const seam = makeBox(0.008, f.h - 0.04, 0.007, mats.darkMetal, false, false);
            seam.position.set(faceX, f.h / 2, t * f.d);
            const pull = makeRoundBox(0.022, 0.56, 0.012, 0.004, mats.accentMetal, 2, false, false);
            pull.position.set(faceX + (f.facing === '+x' ? 0.012 : -0.012), 1.18, t * f.d - 0.035);
            g.add(seam, pull);
          }
        }
        scene.add(g);
        break;
      }

      case 'desk': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.12);

        const top = makeRoundBox(f.w, 0.034, f.d, 0.010, mats.woodPrimary, 2);
        top.position.y = f.h - 0.017;
        const sideL = makeRoundBox(f.w - 0.04, f.h - 0.034, 0.032, 0.006, mats.woodSecondary, 2);
        sideL.position.set(0, (f.h - 0.034) / 2, -f.d / 2 + 0.03);
        const sideR = makeRoundBox(f.w - 0.04, f.h - 0.034, 0.032, 0.006, mats.woodSecondary, 2);
        sideR.position.set(0, (f.h - 0.034) / 2, f.d / 2 - 0.03);

        // 鋁合金筆記型電腦（附柔光螢幕）
        const laptopBase = makeRoundBox(0.22, 0.010, 0.32, 0.003, mats.fridgeMetal, 2);
        laptopBase.position.set(-0.04, f.h + 0.005, 0);
        const laptopLid = makeRoundBox(0.008, 0.20, 0.32, 0.003, mats.fridgeMetal, 2);
        laptopLid.position.set(0.065, f.h + 0.10, 0);
        laptopLid.rotation.z = -0.18;
        const laptopGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.30, 0.18),
          new THREE.MeshStandardMaterial({ color: 0x3b6088, emissive: 0x5c8dc4, emissiveIntensity: 0.45 })
        );
        laptopGlow.rotation.y = -Math.PI / 2;
        laptopGlow.rotation.x = 0.18;
        laptopGlow.position.set(0.059, f.h + 0.10, 0);

        g.add(top, sideL, sideR, laptopBase, laptopLid, laptopGlow);
        scene.add(g);
        break;
      }

      case 'washer': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.10);

        const body = makeRoundBox(f.w, f.h, f.d, 0.018, mats.applianceWhite, 3);
        body.position.y = f.h / 2;
        const panel = makeRoundBox(f.w - 0.04, 0.13, 0.022, 0.006, mats.darkMetal, 2);
        panel.position.set(0, f.h - 0.09, f.d / 2 + 0.006);

        const ledMat = new THREE.MeshBasicMaterial({ color: 0xd98a36 });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 12), ledMat);
        led.position.set(0.18, f.h - 0.09, f.d / 2 + 0.02);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 16, 32), mats.fridgeMetal);
        ring.position.set(0, 0.42, f.d / 2 + 0.012);
        const drumPivot = new THREE.Group();
        drumPivot.position.set(0, 0.42, f.d / 2 - 0.008);
        const drumGlass = new THREE.Mesh(new THREE.CircleGeometry(0.17, 28), mats.darkMetal);
        const paddle1 = makeBox(0.28, 0.032, 0.01, mats.fridgeMetal, false, false);
        paddle1.position.z = 0.008;
        const paddle2 = makeBox(0.032, 0.28, 0.01, mats.fridgeMetal, false, false);
        paddle2.position.z = 0.008;
        drumPivot.add(drumGlass, paddle1, paddle2);

        g.add(body, panel, led, ring, drumPivot);
        scene.add(g);

        let running = false;
        animatedUpdaters.push((dt) => {
          if (running) drumPivot.rotation.z -= dt * 5.2;
        });

        const setWasherOn = (on, silent = false) => {
          running = on;
          ledMat.color.setHex(running ? 0x45d477 : 0xd98a36);
          if (!silent) showToast(running ? '滾筒洗衣機開始洗滌運轉' : '已暫停洗衣機');
        };
        registerInteractable(g, {
          type: 'washer',
          getPrompt: () => (running ? '停止滾筒洗衣機' : '啟動滾筒洗衣機'),
          action: () => setWasherOn(!running),
        });
        interactRegistry.washer = {
          id: 'washer',
          pos: { x: cx, z: cz },
          range: 1.55,
          reachY: 0.78,
          isOn: () => running,
          setOn: setWasherOn,
          getPrompt: () => (running ? '停止滾筒洗衣機' : '啟動滾筒洗衣機'),
          action: () => setWasherOn(!running),
        };
        break;
      }

      case 'plant': {
        // 擬真龜背芋／琴葉榕盆栽（真實弧形心狀葉片＋多分支枝條＋質感盆器與土壤）
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w * 0.9, f.d * 0.9, 0.10);

        const potH = f.h * 0.36;
        const potR = f.w * 0.36;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(potR, potR * 0.76, potH, 24), mats.potMat);
        pot.position.y = potH / 2;
        pot.castShadow = true;
        pot.receiveShadow = true;
        const soil = new THREE.Mesh(new THREE.CircleGeometry(potR * 0.92, 20), mats.soilMat);
        soil.rotation.x = -Math.PI / 2;
        soil.position.y = potH - 0.015;
        g.add(pot, soil);

        // 建立心形植物葉片幾何
        const leafShape = new THREE.Shape();
        leafShape.moveTo(0, 0);
        leafShape.bezierCurveTo(-0.09, 0.04, -0.11, 0.16, 0, 0.24);
        leafShape.bezierCurveTo(0.11, 0.16, 0.09, 0.04, 0, 0);
        const leafGeo = new THREE.ShapeGeometry(leafShape, 8);
        const lp = leafGeo.attributes.position;
        for (let vi = 0; vi < lp.count; vi++) {
          const ly = lp.getY(vi);
          const lx = lp.getX(vi);
          // 葉片自然弧度下垂與中肋微折
          lp.setZ(vi, -Math.pow(ly * 3.2, 2) * 0.04 + Math.abs(lx) * 0.18);
        }
        leafGeo.computeVertexNormals();

        const scaleF = f.w / 0.44;
        const count = 11;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.2;
          const layer = i % 3;
          const stemLen = f.h * (0.38 + layer * 0.14);

          const branchGrp = new THREE.Group();
          branchGrp.position.set(0, potH - 0.02, 0);
          branchGrp.rotation.y = ang;

          const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0045 * scaleF, 0.007 * scaleF, stemLen, 6),
            mats.leafDark
          );
          stem.position.set(Math.sin(0.32 + layer * 0.12) * stemLen * 0.45, stemLen * 0.45, 0);
          stem.rotation.z = -(0.32 + layer * 0.12);
          branchGrp.add(stem);

          const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? mats.leafGreen : mats.leafDark);
          const ls = scaleF * (0.78 + (layer === 1 ? 0.25 : 0.1));
          leaf.scale.set(ls, ls, ls);
          leaf.position.set(Math.sin(0.32 + layer * 0.12) * stemLen * 0.9, stemLen * 0.88, 0);
          leaf.rotation.set(0.65 + layer * 0.12, Math.PI / 2, 0);
          leaf.castShadow = true;
          branchGrp.add(leaf);
          g.add(branchGrp);
        }

        scene.add(g);
        break;
      }

      case 'ac_unit': {
        const g = new THREE.Group();
        const baseY = f.wallMounted ? (f.mountY ?? 1.18) : 0.08;
        g.position.set(cx, 0, cz);

        // 變頻室外機主體（掛於天井內側牆 x = 1.95，面向 -X 開放天井散熱）
        const body = makeRoundBox(f.w, f.h, f.d, 0.016, mats.applianceWhite, 2);
        body.position.y = baseY + f.h / 2;
        g.add(body);

        // 頂部微凸上蓋與側邊防雨接線蓋
        const topCap = makeRoundBox(f.w + 0.015, 0.032, f.d + 0.015, 0.008, mats.applianceWhite, 2);
        topCap.position.y = baseY + f.h + 0.008;
        g.add(topCap);

        const isFacingNegX = f.facing === '-x';
        if (isFacingNegX) {
          // 面向 -X 開放天井的圓形黑色護網與立體風扇葉片
          const fanRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.245, 0.245, 0.025, 28),
            mats.darkMetal
          );
          fanRing.rotation.z = Math.PI / 2;
          fanRing.position.set(-f.w / 2 - 0.01, baseY + f.h / 2, -0.14);
          g.add(fanRing);

          // 立體十字防護格柵條
          for (let r = 0; r < 6; r++) {
            const bar = makeBox(0.014, 0.47, 0.012, mats.windowFrame, false, false);
            bar.position.set(-f.w / 2 - 0.02, baseY + f.h / 2, -0.14);
            bar.rotation.x = (r * Math.PI) / 6;
            g.add(bar);
          }

          // 右側機體進氣百葉與品牌銘牌
          const intakePlate = makeBox(0.012, f.h * 0.65, 0.22, mats.darkMetal, false, false);
          intakePlate.position.set(-f.w / 2 - 0.004, baseY + f.h / 2, 0.24);
          g.add(intakePlate);

          // 雙 L 型不鏽鋼壁掛三角支架（牢牢鎖附於內側牆壁 x = 1.95）
          const wallLocalX = (f.wallX ?? cx + f.w / 2 + 0.03) - cx;
          const bracketMat = mats.chrome || mats.darkMetal;
          [-0.28, 0.28].forEach((bz) => {
            // 垂直貼牆立柱
            const vertBar = makeBox(0.036, 0.56, 0.042, bracketMat, true, true);
            vertBar.position.set(wallLocalX - 0.018, baseY - 0.14, bz);
            // 水平承托托臂（托住室外機底部）
            const horizBar = makeBox(f.w + 0.06, 0.036, 0.042, bracketMat, true, true);
            horizBar.position.set(wallLocalX - (f.w + 0.06) / 2, baseY - 0.018, bz);
            // 斜撐補強桿
            const brace = makeBox(0.42, 0.026, 0.032, bracketMat, true, true);
            brace.position.set(wallLocalX - 0.18, baseY - 0.20, bz);
            brace.rotation.z = 0.72;
            // 避震橡膠墊
            const pad = makeBox(0.06, 0.022, 0.06, mats.darkMetal, false, false);
            pad.position.set(0, baseY + 0.002, bz);
            g.add(vertBar, horizBar, brace, pad);
          });

          // 冷媒保溫被覆銅管＋冷凝排水管（由機身側端接入內側實牆 x = 1.95）
          const pipeMat = mats.applianceWhite;
          const pipeH = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 10), pipeMat);
          pipeH.rotation.z = Math.PI / 2;
          pipeH.position.set(wallLocalX - 0.12, baseY + 0.26, f.d / 2 + 0.04);
          const pipeV = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 10), pipeMat);
          pipeV.position.set(wallLocalX - 0.03, baseY + 0.46, f.d / 2 + 0.04);
          const wallFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12), mats.darkMetal);
          wallFlange.rotation.z = Math.PI / 2;
          wallFlange.position.set(wallLocalX - 0.01, baseY + 0.65, f.d / 2 + 0.04);
          g.add(pipeH, pipeV, wallFlange);
        } else {
          const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 24), mats.darkMetal);
          grill.rotation.x = Math.PI / 2;
          grill.position.set(-0.14, baseY + f.h / 2, f.d / 2 + 0.01);
          g.add(grill);
        }

        scene.add(g);
        break;
      }

      case 'vanity': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const dirZ = f.facing === '+z' ? 1 : -1;

        // 懸浮圓角浴櫃＋石材檯面＋精緻弧角陶瓷面盆
        const cab = makeRoundBox(f.w, 0.48, f.d - 0.02, 0.012, mats.woodSecondary, 2);
        cab.position.y = 0.56;
        const top = makeRoundBox(f.w, 0.038, f.d, 0.008, mats.quartz, 2);
        top.position.y = f.h - 0.019;
        const basin = makeRoundBox(f.w * 0.66, 0.08, f.d * 0.68, 0.032, mats.ceramic, 4);
        basin.position.set(0, f.h + 0.036, dirZ * 0.02);

        // 精品衛浴龍頭（色調隨風格同步為霧黑 / 拉絲銀 / 香檳金！）
        const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.15, 16), mats.faucetMetal);
        fBase.position.set(0, f.h + 0.075, -dirZ * (f.d / 2 - 0.075));
        const fSpout = makeRoundBox(0.020, 0.018, 0.125, 0.006, mats.faucetMetal, 2);
        fSpout.position.set(0, f.h + 0.14, -dirZ * (f.d / 2 - 0.13));

        // 飯店級背光圓角鏡櫃（背後嵌入溫暖 LED 氛圍燈！）
        const mirrorFrame = makeRoundBox(f.w - 0.04, 0.84, 0.042, 0.016, mats.accentMetal, 2);
        mirrorFrame.position.set(0, 1.52, -dirZ * (f.d / 2 - 0.026));
        const mirrorGlass = makeRoundBox(f.w - 0.07, 0.80, 0.012, 0.014, mats.mirror, 2, false, false);
        mirrorGlass.position.set(0, 1.52, -dirZ * (f.d / 2 - 0.052));
        const mirrorGlow = new THREE.Mesh(
          new THREE.BoxGeometry(f.w - 0.02, 0.86, 0.008),
          mats.coveLed
        );
        mirrorGlow.position.set(0, 1.52, -dirZ * (f.d / 2 - 0.006));

        g.add(cab, top, basin, fBase, fSpout, mirrorFrame, mirrorGlass, mirrorGlow);
        scene.add(g);

        const water = createWaterStream(
          new THREE.Vector3(cx, f.h + 0.13, cz - dirZ * (f.d / 2 - 0.175)),
          0.01,
          0.12,
          32
        );
        const setVanityWater = (on, silent = false) => {
          if (water.isActive() !== on) water.toggle();
          if (!silent) showToast(on ? `${f.name}已出水` : `已關閉${f.name}水龍頭`);
        };
        registerInteractable(g, {
          type: 'faucet',
          getPrompt: () => (water.isActive() ? `關閉${f.name}水龍頭` : `開啟${f.name}水龍頭`),
          action: () => setVanityWater(!water.isActive()),
        });
        interactRegistry[f.id] = {
          id: f.id,
          pos: { x: cx, z: cz },
          range: 1.45,
          reachY: 0.95,
          isOn: () => water.isActive(),
          setOn: setVanityWater,
          getPrompt: () => (water.isActive() ? `關閉${f.name}水龍頭` : `開啟${f.name}水龍頭`),
          action: () => setVanityWater(!water.isActive()),
        };
        break;
      }

      case 'toilet': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        addContactShadow(cx, cz, f.w, f.d, 0.08);
        const dirZ = f.facing === '+z' ? 1 : -1;

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.36, 28), mats.ceramic);
        base.position.set(0, 0.18, dirZ * 0.05);
        base.castShadow = true;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.16, 0.14, 28), mats.ceramic);
        bowl.position.set(0, 0.35, dirZ * 0.07);
        const tank = makeRoundBox(0.36, 0.44, 0.17, 0.025, mats.ceramic, 3);
        tank.position.set(0, 0.54, -dirZ * (f.d / 2 - 0.095));
        const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.015, 18), mats.faucetMetal);
        flushBtn.position.set(0, 0.768, -dirZ * (f.d / 2 - 0.095));

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.425, -dirZ * 0.08);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.022, 28), mats.ceramic);
        lid.position.set(0, 0.011, dirZ * 0.15);
        lidPivot.add(lid);

        g.add(base, bowl, tank, flushBtn, lidPivot);
        scene.add(g);

        let lidOpen = false;
        let lidProg = 0;
        animatedUpdaters.push((dt) => {
          lidProg += ((lidOpen ? 1 : 0) - lidProg) * Math.min(1, dt * 9);
          lidPivot.rotation.x = -dirZ * lidProg * THREE.MathUtils.degToRad(88);
        });

        const setLidOpen = (open, silent = false) => {
          lidOpen = open;
          if (!silent) showToast(lidOpen ? `已掀開${f.name}馬桶蓋` : `已蓋上${f.name}馬桶蓋`);
        };
        registerInteractable(g, {
          type: 'toilet',
          getPrompt: () => (lidOpen ? `蓋上${f.name}馬桶蓋` : `掀開${f.name}馬桶蓋`),
          action: () => setLidOpen(!lidOpen),
        });
        interactRegistry[f.id] = {
          id: f.id,
          pos: { x: cx, z: cz },
          range: 1.35,
          reachY: 0.72,
          isOpen: () => lidOpen,
          setOpen: setLidOpen,
          getPrompt: () => (lidOpen ? `蓋上${f.name}馬桶蓋` : `掀開${f.name}馬桶蓋`),
          action: () => setLidOpen(!lidOpen),
        };
        break;
      }

      case 'shower_glass_fixed': {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), mats.glassShower);
        panel.position.set(cx, f.h / 2, cz);
        const frameTop = makeBox(0.028, 0.028, f.d, mats.faucetMetal, false, false);
        frameTop.position.set(cx, f.h, cz);
        const frameBot = makeBox(0.028, 0.036, f.d, mats.faucetMetal, false, false);
        frameBot.position.set(cx, 0.018, cz);
        scene.add(panel, frameTop, frameBot);
        break;
      }

      case 'shower_head': {
        const g = new THREE.Group();
        g.position.set(f.x, 0, f.z);

        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.18, 14), mats.faucetMetal);
        rail.position.set(0.02, 1.52, 0);
        const arm = makeRoundBox(0.28, 0.018, 0.018, 0.005, mats.faucetMetal, 2);
        arm.position.set(-0.12, f.y, 0);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.018, 28), mats.faucetMetal);
        head.position.set(-0.24, f.y - 0.018, 0);
        const mixer = makeRoundBox(0.075, 0.095, 0.20, 0.015, mats.faucetMetal, 2);
        mixer.position.set(0, 1.05, 0);
        const drain = makeBox(0.11, 0.005, 0.11, mats.faucetMetal, false, true);
        drain.position.set(-0.30, 0.005, 0);

        g.add(rail, arm, head, mixer, drain);
        scene.add(g);

        const showerWater = createWaterStream(
          new THREE.Vector3(f.x - 0.24, f.y - 0.035, f.z),
          0.12,
          f.y - 0.04,
          140
        );

        const setShowerWater = (on, silent = false) => {
          if (showerWater.isActive() !== on) showerWater.toggle();
          if (!silent) showToast(on ? '主衛浴淋浴花灑已出水' : '已關閉淋浴花灑');
        };
        registerInteractable(g, {
          type: 'shower',
          getPrompt: () => (showerWater.isActive() ? '關閉淋浴間花灑水流' : '開啟淋浴間花灑蓮蓬頭'),
          action: () => setShowerWater(!showerWater.isActive()),
        });
        interactRegistry.master_shower = {
          id: 'master_shower',
          pos: { x: f.x - 0.35, z: f.z },
          range: 1.55,
          reachY: 1.12,
          isOn: () => showerWater.isActive(),
          setOn: setShowerWater,
          getPrompt: () => (showerWater.isActive() ? '關閉淋浴間花灑水流' : '開啟淋浴間花灑蓮蓬頭'),
          action: () => setShowerWater(!showerWater.isActive()),
        };
        break;
      }

      default:
        break;
    }
  });
}

// =========================================================
// 9. 三種裝潢風格即時切換核心引擎（現代極簡 / 日系侘寂 / 義式輕奢）
// =========================================================
function applyPBRMaps(mat, pbr) {
  mat.map = pbr.map || null;
  mat.normalMap = pbr.normalMap || null;
  if ('roughnessMap' in mat) mat.roughnessMap = pbr.roughnessMap || null;
  mat.needsUpdate = true;
}

function applyDecorStyle(styleId, silent = false) {
  const s = DECOR_STYLES[styleId];
  if (!s) return;
  state.decorStyle = styleId;

  const tex = getStyleTextures(styleId);

  // 1. 牆面、天花板、踢腳線
  applyPBRMaps(mats.wallInterior, tex.wall);
  mats.wallInterior.roughness = s.wall.roughness;
  mats.ceiling.color.set(s.ceilingHex);
  mats.wallExterior.color.set(s.exteriorWallHex);
  mats.skirting.color.set(s.skirting.colorHex);
  mats.skirting.roughness = s.skirting.roughness;
  mats.skirting.metalness = s.skirting.metalness;

  // 2. 電視主牆大板石材 / 微水泥、立體木格柵與金屬飾條
  applyPBRMaps(mats.tvPanel, tex.tvPanel);
  mats.tvPanel.roughness = s.tvWall.roughness;
  mats.tvPanel.clearcoat = s.tvWall.clearcoat;
  mats.tvSlat.color.set(s.tvWall.slatColorHex);
  mats.tvSlat.roughness = s.tvWall.slatRoughness;
  mats.tvTrim.color.set(s.tvWall.trimColorHex);
  mats.tvTrim.metalness = s.tvWall.trimMetalness;
  mats.coveLed.emissive.setHex(s.tvWall.ledColor);

  // 3. 木作與門片
  applyPBRMaps(mats.woodPrimary, tex.woodPrimary);
  mats.woodPrimary.roughness = s.woodPrimary.roughness;
  mats.woodPrimary.clearcoat = s.woodPrimary.clearcoat;

  applyPBRMaps(mats.woodSecondary, tex.woodSecondary);
  mats.woodSecondary.roughness = s.woodSecondary.roughness;
  mats.woodSecondary.clearcoat = s.woodSecondary.clearcoat;

  applyPBRMaps(mats.doorWood, tex.doorWood);
  mats.doorWood.roughness = s.doorWood.roughness;

  applyPBRMaps(mats.entryWood, tex.entryDoor);
  mats.entryWood.roughness = s.entryDoor.roughness;
  mats.entryWood.metalness = s.entryDoor.metalness;

  // 4. 廚房與石材檯面
  mats.cabinetUpper.color.set(s.cabinetUpperHex);
  applyPBRMaps(mats.kitchenBacksplash, tex.backsplash);
  mats.kitchenBacksplash.roughness = s.kitchenBacksplash.roughness;
  applyPBRMaps(mats.quartz, tex.quartz);
  mats.quartz.roughness = s.quartz.roughness;
  mats.quartz.clearcoat = s.quartz.clearcoat;

  // 5. 五金與衛浴龍頭金屬（現代霧黑 / 侘寂拉絲銀 / 輕奢香檳金）
  mats.darkMetal.color.set(s.hardware.colorHex);
  mats.darkMetal.roughness = s.hardware.roughness;
  mats.darkMetal.metalness = s.hardware.metalness;
  mats.faucetMetal.color.set(s.faucetMetal.colorHex);
  mats.faucetMetal.roughness = s.faucetMetal.roughness;
  mats.faucetMetal.metalness = s.faucetMetal.metalness;
  mats.accentMetal.color.set(s.accentMetal.colorHex);
  mats.accentMetal.roughness = s.accentMetal.roughness;
  mats.accentMetal.metalness = s.accentMetal.metalness;

  // 6. 軟裝布料、抱枕、地毯、床品、窗簾與掛畫
  applyPBRMaps(mats.sofaFabric, tex.sofaFabric);
  mats.sofaFabric.roughness = s.sofa.roughness;
  mats.sofaFabric.sheen = s.sofa.sheen;
  mats.sofaFabric.sheenColor.set(s.sofa.sheenColorHex);
  mats.pillowAccent1.color.set(s.sofa.pillow1Hex);
  mats.pillowAccent2.color.set(s.sofa.pillow2Hex);
  mats.pillowAccent3.color.set(s.sofa.pillow3Hex);

  applyPBRMaps(mats.rugFabric, tex.rug);

  applyPBRMaps(mats.bedSheet, tex.bedSheet);
  applyPBRMaps(mats.quilt, tex.quilt);
  mats.bedThrow.color.set(s.bedding.throwHex);
  mats.pillow.color.set(s.bedding.pillowHex);
  mats.headboard.color.set(s.bedding.headboardHex);

  applyPBRMaps(mats.curtainDrape, tex.curtainDrape);
  mats.curtainSheer.color.set(s.curtain.sheerHex);

  mats.artLivingMat.map = tex.artLiving;
  mats.artLivingMat.needsUpdate = true;
  mats.artMasterMat.map = tex.artMaster;
  mats.artMasterMat.needsUpdate = true;

  // 餐桌與茶几檯面依風格切換（現代/輕奢石材 vs 侘寂原木）
  if (dynamicStyleMeshes.diningTop) {
    dynamicStyleMeshes.diningTop.material = s.diningTopMode === 'quartz' ? mats.quartz : mats.woodPrimary;
  }
  if (dynamicStyleMeshes.coffeeTop) {
    dynamicStyleMeshes.coffeeTop.material = s.coffeeTopMode === 'quartz' ? mats.quartz : mats.woodPrimary;
  }

  // 7. 依各房間真實尺寸同步更新地板實例（並妥善釋放舊 clone 貼圖防記憶體洩漏）
  function disposeClonedMaps(m) {
    if (m.map) m.map.dispose();
    if (m.normalMap) m.normalMap.dispose();
    if (m.roughnessMap) m.roughnessMap.dispose();
  }

  floorMeshRefs.forEach((ref) => {
    const m = ref.mesh.material;
    if (ref.floorType === 'wood') {
      disposeClonedMaps(m);
      const sc = s.floor.scale;
      const rx = Math.max(1, ref.width * sc);
      const ry = Math.max(1, ref.depth * sc);
      m.map = tex.floor.map.clone();
      m.normalMap = tex.floor.normalMap.clone();
      m.roughnessMap = tex.floor.roughnessMap.clone();
      [m.map, m.normalMap, m.roughnessMap].forEach((t) => {
        t.repeat.set(rx, ry);
        t.needsUpdate = true;
      });
      m.roughness = s.floor.roughness;
      m.clearcoat = s.floor.clearcoat;
      m.metalness = s.floor.metalness;
      m.needsUpdate = true;
    } else if (ref.floorType === 'tile') {
      disposeClonedMaps(m);
      const rx = Math.max(1, ref.width * 0.8);
      const ry = Math.max(1, ref.depth * 0.8);
      m.map = tex.bathTile.map.clone();
      m.normalMap = tex.bathTile.normalMap.clone();
      m.roughnessMap = tex.bathTile.roughnessMap.clone();
      [m.map, m.normalMap, m.roughnessMap].forEach((t) => {
        t.repeat.set(rx, ry);
        t.needsUpdate = true;
      });
      m.roughness = s.bathTile.roughness;
      m.clearcoat = s.bathTile.clearcoat;
      m.needsUpdate = true;
    } else if (ref.floorType === 'balcony_tile') {
      disposeClonedMaps(m);
      const rx = Math.max(1, ref.width * 1.0);
      const ry = Math.max(1, ref.depth * 1.0);
      m.map = tex.balconyTile.map.clone();
      m.normalMap = tex.balconyTile.normalMap.clone();
      [m.map, m.normalMap].forEach((t) => {
        t.repeat.set(rx, ry);
        t.needsUpdate = true;
      });
      m.roughness = s.balconyTile.roughness;
      m.needsUpdate = true;
    }
  });

  // 8. 同步更新衛浴牆面大板磚
  bathWallRefs.forEach((ref) => {
    const m = ref.mesh.material;
    disposeClonedMaps(m);
    m.map = tex.bathTile.map.clone();
    m.normalMap = tex.bathTile.normalMap.clone();
    m.roughnessMap = tex.bathTile.roughnessMap.clone();
    [m.map, m.normalMap, m.roughnessMap].forEach((t) => {
      t.repeat.set(ref.repeatW, ref.repeatH);
      t.needsUpdate = true;
    });
    m.roughness = Math.max(0.14, s.bathTile.roughness - 0.04);
    m.clearcoat = s.bathTile.clearcoat + 0.06;
    m.needsUpdate = true;
  });

  // 9. 更新電視資訊、燈光色溫、AI 人類穿搭配色與 HUD 介面主題色
  if (tvScreenCtrl) tvScreenCtrl.setStyleName(s.fullName);
  if (aiHuman) aiHuman.applyStyleOutfit(styleId);
  document.documentElement.style.setProperty('--accent', s.hudAccent);
  document.documentElement.style.setProperty('--accent-rgb', s.hudAccentRgb);
  if (infoStyleEl) infoStyleEl.textContent = s.fullName;
  if (overlaySubtitle) overlaySubtitle.textContent = s.subtitle;

  styleButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.style === styleId);
  });

  updateSunAndLighting();

  if (!silent) {
    showToast(`已切換裝潢風格：${s.fullName}`);
  }
}

// =========================================================
// 10. 電視尺寸切換（55" / 65" / 75"）與開關機
// =========================================================
function updateTVSize(inches) {
  state.tvInches = inches;
  if (!tvEntity) return;

  const diagM = inches * 0.0254;
  const wM = diagM * (16 / Math.sqrt(337));
  const hM = diagM * (9 / Math.sqrt(337));

  const scaleZ = wM / 1.22;
  const scaleY = hM / 0.69;
  tvEntity.bezel.scale.set(1, scaleY, scaleZ);
  tvEntity.screenMesh.scale.set(scaleZ, scaleY, 1);
  if (tvEntity.tvBackLed) tvEntity.tvBackLed.scale.set(1, scaleY, scaleZ);

  if (tvScreenCtrl) tvScreenCtrl.setInches(inches);
  btnTv.textContent = `T 電視 ${inches}"`;
  updateTVHudText();
}

function setTVPower(on, silent = false) {
  state.tvOn = on;
  if (tvScreenCtrl) tvScreenCtrl.setOn(state.tvOn);
  if (tvEntity) {
    tvEntity.screenMat.emissiveIntensity = state.tvOn ? 0.78 : 0.01;
    tvEntity.tvGlow.intensity = state.tvOn ? (state.lightMode === 2 ? 1.15 : 0.38) : 0;
  }
  updateTVHudText();
  if (!silent) {
    showToast(state.tvOn ? `已開啟 ${state.tvInches} 吋客廳電視` : '已關閉客廳電視');
  }
}

function toggleTVPower() {
  setTVPower(!state.tvOn, false);
}

function cycleTVInches() {
  const list = tvEntity?.availableInches || [55, 65, 75];
  const next = list[(list.indexOf(state.tvInches) + 1) % list.length];
  updateTVSize(next);
  showToast(`已切換客廳電視為 ${next} 吋（實寬 ${Math.round(next * 2.54 * 0.8716)} cm）`);
}

function updateTVHudText() {
  const realWcm = Math.round(state.tvInches * 2.54 * 0.8716);
  infoTvEl.textContent = `${state.tvInches} 吋（${state.tvOn ? '開啟中' : '待機'}，寬 ${realWcm} cm）`;

  let advice = '';
  if (state.tvInches === 55) {
    advice = '沙發眼位視距 251 cm · 55" 寬 122 cm 比例俐落（完整電視牆寬 228 cm）';
  } else if (state.tvInches === 65) {
    advice = '沙發眼位視距 251 cm · 65" 寬 144 cm 黃金比例沉浸感最佳！（牆寬 228 cm）';
  } else {
    advice = '沙發眼位視距 251 cm · 75" 寬 166 cm 震撼家庭劇院，完整電視牆游刃有餘！';
  }
  tvAdviceEl.textContent = advice;
}

// =========================================================
// 11. 日照時間軸（06:00–18:00）與燈光情境（白天 / 夜景 / 劇院）
// =========================================================
function updateSunAndLighting() {
  const hour = state.sunHour;
  const hh = Math.floor(hour);
  const mm = Math.round((hour - hh) * 60);
  sunTimeLabel.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  const t = (hour - 6) / 12;
  const elevSin = Math.sin(t * Math.PI);
  const elev = elevSin * 1.12 + 0.14;
  const azim = (t - 0.5) * Math.PI * 0.85;
  const dist = 15;
  sunLight.position.set(
    4.1 + Math.sin(azim) * Math.cos(elev) * dist,
    Math.sin(elev) * dist,
    2.8 - Math.cos(azim) * Math.cos(elev) * dist
  );

  const mode = LIGHT_MODES[state.lightMode].key;
  const styleCfg = DECOR_STYLES[state.decorStyle].lighting;
  infoLightEl.textContent = LIGHT_MODES[state.lightMode].name;

  // 切換對應情境的 HDR 環境貼圖
  scene.environment = envTargets[mode].texture;
  skyDome.update(sunLight.position, mode, elevSin);
  exteriorBackdrop.updateMode(mode);

  if (mode === 'day') {
    const warmth = 1 - elevSin;
    const sunColor = new THREE.Color().setHSL(0.095 - warmth * 0.032, 0.45 + warmth * 0.35, 0.94 - warmth * 0.14);
    sunLight.color.copy(sunColor);
    sunLight.intensity = 1.9 + elevSin * 1.35;
    hemiLight.color.setHex(0xeef5ff);
    hemiLight.groundColor.setHex(0x9a8976);
    hemiLight.intensity = 0.56;
    scene.environmentIntensity = 0.72;
    scene.background.setHex(styleCfg.dayBg);
    scene.fog.color.setHex(warmth > 0.65 ? 0xd9c7b6 : 0xcfdde9);
    renderer.toneMappingExposure = 1.06 + styleCfg.exposureBias;

    windowAreaLights.forEach((wl) => {
      wl.light.color.copy(sunColor).lerp(new THREE.Color(0xeef6ff), 0.55);
      wl.light.intensity = wl.baseIntensity * (0.72 + elevSin * 0.42);
    });
    roomLights.forEach((rl) => {
      rl.light.color.setHex(styleCfg.dayRoomColor);
      rl.light.intensity = rl.baseIntensity * 0.48;
      rl.bulbMat.emissiveIntensity = 0.85;
    });
    mats.coveLed.emissiveIntensity = 1.45 * styleCfg.coveIntensity;
    accentCoveLights.forEach((al) => {
      al.light.color.setHex(styleCfg.coveColor);
      al.light.intensity = al.baseIntensity * 0.45;
    });
    dynamicStyleMeshes.bedLampLights.forEach((l) => (l.intensity = 0.18));
    dynamicStyleMeshes.bedLampShades.forEach((m) => (m.emissiveIntensity = 0.4));
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 0.32 : 0;
  } else if (mode === 'warm_night') {
    sunLight.color.setHex(0x4b689c);
    sunLight.intensity = 0.22;
    hemiLight.color.setHex(0x28354d);
    hemiLight.groundColor.setHex(0x362b21);
    hemiLight.intensity = 0.28;
    scene.environmentIntensity = 0.48;
    scene.background.setHex(styleCfg.nightBg);
    scene.fog.color.setHex(styleCfg.nightBg);
    renderer.toneMappingExposure = 1.02 + styleCfg.exposureBias;

    windowAreaLights.forEach((wl) => {
      wl.light.color.setHex(0x3a5480);
      wl.light.intensity = wl.baseIntensity * 0.22;
    });
    roomLights.forEach((rl) => {
      rl.light.color.setHex(styleCfg.nightRoomColor);
      rl.light.intensity = rl.baseIntensity * 1.48;
      rl.bulbMat.emissiveIntensity = 2.1;
    });
    mats.coveLed.emissiveIntensity = 2.4 * styleCfg.coveIntensity;
    accentCoveLights.forEach((al) => {
      al.light.color.setHex(styleCfg.coveColor);
      al.light.intensity = al.baseIntensity * 1.25;
    });
    dynamicStyleMeshes.bedLampLights.forEach((l) => (l.intensity = 0.82));
    dynamicStyleMeshes.bedLampShades.forEach((m) => (m.emissiveIntensity = 1.6));
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 0.58 : 0;
  } else {
    // 劇院追劇模式：主燈收暗，僅留間接洗牆燈帶與 OLED 電視柔光
    sunLight.intensity = 0.06;
    hemiLight.color.setHex(0x161d2b);
    hemiLight.groundColor.setHex(0x1b1511);
    hemiLight.intensity = 0.14;
    scene.environmentIntensity = 0.26;
    scene.background.setHex(0x090c14);
    scene.fog.color.setHex(0x090c14);
    renderer.toneMappingExposure = 0.98;

    windowAreaLights.forEach((wl) => {
      wl.light.color.setHex(0x243454);
      wl.light.intensity = wl.baseIntensity * 0.1;
    });
    roomLights.forEach((rl) => {
      rl.light.color.setHex(0xffbc75);
      const factor = rl.name === '客廳主燈' ? 0.08 : 0.36;
      rl.light.intensity = rl.baseIntensity * factor;
      rl.bulbMat.emissiveIntensity = factor * 1.4;
    });
    mats.coveLed.emissiveIntensity = 1.65;
    accentCoveLights.forEach((al) => {
      al.light.color.setHex(0xffbf7a);
      al.light.intensity = al.baseIntensity * 0.95;
    });
    dynamicStyleMeshes.bedLampLights.forEach((l) => (l.intensity = 0.45));
    dynamicStyleMeshes.bedLampShades.forEach((m) => (m.emissiveIntensity = 1.0));
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 1.35 : 0;
  }
}

// =========================================================
// 12. 視角切換（第一人稱 / 3D 剖面 / 2D 平面圖）與試坐模式
// =========================================================
function syncComposerCamera() {
  if (renderPass) renderPass.camera = activeCamera;
  if (gtaoPass) {
    gtaoPass.camera = activeCamera;
    gtaoPass.enabled = state.highQuality && state.viewMode !== 'plan';
  }
  if (bloomPass) {
    bloomPass.enabled = state.highQuality && state.viewMode !== 'plan';
  }
}

function syncAiHudButtons() {
  if (!aiCtrl) return;
  const isAuto = aiCtrl.state.autonomous;
  if (btnAiToggle) {
    btnAiToggle.classList.toggle('active', isAuto);
    btnAiToggle.textContent = isAuto ? 'I AI自主：開' : 'I 手動操控中';
  }
  if (state.viewMode === 'tps') {
    infoViewEl.textContent = isAuto
      ? '第三人稱 AI 自主視角'
      : '第三人稱手動操控 (WASD)';
  }
}

function setViewMode(mode, lockPointer = true) {
  state.viewMode = mode;
  btnView.classList.toggle('active', mode === 'orbit');
  if (btnTps) btnTps.classList.toggle('active', mode === 'tps');
  if (btnPlan) btnPlan.classList.toggle('active', mode === 'plan');
  if (btnExterior) btnExterior.classList.toggle('active', mode === 'exterior');
  tpsCam.isDragging = false;
  exteriorBackdrop.setViewVisibility(mode);

  if (mode === 'tps') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = true;
    skyDome.mesh.visible = true;
    orbitControls.enabled = false;
    planControls.enabled = false;
    activeCamera = camera;

    camera.fov = 56;
    camera.updateProjectionMatrix();

    if (aiHuman) {
      aiHuman.root.visible = true;
      tpsCam.pivot.set(aiHuman.root.position.x, 1.24, aiHuman.root.position.z);
      // 預設稍微偏正側面構圖，進第三人稱立刻欣賞角色五官與 160cm Q 版造型
      tpsCam.yaw = aiHuman.root.rotation.y + Math.PI * 0.24;
      tpsCam.pitch = 0.16;
      tpsCam.targetDist = 1.92;
      tpsCam.currentDist = 1.92;
    }

    btnView.textContent = 'V 上帝剖面';
    syncAiHudButtons();
    showToast('已進入第三人稱視角（左鍵拖曳旋轉 / 滾輪縮放 / WASD 親自操作或觀察 AI 自主生活）');
  } else if (mode === 'orbit') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = false;
    skyDome.mesh.visible = true;
    planControls.enabled = false;
    orbitControls.enabled = true;
    orbitControls.maxPolarAngle = Math.PI * 0.48;
    orbitControls.minDistance = 4.0;
    orbitControls.maxDistance = 46;
    activeCamera = camera;
    if (aiHuman) aiHuman.root.visible = true;

    camera.fov = 38;
    camera.updateProjectionMatrix();
    camera.position.set(4.1, 12.0, 14.5);
    orbitControls.target.set(4.1, 0.2, 2.8);
    orbitControls.update();

    btnView.textContent = 'V 第一人稱';
    infoViewEl.textContent = '3D 剖面（A2-8F · 海拔 +22.8m）';
    showToast('3D 剖面上帝視角（A2 位於 8 樓，下方為 1~7F 大樓結構與光陽街景）');
  } else if (mode === 'exterior') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = true;
    skyDome.mesh.visible = true;
    planControls.enabled = false;
    orbitControls.enabled = true;
    orbitControls.maxPolarAngle = Math.PI * 0.56;
    orbitControls.minDistance = 9.0;
    orbitControls.maxDistance = 135;
    activeCamera = camera;
    if (aiHuman) aiHuman.root.visible = false;

    camera.fov = 45;
    camera.updateProjectionMatrix();
    camera.position.set(-22.0, 6.5, -35.0);
    orbitControls.target.set(6.5, -3.5, 4.0);
    orbitControls.update();

    btnView.textContent = 'V 上帝剖面';
    infoViewEl.textContent = '東煒玉川 11F 建築外觀（標示 A2-8F）';
    showToast('東煒玉川 11F 全區外觀（綠框標示 A2-8F｜左鍵旋轉 / 滾輪縮放檢視 40m 棟距與對面 14F 社區）');
  } else if (mode === 'plan') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = false;
    skyDome.mesh.visible = false;
    orbitControls.enabled = false;
    planControls.enabled = true;
    activeCamera = orthoCamera;
    if (aiHuman) aiHuman.root.visible = true;

    orthoCamera.position.set(4.1, 18, 2.7);
    orthoCamera.zoom = 1.0;
    orthoCamera.updateProjectionMatrix();
    planControls.target.set(4.1, 0, 2.7);
    planControls.update();

    btnView.textContent = 'V 3D 剖面';
    infoViewEl.textContent = '2D 正交平面圖（零畸變 1:1）';
    showToast('已切換為零透視畸變 2D 正交平面圖');
  } else {
    orbitControls.enabled = false;
    planControls.enabled = false;
    ceilingGroup.visible = true;
    skyDome.mesh.visible = true;
    activeCamera = camera;
    camera.fov = 62;
    camera.updateProjectionMatrix();
    btnView.textContent = 'V 上帝剖面';

    const spawn = state.floorplan.meta.playerSpawn;
    if (!state.savedStandPos.lengthSq()) {
      camera.position.set(spawn.x, EYE_STAND, spawn.z);
    } else {
      camera.position.copy(state.savedStandPos);
    }
    camera.rotation.set(0, 0, 0);
    infoViewEl.textContent = `第一人稱遊走 (${EYE_STAND.toFixed(2)}m)`;

    if (lockPointer) {
      fpsControls.lock();
    }
  }
  syncComposerCamera();
}

function toggleGridAndLabels() {
  state.showGridAndLabels = !state.showGridAndLabels;
  gridGroup.visible = state.showGridAndLabels;
  btnGrid.classList.toggle('active', state.showGridAndLabels);
  if (!state.showGridAndLabels) {
    roomLabelAnchors.forEach((a) => (a.el.style.display = 'none'));
  }
  showToast(state.showGridAndLabels ? '已顯示 1m 網格與各房間公分標註' : '已隱藏網格與尺寸標註');
}

function toggleQuality() {
  state.highQuality = !state.highQuality;
  if (btnQuality) {
    btnQuality.classList.toggle('active', state.highQuality);
    btnQuality.textContent = state.highQuality ? 'Q 極致畫質' : 'Q 標準流暢';
  }
  syncComposerCamera();
  showToast(state.highQuality ? '已開啟 2026 極致後製（GTAO 環境遮蔽 + 微光溢散）' : '已切換為標準流暢渲染模式');
}

function trySitOrStand() {
  if (state.viewMode !== 'fps') return;
  if (state.isSitting) {
    standUp();
    return;
  }
  let closest = null;
  let minD = 2.0;
  for (const t of sittableTargets) {
    const d = Math.hypot(camera.position.x - t.center.x, camera.position.z - t.center.z);
    if (d < minD) {
      minD = d;
      closest = t;
    }
  }
  if (!closest) {
    showToast('請先走近客廳沙發、主臥床或次臥床再按 F 試坐');
    return;
  }
  state.savedStandPos.copy(camera.position);
  state.isSitting = true;
  state.sitTarget = closest;
  camera.position.set(closest.sitPos.x, EYE_SIT, closest.sitPos.z);
  const dx = closest.lookAt.x - closest.sitPos.x;
  const dy = closest.lookAt.y - EYE_SIT;
  const dz = closest.lookAt.z - closest.sitPos.z;
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  camera.rotation.order = 'YXZ';
  camera.rotation.set(pitch, yaw, 0);
  infoViewEl.textContent = `試坐體驗：${closest.name} (${EYE_SIT}m)`;
  showToast(`已坐上${closest.name}（按 WASD 或 F 起身）`);
}

function standUp() {
  if (!state.isSitting) return;
  state.isSitting = false;
  state.sitTarget = null;
  camera.position.set(state.savedStandPos.x, state.isCrouching ? EYE_CROUCH : EYE_STAND, state.savedStandPos.z);
  infoViewEl.textContent = `第一人稱遊走 (${(state.isCrouching ? EYE_CROUCH : EYE_STAND).toFixed(2)}m)`;
}

// =========================================================
// 13. 滑動式 AABB 防穿牆碰撞檢測（與原版 100% 精準一致）
// =========================================================
function isBlockedAt(x, z) {
  if (x < -0.05 || x > 8.10 || z < -0.70 || z > 6.50) return true;

  for (let i = 0; i < staticColliders.length; i++) {
    const b = staticColliders[i];
    if (
      x + PLAYER_RADIUS > b.minX &&
      x - PLAYER_RADIUS < b.maxX &&
      z + PLAYER_RADIUS > b.minZ &&
      z - PLAYER_RADIUS < b.maxZ
    ) {
      return true;
    }
  }

  for (let i = 0; i < doorEntities.length; i++) {
    const d = doorEntities[i];
    if (d.progress >= 0.45) continue;
    const b = d.closedBox;
    if (
      x + PLAYER_RADIUS > b.minX &&
      x - PLAYER_RADIUS < b.maxX &&
      z + PLAYER_RADIUS > b.minZ &&
      z - PLAYER_RADIUS < b.maxZ
    ) {
      return true;
    }
  }
  return false;
}

function movePlayerWithSlidingCollision(dx, dz) {
  const curX = camera.position.x;
  const curZ = camera.position.z;

  if (!isBlockedAt(curX + dx, curZ)) {
    camera.position.x = curX + dx;
  }
  if (!isBlockedAt(camera.position.x, curZ + dz)) {
    camera.position.z = curZ + dz;
  }
  state.savedStandPos.copy(camera.position);
}

// =========================================================
// 14. 準心射線互動偵測與所在空間判定
// =========================================================
const raycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);
let currentHitInteract = null;

function updateInteractionRaycast() {
  if (state.viewMode !== 'fps' || !fpsControls.isLocked) {
    currentHitInteract = null;
    crosshair.classList.remove('highlight');
    interactPrompt.classList.remove('visible');
    return;
  }

  raycaster.setFromCamera(centerNDC, camera);
  raycaster.far = INTERACT_RANGE;
  const hits = raycaster.intersectObjects(interactables, false);

  if (hits.length > 0 && hits[0].object.userData.interact) {
    currentHitInteract = hits[0].object.userData.interact;
    crosshair.classList.add('highlight');
    promptKeyEl.textContent = 'E';
    promptTextEl.textContent = currentHitInteract.getPrompt();
    interactPrompt.classList.add('visible');
    return;
  }

  currentHitInteract = null;
  crosshair.classList.remove('highlight');

  if (!state.isSitting) {
    for (const t of sittableTargets) {
      const d = Math.hypot(camera.position.x - t.center.x, camera.position.z - t.center.z);
      if (d < 1.65) {
        promptKeyEl.textContent = 'F';
        promptTextEl.textContent = `坐上${t.name}體驗視角`;
        interactPrompt.classList.add('visible');
        return;
      }
    }
  } else {
    promptKeyEl.textContent = 'F';
    promptTextEl.textContent = '起身離開座位（或按 WASD）';
    interactPrompt.classList.add('visible');
    return;
  }

  interactPrompt.classList.remove('visible');
}

function updateThirdPersonCamera(dt) {
  if (!aiHuman || !aiCtrl) return;
  const hPos = aiHuman.root.position;
  // 配合 160cm 身高精準設定攝影機跟隨高度
  const targetPivotY = aiCtrl.state.isSitting ? 0.94 : aiCtrl.state.isCrouching ? 0.94 : 1.24;
  const followFactor = 1 - Math.exp(-9.5 * dt);
  tpsCam.pivot.x = THREE.MathUtils.lerp(tpsCam.pivot.x, hPos.x, followFactor);
  tpsCam.pivot.y = THREE.MathUtils.lerp(tpsCam.pivot.y, targetPivotY, followFactor);
  tpsCam.pivot.z = THREE.MathUtils.lerp(tpsCam.pivot.z, hPos.z, followFactor);

  // 計算理想球面攝影機方向（含微幅越肩偏移，呈現 3A 遊戲電影構圖）
  const cosP = Math.cos(tpsCam.pitch);
  const sinP = Math.sin(tpsCam.pitch);
  const dirX = Math.sin(tpsCam.yaw) * cosP;
  const dirY = sinP;
  const dirZ = Math.cos(tpsCam.yaw) * cosP;

  // 右手橫向偏移（隨距離動態縮減，貼牆時自動置中）
  const rightX = Math.cos(tpsCam.yaw);
  const rightZ = -Math.sin(tpsCam.yaw);
  const shoulderShift = 0.14 * THREE.MathUtils.clamp((tpsCam.currentDist - 0.8) / 1.4, 0, 1);

  const originX = tpsCam.pivot.x + rightX * shoulderShift;
  const originY = tpsCam.pivot.y;
  const originZ = tpsCam.pivot.z + rightZ * shoulderShift;

  tpsDirVec.set(dirX, dirY, dirZ).normalize();
  tpsRaycaster.set(new THREE.Vector3(originX, originY, originZ), tpsDirVec);
  tpsRaycaster.near = 0.05;
  tpsRaycaster.far = tpsCam.targetDist + 0.25;

  let safeDist = tpsCam.targetDist;
  const hits = tpsRaycaster.intersectObjects(cameraObstacleMeshes, false);
  if (hits.length > 0 && hits[0].distance < safeDist + 0.18) {
    safeDist = Math.max(0.58, hits[0].distance - 0.18);
  }

  // 撞牆拉近要迅速避免穿牆，離開牆面時柔和拉回原距離
  const distLambda = safeDist < tpsCam.currentDist ? 18.0 : 5.5;
  tpsCam.currentDist = THREE.MathUtils.lerp(tpsCam.currentDist, safeDist, 1 - Math.exp(-distLambda * dt));

  tpsDesiredPos.set(
    originX + tpsDirVec.x * tpsCam.currentDist,
    THREE.MathUtils.clamp(originY + tpsDirVec.y * tpsCam.currentDist, 0.34, 2.66),
    originZ + tpsDirVec.z * tpsCam.currentDist
  );

  camera.position.copy(tpsDesiredPos);
  camera.lookAt(
    tpsCam.pivot.x + rightX * (shoulderShift * 0.45),
    tpsCam.pivot.y - 0.08,
    tpsCam.pivot.z + rightZ * (shoulderShift * 0.45)
  );
}

function updateThirdPersonPrompt() {
  if (state.viewMode !== 'tps' || !aiCtrl) return;
  const near = aiCtrl.findNearestInteraction();
  if (near) {
    promptKeyEl.textContent = 'E';
    promptTextEl.textContent = near.getPrompt();
    interactPrompt.classList.add('visible');
    return;
  }
  if (aiCtrl.state.isSitting && !aiCtrl.state.autonomous) {
    promptKeyEl.textContent = 'F';
    promptTextEl.textContent = '起身離開座位（或按 WASD）';
    interactPrompt.classList.add('visible');
    return;
  }
  const seat = aiCtrl.findNearestSeat();
  if (seat) {
    promptKeyEl.textContent = 'F';
    promptTextEl.textContent = `坐上${seat.name}`;
    interactPrompt.classList.add('visible');
    return;
  }
  interactPrompt.classList.remove('visible');
}

function updateAiBubbleProjection() {
  if (!aiBubbleEl || !aiHuman || !aiCtrl) return;
  if (state.viewMode === 'plan' || state.viewMode === 'exterior' || !aiHuman.root.visible) {
    aiBubbleEl.style.display = 'none';
    return;
  }
  const anchor = new THREE.Vector3(
    aiHuman.root.position.x,
    aiCtrl.state.isSitting ? 1.42 : aiCtrl.state.isCrouching ? 1.38 : 1.76,
    aiHuman.root.position.z
  );
  const distToCam = anchor.distanceTo(activeCamera.position);
  if (distToCam > 18 || distToCam < 0.55) {
    aiBubbleEl.style.display = 'none';
    return;
  }
  anchor.project(activeCamera);
  if (anchor.z > 1 || Math.abs(anchor.x) > 1.05 || Math.abs(anchor.y) > 1.05) {
    aiBubbleEl.style.display = 'none';
    return;
  }
  aiBubbleEl.style.display = 'flex';
  aiBubbleEl.style.left = `${(anchor.x * 0.5 + 0.5) * window.innerWidth}px`;
  aiBubbleEl.style.top = `${(-anchor.y * 0.5 + 0.5) * window.innerHeight}px`;
}

function updateCurrentRoomHUD() {
  if (!state.floorplan) return;
  const refPos = state.viewMode === 'tps' && aiHuman ? aiHuman.root.position : camera.position;
  const px = refPos.x;
  const pz = refPos.z;
  for (const r of state.floorplan.rooms) {
    if (px >= r.x && px <= r.x + r.width && pz >= r.z && pz <= r.z + r.depth) {
      infoRoomEl.textContent = `${r.name}（${r.labelSize}）`;
      return;
    }
  }
  infoRoomEl.textContent = '玄關入口／建築外部';
}

function updateRoomLabelsProjection() {
  if (!state.showGridAndLabels) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const v = new THREE.Vector3();
  roomLabelAnchors.forEach((item) => {
    v.copy(item.pos).project(activeCamera);
    if (v.z > 1) {
      item.el.style.display = 'none';
      return;
    }
    item.el.style.display = 'block';
    item.el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
    item.el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
  });
}

// =========================================================
// 15. 事件監聽（風格按鈕、鍵盤快捷鍵 1/2/3、滑鼠鎖定、視窗縮放）
// =========================================================
styleButtons.forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    applyDecorStyle(btn.dataset.style);
  });
});

fpsControls.addEventListener('lock', () => {
  startOverlay.classList.add('hidden');
  crosshair.classList.add('visible');
});

fpsControls.addEventListener('unlock', () => {
  crosshair.classList.remove('visible');
  interactPrompt.classList.remove('visible');
  if (state.viewMode === 'fps') {
    startOverlay.classList.remove('hidden');
  }
});

btnEnterFps.addEventListener('click', () => setViewMode('fps', true));
if (btnEnterTps) btnEnterTps.addEventListener('click', () => setViewMode('tps', false));
btnEnterOrbit.addEventListener('click', () => setViewMode('orbit', false));
if (btnEnterExterior) btnEnterExterior.addEventListener('click', () => setViewMode('exterior', false));

btnView.addEventListener('click', () => {
  setViewMode(state.viewMode === 'orbit' ? 'fps' : 'orbit', true);
});

if (btnExterior) {
  btnExterior.addEventListener('click', () => {
    setViewMode(state.viewMode === 'exterior' ? 'fps' : 'exterior', true);
  });
}

if (btnTps) {
  btnTps.addEventListener('click', () => {
    setViewMode(state.viewMode === 'tps' ? 'fps' : 'tps', true);
  });
}

if (btnAiToggle) {
  btnAiToggle.addEventListener('click', () => {
    if (!aiCtrl) return;
    aiCtrl.setAutonomous(!aiCtrl.state.autonomous);
    syncAiHudButtons();
  });
}

if (btnAiNext) {
  btnAiNext.addEventListener('click', () => {
    if (!aiCtrl) return;
    aiCtrl.startActivity(null, true);
    syncAiHudButtons();
  });
}

if (aiTaskSelect) {
  aiTaskSelect.addEventListener('change', (e) => {
    const taskId = e.target.value;
    if (!taskId || !aiCtrl) return;
    aiCtrl.startActivity(taskId, true);
    syncAiHudButtons();
    if (state.viewMode === 'fps') {
      setViewMode('tps', false);
    }
    e.target.value = '';
  });
}

// 第三人稱滑鼠拖曳環繞鏡頭與滾輪縮放視距
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (state.viewMode !== 'tps') return;
  if (e.button !== 0 && e.button !== 2) return;
  tpsCam.isDragging = true;
  tpsCam.lastPointerX = e.clientX;
  tpsCam.lastPointerY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (state.viewMode !== 'tps' || !tpsCam.isDragging) return;
  const dx = e.clientX - tpsCam.lastPointerX;
  const dy = e.clientY - tpsCam.lastPointerY;
  tpsCam.lastPointerX = e.clientX;
  tpsCam.lastPointerY = e.clientY;
  tpsCam.yaw -= dx * 0.0068;
  tpsCam.pitch = THREE.MathUtils.clamp(tpsCam.pitch + dy * 0.0052, -0.18, 0.92);
});

window.addEventListener('pointerup', () => {
  tpsCam.isDragging = false;
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (state.viewMode !== 'tps') return;
    e.preventDefault();
    tpsCam.targetDist = THREE.MathUtils.clamp(tpsCam.targetDist + e.deltaY * 0.0018, 1.15, 3.6);
  },
  { passive: false }
);

if (btnPlan) {
  btnPlan.addEventListener('click', () => {
    setViewMode(state.viewMode === 'plan' ? 'fps' : 'plan', true);
  });
}

btnLight.addEventListener('click', () => {
  state.lightMode = (state.lightMode + 1) % LIGHT_MODES.length;
  updateSunAndLighting();
  showToast(`已切換燈光氛圍：${LIGHT_MODES[state.lightMode].name}`);
});

btnTv.addEventListener('click', () => cycleTVInches());
btnGrid.addEventListener('click', () => toggleGridAndLabels());
if (btnQuality) btnQuality.addEventListener('click', () => toggleQuality());

sunSlider.addEventListener('input', (e) => {
  state.sunHour = parseFloat(e.target.value);
  if (state.lightMode !== 0) {
    state.lightMode = 0;
  }
  updateSunAndLighting();
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const code = e.code;

  if (code === 'KeyW' || code === 'ArrowUp') state.moveKeys.w = true;
  if (code === 'KeyS' || code === 'ArrowDown') state.moveKeys.s = true;
  if (code === 'KeyA' || code === 'ArrowLeft') state.moveKeys.a = true;
  if (code === 'KeyD' || code === 'ArrowRight') state.moveKeys.d = true;
  if (code === 'ShiftLeft' || code === 'ShiftRight') state.moveKeys.shift = true;

  // 數字鍵 1 / 2 / 3 隨時一鍵切換三種裝潢風格！
  if (code === 'Digit1') applyDecorStyle('modern');
  if (code === 'Digit2') applyDecorStyle('japandi');
  if (code === 'Digit3') applyDecorStyle('luxury');

  if (code === 'KeyC') {
    if (state.viewMode === 'fps' && !state.isSitting) {
      state.isCrouching = !state.isCrouching;
      const h = state.isCrouching ? EYE_CROUCH : EYE_STAND;
      infoViewEl.textContent = `第一人稱${state.isCrouching ? '蹲姿' : '遊走'} (${h.toFixed(2)}m)`;
    } else if (state.viewMode === 'tps' && aiCtrl) {
      aiCtrl.toggleManualCrouch();
      syncAiHudButtons();
    }
  }

  if (code === 'KeyE') {
    if (state.viewMode === 'fps' && currentHitInteract) {
      currentHitInteract.action();
    } else if (state.viewMode === 'tps' && aiCtrl) {
      aiCtrl.triggerManualInteract();
      syncAiHudButtons();
    }
  }

  if (code === 'KeyF') {
    if (state.viewMode === 'fps') {
      trySitOrStand();
    } else if (state.viewMode === 'tps' && aiCtrl) {
      aiCtrl.tryManualSitOrStand();
      syncAiHudButtons();
    }
  }

  if (code === 'KeyT') cycleTVInches();

  if (code === 'KeyB') {
    setViewMode(state.viewMode === 'tps' ? 'fps' : 'tps', true);
  }
  if (code === 'KeyI' && aiCtrl) {
    aiCtrl.setAutonomous(!aiCtrl.state.autonomous);
    syncAiHudButtons();
  }
  if (code === 'KeyN' && aiCtrl) {
    aiCtrl.startActivity(null, true);
    syncAiHudButtons();
  }

  if (code === 'KeyL') {
    state.lightMode = (state.lightMode + 1) % LIGHT_MODES.length;
    updateSunAndLighting();
    showToast(`燈光模式：${LIGHT_MODES[state.lightMode].name}`);
  }

  if (code === 'KeyV') setViewMode(state.viewMode === 'orbit' ? 'fps' : 'orbit', true);
  if (code === 'KeyO') setViewMode(state.viewMode === 'exterior' ? 'fps' : 'exterior', true);
  if (code === 'KeyP') setViewMode(state.viewMode === 'plan' ? 'fps' : 'plan', true);
  if (code === 'KeyG') toggleGridAndLabels();
  if (code === 'KeyQ') toggleQuality();
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') state.moveKeys.w = false;
  if (code === 'KeyS' || code === 'ArrowDown') state.moveKeys.s = false;
  if (code === 'KeyA' || code === 'ArrowLeft') state.moveKeys.a = false;
  if (code === 'KeyD' || code === 'ArrowRight') state.moveKeys.d = false;
  if (code === 'ShiftLeft' || code === 'ShiftRight') state.moveKeys.shift = false;
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const frustumH = 9.6;
  orthoCamera.left = (-frustumH * aspect) / 2;
  orthoCamera.right = (frustumH * aspect) / 2;
  orthoCamera.top = frustumH / 2;
  orthoCamera.bottom = -frustumH / 2;
  orthoCamera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  }
  if (gtaoPass) gtaoPass.setSize(w, h);
  if (bloomPass) bloomPass.setSize(w, h);
});

// =========================================================
// 16. 主動畫迴圈
// =========================================================
const clock = new THREE.Clock();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  for (let i = 0; i < doorEntities.length; i++) {
    const d = doorEntities[i];
    const target = d.isOpen ? 1 : 0;
    if (Math.abs(d.progress - target) > 0.001) {
      d.progress += (target - d.progress) * Math.min(1, dt * 8.5);
      d.pivot.rotation.y = d.baseRotY + d.openRad * d.progress;
    }
  }

  for (let i = 0; i < animatedUpdaters.length; i++) {
    animatedUpdaters[i](dt, elapsed);
  }

  // 更新 1:1 真實比例 AI 人類與室內尋路互動大腦（全視角持續生動運作！）
  if (aiCtrl) {
    if (state.viewMode === 'tps') {
      const hasMove = state.moveKeys.w || state.moveKeys.s || state.moveKeys.a || state.moveKeys.d;
      if (hasMove) {
        camera.getWorldDirection(forwardVec);
        forwardVec.y = 0;
        if (forwardVec.lengthSq() < 0.0001) forwardVec.set(0, 0, -1);
        forwardVec.normalize();
        rightVec.crossVectors(forwardVec, camera.up).normalize();

        let mx = 0;
        let mz = 0;
        if (state.moveKeys.w) { mx += forwardVec.x; mz += forwardVec.z; }
        if (state.moveKeys.s) { mx -= forwardVec.x; mz -= forwardVec.z; }
        if (state.moveKeys.d) { mx += rightVec.x; mz += rightVec.z; }
        if (state.moveKeys.a) { mx -= rightVec.x; mz -= rightVec.z; }

        const speed = (state.moveKeys.shift ? 2.55 : 1.45) * (aiCtrl.state.isCrouching ? 0.62 : 1.0);
        const wasAuto = aiCtrl.state.autonomous;
        aiCtrl.moveManual(mx, mz, speed, dt);
        if (wasAuto) syncAiHudButtons();
      } else if (!aiCtrl.state.autonomous && !aiCtrl.state.isSitting) {
        aiCtrl.moveManual(0, 0, 0, dt);
      }
    }
    aiCtrl.update(dt, elapsed);
  }

  if (state.viewMode === 'fps') {
    const hasMove = state.moveKeys.w || state.moveKeys.s || state.moveKeys.a || state.moveKeys.d;
    if (fpsControls.isLocked && hasMove) {
      if (state.isSitting) standUp();

      const speed = (state.moveKeys.shift ? 3.2 : 1.9) * (state.isCrouching ? 0.65 : 1.0);
      camera.getWorldDirection(forwardVec);
      forwardVec.y = 0;
      forwardVec.normalize();
      rightVec.crossVectors(forwardVec, camera.up).normalize();

      let mx = 0;
      let mz = 0;
      if (state.moveKeys.w) { mx += forwardVec.x; mz += forwardVec.z; }
      if (state.moveKeys.s) { mx -= forwardVec.x; mz -= forwardVec.z; }
      if (state.moveKeys.d) { mx += rightVec.x; mz += rightVec.z; }
      if (state.moveKeys.a) { mx -= rightVec.x; mz -= rightVec.z; }

      const len = Math.hypot(mx, mz);
      if (len > 0.001) {
        movePlayerWithSlidingCollision((mx / len) * speed * dt, (mz / len) * speed * dt);
      }
    }

    const targetY = state.isSitting ? EYE_SIT : state.isCrouching ? EYE_CROUCH : EYE_STAND;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 10);

    // 第一人稱時可遇見屋內的 AI 人類；僅在距離過近 (< 0.42m) 時暫隱避免鏡頭穿模
    if (aiHuman) {
      const d = Math.hypot(
        camera.position.x - aiHuman.root.position.x,
        camera.position.z - aiHuman.root.position.z
      );
      aiHuman.root.visible = d > 0.42;
    }

    updateInteractionRaycast();
    updateCurrentRoomHUD();
  } else if (state.viewMode === 'tps') {
    updateThirdPersonCamera(dt);
    updateThirdPersonPrompt();
    updateCurrentRoomHUD();
  } else if (state.viewMode === 'orbit' || state.viewMode === 'exterior') {
    orbitControls.update();
  } else if (state.viewMode === 'plan') {
    planControls.update();
  }

  updateRoomLabelsProjection();
  updateAiBubbleProjection();

  if (composer && state.highQuality && state.viewMode !== 'plan') {
    composer.render();
  } else {
    renderer.render(scene, activeCamera);
  }
}

// =========================================================
// 17. 啟動載入 floorplan.json（零修改主體結構）
// =========================================================
async function init() {
  try {
    const res = await fetch('./floorplan.json');
    if (!res.ok) throw new Error(`無法載入 floorplan.json (HTTP ${res.status})`);
    const fp = await res.json();
    state.floorplan = fp;

    buildRooms(fp);
    buildArchitecture(fp);
    buildDoors(fp);
    buildFurniture(fp);
    updateTVSize(55);

    // 建立 1:1 真實比例精緻 AI 人類並啟動室內尋路互動引擎
    aiHuman = createDetailedHuman();
    aiHuman.root.position.set(4.15, 0, 3.65);
    aiHuman.root.rotation.y = Math.PI;
    scene.add(aiHuman.root);

    aiBubbleEl = document.createElement('div');
    aiBubbleEl.className = 'ai-bubble';
    aiBubbleEl.innerHTML = '<span class="ai-dot"></span><span class="ai-bubble-text">準備探索住宅...</span>';
    aiBubbleEl.style.display = 'none';
    labelsLayer.appendChild(aiBubbleEl);

    aiCtrl = createHumanAIController({
      human: aiHuman,
      floorplan: fp,
      staticColliders,
      doorEntities,
      interactRegistry,
      sittableTargets,
      onStatusChange: (text) => {
        if (infoAiEl) infoAiEl.textContent = text;
        if (aiBubbleEl) {
          const span = aiBubbleEl.querySelector('.ai-bubble-text');
          if (span) span.textContent = text;
        }
      },
      onToast: (msg) => showToast(msg),
    });

    // 填充右上角「指派 AI 家具互動」快速選單
    if (aiTaskSelect) {
      aiCtrl.activities.forEach((act) => {
        const opt = document.createElement('option');
        opt.value = act.id;
        opt.textContent = `${act.room} · ${act.label}`;
        aiTaskSelect.appendChild(opt);
      });
    }
    syncAiHudButtons();

    applyDecorStyle('modern', true); // 預設以現代極簡風啟動
    exteriorBackdrop.setViewVisibility(state.viewMode);

    const spawn = fp.meta.playerSpawn;
    camera.position.set(spawn.x, EYE_STAND, spawn.z);
    state.savedStandPos.copy(camera.position);
    camera.lookAt(spawn.x, EYE_STAND, 1.5);
    syncComposerCamera();

    animate();
  } catch (err) {
    console.error(err);
    showToast(`初始化失敗：${err.message}`);
  }
}

init();
