import {
  VEHICLES,
  CHARACTERS,
  TRACKS,
  MOD_MODULES,
  MISSIONS,
  RANKS,
  getById
} from "../data/registries.js";

const SAVE_KEY = "mjqlk_racing_save_v1";

function createDefaultMods() {
  const mods = {};
  for (const m of MOD_MODULES) mods[m.id] = 1;
  return mods;
}

export function createDefaultSave() {
  return {
    version: 1,
    coins: 350,
    xp: 0,
    level: 1,
    unlockedVehicles: [VEHICLES[0].id],
    unlockedCharacters: [CHARACTERS[0].id],
    unlockedTracks: [TRACKS[0].id],
    equippedVehicle: VEHICLES[0].id,
    equippedCharacter: CHARACTERS[0].id,
    selectedTrack: TRACKS[0].id,
    mods: createDefaultMods(),
    bestLapMs: {},
    stats: {
      races: 0,
      wins: 0,
      upgrades: 0,
      driftMeters: 0,
      coinsTotal: 0,
      rivalHits: 0
    },
    claimedMissions: [],
    settings: {
      sound: false,
      slowMo: true
    }
  };
}

function sanitizeSave(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== "object") return def;
  const save = {
    ...def,
    coins: Number.isFinite(raw.coins) && raw.coins >= 0 ? Math.floor(raw.coins) : def.coins,
    xp: Number.isFinite(raw.xp) && raw.xp >= 0 ? Math.floor(raw.xp) : 0,
    unlockedVehicles: Array.isArray(raw.unlockedVehicles) && raw.unlockedVehicles.length
      ? Array.from(new Set([VEHICLES[0].id, ...raw.unlockedVehicles.filter(id => VEHICLES.some(v => v.id === id))]))
      : def.unlockedVehicles,
    unlockedCharacters: Array.isArray(raw.unlockedCharacters) && raw.unlockedCharacters.length
      ? Array.from(new Set([CHARACTERS[0].id, ...raw.unlockedCharacters.filter(id => CHARACTERS.some(c => c.id === id))]))
      : def.unlockedCharacters,
    unlockedTracks: Array.isArray(raw.unlockedTracks) && raw.unlockedTracks.length
      ? Array.from(new Set([TRACKS[0].id, ...raw.unlockedTracks.filter(id => TRACKS.some(t => t.id === id))]))
      : def.unlockedTracks,
    mods: { ...def.mods },
    bestLapMs: raw.bestLapMs && typeof raw.bestLapMs === "object" ? { ...raw.bestLapMs } : {},
    stats: { ...def.stats, ...(raw.stats && typeof raw.stats === "object" ? raw.stats : {}) },
    claimedMissions: Array.isArray(raw.claimedMissions) ? [...raw.claimedMissions] : [],
    settings: { ...def.settings, ...(raw.settings && typeof raw.settings === "object" ? raw.settings : {}) }
  };
  for (const mod of MOD_MODULES) {
    const lv = raw.mods && Number(raw.mods[mod.id]);
    save.mods[mod.id] = Number.isFinite(lv) ? Math.max(1, Math.min(mod.maxLevel, Math.floor(lv))) : 1;
  }
  save.equippedVehicle = save.unlockedVehicles.includes(raw.equippedVehicle) ? raw.equippedVehicle : save.unlockedVehicles[0];
  save.equippedCharacter = save.unlockedCharacters.includes(raw.equippedCharacter) ? raw.equippedCharacter : save.unlockedCharacters[0];
  save.selectedTrack = save.unlockedTracks.includes(raw.selectedTrack) ? raw.selectedTrack : save.unlockedTracks[0];
  save.level = computeLevel(save.xp).level;
  return save;
}

export function loadSave() {
  try {
    const text = globalThis.localStorage?.getItem(SAVE_KEY);
    if (!text) return createDefaultSave();
    return sanitizeSave(JSON.parse(text));
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save) {
  try {
    globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
  return save;
}

export function resetSave() {
  const fresh = createDefaultSave();
  return persistSave(fresh);
}

export function computeLevel(xp) {
  let cur = RANKS[0];
  let next = RANKS[1] || null;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xpNeed) {
      cur = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  return {
    level: cur.level,
    title: cur.title,
    curFloorXp: cur.xpNeed,
    nextXp: next ? next.xpNeed : null
  };
}

export function computeEffectiveStats(save) {
  const vehicle = getById(VEHICLES, save.equippedVehicle);
  const char = getById(CHARACTERS, save.equippedCharacter);
  const mods = save.mods;
  const motorLv = (mods.motor || 1) - 1;
  const tiresLv = (mods.tires || 1) - 1;
  const turboLv = (mods.turbo || 1) - 1;
  const chassisLv = (mods.chassis || 1) - 1;
  const cloacaLv = (mods.cloaca || 1) - 1;
  const perk = char.perk || {};

  return {
    topSpeed: vehicle.stats.topSpeed + motorLv * 4.5 + (perk.topSpeedBonus || 0),
    accel: vehicle.stats.accel * (1 + motorLv * 0.07),
    handling: vehicle.stats.handling * (1 + chassisLv * 0.12) * (perk.gripMult || 1),
    grip: (1 + tiresLv * 0.10) * (perk.gripMult || 1),
    driftChargeRate: vehicle.stats.driftFactor * (1 + tiresLv * 0.12) * (perk.driftChargeMult || 1),
    boostCapAdd: vehicle.stats.boostPower + turboLv * 4,
    boostDurationMult: (1 + turboLv * 0.12) * (perk.driftBoostDurMult || 1),
    cloacaChargeMult: (1 + cloacaLv * 0.15) * (perk.cloacaChargeMult || 1),
    cloacaHitRadius: 1.9 + cloacaLv * 0.35,
    cloacaHitBounty: 45 + cloacaLv * 15,
    nitroPowerMult: perk.nitroPowerMult || 1,
    coinMagnetRadius: 2.35 * (perk.coinMagnetMult || 1),
    coinValueMult: perk.coinValueMult || 1
  };
}

export function buyVehicle(save, vehicleId) {
  const v = VEHICLES.find(x => x.id === vehicleId);
  if (!v) return { ok: false, reason: "未知车型" };
  if (save.unlockedVehicles.includes(vehicleId)) {
    save.equippedVehicle = vehicleId;
    return { ok: true, equippedOnly: true, save: persistSave(save) };
  }
  if (save.coins < v.price) return { ok: false, reason: `金币不足（需要 ${v.price}）` };
  save.coins -= v.price;
  save.unlockedVehicles.push(vehicleId);
  save.equippedVehicle = vehicleId;
  return { ok: true, item: v, save: persistSave(save) };
}

export function buyCharacter(save, charId) {
  const c = CHARACTERS.find(x => x.id === charId);
  if (!c) return { ok: false, reason: "未知角色" };
  if (save.unlockedCharacters.includes(charId)) {
    save.equippedCharacter = charId;
    return { ok: true, equippedOnly: true, save: persistSave(save) };
  }
  if (save.coins < c.price) return { ok: false, reason: `金币不足（需要 ${c.price}）` };
  save.coins -= c.price;
  save.unlockedCharacters.push(charId);
  save.equippedCharacter = charId;
  return { ok: true, item: c, save: persistSave(save) };
}

export function unlockOrSelectTrack(save, trackId) {
  const t = TRACKS.find(x => x.id === trackId);
  if (!t) return { ok: false, reason: "未知赛道" };
  if (save.unlockedTracks.includes(trackId)) {
    save.selectedTrack = trackId;
    return { ok: true, selectedOnly: true, save: persistSave(save) };
  }
  if (save.level < t.unlockLevel) {
    return { ok: false, reason: `需要达到 Lv.${t.unlockLevel} 才可解锁` };
  }
  if (save.coins < t.unlockCost) {
    return { ok: false, reason: `金币不足（需要 ${t.unlockCost}）` };
  }
  save.coins -= t.unlockCost;
  save.unlockedTracks.push(trackId);
  save.selectedTrack = trackId;
  return { ok: true, item: t, save: persistSave(save) };
}

export function upgradeMod(save, modId) {
  const mod = MOD_MODULES.find(m => m.id === modId);
  if (!mod) return { ok: false, reason: "未知改装件" };
  const curLv = save.mods[modId] || 1;
  if (curLv >= mod.maxLevel) return { ok: false, reason: "已达最高等级" };
  const cost = mod.costs[curLv];
  if (save.coins < cost) return { ok: false, reason: `金币不足（需要 ${cost}）` };
  save.coins -= cost;
  save.mods[modId] = curLv + 1;
  save.stats.upgrades += 1;
  return { ok: true, newLevel: curLv + 1, cost, save: persistSave(save) };
}

export function getMissionProgress(save, mission) {
  if (mission.statKey === "vehiclesOwned") {
    return save.unlockedVehicles.length;
  }
  return Math.floor(save.stats[mission.statKey] || 0);
}

export function claimMission(save, missionId) {
  const m = MISSIONS.find(x => x.id === missionId);
  if (!m) return { ok: false, reason: "未知任务" };
  if (save.claimedMissions.includes(missionId)) return { ok: false, reason: "奖励已领取" };
  const prog = getMissionProgress(save, m);
  if (prog < m.target) return { ok: false, reason: "尚未达成目标" };
  save.claimedMissions.push(missionId);
  save.coins += m.rewardCoins;
  save.stats.coinsTotal += m.rewardCoins;
  const oldLevel = save.level;
  save.xp += m.rewardXp;
  save.level = computeLevel(save.xp).level;
  return { ok: true, mission: m, leveledUp: save.level > oldLevel, save: persistSave(save) };
}

export function awardRaceResults(save, track, result) {
  const rankMultipliers = [1.0, 0.72, 0.52, 0.36];
  const mult = rankMultipliers[Math.min(3, Math.max(0, result.rank - 1))];
  const placementCoins = Math.round(track.rewardCoins * mult);
  const totalEarned = result.coinsCollected + result.driftCoins + result.hitCoins + placementCoins;
  const xpGained = Math.round(track.rewardXp * (0.55 + mult * 0.55));

  const prevLevel = save.level;
  save.coins += totalEarned;
  save.xp += xpGained;
  save.level = computeLevel(save.xp).level;
  save.stats.races += 1;
  if (result.rank === 1) save.stats.wins += 1;
  save.stats.driftMeters += Math.round(result.driftMeters);
  save.stats.coinsTotal += totalEarned;
  save.stats.rivalHits += result.rivalHits;

  const prevBest = save.bestLapMs[track.id];
  const isNewRecord = Number.isFinite(result.totalTimeMs) && (!prevBest || result.totalTimeMs < prevBest);
  if (isNewRecord) {
    save.bestLapMs[track.id] = Math.round(result.totalTimeMs);
  }

  persistSave(save);
  return {
    placementCoins,
    totalEarned,
    xpGained,
    prevLevel,
    newLevel: save.level,
    leveledUp: save.level > prevLevel,
    isNewRecord
  };
}
