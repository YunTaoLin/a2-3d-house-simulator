/**
 * humanAI.js — 室內高精度 2D 導航網格 A* 尋路、自動門片管理與全屋家具互動 AI 控制器
 *
 * 核心能力：
 * 1. 自動依據 floorplan 與 staticColliders 烘焙 8cm 精度導航網格（NavGrid）
 * 2. 八方向 A* 尋路 + 視線路徑平滑（LOS String-Pulling），全屋房間與走道無卡點暢行
 * 3. 自動門片處理：路徑靠近任何關閉中的門時，自動駐足面對門片、伸手推開門，待門開啟後再平順通過
 * 4. 豐富全屋生活互動劇本（沙發看電視、冰箱找食物、廚房點火煮飯、水槽洗手、餐椅休息、
 *    陽台洗衣服、主臥床休息、衣櫃看穿搭、主衛浴洗手/淋浴試水、次臥床休息、書桌筆電辦公、窗邊賞景）
 * 5. 雙模式無縫切換：AI 自主生活模式 ↔ 第三人稱玩家手動操控模式（支援按 E 伸手互動與 F 坐下）
 */
import * as THREE from 'three';

const GRID_CELL = 0.08; // 8 公分高精度尋路格
const GRID_MIN_X = 0.0;
const GRID_MAX_X = 8.16;
const GRID_MIN_Z = 0.0;
const GRID_MAX_Z = 6.12;
const NAV_RADIUS = 0.19; // AI 導航碰撞膨脹半徑（確保 60cm 淋浴門與 52cm 廚房走道暢通）

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(cur, target, t) {
  const diff = normalizeAngle(target - cur);
  return cur + diff * t;
}

export function createHumanAIController({
  human,
  floorplan,
  staticColliders,
  doorEntities,
  interactRegistry,
  sittableTargets,
  onStatusChange,
  onToast,
}) {
  // =========================================================
  // 1. 烘焙室內導航網格（NavGrid）
  // =========================================================
  const cols = Math.ceil((GRID_MAX_X - GRID_MIN_X) / GRID_CELL);
  const rows = Math.ceil((GRID_MAX_Z - GRID_MIN_Z) / GRID_CELL);
  const walkable = new Uint8Array(cols * rows);

  // 僅允許進入合法室內與工作陽台（排除外部天井 lightwell）
  const validRooms = floorplan.rooms.filter((r) => r.id !== 'lightwell');

  function isInsideValidArea(x, z) {
    // 允許通過門洞連接處（門洞位於牆體厚度 0.12~0.15m 範圍內）
    for (let i = 0; i < validRooms.length; i++) {
      const r = validRooms[i];
      if (
        x >= r.x - 0.16 &&
        x <= r.x + r.width + 0.16 &&
        z >= r.z - 0.16 &&
        z <= r.z + r.depth + 0.16
      ) {
        // 明確排除外部天井區域 (x < 1.95 && z < 0.96)
        if (x < 2.02 && z < 1.02) return false;
        return true;
      }
    }
    return false;
  }

  function isStaticBlocked(x, z, radius = NAV_RADIUS) {
    if (!isInsideValidArea(x, z)) return true;
    for (let i = 0; i < staticColliders.length; i++) {
      const b = staticColliders[i];
      if (
        x + radius > b.minX &&
        x - radius < b.maxX &&
        z + radius > b.minZ &&
        z - radius < b.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  function cellIdx(c, r) {
    return r * cols + c;
  }

  function worldToCell(x, z) {
    const c = THREE.MathUtils.clamp(Math.floor((x - GRID_MIN_X) / GRID_CELL), 0, cols - 1);
    const r = THREE.MathUtils.clamp(Math.floor((z - GRID_MIN_Z) / GRID_CELL), 0, rows - 1);
    return { c, r };
  }

  function cellToWorld(c, r) {
    return {
      x: GRID_MIN_X + (c + 0.5) * GRID_CELL,
      z: GRID_MIN_Z + (r + 0.5) * GRID_CELL,
    };
  }

  function bakeNavGrid() {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const w = cellToWorld(c, r);
        walkable[cellIdx(c, r)] = isStaticBlocked(w.x, w.z, NAV_RADIUS) ? 0 : 1;
      }
    }
  }
  bakeNavGrid();

  // 尋找距離目標點最近的可行走格（防止點位緊貼家具時尋路失敗）
  function findNearestWalkable(wx, wz, maxRing = 12) {
    const start = worldToCell(wx, wz);
    if (walkable[cellIdx(start.c, start.r)]) return start;

    let best = null;
    let bestDist = Infinity;
    for (let rad = 1; rad <= maxRing; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          const nc = start.c + dc;
          const nr = start.r + dr;
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          if (!walkable[cellIdx(nc, nr)]) continue;
          const w = cellToWorld(nc, nr);
          const d = Math.hypot(w.x - wx, w.z - wz);
          if (d < bestDist) {
            bestDist = d;
            best = { c: nc, r: nr };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  // 視線暢通檢查（用於平滑路徑，讓 AI 走自然直線而非鋸齒格線）
  function hasLineOfSight(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / (GRID_CELL * 0.5)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      if (isStaticBlocked(x, z, NAV_RADIUS + 0.015)) return false;
    }
    return true;
  }

  // 八方向 A* 尋路
  const DIRS = [
    [1, 0, 1.0],
    [-1, 0, 1.0],
    [0, 1, 1.0],
    [0, -1, 1.0],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  function findPath(startX, startZ, goalX, goalZ) {
    const sCell = findNearestWalkable(startX, startZ);
    const gCell = findNearestWalkable(goalX, goalZ);
    if (!sCell || !gCell) return null;

    const total = cols * rows;
    const gScore = new Float32Array(total);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);
    const inOpen = new Uint8Array(total);

    const sIdx = cellIdx(sCell.c, sCell.r);
    const gIdx = cellIdx(gCell.c, gCell.r);
    gScore[sIdx] = 0;

    // 輕量二元堆積優先佇列
    const heapIdx = [];
    const heapF = [];
    function pushHeap(idx, f) {
      heapIdx.push(idx);
      heapF.push(f);
      let i = heapIdx.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
        [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
        i = p;
      }
    }
    function popHeap() {
      const top = heapIdx[0];
      const lastI = heapIdx.pop();
      const lastF = heapF.pop();
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI;
        heapF[0] = lastF;
        let i = 0;
        const n = heapIdx.length;
        while (true) {
          let smallest = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < n && heapF[l] < heapF[smallest]) smallest = l;
          if (r < n && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === i) break;
          [heapIdx[i], heapIdx[smallest]] = [heapIdx[smallest], heapIdx[i]];
          [heapF[i], heapF[smallest]] = [heapF[smallest], heapF[i]];
          i = smallest;
        }
      }
      return top;
    }

    const hInit = Math.hypot(gCell.c - sCell.c, gCell.r - sCell.r);
    pushHeap(sIdx, hInit);
    inOpen[sIdx] = 1;

    let found = false;
    while (heapIdx.length > 0) {
      const cur = popHeap();
      if (cur === gIdx) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cc = cur % cols;
      const cr = (cur - cc) / cols;
      const curG = gScore[cur];

      for (let d = 0; d < DIRS.length; d++) {
        const nc = cc + DIRS[d][0];
        const nr = cr + DIRS[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = cellIdx(nc, nr);
        if (closed[nIdx] || !walkable[nIdx]) continue;

        // 禁止斜向切角穿過牆角
        if (DIRS[d][0] !== 0 && DIRS[d][1] !== 0) {
          if (!walkable[cellIdx(cc + DIRS[d][0], cr)] || !walkable[cellIdx(cc, cr + DIRS[d][1])]) {
            continue;
          }
        }

        const tentativeG = curG + DIRS[d][2];
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentativeG;
          const h = Math.hypot(gCell.c - nc, gCell.r - nr);
          pushHeap(nIdx, tentativeG + h);
          inOpen[nIdx] = 1;
        }
      }
    }

    if (!found) return null;

    // 回溯路徑
    const raw = [];
    let cur = gIdx;
    while (cur !== -1) {
      const c = cur % cols;
      const r = (cur - c) / cols;
      raw.push(cellToWorld(c, r));
      cur = cameFrom[cur];
    }
    raw.reverse();

    // 視線平滑（String-Pulling），移除多餘鋸齒節點
    if (raw.length <= 2) return raw;
    const smooth = [raw[0]];
    let anchor = 0;
    while (anchor < raw.length - 1) {
      let next = anchor + 1;
      for (let probe = raw.length - 1; probe > anchor + 1; probe--) {
        if (hasLineOfSight(raw[anchor].x, raw[anchor].z, raw[probe].x, raw[probe].z)) {
          next = probe;
          break;
        }
      }
      smooth.push(raw[next]);
      anchor = next;
    }
    return smooth;
  }

  // =========================================================
  // 2. 全屋家具與家電生活互動任務庫（精準公分級驗算座標）
  // =========================================================
  const ACTIVITIES = [
    {
      id: 'watch_tv',
      label: '坐沙發看電視',
      room: '客廳',
      approach: { x: 3.55, z: 5.26 },
      sitPos: { x: 2.98, z: 4.65 },
      facePos: { x: 5.46, z: 4.65 },
      pose: 'sit',
      sitStyle: 'sofa',
      seatHeight: 0.40,
      duration: [7, 11],
      onStart: () => {
        // 坐下時若電視關閉，伸手用遙控器打開電視
        if (interactRegistry.tv && !interactRegistry.tv.isOn()) {
          human.triggerReach(1.05, 0.8);
          interactRegistry.tv.setOn(true, true);
        }
      },
      statusText: '正在客廳沙發悠閒觀看電視',
    },
    {
      id: 'check_fridge',
      label: '開冰箱找點心',
      room: '開放廚房',
      approach: { x: 3.08, z: 0.56 },
      facePos: { x: 2.45, z: 0.56 },
      pose: 'idle',
      duration: [4.2, 5.8],
      onStart: () => {
        human.triggerReach(1.24, 0.9);
        if (interactRegistry.fridge && !interactRegistry.fridge.isOpen()) {
          interactRegistry.fridge.setOpen(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(1.24, 0.75);
        if (interactRegistry.fridge && interactRegistry.fridge.isOpen()) {
          interactRegistry.fridge.setOpen(false, true);
        }
      },
      statusText: '正在打開冰箱查看裡面的飲品食材',
    },
    {
      id: 'cook_stove',
      label: '廚房開火下廚',
      room: '開放廚房',
      approach: { x: 4.60, z: 0.55 },
      facePos: { x: 5.25, z: 0.55 },
      pose: 'cook',
      duration: [6.0, 8.5],
      onStart: () => {
        human.triggerReach(0.92, 0.8);
        if (interactRegistry.stove && !interactRegistry.stove.isOn()) {
          interactRegistry.stove.setOn(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(0.92, 0.75);
        if (interactRegistry.stove && interactRegistry.stove.isOn()) {
          interactRegistry.stove.setOn(false, true);
        }
      },
      statusText: '正在雙口瓦斯爐前用心烹飪料理',
    },
    {
      id: 'kitchen_sink',
      label: '廚房水槽洗手',
      room: '開放廚房',
      approach: { x: 4.66, z: 1.58 },
      facePos: { x: 5.25, z: 1.58 },
      pose: 'wash',
      duration: [4.5, 6.2],
      onStart: () => {
        human.triggerReach(0.96, 0.75);
        if (interactRegistry.kitchen_sink && !interactRegistry.kitchen_sink.isOn()) {
          interactRegistry.kitchen_sink.setOn(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(0.96, 0.7);
        if (interactRegistry.kitchen_sink && interactRegistry.kitchen_sink.isOn()) {
          interactRegistry.kitchen_sink.setOn(false, true);
        }
      },
      statusText: '正在廚房水槽開水龍頭沖洗雙手',
    },
    {
      id: 'dining_sit',
      label: '餐桌旁坐下休憩',
      room: '餐廳',
      approach: { x: 2.86, z: 1.82 },
      sitPos: { x: 3.30, z: 1.82 },
      facePos: { x: 3.82, z: 1.82 },
      pose: 'sit',
      sitStyle: 'chair',
      seatHeight: 0.46,
      duration: [5.0, 7.5],
      statusText: '正在原木餐桌旁坐著休息喝茶',
    },
    {
      id: 'balcony_washer',
      label: '陽台啟動洗衣機',
      room: '工作陽台',
      approach: { x: 0.78, z: 1.90 },
      facePos: { x: 0.36, z: 1.44 },
      pose: 'crouch',
      duration: [4.5, 6.5],
      onStart: () => {
        human.triggerReach(0.75, 0.9, true);
        if (interactRegistry.washer) {
          interactRegistry.washer.setOn(!interactRegistry.washer.isOn(), true);
        }
      },
      statusText: '正在工作陽台檢查並操作滾筒洗衣機',
    },
    {
      id: 'master_bed_rest',
      label: '主臥床邊休息',
      room: '主臥室',
      approach: { x: 5.95, z: 1.32 },
      sitPos: { x: 6.32, z: 1.21 },
      facePos: { x: 5.55, z: 1.21 },
      pose: 'sit',
      sitStyle: 'bed',
      seatHeight: 0.48,
      duration: [6.0, 9.0],
      statusText: '正在主臥室雙人床邊悠閒歇息',
    },
    {
      id: 'master_wardrobe',
      label: '主臥衣櫃挑穿搭',
      room: '主臥室',
      approach: { x: 7.12, z: 2.24 },
      facePos: { x: 7.12, z: 2.80 },
      pose: 'idle',
      duration: [4.0, 5.8],
      onStart: () => {
        human.triggerReach(1.32, 0.95);
      },
      statusText: '正在主臥室頂天衣櫃前整理衣物穿搭',
    },
    {
      id: 'master_vanity_wash',
      label: '主衛浴照鏡洗手',
      room: '主衛浴',
      approach: { x: 6.07, z: 3.82 },
      facePos: { x: 6.07, z: 4.45 },
      pose: 'wash',
      duration: [4.5, 6.2],
      onStart: () => {
        human.triggerReach(0.95, 0.75);
        if (interactRegistry.master_vanity && !interactRegistry.master_vanity.isOn()) {
          interactRegistry.master_vanity.setOn(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(0.95, 0.7);
        if (interactRegistry.master_vanity && interactRegistry.master_vanity.isOn()) {
          interactRegistry.master_vanity.setOn(false, true);
        }
      },
      statusText: '正在主衛浴鏡櫃前開水龍頭洗手整理儀容',
    },
    {
      id: 'master_shower_check',
      label: '主衛浴淋浴試水',
      room: '主衛浴',
      approach: { x: 7.66, z: 3.93 },
      facePos: { x: 8.08, z: 3.93 },
      pose: 'idle',
      duration: [4.2, 5.5],
      onStart: () => {
        human.triggerReach(1.12, 0.85);
        if (interactRegistry.master_shower && !interactRegistry.master_shower.isOn()) {
          interactRegistry.master_shower.setOn(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(1.12, 0.75);
        if (interactRegistry.master_shower && interactRegistry.master_shower.isOn()) {
          interactRegistry.master_shower.setOn(false, true);
        }
      },
      statusText: '正在主衛浴淋浴間測試花灑水流溫度',
    },
    {
      id: 'sec_desk_work',
      label: '次臥書桌用筆電',
      room: '次臥室',
      approach: { x: 1.28, z: 4.22 },
      sitPos: { x: 1.72, z: 4.22 },
      facePos: { x: 2.20, z: 4.22 },
      pose: 'type',
      sitStyle: 'chair',
      seatHeight: 0.46,
      duration: [6.0, 9.0],
      statusText: '正在次臥室書桌前專注使用筆電辦公',
    },
    {
      id: 'sec_bed_rest',
      label: '次臥單人床小憩',
      room: '次臥室',
      approach: { x: 1.18, z: 4.38 },
      sitPos: { x: 1.18, z: 4.82 },
      facePos: { x: 1.18, z: 3.20 },
      pose: 'sit',
      sitStyle: 'bed',
      seatHeight: 0.48,
      duration: [5.5, 8.0],
      statusText: '正在次臥室單人床邊放鬆閱讀',
    },
    {
      id: 'half_vanity_wash',
      label: '次衛浴洗手台洗手',
      room: '次衛浴',
      approach: { x: 6.07, z: 5.54 },
      facePos: { x: 6.07, z: 4.96 },
      pose: 'wash',
      duration: [4.0, 5.6],
      onStart: () => {
        human.triggerReach(0.95, 0.75);
        if (interactRegistry.half_vanity && !interactRegistry.half_vanity.isOn()) {
          interactRegistry.half_vanity.setOn(true, true);
        }
      },
      onEnd: () => {
        human.triggerReach(0.95, 0.7);
        if (interactRegistry.half_vanity && interactRegistry.half_vanity.isOn()) {
          interactRegistry.half_vanity.setOn(false, true);
        }
      },
      statusText: '正在次衛浴洗手台沖洗雙手',
    },
    {
      id: 'window_view',
      label: '北側大窗賞景',
      room: '客餐廳',
      approach: { x: 3.85, z: 0.42 },
      facePos: { x: 3.85, z: -0.60 },
      pose: 'idle',
      duration: [4.5, 6.5],
      statusText: '正在客餐廳 213cm 景觀大窗前欣賞戶外陽光',
    },
  ];

  // =========================================================
  // 3. 角色狀態（共享於 AI 自主與第三人稱手動控制）
  // =========================================================
  const ai = {
    autonomous: true, // true = AI 自主漫遊互動，false = 玩家手動操控
    phase: 'think', // 'think' | 'walk' | 'open_door' | 'interact' | 'stand_up' | 'manual'
    currentActivity: null,
    lastActivityIds: [],
    path: [],
    pathIndex: 0,
    timer: 1.2,
    pendingDoor: null,
    returnStandPos: new THREE.Vector3(),
    isSitting: false,
    isCrouching: false,
    manualSitTarget: null,
    statusText: '準備探索住宅空間...',
    walkSpeed: 1.28, // 自然室內步行速度（1.28 m/s，優雅不急躁）
  };

  function setStatus(text) {
    if (ai.statusText !== text) {
      ai.statusText = text;
      if (onStatusChange) onStatusChange(text);
    }
  }

  // 輔助：取得門片中心點
  function getDoorCenter(d) {
    return {
      x: (d.closedBox.minX + d.closedBox.maxX) * 0.5,
      z: (d.closedBox.minZ + d.closedBox.maxZ) * 0.5,
    };
  }

  // 輔助：檢查點位是否會被關著的門擋住
  function findBlockingClosedDoor(curX, curZ, nextX, nextZ) {
    for (let i = 0; i < doorEntities.length; i++) {
      const d = doorEntities[i];
      if (d.id === 'door_entry') continue; // 不隨便打開玄關大門走出戶外
      if (d.progress >= 0.62) continue;
      const c = getDoorCenter(d);
      const distNow = Math.hypot(curX - c.x, curZ - c.z);
      const distNext = Math.hypot(nextX - c.x, nextZ - c.z);
      // 當角色正在接近此關閉門片且距離 < 1.05m 時，提前伸手開門！
      if (distNow < 1.08 && distNext < distNow + 0.15) {
        return d;
      }
      // 或者路徑線段本身穿過門的包圍盒
      const midX = (curX + nextX) * 0.5;
      const midZ = (curZ + nextZ) * 0.5;
      if (Math.hypot(midX - c.x, midZ - c.z) < 0.72) {
        return d;
      }
    }
    return null;
  }

  function finishCurrentActivityCleanup() {
    if (ai.currentActivity && ai.currentActivity.onEnd && ai.phase === 'interact') {
      ai.currentActivity.onEnd();
    }
    if (ai.isSitting) {
      // 平順回到入座前的站立點避免卡進家具碰撞箱
      if (ai.returnStandPos.lengthSq() > 0.001) {
        human.root.position.set(ai.returnStandPos.x, 0, ai.returnStandPos.z);
      }
      ai.isSitting = false;
      ai.manualSitTarget = null;
    }
    ai.currentActivity = null;
    ai.pendingDoor = null;
    ai.path = [];
    ai.pathIndex = 0;
  }

  // 指派指定活動（或隨機挑選下一個不重複活動）
  function startActivity(activityId = null, announce = false) {
    finishCurrentActivityCleanup();
    ai.autonomous = true;
    ai.isCrouching = false;

    let chosen = null;
    if (activityId) {
      chosen = ACTIVITIES.find((a) => a.id === activityId) || null;
    }
    if (!chosen) {
      // 避開最近剛做過的 4 個活動，讓 AI 行程豐富多變
      const candidates = ACTIVITIES.filter((a) => !ai.lastActivityIds.includes(a.id));
      const pool = candidates.length > 0 ? candidates : ACTIVITIES;
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }

    const pos = human.root.position;
    const path = findPath(pos.x, pos.z, chosen.approach.x, chosen.approach.z);
    if (!path || path.length === 0) {
      ai.phase = 'think';
      ai.timer = 1.0;
      return false;
    }

    ai.currentActivity = chosen;
    ai.lastActivityIds.push(chosen.id);
    if (ai.lastActivityIds.length > 4) ai.lastActivityIds.shift();

    ai.path = path;
    ai.pathIndex = 0;
    ai.phase = 'walk';
    setStatus(`AI 自主：前往${chosen.room}「${chosen.label}」`);
    if (announce && onToast) {
      onToast(`正前往${chosen.room}：${chosen.label}`);
    }
    return true;
  }

  function setAutonomous(flag, silent = false) {
    if (flag === ai.autonomous) return;
    if (flag) {
      ai.autonomous = true;
      ai.isCrouching = false;
      if (ai.isSitting) {
        standUpManual();
      }
      ai.phase = 'think';
      ai.timer = 0.4;
      setStatus('AI 自主生活中（思考下一個動作...）');
      if (!silent && onToast) onToast('已切換為「AI 自主生活模式」');
    } else {
      finishCurrentActivityCleanup();
      ai.autonomous = false;
      ai.phase = 'manual';
      human.animState.mode = 'idle';
      human.animState.moveSpeed = 0;
      setStatus('手動操控模式（WASD 移動 / E 互動 / F 坐下）');
      if (!silent && onToast) onToast('已切換為「第三人稱手動操控模式」');
    }
  }

  // =========================================================
  // 4. 第三人稱手動移動、碰撞檢測與鄰近互動系統
  // =========================================================
  function isManualBlocked(x, z) {
    if (isStaticBlocked(x, z, 0.21)) return true;
    for (let i = 0; i < doorEntities.length; i++) {
      const d = doorEntities[i];
      if (d.progress >= 0.45) continue;
      const b = d.closedBox;
      if (x + 0.21 > b.minX && x - 0.21 < b.maxX && z + 0.21 > b.minZ && z - 0.21 < b.maxZ) {
        return true;
      }
    }
    return false;
  }

  function standUpManual() {
    if (!ai.isSitting) return;
    ai.isSitting = false;
    ai.manualSitTarget = null;
    if (ai.returnStandPos.lengthSq() > 0.001) {
      human.root.position.set(ai.returnStandPos.x, 0, ai.returnStandPos.z);
    }
    human.animState.mode = ai.isCrouching ? 'crouch' : 'idle';
    setStatus('手動操控：已起身');
  }

  function moveManual(worldDirX, worldDirZ, speed, dt) {
    // 玩家只要按下方向鍵，自動從 AI 自主接管為手動控制！
    if (ai.autonomous) {
      setAutonomous(false, true);
    }
    if (ai.isSitting) {
      standUpManual();
    }

    const len = Math.hypot(worldDirX, worldDirZ);
    if (len < 0.001) {
      human.animState.moveSpeed = 0;
      human.animState.mode = ai.isCrouching ? 'crouch' : 'idle';
      return;
    }

    const nx = worldDirX / len;
    const nz = worldDirZ / len;
    const dx = nx * speed * dt;
    const dz = nz * speed * dt;

    const pos = human.root.position;
    const prevX = pos.x;
    const prevZ = pos.z;

    if (!isManualBlocked(pos.x + dx, pos.z)) {
      pos.x += dx;
    }
    if (!isManualBlocked(pos.x, pos.z + dz)) {
      pos.z += dz;
    }

    const actualDist = Math.hypot(pos.x - prevX, pos.z - prevZ);
    const actualSpeed = dt > 0 ? actualDist / dt : 0;

    // 角色平滑轉向移動方向
    const targetYaw = Math.atan2(nx, nz);
    human.root.rotation.y = lerpAngle(human.root.rotation.y, targetYaw, Math.min(1, dt * 11.5));

    human.animState.moveSpeed = actualSpeed;
    human.animState.mode = ai.isCrouching ? 'crouch' : actualSpeed > 0.05 ? 'walk' : 'idle';
    setStatus(ai.isCrouching ? '手動操控：蹲姿觀察' : speed > 2.2 ? '手動操控：快步移動' : '手動操控：屋內漫步');
  }

  function toggleManualCrouch() {
    if (ai.autonomous) setAutonomous(false, true);
    if (ai.isSitting) standUpManual();
    ai.isCrouching = !ai.isCrouching;
    human.animState.mode = ai.isCrouching ? 'crouch' : 'idle';
    setStatus(ai.isCrouching ? '手動操控：蹲姿觀察' : '手動操控：站立');
  }

  // 搜尋第三人稱角色身邊最近的可互動物件（門片 + 家電）
  function findNearestInteraction() {
    const px = human.root.position.x;
    const pz = human.root.position.z;
    const fwdX = Math.sin(human.root.rotation.y);
    const fwdZ = Math.cos(human.root.rotation.y);

    let best = null;
    let bestScore = Infinity;

    // 1. 檢查門片
    doorEntities.forEach((d) => {
      const c = getDoorCenter(d);
      const dist = Math.hypot(c.x - px, c.z - pz);
      if (dist > 1.55) return;
      const dot = ((c.x - px) * fwdX + (c.z - pz) * fwdZ) / Math.max(0.01, dist);
      const score = dist - dot * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = {
          kind: 'door',
          pos: c,
          reachY: 1.02,
          getPrompt: () => (d.isOpen ? `關閉${d.name}` : `打開${d.name}`),
          action: () => {
            d.isOpen = !d.isOpen;
            if (onToast) onToast(d.isOpen ? `已打開${d.name}` : `已關閉${d.name}`);
          },
        };
      }
    });

    // 2. 檢查所有已註冊家電與互動設備
    Object.values(interactRegistry).forEach((item) => {
      if (!item || !item.pos) return;
      const dist = Math.hypot(item.pos.x - px, item.pos.z - pz);
      const range = item.range || 1.65;
      if (dist > range) return;
      const dot = ((item.pos.x - px) * fwdX + (item.pos.z - pz) * fwdZ) / Math.max(0.01, dist);
      const score = dist - dot * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = {
          kind: item.id,
          pos: item.pos,
          reachY: item.reachY || 1.05,
          getPrompt: item.getPrompt,
          action: item.action,
        };
      }
    });

    return best;
  }

  // 搜尋身邊最近的可坐家具（沙發、主臥床、次臥床、餐椅、書桌椅）
  const extraSeats = [
    {
      id: 'sofa_living',
      name: '客廳三人沙發',
      center: new THREE.Vector3(2.95, 0.5, 4.65),
      sitPos: new THREE.Vector3(2.98, 0, 4.65),
      lookAt: new THREE.Vector3(5.46, 0, 4.65),
      sitStyle: 'sofa',
      seatHeight: 0.40,
    },
    {
      id: 'master_bed',
      name: '主臥雙人床',
      center: new THREE.Vector3(6.65, 0.5, 1.21),
      sitPos: new THREE.Vector3(6.32, 0, 1.21),
      lookAt: new THREE.Vector3(5.55, 0, 1.21),
      sitStyle: 'bed',
      seatHeight: 0.48,
    },
    {
      id: 'sec_bed',
      name: '次臥單人床',
      center: new THREE.Vector3(1.18, 0.5, 5.10),
      sitPos: new THREE.Vector3(1.18, 0, 4.82),
      lookAt: new THREE.Vector3(1.18, 0, 3.20),
      sitStyle: 'bed',
      seatHeight: 0.48,
    },
    {
      id: 'dining_chair_l2',
      name: '原木餐桌椅',
      center: new THREE.Vector3(3.30, 0.5, 1.82),
      sitPos: new THREE.Vector3(3.30, 0, 1.82),
      lookAt: new THREE.Vector3(3.82, 0, 1.82),
      sitStyle: 'chair',
      seatHeight: 0.46,
    },
    {
      id: 'sec_chair',
      name: '次臥書桌椅',
      center: new THREE.Vector3(1.76, 0.5, 4.22),
      sitPos: new THREE.Vector3(1.72, 0, 4.22),
      lookAt: new THREE.Vector3(2.20, 0, 4.22),
      sitStyle: 'chair',
      seatHeight: 0.46,
      poseMode: 'type',
    },
  ];

  function findNearestSeat() {
    const px = human.root.position.x;
    const pz = human.root.position.z;
    let best = null;
    let minD = 1.65;
    for (const s of extraSeats) {
      const d = Math.hypot(px - s.center.x, pz - s.center.z);
      if (d < minD) {
        minD = d;
        best = s;
      }
    }
    return best;
  }

  function triggerManualInteract() {
    const near = findNearestInteraction();
    if (!near) return false;
    if (ai.autonomous) setAutonomous(false, true);

    // 轉身面向目標物件並伸手操作！
    const dx = near.pos.x - human.root.position.x;
    const dz = near.pos.z - human.root.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      human.root.rotation.y = Math.atan2(dx, dz);
    }
    human.triggerReach(near.reachY, 0.82);
    near.action();
    setStatus(`手動互動：${near.getPrompt()}`);
    return true;
  }

  function tryManualSitOrStand() {
    if (ai.autonomous) setAutonomous(false, true);
    if (ai.isSitting) {
      standUpManual();
      return true;
    }
    const seat = findNearestSeat();
    if (!seat) {
      if (onToast) onToast('請走近沙發、雙人床、單人床、餐椅或書桌椅再按 F 坐下');
      return false;
    }
    ai.returnStandPos.copy(human.root.position);
    ai.isSitting = true;
    ai.isCrouching = false;
    ai.manualSitTarget = seat;
    human.root.position.set(seat.sitPos.x, 0, seat.sitPos.z);
    human.root.rotation.y = Math.atan2(seat.lookAt.x - seat.sitPos.x, seat.lookAt.z - seat.sitPos.z);
    human.animState.sitStyle = seat.sitStyle;
    human.animState.seatHeight = seat.seatHeight;
    human.animState.mode = seat.poseMode || 'sit';
    human.animState.moveSpeed = 0;
    setStatus(`正在坐於${seat.name}（按 F 或 WASD 起身）`);
    if (onToast) onToast(`已坐上${seat.name}（按 F 或 WASD 起身）`);
    return true;
  }

  // =========================================================
  // 5. 每幀 AI 行為狀態機與動畫更新
  // =========================================================
  function update(dt, elapsed) {
    if (ai.autonomous) {
      const pos = human.root.position;

      if (ai.phase === 'think') {
        human.animState.mode = 'idle';
        human.animState.moveSpeed = 0;
        ai.timer -= dt;
        if (ai.timer <= 0) {
          startActivity(null, false);
        }
      } else if (ai.phase === 'open_door') {
        human.animState.mode = 'idle';
        human.animState.moveSpeed = 0;
        const d = ai.pendingDoor;
        if (!d) {
          ai.phase = 'walk';
        } else {
          const c = getDoorCenter(d);
          const faceYaw = Math.atan2(c.x - pos.x, c.z - pos.z);
          human.root.rotation.y = lerpAngle(human.root.rotation.y, faceYaw, Math.min(1, dt * 10));
          if (!d.isOpen) {
            d.isOpen = true;
            human.triggerReach(1.02, 0.8);
          }
          if (d.progress >= 0.60) {
            ai.pendingDoor = null;
            ai.phase = 'walk';
          }
        }
      } else if (ai.phase === 'walk') {
        if (!ai.path || ai.pathIndex >= ai.path.length) {
          // 抵達目標站立點，進入家具互動！
          const act = ai.currentActivity;
          if (!act) {
            ai.phase = 'think';
            ai.timer = 1.0;
          } else {
            ai.returnStandPos.copy(pos);
            if (act.sitPos) {
              pos.set(act.sitPos.x, 0, act.sitPos.z);
              ai.isSitting = true;
              human.animState.sitStyle = act.sitStyle || 'sofa';
              human.animState.seatHeight = act.seatHeight || 0.44;
            }
            if (act.facePos) {
              const fx = act.facePos.x - pos.x;
              const fz = act.facePos.z - pos.z;
              human.root.rotation.y = Math.atan2(fx, fz);
            }
            human.animState.mode = act.pose || 'idle';
            human.animState.moveSpeed = 0;
            ai.phase = 'interact';
            const [minD, maxD] = act.duration || [4.5, 7.0];
            ai.timer = minD + Math.random() * (maxD - minD);
            setStatus(`AI 自主：${act.statusText}`);
            if (act.onStart) act.onStart();
          }
        } else {
          const wp = ai.path[ai.pathIndex];
          const dx = wp.x - pos.x;
          const dz = wp.z - pos.z;
          const dist = Math.hypot(dx, dz);

          // 提前檢查前方是否有關閉中的門
          const blockingDoor = findBlockingClosedDoor(pos.x, pos.z, wp.x, wp.z);
          if (blockingDoor) {
            ai.pendingDoor = blockingDoor;
            ai.phase = 'open_door';
            blockingDoor.isOpen = true;
            human.triggerReach(1.02, 0.85);
            setStatus(`AI 自主：正在打開${blockingDoor.name}`);
          } else if (dist < 0.09) {
            ai.pathIndex++;
          } else {
            const step = Math.min(dist, ai.walkSpeed * dt);
            const nx = dx / dist;
            const nz = dz / dist;
            pos.x += nx * step;
            pos.z += nz * step;

            const targetYaw = Math.atan2(nx, nz);
            human.root.rotation.y = lerpAngle(human.root.rotation.y, targetYaw, Math.min(1, dt * 9.5));
            human.animState.mode = 'walk';
            human.animState.moveSpeed = ai.walkSpeed;
          }
        }
      } else if (ai.phase === 'interact') {
        const act = ai.currentActivity;
        if (act && act.facePos) {
          const targetYaw = Math.atan2(act.facePos.x - pos.x, act.facePos.z - pos.z);
          human.root.rotation.y = lerpAngle(human.root.rotation.y, targetYaw, Math.min(1, dt * 6));
        }
        ai.timer -= dt;
        if (ai.timer <= 0) {
          if (act && act.onEnd) act.onEnd();
          if (ai.isSitting) {
            pos.set(ai.returnStandPos.x, 0, ai.returnStandPos.z);
            ai.isSitting = false;
          }
          ai.currentActivity = null;
          ai.phase = 'think';
          ai.timer = 1.0 + Math.random() * 1.4;
          human.animState.mode = 'idle';
          human.animState.moveSpeed = 0;
          setStatus('AI 自主：思考下一個互動項目...');
        }
      }
    }

    human.update(dt, elapsed);
  }

  return {
    state: ai,
    activities: ACTIVITIES,
    startActivity,
    setAutonomous,
    moveManual,
    toggleManualCrouch,
    triggerManualInteract,
    tryManualSitOrStand,
    standUpManual,
    findNearestInteraction,
    findNearestSeat,
    update,
  };
}
