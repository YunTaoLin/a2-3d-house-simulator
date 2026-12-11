/**
 * human.js — 1:1 身高 (160cm / 40kg) 精緻 Q 版空氣瀏海大波浪捲髮 3D 角色與全身動畫引擎
 *
 * 優化規格（日韓精緻 3D 公仔美學，修正球體 UV 2:1 比例與頭型髮流）：
 * - 精準 1:1 空間身高 1.60 m（40 kg 纖細輕盈嬌小身形，4.7 頭身精緻 Q 版比例）
 * - 髮型：暖深棕及肩大波浪捲髮（自頭頂順貼包覆無斷層）+ 透氣微弧空氣瀏海 + 走路微飄動髮尾
 * - 五官：2048×1024 標準 2:1 等距柱狀投影高解析 Q 臉（零拉扁失真！圓潤星光大眼、
 *   溫柔平眉、無縫雕塑小巧 3D 鼻、蜜桃腮紅、甜美露齒微笑），搭配彎月笑眼眨眼切換
 * - 穿搭：奶油淡鵝黃寬鬆開襟長袖襯衫（微敞開）+ 質感可可棕圓領內搭 +
 *   米白高腰 A 字百褶短裙 + 白短襪與奶白厚底小白鞋
 * - 精緻飾品：鎖骨細鏈圓環吊墜項鍊、右耳雙珠垂墜小耳環、右手腕黑色細髮圈
 */
import * as THREE from 'three';

// =========================================================
// 1. 標準 2:1 高解析 2048×1024 Q 版甜美臉部貼圖（徹底解決球體橫向拉扁！）
// =========================================================
function createQFaceTexture(isBlinking = false) {
  // 球體 UV 水平為 360°、垂直為 180°，使用 2048×1024 可確保赤道附近 1:1 不變形！
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // 白皙溫潤奶油肌基底
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fae2d2');
  bg.addColorStop(0.55, '#fce7d8');
  bg.addColorStop(1, '#f3d4c2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // UV 映射：球體 rotateY(-PI/2) 後，u = 0.5 (x = 1024) 精準指向正面 +Z
  const cx = 1024;

  // 1. 柔嫩蜜桃粉雙頰腮紅（位置配合下移後的眼眶與蘋果肌）
  const drawBlush = (bx, by, rx, ry) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    g.addColorStop(0, 'rgba(246, 145, 142, 0.38)');
    g.addColorStop(0.6, 'rgba(246, 160, 152, 0.16)');
    g.addColorStop(1, 'rgba(246, 160, 152, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawBlush(cx - 146, 624, 74, 42);
  drawBlush(cx + 146, 624, 74, 42);

  // 2. 溫柔自然深棕微平眉（自然露於空氣瀏海下緣）
  const drawBrow = (side) => {
    ctx.save();
    ctx.strokeStyle = '#47332a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + side * 62, 486);
    ctx.quadraticCurveTo(cx + side * 116, 472, cx + side * 172, 488);
    ctx.stroke();
    ctx.restore();
  };
  drawBrow(-1);
  drawBrow(1);

  // 3. 圓潤水汪汪星光大眼（2:1 貼圖上畫真正圓潤大眼，完全不瞇瞇眼！）
  const drawEye = (side) => {
    const ex = cx + side * 116;
    const ey = 556;

    if (isBlinking) {
      ctx.save();
      ctx.strokeStyle = '#251a16';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 48, ey + 10);
      ctx.quadraticCurveTo(ex, ey - 28, ex + 48, ey + 10);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ex + side * 42, ey + 6);
      ctx.lineTo(ex + side * 56, ey - 6);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    // 柔亮眼白輪廓（圓潤大杏仁眼：寬 54、高 44）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 54, 44, side * -0.05, 0, Math.PI * 2);
    ctx.fill();

    // 裁切至眼眶內繪製深邃暖棕黑虹膜
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, 53, 43, side * -0.05, 0, Math.PI * 2);
    ctx.clip();

    // 上眼皮自然微陰影（增加立體深邃感）
    const irisGrad = ctx.createRadialGradient(ex, ey + 12, 6, ex, ey, 40);
    irisGrad.addColorStop(0, '#78503c');
    irisGrad.addColorStop(0.55, '#3b241b');
    irisGrad.addColorStop(1, '#1c120f');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex - side * 2, ey + 2, 37, 0, Math.PI * 2);
    ctx.fill();

    // 中央深瞳仁
    ctx.fillStyle = '#140c0a';
    ctx.beginPath();
    ctx.arc(ex - side * 2, ey + 2, 19, 0, Math.PI * 2);
    ctx.fill();

    // 虹膜下方微暖月牙反光
    ctx.fillStyle = 'rgba(225, 175, 138, 0.42)';
    ctx.beginPath();
    ctx.ellipse(ex - side * 2, ey + 22, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 閃耀眼神大星光 + 次高光
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 13, ey - 13, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(ex + 14, ey + 11, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 精緻上眼線（濃密柔和微翹）
    ctx.strokeStyle = '#1f1613';
    ctx.lineWidth = 11.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 54, ey + 6);
    ctx.quadraticCurveTo(ex, ey - 52, ex + side * 58, ey - 2);
    ctx.stroke();

    // 外眼角俏皮小睫毛
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(ex + side * 47, ey - 14);
    ctx.lineTo(ex + side * 64, ey - 26);
    ctx.moveTo(ex + side * 53, ey - 2);
    ctx.lineTo(ex + side * 68, ey - 10);
    ctx.stroke();

    // 雙眼皮柔和折線
    ctx.strokeStyle = 'rgba(166, 112, 86, 0.44)';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(ex - side * 40, ey - 36);
    ctx.quadraticCurveTo(ex, ey - 62, ex + side * 44, ey - 36);
    ctx.stroke();

    // 可愛淡淡臥蠶線
    ctx.strokeStyle = 'rgba(196, 134, 112, 0.34)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(ex - 30, ey + 50);
    ctx.quadraticCurveTo(ex, ey + 59, ex + 30, ey + 50);
    ctx.stroke();
    ctx.restore();
  };
  drawEye(-1);
  drawEye(1);

  // 4. 柔和立體鼻尖陰影（與無縫雕塑 3D 鼻完全重合，清爽自然！）
  ctx.fillStyle = 'rgba(198, 138, 112, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, 632, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 245, 238, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, 616, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. 甜美燦爛露齒微笑（下移至 y=682..738，徹底告別長下巴！）
  ctx.save();
  ctx.fillStyle = '#d9696a';
  ctx.beginPath();
  ctx.moveTo(cx - 64, 682);
  ctx.quadraticCurveTo(cx, 694, cx + 64, 682);
  ctx.quadraticCurveTo(cx + 50, 738, cx, 742);
  ctx.quadraticCurveTo(cx - 50, 738, cx - 64, 682);
  ctx.closePath();
  ctx.fill();

  // 潔白整齊上排微笑小牙齒
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#fffdf9';
  ctx.beginPath();
  ctx.roundRect(cx - 58, 676, 116, 30, 8);
  ctx.fill();

  ctx.strokeStyle = 'rgba(210, 195, 190, 0.40)';
  ctx.lineWidth = 2.0;
  [-28, -10, 10, 28].forEach((tx) => {
    ctx.beginPath();
    ctx.moveTo(cx + tx, 682);
    ctx.lineTo(cx + tx, 706);
    ctx.stroke();
  });

  // 柔嫩下唇水潤高光
  ctx.fillStyle = 'rgba(255, 224, 222, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, 730, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 珊瑚蜜桃紅柔美唇線
  ctx.strokeStyle = '#d96864';
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 66, 681);
  ctx.quadraticCurveTo(cx, 692, cx + 66, 681);
  ctx.stroke();

  ctx.strokeStyle = '#e27874';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(cx - 55, 692);
  ctx.quadraticCurveTo(cx, 750, cx + 55, 692);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCottonShirtTexture(baseHex, weaveHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = weaveHex;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createPleatSkirtTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, 0, 512, 256);

  const pleats = 16;
  const pw = 512 / pleats;
  for (let i = 0; i < pleats; i++) {
    const x = i * pw;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, '#ded6c8');
    g.addColorStop(0.22, '#f7f3ea');
    g.addColorStop(0.85, '#eee7da');
    g.addColorStop(1, '#d6cebf');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createGlossyHairTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // 溫柔暖深咖啡黑基底
  ctx.fillStyle = '#251c18';
  ctx.fillRect(0, 0, 256, 256);

  // 極細柔順髮絲紋理（降低對比度避免條紋感過重）
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const bright = Math.random() > 0.65;
    ctx.strokeStyle = bright ? 'rgba(104, 82, 70, 0.22)' : 'rgba(18, 13, 11, 0.34)';
    ctx.lineWidth = 0.8 + Math.random() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // 柔和微霧天使光環
  const halo = ctx.createLinearGradient(0, 56, 0, 116);
  halo.addColorStop(0, 'rgba(155, 130, 116, 0)');
  halo.addColorStop(0.5, 'rgba(165, 138, 122, 0.18)');
  halo.addColorStop(1, 'rgba(155, 130, 116, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 56, 256, 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFootContactShadowTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(0,0,0,0.38)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// =========================================================
// 2. 平滑曲線塑形與無縫波浪捲髮工具
// =========================================================
function makeLathePart(points2D, radialSegments, material, scaleX = 1, scaleZ = 1) {
  const pts = points2D.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  if (scaleX !== 1 || scaleZ !== 1) geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 輕盈空氣瀏海單束（從頭頂圓弧順落，尾端自然微彎柔收、不尖銳）
function makeAiryBangStrand(points, baseRadius, hairMat) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tubularSegs = 18;
  const radialSegs = 8;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);

  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    // 頭頂平滑融入、中段扁平服貼、髮尾柔和收細
    const rootEase = THREE.MathUtils.smoothstep(t, 0.0, 0.18) * 0.65 + 0.35;
    const tipTaper = t > 0.62 ? 1.0 - ((t - 0.62) / 0.38) * 0.65 : 1.0;
    const s = rootEase * tipTaper;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center);
      v.x *= s * 1.45;
      v.y *= s;
      v.z *= s * 0.42;
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, hairMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 無縫包覆式大波浪捲髮束（從頭頂內部順著頭骨弧度包覆垂落，徹底消滅太陽穴平頭柱！）
function makeDrapedWavyStrand({
  crownStart, // 藏在頭頂髮冠內的起點
  templePoint, // 貼合頭側/後腦的過渡點
  cheekPoint, // 臉側/耳後開始起波浪的點
  dropLength = 0.28, // 從 cheekPoint 往下垂落的長度
  baseRadius = 0.028,
  waveAmpX = 0.022,
  waveAmpZ = 0.018,
  waveFreq = 1.9,
  phase = 0,
  driftX = 0,
  driftZ = 0,
  hairMat,
}) {
  const pts = [
    new THREE.Vector3(...crownStart),
    new THREE.Vector3(...templePoint),
    new THREE.Vector3(...cheekPoint),
  ];

  // 從 cheekPoint 往下生成自然浪漫的 S 型波浪捲
  const waveSteps = 12;
  for (let i = 1; i <= waveSteps; i++) {
    const t = i / waveSteps;
    const waveMask = THREE.MathUtils.smoothstep(t, 0.0, 0.45);
    const angle = t * Math.PI * 2 * waveFreq + phase;
    const x = cheekPoint[0] + driftX * t + Math.sin(angle) * waveAmpX * waveMask;
    const y = cheekPoint[1] - dropLength * t;
    const z = cheekPoint[2] + driftZ * t + Math.cos(angle) * waveAmpZ * waveMask;
    pts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const tubularSegs = 34;
  const radialSegs = 10;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);

  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    // 頭頂起點收細無縫藏入髮冠，中下段蓬鬆飽滿，髮尾柔和收尖
    const rootFade = THREE.MathUtils.smoothstep(t, 0.0, 0.16) * 0.72 + 0.28;
    const midFluff = 1.0 + Math.sin(Math.max(0, (t - 0.25) / 0.75) * Math.PI) * 0.24;
    const tipTaper = t > 0.80 ? 1.0 - ((t - 0.80) / 0.20) * 0.72 : 1.0;
    const s = rootFade * midFluff * tipTaper;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center);
      v.x *= s;
      v.y *= s;
      v.z *= s * 0.78;
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, hairMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// =========================================================
// 3. 建立 160cm / 40kg 精緻 Q 版空氣瀏海波浪捲髮角色
// =========================================================
export function createDetailedHuman() {
  const root = new THREE.Group();
  root.name = 'ChibiHumanRoot';

  // --- 材質群組 ---
  const faceOpenTex = createQFaceTexture(false);
  const faceBlinkTex = createQFaceTexture(true);
  const yellowShirtTex = createCottonShirtTexture('#f8f0c4', '#dfd195');
  const cocoaTeeTex = createCottonShirtTexture('#8a6e5e', '#6d5447');
  const skirtTex = createPleatSkirtTexture();
  const hairTex = createGlossyHairTexture();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbe2d0,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffcbb8),
  });

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceOpenTex,
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0xffd0be),
  });

  // 柔霧絲滑暖深棕髮質（徹底去除塑膠反光）
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairTex,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0x7c6254),
    side: THREE.DoubleSide,
  });

  const yellowShirtMat = new THREE.MeshPhysicalMaterial({
    map: yellowShirtTex,
    color: 0xffffff,
    roughness: 0.80,
    metalness: 0.0,
    sheen: 0.32,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xfffbe0),
    side: THREE.DoubleSide,
  });

  const cocoaTeeMat = new THREE.MeshPhysicalMaterial({
    map: cocoaTeeTex,
    color: 0xffffff,
    roughness: 0.85,
    sheen: 0.22,
    sheenColor: new THREE.Color(0xb89c8a),
  });

  const skirtMat = new THREE.MeshPhysicalMaterial({
    map: skirtTex,
    color: 0xffffff,
    roughness: 0.82,
    sheen: 0.28,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });

  const safetyShortMat = new THREE.MeshStandardMaterial({
    color: 0xede7dc,
    roughness: 0.88,
  });

  const buttonMat = new THREE.MeshStandardMaterial({
    color: 0xfefbe8,
    roughness: 0.35,
    metalness: 0.08,
  });

  const silverJewelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e8,
    roughness: 0.14,
    metalness: 0.92,
    clearcoat: 1.0,
  });

  const pearlGemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffeef2,
    emissiveIntensity: 0.18,
    roughness: 0.10,
    metalness: 0.12,
    clearcoat: 1.0,
  });

  const hairTieMat = new THREE.MeshStandardMaterial({
    color: 0x1e1c1c,
    roughness: 0.75,
  });

  const sockMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f4,
    roughness: 0.88,
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4ec,
    roughness: 0.56,
  });

  const shoeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe6d7b8,
    roughness: 0.72,
  });

  // 落地接觸陰影圓盤
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.54),
    new THREE.MeshBasicMaterial({
      map: createFootContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.004;
  root.add(shadowPlane);

  // =========================================================
  // 骨盆與高腰米白百褶裙（總高精準 1.60m，站姿骨盆 y = 0.78m）
  // =========================================================
  const STAND_PELVIS_Y = 0.78;
  const pelvis = new THREE.Group();
  pelvis.position.set(0, STAND_PELVIS_Y, 0);
  root.add(pelvis);

  const pelvisCore = makeLathePart(
    [
      [0.01, -0.055],
      [0.092, -0.04],
      [0.112, 0.01],
      [0.104, 0.075],
      [0.088, 0.115],
    ],
    24,
    safetyShortMat,
    1.04,
    0.82
  );
  pelvis.add(pelvisCore);

  const skirtPivot = new THREE.Group();
  pelvis.add(skirtPivot);
  const skirtMesh = makeLathePart(
    [
      [0.172, -0.205],
      [0.156, -0.12],
      [0.132, -0.02],
      [0.108, 0.07],
      [0.095, 0.125],
    ],
    32,
    skirtMat,
    1.04,
    0.88
  );
  skirtPivot.add(skirtMesh);

  const waistband = makeLathePart(
    [
      [0.096, 0.096],
      [0.098, 0.128],
    ],
    28,
    skirtMat,
    1.04,
    0.88
  );
  skirtPivot.add(waistband);

  // =========================================================
  // 纖細上半身：可可棕內搭 + 奶油淡鵝黃開襟長袖襯衫 + 圓環項鍊
  // =========================================================
  const spine = new THREE.Group();
  spine.position.set(0, 0.115, 0);
  pelvis.add(spine);

  const waistTee = makeLathePart(
    [
      [0.090, 0.0],
      [0.088, 0.055],
      [0.095, 0.12],
    ],
    24,
    cocoaTeeMat,
    1.04,
    0.82
  );
  spine.add(waistTee);

  const chest = new THREE.Group();
  chest.position.set(0, 0.115, 0);
  spine.add(chest);

  const chestTee = makeLathePart(
    [
      [0.094, 0.0],
      [0.106, 0.065],
      [0.112, 0.135],
      [0.098, 0.195],
      [0.062, 0.222],
      [0.044, 0.232],
    ],
    28,
    cocoaTeeMat,
    1.12,
    0.76
  );
  chest.add(chestTee);

  const teeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.050, 0.0085, 10, 24), cocoaTeeMat);
  teeCollar.rotation.x = Math.PI / 2 + 0.12;
  teeCollar.position.set(0, 0.225, 0.008);
  chest.add(teeCollar);

  const shirtBackGeo = new THREE.CylinderGeometry(
    0.108,
    0.148,
    0.355,
    24,
    1,
    true,
    Math.PI * 0.16,
    Math.PI * 1.68
  );
  shirtBackGeo.scale(1.16, 1, 0.86);
  const shirtBack = new THREE.Mesh(shirtBackGeo, yellowShirtMat);
  shirtBack.position.set(0, 0.042, -0.004);
  shirtBack.castShadow = true;
  shirtBack.receiveShadow = true;
  chest.add(shirtBack);

  [-1, 1].forEach((side) => {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.34, 0.010), yellowShirtMat);
    placket.position.set(side * 0.068, 0.044, 0.095);
    placket.rotation.y = side * 0.26;
    placket.rotation.z = side * -0.05;
    placket.castShadow = true;
    chest.add(placket);

    const collarLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.048, 0.012), yellowShirtMat);
    collarLeaf.position.set(side * 0.068, 0.214, 0.054);
    collarLeaf.rotation.set(0.32, side * 0.52, side * -0.42);
    collarLeaf.castShadow = true;
    chest.add(collarLeaf);
  });

  [0.14, 0.05, -0.04].forEach((by) => {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 12), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(-0.067, by, 0.102);
    chest.add(btn);
  });

  // 細鍊圓環吊墜項鍊
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.048, 0.222, 0.022),
    new THREE.Vector3(-0.036, 0.185, 0.075),
    new THREE.Vector3(0.0, 0.148, 0.095),
    new THREE.Vector3(0.036, 0.185, 0.075),
    new THREE.Vector3(0.048, 0.222, 0.022),
  ]);
  const chainMesh = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 22, 0.0022, 8, false), silverJewelMat);
  const pendantRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0026, 10, 22), silverJewelMat);
  pendantRing.position.set(0, 0.136, 0.098);
  const pendantSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.0042, 0), pearlGemMat);
  pendantSpark.position.set(0, 0.136, 0.101);
  chest.add(chainMesh, pendantRing, pendantSpark);

  // =========================================================
  // 細緻天鵝頸與甜美 Q 版頭部（無縫雕塑 3D 小鼻 + 精緻圓潤小下巴）
  // =========================================================
  const neck = new THREE.Group();
  neck.position.set(0, 0.225, 0.004);
  chest.add(neck);

  const neckMesh = makeLathePart(
    [
      [0.040, -0.012],
      [0.034, 0.024],
      [0.033, 0.060],
    ],
    18,
    skinMat
  );
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.056, 0.005);
  neck.add(head);

  // 提高細分面數，讓臉頰與無縫小鼻尖曲線絲滑自然
  const headGeo = new THREE.SphereGeometry(0.136, 52, 42);
  headGeo.rotateY(-Math.PI / 2);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);

    // 柔和可愛 Q 版比例（略微收短下巴，告別長蛋臉）
    x *= 0.94;
    y *= 0.96;
    z *= 0.95;

    // 精緻甜美小 V 臉下巴（收窄同時微托高底部，避免長下巴）
    if (y < -0.02) {
      const t = Math.min(1, (-0.02 - y) / 0.11);
      x *= 1.0 - t * 0.22;
      if (z > 0) z += t * 0.006;
    }
    if (y < -0.092) {
      y = -0.092 + (y + 0.092) * 0.68;
    }

    // 蘋果肌微膨潤感
    if (y < 0.0 && y > -0.065 && z > 0.03) {
      x *= 1.035;
    }

    // 直接雕塑無縫立體小鼻尖（徹底告別外掛小白珠！）
    if (z > 0.06) {
      const dx = x / 0.016;
      const dy = (y - (-0.043)) / 0.014;
      const noseBump = Math.exp(-(dx * dx + dy * dy)) * 0.012;
      z += noseBump;
    }

    hp.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.set(0, 0.140, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // 可愛雙耳 + 右耳雙珠垂墜耳環
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), skinMat);
    ear.scale.set(0.45, 1.05, 0.78);
    ear.position.set(side * 0.125, 0.124, -0.004);
    ear.rotation.y = side * 0.2;
    head.add(ear);

    if (side === -1) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 12, 10), silverJewelMat);
      stud.position.set(side * 0.131, 0.106, 0.002);
      const dropWire = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.022, 8), silverJewelMat);
      dropWire.position.set(side * 0.132, 0.092, 0.004);
      const pearl1 = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 12, 10), pearlGemMat);
      pearl1.position.set(side * 0.132, 0.090, 0.004);
      const pearl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 12, 10), pearlGemMat);
      pearl2.position.set(side * 0.133, 0.078, 0.005);
      head.add(stud, dropWire, pearl1, pearl2);
    }
  });

  // =========================================================
  // 全新無縫升級：「透膚空氣瀏海 + 頭頂順落浪漫大波浪捲髮」
  // =========================================================
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.144, 0);
  head.add(hairGroup);

  // 1. 飽滿柔和頂部髮冠（前面自動往髮際線上收，徹底露出額頭肌膚，絕無黑底安全帽！）
  const crownGeo = new THREE.SphereGeometry(0.144, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const cp = crownGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    let x = cp.getX(i);
    let y = cp.getY(i);
    let z = cp.getZ(i);

    x *= 0.99;
    y *= 1.02;
    z *= 1.00;

    // 前額區域 (z > 0.02) 將髮冠邊緣平滑上提至髮際線 (y ≈ 0.068)，讓空氣瀏海透出乾淨額頭！
    if (z > 0.01 && y < 0.085) {
      const frontFactor = THREE.MathUtils.smoothstep(z, 0.01, 0.11);
      const lift = (0.085 - y) * 0.62 * frontFactor;
      y += lift;
      z *= 1.0 - 0.04 * frontFactor;
    }

    cp.setXYZ(i, x, y, z);
  }
  crownGeo.computeVertexNormals();
  const crownMesh = new THREE.Mesh(crownGeo, hairMat);
  crownMesh.position.set(0, 0.004, -0.006);
  crownMesh.castShadow = true;
  hairGroup.add(crownMesh);

  // 2. 透膚柔弧「空氣瀏海」（獨立髮束優雅垂落於眉梢上方，透出額頭超清新！）
  const bangConfigs = [
    // [末端X, 末端Y, 弧度凸起Z, 粗細, 尾端微彎方向]
    [-0.088, 0.002, 0.114, 0.014, -0.008],
    [-0.062, 0.014, 0.128, 0.011, -0.005],
    [-0.036, 0.018, 0.135, 0.010, -0.003],
    [-0.010, 0.015, 0.138, 0.011, 0.002],
    [0.016, 0.020, 0.137, 0.010, 0.003],
    [0.042, 0.016, 0.133, 0.011, 0.004],
    [0.066, 0.012, 0.125, 0.012, 0.006],
    [0.090, 0.000, 0.112, 0.014, 0.008],
  ];

  bangConfigs.forEach(([tipX, tipY, midZ, radius, curlBias]) => {
    const startX = tipX * 0.28;
    hairGroup.add(
      makeAiryBangStrand(
        [
          [startX, 0.136, 0.018],
          [tipX * 0.68, 0.104, midZ * 0.85],
          [tipX * 0.96, 0.056, midZ * 1.04],
          [tipX + curlBias, tipY, midZ * 0.97],
        ],
        radius,
        hairMat
      )
    );
  });

  // 3. 動態柔順「及肩大波浪捲髮」群組（從頭頂無縫順落，隨走路輕盈搖曳！）
  const longHairPivot = new THREE.Group();
  longHairPivot.position.set(0, 0.02, -0.01);
  hairGroup.add(longHairPivot);

  // 臉頰兩側修顏波浪捲（從頭頂分線包覆頭骨垂落至鎖骨胸前，零斷層！）
  [-1, 1].forEach((side) => {
    // 前側貼臉修容捲
    longHairPivot.add(
      makeDrapedWavyStrand({
        crownStart: [side * 0.035, 0.116, 0.028],
        templePoint: [side * 0.116, 0.068, 0.066],
        cheekPoint: [side * 0.134, -0.020, 0.060],
        dropLength: 0.25,
        baseRadius: 0.025,
        waveAmpX: 0.018 * side,
        waveAmpZ: 0.016,
        waveFreq: 1.7,
        phase: side > 0 ? 0.5 : 1.9,
        driftX: side * 0.018,
        driftZ: 0.008,
        hairMat,
      })
    );

    // 側邊豐盈大波浪主捲（右耳 side=-1 略微收在耳後，自然露出雙珠耳環！）
    const earZ = side === -1 ? -0.018 : 0.018;
    longHairPivot.add(
      makeDrapedWavyStrand({
        crownStart: [side * 0.038, 0.118, 0.005],
        templePoint: [side * 0.128, 0.062, earZ + 0.01],
        cheekPoint: [side * 0.146, -0.026, earZ],
        dropLength: 0.29,
        baseRadius: 0.032,
        waveAmpX: 0.026 * side,
        waveAmpZ: 0.022,
        waveFreq: 1.9,
        phase: side > 0 ? 1.4 : 2.8,
        driftX: side * 0.026,
        driftZ: 0.005,
        hairMat,
      })
    );

    // 耳後層次外捲
    longHairPivot.add(
      makeDrapedWavyStrand({
        crownStart: [side * 0.042, 0.116, -0.024],
        templePoint: [side * 0.126, 0.056, -0.046],
        cheekPoint: [side * 0.142, -0.032, -0.054],
        dropLength: 0.30,
        baseRadius: 0.034,
        waveAmpX: 0.024 * side,
        waveAmpZ: 0.022,
        waveFreq: 1.85,
        phase: side > 0 ? 2.5 : 0.7,
        driftX: side * 0.028,
        driftZ: -0.018,
        hairMat,
      })
    );
  });

  // 背後飽滿及肩波浪捲髮群（同樣從頭頂無縫垂落）
  const backStrands = [
    { x: -0.095, z: -0.100, len: 0.29, r: 0.034, ph: 0.3 },
    { x: -0.048, z: -0.122, len: 0.31, r: 0.036, ph: 1.5 },
    { x: 0.0, z: -0.130, len: 0.32, r: 0.037, ph: 2.7 },
    { x: 0.048, z: -0.122, len: 0.31, r: 0.036, ph: 0.9 },
    { x: 0.095, z: -0.100, len: 0.29, r: 0.034, ph: 2.1 },
  ];

  backStrands.forEach((s) => {
    longHairPivot.add(
      makeDrapedWavyStrand({
        crownStart: [s.x * 0.32, 0.114, -0.035],
        templePoint: [s.x * 0.88, 0.052, s.z * 0.88],
        cheekPoint: [s.x, -0.030, s.z],
        dropLength: s.len,
        baseRadius: s.r,
        waveAmpX: 0.020,
        waveAmpZ: 0.020,
        waveFreq: 1.9,
        phase: s.ph,
        driftX: s.x * 0.16,
        driftZ: -0.038,
        hairMat,
      })
    );
  });

  // =========================================================
  // 纖細雙臂：淡鵝黃微寬鬆長袖 + 纖細手腕 + 黑髮圈
  // =========================================================
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.146, 0.182, -0.002);
    chest.add(shoulder);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 14), yellowShirtMat);
    cap.scale.set(0.95, 1.02, 0.96);
    cap.castShadow = true;
    shoulder.add(cap);

    const upperSleeve = makeLathePart(
      [
        [0.036, -0.21],
        [0.041, -0.12],
        [0.044, -0.03],
        [0.043, 0.0],
      ],
      16,
      yellowShirtMat
    );
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), yellowShirtMat);
    elbow.add(elbowCap);

    const lowerSleeve = makeLathePart(
      [
        [0.036, -0.145],
        [0.039, -0.075],
        [0.036, 0.0],
      ],
      16,
      yellowShirtMat
    );
    elbow.add(lowerSleeve);

    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0065, 8, 18), yellowShirtMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.y = -0.142;
    elbow.add(sleeveCuff);

    const wristSkin = makeLathePart(
      [
        [0.019, -0.205],
        [0.022, -0.168],
        [0.025, -0.138],
      ],
      14,
      skinMat
    );
    elbow.add(wristSkin);

    if (side === -1) {
      const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0036, 8, 20), hairTieMat);
      hairTie.rotation.x = Math.PI / 2 + 0.14;
      hairTie.position.y = -0.184;
      elbow.add(hairTie);
    }

    const hand = new THREE.Group();
    hand.position.set(0, -0.208, 0);
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 12), skinMat);
    palm.scale.set(0.68, 1.18, 0.92);
    palm.position.set(0, -0.030, 0.004);
    palm.castShadow = true;
    hand.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, 0.018, 6, 10), skinMat);
    thumb.position.set(-side * 0.012, -0.026, 0.022);
    thumb.rotation.x = 0.45;
    thumb.rotation.z = -side * 0.35;
    hand.add(thumb);

    return { shoulder, elbow, hand };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // =========================================================
  // 纖細雙腿、白短襪與奶白厚底小白鞋
  // =========================================================
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.068, -0.02, 0);
    pelvis.add(hip);

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), safetyShortMat);
    hip.add(hipBall);

    const thighMesh = makeLathePart(
      [
        [0.039, -0.35],
        [0.045, -0.22],
        [0.052, -0.08],
        [0.053, 0.0],
      ],
      18,
      skinMat
    );
    hip.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.35, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), skinMat);
    knee.add(kneeCap);

    const shinMesh = makeLathePart(
      [
        [0.027, -0.35],
        [0.033, -0.24],
        [0.040, -0.12],
        [0.038, 0.0],
      ],
      18,
      skinMat
    );
    knee.add(shinMesh);

    const sock = makeLathePart(
      [
        [0.030, -0.352],
        [0.031, -0.275],
        [0.033, -0.255],
      ],
      16,
      sockMat
    );
    knee.add(sock);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.35, 0);
    knee.add(ankle);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.06, 0);
    ankle.add(shoeGroup);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.115, 8, 16), sockMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.02, 1.0, 0.36);
    sole.position.set(0, 0.016, 0.036);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.095, 8, 16), shoeUpperMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(0.96, 1.0, 0.72);
    upper.position.set(0, 0.042, 0.032);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const toeTrim = new THREE.Mesh(new THREE.SphereGeometry(0.037, 14, 10), shoeTrimMat);
    toeTrim.scale.set(0.94, 0.56, 1.08);
    toeTrim.position.set(0, 0.035, 0.088);
    shoeGroup.add(toeTrim);

    return { hip, knee, ankle };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // =========================================================
  // 4. 靈動 Q 版動畫狀態與平滑姿態混合引擎
  // =========================================================
  const animState = {
    mode: 'idle',
    sitStyle: 'sofa',
    seatHeight: 0.44,
    walkPhase: 0,
    moveSpeed: 0,
    reachTimer: 0,
    reachDuration: 0.85,
    reachHeight: 1.02,
    reachBothHands: false,
    blinkTimer: 2.6,
    blinkHold: 0,
    isBlinkingNow: false,
    lookYaw: 0,
    lookPitch: 0,
    targetLookYaw: 0,
    targetLookPitch: 0,
    idleLookTimer: 2.0,
  };

  function damp(cur, target, lambda, dt) {
    return THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * dt));
  }

  function dampRot(obj, rx, ry, rz, lambda, dt) {
    obj.rotation.x = damp(obj.rotation.x, rx, lambda, dt);
    obj.rotation.y = damp(obj.rotation.y, ry, lambda, dt);
    obj.rotation.z = damp(obj.rotation.z, rz, lambda, dt);
  }

  function triggerReach(targetWorldY = 1.02, duration = 0.85, bothHands = false) {
    animState.reachHeight = THREE.MathUtils.clamp(targetWorldY, 0.55, 1.65);
    animState.reachDuration = duration;
    animState.reachTimer = duration;
    animState.reachBothHands = bothHands;
  }

  function applyStyleOutfit(styleId) {
    if (styleId === 'luxury') {
      yellowShirtMat.sheenColor.set(0xfff5d4);
    } else if (styleId === 'japandi') {
      yellowShirtMat.sheenColor.set(0xfbf6e4);
    } else {
      yellowShirtMat.sheenColor.set(0xfffbe0);
    }
  }

  function setLookTarget(yawRad, pitchRad = 0) {
    animState.targetLookYaw = THREE.MathUtils.clamp(yawRad, -0.72, 0.72);
    animState.targetLookPitch = THREE.MathUtils.clamp(pitchRad, -0.32, 0.32);
  }

  function update(dt, elapsed) {
    if (animState.blinkHold > 0) {
      animState.blinkHold -= dt;
      if (animState.blinkHold <= 0 && animState.isBlinkingNow) {
        animState.isBlinkingNow = false;
        faceMat.map = faceOpenTex;
        faceMat.needsUpdate = true;
        animState.blinkTimer = 2.4 + Math.random() * 3.4;
      }
    } else {
      animState.blinkTimer -= dt;
      if (animState.blinkTimer <= 0) {
        animState.isBlinkingNow = true;
        animState.blinkHold = 0.14;
        faceMat.map = faceBlinkTex;
        faceMat.needsUpdate = true;
      }
    }

    if (animState.mode === 'idle' || animState.mode === 'sit') {
      animState.idleLookTimer -= dt;
      if (animState.idleLookTimer <= 0) {
        animState.idleLookTimer = 2.0 + Math.random() * 2.8;
        if (animState.mode === 'sit' && animState.sitStyle === 'sofa') {
          animState.targetLookYaw = (Math.random() - 0.5) * 0.24;
          animState.targetLookPitch = (Math.random() - 0.5) * 0.08;
        } else {
          animState.targetLookYaw = (Math.random() - 0.5) * 0.50;
          animState.targetLookPitch = (Math.random() - 0.5) * 0.12;
        }
      }
    } else if (animState.mode === 'walk') {
      animState.targetLookYaw = 0;
      animState.targetLookPitch = 0;
    }

    animState.lookYaw = damp(animState.lookYaw, animState.targetLookYaw, 5.5, dt);
    animState.lookPitch = damp(animState.lookPitch, animState.targetLookPitch, 5.5, dt);

    const breath = Math.sin(elapsed * 2.2);
    const lambda = 11.5;

    let pelvY = STAND_PELVIS_Y;
    let pelvZ = 0;
    let pelvRotX = 0;
    let pelvRotY = 0;
    let pelvRotZ = 0;

    let spineRotX = 0.02 + breath * 0.012;
    let spineRotY = 0;
    let chestRotX = breath * 0.012;
    let chestRotY = 0;
    let headTiltZ = Math.sin(elapsed * 0.85) * 0.045;
    let skirtRotX = 0;

    let lHipX = 0, lHipZ = 0.03;
    let rHipX = 0, rHipZ = -0.03;
    let lKneeX = 0.02, rKneeX = 0.02;
    let lAnkleX = -0.01, rAnkleX = -0.01;

    let lShX = 0.04, lShZ = 0.13;
    let rShX = 0.04, rShZ = -0.13;
    let lElbX = -0.18, rElbX = -0.18;

    let hairSwayX = 0;
    let hairSwayZ = 0;

    if (animState.mode === 'walk' && animState.moveSpeed > 0.04) {
      const spd = animState.moveSpeed;
      const runFactor = THREE.MathUtils.clamp((spd - 1.5) / 1.3, 0, 1);
      const strideFreq = 3.55 + runFactor * 0.6;
      animState.walkPhase += spd * dt * strideFreq;

      const ph = animState.walkPhase;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const amp = THREE.MathUtils.clamp(spd / 1.3, 0.35, 1.28);

      pelvY = STAND_PELVIS_Y - 0.014 + Math.abs(c) * (0.026 + runFactor * 0.018);
      pelvRotX = 0.04 + runFactor * 0.08;
      pelvRotY = s * 0.08 * amp;
      pelvRotZ = -s * 0.035 * amp;

      spineRotY = -s * 0.06 * amp;
      chestRotY = -s * 0.08 * amp;
      headTiltZ = s * 0.04 * amp;

      const legAmp = (0.46 + runFactor * 0.22) * Math.min(amp, 1.12);
      lHipX = -s * legAmp;
      rHipX = s * legAmp;
      lHipZ = 0.02;
      rHipZ = -0.02;

      lKneeX = Math.max(0.03, (c > 0 ? c : 0.1 * Math.abs(c)) * (0.68 + runFactor * 0.32) * amp);
      rKneeX = Math.max(0.03, (-c > 0 ? -c : 0.1 * Math.abs(c)) * (0.68 + runFactor * 0.32) * amp);

      lAnkleX = s * 0.14 - lKneeX * 0.25;
      rAnkleX = -s * 0.14 - rKneeX * 0.25;

      const armAmp = (0.40 + runFactor * 0.25) * Math.min(amp, 1.12);
      lShX = s * armAmp;
      rShX = -s * armAmp;
      lShZ = 0.14;
      rShZ = -0.14;
      lElbX = -0.26 - runFactor * 0.50 - Math.max(0, -s) * 0.24;
      rElbX = -0.26 - runFactor * 0.50 - Math.max(0, s) * 0.24;

      hairSwayX = 0.08 + runFactor * 0.12 + Math.abs(c) * 0.04;
      hairSwayZ = -s * 0.065 * amp;
    } else if (animState.mode === 'crouch') {
      pelvY = 0.54;
      pelvZ = -0.04;
      pelvRotX = 0.16;
      spineRotX = 0.14;
      skirtRotX = -0.22;

      lHipX = -1.05;
      rHipX = -1.00;
      lHipZ = 0.07;
      rHipZ = -0.07;
      lKneeX = 1.62;
      rKneeX = 1.56;
      lAnkleX = -0.58;
      rAnkleX = -0.58;

      lShX = -0.32;
      rShX = -0.32;
      lShZ = 0.16;
      rShZ = -0.16;
      lElbX = -0.68;
      rElbX = -0.68;
    } else if (animState.mode === 'sit') {
      pelvY = animState.seatHeight + 0.045;
      pelvZ = -0.05;
      skirtRotX = -0.56;

      if (animState.sitStyle === 'sofa') {
        pelvRotX = -0.06;
        spineRotX = -0.06 + breath * 0.01;
        lHipX = -1.46;
        rHipX = -1.46;
        lHipZ = 0.04;
        rHipZ = -0.04;
        lKneeX = 1.44;
        rKneeX = 1.44;
        lShX = -0.34;
        rShX = -0.34;
        lShZ = 0.14;
        rShZ = -0.14;
        lElbX = -0.82;
        rElbX = -0.82;
      } else if (animState.sitStyle === 'bed') {
        pelvRotX = 0.02;
        spineRotX = 0.04 + breath * 0.01;
        lHipX = -1.44;
        rHipX = -1.44;
        lHipZ = 0.04;
        rHipZ = -0.04;
        lKneeX = 1.42;
        rKneeX = 1.42;
        lShX = 0.06;
        rShX = 0.06;
        lShZ = 0.24;
        rShZ = -0.24;
        lElbX = -0.28;
        rElbX = -0.28;
      } else {
        pelvRotX = 0.02;
        spineRotX = 0.06;
        lHipX = -1.50;
        rHipX = -1.50;
        lKneeX = 1.50;
        rKneeX = 1.50;
        lShX = -0.50;
        rShX = -0.50;
        lShZ = 0.14;
        rShZ = -0.14;
        lElbX = -1.02;
        rElbX = -1.02;
      }
    } else if (animState.mode === 'cook') {
      const stir = Math.sin(elapsed * 4.5);
      const stir2 = Math.cos(elapsed * 4.5);
      pelvY = STAND_PELVIS_Y;
      spineRotX = 0.08;
      chestRotY = stir * 0.06;
      lShX = -0.66 + stir * 0.06;
      rShX = -0.78 + stir2 * 0.12;
      lShZ = 0.14;
      rShZ = -0.12 + stir * 0.08;
      lElbX = -0.92;
      rElbX = -0.84 + stir2 * 0.14;
    } else if (animState.mode === 'wash') {
      const rub = Math.sin(elapsed * 7.5);
      pelvY = STAND_PELVIS_Y - 0.012;
      spineRotX = 0.12;
      lShX = -0.80;
      rShX = -0.80;
      lShZ = -0.10 + rub * 0.04;
      rShZ = 0.10 + rub * 0.04;
      lElbX = -0.86 + rub * 0.08;
      rElbX = -0.86 - rub * 0.08;
    } else if (animState.mode === 'type') {
      const tap = Math.sin(elapsed * 11);
      pelvY = animState.seatHeight + 0.045;
      pelvZ = -0.04;
      skirtRotX = -0.56;
      spineRotX = 0.08;
      lHipX = -1.50;
      rHipX = -1.50;
      lKneeX = 1.50;
      rKneeX = 1.50;
      lShX = -0.68;
      rShX = -0.68;
      lShZ = 0.08;
      rShZ = -0.08;
      lElbX = -1.05 + tap * 0.04;
      rElbX = -1.05 - tap * 0.04;
    } else {
      const sway = Math.sin(elapsed * 1.0);
      pelvY = STAND_PELVIS_Y + breath * 0.004;
      pelvRotZ = sway * 0.016;
      lShX = 0.04 + breath * 0.012;
      rShX = 0.04 + breath * 0.012;
      lShZ = 0.14 + breath * 0.014;
      rShZ = -0.14 - breath * 0.014;
      lElbX = -0.20;
      rElbX = -0.20;
      hairSwayZ = sway * 0.018;
    }

    if (animState.reachTimer > 0) {
      animState.reachTimer = Math.max(0, animState.reachTimer - dt);
      const u = 1 - animState.reachTimer / animState.reachDuration;
      const w = Math.sin(u * Math.PI);
      const heightRatio = THREE.MathUtils.clamp((animState.reachHeight - 0.55) / 1.10, 0, 1);
      const targetArmPitch = THREE.MathUtils.lerp(-0.55, -1.75, heightRatio);

      rShX = THREE.MathUtils.lerp(rShX, targetArmPitch, w);
      rShZ = THREE.MathUtils.lerp(rShZ, -0.08, w);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.30, w);
      chestRotY = THREE.MathUtils.lerp(chestRotY, 0.16, w);

      if (animState.reachBothHands) {
        lShX = THREE.MathUtils.lerp(lShX, targetArmPitch * 0.92, w);
        lShZ = THREE.MathUtils.lerp(lShZ, 0.08, w);
        lElbX = THREE.MathUtils.lerp(lElbX, -0.35, w);
      }
    }

    pelvis.position.y = damp(pelvis.position.y, pelvY, lambda, dt);
    pelvis.position.z = damp(pelvis.position.z, pelvZ, lambda, dt);
    dampRot(pelvis, pelvRotX, pelvRotY, pelvRotZ, lambda, dt);

    skirtPivot.rotation.x = damp(skirtPivot.rotation.x, skirtRotX, 10, dt);

    dampRot(spine, spineRotX, spineRotY, 0, lambda, dt);
    dampRot(chest, chestRotX, chestRotY, 0, lambda, dt);

    const extraHeadPitch =
      animState.mode === 'wash' || animState.mode === 'cook'
        ? 0.24
        : animState.mode === 'type'
        ? 0.18
        : 0;
    dampRot(neck, extraHeadPitch * 0.35, animState.lookYaw * 0.35, headTiltZ * 0.35, 7, dt);
    dampRot(head, animState.lookPitch + extraHeadPitch * 0.65, animState.lookYaw * 0.65, headTiltZ * 0.65, 7, dt);

    dampRot(longHairPivot, hairSwayX, 0, hairSwayZ, 8.5, dt);

    dampRot(leftLeg.hip, lHipX, 0, lHipZ, lambda, dt);
    dampRot(rightLeg.hip, rHipX, 0, rHipZ, lambda, dt);
    dampRot(leftLeg.knee, lKneeX, 0, 0, lambda, dt);
    dampRot(rightLeg.knee, rKneeX, 0, 0, lambda, dt);
    dampRot(leftLeg.ankle, lAnkleX, 0, 0, lambda, dt);
    dampRot(rightLeg.ankle, rAnkleX, 0, 0, lambda, dt);

    dampRot(leftArm.shoulder, lShX, 0, lShZ, lambda, dt);
    dampRot(rightArm.shoulder, rShX, 0, rShZ, lambda, dt);
    dampRot(leftArm.elbow, lElbX, 0, 0, lambda, dt);
    dampRot(rightArm.elbow, rElbX, 0, 0, lambda, dt);

    const shScale = animState.mode === 'sit' || animState.mode === 'type' ? 0.72 : 1.0;
    shadowPlane.scale.setScalar(damp(shadowPlane.scale.x, shScale, 8, dt));
  }

  return {
    root,
    animState,
    bones: { pelvis, spine, chest, neck, head, leftArm, rightArm, leftLeg, rightLeg, longHairPivot },
    triggerReach,
    applyStyleOutfit,
    setLookTarget,
    update,
  };
}
