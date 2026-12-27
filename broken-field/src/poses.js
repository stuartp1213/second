// Pose targets the muscles aim for. Order matches P in body.js:
// lean roll twist | thighL thighR kneeL kneeR | splayL splayR | armL armR | abdL abdR | elbowL elbowR | look
const { sin, cos, max } = Math;

export function run(ph, s, carry) {
  const a = sin(ph), b = cos(ph), sw = 0.35 + 0.6 * s;
  return [
    0.12 + 0.2 * s, 0, a * 0.18 * s,
    0.18 + a * sw, 0.18 - a * sw,
    0.3 + 1.45 * s * max(0, b), 0.3 + 1.45 * s * max(0, -b),
    0.03, 0.03,
    -a * 0.9 * s, carry ? 0.15 + a * 0.12 : a * 0.9 * s,
    0.2, carry ? 0.12 : 0.2,
    1.5, carry ? 1.95 : 1.5, 0.8,
  ];
}
export const idle = (t, carry) => [0.06, 0, 0, 0.1 + 0.02 * sin(t * 2), -0.06, 0.16, 0.12, 0.12, 0.12, 0.1, 0.12, 0.2, 0.15, 0.4, carry ? 1.95 : 0.4, 0.8];
export const ready = (t) => [0.62 + 0.03 * sin(t * 3), 0, 0, 0.85, 0.75, 1.25, 1.2, 0.28, 0.28, 0.7, 0.7, 0.25, 0.25, 0.7, 0.7, 0.9];
export const juke = (d) => [0.38, d * 0.42, d * 0.35, d > 0 ? 0.15 : 0.7, d > 0 ? 0.7 : 0.15, d > 0 ? 0.35 : 1.2, d > 0 ? 1.2 : 0.35, d > 0 ? 0.55 : 0.1, d > 0 ? 0.1 : 0.55, 0.9, 0.15, 0.7, 0.12, 0.7, 1.95, 0.8];
export const spin = (ph) => [0.3, 0, 0, 0.55 + 0.3 * sin(ph), 0.25 - 0.3 * sin(ph), 1, 0.9, 0.1, 0.1, 0.5, 0.35, 0.1, 0.05, 1.9, 2, 0.8];
export const hurdle = () => [0.42, 0, 0.1, 1.75, 0.95, 0.75, 2.05, 0.05, 0.3, 0.9, 0.2, 0.8, 0.12, 0.6, 1.95, 0.8];
// Feet first, flat on the back hip, ball tucked.
export const slide = () => [-1.28, -0.12, 0.15, 1.56, 1.92, 0.06, 0.9, 0.05, 0.16, -0.7, 0.2, 0.75, 0.12, 0.3, 1.95, 0.2];
export const truck = (ph) => { const r = run(ph, 1, true); r[0] = 0.78; r[2] = 0.45; r[9] = 0.9; r[12] = 0.05; r[13] = 1.6; r[15] = 0.6; return r; };
export const showboat = (ph) => { const r = run(ph, 0.95, true); r[0] = -0.08; r[10] = 2.3; r[12] = 0.9; r[14] = 0.3; r[9] = 1.4; r[11] = 0.9; r[13] = 0.4; r[15] = 0; return r; };
export const reach = (ph, s) => { const r = run(ph, s, false); r[0] = 0.5; r[9] = r[10] = 1.35; r[11] = r[12] = 0.55; r[13] = r[14] = 0.35; r[15] = 0.9; return r; };
export const wrap = () => [0.72, 0, 0, 0.75, -0.35, 0.8, 0.4, 0.15, 0.15, 1.4, 1.4, 0.35, 0.35, 0.2, 0.2, 0.9];
export const dive = (low) => [low ? 1.5 : 1.12, 0, 0, low ? -1.3 : -0.8, low ? -1.1 : -0.55, 0.25, 0.45, 0.08, 0.08, 1.75, 1.75, 0.35, 0.35, 0.1, 0.1, 0.9];
export const stumble = (ph, s) => { const r = run(ph, 0.4 + 0.5 * s, true); r[0] = 0.85; r[9] = 1.1; r[11] = 0.9; r[13] = 0.3; r[15] = 0.6; return r; };
export const crouch = () => [0.95, 0, 0, 1.5, 0.9, 2.2, 1.9, 0.2, 0.2, 0.8, 0.8, 0.3, 0.3, 0.4, 0.4, 0.8];
export const celebrate = (t) => [-0.12, 0.08 * sin(t * 9), 0, 0.25 + 0.2 * sin(t * 9), 0.25 - 0.2 * sin(t * 9), 0.4, 0.4, 0.15, 0.15, 2.75, 2.85, 0.35, 0.35, 0.2, 0.2, -1];
export const catchBreath = (t) => [0.75 + 0.04 * sin(t * 4), 0, 0, 0.3, 0.3, 0.4, 0.4, 0.15, 0.15, 0.75, 0.75, 0.1, 0.1, 0, 0, 0.2];

// Mirror a pose left-to-right (ball carried in the other arm).
export const mirror = (g) => [g[0], -g[1], -g[2], g[4], g[3], g[6], g[5], g[8], g[7], g[10], g[9], g[12], g[11], g[14], g[13], g[15]];
// Straight-arm to one side while running. side: -1 left, 1 right
export const stiff = (ph, side) => { const r = run(ph, 0.95, true), i = side > 0 ? 1 : 0; r[0] = 0.3; r[1] = side * 0.14; r[2] = -side * 0.5; r[9 + i] = 1.45; r[11 + i] = 0.6; r[13 + i] = 0.02; if (side > 0) { r[9] = 0.15; r[11] = 0.12; r[13] = 1.95; } return r; };
// Bend a running pose around an injured leg: stiff knee, short stride, and a
// dip of the whole body each time weight lands on it.
export function limpOn(g, side, sev, ph) {
  const i = side > 0 ? 1 : 0, s = side > 0 ? -Math.sin(ph) : Math.sin(ph);
  g[3 + i] = 0.12 + (g[3 + i] - 0.18) * (1 - 0.5 * sev);
  g[5 + i] = 0.12 + g[5 + i] * (1 - 0.6 * sev);
  g[1] += side * 0.3 * sev * Math.max(0, s) - side * 0.08 * sev; g[0] += 0.16 * sev;
  return g;
}
