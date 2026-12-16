import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

function disposeSubtree(group, sharedTextures) {
  group.traverse(obj => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && typeof m.dispose === "function") {
          // Preserve shared toolkit textures
          for (const key of Object.keys(m)) {
            const val = m[key];
            if (val && val.isTexture && !sharedTextures.has(val)) {
              val.dispose();
            }
          }
          m.dispose();
        }
      }
    }
  });
}

function makeCheckeredTex() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      g.fillStyle = ((x / size + y / size) % 2 === 0) ? "#f2ff02" : "#0b0e10";
      g.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCurvedRibbonGeometry(spline, halfWidth, vRepeats) {
  const N = spline.samples.length;
  const positions = new Float32Array((N + 1) * 2 * 3);
  const normals = new Float32Array((N + 1) * 2 * 3);
  const uvs = new Float32Array((N + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const sObj = spline.samples[i % N];
    const vCoord = (i / N) * vRepeats;
    const lx = sObj.pos.x - sObj.right.x * halfWidth;
    const ly = sObj.pos.y - sObj.right.y * halfWidth;
    const lz = sObj.pos.z - sObj.right.z * halfWidth;
    const rx = sObj.pos.x + sObj.right.x * halfWidth;
    const ry = sObj.pos.y + sObj.right.y * halfWidth;
    const rz = sObj.pos.z + sObj.right.z * halfWidth;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = ly;
    positions[vi * 3 + 2] = lz;
    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = ry;
    positions[(vi + 1) * 3 + 2] = rz;

    normals[vi * 3] = sObj.up.x;
    normals[vi * 3 + 1] = sObj.up.y;
    normals[vi * 3 + 2] = sObj.up.z;
    normals[(vi + 1) * 3] = sObj.up.x;
    normals[(vi + 1) * 3 + 1] = sObj.up.y;
    normals[(vi + 1) * 3 + 2] = sObj.up.z;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < N) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildCurbWallGeometry(spline, offsetD, height, thickness, vRepeats) {
  const N = spline.samples.length;
  const positions = new Float32Array((N + 1) * 4 * 3);
  const uvs = new Float32Array((N + 1) * 4 * 2);
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const sObj = spline.samples[i % N];
    const vCoord = (i / N) * vRepeats;
    const innerD = offsetD;
    const outerD = offsetD + Math.sign(offsetD) * thickness;

    const pts = [
      [innerD, -0.35],
      [innerD, height],
      [outerD, height],
      [outerD, -0.35]
    ];
    for (let j = 0; j < 4; j++) {
      const idx = i * 4 + j;
      const [d, yOff] = pts[j];
      positions[idx * 3] = sObj.pos.x + sObj.right.x * d + sObj.up.x * yOff;
      positions[idx * 3 + 1] = sObj.pos.y + sObj.right.y * d + sObj.up.y * yOff;
      positions[idx * 3 + 2] = sObj.pos.z + sObj.right.z * d + sObj.up.z * yOff;
      uvs[idx * 2] = j / 3;
      uvs[idx * 2 + 1] = vCoord;
    }
    if (i < N) {
      const base = i * 4;
      const next = (i + 1) * 4;
      for (let j = 0; j < 3; j++) {
        indices.push(base + j, next + j, base + j + 1, base + j + 1, next + j, next + j + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function isClearOfRoad(spline, wx, wz, clearance) {
  const minSq = clearance * clearance;
  for (let i = 0; i < spline.samples.length; i += 3) {
    const p = spline.samples[i].pos;
    const dx = wx - p.x;
    const dz = wz - p.z;
    if (dx * dx + dz * dz < minSq) return false;
  }
  return true;
}

/**
 * Builds one of the 4 TRACKS ("neon_city", "sunset_coast", "bamboo_touge", "skyport_gp")
 * along the spline, returning coins, arches, and a full cleanup dispose().
 */
export function buildTrackWorld(trackDef, spline, pbr, scene) {
  const sharedTextures = new Set([
    pbr.roadColorTex,
    pbr.roadEmissiveTex,
    pbr.roadAlphaTex,
    pbr.roadRoughTex,
    pbr.featherBump,
    pbr.leatherBump,
    pbr.treadBump,
    pbr.winGridTex,
    pbr.toonGradientMap,
    pbr.studioFloorTex,
    pbr.garageWallTex
  ]);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const halfW = trackDef.roadHalfWidth;
  const vRepeats = Math.max(24, Math.round(spline.totalLength / 6.5));
  pbr.roadColorTex.repeat.set(1, 1);
  pbr.roadAlphaTex.repeat.set(1, 1);
  pbr.roadRoughTex.repeat.set(1, 1);

  // 1. Flat Planar Reflector only for neon_city; solid floor elsewhere
  let reflector = null;
  if (trackDef.id === "neon_city" && trackDef.flat) {
    try {
      const wSpan = spline.bounds.maxX - spline.bounds.minX + 90;
      const zSpan = spline.bounds.maxZ - spline.bounds.minZ + 90;
      const cx = (spline.bounds.minX + spline.bounds.maxX) * 0.5;
      const cz = (spline.bounds.minZ + spline.bounds.maxZ) * 0.5;
      reflector = new Reflector(new THREE.PlaneGeometry(wSpan, zSpan), {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x5a707a
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(cx, -0.025, cz);
      worldGroup.add(reflector);
    } catch {
      reflector = null;
    }
  } else {
    // Ocean / Valley / Clouds Ground Plane cleanly below minimum track elevation
    const groundColor = trackDef.id === "sunset_coast"
      ? 0x1a2742
      : (trackDef.id === "bamboo_touge" ? 0x091712 : 0x050a18);
    const groundMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: trackDef.id === "sunset_coast" ? 0.18 : 0.78,
      metalness: trackDef.id === "sunset_coast" ? 0.65 : 0.15
    });
    const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = trackDef.id === "skyport_gp" ? -8 : -4.5;
    worldGroup.add(groundPlane);
  }

  // 2. Curved PBR Asphalt Road Ribbon (high readability + subtle emissive lane stripes)
  const useWet = Boolean(reflector);
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: pbr.roadColorTex,
    emissive: 0xffffff,
    emissiveMap: pbr.roadEmissiveTex,
    emissiveIntensity: 0.42,
    alphaMap: useWet ? pbr.roadAlphaTex : null,
    roughnessMap: pbr.roadRoughTex,
    bumpMap: pbr.roadRoughTex,
    bumpScale: 0.004,
    transparent: useWet,
    opacity: useWet ? 0.80 : 1.0,
    roughness: useWet ? 0.7 : 0.46,
    metalness: 0.14,
    clearcoat: useWet ? 0.2 : 0.28,
    envMapIntensity: 1.45
  });
  const roadGeo = buildCurvedRibbonGeometry(spline, halfW, vRepeats);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  worldGroup.add(roadMesh);

  // 3. Bright Visible Guardrails along left & right curbs
  const railColor = trackDef.id === "bamboo_touge" ? 0x7a5438 : 0x52606e;
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    roughness: 0.42,
    metalness: 0.55
  });
  [-1, 1].forEach(side => {
    const railGeo = buildCurbWallGeometry(spline, side * (halfW + 0.08), 0.46, 0.36, vRepeats);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    worldGroup.add(railMesh);
  });

  // 3B. Classic Arcade Corner Chevron Signs (>>> / <<<) & Roadside Streetlamp Arches
  const chevCanvas = document.createElement("canvas");
  chevCanvas.width = 128;
  chevCanvas.height = 64;
  const cg = chevCanvas.getContext("2d");
  cg.fillStyle = "#10161d";
  cg.fillRect(0, 0, 128, 64);
  cg.strokeStyle = "#f2ff02";
  cg.lineWidth = 10;
  for (let x = 22; x <= 90; x += 34) {
    cg.beginPath();
    cg.moveTo(x, 12);
    cg.lineTo(x + 20, 32);
    cg.lineTo(x, 52);
    cg.stroke();
  }
  const chevTex = new THREE.CanvasTexture(chevCanvas);
  chevTex.colorSpace = THREE.SRGBColorSpace;
  const chevMat = new THREE.MeshStandardMaterial({
    map: chevTex,
    emissive: 0xffffff,
    emissiveMap: chevTex,
    emissiveIntensity: 0.72,
    roughness: 0.3,
    side: THREE.DoubleSide
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4856, metalness: 0.7, roughness: 0.35 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff8d6, emissive: 0xfff5c0, emissiveIntensity: 1.55, roughness: 0.2 });

  let lastChevIdx = -20;
  for (let i = 6; i < spline.samples.length - 6; i++) {
    const f = spline.samples[i];
    if (Math.abs(f.kappa) > 0.011 && i - lastChevIdx >= 11) {
      lastChevIdx = i;
      const outSide = f.kappa > 0 ? -1 : 1; // Outer edge of bend
      const wx = f.pos.x + f.right.x * outSide * (halfW + 0.9);
      const wz = f.pos.z + f.right.z * outSide * (halfW + 0.9);
      const signGrp = new THREE.Group();
      signGrp.position.set(wx, f.pos.y, wz);
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(-f.right.x, -f.right.y, -f.right.z),
        new THREE.Vector3(f.up.x, f.up.y, f.up.z),
        new THREE.Vector3(f.tangent.x, f.tangent.y, f.tangent.z)
      );
      signGrp.quaternion.setFromRotationMatrix(basis);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.0, 8), postMat);
      post.position.y = 1.0;
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, 0.14), chevMat);
      board.position.y = 2.05;
      board.rotation.y = outSide < 0 ? 0.35 : -0.35;
      if (f.kappa < 0) board.rotation.z = Math.PI; // Flip chevrons to point into left turns
      signGrp.add(post, board);
      worldGroup.add(signGrp);
    }

    if ((trackDef.id === "neon_city" || trackDef.id === "skyport_gp") && i % 36 === 0) {
      for (const side of [-1, 1]) {
        const lx = f.pos.x + f.right.x * side * (halfW + 1.15);
        const lz = f.pos.z + f.right.z * side * (halfW + 1.15);
        const lamp = new THREE.Group();
        lamp.position.set(lx, f.pos.y, lz);
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(-f.right.x, -f.right.y, -f.right.z),
          new THREE.Vector3(f.up.x, f.up.y, f.up.z),
          new THREE.Vector3(f.tangent.x, f.tangent.y, f.tangent.z)
        );
        lamp.quaternion.setFromRotationMatrix(basis);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8), postMat);
        pole.position.y = 3.1;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.18), postMat);
        arm.position.set(-side * 1.1, 6.1, 0);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.3), lampHeadMat);
        bulb.position.set(-side * 1.65, 6.0, 0);
        lamp.add(pole, arm, bulb);
        worldGroup.add(lamp);
      }
    }
  }

  // 4. Start / Finish Checkered Neon Arch at s = 0
  const startFrame = spline.sampleAt(0);
  const archGroup = new THREE.Group();
  archGroup.position.set(startFrame.pos.x, startFrame.pos.y, startFrame.pos.z);
  const archBasis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-startFrame.right.x, -startFrame.right.y, -startFrame.right.z),
    new THREE.Vector3(startFrame.up.x, startFrame.up.y, startFrame.up.z),
    new THREE.Vector3(startFrame.tangent.x, startFrame.tangent.y, startFrame.tangent.z)
  );
  archGroup.quaternion.setFromRotationMatrix(archBasis);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x14191c, metalness: 0.78, roughness: 0.3 });
  [-1, 1].forEach(side => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.4, 0.7), pillarMat);
    p.position.set(side * (halfW + 0.45), 2.7, 0);
    archGroup.add(p);
  });
  const checkTex = makeCheckeredTex();
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2 + 1.4, 1.05, 0.45),
    new THREE.MeshStandardMaterial({ map: checkTex, emissive: 0xffffff, emissiveMap: checkTex, emissiveIntensity: 0.45, roughness: 0.35 })
  );
  banner.position.set(0, 5.0, 0);
  archGroup.add(banner);
  worldGroup.add(archGroup);

  // 5. Boost Pads along the Track
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x00e8ff,
    emissive: 0x00e8ff,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.4
  });
  const padGeo = new THREE.PlaneGeometry(2.6, 4.4);
  for (const pad of spline.boostPads) {
    const w = spline.toWorld(pad.s, pad.d, 0.035);
    const mesh = new THREE.Mesh(padGeo, padMat);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-w.frame.right.x, -w.frame.right.y, -w.frame.right.z),
      new THREE.Vector3(w.frame.up.x, w.frame.up.y, w.frame.up.z),
      new THREE.Vector3(w.frame.tangent.x, w.frame.tangent.y, w.frame.tangent.z)
    );
    mesh.position.set(w.x, w.y, w.z);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.rotateX(-Math.PI / 2);
    worldGroup.add(mesh);
  }

  // 6. Collectible 3D Gold Coins
  const coinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd236,
    emissive: 0xd99b00,
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.16,
    clearcoat: 0.9
  });
  const coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16);
  const coinMeshes = new Map();
  for (const coin of spline.coins) {
    const w = spline.toWorld(coin.s, coin.d, 0.68);
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(w.x, w.y, w.z);
    worldGroup.add(mesh);
    coinMeshes.set(coin.id, mesh);
  }

  // 7. Biome Scenery Props (strictly cleared outside halfW + 4.5m so road & center screen stay pristine!)
  const clearDist = halfW + 4.4;
  if (trackDef.id === "neon_city") {
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x090d12,
      map: pbr.winGridTex,
      emissive: 0xffffff,
      emissiveMap: pbr.winGridTex,
      emissiveIntensity: 0.36,
      roughness: 0.34,
      metalness: 0.72
    });
    const accentMats = [
      new THREE.MeshStandardMaterial({ color: 0xf2ff02, emissive: 0xf2ff02, emissiveIntensity: 0.62, roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0x00e8ff, emissive: 0x00e8ff, emissiveIntensity: 0.62, roughness: 0.3 })
    ];
    for (let i = 10; i < spline.samples.length; i += 24) {
      const f = spline.samples[i];
      for (const side of [-1, 1]) {
        const dOff = side * (halfW + 8.5 + (i % 7));
        const wx = f.pos.x + f.right.x * dOff;
        const wz = f.pos.z + f.right.z * dOff;
        if (!isClearOfRoad(spline, wx, wz, clearDist + 2.2)) continue;
        const h = 14 + ((i * 7 + (side > 0 ? 3 : 0)) % 18);
        const box = new THREE.Mesh(new THREE.BoxGeometry(5.5, h, 5.5), towerMat);
        box.position.set(wx, h * 0.5 - 1, wz);
        worldGroup.add(box);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.25, 5.65), accentMats[i % accentMats.length]);
        strip.position.set(wx, h * 0.72, wz);
        worldGroup.add(strip);
      }
    }
  } else if (trackDef.id === "sunset_coast") {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c3638, roughness: 0.85, metalness: 0.08 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x265934, roughness: 0.65 });
    for (let i = 10; i < spline.samples.length; i += 20) {
      const f = spline.samples[i];
      for (const side of [-1, 1]) {
        const dOff = side * (halfW + 6.5);
        const wx = f.pos.x + f.right.x * dOff;
        const wz = f.pos.z + f.right.z * dOff;
        if (!isClearOfRoad(spline, wx, wz, clearDist + 1.0)) continue;
        if (side < 0) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8 + (i % 3), 0), rockMat);
          rock.position.set(wx, f.pos.y + 1.2, wz);
          worldGroup.add(rock);
        } else {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 6.2, 8), trunkMat);
          trunk.position.set(wx, f.pos.y + 2.8, wz);
          trunk.rotation.z = -0.15;
          worldGroup.add(trunk);
          const crown = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.4, 7), leafMat);
          crown.position.set(wx + 0.5, f.pos.y + 5.9, wz);
          worldGroup.add(crown);
        }
      }
    }
  } else if (trackDef.id === "bamboo_touge") {
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x2f6e3a, roughness: 0.45 });
    const toriiMat = new THREE.MeshStandardMaterial({ color: 0xc22222, roughness: 0.42 });
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xffd260, emissive: 0xff9a1a, emissiveIntensity: 1.45, roughness: 0.25 });
    for (let i = 8; i < spline.samples.length; i += 14) {
      const f = spline.samples[i];
      for (const side of [-1, 1]) {
        const dOff = side * (halfW + 5.2);
        const wx = f.pos.x + f.right.x * dOff;
        const wz = f.pos.z + f.right.z * dOff;
        if (!isClearOfRoad(spline, wx, wz, clearDist)) continue;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 10, 8), bambooMat);
        stalk.position.set(wx, f.pos.y + 4.5, wz);
        worldGroup.add(stalk);
        if (i % 28 === 0) {
          const lan = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), lanternMat);
          lan.position.set(wx - side * 1.4, f.pos.y + 3.2, wz);
          worldGroup.add(lan);
        }
      }
      if (i % 120 === 0) {
        const gate = new THREE.Group();
        gate.position.set(f.pos.x, f.pos.y, f.pos.z);
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(-f.right.x, -f.right.y, -f.right.z),
          new THREE.Vector3(f.up.x, f.up.y, f.up.z),
          new THREE.Vector3(f.tangent.x, f.tangent.y, f.tangent.z)
        );
        gate.quaternion.setFromRotationMatrix(basis);
        [-1, 1].forEach(s => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.0, 10), toriiMat);
          col.position.set(s * (halfW + 0.8), 3.0, 0);
          gate.add(col);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 3.6, 0.55, 0.6), toriiMat);
        lintel.position.set(0, 6.0, 0);
        gate.add(lintel);
        worldGroup.add(gate);
      }
    }
  } else if (trackDef.id === "skyport_gp") {
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x18253d, metalness: 0.8, roughness: 0.25 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00e5ff, emissiveIntensity: 1.35, roughness: 0.2 });
    for (let i = 0; i < spline.samples.length; i += 30) {
      const f = spline.samples[i];
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, f.pos.y + 12, 10), pylonMat);
      leg.position.set(f.pos.x, (f.pos.y - 12) * 0.5, f.pos.z);
      worldGroup.add(leg);
      if (i % 60 === 0) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(halfW + 1.8, 0.14, 8, 28, Math.PI), glowMat);
        ring.position.set(f.pos.x, f.pos.y, f.pos.z);
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(-f.right.x, -f.right.y, -f.right.z),
          new THREE.Vector3(f.up.x, f.up.y, f.up.z),
          new THREE.Vector3(f.tangent.x, f.tangent.y, f.tangent.z)
        );
        ring.quaternion.setFromRotationMatrix(basis);
        worldGroup.add(ring);
      }
    }
  }

  // 6B. Striped Black & Yellow Hazard Cones / Obstacles
  const coneMatYellow = new THREE.MeshToonMaterial({ color: 0xf2ff02, gradientMap: pbr.toonGradientMap });
  const coneMatBlack = new THREE.MeshBasicMaterial({ color: 0x050608 });
  const baseGeo = new THREE.CylinderGeometry(0.55, 0.58, 0.14, 12);
  const coneBodyGeo = new THREE.ConeGeometry(0.36, 0.95, 12);
  const coneStripeGeo = new THREE.CylinderGeometry(0.24, 0.30, 0.22, 12);
  const obstacleMeshes = new Map();
  const flyingObstacles = [];

  for (const obs of (spline.obstacles || [])) {
    const w = spline.toWorld(obs.s, obs.d, 0);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y, w.z);
    grp.userData.homePos = grp.position.clone();
    const base = new THREE.Mesh(baseGeo, coneMatBlack);
    base.position.y = 0.07;
    const body = new THREE.Mesh(coneBodyGeo, coneMatYellow);
    body.position.y = 0.55;
    const stripe = new THREE.Mesh(coneStripeGeo, coneMatBlack);
    stripe.position.y = 0.45;
    grp.add(base, body, stripe);
    worldGroup.add(grp);
    obstacleMeshes.set(obs.id, grp);
  }

  function triggerObstacleFly(id, flyDir, tangentVec) {
    const grp = obstacleMeshes.get(id);
    if (!grp || grp.userData.flying) return;
    grp.userData.flying = true;
    flyingObstacles.push({
      grp,
      vel: new THREE.Vector3(
        tangentVec.x * 10 + flyDir * 5.5,
        8.5,
        tangentVec.z * 10 + flyDir * 5.5
      ),
      rot: new THREE.Vector3(9, 6, flyDir * 10),
      timer: 1.4
    });
  }

  function syncCollectibles(simCoins, playerLap, simNow, dt = 0.016, simObstacles = []) {
    for (const coin of simCoins) {
      const m = coinMeshes.get(coin.id);
      if (!m) continue;
      m.visible = coin.collectedLap !== playerLap;
      if (m.visible) {
        m.rotation.y = simNow * 0.004 + coin.id * 0.5;
      }
    }

    for (const obs of simObstacles) {
      const grp = obstacleMeshes.get(obs.id);
      if (!grp) continue;
      if (obs.hitLap !== playerLap) {
        if (grp.userData.flying || !grp.visible) {
          grp.userData.flying = false;
          grp.position.copy(grp.userData.homePos);
          grp.rotation.set(0, 0, 0);
        }
        grp.visible = true;
      } else if (!grp.userData.flying) {
        grp.visible = false;
      }
    }

    for (let i = flyingObstacles.length - 1; i >= 0; i--) {
      const f = flyingObstacles[i];
      f.timer -= dt;
      if (f.timer <= 0) {
        f.grp.visible = false;
        flyingObstacles.splice(i, 1);
        continue;
      }
      f.vel.y -= 18 * dt;
      f.grp.position.addScaledVector(f.vel, dt);
      f.grp.rotation.x += f.rot.x * dt;
      f.grp.rotation.y += f.rot.y * dt;
      f.grp.rotation.z += f.rot.z * dt;
    }
  }

  return {
    worldGroup,
    syncCollectibles,
    triggerObstacleFly,
    dispose() {
      scene.remove(worldGroup);
      if (reflector && typeof reflector.dispose === "function") reflector.dispose();
      disposeSubtree(worldGroup, sharedTextures);
    }
  };
}
