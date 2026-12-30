// Life after the whistle. Men on the turf get up, the one who made the tackle lets everybody know, somebody
// may offer a hand, and after a score the runner takes his applause while the rest hang their heads.
// None of it counts for anything: the play is over.
import { J } from './body.js';
import * as Pose from './poses.js';
import { amble, cadence } from './gait.js';
const { hypot, atan2, sin, cos, min, max, exp, PI } = Math, wrap = (a) => a - PI * 2 * Math.round(a / (PI * 2)), clamp = (v, a, b) => max(a, min(b, v));

// Which way up he has landed, and which way he will be facing as he gets up from there.
export function lying(b) {
  const x = b.x, at = (i, c) => x[i * 3 + c], sx = at(J.CHEST, 0) - at(J.PELVIS, 0), sy = at(J.CHEST, 1) - at(J.PELVIS, 1), sz = at(J.CHEST, 2) - at(J.PELVIS, 2), rx = at(J.SHR, 0) - at(J.SHL, 0), rz = at(J.SHR, 2) - at(J.SHL, 2);
  const back = sz * rx - sx * rz > 0, m = back ? -1 : 1;
  return { back, yaw: hypot(sx, sz) > 0.12 ? atan2(sx * m, -sz * m) : atan2(rz, rx) };
}
// From limp to getting up. T: how long he takes over it.
export function startRise(a, T) {
  const b = a.body, i = J.PELVIS * 3, L = lying(b); a.x = b.x[i]; a.z = b.x[i + 2]; a.y = 0; a.vy = 0; a.speed = 0; a.vx = a.vz = a.px = a.pz = 0; a.spinYaw = 0; a.balance = 1; b.hang = null;
  b.limp = false; b.muscle = 0.04; a.yaw = L.yaw; a.upT = 0; a.up = { T, back: L.back }; a.settleOn(Pose.rise(0, L.back)); b.pose(a.cur, a.x, a.y, a.z, a.yaw); // or he would be dragged toward where he was before he fell
}
// One step of getting up; true once he is on his feet. face: which way he wants to be looking by then.
export function rising(a, dt, face, limp) {
  const U = a.up, u = min(1, (a.upT += dt) / U.T); a.body.muscle = min(1, 0.06 + (a.upT / min(0.55, U.T * 0.8)) ** 2);
  if (face !== undefined && u > 0.45) a.yaw += wrap(face - a.yaw) * (1 - exp(-(u - 0.4) * 14 * dt));
  const g = Pose.rise(u, U.back); if (limp) for (const [side, sev] of limp) { const i = side > 0 ? 1 : 0; g[5 + i] *= 1 - 0.3 * sev * u; }
  a.aim(g, 'up'); a.rate = 9; a.drive(dt); if (u >= 1) { a.up = null; return true; } return false;
}

const MOB = 2; // how many run over to slap his back
// Who does what, settled once as the whistle goes.
function cast(w) {
  const p = w.player, near = [...w.defenders].sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z)), hero = w.felled && w.defenders.includes(w.felled) ? w.felled : null; let mob = 0, hand = 0;
  w.cast = w.state; w.offer = null;
  near.forEach((d, i) => {
    const r = Math.random(), k = Math.floor(r * 97), far = hypot(d.x - p.x, d.z - p.z); d.after = { t: 0, wait: 0.15 + 0.7 * Math.random(), k, role: 'stroll', spot: null, mood: r < 0.4 ? 'hips' : 'easy' }; const A = d.after;
    if (w.state === 'td') { A.role = d.body.limp && r < 0.5 ? 'pound' : 'glum'; A.mood = 'low'; } else if (w.state === 'down') {
      if (d === hero) A.role = 'crow'; else if (hero && far < 14 && mob < MOB) { mob++; A.role = 'mob'; } else if (!d.body.limp && far < 9 && !hand) { hand = 1; A.role = 'lend'; w.offer = d; }
    }
  });
  if (w.state === 'down' && !w.offer && hero && near.length === 1 && Math.random() < 0.5) { hero.after.role = 'lend'; w.offer = hero; }
}

// Walk or jog toward a place; true when he is there. The pose for being on the way is left in a.gait.
function toward(a, x, z, v, near, dt, mood) {
  const dx = x - a.x, dz = z - a.z, r = hypot(dx, dz), want = r < near ? 0 : min(v, 0.5 + (r - near) * 1.6), l = r || 1; let tx = dx / l * want, tz = dz / l * want;
  for (const o of a.w.crowd) if (o !== a) { const ox = a.x - o.x, oz = a.z - o.z, d = hypot(ox, oz), R = o.body.limp || o.up ? 1.35 : 0.95; if (d < R && d > 0.01 && want) { const f = (R - d) * 2.4; tx += ox / d * f - oz / d * f * 0.6; tz += oz / d * f + ox / d * f * 0.6; } } // round him, not over him
  const k = 1 - exp(-5 * dt); a.vx += (tx - a.vx) * k; a.vz += (tz - a.vz) * k; a.x += (a.vx + a.px) * dt; a.z += (a.vz + a.pz) * dt;
  const sp = hypot(a.vx, a.vz); a.speed = sp; a.phase += dt * (sp > 2.3 ? cadence(sp, a.T?.scale || 1) : amble(sp / a.body.scale)); if (sp > 0.35) a.yaw += clamp(wrap(atan2(a.vx, -a.vz) - a.yaw) * 7 * dt, -5 * dt, 5 * dt);
  a.gait = sp > 2.3 ? ['jog', Pose.run(a.phase, sp / 9, false)] : sp > 0.3 ? ['stroll', Pose.stroll(a.phase, sp, mood)] : null; return !a.gait;
}
const turnTo = (a, x, z, dt, v = 4) => { a.yaw += clamp(wrap(atan2(x - a.x, -(z - a.z)) - a.yaw) * v * dt, -4 * dt, 4 * dt); };

// Everybody on the other side, once the play is dead.
export function after(w, d, dt) {
  if (w.cast !== w.state) cast(w);
  const A = d.after, p = w.player, b = d.body, t = A.t += dt; d.w = w; d.y = 0; d.hunting = false;
  if (b.limp) { // give him a moment, then up he gets, in his own time
    d.limpT += dt; const i = J.PELVIS * 3; d.x = b.x[i]; d.z = b.x[i + 2]; w.fallOn(d, dt);
    if (d.limpT > (w.grips.some((g) => g.d === d) ? 1.7 : 0.55 + A.wait) && t > 0.35 && hypot(b.v[i], b.v[i + 1], b.v[i + 2]) < 1.2) { w.grips = w.grips.filter((g) => g.d !== d); startRise(d, A.role === 'crow' || A.role === 'lend' ? 1.2 : 1.5 + 0.7 * A.wait); d.st = 'after'; A.t = 0; }
    return;
  }
  if (d.up) { rising(d, dt, A.role === 'crow' ? d.yaw : atan2(p.x - d.x, -(p.z - d.z))); if (!d.up) A.t = 0; return; }
  d.st = 'after'; b.muscle = min(1, b.muscle + dt * 1.5); d.balance = 1; let pose, kind;
  const shiftW = Pose.shift(t + A.k, 2.6), put = (k, g) => { kind = k; pose = g; };
  if (A.role === 'crow') { // two or three strides away from the pile, then lets them have it
    A.spot ||= [d.x + 2.6 * sin(d.yaw + 0.5), d.z - 2.6 * cos(d.yaw + 0.5)]; if (toward(d, ...A.spot, 3.4, 0.3, dt) || A.there) { A.there ||= t; const c = w.eye; if (c) turnTo(d, c[0], c[1], dt); const n = A.k % Pose.CROW.length; put('crow' + n, Pose.CROW[n](t - A.there)); }
  } else if (A.role === 'mob' && w.felled) { const f = w.felled, s = A.k % 2 ? 1 : -1; if (toward(d, f.x + s * 1.1, f.z + 0.5, 4.6, 0.35, dt)) { turnTo(d, f.x, f.z, dt); put('clap', Pose.clap(t, shiftW * 0.5)); }
  } else if (A.role === 'lend') {
    const up = !p.body.limp && !p.up; A.side ||= sin(p.yaw) * (d.z - p.z) + cos(p.yaw) * (d.x - p.x) > 0 ? 1 : -1; A.spot ||= [p.x + cos(p.yaw) * 1.15 * A.side, p.z + sin(p.yaw) * 1.15 * A.side];
    if (toward(d, ...A.spot, 2.6, 0.2, dt)) { turnTo(d, p.x, p.z, dt); if (!up && !w.stay) put('lend', Pose.lend(t, reachFor(d, p))); else if (up) { A.role = 'stroll'; A.spot = null; } else put('hips', Pose.hips(t, shiftW)); }
  } else if (A.role === 'pound' && t < 1.8) put('pound', Pose.pound(t));
  else { // wanders off
    if (!A.spot) { const a = (A.k % 13 - 6) * 0.22 + (w.state === 'td' ? 0 : PI), r = 1.2 + A.k % 5 * 0.9; A.spot = [clamp(d.x + sin(a) * r, -11, 11), w.state === 'td' ? min(d.z + 2 + r, p.z + 22) : d.z - cos(a) * r]; }
    if (t < A.wait && hypot(d.vx, d.vz) > 1.5) { d.vx *= exp(-3 * dt); d.vz *= exp(-3 * dt); d.x += d.vx * dt; d.z += d.vz * dt; d.phase += dt * cadence(hypot(d.vx, d.vz)); put('jog', Pose.run(d.phase, hypot(d.vx, d.vz) / 9, false)); } else if (toward(d, ...A.spot, 1.25 + (A.k % 3) * 0.15, 0.25, dt, A.mood)) { if (w.state !== 'td') turnTo(d, p.x, p.z, dt, 2); const n = A.k % Pose.GLUM.length; put('glum' + n, w.state === 'td' ? Pose.GLUM[n](t, shiftW) : A.k % 2 ? Pose.hips(t, shiftW) : Pose.stand(t, { w: shiftW, wide: 0.07 })); }
  }
  if (!pose) [kind, pose] = d.gait || ['stand', Pose.stand(t, { w: shiftW })]; if (kind === 'jog' || kind === 'stroll') d.flair(pose);
  d.rate = 7; d.aim(pose, 'after-' + kind); d.drive(dt);
}
// The other man's nearest hand, from this one's hips.
function reachFor(d, p) {
  const x = p.body.x, i = J.PELVIS * 3, b = d.body, c = cos(d.yaw), s = sin(d.yaw); let best = null, far = 9;
  for (const j of [J.HAL, J.HAR, J.SHL, J.SHR]) { const dx = x[j * 3] - b.x[i], dy = x[j * 3 + 1] - b.x[i + 1], dz = x[j * 3 + 2] - b.x[i + 2], r = hypot(dx, dy, dz) + (j < J.HAL ? 0.25 : 0); if (r < far) { far = r; best = [(dx * c + dz * s), dy, (dx * s - dz * c)]; } }
  const l = hypot(...best), k = min(1, 0.95 / l); return best.map((v) => v * k / b.scale);
}

// The runner himself. Returns [pose, kind], or null while he is still being thrown about.
export function afterHim(w, p, dt, sev) {
  p.w = w; const A = (p.after && p.afterFor === w.state ? p.after : (p.afterFor = w.state, p.after = { t: 0, k: Math.floor(Math.random() * 97), dir: p.x > 0 ? -1 : 1 })), t = A.t += dt, W = Pose.shift(t + A.k, 2.2), limp = Math.max(sev('legL'), sev('legR'));
  if (w.state === 'td') { // round he goes, arm in the air, and then he stops and gives it back to them
    A.at ||= [p.x, p.z]; const a = 0.4 + t * 0.75, r = 2.4, v = t < 0.9 ? 3.2 : 1.35 * (1 - 0.3 * limp), x = clamp(A.at[0] + A.dir * r * sin(a), -11, 11), z = max(-99.5, A.at[1] + r * (1 - cos(a)) * 0.8);
    toward(p, x, z, v, 0.15, dt, 'proud'); const s = hypot(p.vx, p.vz); if (t > 4.2) { p.vx *= exp(-6 * dt); p.vz *= exp(-6 * dt); } return s > 0.45 && t < 4.4 ? [Pose.lap(p.phase, s, t), 'lap'] : [Pose.salute(t), 'salute'];
  }
  if (t < 1.5) return [Pose.dust(t, W * 0.6), 'dust'];
  A.spot ||= [clamp(p.x + A.dir * 0.8, -11, 11), p.z + 5]; if (!toward(p, ...A.spot, 1.2 * (1 - 0.35 * limp), 0.3, dt, 'low') && p.gait) return [p.gait[1], 'trudge']; return [Pose.hips(t, W), 'hips'];
}
