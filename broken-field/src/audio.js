// Every sound is a real recording (snd/, sources in snd/SOURCES.md), cut by tools/sounds.py.
// Many takes of each, never the same one twice running, each a hair different in pitch and level.
import { SHEETS, BEDS } from './sounds.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), R = Math.random;
export class Sound {
  constructor() { this.on = true; this.girl = false; this.slow = 1; this.last = {}; this.heard = {}; this.playing = 0; this.breath = 0; }
  unlock() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.58 : 0;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12; this.out.connect(lim).connect(c.destination); this.mix = lim;
      this.stand = c.createGain(); this.stand.connect(this.out); // the crowd, on its own, so it can hold its breath
      // what comes back off the far stand: late, dull and faint
      this.far = c.createGain(); const d = c.createDelay(0.5), f = c.createBiquadFilter(), g = c.createGain(); d.delayTime.value = 0.19; f.type = 'lowpass'; f.frequency.value = 1700; g.gain.value = 0.3; this.far.connect(d).connect(f).connect(g).connect(this.out);
      this.fill();
    } catch { this.c = null; }
  }
  // Loading happens off to the side; until it is done the ground is simply quiet.
  async fill() {
    const c = this.c, get = async (n) => { const r = await fetch(`snd/${n}.mp3`); if (!r.ok) throw 0; const a = await r.arrayBuffer(); return new Promise((ok, no) => { const p = c.decodeAudioData(a, ok, no); p?.catch?.(() => {}); }); };
    this.take = {}; this.bed = {};
    await Promise.all([...Object.entries(SHEETS).map(async ([n, s]) => { try {
      const b = await get(n), d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.2) i++; // decoders pad the front by different amounts: find the first hit and measure from there
      const off = i / b.sampleRate - s.first; for (const [k, t] of Object.entries(s.takes)) this.take[k] = { b, t: t.map(([at, len]) => [Math.max(0, at + off), len]) };
    } catch { /* that sheet stays silent */ } }), ...Object.entries(BEDS).map(async ([n, len]) => { try {
      const b = await get(n), g = c.createGain(); g.gain.value = 0; g.connect(n === 'crowd' || n === 'murmur' ? this.stand : this.out);
      for (const side of [-0.75, 0.75]) { const s = c.createBufferSource(), p = c.createStereoPanner?.(), q = c.createGain(); q.gain.value = 0.7; s.buffer = b; s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + len; s.playbackRate.value = side < 0 ? 1 : 0.985; s.connect(q); if (p) { p.pan.value = side; q.connect(p).connect(g); } else q.connect(g); s.start(0, 0.2 + R() * len); } // a different moment in each ear
      this.bed[n] = g.gain;
    } catch { /* so does that loop */ } })]);
    this.swell = 0.5; this.swellTo = 0.5; this.swellAt = 0; this.ready = true;
  }
  // One take of a sound. o: rate, pan (-1 to 1), at (seconds from now), far (echo off the stands), bus, free (not slowed in slow motion)
  play(k, vol = 1, o = {}) {
    const c = this.c, q = this.take?.[k]; if (!q || vol < 0.004) return; const t = c.currentTime + (o.at || 0);
    if (t - (this.heard[k] ?? -9) < 0.025 || (this.playing > 26 && vol < 0.3)) return; this.heard[k] = t;
    let i = R() * q.t.length | 0; if (i === this.last[k] && q.t.length > 1) i = (i + 1) % q.t.length; this.last[k] = i;
    const s = c.createBufferSource(), g = c.createGain(), [at, len] = q.t[i]; s.buffer = q.b; s.playbackRate.value = (o.rate || 1) * (0.97 + R() * 0.06) * (o.free ? 1 : 0.84 + 0.16 * this.slow); g.gain.value = vol * (0.88 + R() * 0.24);
    let end = s.connect(g); if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); end = end.connect(p); } end.connect(o.bus || this.out); if (o.far) { const e = c.createGain(); e.gain.value = o.far; end.connect(e).connect(this.far); }
    this.playing++; s.onended = () => { this.playing--; }; s.start(t, at, len);
  }
  // The same mix, for a recording.
  feed() { if (!this.c) return null; this.tape ||= (() => { const d = this.c.createMediaStreamDestination(); this.mix.connect(d); return d; })(); return this.tape.stream; }
  all(k, vol, at = 0, rate = 1) { this.play(k, vol, { at, rate, bus: this.stand, pan: (R() - 0.5) * 0.7, free: true }); }
  // They catch their breath as the hit lands, and then you hear them.
  hush(dip = 0.25, back = 0.5) { if (!this.stand) return; const g = this.stand.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(dip, t, 0.03); g.setTargetAtTime(1, t + back, 0.35); }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.58, this.c.currentTime, 0.05); }
  suspend(s) { if (this.c) (s ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  hype(h) { // called every frame: how worked up they are, 0 to 1, and it comes in waves
    if (!this.ready) return; const t = this.c.currentTime; if (t > this.swellAt) { this.swellAt = t + 1.5 + R() * 3; this.swellTo = R(); } this.swell += (this.swellTo - this.swell) * 0.012;
    this.bed.murmur?.setTargetAtTime(0.62 * (1 - 0.5 * h) * (1.15 - 0.3 * this.swell), t, 0.4); this.bed.crowd?.setTargetAtTime((0.03 + 0.6 * h ** 1.4) * (0.7 + 0.6 * this.swell), t, 0.35);
  }
  wind(k) { this.bed?.wind?.setTargetAtTime(0.05 + k * k * 0.3, this.c.currentTime, 0.12); }
  rain(k) { this.bed?.rain?.setTargetAtTime(k * 0.3, this.c.currentTime, 0.4); }
  thunder(at) { this.play('thunder', 1, { at, free: true }); }
  // His lungs, every frame: k is how spent he is, 0 to 1.
  breathe(k) { if (!this.ready || k < 0.3) return; const t = this.c.currentTime; if (t < this.breath) return; k = (k - 0.3) / 0.7; this.breath = t + 1.5 - 0.65 * k + R() * 0.15; this.play(this.girl ? 'pantw' : 'pant', 0.1 + 0.5 * k, { rate: 1 + 0.25 * k }); }
  puff() { this.breath = 0; this.breathe(1); this.grunt(0.3); }
  grunt(vol = 0.4, at = 0) { this.play(this.girl ? 'effortw' : 'effort', vol, { at }); }
  hurt(vol = 0.8, at = 0) { this.play(this.girl ? 'hurtw' : 'hurt', vol, { at }); }
  // one of theirs: bigger men, lower voices
  oof(vol = 0.5, at = 0) { this.play('oof', vol, { at, rate: 0.82 + R() * 0.2 }); }
  step(h) { this.play('step', h ? 0.5 : 0.22); this.play('grit', h ? 0.3 : 0.1, { rate: 1.1 }); }
  splash() { this.play('mud', 0.4); this.play('step', 0.2); }
  chaser(k, pan) { this.play('step', 0.8 * k * k, { pan, rate: 0.82 }); this.play('grit', 0.5 * k * k, { pan, rate: 0.9 }); }
  whoosh(move) { this.play('swish', 0.3); this.play('cloth', 0.34); if (move === 'truck' || move === 'jump' || R() < 0.4) this.grunt(move === 'truck' ? 0.55 : 0.34, 0.03); }
  slide() { this.play('slide', 0.6); this.play('fall', 0.3); }
  // time standing still: his own heart, and the whole ground drawing breath
  still() { this.play('heart', 0.9, { free: true }); this.play('heart', 0.75, { at: 0.62, free: true }); this.gasp(1); }
  shout() { this.play('yell', 0.5, { rate: 0.95, far: 0.5 }); }
  hut() { this.play('call', 0.45, { far: 0.6 }); }
  hit(v, theirs = true) { const k = clamp(v / 9); this.play('smack', 0.2 + 0.6 * k, { rate: 1.12 - 0.2 * k }); this.play('thump', 0.6 * k); if (k > 0.5) this.play('clash', 0.75 * k, { far: 0.5 }); if (theirs && k > 0.35 && R() < 0.7) this.oof(0.55 * k, 0.04); }
  clunk(kind, v = 5) { const k = clamp(0.35 + v / 12); if (kind === 'cone') this.play('cone', 0.45 * k); else if (kind === 'dummy') this.play('bag', 0.8 * k); else if (kind === 'wall') { this.play('bag', 0.7 * k); this.play('smack', 0.4 * k); } else { this.play('rail', 0.7 * k); this.play('wood', 0.5 * k); } }
  fall(k = 0.5) { this.play('fall', k); this.play('grit', k * 0.4); }
  grab() { this.play('cloth', 0.6); this.play('smack', 0.3); this.oof(0.3); }
  squelch() { this.play('crunch', 0.45); this.play('mud', 0.5, { rate: 0.85 }); }
  crack() { this.hush(0.12, 0.6); this.play('bone', 1.1, { far: 0.4 }); this.play('crunch', 0.5, { at: 0.035 }); this.hurt(0.95, 0.16); this.all('ooh', 0.9, 0.3); }
  gasp(big = 1) { this.hush(0.2, 0.45); this.all(R() < 0.3 ? 'gasp' : 'ooh', 0.35 + 0.35 * big, 0.14); }
  groan() { this.all('boo', 0.6, 0.25); }
  roar() { this.all('roar', 0.8); }
  cheer() { this.all('cheer', 0.55, 0.05); }
  phew() { this.all('cheer', 0.6, 0.25); } // the breath was drawn as time stood still; now they let it go
  // Two big men meeting: the crack of the pads, the weight a moment behind it, and the air leaving both of them. The ground comes later, when they reach it.
  slam(k = 1) { this.play('clash', 1.05 * k, { far: 0.7 }); this.play('smack', 0.75 * k); this.play('thump', 1.1 * k, { rate: 0.9, at: 0.035 }); this.oof(0.6 * k, 0.05); this.hurt(0.65 * k, 0.13); }
  crash(k, pan = 0) { this.play('fall', 0.85 * k, { pan }); this.play('thump', 0.5 * k, { pan, rate: 1.05 }); this.play('grit', 0.45 * k, { pan, at: 0.03 }); }
  lunge(k, pan) { this.play('oof', 0.5 * k, { pan, rate: 0.9 + R() * 0.12 }); this.play('cloth', 0.4 * k, { pan }); }
  whistle() { this.play('whistle', 0.34, { far: 0.8, free: true }); }
  ding(k) { this.play('bell', 0.26, { rate: 2 ** (Math.min(k, 12) / 12), free: true }); }
  tap() { this.play('tap', 0.5, { free: true }); }
  horn() { this.all('horn', 0.6, 0.5); }
}
