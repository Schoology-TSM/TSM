// All sounds are synthesised with WebAudio so the game ships with no audio files.

const SHOT_PROFILES = {
  ar: { band: 1300, q: 0.9, decay: 0.13, thump: 95, thumpGain: 0.9, crack: 0.5, tail: 0.25 },
  smg: { band: 1900, q: 1.1, decay: 0.08, thump: 120, thumpGain: 0.6, crack: 0.45, tail: 0.15 },
  shotgun: { band: 700, q: 0.5, decay: 0.32, thump: 60, thumpGain: 1.3, crack: 0.7, tail: 0.45 },
  sniper: { band: 1000, q: 0.6, decay: 0.45, thump: 55, thumpGain: 1.4, crack: 0.9, tail: 0.8 },
  semisniper: { band: 1150, q: 0.7, decay: 0.3, thump: 70, thumpGain: 1.1, crack: 0.8, tail: 0.5 },
};

export class GameAudio {
  constructor(profile) {
    this.profile = profile;
    this.ctx = null;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.ambient = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.connect(this.master);
      this.weather = this.ctx.createGain();
      this.weather.connect(this.master);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  applyVolume() {
    if (!this.ctx) return;
    const s = this.profile.settings;
    this.master.gain.value = s.masterVolume;
    this.sfx.gain.value = s.sfxVolume;
    this.weather.gain.value = s.weatherVolume;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setListener(x, y, z, yaw) {
    this.listener.x = x;
    this.listener.y = y;
    this.listener.z = z;
    this.listener.yaw = yaw;
  }

  // Returns a node to connect sources into, panned/attenuated for a world position.
  spatial(pos, range = 60) {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    if (!pos) {
      gain.gain.value = 1;
      pan.pan.value = 0;
      filter.frequency.value = 20000;
    } else {
      const l = this.listener;
      const dx = pos.x - l.x;
      const dz = pos.z - l.z;
      const dist = Math.hypot(dx, pos.y - l.y, dz);
      gain.gain.value = Math.max(0, 1 / (1 + (dist / (range * 0.18)) ** 1.4));
      // camera forward is (-sin yaw, -cos yaw); right is (cos yaw, -sin yaw)
      const rx = Math.cos(l.yaw);
      const rz = -Math.sin(l.yaw);
      const side = dist > 0.01 ? (dx * rx + dz * rz) / Math.hypot(dx, dz) : 0;
      pan.pan.value = Math.max(-1, Math.min(1, side * 0.85));
      filter.frequency.value = Math.max(900, 18000 / (1 + dist / 12));
    }
    filter.connect(pan);
    pan.connect(gain);
    gain.connect(this.sfx);
    return filter;
  }

  noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.loopStart = Math.random();
    return src;
  }

  env(node, t, peak, attack, decay) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  shot(weaponId, pos = null, local = false) {
    if (!this.ready) return;
    const p = SHOT_PROFILES[weaponId] || SHOT_PROFILES.ar;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = this.spatial(pos, weaponId === 'sniper' ? 140 : 80);
    const vol = local ? 0.55 : 0.8;

    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = p.band * (0.92 + Math.random() * 0.16);
    bp.Q.value = p.q;
    const g = ctx.createGain();
    this.env(g, t, vol, 0.002, p.decay);
    n.connect(bp).connect(g).connect(out);
    n.start(t, Math.random());
    n.stop(t + p.decay + 0.05);

    const crack = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const cg = ctx.createGain();
    this.env(cg, t, vol * p.crack, 0.001, 0.035);
    crack.connect(hp).connect(cg).connect(out);
    crack.start(t, Math.random());
    crack.stop(t + 0.06);

    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(p.thump * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(p.thump * 0.5, t + 0.12);
    const og = ctx.createGain();
    this.env(og, t, vol * p.thumpGain * 0.8, 0.002, 0.14);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + 0.2);

    // echo tail
    const tail = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const tg = ctx.createGain();
    this.env(tg, t + 0.03, vol * 0.18 * p.tail, 0.03, p.tail);
    tail.connect(lp).connect(tg).connect(out);
    tail.start(t + 0.03, Math.random());
    tail.stop(t + p.tail + 0.2);
  }

  tone(freq, dur, type = 'sine', vol = 0.3, delay = 0, slideTo = null, pos = null) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    this.env(g, t, vol, 0.004, dur);
    o.connect(g).connect(this.spatial(pos));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst(freq, dur, vol = 0.3, delay = 0, type = 'bandpass', q = 1, pos = null) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, vol, 0.003, dur);
    n.connect(f).connect(g).connect(this.spatial(pos));
    n.start(t, Math.random());
    n.stop(t + dur + 0.05);
  }

  hitmarker(headshot = false) {
    if (!this.profile.settings.hitmarkerSound) return;
    if (headshot) {
      this.tone(1850, 0.16, 'sine', 0.22);
      this.tone(2780, 0.12, 'sine', 0.12);
    } else {
      this.tone(2300, 0.045, 'triangle', 0.2);
    }
  }

  kill(headshot = false) {
    this.tone(660, 0.08, 'square', 0.08);
    this.tone(990, 0.12, 'square', 0.08, 0.07);
    if (headshot) this.tone(1480, 0.14, 'square', 0.06, 0.14);
  }

  hurt() {
    this.tone(140, 0.12, 'sawtooth', 0.12, 0, 70);
  }

  reload(weaponId, duration) {
    if (weaponId === 'shotgun') {
      this.noiseBurst(2500, 0.05, 0.25, 0.1, 'highpass');
      this.noiseBurst(1800, 0.05, 0.25, duration * 0.45, 'bandpass', 3);
      this.noiseBurst(1800, 0.05, 0.25, duration * 0.62, 'bandpass', 3);
      this.noiseBurst(1200, 0.08, 0.3, duration * 0.88, 'bandpass', 2);
      return;
    }
    this.noiseBurst(1600, 0.06, 0.25, 0.12, 'bandpass', 3);
    this.noiseBurst(2200, 0.05, 0.3, duration * 0.55, 'bandpass', 4);
    this.noiseBurst(1300, 0.07, 0.3, duration * 0.82, 'bandpass', 2);
  }

  bolt() {
    this.noiseBurst(1500, 0.06, 0.22, 0.25, 'bandpass', 3);
    this.noiseBurst(2100, 0.05, 0.22, 0.45, 'bandpass', 3);
  }

  dryFire() {
    this.noiseBurst(3000, 0.03, 0.2, 0, 'highpass');
  }

  footstep(pos = null, surface = 'hard') {
    const f = surface === 'snow' ? 500 : surface === 'grass' ? 700 : 1100;
    this.noiseBurst(f * (0.85 + Math.random() * 0.3), 0.07, pos ? 0.25 : 0.12, 0, 'lowpass', 1, pos);
  }

  jump() {
    this.noiseBurst(500, 0.08, 0.08);
  }

  land() {
    this.noiseBurst(300, 0.12, 0.22, 0, 'lowpass');
  }

  slide() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.55);
    const g = ctx.createGain();
    this.env(g, t, 0.18, 0.02, 0.55);
    n.connect(f).connect(g).connect(this.spatial(null));
    n.start(t, Math.random());
    n.stop(t + 0.7);
  }

  uiHover() {
    this.tone(1200, 0.03, 'sine', 0.04);
  }

  uiClick() {
    this.tone(700, 0.05, 'triangle', 0.12);
    this.tone(1050, 0.05, 'triangle', 0.08, 0.03);
  }

  tick() {
    this.noiseBurst(4000, 0.02, 0.18, 0, 'highpass');
  }

  reward(rank = 1) {
    const notes = [523, 659, 784, 1047, 1319];
    for (let i = 0; i < 3 + rank; i++) this.tone(notes[i % notes.length] * (i >= 5 ? 2 : 1), 0.25, 'triangle', 0.12, i * 0.08);
  }

  capture(friendly = true) {
    const base = friendly ? 523 : 392;
    this.tone(base, 0.3, 'triangle', 0.12);
    this.tone(base * 1.25, 0.3, 'triangle', 0.1, 0.1);
    this.tone(base * 1.5, 0.4, 'triangle', 0.1, 0.2);
  }

  tag() {
    this.tone(1300, 0.06, 'square', 0.07);
    this.tone(1700, 0.08, 'square', 0.06, 0.05);
  }

  beep(high = false) {
    this.tone(high ? 1320 : 880, 0.12, 'square', 0.08);
  }

  setAmbient(kind) {
    if (!this.ctx) return;
    this.stopAmbient();
    if (!kind) return;
    const ctx = this.ctx;
    const n = this.noiseSource();
    const nodes = [n];
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(kind === 'hum' ? 0.12 : 0.35, ctx.currentTime + 2);
    if (kind === 'rain') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7000;
      n.connect(hp).connect(lp).connect(g);
      nodes.push(hp, lp);
    } else if (kind === 'wind') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 380;
      bp.Q.value = 0.7;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13;
      const lg = ctx.createGain();
      lg.gain.value = 220;
      lfo.connect(lg).connect(bp.frequency);
      lfo.start();
      n.connect(bp).connect(g);
      nodes.push(bp, lfo, lg);
    } else {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      const o = ctx.createOscillator();
      o.frequency.value = 55;
      const og = ctx.createGain();
      og.gain.value = 0.2;
      o.connect(og).connect(g);
      o.start();
      n.connect(lp).connect(g);
      nodes.push(lp, o, og);
    }
    g.connect(this.weather);
    n.start();
    this.ambient = { nodes, gain: g };
  }

  stopAmbient() {
    if (!this.ambient) return;
    const { nodes, gain } = this.ambient;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.5);
    setTimeout(() => {
      for (const node of nodes) {
        try {
          if (node.stop) node.stop();
          node.disconnect();
        } catch {
          // already stopped
        }
      }
      gain.disconnect();
    }, 600);
    this.ambient = null;
  }
}
