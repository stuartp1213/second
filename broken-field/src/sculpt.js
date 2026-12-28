// The football player, sculpted once at load. Muscles, pads, cloth and helmet
// are described as blended solids in a rest pose, then turned into one mesh
// whose vertices know which bones move them. No model files.
// Rest pose: origin at the hips, x right, y up, facing -z, arms held out a little.
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { BufferGeometry, BufferAttribute, CatmullRomCurve3, TubeGeometry, SphereGeometry, BoxGeometry, Vector3 } from '../vendor/three.module.min.js';

const { sin, cos, min, max, abs, sqrt, hypot, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

// Bones, in the order the skinning texture holds them.
export const B = { HEAD: 0, CHEST: 1, HIPS: 2, UAL: 3, UAR: 4, FAL: 5, FAR: 6, THL: 7, THR: 8, SHL: 9, SHR: 10, FTL: 11, FTR: 12 };
export const BONES = 13;
// Which way limbs hang in the rest pose, for the right-hand side.
const ARM = 35 * PI / 180, LEG = 6 * PI / 180;
export const REST = { arm: [sin(ARM), -cos(ARM)], leg: [sin(LEG), -cos(LEG)], chest: [0, 0.48, 0], head: [0, 0.71, 0], shoulder: [0.215, 0.48], hip: [0.1, -0.04], uarm: 0.32, farm: 0.285, thigh: 0.44, shin: 0.42, ankle: 0.09 };
const S = REST.shoulder, H = REST.hip, aD = REST.arm, lD = REST.leg;
const arm = (t, z = 0, o = 0) => [S[0] + aD[0] * t - aD[1] * o, S[1] + aD[1] * t + aD[0] * o, z]; // t along, o outward
const leg = (t, z = 0, o = 0) => [H[0] + lD[0] * t - lD[1] * o, H[1] + lD[1] * t + lD[0] * o, z];
export const BIND = (() => { const m = (p, k) => [p[0] * k, p[1], p[2]], e = arm(REST.uarm), k = leg(REST.thigh), f = leg(REST.thigh + REST.shin), s = arm(0), h = leg(0); return [REST.head, REST.chest, [0, 0, 0], m(s, -1), s, m(e, -1), e, m(h, -1), h, m(k, -1), k, m(f, -1), f]; })();

// ---- solids: signed distance, negative inside. x is mirrored, so limbs are modelled once.
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const cone = (x, y, z, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); };
const egg = (x, y, z, c, rx, ry, rz) => { const px = x - c[0], py = y - c[1], pz = z - c[2], k0 = hypot(px / rx, py / ry, pz / rz), k1 = hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz)); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const brick = (x, y, z, c, hx, hy, hz, r) => { const qx = abs(x - c[0]) - hx + r, qy = abs(y - c[1]) - hy + r, qz = abs(z - c[2]) - hz + r; return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r; };

// Along-the-limb distances, and how thick things are there.
const armT = (x, y) => (x - S[0]) * aD[0] + (y - S[1]) * aD[1], legT = (x, y) => (x - H[0]) * lD[0] + (y - H[1]) * lD[1];
export const SLEEVE = 0.15, KNEE = 0.5, WRIST = 0.545; // where the sleeve, the pants and the bare forearm end

const A = { d1: arm(0.045, 0.004), u0: arm(0.03), u1: arm(0.3), bi: arm(0.205, -0.026), tr: arm(0.18, 0.028, 0.006), e: arm(0.32), f0: arm(0.33), f1: arm(0.575), fb: arm(0.39, -0.006, 0.012), fx: arm(0.385, 0.016, -0.012), s0: arm(-0.02), s1: arm(SLEEVE) };
const L = { t0: leg(0.03), t1: leg(0.42), q: leg(0.18, -0.04, 0.0), vo: leg(0.24, -0.016, 0.034), v: leg(0.335, -0.034, -0.026), hs: leg(0.2, 0.044, 0.016), hi: leg(0.22, 0.04, -0.024), pad: leg(0.19, -0.082, 0.004), k: leg(0.44, -0.006), kp: leg(0.44, -0.034), c: leg(0.555, 0.034, 0.02), ci: leg(0.575, 0.03, -0.018), sh: leg(0.6, -0.018, 0), s0: leg(0.45), s1: leg(0.83, 0.006), cu: leg(KNEE) };

function armSolid(x, y, z, t) {
  let d = cone(x, y, z, A.u0, A.u1, 0.062, 0.046);
  d = smin(d, egg(x, y, z, A.d1, 0.08, 0.086, 0.078), 0.05);
  d = smin(d, egg(x, y, z, A.bi, 0.047, 0.08, 0.047), 0.022);
  d = smin(d, egg(x, y, z, A.tr, 0.046, 0.092, 0.044), 0.022);
  d = smin(d, cone(x, y, z, A.f0, A.f1, 0.05, 0.033), 0.025);
  d = smin(d, egg(x, y, z, A.fb, 0.046, 0.085, 0.046), 0.025);
  d = smin(d, egg(x, y, z, A.fx, 0.04, 0.09, 0.04), 0.02);
  // a cut-off sleeve, stretched over the arm
  let s = cone(x, y, z, A.s0, A.s1, 0.086, 0.07) + 0.002 * sin(t * 120 + z * 46); s = smax(s, t - SLEEVE, 0.008);
  return min(d, s);
}
function legSolid(x, y, z, t) {
  let d = cone(x, y, z, L.t0, L.t1, 0.094, 0.056);
  d = smin(d, egg(x, y, z, L.q, 0.062, 0.18, 0.062), 0.03);
  d = smin(d, egg(x, y, z, L.vo, 0.05, 0.16, 0.06), 0.022);
  d = smin(d, egg(x, y, z, L.v, 0.04, 0.07, 0.042), 0.02);
  d = smin(d, egg(x, y, z, L.hs, 0.05, 0.165, 0.055), 0.022);
  d = smin(d, egg(x, y, z, L.hi, 0.048, 0.16, 0.056), 0.022);
  d = smin(d, egg(x, y, z, L.pad, 0.052, 0.09, 0.018), 0.012); // thigh pad under the pants
  d = smin(d, egg(x, y, z, L.k, 0.06, 0.068, 0.06), 0.03);
  d = smin(d, egg(x, y, z, L.kp, 0.043, 0.055, 0.032), 0.014);
  d = min(d, smax(cone(x, y, z, L.k, L.cu, 0.066, 0.061), t - KNEE, 0.006)); // hem
  let s = cone(x, y, z, L.s0, L.s1, 0.057, 0.039);
  s = smin(s, egg(x, y, z, L.c, 0.05, 0.11, 0.054), 0.026);
  s = smin(s, egg(x, y, z, L.ci, 0.048, 0.105, 0.052), 0.022);
  s = smin(s, egg(x, y, z, L.sh, 0.036, 0.13, 0.034), 0.02);
  return smin(d, s, 0.012);
}
function torso(x, y, z) {
  // hips and backside
  let d = egg(x, y, z, [0, 0.0, 0.0], 0.152, 0.12, 0.112);
  d = smin(d, egg(x, y, z, [0.07, -0.05, 0.058], 0.079, 0.094, 0.082), 0.03);
  // jersey: tucked in, a little loose at the waist
  const loose = 0.0045 * sin(y * 74 + 3 * sin(x * 17 + z * 11)) * smooth(0.3, 0.13, y) * smooth(0.03, 0.09, y);
  d = smin(d, egg(x, y, z, [0, 0.14, 0], 0.168, 0.17, 0.121), 0.05) + loose;
  d = smin(d, egg(x, y, z, [0, 0.31, 0], 0.18, 0.18, 0.132), 0.07);
  d = smin(d, egg(x, y, z, [0.125, 0.29, 0.04], 0.062, 0.15, 0.076), 0.05);              // the big muscles down the sides of the back
  // shoulder pads: breast and back plates, the yoke sloping off the neck, and a wide cap over each shoulder
  d = smin(d, egg(x, y, z, [0.078, 0.43, -0.075], 0.125, 0.122, 0.078), 0.035);
  d = smin(d, egg(x, y, z, [0.085, 0.44, 0.066], 0.135, 0.132, 0.08), 0.035);
  d = smin(d, cone(x, y, z, [0, 0.528, 0.006], [0.215, 0.492, 0.004], 0.094, 0.092), 0.035);
  let cap = egg(x, y, z, [0.262, 0.478, 0.002], 0.132, 0.104, 0.132); cap = smax(cap, 0.432 + 0.3 * max(0, 0.3 - x) - y, 0.016); // cut off flat underneath, standing proud of the arm
  d = smin(d, cap, 0.022);
  // open collar
  return smax(d, 0.082 - hypot(x, z * 0.95 + 0.012) - max(0, 0.54 - y) * 2.2, 0.018);
}
const neck = (x, y, z) => min(cone(x, y, z, [0, 0.46, 0.014], [0, 0.7, 0], 0.08, 0.072), cone(x, y, z, [0, 0.59, 0.03], [0.12, 0.5, 0.03], 0.042, 0.03));
const bodySolid = (x, y, z) => { x = abs(x); const ta = armT(x, y), tl = legT(x, y); let d = smin(torso(x, y, z), legSolid(x, y, z, tl), 0.035); d = smin(d, armSolid(x, y, z, ta), 0.022); return min(d, neck(x, y, z)); };

const PALM = arm(0.575, -0.004), GRIP = arm(0.628, -0.026), KNUCK = arm(0.61, 0.002), CUFF0 = arm(0.495), CUFF1 = arm(0.545);
const REACH = 0.045; // the hand was drawn on a shorter arm
const handSolid = (x, y, z) => { x = abs(x) - aD[0] * REACH; y -= aD[1] * REACH;
  let d = smin(egg(x, y, z, PALM, 0.026, 0.05, 0.043), cone(x, y, z, CUFF0, CUFF1, 0.041, 0.034), 0.02);
  for (let i = 0; i < 4; i++) { const w = (i - 1.5) * 0.0205; d = smin(d, cone(x, y, z, arm(0.607, w - 0.002, 0.004), arm(0.648 - abs(i - 1.3) * 0.006, w - 0.004, -0.008), 0.0125, 0.0115), 0.007); d = smin(d, cone(x, y, z, arm(0.648 - abs(i - 1.3) * 0.006, w - 0.004, -0.008), arm(0.655 - abs(i - 1.3) * 0.006, w - 0.004, -0.034), 0.0115, 0.0105), 0.005); } // fingers half curled
  d = smin(d, cone(x, y, z, arm(0.565, -0.036, -0.006), arm(0.607, -0.062, -0.022), 0.0145, 0.0125), 0.012);
  return d; };

const FOOT = leg(REST.thigh + REST.shin), F = (dx, dy, dz) => [FOOT[0] + dx, FOOT[1] + dy, dz], SOLE = FOOT[1] - REST.ankle;
const shoeSolid = (x, y, z) => { x = abs(x);
  let d = cone(x, y, z, F(0, -0.004, 0.006), F(0, 0.03, 0.006), 0.046, 0.043);                       // ankle collar
  d = smin(d, egg(x, y, z, F(0, -0.04, 0.03), 0.042, 0.052, 0.052), 0.03);
  d = smin(d, cone(x, y, z, F(0, -0.022, -0.02), F(0.004, -0.056, -0.13), 0.044, 0.036), 0.03);
  d = smin(d, egg(x, y, z, F(0.004, -0.058, -0.135), 0.05, 0.034, 0.062), 0.03);
  const sole = brick(x, y, z, F(0.002, -0.081, -0.058), 0.047 - 0.1 * max(0, -0.02 - z) * 0.08, 0.011, 0.133, 0.01);
  d = min(smax(d, SOLE + 0.012 - y, 0.004), sole);
  for (const [sx, sz] of [[0.027, -0.155], [-0.025, -0.15], [0.03, -0.1], [-0.027, -0.095], [0.024, 0.045], [-0.022, 0.045]]) d = min(d, cone(x, y, z, F(sx, -0.088, sz), F(sx, -0.1, sz), 0.0095, 0.0065)); // studs
  return d; };

const face = (x, y, z) => { const ax = abs(x);
  let d = egg(x, y, z, [0, 0.735, 0.006], 0.09, 0.118, 0.106);
  d = smin(d, egg(x, y, z, [0, 0.655, -0.03], 0.062, 0.05, 0.062), 0.05);              // jaw
  d = smin(d, egg(x, y, z, [0, 0.632, -0.074], 0.026, 0.019, 0.02), 0.022);            // chin
  d = smin(d, egg(ax, y, z, [0.047, 0.697, -0.068], 0.027, 0.021, 0.024), 0.022);      // cheekbones
  d = smax(d, -egg(ax, y, z, [0.0345, 0.7285, -0.112], 0.024, 0.0165, 0.02), 0.014);   // eye sockets
  d = smin(d, cone(ax, y, z, [0.012, 0.7535, -0.099], [0.052, 0.752, -0.083], 0.0095, 0.0085), 0.013); // brow
  d = smin(d, cone(x, y, z, [0, 0.744, -0.096], [0, 0.699, -0.119], 0.0105, 0.0155), 0.013); // nose
  d = smin(d, egg(ax, y, z, [0.0125, 0.695, -0.108], 0.0095, 0.008, 0.01), 0.008);
  const lip = 0.6625 + 0.05 * ax; d = smin(d, egg(x, y, z, [0, 0.67, -0.0925], 0.0255, 0.0065, 0.011), 0.008); d = smin(d, egg(x, y, z, [0, 0.6545, -0.0905], 0.021, 0.0075, 0.011), 0.008);
  return smax(d, -egg(x, y, z, [0, lip, -0.106], 0.027, 0.0022, 0.013), 0.004); };
const helmet = (x, y, z) => { const ax = abs(x);
  let d = egg(x, y, z, [0, 0.752, 0.02], 0.133, 0.138, 0.163);
  d = smin(d, egg(ax, y, z, [0.088, 0.668, 0.006], 0.04, 0.07, 0.085), 0.045);          // ear and jaw flaps
  d = smin(d, brick(x, y, z, [0, 0.862, 0.03], 0.02, 0.026, 0.09, 0.02), 0.02);          // ridge
  d = smax(d, -egg(x, y, z, [0, 0.738, 0.016], 0.113, 0.122, 0.138), 0.004);              // hollow
  d = smax(d, -brick(x, y, z, [0, 0.688, -0.15], 0.081, 0.09, 0.122, 0.035), 0.012);     // face opening
  d = smax(d, 0.625 + 0.25 * max(0, z) - y, 0.012);                                      // open underneath, higher at the back
  d = smax(d, -egg(ax, y, z, [0.135, 0.722, 0.012], 0.02, 0.017, 0.017), 0.006);         // ear hole
  return d; };
const strap = (x, y, z) => smin(egg(x, y, z, [0, 0.633, -0.085], 0.032, 0.021, 0.02), cone(abs(x), y, z, [0.02, 0.637, -0.08], [0.094, 0.678, -0.045], 0.0075, 0.0075), 0.01);

// ---- surface nets: one vertex per grid cell the surface passes through
function mesh(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), BL = 4;
  for (let k0 = 0; k0 < nz; k0 += BL) for (let j0 = 0; j0 < ny; j0 += BL) for (let i0 = 0; i0 < nx; i0 += BL) { // skip blocks well clear of the surface
    const mid = f(lo[0] + (i0 + BL / 2 - 0.5) * h, lo[1] + (j0 + BL / 2 - 0.5) * h, lo[2] + (k0 + BL / 2 - 0.5) * h), far = abs(mid) > h * BL * 1.5;
    for (let k = k0; k < min(nz, k0 + BL); k++) for (let j = j0; j < min(ny, j0 + BL); j++) for (let i = i0; i < min(nx, i0 + BL); i++) v[at(i, j, k)] = far ? mid : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], c = new Float32Array(8), g = [0, 0, 0];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = v[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, e = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a || (c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); e++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / e) * h, lo[1] + (j + sy / e) * h, lo[2] + (k + sz / e) * h);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] < 0;
    const quad = (p, q, r, s) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; a ? idx.push(p, q, r, p, r, s) : idx.push(p, r, q, p, s, r); };
    if (a !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    if (a !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    if (a !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  // sit every vertex exactly on the surface and take its slope as the normal
  const P = new Float32Array(pos), N = new Float32Array(P.length), eps = h * 0.35;
  for (let i = 0; i < P.length; i += 3) for (let pass = 0; pass < 2; pass++) {
    const x = P[i], y = P[i + 1], z = P[i + 2]; g[0] = f(x + eps, y, z) - f(x - eps, y, z); g[1] = f(x, y + eps, z) - f(x, y - eps, z); g[2] = f(x, y, z + eps) - f(x, y, z - eps);
    const l = hypot(g[0], g[1], g[2]) || 1; for (let q = 0; q < 3; q++) { g[q] /= l; N[i + q] = g[q]; } if (pass) break; const d = clamp(f(x, y, z), -h * 0.5, h * 0.5) * 0.9; for (let q = 0; q < 3; q++) P[i + q] -= g[q] * d;
  }
  const o = new BufferGeometry(); o.setAttribute('position', new BufferAttribute(P, 3)); o.setAttribute('normal', new BufferAttribute(N, 3)); o.setIndex(idx); return o;
}

// What each piece is, so the shader can dress it. Kept in step with players.js.
export const PART = { BODY: 0, GLOVE: 1, SHOE: 2, FACE: 3, HELMET: 4, MASK: 5, EYE: 6, IRIS: 7, CROSS: 8, STRAP: 9, BROW: 10 };

// Bone influences for a point on the body: [bone, weight] pairs.
function weigh(x, y, z) {
  const R = x > 0 ? 1 : 0, ax = abs(x), ta = armT(ax, y), tl = legT(ax, y), w = {};
  const dt = min(torso(ax, y, z), neck(ax, y, z)), da = armSolid(ax, y, z, ta), dl = legSolid(ax, y, z, tl);
  let onArm = smooth(-0.045, 0.045, dt - da) * smooth(-0.01, 0.1, ta), onLeg = smooth(-0.07, 0.05, dt - dl) * smooth(-0.03, 0.12, tl) * (y < 0.05 ? 1 : 0); if (ta > 0.2 && ax > 0.24) onArm = 1; if (tl > 0.17) onLeg = 1; if (da < dl - 0.05) onLeg = 0; if (dl < da - 0.05) onArm = 0;
  if (onArm > 0) { const f = smooth(REST.uarm - 0.055, REST.uarm + 0.055, ta); w[B.UAL + R] = onArm * (1 - f); w[B.FAL + R] = onArm * f; }
  if (onLeg > 0) { const s = smooth(REST.thigh - 0.075, REST.thigh + 0.065, tl); w[B.THL + R] = onLeg * (1 - s); w[B.SHL + R] = onLeg * s; }
  const rest = max(0, 1 - onArm - onLeg), up = smooth(0.02, 0.31, y), top = smooth(0.56, 0.66, y);
  w[B.HEAD] = rest * top; w[B.CHEST] = rest * (1 - top) * up; w[B.HIPS] = rest * (1 - top) * (1 - up);
  return Object.entries(w).filter((q) => q[1] > 0.01).map(([b, v]) => [+b, v]).sort((p, q) => q[1] - p[1]).slice(0, 3);
}
function dress(g, part, bones) {
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const p = g.attributes.position, n = p.count, bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), info = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = typeof bones === 'function' ? bones(x, y, z) : [[bones, 1]], sum = q.reduce((a, e) => a + e[1], 0); let left = 255;
    q.forEach(([b, v], k) => { bi[i * 4 + k] = b; left -= bw[i * 4 + k] = k === q.length - 1 ? left : Math.round(v / sum * 255); });
    const ax = abs(x), ta = armT(ax, y), tl = legT(ax, y), onArm = ax > 0.2 && ta > 0 && armSolid(ax, y, z, ta) < torso(ax, y, z) + 0.004;
    info[i * 3] = part; info[i * 3 + 1] = onArm ? ta : 0; info[i * 3 + 2] = y < 0 ? max(0, tl) : 0;
  }
  g.setAttribute('bone', new BufferAttribute(bi, 4)); g.setAttribute('weight', new BufferAttribute(bw, 4, true)); g.setAttribute('info', new BufferAttribute(info, 3)); return g;
}

// `h` is the finest detail kept on the body, in metres.
export function sculptPlayer(h = 0.018) {
  const side = (x) => (x > 0 ? 1 : 0), V = (x, y, z) => new Vector3(x, y, z), fine = h < 0.024;
  const body = mesh(bodySolid, [-0.64, -0.93, -0.22], [0.64, 0.66, 0.22], h), hands = mesh(handSolid, [-0.7, -0.19, -0.1], [0.7, 0.08, 0.07], fine ? h * 0.5 : h * 0.75), shoes = mesh(shoeSolid, [-0.27, -1.01, -0.23], [0.27, -0.83, 0.1], fine ? h * 0.62 : h * 0.8);
  const list = [dress(body, PART.BODY, weigh), dress(hands, PART.GLOVE, (x) => [[B.FAL + side(x), 1]]), dress(shoes, PART.SHOE, (x, y) => { const s = smooth(FOOT[1] - 0.01, FOOT[1] + 0.05, y); return [[B.FTL + side(x), 1 - s + 0.001], [B.SHL + side(x), s + 0.001]]; })];
  const hh = fine ? h * 0.58 : h * 0.72;
  list.push(dress(mesh(helmet, [-0.17, 0.6, -0.18], [0.17, 0.92, 0.21], hh), PART.HELMET, B.HEAD));
  if (fine) { // nobody can make these out from further away
    list.push(dress(mesh(face, [-0.11, 0.59, -0.15], [0.11, 0.87, 0.13], h * 0.38), PART.FACE, B.HEAD), dress(mesh(strap, [-0.12, 0.6, -0.12], [0.12, 0.7, -0.02], h * 0.5), PART.STRAP, B.HEAD));
    const bar = (pts, r, n = 14) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => V(...p))), n, r, 7), hoop = (y, w, d, z0, r = 0.0062) => bar([[-w, y + 0.012, z0], [-w * 0.86, y + 0.002, z0 - d * 0.62], [-w * 0.42, y - 0.002, z0 - d * 0.97], [0, y - 0.003, z0 - d * 1.03], [w * 0.42, y - 0.002, z0 - d * 0.97], [w * 0.86, y + 0.002, z0 - d * 0.62], [w, y + 0.012, z0]], r, 22);
    const cage = [hoop(0.692, 0.112, 0.118, -0.062), hoop(0.65, 0.113, 0.13, -0.052), hoop(0.612, 0.088, 0.108, -0.058), ...[-1, 1].flatMap((k) => [bar([[k * 0.033, 0.69, -0.176], [k * 0.034, 0.65, -0.18], [k * 0.029, 0.609, -0.162]], 0.0055, 6), bar([[k * 0.1, 0.765, -0.082], [k * 0.104, 0.73, -0.104], [k * 0.1, 0.692, -0.126]], 0.0055, 6)])];
    list.push(...cage.map((g) => dress(g, PART.MASK, B.HEAD)));
    for (const k of [-1, 1]) {
      const cx = k * 0.0345, cy = 0.7275, cz = -0.0865;
      list.push(dress(new SphereGeometry(0.0172, 16, 12).translate(cx, cy, cz + 0.001), PART.EYE, B.HEAD), dress(new SphereGeometry(0.0092, 12, 8).scale(1, 1, 0.42).translate(cx * 0.97, cy - 0.0008, cz - 0.0143), PART.IRIS, B.HEAD));
      list.push(...[-1, 1].map((d) => dress(new BoxGeometry(0.0085, 0.046, 0.01).rotateZ(d * 0.78).translate(cx * 1.05, cy, cz - 0.026), PART.CROSS, B.HEAD)));
      list.push(dress(bar([[k * 0.014, 0.7485, -0.1125], [k * 0.034, 0.7575, -0.1075], [k * 0.055, 0.7505, -0.089]], 0.0046, 6), PART.BROW, B.HEAD));
    }
  } else list.push(dress(new SphereGeometry(0.1, 8, 6).scale(0.86, 1.05, 1).translate(0, 0.72, 0), PART.FACE, B.HEAD));
  const g = mergeGeometries(list); g.computeBoundingSphere(); return g;
}
