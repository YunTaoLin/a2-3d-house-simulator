/**
 * styles.js — A2 戶型 3 種頂級裝潢風格定義
 * 1. modern : 現代極簡風（預設）— 建築灰階 × 煙燻橡木 × 岩板電視牆 × 霧黑五金
 * 2. japandi: 日系侘寂原木風 — 奶油微水泥 × 溫潤淺橡木 × 亞麻布料 × 柔暖藏光
 * 3. luxury : 義式輕奢名邸風 — 深胡桃魚骨拼 × 爵士白大理石 × 香檳金五金 × 絲絨皮革
 */

export const DECOR_STYLES = {
  modern: {
    id: 'modern',
    name: '現代極簡',
    fullName: '現代極簡風 Modern',
    subtitle: '建築微水泥灰階 · 煙燻橡木地板 · 義大利大板岩板與霧黑鋁件',
    hudAccent: '#d6dce5',
    hudAccentRgb: '214, 220, 229',
    swatch: ['#3f444c', '#8c8379', '#d9d6d0'],

    // 地板與牆面程序化材質參數
    floor: {
      pattern: 'plank', // 'plank' | 'chevron'
      baseRgb: [148, 134, 118], // 煙燻灰棕橡木
      grainRgb: [72, 62, 52],
      highlightRgb: [188, 174, 158],
      variation: 16,
      roughness: 0.44,
      clearcoat: 0.16,
      metalness: 0.02,
      scale: 0.52,
    },
    wall: {
      style: 'microcement',
      baseHex: '#e7e5e0',
      cloudHex: '#d5d2cb',
      roughness: 0.84,
    },
    ceilingHex: '#f1f0ec',
    exteriorWallHex: '#b9b8b4',
    skirting: {
      type: 'dark_metal', // 極簡深灰隱形踢腳線
      colorHex: '#2f3237',
      roughness: 0.45,
      metalness: 0.35,
    },

    // 電視主牆專屬設計（大板灰調岩板 + 右側黑色格柵 + 隱藏燈帶）
    tvWall: {
      panelStyle: 'slate', // 'slate' | 'plaster_arch' | 'marble_gold'
      baseHex: '#595d62',
      veinHex: '#8d9298',
      roughness: 0.38,
      clearcoat: 0.22,
      slatColorHex: '#2a2b2e',
      slatRoughness: 0.52,
      trimColorHex: '#222428',
      trimMetalness: 0.78,
      ledColor: 0xfff1dc,
    },

    // 衛浴與陽台磁磚
    bathTile: {
      style: 'slate_large',
      baseRgb: [122, 124, 126],
      veinRgb: [92, 95, 98],
      groutHex: '#56585c',
      roughness: 0.42,
      clearcoat: 0.12,
      cols: 2,
      rows: 4,
    },
    balconyTile: {
      baseRgb: [132, 134, 136],
      groutHex: '#6c6e72',
      roughness: 0.80,
    },

    // 木作與櫃體
    woodPrimary: {
      baseRgb: [94, 80, 68], // 深煙燻胡桃
      grainRgb: [46, 38, 30],
      roughness: 0.42,
      clearcoat: 0.12,
    },
    woodSecondary: {
      baseRgb: [62, 56, 52], // 炭黑灰木
      grainRgb: [30, 27, 25],
      roughness: 0.46,
      clearcoat: 0.1,
    },
    doorWood: {
      baseRgb: [76, 72, 68],
      grainRgb: [42, 39, 36],
      roughness: 0.44,
    },
    entryDoor: {
      baseRgb: [46, 48, 52],
      grainRgb: [28, 30, 34],
      roughness: 0.36,
      metalness: 0.22,
    },
    cabinetUpperHex: '#373a40', // 現代消光炭灰吊櫃
    cabinetLowerMode: 'woodSecondary',
    kitchenBacksplash: {
      baseHex: '#dfe2e5',
      groutHex: '#bfc4c9',
      roughness: 0.22,
      cols: 6,
      rows: 12,
    },
    quartz: {
      baseHex: '#ecece9',
      veinHex: '#aeb3b8',
      roughness: 0.20,
      clearcoat: 0.35,
    },

    // 金屬五金（霧黑消光金屬）
    hardware: {
      colorHex: '#23262b',
      roughness: 0.32,
      metalness: 0.84,
    },
    faucetMetal: {
      colorHex: '#25282d', // 現代霧黑龍頭與花灑
      roughness: 0.28,
      metalness: 0.88,
    },
    accentMetal: {
      colorHex: '#484d56',
      roughness: 0.26,
      metalness: 0.90,
    },

    // 軟裝布料（冷灰科技布 + 焦糖跳色抱枕）
    sofa: {
      baseHex: '#6c7075',
      weaveHex: '#565a5f',
      roughness: 0.86,
      sheen: 0.45,
      sheenColorHex: '#a3a8b0',
      pillow1Hex: '#b36b3f', // 焦糖皮革跳色
      pillow2Hex: '#d5d2cc',
      pillow3Hex: '#3a3e44',
    },
    rug: {
      style: 'geometric_modern',
      baseHex: '#cac8c3',
      accentHex: '#4a4e54',
      accent2Hex: '#9a968f',
    },
    bedding: {
      sheetHex: '#ecebe8',
      quiltHex: '#5d636b',
      throwHex: '#9b6442',
      pillowHex: '#f2f1ee',
      headboardHex: '#43464b',
    },
    curtain: {
      drapeHex: '#52565c',
      sheerHex: '#f4f5f7',
    },
    diningTopMode: 'quartz', // 現代岩板餐桌
    coffeeTopMode: 'quartz',

    // 藝術掛畫主題
    artworkStyle: 'bauhaus_mono',

    // 燈光色溫氛圍
    lighting: {
      dayRoomColor: 0xfff6ea,
      nightRoomColor: 0xffd7a8,
      coveColor: 0xffe8c6,
      coveIntensity: 0.95,
      dayBg: 0xc2d5e8,
      nightBg: 0x101622,
      exposureBias: 0.02,
    },
  },

  japandi: {
    id: 'japandi',
    name: '日系侘寂',
    fullName: '日系侘寂原木風 Japandi',
    subtitle: '奶油杏白珪藻土 · 溫潤淺橡木 · 粗織亞麻布料與療癒暖光',
    hudAccent: '#e7be89',
    hudAccentRgb: '231, 190, 137',
    swatch: ['#d9c2a2', '#f1eadf', '#8e7356'],

    floor: {
      pattern: 'plank',
      baseRgb: [212, 186, 150], // 溫潤原木淺橡
      grainRgb: [145, 112, 76],
      highlightRgb: [242, 224, 196],
      variation: 18,
      roughness: 0.50,
      clearcoat: 0.10,
      metalness: 0.01,
      scale: 0.55,
    },
    wall: {
      style: 'plaster',
      baseHex: '#f2ece1',
      cloudHex: '#e4dac9',
      roughness: 0.90,
    },
    ceilingHex: '#f7f3eb',
    exteriorWallHex: '#d9d2c7',
    skirting: {
      type: 'wood',
      colorHex: '#cfb490',
      roughness: 0.52,
      metalness: 0.02,
    },

    tvWall: {
      panelStyle: 'plaster_arch',
      baseHex: '#e6dccb',
      veinHex: '#d8cab6',
      roughness: 0.86,
      clearcoat: 0.02,
      slatColorHex: '#c8a67c',
      slatRoughness: 0.50,
      trimColorHex: '#b49066',
      trimMetalness: 0.05,
      ledColor: 0xffd79e,
    },

    bathTile: {
      style: 'limestone',
      baseRgb: [204, 196, 184],
      veinRgb: [176, 166, 152],
      groutHex: '#b8afa2',
      roughness: 0.52,
      clearcoat: 0.06,
      cols: 3,
      rows: 3,
    },
    balconyTile: {
      baseRgb: [188, 180, 168],
      groutHex: '#a49b8d',
      roughness: 0.84,
    },

    woodPrimary: {
      baseRgb: [206, 174, 134], // 淺橡木
      grainRgb: [138, 102, 66],
      roughness: 0.48,
      clearcoat: 0.08,
    },
    woodSecondary: {
      baseRgb: [168, 128, 88], // 暖柚木
      grainRgb: [106, 74, 44],
      roughness: 0.46,
      clearcoat: 0.08,
    },
    doorWood: {
      baseRgb: [202, 170, 132],
      grainRgb: [142, 108, 74],
      roughness: 0.48,
    },
    entryDoor: {
      baseRgb: [140, 102, 68],
      grainRgb: [92, 64, 40],
      roughness: 0.42,
      metalness: 0.04,
    },
    cabinetUpperHex: '#f2ece2',
    cabinetLowerMode: 'woodPrimary',
    kitchenBacksplash: {
      baseHex: '#f1ebe0',
      groutHex: '#d5cbbd',
      roughness: 0.34,
      cols: 8,
      rows: 8,
    },
    quartz: {
      baseHex: '#f4f0e8',
      veinHex: '#d3cabd',
      roughness: 0.28,
      clearcoat: 0.20,
    },

    hardware: {
      colorHex: '#3c3631',
      roughness: 0.40,
      metalness: 0.65,
    },
    faucetMetal: {
      colorHex: '#d6d8da', // 拉絲不鏽鋼五金
      roughness: 0.22,
      metalness: 0.90,
    },
    accentMetal: {
      colorHex: '#b79e7c',
      roughness: 0.35,
      metalness: 0.68,
    },

    sofa: {
      baseHex: '#ded5c5',
      weaveHex: '#c9beaa',
      roughness: 0.92,
      sheen: 0.35,
      sheenColorHex: '#f6efe2',
      pillow1Hex: '#a7835f',
      pillow2Hex: '#8d9b84', // 鼠尾草綠
      pillow3Hex: '#ece4d7',
    },
    rug: {
      style: 'woven_wabi',
      baseHex: '#e4dac9',
      accentHex: '#c2b39b',
      accent2Hex: '#d6c8b2',
    },
    bedding: {
      sheetHex: '#f5f0e7',
      quiltHex: '#cabba4',
      throwHex: '#8c9782',
      pillowHex: '#faf6ef',
      headboardHex: '#b9966f',
    },
    curtain: {
      drapeHex: '#d2c5b0',
      sheerHex: '#faf6ee',
    },
    diningTopMode: 'woodPrimary',
    coffeeTopMode: 'woodPrimary',

    artworkStyle: 'wabi_organic',

    lighting: {
      dayRoomColor: 0xfff0d4,
      nightRoomColor: 0xffc985,
      coveColor: 0xffd599,
      coveIntensity: 1.05,
      dayBg: 0xcfe0ec,
      nightBg: 0x161a24,
      exposureBias: 0.04,
    },
  },

  luxury: {
    id: 'luxury',
    name: '義式輕奢',
    fullName: '義式輕奢名邸風 Quiet Luxury',
    subtitle: '深胡桃魚骨拼地板 · 爵士白拋光大理石 · 香檳金金屬與精品絲絨',
    hudAccent: '#e2c07d',
    hudAccentRgb: '226, 192, 125',
    swatch: ['#4d382b', '#f2efe9', '#cfa866'],

    floor: {
      pattern: 'chevron', // 頂級魚骨拼！
      baseRgb: [108, 78, 56], // 深暖胡桃木
      grainRgb: [56, 38, 25],
      highlightRgb: [148, 112, 82],
      variation: 18,
      roughness: 0.34,
      clearcoat: 0.32,
      metalness: 0.03,
      scale: 0.60,
    },
    wall: {
      style: 'silk_plaster',
      baseHex: '#f0ece6',
      cloudHex: '#e5dfd6',
      roughness: 0.78,
    },
    ceilingHex: '#f6f3ee',
    exteriorWallHex: '#cdc7be',
    skirting: {
      type: 'brass_dark',
      colorHex: '#3c3027',
      roughness: 0.34,
      metalness: 0.32,
    },

    tvWall: {
      panelStyle: 'marble_gold',
      baseHex: '#f3f1ec',
      veinHex: '#8d877f',
      roughness: 0.16,
      clearcoat: 0.75,
      slatColorHex: '#4f3828',
      slatRoughness: 0.36,
      trimColorHex: '#cfa866', // 拉絲香檳金飾條
      trimMetalness: 0.92,
      ledColor: 0xffdfa8,
    },

    bathTile: {
      style: 'carrara_marble',
      baseRgb: [238, 235, 230],
      veinRgb: [152, 148, 142],
      groutHex: '#d2cdc5',
      roughness: 0.18,
      clearcoat: 0.65,
      cols: 2,
      rows: 2,
    },
    balconyTile: {
      baseRgb: [158, 152, 145],
      groutHex: '#8a847c',
      roughness: 0.72,
    },

    woodPrimary: {
      baseRgb: [96, 66, 46], // 頂級胡桃木
      grainRgb: [46, 28, 18],
      roughness: 0.34,
      clearcoat: 0.24,
    },
    woodSecondary: {
      baseRgb: [58, 40, 28],
      grainRgb: [28, 18, 12],
      roughness: 0.32,
      clearcoat: 0.26,
    },
    doorWood: {
      baseRgb: [82, 58, 42],
      grainRgb: [44, 28, 18],
      roughness: 0.36,
    },
    entryDoor: {
      baseRgb: [48, 36, 28],
      grainRgb: [28, 20, 15],
      roughness: 0.30,
      metalness: 0.18,
    },
    cabinetUpperHex: '#ede8df',
    cabinetLowerMode: 'woodPrimary',
    kitchenBacksplash: {
      baseHex: '#f2f0eb',
      groutHex: '#dad5cc',
      roughness: 0.16,
      cols: 2,
      rows: 3,
      marble: true,
    },
    quartz: {
      baseHex: '#f5f3ee',
      veinHex: '#a39887',
      roughness: 0.14,
      clearcoat: 0.72,
    },

    hardware: {
      colorHex: '#cfa866', // 拉絲香檳金
      roughness: 0.24,
      metalness: 0.92,
    },
    faucetMetal: {
      colorHex: '#d4af6e', // 精品香檳金衛浴五金
      roughness: 0.20,
      metalness: 0.94,
    },
    accentMetal: {
      colorHex: '#d8b472',
      roughness: 0.22,
      metalness: 0.94,
    },

    sofa: {
      baseHex: '#354252', // 義式深霧藍絲絨／苯染皮感
      weaveHex: '#26313e',
      roughness: 0.62,
      sheen: 0.85,
      sheenColorHex: '#7d8fa6',
      pillow1Hex: '#c9a05d', // 香檳金抱枕
      pillow2Hex: '#e8e2d7',
      pillow3Hex: '#6b4735',
    },
    rug: {
      style: 'luxury_marble_weave',
      baseHex: '#dfd9cf',
      accentHex: '#b89a64',
      accent2Hex: '#6e7682',
    },
    bedding: {
      sheetHex: '#f6f3ed',
      quiltHex: '#3c4756',
      throwHex: '#bfa065',
      pillowHex: '#f8f5ef',
      headboardHex: '#3f352f',
    },
    curtain: {
      drapeHex: '#6c6258',
      sheerHex: '#faf7f0',
    },
    diningTopMode: 'quartz', // 拋光大理石餐桌
    coffeeTopMode: 'quartz',

    artworkStyle: 'gold_abstract',

    lighting: {
      dayRoomColor: 0xfff3de,
      nightRoomColor: 0xffcf8c,
      coveColor: 0xffd794,
      coveIntensity: 1.15,
      dayBg: 0xc6d6e6,
      nightBg: 0x10131c,
      exposureBias: 0.0,
    },
  },
};

export const DECOR_STYLE_ORDER = ['modern', 'japandi', 'luxury'];
