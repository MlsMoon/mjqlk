/**
 * Single Source of Truth (SSOT) for mjqlk racing game entities.
 * Never duplicate ID-to-stat or catalog mappings in UI or builders.
 */

export const VEHICLES = [
  {
    id: "ce6",
    name: "领咖 CE6 Max",
    tagline: "城市全能电摩 · 均衡操控",
    price: 0,
    stats: {
      topSpeed: 94,
      accel: 54,
      handling: 1.0,
      driftFactor: 1.0,
      boostPower: 22
    },
    palette: {
      primary: 0x181d1c,
      secondary: 0x2a312f,
      accent: 0xf2ff02
    }
  },
  {
    id: "retro",
    name: "红韵复古踏板",
    tagline: "轻盈弯道精灵 · 漂移攒气飞快",
    price: 550,
    stats: {
      topSpeed: 98,
      accel: 62,
      handling: 1.18,
      driftFactor: 1.24,
      boostPower: 24
    },
    palette: {
      primary: 0xc92a35,
      secondary: 0xf4ecd8,
      accent: 0xffd24a
    }
  },
  {
    id: "scrambler",
    name: "荒野攀爬越野",
    tagline: "长行程避震 · 强抓地不怕擦墙",
    price: 1200,
    stats: {
      topSpeed: 105,
      accel: 68,
      handling: 1.14,
      driftFactor: 1.16,
      boostPower: 27
    },
    palette: {
      primary: 0x3f5438,
      secondary: 0x202420,
      accent: 0xff7b1a
    }
  },
  {
    id: "superbike",
    name: "烈焰 V4 街跑",
    tagline: "碳纤定风翼 · 直线撕裂级极速",
    price: 2400,
    stats: {
      topSpeed: 118,
      accel: 76,
      handling: 1.08,
      driftFactor: 1.12,
      boostPower: 32
    },
    palette: {
      primary: 0xd91c24,
      secondary: 0x15181c,
      accent: 0xffffff
    }
  },
  {
    id: "tron",
    name: "光轮幻影 X-1",
    tagline: "无辐量子轮毂 · 终极霓虹脉冲推进",
    price: 4200,
    stats: {
      topSpeed: 128,
      accel: 86,
      handling: 1.22,
      driftFactor: 1.28,
      boostPower: 38
    },
    palette: {
      primary: 0x10141c,
      secondary: 0x0b0e14,
      accent: 0x00f0ff
    }
  }
];

export const CHARACTERS = [
  {
    id: "hen",
    name: "咯咯走地鸡",
    title: "初代特技试骑官",
    perkText: "菊花炮蓄力速度 +15%",
    price: 0,
    perk: { cloacaChargeMult: 1.15 }
  },
  {
    id: "rooster",
    name: "机甲墨镜公鸡",
    title: "红冠涡轮狂人",
    perkText: "漂移涡轮加速时间 +22%",
    price: 650,
    perk: { driftBoostDurMult: 1.22 }
  },
  {
    id: "pheasant",
    name: "招财黄金锦鸡",
    title: "闪耀拾金大师",
    perkText: "吸金半径 +45%，金币收益 +25%",
    price: 1350,
    perk: { coinMagnetMult: 1.45, coinValueMult: 1.25 }
  },
  {
    id: "ninja",
    name: "秋名忍者鸡",
    title: "头带贴弯宗师",
    perkText: "漂移集气 +25%，弯道抓地 +14%",
    price: 2200,
    perk: { driftChargeMult: 1.25, gripMult: 1.14 }
  },
  {
    id: "duck",
    name: "涡轮酷炫鸭",
    title: "街头音速鸭皇",
    perkText: "全车极速 +8 km/h，喷射推力 +20%",
    price: 3400,
    perk: { topSpeedBonus: 8, nitroPowerMult: 1.2 }
  }
];

export const TRACKS = [
  {
    id: "neon_city",
    name: "赛博霓虹夜环",
    subtitle: "湿地镜面夜城 · S弯与发卡回旋",
    biome: "neon",
    flat: true,
    laps: 2,
    roadHalfWidth: 7.2,
    unlockLevel: 1,
    unlockCost: 0,
    rewardCoins: 240,
    rewardXp: 120,
    skyTop: 0x03050a,
    skyBot: 0x0b1620,
    fogColor: 0x060b10,
    fogDensity: 0.0085,
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 65 },
      { x: 28, y: 0, z: 120 },
      { x: 88, y: 0, z: 130 },
      { x: 132, y: 0, z: 88 },
      { x: 112, y: 0, z: 34 },
      { x: 72, y: 0, z: 8 },
      { x: 94, y: 0, z: -48 },
      { x: 62, y: 0, z: -96 },
      { x: 8, y: 0, z: -84 },
      { x: -20, y: 0, z: -46 }
    ]
  },
  {
    id: "sunset_coast",
    name: "日落海岸公路",
    subtitle: "余晖海崖长弯 · 起伏加速连段",
    biome: "sunset",
    flat: false,
    laps: 2,
    roadHalfWidth: 7.4,
    unlockLevel: 2,
    unlockCost: 450,
    rewardCoins: 340,
    rewardXp: 170,
    skyTop: 0x231438,
    skyBot: 0xff7b42,
    fogColor: 0x45263a,
    fogDensity: 0.0058,
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 1.2, z: 70 },
      { x: 42, y: 5.2, z: 132 },
      { x: 112, y: 7.5, z: 136 },
      { x: 162, y: 4.5, z: 84 },
      { x: 148, y: 1.5, z: 18 },
      { x: 108, y: 0.5, z: -26 },
      { x: 124, y: 3.8, z: -82 },
      { x: 76, y: 4.8, z: -124 },
      { x: 14, y: 1.8, z: -102 },
      { x: -16, y: 0.4, z: -50 }
    ]
  },
  {
    id: "bamboo_touge",
    name: "秋名竹林山道",
    subtitle: "夜雾灯笼山峠 · 连续发卡漂移圣地",
    biome: "bamboo",
    flat: false,
    laps: 2,
    roadHalfWidth: 6.8,
    unlockLevel: 3,
    unlockCost: 950,
    rewardCoins: 480,
    rewardXp: 240,
    skyTop: 0x07120e,
    skyBot: 0x16382c,
    fogColor: 0x0c1e18,
    fogDensity: 0.0075,
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 2.0, z: 60 },
      { x: -34, y: 6.5, z: 110 },
      { x: 12, y: 11.0, z: 150 },
      { x: 78, y: 13.5, z: 136 },
      { x: 116, y: 9.5, z: 86 },
      { x: 74, y: 6.5, z: 46 },
      { x: 124, y: 4.0, z: -10 },
      { x: 96, y: 2.0, z: -76 },
      { x: 34, y: 0.8, z: -98 },
      { x: -14, y: 0.2, z: -56 }
    ]
  },
  {
    id: "skyport_gp",
    name: "星港高架天路",
    subtitle: "霓虹凌空三圈 · 全速倾角大赛道",
    biome: "skyport",
    flat: false,
    laps: 3,
    roadHalfWidth: 7.8,
    unlockLevel: 5,
    unlockCost: 1800,
    rewardCoins: 720,
    rewardXp: 360,
    skyTop: 0x040717,
    skyBot: 0x142b52,
    fogColor: 0x09132b,
    fogDensity: 0.0052,
    controlPoints: [
      { x: 0, y: 4.0, z: 0 },
      { x: 0, y: 5.5, z: 80 },
      { x: 46, y: 10.5, z: 152 },
      { x: 126, y: 15.0, z: 158 },
      { x: 182, y: 12.0, z: 96 },
      { x: 154, y: 7.0, z: 24 },
      { x: 98, y: 5.0, z: -12 },
      { x: 138, y: 9.5, z: -78 },
      { x: 96, y: 12.5, z: -136 },
      { x: 24, y: 8.5, z: -124 },
      { x: -18, y: 5.0, z: -62 }
    ]
  }
];

export const MOD_MODULES = [
  {
    id: "motor",
    name: "电驱核心",
    icon: "⚡",
    unit: "+4.5 km/h 极速 / +7% 加速",
    maxLevel: 5,
    costs: [0, 180, 420, 820, 1450]
  },
  {
    id: "tires",
    name: "半热熔漂移胎",
    icon: "🛞",
    unit: "+10% 抓地 / +12% 漂移攒气",
    maxLevel: 5,
    costs: [0, 160, 380, 760, 1350]
  },
  {
    id: "turbo",
    name: "双叶氮气涡轮",
    icon: "🔥",
    unit: "+4 km/h 加速上限 / +12% 持续",
    maxLevel: 5,
    costs: [0, 200, 460, 880, 1550]
  },
  {
    id: "chassis",
    name: "碳纤避震车架",
    icon: "🔩",
    unit: "+12% 转向敏捷与抗撞性",
    maxLevel: 5,
    costs: [0, 150, 350, 700, 1250]
  },
  {
    id: "cloaca",
    name: "爆燃菊花模组",
    icon: "💩",
    unit: "+15% 蓄力 / +20% 打击圈 / +15 赏金",
    maxLevel: 5,
    costs: [0, 180, 420, 800, 1400]
  }
];

export const MISSIONS = [
  {
    id: "first_race",
    name: "初试啼声",
    desc: "完成 1 场正规赛道竞速",
    target: 1,
    statKey: "races",
    rewardCoins: 260,
    rewardXp: 120
  },
  {
    id: "first_mod",
    name: "车库技师",
    desc: "在改装中心任意升级 1 次零件",
    target: 1,
    statKey: "upgrades",
    rewardCoins: 220,
    rewardXp: 100
  },
  {
    id: "drift_300",
    name: "贴弯滑行者",
    desc: "累计完成 250 米漂移滑行",
    target: 250,
    statKey: "driftMeters",
    rewardCoins: 420,
    rewardXp: 200
  },
  {
    id: "coins_500",
    name: "弯心淘金热",
    desc: "在赛道累计拾取或赚取 600 金币",
    target: 600,
    statKey: "coinsTotal",
    rewardCoins: 480,
    rewardXp: 220
  },
  {
    id: "hit_rivals",
    name: "菊花精确打击",
    desc: "使用蛋/便便累计击飞 2 名对手",
    target: 2,
    statKey: "rivalHits",
    rewardCoins: 520,
    rewardXp: 240
  },
  {
    id: "collect_two_bikes",
    name: "二轮收藏家",
    desc: "解锁并拥有至少 2 辆二轮车",
    target: 2,
    statKey: "vehiclesOwned",
    rewardCoins: 650,
    rewardXp: 300
  }
];

export const RANKS = [
  { level: 1, xpNeed: 0, title: "巷口走地鸡" },
  { level: 2, xpNeed: 150, title: "弯道小鸡仔" },
  { level: 3, xpNeed: 380, title: "夜环漂移鸡" },
  { level: 4, xpNeed: 700, title: "金羽飙车手" },
  { level: 5, xpNeed: 1120, title: "山道冠名鸡" },
  { level: 6, xpNeed: 1650, title: "极速鸡皇" },
  { level: 7, xpNeed: 2300, title: "星港传说咯" }
];

export function getById(list, id) {
  return list.find(item => item.id === id) || list[0];
}
