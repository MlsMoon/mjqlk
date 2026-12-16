import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { TRACKS, VEHICLES, CHARACTERS, getById } from "./data/registries.js";
import {
  loadSave,
  persistSave,
  resetSave,
  computeEffectiveStats,
  buyVehicle,
  buyCharacter,
  unlockOrSelectTrack,
  upgradeMod,
  claimMission,
  awardRaceResults
} from "./core/saveState.js";
import { buildTrackSpline } from "./core/trackSpline.js";
import { RaceSimulation } from "./core/physics.js";
import { createPbrToolkit } from "./render/pbrMaterials.js";
import { buildVehicleMesh } from "./render/vehicleBuilder.js";
import { buildCharacterMesh, createEjectedPayloadMesh } from "./render/characterBuilder.js";
import { buildTrackWorld } from "./render/worldBuilder.js";
import { buildWorkshopStage } from "./render/workshopBuilder.js";
import { SoundEngine } from "./render/audio.js";
import { HudAndHubController } from "./ui/hudAndHub.js";

const canvas = document.getElementById("gameCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x060b10, 0.0085);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 320);

let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.52, 0.92);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch {
  composer = null;
  bloomPass = null;
}

// Sky Dome Shader
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x03050a) },
    botColor: { value: new THREE.Color(0x0b1620) }
  },
  vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform vec3 topColor; uniform vec3 botColor; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0); gl_FragColor = vec4(mix(botColor, topColor, pow(h, 0.75)), 1.0); }"
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 20, 14), skyMat);
scene.add(skyDome);

// Global Lighting Rig
const hemiLight = new THREE.HemisphereLight(0x4a738c, 0x0b1012, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xc2dcff, 1.35);
sunLight.position.set(18, 28, 16);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
scene.add(sunLight);

const pbr = createPbrToolkit(renderer);
const sound = new SoundEngine();
let save = loadSave();
sound.setEnabled(save.settings.sound);

// Game Runtime State
let mode = "HUB"; // "HUB" | "COUNTDOWN" | "RACING" | "FINISHED"
let hubGroup = null;
let hubPedestal = null;
let hubRig = null;

let activeTrackWorld = null;
let activeSpline = null;
let sim = null;
let playerRig = null;
let rivalRigs = [];
let activeProjMeshes = new Map();
let burstParticles = [];
let finishHandled = false;
let hubDragSpin = 0;
let hubDragging = false;
let hubLastPointerX = 0;
let hubPopScale = 1;
let hubZoom = 1.0;
let hubZoomTarget = 1.0;
const activePointers = new Map();
let lastPinchDist = 0;
let cameraShake = 0;

const inputState = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
  drift: false,
  poop: false,
  poopSeen: false,
  poopQuickTap: false,
  nitro: false,
  nitroQueued: false
};

function clearInputState() {
  for (const k of Object.keys(inputState)) inputState[k] = false;
}

function getViewportLayout() {
  const w = Math.max(280, window.innerWidth);
  const h = Math.max(280, window.innerHeight);
  const aspect = w / h;
  const coarse = Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
  const isTouch = coarse;
  let layout = "desktop";
  if (aspect < 0.82) layout = "portrait";
  else if (aspect >= 1.35 && h <= 540) layout = "landscape-compact";
  else if (aspect >= 0.82 && aspect <= 1.35 && w >= 600) layout = "fold-square";
  return { layout, isTouch, w, h, aspect };
}

function syncResponsiveDom() {
  const info = getViewportLayout();
  const showTouch = info.isTouch || info.layout === "portrait" || info.layout === "landscape-compact" || (info.layout === "fold-square" && info.w <= 900);
  document.documentElement.dataset.layout = info.layout;
  document.documentElement.dataset.touch = showTouch ? "1" : "0";
  return info;
}

function applyHubCamera(snap = false, dt = 0.016) {
  const { layout, aspect } = getViewportLayout();
  const isBottomOpen = ui && ui.menuLevel !== "root";
  const presets = {
    "portrait": {
      gx: 0.55,
      gy: 1.48,
      gz: aspect < 0.46 ? 4.45 : 3.95,
      lx: 0,
      ly: isBottomOpen ? 0.04 : 0.18,
      fov: 46
    },
    "landscape-compact": {
      gx: 1.75,
      gy: 1.34,
      gz: 3.35,
      lx: 0.12,
      ly: isBottomOpen ? 0.18 : 0.42,
      fov: 44
    },
    "fold-square": {
      gx: 1.85,
      gy: 1.46,
      gz: 3.55,
      lx: 0.24,
      ly: isBottomOpen ? 0.14 : 0.28,
      fov: 45
    },
    "desktop": {
      gx: 2.05,
      gy: 1.38,
      gz: 3.15,
      lx: 0.22,
      ly: isBottomOpen ? 0.24 : 0.42,
      fov: 44
    }
  };
  const cfg = presets[layout] || presets.desktop;
  if (snap) {
    hubZoom = hubZoomTarget;
  } else {
    hubZoom += (hubZoomTarget - hubZoom) * Math.min(1, 10 * dt);
  }
  canvas.dataset.zoom = hubZoom.toFixed(2);
  const gx = cfg.lx + (cfg.gx - cfg.lx) * hubZoom;
  const gy = cfg.ly + (cfg.gy - cfg.ly) * (0.35 + 0.65 * hubZoom);
  const gz = cfg.gz * hubZoom;
  if (snap) {
    camera.position.set(gx, gy, gz);
    camera.fov = cfg.fov;
    camera.updateProjectionMatrix();
  } else {
    tmpCamGoal.set(gx, gy, gz);
    camera.position.lerp(tmpCamGoal, Math.min(1, 7 * dt));
    if (Math.abs(camera.fov - cfg.fov) > 0.1) {
      camera.fov += (cfg.fov - camera.fov) * Math.min(1, 8 * dt);
      camera.updateProjectionMatrix();
    }
  }
  camera.lookAt(cfg.lx, cfg.ly, 0);
  skyDome.position.set(0, 0, 0);
}

function createRacerAssembly(vehicleId, charId, attachHeroLights = false, studioMode = false) {
  const veh = buildVehicleMesh(vehicleId, pbr);
  const chr = buildCharacterMesh(charId, pbr);
  chr.root.position.copy(veh.sockets?.seatSocket?.position || veh.riderAnchor);
  veh.chassisGroup.add(chr.root);

  if (attachHeroLights) {
    const key = new THREE.PointLight(0xebf5ff, studioMode ? 1.05 : 6.2, 10.0, 1.1);
    key.position.set(1.85, 2.2, 1.0);
    veh.root.add(key);
    const fill = new THREE.PointLight(0xeef6ff, studioMode ? 0.75 : 5.2, 8.5, 1.1);
    fill.position.set(-1.5, 1.5, -1.3);
    veh.root.add(fill);
    if (!studioMode) {
      const roadHeadBeam = new THREE.PointLight(0xfffbe0, 8.2, 24, 1.15);
      roadHeadBeam.position.set(0, 1.25, 6.5);
      veh.root.add(roadHeadBeam);
    }
  }
  return { veh, chr };
}

function disposeObjectSafe(obj) {
  if (!obj) return;
  obj.traverse(o => {
    if (o.geometry?.dispose) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => {
        if (m && !pbr.sharedMaterials?.has(m) && typeof m.dispose === "function") {
          m.dispose();
        }
      });
    }
  });
}

function disposeHubStage() {
  if (!hubGroup) return;
  scene.remove(hubGroup);
  disposeObjectSafe(hubGroup);
  hubGroup = null;
  hubPedestal = null;
  hubRig = null;
}

function clearRaceStage() {
  if (activeTrackWorld) {
    activeTrackWorld.dispose();
    activeTrackWorld = null;
  }
  const clearRig = rig => {
    if (!rig) return;
    scene.remove(rig.veh.root);
    disposeObjectSafe(rig.veh.root);
  };
  clearRig(playerRig);
  playerRig = null;
  rivalRigs.forEach(clearRig);
  rivalRigs = [];
  for (const m of activeProjMeshes.values()) scene.remove(m);
  activeProjMeshes.clear();
  for (const pt of burstParticles) scene.remove(pt.mesh);
  burstParticles = [];
}

function applyEnvironment(biome) {
  if (biome === "sunset") {
    scene.environment = pbr.sunsetEnvTex || pbr.dayEnvTex;
    skyMat.uniforms.topColor.value.setHex(0x2d1b46);
    skyMat.uniforms.botColor.value.setHex(0xff8e52);
    scene.fog.color.setHex(0x522e42);
    scene.fog.density = 0.0042;
    hemiLight.color.setHex(0xffcf9e);
    hemiLight.groundColor.setHex(0x4a3538);
    hemiLight.intensity = 1.65;
    sunLight.color.setHex(0xffd7ad);
    sunLight.intensity = 2.1;
  } else if (biome === "bamboo") {
    scene.environment = pbr.nightEnvTex;
    skyMat.uniforms.topColor.value.setHex(0x0c221b);
    skyMat.uniforms.botColor.value.setHex(0x245643);
    scene.fog.color.setHex(0x133025);
    scene.fog.density = 0.0052;
    hemiLight.color.setHex(0x8cd6b6);
    hemiLight.groundColor.setHex(0x2a4538);
    hemiLight.intensity = 1.75;
    sunLight.color.setHex(0xd4ffea);
    sunLight.intensity = 1.9;
  } else if (biome === "skyport") {
    scene.environment = pbr.nightEnvTex;
    skyMat.uniforms.topColor.value.setHex(0x0a1430);
    skyMat.uniforms.botColor.value.setHex(0x214880);
    scene.fog.color.setHex(0x12264d);
    scene.fog.density = 0.0038;
    hemiLight.color.setHex(0x96c4ff);
    hemiLight.groundColor.setHex(0x2c4262);
    hemiLight.intensity = 1.85;
    sunLight.color.setHex(0xeaf4ff);
    sunLight.intensity = 2.1;
  } else {
    scene.environment = pbr.nightEnvTex;
    skyMat.uniforms.topColor.value.setHex(0x0d1b33);
    skyMat.uniforms.botColor.value.setHex(0x224163);
    scene.fog.color.setHex(0x162942);
    scene.fog.density = 0.0042;
    hemiLight.color.setHex(0x9cd0ff);
    hemiLight.groundColor.setHex(0x3a4d5c);
    hemiLight.intensity = 1.95;
    sunLight.color.setHex(0xe2f0ff);
    sunLight.intensity = 2.2;
  }
}

function enterHubMode() {
  clearRaceStage();
  disposeHubStage();
  clearInputState();
  mode = "HUB";
  cameraShake = 0;
  hubZoom = 1.0;
  hubZoomTarget = 1.0;
  activePointers.clear();
  lastPinchDist = 0;
  canvas.dataset.zoom = "1.00";
  sound.updateMotor(0, false, false, save.equippedVehicle, false);

  renderer.toneMappingExposure = 1.04;
  if (bloomPass) {
    bloomPass.strength = 0.06;
    bloomPass.threshold = 1.05;
  }

  scene.environment = pbr.nightEnvTex;
  skyMat.uniforms.topColor.value.setHex(0x06070a);
  skyMat.uniforms.botColor.value.setHex(0x0e1117);
  scene.fog.color.setHex(0x0a0c10);
  scene.fog.density = 0.016;
  hemiLight.color.setHex(0x8899ad);
  hemiLight.groundColor.setHex(0x14171c);
  hemiLight.intensity = 0.78;
  sunLight.color.setHex(0xfff4e2);
  sunLight.intensity = 1.15;
  sunLight.position.set(4, 9, 5);

  const ws = buildWorkshopStage(pbr);
  hubGroup = ws.group;
  hubPedestal = ws.pedestal;
  scene.add(hubGroup);

  hubRig = createRacerAssembly(save.equippedVehicle, save.equippedCharacter, true, true);
  hubRig.veh.root.position.y = 0.14;
  hubPedestal.add(hubRig.veh.root);
  hubPopScale = 1.2;

  ui.setMode("HUB");
  ui.setSlowMoActive(false);
  ui.renderHub(save);
  syncResponsiveDom();
  applyHubCamera(true);
}

function refreshHubTurntable() {
  if (mode !== "HUB") return;
  if (hubRig && hubPedestal) {
    hubPedestal.remove(hubRig.veh.root);
    disposeObjectSafe(hubRig.veh.root);
    hubRig = createRacerAssembly(save.equippedVehicle, save.equippedCharacter, true, true);
    hubRig.veh.root.position.y = 0.14;
    hubPedestal.add(hubRig.veh.root);
    hubPopScale = 1.22;
  }
}

function startRace() {
  disposeHubStage();
  clearRaceStage();
  clearInputState();
  activePointers.clear();

  renderer.toneMappingExposure = 1.28;
  if (bloomPass) {
    bloomPass.strength = 0.40;
    bloomPass.threshold = 0.90;
  }
  sunLight.position.set(18, 28, 16);

  const trackDef = getById(TRACKS, save.selectedTrack);
  applyEnvironment(trackDef.biome);

  activeSpline = buildTrackSpline(trackDef.controlPoints, 600, trackDef.roadHalfWidth);
  activeTrackWorld = buildTrackWorld(trackDef, activeSpline, pbr, scene);

  const effStats = computeEffectiveStats(save);
  sim = new RaceSimulation(
    { def: trackDef, spline: activeSpline },
    { ...effStats, vehicleId: save.equippedVehicle, charId: save.equippedCharacter }
  );
  finishHandled = false;

  playerRig = createRacerAssembly(save.equippedVehicle, save.equippedCharacter, true);
  scene.add(playerRig.veh.root);

  rivalRigs = sim.rivals.map(r => {
    const rig = createRacerAssembly(r.vehicleId, r.charId, false);
    scene.add(rig.veh.root);
    return rig;
  });

  mode = "COUNTDOWN";
  ui.setMode("COUNTDOWN", trackDef.laps);
  ui.setCountdown(3);
  sound.playCountdown(false);
}

const ui = new HudAndHubController({
  onMenuChange() {},
  onTabSwitch() {
    ui.renderHub(save);
  },
  onSelectOrUnlockTrack(trackId) {
    const res = unlockOrSelectTrack(save, trackId);
    if (!res.ok) return ui.showToast(res.reason);
    save = res.save;
    ui.showToast(res.selectedOnly ? `已选赛道：${getById(TRACKS, trackId).name}` : `🏁 解锁新赛道：${res.item.name}!`);
    ui.renderHub(save);
  },
  onBuyOrEquipVehicle(vehId) {
    const res = buyVehicle(save, vehId);
    if (!res.ok) return ui.showToast(res.reason);
    save = res.save;
    refreshHubTurntable();
    ui.showToast(res.equippedOnly ? `已装配：${getById(VEHICLES, vehId).name}` : `🏍️ 购买新车：${res.item.name}!`);
    ui.renderHub(save);
  },
  onBuyOrEquipCharacter(charId) {
    const res = buyCharacter(save, charId);
    if (!res.ok) return ui.showToast(res.reason);
    save = res.save;
    refreshHubTurntable();
    ui.showToast(res.equippedOnly ? `已切换车手：${getById(CHARACTERS, charId).name}` : `🐔 招募车手：${res.item.name}!`);
    ui.renderHub(save);
  },
  onUpgradeMod(modId) {
    const res = upgradeMod(save, modId);
    if (!res.ok) return ui.showToast(res.reason);
    save = res.save;
    sound.playCoin();
    ui.showToast(`🔧 改装成功！当前 Lv.${res.newLevel}`);
    ui.renderHub(save);
  },
  onClaimMission(missionId) {
    const res = claimMission(save, missionId);
    if (!res.ok) return ui.showToast(res.reason);
    save = res.save;
    sound.playFinish(1);
    ui.showToast(`🎉 领取任务奖励 +${res.mission.rewardCoins} 💰`);
    ui.renderHub(save);
  },
  onToggleSound() {
    save.settings.sound = !save.settings.sound;
    persistSave(save);
    sound.setEnabled(save.settings.sound);
    ui.setSoundState(save.settings.sound);
  },
  onToggleSlowMo(checked) {
    save.settings.slowMo = Boolean(checked);
    persistSave(save);
  },
  onResetSave() {
    save = resetSave();
    refreshHubTurntable();
    ui.renderHub(save);
    ui.showToast("本地存档已重置（含 350 开局金币）");
  },
  onStartRace() {
    startRace();
  },
  onReturnToHub() {
    enterHubMode();
  }
});

ui.setSoundState(save.settings.sound);

// Keyboard & Touch Input Bindings
window.addEventListener("keydown", e => {
  if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === "w" || e.key === "ArrowUp") inputState.throttle = true;
  else if (k === "s" || e.key === "ArrowDown") inputState.brake = true;
  else if (k === "a" || e.key === "ArrowLeft") inputState.steerLeft = true;
  else if (k === "d" || e.key === "ArrowRight") inputState.steerRight = true;
  else if (e.code === "Space") {
    if (sim && mode === "RACING") e.preventDefault();
    inputState.drift = true;
  } else if (e.key === "Shift" || k === "e") {
    inputState.nitro = true;
    if (!e.repeat) inputState.nitroQueued = true;
    document.getElementById("btnNitro").classList.add("pressed");
  } else if (k === "q" || k === "f") {
    inputState.poop = true;
    if (!e.repeat) inputState.poopSeen = true;
    document.getElementById("btnPoop").classList.add("pressed");
  } else if (e.key === "Escape") {
    if (mode === "RACING" || mode === "COUNTDOWN") enterHubMode();
    else if (mode === "HUB") {
      const helpEl = document.getElementById("helpModal");
      if (helpEl?.classList.contains("active")) helpEl.classList.remove("active");
      else if (ui.menuLevel !== "root") ui.closeSubMenu();
    }
  }
});

window.addEventListener("keyup", e => {
  const k = e.key.toLowerCase();
  if (k === "w" || e.key === "ArrowUp") inputState.throttle = false;
  else if (k === "s" || e.key === "ArrowDown") inputState.brake = false;
  else if (k === "a" || e.key === "ArrowLeft") inputState.steerLeft = false;
  else if (k === "d" || e.key === "ArrowRight") inputState.steerRight = false;
  else if (e.code === "Space") inputState.drift = false;
  else if (e.key === "Shift" || k === "e") {
    inputState.nitro = false;
    document.getElementById("btnNitro").classList.remove("pressed");
  } else if (k === "q" || k === "f") {
    inputState.poop = false;
    if (inputState.poopSeen) {
      inputState.poopSeen = false;
      inputState.poopQuickTap = true;
    }
    document.getElementById("btnPoop").classList.remove("pressed");
  }
});

function bindTouchHold(el, key) {
  if (!el) return;
  const down = e => {
    e.preventDefault();
    inputState[key] = true;
    if (key === "nitro") inputState.nitroQueued = true;
    if (key === "poop") inputState.poopSeen = true;
    el.classList.add("pressed");
  };
  const up = () => {
    inputState[key] = false;
    if (key === "poop" && inputState.poopSeen) {
      inputState.poopSeen = false;
      inputState.poopQuickTap = true;
    }
    el.classList.remove("pressed");
  };
  el.addEventListener("pointerdown", down);
  window.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
}
bindTouchHold(document.getElementById("btnPoop"), "poop");
bindTouchHold(document.getElementById("btnNitro"), "nitro");
bindTouchHold(document.getElementById("btnTouchLeft"), "steerLeft");
bindTouchHold(document.getElementById("btnTouchRight"), "steerRight");
bindTouchHold(document.getElementById("btnTouchDrift"), "drift");
bindTouchHold(document.getElementById("btnTouchNitro"), "nitro");

// Interactive 360° Turntable Drag + Scroll-Wheel & Touch Pinch Zoom in Workshop
window.addEventListener("wheel", e => {
  if (mode !== "HUB") return;
  if (e.target.closest("#hubTabBody, .modal-card")) return;
  e.preventDefault();
  const delta = e.deltaY * 0.0012;
  hubZoomTarget = Math.min(1.65, Math.max(0.58, hubZoomTarget + delta));
}, { passive: false });

canvas.addEventListener("pointerdown", e => {
  if (mode !== "HUB") return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1) {
    hubDragging = true;
    hubLastPointerX = e.clientX;
    lastPinchDist = 0;
  } else if (activePointers.size === 2) {
    hubDragging = false;
    const pts = Array.from(activePointers.values());
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});
window.addEventListener("pointermove", e => {
  if (mode !== "HUB" || !hubPedestal) return;
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist > 8 && dist > 8) {
      const ratio = lastPinchDist / dist;
      hubZoomTarget = Math.min(1.65, Math.max(0.58, hubZoomTarget * ratio));
    }
    lastPinchDist = dist;
    return;
  }
  if (!hubDragging) return;
  const dx = e.clientX - hubLastPointerX;
  hubLastPointerX = e.clientX;
  hubPedestal.rotation.y += dx * 0.01;
  hubDragSpin = dx * 0.08;
});
const endPointer = e => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = 0;
  if (activePointers.size === 0) hubDragging = false;
};
window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);

function onResize() {
  const { w, h } = syncResponsiveDom();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  if (mode === "HUB") applyHubCamera(true);
}
window.addEventListener("resize", onResize);
window.addEventListener("orientationchange", () => setTimeout(onResize, 60));
onResize();

// Pre-allocated Scratch Math Objects (zero GC churn inside 60fps loop)
const tmpMat = new THREE.Matrix4();
const tmpXAxis = new THREE.Vector3();
const tmpYAxis = new THREE.Vector3();
const tmpZAxis = new THREE.Vector3();
const tmpCamGoal = new THREE.Vector3();
const tmpCamLook = new THREE.Vector3();
const tmpCloacaPos = new THREE.Vector3();
const tmpProjPos = new THREE.Vector3();

function alignRacerToSpline(racer, rig, dt, simNow) {
  const w = activeSpline.toWorld(racer.s, racer.d, 0);
  const f = w.frame;
  const c = Math.cos(racer.headingOffset || 0);
  const s = Math.sin(racer.headingOffset || 0);

  tmpZAxis.set(
    f.tangent.x * c + f.right.x * s,
    f.tangent.y * c + f.right.y * s,
    f.tangent.z * c + f.right.z * s
  ).normalize();
  tmpXAxis.set(-f.right.x * c + f.tangent.x * s, -f.right.y * c + f.tangent.y * s, -f.right.z * c + f.tangent.z * s).normalize();
  tmpYAxis.set(f.up.x, f.up.y, f.up.z).normalize();

  tmpMat.makeBasis(tmpXAxis, tmpYAxis, tmpZAxis);
  rig.veh.root.position.set(w.x, w.y + (racer.hopY || 0), w.z);
  rig.veh.root.quaternion.setFromRotationMatrix(tmpMat);

  const stunSpin = racer.hitStunTimer > 0 ? Math.sin(simNow * 0.03) * 0.8 : 0;
  rig.veh.updateVisuals(
    racer.wheelSpin,
    (racer.headingOffset || 0) * 0.65,
    (racer.leanAngle || 0) + stunSpin,
    Boolean(racer.drifting),
    racer.driftTier || 0,
    (racer.boostTimer || 0) > 0 || Boolean(racer.nitroActive),
    simNow
  );
  rig.veh.root.updateMatrixWorld(true);
  rig.chr.update({
    dt,
    simNow,
    steerAng: racer.headingOffset || 0,
    leanAng: racer.leanAngle || 0,
    speedKmh: racer.speedKmh,
    cloacaCharge: racer.cloacaCharge || 0,
    nitroActive: Boolean(racer.nitroActive),
    inCockpit: false,
    sockets: rig.veh.sockets,
    leftGripMarker: rig.veh.leftGripMarker,
    rightGripMarker: rig.veh.rightGripMarker
  });
}

// Pre-allocated shared PBR VFX pools for Fart-Diarrhea Nitro & Feather shedding
const fartCloudGeo = new THREE.DodecahedronGeometry(0.16, 1);
const fartCloudMat = new THREE.MeshStandardMaterial({
  color: 0x9eff2e,
  emissive: 0x62d914,
  emissiveIntensity: 0.9,
  roughness: 0.85,
  transparent: true,
  opacity: 0.62
});
const splatterGeo = new THREE.SphereGeometry(0.068, 7, 7);
const splatterMat = new THREE.MeshPhysicalMaterial({
  color: 0x6b3c10,
  roughness: 0.14,
  metalness: 0.08,
  clearcoat: 0.95
});
const featherFlakeGeo = new THREE.BoxGeometry(0.09, 0.015, 0.04);
const featherFlakeMat = new THREE.MeshStandardMaterial({ color: 0xf7e7c8, roughness: 0.65 });

function emitNitroStream(cloacaWorldPos, tangentVec, roadY) {
  // Chartreuse green expanding fart gas puff
  const gas = new THREE.Mesh(fartCloudGeo, fartCloudMat);
  gas.position.copy(cloacaWorldPos);
  gas.position.y += (Math.random() - 0.3) * 0.12;
  scene.add(gas);
  burstParticles.push({
    mesh: gas,
    vel: new THREE.Vector3(
      -tangentVec.x * 11 + (Math.random() - 0.5) * 2.2,
      0.8 + Math.random() * 1.4,
      -tangentVec.z * 11 + (Math.random() - 0.5) * 2.2
    ),
    life: 0.48,
    maxLife: 0.48,
    kind: "gas",
    floorY: roadY + 0.05
  });

  // Glossy brown diarrhea splatter jet droplets
  for (let i = 0; i < 2; i++) {
    const drop = new THREE.Mesh(splatterGeo, splatterMat);
    drop.position.copy(cloacaWorldPos);
    drop.scale.set(0.8 + Math.random() * 0.7, 0.7, 1.4);
    scene.add(drop);
    burstParticles.push({
      mesh: drop,
      vel: new THREE.Vector3(
        -tangentVec.x * (14 + Math.random() * 6) + (Math.random() - 0.5) * 3.0,
        -0.5 + Math.random() * 2.1,
        -tangentVec.z * (14 + Math.random() * 6) + (Math.random() - 0.5) * 3.0
      ),
      life: 0.58,
      maxLife: 0.58,
      kind: "splatter",
      floorY: roadY + 0.04
    });
  }

  // Shedding flapping feather flake
  if (Math.random() < 0.45) {
    const fl = new THREE.Mesh(featherFlakeGeo, featherFlakeMat);
    fl.position.copy(cloacaWorldPos).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3, 0));
    scene.add(fl);
    burstParticles.push({
      mesh: fl,
      vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 2.2 + Math.random() * 1.8, (Math.random() - 0.5) * 4.5),
      life: 0.65,
      maxLife: 0.65,
      kind: "feather",
      floorY: roadY + 0.03
    });
  }
}

function spawnBurst(worldPos, colorHex, count = 14) {
  const geo = new THREE.SphereGeometry(0.06, 6, 6);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 2.2,
    toneMapped: false
  });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(worldPos);
    scene.add(m);
    burstParticles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6),
      life: 0.65
    });
  }
}

let lastTime = performance.now();
let simMs = 0;
let frameIdx = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  frameIdx++;

  if (mode === "HUB") {
    simMs += rawDt * 1000;
    if (hubPedestal && hubRig) {
      if (!hubDragging) {
        hubPedestal.rotation.y += (0.38 + hubDragSpin) * rawDt;
        hubDragSpin *= Math.exp(-3.5 * rawDt);
      }
      hubPopScale += (1.0 - hubPopScale) * Math.min(1, 10 * rawDt);
      hubRig.veh.root.scale.setScalar(hubPopScale);
      const idleSteer = Math.sin(simMs * 0.0011) * 0.08;
      const idleLean = 0.025 * Math.sin(simMs * 0.0014);
      hubRig.veh.updateVisuals(0, idleSteer, idleLean, false, 0, false, simMs);
      hubRig.veh.root.updateMatrixWorld(true);
      hubRig.chr.update({
        dt: rawDt,
        simNow: simMs,
        steerAng: idleSteer,
        leanAng: idleLean,
        speedKmh: 0,
        cloacaCharge: 0,
        inCockpit: false,
        sockets: hubRig.veh.sockets,
        leftGripMarker: hubRig.veh.leftGripMarker,
        rightGripMarker: hubRig.veh.rightGripMarker
      });
    }
    applyHubCamera(false, rawDt);
  } else if (sim && activeSpline && playerRig) {
    const stepRes = sim.step(rawDt, inputState, save.settings.slowMo);
    const dt = stepRes.dt;
    simMs += dt * 1000;
    mode = sim.phase;

    // Handle discrete race events
    for (const ev of sim.consumeEvents()) {
      if (ev.type === "countdown") {
        ui.setCountdown(ev.sec);
        sound.playCountdown(false);
      } else if (ev.type === "go") {
        ui.setMode("RACING", sim.totalLaps);
        ui.setCountdown(0);
        sound.playCountdown(true);
      } else if (ev.type === "coin") {
        sound.playCoin();
      } else if (ev.type === "drift_hop") {
        sound.playDriftHop();
      } else if (ev.type === "drift_tier") {
        sound.playDriftTier(ev.tier);
      } else if (ev.type === "drift_boost") {
        sound.playBoost();
        ui.showToast(`🔥 ${ev.tier} 档漂移爆发! +${ev.bonusCoins} 💰`);
        ui.showComicPop(`DRIFT ×${ev.tier}!`);
      } else if (ev.type === "pad_boost") {
        sound.playBoost();
        ui.showToast("⚡ 踩中加速带冲刺!");
        ui.showComicPop("BOOST!!");
      } else if (ev.type === "eject") {
        sound.playEject(ev.kind === "redegg");
        playerRig.chr.cloacaGroup.getWorldPosition(tmpCloacaPos);
        spawnBurst(tmpCloacaPos, ev.kind === "redegg" ? 0xff2814 : 0xf2ff02, ev.kind === "redegg" ? 18 : 10);
        if (ev.slowMo) ui.setSlowMoActive(true, ev.kind);
      } else if (ev.type === "hit_rival") {
        sound.playCollision(true);
        cameraShake = Math.max(cameraShake, 0.14);
        ui.showToast(`💥 爆蛋命中 ${ev.name}! +${ev.bounty} 💰`);
        ui.showComicPop("BOOM!!", true);
      } else if (ev.type === "nitro_start") {
        sound.playNitroStart();
        ui.showToast(ev.full ? "💨💨 满管放屁拉稀超级加速!!" : "💨 扑翅放屁拉稀氮气启动!");
        ui.showComicPop("FART NITRO!!");
      } else if (ev.type === "nitro_hit_rival") {
        sound.playCollision(false);
        cameraShake = Math.max(cameraShake, 0.12);
        ui.showToast(`💨 放屁尾气熏翻 ${ev.name}! +${ev.bounty} 💰`);
        ui.showComicPop(`STINKY +${ev.bounty}!`);
      } else if (ev.type === "wall_hit") {
        sound.playCollision(ev.severity > 0.35);
        cameraShake = Math.max(cameraShake, 0.1 + ev.severity * 0.14);
        spawnBurst(playerRig.veh.root.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xf2ff02, 7);
        ui.showComicPop("CLANG!", true);
      } else if (ev.type === "bump_rival") {
        sound.playCollision(false);
        cameraShake = Math.max(cameraShake, 0.12);
        spawnBurst(playerRig.veh.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffaa00, 8);
        ui.showComicPop("BUMP!", true);
      } else if (ev.type === "ram_rival") {
        sound.playCollision(true);
        cameraShake = Math.max(cameraShake, 0.18);
        spawnBurst(playerRig.veh.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xff2814, 14);
        ui.showToast(`💥 强力撞飞 ${ev.name}! +${ev.bounty} 💰`);
        ui.showComicPop(`RAM +${ev.bounty}!`);
      } else if (ev.type === "obstacle_hit") {
        sound.playCollision(!ev.smashed);
        cameraShake = Math.max(cameraShake, ev.smashed ? 0.1 : 0.18);
        const pf = activeSpline.sampleAt(sim.player.s);
        activeTrackWorld.triggerObstacleFly(ev.id, ev.flyDir || 1, pf.tangent);
        if (ev.smashed) {
          ui.showToast(`🚧 撞碎路障! +${ev.bonus} 💰`);
          ui.showComicPop("SMASH +15!");
        } else {
          ui.showToast("🚧 擦撞路障减速!");
          ui.showComicPop("CRASH!", true);
        }
      } else if (ev.type === "lap" && ev.lap <= ev.totalLaps) {
        ui.showToast(`🏁 进入第 ${ev.lap} / ${ev.totalLaps} 圈!`);
      } else if (ev.type === "finish" && !finishHandled) {
        finishHandled = true;
        ui.setSlowMoActive(false);
        sound.updateMotor(0, false, false, save.equippedVehicle);
        sound.playFinish(ev.rank);
        const trackDef = getById(TRACKS, save.selectedTrack);
        const delta = awardRaceResults(save, trackDef, ev);
        ui.renderHub(save);
        ui.showResults(trackDef, ev, delta);
      }
    }

    if (sim.bulletTime <= 0) ui.setSlowMoActive(false);

    // Sync 3D Player & Rivals onto Spline
    alignRacerToSpline(sim.player, playerRig, dt, simMs);
    for (let i = 0; i < sim.rivals.length; i++) {
      alignRacerToSpline(sim.rivals[i], rivalRigs[i], dt, simMs);
    }

    // Sync Collectible Coins & Flying Obstacles
    activeTrackWorld.syncCollectibles(sim.coins, sim.player.lap, simMs, dt, sim.obstacles);

    // Sync Ejected Projectiles
    const liveIds = new Set();
    for (const pr of sim.projectiles) {
      liveIds.add(pr.id);
      let mesh = activeProjMeshes.get(pr.id);
      if (!mesh) {
        mesh = createEjectedPayloadMesh(pr.kind);
        scene.add(mesh);
        activeProjMeshes.set(pr.id, mesh);
      }
      mesh.position.set(pr.pos.x, pr.pos.y, pr.pos.z);
      mesh.rotation.x += 7 * dt;
      mesh.rotation.y += 5 * dt;
    }
    for (const [id, mesh] of activeProjMeshes.entries()) {
      if (!liveIds.has(id)) {
        scene.remove(mesh);
        activeProjMeshes.delete(id);
      }
    }

    // Burst, Gas, Diarrhea Splatter & Shedding Feather particles
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const pt = burstParticles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        scene.remove(pt.mesh);
        burstParticles.splice(i, 1);
        continue;
      }
      if (pt.kind === "gas") {
        pt.vel.y += 1.8 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        const expand = 1.0 + (1 - pt.life / pt.maxLife) * 2.4;
        pt.mesh.scale.setScalar(expand);
      } else if (pt.kind === "splatter") {
        pt.vel.y -= 13.5 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.mesh.position.y <= pt.floorY) {
          pt.mesh.position.y = pt.floorY;
          pt.vel.multiplyScalar(0.35);
          pt.vel.y = 0;
          pt.mesh.scale.set(1.6, 0.25, 1.8); // Flat brown puddle splat!
        }
      } else {
        pt.vel.y -= (pt.kind === "feather" ? 4.5 : 10) * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.kind === "feather") pt.mesh.rotation.z += 9 * dt;
        else pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 1.4));
      }
    }

    // Active Fart-Diarrhea Jetstream VFX while Player Nitro fires!
    if (sim.player.nitroActive && frameIdx % 2 === 0) {
      playerRig.chr.cloacaGroup.getWorldPosition(tmpCloacaPos);
      const pf = activeSpline.sampleAt(sim.player.s);
      emitNitroStream(tmpCloacaPos, pf.tangent, pf.pos.y);
    }

    // Chase Camera + Slow-Mo Close-Up Tracking
    const p = sim.player;
    const pFrame = activeSpline.sampleAt(p.s);
    const pPos = playerRig.veh.root.position;
    skyDome.position.copy(pPos);

    if (sim.bulletTime > 0 && sim.lastProjectile && activeProjMeshes.has(sim.lastProjectile.id)) {
      playerRig.chr.cloacaGroup.getWorldPosition(tmpCloacaPos);
      const pm = activeProjMeshes.get(sim.lastProjectile.id);
      tmpProjPos.copy(pm.position);
      const dist = tmpProjPos.distanceTo(tmpCloacaPos);
      if (dist > 1.7) {
        tmpProjPos.lerp(tmpCloacaPos, 1 - (1.7 / dist));
      }
      tmpCamLook.copy(tmpCloacaPos).lerp(tmpProjPos, 0.45);
      // Position camera cleanly behind-right 3/4 so both hen tail & projectile sit centered
      tmpCamGoal.set(
        tmpCamLook.x - pFrame.tangent.x * 2.55 + pFrame.right.x * 2.35,
        Math.max(pPos.y + 0.85, tmpCamLook.y + 0.35),
        tmpCamLook.z - pFrame.tangent.z * 2.55 + pFrame.right.z * 2.35
      );
      camera.position.lerp(tmpCamGoal, Math.min(1, 14 * rawDt));
      camera.lookAt(tmpCamLook);
      camera.fov += (40 - camera.fov) * Math.min(1, 10 * rawDt);
      camera.updateProjectionMatrix();
    } else {
      const chaseBack = 4.6 + (p.nitroActive ? 0.95 : (p.boostTimer > 0 ? 0.55 : 0));
      const chaseUp = 2.05;
      const driftSwing = (p.drifting ? -p.driftDir * 0.75 : 0) + (p.lateralVel * 0.04);
      cameraShake = Math.max(0, cameraShake - rawDt * 0.85);
      const shakeAmt = (p.nitroActive ? 0.045 : 0) + cameraShake;
      const shakeX = shakeAmt > 0 ? Math.sin(now * 0.085) * shakeAmt : 0;
      const shakeY = shakeAmt > 0 ? Math.cos(now * 0.072) * shakeAmt * 0.7 : 0;
      tmpCamGoal.set(
        pPos.x - pFrame.tangent.x * chaseBack + pFrame.right.x * driftSwing + shakeX,
        pPos.y + chaseUp + shakeY,
        pPos.z - pFrame.tangent.z * chaseBack + pFrame.right.z * driftSwing
      );
      tmpCamLook.set(
        pPos.x + pFrame.tangent.x * 5.2,
        pPos.y + 1.05,
        pPos.z + pFrame.tangent.z * 5.2
      );
      camera.position.lerp(tmpCamGoal, Math.min(1, 8.5 * rawDt));
      camera.lookAt(tmpCamLook);

      const { layout } = getViewportLayout();
      const baseFov = layout === "portrait" ? 56 : (layout === "fold-square" ? 51 : 48);
      const targetFov = baseFov + (p.nitroActive ? 10 : (p.boostTimer > 0 ? 6 : (p.drifting ? 3 : 0)));
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, 6 * rawDt);
        camera.updateProjectionMatrix();
      }
    }

    if (mode === "RACING") {
      sound.updateMotor(p.speedKmh / 120, p.drifting, p.boostTimer > 0, save.equippedVehicle, p.nitroActive);
    }
    ui.updateRaceHud(sim, save, inputState);
    if (frameIdx % 2 === 0) {
      ui.drawMinimap(activeSpline, sim.player, sim.rivals);
    }
  }

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

enterHubMode();
requestAnimationFrame(animate);
