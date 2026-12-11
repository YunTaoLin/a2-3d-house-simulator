/**
 * environment.js — 2026 建築級環境光照與窗外景觀系統
 * 1. 透過 PMREMGenerator 即時烘焙高動態範圍（HDR）建築室內外環境貼圖（零外部 HDR 檔案依賴）
 * 2. 程序化物理大氣天空穹頂（隨 06:00~18:00 日照時間與白天/夜景/劇院模式無縫變色）
 * 3. 窗外遠景高樓建築天際線與柔霧層次綠樹冠（不遮擋室內陽光，從大窗看出去極具真實高樓感）
 */
import * as THREE from 'three';

/**
 * 烘焙高質感建築室內攝影棚 HDR 環境貼圖（取代死黑默認反射）
 * 包含明亮天空頂光、北側大窗高強度柔光面板、溫潤室內四壁漫反射與地板暖色反彈光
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

  // 地板暖木反彈色（讓鍍鉻金屬與大理石下半部反射出真實室內暖色）
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({
      color: isCinema ? 0x14100d : isNight ? 0x3b2c1f : 0x8f7c66,
    })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -6.9;
  envScene.add(floorBounce);

  // 高亮度模擬天窗／北側大片窗光面（HDR 超過 1.0 亮度，產生銳利優雅的物理高光！）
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

  // 西側陽台柔和散射天光面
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

  // 室內暖色間接天花光條（讓鏡子、水龍頭、大理石在白天與夜晚都有立體條狀高光）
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

  // 模擬柔和太陽高光點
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
 * 程序化大氣天空穹頂（Shader 漸層＋太陽散射光暈）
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

  const dome = new THREE.Mesh(new THREE.SphereGeometry(68, 32, 20), skyMat);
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
          0.32 + golden * 0.14,
          0.52 + golden * 0.02,
          0.80 - golden * 0.24
        );
        uniforms.uHorizonColor.value.setRGB(
          0.86 + golden * 0.12,
          0.89 - golden * 0.12,
          0.95 - golden * 0.32
        );
        uniforms.uBottomColor.value.setRGB(0.54, 0.56, 0.58);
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

/**
 * 窗外現代城市遠景建築群與柔和綠意樹梢（提升大窗外視線景深與高樓感）
 * 所有遠景物體皆位於建築外圍 14m~38m，並設 castShadow = false 絕不阻擋室內陽光！
 */
export function buildExteriorBackdrop(scene) {
  const group = new THREE.Group();

  // 遠方地坪（柔和都市底景，比單調灰面更具層次）
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b4046,
    roughness: 0.94,
    metalness: 0.02,
  });
  const outerGround = new THREE.Mesh(new THREE.CircleGeometry(65, 48), groundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(4.1, -0.07, 3.0);
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // 建案外圍石材基座平台（讓上帝剖面視角看起來像精品建築模型展台！）
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.78,
    metalness: 0.08,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 8.2), plinthMat);
  plinth.position.set(4.08, -0.11, 2.75);
  plinth.receiveShadow = true;
  group.add(plinth);

  // 建築窗外發光城市剪影（遠景高樓 + 暖色小窗燈光，夜晚超美！）
  const bldgMat = new THREE.MeshStandardMaterial({
    color: 0x5c6673,
    roughness: 0.82,
    metalness: 0.12,
  });
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3a424d,
    emissive: 0xffd79e,
    emissiveIntensity: 0.0,
    roughness: 0.4,
  });

  const buildings = [
    // 北側大窗正對面遠景（距離 z = -22 ~ -36，低於太陽照射高度不遮光）
    { x: -14, z: -26, w: 6.5, h: 15, d: 6 },
    { x: -5, z: -31, w: 7.5, h: 21, d: 7 },
    { x: 5.5, z: -34, w: 8.0, h: 17, d: 7 },
    { x: 16, z: -29, w: 7.0, h: 23, d: 6.5 },
    { x: 25, z: -24, w: 6.5, h: 14, d: 6 },
    // 西側陽台天井遠景
    { x: -24, z: -12, w: 6.5, h: 18, d: 8 },
    { x: -26, z: 3, w: 7.0, h: 14, d: 9 },
    { x: -21, z: 16, w: 6.5, h: 16, d: 7 },
    // 東側遠景
    { x: 28, z: -6, w: 7.5, h: 19, d: 8 },
    { x: 30, z: 10, w: 7.0, h: 15, d: 8 },
  ];

  buildings.forEach((b, idx) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bldgMat);
    mesh.position.set(b.x, b.h / 2 - 4.0, b.z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);

    // 夜間遠景暖光窗格條帶
    for (let f = 1; f < Math.floor(b.h / 2.2); f++) {
      if ((f + idx) % 3 === 0) continue;
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(b.w * 0.72, 0.42),
        winGlowMat
      );
      strip.position.set(b.x, f * 2.1 - 2.6, b.z + b.d / 2 + 0.04);
      if (b.x < -15) {
        strip.rotation.y = Math.PI / 2;
        strip.position.set(b.x + b.w / 2 + 0.04, f * 2.1 - 2.6, b.z);
      } else if (b.x > 22) {
        strip.rotation.y = -Math.PI / 2;
        strip.position.set(b.x - b.w / 2 - 0.04, f * 2.1 - 2.6, b.z);
      }
      group.add(strip);
    }
  });

  // 北側中景綠意樹冠（從客廳與主臥大窗望出去有盎然綠景！）
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x4b6a48,
    roughness: 0.88,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4a3a,
    roughness: 0.92,
  });
  const trees = [
    [-4.2, -9.5, 1.3],
    [1.2, -11.8, 1.55],
    [7.8, -10.6, 1.4],
    [12.5, -12.0, 1.25],
    [-8.5, -4.5, 1.35],
    [-9.5, 3.2, 1.2],
  ];
  trees.forEach(([tx, tz, sc]) => {
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, -0.07, tz);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 2.2 * sc, 8),
      trunkMat
    );
    trunk.position.y = 1.1 * sc;
    tGrp.add(trunk);

    [
      [0, 2.7 * sc, 0, 1.15 * sc],
      [0.65 * sc, 2.35 * sc, 0.3 * sc, 0.85 * sc],
      [-0.6 * sc, 2.4 * sc, -0.25 * sc, 0.9 * sc],
    ].forEach(([cx, cy, cz, cr]) => {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), foliageMat);
      crown.position.set(cx, cy, cz);
      crown.scale.set(1.15, 0.88, 1.1);
      tGrp.add(crown);
    });
    group.add(tGrp);
  });

  scene.add(group);

  return {
    group,
    updateMode(mode) {
      if (mode === 'day') {
        winGlowMat.emissiveIntensity = 0.0;
        bldgMat.color.setHex(0x7c8693);
        foliageMat.color.setHex(0x4c6b48);
      } else if (mode === 'warm_night') {
        winGlowMat.emissiveIntensity = 1.15;
        bldgMat.color.setHex(0x202733);
        foliageMat.color.setHex(0x1f2d21);
      } else {
        winGlowMat.emissiveIntensity = 0.7;
        bldgMat.color.setHex(0x141821);
        foliageMat.color.setHex(0x141e16);
      }
    },
  };
}
