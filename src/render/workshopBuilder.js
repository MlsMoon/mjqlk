import * as THREE from "three";
import { attachComicOutlines } from "./pbrMaterials.js";

/**
 * Builds an atmospheric matte-black motorcycle repair & tuning workshop
 * populated with physical 3D props and zero glare/bloom washout.
 */
export function buildWorkshopStage(pbr) {
  const group = new THREE.Group();
  const archGroup = new THREE.Group();
  const propsGroup = new THREE.Group();
  const pedestal = new THREE.Group();
  group.add(archGroup, propsGroup, pedestal);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x191d24,
    roughness: 0.72,
    metalness: 0.48
  });
  const wallSteelMat = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.86,
    metalness: 0.22
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x181a1f,
    roughness: 0.92,
    metalness: 0.06,
    bumpMap: pbr.treadBump,
    bumpScale: 0.04
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x76808c,
    roughness: 0.38,
    metalness: 0.82
  });
  const redChestMat = new THREE.MeshToonMaterial({
    color: 0x992028,
    gradientMap: pbr.toonGradientMap
  });
  const hazardYellowMat = new THREE.MeshToonMaterial({
    color: 0xb6bd1c,
    gradientMap: pbr.toonGradientMap
  });
  const darkCrateMat = new THREE.MeshToonMaterial({
    color: 0x222730,
    gradientMap: pbr.toonGradientMap
  });

  // -----------------------------------------------------------------------
  // 1. Workshop Concrete Floor, Enclosed Walls, Columns & Roof Trusses
  // -----------------------------------------------------------------------
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({
      map: pbr.studioFloorTex,
      roughness: 0.88,
      metalness: 0.06
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  archGroup.add(floor);

  // Subtle matte black ceiling apron
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), wallSteelMat);
  ceiling.position.set(0, 4.95, -0.5);
  ceiling.rotation.x = Math.PI / 2;
  archGroup.add(ceiling);

  // Back concrete stencil wall (zero emissive!)
  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(14.2, 5.2),
    new THREE.MeshStandardMaterial({
      map: pbr.garageWallTex,
      roughness: 0.9,
      metalness: 0.08
    })
  );
  backWall.position.set(0, 2.6, -4.35);
  backWall.receiveShadow = true;
  archGroup.add(backWall);

  // Left & Right enclosed corrugated steel walls
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 5.2), wallSteelMat);
    sideWall.position.set(side * 6.5, 2.6, -0.3);
    sideWall.rotation.y = side * -Math.PI / 2;
    archGroup.add(sideWall);

    for (let z = -3.8; z <= 3.0; z += 0.68) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 5.0, 0.22), darkSteelMat);
      rib.position.set(side * 6.46, 2.5, z);
      archGroup.add(rib);
    }

    // Structural Steel I-Beam Columns
    for (const colZ of [-4.05, 0.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.0, 0.28), darkSteelMat);
      col.position.set(side * 5.25, 2.5, colZ);
      col.castShadow = true;
      archGroup.add(col);
    }
  }

  // Overhead horizontal trusses & conduit pipes
  for (const tz of [-2.4, 0.2]) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.2, 0.22), darkSteelMat);
    truss.position.set(0, 4.55, tz);
    archGroup.add(truss);
  }

  // Physical Industrial Pendant Lamps (focused pools of work light, zero glare)
  const lampShadeMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.55, metalness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b8,
    emissive: 0xffd28a,
    emissiveIntensity: 0.72,
    roughness: 0.35
  });
  for (const [lx, lz] of [[-2.6, -2.4], [0, 0.2], [2.8, -2.4]]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), darkSteelMat);
    cord.position.set(lx, 4.2, lz);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 16, 1, true), lampShadeMat);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(lx, 3.82, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bulbMat);
    bulb.position.set(lx, 3.74, lz);
    bulb.userData.noOutline = true;
    archGroup.add(cord, shade, bulb);
  }

  // Balanced practical workshop SpotLight on lift + cool rim behind props
  const workSpot = new THREE.SpotLight(0xfff1dc, 12.0, 14, Math.PI * 0.34, 0.55, 1.35);
  workSpot.position.set(1.1, 4.0, 1.7);
  workSpot.target.position.set(0, 0.55, 0);
  workSpot.castShadow = true;
  workSpot.shadow.mapSize.set(1024, 1024);
  archGroup.add(workSpot, workSpot.target);

  const rimWorkLight = new THREE.PointLight(0x9bb8d9, 5.2, 12, 1.3);
  rimWorkLight.position.set(-2.2, 2.8, -2.6);
  archGroup.add(rimWorkLight);

  // -----------------------------------------------------------------------
  // 2. Center Hydraulic Motorcycle Lift Table (`pedestal`)
  // -----------------------------------------------------------------------
  const liftDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.56, 0.14, 16), darkSteelMat);
  liftDeck.position.y = 0.07;
  liftDeck.receiveShadow = true;
  liftDeck.castShadow = true;
  pedestal.add(liftDeck);

  // Matte yellow bevel guard ring (zero emissive!)
  const safetyRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.49, 0.026, 8, 24),
    hazardYellowMat
  );
  safetyRing.rotation.x = Math.PI / 2;
  safetyRing.position.y = 0.135;
  pedestal.add(safetyRing);

  // Recessed tread center pad + scissor brackets around rim
  const treadPad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.2, 0.015, 16),
    new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.78, metalness: 0.35 })
  );
  treadPad.position.y = 0.142;
  treadPad.receiveShadow = true;
  pedestal.add(treadPad);

  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 + Math.PI / 4;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), alloyMat);
    lug.position.set(Math.sin(ang) * 1.46, 0.06, Math.cos(ang) * 1.46);
    lug.rotation.y = ang;
    pedestal.add(lug);
  }

  // -----------------------------------------------------------------------
  // 3. Physical Workshop Props Group (Outlined cleanly in Black Ink)
  // -----------------------------------------------------------------------
  // (A) Rolling Crimson Mechanic Tool Chest (Left Back)
  const chest = new THREE.Group();
  chest.position.set(-3.15, 0, -2.55);
  chest.rotation.y = 0.45;
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 0.56), redChestMat);
  chestBody.position.y = 0.54;
  chestBody.castShadow = true;
  chest.add(chestBody);
  const chestTopMat = new THREE.Mesh(new THREE.BoxGeometry(1.27, 0.04, 0.58), darkCrateMat);
  chestTopMat.position.y = 1.02;
  chest.add(chestTopMat);
  for (let i = 0; i < 5; i++) {
    const drawerY = 0.22 + i * 0.155;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.035, 0.04), alloyMat);
    handle.position.set(0, drawerY, 0.29);
    chest.add(handle);
  }
  for (const cx of [-0.5, 0.5]) {
    for (const cz of [-0.2, 0.2]) {
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), rubberMat);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(cx, 0.055, cz);
      chest.add(caster);
    }
  }
  propsGroup.add(chest);

  // (B) Steel Workbench + Vise + Pegboard Tool Wall + Diagnostic Terminal
  const bench = new THREE.Group();
  bench.position.set(-1.1, 0, -3.72);
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.08, 0.78),
    new THREE.MeshToonMaterial({ color: 0x3b2c20, gradientMap: pbr.toonGradientMap })
  );
  benchTop.position.y = 0.9;
  benchTop.castShadow = true;
  bench.add(benchTop);
  for (const bx of [-1.06, 1.06]) {
    for (const bz of [-0.31, 0.31]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), darkSteelMat);
      leg.position.set(bx, 0.44, bz);
      bench.add(leg);
    }
  }
  // Bench vise
  const vise = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.16, 0.18),
    new THREE.MeshToonMaterial({ color: 0x264c73, gradientMap: pbr.toonGradientMap })
  );
  vise.position.set(-0.78, 1.02, 0.2);
  bench.add(vise);
  // Muted diagnostic screen (low emissive 0.18 -> no bloom!)
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.06), darkCrateMat);
  monitor.position.set(0.62, 1.15, -0.14);
  monitor.rotation.y = -0.25;
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0b1c20,
    emissive: 0x16808a,
    emissiveIntensity: 0.22,
    roughness: 0.35
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.26), screenMat);
  screen.position.set(0.62, 1.15, -0.105);
  screen.rotation.y = -0.25;
  screen.userData.noOutline = true;
  bench.add(monitor, screen);
  // Pegboard backing + hanging wrenches
  const pegboard = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.92, 0.04), darkCrateMat);
  pegboard.position.set(0, 1.68, -0.34);
  bench.add(pegboard);
  for (let w = 0; w < 6; w++) {
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24 + (w % 3) * 0.07, 0.025), alloyMat);
    wrench.position.set(-0.82 + w * 0.22, 1.72, -0.305);
    bench.add(wrench);
  }
  propsGroup.add(bench);

  // (C) Stacked Spare Tires & Leaning Racing Slick (Right Back)
  const tireCorner = new THREE.Group();
  tireCorner.position.set(2.9, 0, -2.75);
  for (let t = 0; t < 3; t++) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.125, 12, 22), rubberMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0, 0.125 + t * 0.23, 0);
    tire.castShadow = true;
    tireCorner.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 14), alloyMat);
    hub.position.copy(tire.position);
    tireCorner.add(hub);
  }
  const leanTire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 12, 22), rubberMat);
  leanTire.position.set(0.68, 0.45, 0.12);
  leanTire.rotation.set(-0.28, -0.4, 0.22);
  leanTire.castShadow = true;
  tireCorner.add(leanTire);
  propsGroup.add(tireCorner);

  // (D) 3-Tier Welded Storage Rack with Jerrycans, Crates & Spare Exhaust (Right Side)
  const shelf = new THREE.Group();
  shelf.position.set(4.15, 0, -1.0);
  shelf.rotation.y = -0.62;
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.28, 0.28]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 0.06), darkSteelMat);
      post.position.set(sx, 1.025, sz);
      shelf.add(post);
    }
  }
  for (const sy of [0.22, 0.94, 1.66]) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 0.62), darkSteelMat);
    plank.position.y = sy;
    shelf.add(plank);
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.44), darkCrateMat);
  crate.position.set(-0.34, 0.41, 0);
  const canYellow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.22), hazardYellowMat);
  canYellow.position.set(0.35, 1.14, 0);
  const canRed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.22), redChestMat);
  canRed.position.set(0.02, 1.14, 0);
  const sparePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.68, 12), alloyMat);
  sparePipe.rotation.z = Math.PI / 2;
  sparePipe.position.set(-0.18, 1.77, 0);
  shelf.add(crate, canYellow, canRed, sparePipe);
  propsGroup.add(shelf);

  // (E) Two Ribbed Oil Drums & Tank Air Compressor (Left Midground)
  for (const [dx, dz, col] of [[-4.15, -0.65, darkCrateMat], [-3.58, -0.1, hazardYellowMat]]) {
    const drum = new THREE.Group();
    drum.position.set(dx, 0, dz);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 16), col);
    body.position.y = 0.46;
    body.castShadow = true;
    drum.add(body);
    for (const ry of [0.24, 0.68]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.018, 8, 18), darkSteelMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = ry;
      drum.add(band);
    }
    propsGroup.add(drum);
  }

  const compressor = new THREE.Group();
  compressor.position.set(-3.75, 0, 1.15);
  compressor.rotation.y = 0.78;
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.78, 16), redChestMat);
  tank.rotation.z = Math.PI / 2;
  tank.position.y = 0.28;
  tank.castShadow = true;
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.22), darkSteelMat);
  pump.position.set(0.1, 0.56, 0);
  compressor.add(tank, pump);
  propsGroup.add(compressor);

  // (F) Hydraulic Floor Jack & Caution Safety Bollard (Right Front Grounding)
  const jack = new THREE.Group();
  jack.position.set(2.35, 0, 1.05);
  jack.rotation.y = -0.52;
  const jackChassis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.62), redChestMat);
  jackChassis.position.y = 0.065;
  const jackHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.95, 8), alloyMat);
  jackHandle.position.set(0, 0.42, 0.46);
  jackHandle.rotation.x = 0.58;
  jack.add(jackChassis, jackHandle);
  propsGroup.add(jack);

  const bollard = new THREE.Group();
  bollard.position.set(3.25, 0, 0.75);
  const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 14), hazardYellowMat);
  bPost.position.y = 0.425;
  const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.18, 14), darkCrateMat);
  bBand.position.y = 0.56;
  bollard.add(bPost, bBand);
  propsGroup.add(bollard);

  // Apply crisp black comic ink outlines cleanly onto hero workshop props
  attachComicOutlines(propsGroup, pbr, 1.028);

  return { group, pedestal };
}
