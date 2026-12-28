// Pose targets the muscles aim for. Order matches P in body.js:
// lean roll twist | thighL thighR kneeL kneeR | splayL splayR | armL armR | abdL abdR | elbowL elbowR | look | lift
import { legs } from './gait.js';
const { sin, cos, max } = Math;

const ease = (u) => { const v = max(0, u < 1 ? u : 1); return v * v * (3 - 2 * v); };
const mix = (a, b, k) => a.map((v, i) => v + ((b[i] || 0) - v) * k);
// Swap the leg and splay columns, so a pose can be written for one side only.
const flipLegs = (g) => { const o = [...g]; o[1] = -g[1]; o[2] = -g[2]; [o[3], o[4], o[5], o[6], o[7], o[8]] = [g[4], g[3], g[6], g[5], g[8], g[7]]; return o; };

// Arms and shoulders swing against the legs.
export function run(ph, s, carry) {
  const [tl, tr, kl, kr, lift] = legs(ph, s), a = cos(ph - 0.35), w = 0.35 + 0.65 * s;
  return [
    0.12 + 0.26 * s, a * 0.05 * s, a * 0.32 * w,
    tl, tr, kl, kr,
    0.02, 0.02,
    0.05 - a * 1.15 * w, carry ? 0.22 + a * 0.24 * w : 0.05 + a * 1.15 * w,
    0.24, carry ? 0.12 : 0.24,
    1.5 - a * 0.45, carry ? 1.95 : 1.5 + a * 0.45, 0.85, lift,
  ];
}
export const idle = (t, carry) => [0.06, 0, 0, 0.1 + 0.02 * sin(t * 2), -0.06, 0.16, 0.12, 0.12, 0.12, 0.1, 0.12, 0.2, 0.15, 0.4, carry ? 1.95 : 0.4, 0.8];
export const ready = (t) => [0.62 + 0.03 * sin(t * 3), 0, 0, 0.85, 0.75, 1.25, 1.2, 0.28, 0.28, 0.7, 0.7, 0.25, 0.25, 0.7, 0.7, 0.9];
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
// Feet first, flat on the back hip, ball tucked.
export const slide = () => [-1.28, -0.12, 0.15, 1.56, 1.92, 0.06, 0.9, 0.05, 0.16, -0.7, 0.2, 0.75, 0.12, 0.3, 1.95, 0.2];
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
export const catchBreath = (t) => [0.75 + 0.04 * sin(t * 4), 0, 0, 0.3, 0.3, 0.4, 0.4, 0.15, 0.15, 0.75, 0.75, 0.1, 0.1, 0, 0, 0.2];

// Mirror a pose left-to-right (ball carried in the other arm).
export const mirror = (g) => [g[0], -g[1], -g[2], g[4], g[3], g[6], g[5], g[8], g[7], g[10], g[9], g[12], g[11], g[14], g[13], g[15], g[16]];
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
