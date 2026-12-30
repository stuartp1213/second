// A simple runner used to prove every wave can be beaten and to compare difficulty.
import { World, DT, HALF_W } from '../src/world.js';

export function botInput(w, mem, reaction = 0.12) {
  mem.r ??= new Map();
  if (!(mem.t > w.t)) { mem.t = w.t + 0.15 + Math.random() * 0.15; mem.noise = (Math.random() - 0.5) * 0.5; } // human-ish wobble
  const lag = (d) => { if (!mem.r.has(d)) mem.r.set(d, reaction + Math.random() * 0.3); return mem.r.get(d); };
  const p = w.player, out = { steer: 0, sprint: false, act: null, go: true };
  let bestS = 0, bestC = 1e9;
  for (let s = -1; s <= 1.001; s += 0.2) { // pick the heading with least trouble
    const yaw = s * 1.02; let c = Math.abs(s) * 1.2;
    for (const d of w.defenders) {
      if (d.body.limp && Math.abs(d.z - p.z) > 6) continue;
      for (const t of [0.3, 0.6, 0.9, 1.3]) {
        const x = p.x + Math.sin(yaw) * 7.4 * t, z = p.z - Math.cos(yaw) * 7.4 * t;
        const r = Math.hypot(d.x + d.vx * t * 0.7 - x, d.z + d.vz * t * 0.7 - z);
        c += 3 * Math.exp(-r * r / 4);
      }
    }
    for (const o of w.props) {
      if (o.kind === 'cone' || o.kind === 'hurdle') continue;
      for (const t of [0.25, 0.45, 0.7, 1]) { const x = p.x + Math.sin(yaw) * 7.4 * t, z = p.z - Math.cos(yaw) * 7.4 * t;
        const ex = Math.max(0, Math.abs(o.p[0] - x) - o.h[0]), ez = Math.max(0, Math.abs(o.p[2] - z) - o.h[2]); c += 6 * Math.exp(-(ex * ex + ez * ez) / 0.5); }
    }
    if (w.route) for (const t of [0.3, 0.6, 1, 1.5]) { const q = w.room(p.x + Math.sin(yaw) * 7.4 * t, p.z - Math.cos(yaw) * 7.4 * t); if (q < 1.3) c += 5 * (1.3 - q); }
    for (const o of w.zones) { const f = (p.z - o.z) / Math.cos(yaw); if (!o.hit && f > 1 && f < 15) { const dx = p.x + Math.sin(yaw) * f - o.x; c -= 1.1 * Math.exp(-dx * dx / 5); } } // worth a small detour
    const fx = p.x + Math.sin(yaw) * 8; if (Math.abs(fx) > HALF_W - 1.5) c += 6 * (Math.abs(fx) - HALF_W + 1.5);
    if (c < bestC) { bestC = c; bestS = s; }
  }
  out.steer = Math.max(-1.3, Math.min(1.3, Math.max(-1, Math.min(1, bestS + mem.noise)) - Math.atan2(Math.sin(p.view), Math.cos(p.view)))); // he steers off what he sees, as you do
  if (p.move || p.cool > 0) return out;
  for (const o of w.props) {
    if (o.awake && o.p[1] < 0.2) continue;
    const dz = p.z - o.p[2], lead = Math.abs(p.vz) * 0.24 + 0.3;
    if ((o.kind === 'hurdle' || o.kind === 'bench' || o.kind === 'cooler') && dz > 0.3 && dz < lead + 0.6 && Math.abs(o.p[0] - p.x - Math.tan(p.yaw) * dz) < o.h[0] + 0.5) out.act = 'jump';
  }
  for (const d of w.defenders) {
    const r = Math.hypot(d.x - p.x, d.z - p.z);
    if (d.st === 'commit' && d.commitT > lag(d) && d.z < p.z + 0.5 && r < 6) {
      if (w.power >= 1) out.act = 'truck';
      else if (d.kind === 'diver' && r < 4.4) out.act = 'jump';
      else if (d.kind === 'diver') { /* wait */ } else {
        const rel = d.x + d.vx * 0.3 - (p.x + p.vx * 0.3);
        let dir = rel > 0 ? 'left' : 'right';
        if (p.x < -HALF_W + 3) dir = 'right'; if (p.x > HALF_W - 3) dir = 'left';
        const upright = d.st !== 'dive' && lag(d) > 0.24 && lag(d) < 0.3;
        out.act = upright && r < 3.2 ? 'slide' : r < 2.2 ? 'spin' : d.kind === 'backer' && w.canStiff(Math.sign(d.x - p.x) || 1) && lag(d) > 0.32 ? 'stiff' : dir;
      }
    }
    if ((d.st === 'dive' || d.body.limp) && r < 3 && d.z < p.z && Math.abs(d.x - p.x) < 0.8 && lag(d) < 0.27) out.act = 'jump';
  }
  if (!w.grips.length) mem.tap = 0; else if (w.t > (mem.tap ||= w.t + 0.25 + Math.random() * 0.2)) { out.act = 'stiff'; mem.tap = w.t + 0.12 + Math.random() * 0.07; } else out.act = null; // held: a moment to notice, then taps
  return out;
}

export function playWave(level, { bot = true, reaction, maxT = 40, onStep } = {}) {
  const w = new World(level); const log = [];
  const mem = {};
  while (w.t < maxT && !['down', 'oob', 'td'].includes(w.state)) {
    w.step(bot ? botInput(w, mem, reaction) : { go: true, steer: 0 });
    for (const e of w.events) log.push({ t: +w.t.toFixed(2), ...e, d: e.d?.kind });
    w.events.length = 0; onStep?.(w);
  }
  return { w, log };
}
