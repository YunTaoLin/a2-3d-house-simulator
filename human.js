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
// 1. 高解析 2048×1024 甜美精緻 PBR 臉部貼圖組（Color / Roughness / Bump）
// =========================================================
function createRealisticFaceTextures() {
  const w = 2048;
  const h = 1024;
  const cx = 1024;

  // 座標已與 3D 頭型雕塑精準對齊（x_scale=0.81, y_scale=1.05，維持 160cm 原比例）
  // 採可愛幼態「短中庭」黃金比例：眼位略下移、眉眼鼻唇集中柔和
  const eyeY = 582;
  const eyeOffsetX = 128;
  const browY = 516;
  const noseY = 656;
  const mouthY = 716;

  function buildFaceCanvas(isBlinking) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    // --- 基底膚色（清透暖蜜桃象牙白，與頸部膚色無縫銜接）---
    const baseGrad = ctx.createLinearGradient(0, 180, 0, 960);
    baseGrad.addColorStop(0, '#fae0d1');
    baseGrad.addColorStop(0.35, '#fde8db');
    baseGrad.addColorStop(0.75, '#fbe0d1');
    baseGrad.addColorStop(1, '#f7d8c8');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // 臉部柔和氣色漸層輔助
    const drawRadialTint = (x, y, rx, ry, innerColor, outerColor) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
      g.addColorStop(0, innerColor);
      g.addColorStop(1, outerColor);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 額頭、臉中與鼻樑清透提亮
    drawRadialTint(cx, 470, 210, 100, 'rgba(255, 249, 244, 0.30)', 'rgba(255, 249, 244, 0)');
    drawRadialTint(cx, 616, 26, 48, 'rgba(255, 251, 247, 0.28)', 'rgba(255, 251, 247, 0)');

    // 甜美粉嫩蘋果肌腮紅（在明亮室內 ACES 曝光下依然溫柔顯色）
    [-1, 1].forEach((side) => {
      // 主腮紅：眼下蘋果肌暖粉橘蜜桃色
      drawRadialTint(
        cx + side * 158,
        eyeY + 60,
        118,
        66,
        'rgba(246, 118, 128, 0.44)',
        'rgba(246, 118, 128, 0)'
      );
      // 腮紅核心甜美嫩粉光澤
      drawRadialTint(
        cx + side * 144,
        eyeY + 52,
        58,
        34,
        'rgba(255, 146, 156, 0.30)',
        'rgba(255, 146, 156, 0)'
      );
      // 下眼瞼微粉透亮
      drawRadialTint(
        cx + side * eyeOffsetX,
        eyeY + 42,
        62,
        22,
        'rgba(244, 150, 152, 0.22)',
        'rgba(244, 150, 152, 0)'
      );
      // 臉緣極淡暖桃過渡
      drawRadialTint(
        cx + side * 295,
        690,
        100,
        120,
        'rgba(216, 156, 138, 0.08)',
        'rgba(216, 156, 138, 0)'
      );
    });

    // 鼻尖與下巴微粉暖色點綴
    drawRadialTint(cx, noseY - 2, 26, 16, 'rgba(248, 142, 142, 0.24)', 'rgba(248, 142, 142, 0)');
    drawRadialTint(cx, mouthY + 76, 56, 26, 'rgba(255, 244, 238, 0.20)', 'rgba(255, 244, 238, 0)');

    // --- 1. 溫柔暖栗棕柔和彎月眉 ---
    const drawBrow = (side) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(84, 52, 38, 0.56)';
      ctx.lineWidth = 9.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * 60, browY + 8);
      ctx.quadraticCurveTo(cx + side * 132, browY - 12, cx + side * 202, browY + 9);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(66, 40, 30, 0.52)';
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.moveTo(cx + side * 66, browY + 7);
      ctx.quadraticCurveTo(cx + side * 132, browY - 10, cx + side * 194, browY + 7);
      ctx.stroke();
      ctx.restore();
    };
    drawBrow(-1);
    drawBrow(1);

    // --- 2. 甜美深邃星光大眼（高對比濃醇暖棕琥珀虹膜＋閃亮星光＋流線美睫）---
    const drawEye = (side) => {
      const ex = cx + side * eyeOffsetX;
      const ey = eyeY;

      if (isBlinking) {
        ctx.save();
        // 笑眼彎彎甜美閉眼弧線
        ctx.strokeStyle = '#241410';
        ctx.lineWidth = 9.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - side * 62, ey + 10);
        ctx.quadraticCurveTo(ex + side * 4, ey - 16, ex + side * 68, ey + 8);
        ctx.stroke();

        // 柔和雙眼皮折線
        ctx.strokeStyle = 'rgba(155, 102, 82, 0.38)';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(ex - side * 52, ey - 18);
        ctx.quadraticCurveTo(ex + side * 2, ey - 36, ex + side * 58, ey - 16);
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.save();
      // 飽滿圓潤甜美大眼輪廓（清晰溫柔微杏仁圓眼）
      const traceEyePath = () => {
        ctx.beginPath();
        ctx.moveTo(ex - side * 64, ey + 12); // 溫柔內眼角
        ctx.bezierCurveTo(
          ex - side * 38, ey - 54,
          ex + side * 38, ey - 56,
          ex + side * 72, ey + 5 // 微翹甜美外眼角
        );
        ctx.bezierCurveTo(
          ex + side * 42, ey + 44,
          ex - side * 36, ey + 44,
          ex - side * 64, ey + 12
        );
        ctx.closePath();
      };

      // 清澈柔白眼白（微暖白底＋外緣極柔微影）
      traceEyePath();
      const scleraGrad = ctx.createRadialGradient(ex, ey + 6, 16, ex, ey, 80);
      scleraGrad.addColorStop(0, '#ffffff');
      scleraGrad.addColorStop(0.76, '#fbf5f3');
      scleraGrad.addColorStop(1, '#e8d5d0');
      ctx.fillStyle = scleraGrad;
      ctx.fill();

      ctx.save();
      traceEyePath();
      ctx.clip();

      // 內眼角柔和粉紅點綴
      ctx.fillStyle = 'rgba(238, 148, 148, 0.45)';
      ctx.beginPath();
      ctx.ellipse(ex - side * 60, ey + 12, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 大而清澈的濃醇暖棕大虹膜（補償球面 x/y ≈ 1.30 比例，渲染後呈圓潤玻璃珠萌眼！）
      const irisRx = 53;
      const irisRy = 42;
      const ix = ex - side * 1.5;
      const iy = ey + 2.5;

      // 1) 清晰濃郁深可可外環（遠距觀看眼神依然立體深邃！）
      ctx.fillStyle = '#180d0a';
      ctx.beginPath();
      ctx.ellipse(ix, iy, irisRx, irisRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 深邃濃醇巧克力棕至暖焦糖琥珀漸層（上半部深邃、下半部微透暖光）
      const irisGrad = ctx.createLinearGradient(ix, iy - irisRy, ix, iy + irisRy);
      irisGrad.addColorStop(0.0, '#170c09');
      irisGrad.addColorStop(0.42, '#341c13');
      irisGrad.addColorStop(0.74, '#63361f');
      irisGrad.addColorStop(1.0, '#9c5c30');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy, irisRx * 0.89, irisRy * 0.89, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) 虹膜最下緣璀璨暖金琥珀月牙（細緻收斂於下緣 30%，不洗白深邃眸色）
      const lowerGlow = ctx.createRadialGradient(ix, iy + irisRy * 0.56, 3, ix, iy + irisRy * 0.50, irisRx * 0.56);
      lowerGlow.addColorStop(0, 'rgba(236, 174, 102, 0.85)');
      lowerGlow.addColorStop(0.55, 'rgba(198, 122, 62, 0.42)');
      lowerGlow.addColorStop(1, 'rgba(198, 122, 62, 0)');
      ctx.fillStyle = lowerGlow;
      ctx.beginPath();
      ctx.ellipse(ix, iy + irisRy * 0.44, irisRx * 0.68, irisRy * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4) 細膩放射狀微光紋理
      ctx.strokeStyle = 'rgba(235, 182, 130, 0.16)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 20; k++) {
        const ang = (k / 20) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ix + Math.cos(ang) * 20, iy + Math.sin(ang) * 16);
        ctx.lineTo(ix + Math.cos(ang) * 44, iy + Math.sin(ang) * 35);
        ctx.stroke();
      }

      // 5) 圓潤濃黑大瞳孔（清楚聚光、水靈可愛！）
      const pupilGrad = ctx.createRadialGradient(ix, iy - 2, 4, ix, iy - 2, 26);
      pupilGrad.addColorStop(0, '#090404');
      pupilGrad.addColorStop(0.76, '#140908');
      pupilGrad.addColorStop(1, 'rgba(20, 9, 8, 0)');
      ctx.fillStyle = pupilGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy - 2, 26, 21, 0, 0, Math.PI * 2);
      ctx.fill();

      // 6) 上眼皮柔和陰影（立體層次）
      const lidShadow = ctx.createLinearGradient(ex, ey - 44, ex, ey - 8);
      lidShadow.addColorStop(0, 'rgba(24, 12, 12, 0.48)');
      lidShadow.addColorStop(0.65, 'rgba(24, 12, 12, 0.16)');
      lidShadow.addColorStop(1, 'rgba(24, 12, 12, 0)');
      ctx.fillStyle = lidShadow;
      ctx.fillRect(ex - 76, ey - 50, 152, 46);

      // 7) 精緻清透星光高光（適中比例，讓深邃大眼閃亮不泛白！）
      ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
      ctx.beginPath();
      ctx.ellipse(ix - 17, iy - 13, 12.2, 9.6, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 248, 0.92)';
      ctx.beginPath();
      ctx.ellipse(ix + 18, iy + 13, 5.6, 4.4, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.ellipse(ix + 16, iy - 14, 3.4, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 柔順流線濃密上眼睫毛（平滑優雅眼線＋眼尾甜美微揚羽翼，完全去除雜亂毛刺！）
      ctx.fillStyle = '#1e100d';
      ctx.beginPath();
      ctx.moveTo(ex - side * 66, ey + 12);
      ctx.bezierCurveTo(ex - side * 38, ey - 60, ex + side * 38, ey - 64, ex + side * 80, ey - 5);
      ctx.quadraticCurveTo(ex + side * 85, ey + 2, ex + side * 72, ey + 8);
      ctx.bezierCurveTo(ex + side * 38, ey - 42, ex - side * 36, ey - 42, ex - side * 62, ey + 15);
      ctx.closePath();
      ctx.fill();

      // 眼尾兩束極細緻柔和微翹小睫毛（順著弧度延伸，甜美不雜亂）
      ctx.strokeStyle = '#22120f';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(ex + side * 66, ey - 10);
      ctx.quadraticCurveTo(ex + side * 78, ey - 16, ex + side * 85, ey - 22);
      ctx.stroke();
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(ex + side * 54, ey - 26);
      ctx.quadraticCurveTo(ex + side * 66, ey - 34, ex + side * 74, ey - 40);
      ctx.stroke();

      // 溫柔可可棕下眼線（柔化眼眶，自然放大眼神）
      ctx.strokeStyle = 'rgba(138, 86, 76, 0.48)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 52, ey + 18);
      ctx.bezierCurveTo(ex - side * 20, ey + 42, ex + side * 28, ey + 42, ex + side * 64, ey + 12);
      ctx.stroke();

      // 甜美流暢扇形雙眼皮折線
      ctx.strokeStyle = 'rgba(154, 96, 78, 0.46)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(ex - side * 56, ey - 10);
      ctx.bezierCurveTo(ex - side * 24, ey - 68, ex + side * 32, ey - 68, ex + side * 68, ey - 18);
      ctx.stroke();

      // 清透甜美微笑臥蠶（亮面＋極柔淡微影）
      ctx.strokeStyle = 'rgba(255, 248, 242, 0.46)';
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      ctx.moveTo(ex - 40, ey + 48);
      ctx.quadraticCurveTo(ex, ey + 56, ex + 40, ey + 48);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(196, 130, 114, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - 36, ey + 58);
      ctx.quadraticCurveTo(ex, ey + 64, ex + 36, ey + 58);
      ctx.stroke();
      ctx.restore();
    };
    drawEye(-1);
    drawEye(1);

    // --- 3. 精緻小巧微翹鼻（只留極精巧的暖桃鼻底微影＋鼻尖亮點）---
    drawRadialTint(cx, noseY + 9, 20, 7, 'rgba(186, 118, 98, 0.28)', 'rgba(186, 118, 98, 0)');
    drawRadialTint(cx, noseY - 4, 12, 7, 'rgba(255, 250, 246, 0.50)', 'rgba(255, 250, 246, 0)');

    // --- 4. 甜美溫柔閉口微笑（水潤珊瑚粉柔唇＋自然微揚甜美弧度，不嘟嘴更親切！）---
    ctx.save();
    // 嘴角微笑淡柔甜美窩影
    [-1, 1].forEach((side) => {
      drawRadialTint(cx + side * 72, mouthY - 6, 18, 11, 'rgba(188, 114, 108, 0.20)', 'rgba(188, 114, 108, 0)');
    });

    // 上唇水潤珊瑚粉漸層（自然舒展的甜美微笑弧度）
    const upperLipGrad = ctx.createLinearGradient(cx, mouthY - 14, cx, mouthY + 10);
    upperLipGrad.addColorStop(0, 'rgba(244, 146, 150, 0.72)');
    upperLipGrad.addColorStop(0.55, '#ea7d86');
    upperLipGrad.addColorStop(1, '#d4606b');
    ctx.fillStyle = upperLipGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 68, mouthY - 5);
    ctx.bezierCurveTo(cx - 40, mouthY - 8, cx - 16, mouthY - 12, cx, mouthY - 4);
    ctx.bezierCurveTo(cx + 16, mouthY - 12, cx + 40, mouthY - 8, cx + 68, mouthY - 5);
    ctx.quadraticCurveTo(cx, mouthY + 14, cx - 68, mouthY - 5);
    ctx.closePath();
    ctx.fill();

    // 柔和果凍感草莓下唇（寬柔優雅弧度，避免小三角嘟嘴感）
    const lowerLipGrad = ctx.createLinearGradient(cx, mouthY + 5, cx, mouthY + 30);
    lowerLipGrad.addColorStop(0, '#dc6c76');
    lowerLipGrad.addColorStop(0.55, '#f09199');
    lowerLipGrad.addColorStop(1, 'rgba(248, 170, 168, 0.14)');
    ctx.fillStyle = lowerLipGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 62, mouthY - 3);
    ctx.quadraticCurveTo(cx, mouthY + 14, cx + 62, mouthY - 3);
    ctx.bezierCurveTo(cx + 42, mouthY + 26, cx + 18, mouthY + 29, cx, mouthY + 29);
    ctx.bezierCurveTo(cx - 18, mouthY + 29, cx - 42, mouthY + 26, cx - 62, mouthY - 3);
    ctx.closePath();
    ctx.fill();

    // 清晰甜美上揚微笑唇線（溫暖親切的彎月笑意！）
    ctx.strokeStyle = '#923844';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 70, mouthY - 6);
    ctx.quadraticCurveTo(cx - 28, mouthY + 12, cx, mouthY + 9);
    ctx.quadraticCurveTo(cx + 28, mouthY + 12, cx + 70, mouthY - 6);
    ctx.stroke();

    // 微笑嘴角可愛微揚小收尾
    ctx.fillStyle = 'rgba(146, 56, 68, 0.58)';
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(cx + side * 69, mouthY - 6, 4.4, 2.5, side * -0.42, 0, Math.PI * 2);
      ctx.fill();
    });

    // 下唇水潤玻璃唇高光 + 柔和下唇小陰影
    drawRadialTint(cx - 8, mouthY + 19, 24, 5.5, 'rgba(255, 242, 240, 0.66)', 'rgba(255, 242, 240, 0)');
    drawRadialTint(cx + 16, mouthY + 18, 10, 3.8, 'rgba(255, 246, 244, 0.46)', 'rgba(255, 246, 244, 0)');
    drawRadialTint(cx, mouthY + 38, 36, 8, 'rgba(196, 130, 114, 0.14)', 'rgba(196, 130, 114, 0)');
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  // --- PBR 粗糙度貼圖（注意：眼部採柔緞微光 ~0.44，避免室內強白光整片反白洗淡濃醇眼眸！）---
  function buildRoughnessTex(isBlinking) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    // 皮膚清透柔霧瓷肌 (~0.62)
    ctx.fillStyle = 'rgb(160, 160, 160)';
    ctx.fillRect(0, 0, w, h);

    // 鼻尖柔光 (~0.52)
    ctx.fillStyle = 'rgb(134, 134, 134)';
    ctx.beginPath();
    ctx.ellipse(cx, noseY - 4, 20, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 雙唇柔潤果凍微光 (~0.36)
    ctx.fillStyle = 'rgb(92, 92, 92)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 12, 56, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眉毛霧面 (~0.85)
    ctx.fillStyle = 'rgb(218, 218, 218)';
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(cx + side * eyeOffsetX, browY, 70, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 睜眼時：保留柔緞清透光澤 (~0.44)，讓濃醇大眼與手繪星光不被白光反白蓋掉！
    if (!isBlinking) {
      ctx.fillStyle = 'rgb(112, 112, 112)';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(cx + side * eyeOffsetX, eyeY + 2, 66, 44, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // --- 細緻平滑五官凹凸貼圖（呈現乾淨可愛瓷肌）---
  function buildBumpTex() {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(128, 128, 128)';
    ctx.fillRect(0, 0, w, h);

    // 雙眼皮柔和折線
    ctx.strokeStyle = 'rgb(112, 112, 112)';
    ctx.lineWidth = 3.5;
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.beginPath();
      ctx.moveTo(ex - side * 56, eyeY - 10);
      ctx.bezierCurveTo(ex - side * 24, eyeY - 68, ex + side * 32, eyeY - 68, ex + side * 68, eyeY - 18);
      ctx.stroke();
    });

    // 柔和下唇微立體感
    ctx.fillStyle = 'rgb(142, 142, 142)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 20, 44, 12, 0, 0, Math.PI * 2);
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
// 2. 暖栗棕柔順細密髮絲貼圖組（垂直髮流＋絲滑光澤）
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

  // 溫柔暖栗巧克力棕基底（在明亮室內光下依舊飽滿柔亮不泛灰）
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#2b1a13');
  baseGrad.addColorStop(0.45, '#422a20');
  baseGrad.addColorStop(1, '#301d15');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = 'rgb(128, 128, 128)';
  bctx.fillRect(0, 0, size, size);

  // 高密度縱向柔順細髮絲
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const wLine = 0.7 + Math.random() * 1.4;
    const tone = Math.random();
    if (tone > 0.72) {
      ctx.strokeStyle = 'rgba(136, 94, 68, 0.36)';
      bctx.strokeStyle = 'rgba(176, 176, 176, 0.40)';
    } else if (tone > 0.35) {
      ctx.strokeStyle = 'rgba(78, 52, 39, 0.36)';
      bctx.strokeStyle = 'rgba(140, 140, 140, 0.32)';
    } else {
      ctx.strokeStyle = 'rgba(28, 16, 12, 0.44)';
      bctx.strokeStyle = 'rgba(88, 88, 88, 0.42)';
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
  const halo = ctx.createLinearGradient(0, size * 0.16, 0, size * 0.42);
  halo.addColorStop(0, 'rgba(182, 134, 102, 0)');
  halo.addColorStop(0.5, 'rgba(182, 134, 102, 0.22)');
  halo.addColorStop(1, 'rgba(182, 134, 102, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, size * 0.16, size, size * 0.26);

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

    const rootEase = THREE.MathUtils.smoothstep(t, 0.0, 0.14) * 0.55 + 0.45;
    const tipTaper = t > 0.60 ? 1.0 - Math.pow((t - 0.60) / 0.40, 1.55) * 0.62 : 1.0;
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
    color: 0xfbe0d1,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.20,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffd2be),
  });

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex.openColor,
    roughnessMap: faceTex.openRough,
    bumpMap: faceTex.bump,
    bumpScale: 0.0006,
    color: 0xffffff,
    roughness: 1.0, // 由 roughnessMap 精細控制各部位反光
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xffd6c4),
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairTex.colorTex,
    bumpMap: hairTex.bumpTex,
    bumpScale: 0.0020,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    sheen: 0.30,
    sheenRoughness: 0.46,
    sheenColor: new THREE.Color(0x8a614a),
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
      polygonOffset: true,
      polygonOffsetFactor: -2,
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

  // 脖子上下雙端深度貫穿胸腔與頭骨中心，維持原頸長與身高，微調纖細曲線更顯秀氣
  const neckMesh = makeLathePart(
    [
      [0.046, -0.045],
      [0.039, -0.010],
      [0.034, 0.035],
      [0.0335, 0.078],
      [0.039, 0.135], // 深埋入頭骨內部 6.8cm！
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

  // 高面數 3D 甜美幼態頭型雕塑（完全維持 160cm 身高與頭圍比例，柔化眼窩與鼻唇避免生硬陰影）
  const headGeo = new THREE.SphereGeometry(0.100, 72, 56);
  headGeo.rotateY(-Math.PI / 2);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);

    // 1. 維持真人頭身比例（寬 16.2cm、高 21.0cm、前後深 18.4cm，頭頂約 1.60m）
    x *= 0.81;
    y *= 1.05;
    z *= 0.92;

    // 2. 後腦勺飽滿自然弧度
    if (z < -0.01 && y > -0.03) {
      const backMask = THREE.MathUtils.smoothstep(-z, 0.01, 0.08);
      z -= backMask * 0.008;
    }

    // 3. 柔和澎潤甜美下顎線（保留一點少女蘋果肌圓潤感，柔順收至小巧圓下巴）
    if (y < -0.022) {
      const t = THREE.MathUtils.clamp((-0.022 - y) / 0.084, 0, 1);
      const jawTaper = Math.pow(t, 1.45) * 0.24;
      x *= 1.0 - jawTaper;
      if (z > 0.02) {
        const chinCurve = Math.exp(-Math.pow((y - (-0.088)) / 0.024, 2)) * Math.exp(-Math.pow(x / 0.028, 2));
        z += chinCurve * 0.0032;
      }
    }

    // 4. 臉部正面甜美細緻雕塑（平滑柔光，精準對齊短中庭可愛五官）
    if (z > 0.045) {
      // 極輕微眉骨過渡
      const browMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.030) / 0.024, 2)) *
        Math.exp(-Math.pow((y - 0.002) / 0.014, 2));
      z += browMask * 0.0012;

      // 極淺眼周平順微凹（保持眼睛受光均勻明亮！）
      const socketMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.031) / 0.022, 2)) *
        Math.exp(-Math.pow((y - (-0.022)) / 0.015, 2));
      z -= socketMask * 0.0010;

      // 澎潤少女蘋果肌
      const cheekMask =
        Math.exp(-Math.pow((Math.abs(x) - 0.044) / 0.026, 2)) *
        Math.exp(-Math.pow((y - (-0.038)) / 0.026, 2));
      z += cheekMask * 0.0046;
      x *= 1.0 + cheekMask * 0.035;

      // 小巧精緻微翹鼻（中心對準 y = -0.044，側面立體、正面乾淨不顯髒）
      const noseBridge =
        Math.exp(-Math.pow(x / 0.0082, 2)) *
        THREE.MathUtils.smoothstep(y, -0.048, -0.036) *
        (1.0 - THREE.MathUtils.smoothstep(y, -0.016, 0.000));
      const noseTip =
        Math.exp(-Math.pow(x / 0.0085, 2)) *
        Math.exp(-Math.pow((y - (-0.044)) / 0.0074, 2));
      const noseWings =
        Math.exp(-Math.pow((Math.abs(x) - 0.0085) / 0.005, 2)) *
        Math.exp(-Math.pow((y - (-0.046)) / 0.005, 2));
      z += noseBridge * 0.0028 + noseTip * 0.0072 + noseWings * 0.0014;

      // 輕柔微凸果凍雙唇（中心對準 y = -0.060 / -0.068）
      const upperLip =
        Math.exp(-Math.pow(x / 0.016, 2)) *
        Math.exp(-Math.pow((y - (-0.060)) / 0.0062, 2));
      const lowerLip =
        Math.exp(-Math.pow(x / 0.015, 2)) *
        Math.exp(-Math.pow((y - (-0.068)) / 0.0070, 2));
      const chinCrease =
        Math.exp(-Math.pow(x / 0.018, 2)) *
        Math.exp(-Math.pow((y - (-0.078)) / 0.007, 2));
      z += upperLip * 0.0020 + lowerLip * 0.0024 - chinCrease * 0.0012;
    }

    hp.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.position.set(0, 0.105, 0); // 頭心世界 y = 1.488m，頭頂世界 y = 1.593m
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // 精巧雙耳 + 照片還原飾品 2：右耳雙珠銀鑽垂墜小耳環
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.019, 16, 14), skinMat);
    ear.scale.set(0.36, 1.18, 0.72);
    ear.position.set(side * 0.079, 0.094, -0.006);
    ear.rotation.y = side * 0.24;
    ear.rotation.z = side * -0.10;
    head.add(ear);

    if (side === -1) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 12, 10), silverJewelMat);
      stud.position.set(side * 0.083, 0.076, 0.000);
      const dropWire = new THREE.Mesh(new THREE.CylinderGeometry(0.0010, 0.0010, 0.018, 8), silverJewelMat);
      dropWire.position.set(side * 0.084, 0.065, 0.002);
      const pearl1 = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 12, 10), pearlGemMat);
      pearl1.position.set(side * 0.084, 0.063, 0.002);
      const pearl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0050, 12, 10), pearlGemMat);
      pearl2.position.set(side * 0.085, 0.054, 0.003);
      head.add(stud, dropWire, pearl1, pearl2);
    }
  });

  // =========================================================
  // 寫實絲帶髮片：「柔順日韓系空氣瀏海 + 暖栗棕及肩浪漫大波浪捲髮」
  // =========================================================
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.105, 0); // 與頭心對齊
  head.add(hairGroup);

  // 1. 貼合頭骨的飽滿內層髮冠（平滑收至髮際線與頸後，徹底消除臉頰後方硬邊穿幫！）
  const crownGeo = new THREE.SphereGeometry(0.105, 48, 36, 0, Math.PI * 2, 0, Math.PI * 0.68);
  const cp = crownGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    let x = cp.getX(i);
    let y = cp.getY(i);
    let z = cp.getZ(i);

    x *= 0.85;
    y *= 1.07;
    z *= 0.96;

    // 頭頂極柔和自然微中分溝槽
    if (y > 0.075) {
      const partGroove = Math.exp(-Math.pow(x / 0.014, 2)) * THREE.MathUtils.smoothstep(y, 0.075, 0.108);
      y -= partGroove * 0.0045;
    }

    // 前額區域 (z > -0.01) 平滑上提至自然髮際線
    if (z > -0.01 && y < 0.078) {
      const frontMask = THREE.MathUtils.smoothstep(z, -0.01, 0.075);
      const lift = (0.078 - y) * 0.80 * frontMask;
      y += lift;
      z *= 1.0 - 0.05 * frontMask;
    }

    // 耳前側邊與下緣平滑內收貼合頭型（徹底消除臉頰旁露出的灰邊！）
    if (y < 0.015) {
      const lowerMask = THREE.MathUtils.smoothstep(0.015, -0.055, y);
      const sideLiftMask = THREE.MathUtils.smoothstep(z, -0.045, 0.025);
      y += (0.025 - y) * 0.68 * sideLiftMask;
      x *= 1.0 - lowerMask * 0.16;
      z *= 1.0 - lowerMask * 0.10;
    }

    cp.setXYZ(i, x, y, z);
  }
  crownGeo.computeVertexNormals();
  const crownMesh = new THREE.Mesh(crownGeo, hairMat);
  crownMesh.position.set(0, 0.003, -0.004);
  crownMesh.castShadow = true;
  hairGroup.add(crownMesh);

  // 2. 甜美柔順「日韓空氣感微彎瀏海 + 兩側修顏鬢角」（自然柔順輕覆至眉際，修顏顯可愛）
  const bangSpecs = [
    // [末端X, 末端Y, 凸出Z, 寬度, 厚度, 尾端微撇]
    [-0.076, -0.044, 0.074, 0.0138, 0.0044, -0.003], // 左側柔美修顏鬢角
    [-0.065, -0.018, 0.085, 0.0128, 0.0040, -0.005],
    [-0.052, -0.004, 0.092, 0.0120, 0.0036, -0.004],
    [-0.039, 0.002, 0.096, 0.0114, 0.0034, -0.004],
    [-0.026, 0.004, 0.098, 0.0108, 0.0032, -0.003],
    [-0.013, 0.002, 0.099, 0.0104, 0.0031, -0.001],
    [0.000, 0.006, 0.099, 0.0098, 0.0030, 0.002],    // 中央微透空氣感
    [0.013, 0.003, 0.099, 0.0104, 0.0031, 0.003],
    [0.026, 0.004, 0.098, 0.0108, 0.0032, 0.004],
    [0.039, 0.001, 0.095, 0.0114, 0.0034, 0.005],
    [0.052, -0.006, 0.091, 0.0122, 0.0037, 0.005],
    [0.065, -0.022, 0.084, 0.0128, 0.0041, 0.005],
    [0.077, -0.048, 0.072, 0.0138, 0.0044, 0.003],   // 右側柔美修顏鬢角
  ];

  bangSpecs.forEach(([tipX, tipY, midZ, hw, th, curl]) => {
    hairGroup.add(
      makeAiryBangRibbon(
        [
          [tipX * 0.24, 0.106, 0.014],
          [tipX * 0.68, 0.082, midZ * 0.86],
          [tipX * 0.96, 0.046, midZ * 1.04],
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
