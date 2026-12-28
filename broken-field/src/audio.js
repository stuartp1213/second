// Everything but the crowd is made on the spot. The crowd is a few hundred synthetic
// voices, sung once by tools/crowd.mjs and kept in crowd-data.js.
import { CROWD, LOOP } from './crowd-data.js';
const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
export class Sound {
  constructor() { this.on = true; }
  unlock() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0;
      const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination); this.mix = comp;
      const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const bp = c.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(bp).connect(g).connect(this.out); s.start(); return { g, bp }; };
      this.air = loop('bandpass', 260, 0.6); this.wet = loop('bandpass', 3600, 0.4);
      this.fill();
    } catch { this.c = null; }
  }
  // Unpacking happens off to the side; until it is done the ground is simply quiet.
  async fill() {
    const c = this.c; this.stand = c.createGain(); this.stand.connect(this.out); this.say = {};
    await Promise.all(Object.entries(CROWD).map(async ([k, v]) => { this.say[k] = await new Promise((ok, no) => { const p = c.decodeAudioData(bytes(v), ok, no); p?.catch?.(() => {}); }).catch(() => null); }));
    // each loop runs twice, the second one fainter, out of step and a shade slower, so it never comes round the same
    const bed = (k) => { const g = c.createGain(); g.gain.value = 0; g.connect(this.stand); if (this.say[k]) for (const [rate, at, vol] of [[1, Math.random(), 1], [0.93, Math.random(), 0.35]]) { const s = c.createBufferSource(), q = c.createGain(); q.gain.value = vol; s.buffer = this.say[k]; s.loop = true; s.loopStart = 0.15; s.loopEnd = 0.15 + LOOP; s.playbackRate.value = rate; s.connect(q).connect(g); s.start(0, 0.15 + at * LOOP); } return g; };
    this.talk = bed('murmur'); this.yell = bed('cheer'); this.swell = 0.5; this.swellTo = 0.5; this.swellAt = 0;
  }
  // The same mix, for a recording.
  feed() { if (!this.c) return null; this.tape ||= (() => { const d = this.c.createMediaStreamDestination(); this.mix.connect(d); return d; })(); return this.tape.stream; }
  // One noise from the whole ground.
  all(k, vol, rate = 1, at = 0) { const c = this.c, b = this.say?.[k]; if (!b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol; s.connect(g).connect(this.out); s.start(c.currentTime + at); }
  // They catch their breath as the hit lands, and then you hear them.
  hush(dip = 0.25, back = 0.5) { if (!this.stand) return; const g = this.stand.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(dip, t, 0.03); g.setTargetAtTime(1, t + back, 0.35); }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.c.currentTime, 0.05); }
  suspend(s) { if (this.c) (s ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  hype(h) { // called every frame: how worked up they are, 0 to 1, and it comes in waves
    if (!this.talk) return; const t = this.c.currentTime; if (t > this.swellAt) { this.swellAt = t + 1.5 + Math.random() * 3; this.swellTo = Math.random(); } this.swell += (this.swellTo - this.swell) * 0.012;
    const w = 0.65 + 0.7 * this.swell; this.talk.gain.setTargetAtTime(0.5 * (1 - 0.45 * h) * (1.2 - 0.3 * this.swell), t, 0.4); this.yell.gain.setTargetAtTime((0.05 + 0.85 * h ** 1.3) * w, t, 0.35);
  }
  n(dur, f0, f1, vol, type = 'lowpass', q = 1, at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); }
  o(dur, f0, f1, vol, type = 'sine', at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(g).connect(this.out); s.start(t); s.stop(t + dur); }
  wind(k) { if (!this.c) return; const t = this.c.currentTime; this.air.g.gain.setTargetAtTime(k * k * 0.1, t, 0.12); this.air.bp.frequency.setTargetAtTime(260 + 420 * k, t, 0.12); }
  rain(k) { if (this.c) this.wet.g.gain.setTargetAtTime(k * 0.045, this.c.currentTime, 0.4); }
  thunder(at) { this.n(2.6, 260, 45, 0.9, 'lowpass', 0.7, at); this.n(0.5, 1400, 120, 0.35, 'lowpass', 0.8, at); this.n(3.4, 140, 38, 0.6, 'lowpass', 0.6, at + 0.5); }
  chaser(k, pan) { const c = this.c; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.09); g.gain.setValueAtTime(0.5 * k * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out); o.start(t); o.stop(t + 0.1); }
  puff() { this.n(0.35, 1500, 700, 0.22, 'bandpass', 1.4); this.n(0.4, 900, 420, 0.2, 'bandpass', 1.2, 0.32); }
  step(h) { this.n(0.07, h ? 700 : 500, 120, h ? 0.16 : 0.1); }
  splash() { this.n(0.16, 1800, 400, 0.14, 'bandpass'); }
  whoosh() { this.n(0.24, 500, 2600, 0.22, 'bandpass', 1.5); }
  slide() { this.n(0.6, 1400, 350, 0.3, 'bandpass', 0.8); }
  // time standing still: one slow heartbeat under everything
  still() { this.o(0.5, 78, 38, 0.8); this.o(0.4, 70, 36, 0.55, 'sine', 0.2); this.n(0.5, 2600, 200, 0.16, 'bandpass', 0.8); this.gasp(1); }
  // a defender barking the call
  shout() { for (const [at, f] of [[0, 190], [0.17, 230]]) { this.o(0.12, f, f * 0.8, 0.09, 'sawtooth', at); this.n(0.1, 1100, 700, 0.16, 'bandpass', 3, at); } }
  hit(v) { const k = Math.min(1, v / 9); this.o(0.22 + k * 0.2, 150, 38, 0.4 + 0.6 * k); this.n(0.12 + 0.12 * k, 3200, 300, 0.25 + 0.5 * k); if (k > 0.5) this.n(0.07, 5200, 2200, 0.35 * k, 'bandpass', 3); }
  clunk(kind) { if (kind === 'cone') return this.o(0.08, 420, 260, 0.2, 'triangle'); this.o(0.16, kind === 'wall' || kind === 'dummy' ? 130 : 300, 70, 0.4, 'triangle'); this.n(0.1, 1800, 300, 0.25); }
  squelch() { this.n(0.22, 900, 180, 0.5, 'bandpass', 4); this.n(0.16, 1600, 300, 0.3, 'bandpass', 5, 0.05); }
  crack() { this.n(0.05, 4200, 900, 0.8, 'bandpass', 2); this.n(0.05, 2600, 700, 0.6, 'bandpass', 2, 0.05); this.gasp(0.6); }
  gasp(big = 1) { this.hush(0.2, 0.45); this.all('ooh', 0.5 + 0.35 * big, 1, 0.16); }
  groan() { this.all('aww', 0.75, 1, 0.1); }
  roar() { this.all('roar', 1.25); }
  cheer() { this.all('hey', 0.55, 0.96 + Math.random() * 0.1, 0.05); }
  // Two big men meeting: the crack of the pads, then something you feel more than hear.
  slam(k = 1) { this.o(0.5, 92, 30, 0.95 * k); this.o(0.16, 210, 60, 0.6 * k, 'triangle'); this.n(0.05, 6200, 2400, 0.5 * k, 'bandpass', 1.6); this.n(0.16, 2400, 260, 0.75 * k); this.n(0.3, 420, 70, 0.6 * k, 'lowpass', 1, 0.02); }
  whistle() { for (const a of [0, 0.02]) this.o(0.34, 2350 + a * 2000, 2250, 0.09, 'square', a); }
  ding(k) { this.o(0.16, 520 * 2 ** (k / 6), 540 * 2 ** (k / 6), 0.16, 'triangle'); this.o(0.2, 780 * 2 ** (k / 6), 790 * 2 ** (k / 6), 0.1, 'triangle', 0.05); }
  tap() { this.o(0.07, 500, 720, 0.14, 'triangle'); }
  fanfare() { [0, 4, 7, 12].forEach((s, i) => { this.o(i === 3 ? 0.6 : 0.2, 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.16, 'sawtooth', i * 0.12); }); }
}
