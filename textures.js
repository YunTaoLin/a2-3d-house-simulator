/**
 * textures.js — HTML5 Canvas 程序化 PBR 材質工廠
 * 零外部貼圖 URL 依賴，避免 404 破圖。
 * 風格：現代溫潤原木極簡風（淺橡木地板、米白牆面、暖灰衛浴磁磚、亞麻布料與動態電視畫面）
 */
import * as THREE from 'three';

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isSRGB) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * 淺橡木地板拼紋（含色彩貼圖與微凹凸貼圖）
 */
export function createOakFloorTextures(repeatX = 3, repeatY = 3) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#d9c3a3';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const plankCols = 4;
  const plankRows = 4;
  const pw = size / plankCols;
  const ph = size / plankRows;

  // 固定種子偽隨機確保質感自然一致
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let col = 0; col < plankCols; col++) {
    const offset = (col % 2) * (ph * 0.5);
    for (let row = -1; row <= plankRows; row++) {
      const x = col * pw;
      const y = row * ph + offset;

      // 溫潤淺橡木自然色差
      const baseR = 216 + Math.floor((rand() - 0.5) * 18);
      const baseG = 191 + Math.floor((rand() - 0.5) * 16);
      const baseB = 156 + Math.floor((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(x, y, pw, ph);

      const bumpBase = 132 + Math.floor((rand() - 0.5) * 18);
      bctx.fillStyle = `rgb(${bumpBase},${bumpBase},${bumpBase})`;
      bctx.fillRect(x, y, pw, ph);

      // 細緻縱向木紋纖維
      for (let g = 0; g < 26; g++) {
        const gx = x + rand() * pw;
        const alpha = 0.04 + rand() * 0.07;
        const dark = rand() > 0.35;
        ctx.strokeStyle = dark
          ? `rgba(138, 104, 68, ${alpha})`
          : `rgba(246, 232, 208, ${alpha})`;
        ctx.lineWidth = 0.8 + rand() * 1.8;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.bezierCurveTo(
          gx + (rand() - 0.5) * 6,
          y + ph * 0.33,
          gx + (rand() - 0.5) * 6,
          y + ph * 0.66,
          gx + (rand() - 0.5) * 4,
          y + ph
        );
        ctx.stroke();

        bctx.strokeStyle = `rgba(105, 105, 105, ${alpha * 1.2})`;
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(gx, y);
        bctx.lineTo(gx, y + ph);
        bctx.stroke();
      }

      // 木板微拼縫
      ctx.strokeStyle = 'rgba(115, 88, 60, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);

      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 2;
      bctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);
    }
  }

  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, false),
  };
}

/**
 * 現代極簡溫潤米白牆面（微顆粒塗料質感）
 */
export function createWallTextures(repeatX = 2, repeatY = 2) {
  const size = 256;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#f3eee6';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  let seed = 109;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = (rand() - 0.5) * 10;
    const r = Math.min(255, Math.max(0, 243 + d));
    const g = Math.min(255, Math.max(0, 238 + d));
    const b = Math.min(255, Math.max(0, 230 + d));
    ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},0.45)`;
    ctx.fillRect(x, y, 2, 2);

    const bv = (128 + d * 2.2) | 0;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, false),
  };
}

/**
 * 暖灰衛浴霧面石紋磁磚（適用主衛浴／次衛浴地面與壁面）
 */
export function createBathTileTextures(repeatX = 3, repeatY = 2) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#d4d0c8';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const tw = size / cols;
  const th = size / rows;

  let seed = 77;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tw;
      const y = r * th;
      const v = Math.floor((rand() - 0.5) * 10);
      ctx.fillStyle = `rgb(${208 + v},${204 + v},${197 + v})`;
      ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);

      // 細微天然萊姆石紋理
      for (let k = 0; k < 20; k++) {
        ctx.fillStyle = `rgba(165, 160, 152, ${0.04 + rand() * 0.05})`;
        ctx.beginPath();
        ctx.ellipse(
          x + rand() * tw,
          y + rand() * th,
          8 + rand() * 24,
          2 + rand() * 6,
          rand() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // 磁磚填縫
      ctx.strokeStyle = '#b4afa6';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, tw - 3, th - 3);

      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 4;
      bctx.strokeRect(x + 1.5, y + 1.5, tw - 3, th - 3);
    }
  }

  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, false),
  };
}

/**
 * 工作陽台防滑石英磚
 */
export function createBalconyTileTextures(repeatX = 3, repeatY = 2) {
  const size = 256;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#c8c5be';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#858585';
  bctx.fillRect(0, 0, size, size);

  let seed = 231;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const shade = 175 + Math.floor(rand() * 45);
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 6},0.5)`;
    ctx.fillRect(x, y, 2, 2);

    const b = 100 + Math.floor(rand() * 55);
    bctx.fillStyle = `rgb(${b},${b},${b})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // 30x30 cm 防滑磚格線
  const step = size / 2;
  ctx.strokeStyle = '#99958e';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 4;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i * step, 0);
    bctx.lineTo(i * step, size);
    bctx.moveTo(0, i * step);
    bctx.lineTo(size, i * step);
    bctx.stroke();
  }

  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, false),
  };
}

/**
 * 家具原木紋理（可選 'light' 淺橡木或 'warm' 暖胡桃木）
 */
export function createWoodFurnitureTexture(tone = 'light') {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  const base = tone === 'warm' ? [176, 134, 94] : [208, 174, 134];
  ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ctx.fillRect(0, 0, size, size);

  let seed = tone === 'warm' ? 501 : 307;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 65; i++) {
    const y = rand() * size;
    const alpha = 0.05 + rand() * 0.08;
    ctx.strokeStyle =
      rand() > 0.4
        ? `rgba(105, 72, 42, ${alpha})`
        : `rgba(245, 224, 196, ${alpha})`;
    ctx.lineWidth = 1 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33,
      y + (rand() - 0.5) * 10,
      size * 0.66,
      y + (rand() - 0.5) * 10,
      size,
      y + (rand() - 0.5) * 6
    );
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1, true);
}

/**
 * 亞麻布料編織紋理（適用沙發、床品、地毯）
 */
export function createFabricTexture(baseHex = '#dfd7c8', repeat = 4) {
  const size = 128;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, 0, 2, size);
  }

  return finalizeTexture(canvas, repeat, repeat, true);
}

/**
 * 人造石檯面紋理（廚房流理台、衛浴檯面）
 */
export function createQuartzTexture() {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2f0ec';
  ctx.fillRect(0, 0, size, size);

  let seed = 888;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 600; i++) {
    const shade = 195 + Math.floor(rand() * 45);
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 5},0.35)`;
    ctx.fillRect(rand() * size, rand() * size, 1.5 + rand() * 2, 1.5 + rand() * 2);
  }
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = 'rgba(180, 175, 168, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rand() * size, rand() * size);
    ctx.quadraticCurveTo(rand() * size, rand() * size, rand() * size, rand() * size);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 2, 1, true);
}

/**
 * 動態電視畫面管理器（支援開機動態風景／建築影片、待機黑鏡面）
 */
export function createDynamicTVScreen() {
  const canvas = createCanvas(640, 360);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let isOn = true;
  let currentInches = 55;

  function render(timeSec) {
    if (!isOn) {
      const g = ctx.createLinearGradient(0, 0, 640, 360);
      g.addColorStop(0, '#14171c');
      g.addColorStop(0.5, '#0b0d10');
      g.addColorStop(1, '#171b22');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 640, 360);

      // 微弱反光斜條
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.beginPath();
      ctx.moveTo(120, 0);
      ctx.lineTo(240, 0);
      ctx.lineTo(80, 360);
      ctx.lineTo(-40, 360);
      ctx.closePath();
      ctx.fill();

      // 紅點待機燈
      ctx.fillStyle = '#c83e3e';
      ctx.beginPath();
      ctx.arc(618, 344, 3.5, 0, Math.PI * 2);
      ctx.fill();
      texture.needsUpdate = true;
      return;
    }

    // 動態黃昏海岸／極簡建築美學畫面
    const shift = Math.sin(timeSec * 0.35) * 0.5 + 0.5;
    const sky = ctx.createLinearGradient(0, 0, 0, 230);
    sky.addColorStop(0, `rgb(${28 + shift * 24}, ${56 + shift * 32}, ${96 + shift * 38})`);
    sky.addColorStop(0.6, `rgb(${180 + shift * 40}, ${132 + shift * 32}, ${105 + shift * 20})`);
    sky.addColorStop(1, '#f3cca0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 235);

    // 柔和太陽
    const sunX = 320 + Math.sin(timeSec * 0.22) * 90;
    const sunY = 148 + Math.cos(timeSec * 0.22) * 18;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 72);
    sunGrad.addColorStop(0, 'rgba(255, 248, 224, 0.95)');
    sunGrad.addColorStop(0.4, 'rgba(255, 210, 140, 0.45)');
    sunGrad.addColorStop(1, 'rgba(255, 210, 140, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
    ctx.fill();

    // 遠山剪影
    ctx.fillStyle = '#4c5968';
    ctx.beginPath();
    ctx.moveTo(0, 235);
    ctx.lineTo(110, 178);
    ctx.lineTo(235, 208);
    ctx.lineTo(395, 168);
    ctx.lineTo(525, 202);
    ctx.lineTo(640, 182);
    ctx.lineTo(640, 235);
    ctx.closePath();
    ctx.fill();

    // 湖面波光反射
    const water = ctx.createLinearGradient(0, 235, 0, 360);
    water.addColorStop(0, '#c6a58a');
    water.addColorStop(1, '#263649');
    ctx.fillStyle = water;
    ctx.fillRect(0, 235, 640, 125);

    ctx.fillStyle = 'rgba(255, 236, 195, 0.38)';
    for (let i = 0; i < 14; i++) {
      const wy = 244 + i * 8;
      const waveW = 46 - i * 2 + Math.sin(timeSec * 2.4 + i) * 12;
      const wx = sunX - waveW / 2 + Math.sin(timeSec * 1.8 + i * 0.7) * 8;
      ctx.fillRect(wx, wy, Math.max(8, waveW), 2.6);
    }

    // 右上角時尚頻道浮水印
    ctx.fillStyle = 'rgba(15, 20, 28, 0.55)';
    ctx.fillRect(20, 18, 245, 42);
    ctx.fillStyle = '#f8f5ef';
    ctx.font = '600 16px "Microsoft JhengHei", sans-serif';
    ctx.fillText(`A2 智慧劇院 · ${currentInches} 吋 4K HDR`, 32, 44);

    // 底部播放進度條
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(24, 336, 592, 4);
    const prog = (timeSec * 0.05) % 1;
    ctx.fillStyle = '#f0b86e';
    ctx.fillRect(24, 336, 592 * prog, 4);

    texture.needsUpdate = true;
  }

  render(0);

  return {
    texture,
    render,
    setOn(v) {
      isOn = v;
    },
    getOn() {
      return isOn;
    },
    setInches(inch) {
      currentInches = inch;
    },
  };
}
