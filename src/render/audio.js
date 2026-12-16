/**
 * Procedural Web Audio sound engine for vehicles, 3-tier drifts, coins, cloaca blast & countdown.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.oscA = null;
    this.oscB = null;
    this.motorGain = null;
    this.driftNoise = null;
    this.driftGain = null;
    this.fartOsc = null;
    this.fartLfo = null;
    this.fartGain = null;
    this.splatterGain = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) {
      if (this.motorGain && this.ctx) {
        this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
      if (this.driftGain && this.ctx) {
        this.driftGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      if (this.fartGain && this.ctx) {
        this.fartGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      if (this.splatterGain && this.ctx) {
        this.splatterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      return;
    }
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (!this.oscA) {
      this.oscA = ctx.createOscillator();
      this.oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 680;
      this.motorGain = ctx.createGain();
      this.motorGain.gain.value = 0;
      this.oscA.type = "sawtooth";
      this.oscB.type = "triangle";
      this.oscA.connect(filter);
      this.oscB.connect(filter);
      filter.connect(this.motorGain);
      this.motorGain.connect(ctx.destination);
      this.oscA.start();
      this.oscB.start();

      // Filtered white noise for drift tire screech
      const bufSize = ctx.sampleRate;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1850;
      bp.Q.value = 4.2;
      this.driftGain = ctx.createGain();
      this.driftGain.gain.value = 0;
      src.connect(bp);
      bp.connect(this.driftGain);
      this.driftGain.connect(ctx.destination);

      // Comical fluttering fart buzz + wet diarrhea splatter voice
      this.fartOsc = ctx.createOscillator();
      this.fartOsc.type = "sawtooth";
      this.fartOsc.frequency.value = 76;
      const fartFilter = ctx.createBiquadFilter();
      fartFilter.type = "lowpass";
      fartFilter.frequency.value = 340;
      this.fartLfo = ctx.createOscillator();
      this.fartLfo.frequency.value = 26;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 22;
      this.fartLfo.connect(lfoDepth);
      lfoDepth.connect(this.fartOsc.frequency);
      this.fartGain = ctx.createGain();
      this.fartGain.gain.value = 0;
      this.fartOsc.connect(fartFilter);
      fartFilter.connect(this.fartGain);
      this.fartGain.connect(ctx.destination);
      this.fartOsc.start();
      this.fartLfo.start();

      const splatFilter = ctx.createBiquadFilter();
      splatFilter.type = "bandpass";
      splatFilter.frequency.value = 620;
      splatFilter.Q.value = 1.8;
      this.splatterGain = ctx.createGain();
      this.splatterGain.gain.value = 0;
      src.connect(splatFilter);
      splatFilter.connect(this.splatterGain);
      this.splatterGain.connect(ctx.destination);

      src.start();
    }
  }

  updateMotor(speedRatio, drifting, boostActive, vehicleId, nitroActive = false) {
    if (!this.enabled || !this.ctx || !this.motorGain) return;
    const t = this.ctx.currentTime;
    const baseHz = vehicleId === "superbike" ? 88 : (vehicleId === "tron" ? 132 : 70);
    const pitch = baseHz + speedRatio * (vehicleId === "superbike" ? 210 : 165) + (boostActive ? 55 : 0) + (nitroActive ? 45 : 0);
    this.oscA.frequency.setTargetAtTime(pitch, t, 0.05);
    this.oscB.frequency.setTargetAtTime(pitch * 1.5, t, 0.05);
    this.motorGain.gain.setTargetAtTime(0.018 + speedRatio * 0.032, t, 0.08);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.035 : 0.0, t, 0.04);
    if (this.fartGain && this.splatterGain) {
      this.fartGain.gain.setTargetAtTime(nitroActive ? 0.08 : 0.0, t, 0.03);
      this.splatterGain.gain.setTargetAtTime(nitroActive ? 0.045 : 0.0, t, 0.03);
    }
  }

  playNitroStart() {
    this._tone(110, 62, 0.28, "sawtooth", 0.11);
    setTimeout(() => this._tone(240, 720, 0.22, "triangle", 0.07), 80);
  }

  playDriftHop() {
    this._tone(340, 560, 0.09, "triangle", 0.055);
  }

  playCollision(heavy = false) {
    this._tone(heavy ? 145 : 210, 48, heavy ? 0.24 : 0.14, "sawtooth", heavy ? 0.11 : 0.075);
  }

  _tone(freqStart, freqEnd, dur, type = "sine", vol = 0.07) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freqStart, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  playCoin() {
    this._tone(980, 1480, 0.14, "triangle", 0.06);
  }

  playDriftTier(tier) {
    const f = 420 + tier * 180;
    this._tone(f, f * 1.35, 0.16, "sine", 0.07);
  }

  playBoost() {
    this._tone(240, 880, 0.32, "sawtooth", 0.065);
  }

  playEject(isRedEgg) {
    this._tone(isRedEgg ? 210 : 170, isRedEgg ? 920 : 380, isRedEgg ? 0.28 : 0.18, "triangle", 0.09);
  }

  playCountdown(go = false) {
    this._tone(go ? 880 : 440, go ? 1120 : 440, go ? 0.34 : 0.16, "triangle", 0.075);
  }

  playFinish(rank) {
    const notes = rank === 1 ? [523, 659, 784, 1046] : [440, 523, 659];
    notes.forEach((f, idx) => {
      setTimeout(() => this._tone(f, f, 0.22, "triangle", 0.075), idx * 95);
    });
  }
}
