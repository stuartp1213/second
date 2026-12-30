// Pose targets the muscles aim for. Order matches P in body.js:
// lean roll twist | thighL thighR kneeL kneeR | splayL splayR | armL armR | abdL abdR | elbowL elbowR | look | lift
// and, where they are wanted: hip turn, hip tilt, sway | forearm in L, R
import { legs, walk } from './gait.js';
import { hand, seat, arm } from './body.js';
const hypot = Math.hypot;
const { sin, cos, max, min } = Math;

const ease = (u) => { const v = max(0, u < 1 ? u : 1); return v * v * (3 - 2 * v); };
const mix = (a, b, k) => a.map((v, i) => v + ((b[i] || 0) - v) * k);
// Swap the leg and splay columns, so a pose can be written for one side only.
const flipLegs = (g) => { const o = [...g]; o[1] = -g[1]; o[2] = -g[2]; [o[3], o[4], o[5], o[6], o[7], o[8]] = [g[4], g[3], g[6], g[5], g[8], g[7]]; for (let i = 17; i < 20; i++) if (g[i]) o[i] = -g[i]; return o; };

// Arms and shoulders swing against the legs, and the hips against the shoulders. The elbow opens as the hand
// drops past the hip and closes at either end, a beat behind the shoulder; in front, the hands come in across him.
export function run(ph, s, carry) {
  const [tl, tr, kl, kr, lift] = legs(ph, s), c = cos(ph), a = cos(ph - 0.35), late = cos(ph - 0.8), w = 0.35 + 0.65 * s;
  const el = (p) => 1.68 + 0.22 * p - 0.5 * w * (1 - p * p), out = (p) => 0.26 - 0.1 * p;
  return [
    0.12 + 0.24 * s + 0.035 * s * cos(2 * ph - 0.7), a * 0.05 * s, a * 0.36 * w,
    tl, tr, kl, kr,
    0.01, 0.01,
    0.08 - a * 1.12 * w, carry ? 0.22 + a * 0.24 * w : 0.08 + a * 1.12 * w,
    out(-a), carry ? 0.12 : out(a),
    el(-late), carry ? 1.95 : el(late), 0.85, lift,
    -c * 0.17 * w, c * 0.085 * w, c * 0.018 * w, 0.12 + 0.34 * w * max(0, -a), carry ? 0 : 0.12 + 0.34 * w * max(0, a),
  ];
}
// ---- on his feet and in no hurry. Nobody stands square: the weight is on one leg, that hip rides up, the other
// knee is easy, and every few seconds he changes over.
const splay = (x) => (x <= 0 ? Math.asin(max(-0.8, x / 0.86)) : x < 0.109 ? x / 0.545 : (x + 0.063) / 0.86); // to put a foot x metres outside its hip
const ankle = (knee, fore) => knee / 2 + Math.atan(fore / 0.85);
export function stand(t, { w = 0, wide = 0.05, lean = 0.04, bend = 0.07, fore = 0.05, twist = 0 } = {}) {
  const breath = sin(t * 1.9), kl = bend + 0.36 * max(0, w), kr = bend + 0.36 * max(0, -w), sway = 0.05 * w;
  return [lean + 0.012 * breath, 0.05 * w, twist, ankle(kl, fore), ankle(kr, -fore), kl, kr, splay(wide + sway), splay(wide - sway), 0.06 + 0.03 * sin(t * 1.1), 0.02 + 0.03 * sin(t * 0.9 + 1), 0.17 + 0.015 * breath, 0.17 + 0.015 * breath, 0.32, 0.36, 0.7, 0, 0, 0.1 * w, sway, 0.05, 0.05];
}
// Which leg he is on: holds, then changes over in half a second or so.
export const shift = (t, every = 3.4) => { const u = t / every, k = Math.floor(u), f = ease((u - k) / 0.22), side = (n) => (n % 2 ? 1 : -1) * (0.55 + 0.45 * Math.abs(sin(n * 12.9898))); return side(k) + (side(k + 1) - side(k)) * f; };
export const idle = (t, carry) => { // before the snap: up on his toes, loose
  const w = shift(t, 1.7), g = stand(t, { w: w * 0.8, wide: 0.07, lean: 0.12, bend: 0.2 }), b = Math.abs(sin(t * 3.6));
  g[5] += 0.12 * b; g[6] += 0.12 * b; g[3] += 0.06 * b; g[4] += 0.06 * b; g[9] = 0.25 + 0.1 * sin(t * 3.6 + 0.6); g[13] = 0.75 + 0.15 * sin(t * 3.6 + 1.1); g[11] = 0.24;
  if (carry) { g[10] = 0.2; g[12] = 0.15; g[14] = 1.95; g[21] = 0; } else { g[10] = 0.2 - 0.1 * sin(t * 3.6 + 0.6); g[14] = 0.7; g[12] = 0.24; } return g;
};
const onHips = (g, k) => { const m = k ? 1 : -1; return hand(g, k, [(g[19] || 0) + m * 0.19, 0.1, 0.05], [m, 0.15, -0.55]); };
const onKnee = (g, k) => { const m = k ? 1 : -1, t = g[3 + k]; return hand(g, k, [m * (0.12 + 0.4 * sin(g[7 + k])), -0.0 - 0.4 * cos(t), 0.06 + 0.42 * sin(t)], [m, 0.1, -0.3]); };
const onHead = (g, k) => { const m = k ? 1 : -1, y = cos(g[0]) * 0.75, z = sin(g[0]) * 0.75; return hand(g, k, [m * 0.1, y + 0.08, z + 0.02], [m, 0.55, 0.25]); };
export const hips = (t, w) => { const g = stand(t, { w, wide: 0.09, lean: 0.02 }); g[15] = 0.3 + 0.25 * sin(t * 0.7); return onHips(onHips(g, 0), 1); };
export const headHeld = (t, w) => { const g = stand(t, { w, wide: 0.06, lean: -0.08 }); g[15] = -0.5; return onHead(onHead(g, 0), 1); };
export const slump = (t, w) => { const g = stand(t, { w, wide: 0.05, lean: 0.24 }); g[15] = -1.1; g[9] = g[10] = 0.26; g[13] = g[14] = 0.14; return g; };
export const clap = (t, w) => { const g = stand(t, { w, wide: 0.08, lean: 0.12 }), o = 0.045 + 0.13 * Math.abs(sin(t * 8)); hand(g, 0, [-o, 0.36, 0.33]); return hand(g, 1, [o, 0.38, 0.34]); };
// A step at a time. mood: 'easy', 'low' (head down), 'proud' (chest out), 'hips' (blowing)
export function stroll(ph, v, mood = 'easy') {
  const [tl, tr, kl, kr] = walk(ph, v), c = cos(ph), a = cos(ph - 0.3), k = min(1, v / 1.3), low = mood === 'low', proud = mood === 'proud', w = (low ? 0.3 : proud ? 0.75 : 0.5) * k;
  const g = [low ? 0.2 : proud ? -0.03 : 0.07, c * 0.05 * k * (proud ? 2 : 1), a * 0.16 * k * (proud ? 1.8 : 1), tl, tr, kl, kr, 0.03, 0.03, 0.05 - a * w, 0.05 + a * w, proud ? 0.32 : 0.16, proud ? 0.32 : 0.16, 0.34 - 0.2 * a * k, 0.34 + 0.2 * a * k, low ? -1 : 0.6, 0, -c * 0.12 * k, c * 0.075 * k, c * 0.03 * k, 0.05, 0.05];
  return mood === 'hips' ? onHips(onHips(g, 0), 1) : g;
}
// Waiting for him. n picks the man's own way of doing it; big men put a hand down.
export const ready = (t, n = 0, big = false) => {
  const w = shift(t + n * 1.7, 1.3 + n % 3 * 0.35), b = Math.abs(sin(t * (3.4 + n % 4 * 0.3) + n)), k = 1.1 + 0.16 * b, g = stand(t, { w: w * 0.6, wide: 0.2, lean: 0.58, bend: k, fore: n % 2 ? 0.07 : -0.07, twist: 0.08 * w });
  g[15] = 0.9;
  if (big) { g[0] = 1.02 + 0.03 * sin(t * 2.2); g[5] = g[6] = 1.5; g[3] = ankle(1.5, 0.12) + 0.05; g[4] = ankle(1.5, -0.1) + 0.05; g[8] = g[7] = splay(0.24); hand(g, 1, [0.16, 0.1 - seat(g), 0.62]); return onKnee(g, 0); }
  if (n % 3 === 0) return onKnee(onKnee(g, 0), 1);
  for (let i = 0; i < 2; i++) { const o = n % 3 === 1 ? 0.2 : 0.32; hand(g, i, [(i ? 1 : -1) * (o + 0.05 * sin(t * 2.7 + i * 2)), 0.12 + 0.05 * sin(t * 3.1 + i + n), 0.5], [i ? 1 : -1, -0.6, -0.5]); }
  return g;
};
// Sell the fake off the outside foot, then burst across it. d: side he goes; u: 0..1 through the move.
export const juke = (d, u = 0.6) => {
  //          lean roll twist | inside leg L, outside leg R, going left
  const sell = [0.5, 0.2, 0.3, 0.75, 0.3, 1.5, 0.75, 0.05, 0.62, 0.75, 0.3, 0.75, 0.12, 0.9, 1.95, 0.8, 0];
  const burst = [0.42, -0.5, -0.45, 0.95, -0.3, 1.35, 0.25, 0.42, 0.66, 1.0, 0.15, 0.9, 0.12, 0.6, 1.95, 0.8, 0.07];
  const gather = [0.4, -0.2, -0.2, 0.35, 0.75, 0.6, 1.5, 0.3, 0.12, 0.6, 0.2, 0.5, 0.12, 1.1, 1.95, 0.8, 0.03];
  const g = u < 0.62 ? mix(sell, burst, ease((u - 0.12) / 0.34)) : mix(burst, gather, ease((u - 0.62) / 0.38));
  return d < 0 ? g : flipLegs(g);
};
// Four more ways to do the same thing. Each is written for going left, like the one above.
const side = (d, g) => (d < 0 ? g : flipLegs(g));
// Drop, jump across off both feet with the knees up, land wide.
export const hop = (d, u) => {
  const load = [0.62, 0.12, 0.1, 0.95, 0.85, 1.75, 1.7, 0.18, 0.3, -0.5, 0.2, 0.55, 0.12, 0.5, 1.95, 0.8, 0];
  const air = [0.34, -0.34, -0.12, 1.25, 0.9, 1.75, 1.6, 0.3, 0.42, 1.0, 0.2, 1.35, 0.12, 0.35, 1.95, 0.85, 0.3];
  const land = [0.6, -0.16, 0, 0.8, 0.55, 1.3, 0.9, 0.5, 0.4, 0.5, 0.2, 0.8, 0.12, 0.6, 1.95, 0.8, 0];
  return side(d, u < 0.55 ? mix(load, air, ease((u - 0.1) / 0.34)) : mix(air, land, ease((u - 0.6) / 0.36)));
};
// Head and shoulders go one way, hips go the other.
export const fake = (d, u) => {
  const lie = [0.52, 0.62, 0.62, 0.5, 0.35, 1.2, 0.5, 0.12, 0.62, 1.15, 0.35, 0.95, 0.12, 0.25, 1.95, 0.85, 0];
  const go = [0.4, -0.52, -0.5, 0.95, -0.4, 1.25, 0.3, 0.4, 0.6, -0.4, 0.2, 0.5, 0.12, 1.2, 1.95, 0.8, 0.06];
  const on = [0.34, -0.15, -0.15, 0.2, 0.85, 0.4, 1.4, 0.12, 0.1, 0.5, 0.2, 0.35, 0.12, 1.3, 1.95, 0.8, 0.02];
  return side(d, u < 0.7 ? mix(lie, go, ease((u - 0.3) / 0.32)) : mix(go, on, ease((u - 0.7) / 0.3)));
};
// Hips swing open and the outside leg steps right across.
export const cross = (d, u) => {
  const over = [0.42, -0.36, -0.6, -0.5, 1.15, 0.7, 0.95, 0.3, -0.42, 1.2, 0.2, 0.6, 0.12, 0.7, 1.95, 0.8, 0.04];
  const out = [0.4, -0.22, 0.2, 1.1, -0.55, 1.5, 0.35, 0.36, 0.12, -0.45, 0.2, 0.4, 0.12, 1.3, 1.95, 0.8, 0.06];
  return side(d, mix(over, out, ease((u - 0.38) / 0.42)));
};
// Feet chatter on the spot, then he is gone.
export const stutter = (d, u) => {
  const k = sin(u * 58), feet = [0.56, 0.1 * k, 0.12 * k, 0.62 + 0.4 * k, 0.62 - 0.4 * k, 1.35 + 0.25 * k, 1.35 - 0.25 * k, 0.26, 0.26, 0.7, 0.3, 0.6, 0.12, 1.2, 1.95, 0.85, 0.02];
  const go = [0.44, -0.5, -0.4, 1.05, -0.45, 1.4, 0.3, 0.4, 0.62, 1.1, 0.2, 0.7, 0.12, 0.8, 1.95, 0.8, 0.06];
  return side(d, mix(feet, go, ease((u - 0.36) / 0.26)));
};
// The free arm comes over the top of the man and he slips by underneath it.
export const swim = (d, u) => {
  const up = [0.3, 0.25, 0.45, 0.8, 0.1, 1.2, 0.6, 0.2, 0.45, 2.7, 0.25, 0.35, 0.12, 0.35, 1.95, 0.8, 0.02];
  const by = [0.5, -0.42, -0.55, 1.0, -0.4, 1.3, 0.35, 0.36, 0.5, 0.75, 0.2, 0.3, 0.12, 0.2, 1.95, 0.8, 0.05];
  const on = [0.36, -0.15, -0.1, 0.25, 0.85, 0.45, 1.4, 0.12, 0.1, -0.4, 0.2, 0.3, 0.12, 0.9, 1.95, 0.8, 0.02];
  return side(d, u < 0.62 ? mix(up, by, ease((u - 0.2) / 0.32)) : mix(by, on, ease((u - 0.62) / 0.36)));
};
// Off the ground, tucked, turning right round in the air.
export const whirl = (d, u) => {
  const load = [0.6, 0.1, 0.4, 0.9, 0.8, 1.7, 1.6, 0.2, 0.25, 0.4, 0.2, 0.7, 0.12, 0.8, 1.95, 0.8, 0];
  const air = [0.16, -0.12, -0.2, 1.15, 0.55, 1.9, 1.5, 0.12, 0.16, 0.8, 0.45, 0.25, 0.08, 1.95, 2.0, 0.85, 0.42];
  const land = [0.55, -0.1, 0, 0.75, 0.5, 1.2, 0.95, 0.42, 0.36, 0.5, 0.2, 0.7, 0.12, 0.7, 1.95, 0.8, 0];
  return side(d, u < 0.55 ? mix(load, air, ease((u - 0.08) / 0.3)) : mix(air, land, ease((u - 0.58) / 0.36)));
};
// Low and tight, stepping round: one foot whips past while the other pivots.
export const spin = (u = 0) => { const a = cos(u * Math.PI * 2), b = sin(u * Math.PI * 2), hop = 0.05 * max(0, sin(u * Math.PI * 2 - 0.6)); return [0.46, 0.12 * b, 0.28 * b, 0.62 + 0.42 * a, 0.62 - 0.42 * a, 1.25 - 0.3 * b, 1.25 + 0.3 * b, 0.3, 0.3, 0.95, 0.5, 0.2, 0.06, 2.0, 2.05, 0.75, hop]; };
// Lead knee up and over, trail leg tucks through, then reach for the ground.
export const hurdle = (u = 0.5) => {
  const off = [0.3, 0, -0.25, 1.6, -0.55, 1.7, 0.5, 0.05, 0.05, -0.5, 0.35, 0.3, 0.12, 1.5, 1.95, 0.8];
  const over = [0.62, 0, 0.25, 1.75, 0.7, 0.55, 2.3, 0.04, 0.5, 1.2, 0.2, 0.7, 0.12, 0.5, 1.95, 0.85];
  const down = [0.34, 0, 0, 0.5, 1.15, 0.35, 1.75, 0.04, 0.1, 0.5, 0.2, 0.5, 0.12, 1.0, 1.95, 0.8];
  return u < 0.5 ? mix(off, over, ease(u / 0.42)) : mix(over, down, ease((u - 0.55) / 0.4));
};
// Feet first: he sits down into it, one leg out in front and the other knee up, a hand trailing on the
// grass behind, and gathers his feet at the end so that the speed stands him up again.
const LONG = [-1.08, -0.2, 0.26, 1.55, 2.14, 0.05, 1.42, 0.03, 0.2, -0.62, 0.22, 0.6, 0.12, 0.5, 1.95, 0.72], GATHER = [-0.42, -0.1, 0.14, 1.42, 1.05, 1.02, 2.3, 0.03, 0.24, -0.35, 0.22, 0.5, 0.12, 0.9, 1.95, 0.7];
export const slide = (u = 0.5) => { const a = [...mix([-0.2, -0.05, 0.1, 0.95, 0.75, 0.7, 1.7, 0.03, 0.2, 0.5, 0.22, 0.4, 0.12, 1.1, 1.95, 0.8], LONG, ease(u / 0.24))]; a[5] += 0.1 * sin(u * 9); a[2] += 0.12 * sin(u * 5); a[9] -= 0.18 * sin(u * 6); return mix(a, GATHER, ease((u - 0.74) / 0.26)); };
export const popUp = (u, on) => { const g = mix(GATHER.concat(0, 0, 0, 0, 0, 0).slice(0, on.length), on, ease(u)); g[0] += 0.34 * sin(Math.PI * min(1, u)); return g; }; // over the planted foot, chest first
export const truck = (ph) => { const r = run(ph, 1, true); r[0] = 0.78; r[2] = 0.45; r[9] = 0.9; r[12] = 0.05; r[13] = 1.6; r[15] = 0.6; return r; };
export const showboat = (ph) => { const r = run(ph, 0.85, true); r[0] = -0.14 + 0.05 * cos(ph * 2); r[1] = sin(ph) * 0.13; r[3] += 0.3 * max(0, r[3]); r[4] += 0.3 * max(0, r[4]); r[16] += 0.04; r[10] = 2.35 + 0.25 * sin(ph * 2); r[12] = 0.9; r[14] = 0.3; r[9] = 1.4; r[11] = 0.9; r[13] = 0.4; r[15] = 0; return r; };
// Calling the play: one arm out, showing his mate where to be.
export const point = (ph, s, d) => { const r = run(ph, s, false), i = d > 0 ? 1 : 0; r[0] = 0.24; r[9 + i] = 1.35; r[11 + i] = 1.15; r[13 + i] = 0.02; return r; };
export const reach = (ph, s) => { const r = run(ph, s, false); r[0] = 0.5; r[9] = r[10] = 1.35; r[11] = r[12] = 0.55; r[13] = r[14] = 0.35; r[15] = 0.9; return r; };
export const wrap = () => [0.72, 0, 0, 0.75, -0.35, 0.8, 0.4, 0.15, 0.15, 1.4, 1.4, 0.35, 0.35, 0.2, 0.2, 0.9];
export const dive = (low, wide) => [low ? 1.5 : 1.12, 0, 0, low ? -1.3 : -0.8, low ? -1.1 : -0.55, 0.25, 0.45, 0.08, 0.08, wide ? 1.35 : 1.75, wide ? 1.35 : 1.75, wide ? 0.85 : 0.35, wide ? 0.85 : 0.35, 0.1, 0.1, 0.9];
export const stumble = (ph, s) => { const r = run(ph, 0.4 + 0.5 * s, true); r[0] = 0.85; r[9] = 1.1; r[11] = 0.9; r[13] = 0.3; r[15] = 0.6; return r; };
// Going over: folded forward with the free hand down on the turf to save himself. u: 0..1 through it.
export const topple = (ph, u) => {
  const r = run(ph, 0.6, true), down = [1.22, 0.1, 0.22, 1.15 + 0.35 * cos(ph), 0.75 - 0.35 * cos(ph), 1.75, 1.6, 0.28, 0.28, 1.35, 0.35, 0.3, 0.1, 0.02, 1.95, 0.95, 0];
  return mix(r, down, u < 0.5 ? ease(u / 0.22) : 1 - ease((u - 0.55) / 0.45));
};
export const crouch = () => [0.95, 0, 0, 1.5, 0.9, 2.2, 1.9, 0.2, 0.2, 0.8, 0.8, 0.3, 0.3, 0.4, 0.4, 0.8];
// ---- touchdown celebrations. t: seconds since he stopped running. Each may also turn him (turn) or
// throw him in the air (hop, radians of flip), and says when the ball leaves his hand (drop).
const beat = (t, hz) => sin(t * hz * Math.PI * 2);
const UP = (t) => [-0.12, 0.08 * sin(t * 9), 0, 0.25 + 0.2 * sin(t * 9), 0.25 - 0.2 * sin(t * 9), 0.4, 0.4, 0.15, 0.15, 2.75, 2.85, 0.35, 0.35, 0.2, 0.2, -1];
const FLEX = (t) => [-0.06, 0, 0.12 * beat(t, 0.6), 0.12, 0.05, 0.3, 0.2, 0.32, 0.32, 0.25, 0.25, 1.45, 1.45, 2.1 + 0.18 * beat(t, 2.4), 2.1 + 0.18 * beat(t, 2.4), 0.6];
export const PARTY = {
  arms: { name: 'Arms aloft', pose: UP },
  spike: { name: 'Spike', drop: 0.42, pose: (t) => {
    const back = [-0.3, 0, 0.35, 0.35, -0.3, 0.5, 0.3, 0.2, 0.2, 0.9, 3.0, 0.3, 0.2, 0.5, 0.75, 0.2], slam = [0.95, 0, -0.3, 0.8, 0.1, 1.0, 0.4, 0.25, 0.25, -0.5, 0.75, 0.5, 0.15, 0.3, 0.1, 0.4];
    return t < 0.3 ? mix(UP(0), back, ease(t / 0.28)) : t < 0.75 ? mix(back, slam, ease((t - 0.3) / 0.14)) : mix(slam, FLEX(t), ease((t - 0.75) / 0.35)); } },
  dance: { name: 'End zone shuffle', turn: (t) => 0.5 * beat(t, 0.55), pose: (t) => { const a = beat(t, 2.1), b = beat(t, 1.05); return [0.2, 0.2 * b, 0.4 * b, 0.45 + 0.5 * max(0, a), 0.45 + 0.5 * max(0, -a), 0.9 + 0.7 * max(0, a), 0.9 + 0.7 * max(0, -a), 0.22, 0.22, 1.3 + 0.5 * a, 1.3 - 0.5 * a, 0.5, 0.5, 1.5, 1.5, 0.4, 0.05 * Math.abs(a)]; } },
  flip: { name: 'Backflip', T: 1.05, hop: (t) => { const u = max(0, Math.min(1, (t - 0.34) / 0.66)); return [1.15 * 4 * u * (1 - u), u * u * (3 - 2 * u) * Math.PI * 2]; }, pose: (t) => {
    const load = [0.55, 0, 0, 1.0, 1.0, 1.9, 1.9, 0.12, 0.12, -0.9, -0.9, 0.2, 0.2, 0.2, 0.3, 0.6], tuck = [0.6, 0, 0, 2.1, 2.1, 2.2, 2.2, 0.12, 0.12, 1.4, 1.4, 0.2, 0.2, 0.7, 0.9, 0.2], land = [0.5, 0, 0, 0.95, 0.95, 1.6, 1.6, 0.25, 0.25, 1.4, 1.4, 0.5, 0.5, 0.1, 0.4, 0.8];
    return t < 0.4 ? mix(UP(0), load, ease(t / 0.24)) : t < 0.95 ? mix(load, tuck, ease((t - 0.4) / 0.16)) : t < 1.3 ? mix(tuck, land, ease((t - 0.86) / 0.16)) : mix(land, UP(t), ease((t - 1.3) / 0.35)); } },
  knees: { name: 'Knee slide', slide: 3.4, pose: (t) => { const down = [-0.42, 0, 0, 0.02, 0.02, 1.62, 1.62, 0.22, 0.22, 0.5, 0.5, 1.25, 1.25, 0.15, 0.25, -0.6]; return mix(UP(0), down, ease(t / 0.3)); } },
  statue: { name: 'Statue', pose: (t) => mix(UP(0), [0.1, -0.12, -0.45, 1.55, 0.02, 1.9, 0.08, 0.1, 0.05, 1.55, -0.55, 0.1, 0.35, 0.06, 1.7, 0.9], ease(t / 0.4)) },
  bow: { name: 'Take a bow', pose: (t) => { const k = ease((t % 1.7) / 0.5) * (1 - ease(((t % 1.7) - 0.95) / 0.45)); return mix([-0.05, 0, 0, 0.05, 0.05, 0.12, 0.12, 0.08, 0.08, 1.2, 1.2, 1.3, 1.3, 0.2, 0.3, 0.2], [1.25, 0, 0, 0.3, -0.15, 0.35, 0.1, 0.08, 0.08, 0.9, -0.5, 0.2, 0.3, 1.4, 0.4, 0.2], k); } },
};
export const celebrate = UP;
export const catchBreath = (t) => { const g = stand(t, { w: shift(t, 2.6) * 0.5, wide: 0.1, lean: 0.86 + 0.05 * sin(t * 4), bend: 0.5 }); g[15] = 0.15 + 0.15 * sin(t * 0.8); return onKnee(onKnee(g, 0), 1); };
// ---- getting up. Each step: when (0 to 1), and the shape he is in. He faces the way he will be facing when he stands.
const floor = (g, k, x, z, el) => hand(g, k, [x, 0.05 - seat(g), z], el);
const FACE_DOWN = [ // press up, a knee under him, foot flat, and drive
  [0, floor(floor([1.47, 0, 0, -1.5, -1.42, 0.12, 0.25, 0.14, 0.2, 0, 0, 0, 0, 0, 0, 0.4], 0, -0.34, 0.4), 1, 0.36, 0.34)],
  [0.24, floor(floor([1.16, 0, 0.05, -0.8, -0.7, 0.75, 0.85, 0.12, 0.14, 0, 0, 0, 0, 0, 0, 0.5], 0, -0.25, 0.5), 1, 0.25, 0.48)],
  [0.5, floor([1.2, -0.08, 0.2, 1.35, 0.02, 1.95, 1.52, 0.16, 0.1, 0.9, 0, 0.4, 0, 0.9, 0, 0.6], 1, 0.24, 0.52)],
  [0.74, onKnee([0.86, -0.05, 0.1, 1.0, 0.28, 1.25, 1.12, 0.16, 0.08, 0, 0.1, 0, 0.3, 0, 0.6, 0.6], 0)],
  [1, [0.2, 0, 0, 0.24, 0.08, 0.36, 0.3, 0.08, 0.08, 0.15, 0.05, 0.25, 0.2, 0.5, 0.4, 0.7]],
];
const ON_HIS_BACK = [ // knees up, a hand behind him, rocks forward onto his feet
  [0, floor(floor([-1.5, 0, 0, 1.5, 1.42, 0.1, 0.3, 0.14, 0.2, 0, 0, 0, 0, 0, 0, 0.8], 0, -0.46, -0.2), 1, 0.44, -0.3)],
  [0.28, floor([-0.62, 0.1, 0.25, 2.05, 1.7, 1.2, 0.6, 0.12, 0.18, 1.3, 0, 0.3, 0, 0.4, 0, 0.6], 1, 0.34, -0.36, [0.8, 0.2, -0.8])],
  [0.54, floor([0.6, 0.16, 0.2, 1.95, 1.62, 2.4, 2.3, 0.2, 0.26, 1.2, 0, 0.3, 0, 0.5, 0, 0.7], 1, 0.42, 0.12)],
  [0.76, onKnee([0.8, 0, 0.05, 1.05, 0.7, 1.5, 1.35, 0.16, 0.14, 0.5, 0, 0.3, 0, 0.8, 0, 0.7], 1)],
  [1, [0.2, 0, 0, 0.24, 0.08, 0.36, 0.3, 0.08, 0.08, 0.15, 0.05, 0.25, 0.2, 0.5, 0.4, 0.7]],
];
const LAG = (i) => (i === 15 ? -0.03 : i < 3 ? 0 : i < 9 ? -0.03 : 0.025); // head and legs first, hands last
// The hands go from place to place, not from angle to angle, or a planted one would skate about. Heights are off the turf.
for (const K of [FACE_DOWN, ON_HIS_BACK]) for (const key of K) { const g = key[1], up = seat(g); key[2] = [0, 1].map((k) => { const [s, e, h] = arm(g, k), d = h.map((v, i) => v - s[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = ((e[0] - s[0]) * d[0] + (e[1] - s[1]) * d[1] + (e[2] - s[2]) * d[2]) / l, p = e.map((v, i) => v - s[i] - d[i] * t), n = hypot(...p) || 1; return [h[0], h[1] + up, h[2], p[0] / n, p[1] / n, p[2] / n]; }); }
export function rise(u, back) {
  const K = back ? ON_HIS_BACK : FACE_DOWN, g = new Array(22).fill(0), at = (i, get) => { const t = max(0, Math.min(1, u - LAG(i))); let k = K.length - 2; while (k > 0 && K[k][0] > t) k--; const p = get(K[k]) || 0, q = get(K[k + 1]) || 0; return p + (q - p) * ease((t - K[k][0]) / (K[k + 1][0] - K[k][0])); };
  for (let i = 0; i < 20; i++) if (i < 9 || i > 14) g[i] = at(i, (e) => e[1][i]);
  const up = seat(g); for (let k = 0; k < 2; k++) { const v = [0, 1, 2, 3, 4, 5].map((i) => at(9, (e) => e[2][k][i])); hand(g, k, [v[0], v[1] - up, v[2]], [v[3], v[4], v[5]]); }
  return g;
}
// Sat up and nursing a leg that will not hold him. side: which one
export const sitHurt = (t, side) => { const i = side > 0 ? 1 : 0, g = [0.32 + 0.05 * sin(t * 2.6), 0.06 * sin(t * 1.3), 0, 1.5, 1.5, 0.2, 0.2, 0.2, 0.2, 0, 0, 0, 0, 0, 0, -0.4 + 0.3 * sin(t * 1.7), 0]; g[3 + i] = 2.0; g[5 + i] = 1.15; g[4 - i] = 1.52; g[6 - i] = 0.12; const m = i ? 1 : -1; hand(g, 0, [m * 0.13 - 0.07, 0.24, 0.42]); return hand(g, 1, [m * 0.13 + 0.07, 0.2, 0.42]); };
// ---- what they do about it
export const CROW = [ // the man who made the tackle
  (t) => { const g = FLEX(t), w = shift(t, 0.9); g[1] = 0.1 * w; g[18] = 0.08 * w; return g; },
  (t) => { const b = Math.abs(sin(t * 5)), g = stand(t, { w: 0.5 * sin(t * 2.5), wide: 0.14, lean: 0.18 - 0.2 * b, bend: 0.5 - 0.35 * b }); g[15] = -0.6 * b; hand(g, 0, [-0.3, 0.3 - 0.1 * b, 0.32 - 0.1 * b]); return hand(g, 1, [0.26, 0.42 + 0.56 * b, 0.32 - 0.12 * b]); }, // pumps his fist
  (t) => { const g = stand(t, { w: shift(t, 1.6) * 0.6, wide: 0.1, lean: -0.06 }), b = max(0, sin(t * 11)); hand(g, 0, [0.02, 0.36, 0.21 + 0.13 * b]); hand(g, 1, [0.03, 0.27, 0.21 + 0.13 * max(0, -sin(t * 11))]); return g; }, // beats his chest
  (t) => { const g = stand(t, { w: 0.4, wide: 0.08, lean: -0.05 }), u = ease(t / 0.4); g[15] = -0.7 * u; hand(g, 1, [0.2 - 0.05 * u, 0.4 + 0.6 * u, 0.2]); return onHips(g, 0); }, // one finger to the sky
];
export const GLUM = [hips, headHeld, slump, (t) => catchBreath(t)];
export const pound = (t) => { const b = Math.abs(sin(t * 4)), g = [1.0, 0, 0.15 * b, 0.05, 0.05, 1.62, 1.62, 0.14, 0.14, 0, 0, 0, 0, 0, 0, -0.3]; floor(g, 0, -0.26, 0.5); return hand(g, 1, [0.24, 0.05 - seat(g) + 0.42 * b, 0.5]); }; // on his knees, fist into the turf
// Bent over with a hand out to him. at: where the other man's hand is, from this man's hips.
export const lend = (t, at) => { const g = stand(t, { w: 0.4, wide: 0.12, lean: 0.62, bend: 0.5, fore: 0.12 }); g[15] = 0.2; onKnee(g, 0); return hand(g, 1, at || [0.1, -0.1, 0.55]); };
// Up again: a shake of the head, brushes himself down.
export const dust = (t, w) => { const g = stand(t, { w, wide: 0.07, lean: 0.16 + 0.1 * sin(t * 1.3) }), b = sin(t * 9); g[15] = -0.2; hand(g, 0, [-0.1, 0.12 + 0.07 * b, 0.2]); return hand(g, 1, [0.12, 0.0 - 0.07 * b, 0.21]); };
// Soaking it up after a score, on the move.
export const lap = (ph, v, t) => { const g = v > 2.2 ? run(ph, max(0.15, v / 9), true) : stroll(ph, v, 'proud'), up = 0.5 + 0.5 * sin(t * 1.6); g[15] = -0.3; hand(g, 0, [-0.42 - 0.12 * up, 0.62 + 0.3 * up, 0.12], [-1, -0.5, 0]); g[10] = 0.22; g[12] = 0.14; g[14] = 1.95; g[21] = 0; return g; };
export const salute = (t) => { const w = shift(t, 1.1), g = stand(t, { w, wide: 0.1, lean: -0.08 }), b = sin(t * 7); g[15] = -0.5; hand(g, 0, [-0.34, 0.8 + 0.08 * b, 0.12 + 0.04 * b], [-1, -0.4, 0]); g[10] = 0.22; g[12] = 0.14; g[14] = 1.95; g[21] = 0; return g; };

// Mirror a pose left-to-right (ball carried in the other arm).
export const mirror = (g) => [g[0], -g[1], -g[2], g[4], g[3], g[6], g[5], g[8], g[7], g[10], g[9], g[12], g[11], g[14], g[13], g[15], g[16] || 0, -(g[17] || 0), -(g[18] || 0), -(g[19] || 0), g[21] || 0, g[20] || 0];
// Straight-arm to one side while running. side: -1 left, 1 right
export const stiff = (ph, side) => { const r = run(ph, 0.95, true), i = side > 0 ? 1 : 0; r[0] = 0.34; r[1] = side * 0.2; r[2] = -side * 0.55; r[9 + i] = 1.32; r[11 + i] = 0.95; r[13 + i] = 0.02; if (side > 0) { r[9] = 0.15; r[11] = 0.12; r[13] = 1.95; } return r; };
// Bend a running pose around an injured leg: stiff knee, short stride, and a
// dip of the whole body each time weight lands on it.
export function limpOn(g, side, sev, ph) {
  const i = side > 0 ? 1 : 0, s = side > 0 ? cos(ph) : -cos(ph); // 1 with that foot under the hips
  g[3 + i] = 0.12 + (g[3 + i] - 0.3) * (1 - 0.5 * sev);
  g[5 + i] = 0.12 + g[5 + i] * (1 - 0.6 * sev);
  g[1] += side * 0.3 * sev * max(0, s) - side * 0.08 * sev; g[0] += 0.16 * sev;
  g[16] *= 1 - sev * (0.5 + 0.5 * max(0, s)); // no spring off that one
  return g;
}
