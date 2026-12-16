/**
 * Pure closed-loop centripetal Catmull-Rom spline with uniform arc-length LUT.
 * World conventions matching Three.js right-handed space:
 * - Forward tangent: T
 * - World up reference: (0, 1, 0)
 * - Rightward lateral basis: R = normalize(T x WorldUp)  (+d goes RIGHT on screen)
 * - Surface normal: U = normalize(R x T)
 */

function vSub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vAdd(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vScale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vDot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vCross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function vLen(a) {
  return Math.hypot(a.x, a.y, a.z);
}

function vNorm(a) {
  const len = vLen(a) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function vLerp(a, b, t) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t
  };
}

function evalCatmullSegment(p0, p1, p2, p3, u) {
  const alpha = 0.5;
  const d01 = Math.max(1e-3, Math.pow(vLen(vSub(p1, p0)), alpha));
  const d12 = Math.max(1e-3, Math.pow(vLen(vSub(p2, p1)), alpha));
  const d23 = Math.max(1e-3, Math.pow(vLen(vSub(p3, p2)), alpha));

  const t0 = 0;
  const t1 = t0 + d01;
  const t2 = t1 + d12;
  const t3 = t2 + d23;
  const t = t1 + u * (t2 - t1);

  const a1 = vLerp(p0, p1, (t - t0) / (t1 - t0));
  const a2 = vLerp(p1, p2, (t - t1) / (t2 - t1));
  const a3 = vLerp(p2, p3, (t - t2) / (t3 - t2));

  const b1 = vLerp(a1, a2, (t - t0) / (t2 - t0));
  const b2 = vLerp(a2, a3, (t - t1) / (t3 - t1));

  return vLerp(b1, b2, (t - t1) / (t2 - t1));
}

export function buildTrackSpline(controlPoints, sampleCount = 600, roadHalfWidth = 7.2) {
  const n = controlPoints.length;
  const rawStepsPerSeg = 180;
  const rawCount = n * rawStepsPerSeg;
  const rawPts = new Array(rawCount);
  const cumLen = new Float64Array(rawCount + 1);

  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let j = 0; j < rawStepsPerSeg; j++) {
      const idx = i * rawStepsPerSeg + j;
      rawPts[idx] = evalCatmullSegment(p0, p1, p2, p3, j / rawStepsPerSeg);
      if (idx > 0) {
        cumLen[idx] = cumLen[idx - 1] + vLen(vSub(rawPts[idx], rawPts[idx - 1]));
      }
    }
  }
  const totalLength = cumLen[rawCount - 1] + vLen(vSub(rawPts[0], rawPts[rawCount - 1]));
  cumLen[rawCount] = totalLength;

  const worldUp = { x: 0, y: 1, z: 0 };
  const samples = new Array(sampleCount);
  let cursor = 0;

  for (let k = 0; k < sampleCount; k++) {
    const targetS = (k / sampleCount) * totalLength;
    while (cursor < rawCount - 1 && cumLen[cursor + 1] < targetS) cursor++;
    const segStart = cumLen[cursor];
    const segEnd = cumLen[cursor + 1];
    const alpha = segEnd > segStart ? (targetS - segStart) / (segEnd - segStart) : 0;
    const pA = rawPts[cursor];
    const pB = rawPts[(cursor + 1) % rawCount];
    samples[k] = {
      s: targetS,
      pos: vLerp(pA, pB, alpha),
      tangent: { x: 0, y: 0, z: 1 },
      right: { x: -1, y: 0, z: 0 },
      up: { x: 0, y: 1, z: 0 },
      kappa: 0,
      bank: 0
    };
  }

  const ds = totalLength / sampleCount;
  for (let k = 0; k < sampleCount; k++) {
    const prev = samples[(k - 1 + sampleCount) % sampleCount];
    const next = samples[(k + 1) % sampleCount];
    const tang = vNorm(vSub(next.pos, prev.pos));
    const right = vNorm(vCross(tang, worldUp));
    const up = vNorm(vCross(right, tang));
    samples[k].tangent = tang;
    samples[k].right = right;
    samples[k].up = up;
  }

  for (let k = 0; k < sampleCount; k++) {
    const prev = samples[(k - 2 + sampleCount) % sampleCount];
    const next = samples[(k + 2) % sampleCount];
    const dTang = vScale(vSub(next.tangent, prev.tangent), 1 / (4 * ds));
    const kappa = vDot(dTang, samples[k].right);
    samples[k].kappa = kappa;
    samples[k].bank = Math.max(-0.13, Math.min(0.13, kappa * 5.2));
  }

  function wrapS(s) {
    const m = s % totalLength;
    return m < 0 ? m + totalLength : m;
  }

  function sampleAt(s) {
    const wrapped = wrapS(s);
    const fIdx = (wrapped / totalLength) * sampleCount;
    const i0 = Math.floor(fIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const t = fIdx - Math.floor(fIdx);
    const a = samples[i0];
    const b = samples[i1];
    const tang = vNorm(vLerp(a.tangent, b.tangent, t));
    const right = vNorm(vCross(tang, worldUp));
    const up = vNorm(vCross(right, tang));
    return {
      s: wrapped,
      pos: vLerp(a.pos, b.pos, t),
      tangent: tang,
      right,
      up,
      kappa: a.kappa + (b.kappa - a.kappa) * t,
      bank: a.bank + (b.bank - a.bank) * t
    };
  }

  function toWorld(s, lateralD, yOffset = 0) {
    const frame = sampleAt(s);
    return {
      x: frame.pos.x + frame.right.x * lateralD + frame.up.x * yOffset,
      y: frame.pos.y + frame.right.y * lateralD + frame.up.y * yOffset,
      z: frame.pos.z + frame.right.z * lateralD + frame.up.z * yOffset,
      frame
    };
  }

  // Deterministic Gold Coin Arcs along corners & Boost Pads
  const coins = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const minimapPts = [];
  for (let k = 0; k < sampleCount; k++) {
    const p = samples[k].pos;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (k % 4 === 0) minimapPts.push({ x: p.x, z: p.z });
  }

  const numCoinArcs = 12;
  for (let a = 0; a < numCoinArcs; a++) {
    const baseS = ((a + 0.55) / numCoinArcs) * totalLength;
    const f = sampleAt(baseS);
    const apexDir = Math.abs(f.kappa) > 0.008 ? Math.sign(f.kappa) : (a % 2 === 0 ? 1 : -1);
    const laneD = apexDir * roadHalfWidth * 0.44;
    for (let c = 0; c < 4; c++) {
      coins.push({
        id: coins.length,
        s: wrapS(baseS + c * 5.0),
        d: laneD
      });
    }
  }

  const boostPads = [];
  const numPads = 5;
  for (let p = 0; p < numPads; p++) {
    const s = ((p + 0.35) / numPads) * totalLength;
    const lane = ((p % 3) - 1) * roadHalfWidth * 0.42;
    boostPads.push({ id: p, s: wrapS(s), d: lane });
  }

  // Deterministic Road Hazard Cones (offset safely away from coin apex lines)
  const obstacles = [];
  const numObs = 10;
  for (let o = 0; o < numObs; o++) {
    const s = ((o + 0.22) / numObs) * totalLength;
    const f = sampleAt(s);
    const coinSide = Math.abs(f.kappa) > 0.008 ? Math.sign(f.kappa) : (o % 2 === 0 ? 1 : -1);
    const obsLane = -coinSide * roadHalfWidth * (0.28 + (o % 2) * 0.26);
    obstacles.push({ id: o, s: wrapS(s), d: obsLane });
  }

  return {
    totalLength,
    roadHalfWidth,
    samples,
    coins,
    boostPads,
    obstacles,
    bounds: { minX, maxX, minZ, maxZ },
    minimapPts,
    wrapS,
    sampleAt,
    toWorld
  };
}
