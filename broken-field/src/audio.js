// All sound is synthesised, so there are no audio files to ship.
export class Sound {
  constructor() { this.on = true; }
  unlock() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0;
      const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
      const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // two bands of moving noise make a passable stadium
      this.crowd = [[420, 0.7], [1100, 0.9]].map(([f, q]) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(bp).connect(g).connect(this.out); s.start(); return { g, bp, f }; });
      const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const bp = c.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(bp).connect(g).connect(this.out); s.start(); return { g, bp }; };
      this.air = loop('bandpass', 350, 0.8); this.wet = loop('highpass', 2600, 0.3);
    } catch { this.c = null; }
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.c.currentTime, 0.05); }
  suspend(s) { if (this.c) (s ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  hype(h) { if (!this.c) return; const t = this.c.currentTime; this.crowd[0].g.gain.setTargetAtTime(0.05 + h * 0.2, t, 0.3); this.crowd[1].g.gain.setTargetAtTime(0.01 + h * h * 0.16, t, 0.3); }
  n(dur, f0, f1, vol, type = 'lowpass', q = 1, at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); }
  o(dur, f0, f1, vol, type = 'sine', at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(g).connect(this.out); s.start(t); s.stop(t + dur); }
  wind(k) { if (!this.c) return; const t = this.c.currentTime; this.air.g.gain.setTargetAtTime(k * k * 0.2, t, 0.12); this.air.bp.frequency.setTargetAtTime(350 + 900 * k, t, 0.12); }
  rain(k) { if (this.c) this.wet.g.gain.setTargetAtTime(k * 0.07, this.c.currentTime, 0.4); }
  thunder(at) { this.n(2.6, 260, 45, 0.9, 'lowpass', 0.7, at); this.n(0.5, 1400, 120, 0.35, 'lowpass', 0.8, at); this.n(3.4, 140, 38, 0.6, 'lowpass', 0.6, at + 0.5); }
  chaser(k, pan) { const c = this.c; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.09); g.gain.setValueAtTime(0.5 * k * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out); o.start(t); o.stop(t + 0.1); }
  puff() { this.n(0.35, 1500, 700, 0.22, 'bandpass', 1.4); this.n(0.4, 900, 420, 0.2, 'bandpass', 1.2, 0.32); }
  step(h) { this.n(0.07, h ? 700 : 500, 120, h ? 0.16 : 0.1); }
  splash() { this.n(0.16, 1800, 400, 0.14, 'bandpass'); }
  whoosh() { this.n(0.24, 500, 2600, 0.22, 'bandpass', 1.5); }
  slide() { this.n(0.6, 1400, 350, 0.3, 'bandpass', 0.8); }
  hit(v) { const k = Math.min(1, v / 9); this.o(0.22 + k * 0.2, 150, 38, 0.4 + 0.6 * k); this.n(0.12 + 0.12 * k, 3200, 300, 0.25 + 0.5 * k); if (k > 0.5) this.n(0.07, 5200, 2200, 0.35 * k, 'bandpass', 3); }
  clunk(kind) { if (kind === 'cone') return this.o(0.08, 420, 260, 0.2, 'triangle'); this.o(0.16, kind === 'wall' || kind === 'dummy' ? 130 : 300, 70, 0.4, 'triangle'); this.n(0.1, 1800, 300, 0.25); }
  squelch() { this.n(0.22, 900, 180, 0.5, 'bandpass', 4); this.n(0.16, 1600, 300, 0.3, 'bandpass', 5, 0.05); }
  crack() { this.n(0.05, 4200, 900, 0.8, 'bandpass', 2); this.n(0.05, 2600, 700, 0.6, 'bandpass', 2, 0.05); this.gasp(); }
  gasp() { this.n(1.1, 900, 260, 0.35, 'bandpass', 1.2, 0.1); }
  roar() { this.n(2.6, 600, 1100, 0.55, 'bandpass', 0.6); this.n(2.2, 1400, 1900, 0.25, 'bandpass', 0.7, 0.1); }
  cheer() { this.n(0.7, 700, 1200, 0.16, 'bandpass', 0.7); }
  whistle() { for (const a of [0, 0.02]) this.o(0.34, 2350 + a * 2000, 2250, 0.09, 'square', a); }
  ding(k) { this.o(0.16, 520 * 2 ** (k / 6), 540 * 2 ** (k / 6), 0.16, 'triangle'); this.o(0.2, 780 * 2 ** (k / 6), 790 * 2 ** (k / 6), 0.1, 'triangle', 0.05); }
  tap() { this.o(0.07, 500, 720, 0.14, 'triangle'); }
  fanfare() { [0, 4, 7, 12].forEach((s, i) => { this.o(i === 3 ? 0.6 : 0.2, 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.16, 'sawtooth', i * 0.12); }); }
}
