// The replay director: which cameras to use, when to cut, and how slowly to run it.
// Works entirely from the tape, so it can be tested without a screen.
import { J, N } from './body.js';
import { HALF_W } from './world.js';
const { sin, cos, atan2, hypot, max, min, sign, exp } = Math, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => max(a, min(b, v));

// The world from inside a helmet: where the eyes are, which way they point and which way is up for them.
export function eyes(s, i, n) {
  const o = i * N * 3, g = s[s.length - n * 2 + i], v = (a, b) => { const x = s[o + b * 3] - s[o + a * 3], y = s[o + b * 3 + 1] - s[o + a * 3 + 1], z = s[o + b * 3 + 2] - s[o + a * 3 + 2], l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const u = v(J.CHEST, J.HEAD), r = v(J.SHL, J.SHR), f = [u[1] * r[2] - u[2] * r[1], u[2] * r[0] - u[0] * r[2], u[0] * r[1] - u[1] * r[0]], l = hypot(...f) || 1, c = cos(g), q = sin(g), F = f.map((a, k) => a / l * c + r[k] * q);
  return { at: [0, 1, 2].map((k) => s[o + J.HEAD * 3 + k] + F[k] * 0.24 + u[k] * 0.04), dir: F, up: u };
}

// Each camera: (v: the view, R: the replay, s: the frame, k: how quickly it may move).
const mid = (s) => [s[J.CHEST * 3], s[J.CHEST * 3 + 1], s[J.CHEST * 3 + 2]];
const put = (v, k, p, a, fov, roll = 0) => { v.camPos.set(lerp(v.camPos.x, p[0], k), lerp(v.camPos.y, p[1], k), lerp(v.camPos.z, p[2], k)); v.camAt.set(lerp(v.camAt.x, a[0], k), lerp(v.camAt.y, a[1], k), lerp(v.camAt.z, a[2], k)); v.fov = fov; v.roll = lerp(v.roll || 0, roll, k); };
const helmet = (i) => (v, R, s, k, dt) => {
  const e = eyes(s, i(R), R.n), q = k === 1 ? 1 : 1 - exp(-16 * dt), l = hypot(e.dir[0], e.dir[2]) || 1, rx = -e.dir[2] / l, rz = e.dir[0] / l, ux = -rz * e.dir[1], uz = rx * e.dir[1]; // level-headed right and up, to see how far over he is
  const roll = atan2(-(e.up[0] * rx + e.up[2] * rz), e.up[0] * ux + e.up[1] * l + e.up[2] * uz);
  put(v, q, e.at.map((c, j) => (j === 1 ? max(0.16, c) : c)), e.at.map((c, j) => c + e.dir[j] * 6), v.portrait ? 88 : 74, clamp(roll, -1.3, 1.3) * 0.8); v.seeThroughFrom = -0.5; // his own face mask, and anybody right up against it, melts away
};
export const SHOTS = {
  // close, walking round the pair of them
  orbit: (v, R, s, k) => { const [x, y, z] = mid(s), a = R.side * (0.9 + (R.t - R.hit + 1.1) * 0.42), d = v.portrait ? 5.6 : 4.1; put(v, k, [x + sin(a) * d, 1.25, z + cos(a) * d], [x, max(0.55, y * 0.85), z], 50); },
  // a cameraman lying on the touchline side, panning as they go by
  sideline: (v, R, s, k) => { const [x, y, z] = mid(s), A = R.spot; let w = R.side, px = A.x - A.fz * w * 6.2 + A.fx; if (Math.abs(px) > HALF_W + 2.4) { w = -w; px = A.x - A.fz * w * 6.2 + A.fx; } put(v, 1, [px, 0.34, A.z + A.fx * w * 6.2 + A.fz], [lerp(v.camAt.x, x, k), lerp(v.camAt.y, 0.5 + y * 0.45, k), lerp(v.camAt.z, z, k)], v.portrait ? 44 : 34); },
  // on a wire above the pitch
  overhead: (v, R, s, k) => { const [x, , z] = mid(s), A = R.spot, h = v.portrait ? 8.6 : 7; put(v, k, [x - A.fx * 2.6, h, z - A.fz * 2.6], [x + A.fx * 1.4, 0, z + A.fz * 1.4], 50); },
  // flat on the grass in front of him, as he comes straight at it
  front: (v, R, s, k) => { const [x, y, z] = mid(s), A = R.spot; put(v, 1, [A.x + A.fx * 6.5 - A.fz * R.side * 0.8, 0.28, A.z + A.fz * 6.5 + A.fx * R.side * 0.8], [lerp(v.camAt.x, x, k), lerp(v.camAt.y, 0.35 + y * 0.6, k), lerp(v.camAt.z, z, k)], v.portrait ? 46 : 36); },
  helmet: helmet(() => 0),
  hunter: helmet((R) => R.by),
};
const NAMES = { orbit: 'Close up', sideline: 'Sideline', overhead: 'Overhead', front: 'Ground', helmet: 'Helmet cam', hunter: 'Tackler cam' };

let recent = [];
const choose = (list) => { const fresh = list.filter((k) => !recent.includes(k)), l = fresh.length ? fresh : list, k = l[Math.floor(Math.random() * l.length)]; recent = [k, ...recent].slice(0, 3); return k; };

export class Replay {
  // hit: the moment that matters, in seconds from the start of the tape. by: which man did it, 0 for nobody.
  constructor(tape, n, hit, { by = 0, td = false } = {}) {
    this.tape = tape; this.n = n; this.hit = hit; this.by = by; this.td = td; this.side = Math.random() < 0.5 ? -1 : 1; this.buf = new Float32Array(tape.size); const end = tape.length;
    this.passes = td ? [{ shot: choose(['sideline', 'overhead']), from: hit - 3.2, to: hit - 1.4, rate: 0.85 }, { shot: 'helmet', from: hit - 1.7, to: hit - 0.1, rate: 0.65 }, { shot: choose(['front', 'orbit']), from: hit - 0.5, to: min(end, hit + 2.4), rate: 0.8 }]
      : [{ shot: choose(by ? ['sideline', 'overhead', 'front', 'hunter'] : ['sideline', 'overhead', 'front']), from: hit - 1.2, to: hit + 0.4, rate: 0.6, near: 0.4 }, { shot: choose(['orbit', 'helmet', 'sideline', 'orbit']), from: hit - 0.35, to: min(end, hit + 1.25), rate: 0.5, near: 0.25 }];
    for (const p of this.passes) { p.from = max(0, p.from); p.to = min(end, max(p.to, p.from + 0.1)); } this.passes = this.passes.filter((p) => p.to - p.from > 0.25 || p === this.passes.at(-1));
    this.rewind();
  }
  rewind() { this.i = -1; this.next(); }
  // Cut to the next angle; false when there are none left.
  next() {
    const P = this.passes[++this.i]; if (!P) return false; this.t = P.from; this.cut = true; this.thump = false;
    const o = (t) => { this.tape.read(t, this.buf); return [this.buf[J.PELVIS * 3], this.buf[J.PELVIS * 3 + 2]]; }, a = o(P.from), key = this.td ? lerp(P.from, P.to, 0.62) : clamp(this.hit, P.from, P.to), b = o(key), l = hypot(b[0] - a[0], b[1] - a[1]);
    this.spot = { x: b[0], z: b[1], fx: l > 0.3 ? (b[0] - a[0]) / l : 0, fz: l > 0.3 ? (b[1] - a[1]) / l : -1 }; return true;
  }
  get shot() { return this.passes[Math.min(this.i, this.passes.length - 1)].shot; }
  get name() { return NAMES[this.shot]; }
  // How long it will take to watch, in seconds.
  get length() { return this.passes.reduce((a, p) => { for (let t = p.from; t < p.to; t += 0.02) a += 0.02 / this.rate(p, t); return a; }, 0); }
  rate(p, t) { return p.near && t > this.hit - 0.25 && t < this.hit + 0.6 ? p.near : p.rate; }
  // Returns how much tape went by, or null when it is over.
  step(real) { const P = this.passes[this.i]; if (this.t >= P.to && !this.next()) return null; const d = real * this.rate(this.passes[this.i], this.t); this.t += d; return d; }
  camera = (v, dt) => { const k = this.cut ? 1 : 1 - exp(-7 * dt); SHOTS[this.shot](v, this, this.frame, k, dt); if (this.cut) v.cam.fov = v.fov + 0.05; v.rush = 0; this.cut = false; };
}
