import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/**
 * Generates shared procedural PBR canvas textures and PMREM HDR environments.
 */
export function createPbrToolkit(renderer) {
  // 1. Readable High-Contrast Arcade Road Texture & Matching Emissive Striping Map
  const rc = document.createElement("canvas");
  rc.width = 512;
  rc.height = 512;
  const g = rc.getContext("2d");
  g.fillStyle = "#3b4654";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const v = 46 + Math.random() * 34;
    g.fillStyle = `rgb(${v},${v + 7},${v + 15})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Subtle racing groove & center strip contrast
  g.fillStyle = "rgba(28, 36, 46, 0.36)";
  g.fillRect(70, 0, 88, 512);
  g.fillRect(212, 0, 88, 512);
  g.fillRect(354, 0, 88, 512);

  // Road Emissive Striping Canvas (keeps lane dashes & edge lines crisp in night/twilight)
  const ec = document.createElement("canvas");
  ec.width = 512;
  ec.height = 512;
  const eg = ec.getContext("2d");
  eg.fillStyle = "#000000";
  eg.fillRect(0, 0, 512, 512);

  const drawMark = (x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
    eg.fillStyle = col;
    eg.fillRect(x, y, w, h);
  };

  // Bright Volt/Cyan Edge Guide Lines + Red/White Curbs
  drawMark(20, 0, 10, 512, "#f2ff02");
  drawMark(482, 0, 10, 512, "#f2ff02");
  for (let y = 0; y < 512; y += 64) {
    const curbCol = y % 128 === 0 ? "#f23846" : "#f4f7fa";
    drawMark(0, y, 18, 64, curbCol);
    drawMark(494, y, 18, 64, curbCol);
  }
  // High-Contrast Dashed Lane Markings
  for (let y = 0; y < 512; y += 128) {
    drawMark(170, y + 12, 10, 76, "#f4f8ff");
    drawMark(332, y + 12, 10, 76, "#f4f8ff");
  }

  const roadColorTex = new THREE.CanvasTexture(rc);
  roadColorTex.wrapS = THREE.RepeatWrapping;
  roadColorTex.wrapT = THREE.RepeatWrapping;
  roadColorTex.colorSpace = THREE.SRGBColorSpace;
  roadColorTex.anisotropy = 8;

  const roadEmissiveTex = new THREE.CanvasTexture(ec);
  roadEmissiveTex.wrapS = THREE.RepeatWrapping;
  roadEmissiveTex.wrapT = THREE.RepeatWrapping;
  roadEmissiveTex.colorSpace = THREE.SRGBColorSpace;
  roadEmissiveTex.anisotropy = 8;

  // 2. Wet Puddle Roughness & Alpha Mask
  const ac = document.createElement("canvas");
  ac.width = 512;
  ac.height = 512;
  const ag = ac.getContext("2d");
  ag.fillStyle = "#dddddd";
  ag.fillRect(0, 0, 512, 512);

  const roughC = document.createElement("canvas");
  roughC.width = 512;
  roughC.height = 512;
  const rg = roughC.getContext("2d");
  rg.fillStyle = "#c8c8c8";
  rg.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 18; i++) {
    const px = 80 + Math.random() * 352;
    const py = Math.random() * 512;
    const ry = 42 + Math.random() * 75;
    const pg = ag.createRadialGradient(px, py, 6, px, py, ry);
    pg.addColorStop(0, "#4c4c4c");
    pg.addColorStop(0.65, "#808080");
    pg.addColorStop(1, "rgba(220,220,220,0)");
    ag.fillStyle = pg;
    ag.beginPath();
    ag.ellipse(px, py, ry * 0.55, ry, 0, 0, Math.PI * 2);
    ag.fill();

    const rGrad = rg.createRadialGradient(px, py, 6, px, py, ry);
    rGrad.addColorStop(0, "#101010");
    rGrad.addColorStop(0.7, "#343434");
    rGrad.addColorStop(1, "rgba(200,200,200,0)");
    rg.fillStyle = rGrad;
    rg.beginPath();
    rg.ellipse(px, py, ry * 0.55, ry, 0, 0, Math.PI * 2);
    rg.fill();
  }
  const roadAlphaTex = new THREE.CanvasTexture(ac);
  roadAlphaTex.wrapS = THREE.RepeatWrapping;
  roadAlphaTex.wrapT = THREE.RepeatWrapping;

  const roadRoughTex = new THREE.CanvasTexture(roughC);
  roadRoughTex.wrapS = THREE.RepeatWrapping;
  roadRoughTex.wrapT = THREE.RepeatWrapping;

  // 3. Feather Barb BumpMap
  const fc = document.createElement("canvas");
  fc.width = 128;
  fc.height = 128;
  const fg = fc.getContext("2d");
  fg.fillStyle = "#808080";
  fg.fillRect(0, 0, 128, 128);
  fg.strokeStyle = "#b8b8b8";
  fg.lineWidth = 2;
  for (let i = -64; i < 192; i += 8) {
    fg.beginPath();
    fg.moveTo(i, 0);
    fg.lineTo(i + 48, 128);
    fg.stroke();
  }
  const featherBump = new THREE.CanvasTexture(fc);
  featherBump.wrapS = THREE.RepeatWrapping;
  featherBump.wrapT = THREE.RepeatWrapping;
  featherBump.repeat.set(3, 3);

  // 4. Saddle Leather Grain & Tire Tread BumpMaps
  const lc = document.createElement("canvas");
  lc.width = 128;
  lc.height = 128;
  const lg = lc.getContext("2d");
  lg.fillStyle = "#808080";
  lg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const v = 104 + Math.random() * 48;
    lg.fillStyle = `rgb(${v},${v},${v})`;
    lg.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const leatherBump = new THREE.CanvasTexture(lc);
  leatherBump.wrapS = THREE.RepeatWrapping;
  leatherBump.wrapT = THREE.RepeatWrapping;
  leatherBump.repeat.set(4, 4);

  const tc = document.createElement("canvas");
  tc.width = 128;
  tc.height = 128;
  const tg = tc.getContext("2d");
  tg.fillStyle = "#909090";
  tg.fillRect(0, 0, 128, 128);
  tg.strokeStyle = "#262626";
  tg.lineWidth = 5;
  for (let y = 0; y < 128; y += 16) {
    tg.beginPath();
    tg.moveTo(0, y);
    tg.lineTo(64, y + 10);
    tg.lineTo(128, y);
    tg.stroke();
  }
  const treadBump = new THREE.CanvasTexture(tc);
  treadBump.wrapS = THREE.RepeatWrapping;
  treadBump.wrapT = THREE.RepeatWrapping;
  treadBump.repeat.set(1, 8);

  // 5. Sparse Architectural Skyscraper Slit Window Texture (clean calm night skyline)
  const wc = document.createElement("canvas");
  wc.width = 512;
  wc.height = 512;
  const wg = wc.getContext("2d");
  wg.fillStyle = "#070b0f";
  wg.fillRect(0, 0, 512, 512);
  const cols = 10;
  const rows = 28;
  const cw = 512 / cols;
  const rh = 512 / rows;
  const pal = ["#7fb6d4", "#d8e6f0", "#f2ff02", "#ffb86c"];
  for (let r = 0; r < rows; r++) {
    for (let cl = 0; cl < cols; cl++) {
      if (Math.random() < 0.14) {
        wg.globalAlpha = 0.25 + Math.random() * 0.35;
        wg.fillStyle = pal[(r * 5 + cl * 3) % pal.length];
        wg.fillRect(cl * cw + 8, r * rh + 6, cw - 16, 4);
      }
    }
  }
  wg.globalAlpha = 1;
  const winGridTex = new THREE.CanvasTexture(wc);
  winGridTex.wrapS = THREE.RepeatWrapping;
  winGridTex.wrapT = THREE.RepeatWrapping;
  winGridTex.colorSpace = THREE.SRGBColorSpace;

  // 6. PMREM HDR Environments per Biome
  let dayEnvTex = null;
  let nightEnvTex = null;
  let sunsetEnvTex = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    dayEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const buildCardScene = (bgHex, cards) => {
      const s = new THREE.Scene();
      s.background = new THREE.Color(bgHex);
      cards.forEach(([colHex, intensity, pos, scale, rotY]) => {
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(colHex).multiplyScalar(intensity),
            toneMapped: false,
            side: THREE.DoubleSide
          })
        );
        card.position.set(...pos);
        card.scale.set(...scale);
        card.rotation.y = rotY;
        s.add(card);
      });
      return s;
    };

    nightEnvTex = pmrem.fromScene(
      buildCardScene(0x101c2c, [
        [0xf2ff02, 2.8, [10, 7, 8], [2.8, 10, 1], -Math.PI / 4],
        [0x00e5ff, 2.8, [-10, 7, 10], [2.8, 12, 1], Math.PI / 4],
        [0xff3366, 2.0, [-8, 4, -9], [5, 2.2, 1], Math.PI * 0.75],
        [0xeef6ff, 2.8, [0, 14, 2], [20, 16, 1], 0]
      ]),
      0.04
    ).texture;

    sunsetEnvTex = pmrem.fromScene(
      buildCardScene(0x28182e, [
        [0xff8e3c, 3.6, [10, 5, 10], [8, 6, 1], -Math.PI / 4],
        [0xff4c68, 2.6, [-10, 6, 8], [6, 5, 1], Math.PI / 4],
        [0xffe8c8, 2.4, [0, 14, 2], [18, 14, 1], 0]
      ]),
      0.04
    ).texture;

    pmrem.dispose();
  } catch {
    // WebGL fallback gracefully keeps null environment
  }

  // 7. Black & Yellow 2D/3D Comic Cel-Shading GradientMap & Outlines & Garage Textures
  const gradData = new Uint8Array([
    96, 96, 96, 255,
    158, 158, 158, 255,
    214, 214, 214, 255,
    255, 255, 255, 255
  ]);
  const toonGradientMap = new THREE.DataTexture(gradData, 4, 1, THREE.RGBAFormat);
  toonGradientMap.minFilter = THREE.NearestFilter;
  toonGradientMap.magFilter = THREE.NearestFilter;
  toonGradientMap.generateMipmaps = false;
  toonGradientMap.needsUpdate = true;

  const comicOutlineMat = new THREE.MeshBasicMaterial({
    color: 0x050608,
    side: THREE.BackSide
  });

  // Matte Industrial Concrete Workshop Floor (expansion seams, tire marks, muted bay brackets — zero neon glow)
  const sfC = document.createElement("canvas");
  sfC.width = 512;
  sfC.height = 512;
  const sfg = sfC.getContext("2d");
  sfg.fillStyle = "#15181e";
  sfg.fillRect(0, 0, 512, 512);
  // Concrete aggregate speckle texture
  for (let i = 0; i < 4200; i++) {
    const px = (i * 197 + (i % 29) * 31) % 512;
    const py = (i * 313 + (i % 17) * 53) % 512;
    sfg.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.028)" : "rgba(0,0,0,0.22)";
    sfg.fillRect(px, py, 2, 2);
  }
  // Subtle oil & tire scuff patches near bay center
  const oilGrad = sfg.createRadialGradient(256, 256, 20, 256, 256, 170);
  oilGrad.addColorStop(0, "rgba(6, 7, 9, 0.35)");
  oilGrad.addColorStop(1, "rgba(6, 7, 9, 0)");
  sfg.fillStyle = oilGrad;
  sfg.fillRect(60, 60, 392, 392);
  // Concrete slab expansion joints
  sfg.strokeStyle = "#0b0d11";
  sfg.lineWidth = 3;
  for (let p = 64; p < 512; p += 128) {
    sfg.beginPath();
    sfg.moveTo(p, 0);
    sfg.lineTo(p, 512);
    sfg.moveTo(0, p);
    sfg.lineTo(512, p);
    sfg.stroke();
  }
  // Matte painted bay corner alignment brackets (no glow!)
  sfg.strokeStyle = "#8a9118";
  sfg.lineWidth = 4;
  const brk = [[164, 164, 1, 1], [348, 164, -1, 1], [164, 348, 1, -1], [348, 348, -1, -1]];
  for (const [bx, by, sx, sy] of brk) {
    sfg.beginPath();
    sfg.moveTo(bx + sx * 26, by);
    sfg.lineTo(bx, by);
    sfg.lineTo(bx, by + sy * 26);
    sfg.stroke();
  }
  const studioFloorTex = new THREE.CanvasTexture(sfC);
  studioFloorTex.colorSpace = THREE.SRGBColorSpace;

  // Matte Dark Concrete & Painted Stencil Workshop Wall (used WITHOUT emissive map)
  const gwC = document.createElement("canvas");
  gwC.width = 1024;
  gwC.height = 512;
  const gwg = gwC.getContext("2d");
  gwg.fillStyle = "#161a21";
  gwg.fillRect(0, 0, 1024, 512);
  // Wall panel seams & rivets
  gwg.strokeStyle = "#0b0d12";
  gwg.lineWidth = 4;
  for (let x = 128; x < 1024; x += 128) {
    gwg.beginPath();
    gwg.moveTo(x, 0);
    gwg.lineTo(x, 512);
    gwg.stroke();
  }
  gwg.strokeStyle = "#1f252e";
  gwg.lineWidth = 2;
  gwg.beginPath();
  gwg.moveTo(0, 140);
  gwg.lineTo(1024, 140);
  gwg.moveTo(0, 430);
  gwg.lineTo(1024, 430);
  gwg.stroke();
  // Matte weathered caution baseboard strip
  for (let x = -40; x < 1080; x += 48) {
    gwg.fillStyle = (Math.floor(x / 48) % 2 === 0) ? "#8f961a" : "#101216";
    gwg.beginPath();
    gwg.moveTo(x, 466);
    gwg.lineTo(x + 28, 466);
    gwg.lineTo(x + 8, 512);
    gwg.lineTo(x - 20, 512);
    gwg.fill();
  }
  // Muted industrial painted bay stencil
  gwg.font = "900 84px 'Arial Black', Impact, sans-serif";
  gwg.fillStyle = "#9da61c";
  gwg.textAlign = "center";
  gwg.textBaseline = "middle";
  gwg.fillText("MJQLK // BAY 04", 512, 82);
  gwg.font = "800 24px sans-serif";
  gwg.fillStyle = "#5f6975";
  gwg.fillText("MATTE MOTORCYCLE TUNING WORKSHOP", 512, 120);
  const garageWallTex = new THREE.CanvasTexture(gwC);
  garageWallTex.colorSpace = THREE.SRGBColorSpace;

  return {
    roadColorTex,
    roadEmissiveTex,
    roadAlphaTex,
    roadRoughTex,
    featherBump,
    leatherBump,
    treadBump,
    winGridTex,
    toonGradientMap,
    comicOutlineMat,
    studioFloorTex,
    garageWallTex,
    sharedMaterials: new Set([comicOutlineMat]),
    dayEnvTex,
    nightEnvTex,
    sunsetEnvTex
  };
}

/**
 * Attaches crisp inverted-hull black ink comic outlines onto non-emissive solid meshes.
 */
export function attachComicOutlines(rootGroup, pbr, scaleMult = 1.045) {
  const candidates = [];
  rootGroup.traverse(obj => {
    if (!obj.isMesh || obj.userData?.isOutline || obj.userData?.noOutline) return;
    if (!obj.geometry || obj.geometry.type === "PlaneGeometry" || obj.geometry.type === "CircleGeometry") return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || mat.transparent || mat === pbr.comicOutlineMat) return;
    if ((mat.emissiveIntensity || 0) >= 0.85) return;
    candidates.push(obj);
  });
  for (const mesh of candidates) {
    const out = new THREE.Mesh(mesh.geometry, pbr.comicOutlineMat);
    out.scale.setScalar(scaleMult);
    out.userData.isOutline = true;
    mesh.add(out);
  }
}
