import { VEHICLES, CHARACTERS } from "../data/registries.js";

const RIVAL_ROSTER = [
  { name: "霹雳红冠", vehicleId: "retro", charId: "rooster", baseSkill: 0.99, laneBias: -2.6 },
  { name: "金羽狂徒", vehicleId: "scrambler", charId: "pheasant", baseSkill: 1.04, laneBias: 0.0 },
  { name: "暗影忍者", vehicleId: "superbike", charId: "ninja", baseSkill: 1.09, laneBias: 2.6 }
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class RaceSimulation {
  constructor(track, stats) {
    this.track = track;
    this.stats = stats;
    this.totalLaps = track.def.laps;
    this.phase = "COUNTDOWN";
    this.countdownTimer = 2.8;
    this.elapsedMs = 0;

    // Player physics state
    this.player = {
      id: "player",
      isPlayer: true,
      vehicleId: stats.vehicleId,
      charId: stats.charId,
      s: 4.0,
      d: 0,
      lap: 0,
      totalProgress: 4.0,
      speedKmh: 0,
      lateralVel: 0,
      yaw: 0,
      slipAngle: 0,
      hopY: 0,
      hopVel: 0,
      headingOffset: 0,
      leanAngle: 0,
      wheelSpin: 0,
      drifting: false,
      driftDir: 0,
      driftCharge: 0,
      driftTier: 0,
      driftMeters: 0,
      boostTimer: 0,
      boostStrength: 0,
      cloacaCharge: 0.15,
      wasCharging: false,
      nitro: 0.30,
      nitroActive: false,
      nitroPeakBonus: 0,
      wallHitCd: 0,
      hitStunTimer: 0,
      finishTimeMs: null
    };

    // Spawn 3 AI rivals staggered cleanly ahead/beside player
    this.rivals = RIVAL_ROSTER.map((cfg, idx) => ({
      id: `rival_${idx}`,
      isPlayer: false,
      name: cfg.name,
      vehicleId: VEHICLES.some(v => v.id === cfg.vehicleId) ? cfg.vehicleId : VEHICLES[0].id,
      charId: CHARACTERS.some(c => c.id === cfg.charId) ? cfg.charId : CHARACTERS[0].id,
      baseSkill: cfg.baseSkill,
      laneBias: cfg.laneBias,
      s: 7.5 + idx * 3.0,
      d: cfg.laneBias,
      lap: 0,
      totalProgress: 7.5 + idx * 3.0,
      speedKmh: 0,
      headingOffset: 0,
      leanAngle: 0,
      wheelSpin: 0,
      drifting: false,
      driftTier: 0,
      boostTimer: 0,
      hitStunTimer: 0,
      finishTimeMs: null
    }));

    // Track collectibles & obstacle states (respawn cleanly each player lap)
    this.coins = track.spline.coins.map(c => ({ ...c, collectedLap: -1 }));
    this.obstacles = (track.spline.obstacles || []).map(o => ({ ...o, hitLap: -1 }));
    this.boostPads = track.spline.boostPads;
    this.padCooldowns = new Map();
    this.bumpCooldowns = new Map();
    this.projectiles = [];

    // Telemetry & reward accumulators
    this.coinsCollected = 0;
    this.driftCoins = 0;
    this.hitCoins = 0;
    this.rivalHits = 0;
    this.rank = 4;
    this.bulletTime = 0;
    this.lastProjectile = null;
    this.events = [];
  }

  pushEvent(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  consumeEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  _updateLapAdvance(racer, prevS, newS) {
    const L = this.track.spline.totalLength;
    if (prevS > L * 0.75 && newS < L * 0.25) {
      racer.lap += 1;
      if (racer.isPlayer) {
        this.pushEvent("lap", { lap: racer.lap + 1, totalLaps: this.totalLaps });
      }
      if (racer.lap >= this.totalLaps && racer.finishTimeMs === null) {
        racer.finishTimeMs = this.elapsedMs;
      }
    } else if (prevS < L * 0.25 && newS > L * 0.75) {
      racer.lap = Math.max(0, racer.lap - 1);
    }
    racer.totalProgress = racer.lap * L + racer.s;
  }

  _fireCloaca(charge, allowSlowMo) {
    const p = this.player;
    const isRedEgg = charge >= 0.72;
    const isPoop = !isRedEgg;
    const kind = isRedEgg ? "redegg" : "poop";

    // Projectile starts right behind player cloaca and fires backward toward chasing rivals / targets OR flies forward as explosive payload?
    // Make ejected egg/poop launch BACKWARD at chasing AI behind OR arc dramatically across lane while giving instant forward nitro boost!
    const worldStart = this.track.spline.toWorld(p.s - 0.7, p.d, 0.92);
    const frame = worldStart.frame;
    const speedMps = p.speedKmh / 3.6;
    // Launch relative to bike's forward speed so projectile stays visually framed behind cloaca
    const projForwardSpeed = speedMps * 0.55 - (isRedEgg ? 7.5 : 5.5);
    const proj = {
      id: Math.random(),
      kind,
      s: this.track.spline.wrapS(p.s - 0.7),
      d: p.d,
      y: 0.95,
      vy: isRedEgg ? 3.8 : 3.0,
      vs: projForwardSpeed,
      vd: -p.lateralVel * 0.2,
      life: 4.0,
      mesh: null,
      pos: { x: worldStart.x, y: 0.95, z: worldStart.z },
      tang: frame.tangent
    };
    this.projectiles.push(proj);
    this.lastProjectile = proj;

    const boostMult = this.stats.nitroPowerMult * this.stats.boostDurationMult;
    p.boostTimer = Math.max(p.boostTimer, (isRedEgg ? 1.85 : 1.05) * boostMult);
    p.boostStrength = Math.max(p.boostStrength, isRedEgg ? this.stats.boostCapAdd : this.stats.boostCapAdd * 0.65);
    p.nitro = Math.min(1.0, p.nitro + (isRedEgg ? 0.40 : 0.24));

    if (allowSlowMo) {
      this.bulletTime = isRedEgg ? 0.92 : 0.72;
    }

    // Immediate tactical shockwave check against nearby rivals behind OR close ahead (satisfying collision!)
    const hitRadius = this.stats.cloacaHitRadius + (isRedEgg ? 1.15 : 0.25);
    for (const r of this.rivals) {
      const ds = this.signedTrackDelta(p.s, r.s);
      if (Math.abs(ds) < hitRadius * 2.2 && Math.abs(r.d - p.d) < hitRadius && r.hitStunTimer <= 0) {
        this._hitRival(r, isRedEgg);
      }
    }

    this.pushEvent("eject", { kind, charge, slowMo: allowSlowMo });
  }

  _hitRival(rival, isRedEgg) {
    rival.hitStunTimer = isRedEgg ? 1.6 : 1.15;
    rival.speedKmh *= 0.45;
    this.rivalHits += 1;
    const bounty = Math.round((this.stats.cloacaHitBounty + (isRedEgg ? 25 : 0)) * this.stats.coinValueMult);
    this.hitCoins += bounty;
    this.pushEvent("hit_rival", { name: rival.name, bounty, isRedEgg });
  }

  signedTrackDelta(fromS, toS) {
    const L = this.track.spline.totalLength;
    let delta = (toS - fromS) % L;
    if (delta > L * 0.5) delta -= L;
    if (delta < -L * 0.5) delta += L;
    return delta;
  }

  step(rawDt, input, allowSlowMo) {
    const inSlowMo = this.bulletTime > 0;
    if (inSlowMo) this.bulletTime = Math.max(0, this.bulletTime - rawDt);
    const timeScale = this.bulletTime > 0
      ? (this.bulletTime < 0.22 ? lerp(1.0, 0.22, this.bulletTime / 0.22) : 0.22)
      : 1.0;
    const dt = rawDt * timeScale;

    if (this.phase === "COUNTDOWN") {
      const prevSec = Math.ceil(this.countdownTimer);
      this.countdownTimer -= rawDt;
      const newSec = Math.ceil(this.countdownTimer);
      if (newSec !== prevSec && newSec >= 0) {
        this.pushEvent("countdown", { sec: newSec });
      }
      if (this.countdownTimer <= 0) {
        this.phase = "RACING";
        this.pushEvent("go");
      }
      return { dt, rawDt, timeScale };
    }

    if (this.phase !== "RACING") {
      return { dt, rawDt, timeScale };
    }

    this.elapsedMs += dt * 1000;
    const p = this.player;
    const st = this.stats;
    const spline = this.track.spline;
    const halfW = spline.roadHalfWidth - 0.65;
    const curFrame = spline.sampleAt(p.s);

    // 1. Speed, Auto-Throttle, Turbo Boost & Fart-Diarrhea Nitro
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    else p.boostStrength = 0;

    const wantsNitro = Boolean(input.nitro || input.nitroQueued);
    input.nitroQueued = false;
    if (wantsNitro && !p.nitroActive && p.nitro >= 0.15 && !input.brake) {
      p.nitroActive = true;
      p.nitroPeakBonus = p.nitro >= 0.92 ? 44 : 35;
      this.pushEvent("nitro_start", { full: p.nitro >= 0.92 });
    }
    if (p.nitroActive) {
      p.nitro -= dt * (0.33 / st.boostDurationMult);
      if (p.nitro <= 0 || input.brake) {
        p.nitro = Math.max(0, p.nitro);
        p.nitroActive = false;
        p.nitroPeakBonus = 0;
        this.pushEvent("nitro_end");
      }
    }

    const nitroAdd = p.nitroActive ? (p.nitroPeakBonus + st.boostCapAdd * 0.35) : 0;
    const activeExtra = Math.max(p.boostTimer > 0 ? p.boostStrength : 0, nitroAdd);
    const targetMax = st.topSpeed + activeExtra;
    if (input.brake) {
      p.speedKmh = Math.max(18, p.speedKmh - 72 * dt);
    } else {
      // Auto-accelerate active by default for simplified gameplay!
      const boostAccel = p.nitroActive ? st.accel * 2.45 : (p.boostTimer > 0 ? st.accel * 1.85 : st.accel);
      const throttleMult = input.throttle ? 1.12 : 1.0;
      if (p.speedKmh < targetMax) {
        p.speedKmh = Math.min(targetMax, p.speedKmh + boostAccel * throttleMult * dt);
      } else {
        p.speedKmh = lerp(p.speedKmh, targetMax, 2.2 * dt);
      }
    }

    // 2. True Heading-Angle Steering & Tactile Counter-Steer Drift Physics (Zero Rail Auto-Turn!)
    if (p.wallHitCd > 0) p.wallHitCd = Math.max(0, p.wallHitCd - dt);
    const steerInput = (input.steerRight ? 1 : 0) - (input.steerLeft ? 1 : 0);
    const canStartDrift = steerInput !== 0 || Math.abs(curFrame.kappa) > 0.004 || p.drifting;
    const canDrift = p.speedKmh > 26 && input.drift && canStartDrift;

    if (canDrift && !p.drifting) {
      p.drifting = true;
      p.driftDir = steerInput !== 0 ? Math.sign(steerInput) : Math.sign(curFrame.kappa);
      p.driftCharge = 0;
      p.driftTier = 0;
      p.hopVel = 2.65;
      this.pushEvent("drift_hop");
    } else if ((!input.drift || p.speedKmh < 18) && p.drifting) {
      // Release drift -> fire Mini/Super/Ultra Turbo!
      if (p.driftTier > 0) {
        const tierDurs = [0, 0.9, 1.45, 2.15];
        const tierBoosts = [0, 0.55, 0.82, 1.05];
        p.boostTimer = Math.max(p.boostTimer, tierDurs[p.driftTier] * st.boostDurationMult);
        p.boostStrength = Math.max(p.boostStrength, st.boostCapAdd * tierBoosts[p.driftTier]);
        p.speedKmh = Math.min(st.topSpeed + p.boostStrength, p.speedKmh + 8 + p.driftTier * 5);
        const bonusCoins = p.driftTier * 12;
        const nitroBonus = [0, 0.14, 0.24, 0.36][p.driftTier];
        p.nitro = Math.min(1.0, p.nitro + nitroBonus);
        this.driftCoins += bonusCoins;
        this.pushEvent("drift_boost", { tier: p.driftTier, bonusCoins });
      }
      p.drifting = false;
      p.driftDir = 0;
      p.driftCharge = 0;
      p.driftTier = 0;
    }

    // Drift entry hop suspension arc
    if (p.hopY > 0 || p.hopVel > 0) {
      p.hopY += p.hopVel * dt;
      p.hopVel -= 20 * dt;
      if (p.hopY <= 0) {
        p.hopY = 0;
        p.hopVel = 0;
      }
    }

    const speedMps = p.speedKmh / 3.6;
    // Curvature pushes heading wide if player stops steering (eliminates fake rail auto-turn!)
    p.yaw -= curFrame.kappa * speedMps * dt;

    if (p.drifting) {
      let modRate = 0;
      let chargeMult = 1.0;
      if (steerInput === p.driftDir) {
        modRate = 0.72;
        chargeMult = 1.45;
      } else if (steerInput === -p.driftDir) {
        modRate = -0.88; // Counter-steer widens drift line!
        chargeMult = 0.65;
      }
      const baseCarve = p.driftDir * (0.98 + st.handling * 0.16);
      p.yaw += (baseCarve + modRate) * dt;
      p.driftCharge += dt * st.driftChargeRate * chargeMult;
      const oldTier = p.driftTier;
      if (p.driftCharge >= 2.05) p.driftTier = 3;
      else if (p.driftCharge >= 1.18) p.driftTier = 2;
      else if (p.driftCharge >= 0.48) p.driftTier = 1;
      if (p.driftTier > oldTier) {
        this.pushEvent("drift_tier", { tier: p.driftTier });
      }
      p.driftMeters += speedMps * dt;
      p.cloacaCharge = Math.min(1.0, p.cloacaCharge + dt * 0.12 * st.cloacaChargeMult);
      p.nitro = Math.min(1.0, p.nitro + dt * 0.24 * st.driftChargeRate);
    } else {
      const highSpeedUndersteer = 1 - Math.min(0.24, Math.max(0, (p.speedKmh - 85) / 180));
      const gripTurnRate = (1.24 + st.handling * 0.24) * highSpeedUndersteer;
      p.yaw += steerInput * gripTurnRate * dt;
      // Gentle self-centering only on straightaways when hands off steering
      if (steerInput === 0 && Math.abs(curFrame.kappa) < 0.004) {
        p.yaw *= Math.exp(-1.2 * dt);
      }
    }

    p.yaw = Math.max(-0.88, Math.min(0.88, p.yaw));
    const vForward = speedMps * Math.cos(p.yaw);
    const slideLateral = p.drifting ? -p.driftDir * speedMps * 0.10 : 0;
    p.lateralVel = speedMps * Math.sin(p.yaw) + slideLateral;

    const prevS = p.s;
    p.s = spline.wrapS(p.s + Math.max(2, vForward) * dt);
    p.d += p.lateralVel * dt;

    // Guardrail Wall Collision Bounce + Speed Loss + Event
    if (p.d > halfW || p.d < -halfW) {
      const clampedSide = p.d > halfW ? 1 : -1;
      const impactSin = Math.abs(Math.sin(p.yaw));
      p.d = clampedSide * halfW;
      if ((clampedSide > 0 && p.yaw > 0) || (clampedSide < 0 && p.yaw < 0)) {
        p.yaw = -p.yaw * 0.35;
      }
      if (impactSin > 0.08 && p.wallHitCd <= 0) {
        p.wallHitCd = 0.35;
        p.speedKmh = Math.max(24, p.speedKmh * (1 - 0.10 - impactSin * 0.24));
        this.pushEvent("wall_hit", { severity: impactSin, side: clampedSide });
      }
    }

    p.slipAngle = lerp(p.slipAngle, p.drifting ? p.driftDir * 0.28 : 0, Math.min(1, 10 * dt));
    p.headingOffset = p.yaw + p.slipAngle;
    p.leanAngle = lerp(
      p.leanAngle,
      -(steerInput * 0.26 + (p.drifting ? p.driftDir * 0.30 : p.yaw * 0.32)),
      Math.min(1, 10 * dt)
    );
    p.wheelSpin += (speedMps * dt) / 0.235;
    this._updateLapAdvance(p, prevS, p.s);

    // 3. Cloaca Active Charging + Ejection ([Q] / #btnPoop)
    if (input.poop) {
      input.poopSeen = false;
      input.poopQuickTap = false;
      if (!p.wasCharging) {
        p.wasCharging = true;
        p.cloacaCharge = Math.max(p.cloacaCharge, 0.28);
      }
      p.cloacaCharge = Math.min(1.0, p.cloacaCharge + rawDt * 0.68 * st.cloacaChargeMult);
    } else if (p.wasCharging) {
      p.wasCharging = false;
      input.poopQuickTap = false;
      if (p.cloacaCharge >= 0.2) {
        const firedCharge = p.cloacaCharge;
        p.cloacaCharge = 0;
        this._fireCloaca(firedCharge, allowSlowMo);
      }
    } else if (input.poopQuickTap) {
      input.poopQuickTap = false;
      const firedCharge = Math.max(p.cloacaCharge, 0.28);
      p.cloacaCharge = 0;
      this._fireCloaca(firedCharge, allowSlowMo);
    }

    // 4. Collectibles: Gold Coins & Boost Pads
    for (const coin of this.coins) {
      if (coin.collectedLap === p.lap) continue;
      const ds = this.signedTrackDelta(p.s, coin.s);
      if (Math.abs(ds) < st.coinMagnetRadius && Math.abs(p.d - coin.d) < st.coinMagnetRadius) {
        coin.collectedLap = p.lap;
        const val = Math.round(12 * st.coinValueMult);
        this.coinsCollected += val;
        p.cloacaCharge = Math.min(1.0, p.cloacaCharge + 0.08 * st.cloacaChargeMult);
        p.nitro = Math.min(1.0, p.nitro + 0.03);
        this.pushEvent("coin", { val, id: coin.id });
      }
    }
    for (const pad of this.boostPads) {
      const lastHit = this.padCooldowns.get(pad.id) || -99;
      if (this.elapsedMs - lastHit < 1500) continue;
      const ds = this.signedTrackDelta(p.s, pad.s);
      if (Math.abs(ds) < 3.4 && Math.abs(p.d - pad.d) < 2.2) {
        this.padCooldowns.set(pad.id, this.elapsedMs);
        p.boostTimer = Math.max(p.boostTimer, 1.35 * st.boostDurationMult);
        p.boostStrength = Math.max(p.boostStrength, st.boostCapAdd * 0.9);
        p.speedKmh = Math.min(st.topSpeed + p.boostStrength, p.speedKmh + 14);
        this.pushEvent("pad_boost");
      }
    }

    // Track Hazard Cone Collisions
    for (const obs of this.obstacles) {
      if (obs.hitLap === p.lap) continue;
      const ds = this.signedTrackDelta(p.s, obs.s);
      if (Math.abs(ds) < 1.65 && Math.abs(p.d - obs.d) < 1.15) {
        obs.hitLap = p.lap;
        const smashing = p.nitroActive || p.boostTimer > 0;
        const flyDir = p.d >= obs.d ? -1 : 1;
        if (smashing) {
          this.coinsCollected += 15;
          this.pushEvent("obstacle_hit", { id: obs.id, smashed: true, bonus: 15, flyDir });
        } else {
          p.speedKmh = Math.max(24, p.speedKmh * 0.80);
          p.yaw = Math.max(-0.88, Math.min(0.88, p.yaw + (p.d >= obs.d ? 0.16 : -0.16)));
          this.pushEvent("obstacle_hit", { id: obs.id, smashed: false, bonus: 0, flyDir });
        }
      }
    }

    // 5. Stronger Competitive AI Rivals + Visual Drifting + Racer Collisions
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (r.hitStunTimer > 0) r.hitStunTimer = Math.max(0, r.hitStunTimer - dt);
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);

      const rFrame = spline.sampleAt(r.s);
      for (const pad of this.boostPads) {
        const dsPad = this.signedTrackDelta(r.s, pad.s);
        if (Math.abs(dsPad) < 3.0 && Math.abs(r.d - pad.d) < 2.2) {
          r.boostTimer = Math.max(r.boostTimer, 1.15);
        }
      }

      const gap = p.totalProgress - r.totalProgress;
      const rubber = gap > 24 ? Math.min(16, (gap - 24) * 0.35) : (gap < -35 ? Math.max(-6, (gap + 35) * 0.15) : 0);
      const sharpBend = Math.abs(rFrame.kappa) > 0.011;
      r.drifting = sharpBend && r.speedKmh > 62 && r.hitStunTimer <= 0;
      r.driftTier = r.drifting ? 2 : 0;

      const cornerSlow = Math.min(12, Math.abs(rFrame.kappa) * 320);
      const baseTarget = st.topSpeed * r.baseSkill + rubber - cornerSlow + (r.boostTimer > 0 ? 22 : 0);
      const targetR = r.hitStunTimer > 0 ? 36 : Math.max(54, Math.min(st.topSpeed + 28, baseTarget));
      r.speedKmh = lerp(r.speedKmh, targetR, 3.0 * dt);

      // Apex-hugging racing line into turns
      const apexLine = sharpBend ? Math.sign(rFrame.kappa) * (halfW * 0.42) : r.laneBias * Math.cos(this.elapsedMs * 0.00055 + i * 1.9);
      const prevD = r.d;
      r.d = lerp(r.d, Math.max(-halfW + 0.7, Math.min(halfW - 0.7, apexLine)), 2.4 * dt);
      const latD = (r.d - prevD) / Math.max(0.001, dt);
      const targetHeading = (r.drifting ? Math.sign(rFrame.kappa) * 0.24 : 0) + Math.max(-0.22, Math.min(0.22, latD * 0.025));
      r.headingOffset = lerp(r.headingOffset, targetHeading, 6 * dt);
      r.leanAngle = lerp(r.leanAngle, -rFrame.kappa * r.speedKmh * 0.095 - latD * 0.03, 6 * dt);

      const rPrevS = r.s;
      const rSpeedMps = r.speedKmh / 3.6;
      r.s = spline.wrapS(r.s + rSpeedMps * dt);
      r.wheelSpin += (rSpeedMps * dt) / 0.235;
      this._updateLapAdvance(r, rPrevS, r.s);

      // Fart-Nitro trailing jetstream stun
      const dsP = this.signedTrackDelta(p.s, r.s);
      if (p.nitroActive && r.hitStunTimer <= 0 && dsP < -0.4 && dsP > -9.5 && Math.abs(r.d - p.d) < 2.35) {
        r.hitStunTimer = 1.3;
        r.speedKmh *= 0.45;
        this.rivalHits += 1;
        const bounty = Math.round(35 * st.coinValueMult);
        this.hitCoins += bounty;
        this.pushEvent("nitro_hit_rival", { name: r.name, bounty });
      }

      // Physical Player <-> AI Racer Collision Impulse
      if (Math.abs(dsP) < 2.15 && Math.abs(p.d - r.d) < 1.18) {
        const pairKey = `p_${r.id}`;
        const lastBump = this.bumpCooldowns.get(pairKey) || -999;
        const pushDir = p.d >= r.d ? 1 : -1;
        p.d = Math.max(-halfW, Math.min(halfW, p.d + pushDir * 0.42));
        r.d = Math.max(-halfW, Math.min(halfW, r.d - pushDir * 0.42));

        if (this.elapsedMs - lastBump > 380) {
          this.bumpCooldowns.set(pairKey, this.elapsedMs);
          if ((p.nitroActive || p.boostTimer > 0) && r.hitStunTimer <= 0) {
            r.hitStunTimer = 1.25;
            r.speedKmh *= 0.48;
            r.d = Math.max(-halfW, Math.min(halfW, r.d - pushDir * 1.4));
            this.rivalHits += 1;
            const bounty = Math.round(30 * st.coinValueMult);
            this.hitCoins += bounty;
            this.pushEvent("ram_rival", { name: r.name, bounty });
          } else {
            p.yaw = Math.max(-0.88, Math.min(0.88, p.yaw + pushDir * 0.14));
            p.speedKmh = Math.max(28, p.speedKmh * 0.92);
            r.speedKmh = Math.max(28, r.speedKmh * 0.92);
            this.pushEvent("bump_rival", { name: r.name });
          }
        }
      }
    }

    // AI <-> AI soft lateral separation
    for (let i = 0; i < this.rivals.length; i++) {
      for (let j = i + 1; j < this.rivals.length; j++) {
        const a = this.rivals[i];
        const b = this.rivals[j];
        const ds = this.signedTrackDelta(a.s, b.s);
        if (Math.abs(ds) < 2.0 && Math.abs(a.d - b.d) < 1.1) {
          const push = a.d >= b.d ? 1 : -1;
          a.d = Math.max(-halfW, Math.min(halfW, a.d + push * 2.4 * dt));
          b.d = Math.max(-halfW, Math.min(halfW, b.d - push * 2.4 * dt));
        }
      }
    }

    // 6. Active Ejected Cloaca Projectiles along spline space
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      pr.vy -= 14.5 * dt;
      pr.s = spline.wrapS(pr.s + pr.vs * dt);
      pr.d += pr.vd * dt;
      pr.y += pr.vy * dt;
      if (pr.y < 0.16) {
        pr.y = 0.16;
        pr.vy = Math.abs(pr.vy) * 0.56;
      }
      const wPos = spline.toWorld(pr.s, pr.d, pr.y);
      pr.pos = { x: wPos.x, y: wPos.y, z: wPos.z };
      pr.tang = wPos.frame.tangent;

      for (const r of this.rivals) {
        if (r.hitStunTimer > 0) continue;
        const ds = this.signedTrackDelta(pr.s, r.s);
        if (Math.abs(ds) < this.stats.cloacaHitRadius * 1.4 && Math.abs(r.d - pr.d) < this.stats.cloacaHitRadius) {
          this._hitRival(r, pr.kind === "redegg");
        }
      }
    }

    // 7. Compute Player Live Rank (1..4) and Check Race Finish
    let rank = 1;
    for (const r of this.rivals) {
      if (r.totalProgress > p.totalProgress) rank += 1;
    }
    this.rank = rank;

    if (p.finishTimeMs !== null) {
      this.phase = "FINISHED";
      this.bulletTime = 0;
      this.pushEvent("finish", {
        rank: this.rank,
        totalTimeMs: p.finishTimeMs,
        coinsCollected: this.coinsCollected,
        driftCoins: this.driftCoins,
        hitCoins: this.hitCoins,
        driftMeters: p.driftMeters,
        rivalHits: this.rivalHits
      });
    }

    return { dt, rawDt, timeScale };
  }
}
