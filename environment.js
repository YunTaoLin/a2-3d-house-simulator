/**
 * environment.js — 2026 建築級環境光照、東煒玉川 11F 實景外觀與 A2-8F 窗外街景系統
 *
 * 1. 透過 PMREMGenerator 即時烘焙高動態範圍（HDR）建築室內外環境貼圖（零外部 HDR 檔案依賴）
 * 2. 程序化物理大氣天空穹頂（半徑 230m，隨 06:00~18:00 日照時間與白天/夜景/劇院模式無縫變色）
 * 3. 1:1 比例還原「東煒玉川」A 棟（地上 11 層＋屋突框架，A2 本戶位於 8F，海拔 +22.8m）、
 *    中庭水景花園＋木質空橋＋B 棟（地上 11 層）、三面臨路植栽，以及採光面（光陽街）
 *    「本社區退縮 15m ＋ 10m 兩條單行道寬馬路 ＋ 對面社區退縮 15m ＋ 地上 14 層住宅大樓」
 */
import * as THREE from 'three';

// 建築高程基準（以 A2-8F 室內地板為 y = 0.00）
export const FLOOR_HEIGHT = 3.10;        // 2F~11F 標準層層高（室內淨高 2.85m + 結構樓板 0.25m）
export const FIRST_FLOOR_H = 4.20;       // 1F 大廳／公設挑高
export const CURRENT_FLOOR = 8;          // 本戶為 A2-8 樓
export const TOTAL_FLOORS_A = 11;        // 東煒玉川地上 11 層
// 1F 地坪位於 8F 地板下方：4.20 + 6 * 3.10 = 22.80m
export const GROUND_Y = -(FIRST_FLOOR_H + (CURRENT_FLOOR - 2) * FLOOR_HEIGHT); // -22.80

/**
 * 烘焙高質感建築室內攝影棚 HDR 環境貼圖（取代死黑預設反射）
 */
export function buildArchVizEnvironment(renderer, mode = 'day') {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const isNight = mode === 'warm_night';
  const isCinema = mode === 'cinema';

  envScene.background = new THREE.Color(
    isCinema ? 0x0a0d14 : isNight ? 0x161b26 : 0xbdd2e8
  );

  // 包覆虛擬室內箱體（提供真實漫反射牆面與地板反彈色）
  const roomMat = new THREE.MeshBasicMaterial({
    color: isCinema ? 0x171412 : isNight ? 0x2d241c : 0xdad3c8,
    side: THREE.BackSide,
  });
  const roomBox = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), roomMat);
  envScene.add(roomBox);

  // 地板暖木反彈色
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({
      color: isCinema ? 0x14100d : isNight ? 0x3b2c1f : 0x8f7c66,
    })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -6.9;
  envScene.add(floorBounce);

  // 高亮度模擬光陽街側大片窗光面
  const winColor = isCinema
    ? new THREE.Color(0.35, 0.45, 0.7)
    : isNight
      ? new THREE.Color(0.6, 0.75, 1.15)
      : new THREE.Color(4.2, 4.4, 4.8);
  const northWinPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7.5),
    new THREE.MeshBasicMaterial({ color: winColor })
  );
  northWinPanel.position.set(0, 1.5, -11.8);
  envScene.add(northWinPanel);

  // 陽台天井側柔和散射天光面
  const westWinColor = isCinema
    ? new THREE.Color(0.2, 0.25, 0.4)
    : isNight
      ? new THREE.Color(0.45, 0.55, 0.85)
      : new THREE.Color(2.4, 2.55, 2.8);
  const westWinPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6.5),
    new THREE.MeshBasicMaterial({ color: westWinColor })
  );
  westWinPanel.rotation.y = Math.PI / 2;
  westWinPanel.position.set(-11.8, 1.2, 0);
  envScene.add(westWinPanel);

  // 室內暖色間接天花光條
  const stripCol = isCinema
    ? new THREE.Color(1.4, 0.95, 0.55)
    : isNight
      ? new THREE.Color(4.0, 2.8, 1.55)
      : new THREE.Color(2.2, 2.0, 1.72);
  const stripMat = new THREE.MeshBasicMaterial({ color: stripCol });

  [
    [0, 6.7, -4, 12, 1.4],
    [0, 6.7, 4, 12, 1.4],
    [-4.5, 6.7, 0, 1.4, 10],
    [4.5, 6.7, 0, 1.4, 10],
  ].forEach(([x, y, z, w, d]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), stripMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    envScene.add(m);
  });

  if (!isNight && !isCinema) {
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(9.0, 8.2, 6.6) })
    );
    sunOrb.position.set(5, 5.5, -10.5);
    envScene.add(sunOrb);
  }

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt;
}

/**
 * 程序化大氣天空穹頂（半徑 230m，完整包覆 8F 高空與 40m+ 遠景建築群）
 */
export function createSkyDome(scene) {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x5d8ec9) },
    uHorizonColor: { value: new THREE.Color(0xdbe8f5) },
    uBottomColor: { value: new THREE.Color(0x8e99a4) },
    uSunDir: { value: new THREE.Vector3(0.3, 0.5, -0.8).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1d6) },
    uSunGlow: { value: 0.75 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos - vec3(4.1, 1.5, 3.0));
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.52);
          col = mix(uHorizonColor, uTopColor, t);
        } else {
          float t = pow(clamp(-h, 0.0, 1.0), 0.45);
          col = mix(uHorizonColor, uBottomColor, t);
        }

        // 柔和瑞利／米氏太陽散射光暈
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 8.0) * 0.28 * uSunGlow;
        col += uSunColor * pow(sunAmt, 96.0) * 1.15 * uSunGlow;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 20), skyMat);
  dome.position.set(4.1, 0, 3.0);
  dome.renderOrder = -10;
  scene.add(dome);

  return {
    mesh: dome,
    update(sunWorldPos, mode, sunElevNorm) {
      const dir = sunWorldPos.clone().sub(new THREE.Vector3(4.1, 1.5, 3.0)).normalize();
      uniforms.uSunDir.value.copy(dir);

      if (mode === 'day') {
        const golden = 1 - Math.min(1, sunElevNorm * 1.35);
        uniforms.uTopColor.value.setRGB(
          0.30 + golden * 0.14,
          0.52 + golden * 0.02,
          0.82 - golden * 0.24
        );
        uniforms.uHorizonColor.value.setRGB(
          0.84 + golden * 0.12,
          0.89 - golden * 0.12,
          0.95 - golden * 0.30
        );
        uniforms.uBottomColor.value.setRGB(0.62, 0.65, 0.68);
        uniforms.uSunColor.value.setRGB(1.0, 0.92 - golden * 0.22, 0.78 - golden * 0.35);
        uniforms.uSunGlow.value = 0.85;
      } else if (mode === 'warm_night') {
        uniforms.uTopColor.value.setHex(0x090f1d);
        uniforms.uHorizonColor.value.setHex(0x1b263b);
        uniforms.uBottomColor.value.setHex(0x0d121c);
        uniforms.uSunColor.value.setHex(0x7d9bd1);
        uniforms.uSunGlow.value = 0.25;
      } else {
        uniforms.uTopColor.value.setHex(0x05070e);
        uniforms.uHorizonColor.value.setHex(0x0f1522);
        uniforms.uBottomColor.value.setHex(0x070a10);
        uniforms.uSunColor.value.setHex(0x52658a);
        uniforms.uSunGlow.value = 0.12;
      }
    },
  };
}

// =========================================================
// 程序化建築外觀貼圖工廠（零外部圖片依賴）
// =========================================================

/** 淺灰白直紋建築石材（還原東煒玉川外觀淺灰崗石板縫質感） */
function createArchStoneTexture(baseHex = '#dcdad4', seamHex = '#b8b4ac') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // 細膩石材顆粒與直向微紋理
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,58,52,0.06)';
    ctx.fillRect(x, y, 2, 5);
  }
  // 建築外牆石材分割縫
  ctx.strokeStyle = seamHex;
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  return tex;
}

/** 暖柚木色垂直格柵飾帶貼圖（東煒玉川招牌直向木紋飾條） */
function createWoodSlatsTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a402b';
  ctx.fillRect(0, 0, 128, 256);

  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = x % 32 === 0 ? '#9c734b' : '#8b633f';
    ctx.fillRect(x + 2, 0, 11, 256);
    ctx.fillStyle = 'rgba(35, 22, 12, 0.42)';
    ctx.fillRect(x, 0, 2, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

/** 雙線單行道柏油路面貼圖（含兩條車道、白虛分道線、單行方向箭頭與雙側白實線） */
function createTwoLaneOneWayRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256; // V 軸對應馬路寬度（10m），U 軸沿馬路延伸（每單位重複約 18m）
  const ctx = c.getContext('2d');

  // 深灰瀝青底色
  ctx.fillStyle = '#383c42';
  ctx.fillRect(0, 0, 512, 256);

  // 細微柏油顆粒與車輪胎跡
  for (let i = 0; i < 4200; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }
  // 兩側人行道緣石微淺邊帶（左右各約 1.1m）
  ctx.fillStyle = '#6c7075';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillRect(0, 230, 512, 26);

  // 兩側白色車道邊線
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 32, 512, 5);
  ctx.fillRect(0, 219, 512, 5);

  // 中央白色虛線（區分兩條單行道！）
  ctx.fillStyle = '#f1f3f5';
  for (let x = 20; x < 512; x += 96) {
    ctx.fillRect(x, 125, 52, 6);
  }

  // 兩條車道上的單行道方向白色箭頭（同方向！）
  const drawArrow = (cx, cy) => {
    ctx.fillStyle = 'rgba(240, 244, 248, 0.82)';
    ctx.beginPath();
    ctx.moveTo(cx + 42, cy);
    ctx.lineTo(cx + 14, cy - 13);
    ctx.lineTo(cx + 14, cy - 5);
    ctx.lineTo(cx - 32, cy - 5);
    ctx.lineTo(cx - 32, cy + 5);
    ctx.lineTo(cx + 14, cy + 5);
    ctx.lineTo(cx + 14, cy + 13);
    ctx.closePath();
    ctx.fill();
  };
  drawArrow(160, 80);
  drawArrow(160, 176);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 8;
  return tex;
}

/** 社區退縮人行石板鋪面貼圖 */
function createPaverTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b8e91';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const offset = (row % 2) * 32;
      const x = (col * 64 + offset) % 256;
      const y = row * 32;
      const shade = 132 + ((row * 17 + col * 31) % 22);
      ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 2})`;
      ctx.fillRect(x + 1, y + 1, 62, 30);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 4);
  return tex;
}

/** 建立建築外牆 3D 文字標牌貼圖（供建築外觀模式標示「A2 · 8F 本戶」） */
function createUnitBadgeTexture(title, subtitle) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(18, 24, 34, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 144, 24);
  ctx.fill();

  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 54px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 62);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 30px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.fillText(subtitle, 256, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建構「東煒玉川」11F 完整建築外觀、中庭花園＋B 棟、以及 A2-8F 光陽街對面 14F 實景街區
 * 注意：所有外部大型體皆設 castShadow = false，確保室內 4096px 陽光陰影精度不受稀釋！
 */
export function buildExteriorBackdrop(scene) {
  const rootGroup = new THREE.Group();
  const lowerAndContextGroup = new THREE.Group();   // 1F~7F + 中庭 + B 棟 + 街道 + 對面 14F 大樓 + 遠景
  const sameFloorNeighborGroup = new THREE.Group(); // 8F 同層鄰戶（A1, A3, A4, 公共走廊, A5~A7）與 A2 外立面貼片
  const upperFloorsGroup = new THREE.Group();       // 9F~11F + 招牌日系石材框架屋突 Pergola
  const a2HighlightGroup = new THREE.Group();       // 僅於「建築外觀模式」顯示的 A2-8F 高亮框與標示牌

  rootGroup.add(lowerAndContextGroup, sameFloorNeighborGroup, upperFloorsGroup, a2HighlightGroup);
  a2HighlightGroup.visible = false;

  // -------------------------------------------------------
  // 共用建築外觀材質（呼應圖 4 / 圖 5 東煒玉川模型色系）
  // -------------------------------------------------------
  const stoneTex = createArchStoneTexture('#dedcd6', '#bcb8af');
  const oppStoneTex = createArchStoneTexture('#cfc9be', '#aba396');
  const woodSlatTex = createWoodSlatsTexture();
  const roadTex = createTwoLaneOneWayRoadTexture();
  const paverTex = createPaverTexture();

  const mats = {
    // 東煒玉川主體淺灰白崗石
    stoneLight: new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xe3e1dc,
      roughness: 0.78,
      metalness: 0.04,
    }),
    // 東煒玉川深鐵灰凹牆底材
    darkWall: new THREE.MeshStandardMaterial({
      color: 0x484d54,
      roughness: 0.82,
      metalness: 0.08,
    }),
    // 招牌暖柚木垂直格柵飾帶
    woodAccent: new THREE.MeshStandardMaterial({
      map: woodSlatTex,
      color: 0xb68657,
      roughness: 0.62,
      metalness: 0.08,
    }),
    // 深灰鋁窗框與金屬欄杆
    frameDark: new THREE.MeshStandardMaterial({
      color: 0x2b2f36,
      roughness: 0.45,
      metalness: 0.55,
    }),
    // 陽台深灰半透玻璃欄杆
    balconyGlass: new THREE.MeshPhysicalMaterial({
      color: 0x3b4856,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.62,
    }),
    // 一般未點燈建築窗玻璃（白天帶藍天反射）
    windowDay: new THREE.MeshStandardMaterial({
      color: 0x4b5f73,
      emissive: 0x2a3645,
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.42,
    }),
    // 居家暖光窗（白天低調反光，夜晚綻放溫馨暖黃居家燈火！）
    windowWarmA: new THREE.MeshStandardMaterial({
      color: 0x627385,
      emissive: 0xffd599,
      emissiveIntensity: 0.12,
      roughness: 0.22,
      metalness: 0.35,
    }),
    windowWarmB: new THREE.MeshStandardMaterial({
      color: 0x586b7d,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.35,
    }),
    // 1F 挑高公設大廳玻璃（微亮暖光）
    lobbyGlass: new THREE.MeshStandardMaterial({
      color: 0x5f7386,
      emissive: 0xffd8a3,
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.32,
    }),
    // 對面 14F 社區大樓石材（溫潤淺米灰，與東煒玉川做優雅區隔）
    oppStone: new THREE.MeshStandardMaterial({
      map: oppStoneTex,
      color: 0xd6cfc3,
      roughness: 0.80,
      metalness: 0.04,
    }),
    oppTrim: new THREE.MeshStandardMaterial({
      color: 0x56595e,
      roughness: 0.72,
      metalness: 0.12,
    }),
    // 地坪、人行石板、草地、水池、道路
    cityGround: new THREE.MeshStandardMaterial({
      color: 0x565b61,
      roughness: 0.94,
    }),
    paver: new THREE.MeshStandardMaterial({
      map: paverTex,
      color: 0xb2b4b7,
      roughness: 0.86,
    }),
    grass: new THREE.MeshStandardMaterial({
      color: 0x587a48,
      roughness: 0.92,
    }),
    water: new THREE.MeshPhysicalMaterial({
      color: 0x3b7a96,
      roughness: 0.12,
      metalness: 0.15,
    }),
    road: new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.04,
    }),
    foliageGreen: new THREE.MeshStandardMaterial({
      color: 0x4a6f42,
      roughness: 0.88,
    }),
    foliageLight: new THREE.MeshStandardMaterial({
      color: 0x6b8f48,
      roughness: 0.88,
    }),
    foliageGold: new THREE.MeshStandardMaterial({
      color: 0xb99842,
      roughness: 0.86,
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: 0x5c4736,
      roughness: 0.92,
    }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffd28a,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
    corridorFloor: new THREE.MeshStandardMaterial({
      color: 0xc9c3b8,
      roughness: 0.55,
    }),
    corridorWall: new THREE.MeshStandardMaterial({
      color: 0xe3dfd7,
      roughness: 0.82,
    }),
    farBldg: new THREE.MeshStandardMaterial({
      color: 0x7e8894,
      roughness: 0.86,
    }),
    farWinGlow: new THREE.MeshStandardMaterial({
      color: 0x454f5c,
      emissive: 0xffd394,
      emissiveIntensity: 0.0,
      roughness: 0.4,
    }),
  };

  function addBox(parent, w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  /** 樓層底部 Y 座標（floor = 1..11，floor = 8 為 y = 0） */
  function getFloorBaseY(floor) {
    if (floor === 1) return GROUND_Y;
    return GROUND_Y + FIRST_FLOOR_H + (floor - 2) * FLOOR_HEIGHT;
  }

  /** 建立一棵景觀行道樹（支援綠／淺綠／金黃三種樹冠，呼應圖 2、3、5） */
  function addTree(parent, x, z, scale = 1.0, tone = 'green') {
    const grp = new THREE.Group();
    grp.position.set(x, GROUND_Y, z);

    const trunkH = 2.4 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, trunkH, 7),
      mats.trunk
    );
    trunk.position.y = trunkH / 2;
    grp.add(trunk);

    const fMat =
      tone === 'gold'
        ? mats.foliageGold
        : tone === 'light'
          ? mats.foliageLight
          : mats.foliageGreen;

    [
      [0, trunkH + 1.15 * scale, 0, 1.45 * scale],
      [0.75 * scale, trunkH + 0.75 * scale, 0.45 * scale, 1.05 * scale],
      [-0.7 * scale, trunkH + 0.82 * scale, -0.35 * scale, 1.08 * scale],
    ].forEach(([cx, cy, cz, r]) => {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), fMat);
      crown.position.set(cx, cy, cz);
      crown.scale.set(1.15, 0.86, 1.12);
      grp.add(crown);
    });

    parent.add(grp);
  }

  /** 建立一支現代街道／庭園路燈 */
  function addStreetLamp(parent, x, z, height = 6.2, armDirZ = -1) {
    const grp = new THREE.Group();
    grp.position.set(x, GROUND_Y, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.095, height, 8),
      mats.frameDark
    );
    pole.position.y = height / 2;
    grp.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.35), mats.frameDark);
    arm.position.set(0, height - 0.15, armDirZ * 0.62);
    grp.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.46), mats.lampGlow);
    head.position.set(0, height - 0.22, armDirZ * 1.18);
    grp.add(head);
    parent.add(grp);
  }

  /** 建立一輛 1:1 比例簡約現代小客車（增添 8F 俯瞰馬路的真實尺度感） */
  function addCar(parent, x, z, colorHex, rotY = 0) {
    const grp = new THREE.Group();
    grp.position.set(x, GROUND_Y, z);
    grp.rotation.y = rotY;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.35,
      metalness: 0.42,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.72, 1.82), bodyMat);
    body.position.y = 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.58, 1.56), mats.frameDark);
    cabin.position.set(-0.15, 1.14, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.07, 1.48), bodyMat);
    roof.position.set(-0.15, 1.44, 0);
    grp.add(body, cabin, roof);

    [
      [-1.35, 0.3, 0.88],
      [1.35, 0.3, 0.88],
      [-1.35, 0.3, -0.88],
      [1.35, 0.3, -0.88],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.22, 12), mats.frameDark);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, wy, wz);
      grp.add(w);
    });
    parent.add(grp);
  }

  // =========================================================
  // 1. 地面基地、15m 退縮綠帶、10m 光陽街（兩條單行道寬）、三陽路 100 巷 3 弄
  // =========================================================
  // 都會大地坪（位於 8F 下方 22.8m）
  const outerGround = new THREE.Mesh(new THREE.CircleGeometry(215, 64), mats.cityGround);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(8, GROUND_Y - 0.08, 0);
  lowerAndContextGroup.add(outerGround);

  // 東煒玉川社區基地石板廣場（涵蓋 A 棟、中庭、B 棟、與西側 15m 退縮開放空間）
  // A 棟面光陽街主外牆在 z = -0.15，往前退縮 15.0m 至 z = -15.15
  addBox(lowerAndContextGroup, 44.0, 0.12, 66.0, 8.5, GROUND_Y - 0.02, 17.85, mats.paver);

  // 本社區光陽街側 15m 退縮帶（z = -0.15 .. -15.15）：綠意草皮花圃帶與人行步道
  addBox(lowerAndContextGroup, 35.0, 0.08, 5.4, 8.0, GROUND_Y + 0.03, -5.2, mats.grass);
  addBox(lowerAndContextGroup, 35.0, 0.08, 3.2, 8.0, GROUND_Y + 0.03, -12.6, mats.grass);

  // A 棟南側（A1 外側 x < -7.5）社區景觀花園草坪（對照圖 2、3 下方綠地）
  addBox(lowerAndContextGroup, 8.2, 0.08, 22.0, -11.8, GROUND_Y + 0.03, 12.5, mats.grass);

  // A 棟與 B 棟之間的水景中庭花園（z = 16.2 .. 31.8）
  addBox(lowerAndContextGroup, 30.0, 0.09, 14.4, 7.6, GROUND_Y + 0.03, 24.0, mats.grass);
  // 中庭景觀水池（偏北側與中央，對照圖 2、3 藍色水景）
  addBox(lowerAndContextGroup, 10.5, 0.08, 6.2, 14.2, GROUND_Y + 0.06, 25.2, mats.water);
  addBox(lowerAndContextGroup, 5.2, 0.08, 4.0, 6.4, GROUND_Y + 0.06, 22.4, mats.water);
  // 連接 A 棟與 B 棟的木質格柵景觀風雨走廊（圖 2、3 中央明顯木廊道！）
  addBox(lowerAndContextGroup, 3.4, 0.14, 15.8, 10.2, GROUND_Y + 0.09, 24.0, mats.paver);
  addBox(lowerAndContextGroup, 3.8, 0.22, 15.8, 10.2, GROUND_Y + 3.45, 24.0, mats.woodAccent);
  for (let cz = 17.5; cz <= 30.5; cz += 3.25) {
    addBox(lowerAndContextGroup, 0.16, 3.4, 0.16, 8.5, GROUND_Y + 1.7, cz, mats.frameDark);
    addBox(lowerAndContextGroup, 0.16, 3.4, 0.16, 11.9, GROUND_Y + 1.7, cz, mats.frameDark);
  }

  // 光陽街（10m 計劃道路，兩條單行道寬）：精準位於 z = -15.15 到 z = -25.15（中心 z = -20.15）
  const guangyangRoad = new THREE.Mesh(new THREE.PlaneGeometry(180, 10.0), mats.road);
  guangyangRoad.rotation.x = -Math.PI / 2;
  guangyangRoad.position.set(8, GROUND_Y + 0.04, -20.15);
  lowerAndContextGroup.add(guangyangRoad);

  // 三陽路 100 巷 3 弄（10m 計劃道路，位於 A/B 棟北側 x = 28.5 .. 38.5，垂直交會光陽街）
  const sanyangRoad = new THREE.Mesh(new THREE.PlaneGeometry(130, 10.0), mats.road);
  sanyangRoad.rotation.x = -Math.PI / 2;
  sanyangRoad.rotation.z = Math.PI / 2;
  sanyangRoad.position.set(33.5, GROUND_Y + 0.03, 24.0);
  lowerAndContextGroup.add(sanyangRoad);

  // B 棟外側：朝陽街（6m 計劃道路，z = 52.0）與重陽公園綠帶（z = 57..74）
  const chaoyangRoad = new THREE.Mesh(new THREE.PlaneGeometry(130, 6.0), mats.road);
  chaoyangRoad.rotation.x = -Math.PI / 2;
  chaoyangRoad.position.set(8, GROUND_Y + 0.03, 52.2);
  lowerAndContextGroup.add(chaoyangRoad);
  addBox(lowerAndContextGroup, 85, 0.12, 18, 8, GROUND_Y + 0.02, 65.0, mats.grass);

  // 光陽街上按比例配置幾輛小客車（兩條單行道同向行駛，讓 8F 往下看極具真實街景感！）
  addCar(lowerAndContextGroup, -12.0, -18.2, 0xe8eaed, 0);
  addCar(lowerAndContextGroup, 4.5, -22.0, 0x3b4859, 0);
  addCar(lowerAndContextGroup, 19.5, -18.2, 0x8f969e, 0);
  addCar(lowerAndContextGroup, -28.0, -22.0, 0x6e2d2d, 0);

  // 本社區 15m 退縮帶雙排景觀喬木（對照圖 2、3、5 黃綠雙色行道樹！）
  const treeXList = [-11.5, -6.8, -2.2, 2.5, 7.2, 12.0, 16.8, 21.6, 25.8];
  treeXList.forEach((tx, i) => {
    const toneA = i % 3 === 0 ? 'gold' : i % 2 === 0 ? 'green' : 'light';
    const toneB = i % 2 === 0 ? 'light' : 'green';
    // 靠近馬路側行道樹（z ≈ -13.2）
    addTree(lowerAndContextGroup, tx, -13.2, 1.15 + (i % 3) * 0.12, toneA);
    // 退縮廣場中段景觀樹（z ≈ -5.6，避開 A 棟主出入口）
    if (Math.abs(tx - 6.0) > 2.5) {
      addTree(lowerAndContextGroup, tx + 1.1, -5.6, 0.95 + (i % 2) * 0.18, toneB);
    }
  });
  // 北側三陽路 100 巷 3 弄沿線行道樹（金黃＋翠綠交錯）
  for (let tz = -10; tz <= 44; tz += 5.4) {
    addTree(lowerAndContextGroup, 26.8, tz, 1.12, Math.abs(Math.round(tz)) % 2 === 0 ? 'gold' : 'green');
  }
  // 中庭花園與重陽公園喬木
  [
    [-3.5, 20.0, 1.1, 'green'],
    [2.5, 27.5, 1.25, 'light'],
    [16.5, 19.5, 1.15, 'green'],
    [20.2, 28.0, 1.05, 'gold'],
    [-8.0, 61.0, 1.4, 'green'],
    [2.0, 63.0, 1.5, 'light'],
    [14.0, 60.5, 1.35, 'green'],
    [24.0, 62.5, 1.45, 'gold'],
  ].forEach(([tx, tz, sc, tone]) => addTree(lowerAndContextGroup, tx, tz, sc, tone));

  // 光陽街兩側現代路燈
  for (let lx = -22; lx <= 36; lx += 14.5) {
    addStreetLamp(lowerAndContextGroup, lx, -14.8, 6.4, -1);
    addStreetLamp(lowerAndContextGroup, lx + 7.2, -25.5, 6.4, 1);
  }

  // =========================================================
  // 2. 東煒玉川 A 棟（地上 11 層＋屋突框架，精準對齊 A2-8F！）
  // =========================================================
  // A 棟範圍：
  // X: -7.35 (A1 外緣) .. -0.15 (A2 左界) .. +8.29 (A2 右界) .. +15.75 (A3 右界) .. +23.20 (A4 外緣)
  // Z: -0.15 (光陽街外牆面) .. +6.23 (A2 玄關外牆) .. +8.15 (中央走廊) .. +16.20 (東側面向中庭)
  const A_MIN_X = -7.35;
  const A_MAX_X = 23.20;
  const A_W = A_MAX_X - A_MIN_X; // 30.55m
  const A_CX = (A_MIN_X + A_MAX_X) / 2; // 7.925
  const A_FRONT_Z = -0.15;
  const A_BACK_Z = 16.20;
  const A_D = A_BACK_Z - A_FRONT_Z; // 16.35m
  const A_CZ = (A_FRONT_Z + A_BACK_Z) / 2;

  /**
   * 建構 A 棟單一標準層（floor = 2..11；floor = 8 會特別避開 A2 本戶內部！）
   */
  function buildBuildingAStandardFloor(parent, floor) {
    const y0 = getFloorBaseY(floor);
    const fh = FLOOR_HEIGHT;
    const yc = y0 + fh / 2;
    const is8F = floor === CURRENT_FLOOR;
    const is7F = floor === CURRENT_FLOOR - 1;

    // 挑選該層隨機窗燈材質（創造自然點亮的建築夜景）
    const winMat = (seed) => {
      const v = (floor * 7 + seed * 13) % 5;
      if (v === 0) return mats.windowWarmA;
      if (v === 2) return mats.windowWarmB;
      return mats.windowDay;
    };

    // (A) 樓層結構樓板＋石材水平腰帶
    if (!is8F) {
      // 非 8F：完整樓板（覆蓋全棟，但在 A2 天井處留出凹槽節奏）
      addBox(parent, A_W + 0.24, 0.28, A_D + 0.16, A_CX, y0 + 0.14, A_CZ, mats.stoneLight);
    } else {
      // 8F：鄰戶（A1, A3/A4, 後段梯廳/A5~A7）樓板與天花板（精準繞開 A2 本戶 x=-0.15..8.29, z=-0.75..6.23）
      // 底部微延至 y = -0.08 與 7F 頂部（y = -0.08）無縫銜接，避免 7F 頂面碰到 A2 室內 y = 0 地板造成 Z-fighting
      // A1 段 (x = -7.35 .. -0.15, z = -0.15 .. 16.20)
      addBox(parent, 7.20, fh + 0.08, A_D, -3.75, yc - 0.04, A_CZ, mats.darkWall);
      // A3 + A4 段 (x = 8.29 .. 23.20, z = -0.15 .. 16.20)
      addBox(parent, 14.91, fh + 0.08, A_D, 15.745, yc - 0.04, A_CZ, mats.darkWall);
      // A2 正後方（z = 8.15 .. 16.20，走廊對面的雙電梯梯廳與 A5/A6 量體）
      addBox(parent, 8.44, fh + 0.08, 8.05, 4.07, yc - 0.04, 12.175, mats.darkWall);

      // A2 玄關門外 8F 飯店式公共走廊（z = 6.08 .. 8.15，厚度與 A2 地板一致 5cm，懸於 7F 頂面 y=-0.08 之上無重疊）
      addBox(parent, 8.44, 0.05, 2.07, 4.07, -0.025, 7.115, mats.corridorFloor);
      addBox(parent, 10.0, 0.14, 1.98, 4.07, 2.92, 7.19, mats.corridorWall);
      // 走廊對面牆面（面向玄關大門）與精緻裝飾門框／電梯門意象
      addBox(parent, 8.6, 2.85, 0.14, 4.07, 1.425, 8.12, mats.corridorWall);
      addBox(parent, 1.15, 2.15, 0.06, 6.2, 1.075, 8.04, mats.frameDark);
      addBox(parent, 1.02, 2.08, 0.04, 6.2, 1.04, 8.02, mats.woodAccent);
      // 走廊天花暖光條
      addBox(parent, 5.2, 0.04, 0.14, 4.07, 2.83, 7.19, mats.lampGlow);

      // 8F 樓層腰帶（延伸至 A1、A3、A4 外緣）
      addBox(parent, 7.32, 0.28, A_D + 0.16, -3.81, y0 + 0.14, A_CZ, mats.stoneLight);
      addBox(parent, 15.03, 0.28, A_D + 0.16, 15.805, y0 + 0.14, A_CZ, mats.stoneLight);
      // A2 本戶下方外緣石材收邊腰帶（頂面收在 y = -0.06，位於 A2 地板板底 y = -0.05 下方避免共面）
      addBox(parent, 6.34, 0.22, 0.26, 5.12, -0.17, A_FRONT_Z - 0.04, mats.stoneLight);
      // A2 本戶面向光陽街實牆外皮石材貼面（精準避開客廳 213cm 窗洞 x=2.80..4.93 與主臥 140cm 窗洞 x=5.70..7.10！）
      addBox(parent, 0.85, 2.85, 0.04, 2.375, 1.425, -0.17, mats.stoneLight); // 客廳窗左側實牆
      addBox(parent, 2.13, 0.72, 0.04, 3.865, 0.36, -0.17, mats.darkWall);    // 客廳窗下牆
      addBox(parent, 2.13, 0.50, 0.04, 3.865, 2.60, -0.17, mats.stoneLight);  // 客廳窗過梁
      addBox(parent, 0.77, 2.85, 0.04, 5.315, 1.425, -0.17, mats.stoneLight); // 客廳與主臥之間柱牆
      addBox(parent, 1.40, 0.78, 0.04, 6.40, 0.39, -0.17, mats.darkWall);     // 主臥窗下牆
      addBox(parent, 1.40, 0.50, 0.04, 6.40, 2.60, -0.17, mats.stoneLight);   // 主臥窗過梁
      addBox(parent, 1.19, 2.85, 0.04, 7.695, 1.425, -0.17, mats.stoneLight); // 主臥右側角柱牆
      // 8F 天井底板前緣石材收邊（頂面收在 y = -0.06，避開天井地板 y = -0.05..0.00）
      addBox(parent, 2.10, 0.18, 0.14, 0.90, -0.15, -0.75, mats.stoneLight);
    }

    // (B) 非 8F 完整主體深灰凹牆量體 + 各戶開窗與陽台欄杆（完全還原東煒玉川立面韻律！）
    if (!is8F) {
      // 主體深灰建築量體（7F 頂面退至 y = -0.08，徹底避開 8F A2 室內與走廊地板 y = -0.05..0.00 防 Z-fighting！）
      const coreTopClearance = is7F ? 0.08 : 0;
      const coreH = fh - 0.28 - coreTopClearance;
      const coreY = y0 + 0.28 + coreH / 2;
      addBox(parent, A_W - 0.12, coreH, A_D - 0.26, A_CX, coreY, A_CZ + 0.06, mats.darkWall);

      // A2 正下方 (1..7F) 與正上方 (9..11F) 精準對應本戶的陽台天井開口與雙大窗！
      // A2 陽台深灰玻璃欄杆（x = 0.0..1.95, z = -0.75..0.96 內凹意象）
      addBox(parent, 1.95, 0.22, 0.85, 0.975, y0 + 0.11, -0.35, mats.stoneLight); // 陽台凸出樓板
      addBox(parent, 1.92, 1.10, 0.06, 0.975, y0 + 0.78, -0.72, mats.balconyGlass);
      addBox(parent, 1.95, 0.05, 0.08, 0.975, y0 + 1.33, -0.72, mats.frameDark);

      // A2 客廳 213cm 雙格大窗 (x = 2.80 .. 4.93)
      addBox(parent, 2.13, 1.63, 0.08, 3.865, y0 + 1.54, A_FRONT_Z - 0.03, winMat(1));
      addBox(parent, 0.06, 1.65, 0.12, 3.865, y0 + 1.54, A_FRONT_Z - 0.04, mats.frameDark);
      addBox(parent, 2.18, 0.07, 0.12, 3.865, y0 + 2.36, A_FRONT_Z - 0.04, mats.frameDark);
      addBox(parent, 2.18, 0.07, 0.12, 3.865, y0 + 0.72, A_FRONT_Z - 0.04, mats.frameDark);

      // A2 主臥 140cm 大窗 (x = 5.70 .. 7.10)
      addBox(parent, 1.40, 1.57, 0.08, 6.40, y0 + 1.57, A_FRONT_Z - 0.03, winMat(2));
      addBox(parent, 0.05, 1.59, 0.12, 6.40, y0 + 1.57, A_FRONT_Z - 0.04, mats.frameDark);
      addBox(parent, 1.45, 0.07, 0.12, 6.40, y0 + 2.36, A_FRONT_Z - 0.04, mats.frameDark);
      addBox(parent, 1.45, 0.07, 0.12, 6.40, y0 + 0.78, A_FRONT_Z - 0.04, mats.frameDark);
    }

    // (C) 鄰戶面光陽街立面開窗與陽台（A1、A3、A4，所有樓層 2~11F 皆一致）
    // A1 戶 (x = -7.35 .. -0.15)：靠 A2 側為對稱陽台，靠南側為客臥雙大窗
    addBox(parent, 1.85, 1.10, 0.06, -1.20, y0 + 0.78, A_FRONT_Z - 0.18, mats.balconyGlass);
    addBox(parent, 1.88, 0.05, 0.08, -1.20, y0 + 1.33, A_FRONT_Z - 0.18, mats.frameDark);
    addBox(parent, 1.85, 1.58, 0.08, -3.55, y0 + 1.55, A_FRONT_Z - 0.03, winMat(3));
    addBox(parent, 0.05, 1.60, 0.12, -3.55, y0 + 1.55, A_FRONT_Z - 0.04, mats.frameDark);
    addBox(parent, 1.45, 1.55, 0.08, -5.85, y0 + 1.55, A_FRONT_Z - 0.03, winMat(4));

    // A3 戶 (x = 8.29 .. 15.75)：對稱 A2 格局（雙大窗＋靠北側陽台）
    addBox(parent, 1.45, 1.57, 0.08, 9.75, y0 + 1.57, A_FRONT_Z - 0.03, winMat(5));
    addBox(parent, 2.10, 1.63, 0.08, 12.15, y0 + 1.54, A_FRONT_Z - 0.03, winMat(6));
    addBox(parent, 0.06, 1.65, 0.12, 12.15, y0 + 1.54, A_FRONT_Z - 0.04, mats.frameDark);
    addBox(parent, 1.75, 1.10, 0.06, 14.55, y0 + 0.78, A_FRONT_Z - 0.18, mats.balconyGlass);
    addBox(parent, 1.78, 0.05, 0.08, 14.55, y0 + 1.33, A_FRONT_Z - 0.18, mats.frameDark);

    // A4 戶 (x = 15.75 .. 23.20)：北側邊間雙面採光大窗
    addBox(parent, 1.75, 1.10, 0.06, 16.95, y0 + 0.78, A_FRONT_Z - 0.18, mats.balconyGlass);
    addBox(parent, 1.95, 1.60, 0.08, 19.35, y0 + 1.55, A_FRONT_Z - 0.03, winMat(7));
    addBox(parent, 1.45, 1.55, 0.08, 21.75, y0 + 1.55, A_FRONT_Z - 0.03, winMat(8));

    // (D) 貫穿立面的淺灰白石材垂直結構大柱（還原圖 4 / 圖 5 強烈的框架分割！）
    // 注意避開 A2 的窗戶與天井，落在真實結構柱位
    const frontPillarsX = [-7.10, -4.85, -2.35, -0.15, 2.25, 5.30, 8.29, 10.85, 13.55, 15.75, 18.05, 20.65, 22.95];
    frontPillarsX.forEach((px) => {
      // 在 8F A2 本戶範圍內避免凸入室內或天井內側
      const isLeftLightwellPillar = is8F && Math.abs(px - -0.15) < 0.05;
      const depth = is8F && px >= -0.2 && px <= 8.35 ? 0.18 : 0.42;
      const pz = isLeftLightwellPillar ? -0.75 : A_FRONT_Z - 0.12;
      const finalX = isLeftLightwellPillar ? -0.28 : px;
      const width = isLeftLightwellPillar
        ? 0.28
        : px === -7.10 || px === 22.95 || px === 8.29 || px === -0.15
          ? 0.56
          : 0.36;
      // 7F 位於 A2 範圍內的柱頂退至 y = -0.06，避免與 8F 天井底板或收邊腰帶在 y = 0 共面
      const trim7FTop = is7F && px >= -0.2 && px <= 8.35 ? 0.06 : 0;
      const extend8FBot = is8F && !isLeftLightwellPillar && px >= 2.0 && px <= 8.35 ? 0.06 : 0;
      const pillarH = fh - trim7FTop + extend8FBot;
      const pillarY = yc - trim7FTop / 2 - extend8FBot / 2;
      addBox(parent, width, pillarH, depth, finalX, pillarY, pz, mats.stoneLight);
    });

    // (E) 東煒玉川招牌「暖柚木色垂直金屬格柵飾帶」（對照圖 4、圖 5 兩側與陽台旁！）
    [-6.60, -0.60, 15.25, 22.42].forEach((wx) => {
      addBox(parent, 0.46, fh, 0.22, wx, yc, A_FRONT_Z - 0.18, mats.woodAccent);
    });

    // (F) 東側面中庭立面（z = A_BACK_Z）簡約石材框＋窗格＋暖木飾條
    for (let bx = -5.2; bx <= 21.0; bx += 4.35) {
      addBox(parent, 2.1, 1.55, 0.08, bx, y0 + 1.55, A_BACK_Z + 0.02, winMat(Math.round(bx)));
    }
    [-7.05, 0.2, 7.9, 15.6, 22.9].forEach((px) => {
      addBox(parent, 0.52, fh, 0.34, px, yc, A_BACK_Z + 0.08, mats.stoneLight);
    });
    [-6.45, 22.3].forEach((wx) => {
      addBox(parent, 0.44, fh, 0.20, wx, yc, A_BACK_Z + 0.14, mats.woodAccent);
    });

    // (G) 南側（A1 端面 x = A_MIN_X）與北側（A4 端面 x = A_MAX_X，鄰三陽路 100 巷 3 弄）窗格與暖木飾條
    [2.6, 8.2, 13.4].forEach((sz, idx) => {
      addBox(parent, 0.08, 1.55, 2.0, A_MIN_X - 0.02, y0 + 1.55, sz, winMat(idx + 9));
      addBox(parent, 0.08, 1.55, 2.0, A_MAX_X + 0.02, y0 + 1.55, sz, winMat(idx + 12));
    });
    addBox(parent, 0.22, fh, 0.50, A_MIN_X - 0.08, yc, 0.35, mats.woodAccent);
    addBox(parent, 0.22, fh, 0.50, A_MAX_X + 0.08, yc, 0.35, mats.woodAccent);
    addBox(parent, 0.22, fh, 0.50, A_MAX_X + 0.08, yc, 15.65, mats.woodAccent);
  }

  // --- A 棟 1F 挑高公設層（y = -22.80 .. -18.60，對應圖 2、3、4、5） ---
  {
    const y0 = GROUND_Y;
    const h1 = FIRST_FLOOR_H;
    const yc = y0 + h1 / 2;
    // 1F 主體深灰核體＋挑高石材外框
    addBox(lowerAndContextGroup, A_W - 0.6, h1, A_D - 0.6, A_CX, yc, A_CZ, mats.darkWall);
    // 1F 大片暖光落地玻璃（健身房、閱覽室、多功能交誼廳，面向光陽街與三陽路！）
    addBox(lowerAndContextGroup, 14.5, h1 - 0.7, 0.12, 14.2, yc - 0.15, A_FRONT_Z - 0.15, mats.lobbyGlass);
    addBox(lowerAndContextGroup, 7.2, h1 - 0.7, 0.12, 2.2, yc - 0.15, A_FRONT_Z - 0.15, mats.lobbyGlass);
    // 1F 石材列柱與頂部厚實門廳雨遮（呼應圖 4 / 圖 5 右下角大氣石材框體！）
    for (let px = A_MIN_X + 0.3; px <= A_MAX_X - 0.2; px += 4.3) {
      addBox(lowerAndContextGroup, 0.65, h1, 0.65, px, yc, A_FRONT_Z - 0.22, mats.stoneLight);
    }
    addBox(lowerAndContextGroup, A_W + 0.8, 0.72, 1.45, A_CX, y0 + h1 - 0.36, A_FRONT_Z - 0.55, mats.stoneLight);
    // A 棟人行入口石材門廊（光陽街紅箭頭處）
    addBox(lowerAndContextGroup, 4.6, 0.52, 2.8, 6.2, y0 + 3.45, A_FRONT_Z - 1.55, mats.stoneLight);
    addBox(lowerAndContextGroup, 0.38, 3.45, 0.38, 4.1, y0 + 1.72, A_FRONT_Z - 2.7, mats.stoneLight);
    addBox(lowerAndContextGroup, 0.38, 3.45, 0.38, 8.3, y0 + 1.72, A_FRONT_Z - 2.7, mats.stoneLight);
    // 南側地下室車道入口格柵遮棚（光陽街藍箭頭處，x ≈ -5.2）
    addBox(lowerAndContextGroup, 5.4, 0.22, 4.2, -4.6, y0 + 2.85, A_FRONT_Z - 2.2, mats.frameDark);
    addBox(lowerAndContextGroup, 4.8, 2.85, 0.16, -4.6, y0 + 1.42, A_FRONT_Z - 0.2, mats.frameDark);
  }

  // --- A 棟 2F ~ 7F（加入 lowerAndContextGroup，讓 3D 剖面與第一人稱都清楚看到下方 7 層大樓！） ---
  for (let f = 2; f <= 7; f++) {
    buildBuildingAStandardFloor(lowerAndContextGroup, f);
  }

  // --- A 棟 8F（鄰戶＋公共走廊＋外立面石材飾面，加入 sameFloorNeighborGroup） ---
  buildBuildingAStandardFloor(sameFloorNeighborGroup, 8);

  // --- A 棟 9F ~ 11F（加入 upperFloorsGroup，第一人稱抬頭可見、3D 剖面自動隱藏！） ---
  for (let f = 9; f <= TOTAL_FLOORS_A; f++) {
    buildBuildingAStandardFloor(upperFloorsGroup, f);
  }

  // --- A 棟頂樓女兒牆、招牌日系石材柱列 Pergola 與電梯機房屋突（圖 4 / 圖 5 標誌性頂冠！） ---
  {
    const roofY = getFloorBaseY(TOTAL_FLOORS_A) + FLOOR_HEIGHT; // y = +12.40m
    // 屋頂地坪與四周石材女兒牆
    addBox(upperFloorsGroup, A_W + 0.3, 0.35, A_D + 0.2, A_CX, roofY + 0.17, A_CZ, mats.stoneLight);
    addBox(upperFloorsGroup, A_W + 0.3, 1.15, 0.28, A_CX, roofY + 0.75, A_FRONT_Z - 0.10, mats.stoneLight);
    addBox(upperFloorsGroup, A_W + 0.3, 1.15, 0.28, A_CX, roofY + 0.75, A_BACK_Z + 0.08, mats.stoneLight);
    addBox(upperFloorsGroup, 0.28, 1.15, A_D + 0.2, A_MIN_X - 0.05, roofY + 0.75, A_CZ, mats.stoneLight);
    addBox(upperFloorsGroup, 0.28, 1.15, A_D + 0.2, A_MAX_X + 0.05, roofY + 0.75, A_CZ, mats.stoneLight);

    // 招牌高挑石材框架 Pergola（高 4.4m，含直柱列＋頂部深灰與暖木格柵棚頂！）
    const pH = 4.4;
    const pW = 19.6;
    const pD = 12.2;
    const pY = roofY + pH / 2;
    // 頂部石材橫樑框
    addBox(upperFloorsGroup, pW, 0.55, 0.55, A_CX, roofY + pH, A_CZ - pD / 2, mats.stoneLight);
    addBox(upperFloorsGroup, pW, 0.55, 0.55, A_CX, roofY + pH, A_CZ + pD / 2, mats.stoneLight);
    addBox(upperFloorsGroup, 0.55, 0.55, pD, A_CX - pW / 2, roofY + pH, A_CZ, mats.stoneLight);
    addBox(upperFloorsGroup, 0.55, 0.55, pD, A_CX + pW / 2, roofY + pH, A_CZ, mats.stoneLight);
    // 頂棚暖木色格柵板條
    addBox(upperFloorsGroup, pW - 0.6, 0.22, pD - 0.6, A_CX, roofY + pH + 0.28, A_CZ, mats.woodAccent);
    // 6 根高挑石材門廊柱列
    for (let i = 0; i <= 4; i++) {
      const colX = A_CX - pW / 2 + (i / 4) * pW;
      addBox(upperFloorsGroup, 0.48, pH, 0.48, colX, pY, A_CZ - pD / 2, mats.stoneLight);
      addBox(upperFloorsGroup, 0.48, pH, 0.48, colX, pY, A_CZ + pD / 2, mats.stoneLight);
    }
    // 屋突核心（電梯機房＋樓梯間玻璃採光量體）
    addBox(upperFloorsGroup, 8.2, 4.1, 7.6, A_CX + 2.2, roofY + 2.05, A_CZ + 1.4, mats.stoneLight);
    addBox(upperFloorsGroup, 3.6, 1.8, 0.14, A_CX + 2.2, roofY + 2.6, A_CZ - 2.42, mats.windowWarmA);
  }

  // --- A2-8F 本戶高亮定位框與 3D 標示牌（僅在「O 建築外觀」模式顯示！） ---
  {
    const frameMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.92,
    });
    const bx = 4.07;
    const bw = 8.56;
    const bh = 3.05;
    const bz = -0.32;
    addBox(a2HighlightGroup, bw, 0.12, 0.12, bx, 2.98, bz, frameMat);
    addBox(a2HighlightGroup, bw, 0.12, 0.12, bx, -0.06, bz, frameMat);
    addBox(a2HighlightGroup, 0.12, bh, 0.12, -0.21, 1.46, bz, frameMat);
    addBox(a2HighlightGroup, 0.12, bh, 0.12, 8.35, 1.46, bz, frameMat);

    // 懸浮指向標牌「A2 · 8F 本戶位置」
    const badgeTex = createUnitBadgeTexture('A2 · 8F 本戶', '東煒玉川 8 樓（海拔 +22.8m）');
    const badgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false })
    );
    badgeSprite.position.set(4.07, 4.65, -2.6);
    badgeSprite.scale.set(7.2, 2.25, 1);
    badgeSprite.renderOrder = 20;
    a2HighlightGroup.add(badgeSprite);
  }

  // =========================================================
  // 3. 東煒玉川 B 棟（地上 11 層＋屋突，位於中庭後方 z = 32.0 .. 47.0）
  // =========================================================
  function buildTwinTower(parent, minX, maxX, minZ, maxZ, totalFloors, isOpposite14F = false) {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const floorH = isOpposite14F ? 3.15 : FLOOR_HEIGHT;
    const firstH = 4.20;
    const totalH = firstH + (totalFloors - 1) * floorH;
    const primaryStone = isOpposite14F ? mats.oppStone : mats.stoneLight;
    const trimMat = isOpposite14F ? mats.oppTrim : mats.darkWall;

    // 建築核心量體（一次建構，節省大量 draw calls！）
    addBox(parent, w - 0.25, totalH, d - 0.25, cx, GROUND_Y + totalH / 2, cz, trimMat);

    // 1F 挑高石材門廳與落地玻璃
    addBox(parent, w + 0.25, 0.55, d + 0.25, cx, GROUND_Y + firstH - 0.27, cz, primaryStone);
    const frontFaceZ = isOpposite14F ? maxZ : minZ; // 面向光陽街（或面向中庭）的主立面
    const faceSign = isOpposite14F ? 1 : -1;
    addBox(parent, w - 2.4, firstH - 0.8, 0.14, cx, GROUND_Y + firstH / 2 - 0.15, frontFaceZ + faceSign * 0.04, mats.lobbyGlass);

    // 垂直石材大柱框架（貫穿全棟 1F ~ 頂樓）
    const numBays = Math.max(4, Math.round(w / 4.4));
    for (let i = 0; i <= numBays; i++) {
      const px = minX + (i / numBays) * w;
      const colW = i === 0 || i === numBays ? 0.68 : 0.42;
      addBox(parent, colW, totalH, 0.42, px, GROUND_Y + totalH / 2, frontFaceZ + faceSign * 0.12, primaryStone);
      addBox(parent, colW, totalH, 0.42, px, GROUND_Y + totalH / 2, (isOpposite14F ? minZ : maxZ) - faceSign * 0.12, primaryStone);
    }

    // 東煒玉川 B 棟專屬暖柚木垂直格柵飾帶（對照圖 4 / 圖 5）
    if (!isOpposite14F) {
      [minX + 0.9, maxX - 0.9, cx].forEach((wx) => {
        addBox(parent, 0.52, totalH - firstH, 0.24, wx, GROUND_Y + firstH + (totalH - firstH) / 2, frontFaceZ + faceSign * 0.20, mats.woodAccent);
      });
    }

    // 逐層水平石材腰帶、玻璃窗格與陽台欄杆（2F ~ totalFloors）
    for (let f = 2; f <= totalFloors; f++) {
      const y0 = GROUND_Y + firstH + (f - 2) * floorH;
      // 樓層石材水平腰帶
      addBox(parent, w + 0.22, 0.28, d + 0.22, cx, y0 + 0.14, cz, primaryStone);

      for (let i = 0; i < numBays; i++) {
        const bayW = w / numBays;
        const bx = minX + (i + 0.5) * bayW;
        const seed = (f * 11 + i * 7 + Math.round(minX)) % 7;
        const wMat =
          seed === 0 || seed === 3
            ? mats.windowWarmA
            : seed === 5
              ? mats.windowWarmB
              : mats.windowDay;

        // 面向我們的主立面大窗
        addBox(parent, bayW - 0.85, floorH * 0.56, 0.08, bx, y0 + floorH * 0.54, frontFaceZ + faceSign * 0.04, wMat);

        // 奇偶交錯或整齊陽台深灰玻璃欄杆
        if (i === 0 || i === numBays - 1 || (isOpposite14F && i % 2 === 1)) {
          addBox(parent, bayW - 0.55, 1.05, 0.06, bx, y0 + 0.72, frontFaceZ + faceSign * 0.32, mats.balconyGlass);
          addBox(parent, bayW - 0.50, 0.06, 0.10, bx, y0 + 1.25, frontFaceZ + faceSign * 0.32, mats.frameDark);
        }
      }
    }

    // 頂樓女兒牆與屋頂框架屋突
    const roofY = GROUND_Y + totalH;
    addBox(parent, w + 0.3, 1.15, d + 0.3, cx, roofY + 0.58, cz, primaryStone);
    const pH = isOpposite14F ? 4.2 : 4.4;
    const pW = w * 0.68;
    const pD = d * 0.65;
    addBox(parent, pW, 0.52, pD, cx, roofY + pH, cz, primaryStone);
    if (!isOpposite14F) {
      addBox(parent, pW - 0.5, 0.22, pD - 0.5, cx, roofY + pH + 0.28, cz, mats.woodAccent);
    }
    for (let c = -1; c <= 1; c++) {
      const colX = cx + c * (pW * 0.45);
      addBox(parent, 0.55, pH, 0.55, colX, roofY + pH / 2, cz - pD / 2 + 0.3, primaryStone);
      addBox(parent, 0.55, pH, 0.55, colX, roofY + pH / 2, cz + pD / 2 - 0.3, primaryStone);
    }
    addBox(parent, w * 0.32, pH - 0.4, d * 0.42, cx + w * 0.12, roofY + (pH - 0.4) / 2, cz, primaryStone);
  }

  // 東煒玉川 B 棟（地上 11 層＋屋突，位於中庭後方）
  buildTwinTower(lowerAndContextGroup, -6.5, 22.8, 32.2, 46.8, 11, false);

  // =========================================================
  // 4. 對面社區：退縮 15 米 ＋ 地上 14 層住宅大樓（核心 8F 窗外風景！）
  // =========================================================
  // 距離精準驗算：
  // 本戶採光外牆 z = -0.15
  // 本社區退縮 15m -> z = -15.15
  // 光陽街（兩條單行道 10m） -> z = -25.15
  // 對面社區退縮 15m -> z = -40.15（總棟距精準 40.0m！）
  const OPP_FRONT_Z = -40.15;

  // 對面社區 15m 退縮石板廣場＋景觀綠帶（z = -25.15 .. -40.15）
  addBox(lowerAndContextGroup, 90.0, 0.12, 16.0, 6.0, GROUND_Y - 0.02, -33.15, mats.paver);
  addBox(lowerAndContextGroup, 82.0, 0.08, 4.8, 6.0, GROUND_Y + 0.03, -29.2, mats.grass);
  addBox(lowerAndContextGroup, 82.0, 0.08, 4.2, 6.0, GROUND_Y + 0.03, -37.2, mats.grass);

  // 對面社區 15m 退縮帶雙排行道喬木（從 8F 往下俯瞰綠意盎然！）
  for (let ox = -26; ox <= 38; ox += 5.8) {
    addTree(lowerAndContextGroup, ox, -27.2, 1.15, Math.abs(Math.round(ox)) % 3 === 0 ? 'light' : 'green');
    if (Math.abs(ox - 5.5) > 4.2) {
      addTree(lowerAndContextGroup, ox + 1.5, -35.8, 1.05, Math.abs(Math.round(ox)) % 4 === 0 ? 'gold' : 'green');
    }
  }

  // 對面地上 14 層社區雙棟現代大樓（正面外牆 z = -40.15，高度 14F ≈ 45.15m + 4.2m 屋突！）
  // 兩棟之間留 6.5m 視覺開窗透景，讓 8F 看出去既有真實 14F 大樓尺度的安全感，又有藍天白雲延伸！
  buildTwinTower(lowerAndContextGroup, -26.0, 2.5, OPP_FRONT_Z - 15.5, OPP_FRONT_Z, 14, true);
  buildTwinTower(lowerAndContextGroup, 9.0, 37.5, OPP_FRONT_Z - 15.5, OPP_FRONT_Z, 14, true);
  // 對面兩棟之間的 1F 社區大門挑高連廊
  addBox(lowerAndContextGroup, 7.0, 4.4, 8.0, 5.75, GROUND_Y + 2.2, OPP_FRONT_Z - 6.0, mats.oppStone);
  addBox(lowerAndContextGroup, 5.2, 3.2, 0.16, 5.75, GROUND_Y + 1.7, OPP_FRONT_Z - 1.9, mats.lobbyGlass);

  // =========================================================
  // 5. 更遠方都市背景天際線（柔和空氣透視，無地圖邊界感）
  // =========================================================
  const farBuildings = [
    // 光陽街更遠方背景高樓（z = -78 ~ -125）
    { x: -55, z: -85, w: 18, h: 42, d: 14 },
    { x: -20, z: -98, w: 22, h: 52, d: 16 },
    { x: 16, z: -105, w: 20, h: 46, d: 15 },
    { x: 52, z: -88, w: 24, h: 38, d: 16 },
    { x: -62, z: -42, w: 18, h: 36, d: 18 },
    { x: 64, z: -44, w: 20, h: 40, d: 16 },
    // 南側與北側遠景街區
    { x: -52, z: 12, w: 20, h: 34, d: 18 },
    { x: -48, z: 48, w: 22, h: 42, d: 16 },
    { x: 66, z: 8, w: 22, h: 36, d: 18 },
    { x: 64, z: 46, w: 20, h: 44, d: 18 },
    // 重陽公園後方遠景
    { x: -12, z: 98, w: 24, h: 40, d: 16 },
    { x: 26, z: 102, w: 22, h: 48, d: 16 },
  ];

  farBuildings.forEach((b, idx) => {
    addBox(lowerAndContextGroup, b.w, b.h, b.d, b.x, GROUND_Y + b.h / 2, b.z, mats.farBldg);
    for (let f = 2; f < Math.floor(b.h / 3.4); f += 2) {
      if ((f + idx) % 3 === 0) continue;
      const wy = GROUND_Y + f * 3.2;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.72, 0.75), mats.farWinGlow);
      if (b.z < -60) {
        strip.position.set(b.x, wy, b.z + b.d / 2 + 0.08);
      } else if (b.z > 75) {
        strip.rotation.y = Math.PI;
        strip.position.set(b.x, wy, b.z - b.d / 2 - 0.08);
      } else if (b.x < -30) {
        strip.rotation.y = Math.PI / 2;
        strip.position.set(b.x + b.w / 2 + 0.08, wy, b.z);
      } else {
        strip.rotation.y = -Math.PI / 2;
        strip.position.set(b.x - b.w / 2 - 0.08, wy, b.z);
      }
      lowerAndContextGroup.add(strip);
    }
  });

  scene.add(rootGroup);

  return {
    group: rootGroup,
    lowerAndContextGroup,
    sameFloorNeighborGroup,
    upperFloorsGroup,
    a2HighlightGroup,
    /** 依目前視角模式智慧開關外觀各層群組 */
    setViewVisibility(viewMode) {
      if (viewMode === 'plan') {
        rootGroup.visible = false;
        return;
      }
      rootGroup.visible = true;
      lowerAndContextGroup.visible = true;

      if (viewMode === 'orbit') {
        // 3D 上帝剖面：顯示 1~7F 大樓與 8F 高空街景（絕不再像平地平房！），但隱藏 8F 鄰戶與 9~11F 避免遮住室內剖面
        sameFloorNeighborGroup.visible = false;
        upperFloorsGroup.visible = false;
        a2HighlightGroup.visible = false;
      } else if (viewMode === 'exterior') {
        // 建築外觀全景模式：顯示完整 11 層東煒玉川 A/B 棟、對面 14F 大樓，並點亮 A2-8F 本戶高亮框！
        sameFloorNeighborGroup.visible = true;
        upperFloorsGroup.visible = true;
        a2HighlightGroup.visible = true;
      } else {
        // 第一人稱 / 第三人稱：完整顯示 1~11F（開窗有真實 8F 景觀、開玄關門有真實走廊、陽台抬頭見 9~11F！）
        sameFloorNeighborGroup.visible = true;
        upperFloorsGroup.visible = true;
        a2HighlightGroup.visible = false;
      }
    },
    /** 同步白天／夜景／劇院模式的外觀材質與窗光亮度 */
    updateMode(mode) {
      if (mode === 'day') {
        mats.windowDay.emissiveIntensity = 0.06;
        mats.windowWarmA.emissiveIntensity = 0.10;
        mats.windowWarmB.emissiveIntensity = 0.06;
        mats.lobbyGlass.emissiveIntensity = 0.30;
        mats.lampGlow.emissiveIntensity = 0.15;
        mats.farWinGlow.emissiveIntensity = 0.0;
        mats.farBldg.color.setHex(0x8893a0);
        mats.foliageGreen.color.setHex(0x4a6f42);
        mats.foliageLight.color.setHex(0x6b8f48);
        mats.foliageGold.color.setHex(0xb99842);
      } else if (mode === 'warm_night') {
        mats.windowDay.emissiveIntensity = 0.12;
        mats.windowWarmA.emissiveIntensity = 1.65;
        mats.windowWarmB.emissiveIntensity = 1.25;
        mats.lobbyGlass.emissiveIntensity = 1.85;
        mats.lampGlow.emissiveIntensity = 2.4;
        mats.farWinGlow.emissiveIntensity = 1.15;
        mats.farBldg.color.setHex(0x232b38);
        mats.foliageGreen.color.setHex(0x1f3021);
        mats.foliageLight.color.setHex(0x2a3d27);
        mats.foliageGold.color.setHex(0x4f4424);
      } else {
        mats.windowDay.emissiveIntensity = 0.08;
        mats.windowWarmA.emissiveIntensity = 1.05;
        mats.windowWarmB.emissiveIntensity = 0.78;
        mats.lobbyGlass.emissiveIntensity = 1.25;
        mats.lampGlow.emissiveIntensity = 1.65;
        mats.farWinGlow.emissiveIntensity = 0.72;
        mats.farBldg.color.setHex(0x151a24);
        mats.foliageGreen.color.setHex(0x141f16);
        mats.foliageLight.color.setHex(0x1c281c);
        mats.foliageGold.color.setHex(0x362e18);
      }
    },
  };
}
