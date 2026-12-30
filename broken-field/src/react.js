// What keeps a falling body alive. The muscles never let go completely: they pull the
// body toward a shape and the hands toward a place, whatever way up he happens to be.
// Everything here pushes one part of him against the rest, never against thin air, so
// it cannot carry him, turn him in flight or hold him up. Only the ground can do that.
import { J, N, NP } from './body.js';
const { sqrt, sin, cos, abs, min, max, hypot } = Math;
const clamp = (v, a, b) => max(a, min(b, v));

const R = new Float64Array(9), D = new Float64Array(N * 3), I = new Float64Array(6), W = [0, 0, 0], L = [0, 0, 0];
// I * W = L for a symmetric I (xx yy zz xy xz yz)
function solve3() {
  const [a, b, c, d, e, f] = I, A = b * c - f * f, B = e * f - d * c, C = d * f - e * b, det = a * A + d * B + e * C;
  if (abs(det) < 1e-9) { W[0] = W[1] = W[2] = 0; return; }
  W[0] = (A * L[0] + B * L[1] + C * L[2]) / det;
  W[1] = (B * L[0] + (a * c - e * e) * L[1] + (d * e - a * f) * L[2]) / det;
  W[2] = (C * L[0] + (d * e - a * f) * L[1] + (a * b - d * d) * L[2]) / det;
}

// Which way up is he? The turn that best lays the shape in b.target over the body, found by
// nudging the last answer (after Müller et al, "A robust method to extract the rotational part of deformations").
function turnOf(b, c, s) {
  const q = b.turn, x = b.x, T = b.target, A = new Float64Array(9);
  for (let i = 0; i < N; i++) { const w = 1 / b.inv[i], k = i * 3; for (let r = 0; r < 3; r++) for (let j = 0; j < 3; j++) A[r * 3 + j] += w * (x[k + r] - c[r]) * (T[k + j] - s[j]); }
  for (let n = 0; n < 4; n++) {
    matrix(q); let ox = 0, oy = 0, oz = 0, dot = 1e-9;
    for (let j = 0; j < 3; j++) { const rx = R[j], ry = R[3 + j], rz = R[6 + j], ax = A[j], ay = A[3 + j], az = A[6 + j]; ox += ry * az - rz * ay; oy += rz * ax - rx * az; oz += rx * ay - ry * ax; dot += rx * ax + ry * ay + rz * az; }
    const k = 1 / max(abs(dot), 1e-6); ox *= k; oy *= k; oz *= k; const w = hypot(ox, oy, oz); if (w < 1e-6) break;
    const h = min(w, 1.5) / 2, m = sin(h) / w, a = ox * m, e = oy * m, g = oz * m, v = cos(h), [X, Y, Z, V] = q;
    q[0] = v * X + a * V + e * Z - g * Y; q[1] = v * Y - a * Z + e * V + g * X; q[2] = v * Z + a * Y - e * X + g * V; q[3] = v * V - a * X - e * Y - g * Z;
    const l = hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] /= l;
  }
  matrix(q);
}
function matrix([x, y, z, w]) { R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }

// shape: a pose. hold: how hard he holds it. hands: [left, right], each null or [x, y, z, how hard].
export function strain(b, shape, hold, hands, dt) {
  const { x, v, target: T } = b, c = [0, 0, 0], s = [0, 0, 0], u = [0, 0, 0];
  b.pose(shape, 0, 0, 0, 0);
  for (let i = 0; i < N; i++) { const w = 1 / b.inv[i] / b.mass; for (let j = 0; j < 3; j++) { c[j] += w * x[i * 3 + j]; s[j] += w * T[i * 3 + j]; u[j] += w * v[i * 3 + j]; } }
  turnOf(b, c, s);
  // how he is tumbling as a whole, so that only movement within the body is damped
  spinOf(b, c, (i, j) => v[i * 3 + j] - u[j]); const wx = W[0], wy = W[1], wz = W[2];
  for (let i = 0; i < N; i++) {
    const k = i * 3, tx = T[k] - s[0], ty = T[k + 1] - s[1], tz = T[k + 2] - s[2], rx = x[k] - c[0], ry = x[k + 1] - c[1], rz = x[k + 2] - c[2];
    const h = i === J.HAL ? hands[0] : i === J.HAR ? hands[1] : null, t = b.tone[i], g = h ? 0 : hold * t, damp = (h ? 0.12 : 0.02 + 0.07 * min(1, hold * 160)) * t;
    for (let j = 0; j < 3; j++) {
      const whole = u[j] + (j === 0 ? wy * rz - wz * ry : j === 1 ? wz * rx - wx * rz : wx * ry - wy * rx);
      let pull = (c[j] + R[j * 3] * tx + R[j * 3 + 1] * ty + R[j * 3 + 2] * tz - x[k + j]) * g;
      if (h) pull += clamp(h[j] - x[k + j], -0.4, 0.4) * h[3] * t;
      D[k + j] = pull / dt + (whole - v[k + j]) * damp;
    }
  }
  // take out whatever would move or turn him as a whole
  const m = [0, 0, 0]; for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) m[j] += D[i * 3 + j] / b.inv[i] / b.mass;
  spinOf(b, c, (i, j) => D[i * 3 + j] - m[j]);
  for (let i = 0; i < N; i++) {
    const k = i * 3, rx = x[k] - c[0], ry = x[k + 1] - c[1], rz = x[k + 2] - c[2];
    v[k] += D[k] - m[0] - (W[1] * rz - W[2] * ry); v[k + 1] += D[k + 1] - m[1] - (W[2] * rx - W[0] * rz); v[k + 2] += D[k + 2] - m[2] - (W[0] * ry - W[1] * rx);
  }
}
function spinOf(b, c, vel) {
  I.fill(0); L.fill(0); const x = b.x;
  for (let i = 0; i < N; i++) {
    const k = i * 3, w = 1 / b.inv[i], rx = x[k] - c[0], ry = x[k + 1] - c[1], rz = x[k + 2] - c[2], a = vel(i, 0), e = vel(i, 1), g = vel(i, 2);
    I[0] += w * (ry * ry + rz * rz); I[1] += w * (rx * rx + rz * rz); I[2] += w * (rx * rx + ry * ry); I[3] -= w * rx * ry; I[4] -= w * rx * rz; I[5] -= w * ry * rz;
    L[0] += w * (ry * g - rz * e); L[1] += w * (rz * a - rx * g); L[2] += w * (rx * e - ry * a);
  }
  solve3();
}

//               lean roll twist | thighs     knees      splay       | arms       out         elbows    look
const BRACE = [0.25, 0, 0, 0.35, 0.1, 0.6, 0.75, 0.16, 0.16, 1.5, 1.5, 0.35, 0.35, 0.35, 0.35, 0.95, 0]; // chin up, legs trailing
const CURL = [0.75, 0, 0, 1.25, 1.05, 1.35, 1.2, 0.2, 0.2, 0.8, 0.8, 0.75, 0.75, 0.7, 0.7, 0, 0];        // going over backwards: chin and knees in
const ROLL = [0.5, 0, 0.15, 0.85, 0.6, 1.2, 1.0, 0.1, 0.1, 0.9, 0.9, 0.15, 0.15, 1.7, 1.7, 0.2, 0];     // keep it all tucked in
const NURSE = [0.6, 0.1, 0, 1.15, 0.75, 1.4, 1.0, 0.14, 0.14, 0.9, 0.9, 0.2, 0.2, 1.2, 1.2, 0.1, 0];
const SPRAWL = [0.05, 0, 0, 0.1, 0.2, 0.25, 0.5, 0.35, 0.3, 0.6, 0.3, 1.0, 1.1, 0.3, 0.5, 0.5, 0];
const HUG = [0.55, 0.1, 0.2, 0.35, -0.15, 0.7, 0.9, 0.2, 0.2, 1.35, 1.35, 0.55, 0.55, 0.75, 0.75, 0.6, 0];     // arms round him, head to one side, legs still pushing
const FOLD = [0.85, 0, 0, 1.25, 1.0, 1.0, 0.8, 0.18, 0.18, 1.0, 0.9, 0.5, 0.5, 0.6, 0.6, 0.1, 0];         // cut in half by it
const shape = new Float64Array(NP);

export function goDown(b, yaw) { b.turn = [0, sin(-yaw / 2), 0, cos(yaw / 2)]; b.sore = -1; }

// One step of falling. `a` is the player; opts: out (0..1, how far he was knocked senseless), ball (which hand has it, or 0),
// reach (stretch the ball for the line), held (per hand: already has hold of somebody), nurse (joint that hurts, or -1).
export function fall(a, dt, { out = 0, ball = 0, reach = false, held = [false, false], nurse = -1, hug = null, folded = false } = {}) {
  const b = a.body, { x, v } = b, t = a.limpT, P = J.PELVIS * 3, C = J.CHEST * 3;
  let effort = clamp((t - 0.05) / 0.16, 0, 1); // the blow lands first, then he does something about it
  if (out) effort *= 1 - out * clamp(1.6 - t, 0, 1) * 0.85;
  const speed = hypot(v[C] + v[P], v[C + 2] + v[P + 2]) / 2, drop = -(v[C + 1] + v[P + 1]) / 2, high = min(x[C + 1], x[J.HEAD * 3 + 1]) > 0.42 * b.scale, still = speed < 1.1 && abs(drop) < 0.6;
  a.restT = still ? (a.restT || 0) + dt : 0;
  const front = b.turn ? face(b.turn) : 0, hands = [null, null];
  let to, hold;
  if (hug && t < 1.6) { to = HUG; hold = 0.006; } else if (folded) { to = FOLD; hold = 0.0065; } else if (high && t < 2.5) { to = front > 0.35 ? CURL : BRACE; hold = 0.0055; } else if (a.restT < 0.35) { to = ROLL; hold = 0.004; } else if (nurse >= 0 && out < 0.9) { to = NURSE; hold = 0.0022; } else { to = SPRAWL; hold = 0.0008; }
  const k = 1 - Math.exp(-9 * dt), w = a.shape ??= Float64Array.from(to); for (let i = 0; i < 17; i++) { w[i] += (to[i] - w[i]) * k; shape[i] = w[i]; }
  if (to === NURSE) { shape[1] += 0.22 * sin(a.t * 3.1); shape[3] += 0.16 * sin(a.t * 4.3); shape[5] += 0.2 * sin(a.t * 3.7 + 1); } // rocks about
  for (let i = 0; i < 2; i++) {
    const s = (3 + i) * 3, m = i ? 1 : -1;
    if (held[i]) { hands[i] = null; continue; }
    if (ball === m) { // whatever else happens, look after the ball
      if (reach) hands[i] = [x[s], max(0.2, x[s + 1]), x[s + 2] - 0.56 * b.scale, 0.012 * effort];
      else { shape[9 + i] = 0.35; shape[11 + i] = 0.12; shape[13 + i] = 1.95; }
      continue;
    }
    if (to === BRACE || to === CURL || (to === FOLD && t > 0.25)) { // a hand out toward where the ground is coming from, on that hand's own side
      const l = 0.5 * b.scale, sx = x[s] - x[(4 - i) * 3], sz = x[s + 2] - x[(4 - i) * 3 + 2], f = min(0.7, speed * 0.11) / (speed || 1);
      hands[i] = [x[s] + ((v[C] * f) + sx * 0.35) * l, x[s + 1] - l, x[s + 2] + ((v[C + 2] * f) + sz * 0.35) * l, 0.009 * effort];
    } else if (to === NURSE) { const q = nurse * 3; hands[i] = [x[q] + m * 0.05, x[q + 1] + 0.07, x[q + 2], 0.0032 * effort]; if (nurse === J.ELL + i || nurse === J.HAL + i) hands[i] = null; }
  }
  strain(b, shape, hold * effort, hands, dt);
}
// 1 lying on his back, -1 flat on his face
const face = ([x, y, z, w]) => -2 * (y * z + x * w);
