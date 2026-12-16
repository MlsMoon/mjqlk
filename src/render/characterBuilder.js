import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CHARACTERS, getById } from "../data/registries.js";
import { attachComicOutlines } from "./pbrMaterials.js";

function createEggGeometry() {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const y = (t - 0.48) * 0.14;
    const r = 0.048 * Math.sin(Math.PI * t) * (1 - 0.25 * (t - 0.5));
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 18);
}

const SHARED_EGG_GEO = createEggGeometry();

export function createPoopGroup(mat) {
  const grp = new THREE.Group();
  const tiers = [
    { r: 0.038, tube: 0.018, y: 0.014 },
    { r: 0.027, tube: 0.015, y: 0.038 },
    { r: 0.016, tube: 0.012, y: 0.058 }
  ];
  for (const t of tiers) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, t.tube, 10, 18), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = t.y;
    grp.add(ring);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.032, 10), mat);
  tip.position.set(0.004, 0.076, 0);
  tip.rotation.z = -0.25;
  grp.add(tip);
  return grp;
}

export function createEjectedPayloadMesh(kind) {
  if (kind === "redegg") {
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xff2214,
      emissive: 0xff2810,
      emissiveIntensity: 2.8,
      roughness: 0.16,
      metalness: 0.3,
      toneMapped: false
    });
    const m = new THREE.Mesh(SHARED_EGG_GEO, redMat);
    m.scale.setScalar(1.65);
    return m;
  }
  const poopMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c4a16,
    roughness: 0.26,
    metalness: 0.12,
    clearcoat: 0.9
  });
  const m = createPoopGroup(poopMat);
  m.scale.setScalar(1.45);
  return m;
}

const CHAR_THEMES = {
  hen: {
    body: 0xdf8d3a,
    breast: 0xf7e7c8,
    mantle: 0x9f451a,
    comb: 0xe62929,
    beak: 0xf5b828,
    scarf: 0xf2ff02,
    helmet: 0x161918
  },
  rooster: {
    body: 0xb83824,
    breast: 0xf5d6a7,
    mantle: 0x451a14,
    comb: 0xff1e2e,
    beak: 0xffa824,
    scarf: 0x00e5ff,
    helmet: 0x1b2430
  },
  pheasant: {
    body: 0xd99b26,
    breast: 0xffefb0,
    mantle: 0x1e6b4a,
    comb: 0xffd74a,
    beak: 0xf5a623,
    scarf: 0xff3b5c,
    helmet: 0x261a0e
  },
  ninja: {
    body: 0x2a2f42,
    breast: 0x3f4660,
    mantle: 0x161924,
    comb: 0xd92538,
    beak: 0xf5b828,
    scarf: 0xe62436,
    helmet: 0x12141c
  },
  duck: {
    body: 0xf7d038,
    breast: 0xfff3b8,
    mantle: 0xe5ad1c,
    comb: 0xf2ff02,
    beak: 0xff7a1a,
    scarf: 0x00e5ff,
    helmet: 0x122620
  }
};

/**
 * Builds one of the 5 distinct PBR 3D characters defined in CHARACTERS.
 */
export function buildCharacterMesh(charId, pbr) {
  const spec = getById(CHARACTERS, charId);
  const theme = CHAR_THEMES[spec.id] || CHAR_THEMES.hen;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const featherBodyMat = new THREE.MeshToonMaterial({
    color: theme.body,
    gradientMap: pbr.toonGradientMap,
    bumpMap: pbr.featherBump,
    bumpScale: 0.004
  });
  const featherBreastMat = new THREE.MeshToonMaterial({
    color: theme.breast,
    gradientMap: pbr.toonGradientMap,
    bumpMap: pbr.featherBump,
    bumpScale: 0.004
  });
  const featherMantleMat = new THREE.MeshToonMaterial({
    color: theme.mantle,
    gradientMap: pbr.toonGradientMap,
    bumpMap: pbr.featherBump,
    bumpScale: 0.004
  });
  const combMat = new THREE.MeshToonMaterial({
    color: theme.comb,
    gradientMap: pbr.toonGradientMap
  });
  const beakLegMat = new THREE.MeshToonMaterial({
    color: theme.beak,
    gradientMap: pbr.toonGradientMap
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: theme.helmet,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.85
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: theme.scarf,
    emissive: theme.scarf,
    emissiveIntensity: 0.42,
    roughness: 0.4,
    side: THREE.DoubleSide
  });

  // Plump Bird Torso + Breast + Back Mantle
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), featherBodyMat);
  torso.scale.set(0.96, 0.92, 1.32);
  torso.position.set(0, 0.16, -0.02);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), featherBreastMat);
  breast.scale.set(0.92, 1.15, 0.95);
  breast.position.set(0, 0.24, 0.12);
  bodyPivot.add(breast);

  const backMantle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), featherMantleMat);
  backMantle.scale.set(0.88, 0.62, 1.15);
  backMantle.position.set(0, 0.23, -0.08);
  bodyPivot.add(backMantle);

  // Character-specific Back Props
  if (spec.id === "ninja") {
    const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 10), helmetMat);
    scabbard.position.set(0.05, 0.29, -0.14);
    scabbard.rotation.z = -0.65;
    scabbard.rotation.x = -0.25;
    bodyPivot.add(scabbard);
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), beakLegMat);
    hilt.position.set(0.22, 0.49, -0.19);
    hilt.rotation.z = -0.65;
    bodyPivot.add(hilt);
  } else if (spec.id === "rooster") {
    [-0.14, 0.14].forEach(px => {
      const pauldron = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.14, 2, 0.02), helmetMat);
      pauldron.position.set(px, 0.30, 0.02);
      bodyPivot.add(pauldron);
    });
  }

  // Tail Plumes (varies cleanly by character!)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.21, -0.24);
  bodyPivot.add(tailPivot);

  if (spec.id === "duck") {
    const curl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 10), featherMantleMat);
    curl.position.set(0, 0.07, -0.06);
    curl.rotation.x = 0.8;
    tailPivot.add(curl);
  } else if (spec.id === "pheasant") {
    [-0.04, 0.04].forEach(tx => {
      const longPlume = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.012, 0.56, 2, 0.005), featherBodyMat);
      longPlume.position.set(tx, 0.08, -0.24);
      longPlume.rotation.x = 0.36;
      longPlume.rotation.y = tx > 0 ? -0.14 : 0.14;
      tailPivot.add(longPlume);
    });
  } else {
    const count = spec.id === "rooster" ? 4 : 3;
    for (let i = -count; i <= count; i++) {
      const f = new THREE.Mesh(
        new RoundedBoxGeometry(0.038, 0.014, (spec.id === "rooster" ? 0.34 : 0.26) - Math.abs(i) * 0.018, 2, 0.005),
        i % 2 === 0 ? featherMantleMat : featherBodyMat
      );
      f.position.set(i * 0.025, 0.06, -0.12);
      f.rotation.y = -i * 0.16;
      f.rotation.x = 0.55 - Math.abs(i) * 0.05;
      tailPivot.add(f);
    }
  }

  // Neck & Scarf Collar + Animated Twin Scarf Ribbons
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.108, 0.18, 14), featherBreastMat);
  neck.position.set(0, 0.35, 0.14);
  neck.rotation.x = 0.28;
  bodyPivot.add(neck);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.026, 10, 20), scarfMat);
  collar.rotation.x = Math.PI / 2 + 0.2;
  collar.position.set(0, 0.35, 0.14);
  bodyPivot.add(collar);

  const scarfRibbons = new THREE.Group();
  scarfRibbons.position.set(0, 0.36, 0.06);
  bodyPivot.add(scarfRibbons);
  const scarfSegs = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.085 - i * 0.012, 0.012, 0.17), scarfMat);
    seg.position.set(0, 0, -0.12 - i * 0.15);
    scarfRibbons.add(seg);
    scarfSegs.push(seg);
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.46, 0.19);
  bodyPivot.add(headGroup);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.10, 18, 16), featherBreastMat);
  headGroup.add(headSphere);

  // Character Headgear
  if (spec.id === "ninja") {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.042, 18, 1, true), scarfMat);
    band.position.set(0, 0.04, 0);
    headGroup.add(band);
  } else if (spec.id === "duck") {
    // Backwards volt baseball cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), combMat);
    cap.position.set(0, 0.018, 0);
    headGroup.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.09), combMat);
    visor.position.set(0, 0.025, -0.11);
    headGroup.add(visor);
  } else {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    helmet.position.set(0, 0.015, -0.01);
    helmet.rotation.x = -0.22;
    headGroup.add(helmet);
  }

  // Comb / Crown Crest
  const combPivot = new THREE.Group();
  combPivot.position.set(0, 0.095, 0.01);
  headGroup.add(combPivot);
  if (spec.id === "pheasant") {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), combMat);
    gem.position.set(0, 0.045, 0.02);
    combPivot.add(gem);
  } else if (spec.id !== "duck") {
    const lobeCount = spec.id === "rooster" ? 4 : 3;
    for (let i = 0; i < lobeCount; i++) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), combMat);
      lobe.scale.set(0.65, spec.id === "rooster" ? 2.4 : 1.7, 1.0);
      lobe.position.set(0, 0.025, 0.038 - i * 0.028);
      combPivot.add(lobe);
    }
    if (spec.id === "hen") {
      [-0.022, 0.022].forEach(wx => {
        const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), combMat);
        wattle.scale.set(0.75, 1.4, 0.85);
        wattle.position.set(wx, -0.078, 0.072);
        headGroup.add(wattle);
      });
    }
  }

  // Eyes / Visors
  const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xfbfbfb, roughness: 0.08, clearcoat: 1.0 });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x090c0b, roughness: 0.05, clearcoat: 1.0 });
  if (spec.id === "rooster" || spec.id === "duck") {
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: spec.id === "rooster" ? 0x00e5ff : 0x101414,
      emissive: spec.id === "rooster" ? 0x00a8ff : 0x000000,
      emissiveIntensity: spec.id === "rooster" ? 0.8 : 0,
      roughness: 0.06,
      metalness: 0.65,
      clearcoat: 1.0
    });
    const shades = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.046, 0.06, 2, 0.014), visorMat);
    shades.position.set(0, 0.018, 0.085);
    headGroup.add(shades);
  } else {
    [-1, 1].forEach(side => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), scleraMat);
      sclera.position.set(side * 0.052, 0.018, 0.078);
      headGroup.add(sclera);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), pupilMat);
      pupil.position.set(side * 0.054, 0.018, 0.097);
      headGroup.add(pupil);
    });
  }

  // Beak (Duck gets wide flat bill; birds get sharp golden beak)
  if (spec.id === "duck") {
    const bill = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.026, 0.095, 2, 0.01), beakLegMat);
    bill.position.set(0, -0.016, 0.125);
    headGroup.add(bill);
  } else {
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.088, 4), beakLegMat);
    beak.rotation.x = Math.PI / 2;
    beak.rotation.y = Math.PI / 4;
    beak.position.set(0, -0.012, 0.13);
    headGroup.add(beak);
  }

  // Bilateral 2-Bone Articulated Arms/Wings (Upper Arm -> Elbow -> Forearm -> Grip Paw)
  const ARM_L1 = 0.24;
  const ARM_L2 = 0.25;
  function buildArmChain(side) {
    const upper = new THREE.Group();
    upper.rotation.order = "YXZ";
    upper.position.set(side * 0.155, 0.24, 0.08);
    bodyPivot.add(upper);

    const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, ARM_L1 - 0.05, 6, 10), featherBodyMat);
    upperMesh.rotation.x = Math.PI / 2;
    upperMesh.position.set(0, 0, ARM_L1 * 0.5);
    upper.add(upperMesh);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), featherMantleMat);
    elbowJoint.position.set(0, 0, ARM_L1);
    upper.add(elbowJoint);

    const lower = new THREE.Group();
    lower.rotation.order = "YXZ";
    lower.position.set(0, 0, ARM_L1);
    upper.add(lower);

    const lowerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, ARM_L2 - 0.045, 6, 10), featherBodyMat);
    lowerMesh.rotation.x = Math.PI / 2;
    lowerMesh.position.set(0, 0, ARM_L2 * 0.5);
    lower.add(lowerMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.033, 10, 10), featherBreastMat);
    hand.position.set(0, 0, ARM_L2);
    lower.add(hand);

    // Splayed flight feathers along forearm trailing edge
    for (let f = 0; f < 3; f++) {
      const feather = new THREE.Mesh(
        new RoundedBoxGeometry(0.052, 0.011, 0.12 - f * 0.018, 2, 0.004),
        f % 2 === 0 ? featherMantleMat : featherBodyMat
      );
      feather.position.set(side * 0.026, -0.008, 0.06 + f * 0.055);
      feather.rotation.y = side * (0.26 + f * 0.11);
      lower.add(feather);
    }
    return { side, upper, lower, elbow: elbowJoint };
  }
  const leftArm = buildArmChain(1);
  const rightArm = buildArmChain(-1);

  // Bilateral 2-Bone Articulated Legs (Thigh -> Knee -> Bird Shank -> Foot Claw)
  const LEG_L1 = 0.27;
  const LEG_L2 = 0.33;
  function buildLegChain(side) {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.12, 0.04, 0.02);
    root.add(thigh);

    const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, LEG_L1 - 0.05, 6, 10), featherMantleMat);
    thighMesh.rotation.x = Math.PI / 2;
    thighMesh.position.set(0, 0, LEG_L1 * 0.5);
    thigh.add(thighMesh);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), featherBodyMat);
    kneeJoint.position.set(0, 0, LEG_L1);
    thigh.add(kneeJoint);

    const shin = new THREE.Group();
    shin.position.set(0, 0, LEG_L1);
    thigh.add(shin);

    const shinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, LEG_L2, 10), beakLegMat);
    shinMesh.rotation.x = Math.PI / 2;
    shinMesh.position.set(0, 0, LEG_L2 * 0.5);
    shin.add(shinMesh);

    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.028, 0.105, 2, 0.008), beakLegMat);
    foot.position.set(0, 0.004, LEG_L2);
    shin.add(foot);

    return { side, thigh, shin };
  }
  const leftLeg = buildLegChain(1);
  const rightLeg = buildLegChain(-1);

  // Cloaca Stuck Charge Rig (卡在菊花边上蓄力巨蛋 / 便便)
  const cloacaGroup = new THREE.Group();
  cloacaGroup.position.set(0, 0.145, -0.258);
  bodyPivot.add(cloacaGroup);

  const stuckEggMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd25a,
    emissive: 0xff2a14,
    emissiveIntensity: 0,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.9
  });
  const stuckEggMesh = new THREE.Mesh(SHARED_EGG_GEO, stuckEggMat);
  stuckEggMesh.rotation.x = -Math.PI * 0.42;
  cloacaGroup.add(stuckEggMesh);

  const stuckPoopMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c4a16,
    roughness: 0.26,
    metalness: 0.12,
    clearcoat: 0.9
  });
  const stuckPoopMesh = createPoopGroup(stuckPoopMat);
  stuckPoopMesh.rotation.x = -Math.PI * 0.52;
  cloacaGroup.add(stuckPoopMesh);

  const auraMat = new THREE.MeshStandardMaterial({
    color: 0xff2814,
    emissive: 0xff2814,
    emissiveIntensity: 2.4,
    roughness: 0.25,
    transparent: true,
    opacity: 0,
    toneMapped: false
  });
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 8, 22), auraMat);
  auraRing.userData.noOutline = true;
  cloacaGroup.add(auraRing);
  cloacaGroup.visible = false;

  // Apply crisp black ink outlines onto rider body/limbs while excluding cloaca payload
  cloacaGroup.traverse(o => { o.userData.noOutline = true; });
  attachComicOutlines(root, pbr, 1.06);

  // Pre-allocated Zero-GC Scratch Math Objects for Analytical Law-of-Cosines 2-Bone IK
  const ikTarget = new THREE.Vector3();
  const ikDir = new THREE.Vector3();
  const ikPole = new THREE.Vector3();
  const ikBend = new THREE.Vector3();
  const ikElbow = new THREE.Vector3();
  const ikSegDir = new THREE.Vector3();
  const ikMat = new THREE.Matrix4();
  const ikQUpper = new THREE.Quaternion();
  const ikQLower = new THREE.Quaternion();
  const ikQInv = new THREE.Quaternion();

  function solveTwoBoneIK(parent, upperBone, lowerBone, targetObj, poleX, poleY, poleZ, L1, L2) {
    if (!parent || !targetObj) return;
    parent.updateWorldMatrix(true, false);
    targetObj.getWorldPosition(ikTarget);
    parent.worldToLocal(ikTarget);

    ikDir.subVectors(ikTarget, upperBone.position);
    const rawDist = ikDir.length();
    if (rawDist < 1e-4) ikDir.set(0, -1, 0);
    else ikDir.multiplyScalar(1 / rawDist);

    const minDist = Math.abs(L1 - L2) + 0.02;
    const maxDist = L1 + L2 - 0.006;
    const d = Math.min(maxDist, Math.max(minDist, rawDist));

    ikPole.set(poleX, poleY, poleZ);
    ikBend.copy(ikPole).addScaledVector(ikDir, -ikPole.dot(ikDir));
    if (ikBend.lengthSq() < 1e-6) {
      ikBend.set(0, 1, 0).cross(ikDir);
      if (ikBend.lengthSq() < 1e-6) ikBend.set(1, 0, 0).cross(ikDir);
    }
    ikBend.normalize();

    const cosA = Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    ikElbow.copy(upperBone.position)
      .addScaledVector(ikDir, L1 * cosA)
      .addScaledVector(ikBend, L1 * sinA);

    ikMat.lookAt(ikElbow, upperBone.position, ikBend);
    ikQUpper.setFromRotationMatrix(ikMat);
    upperBone.quaternion.copy(ikQUpper);

    ikSegDir.copy(upperBone.position).addScaledVector(ikDir, d);
    ikMat.lookAt(ikSegDir, ikElbow, ikBend);
    ikQLower.setFromRotationMatrix(ikMat);
    ikQInv.copy(ikQUpper).invert();
    lowerBone.quaternion.multiplyQuaternions(ikQInv, ikQLower);
  }

  function update({ dt, simNow, steerAng, leanAng, speedKmh, cloacaCharge, nitroActive = false, inCockpit, sockets, leftGripMarker, rightGripMarker }) {
    const basePitch = sockets?.torsoPitch ?? 0.16;
    const isIdle = speedKmh < 8;
    const breathPhase = Math.sin(simNow * (isIdle ? 0.0032 : 0.009));
    const speedTuck = Math.min(0.22, speedKmh / 580);
    bodyPivot.rotation.x = basePitch + speedTuck + breathPhase * (isIdle ? 0.024 : 0.012) + (nitroActive ? 0.14 : 0) - cloacaCharge * 0.14;
    bodyPivot.rotation.z = -leanAng * 0.34;
    bodyPivot.position.y = breathPhase * (isIdle ? 0.008 : 0.004);

    // Head horizon stabilization & active apex / idle look
    headGroup.rotation.x = -bodyPivot.rotation.x * 0.72;
    headGroup.rotation.y = steerAng * 0.58 + (isIdle ? Math.sin(simNow * 0.0017) * 0.18 : 0);
    headGroup.rotation.z = leanAng * 0.42;

    combPivot.rotation.z = -leanAng * 0.75 + Math.sin(simNow * (nitroActive ? 0.045 : 0.015)) * (nitroActive ? 0.18 : 0.06);

    const showHead = !inCockpit;
    headGroup.visible = showHead;
    neck.visible = showHead;
    collar.visible = showHead;
    scarfRibbons.visible = showHead;

    for (let i = 0; i < scarfSegs.length; i++) {
      const wave = Math.sin(simNow * (0.012 + speedKmh * 0.00018 + (nitroActive ? 0.018 : 0)) - i * 0.9);
      scarfSegs[i].position.y = wave * (0.018 + i * 0.014);
      scarfSegs[i].position.x = steerAng * 0.08 * (i + 1) + Math.cos(simNow * 0.01 - i) * 0.018 * i;
      scarfSegs[i].rotation.x = wave * 0.25;
    }

    // Solve 2-Bone Leg IK against vehicle footpegs/floorboard sockets
    const kneeOut = sockets?.kneeOut ?? 0.42;
    solveTwoBoneIK(root, leftLeg.thigh, leftLeg.shin, sockets?.leftFootSocket, kneeOut, 0.32, 0.88, LEG_L1, LEG_L2);
    solveTwoBoneIK(root, rightLeg.thigh, rightLeg.shin, sockets?.rightFootSocket, -kneeOut, 0.32, 0.88, LEG_L1, LEG_L2);

    // Arms: 2-Bone IK locked onto handlebar grips OR organic two-joint Nitro wing flapping
    const lGrip = sockets?.leftGripSocket || leftGripMarker;
    const rGrip = sockets?.rightGripSocket || rightGripMarker;
    if (nitroActive) {
      const flapL = Math.sin(simNow * 0.045) * 0.78 - 0.12;
      const flapR = Math.sin(simNow * 0.045 + 0.35) * 0.78 - 0.12;
      leftArm.upper.rotation.set(flapL, 1.32, 0);
      leftArm.lower.rotation.set(Math.cos(simNow * 0.045) * 0.38 - 0.18, -0.15, 0);
      rightArm.upper.rotation.set(flapR, -1.32, 0);
      rightArm.lower.rotation.set(Math.cos(simNow * 0.045 + 0.35) * 0.38 - 0.18, 0.15, 0);
    } else {
      solveTwoBoneIK(bodyPivot, leftArm.upper, leftArm.lower, lGrip, 0.82, -0.52, -0.18, ARM_L1, ARM_L2);
      solveTwoBoneIK(bodyPivot, rightArm.upper, rightArm.lower, rGrip, -0.82, -0.52, -0.18, ARM_L1, ARM_L2);
    }

    if (cloacaCharge > 0.03) {
      cloacaGroup.visible = true;
      const isRedEgg = cloacaCharge >= 0.72;
      stuckEggMesh.visible = isRedEgg;
      stuckPoopMesh.visible = !isRedEgg;
      const cScale = 0.9 + cloacaCharge * 0.95;
      const jitter = Math.sin(simNow * 0.065) * 0.012 * cloacaCharge;
      cloacaGroup.position.set(jitter, 0.145 + Math.abs(jitter) * 0.4, -0.258 - cloacaCharge * 0.032);
      stuckEggMesh.scale.setScalar(cScale);
      stuckPoopMesh.scale.setScalar(cScale * 0.95);
      tailPivot.rotation.x = nitroActive ? 0.88 + Math.sin(simNow * 0.07) * 0.15 : (0.28 + cloacaCharge * 0.65);
      if (isRedEgg) {
        stuckEggMat.color.setHex(0xff2a18);
        stuckEggMat.emissive.setHex(0xff2410);
        stuckEggMat.emissiveIntensity = 1.6 + cloacaCharge * 2.0;
        auraMat.opacity = 0.85;
        auraRing.rotation.z += 7 * dt;
      } else {
        auraMat.opacity = 0;
      }
    } else {
      cloacaGroup.visible = false;
      tailPivot.rotation.x = nitroActive
        ? 0.85 + Math.sin(simNow * 0.075) * 0.16
        : Math.sin(simNow * 0.012) * 0.06;
    }
  }

  return {
    spec,
    root,
    cloacaGroup,
    update
  };
}
