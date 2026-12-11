/**
 * textures.js — 2026 次世代 HTML5 Canvas 程序化 PBR 材質工廠
 * 零外部貼圖 URL 依賴，支援 Albedo + NormalMap（Sobel 法線運算）+ RoughnessMap 全套 PBR 通道。
 * 支援三種風格（現代極簡、日系侘寂、義式輕奢）的即時動態材質生成。
 */
import * as THREE from 'three';

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function makeRng(seedInit) {
  let seed = seedInit % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (isSRGB) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * 將灰階高度圖（Height Canvas）透過 Sobel 濾波即時轉換為真實切線空間 Normal Map
 * 這是讓程式貼圖擺脫平面感、呈現真實立體微凹凸與高光折射的核心關鍵
 */
function heightToNormalCanvas(heightCanvas, strength = 2.0) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outCanvas = createCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * 1. 木地板 PBR 材質（支援寬板直拼 plank 與精品魚骨拼 chevron）
 * 輸出：{ map, normalMap, roughnessMap }
 */
export function createFloorPBR(cfg, repeatX = 3, repeatY = 3) {
  const size = 1024;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const roughCanvas = createCanvas(size, size);

  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');

  const [br, bg, bb] = cfg.baseRgb;
  const [gr, gg, gb] = cfg.grainRgb;
  const [hr, hg, hb] = cfg.highlightRgb;
  const rand = makeRng(cfg.pattern === 'chevron' ? 913 : 421);

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#929292';
  hctx.fillRect(0, 0, size, size);
  const baseRoughVal = Math.round(cfg.roughness * 255);
  rctx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
  rctx.fillRect(0, 0, size, size);

  function drawWoodGrainInClip(x, y, w, h, vertical = true) {
    const lines = vertical ? 34 : 24;
    for (let i = 0; i < lines; i++) {
      const alpha = 0.04 + rand() * 0.09;
      const isDark = rand() > 0.32;
      ctx.strokeStyle = isDark
        ? `rgba(${gr},${gg},${gb},${alpha})`
        : `rgba(${hr},${hg},${hb},${alpha * 0.85})`;
      ctx.lineWidth = 0.9 + rand() * 2.4;

      ctx.beginPath();
      if (vertical) {
        const gx = x + rand() * w;
        ctx.moveTo(gx, y);
        ctx.bezierCurveTo(
          gx + (rand() - 0.5) * 14,
          y + h * 0.33,
          gx + (rand() - 0.5) * 14,
          y + h * 0.66,
          gx + (rand() - 0.5) * 9,
          y + h
        );
      } else {
        const gy = y + rand() * h;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + w * 0.33,
          gy + (rand() - 0.5) * 12,
          x + w * 0.66,
          gy + (rand() - 0.5) * 12,
          x + w,
          gy + (rand() - 0.5) * 8
        );
      }
      ctx.stroke();

      // 細緻導管高度與粗糙度差異
      if (i % 2 === 0) {
        hctx.strokeStyle = `rgba(98, 98, 98, ${alpha * 1.4})`;
        hctx.lineWidth = 1.2;
        hctx.beginPath();
        if (vertical) {
          const gx = x + rand() * w;
          hctx.moveTo(gx, y);
          hctx.lineTo(gx, y + h);
        } else {
          const gy = y + rand() * h;
          hctx.moveTo(x, gy);
          hctx.lineTo(x + w, gy);
        }
        hctx.stroke();

        const rVal = Math.min(245, Math.max(40, baseRoughVal + (isDark ? 24 : -18)));
        rctx.strokeStyle = `rgba(${rVal},${rVal},${rVal},0.35)`;
        rctx.lineWidth = 2.0;
        rctx.beginPath();
        if (vertical) {
          const gx = x + rand() * w;
          rctx.moveTo(gx, y);
          rctx.lineTo(gx, y + h);
        } else {
          const gy = y + rand() * h;
          rctx.moveTo(x, gy);
          rctx.lineTo(x + w, gy);
        }
        rctx.stroke();
      }
    }

    // 偶爾出現柔和天然木結
    if (rand() > 0.72) {
      const kx = x + w * (0.2 + rand() * 0.6);
      const ky = y + h * (0.2 + rand() * 0.6);
      const kr = 4 + rand() * 7;
      const g = ctx.createRadialGradient(kx, ky, 1, kx, ky, kr * 2.2);
      g.addColorStop(0, `rgba(${gr},${gg},${gb},0.32)`);
      g.addColorStop(0.6, `rgba(${gr},${gg},${gb},0.10)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr, kr * 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (cfg.pattern === 'chevron') {
    // 頂級義式魚骨拼（45° V 型交錯排列，可無縫平鋪）
    const cols = 4;
    const rows = 8;
    const colW = size / cols;
    const rowH = size / rows;
    const skew = colW * 0.5; // 形成優雅的魚骨斜度

    for (let c = 0; c < cols; c++) {
      const isRightSlope = c % 2 === 0;
      for (let r = -2; r <= rows + 2; r++) {
        const x0 = c * colW;
        const x1 = (c + 1) * colW;
        const y0 = r * rowH;
        const y1 = y0 + rowH;
        const dyL = isRightSlope ? 0 : skew;
        const dyR = isRightSlope ? skew : 0;

        const d = (rand() - 0.5) * cfg.variation * 1.4;
        const pr = Math.min(255, Math.max(0, br + d));
        const pg = Math.min(255, Math.max(0, bg + d * 0.85));
        const pb = Math.min(255, Math.max(0, bb + d * 0.7));

        const tracePoly = (targetCtx) => {
          targetCtx.beginPath();
          targetCtx.moveTo(x0, y0 + dyL);
          targetCtx.lineTo(x1, y0 + dyR);
          targetCtx.lineTo(x1, y1 + dyR);
          targetCtx.lineTo(x0, y1 + dyL);
          targetCtx.closePath();
        };

        ctx.save();
        tracePoly(ctx);
        ctx.fillStyle = `rgb(${pr | 0},${pg | 0},${pb | 0})`;
        ctx.fill();
        ctx.clip();

        hctx.save();
        tracePoly(hctx);
        const hv = (146 + (rand() - 0.5) * 18) | 0;
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fill();
        hctx.clip();

        rctx.save();
        tracePoly(rctx);
        // 左右斜向在光線下有微妙反光差（真實魚骨拼絲綢光澤！）
        const rv = Math.min(230, Math.max(40, baseRoughVal + (isRightSlope ? -14 : 14) + (rand() - 0.5) * 18)) | 0;
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fill();
        rctx.clip();

        drawWoodGrainInClip(x0, y0, colW, rowH + skew, false);

        ctx.restore();
        hctx.restore();
        rctx.restore();

        // 精細倒角 V 溝縫
        tracePoly(ctx);
        ctx.strokeStyle = `rgba(${gr * 0.55 | 0},${gg * 0.55 | 0},${gb * 0.55 | 0},0.55)`;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        tracePoly(hctx);
        hctx.strokeStyle = '#242424';
        hctx.lineWidth = 3.2;
        hctx.stroke();

        tracePoly(rctx);
        rctx.strokeStyle = '#dcdcdc';
        rctx.lineWidth = 3.2;
        rctx.stroke();
      }
    }
  } else {
    // 寬板交錯直拼（Plank）
    const cols = 6;
    const rows = 3;
    const pw = size / cols;
    const ph = size / rows;

    for (let col = 0; col < cols; col++) {
      const offset = ((col * 37) % 100) / 100 * ph;
      for (let row = -1; row <= rows; row++) {
        const x = col * pw;
        const y = row * ph + offset;

        const d = (rand() - 0.5) * cfg.variation * 1.4;
        const pr = Math.min(255, Math.max(0, br + d));
        const pg = Math.min(255, Math.max(0, bg + d * 0.9));
        const pb = Math.min(255, Math.max(0, bb + d * 0.8));

        ctx.fillStyle = `rgb(${pr | 0},${pg | 0},${pb | 0})`;
        ctx.fillRect(x, y, pw, ph);

        const hv = (148 + (rand() - 0.5) * 18) | 0;
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x, y, pw, ph);

        const rv = Math.min(235, Math.max(55, baseRoughVal + (rand() - 0.5) * 26)) | 0;
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, pw, ph);

        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, pw, ph);
        ctx.clip();
        drawWoodGrainInClip(x, y, pw, ph, true);
        ctx.restore();

        // 微導角拼縫
        ctx.strokeStyle = `rgba(${gr * 0.65 | 0},${gg * 0.65 | 0},${gb * 0.65 | 0},0.48)`;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);

        hctx.strokeStyle = '#262626';
        hctx.lineWidth = 3;
        hctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);

        rctx.strokeStyle = '#e0e0e0';
        rctx.lineWidth = 3;
        rctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
      }
    }
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.2);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(roughCanvas, repeatX, repeatY, false),
  };
}

/**
 * 2. 藝術塗料／微水泥／珪藻土牆面 PBR 材質
 */
export function createWallPBR(cfg, repeatX = 2, repeatY = 2) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const roughCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const rand = makeRng(311);

  ctx.fillStyle = cfg.baseHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  const baseR = Math.round(cfg.roughness * 255);
  rctx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  rctx.fillRect(0, 0, size, size);

  // 柔和手工批刀雲霧層次（微水泥與藝術漆靈魂！）
  const clouds = cfg.style === 'microcement' ? 75 : 55;
  for (let i = 0; i < clouds; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 40 + rand() * 110;
    const alpha = cfg.style === 'silk_plaster' ? 0.045 : 0.075;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    grad.addColorStop(0, cfg.cloudHex);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // 對應微粗糙度差異，讓光線掠過牆面產生柔和緞面感
    const rv = Math.min(248, Math.max(110, baseR + (rand() > 0.5 ? 18 : -22)));
    const rgrad = rctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    rgrad.addColorStop(0, `rgba(${rv},${rv},${rv},0.22)`);
    rgrad.addColorStop(1, `rgba(${baseR},${baseR},${baseR},0)`);
    rctx.fillStyle = rgrad;
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  ctx.globalAlpha = 1;

  // 細微礦物顆粒感
  const grainCount = cfg.style === 'plaster' ? 9000 : 5500;
  for (let i = 0; i < grainCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.09)' : 'rgba(60,55,50,0.06)';
    ctx.fillRect(x, y, 2, 2);

    const hv = bright ? 142 : 114;
    hctx.fillStyle = `rgba(${hv},${hv},${hv},0.55)`;
    hctx.fillRect(x, y, 2, 2);
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 1.3);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(roughCanvas, repeatX, repeatY, false),
  };
}

/**
 * 3. 大理石／岩板 PBR 材質（用於電視主牆、流理台、餐桌、茶几）
 */
export function createStonePBR(baseHex, veinHex, roughness = 0.25, style = 'marble', repeatX = 1, repeatY = 1) {
  const size = 1024;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const roughCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const rand = makeRng(style === 'slate' ? 733 : style === 'plaster_arch' ? 401 : 889);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#888888';
  hctx.fillRect(0, 0, size, size);
  const baseR = Math.round(roughness * 255);
  rctx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  rctx.fillRect(0, 0, size, size);

  // 雲霧層
  for (let i = 0; i < 65; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 60 + rand() * 190;
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    g.addColorStop(0, veinHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = style === 'slate' ? 0.14 : 0.08;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (style !== 'plaster_arch') {
    // 天然斜向流動石脈紋理（分層粗細與柔和羽化）
    const veins = style === 'marble_gold' ? 18 : 14;
    for (let v = 0; v < veins; v++) {
      let x = rand() * size;
      let y = 0;
      const dx = (rand() - 0.35) * 42;
      const steps = 26;
      const stepY = size / steps;

      ctx.strokeStyle = veinHex;
      ctx.globalAlpha = 0.08 + rand() * 0.22;
      ctx.lineWidth = 1.2 + rand() * 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);

      hctx.strokeStyle = 'rgba(105,105,105,0.45)';
      hctx.lineWidth = ctx.lineWidth;
      hctx.beginPath();
      hctx.moveTo(x, y);

      for (let s = 1; s <= steps; s++) {
        x += dx + (rand() - 0.5) * 48;
        y = s * stepY;
        ctx.lineTo(x, y);
        hctx.lineTo(x, y);
      }
      ctx.stroke();
      hctx.stroke();

      // 輕奢款加極細香檳金絲
      if (style === 'marble_gold' && v % 4 === 0) {
        ctx.strokeStyle = '#c8a665';
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else {
    // 日系侘寂微水泥橫向手工鏝刀痕跡
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 45 + rand() * 140;
      ctx.strokeStyle = veinHex;
      ctx.globalAlpha = 0.08;
      ctx.lineWidth = 3 + rand() * 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 14, x + len, y + (rand() - 0.5) * 6);
      ctx.stroke();

      hctx.strokeStyle = rand() > 0.5 ? 'rgba(148,148,148,0.3)' : 'rgba(110,110,110,0.3)';
      hctx.lineWidth = 4;
      hctx.beginPath();
      hctx.moveTo(x, y);
      hctx.lineTo(x + len, y);
      hctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 細緻石材微孔與亮面起伏
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rv = Math.min(245, Math.max(15, baseR + (rand() - 0.5) * 45)) | 0;
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
    rctx.fillRect(x, y, 4, 4);
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 1.4);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(roughCanvas, repeatX, repeatY, false),
  };
}

/**
 * 4. 衛浴大板石紋磁磚 PBR 材質（含填縫法線與粗糙度差異）
 */
export function createBathTilePBR(cfg, repeatX = 2.4, repeatY = 1.6) {
  const size = 1024;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const roughCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const rand = makeRng(577);

  const [br, bg, bb] = cfg.baseRgb;
  const [vr, vg, vb] = cfg.veinRgb;
  const baseR = Math.round(cfg.roughness * 255);

  ctx.fillStyle = cfg.groutHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#363636';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e8e8e8'; // 填縫霧面粗糙
  rctx.fillRect(0, 0, size, size);

  const cols = cfg.cols || 3;
  const rows = cfg.rows || 3;
  const tw = size / cols;
  const th = size / rows;
  const gap = 5;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tw;
      const y = r * th;
      const d = (rand() - 0.5) * 12;

      ctx.fillStyle = `rgb(${(br + d) | 0},${(bg + d) | 0},${(bb + d) | 0})`;
      ctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);

      hctx.fillStyle = '#b4b4b4';
      hctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);

      const tileR = Math.min(240, Math.max(20, baseR + (rand() - 0.5) * 16)) | 0;
      rctx.fillStyle = `rgb(${tileR},${tileR},${tileR})`;
      rctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);

      // 每塊磁磚內天然石脈紋路
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + gap, y + gap, tw - gap * 2, th - gap * 2);
      ctx.clip();

      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = `rgba(${vr},${vg},${vb},${0.08 + rand() * 0.14})`;
        ctx.lineWidth = 1.5 + rand() * 5;
        ctx.beginPath();
        const sx = x + rand() * tw;
        const sy = y + rand() * th;
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(
          sx + (rand() - 0.5) * tw * 0.8,
          sy + (rand() - 0.5) * th * 0.8,
          sx + (rand() - 0.5) * tw * 0.8,
          sy + (rand() - 0.5) * th * 0.8,
          sx + (rand() - 0.5) * tw,
          sy + (rand() - 0.5) * th
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.4);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(roughCanvas, repeatX, repeatY, false),
  };
}

/**
 * 5. 廚房防濺磚（Backsplash）PBR 材質
 */
export function createBacksplashPBR(cfg, repeatX = 2, repeatY = 1) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rand = makeRng(613);

  ctx.fillStyle = cfg.groutHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#383838';
  hctx.fillRect(0, 0, size, size);

  const cols = cfg.cols || 6;
  const rows = cfg.rows || 10;
  const tw = size / cols;
  const th = size / rows;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    const offset = cfg.marble ? 0 : (r % 2) * (tw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * tw + offset;
      const y = r * th;
      ctx.fillStyle = cfg.baseHex;
      ctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);

      // 微亮釉面層次
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);

      hctx.fillStyle = '#c8c8c8';
      hctx.fillRect(x + gap, y + gap, tw - gap * 2, th - gap * 2);
    }
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.2);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
  };
}

/**
 * 6. 陽台防滑石英磚 PBR 材質
 */
export function createBalconyTilePBR(cfg, repeatX = 3, repeatY = 2) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rand = makeRng(231);

  const [br, bg, bb] = cfg.baseRgb;
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#888888';
  hctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 9500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = (rand() - 0.5) * 34;
    ctx.fillStyle = `rgba(${(br + d) | 0},${(bg + d) | 0},${(bb + d) | 0},0.55)`;
    ctx.fillRect(x, y, 2, 2);

    const hv = (130 + d * 1.8) | 0;
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(x, y, 2, 2);
  }

  const step = size / 2;
  ctx.strokeStyle = cfg.groutHex;
  ctx.lineWidth = 5;
  hctx.strokeStyle = '#2a2a2a';
  hctx.lineWidth = 6;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();

    hctx.beginPath();
    hctx.moveTo(i * step, 0);
    hctx.lineTo(i * step, size);
    hctx.moveTo(0, i * step);
    hctx.lineTo(size, i * step);
    hctx.stroke();
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.1);
  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: finalizeTexture(normalCanvas, repeatX, repeatY, false),
  };
}

/**
 * 7. 家具原木／木作門片 PBR 材質
 */
export function createWoodFurniturePBR(cfg, seedInit = 307) {
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rand = makeRng(seedInit);

  const [br, bg, bb] = cfg.baseRgb;
  const [gr, gg, gb] = cfg.grainRgb;

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#888888';
  hctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const y = rand() * size;
    const alpha = 0.05 + rand() * 0.11;
    const dark = rand() > 0.35;
    ctx.strokeStyle = dark
      ? `rgba(${gr},${gg},${gb},${alpha})`
      : `rgba(${Math.min(255, br + 36)},${Math.min(255, bg + 32)},${Math.min(255, bb + 26)},${alpha})`;
    ctx.lineWidth = 1 + rand() * 3.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33,
      y + (rand() - 0.5) * 18,
      size * 0.66,
      y + (rand() - 0.5) * 18,
      size,
      y + (rand() - 0.5) * 10
    );
    ctx.stroke();

    hctx.strokeStyle = dark ? `rgba(104,104,104,${alpha * 2})` : `rgba(155,155,155,${alpha * 1.5})`;
    hctx.lineWidth = 1.5;
    hctx.beginPath();
    hctx.moveTo(0, y);
    hctx.lineTo(size, y);
    hctx.stroke();
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 1.5);
  return {
    map: finalizeTexture(colorCanvas, 1, 1, true),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false),
  };
}

/**
 * 8. 精細編織布料 PBR 材質（沙發、床品、窗簾）
 */
export function createFabricPBR(baseHex, weaveHex, repeat = 6) {
  const size = 256;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rand = makeRng(449);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const parity = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = weaveHex;
      ctx.globalAlpha = parity ? 0.14 : 0.04;
      ctx.fillRect(x, y, step - 1, step - 1);

      const hv = parity ? 156 : 108;
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, step - 1, step - 1);
    }
  }
  ctx.globalAlpha = 1;

  // 細微紡織纖維雜點
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 3, 1);
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 1.8);
  return {
    map: finalizeTexture(colorCanvas, repeat, repeat, true),
    normalMap: finalizeTexture(normalCanvas, repeat, repeat, false),
  };
}

/**
 * 9. 客廳設計師地毯（依風格繪製獨特現代幾何 / 侘寂粗織 / 義式大理石金絲）
 */
export function createRugPBR(cfg) {
  const size = 1024;
  const colorCanvas = createCanvas(size, size);
  const heightCanvas = createCanvas(size, size);
  const ctx = colorCanvas.getContext('2d');
  const hctx = heightCanvas.getContext('2d');
  const rand = makeRng(821);

  ctx.fillStyle = cfg.baseHex;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#858585';
  hctx.fillRect(0, 0, size, size);

  if (cfg.style === 'geometric_modern') {
    // 現代包浩斯色塊幾何地毯
    ctx.fillStyle = cfg.accent2Hex;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(90, 90, 420, 844);
    ctx.fillStyle = cfg.accentHex;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(540, 140, 380, 310);
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(56, 56, size - 112, size - 112);
    ctx.beginPath();
    ctx.moveTo(510, 56);
    ctx.lineTo(510, size - 56);
    ctx.moveTo(510, 520);
    ctx.lineTo(size - 56, 520);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (cfg.style === 'woven_wabi') {
    // 日系自然編織條紋＋框邊
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? cfg.accent2Hex : cfg.accentHex;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(0, y, size, 6);
    }
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 28;
    ctx.strokeRect(42, 42, size - 84, size - 84);
    ctx.globalAlpha = 1;
  } else {
    // 義式輕奢大理石抽象水彩＋香檳金線條
    for (let i = 0; i < 45; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 80 + rand() * 200;
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
      g.addColorStop(0, i % 3 === 0 ? cfg.accentHex : cfg.accent2Hex);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(48, 48, size - 96, size - 96);
    ctx.lineWidth = 3;
    ctx.strokeRect(68, 68, size - 136, size - 136);
    ctx.globalAlpha = 1;
  }

  // 短毛地毯微絨顆粒（同時寫入高度圖讓法線呈現蓬鬆絨面感）
  for (let i = 0; i < 24000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.08)' : 'rgba(20,18,16,0.08)';
    ctx.fillRect(x, y, 3, 2);

    const hv = bright ? 175 : 95;
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(x, y, 3, 3);
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 2.0);
  return {
    map: finalizeTexture(colorCanvas, 1, 1, true),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false),
  };
}

/**
 * 10. 設計師藝術掛畫生成器（依風格產生不同當代畫作，掛於沙發背牆與主臥）
 */
export function createArtworkTexture(style = 'bauhaus_mono', variant = 0) {
  const w = 768;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rand = makeRng(variant === 0 ? 111 : 222);

  // 畫布底色＋細緻亞麻畫布肌理
  ctx.fillStyle = style === 'gold_abstract' ? '#1e242e' : style === 'wabi_organic' ? '#eee6d8' : '#e8e5df';
  ctx.fillRect(0, 0, w, h);

  if (style === 'bauhaus_mono') {
    // 現代極簡建築幾何
    ctx.fillStyle = '#2b2e33';
    if (variant === 0) {
      ctx.beginPath();
      ctx.arc(270, 260, 155, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b86f43';
      ctx.fillRect(360, 110, 230, 290);
      ctx.fillStyle = '#e8e5df';
      ctx.beginPath();
      ctx.arc(360, 260, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2124';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(110, 415);
      ctx.lineTo(660, 415);
      ctx.stroke();
    } else {
      ctx.fillRect(110, 85, 220, 340);
      ctx.fillStyle = '#8b9097';
      ctx.beginPath();
      ctx.arc(495, 255, 130, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b86f43';
      ctx.fillRect(330, 240, 165, 185);
    }
  } else if (style === 'wabi_organic') {
    // 日系侘寂宣紙立體石膏筆觸與枯山水弧線
    const g = ctx.createRadialGradient(380, 250, 30, 380, 250, 340);
    g.addColorStop(0, '#ded3c0');
    g.addColorStop(1, '#eee6d8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#9b856b';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(variant === 0 ? 350 : 410, 275, 145, 0.3, Math.PI * 1.65);
    ctx.stroke();

    ctx.strokeStyle = '#5e5042';
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.65;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(90, 320 + i * 24);
      ctx.bezierCurveTo(280, 295 + i * 18, 480, 355 + i * 16, 680, 320 + i * 20);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // 義式輕奢深藍墨玉＋流金金箔抽象畫
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#18212e');
    g.addColorStop(0.55, '#2b394a');
    g.addColorStop(1, '#151b24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 柔和白雲流體
    for (let i = 0; i < 18; i++) {
      const cx = 120 + rand() * 520;
      const cy = 90 + rand() * 330;
      const rad = 50 + rand() * 140;
      const cg = ctx.createRadialGradient(cx, cy, 5, cx, cy, rad);
      cg.addColorStop(0, 'rgba(235, 226, 208, 0.14)');
      cg.addColorStop(1, 'rgba(235, 226, 208, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // 香檳金箔流線
    for (let k = 0; k < 7; k++) {
      ctx.strokeStyle = k % 2 === 0 ? '#dfc07c' : '#b89048';
      ctx.lineWidth = 2 + rand() * 7;
      ctx.globalAlpha = 0.45 + rand() * 0.4;
      ctx.beginPath();
      const sy = 110 + k * 48;
      ctx.moveTo(50, sy);
      ctx.bezierCurveTo(240, sy - 60 + rand() * 120, 500, sy - 60 + rand() * 120, 720, sy + (rand() - 0.5) * 90);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 細緻畫布紋理覆蓋
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  const tex = finalizeTexture(canvas, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * 11. 柔和地面接觸陰影貼圖（消除物件浮空感，低成本極致寫實 Ambient Occlusion）
 */
export function createContactShadowTexture() {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // 圓角矩形漸層軟陰影，適合矩形家具落地處
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const inset = t * 52;
    const alpha = 0.048 * Math.pow(t, 1.35);
    ctx.fillStyle = `rgba(10, 8, 6, ${alpha})`;
    const r = 36 * (1 - t * 0.5);
    const x = inset;
    const y = inset;
    const w = size - inset * 2;
    const h = size - inset * 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 12. 動態 4K HDR 電視畫面管理器（高解析度 1024×576 動態建築風景與極簡資訊列）
 */
export function createDynamicTVScreen() {
  const w = 1024;
  const h = 576;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  let isOn = true;
  let currentInches = 55;
  let currentStyleName = '現代極簡風';

  function render(timeSec) {
    if (!isOn) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#101318');
      g.addColorStop(0.5, '#07090c');
      g.addColorStop(1, '#141820');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // OLED 鏡面微弱斜光反光
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.beginPath();
      ctx.moveTo(220, 0);
      ctx.lineTo(390, 0);
      ctx.lineTo(140, h);
      ctx.lineTo(-30, h);
      ctx.closePath();
      ctx.fill();

      // 微小待機紅點
      ctx.fillStyle = '#cf4343';
      ctx.beginPath();
      ctx.arc(w - 28, h - 22, 4, 0, Math.PI * 2);
      ctx.fill();
      texture.needsUpdate = true;
      return;
    }

    // 電影級黃金時刻海岸與阿爾卑斯山嵐動態影像
    const shift = Math.sin(timeSec * 0.25) * 0.5 + 0.5;
    const sky = ctx.createLinearGradient(0, 0, 0, 365);
    sky.addColorStop(0, `rgb(${22 + shift * 20}, ${42 + shift * 28}, ${78 + shift * 35})`);
    sky.addColorStop(0.52, `rgb(${150 + shift * 38}, ${112 + shift * 28}, ${106 + shift * 18})`);
    sky.addColorStop(1, '#f4cba2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, 370);

    // 暖陽與柔和鏡頭光暈
    const sunX = 512 + Math.sin(timeSec * 0.18) * 145;
    const sunY = 230 + Math.cos(timeSec * 0.18) * 26;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 155);
    sunGrad.addColorStop(0, 'rgba(255, 250, 234, 0.98)');
    sunGrad.addColorStop(0.28, 'rgba(255, 214, 150, 0.55)');
    sunGrad.addColorStop(0.65, 'rgba(248, 175, 118, 0.16)');
    sunGrad.addColorStop(1, 'rgba(248, 175, 118, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 155, 0, Math.PI * 2);
    ctx.fill();

    // 遠層霧山（大氣透視層次）
    ctx.fillStyle = 'rgba(72, 86, 108, 0.65)';
    ctx.beginPath();
    ctx.moveTo(0, 368);
    ctx.lineTo(140, 260);
    ctx.lineTo(310, 310);
    ctx.lineTo(520, 235);
    ctx.lineTo(740, 295);
    ctx.lineTo(910, 248);
    ctx.lineTo(w, 292);
    ctx.lineTo(w, 368);
    ctx.closePath();
    ctx.fill();

    // 近層深色山脈
    ctx.fillStyle = '#2d3747';
    ctx.beginPath();
    ctx.moveTo(0, 368);
    ctx.lineTo(185, 290);
    ctx.lineTo(375, 332);
    ctx.lineTo(635, 272);
    ctx.lineTo(845, 326);
    ctx.lineTo(w, 300);
    ctx.lineTo(w, 368);
    ctx.closePath();
    ctx.fill();

    // 湖面鏡像與波光粼粼
    const water = ctx.createLinearGradient(0, 368, 0, h);
    water.addColorStop(0, '#c8a48a');
    water.addColorStop(0.35, '#4b5a70');
    water.addColorStop(1, '#172231');
    ctx.fillStyle = water;
    ctx.fillRect(0, 368, w, h - 368);

    ctx.fillStyle = 'rgba(255, 236, 196, 0.42)';
    for (let i = 0; i < 20; i++) {
      const wy = 380 + i * 9.5;
      const waveW = 86 - i * 2.8 + Math.sin(timeSec * 2.1 + i) * 18;
      const wx = sunX - waveW / 2 + Math.sin(timeSec * 1.6 + i * 0.65) * 12;
      ctx.fillRect(wx, wy, Math.max(12, waveW), 3.0);
    }

    // 極簡無邊框感智慧電視 UI 浮水印
    ctx.fillStyle = 'rgba(12, 16, 22, 0.48)';
    ctx.beginPath();
    ctx.roundRect(30, 26, 370, 56, 12);
    ctx.fill();

    ctx.fillStyle = '#f8f5ef';
    ctx.font = '600 20px "Microsoft JhengHei", system-ui, sans-serif';
    ctx.fillText(`OLED 4K HDR · ${currentInches} 吋`, 48, 52);
    ctx.fillStyle = 'rgba(235, 226, 210, 0.85)';
    ctx.font = '400 13px "Microsoft JhengHei", system-ui, sans-serif';
    ctx.fillText(`A2 實景模擬 · ${currentStyleName}`, 48, 72);

    // 底部極細時間條
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(32, h - 26, w - 64, 4);
    const prog = (timeSec * 0.04) % 1;
    ctx.fillStyle = '#f2c278';
    ctx.fillRect(32, h - 26, (w - 64) * prog, 4);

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
    setStyleName(name) {
      currentStyleName = name;
    },
  };
}
