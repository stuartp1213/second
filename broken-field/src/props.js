// Obstacles: rigid boxes that sleep until something runs into them.
import { N, VITAL } from './body.js';

// half extents (m), mass (0 = immovable), how much it unbalances a runner
export const PROPS = {
  cone:   { h: [0.16, 0.24, 0.16], m: 1.2, trip: 0.04 },
  cooler: { h: [0.32, 0.38, 0.3], m: 22, trip: 0.75 },
  hurdle: { h: [1.1, 0.38, 0.06], m: 11, trip: 1.1, bar: 0.16 }, // bar: solid only above this (local y)
  bench:  { h: [1.35, 0.25, 0.24], m: 60, trip: 1 },
  dummy:  { h: [0.29, 0.86, 0.29], m: 45, trip: 0.9 },
  wall:   { h: [2.0, 0.6, 0.18], m: 0, trip: 1.2 },
  sled:   { h: [1.7, 0.75, 0.55], m: 0, trip: 1.2 },
};

export class Prop {
  constructor(kind, x, z, yaw = 0) {
    const d = PROPS[kind];
    this.kind = kind; this.h = d.h; this.trip = d.trip; this.mass = d.m; this.bar = d.bar ?? -d.h[1];
    this.im = d.m ? 1 / d.m : 0;
    const [a, b, c] = d.h, k = d.m / 3;
    this.ii = d.m ? [1 / (k * (b * b + c * c)), 1 / (k * (a * a + c * c)), 1 / (k * (a * a + b * b))] : [0, 0, 0];
    this.p = [x, d.h[1], z];
    this.q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
    this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.awake = false; this.touched = false;
    this.R = new Float64Array(9); this.reach = Math.hypot(a, b, c);
    this.mat();
  }
  mat() {
    const [x, y, z, w] = this.q, R = this.R;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
  }
  // multiply by the world-space inverse inertia
  iw(x, y, z) {
    const R = this.R, i = this.ii;
    const a = (R[0] * x + R[3] * y + R[6] * z) * i[0], b = (R[1] * x + R[4] * y + R[7] * z) * i[1], c = (R[2] * x + R[5] * y + R[8] * z) * i[2];
    return [R[0] * a + R[1] * b + R[2] * c, R[3] * a + R[4] * b + R[5] * c, R[6] * a + R[7] * b + R[8] * c];
  }
  // effective inverse mass at offset r along n
  k(rx, ry, rz, nx, ny, nz) {
    const [a, b, c] = this.iw(ry * nz - rz * ny, rz * nx - rx * nz, rx * ny - ry * nx);
    return this.im + nx * (b * rz - c * ry) + ny * (c * rx - a * rz) + nz * (a * ry - b * rx);
  }
  impulse(rx, ry, rz, jx, jy, jz) {
    if (!this.im) return;
    this.v[0] += jx * this.im; this.v[1] += jy * this.im; this.v[2] += jz * this.im;
    const [a, b, c] = this.iw(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
    this.w[0] += a; this.w[1] += b; this.w[2] += c;
    this.awake = true; this.still = 0;
  }
  at(rx, ry, rz) {
    const { v, w } = this;
    return [v[0] + w[1] * rz - w[2] * ry, v[1] + w[2] * rx - w[0] * rz, v[2] + w[0] * ry - w[1] * rx];
  }
  step(dt) {
    if (!this.awake) return;
    const rest = this.still || 0;
    const { v, w, p, q, h, R } = this;
    v[1] -= 9.81 * dt; let low = false;
    for (let c = 0; c < 8; c++) {
      const lx = c & 1 ? h[0] : -h[0], ly = c & 2 ? h[1] : -h[1], lz = c & 4 ? h[2] : -h[2];
      const rx = R[0] * lx + R[1] * ly + R[2] * lz, ry = R[3] * lx + R[4] * ly + R[5] * lz, rz = R[6] * lx + R[7] * ly + R[8] * lz;
      const depth = -(p[1] + ry);
      if (depth < 0) continue;
      low = true;
      const u = this.at(rx, ry, rz);
      const jn = Math.max(0, (-(u[1] < -0.6 ? 1.25 : 1) * u[1] + Math.min(0.5, Math.max(0, depth - 0.004) * 6)) / this.k(rx, ry, rz, 0, 1, 0));
      if (!jn) continue;
      this.impulse(rx, ry, rz, 0, jn, 0);
      const t = this.at(rx, ry, rz), tl = Math.hypot(t[0], t[2]);
      if (tl > 1e-4) {
        const nx = t[0] / tl, nz = t[2] / tl;
        const jt = Math.min(0.5 * jn, tl / this.k(rx, ry, rz, nx, 0, nz));
        this.impulse(rx, ry, rz, -nx * jt, 0, -nz * jt);
      }
    }
    const drag = low ? 0.985 : 1; // rolling resistance while touching the ground
    const wl = Math.hypot(...w), cap = 18;
    if (wl > cap) for (let i = 0; i < 3; i++) w[i] *= cap / wl;
    for (let i = 0; i < 3; i++) { p[i] += v[i] * dt; w[i] *= 0.996 * drag; }
    const [x, y, z, s] = q, k = dt / 2;
    q[0] += k * (w[0] * s + w[1] * z - w[2] * y); q[1] += k * (w[1] * s + w[2] * x - w[0] * z);
    q[2] += k * (w[2] * s + w[0] * y - w[1] * x); q[3] += k * (-w[0] * x - w[1] * y - w[2] * z);
    const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l;
    this.mat();
    this.still = Math.hypot(...v) + Math.hypot(...w) * 0.3 < 0.3 ? rest + dt : 0;
    if (this.still > 0.5) { this.awake = false; v.fill(0); w.fill(0); }
  }
}

const out = { vn: 0, nx: 0, nz: 0, x: 0, y: 0, z: 0 };
export function collideProp(B, o, first) {
  const { p, R, h } = o, x = B.x;
  let best = -1;
  for (let i = 0; i < N; i++) {
    const a = i * 3, r = B.rad[i];
    const dx = x[a] - p[0], dy = x[a + 1] - p[1], dz = x[a + 2] - p[2];
    if (Math.abs(dx) > o.reach + r || Math.abs(dz) > o.reach + r) continue;
    const lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz;
    const cx = Math.max(-h[0], Math.min(h[0], lx)), cy = Math.max(o.bar, Math.min(h[1], ly)), cz = Math.max(-h[2], Math.min(h[2], lz));
    let nx = lx - cx, ny = ly - cy, nz = lz - cz, d = Math.hypot(nx, ny, nz), pen;
    if (d > r) continue;
    if (d > 1e-6) { nx /= d; ny /= d; nz /= d; pen = r - d; } else { // centre is inside: exit through nearest face
      const ex = h[0] - Math.abs(lx), ey = Math.min(h[1] - ly, ly - o.bar), ez = h[2] - Math.abs(lz);
      nx = ny = nz = 0;
      if (ex < ey && ex < ez) { nx = Math.sign(lx) || 1; pen = ex + r; } else if (ey < ez) { ny = h[1] - ly < ly - o.bar ? 1 : -1; pen = ey + r; } else { nz = Math.sign(lz) || 1; pen = ez + r; }
    }
    const wx = R[0] * nx + R[1] * ny + R[2] * nz, wy = R[3] * nx + R[4] * ny + R[5] * nz, wz = R[6] * nx + R[7] * ny + R[8] * nz;
    const rx = R[0] * cx + R[1] * cy + R[2] * cz, ry = R[3] * cx + R[4] * cy + R[5] * cz, rz = R[6] * cx + R[7] * cy + R[8] * cz;
    const u = o.at(rx, ry, rz);
    const vn = -((B.v[a] - u[0]) * wx + (B.v[a + 1] - u[1]) * wy + (B.v[a + 2] - u[2]) * wz);
    const ko = o.im ? o.k(rx, ry, rz, wx, wy, wz) : 0;
    // the joint is backed by some of the body behind it
    const kb = B.inv[i] * 0.35, share = kb / (kb + ko);
    const push = Math.min(pen, 0.04) * share;
    x[a] += wx * push; x[a + 1] += wy * push; x[a + 2] += wz * push;
    if (first && vn > 0) {
      const j = vn / (kb + ko) * 0.5;
      o.impulse(rx, ry, rz, -wx * j, -wy * j, -wz * j);
      const hard = vn * (o.im ? Math.min(1, o.mass / 40) : 1.1);
      if (hard > B.knock[i]) B.knock[i] = hard;
      const w = vn * VITAL[i];
      if (w > best) { best = w; out.vn = w; out.nx = wx; out.nz = wz; out.x = x[a]; out.y = x[a + 1]; out.z = x[a + 2]; }
    }
  }
  return best >= 0 ? out : null;
}
