/**
 * human.js — 1:1 身高 (160cm / 40kg) 寫實氣質系 3D 角色與全身動畫引擎
 *
 * 寫實重構重點（純 Three.js 程式化寫實極限）：
 * - 真人比例：1.60m / ~6.8 頭身纖細身形，徹底告別大頭娃娃感與懸空斷層
 * - 3D 臉部雕塑：高面數解剖學頭型（立體眼窩、眉骨、連續鼻樑與鼻翼、立體雙唇、柔和小 V 下顎）
 * - PBR 三貼圖臉部：2048×1024 Color + Roughness + Bump（皮膚微霧、雙唇柔亮、眼眸濕潤反光）
 * - 絲帶層次波浪髮：修正 TubeGeometry 橫向條紋 UV Bug，改採貼頭扁平絲帶髮片＋輕盈空氣瀏海＋及肩大波浪
 * - 無稜角服飾：全曲面雕塑奶油淡鵝黃開襟襯衫（柔順翻領與垂墜門襟）、可可棕內搭、真 3D 立體百褶短裙
 * - 還原細節飾品：貼合鎖骨的銀鍊圓環吊墜項鍊、右耳雙珠垂墜耳環、右手腕黑色細髮圈
 */
import * as THREE from 'three';

// =========================================================
// 1. 高解析 2048×1024 寫實 PBR 臉部貼圖組（Color / Roughness / Bump）
// =========================================================
function createRealisticFaceTextures() {
  const w = 2048;
  const h = 1024;
  const cx = 1024;

  // 座標已與 3D 頭型雕塑精準對齊（x_scale=0.79, y_scale=1.06）
  const eyeY = 528;
  const eyeOffsetX = 114;
  const browY = 486;
  const noseY = 618;
  const mouthY = 696;

  function buildFaceCanvas(isBlinking) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    // --- 基底膚色（白皙溫潤自然亞洲膚色，帶有臉周柔和立體明暗）---
    const baseGrad = ctx.createLinearGradient(0, 180, 0, 920);
    baseGrad.addColorStop(0, '#f3d4c2');
    baseGrad.addColorStop(0.32, '#f9dfd0');
    baseGrad.addColorStop(0.65, '#f6d8c6');
    baseGrad.addColorStop(1, '#e8c4b0');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // 臉部自然紅潤色區（T 字提亮 + 兩頰微透血色 + 臉側自然陰影修容）
    const drawRadialTint = (x, y, rx, ry, innerColor, outerColor) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
      g.addColorStop(0, innerColor);
      g.addColorStop(1, outerColor);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 額頭與鼻樑自然柔和提亮
    drawRadialTint(cx, 410, 180, 90, 'rgba(255, 242, 234, 0.26)', 'rgba(255, 242, 234, 0)');
    drawRadialTint(cx, 575, 24, 58, 'rgba(255, 244, 236, 0.28)', 'rgba(255, 244, 236, 0)');

    // 眼窩深邃柔影（讓眼睛自然嵌在臉裡，不浮在表面）
    [-1, 1].forEach((side) => {
      drawRadialTint(
        cx + side * eyeOffsetX,
        eyeY - 4,
        74,
        42,
        'rgba(182, 130, 108, 0.20)',
        'rgba(182, 130, 108, 0)'
      );
      // 柔和自然氣色腮紅
      drawRadialTint(
        cx + side * 165,
        615,
        92,
        54,
        'rgba(232, 146, 140, 0.26)',
        'rgba(232, 146, 140, 0)'
      );
      // 顴骨下方輕柔修容
      drawRadialTint(
        cx + side * 270,
        660,
        110,
        120,
        'rgba(185, 138, 118, 0.16)',
        'rgba(185, 138, 118, 0)'
      );
    });

    // 極細微皮膚自然顆粒（去除塑膠死白感）
    for (let i = 0; i < 4500; i++) {
      const sx = cx + (Math.random() - 0.5) * 900;
      const sy = 260 + Math.random() * 620;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,238,0.05)' : 'rgba(180,130,110,0.04)';
      ctx.fillRect(sx, sy, 2, 2);
    }

    // --- 1. 自然毛流感深棕微平眉 ---
    const drawBrow = (side) => {
      ctx.save();
      // 先鋪一層柔霧眉底色
      ctx.strokeStyle = 'rgba(66, 48, 40, 0.38)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * 56, browY + 3);
      ctx.quadraticCurveTo(cx + side * 116, browY - 10, cx + side * 184, browY + 5);
      ctx.stroke();

      // 逐根細畫柔和眉流毛絲
      for (let i = 0; i < 42; i++) {
        const t = i / 41;
        const bx = cx + side * (54 + t * 132);
        const arch = -Math.sin(t * Math.PI) * 9 + t * 2;
        const by = browY + 3 + arch + (Math.random() - 0.5) * 4;
        const len = 10 + (1 - Math.abs(t - 0.4)) * 7;
        const angle = side * (0.28 + t * 0.25) - 0.45 * (1 - t);
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(42, 30, 24, 0.65)' : 'rgba(62, 45, 37, 0.55)';
        ctx.lineWidth = 1.6 + Math.random() * 1.1;
        ctx.beginPath();
        ctx.moveTo(bx, by + 3);
        ctx.lineTo(bx + side * Math.cos(angle) * len, by - Math.sin(Math.abs(angle)) * len * 0.65);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawBrow(-1);
    drawBrow(1);

    // --- 2. 寫實靈動杏仁眼（真實比例虹膜、上眼皮投射微影、自然雙眼皮與臥蠶）---
    const drawEye = (side) => {
      const ex = cx + side * eyeOffsetX;
      const ey = eyeY;

      if (isBlinking) {
        ctx.save();
        // 柔和閉眼睫毛弧線
        ctx.strokeStyle = '#241916';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - side * 50, ey + 4);
        ctx.quadraticCurveTo(ex, ey + 15, ex + side * 52, ey + 2);
        ctx.stroke();

        // 雙眼皮折線
        ctx.strokeStyle = 'rgba(145, 96, 76, 0.45)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ex - side * 44, ey - 8);
        ctx.quadraticCurveTo(ex, ey - 14, ex + side * 48, ey - 6);
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.save();
      // 真實溫柔杏仁眼輪廓
      const traceEyePath = () => {
        ctx.beginPath();
        ctx.moveTo(ex - side * 52, ey + 4); // 內眼角
        ctx.bezierCurveTo(
          ex - side * 26, ey - 26,
          ex + side * 24, ey - 27,
          ex + side * 53, ey + 1 // 外眼角
        );
        ctx.bezierCurveTo(
          ex + side * 26, ey + 24,
          ex - side * 24, ey + 23,
          ex - side * 52, ey + 4
        );
        ctx.closePath();
      };

      // 柔白眼白（帶自然球面邊緣陰影，絕非死白）
      traceEyePath();
      const scleraGrad = ctx.createRadialGradient(ex, ey + 2, 10, ex, ey, 56);
      scleraGrad.addColorStop(0, '#fcfaf8');
      scleraGrad.addColorStop(0.75, '#efe6e2');
      scleraGrad.addColorStop(1, '#d9c5be');
      ctx.fillStyle = scleraGrad;
      ctx.fill();

      // 內眼角極淡真實粉紅淚阜
      ctx.save();
      traceEyePath();
      ctx.clip();

      ctx.fillStyle = 'rgba(218, 138, 134, 0.55)';
      ctx.beginPath();
      ctx.ellipse(ex - side * 48, ey + 4, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 真實圓形虹膜（補償頭型 x/y 比例 1.36，渲染後為正圓！）
      const irisRx = 26.5;
      const irisRy = 19.6;
      const ix = ex - side * 1.5;
      const iy = ey - 0.5;

      const irisGrad = ctx.createRadialGradient(ix, iy + 4, 3, ix, iy, irisRx);
      irisGrad.addColorStop(0, '#5a3a29');
      irisGrad.addColorStop(0.55, '#332018');
      irisGrad.addColorStop(0.86, '#1f1410');
      irisGrad.addColorStop(1, '#120b09');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy, irisRx, irisRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 細緻放射狀虹膜纖維紋理
      ctx.strokeStyle = 'rgba(138, 92, 66, 0.28)';
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 28; k++) {
        const ang = (k / 28) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(ang) * 9, iy + Math.sin(ang) * 6.5);
        ctx.lineTo(ix + Math.cos(ang) * 23, iy + Math.sin(ang) * 17);
        ctx.stroke();
      }

      // 深邃瞳孔
      ctx.fillStyle = '#0d0807';
      ctx.beginPath();
      ctx.ellipse(ix, iy, 12.2, 9.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹膜下方微暖自然透光
      ctx.fillStyle = 'rgba(186, 132, 98, 0.28)';
      ctx.beginPath();
      ctx.ellipse(ix, iy + 9.5, 13, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 上眼皮投射在眼白與虹膜上的真實柔和陰影（寫實靈魂！）
      const lidShadow = ctx.createLinearGradient(ex, ey - 24, ex, ey - 4);
      lidShadow.addColorStop(0, 'rgba(32, 20, 18, 0.52)');
      lidShadow.addColorStop(1, 'rgba(32, 20, 18, 0)');
      ctx.fillStyle = lidShadow;
      ctx.fillRect(ex - 60, ey - 28, 120, 26);

      // 寫實角膜主高光 + 微小環境次反光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.ellipse(ix - 9.5, iy - 6.5, 5.2, 3.8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 250, 245, 0.55)';
      ctx.beginPath();
      ctx.ellipse(ix + 10, iy + 5.5, 2.5, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 細緻濃密自然上眼線（內細外微揚）
      ctx.strokeStyle = '#1f1512';
      ctx.lineWidth = 5.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 52, ey + 4);
      ctx.bezierCurveTo(ex - side * 26, ey - 27, ex + side * 26, ey - 28, ex + side * 56, ey - 1);
      ctx.stroke();

      // 自然柔和細睫毛（取代漫畫粗三角）
      ctx.strokeStyle = 'rgba(28, 18, 15, 0.72)';
      ctx.lineWidth = 1.9;
      for (let m = 0; m < 10; m++) {
        const t = 0.25 + (m / 9) * 0.75;
        const lx = ex + side * (-50 + t * 102);
        const ly = ey - Math.sin(t * Math.PI) * 21;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + side * (5 + t * 6), ly - (4 + (1 - t) * 4));
        ctx.stroke();
      }

      // 柔和下眼瞼邊緣影（不畫死黑下眼線）
      ctx.strokeStyle = 'rgba(155, 108, 94, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - side * 44, ey + 8);
      ctx.bezierCurveTo(ex - side * 18, ey + 24, ex + side * 22, ey + 24, ex + side * 48, ey + 4);
      ctx.stroke();

      // 自然扇形雙眼皮折線
      ctx.strokeStyle = 'rgba(136, 88, 68, 0.48)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex - side * 46, ey - 4);
      ctx.bezierCurveTo(ex - side * 18, ey - 35, ex + side * 24, ey - 35, ex + side * 52, ey - 8);
      ctx.stroke();

      // 溫柔清透臥蠶高光＋微影
      ctx.strokeStyle = 'rgba(255, 240, 232, 0.34)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - 28, ey + 26);
      ctx.quadraticCurveTo(ex, ey + 31, ex + 28, ey + 26);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(176, 122, 104, 0.25)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 26, ey + 33);
      ctx.quadraticCurveTo(ex, ey + 38, ex + 26, ey + 33);
      ctx.stroke();
      ctx.restore();
    };
    drawEye(-1);
    drawEye(1);

    // --- 3. 自然立體鼻底微影與柔和鼻孔（與 3D 雕塑鼻完全重合）---
    drawRadialTint(cx, noseY + 12, 34, 13, 'rgba(172, 118, 96, 0.28)', 'rgba(172, 118, 96, 0)');
    [-1, 1].forEach((side) => {
      // 極柔和自然小鼻翼陰影與淡鼻孔
      drawRadialTint(cx + side * 27, noseY + 4, 15, 11, 'rgba(168, 114, 92, 0.22)', 'rgba(168, 114, 92, 0)');
      ctx.fillStyle = 'rgba(120, 74, 58, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx + side * 16, noseY + 8, 8.5, 3.6, side * -0.25, 0, Math.PI * 2);
      ctx.fill();
    });
    // 鼻頭柔和微光
    drawRadialTint(cx, noseY - 4, 14, 9, 'rgba(255, 244, 238, 0.32)', 'rgba(255, 244, 238, 0)');
    // 人中淡柔凹痕
    drawRadialTint(cx, noseY + 40, 12, 22, 'rgba(178, 126, 108, 0.16)', 'rgba(178, 126, 108, 0)');

    // --- 4. 寫實溫柔露齒微笑（無漫畫硬邊框，自然柔邊漸層雙唇）---
    ctx.save();
    // 嘴角微笑柔和酒窩／陰影
    [-1, 1].forEach((side) => {
      drawRadialTint(cx + side * 98, mouthY + 2, 22, 14, 'rgba(165, 108, 92, 0.24)', 'rgba(165, 108, 92, 0)');
    });

    // 上唇立體漸層（柔和唇峰 M 字弧度）
    const upperLipGrad = ctx.createLinearGradient(cx, mouthY - 22, cx, mouthY + 8);
    upperLipGrad.addColorStop(0, '#e3908a');
    upperLipGrad.addColorStop(0.65, '#d6746e');
    upperLipGrad.addColorStop(1, '#ba5b58');
    ctx.fillStyle = upperLipGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 94, mouthY + 2);
    ctx.bezierCurveTo(cx - 56, mouthY - 14, cx - 22, mouthY - 22, cx, mouthY - 12);
    ctx.bezierCurveTo(cx + 22, mouthY - 22, cx + 56, mouthY - 14, cx + 94, mouthY + 2);
    ctx.quadraticCurveTo(cx, mouthY + 8, cx - 94, mouthY + 2);
    ctx.closePath();
    ctx.fill();

    // 豐潤柔和下唇
    const lowerLipGrad = ctx.createLinearGradient(cx, mouthY + 12, cx, mouthY + 52);
    lowerLipGrad.addColorStop(0, '#c86662');
    lowerLipGrad.addColorStop(0.45, '#df827c');
    lowerLipGrad.addColorStop(1, '#e8a69d');
    ctx.fillStyle = lowerLipGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 92, mouthY + 2);
    ctx.quadraticCurveTo(cx, mouthY + 8, cx + 92, mouthY + 2);
    ctx.bezierCurveTo(cx + 66, mouthY + 46, cx + 32, mouthY + 50, cx, mouthY + 50);
    ctx.bezierCurveTo(cx - 32, mouthY + 50, cx - 66, mouthY + 46, cx - 92, mouthY + 2);
    ctx.closePath();
    ctx.fill();

    // 微笑口腔開口 + 自然整齊微透光上排貝齒
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 78, mouthY + 4);
    ctx.quadraticCurveTo(cx, mouthY + 9, cx + 78, mouthY + 4);
    ctx.bezierCurveTo(cx + 58, mouthY + 30, cx + 26, mouthY + 33, cx, mouthY + 33);
    ctx.bezierCurveTo(cx - 26, mouthY + 33, cx - 58, mouthY + 30, cx - 78, mouthY + 4);
    ctx.closePath();
    ctx.fillStyle = '#7d3436';
    ctx.fill();
    ctx.clip();

    // 自然象牙白微笑牙齒（兩側隨弧度漸暗，才有真實口腔深邃感）
    const teethGrad = ctx.createLinearGradient(cx - 76, mouthY, cx + 76, mouthY);
    teethGrad.addColorStop(0, '#b8a09d');
    teethGrad.addColorStop(0.22, '#f2eae6');
    teethGrad.addColorStop(0.5, '#fcf9f6');
    teethGrad.addColorStop(0.78, '#f2eae6');
    teethGrad.addColorStop(1, '#b8a09d');
    ctx.fillStyle = teethGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 74, mouthY + 1, 148, 25, 8);
    ctx.fill();

    // 極淡牙齒自然分隔影
    ctx.strokeStyle = 'rgba(180, 160, 154, 0.45)';
    ctx.lineWidth = 1.6;
    [-46, -28, -11, 11, 28, 46].forEach((tx) => {
      ctx.beginPath();
      ctx.moveTo(cx + tx, mouthY + 4);
      ctx.lineTo(cx + tx, mouthY + 26);
      ctx.stroke();
    });

    // 上唇投射於牙齒頂端的柔和陰影
    const toothShadow = ctx.createLinearGradient(cx, mouthY + 2, cx, mouthY + 11);
    toothShadow.addColorStop(0, 'rgba(90, 42, 42, 0.36)');
    toothShadow.addColorStop(1, 'rgba(90, 42, 42, 0)');
    ctx.fillStyle = toothShadow;
    ctx.fillRect(cx - 80, mouthY + 2, 160, 10);
    ctx.restore();

    // 下唇柔和自然水光與下巴凹槽陰影
    drawRadialTint(cx, mouthY + 40, 34, 7, 'rgba(255, 228, 222, 0.42)', 'rgba(255, 228, 222, 0)');
    drawRadialTint(cx, mouthY + 66, 54, 14, 'rgba(176, 124, 104, 0.22)', 'rgba(176, 124, 104, 0)');
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  // --- PBR 粗糙度貼圖（數值越低越反光：眼球極亮、唇部微水潤、皮膚柔和霧光、眉毛全霧）---
  function buildRoughnessTex(isBlinking) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    // 皮膚基礎粗糙度 ~0.58 (148/255)
    ctx.fillStyle = 'rgb(150, 150, 150)';
    ctx.fillRect(0, 0, w, h);

    // T 字區與鼻尖稍微柔亮 (~0.46)
    ctx.fillStyle = 'rgb(122, 122, 122)';
    ctx.beginPath();
    ctx.ellipse(cx, 575, 26, 56, 0, 0, Math.PI * 2);
    ctx.fill();

    // 雙唇微水潤光澤 (~0.32)
    ctx.fillStyle = 'rgb(84, 84, 84)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 18, 86, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眉毛霧面 (~0.85)
    ctx.fillStyle = 'rgb(218, 218, 218)';
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(cx + side * eyeOffsetX, browY, 68, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 睜眼時：角膜與眼球濕潤高光 (~0.08)
    if (!isBlinking) {
      ctx.fillStyle = 'rgb(22, 22, 22)';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(cx + side * eyeOffsetX, eyeY, 48, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // --- 微細皮膚與五官凹凸貼圖（Bump Map）---
  function buildBumpTex() {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(128, 128, 128)';
    ctx.fillRect(0, 0, w, h);

    // 極細微皮膚毛孔微紋理
    for (let i = 0; i < 6000; i++) {
      const px = cx + (Math.random() - 0.5) * 900;
      const py = 260 + Math.random() * 620;
      const v = 122 + Math.floor(Math.random() * 12);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(px, py, 2, 2);
    }

    // 雙眼皮微凹折線
    ctx.strokeStyle = 'rgb(96, 96, 96)';
    ctx.lineWidth = 4;
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.beginPath();
      ctx.moveTo(ex - side * 46, eyeY - 4);
      ctx.bezierCurveTo(ex - side * 18, eyeY - 35, ex + side * 24, eyeY - 35, ex + side * 52, eyeY - 8);
      ctx.stroke();
    });

    // 雙唇微立體凸起與柔和唇紋
    ctx.fillStyle = 'rgb(152, 152, 152)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 38, 64, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  return {
    openColor: buildFaceCanvas(false),
    blinkColor: buildFaceCanvas(true),
    openRough: buildRoughnessTex(false),
    blinkRough: buildRoughnessTex(true),
    bump: buildBumpTex(),
  };
}

// =========================================================
// 2. 寫實細密髮絲貼圖組（垂直髮流，搭配對調 UV 徹底消滅橫條紋！）
// =========================================================
function createRealisticHairTextures() {
  const size = 512;
  const colorC = document.createElement('canvas');
  colorC.width = size;
  colorC.height = size;
  const ctx = colorC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext('2d');

  // 溫柔深咖啡棕黑基底（還原照片自然深褐髮色）
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#1e1511');
  baseGrad.addColorStop(0.45, '#2b1f19');
  baseGrad.addColorStop(1, '#221712');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = 'rgb(128, 128, 128)';
  bctx.fillRect(0, 0, size, size);

  // 高密度縱向柔順細髮絲（同步繪製 Color 與 Bump，產生真實絲滑光影！）
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const wLine = 0.7 + Math.random() * 1.4;
    const tone = Math.random();
    if (tone > 0.72) {
      ctx.strokeStyle = 'rgba(92, 68, 55, 0.34)';
      bctx.strokeStyle = 'rgba(178, 178, 178, 0.42)';
    } else if (tone > 0.35) {
      ctx.strokeStyle = 'rgba(54, 38, 30, 0.36)';
      bctx.strokeStyle = 'rgba(140, 140, 140, 0.35)';
    } else {
      ctx.strokeStyle = 'rgba(18, 12, 10, 0.45)';
      bctx.strokeStyle = 'rgba(84, 84, 84, 0.45)';
    }
    ctx.lineWidth = wLine;
    bctx.lineWidth = wLine;

    const drift = (Math.random() - 0.5) * 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + drift, size * 0.5, x, size);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.quadraticCurveTo(x + drift, size * 0.5, x, size);
    bctx.stroke();
  }

  // 柔和自然的天使光環亮澤帶
  const halo = ctx.createLinearGradient(0, size * 0.18, 0, size * 0.42);
  halo.addColorStop(0, 'rgba(145, 115, 96, 0)');
  halo.addColorStop(0.5, 'rgba(145, 115, 96, 0.16)');
  halo.addColorStop(1, 'rgba(145, 115, 96, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, size * 0.18, size, size * 0.24);

  const colorTex = new THREE.CanvasTexture(colorC);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.anisotropy = 8;

  const bumpTex = new THREE.CanvasTexture(bumpC);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = 4;

  return { colorTex, bumpTex };
}

function createFabricTextures(baseHex, weaveHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = weaveHex;
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1;
  bctx.strokeStyle = 'rgba(154,154,154,0.35)';
  bctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i);
    bctx.lineTo(256, i);
    bctx.stroke();
  }
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { map, bumpMap };
}

function createPleatSkirtTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, 0, 512, 256);

  const pleats = 18;
  const pw = 512 / pleats;
  for (let i = 0; i < pleats; i++) {
    const x = i * pw;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, '#dad1c2');
    g.addColorStop(0.28, '#f8f4ec');
    g.addColorStop(0.78, '#eee7da');
    g.addColorStop(1, '#d4cab9');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, 256);
  }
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
  g.addColorStop(0, 'rgba(0,0,0,0.34)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// =========================================================
// 3. 平滑有機幾何雕塑工具（扁平絲帶髮片 + 修正 UV 方向）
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

// 修正 TubeGeometry UV：讓髮絲紋理沿著頭髮長度流暢延伸（根治毛毛蟲橫紋！）
function orientTubeUVAlongLength(geo, repeatU = 1.2, repeatV = 1.0) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i); // 原為沿長度 0..1
    const v = uv.getY(i); // 原為繞圓周 0..1
    uv.setXY(i, v * repeatU, u * repeatV);
  }
  uv.needsUpdate = true;
}

// 建立柔和輕盈空氣瀏海絲帶片
function makeAiryBangRibbon(points, halfWidth, thickness, hairMat) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tubularSegs = 20;
  const radialSegs = 10;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, halfWidth, radialSegs, false);

  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  const rad = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    rad.set(center.x, 0, center.z);
    if (rad.lengthSq() < 1e-6) rad.set(0, 0, 1);
    else rad.normalize();

    const rootEase = THREE.MathUtils.smoothstep(t, 0.0, 0.16) * 0.65 + 0.35;
    const tipTaper = t > 0.55 ? 1.0 - Math.pow((t - 0.55) / 0.45, 1.35) * 0.84 : 1.0;
    const widthScale = rootEase * tipTaper;
    const thickRatio = thickness / halfWidth;

    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center);
      // 沿頭型法線方向壓扁成細緻輕透瀏海片
      const radialProj = v.dot(rad);
      v.addScaledVector(rad, radialProj * (thickRatio - 1));
      v.multiplyScalar(widthScale);
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  orientTubeUVAlongLength(geo, 0.6, 1.0);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, hairMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 建立從頭頂無縫垂落、貼合頭型的扁平絲帶大波浪捲髮
function makeWavyHairRibbon({
  crownStart,
  templePoint,
  cheekPoint,
  dropLength = 0.24,
  baseRadius = 0.019,
  flatRatio = 0.38,
  waveAmpX = 0.015,
  waveAmpZ = 0.014,
  waveFreq = 1.75,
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

  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const waveMask = THREE.MathUtils.smoothstep(t, 0.02, 0.45);
    const angle = t * Math.PI * 2 * waveFreq + phase;
    // 髮尾優雅微內扣與浪漫 S 捲波浪
    const x = cheekPoint[0] + driftX * t + Math.sin(angle) * waveAmpX * waveMask;
    const y = cheekPoint[1] - dropLength * t;
    const z = cheekPoint[2] + driftZ * t + Math.cos(angle) * waveAmpZ * waveMask;
    pts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const tubularSegs = 40;
  const radialSegs = 10;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);

  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  const rad = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    rad.set(center.x, 0, center.z);
    if (rad.lengthSq() < 1e-6) rad.set(0, 0, -1);
    else rad.normalize();

    // 髮根平滑藏入髮冠、中下段微蓬鬆自然展開、髮尾絲滑收尖
    const rootFade = THREE.MathUtils.smoothstep(t, 0.0, 0.16) * 0.70 + 0.30;
    const midVolume = 1.0 + Math.sin(Math.max(0, (t - 0.22) / 0.78) * Math.PI) * 0.25;
    const tipTaper = t > 0.76 ? 1.0 - Math.pow((t - 0.76) / 0.24, 1.3) * 0.78 : 1.0;
    const scaleAll = rootFade * midVolume * tipTaper;

    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center);
      // 順著頭心徑向壓成柔軟寬絲帶，徹底去除圓管塑膠感！
      const radialProj = v.dot(rad);
      v.addScaledVector(rad, radialProj * (flatRatio - 1));
      v.multiplyScalar(scaleAll);
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  orientTubeUVAlongLength(geo, 1.0, 1.4);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, hairMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 建立平滑圓潤襯衫翻領／布料曲線片（無任何尖角方塊）
function makeSmoothCollarLapel(points, radius, flatZ, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tubularSegs = 20;
  const radialSegs = 10;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    const taper = 0.45 + Math.sin(t * Math.PI) * 0.65;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center);
      v.x *= taper;
      v.y *= taper * 0.9;
      v.z *= taper * flatZ;
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// =========================================================
// 4. 建立 160cm / 40kg 寫實氣質系 3D 角色
// =========================================================
export function createDetailedHuman() {
  const root = new THREE.Group();
  root.name = 'RealisticHumanRoot';

  // --- PBR 貼圖與材質群組 ---
  const faceTex = createRealisticFaceTextures();
  const hairTex = createRealisticHairTextures();
  const yellowShirtTex = createFabricTextures('#f6edc2', '#dfd29c');
  const cocoaTeeTex = createFabricTextures('#876c5d', '#6b5346');
  const skirtTex = createPleatSkirtTexture();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7dbca,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffcbb6),
  });

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex.openColor,
    roughnessMap: faceTex.openRough,
    bumpMap: faceTex.bump,
    bumpScale: 0.0012,
    color: 0xffffff,
    roughness: 1.0, // 由 roughnessMap 精細控制各部位反光
    metalness: 0.0,
    sheen: 0.20,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xffcdb8),
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairTex.colorTex,
    bumpMap: hairTex.bumpTex,
    bumpScale: 0.0024,
    color: 0xffffff,
    roughness: 0.50,
    metalness: 0.02,
    sheen: 0.52,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0x6d5244),
    side: THREE.DoubleSide,
  });

  const yellowShirtMat = new THREE.MeshPhysicalMaterial({
    map: yellowShirtTex.map,
    bumpMap: yellowShirtTex.bumpMap,
    bumpScale: 0.0014,
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xfffbe2),
    side: THREE.DoubleSide,
  });

  const cocoaTeeMat = new THREE.MeshPhysicalMaterial({
    map: cocoaTeeTex.map,
    bumpMap: cocoaTeeTex.bumpMap,
    bumpScale: 0.0012,
    color: 0xffffff,
    roughness: 0.88,
    sheen: 0.18,
    sheenColor: new THREE.Color(0xb29685),
  });

  const skirtMat = new THREE.MeshPhysicalMaterial({
    map: skirtTex,
    color: 0xffffff,
    roughness: 0.82,
    sheen: 0.24,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });

  const safetyShortMat = new THREE.MeshStandardMaterial({
    color: 0xede7dc,
    roughness: 0.88,
  });

  const buttonMat = new THREE.MeshPhysicalMaterial({
    color: 0xfefbe8,
    roughness: 0.28,
    metalness: 0.05,
    clearcoat: 0.5,
  });

  const silverJewelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e8,
    roughness: 0.14,
    metalness: 0.94,
    clearcoat: 1.0,
  });

  const pearlGemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffeef2,
    emissiveIntensity: 0.14,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 1.0,
  });

  const hairTieMat = new THREE.MeshStandardMaterial({
    color: 0x1e1c1c,
    roughness: 0.78,
  });

  const sockMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f4,
    roughness: 0.90,
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4ec,
    roughness: 0.58,
  });

  const shoeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe4d4b6,
    roughness: 0.72,
  });

  // 落地接觸陰影
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.56),
    new THREE.MeshBasicMaterial({
      map: createFootContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.76,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.004;
  root.add(shadowPlane);

  // =========================================================
  // 骨盆與真 3D 立體百褶高腰短裙（真人比例：站姿骨盆 y = 0.84m）
  // =========================================================
  const STAND_PELVIS_Y = 0.84;
  const pelvis = new THREE.Group();
  pelvis.position.set(0, STAND_PELVIS_Y, 0);
  root.add(pelvis);

  const pelvisCore = makeLathePart(
    [
      [0.012, -0.065],
      [0.098, -0.045],
      [0.120, 0.010],
      [0.106, 0.078],
      [0.090, 0.120],
    ],
    28,
    safetyShortMat,
    1.05,
    0.80
  );
  pelvis.add(pelvisCore);

  const skirtPivot = new THREE.Group();
  pelvis.add(skirtPivot);

  // 真 3D 立體褶皺百褶裙（頂點波動塑形，光影立體真實！）
  const skirtPts = [
    [0.186, -0.245],
    [0.168, -0.155],
    [0.144, -0.045],
    [0.118, 0.055],
    [0.096, 0.125],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const skirtGeo = new THREE.LatheGeometry(skirtPts, 72);
  skirtGeo.scale(1.06, 1, 0.84);
  const skPos = skirtGeo.attributes.position;
  for (let i = 0; i < skPos.count; i++) {
    let x = skPos.getX(i);
    let y = skPos.getY(i);
    let z = skPos.getZ(i);
    const tDown = THREE.MathUtils.clamp((0.125 - y) / 0.37, 0, 1);
    const ang = Math.atan2(x, z);
    const pleat = Math.sin(ang * 18) * 0.0075 * Math.pow(tDown, 0.85);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      x += (x / r) * pleat;
      z += (z / r) * pleat;
    }
    skPos.setXYZ(i, x, y, z);
  }
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  skirtPivot.add(skirtMesh);

  const waistband = makeLathePart(
    [
      [0.098, 0.096],
      [0.099, 0.128],
    ],
    32,
    skirtMat,
    1.06,
    0.84
  );
  skirtPivot.add(waistband);

  // =========================================================
  // 纖細上半身：自然鎖骨膚色過渡 + 可可棕內搭 + 無稜角淡鵝黃開襟襯衫
  // =========================================================
  const spine = new THREE.Group();
  spine.position.set(0, 0.11, 0); // 世界 y = 0.95m
  pelvis.add(spine);

  const waistTee = makeLathePart(
    [
      [0.092, -0.015],
      [0.088, 0.060],
      [0.096, 0.155],
    ],
    28,
    cocoaTeeMat,
    1.06,
    0.78
  );
  spine.add(waistTee);

  const chest = new THREE.Group();
  chest.position.set(0, 0.145, 0); // 世界 y = 1.095m
  spine.add(chest);

  // 可可棕圓領內搭（自然貼身曲線，領口停在鎖骨下方 y = 0.188）
  const chestTee = makeLathePart(
    [
      [0.095, -0.015],
      [0.106, 0.055],
      [0.115, 0.120],
      [0.102, 0.172],
      [0.072, 0.194],
      [0.055, 0.200],
    ],
    32,
    cocoaTeeMat,
    1.14,
    0.78
  );
  chest.add(chestTee);

  // 圓領口上方的自然鎖骨／肩頸白皙肌膚過渡（讓項鍊優雅落在肌膚與領口之間）
  const upperChestSkin = makeLathePart(
    [
      [0.072, 0.184],
      [0.068, 0.202],
      [0.050, 0.222],
      [0.039, 0.236],
    ],
    28,
    skinMat,
    1.16,
    0.82
  );
  chest.add(upperChestSkin);

  // 可可棕細膩圓領滾邊
  const teeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.006, 10, 32), cocoaTeeMat);
  teeCollar.scale.set(1.12, 0.88, 1.0);
  teeCollar.rotation.x = Math.PI / 2 + 0.16;
  teeCollar.position.set(0, 0.193, 0.008);
  chest.add(teeCollar);

  // === 全曲面無稜角「淡鵝黃寬鬆開襟長袖襯衫」===
  const shirtGeo = new THREE.CylinderGeometry(
    0.106,
    0.146,
    0.385,
    40,
    16,
    true,
    Math.PI * 0.15,
    Math.PI * 1.70
  );
  const shPos = shirtGeo.attributes.position;
  for (let i = 0; i < shPos.count; i++) {
    let x = shPos.getX(i);
    let y = shPos.getY(i);
    let z = shPos.getZ(i);
    const tTop = (y + 0.1925) / 0.385; // 0 = 下襬, 1 = 肩線

    // 貼合真人肩頸寬度與微寬鬆垂墜輪廓
    const shoulderTaper = tTop > 0.78 ? 1.0 - ((tTop - 0.78) / 0.22) * 0.24 : 1.0;
    const hemWave = (1 - tTop) * Math.sin(Math.atan2(x, z) * 5) * 0.004;
    x = x * 1.18 * shoulderTaper;
    z = (z + hemWave) * 0.86 * shoulderTaper;

    // 胸前自然空間微膨
    if (z > 0 && tTop > 0.35 && tTop < 0.85) {
      z += Math.sin(((tTop - 0.35) / 0.50) * Math.PI) * 0.010;
    }

    shPos.setXYZ(i, x, y, z);
  }
  shirtGeo.computeVertexNormals();
  const shirtBack = new THREE.Mesh(shirtGeo, yellowShirtMat);
  shirtBack.position.set(0, 0.028, -0.004);
  shirtBack.castShadow = true;
  shirtBack.receiveShadow = true;
  chest.add(shirtBack);

  // 柔順圓潤微敞開前襟邊條 + 柔和自然翻領（徹底取代原本的方塊積木！）
  [-1, 1].forEach((side) => {
    const placketCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.056, 0.208, 0.068),
      new THREE.Vector3(side * 0.064, 0.125, 0.098),
      new THREE.Vector3(side * 0.072, 0.015, 0.104),
      new THREE.Vector3(side * 0.082, -0.158, 0.114),
    ]);
    const placketGeo = new THREE.TubeGeometry(placketCurve, 22, 0.011, 10, false);
    placketGeo.scale(1.0, 1.0, 0.55);
    const placket = new THREE.Mesh(placketGeo, yellowShirtMat);
    placket.castShadow = true;
    chest.add(placket);

    // 柔和貼肩襯衫領座＋翻領（平滑流線布料弧度）
    const lapel = makeSmoothCollarLapel(
      [
        [side * 0.022, 0.226, -0.044],
        [side * 0.056, 0.224, -0.012],
        [side * 0.072, 0.204, 0.044],
        [side * 0.060, 0.172, 0.084],
      ],
      0.016,
      0.42,
      yellowShirtMat
    );
    chest.add(lapel);
  });

  // 襯衫門襟上的 3 顆奶油貝殼小鈕扣
  [0.135, 0.045, -0.048].forEach((by, idx) => {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0038, 14), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(-0.066 - idx * 0.004, by, 0.102 + idx * 0.004);
    chest.add(btn);
  });

  // === 照片還原飾品 1：精緻銀細鍊圓環吊墜項鍊 ===
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.044, 0.214, 0.016),
    new THREE.Vector3(-0.036, 0.178, 0.072),
    new THREE.Vector3(0.0, 0.138, 0.092),
    new THREE.Vector3(0.036, 0.178, 0.072),
    new THREE.Vector3(0.044, 0.214, 0.016),
  ]);
  const chainMesh = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 28, 0.0018, 8, false), silverJewelMat);
  const pendantRing = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0022, 12, 24), silverJewelMat);
  pendantRing.position.set(0, 0.128, 0.095);
  const pendantSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.0036, 0), pearlGemMat);
  pendantSpark.position.set(0, 0.128, 0.097);
  chest.add(chainMesh, pendantRing, pendantSpark);

  // =========================================================
  // 無縫自然天鵝頸與 3D 雕塑寫實頭部（頭頂恰為 1.60m！）
  // =========================================================
  const neck = new THREE.Group();
  neck.position.set(0, 0.220, 0.002); // 世界 y = 1.315m
  chest.add(neck);

  // 脖子上下雙端深度貫穿胸腔與頭骨中心，無論怎麼轉頭都絕對不會懸空！
  const neckMesh = makeLathePart(
    [
      [0.048, -0.045],
      [0.041, -0.010],
      [0.037, 0.035],
      [0.037, 0.078],
      [0.042, 0.135], // 深埋入頭骨內部 6.8cm！
    ],
    24,
    skinMat,
    0.96,
    1.02
  );
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.068, 0.006); // 世界 y = 1.383m
  neck.add(head);

  // 高面數 3D 解剖學頭型雕塑（立體眼窩、鼻樑、雙唇與柔和下顎線）
  const headGeo = new THREE.SphereGeometry(0.100, 72, 56);
  headGeo.rotateY(-Math.PI / 2);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);

    // 1. 真人橢圓頭型比例（寬 15.8cm、高 21.2cm、前後深 18.4cm）
    x *= 0.79;
    y *= 1.06;
    z *= 0.92;

    // 2. 後腦勺飽滿自然弧度
    if (z < -0.01 && y > -0.03) {
      const backMask = THREE.MathUtils.smoothstep(-z, 0.01, 0.08);
      z -= backMask * 0.008;
    }

    // 3. 柔和亞洲女性鵝蛋小 V 臉下顎線
    if (y < -0.012) {
      const t = THREE.MathUtils.clamp((-0.012 - y) / 0.094, 0, 1);
      const jawTaper = Math.pow(t, 1.25) * 0.25;
      x *= 1.0 - jawTaper;
      // 下顎底微柔收，保留優雅下巴輪廓
      if (z > 0.02) {
        const chinCurve = Math.exp(-Math.pow((y - (-0.090)) / 0.022, 2)) * Math.exp(-Math.pow(x / 0.026, 2));
        z += chinCurve * 0.005;
      }
    }

    // 4. 臉部正面精細解剖雕塑
    if (z > 0.045) {
      // 溫柔眉骨微凸
      const browMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.026) / 0.022, 2)) *
        Math.exp(-Math.pow((y - 0.014) / 0.012, 2));
      z += browMask * 0.0032;

      // 自然眼窩微凹（讓眼睛真實深嵌於臉骨中）
      const socketMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.027) / 0.017, 2)) *
        Math.exp(-Math.pow((y - (-0.005)) / 0.012, 2));
      z -= socketMask * 0.0052;

      // 蘋果肌與顴骨柔和豐潤
      const cheekMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.042) / 0.024, 2)) *
        Math.exp(-Math.pow((y - (-0.030)) / 0.024, 2));
      z += cheekMask * 0.0042;
      x *= 1.0 + cheekMask * 0.03;

      // 連續立體鼻樑與小巧精緻鼻尖（中心對準 y = -0.033）
      const noseBridge =
        Math.exp(-Math.pow(x / 0.0095, 2)) *
        THREE.MathUtils.smoothstep(y, -0.040, -0.026) *
        (1.0 - THREE.MathUtils.smoothstep(y, -0.002, 0.015));
      const noseTip =
        Math.exp(-Math.pow(x / 0.0105, 2)) *
        Math.exp(-Math.pow((y - (-0.033)) / 0.0095, 2));
      const noseWings =
        Math.exp(-Math.pow((Math.abs(x) - 0.0105) / 0.0065, 2)) *
        Math.exp(-Math.pow((y - (-0.035)) / 0.0065, 2));
      z += noseBridge * 0.0075 + noseTip * 0.0135 + noseWings * 0.0042;

      // 柔美立體上下唇與唇下凹槽
      const upperLip =
        Math.exp(-Math.pow(x / 0.021, 2)) *
        Math.exp(-Math.pow((y - (-0.053)) / 0.007, 2));
      const lowerLip =
        Math.exp(-Math.pow(x / 0.019, 2)) *
        Math.exp(-Math.pow((y - (-0.064)) / 0.008, 2));
      const chinCrease =
        Math.exp(-Math.pow(x / 0.022, 2)) *
        Math.exp(-Math.pow((y - (-0.075)) / 0.007, 2));
      z += upperLip * 0.0048 + lowerLip * 0.0052 - chinCrease * 0.0026;
    }

    hp.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.set(0, 0.105, 0); // 頭心世界 y = 1.488m，頭頂世界 y = 1.594m
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // 精巧雙耳 + 照片還原飾品 2：右耳雙珠銀鑽垂墜小耳環
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.019, 16, 14), skinMat);
    ear.scale.set(0.36, 1.18, 0.72);
    ear.position.set(side * 0.078, 0.094, -0.006);
    ear.rotation.y = side * 0.24;
    ear.rotation.z = side * -0.10;
    head.add(ear);

    if (side === -1) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 12, 10), silverJewelMat);
      stud.position.set(side * 0.082, 0.076, 0.000);
      const dropWire = new THREE.Mesh(new THREE.CylinderGeometry(0.0010, 0.0010, 0.018, 8), silverJewelMat);
      dropWire.position.set(side * 0.083, 0.065, 0.002);
      const pearl1 = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 12, 10), pearlGemMat);
      pearl1.position.set(side * 0.083, 0.063, 0.002);
      const pearl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0050, 12, 10), pearlGemMat);
      pearl2.position.set(side * 0.084, 0.054, 0.003);
      head.add(stud, dropWire, pearl1, pearl2);
    }
  });

  // =========================================================
  // 寫實絲帶髮片：「透氣空氣瀏海 + 暖深棕及肩浪漫大波浪捲髮」
  // =========================================================
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.105, 0); // 與頭心對齊
  head.add(hairGroup);

  // 1. 貼合頭骨的飽滿內層髮冠（前額平滑收至髮際線露出額頭，後腦延伸至頸後防穿幫）
  const crownGeo = new THREE.SphereGeometry(0.105, 48, 36, 0, Math.PI * 2, 0, Math.PI * 0.78);
  const cp = crownGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    let x = cp.getX(i);
    let y = cp.getY(i);
    let z = cp.getZ(i);

    x *= 0.84;
    y *= 1.07;
    z *= 0.96;

    // 頭頂極柔和自然微中分溝槽
    if (y > 0.075) {
      const partGroove = Math.exp(-Math.pow(x / 0.014, 2)) * THREE.MathUtils.smoothstep(y, 0.075, 0.108);
      y -= partGroove * 0.0045;
    }

    // 前額區域 (z > 0.01) 平滑上提至自然髮際線，徹底透出乾淨額頭！
    if (z > 0.005 && y < 0.078) {
      const frontMask = THREE.MathUtils.smoothstep(z, 0.005, 0.085);
      const lift = (0.078 - y) * 0.78 * frontMask;
      y += lift;
      z *= 1.0 - 0.06 * frontMask;
    }

    // 耳前側邊收順，避免蓋住臉頰與右耳耳環
    if (z > -0.02 && Math.abs(x) > 0.06 && y < 0.02) {
      const sideMask = THREE.MathUtils.smoothstep(z, -0.02, 0.04);
      y += (0.02 - y) * 0.6 * sideMask;
    }

    cp.setXYZ(i, x, y, z);
  }
  crownGeo.computeVertexNormals();
  const crownMesh = new THREE.Mesh(crownGeo, hairMat);
  crownMesh.position.set(0, 0.003, -0.004);
  crownMesh.castShadow = true;
  hairGroup.add(crownMesh);

  // 2. 細緻多層次「透氣空氣瀏海」（11 束輕盈弧形絲帶，自然微偏散落於眉梢上）
  const bangSpecs = [
    // [末端X, 末端Y, 凸出Z, 寬度, 厚度, 尾端微撇]
    [-0.066, 0.000, 0.082, 0.0105, 0.0042, -0.006],
    [-0.052, 0.016, 0.090, 0.0085, 0.0034, -0.004],
    [-0.039, 0.024, 0.094, 0.0072, 0.0030, -0.003],
    [-0.025, 0.027, 0.096, 0.0068, 0.0028, -0.002],
    [-0.012, 0.024, 0.097, 0.0072, 0.0029, 0.001],
    [0.003, 0.028, 0.097, 0.0064, 0.0027, 0.002],
    [0.017, 0.025, 0.096, 0.0070, 0.0029, 0.003],
    [0.031, 0.026, 0.094, 0.0068, 0.0028, 0.004],
    [0.044, 0.021, 0.091, 0.0078, 0.0032, 0.005],
    [0.056, 0.012, 0.087, 0.0090, 0.0036, 0.006],
    [0.068, -0.004, 0.080, 0.0110, 0.0044, 0.007],
  ];

  bangSpecs.forEach(([tipX, tipY, midZ, hw, th, curl]) => {
    hairGroup.add(
      makeAiryBangRibbon(
        [
          [tipX * 0.22, 0.106, 0.012],
          [tipX * 0.65, 0.084, midZ * 0.84],
          [tipX * 0.96, 0.052, midZ * 1.03],
          [tipX + curl, tipY, midZ * 0.94],
        ],
        hw,
        th,
        hairMat
      )
    );
  });

  // 3. 動態「及肩浪漫大波浪捲髮」（從頭頂分線包覆頭型垂落，隨走路輕盈微擺！）
  const longHairPivot = new THREE.Group();
  longHairPivot.position.set(0, 0.015, -0.006);
  hairGroup.add(longHairPivot);

  // 左右兩側修顏大波浪層次（從頭頂圓潤包覆至胸肩，右耳微勾耳後露耳環！）
  [-1, 1].forEach((side) => {
    const isRight = side === -1;

    // 貼臉修飾鬢角波浪（右耳側微向後收，漂亮露出雙珠耳環）
    longHairPivot.add(
      makeWavyHairRibbon({
        crownStart: [side * 0.016, 0.092, 0.024],
        templePoint: [side * 0.079, 0.046, isRight ? 0.012 : 0.042],
        cheekPoint: [side * 0.088, -0.036, isRight ? 0.004 : 0.042],
        dropLength: 0.21,
        baseRadius: 0.017,
        flatRatio: 0.36,
        waveAmpX: 0.014 * side,
        waveAmpZ: 0.013,
        waveFreq: 1.65,
        phase: isRight ? 1.8 : 0.4,
        driftX: side * 0.022,
        driftZ: 0.020,
        hairMat,
      })
    );

    // 側邊豐盈大波浪主捲（垂落鎖骨與肩前）
    longHairPivot.add(
      makeWavyHairRibbon({
        crownStart: [side * 0.020, 0.094, 0.004],
        templePoint: [side * 0.086, 0.042, isRight ? -0.018 : 0.012],
        cheekPoint: [side * 0.098, -0.040, isRight ? -0.014 : 0.014],
        dropLength: 0.25,
        baseRadius: 0.022,
        flatRatio: 0.42,
        waveAmpX: 0.019 * side,
        waveAmpZ: 0.016,
        waveFreq: 1.85,
        phase: isRight ? 2.9 : 1.3,
        driftX: side * 0.032,
        driftZ: 0.016,
        hairMat,
      })
    );

    // 外側層次波浪捲（增加肩部浪漫蓬鬆空氣感）
    longHairPivot.add(
      makeWavyHairRibbon({
        crownStart: [side * 0.024, 0.092, -0.018],
        templePoint: [side * 0.088, 0.038, -0.036],
        cheekPoint: [side * 0.104, -0.044, -0.038],
        dropLength: 0.26,
        baseRadius: 0.023,
        flatRatio: 0.44,
        waveAmpX: 0.020 * side,
        waveAmpZ: 0.018,
        waveFreq: 1.8,
        phase: isRight ? 0.7 : 2.3,
        driftX: side * 0.038,
        driftZ: -0.004,
        hairMat,
      })
    );

    // 耳後內層填補捲（確保側面 360° 飽滿無縫）
    longHairPivot.add(
      makeWavyHairRibbon({
        crownStart: [side * 0.028, 0.090, -0.038],
        templePoint: [side * 0.082, 0.032, -0.064],
        cheekPoint: [side * 0.094, -0.050, -0.072],
        dropLength: 0.25,
        baseRadius: 0.024,
        flatRatio: 0.42,
        waveAmpX: 0.016 * side,
        waveAmpZ: 0.016,
        waveFreq: 1.75,
        phase: isRight ? 2.0 : 0.9,
        driftX: side * 0.028,
        driftZ: -0.022,
        hairMat,
      })
    );
  });

  // 後腦飽滿層次大波浪捲髮群（7 束交錯重疊，背面與側面都柔順浪漫）
  const backWaves = [
    { x: -0.074, z: -0.076, len: 0.25, r: 0.024, ph: 0.2 },
    { x: -0.050, z: -0.090, len: 0.26, r: 0.025, ph: 1.3 },
    { x: -0.024, z: -0.097, len: 0.27, r: 0.026, ph: 2.4 },
    { x: 0.000, z: -0.100, len: 0.27, r: 0.026, ph: 0.8 },
    { x: 0.024, z: -0.097, len: 0.27, r: 0.026, ph: 1.9 },
    { x: 0.050, z: -0.090, len: 0.26, r: 0.025, ph: 3.0 },
    { x: 0.074, z: -0.076, len: 0.25, r: 0.024, ph: 1.1 },
  ];

  backWaves.forEach((b) => {
    longHairPivot.add(
      makeWavyHairRibbon({
        crownStart: [b.x * 0.28, 0.088, -0.032],
        templePoint: [b.x * 0.84, 0.034, b.z * 0.86],
        cheekPoint: [b.x, -0.048, b.z],
        dropLength: b.len,
        baseRadius: b.r,
        flatRatio: 0.42,
        waveAmpX: 0.015,
        waveAmpZ: 0.016,
        waveFreq: 1.8,
        phase: b.ph,
        driftX: b.x * 0.22,
        driftZ: -0.036,
        hairMat,
      })
    );
  });

  // =========================================================
  // 纖細雙臂：柔順落肩淡鵝黃長袖 + 纖細手腕與修長手掌 + 黑髮圈
  // =========================================================
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.156, 0.188, -0.004);
    chest.add(shoulder);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 16), yellowShirtMat);
    cap.scale.set(0.95, 1.02, 0.96);
    cap.castShadow = true;
    shoulder.add(cap);

    const upperSleeve = makeLathePart(
      [
        [0.035, -0.245],
        [0.040, -0.145],
        [0.044, -0.040],
        [0.044, 0.0],
      ],
      20,
      yellowShirtMat
    );
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.245, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 12), yellowShirtMat);
    elbow.add(elbowCap);

    // 七分微捲淡鵝黃前臂袖
    const lowerSleeve = makeLathePart(
      [
        [0.035, -0.160],
        [0.038, -0.080],
        [0.035, 0.0],
      ],
      20,
      yellowShirtMat
    );
    elbow.add(lowerSleeve);

    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 10, 22), yellowShirtMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.y = -0.156;
    elbow.add(sleeveCuff);

    const wristSkin = makeLathePart(
      [
        [0.018, -0.225],
        [0.021, -0.184],
        [0.025, -0.148],
      ],
      16,
      skinMat
    );
    elbow.add(wristSkin);

    // 照片還原飾品 3：右手腕黑色細髮圈
    if (side === -1) {
      const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0032, 8, 22), hairTieMat);
      hairTie.rotation.x = Math.PI / 2 + 0.14;
      hairTie.position.y = -0.200;
      elbow.add(hairTie);
    }

    // 纖細柔和寫實手掌與自然手指輪廓
    const hand = new THREE.Group();
    hand.position.set(0, -0.228, 0);
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 14), skinMat);
    palm.scale.set(0.56, 1.15, 0.92);
    palm.position.set(0, -0.026, 0.003);
    palm.castShadow = true;
    hand.add(palm);

    // 四指柔順自然併攏曲面
    [-0.013, -0.004, 0.005, 0.014].forEach((fz, idx) => {
      const len = [0.034, 0.040, 0.038, 0.030][idx];
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0046, len, 6, 10), skinMat);
      finger.position.set(side * -0.002, -0.058 - len * 0.35, fz + 0.002);
      finger.rotation.z = side * -0.08;
      hand.add(finger);
    });

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0056, 0.022, 6, 10), skinMat);
    thumb.position.set(-side * 0.008, -0.032, 0.022);
    thumb.rotation.x = 0.52;
    thumb.rotation.z = -side * 0.30;
    hand.add(thumb);

    return { shoulder, elbow, hand };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // =========================================================
  // 纖細勻稱雙腿、白短襪與奶白德訓小白鞋（貼地精準 y = 0.000m）
  // =========================================================
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.072, -0.02, 0); // 世界 y = 0.82m
    pelvis.add(hip);

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), safetyShortMat);
    hip.add(hipBall);

    const thighMesh = makeLathePart(
      [
        [0.038, -0.38],
        [0.046, -0.24],
        [0.055, -0.08],
        [0.057, 0.0],
      ],
      22,
      skinMat
    );
    hip.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0); // 世界 y = 0.44m
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.037, 14, 12), skinMat);
    knee.add(kneeCap);

    const shinMesh = makeLathePart(
      [
        [0.026, -0.38],
        [0.033, -0.25],
        [0.041, -0.12],
        [0.037, 0.0],
      ],
      22,
      skinMat
    );
    knee.add(shinMesh);

    const sock = makeLathePart(
      [
        [0.029, -0.382],
        [0.030, -0.295],
        [0.032, -0.270],
      ],
      18,
      sockMat
    );
    knee.add(sock);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.38, 0); // 世界 y = 0.06m
    knee.add(ankle);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.06, 0); // 鞋底貼地 y = 0.000m
    ankle.add(shoeGroup);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.122, 10, 18), sockMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.02, 1.0, 0.34);
    sole.position.set(0, 0.015, 0.038);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.100, 10, 18), shoeUpperMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(0.95, 1.0, 0.70);
    upper.position.set(0, 0.040, 0.034);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const toeTrim = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), shoeTrimMat);
    toeTrim.scale.set(0.94, 0.54, 1.08);
    toeTrim.position.set(0, 0.033, 0.092);
    shoeGroup.add(toeTrim);

    return { hip, knee, ankle };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // =========================================================
  // 5. 全身平滑動作混合與眨眼視線引擎（完整相容原本 API）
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
    blinkTimer: 2.8,
    blinkHold: 0,
    isBlinkingNow: false,
    lookYaw: 0,
    lookPitch: 0,
    targetLookYaw: 0,
    targetLookPitch: 0,
    idleLookTimer: 2.2,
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
      yellowShirtMat.sheenColor.set(0xfffbe2);
    }
  }

  function setLookTarget(yawRad, pitchRad = 0) {
    animState.targetLookYaw = THREE.MathUtils.clamp(yawRad, -0.72, 0.72);
    animState.targetLookPitch = THREE.MathUtils.clamp(pitchRad, -0.32, 0.32);
  }

  function update(dt, elapsed) {
    // 1. 自然眨眼（同步切換 Color 與 Roughness，閉眼時無眼球反光）
    if (animState.blinkHold > 0) {
      animState.blinkHold -= dt;
      if (animState.blinkHold <= 0 && animState.isBlinkingNow) {
        animState.isBlinkingNow = false;
        faceMat.map = faceTex.openColor;
        faceMat.roughnessMap = faceTex.openRough;
        faceMat.needsUpdate = true;
        animState.blinkTimer = 2.6 + Math.random() * 3.6;
      }
    } else {
      animState.blinkTimer -= dt;
      if (animState.blinkTimer <= 0) {
        animState.isBlinkingNow = true;
        animState.blinkHold = 0.13;
        faceMat.map = faceTex.blinkColor;
        faceMat.roughnessMap = faceTex.blinkRough;
        faceMat.needsUpdate = true;
      }
    }

    // 2. 靜止時柔和自然張望
    if (animState.mode === 'idle' || animState.mode === 'sit') {
      animState.idleLookTimer -= dt;
      if (animState.idleLookTimer <= 0) {
        animState.idleLookTimer = 2.2 + Math.random() * 3.0;
        if (animState.mode === 'sit' && animState.sitStyle === 'sofa') {
          animState.targetLookYaw = (Math.random() - 0.5) * 0.22;
          animState.targetLookPitch = (Math.random() - 0.5) * 0.07;
        } else {
          animState.targetLookYaw = (Math.random() - 0.5) * 0.44;
          animState.targetLookPitch = (Math.random() - 0.5) * 0.10;
        }
      }
    } else if (animState.mode === 'walk') {
      animState.targetLookYaw = 0;
      animState.targetLookPitch = 0;
    }

    animState.lookYaw = damp(animState.lookYaw, animState.targetLookYaw, 5.2, dt);
    animState.lookPitch = damp(animState.lookPitch, animState.targetLookPitch, 5.2, dt);

    const breath = Math.sin(elapsed * 2.1);
    const lambda = 11.5;

    let pelvY = STAND_PELVIS_Y;
    let pelvZ = 0;
    let pelvRotX = 0;
    let pelvRotY = 0;
    let pelvRotZ = 0;

    let spineRotX = 0.015 + breath * 0.010;
    let spineRotY = 0;
    let chestRotX = breath * 0.010;
    let chestRotY = 0;
    let headTiltZ = Math.sin(elapsed * 0.8) * 0.032;
    let skirtRotX = 0;

    let lHipX = 0, lHipZ = 0.025;
    let rHipX = 0, rHipZ = -0.025;
    let lKneeX = 0.02, rKneeX = 0.02;
    let lAnkleX = -0.01, rAnkleX = -0.01;

    let lShX = 0.03, lShZ = 0.11;
    let rShX = 0.03, rShZ = -0.11;
    let lElbX = -0.16, rElbX = -0.16;

    let hairSwayX = 0;
    let hairSwayZ = 0;

    if (animState.mode === 'walk' && animState.moveSpeed > 0.04) {
      const spd = animState.moveSpeed;
      const runFactor = THREE.MathUtils.clamp((spd - 1.5) / 1.3, 0, 1);
      const strideFreq = 3.4 + runFactor * 0.6;
      animState.walkPhase += spd * dt * strideFreq;

      const ph = animState.walkPhase;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const amp = THREE.MathUtils.clamp(spd / 1.3, 0.35, 1.25);

      pelvY = STAND_PELVIS_Y - 0.014 + Math.abs(c) * (0.024 + runFactor * 0.016);
      pelvRotX = 0.04 + runFactor * 0.08;
      pelvRotY = s * 0.075 * amp;
      pelvRotZ = -s * 0.032 * amp;

      spineRotY = -s * 0.055 * amp;
      chestRotY = -s * 0.075 * amp;
      headTiltZ = s * 0.03 * amp;

      const legAmp = (0.44 + runFactor * 0.22) * Math.min(amp, 1.12);
      lHipX = -s * legAmp;
      rHipX = s * legAmp;
      lHipZ = 0.02;
      rHipZ = -0.02;

      lKneeX = Math.max(0.03, (c > 0 ? c : 0.1 * Math.abs(c)) * (0.66 + runFactor * 0.30) * amp);
      rKneeX = Math.max(0.03, (-c > 0 ? -c : 0.1 * Math.abs(c)) * (0.66 + runFactor * 0.30) * amp);

      lAnkleX = s * 0.13 - lKneeX * 0.24;
      rAnkleX = -s * 0.13 - rKneeX * 0.24;

      const armAmp = (0.38 + runFactor * 0.24) * Math.min(amp, 1.12);
      lShX = s * armAmp;
      rShX = -s * armAmp;
      lShZ = 0.12;
      rShZ = -0.12;
      lElbX = -0.24 - runFactor * 0.48 - Math.max(0, -s) * 0.22;
      rElbX = -0.24 - runFactor * 0.48 - Math.max(0, s) * 0.22;

      hairSwayX = 0.06 + runFactor * 0.10 + Math.abs(c) * 0.03;
      hairSwayZ = -s * 0.05 * amp;
    } else if (animState.mode === 'crouch') {
      pelvY = 0.56;
      pelvZ = -0.04;
      pelvRotX = 0.16;
      spineRotX = 0.14;
      skirtRotX = -0.22;

      lHipX = -1.05;
      rHipX = -1.00;
      lHipZ = 0.06;
      rHipZ = -0.06;
      lKneeX = 1.60;
      rKneeX = 1.54;
      lAnkleX = -0.56;
      rAnkleX = -0.56;

      lShX = -0.32;
      rShX = -0.32;
      lShZ = 0.14;
      rShZ = -0.14;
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
        lShZ = 0.12;
        rShZ = -0.12;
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
        lShZ = 0.22;
        rShZ = -0.22;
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
        lShZ = 0.12;
        rShZ = -0.12;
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
      lShZ = 0.12;
      rShZ = -0.10 + stir * 0.08;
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
      pelvRotZ = sway * 0.014;
      lShX = 0.03 + breath * 0.010;
      rShX = 0.03 + breath * 0.010;
      lShZ = 0.11 + breath * 0.012;
      rShZ = -0.11 - breath * 0.012;
      lElbX = -0.18;
      rElbX = -0.18;
      hairSwayZ = sway * 0.014;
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
