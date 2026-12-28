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

// Costumes: what he wears instead of pads and a helmet. Null is football. Distances run down the arm, down the leg, or up from the hips.
// id: how the shader knows it. sleeve, shorts, sock: where each ends or starts. loose: how far the cloth stands off him.
export const FITS = {
  rugby:  { id: 1, sleeve: 0.2, shorts: 0.225, sock: 0.53, hem: -0.05, loose: 0.004, wide: 0.012, head: 'cap' },
  soccer: { id: 2, sleeve: 0.215, shorts: 0.32, sock: 0.52, hem: -0.085, loose: 0.012, wide: 0.022, head: 'band', guard: true },
};
let W = null; // the costume being cut at the moment

// Along-the-limb distances, and how thick things are there.
const armT = (x, y) => (x - S[0]) * aD[0] + (y - S[1]) * aD[1], legT = (x, y) => (x - H[0]) * lD[0] + (y - H[1]) * lD[1];
export const SLEEVE = 0.145, UNDER = 0.262, KNEE = 0.505, SOCK = 0.715, WRIST = 0.545; // where the sleeve, the pants and the bare forearm end

const A = { d1: arm(0.05, 0.002), u0: arm(0.03), u1: arm(0.3), bi: arm(0.2, -0.03, -0.002), tr: arm(0.175, 0.03, 0.008), e: arm(0.32), f0: arm(0.325), f1: arm(0.575), fb: arm(0.41, -0.008, 0.01), fx: arm(0.4, 0.014, -0.009), s0: arm(-0.01), s1: arm(SLEEVE) };
const L = { t0: leg(0.03), t1: leg(0.42), q: leg(0.17, -0.038, 0.002), vo: leg(0.22, -0.012, 0.04), v: leg(0.338, -0.034, -0.026), hs: leg(0.2, 0.044, 0.014), hi: leg(0.16, 0.012, -0.03), pad: leg(0.195, -0.09, 0.01), k: leg(0.44, -0.006), kp: leg(0.445, -0.038), c: leg(0.548, 0.036, 0.021), ci: leg(0.572, 0.032, -0.02), sh: leg(0.6, -0.016, 0), s0: leg(0.45), s1: leg(0.84, 0.006), gd: leg(0.63, -0.024, 0), cu: leg(KNEE) };

function armSolid(x, y, z, t) {
  let d = cone(x, y, z, A.u0, A.u1, 0.06, 0.041);
  d = smin(d, egg(x, y, z, A.d1, 0.076, 0.092, 0.076), 0.04);
  d = smin(d, egg(x, y, z, A.bi, 0.046, 0.076, 0.045), 0.016);
  d = smin(d, egg(x, y, z, A.tr, 0.046, 0.092, 0.043), 0.016);
  d = smin(d, cone(x, y, z, A.f0, A.f1, 0.045, 0.031), 0.02);
  const slim = W ? 0.9 : 1; d = smin(d, egg(x, y, z, A.fb, 0.0405 * slim, 0.105, 0.0415 * slim), 0.024);
  d = smin(d, egg(x, y, z, A.fx, 0.037 * slim, 0.1, 0.038 * slim), 0.02);
  if (W) { let s = cone(x, y, z, A.s0, arm(W.sleeve), 0.08, 0.071 + W.loose) + 0.0022 * sin(t * 62 + z * 34) * smooth(0.02, 0.12, t); s = smax(s, t - W.sleeve, 0.014); d = smin(d, cone(x, y, z, arm(0.2), arm(0.36), 0.046, 0.044), 0.03); return min(d, s); }
  // a short sleeve, stretched over the shoulder and gripping the arm
  let s = cone(x, y, z, A.s0, A.s1, 0.083, 0.0725) + 0.0016 * sin(t * 105 + z * 40); s = smax(s, t - SLEEVE, 0.007);
  d -= 0.0035 * smooth(UNDER + 0.004, UNDER - 0.004, t); // a tight undersleeve as far as the elbow
  return min(d, s);
}
function legSolid(x, y, z, t) {
  let d = cone(x, y, z, L.t0, L.t1, 0.092, 0.05);
  d = smin(d, egg(x, y, z, L.q, 0.066, 0.18, 0.066), 0.028);
  d = smin(d, egg(x, y, z, L.vo, 0.05, 0.155, 0.06), 0.02);
  d = smin(d, egg(x, y, z, L.v, 0.037, 0.066, 0.041), 0.016);
  d = smin(d, egg(x, y, z, L.hs, 0.05, 0.165, 0.056), 0.02);
  d = smin(d, egg(x, y, z, L.hi, 0.046, 0.15, 0.06), 0.03);
  if (W) { // bare knees, shorts, and socks pulled up to them
    d = smin(d, egg(x, y, z, L.k, 0.052, 0.062, 0.053), 0.026); let s = cone(x, y, z, L.s0, L.s1, 0.053, 0.036); s = smin(s, egg(x, y, z, L.c, 0.047, 0.1, 0.052), 0.02); s = smin(s, egg(x, y, z, L.ci, 0.045, 0.1, 0.05), 0.018); s = smin(s, egg(x, y, z, L.sh, 0.034, 0.13, 0.032), 0.018); if (W.guard) s = smin(s, egg(x, y, z, L.gd, 0.036, 0.098, 0.028), 0.012);
    s -= 0.0032 * smooth(W.sock - 0.004, W.sock + 0.004, t) + 0.004 * smooth(W.sock - 0.004, W.sock + 0.004, t) * smooth(W.sock + 0.052, W.sock + 0.044, t); d = smin(d, s, 0.01);
    let c = cone(x, y, z, L.t0, leg(W.shorts, 0.004, 0.004), 0.103, 0.088 + W.wide) + 0.003 * sin(z * 44 + x * 38 + t * 9) * smooth(0.06, 0.2, t); c = smax(c, t - W.shorts - 0.12 * (x - 0.1), 0.014); return min(d, c);
  }
  d = smin(d, egg(x, y, z, L.pad, 0.056, 0.1, 0.022), 0.01); // thigh pad under the pants
  d = smin(d, egg(x, y, z, L.k, 0.055, 0.066, 0.056), 0.026);
  d = smin(d, egg(x, y, z, L.kp, 0.043, 0.062, 0.031), 0.01); // and the knee pad
  d = min(d, smax(cone(x, y, z, L.k, L.cu, 0.0625, 0.0605), t - KNEE, 0.005)); // hem
  let s = cone(x, y, z, L.s0, L.s1, 0.053, 0.036);
  s = smin(s, egg(x, y, z, L.c, 0.047, 0.1, 0.052), 0.02);
  s = smin(s, egg(x, y, z, L.ci, 0.045, 0.1, 0.05), 0.018);
  s = smin(s, egg(x, y, z, L.sh, 0.034, 0.13, 0.032), 0.018);
  s -= 0.0055 * smooth(SOCK - 0.004, SOCK + 0.004, t) * smooth(SOCK + 0.05, SOCK + 0.042, t); // the short sock's cuff, turned over
  return smin(d, s, 0.01);
}
// The jersey's outline from hem to collar: height, half width, half depth, how far back its middle sits.
const TRUNK = [[0.04, 0.17, 0.128, 0.002], [0.11, 0.163, 0.124, 0.002], [0.18, 0.166, 0.124, 0], [0.31, 0.19, 0.136, 0], [0.4, 0.202, 0.142, 0.002], [0.48, 0.194, 0.128, 0.008], [0.7, 0.18, 0.11, 0.01]];
const T3 = [0, 0, 0]; const trunkAt = (y) => { let i = 0; while (i < TRUNK.length - 2 && y > TRUNK[i + 1][0]) i++; const a = TRUNK[i], b = TRUNK[i + 1], u = smooth(a[0], b[0], y) * 0.5 + clamp((y - a[0]) / (b[0] - a[0]), 0, 1) * 0.5; T3[0] = a[1] + (b[1] - a[1]) * u; T3[1] = a[2] + (b[2] - a[2]) * u; T3[2] = a[3] + (b[3] - a[3]) * u; return T3; };
export const HEM = 0.098, BELT = 0.05; // where the jersey stops, and the belt below it
export const VEE = [0.47, 1.12]; // the front of the collar: lowest point, and how steeply it climbs
// The same man without pads: his own shoulders and chest under a loose shirt, hanging out over the shorts.
const BARE = [[-0.1, 0.212, 0.152, 0.02], [0, 0.192, 0.143, 0.014], [0.11, 0.158, 0.121, 0.005], [0.18, 0.154, 0.116, 0], [0.31, 0.174, 0.124, 0], [0.4, 0.182, 0.124, 0.004], [0.48, 0.166, 0.108, 0.01], [0.7, 0.14, 0.092, 0.012]];
function shirtSolid(x, y, z) {
  let i = 0; while (i < BARE.length - 2 && y > BARE[i + 1][0]) i++; const a = BARE[i], b = BARE[i + 1], u = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), w = a[1] + (b[1] - a[1]) * u + W.loose * 0.6 * smooth(0.3, 0.05, y), q = a[2] + (b[2] - a[2]) * u + W.loose * 0.6 * smooth(0.3, 0.05, y), c = a[3] + (b[3] - a[3]) * u, px = x / w, pz = (z - c) / q, k0 = hypot(px, pz); let d = k0 < 1e-6 ? -min(w, q) : k0 * (k0 - 1) / hypot(px / w, pz / q);
  d += (0.004 * sin(y * 70 + 2.4 * sin(x * 14 + z * 11)) + 0.0035 * sin(x * 48 + z * 40 + y * 12)) * smooth(0.2, 0.02, y);
  d = smax(d, y - 0.5, 0.04);
  d = smin(d, egg(x, y, z, [0.118, 0.32, 0.035], 0.056, 0.13, 0.066), 0.05);       // down the sides of the back
  d = smin(d, egg(x, y, z, [0.077, 0.405, -0.072], 0.09, 0.076, 0.055), 0.04);     // chest
  d = smin(d, egg(x, y, z, [0.085, 0.42, 0.066], 0.092, 0.108, 0.056), 0.045);     // shoulder blades
  d = smin(d, cone(x, y, z, [0, 0.55, 0.018], [0.19, 0.487, 0.006], 0.062, 0.066), 0.045); // the slope off the neck
  d = smax(d, W.hem + 0.35 * x * x - y, 0.006);
  d = smax(d, 0.079 - hypot(x, z * 0.95 + 0.012) - max(0, 0.54 - y) * 2.2, 0.01);
  return z < 0.02 ? smax(d, min((y - VEE[0] - VEE[1] * x) * 0.66, 0.03 - z), 0.008) : d; // round at the back, a V at the front
}
function jersey(x, y, z) {
  if (W) return shirtSolid(x, y, z);
  const [w, q, c] = trunkAt(y), px = x / w, pz = (z - c) / q, k0 = hypot(px, pz), k1 = hypot(px / w, pz / q); let d = k1 < 1e-6 ? -min(w, q) : k0 * (k0 - 1) / k1;
  // cloth bunching above the hem and pulling from the armpits
  d += 0.0042 * sin(y * 82 + 2.6 * sin(x * 15 + z * 12)) * smooth(0.26, 0.13, y) - 0.006 * smooth(0.124, 0.104, y);
  d = smax(d, y - 0.5, 0.04);
  d = smin(d, egg(x, y, z, [0.122, 0.3, 0.05], 0.06, 0.14, 0.07), 0.05);              // the big muscles down the sides of the back
  // pads underneath: chest and shoulder-blade plates, the slope off the neck, and a neat cap over each shoulder
  d = smin(d, egg(x, y, z, [0.082, 0.4, -0.085], 0.098, 0.1, 0.06), 0.045);
  d = smin(d, egg(x, y, z, [0.088, 0.42, 0.078], 0.108, 0.118, 0.066), 0.045);
  d = smin(d, cone(x, y, z, [0, 0.522, 0.012], [0.195, 0.497, 0.006], 0.084, 0.08), 0.04);
  let cap = egg(x, y, z, [0.228, 0.492, 0.002], 0.106, 0.088, 0.116); cap = smax(cap, 0.435 + 0.28 * max(0, 0.28 - x) - y, 0.014); // cut off flat underneath, standing proud of the arm
  d = smin(d, cap, 0.028);
  d = smax(d, HEM + 0.25 * x * x - y, 0.013);
  // the back plate, showing through the cloth
  if (z > 0.02) { const qx = max(x - 0.078 + 0.22 * max(0, 0.36 - y), 0), qy = max(abs(y - 0.368) - 0.098, 0); d -= 0.008 * smooth(0.056, 0.036, hypot(qx, qy)) * smooth(0.02, 0.05, z); }
  // open collar: round at the back, a V at the front
  d = smax(d, 0.082 - hypot(x, z * 0.95 + 0.012) - max(0, 0.54 - y) * 2.2, 0.014);
  return z < 0.02 ? smax(d, min((y - VEE[0] - VEE[1] * x) * 0.66, -z - 0.03 + 0.06), 0.01) : d;
}
// hips and backside, in their pants, with a belt
function seat(x, y, z) {
  let d = egg(x, y, z, [0, -0.005, 0.0], 0.15, 0.115, 0.11);
  if (W) { const px = x / 0.152, pz = (z - 0.002) / 0.114, k0 = hypot(px, pz); d = smin(d, smax(k0 < 1e-6 ? -0.11 : k0 * (k0 - 1) / hypot(px / 0.152, pz / 0.114), abs(y - 0.03) - 0.05, 0.01), 0.04); }
  else { const px = x / 0.146, pz = (z - 0.002) / 0.11, k0 = hypot(px, pz), w = k0 < 1e-6 ? -0.11 : k0 * (k0 - 1) / hypot(px / 0.146, pz / 0.11), up = abs(y - 0.075) - 0.075; d = smin(d, smax(w, up, 0.01), 0.04);
    d = min(d, smax(w - 0.007, abs(y - (HEM + BELT) / 2) - (HEM - BELT) / 2, 0.004)); } // waist, and a belt round it
  d = smin(d, egg(x, y, z, [0.07, -0.055, 0.058], 0.079, 0.094, 0.082), 0.03);
  return d;
}
const torso = (x, y, z) => min(seat(x, y, z), jersey(x, y, z));
const neck = (x, y, z) => smin(min(cone(x, y, z, [0, 0.46, 0.014], [0, 0.7, 0], 0.076, 0.069), cone(x, y, z, [0, 0.59, 0.03], [0.12, 0.5, 0.03], 0.042, 0.03)), egg(x, y, z, [0, 0.45, -0.036], 0.1, 0.11, 0.068), 0.03); // and the skin inside the collar
// Three layers, each its own mesh, so that a hem or a collar is a clean edge and not a smear between two materials.
const upper = (x, y, z) => { x = abs(x); return smin(jersey(x, y, z), armSolid(x, y, z, armT(x, y)), 0.022); };
const lower = (x, y, z) => { x = abs(x); const d = smin(seat(x, y, z), legSolid(x, y, z, legT(x, y)), 0.035); return W && y > W.hem - 0.02 ? max(d, min(shirtSolid(x, max(y, W.hem + 0.03), z) + 0.007, (y - W.hem + 0.02) * 0.9 + d)) : d; }; // shorts stay under the shirt
const throat = (x, y, z) => neck(abs(x), y, z);
const bodySolid = (x, y, z) => min(upper(x, y, z), lower(x, y, z), throat(x, y, z));

const PALM = arm(0.575, -0.004), GRIP = arm(0.628, -0.026), KNUCK = arm(0.61, 0.002), CUFF0 = arm(0.495), CUFF1 = arm(0.545);
const REACH = 0.045; // the hand was drawn on a shorter arm
const WR = [CUFF1[0], CUFF1[1]];
const handSolid = (x, y, z) => { const HAND = W ? 1.03 : 1.14; x = (abs(x) - aD[0] * REACH - WR[0]) / HAND + WR[0]; y = (y - aD[1] * REACH - WR[1]) / HAND + WR[1]; z /= HAND;
  let d = smin(egg(x, y, z, PALM, 0.026, 0.05, 0.043), cone(x, y, z, CUFF0, CUFF1, 0.041, 0.034), 0.02);
  for (let i = 0; i < 4; i++) { const w = (i - 1.5) * 0.0205; d = smin(d, cone(x, y, z, arm(0.607, w - 0.002, 0.004), arm(0.648 - abs(i - 1.3) * 0.006, w - 0.004, -0.008), 0.0125, 0.0115), 0.007); d = smin(d, cone(x, y, z, arm(0.648 - abs(i - 1.3) * 0.006, w - 0.004, -0.008), arm(0.655 - abs(i - 1.3) * 0.006, w - 0.004, -0.034), 0.0115, 0.0105), 0.005); } // fingers half curled
  d = smin(d, cone(x, y, z, arm(0.565, -0.036, -0.006), arm(0.607, -0.062, -0.022), 0.0145, 0.0125), 0.012);
  if (!W) d = min(d, cone(x, y, z, arm(0.522), arm(0.543), 0.0405, 0.039)); // strap
  return d * HAND; };

const FOOT = leg(REST.thigh + REST.shin), F = (dx, dy, dz) => [FOOT[0] + dx, FOOT[1] + dy, dz], SOLE = FOOT[1] - REST.ankle;
export const FOOTX = FOOT[0], SOLEY = SOLE;
const shoeSolid = (x, y, z) => { x = abs(x);
  let d = egg(x, y, z, F(-0.001, -0.04, 0.036), 0.039, 0.062, 0.05);                              // heel
  d = smin(d, cone(x, y, z, F(0, -0.018, -0.004), F(0.003, -0.046, -0.1), 0.0425, 0.037), 0.03);     // instep, up to the laces
  d = smin(d, egg(x, y, z, F(0.004, -0.055, -0.128), 0.05, 0.036, 0.076), 0.028);                   // toes
  d = smax(d, y - FOOT[1] - 0.018 - 0.35 * max(0, z - 0.02) + 0.25 * max(0, -z - 0.02), 0.006);      // cut low round the ankle, with a tab at the heel
  d = smin(d, egg(x, y, z, F(0, 0.014, -0.038), 0.024, 0.04, 0.013), 0.008);                        // tongue
  d = min(d, brick(x, y, z, F(0, 0.03, 0.054), 0.011, 0.024, 0.005, 0.004));                          // a loop to pull them on by
  // the plate underneath: wide at the ball, narrow at the arch, wider than the boot so it shows as a rim
  const w = 0.041 + 0.013 * smooth(-0.02, -0.1, z) - 0.02 * smooth(-0.155, -0.22, z), q = hypot(max(abs(x - FOOT[0] - 0.002) - w + 0.012, 0), max(-z - 0.194, z - 0.072, 0)) - 0.012, h = abs(y - SOLE - 0.012 - 0.006 * smooth(-0.13, -0.19, z)) - 0.0085;
  d = min(smax(d, SOLE + 0.012 - y, 0.003), smax(q, h, 0.006));
  for (const [sx, sz] of [[0.03, -0.15], [-0.026, -0.145], [0.034, -0.095], [-0.029, -0.09], [0.024, 0.045], [-0.022, 0.045]]) d = min(d, cone(x, y, z, F(sx, -0.086, sz), F(sx, -0.1, sz), 0.0105, 0.0065)); // studs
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
  if (W && W.head !== 'cap') { d = smin(d, egg(ax, y, z, [0.09, 0.712, 0.016], 0.011, 0.031, 0.021), 0.01); d = smax(d, -egg(ax, y, z, [0.101, 0.714, 0.013], 0.007, 0.02, 0.012), 0.004); } // ears
  return smax(d, -egg(x, y, z, [0, lip, -0.106], 0.027, 0.0022, 0.013), 0.004); };
// A padded cap, soft and close, with his ears covered. Grooves split it into cushions.
const scrum = (x, y, z) => { const ax = abs(x);
  let d = egg(x, y, z, [0, 0.755, 0.014], 0.112, 0.13, 0.132); d = smin(d, egg(ax, y, z, [0.081, 0.69, 0.006], 0.03, 0.05, 0.052), 0.03);
  const over = y - 0.755, lon = Math.atan2(ax, over + 0.05), lat = Math.atan2(z - 0.01, max(0.02, over + 0.06)); d += 0.0045 * (1 - smooth(0, 0.07, min(abs(lon - 0.33), abs(lon - 0.98)))) + 0.0045 * (1 - smooth(0, 0.07, min(abs(lat), abs(abs(lat) - 0.72)))) * smooth(0.0, 0.06, over);
  d = smax(d, -egg(x, y, z, [0, 0.74, 0.012], 0.097, 0.118, 0.116), 0.004); d = smax(d, -brick(x, y, z, [0, 0.698, -0.15], 0.074, 0.093, 0.105, 0.035), 0.01); d = smax(d, 0.648 + 0.1 * max(0, z) - y, 0.01);
  return smax(d, -egg(ax, y, z, [0.115, 0.708, 0.012], 0.02, 0.013, 0.013), 0.005); };
const helmet = (x, y, z) => { const ax = abs(x);
  let d = egg(x, y, z, [0, 0.752, 0.02], 0.133, 0.138, 0.163);
  d = smin(d, egg(ax, y, z, [0.088, 0.668, 0.006], 0.04, 0.07, 0.085), 0.045);          // ear and jaw flaps
  d = smin(d, brick(x, y, z, [0, 0.797, -0.128], 0.046, 0.017, 0.022, 0.012), 0.008);     // front bumper
  d = smin(d, egg(ax, y, z, [0.098, 0.652, -0.035], 0.026, 0.044, 0.062), 0.03);          // jaw guards
  d = smax(d, -egg(x, y, z, [0, 0.738, 0.016], 0.113, 0.122, 0.138), 0.004);              // hollow
  d = smax(d, -brick(x, y, z, [0, 0.688, -0.15], 0.081, 0.09, 0.122, 0.035), 0.012);     // face opening
  d = smax(d, 0.625 + 0.25 * max(0, z) - y, 0.012);                                      // open underneath, higher at the back
  d = smax(d, -egg(ax, y, z, [0.139, 0.708, 0.012], 0.011, 0.017, 0.017), 0.005);        // a dent over the ear
  return d; };
const strap = (x, y, z) => W ? smin(cone(abs(x), y, z, [0, 0.6175, -0.076], [0.05, 0.63, -0.058], 0.0062, 0.0062), cone(abs(x), y, z, [0.05, 0.63, -0.058], [0.088, 0.672, -0.022], 0.0062, 0.0062), 0.004) : smin(egg(x, y, z, [0, 0.63, -0.086], 0.037, 0.024, 0.022), cone(abs(x), y, z, [0.02, 0.637, -0.08], [0.094, 0.678, -0.045], 0.0075, 0.0075), 0.01);

// Long hair, for those who have it: a curtain of heavy locks from under the back of the helmet to the shoulders.
const LOCKS = Array.from({ length: 9 }, (_, i) => { const a = (i - 4) / 4, b = (i * 37 % 11) / 11; return [[a * 0.092, 0.69, 0.115 - 0.05 * a * a], [a * 0.118, 0.595, 0.142 - 0.06 * a * a], [a * 0.138, 0.52 - 0.02 * b, 0.162 - 0.065 * a * a + 0.006 * b]]; });
// With nothing on his head: the same locks, from the hairline back, under a band.
const CROWN = Array.from({ length: 17 }, (_, i) => { const a = (i - 8) / 8 * 2.05, b = (i * 41 % 13) / 13, s = sin(a), c = cos(a), r = 0.106 + 0.01 * b; return [[s * 0.05, 0.85 - 0.004 * b, 0.016 + c * 0.05], [s * 0.093, 0.79, 0.014 + c * 0.106], [s * (r + 0.008), 0.66 + (c < 0.1 ? 0.052 : 0), 0.026 + c * (r + 0.024)], [s * (r + 0.004), (c < 0.1 ? 0.69 : 0.565 - 0.03 * b), 0.03 + c * (r + 0.034)]]; });
const crown = (x, y, z) => { let d = egg(x, y, z, [0, 0.752, 0.016], 0.1, 0.118, 0.117); d = smax(d, 0.742 - 0.68 * z - y + 0.02 * smooth(0.05, 0.1, abs(x)) * smooth(0, -0.06, z), 0.008); d += 0.0025 * sin(x * 150 + 2 * sin(z * 60)); for (const [a, b, c, e] of CROWN) d = smin(d, min(cone(x, y, z, a, b, 0.02, 0.0225), cone(x, y, z, b, c, 0.0225, 0.0195), cone(x, y, z, c, e, 0.0195, 0.01)), 0.012); return d; };
const headband = (x, y, z) => { const k0 = hypot(x / 0.1155, (z - 0.026) / 0.121); return smax(abs((k0 - 1) * 0.118) - 0.0075, abs(y - 0.796 + 0.13 * z) - 0.0175, 0.006); };
const hair = (x, y, z) => { if (W && W.head !== 'cap') return crown(x, y, z); let d = 9; for (const [a, b, c] of LOCKS) d = smin(d, min(cone(x, y, z, a, b, 0.026, 0.023), cone(x, y, z, b, c, 0.023, 0.012)), 0.015); return d; };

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

// Drop the triangles that lie well inside something else, where nobody will ever see them.
function bare(g, ...over) {
  const p = g.attributes.position, hid = new Uint8Array(p.count), I = g.index.array, keep = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (const f of over) if (f(x, y, z) < -0.02) hid[i] = 1; }
  for (let i = 0; i < I.length; i += 3) if (!(hid[I[i]] && hid[I[i + 1]] && hid[I[i + 2]])) keep.push(I[i], I[i + 1], I[i + 2]);
  const at = new Int32Array(p.count).fill(-1), P = [], N = [], n = g.attributes.normal; for (let i = 0; i < keep.length; i++) { const v = keep[i]; if (at[v] < 0) { at[v] = P.length / 3; P.push(p.getX(v), p.getY(v), p.getZ(v)); N.push(n.getX(v), n.getY(v), n.getZ(v)); } keep[i] = at[v]; }
  const o = new BufferGeometry(); o.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); o.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); o.setIndex(keep); return o;
}

// What each piece is, so the shader can dress it. Kept in step with players.js.
export const PART = { BODY: 0, GLOVE: 1, SHOE: 2, FACE: 3, HELMET: 4, MASK: 5, EYE: 6, IRIS: 7, CROSS: 8, STRAP: 9, BROW: 10, CLIP: 11, HAIR: 12, NECK: 13, SHORTS: 14 };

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
// How open to the sky a point is, 0 to 1: step out along the surface and see how soon something else gets close.
const open_ = (f, p, n) => { let a = 0, k = 1; for (const d of [0.012, 0.03, 0.06, 0.1]) { a += k * max(0, d - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) / d; k *= 0.6; } return clamp(1 - a * 0.52, 0, 1); };
function dress(g, part, bones, solid) {
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const p = g.attributes.position, n = p.count, bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), info = new Float32Array(n * 4), nm = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = typeof bones === 'function' ? bones(x, y, z) : [[bones, 1]], sum = q.reduce((a, e) => a + e[1], 0); let left = 255;
    q.forEach(([b, v], k) => { bi[i * 4 + k] = b; left -= bw[i * 4 + k] = k === q.length - 1 ? left : Math.round(v / sum * 255); });
    const ax = abs(x), ta = armT(ax, y), tl = legT(ax, y), onArm = ax > 0.2 && ta > 0 && armSolid(ax, y, z, ta) < torso(ax, y, z) + 0.004;
    info[i * 4] = part; info[i * 4 + 1] = onArm ? ta : 0; info[i * 4 + 2] = y < 0 ? max(0, tl) : 0; info[i * 4 + 3] = solid ? open_(solid, [x, y, z], [nm.getX(i), nm.getY(i), nm.getZ(i)]) : 1;
  }
  g.setAttribute('bone', new BufferAttribute(bi, 4)); g.setAttribute('weight', new BufferAttribute(bw, 4, true)); g.setAttribute('info', new BufferAttribute(info, 4)); return g;
}

// Eyes, the crosses he gets instead when he is out cold, and brows.
const bar = (pts, r, n = 14) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), n, r, 7);
function features(list) {
  for (const k of [-1, 1]) {
    const cx = k * 0.0345, cy = 0.7275, cz = -0.0865;
    list.push(dress(new SphereGeometry(0.0172, 16, 12).translate(cx, cy, cz + 0.001), PART.EYE, B.HEAD), dress(new SphereGeometry(0.0108, 12, 8).scale(1, 1, 0.42).translate(cx * 0.97, cy - 0.001, cz - 0.0143), PART.IRIS, B.HEAD));
    list.push(...[-1, 1].map((d) => dress(new BoxGeometry(0.0085, 0.046, 0.01).rotateZ(d * 0.78).translate(cx * 1.05, cy, cz - 0.026), PART.CROSS, B.HEAD)));
    list.push(dress(bar([[k * 0.0125, 0.7435, -0.1135], [k * 0.034, 0.7535, -0.1085], [k * 0.056, 0.7505, -0.089]], 0.0052, 6), PART.BROW, B.HEAD));
  }
}
// `h` is the finest detail kept on the body, in metres.
export function sculptPlayer(h = 0.018, fit = null) { W = fit ? FITS[fit] : null; try { return build(h); } finally { W = null; } }
function build(h) {
  const side = (x) => (x > 0 ? 1 : 0), fine = h < 0.024;
  const shirt = bare(mesh(upper, [-0.6, W ? W.hem - 0.03 : -0.02, -0.22], [0.6, 0.66, 0.22], h), lower, throat), pants = bare(mesh(lower, [-0.28, -0.95, -0.2], [0.28, 0.17, 0.2], h * (W ? 1.02 : 1.08)), upper, shoeSolid), skin = bare(mesh(throat, [-0.16, 0.42, -0.14], [0.16, 0.72, 0.12], h), upper, face), hands = mesh(handSolid, [-0.7, -0.19, -0.1], [0.7, 0.08, 0.07], fine ? h * 0.5 : h * 0.75), shoes = mesh(shoeSolid, [-0.27, -1.01, -0.23], [0.27, -0.8, 0.1], fine ? h * 0.5 : h * 0.75);
  const whole = (x, y, z) => { const b = bodySolid(x, y, z); return y > 0.42 ? min(b, W ? face(x, y, z) : helmet(x, y, z)) : y < -0.75 ? min(b, shoeSolid(x, y, z)) : b; };
  const list = [dress(shirt, PART.BODY, weigh, whole), dress(pants, W ? PART.SHORTS : PART.BODY, weigh, whole), dress(skin, PART.NECK, weigh, whole), dress(hands, PART.GLOVE, (x) => [[B.FAL + side(x), 1]], handSolid), dress(shoes, PART.SHOE, (x, y) => { const s = smooth(FOOT[1] - 0.005, FOOT[1] + 0.05, y); return [[B.FTL + side(x), 1 - s + 0.001], [B.SHL + side(x), s + 0.001]]; }, whole)];
  if (W) { // no helmet: his own head, and whatever goes on it
    const hat = W.head === 'cap' ? scrum : null, top = (x, y, z) => min(face(x, y, z), hat ? hat(x, y, z) : hair(x, y, z)), hang = (x, y) => { const s = 0.96 * smooth(0.68, 0.55, y); return [[B.HEAD, 1 - s], [B.CHEST, s + 0.001]]; };
    list.push(dress(bare(mesh(face, [-0.12, 0.59, -0.15], [0.12, 0.87, 0.13], fine ? h * 0.4 : h * 0.62), hat ? (x, y, z) => (y > 0.66 ? hat(x, y, z) : 1) : (x, y, z) => hair(x, y, z), throat), PART.FACE, B.HEAD, top));
    list.push(dress(mesh(hair, [-0.18, 0.47, hat ? 0.02 : -0.14], [0.18, hat ? 0.72 : 0.9, 0.2], fine ? h * 0.5 : h * 0.72), PART.HAIR, hang, (x, y, z) => min(hair(x, y, z), top(x, y, z), jersey(abs(x), y, z))));
    if (hat) list.push(dress(mesh(hat, [-0.15, 0.61, -0.15], [0.15, 0.91, 0.17], fine ? h * 0.42 : h * 0.62), PART.HELMET, B.HEAD, hat), ...(fine ? [dress(mesh(strap, [-0.12, 0.6, -0.12], [0.12, 0.7, -0.02], h * 0.5), PART.STRAP, B.HEAD)] : []));
    else list.push(dress(mesh(headband, [-0.14, 0.75, -0.15], [0.14, 0.84, 0.17], fine ? h * 0.36 : h * 0.5), PART.STRAP, B.HEAD));
    if (fine) features(list); const g = mergeGeometries(list); g.computeBoundingSphere(); return g;
  }
  const hh = fine ? h * 0.6 : h * 0.72, skull = (x, y, z) => min(helmet(x, y, z), face(x, y, z));
  list.push(dress(bare(mesh(helmet, [-0.17, 0.59, -0.18], [0.17, 0.92, 0.21], hh), throat), PART.HELMET, B.HEAD, helmet));
  list.push(dress(mesh(hair, [-0.18, 0.47, 0.02], [0.18, 0.72, 0.19], fine ? h * 0.55 : h * 0.85), PART.HAIR, (x, y) => { const s = 0.96 * smooth(0.68, 0.55, y); return [[B.HEAD, 1 - s], [B.CHEST, s + 0.001]]; }, (x, y, z) => min(hair(x, y, z), helmet(x, y, z), jersey(abs(x), y, z))));
  if (fine) { // nobody can make these out from further away
    list.push(dress(bare(mesh(face, [-0.11, 0.59, -0.15], [0.11, 0.87, 0.13], h * 0.4), (x, y, z) => -z, throat), PART.FACE, B.HEAD, skull), dress(mesh(strap, [-0.12, 0.6, -0.12], [0.12, 0.7, -0.02], h * 0.5), PART.STRAP, B.HEAD));
    const hoop = (y, w, d, z0, r = 0.0068, lift = 0.012) => bar([[-w, y + lift, z0], [-w * 0.87, y + lift * 0.2, z0 - d * 0.62], [-w * 0.46, y - 0.002, z0 - d * 0.97], [0, y - 0.003, z0 - d * 1.03], [w * 0.46, y - 0.002, z0 - d * 0.97], [w * 0.87, y + lift * 0.2, z0 - d * 0.62], [w, y + lift, z0]], r, 20);
    const cage = [hoop(0.7785, 0.122, 0.12, -0.052, 0.0068, -0.012), hoop(0.688, 0.12, 0.128, -0.056), hoop(0.647, 0.117, 0.134, -0.05), hoop(0.609, 0.09, 0.112, -0.056), ...[-1, 1].flatMap((k) => [bar([[k * 0.035, 0.686, -0.184], [k * 0.036, 0.647, -0.186], [k * 0.03, 0.606, -0.168]], 0.0062, 6), bar([[k * 0.108, 0.776, -0.1], [k * 0.113, 0.735, -0.112], [k * 0.107, 0.688, -0.13]], 0.0062, 6)])];
    list.push(...cage.map((g) => dress(g, PART.MASK, B.HEAD)));
    // what holds it on: two clips over the brow, one each side
    list.push(...[-1, 1].flatMap((k) => [dress(new BoxGeometry(0.017, 0.028, 0.012, 1, 1, 1).rotateX(-0.25).translate(k * 0.027, 0.789, -0.1625), PART.CLIP, B.HEAD), dress(new BoxGeometry(0.012, 0.024, 0.032).translate(k * 0.127, 0.693, -0.05), PART.CLIP, B.HEAD)]));
    features(list);
  } else list.push(dress(new SphereGeometry(0.1, 8, 6).scale(0.86, 1.05, 1).translate(0, 0.72, 0), PART.FACE, B.HEAD));
  const g = mergeGeometries(list); g.computeBoundingSphere(); return g;
}
