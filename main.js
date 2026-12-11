/**
 * main.js — A2 戶型 1:1 Three.js r170 互動屋核心引擎
 * 讀取 floorplan.json 動態建置所有牆體、門洞、窗洞、管道間與可互動家電家具。
 */
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createOakFloorTextures,
  createWallTextures,
  createBathTileTextures,
  createBalconyTileTextures,
  createWoodFurnitureTexture,
  createFabricTexture,
  createQuartzTexture,
  createDynamicTVScreen,
} from './textures.js';

// =========================================================
// 全域狀態管理
// =========================================================
const state = {
  floorplan: null,
  viewMode: 'fps', // 'fps' | 'orbit'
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
const INTERACT_RANGE = 2.3;

// =========================================================
// DOM 參考
// =========================================================
const container = document.getElementById('canvas-container');
const labelsLayer = document.getElementById('labels-layer');
const startOverlay = document.getElementById('start-overlay');
const crosshair = document.getElementById('crosshair');
const interactPrompt = document.getElementById('interact-prompt');
const promptKeyEl = document.getElementById('prompt-key');
const promptTextEl = document.getElementById('prompt-text');
const toastEl = document.getElementById('toast');

const infoRoomEl = document.getElementById('info-room');
const infoViewEl = document.getElementById('info-view');
const infoLightEl = document.getElementById('info-light');
const infoTvEl = document.getElementById('info-tv');
const tvAdviceEl = document.getElementById('tv-advice');

const sunSlider = document.getElementById('sun-slider');
const sunTimeLabel = document.getElementById('sun-time-label');
const btnView = document.getElementById('btn-view');
const btnPlan = document.getElementById('btn-plan');
const btnLight = document.getElementById('btn-light');
const btnTv = document.getElementById('btn-tv');
const btnGrid = document.getElementById('btn-grid');
const btnEnterFps = document.getElementById('btn-enter-fps');
const btnEnterOrbit = document.getElementById('btn-enter-orbit');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2200);
}

// =========================================================
// Three.js 基礎場景、渲染器與攝影機
// =========================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfdce8);
scene.fog = new THREE.Fog(0xdbe4ec, 22, 55);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.05, 80);

// 零透視畸變的 2D 建築平面圖正交攝影機（按 P 鍵切換，1:1 直接與建商平面圖疊圖比對）
function createOrthoCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  const frustumH = 9.6;
  const cam = new THREE.OrthographicCamera(
    (-frustumH * aspect) / 2,
    (frustumH * aspect) / 2,
    frustumH / 2,
    -frustumH / 2,
    0.1,
    50
  );
  cam.position.set(4.1, 18, 2.7);
  cam.up.set(0, 0, -1); // 北側朝畫面正上方
  cam.lookAt(4.1, 0, 2.7);
  return cam;
}
const orthoCamera = createOrthoCamera();
let activeCamera = camera;

const fpsControls = new PointerLockControls(camera, renderer.domElement);
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.08;
orbitControls.maxPolarAngle = Math.PI * 0.47;
orbitControls.minDistance = 4.0;
orbitControls.maxDistance = 30;
orbitControls.enabled = false;

const planControls = new OrbitControls(orthoCamera, renderer.domElement);
planControls.enableRotate = false; // 2D 平面圖鎖定垂直正俯視，支援滾輪縮放與拖曳平移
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

const staticColliders = []; // { minX, maxX, minZ, maxZ, tag }
const doorEntities = []; // 門片動畫與動態碰撞管理
const interactables = []; // 所有射線可互動網格
const sittableTargets = []; // 可試坐物件（沙發、主臥床、次臥床）
const roomLights = []; // 室內吸頂燈 PointLight + 燈罩材質
const animatedUpdaters = []; // 每幀更新動畫（火焰、水流、洗衣機滾筒、電視）
const roomLabelAnchors = []; // { el, pos: THREE.Vector3 }

let tvEntity = null;
let tvScreenCtrl = null;

// =========================================================
// 光照系統（環境光 + 模擬日照陽光 + 室內分區暖光）
// =========================================================
const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0x9b8b75, 0.78);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4de, 2.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 30;
sunLight.shadow.camera.left = -10;
sunLight.shadow.camera.right = 10;
sunLight.shadow.camera.top = 10;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.025;
sunLight.target.position.set(4.1, 0, 3.0);
scene.add(sunLight);
scene.add(sunLight.target);

// 外部基地地坪（讓窗外與上帝視角更完整美觀）
const outerGround = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x3b3834, roughness: 0.95 })
);
outerGround.rotation.x = -Math.PI / 2;
outerGround.position.set(4.1, -0.06, 3.0);
outerGround.receiveShadow = true;
scene.add(outerGround);

// =========================================================
// 共用材質庫（Canvas 程序化 PBR）
// =========================================================
function buildMaterials() {
  const oak = createOakFloorTextures(3, 3);
  const wall = createWallTextures(2, 1.5);
  const bathTile = createBathTileTextures(2.4, 1.6);
  const balconyTile = createBalconyTileTextures(3, 2);
  const lightWoodTex = createWoodFurnitureTexture('light');
  const warmWoodTex = createWoodFurnitureTexture('warm');
  const sofaFabricTex = createFabricTexture('#ddd5c6', 5);
  const rugTex = createFabricTexture('#e5dfd2', 8);
  const bedSheetTex = createFabricTexture('#f2ede4', 5);
  const quiltTex = createFabricTexture('#cfc3b0', 4);
  const quartzTex = createQuartzTexture();

  return {
    oakFloor: new THREE.MeshStandardMaterial({
      map: oak.map,
      bumpMap: oak.bumpMap,
      bumpScale: 0.006,
      roughness: 0.52,
      metalness: 0.02,
    }),
    wallInterior: new THREE.MeshStandardMaterial({
      map: wall.map,
      bumpMap: wall.bumpMap,
      bumpScale: 0.003,
      roughness: 0.86,
      metalness: 0.0,
    }),
    wallExterior: new THREE.MeshStandardMaterial({
      color: 0xd7d1c8,
      roughness: 0.9,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0xf7f4ef,
      roughness: 0.92,
    }),
    bathFloor: new THREE.MeshStandardMaterial({
      map: bathTile.map,
      bumpMap: bathTile.bumpMap,
      bumpScale: 0.007,
      roughness: 0.42,
      metalness: 0.04,
    }),
    balconyFloor: new THREE.MeshStandardMaterial({
      map: balconyTile.map,
      bumpMap: balconyTile.bumpMap,
      bumpScale: 0.009,
      roughness: 0.78,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x9c9890,
      roughness: 0.94,
    }),
    lightWood: new THREE.MeshStandardMaterial({
      map: lightWoodTex,
      roughness: 0.48,
      metalness: 0.02,
    }),
    warmWood: new THREE.MeshStandardMaterial({
      map: warmWoodTex,
      roughness: 0.45,
      metalness: 0.03,
    }),
    entryWood: new THREE.MeshStandardMaterial({
      map: warmWoodTex,
      color: 0xb68b62,
      roughness: 0.4,
      metalness: 0.06,
    }),
    sofaFabric: new THREE.MeshStandardMaterial({
      map: sofaFabricTex,
      roughness: 0.9,
    }),
    rugFabric: new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.95,
    }),
    bedSheet: new THREE.MeshStandardMaterial({
      map: bedSheetTex,
      roughness: 0.88,
    }),
    quilt: new THREE.MeshStandardMaterial({
      map: quiltTex,
      roughness: 0.9,
    }),
    pillow: new THREE.MeshStandardMaterial({
      color: 0xf7f4ee,
      roughness: 0.85,
    }),
    quartz: new THREE.MeshStandardMaterial({
      map: quartzTex,
      roughness: 0.25,
      metalness: 0.04,
    }),
    ceramic: new THREE.MeshStandardMaterial({
      color: 0xf8f8f6,
      roughness: 0.16,
      metalness: 0.02,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x2c2f33,
      roughness: 0.35,
      metalness: 0.72,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xdde2e6,
      roughness: 0.18,
      metalness: 0.88,
    }),
    applianceWhite: new THREE.MeshStandardMaterial({
      color: 0xf0efec,
      roughness: 0.26,
      metalness: 0.15,
    }),
    fridgeSilver: new THREE.MeshStandardMaterial({
      color: 0xd4d6d9,
      roughness: 0.28,
      metalness: 0.55,
    }),
    glassWindow: new THREE.MeshPhysicalMaterial({
      color: 0xdff0f8,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    glassShower: new THREE.MeshPhysicalMaterial({
      color: 0xdcf4f7,
      transparent: true,
      opacity: 0.28,
      roughness: 0.06,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    mirror: new THREE.MeshStandardMaterial({
      color: 0xdbe6ec,
      roughness: 0.06,
      metalness: 0.92,
    }),
    leafGreen: new THREE.MeshStandardMaterial({
      color: 0x4b7447,
      roughness: 0.65,
      side: THREE.DoubleSide,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xc2bcb2,
      roughness: 0.82,
    }),
  };
}

const mats = buildMaterials();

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

// =========================================================
// 1. 建構空間地板、天花板與室內燈具
// =========================================================
function buildRooms(fp) {
  const ceilH = fp.meta.ceilingHeight;

  fp.rooms.forEach((r) => {
    let floorMat = mats.oakFloor;
    if (r.floorType === 'tile') floorMat = mats.bathFloor;
    else if (r.floorType === 'balcony_tile') floorMat = mats.balconyFloor;
    else if (r.floorType === 'concrete') floorMat = mats.concrete;

    // 依真實尺寸複製貼圖比例，避免磁磚或木板被拉伸
    const matInstance = floorMat.clone();
    if (matInstance.map) {
      matInstance.map = matInstance.map.clone();
      matInstance.map.needsUpdate = true;
      const scale = r.floorType === 'wood' ? 0.55 : r.floorType === 'tile' ? 0.85 : 1.0;
      matInstance.map.repeat.set(Math.max(1, r.width * scale), Math.max(1, r.depth * scale));
    }
    if (matInstance.bumpMap) {
      matInstance.bumpMap = matInstance.bumpMap.clone();
      matInstance.bumpMap.needsUpdate = true;
      const scale = r.floorType === 'wood' ? 0.55 : r.floorType === 'tile' ? 0.85 : 1.0;
      matInstance.bumpMap.repeat.set(Math.max(1, r.width * scale), Math.max(1, r.depth * scale));
    }

    const floorMesh = makeBox(r.width, 0.05, r.depth, matInstance, false, true);
    floorMesh.position.set(r.x + r.width / 2, -0.025, r.z + r.depth / 2);
    scene.add(floorMesh);

    if (r.hasCeiling) {
      const ceilMesh = makeBox(r.width + 0.14, 0.08, r.depth + 0.14, mats.ceiling, false, true);
      ceilMesh.position.set(r.x + r.width / 2, ceilH + 0.04, r.z + r.depth / 2);
      ceilingGroup.add(ceilMesh);
    }

    // 房間燈具與暖色點光源
    (r.lights || []).forEach((l) => {
      const fixtureGroup = new THREE.Group();
      fixtureGroup.position.set(l.x, ceilH, l.z);

      const isDiningPendant = l.name.includes('吊燈');
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff7e6,
        emissive: 0xffe4b8,
        emissiveIntensity: 0.7,
        roughness: 0.3,
      });

      if (isDiningPendant) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.65, 8), mats.darkMetal);
        rod.position.y = -0.325;
        fixtureGroup.add(rod);

        const shade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.24, 0.16, 20, 1, false),
          mats.lightWood
        );
        shade.position.y = -0.68;
        fixtureGroup.add(shade);

        const diffuser = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), bulbMat);
        diffuser.rotation.x = Math.PI / 2;
        diffuser.position.y = -0.755;
        fixtureGroup.add(diffuser);
      } else {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.045, 24), mats.lightWood);
        rim.position.y = -0.022;
        fixtureGroup.add(rim);

        const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 24), bulbMat);
        diffuser.position.y = -0.046;
        fixtureGroup.add(diffuser);
      }

      ceilingGroup.add(fixtureGroup);

      const pt = new THREE.PointLight(0xffebd0, l.intensity * 0.65, 6.2, 1.8);
      pt.position.set(l.x, isDiningPendant ? ceilH - 0.82 : ceilH - 0.22, l.z);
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

  // 建立 1 公尺地板輔助網格（G 鍵切換）
  const gridHelper = new THREE.GridHelper(12, 12, 0xe7be89, 0x998e7e);
  gridHelper.position.set(4.0, 0.015, 3.0);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.55;
  gridGroup.add(gridHelper);
}

// =========================================================
// 2. 建構牆體、門洞過梁、窗戶、陽台欄杆與封閉管道間
// =========================================================
function buildArchitecture(fp) {
  // 牆段
  fp.walls.forEach((w) => {
    const mesh = makeBox(
      w.w,
      w.h,
      w.d,
      w.type === 'exterior' ? mats.wallInterior : mats.wallInterior,
      true,
      true
    );
    mesh.position.set(w.x + w.w / 2, w.y + w.h / 2, w.z + w.d / 2);
    scene.add(mesh);

    // 牆面木色細踢腳板（非過梁段）
    if (w.y === 0 && w.h >= 0.5) {
      const skirt = makeBox(w.w + 0.008, 0.075, w.d + 0.008, mats.lightWood, false, true);
      skirt.position.set(w.x + w.w / 2, 0.0375, w.z + w.d / 2);
      scene.add(skirt);
    }

    // 僅高度涵蓋人體範圍（y < 1.8）的牆段加入碰撞箱，門洞過梁絕不阻擋通行
    if (w.y < 1.8) {
      addCollider(w.x, w.x + w.w, w.z, w.z + w.d, `wall:${w.id}`);
    }
  });

  // 窗戶（含深霧灰鋁框與清玻璃，支援 horizontal 水平與 vertical 垂直方向）
  fp.windows.forEach((win) => {
    const grp = new THREE.Group();
    const isVert = win.orientation === 'vertical';
    const cx = isVert ? win.x : win.x + win.width / 2;
    const cz = isVert ? win.z + win.width / 2 : win.z;
    const cy = win.sillY + win.height / 2;
    grp.position.set(cx, cy, cz);
    if (isVert) grp.rotation.y = Math.PI / 2;

    const frameT = 0.045;
    const frameD = 0.09;

    // 外框上下左右
    const topF = makeBox(win.width, frameT, frameD, mats.darkMetal, false, true);
    topF.position.y = win.height / 2 - frameT / 2;
    const botF = makeBox(win.width, frameT, frameD, mats.darkMetal, false, true);
    botF.position.y = -win.height / 2 + frameT / 2;
    const leftF = makeBox(frameT, win.height, frameD, mats.darkMetal, false, true);
    leftF.position.x = -win.width / 2 + frameT / 2;
    const rightF = makeBox(frameT, win.height, frameD, mats.darkMetal, false, true);
    rightF.position.x = win.width / 2 - frameT / 2;

    // 窗台人造石壓條
    const sillBoard = makeBox(win.width + 0.04, 0.03, 0.16, mats.quartz, false, true);
    sillBoard.position.y = -win.height / 2 - 0.01;

    // 清玻璃（不投射陰影讓陽光完整穿透入室）
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(win.width - frameT * 2, win.height - frameT * 2),
      mats.glassWindow
    );

    grp.add(topF, botF, leftF, rightF, sillBoard, glass);
    if (win.width >= 1.1) {
      const midF = makeBox(0.035, win.height - frameT * 2, 0.05, mats.darkMetal, false, true);
      grp.add(midF);
    }
    scene.add(grp);
  });

  // 陽台對天井金屬格柵欄杆
  (fp.railings || []).forEach((rail) => {
    const grp = new THREE.Group();
    const topBar = makeBox(rail.width, 0.035, 0.045, mats.darkMetal, true, true);
    topBar.position.set(rail.x + rail.width / 2, rail.baseY + rail.height, rail.z);
    grp.add(topBar);

    const count = Math.floor(rail.width / 0.12);
    for (let i = 0; i <= count; i++) {
      const px = rail.x + (i / count) * rail.width;
      const post = makeBox(0.018, rail.height, 0.018, mats.darkMetal, true, false);
      post.position.set(px, rail.baseY + rail.height / 2, rail.z);
      grp.add(post);
    }
    scene.add(grp);
  });

  // 封閉實牆管道間（不可穿透、獨立封頂柱體）
  fp.shafts.forEach((sh) => {
    const mesh = makeBox(sh.w, sh.h, sh.d, mats.wallInterior, true, true);
    mesh.position.set(sh.x + sh.w / 2, sh.h / 2, sh.z + sh.d / 2);
    scene.add(mesh);

    // 管道間頂部微灰封口線（上帝剖面視角辨識清晰）
    const cap = makeBox(sh.w - 0.02, 0.02, sh.d - 0.02, mats.concrete, false, true);
    cap.position.set(sh.x + sh.w / 2, sh.h + 0.01, sh.z + sh.d / 2);
    scene.add(cap);

    addCollider(sh.x, sh.x + sh.w, sh.z, sh.z + sh.d, `shaft:${sh.id}`);
  });
}

// =========================================================
// 3. 建構全屋 7 扇可開關門片（真實門軸旋轉＋動態防撞解除）
// =========================================================
function buildDoors(fp) {
  fp.doors.forEach((d) => {
    const pivot = new THREE.Group();
    pivot.position.set(d.hinge.x, 0, d.hinge.z);

    // 計算門板未開時的方向角度（將局部 +X 軸對齊 closedDir）
    const baseRotY = Math.atan2(-d.closedDir.z, d.closedDir.x);
    pivot.rotation.y = baseRotY;

    let leafMat = mats.lightWood;
    if (d.style === 'entry_wood') leafMat = mats.entryWood;
    else if (d.style === 'bath_wood') leafMat = mats.warmWood;
    else if (d.style === 'shower_glass') leafMat = mats.glassShower;

    const leafGroup = new THREE.Group();

    if (d.style === 'glass_frame') {
      // 陽台單開採光玻璃門
      const frameBorder = 0.075;
      const leftStile = makeBox(frameBorder, d.height, d.thickness, mats.darkMetal);
      leftStile.position.set(frameBorder / 2, d.height / 2, 0);
      const rightStile = makeBox(frameBorder, d.height, d.thickness, mats.darkMetal);
      rightStile.position.set(d.width - frameBorder / 2, d.height / 2, 0);
      const topRail = makeBox(d.width, frameBorder, d.thickness, mats.darkMetal);
      topRail.position.set(d.width / 2, d.height - frameBorder / 2, 0);
      const botRail = makeBox(d.width, 0.28, d.thickness, mats.darkMetal);
      botRail.position.set(d.width / 2, 0.14, 0);
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(d.width - frameBorder * 2, d.height - 0.28 - frameBorder, 0.012),
        mats.glassWindow
      );
      glassPane.position.set(d.width / 2, 0.28 + (d.height - 0.28 - frameBorder) / 2, 0);
      leafGroup.add(leftStile, rightStile, topRail, botRail, glassPane);
    } else if (d.style === 'shower_glass') {
      // 主衛浴清玻璃淋浴門
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(d.width - 0.01, d.height, d.thickness),
        mats.glassShower
      );
      glassPane.position.set(d.width / 2, d.height / 2, 0);
      leafGroup.add(glassPane);
    } else {
      // 溫潤實木門片
      const panel = makeBox(d.width - 0.01, d.height - 0.01, d.thickness, leafMat, true, true);
      panel.position.set(d.width / 2, d.height / 2, 0);
      leafGroup.add(panel);
    }

    // 雙面極簡門把手
    const handleMat = d.style === 'shower_glass' ? mats.chrome : mats.darkMetal;
    const handleX = d.width - 0.11;
    const handleY = 1.02;
    [-1, 1].forEach((side) => {
      const stem = makeBox(0.025, 0.025, 0.045, handleMat, false, false);
      stem.position.set(handleX, handleY, side * (d.thickness / 2 + 0.022));
      const grip = makeBox(0.11, 0.02, 0.018, handleMat, false, false);
      grip.position.set(handleX - 0.04, handleY, side * (d.thickness / 2 + 0.045));
      leafGroup.add(stem, grip);
    });

    pivot.add(leafGroup);
    scene.add(pivot);

    // 門洞對應的動態碰撞箱（門關閉時阻擋，開啟後自動解除）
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
// 4. 水流粒子工廠（水龍頭／淋浴間花灑共用）
// =========================================================
function createWaterStream(originPos, spread = 0.015, dropHeight = 0.35, count = 45) {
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
    color: 0xb9e8ff,
    size: spread > 0.05 ? 0.028 : 0.018,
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
// 5. 建構全屋真實比例家具與可互動家電
// =========================================================
function buildFurniture(fp) {
  fp.furniture.forEach((f) => {
    const cx = f.x + (f.w || 0) / 2;
    const cz = f.z + (f.d || 0) / 2;

    // 註冊靜態碰撞（椅子類稍微內縮，方便繞桌走動不卡角）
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
        // 木質底座腳架
        const base = makeBox(f.w - 0.04, 0.14, f.d - 0.04, mats.lightWood);
        base.position.y = 0.12;
        g.add(base);
        // 座墊（三格）
        const seat = makeBox(f.w - 0.12, 0.22, f.d - 0.18, mats.sofaFabric);
        seat.position.set(0.04, 0.30, 0);
        g.add(seat);
        // 靠背（貼左牆 -X）
        const back = makeBox(0.20, 0.64, f.d - 0.04, mats.sofaFabric);
        back.position.set(-f.w / 2 + 0.11, 0.48, 0);
        g.add(back);
        // 左右扶手
        [-1, 1].forEach((side) => {
          const arm = makeBox(f.w - 0.04, 0.44, 0.13, mats.sofaFabric);
          arm.position.set(0, 0.36, side * (f.d / 2 - 0.065));
          g.add(arm);
        });
        // 靠枕裝飾
        const pillowMat1 = new THREE.MeshStandardMaterial({ color: 0xccb89d, roughness: 0.9 });
        const pillowMat2 = new THREE.MeshStandardMaterial({ color: 0xa6896b, roughness: 0.9 });
        [-0.45, 0.45].forEach((pz, idx) => {
          const pil = makeBox(0.12, 0.32, 0.34, idx === 0 ? pillowMat1 : pillowMat2);
          pil.position.set(-0.14, 0.54, pz);
          pil.rotation.z = -0.22;
          g.add(pil);
        });
        scene.add(g);
        break;
      }

      case 'rug': {
        const rug = makeBox(f.w, f.h, f.d, mats.rugFabric, false, true);
        rug.position.set(cx, f.h / 2 + 0.002, cz);
        scene.add(rug);
        break;
      }

      case 'coffee_table': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const r = f.w / 2;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.035, 32), mats.lightWood);
        top.position.y = f.h - 0.0175;
        top.castShadow = true;
        top.receiveShadow = true;
        g.add(top);

        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, f.h - 0.03, 12), mats.warmWood);
          leg.position.set(Math.cos(a) * (r * 0.6), (f.h - 0.03) / 2, Math.sin(a) * (r * 0.6));
          leg.castShadow = true;
          g.add(leg);
        }
        // 茶几上的極簡馬克杯與精裝雜誌
        const book = makeBox(0.22, 0.022, 0.16, new THREE.MeshStandardMaterial({ color: 0xeae2d3, roughness: 0.8 }));
        book.position.set(-0.07, f.h + 0.011, 0.05);
        book.rotation.y = 0.25;
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.08, 16), mats.ceramic);
        cup.position.set(0.12, f.h + 0.04, -0.06);
        g.add(book, cup);
        scene.add(g);
        break;
      }

      case 'side_cabinet': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h - 0.08, f.d, mats.lightWood);
        body.position.y = 0.08 + (f.h - 0.08) / 2;
        const topTrim = makeBox(f.w + 0.01, 0.025, f.d + 0.01, mats.warmWood);
        topTrim.position.y = f.h;
        const decor = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 16), mats.ceramic);
        decor.position.set(0, f.h + 0.09, 0);
        g.add(body, topTrim, decor);
        scene.add(g);
        break;
      }

      case 'tv_console': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h - 0.10, f.d, mats.lightWood);
        body.position.y = 0.10 + (f.h - 0.10) / 2;
        g.add(body);
        // 四支細木腳
        [
          [-f.w / 2 + 0.05, -f.d / 2 + 0.06],
          [f.w / 2 - 0.05, -f.d / 2 + 0.06],
          [-f.w / 2 + 0.05, f.d / 2 - 0.06],
          [f.w / 2 - 0.05, f.d / 2 - 0.06],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.10, 10), mats.warmWood);
          leg.position.set(lx, 0.05, lz);
          g.add(leg);
        });
        scene.add(g);
        break;
      }

      case 'tv': {
        tvScreenCtrl = createDynamicTVScreen();
        const tvGroup = new THREE.Group();
        tvGroup.position.set(f.x, f.y, f.z);

        // 預設 55 吋 (16:9 寬 1.22m x 高 0.69m)，之後依 inches 動態縮放
        const bezel = makeBox(0.04, 0.72, 1.25, mats.darkMetal, true, false);
        const screenMat = new THREE.MeshStandardMaterial({
          map: tvScreenCtrl.texture,
          emissiveMap: tvScreenCtrl.texture,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.72,
          roughness: 0.18,
          metalness: 0.1,
        });
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.69), screenMat);
        screenMesh.rotation.y = -Math.PI / 2; // 朝向 -X（沙發方向）
        screenMesh.position.x = -0.022;

        // 電視螢幕投射柔光（劇院模式超有氛圍）
        const tvGlow = new THREE.PointLight(0x9bc4f0, 0.35, 3.6, 2);
        tvGlow.position.set(-0.35, 0, 0);

        tvGroup.add(bezel, screenMesh, tvGlow);
        scene.add(tvGroup);

        tvEntity = {
          group: tvGroup,
          bezel,
          screenMesh,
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
        break;
      }

      case 'dining_table': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const top = makeBox(f.w, 0.04, f.d, mats.lightWood);
        top.position.y = f.h - 0.02;
        g.add(top);
        [
          [-f.w / 2 + 0.05, -f.d / 2 + 0.06],
          [f.w / 2 - 0.05, -f.d / 2 + 0.06],
          [-f.w / 2 + 0.05, f.d / 2 - 0.06],
          [f.w / 2 - 0.05, f.d / 2 - 0.06],
        ].forEach(([lx, lz]) => {
          const leg = makeBox(0.045, f.h - 0.04, 0.045, mats.warmWood);
          leg.position.set(lx, (f.h - 0.04) / 2, lz);
          g.add(leg);
        });
        // 桌上陶瓷花瓶擺飾
        const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.18, 16), mats.terracotta);
        vase.position.set(0, f.h + 0.09, 0);
        g.add(vase);
        scene.add(g);
        break;
      }

      case 'chair': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        if (f.facing === '+x') g.rotation.y = Math.PI / 2;
        else if (f.facing === '-x') g.rotation.y = -Math.PI / 2;
        else if (f.facing === '-z') g.rotation.y = Math.PI;

        const seat = makeBox(0.38, 0.035, 0.38, mats.lightWood);
        seat.position.y = 0.44;
        const back = makeBox(0.38, 0.34, 0.03, mats.lightWood);
        back.position.set(0, 0.63, -0.175);
        g.add(seat, back);

        [
          [-0.16, -0.16],
          [0.16, -0.16],
          [-0.16, 0.16],
          [0.16, 0.16],
        ].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.44, 10), mats.warmWood);
          leg.position.set(lx, 0.22, lz);
          g.add(leg);
        });
        scene.add(g);
        break;
      }

      case 'fridge': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        // 支援 facing 旋轉：局部 +Z 為冰箱正面、局部 X 為冰箱寬度
        const isEastFacing = f.facing === '+x';
        const bodyW = isEastFacing ? f.d : f.w;
        const bodyD = isEastFacing ? f.w : f.d;
        if (isEastFacing) g.rotation.y = Math.PI / 2;

        // 冰箱本體外殼（上層冷藏挖空呈現層板與燈光）
        const backWall = makeBox(bodyW, f.h, 0.06, mats.fridgeSilver);
        backWall.position.set(0, f.h / 2, -bodyD / 2 + 0.03);
        const leftWall = makeBox(0.05, f.h, bodyD - 0.06, mats.fridgeSilver);
        leftWall.position.set(-bodyW / 2 + 0.025, f.h / 2, -0.03);
        const rightWall = makeBox(0.05, f.h, bodyD - 0.06, mats.fridgeSilver);
        rightWall.position.set(bodyW / 2 - 0.025, f.h / 2, -0.03);
        const topCap = makeBox(bodyW, 0.05, bodyD - 0.06, mats.fridgeSilver);
        topCap.position.set(0, f.h - 0.025, -0.03);
        const freezerBox = makeBox(bodyW, 0.62, bodyD, mats.fridgeSilver);
        freezerBox.position.set(0, 0.31, 0);
        g.add(backWall, leftWall, rightWall, topCap, freezerBox);

        // 內部白壁與玻璃層板＋食材瓶罐
        const innerBack = makeBox(bodyW - 0.11, f.h - 0.68, 0.02, mats.applianceWhite, false, false);
        innerBack.position.set(0, 0.62 + (f.h - 0.68) / 2, -bodyD / 2 + 0.07);
        g.add(innerBack);

        [0.92, 1.24, 1.54].forEach((sy) => {
          const shelf = makeBox(bodyW - 0.11, 0.015, bodyD - 0.16, mats.glassWindow, false, false);
          shelf.position.set(0, sy, -0.03);
          g.add(shelf);
        });
        // 牛奶盒與飲料瓶
        const milk = makeBox(0.075, 0.20, 0.075, new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.4 }));
        milk.position.set(-0.14, 1.03, 0.04);
        const juice = new THREE.Mesh(
          new THREE.CylinderGeometry(0.038, 0.038, 0.21, 14),
          new THREE.MeshStandardMaterial({ color: 0xf09a36, roughness: 0.3 })
        );
        juice.position.set(0.08, 1.03, 0.02);
        const greenBottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.22, 14),
          new THREE.MeshStandardMaterial({ color: 0x4c9a64, roughness: 0.3 })
        );
        greenBottle.position.set(-0.04, 1.35, -0.02);
        g.add(milk, juice, greenBottle);

        // 冰箱內部 LED 燈（開門自動亮燈！）
        const fridgeLight = new THREE.PointLight(0xeef6ff, 0, 2.4, 2);
        fridgeLight.position.set(0, 1.66, 0.08);
        g.add(fridgeLight);

        // 可開啟的冷藏門（facing === '+x' 時門軸在北側 +bodyW/2，開門往北側外旋 86° 避開餐椅與牆面）
        const doorPivot = new THREE.Group();
        const doorH = f.h - 0.64;
        if (isEastFacing) {
          doorPivot.position.set(bodyW / 2, 0.63, bodyD / 2 - 0.03);
          const doorMesh = makeBox(bodyW, doorH, 0.06, mats.fridgeSilver);
          doorMesh.position.set(-bodyW / 2, doorH / 2, 0);
          const handle = makeBox(0.022, 0.42, 0.035, mats.darkMetal);
          handle.position.set(-bodyW + 0.055, doorH * 0.42, 0.045);
          doorPivot.add(doorMesh, handle);
        } else {
          doorPivot.position.set(-bodyW / 2, 0.63, bodyD / 2 - 0.03);
          const doorMesh = makeBox(bodyW, doorH, 0.06, mats.fridgeSilver);
          doorMesh.position.set(bodyW / 2, doorH / 2, 0);
          const handle = makeBox(0.022, 0.42, 0.035, mats.darkMetal);
          handle.position.set(bodyW - 0.055, doorH * 0.42, 0.045);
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
          fridgeLight.intensity = fridgeProg * 1.45;
        });

        registerInteractable(doorPivot, {
          type: 'fridge',
          getPrompt: () => (fridgeOpen ? '關閉冰箱門' : '打開雙門冰箱（內部亮燈）'),
          action: () => {
            fridgeOpen = !fridgeOpen;
            showToast(fridgeOpen ? '已打開冰箱，內部照明亮起' : '已關閉冰箱門');
          },
        });
        break;
      }

      case 'kitchen_counter': {
        const g = new THREE.Group();
        // 下櫃與人造石檯面
        const baseCab = makeBox(f.w - 0.03, f.h - 0.04, f.d, mats.lightWood);
        baseCab.position.set(cx + 0.015, (f.h - 0.04) / 2, cz);
        const counterTop = makeBox(f.w, 0.04, f.d, mats.quartz);
        counterTop.position.set(cx, f.h - 0.02, cz);
        g.add(baseCab, counterTop);

        // 上方白色極簡吊櫃＋隱藏式抽油煙機
        const wallCab = makeBox(0.34, 0.76, f.d, mats.applianceWhite);
        wallCab.position.set(f.x + f.w - 0.17, 1.98, cz);
        const hood = makeBox(0.46, 0.12, 0.76, mats.fridgeSilver);
        hood.position.set(f.x + f.w - 0.24, 1.56, f.stoveZ);
        g.add(wallCab, hood);

        // === 上方雙口瓦斯爐（可按 E 開關火光） ===
        const stoveGroup = new THREE.Group();
        stoveGroup.position.set(cx - 0.02, f.h + 0.008, f.stoveZ);
        const stovePlate = makeBox(0.46, 0.018, 0.68, mats.darkMetal);
        stoveGroup.add(stovePlate);

        const flames = [];
        [-0.17, 0.17].forEach((bz) => {
          const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.02, 20), mats.darkMetal);
          burner.position.set(0, 0.015, bz);
          stoveGroup.add(burner);

          const flameMat = new THREE.MeshBasicMaterial({
            color: 0x4ca8ff,
            transparent: true,
            opacity: 0.88,
          });
          const flameRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 8, 20), flameMat);
          flameRing.rotation.x = Math.PI / 2;
          flameRing.position.set(0, 0.034, bz);
          flameRing.visible = false;
          stoveGroup.add(flameRing);
          flames.push(flameRing);
        });

        const stoveGlow = new THREE.PointLight(0xff8c38, 0, 2.2, 2);
        stoveGlow.position.set(-0.08, 0.14, 0);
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
          stoveGlow.intensity = stoveOn ? 1.15 + Math.sin(elapsed * 18) * 0.15 : 0;
        });

        registerInteractable(stoveGroup, {
          type: 'stove',
          getPrompt: () => (stoveOn ? '關閉雙口瓦斯爐' : '點燃雙口瓦斯爐'),
          action: () => {
            stoveOn = !stoveOn;
            showToast(stoveOn ? '雙口瓦斯爐已點火' : '已關閉瓦斯爐火源');
          },
        });

        // === 下方不鏽鋼水槽＋鵝頸水龍頭（可按 E 開關水流） ===
        const sinkGroup = new THREE.Group();
        sinkGroup.position.set(cx - 0.02, f.h, f.sinkZ);
        const basin = makeBox(0.44, 0.02, 0.58, mats.chrome, false, true);
        basin.position.y = 0.005;
        const basinInner = makeBox(0.38, 0.022, 0.50, mats.darkMetal, false, true);
        basinInner.position.y = 0.007;
        // 鵝頸龍頭
        const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.28, 12), mats.chrome);
        fStem.position.set(0.24, 0.14, 0);
        const fNeck = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.014, 10, 16, Math.PI), mats.chrome);
        fNeck.position.set(0.16, 0.28, 0);
        sinkGroup.add(basin, basinInner, fStem, fNeck);
        g.add(sinkGroup);

        const kitchenWater = createWaterStream(
          new THREE.Vector3(cx - 0.02 + 0.08, f.h + 0.27, f.sinkZ),
          0.012,
          0.26,
          36
        );
        registerInteractable(sinkGroup, {
          type: 'faucet',
          getPrompt: () => (kitchenWater.isActive() ? '關閉廚房水槽水龍頭' : '開啟廚房水槽水龍頭'),
          action: () => {
            const on = kitchenWater.toggle();
            showToast(on ? '廚房水槽已出水' : '已關閉廚房水龍頭');
          },
        });

        scene.add(g);
        break;
      }

      case 'bed_double':
      case 'bed_single': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const isMaster = f.type === 'bed_double';
        // facing === '-x' 代表人面朝左（床頭靠右牆 +X）；facing === '+x' 代表人面朝右（床頭靠左牆 -X）
        const headSign = f.facing === '+x' ? -1 : 1;

        // 原木床框
        const frame = makeBox(f.w, 0.22, f.d, mats.lightWood);
        frame.position.y = 0.15;
        g.add(frame);

        // 床頭板
        const hb = makeBox(0.09, 0.96, f.d + 0.04, mats.warmWood);
        hb.position.set(headSign * (f.w / 2 - 0.045), 0.48, 0);
        g.add(hb);

        // 床墊與床單
        const mattress = makeBox(f.w - 0.12, 0.22, f.d - 0.06, mats.bedSheet);
        mattress.position.set(-headSign * 0.04, 0.36, 0);
        g.add(mattress);

        // 溫潤棉被（位於床尾側）
        const quilt = makeBox(f.w * 0.62, 0.06, f.d - 0.02, mats.quilt);
        quilt.position.set(-headSign * (f.w * 0.18), 0.48, 0);
        g.add(quilt);

        // 枕頭（位於床頭側）
        if (isMaster) {
          [-0.36, 0.36].forEach((pz) => {
            const pil = makeBox(0.36, 0.13, 0.56, mats.pillow);
            pil.position.set(headSign * (f.w / 2 - 0.30), 0.52, pz);
            g.add(pil);
          });
        } else {
          const pil = makeBox(0.34, 0.12, 0.54, mats.pillow);
          pil.position.set(headSign * (f.w / 2 - 0.28), 0.51, 0);
          g.add(pil);
        }

        scene.add(g);
        break;
      }

      case 'nightstand': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h - 0.08, f.d, mats.lightWood);
        body.position.y = 0.08 + (f.h - 0.08) / 2;
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 14), mats.terracotta);
        lampBase.position.y = f.h + 0.06;
        const lampShade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.095, 0.13, 16),
          new THREE.MeshStandardMaterial({ color: 0xf7efe0, emissive: 0xffd79a, emissiveIntensity: 0.35, roughness: 0.8 })
        );
        lampShade.position.y = f.h + 0.17;
        g.add(body, lampBase, lampShade);
        scene.add(g);
        break;
      }

      case 'wardrobe': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h, f.d, mats.lightWood);
        body.position.y = f.h / 2;
        g.add(body);

        // 門片分割飾線與細長木色把手
        const longHoriz = f.w > f.d;
        const doorsCount = 3;
        for (let i = 1; i < doorsCount; i++) {
          const t = -0.5 + i / doorsCount;
          if (longHoriz) {
            const seam = makeBox(0.008, f.h - 0.06, 0.01, mats.darkMetal, false, false);
            seam.position.set(t * f.w, f.h / 2, f.facing === '-z' ? -f.d / 2 - 0.004 : f.d / 2 + 0.004);
            g.add(seam);
          } else {
            const seam = makeBox(0.01, f.h - 0.06, 0.008, mats.darkMetal, false, false);
            seam.position.set(f.facing === '+x' ? f.w / 2 + 0.004 : -f.w / 2 - 0.004, f.h / 2, t * f.d);
            g.add(seam);
          }
        }
        scene.add(g);
        break;
      }

      case 'desk': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const top = makeBox(f.w, 0.035, f.d, mats.lightWood);
        top.position.y = f.h - 0.0175;
        const sideL = makeBox(f.w - 0.04, f.h - 0.035, 0.035, mats.warmWood);
        sideL.position.set(0, (f.h - 0.035) / 2, -f.d / 2 + 0.03);
        const sideR = makeBox(f.w - 0.04, f.h - 0.035, 0.035, mats.warmWood);
        sideR.position.set(0, (f.h - 0.035) / 2, f.d / 2 - 0.03);
        // 桌上筆電
        const laptopBase = makeBox(0.22, 0.012, 0.32, mats.fridgeSilver);
        laptopBase.position.set(-0.04, f.h + 0.006, 0);
        const laptopScreen = makeBox(0.01, 0.20, 0.32, mats.darkMetal);
        laptopScreen.position.set(0.06, f.h + 0.10, 0);
        laptopScreen.rotation.z = -0.18;
        g.add(top, sideL, sideR, laptopBase, laptopScreen);
        scene.add(g);
        break;
      }

      case 'washer': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h, f.d, mats.applianceWhite);
        body.position.y = f.h / 2;
        const panel = makeBox(f.w - 0.04, 0.13, 0.02, mats.darkMetal);
        panel.position.set(0, f.h - 0.09, f.d / 2 + 0.006);

        // LED 狀態指示燈
        const ledMat = new THREE.MeshBasicMaterial({ color: 0xd98a36 });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), ledMat);
        led.position.set(0.18, f.h - 0.09, f.d / 2 + 0.02);

        // 滾筒透明艙門與內部轉筒
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 12, 24), mats.chrome);
        ring.position.set(0, 0.42, f.d / 2 + 0.01);
        const drumPivot = new THREE.Group();
        drumPivot.position.set(0, 0.42, f.d / 2 - 0.01);
        const drumGlass = new THREE.Mesh(new THREE.CircleGeometry(0.17, 22), mats.darkMetal);
        const paddle1 = makeBox(0.28, 0.035, 0.01, mats.chrome, false, false);
        paddle1.position.z = 0.008;
        const paddle2 = makeBox(0.035, 0.28, 0.01, mats.chrome, false, false);
        paddle2.position.z = 0.008;
        drumPivot.add(drumGlass, paddle1, paddle2);

        g.add(body, panel, led, ring, drumPivot);
        scene.add(g);

        let running = false;
        animatedUpdaters.push((dt) => {
          if (running) {
            drumPivot.rotation.z -= dt * 5.2;
          }
        });

        registerInteractable(g, {
          type: 'washer',
          getPrompt: () => (running ? '停止滾筒洗衣機' : '啟動滾筒洗衣機'),
          action: () => {
            running = !running;
            ledMat.color.setHex(running ? 0x45d477 : 0xd98a36);
            showToast(running ? '滾筒洗衣機開始洗滌運轉' : '已暫停洗衣機');
          },
        });
        break;
      }

      case 'plant': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const potH = f.h * 0.36;
        const potR = f.w * 0.38;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(potR, potR * 0.78, potH, 16), mats.terracotta);
        pot.position.y = potH / 2;
        pot.castShadow = true;
        g.add(pot);

        const leafCount = 9;
        for (let i = 0; i < leafCount; i++) {
          const angle = (i / leafCount) * Math.PI * 2;
          const stemH = f.h * (0.45 + (i % 3) * 0.14);
          const leaf = new THREE.Mesh(
            new THREE.SphereGeometry(f.w * 0.26, 8, 6),
            mats.leafGreen
          );
          leaf.scale.set(1.2, 0.18, 0.85);
          leaf.position.set(
            Math.cos(angle) * (f.w * 0.26),
            potH + stemH * 0.55,
            Math.sin(angle) * (f.w * 0.26)
          );
          leaf.rotation.set(0.35, -angle, 0.25);
          leaf.castShadow = true;
          g.add(leaf);
        }
        scene.add(g);
        break;
      }

      case 'ac_unit': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const body = makeBox(f.w, f.h, f.d, mats.applianceWhite);
        body.position.y = f.h / 2 + 0.08;
        const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 20), mats.darkMetal);
        grill.rotation.x = Math.PI / 2;
        grill.position.set(-0.14, f.h / 2 + 0.08, f.d / 2 + 0.01);
        g.add(body, grill);
        scene.add(g);
        break;
      }

      case 'vanity': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const dirZ = f.facing === '+z' ? 1 : -1;

        // 懸浮木質浴櫃＋人造石檯面＋陶瓷面盆
        const cab = makeBox(f.w, 0.52, f.d - 0.02, mats.lightWood);
        cab.position.y = 0.54;
        const top = makeBox(f.w, 0.04, f.d, mats.quartz);
        top.position.y = f.h - 0.02;
        const basin = makeBox(f.w * 0.68, 0.07, f.d * 0.72, mats.ceramic);
        basin.position.set(0, f.h + 0.03, dirZ * 0.02);

        // 水龍頭
        const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.14, 12), mats.chrome);
        fBase.position.set(0, f.h + 0.07, -dirZ * (f.d / 2 - 0.08));
        const fSpout = makeBox(0.022, 0.02, 0.12, mats.chrome);
        fSpout.position.set(0, f.h + 0.13, -dirZ * (f.d / 2 - 0.13));

        // 牆面鏡櫃與間接背光
        const mirrorFrame = makeBox(f.w - 0.04, 0.82, 0.05, mats.lightWood);
        mirrorFrame.position.set(0, 1.50, -dirZ * (f.d / 2 - 0.03));
        const mirrorGlass = makeBox(f.w - 0.08, 0.78, 0.01, mats.mirror, false, false);
        mirrorGlass.position.set(0, 1.50, -dirZ * (f.d / 2 - 0.06));

        g.add(cab, top, basin, fBase, fSpout, mirrorFrame, mirrorGlass);
        scene.add(g);

        const water = createWaterStream(
          new THREE.Vector3(cx, f.h + 0.12, cz - dirZ * (f.d / 2 - 0.17)),
          0.01,
          0.12,
          28
        );
        registerInteractable(g, {
          type: 'faucet',
          getPrompt: () => (water.isActive() ? `關閉${f.name}水龍頭` : `開啟${f.name}水龍頭`),
          action: () => {
            const on = water.toggle();
            showToast(on ? `${f.name}已出水` : `已關閉${f.name}水龍頭`);
          },
        });
        break;
      }

      case 'toilet': {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        const dirZ = f.facing === '+z' ? 1 : -1;

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.36, 18), mats.ceramic);
        base.position.set(0, 0.18, dirZ * 0.05);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.16, 0.14, 20), mats.ceramic);
        bowl.position.set(0, 0.35, dirZ * 0.07);
        const tank = makeBox(0.36, 0.44, 0.17, mats.ceramic);
        tank.position.set(0, 0.54, -dirZ * (f.d / 2 - 0.095));
        const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.015, 14), mats.chrome);
        flushBtn.position.set(0, 0.768, -dirZ * (f.d / 2 - 0.095));

        // 可掀式馬桶蓋
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.425, -dirZ * 0.08);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.022, 20), mats.ceramic);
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

        registerInteractable(g, {
          type: 'toilet',
          getPrompt: () => (lidOpen ? `蓋上${f.name}馬桶蓋` : `掀開${f.name}馬桶蓋`),
          action: () => {
            lidOpen = !lidOpen;
            showToast(lidOpen ? `已掀開${f.name}馬桶蓋` : `已蓋上${f.name}馬桶蓋`);
          },
        });
        break;
      }

      case 'shower_glass_fixed': {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), mats.glassShower);
        panel.position.set(cx, f.h / 2, cz);
        const frameTop = makeBox(0.03, 0.03, f.d, mats.chrome, false, false);
        frameTop.position.set(cx, f.h, cz);
        const frameBot = makeBox(0.03, 0.04, f.d, mats.chrome, false, false);
        frameBot.position.set(cx, 0.02, cz);
        scene.add(panel, frameTop, frameBot);
        break;
      }

      case 'shower_head': {
        const g = new THREE.Group();
        g.position.set(f.x, 0, f.z);

        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 10), mats.chrome);
        rail.position.set(0.02, 1.52, 0);
        const arm = makeBox(0.26, 0.02, 0.02, mats.chrome);
        arm.position.set(-0.11, f.y, 0);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.025, 20), mats.chrome);
        head.position.set(-0.22, f.y - 0.02, 0);
        const mixer = makeBox(0.08, 0.10, 0.18, mats.chrome);
        mixer.position.set(0, 1.05, 0);
        // 地面排水孔
        const drain = makeBox(0.10, 0.005, 0.10, mats.chrome, false, true);
        drain.position.set(-0.30, 0.005, 0);

        g.add(rail, arm, head, mixer, drain);
        scene.add(g);

        const showerWater = createWaterStream(
          new THREE.Vector3(f.x - 0.22, f.y - 0.04, f.z),
          0.11,
          f.y - 0.05,
          120
        );

        registerInteractable(g, {
          type: 'shower',
          getPrompt: () => (showerWater.isActive() ? '關閉淋浴間花灑水流' : '開啟淋浴間花灑蓮蓬頭'),
          action: () => {
            const on = showerWater.toggle();
            showToast(on ? '主衛浴淋浴花灑已出水' : '已關閉淋浴花灑');
          },
        });
        break;
      }

      default:
        break;
    }
  });
}

// =========================================================
// 6. 電視尺寸切換（55" / 65" / 75"）與開關機
// =========================================================
function updateTVSize(inches) {
  state.tvInches = inches;
  if (!tvEntity) return;

  // 16:9 真實物理尺寸（對角線英寸轉公尺：寬 = diag * 0.0254 * 16 / sqrt(337)）
  const diagM = inches * 0.0254;
  const wM = diagM * (16 / Math.sqrt(337));
  const hM = diagM * (9 / Math.sqrt(337));

  const scaleZ = wM / 1.22;
  const scaleY = hM / 0.69;
  tvEntity.bezel.scale.set(1, scaleY, scaleZ);
  tvEntity.screenMesh.scale.set(scaleZ, scaleY, 1);

  if (tvScreenCtrl) tvScreenCtrl.setInches(inches);
  btnTv.textContent = `T 電視 ${inches}"`;
  updateTVHudText();
}

function toggleTVPower() {
  state.tvOn = !state.tvOn;
  if (tvScreenCtrl) tvScreenCtrl.setOn(state.tvOn);
  if (tvEntity) {
    tvEntity.screenMat.emissiveIntensity = state.tvOn ? 0.72 : 0.02;
    tvEntity.tvGlow.intensity = state.tvOn ? (state.lightMode === 2 ? 1.1 : 0.35) : 0;
  }
  updateTVHudText();
  showToast(state.tvOn ? `已開啟 ${state.tvInches} 吋客廳電視` : '已關閉客廳電視');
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
// 7. 日照時間軸（06:00–18:00）與燈光情境（白天 / 夜景 / 劇院）
// =========================================================
function updateSunAndLighting() {
  const hour = state.sunHour;
  const hh = Math.floor(hour);
  const mm = Math.round((hour - hh) * 60);
  sunTimeLabel.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  // 太陽弧線：從北偏東升起（窗外北側照射入客餐廳與主臥），向西落下
  const t = (hour - 6) / 12; // 0 ~ 1
  const elev = Math.sin(t * Math.PI) * 1.12 + 0.14;
  const azim = (t - 0.5) * Math.PI * 0.85;
  const dist = 14;
  sunLight.position.set(
    4.1 + Math.sin(azim) * Math.cos(elev) * dist,
    Math.sin(elev) * dist,
    3.0 - Math.cos(azim) * Math.cos(elev) * dist
  );

  const mode = LIGHT_MODES[state.lightMode].key;
  infoLightEl.textContent = LIGHT_MODES[state.lightMode].name;

  if (mode === 'day') {
    const warmth = 1 - Math.sin(t * Math.PI);
    const sunColor = new THREE.Color().setHSL(0.10 - warmth * 0.03, 0.55 + warmth * 0.3, 0.92 - warmth * 0.12);
    sunLight.color.copy(sunColor);
    sunLight.intensity = 1.65 + Math.sin(t * Math.PI) * 1.1;
    hemiLight.color.setHex(0xf3f7ff);
    hemiLight.groundColor.setHex(0xa89780);
    hemiLight.intensity = 0.82;
    scene.background.setHex(warmth > 0.65 ? 0xd9c2ac : 0xcad9e8);
    scene.fog.color.copy(scene.background);

    roomLights.forEach((rl) => {
      rl.light.color.setHex(0xfff1dc);
      rl.light.intensity = rl.baseIntensity * 0.55;
      rl.bulbMat.emissiveIntensity = 0.45;
    });
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 0.3 : 0;
  } else if (mode === 'warm_night') {
    sunLight.color.setHex(0x4a6494);
    sunLight.intensity = 0.25;
    hemiLight.color.setHex(0x364460);
    hemiLight.groundColor.setHex(0x3a2f26);
    hemiLight.intensity = 0.34;
    scene.background.setHex(0x181f2b);
    scene.fog.color.setHex(0x181f2b);

    roomLights.forEach((rl) => {
      rl.light.color.setHex(0xffd094);
      rl.light.intensity = rl.baseIntensity * 1.55;
      rl.bulbMat.emissiveIntensity = 1.4;
    });
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 0.55 : 0;
  } else {
    // 劇院追劇模式：客廳主燈調極暗，電視微光＋餐廳微弱氛圍燈
    sunLight.intensity = 0.08;
    hemiLight.color.setHex(0x1d2330);
    hemiLight.groundColor.setHex(0x1f1915);
    hemiLight.intensity = 0.16;
    scene.background.setHex(0x0d1017);
    scene.fog.color.setHex(0x0d1017);

    roomLights.forEach((rl) => {
      rl.light.color.setHex(0xffb86c);
      const factor = rl.name === '客廳主燈' ? 0.12 : 0.45;
      rl.light.intensity = rl.baseIntensity * factor;
      rl.bulbMat.emissiveIntensity = factor;
    });
    if (tvEntity) tvEntity.tvGlow.intensity = state.tvOn ? 1.25 : 0;
  }
}

// =========================================================
// 8. 視角切換（第一人稱 <-> 3D 剖面上帝視角）與試坐模式
// =========================================================
function setViewMode(mode, lockPointer = true) {
  state.viewMode = mode;
  btnView.classList.toggle('active', mode === 'orbit');
  if (btnPlan) btnPlan.classList.toggle('active', mode === 'plan');

  if (mode === 'orbit') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = false; // 自動隱藏天花板展現建築 3D 等軸測剖面！
    planControls.enabled = false;
    orbitControls.enabled = true;
    activeCamera = camera;

    // 切換為低畸變建築等軸測鏡頭（FOV 38°），避免廣角拉歪比例
    camera.fov = 38;
    camera.updateProjectionMatrix();
    camera.position.set(4.1, 12.2, 13.8);
    orbitControls.target.set(4.1, 0.4, 2.8);
    orbitControls.update();

    btnView.textContent = 'V 第一人稱';
    infoViewEl.textContent = '3D 剖面等軸測（低畸變 FOV 38°）';
    showToast('3D 剖面上帝視角（左鍵旋轉 / 滾輪縮放 / 按 P 切零畸變 2D 平面圖）');
  } else if (mode === 'plan') {
    if (fpsControls.isLocked) fpsControls.unlock();
    startOverlay.classList.add('hidden');
    crosshair.classList.remove('visible');
    interactPrompt.classList.remove('visible');
    ceilingGroup.visible = false;
    orbitControls.enabled = false;
    planControls.enabled = true;
    activeCamera = orthoCamera;

    orthoCamera.position.set(4.1, 18, 2.7);
    orthoCamera.zoom = 1.0;
    orthoCamera.updateProjectionMatrix();
    planControls.target.set(4.1, 0, 2.7);
    planControls.update();

    btnView.textContent = 'V 3D 剖面';
    infoViewEl.textContent = '2D 正交平面圖（零透視畸變 1:1）';
    showToast('已切換為零透視畸變 2D 正交平面圖（可滾輪縮放 / 拖曳平移）');
  } else {
    orbitControls.enabled = false;
    planControls.enabled = false;
    ceilingGroup.visible = true;
    activeCamera = camera;
    camera.fov = 64;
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
// 9. 滑動式 AABB 防穿牆碰撞檢測（含動態門片開關解除阻擋）
// =========================================================
function isBlockedAt(x, z) {
  // 全戶安全邊界（含外部天井範圍）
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

  // 關閉中的門片阻擋通行，開啟中（progress >= 0.45）自動解除阻擋！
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

  // X 軸獨立檢測滑動
  if (!isBlockedAt(curX + dx, curZ)) {
    camera.position.x = curX + dx;
  }
  // Z 軸獨立檢測滑動
  if (!isBlockedAt(camera.position.x, curZ + dz)) {
    camera.position.z = curZ + dz;
  }
  state.savedStandPos.copy(camera.position);
}

// =========================================================
// 10. 準心射線互動偵測與所在空間判定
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

  // 若未指向 E 互動家電，檢查附近是否有可試坐沙發或床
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

function updateCurrentRoomHUD() {
  if (!state.floorplan) return;
  const px = camera.position.x;
  const pz = camera.position.z;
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
// 11. 事件監聽（鍵盤、滑鼠鎖定、UI 按鈕）
// =========================================================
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
btnEnterOrbit.addEventListener('click', () => setViewMode('orbit', false));

btnView.addEventListener('click', () => {
  setViewMode(state.viewMode === 'fps' ? 'orbit' : 'fps', true);
});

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

  if (code === 'KeyC' && state.viewMode === 'fps' && !state.isSitting) {
    state.isCrouching = !state.isCrouching;
    const h = state.isCrouching ? EYE_CROUCH : EYE_STAND;
    infoViewEl.textContent = `第一人稱${state.isCrouching ? '蹲姿' : '遊走'} (${h.toFixed(2)}m)`;
  }

  if (code === 'KeyE' && currentHitInteract) {
    currentHitInteract.action();
  }

  if (code === 'KeyF') {
    trySitOrStand();
  }

  if (code === 'KeyT') {
    cycleTVInches();
  }

  if (code === 'KeyL') {
    state.lightMode = (state.lightMode + 1) % LIGHT_MODES.length;
    updateSunAndLighting();
    showToast(`燈光模式：${LIGHT_MODES[state.lightMode].name}`);
  }

  if (code === 'KeyV') {
    setViewMode(state.viewMode === 'fps' ? 'orbit' : 'fps', true);
  }

  if (code === 'KeyP') {
    setViewMode(state.viewMode === 'plan' ? 'fps' : 'plan', true);
  }

  if (code === 'KeyG') {
    toggleGridAndLabels();
  }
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
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const frustumH = 9.6;
  orthoCamera.left = (-frustumH * aspect) / 2;
  orthoCamera.right = (frustumH * aspect) / 2;
  orthoCamera.top = frustumH / 2;
  orthoCamera.bottom = -frustumH / 2;
  orthoCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================
// 12. 主動畫迴圈
// =========================================================
const clock = new THREE.Clock();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // 門片平滑開闔動畫
  for (let i = 0; i < doorEntities.length; i++) {
    const d = doorEntities[i];
    const target = d.isOpen ? 1 : 0;
    if (Math.abs(d.progress - target) > 0.001) {
      d.progress += (target - d.progress) * Math.min(1, dt * 8.5);
      d.pivot.rotation.y = d.baseRotY + d.openRad * d.progress;
    }
  }

  // 家電與粒子動畫（電視、火光、水流、洗衣機）
  for (let i = 0; i < animatedUpdaters.length; i++) {
    animatedUpdaters[i](dt, elapsed);
  }

  if (state.viewMode === 'fps') {
    // 鍵盤移動控制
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

    // 視線高度平滑切換（站姿 1.65m / 蹲姿 1.05m / 坐姿 1.15m）
    const targetY = state.isSitting ? EYE_SIT : state.isCrouching ? EYE_CROUCH : EYE_STAND;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 10);

    updateInteractionRaycast();
    updateCurrentRoomHUD();
  } else if (state.viewMode === 'orbit') {
    orbitControls.update();
  } else if (state.viewMode === 'plan') {
    planControls.update();
  }

  updateRoomLabelsProjection();
  renderer.render(scene, activeCamera);
}

// =========================================================
// 13. 啟動載入 floorplan.json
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
    updateSunAndLighting();

    // 玩家初始站位：客廳玄關內側面向客餐廳與北側大片窗
    const spawn = fp.meta.playerSpawn;
    camera.position.set(spawn.x, EYE_STAND, spawn.z);
    state.savedStandPos.copy(camera.position);
    camera.lookAt(spawn.x, EYE_STAND, 1.5);

    animate();
  } catch (err) {
    console.error(err);
    showToast(`初始化失敗：${err.message}`);
  }
}

init();
