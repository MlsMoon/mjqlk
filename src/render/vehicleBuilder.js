import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { VEHICLES, getById } from "../data/registries.js";
import { attachComicOutlines } from "./pbrMaterials.js";

function createTireAndRim(radius, width, rimColor, accentMat, tireMat, whiteWall = false) {
  const wheelWrap = new THREE.Group();
  const spinGroup = new THREE.Group();
  wheelWrap.add(spinGroup);

  const tubeR = width * 0.52;
  const mainR = radius - tubeR;
  const tire = new THREE.Mesh(new THREE.TorusGeometry(mainR, tubeR, 16, 36), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  spinGroup.add(tire);

  const alloyMat = new THREE.MeshPhysicalMaterial({
    color: rimColor,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.5,
    envMapIntensity: 1.4
  });

  if (whiteWall) {
    const wwMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.55 });
    const ww = new THREE.Mesh(new THREE.TorusGeometry(mainR * 0.86, 0.018, 8, 28), wwMat);
    ww.rotation.y = Math.PI / 2;
    spinGroup.add(ww);
  }

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(mainR * 0.78, mainR * 0.78, width * 0.9, 24, 1, true), alloyMat);
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.45, mainR * 1.45, 0.02), alloyMat);
    spoke.rotation.x = (i / 6) * Math.PI;
    spinGroup.add(spoke);
  }

  const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(mainR * 0.79, 0.008, 8, 20, 0.9), accentMat);
  rimGlow.rotation.y = Math.PI / 2;
  spinGroup.add(rimGlow);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, width * 1.1, 16), alloyMat);
  hub.rotation.z = Math.PI / 2;
  spinGroup.add(hub);

  return { wheelWrap, spinGroup };
}

function createHublessWheel(radius, width, neonMat, darkMat) {
  const wheelWrap = new THREE.Group();
  const spinGroup = new THREE.Group();
  wheelWrap.add(spinGroup);

  const outer = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.04, 0.042, 16, 42), darkMat);
  outer.rotation.y = Math.PI / 2;
  outer.castShadow = true;
  spinGroup.add(outer);

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.068, 0.014, 10, 42), neonMat);
  glowRing.rotation.y = Math.PI / 2;
  spinGroup.add(glowRing);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.4, 0.025, 0.03), neonMat);
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(0, Math.cos(a) * (radius - 0.065), Math.sin(a) * (radius - 0.065));
    spinGroup.add(fin);
  }

  return { wheelWrap, spinGroup };
}

/**
 * Builds one of the 5 distinct PBR 3D two-wheeler rigs defined in VEHICLES.
 */
export function buildVehicleMesh(vehicleId, pbr) {
  const spec = getById(VEHICLES, vehicleId);
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const bodyMat = new THREE.MeshToonMaterial({
    color: spec.palette.primary,
    gradientMap: pbr.toonGradientMap
  });
  const secMat = new THREE.MeshToonMaterial({
    color: spec.palette.secondary,
    gradientMap: pbr.toonGradientMap
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.palette.accent,
    emissive: spec.palette.accent,
    emissiveIntensity: spec.id === "tron" ? 2.1 : 1.0,
    roughness: 0.22,
    metalness: 0.35
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce2de,
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.5,
    envMapIntensity: 1.5
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x151719,
    bumpMap: pbr.treadBump,
    bumpScale: 0.004,
    roughness: 0.85,
    metalness: 0.08
  });
  const seatMat = new THREE.MeshPhysicalMaterial({
    color: spec.id === "retro" ? 0x6b3a22 : 0x202422,
    bumpMap: pbr.leatherBump,
    bumpScale: 0.0025,
    roughness: 0.55,
    metalness: 0.05,
    sheen: 0.78,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0x5b625c)
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2238,
    emissive: 0xff1e38,
    emissiveIntensity: 1.5,
    roughness: 0.18
  });
  const headLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf4ffd8,
    emissiveIntensity: 2.2,
    roughness: 0.1
  });

  const steerPivot = new THREE.Group();
  chassisGroup.add(steerPivot);

  let frontWheel;
  let rearWheel;
  let riderAnchor = new THREE.Vector3(0, 0.75, -0.10);
  let handlebarWidth = 0.29;
  let handlebarPos = new THREE.Vector3(0, 0.93, -0.25);
  const footPos = new THREE.Vector3(0.17, 0.30, 0.18);
  let torsoPitch = 0.16;
  let kneeOut = 0.38;
  let mountPegs = false;

  if (spec.id === "ce6") {
    frontWheel = createTireAndRim(0.235, 0.11, 0x2a2f32, accentMat, tireMat);
    rearWheel = createTireAndRim(0.235, 0.12, 0x2a2f32, accentMat, tireMat);
    frontWheel.wheelWrap.position.set(0, 0.235, 0.67);
    rearWheel.wheelWrap.position.set(0, 0.235, -0.66);
    chassisGroup.add(rearWheel.wheelWrap);
    steerPivot.position.set(0, 0, 0.67);
    frontWheel.wheelWrap.position.set(0, 0.235, 0);
    steerPivot.add(frontWheel.wheelWrap);

    const floorDeck = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.15, 0.66, 3, 0.035), bodyMat);
    floorDeck.position.set(0, 0.21, 0.06);
    floorDeck.castShadow = true;
    chassisGroup.add(floorDeck);

    const rearHull = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.34, 0.76, 3, 0.055), bodyMat);
    rearHull.position.set(0, 0.49, -0.42);
    rearHull.castShadow = true;
    chassisGroup.add(rearHull);

    [-0.225, 0.225].forEach(sx => {
      const strip = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.04, 0.36, 2, 0.008), accentMat);
      strip.position.set(sx, 0.49, -0.45);
      chassisGroup.add(strip);
    });

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.10, 0.62, 3, 0.04), seatMat);
    seat.position.set(0, 0.70, -0.35);
    chassisGroup.add(seat);

    const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 10, 20, Math.PI), chromeMat);
    grabRail.rotation.x = Math.PI / 2;
    grabRail.rotation.z = Math.PI;
    grabRail.position.set(0, 0.71, -0.71);
    chassisGroup.add(grabRail);

    const apron = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.62, 0.24, 3, 0.05), bodyMat);
    apron.position.set(0, 0.56, 0.46);
    apron.rotation.x = -0.25;
    apron.castShadow = true;
    chassisGroup.add(apron);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 10, 28), accentMat);
    halo.position.set(0, 0.57, 0.59);
    halo.rotation.x = -0.24;
    chassisGroup.add(halo);

    const headLamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), headLedMat);
    headLamp.position.set(0, 0.57, 0.59);
    chassisGroup.add(headLamp);

    const tailLamp = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.055, 0.04, 2, 0.014), tailMat);
    tailLamp.position.set(0, 0.51, -0.80);
    chassisGroup.add(tailLamp);

    handlebarPos.set(0, 0.93, -0.25);
    handlebarWidth = 0.29;
    riderAnchor.set(0, 0.75, -0.10);
    footPos.set(0.165, 0.30, 0.18);
    torsoPitch = 0.16;
    kneeOut = 0.38;

    // Tactile rubber floorpad strips under rider feet
    [-0.145, 0.145].forEach(px => {
      const pad = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.015, 0.24, 2, 0.005), tireMat);
      pad.position.set(px, 0.29, 0.12);
      chassisGroup.add(pad);
    });
  } else if (spec.id === "retro") {
    frontWheel = createTireAndRim(0.225, 0.105, 0xdce2de, accentMat, tireMat, true);
    rearWheel = createTireAndRim(0.225, 0.115, 0xdce2de, accentMat, tireMat, true);
    steerPivot.position.set(0, 0, 0.65);
    frontWheel.wheelWrap.position.set(0, 0.225, 0);
    steerPivot.add(frontWheel.wheelWrap);
    rearWheel.wheelWrap.position.set(0, 0.225, -0.62);
    chassisGroup.add(rearWheel.wheelWrap);

    const deck = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.11, 0.58, 3, 0.03), secMat);
    deck.position.set(0, 0.19, 0.06);
    chassisGroup.add(deck);

    // Vespa-style bulbous teardrop rear body
    const rearPod = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), bodyMat);
    rearPod.scale.set(0.95, 0.72, 1.42);
    rearPod.position.set(0, 0.45, -0.40);
    rearPod.castShadow = true;
    chassisGroup.add(rearPod);

    const creamSide = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), secMat);
    creamSide.scale.set(1.06, 0.45, 1.15);
    creamSide.position.set(0, 0.44, -0.40);
    chassisGroup.add(creamSide);

    const legShield = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.58, 0.14, 3, 0.045), bodyMat);
    legShield.position.set(0, 0.52, 0.44);
    legShield.rotation.x = -0.22;
    chassisGroup.add(legShield);

    const saddle = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.12, 0.52, 3, 0.05), seatMat);
    saddle.position.set(0, 0.67, -0.34);
    chassisGroup.add(saddle);

    // Retro Round Chrome Headlight perched on handlebar nacelle
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.13, 16), bodyMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(0, 0.96, -0.10);
    steerPivot.add(nacelle);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.065, 18), headLedMat);
    lens.position.set(0, 0.96, -0.03);
    steerPivot.add(lens);

    const retroTail = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), tailMat);
    retroTail.scale.set(1.2, 0.85, 0.7);
    retroTail.position.set(0, 0.50, -0.78);
    chassisGroup.add(retroTail);

    handlebarPos.set(0, 0.93, -0.24);
    handlebarWidth = 0.28;
    riderAnchor.set(0, 0.72, -0.12);
    footPos.set(0.16, 0.27, 0.16);
    torsoPitch = 0.14;
    kneeOut = 0.35;

    [-0.135, 0.135].forEach(px => {
      const pad = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.014, 0.22, 2, 0.005), tireMat);
      pad.position.set(px, 0.25, 0.11);
      chassisGroup.add(pad);
    });
  } else if (spec.id === "scrambler") {
    frontWheel = createTireAndRim(0.28, 0.115, 0x222624, accentMat, tireMat);
    rearWheel = createTireAndRim(0.265, 0.135, 0x222624, accentMat, tireMat);
    steerPivot.position.set(0, 0, 0.74);
    frontWheel.wheelWrap.position.set(0, 0.28, 0);
    steerPivot.add(frontWheel.wheelWrap);
    rearWheel.wheelWrap.position.set(0, 0.265, -0.68);
    chassisGroup.add(rearWheel.wheelWrap);

    // Exposed tubular trellis + bash plate + sculpted tank
    const bash = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.24, 0.50, 2, 0.03), secMat);
    bash.position.set(0, 0.36, 0.02);
    chassisGroup.add(bash);

    const tank = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.24, 0.48, 3, 0.07), bodyMat);
    tank.position.set(0, 0.72, 0.14);
    tank.rotation.x = -0.14;
    tank.castShadow = true;
    chassisGroup.add(tank);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.10, 0.58, 2, 0.04), seatMat);
    seat.position.set(0, 0.73, -0.34);
    chassisGroup.add(seat);

    // Twin high rally exhausts
    [-0.17, 0.17].forEach(ex => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.62, 12), chromeMat);
      pipe.rotation.x = Math.PI / 2 - 0.18;
      pipe.position.set(ex, 0.54, -0.45);
      chassisGroup.add(pipe);
    });

    // High front rally beak fender + round LED rally guard
    const beak = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.04, 0.32, 2, 0.01), accentMat);
    beak.position.set(0, 0.64, 0.08);
    beak.rotation.x = -0.25;
    steerPivot.add(beak);
    const rallyLight = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 16), headLedMat);
    rallyLight.rotation.x = Math.PI / 2;
    rallyLight.position.set(0, 0.84, 0.04);
    steerPivot.add(rallyLight);

    const rearLamp = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.05, 0.05, 2, 0.01), tailMat);
    rearLamp.position.set(0, 0.68, -0.68);
    chassisGroup.add(rearLamp);

    handlebarPos.set(0, 0.97, -0.32);
    handlebarWidth = 0.34;
    riderAnchor.set(0, 0.77, -0.12);
    footPos.set(0.21, 0.34, -0.02);
    torsoPitch = 0.24;
    kneeOut = 0.45;
    mountPegs = true;
  } else if (spec.id === "superbike") {
    frontWheel = createTireAndRim(0.245, 0.125, 0x16191e, accentMat, tireMat);
    rearWheel = createTireAndRim(0.25, 0.16, 0x16191e, accentMat, tireMat);
    steerPivot.position.set(0, 0, 0.72);
    frontWheel.wheelWrap.position.set(0, 0.245, 0);
    steerPivot.add(frontWheel.wheelWrap);
    rearWheel.wheelWrap.position.set(0, 0.25, -0.70);
    chassisGroup.add(rearWheel.wheelWrap);

    // Aggressive Forward Nose & Aero Winglets
    const nose = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.44, 0.68, 3, 0.06), bodyMat);
    nose.position.set(0, 0.56, 0.42);
    nose.rotation.x = 0.32;
    nose.castShadow = true;
    chassisGroup.add(nose);

    [-0.24, 0.24].forEach(wx => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.18), secMat);
      wing.position.set(wx, 0.58, 0.54);
      wing.rotation.z = wx > 0 ? -0.18 : 0.18;
      chassisGroup.add(wing);
    });

    const bellyPan = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.66, 2, 0.04), secMat);
    bellyPan.position.set(0, 0.32, 0.05);
    chassisGroup.add(bellyPan);

    const aeroTank = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.24, 0.52, 3, 0.065), bodyMat);
    aeroTank.position.set(0, 0.70, 0.08);
    chassisGroup.add(aeroTank);

    const raceTail = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.16, 0.54, 2, 0.03), bodyMat);
    raceTail.position.set(0, 0.73, -0.45);
    raceTail.rotation.x = -0.22;
    chassisGroup.add(raceTail);

    const raceSeat = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.06, 0.36, 2, 0.02), seatMat);
    raceSeat.position.set(0, 0.69, -0.28);
    chassisGroup.add(raceSeat);

    const bladeHead = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.045, 0.06, 2, 0.01), headLedMat);
    bladeHead.position.set(0, 0.62, 0.73);
    chassisGroup.add(bladeHead);

    const bladeTail = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.045, 0.05, 2, 0.01), tailMat);
    bladeTail.position.set(0, 0.78, -0.71);
    chassisGroup.add(bladeTail);

    handlebarPos.set(0, 0.85, -0.30);
    handlebarWidth = 0.28;
    riderAnchor.set(0, 0.72, -0.17);
    footPos.set(0.20, 0.37, -0.34);
    torsoPitch = 0.52;
    kneeOut = 0.55;
    mountPegs = true;
  } else {
    // "tron" — Hubless Cyber Lightcycle
    frontWheel = createHublessWheel(0.32, 0.16, accentMat, secMat);
    rearWheel = createHublessWheel(0.32, 0.18, accentMat, secMat);
    steerPivot.position.set(0, 0, 0.78);
    frontWheel.wheelWrap.position.set(0, 0.32, 0);
    steerPivot.add(frontWheel.wheelWrap);
    rearWheel.wheelWrap.position.set(0, 0.32, -0.74);
    chassisGroup.add(rearWheel.wheelWrap);

    const spineHull = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.42, 1.38, 4, 0.09), bodyMat);
    spineHull.position.set(0, 0.46, 0.0);
    spineHull.castShadow = true;
    chassisGroup.add(spineHull);

    [-0.19, 0.19].forEach(sx => {
      const neonRib = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.055, 1.24, 2, 0.01), accentMat);
      neonRib.position.set(sx, 0.49, 0.0);
      chassisGroup.add(neonRib);
    });

    const canopy = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.14, 0.64, 3, 0.04), seatMat);
    canopy.position.set(0, 0.66, -0.18);
    chassisGroup.add(canopy);

    const frontLaser = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.06, 0.06, 2, 0.01), headLedMat);
    frontLaser.position.set(0, 0.48, 0.72);
    chassisGroup.add(frontLaser);

    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.12, 16), accentMat);
    thruster.rotation.x = Math.PI / 2;
    thruster.position.set(0, 0.44, -0.76);
    chassisGroup.add(thruster);

    handlebarPos.set(0, 0.82, -0.34);
    handlebarWidth = 0.29;
    riderAnchor.set(0, 0.70, -0.15);
    footPos.set(0.21, 0.36, -0.40);
    torsoPitch = 0.66;
    kneeOut = 0.50;
    mountPegs = true;
  }

  // Common Steered Fork + Handlebar + Grip & Foot Sockets
  const forkHeight = handlebarPos.y - 0.32;
  [-0.11, 0.11].forEach(fx => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, Math.max(0.32, forkHeight), 10), chromeMat);
    fork.position.set(fx, 0.32 + forkHeight * 0.5, handlebarPos.z * 0.45);
    fork.rotation.x = Math.atan2(-handlebarPos.z, Math.max(0.32, forkHeight)) * 0.55;
    steerPivot.add(fork);
  });

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, handlebarWidth * 2, 12), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.copy(handlebarPos);
  steerPivot.add(bar);

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x101312, roughness: 0.7 });
  const leftGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.12, 10), gripMat);
  leftGrip.rotation.z = Math.PI / 2;
  leftGrip.position.set(handlebarWidth, handlebarPos.y, handlebarPos.z - 0.01);
  steerPivot.add(leftGrip);

  const rightGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.12, 10), gripMat);
  rightGrip.rotation.z = Math.PI / 2;
  rightGrip.position.set(-handlebarWidth, handlebarPos.y, handlebarPos.z - 0.01);
  steerPivot.add(rightGrip);

  const seatSocket = new THREE.Object3D();
  seatSocket.position.copy(riderAnchor);
  chassisGroup.add(seatSocket);

  const leftGripSocket = new THREE.Object3D();
  leftGripSocket.position.set(handlebarWidth + 0.015, handlebarPos.y, handlebarPos.z - 0.01);
  steerPivot.add(leftGripSocket);

  const rightGripSocket = new THREE.Object3D();
  rightGripSocket.position.set(-(handlebarWidth + 0.015), handlebarPos.y, handlebarPos.z - 0.01);
  steerPivot.add(rightGripSocket);

  if (mountPegs) {
    [-1, 1].forEach(side => {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.12, 10), chromeMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(side * (footPos.x - 0.03), footPos.y - 0.01, footPos.z);
      chassisGroup.add(peg);
    });
  }

  const leftFootSocket = new THREE.Object3D();
  leftFootSocket.position.set(footPos.x, footPos.y, footPos.z);
  chassisGroup.add(leftFootSocket);

  const rightFootSocket = new THREE.Object3D();
  rightFootSocket.position.set(-footPos.x, footPos.y, footPos.z);
  chassisGroup.add(rightFootSocket);

  const sockets = {
    seatSocket,
    leftGripSocket,
    rightGripSocket,
    leftFootSocket,
    rightFootSocket,
    torsoPitch,
    kneeOut
  };

  // 3-Tier Drift Sparks + Boost Exhaust Flame near rear wheel
  const sparkMat = new THREE.MeshStandardMaterial({
    color: 0x00e8ff,
    emissive: 0x00e8ff,
    emissiveIntensity: 2.6,
    roughness: 0.2,
    toneMapped: false
  });
  const sparkGroup = new THREE.Group();
  sparkGroup.position.set(0, 0.08, -0.78);
  sparkGroup.visible = false;
  chassisGroup.add(sparkGroup);
  const sparks = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), sparkMat);
    sp.userData.noOutline = true;
    sparkGroup.add(sp);
    sparks.push(sp);
  }

  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xf2ff02,
    emissive: 0xff6b00,
    emissiveIntensity: 3.0,
    transparent: true,
    opacity: 0.9,
    toneMapped: false
  });
  const boostFlame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.56, 12), flameMat);
  boostFlame.rotation.x = -Math.PI / 2;
  boostFlame.position.set(0, 0.36, -1.04);
  boostFlame.visible = false;
  boostFlame.userData.noOutline = true;
  chassisGroup.add(boostFlame);

  // Add crisp black-ink 2D/3D comic silhouettes on all vehicle shells
  attachComicOutlines(chassisGroup, pbr, 1.045);

  const tierColors = [0x00e8ff, 0x00e8ff, 0xff8c14, 0xf2ff02];

  function updateVisuals(wheelSpin, steerAng, leanAng, drifting, driftTier, boostActive, simNow) {
    frontWheel.spinGroup.rotation.x = wheelSpin;
    rearWheel.spinGroup.rotation.x = wheelSpin;
    steerPivot.rotation.y = -steerAng;
    frontWheel.wheelWrap.rotation.y = 0;
    chassisGroup.rotation.z = -leanAng;

    sparkGroup.visible = drifting;
    if (drifting) {
      const colHex = tierColors[driftTier] || 0x44d8ff;
      sparkMat.color.setHex(colHex);
      sparkMat.emissive.setHex(colHex);
      sparkMat.emissiveIntensity = 1.6 + driftTier * 1.1;
      for (let i = 0; i < sparks.length; i++) {
        const phase = simNow * 0.018 + i * 1.15;
        const spread = ((i % 2 === 0 ? 1 : -1) * (0.14 + Math.abs(Math.sin(phase)) * 0.24));
        sparks[i].position.set(spread, Math.abs(Math.cos(phase * 1.3)) * 0.22, -Math.abs(Math.sin(phase)) * 0.42);
        sparks[i].rotation.set(phase, phase * 1.5, 0);
        sparks[i].scale.setScalar(0.55 + driftTier * 0.38);
      }
    }

    boostFlame.visible = boostActive;
    if (boostActive) {
      const pulse = 0.82 + Math.sin(simNow * 0.045) * 0.26;
      boostFlame.scale.set(pulse, pulse * 1.35, pulse);
    }
  }

  return {
    spec,
    root,
    chassisGroup,
    riderAnchor,
    sockets,
    leftGripMarker: leftGripSocket,
    rightGripMarker: rightGripSocket,
    updateVisuals
  };
}
