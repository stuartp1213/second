// Active ragdoll. Fifteen point masses joined by distance constraints. While a
// player is on their feet, "muscles" pull each mass toward an animated pose;
// when they lose balance the muscles let go and the same masses simply fall.
// Local space: x right, y up, z forward. World: forward at yaw 0 is -z.

export const N = 15;
export const J = {
  HEAD: 0, CHEST: 1, PELVIS: 2, SHL: 3, SHR: 4, ELL: 5, ELR: 6, HAL: 7, HAR: 8,
  HPL: 9, HPR: 10, KNL: 11, KNR: 12, FTL: 13, FTR: 14,
};
export const MASS = [5, 17, 15, 4, 4, 2.5, 2.5, 1.5, 1.5, 6, 6, 4, 4, 2.5, 2.5];
export const RADIUS = [0.17, 0.23, 0.2, 0.14, 0.14, 0.08, 0.08, 0.08, 0.08, 0.14, 0.14, 0.1, 0.1, 0.09, 0.09];
// How much a knock on each joint matters to balance.
export const VITAL = [1, 1, 1, 0.75, 0.75, 0.3, 0.3, 0.2, 0.2, 0.95, 0.95, 0.85, 0.85, 0.8, 0.8];

const SPINE = 0.48, NECK = 0.23, SHW = 0.215, HIPW = 0.1;
const UARM = 0.32, FARM = 0.285, THIGH = 0.44, SHIN = 0.42, ANKLE = 0.09;
const G = 9.81;

// Pose parameters (radians). Limb angles are measured from straight down,
// positive swinging forward, in the player's heading frame.
export const P = {
  LEAN: 0, ROLL: 1, TWIST: 2, THL: 3, THR: 4, KNL: 5, KNR: 6, SPL: 7, SPR: 8,
  ARL: 9, ARR: 10, ABL: 11, ABR: 12, ELL: 13, ELR: 14, LOOK: 15, LIFT: 16, // lift: metres of air under the lower foot
  HIPT: 17, HIPR: 18, SWAY: 19, // hips: turned about the upright, right side up, whole body over to the right (metres)
  INL: 20, INR: 21, // forearm turned in across him
};
export const NP = 22;

const len2 = (a, b) => Math.hypot(a, b);
const RIGID = [
  [0, 1, NECK], [1, 2, SPINE], [1, 3, SHW], [1, 4, SHW], [3, 4, 2 * SHW],
  [3, 2, len2(SHW, SPINE)], [4, 2, len2(SHW, SPINE)],
  [2, 9, len2(HIPW, 0.04)], [2, 10, len2(HIPW, 0.04)], [9, 10, 2 * HIPW],
  [3, 5, UARM], [4, 6, UARM], [5, 7, FARM], [6, 8, FARM],
  [9, 11, THIGH], [10, 12, THIGH], [11, 13, SHIN], [12, 14, SHIN],
];
// Joint limits expressed as minimum separations.
const MIN = [
  [0, 2, 0.58], [0, 3, 0.23], [0, 4, 0.23], [1, 9, 0.38], [1, 10, 0.38],
  [3, 9, 0.38], [4, 10, 0.38], [3, 7, 0.2], [4, 8, 0.2], [9, 13, 0.3], [10, 14, 0.3],
  [11, 12, 0.17], [13, 14, 0.16], [5, 2, 0.24], [6, 2, 0.24], [7, 1, 0.24], [8, 1, 0.24],
];
const MAX = [[3, 9, 0.62], [4, 10, 0.62], [1, 9, 0.56], [1, 10, 0.56]];

// Whiplash. A knock takes the strength out of the joint it lands on, less out of the ones next to it, and
// leaves the rest of him alone. Legs come back first, or he would sit down; the head and arms are last.
const LINK = [1, 2, 2, 1, 1, 3, 4, 5, 6, 2, 2, 9, 10, 11, 12]; // what each joint hangs from
const MOST = [0.9, 0.8, 0.35, 0.93, 0.93, 0.97, 0.97, 0.98, 0.98, 0.45, 0.45, 0.75, 0.75, 0.85, 0.85]; // how loose each may get
const BACK = [3.5, 5, 9, 4, 4, 3.5, 3.5, 3, 3, 9, 9, 8, 8, 7, 7]; // how fast its strength returns
const FADE = [1, 0.75, 0.45, 0.2];
const APART = LINK.map((_, a) => LINK.map((_, b) => { const up = (i) => { const u = [i]; while (i !== 2) u.push(i = LINK[i]); return u; }, A = up(a), B = up(b); for (let i = 0; i < A.length; i++) { const j = B.indexOf(A[i]); if (j >= 0) return i + j; } return 9; }));

// How high his hips are in a pose, with whatever is lowest on the turf. The arms are left out of it.
export function seat(q) {
  const cl = Math.cos(q[0]), cr = Math.cos(q[1]), hh = q[18] || 0; let low = -0.15; low = Math.min(low, cr * cl * SPINE - 0.19);
  for (let k = 0; k < 2; k++) { const y = (k ? 1 : -1) * HIPW * Math.sin(hh) - 0.04 * Math.cos(hh), sp = q[7 + k], ky = y - THIGH * Math.cos(q[3 + k]) * Math.cos(sp), so = sp < 0 ? sp : Math.max(sp * 0.25, sp - 0.15); low = Math.min(low, ky - ANKLE, ky - SHIN * Math.cos(q[3 + k] - q[5 + k]) * Math.cos(so) - ANKLE); }
  return -low + (q[16] || 0);
}
// Put a hand somewhere: k 0 left, 1 right; the place is measured from his hips, right, up and forward, in his own size.
// `el` is which way the elbow points. Changes the arm in the pose and gives the pose back.
export function hand(q, k, [px, py, pz], el = [k ? 1 : -1, -0.3, -0.6]) {
  const m = k ? 1 : -1, sl = Math.sin(q[0]), cl = Math.cos(q[0]), sr = Math.sin(q[1]), cr = Math.cos(q[1]), ux = sr, uy = cr * cl, uz = cr * sl;
  let rx = Math.cos(q[2]), ry = 0, rz = Math.sin(q[2]); const d = rx * ux + rz * uz; rx -= d * ux; ry -= d * uy; rz -= d * uz; const rl = Math.hypot(rx, ry, rz) || 1, w = m * SHW / rl;
  const sx = ux * SPINE + rx * w, sy = uy * SPINE + ry * w, sz = uz * SPINE + rz * w;
  let x = px - (q[19] || 0) - sx, y = py - sy, z = pz - sz; const far = Math.hypot(x, y, z) || 1e-6, r = Math.max(0.12, Math.min(UARM + FARM - 0.004, far)); x /= far; y /= far; z /= far;
  const c = (UARM * UARM + r * r - FARM * FARM) / (2 * UARM * r), s = Math.sqrt(Math.max(0, 1 - c * c)); let [ex, ey, ez] = el; const e = ex * x + ey * y + ez * z; ex -= e * x; ey -= e * y; ez -= e * z; const n = Math.hypot(ex, ey, ez) || 1;
  const ax = x * c + ex / n * s, ay = y * c + ey / n * s, az = z * c + ez / n * s, fx = (x * r - ax * UARM) / FARM, fy = (y * r - ay * UARM) / FARM, fz = (z * r - az * UARM) / FARM, one = (v) => Math.max(-1, Math.min(1, v));
  const ab = Math.asin(one(m * ax)), a = Math.atan2(az, -ay); let b = Math.atan2(fz, -fy) - a; if (b < -Math.PI) b += 2 * Math.PI; if (b > Math.PI) b -= 2 * Math.PI;
  q[9 + k] = a; q[11 + k] = ab; q[13 + k] = b; q[20 + k] = ab * 0.35 - Math.asin(one(m * fx)); return q;
}

// Where a pose has one arm, from the hips: shoulder, elbow, hand.
export function arm(q, k) {
  const m = k ? 1 : -1, b = new Body(); b.pose(q, 0, 0, 0, 0); const L = b._l, at = (i) => [L[i * 3], L[i * 3 + 1], L[i * 3 + 2]], w = q[19] || 0, r = [at(3 + k), at(5 + k), at(7 + k)]; for (const v of r) v[0] += w; return r;
}

export class Body {
  constructor(scale = 1, massMul = 1) {
    this.arms = new Float64Array(12); this.armFrom = new Float64Array(12); this.armK = 0; // which way upper arms and forearms point; where they are coming from, and how much of that is left
    this.scale = scale;
    this.x = new Float64Array(N * 3);
    this.v = new Float64Array(N * 3);
    this.prev = new Float64Array(N * 3);
    this.target = new Float64Array(N * 3);
    this.inv = new Float64Array(N);
    this.rad = new Float64Array(N);
    this.mass = 0;
    for (let i = 0; i < N; i++) {
      this.inv[i] = 1 / (MASS[i] * massMul);
      this.rad[i] = RADIUS[i] * scale * (massMul > 1.2 ? 1.15 : 1);
      this.mass += MASS[i] * massMul;
    }
    this.muscle = 1;
    this.tone = new Float64Array(N).fill(1); // 0 = that joint's muscles don't work
    this.slack = new Float64Array(N); this.loose = 0; // strength knocked out of each joint, for a moment; and the most any has lost
    this.knock = new Float64Array(N);         // hardest raw contact per joint this step
    this.limp = false;
    this.friction = 0.5;
  }

  // Forward kinematics: fill `target` from pose parameters at a root transform.
  pose(q, px, py, pz, yaw) {
    const s = this.scale, L = this._l || (this._l = new Float64Array(N * 3));
    const set = (i, x, y, z) => { L[i * 3] = x; L[i * 3 + 1] = y; L[i * 3 + 2] = z; };
    const sl = Math.sin(q[0]), cl = Math.cos(q[0]), sr = Math.sin(q[1]), cr = Math.cos(q[1]);
    const ux = sr, uy = cr * cl, uz = cr * sl; // spine direction
    // shoulder axis: twisted about vertical, then made perpendicular to the spine
    let rx = Math.cos(q[2]), ry = 0, rz = Math.sin(q[2]);
    const d = rx * ux + ry * uy + rz * uz;
    rx -= d * ux; ry -= d * uy; rz -= d * uz;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const w = q[19] || 0, ht = q[17] || 0, hh = q[18] || 0, ch = Math.cos(hh), sh_ = Math.sin(hh), ct = Math.cos(ht), st = Math.sin(ht);
    set(2, 0, 0, 0);
    set(1, ux * SPINE, uy * SPINE, uz * SPINE);
    const hl = q[0] * (1 - q[15]), hr = q[1] * 0.4;
    set(0, ux * SPINE + Math.sin(hr) * NECK, uy * SPINE + Math.cos(hr) * Math.cos(hl) * NECK, uz * SPINE + Math.cos(hr) * Math.sin(hl) * NECK);
    for (let k = 0; k < 2; k++) {
      const m = k ? 1 : -1;
      const sx = L[3] + m * SHW * rx, sy = L[4] + m * SHW * ry, sz = L[5] + m * SHW * rz;
      set(3 + k, sx, sy, sz);
      const a = q[9 + k], ab = q[11 + k], e = a + q[13 + k], ab2 = ab * 0.35 - (q[20 + k] || 0);
      const A = this.arms, B = this.armFrom, K = this.armK, u = k * 3, f = 6 + u;
      A[u] = m * Math.sin(ab); A[u + 1] = -Math.cos(a) * Math.cos(ab); A[u + 2] = Math.sin(a) * Math.cos(ab); A[f] = m * Math.sin(ab2); A[f + 1] = -Math.cos(e) * Math.cos(ab2); A[f + 2] = Math.sin(e) * Math.cos(ab2);
      if (K > 1e-3) for (const i of [u, f]) { let n = 0; for (let j = i; j < i + 3; j++) { A[j] += (B[j] - A[j]) * K; n += A[j] * A[j]; } n = Math.sqrt(n) || 1; for (let j = i; j < i + 3; j++) A[j] /= n; } // arms swing from one pose to the next the short way round, whatever the angles say
      const ex = sx + UARM * A[u], ey = sy + UARM * A[u + 1], ez = sz + UARM * A[u + 2];
      set(5 + k, ex, ey, ez); set(7 + k, ex + FARM * A[f], ey + FARM * A[f + 1], ez + FARM * A[f + 2]);
      const hx = m * HIPW * ct * ch + 0.04 * sh_ * ct, hy = m * HIPW * sh_ - 0.04 * ch, hz = m * HIPW * st * ch + 0.04 * sh_ * st, t = q[3 + k], sp = q[7 + k], sh = t - q[5 + k];
      set(9 + k, hx, hy, hz);
      const kx = hx + THIGH * m * Math.sin(sp), ky = hy - THIGH * Math.cos(t) * Math.cos(sp), kz = hz + THIGH * Math.sin(t) * Math.cos(sp);
      set(11 + k, kx, ky, kz);
      const so = sp < 0 ? sp : Math.max(sp * 0.25, sp - 0.15); // the shins hang straighter than the thighs, or he looks knock-kneed
      set(13 + k, kx + SHIN * m * Math.sin(so), ky - SHIN * Math.cos(sh) * Math.cos(so), kz + SHIN * Math.sin(sh) * Math.cos(so));
    }
    let low = Math.min(L[40], L[43], L[34], L[37]) - ANKLE; // whatever is lowest rests on the turf: his feet, or whatever he is lying on
    if (low > -0.6) low = Math.min(low, L[7] - 0.15, L[4] - 0.19, L[1] - 0.15, L[10] - 0.13, L[13] - 0.13);
    const base = this.hang != null ? this.hang * s + py : (q[16] - low) * s + py; // hang: held in the air by the hips
    const c = Math.cos(yaw), sn = Math.sin(yaw), T = this.target;
    for (let i = 0; i < N; i++) {
      const lx = (L[i * 3] + w) * s, lz = L[i * 3 + 2] * s;
      T[i * 3] = px + lx * c + lz * sn;
      T[i * 3 + 1] = base + L[i * 3 + 1] * s;
      T[i * 3 + 2] = pz + lx * sn - lz * c;
    }
  }

  snap() { this.x.set(this.target); this.prev.set(this.target); this.v.fill(0); }

  // k: how hard, 0 to 1. vx, vy, vz: how the part it lands on is sent flying; what hangs from it follows late.
  jolt(j, k, vx = 0, vy = 0, vz = 0) {
    for (let i = 0; i < N; i++) { const f = FADE[APART[j][i]] || 0; if (!f) continue; this.slack[i] = Math.max(this.slack[i], Math.min(MOST[i], k * f)); if (vx || vz) this.knockOn(i, vx * f * f, vy * f * f, vz * f * f); }
    this.loose = 1;
  }

  predict(dt, rvx, rvy, rvz) {
    const { x, v, prev, target, slack } = this;
    if (this.loose) { this.loose = 0; for (let i = 0; i < N; i++) { slack[i] = slack[i] < 0.01 ? 0 : slack[i] * (1 - BACK[i] * dt); if (slack[i] > this.loose) this.loose = slack[i]; } }
    const m = this.muscle, active = !this.limp;
    const damp0 = active ? 0.25 * m : 0;
    let mx = 0, my = 0, mz = 0;
    if (!active) { // mild joint damping toward the body's own mean motion
      for (let i = 0; i < N; i++) { const w = 1 / this.inv[i] / this.mass; mx += v[i * 3] * w; my += v[i * 3 + 1] * w; mz += v[i * 3 + 2] * w; }
    }
    const k = active ? 0.42 * m * m + 0.004 : 0;
    for (let i = 0; i < N; i++) {
      const a = i * 3, tn = this.tone[i] * (1 - slack[i]), kk = k * tn;
      if (active) {
        const damp = damp0 * tn; if (tn < 1) v[a + 1] -= G * (1 - tn) * dt;
        v[a] += (rvx - v[a]) * damp; v[a + 1] += (rvy - v[a + 1]) * damp; v[a + 2] += (rvz - v[a + 2]) * damp;
        v[a + 1] -= G * (1 - m) * dt;
      } else {
        v[a] += (mx - v[a]) * 0.022; v[a + 1] += (my - v[a + 1]) * 0.012; v[a + 2] += (mz - v[a + 2]) * 0.022;
        v[a + 1] -= G * dt;
      }
      for (let c = 0; c < 3; c++) {
        prev[a + c] = x[a + c];
        x[a + c] += v[a + c] * dt;
        if (active) x[a + c] += (target[a + c] - x[a + c]) * kk;
      }
    }
  }

  // Knocks. Mid-step, velocity is whatever carried a joint from where it was, so that is what has to change.
  knockOn(i, vx, vy, vz, dt = 1 / 120) { const a = i * 3, p = this.prev; p[a] -= vx * dt; p[a + 1] -= vy * dt; p[a + 2] -= vz * dt; }
  push(i, vx, vy, vz, k, dt = 1 / 120) { const a = i * 3, p = this.prev, x = this.x; p[a] += (x[a] - vx * dt - p[a]) * k; p[a + 1] += (x[a + 1] - vy * dt - p[a + 1]) * k; p[a + 2] += (x[a + 2] - vz * dt - p[a + 2]) * k; }

  _pull(i, j, rest, mode) {
    const x = this.x, a = i * 3, b = j * 3;
    const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    if (mode === 1 && d >= rest) return;
    if (mode === 2 && d <= rest) return;
    const wa = this.inv[i], wb = this.inv[j], f = (d - rest) / d / (wa + wb);
    x[a] += dx * f * wa; x[a + 1] += dy * f * wa; x[a + 2] += dz * f * wa;
    x[b] -= dx * f * wb; x[b + 1] -= dy * f * wb; x[b + 2] -= dz * f * wb;
  }

  solve() {
    const s = this.scale;
    for (const [i, j, r] of RIGID) this._pull(i, j, r * s, 0);
    if (this.limp || this.muscle < 0.9 || this.loose > 0.1) {
      for (const [i, j, r] of MIN) this._pull(i, j, r * s, 1);
      for (const [i, j, r] of MAX) this._pull(i, j, r * s, 2);
      this._knees();
    }
    const x = this.x, prev = this.prev, fr = this.limp ? this.friction : 0;
    for (let i = 0; i < N; i++) {
      const a = i * 3, r = this.rad[i] * 0.8;
      if (x[a + 1] < r) {
        const pen = r - x[a + 1];
        x[a + 1] = r;
        if (fr) {
          const dx = x[a] - prev[a], dz = x[a + 2] - prev[a + 2], d = Math.hypot(dx, dz);
          const cut = Math.min(1, (fr * pen + 0.0004) / (d || 1));
          x[a] -= dx * cut; x[a + 2] -= dz * cut;
        }
      }
    }
  }

  _knees() { // stop knees folding backwards
    const x = this.x;
    const rx = x[30] - x[27], ry = x[31] - x[28], rz = x[32] - x[29];
    const ux = x[3] - x[6], uy = x[4] - x[7], uz = x[5] - x[8];
    let fx = uy * rz - uz * ry, fy = uz * rx - ux * rz, fz = ux * ry - uy * rx;
    const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    for (let k = 0; k < 2; k++) {
      const h = (9 + k) * 3, n = (11 + k) * 3, f = (13 + k) * 3;
      const d = (x[n] - (x[h] + x[f]) / 2) * fx + (x[n + 1] - (x[h + 1] + x[f + 1]) / 2) * fy + (x[n + 2] - (x[h + 2] + x[f + 2]) / 2) * fz;
      if (d < 0.01) {
        const p = Math.min(0.03, 0.01 - d) * 0.5;
        x[n] += fx * p; x[n + 1] += fy * p; x[n + 2] += fz * p;
        x[h] -= fx * p * 0.5; x[h + 1] -= fy * p * 0.5; x[h + 2] -= fz * p * 0.5;
        x[f] -= fx * p * 0.5; x[f + 1] -= fy * p * 0.5; x[f + 2] -= fz * p * 0.5;
      }
    }
  }

  finish(dt) {
    const { x, v, prev } = this, cap = 22;
    for (let i = 0; i < N; i++) {
      const a = i * 3;
      let vx = (x[a] - prev[a]) / dt, vy = (x[a + 1] - prev[a + 1]) / dt, vz = (x[a + 2] - prev[a + 2]) / dt;
      const s = Math.hypot(vx, vy, vz);
      if (s > cap) { const k = cap / s; vx *= k; vy *= k; vz *= k; }
      v[a] = vx; v[a + 1] = vy; v[a + 2] = vz;
    }
  }
}

const hit = { vn: 0, raw: 0, nx: 0, ny: 0, nz: 0, x: 0, y: 0, z: 0 };
// Resolve every joint-vs-joint overlap between two bodies. Returns the hardest
// (vital-weighted) closing speed, or null when nothing touches.
export function collide(A, B, first, most = 0.03) {
  const ax = A.x, bx = B.x;
  let best = -1;
  for (let i = 0; i < N; i++) {
    const a = i * 3;
    for (let j = 0; j < N; j++) {
      const b = j * 3, R = A.rad[i] + B.rad[j];
      const dx = ax[a] - bx[b], dy = ax[a + 1] - bx[b + 1];
      if (dx > R || dx < -R || dy > R || dy < -R) continue;
      const dz = ax[a + 2] - bx[b + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
      const push = Math.min(R - d, most) / (A.inv[i] + B.inv[j]);
      const pa = push * A.inv[i], pb = push * B.inv[j];
      ax[a] += nx * pa; ax[a + 1] += ny * pa; ax[a + 2] += nz * pa;
      bx[b] -= nx * pb; bx[b + 1] -= ny * pb; bx[b + 2] -= nz * pb;
      if (first) {
        const vn = -((A.v[a] - B.v[b]) * nx + (A.v[a + 1] - B.v[b + 1]) * ny + (A.v[a + 2] - B.v[b + 2]) * nz);
        const w = Math.max(0, vn) * VITAL[i] * VITAL[j];
        const hard = vn * (0.4 + 0.6 * VITAL[j]);
        if (hard > A.knock[i]) A.knock[i] = hard;
        if (vn > B.knock[j]) B.knock[j] = vn;
        if (w > best) {
          best = w; hit.vn = w; hit.raw = vn; hit.nx = nx; hit.ny = ny; hit.nz = nz;
          hit.x = bx[b]; hit.y = bx[b + 1]; hit.z = bx[b + 2];
        }
      }
    }
  }
  return best >= 0 ? hit : null;
}
