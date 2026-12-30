// The whole game simulation. Knows nothing about rendering, sound or input
// devices, so it can be run headless (see test/).
import { Body, J, N, NP, collide } from './body.js';
import { Prop, collideProp } from './props.js';
import * as Pose from './poses.js';
import { cadence, landed } from './gait.js';
import { fall, goDown } from './react.js';
import { huddle, station } from './huddle.js';
import { after, afterHim, lying, rising, startRise } from './after.js';
import { room, spans } from './routes.js';

// How hard each kind drives through a tackle: his legs are still pushing when he hits.
const DRIVE = { backer: 2.9, missile: 2.5, big: 3.4, diver: 1.6 };
export const YD = 0.9144;
export const HALF_W = 15 * YD;
export const GOAL = 100 * YD;
// The end zone is painted in bands; crossing nearer the middle pays more.
export const BANDS = [[2.6, 500], [7.4, 250], [99, 100]];
export const bandAt = (x) => BANDS.find(([w]) => Math.abs(x) <= w)[1];
export const DT = 1 / 120;
// Stamina spent on each move, out of 1. Trucking is paid for with its own meter.
// Every juke moves him the same distance in the same time and protects him just as well; only the look differs.
// T: how long the body takes over it. turn: how the whole of him turns, on top of the pose, going left.
export const JUKES = {
  cut:   { T: 0.32, pose: (d, u) => Pose.juke(d, early(u)), turn: () => 0 },
  hop:   { T: 0.4, pose: (d, u) => Pose.hop(d, early(u)), turn: () => 0 },
  fake:  { T: 0.4, pose: (d, u) => Pose.fake(d, early(u)), turn: (u) => 0.5 * Math.sin(Math.PI * Math.min(1, u / 0.5)) },
  cross: { T: 0.4, pose: (d, u) => Pose.cross(d, early(u)), turn: (u) => -0.85 * Math.sin(Math.PI * u) },
  spin:  { T: 0.48, pose: (d, u) => Pose.spin(u), turn: (u) => Math.PI * 2 * u * u * (3 - 2 * u) },
  // earned with medals (see locker.js)
  stutter: { T: 0.44, pose: (d, u) => Pose.stutter(d, early(u)), turn: () => 0 },
  swim:  { T: 0.42, pose: (d, u) => Pose.swim(d, early(u)), turn: (u) => -0.45 * Math.sin(Math.PI * Math.min(1, u / 0.7)) },
  whirl: { T: 0.48, pose: Pose.whirl, turn: (u) => Math.PI * 2 * u * u * (3 - 2 * u) },
};
export const STARTERS = ['cut', 'hop', 'fake', 'cross', 'spin'];
const FINE = 0.25; // seconds from contact: leave a move this late and time stands still
const SIDESTEP = 0.32, OFF = 0.22; // he is quickest a fifth of the way through: gone at once, and the rest of it is landing
const dart = (u) => (u < OFF ? Math.sin(Math.PI / 2 * u / OFF) : Math.cos(Math.PI / 2 * (u - OFF) / (1 - OFF)));
const MEMORY = 0.35, TAP = 0.18; // seconds a move is remembered if it comes too soon; hammering is forgotten faster
const early = (u) => 1 - (1 - u) ** 1.5; // the body keeps up with his feet
export const COST = { left: 0.13, right: 0.13, spin: 0.2, jump: 0.14, slide: 0.17, stiff: 0.16, truck: 0 };
const SWING = 3.8;      // radians a second the view comes round at most
const WHIP = 7;           // metres a second the part of him that is hit gets thrown, at the hardest
const BACK_LINE = 10 * YD; // behind your own end zone
export const PLANE = -(GOAL - 0.36); // the near edge of the painted goal line, which belongs to the end zone

// How sharply he can change direction at a given speed: everything at a jog,
// about two thirds at a run, under a third flat out.
export const agility = (v) => Math.max(0.25, Math.min(1, 1 - (v - 5) * 0.16));

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPi = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

// commit, launch: seconds before contact at which the defender commits / launches
// hunt: speed when chasing from behind; lunge: how much faster than the runner he dives from there, and from what range. The runner does 5.7 showboating, 7.4 running, 9.4 sprinting.
export const TYPES = {
  backer:  { scale: 1.0, mass: 1.1, speed: 6.0, accel: 12, react: 6, commit: 0.62, launch: 0.34, low: false, vy: 1.7, burst: 2.4, hunt: 6.8, lunge: 3.9, range: 2.2, power: 1 },
  diver:   { scale: 0.95, mass: 0.9, speed: 6.8, accel: 14, react: 7, commit: 0.66, launch: 0.4, low: true, vy: 0.7, burst: 2.6, hunt: 7, lunge: 4.6, range: 1.35, power: 0.95 },
  missile: { scale: 1.02, mass: 1.05, speed: 8.4, accel: 18, react: 4, commit: 0.6, launch: 0.36, low: false, vy: 2.3, burst: 2.8, hunt: 7.2, lunge: 2.9, range: 2.2, power: 1.25 },
  big:     { scale: 1.12, mass: 1.7, speed: 3.9, accel: 8, react: 5, commit: 0.55, launch: 0.22, low: false, wrap: true, vy: 0, burst: 2.2, hunt: 4.6, lunge: 3, range: 2, power: 1.5 },
};

// Which joints count as which body part, and how readily each is hurt.
const BODY_PART = { [J.HPL]: 'legL', [J.KNL]: 'legL', [J.FTL]: 'legL', [J.HPR]: 'legR', [J.KNR]: 'legR', [J.FTR]: 'legR', [J.SHL]: 'armL', [J.ELL]: 'armL', [J.HAL]: 'armL', [J.SHR]: 'armR', [J.ELR]: 'armR', [J.HAR]: 'armR', [J.CHEST]: 'ribs', [J.PELVIS]: 'ribs' };
export const PART_NAMES = { legL: 'left leg', legR: 'right leg', armL: 'left arm', armR: 'right arm', ribs: 'ribs' };
export const noInjuries = () => ({ legL: 0, legR: 0, armL: 0, armR: 0, ribs: 0 });
export const grade = (v) => (v >= 1 ? 2 : v >= 0.5 ? 1 : 0); // 0 fine, 1 hurt, 2 broken
// A trainer patches the worst one up a step.
export function treat(inj) { const k = Object.keys(inj).reduce((a, b) => (inj[b] > inj[a] ? b : a)); if (inj[k] < 0.5) return null; inj[k] = grade(inj[k]) === 2 ? 0.6 : 0; return k; }

const ARMS = []; for (const i of [9, 10, 11, 12, 13, 14, 20, 21]) ARMS[i] = 1; // these the body blends itself
class Actor {
  constructor(x, z, yaw, scale, mass) {
    this.body = new Body(scale, mass);
    this.x = x; this.z = z; this.y = 0; this.vy = 0;
    this.yaw = yaw; this.speed = 0;
    this.vx = 0; this.vz = 0; this.px = 0; this.pz = 0; // px,pz: velocity from shoves
    this.phase = Math.random() * 6; this.t = 0;
    this.balance = 1; this.touching = new Map(); this.gaze = 0; // which way he is looking, off the way he faces
    this.grime = new Float32Array(6); // front, back, legs, shins, helmet, arms: how filthy, 0 to 1
    this.cur = Float64Array.from({ length: NP }, (_, i) => Pose.idle(0, false)[i] || 0); this.off = new Float64Array(NP); this.rate = 16; this.spinYaw = 0;
    this.q = new Float64Array(NP); this.sprung = { lean: 0, leanV: 0, roll: 0, rollV: 0, dip: 0, dipV: 0, vx: 0, vz: 0 }; this.up = null; this.w = null; this.gait = null;
    const r = () => Math.random() * 2 - 1; this.ways = { lean: 0.07 * r(), swing: 1 + 0.2 * r(), bend: 0.22 * r(), wide: 0.05 + 0.08 * r(), twist: 1.1 + 0.35 * r(), hips: 1.1 + 0.4 * r(), bounce: 1 + 0.25 * r(), feet: 0.03 * r(), nod: 0.1 * r() }; // no two men run alike
  }
  // His own way of running, laid over a stride. arms: how many are free to swing.
  flair(g, arms = 2) {
    const S = this.ways; g[0] += S.lean; g[2] *= S.twist; g[17] = (g[17] || 0) * S.twist; g[18] = (g[18] || 0) * S.hips; g[16] = (g[16] || 0) * S.bounce; g[7] += S.feet; g[8] += S.feet; g[15] += S.nod;
    for (let i = 0; i < arms; i++) { g[9 + i] = 0.1 + (g[9 + i] - 0.1) * S.swing; g[11 + i] += S.wide; g[13 + i] += S.bend; } return g;
  }
  // The weight he carries: he leans into whatever pushes him along, a little late, and rocks back past upright when it stops.
  heft(dt) {
    const S = this.sprung, vx = this.vx + this.px, vz = this.vz + this.pz, ax = (vx - S.vx) / dt, az = (vz - S.vz) / dt, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = this.move ? 0.35 : 1; S.vx = vx; S.vz = vz;
    const L = clamp((ax * s - az * c) * 0.02, -0.2, 0.22) * k, R = clamp((ax * c + az * s) * 0.02, -0.26, 0.26) * k;
    S.leanV += ((L - S.lean) * 130 - S.leanV * 13) * dt; S.lean += S.leanV * dt; S.rollV += ((R - S.roll) * 130 - S.rollV * 13) * dt; S.roll += S.rollV * dt; S.dipV += (-S.dip * 210 - S.dipV * 15) * dt; S.dip += S.dipV * dt;
  }
  thump(v) { this.sprung.dipV += v; }
  // Whiplash: a knock on joint j bends him about the place it landed, and he springs back. k: how hard, 0 to 1; from: which way it shoves him.
  whip(j, k, from) {
    if (this.body.limp) return; const W = this.whipped ??= { x: new Float64Array(NP), v: new Float64Array(NP), on: 0 }, s = Math.sin(this.yaw), c = Math.cos(this.yaw), r = from[0] * c + from[2] * s, f = from[0] * s - from[2] * c, V = W.v, K = k * 17;
    const side = j === J.HEAD || j === J.CHEST || j === J.PELVIS ? 0 : j % 2 ? -1 : 1, i = side > 0 ? 1 : 0, tucked = this.isPlayer && side === this.hand; W.on = 1;
    if (j < 9) { // above the belt: the shoulder goes, the hips stay, and the head comes after
      V[0] += f * 0.5 * K; V[1] += r * 0.55 * K; V[2] += (side * f * 1.1 + r * 0.35) * K; V[15] += f * 0.7 * K;
      for (const q of side ? [i] : [0, 1]) if (!(this.isPlayer && (q ? 1 : -1) === this.hand)) { V[11 + q] += 1.1 * K; V[9 + q] -= f * 1.1 * K; V[13 + q] -= 0.6 * K; }
      if (tucked) V[11 + i] += 0.25 * K;
    } else { // a leg is taken from under him: that knee goes, and he tips over it
      V[5 + i] += 1.15 * K; V[3 + i] += (0.25 + f * 0.6) * K; V[7 + i] += side * r * 0.4 * K; V[1] += (side * 0.35 - r * 0.25) * K; V[0] += 0.4 * K; V[2] -= side * 0.4 * K;
      const q = i ? 0 : 1; if (!(this.isPlayer && (q ? 1 : -1) === this.hand)) { V[11 + q] += 1.2 * K; V[13 + q] -= 0.5 * K; }
    }
  }
  sway(dt) {
    const W = this.whipped, q = this.q; if (!W?.on) return; let most = 0;
    for (let i = 0; i < NP; i++) { const v = W.v[i] += (-W.x[i] * 125 - W.v[i] * 12.5) * dt; W.x[i] += v * dt; most = Math.max(most, Math.abs(W.x[i]), Math.abs(v) * 0.05); q[i] += clamp(W.x[i], -0.95, 0.95); }
    q[5] = Math.max(0, q[5]); q[6] = Math.max(0, q[6]); q[13] = Math.max(0.05, q[13]); q[14] = Math.max(0.05, q[14]); if (most < 0.004) { W.on = 0; W.x.fill(0); W.v.fill(0); }
  }
  // `kind` names the pose. Within one kind the body tracks it exactly, so a
  // stride keeps its full swing; a new kind is eased into at `rate`.
  aim(p, kind) {
    if (kind !== this.posed) { this.posed = kind; for (let i = 0; i < NP; i++) this.off[i] = ARMS[i] ? 0 : this.cur[i] - (p[i] || 0); const b = this.body; b.armFrom.set(b.arms); b.armK = 1; }
    this.goal = p;
  }
  settle(p) { this.settleOn(p); this.body.pose(this.cur, this.x, this.y, this.z, this.yaw); this.body.snap(); }
  settleOn(p) { this.cur.fill(0); this.cur.set(p); this.posed = null; this.body.armK = 0; }
  // Drive the muscles toward the current pose for this step.
  drive(dt) {
    const k = Math.exp(-this.rate * dt), g = this.goal, c = this.cur, o = this.off; this.body.armK *= k;
    for (let i = 0; i < NP; i++) c[i] = (g[i] || 0) + (o[i] *= k);
    this.heft(dt); const q = this.q, S = this.sprung, d = this.y > 0.02 ? 0 : clamp(S.dip, -0.12, 0.7); q.set(c); // on top of the pose, and never part of it
    if (this.posed !== 'dive' && this.posed !== 'up') { q[0] += S.lean + 0.3 * d; q[1] += S.roll; q[3] += 0.5 * d; q[4] += 0.5 * d; q[5] = Math.max(0, q[5] + d); q[6] = Math.max(0, q[6] + d); this.sway(dt); }
    this.body.pose(q, this.x, this.y, this.z, this.yaw + this.spinYaw);
  }
  // Let physical displacement of the hips move the player, so shoves matter.
  follow(dt) {
    const b = this.body, i = J.PELVIS * 3;
    const ex = b.x[i] - b.target[i], ez = b.x[i + 2] - b.target[i + 2];
    this.x += ex * 0.12; this.z += ez * 0.12;
    const d = Math.exp(-5 * dt); this.px *= d; this.pz *= d;
  }
  goLimp() {
    if (this.body.limp) return; if (this.whipped) { this.whipped.on = 0; this.whipped.x.fill(0); this.whipped.v.fill(0); }
    this.body.limp = true; this.body.muscle = 0; this.body.armK = 0; this.limpT = 0; this.restT = 0; this.shape = null;
    goDown(this.body, this.yaw + this.spinYaw);
    this.up = null; this.sore = this.worst(); // what he will be holding when he stops rolling
  }
  // The joint that has just taken the biggest knock.
  worst() { const k = this.felt; let j = -1, v = 3.5; if (k) for (const i of [J.HEAD, J.CHEST, J.ELL, J.ELR, J.KNL, J.KNR, J.FTL, J.FTR]) if (k[i] > v) { v = k[i]; j = i; } return j; }
  at(j) { const x = this.body.x, i = j * 3; return [x[i], x[i + 1], x[i + 2]]; }
}

// Being held: he keeps at least this much balance to begin with, and loses no more than this a second however many hands are on him.
const FOOTING = 0.6, DRAG = 0.65;
export class World {
  constructor(level = {}) {
    this.level = level;
    this.skill = level.skill ?? 1;          // scales defender speed & reactions
    this.grip = level.grip ?? 1;            // footing: 1 dry, <1 slippery
    this.t = 0; this.state = 'ready'; this.stateT = 0;
    this.events = [];
    this.reactions = level.reactions !== false; // off: they fall like sacks
    this.team = level.team ?? 0; this.play = null; this.huddleT = 0.5; // how often defenders work together
    this.jukes = level.jukes || STARTERS; this.party = Pose.PARTY[level.party] || Pose.PARTY.arms; this.wet = level.look === 'rain' || level.look === 'storm'; this.nickT = -9;
    this.hitV = 0; this.clash = 0; this.brittle = Math.random() < 0.2;
    this.score = 0; this.combo = 1; this.comboT = 0; this.power = level.power ?? 0;
    this.stats = { evades: 0, trucks: 0, clean: true };
    this.tally = { yards: 0, tricks: 0, showboat: 0, touchdowns: 0 }; this.showPts = 0;
    this.best = 0;
    this.route = level.route || null; // red ground, if there is any
    this.defenders = []; this.props = []; this.mud = []; this.zones = []; this.grips = [];
    const p = this.player = new Actor(0, 1.5, 0, 1, 1);
    Object.assign(p, { isPlayer: true, move: null, moveT: 0, cool: 0, lat: 0, last: null, lastT: 9, stamina: 1, buffer: null, bufT: 0, hand: 1, stiffSide: -1, view: 0, viewV: 0, course: 0, about: 0, fight: -9, foe: null, shoveSide: -1 }); // view: the way you are looking; course: the way he has been going lately; about: which way he is turning right round
    this.injuries = { ...noInjuries(), ...level.injuries }; this.applyInjuries();
    if (level.grime) p.grime.set(level.grime);
    p.settle(Pose.idle(0, true));
    this.ball = { x: [0, 0, 0], v: [0, 0, 0], held: true };
    for (const it of level.items || []) this.add(it);
    this.placeBall(); this.crowd = [p, ...this.defenders]; this.stay = false; this.felled = null; this.cheer = 0.7; this.eye = null; // stay: he will not be getting up. eye: where the camera is, for anybody playing up to it
  }

  add(it) {
    const x = it.x, z = -it.y * YD;
    if (it.k in TYPES) {
      const T = TYPES[it.k], d = new Actor(x, z, Math.PI, T.scale, T.mass);
      d.grime.forEach((_, i) => (d.grime[i] = (this.level.worn || 0) * Math.random()));
      Object.assign(d, { T, kind: it.k, st: 'wait', role: null, lane: 0, pointT: 0, wake: it.wake ?? 21, estX: 0, estZ: 0, near: 9, touched: false, judged: false, commitT: 0, n: this.defenders.length });
      d.settle(Pose.ready(0, d.n, it.k === 'big'));
      this.defenders.push(d);
    } else if (it.k === 'mud') this.mud.push({ x, z, rx: it.rx ?? 3, rz: it.rz ?? 3.2 });
    else if (it.k === 'zone') this.zones.push({ x, z, w: 2.5, l: 1.8, pts: it.pts || 200, hit: false });
    else this.props.push(new Prop(it.k, x, z, it.yaw ?? 0));
  }

  // How far he is from the red or the sideline, in metres, and where it is on one side of him.
  room(x, z) { return room(this.route, x, -z / YD); }
  verge(side, z) { const S = spans(this.route, -z / YD), x = this.player.x, s = S.find(([a, b]) => x >= a && x <= b) || S[side > 0 ? S.length - 1 : 0]; return s[side > 0 ? 1 : 0]; }
  sev(k) { return [0, 0.5, 1][grade(this.injuries[k])]; }
  applyInjuries() {
    const p = this.player, t = p.body.tone, L = grade(this.injuries.armL), R = grade(this.injuries.armR);
    // a broken arm just hangs from the shoulder
    t[J.ELL] = L === 2 ? 0.02 : 1; t[J.HAL] = L === 2 ? 0 : 1; t[J.ELR] = R === 2 ? 0.02 : 1; t[J.HAR] = R === 2 ? 0 : 1;
    if (R > L) p.hand = -1; else if (L > R) p.hand = 1;
  }
  canStiff(side) { return grade(this.injuries[side < 0 ? 'armL' : 'armR']) < 2; }

  // Turn this step's joint contacts into lasting damage. One tackle, however long it lasts and however
  // often he is thrown about, hurts one part of him, and makes it one step worse.
  // Whoever has been knocked off his feet meets the ground once, and that is a sound of its own, a moment after the hit.
  landings() {
    for (const a of [this.player, ...this.defenders]) { const b = a.body, c = J.CHEST * 3 + 1, h = J.PELVIS * 3 + 1; if (!b.limp) { a.fell = false; a.drop = 0; continue; } if (a.fell) continue;
      a.drop = Math.max(a.drop || 0, -b.v[c], -b.v[h]); if (Math.min(b.x[c], b.x[h]) < 0.27 * b.scale) { a.fell = true; this.emit('crash', { d: a === this.player ? null : a, v: a.drop, x: b.x[h - 1], z: b.x[h + 1] }); } }
  }
  wear() {
    const p = this.player, kn = p.body.knock;
    if (this.state === 'live' || (this.state === 'down' && this.stateT < 0.4)) {
      p.wearPk ??= noInjuries(); const now = {}, held = this.grips.length > 0 && !p.body.limp, H = this.hurtBy;
      if (H && (held || p.body.limp)) H.t = this.t; else if (H && this.t - H.t > 1.5) this.hurtBy = null;
      for (let i = 0; i < N; i++) { const k = BODY_PART[i]; if (k && kn[i] > (now[k] || 0)) now[k] = kn[i]; }
      for (const k in p.wearPk) {
        const v = now[k] || 0, pk = p.wearPk[k];
        if (v > pk) {
          const T = k === 'ribs' ? 8.8 : 6.2, was = grade(this.injuries[k]);
          let d = (Math.max(0, v - T) - Math.max(0, pk - T)) * (k === 'ribs' ? 0.05 : 0.062);
          if (p.move === 'truck' || p.move === 'spin' || p.move === 'slide') d *= 0.4;
          if (held) d *= 0.2; // being swung about is not being hit
          if (this.hurtBy) d = 0;
          this.injuries[k] = Math.min(was ? 1.3 : this.brittle ? 1 : 0.8, this.injuries[k] + d); // a sound bone seldom goes at the first hit
          const g = grade(this.injuries[k]);
          if (g > was) { this.hurtBy = { t: this.t, part: k }; this.emit('injury', { part: k, grade: g }); this.applyInjuries(); }
          p.wearPk[k] = v;
        } else p.wearPk[k] = pk * 0.985;
      }
    }
    kn.fill(0);
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  setState(s) { this.state = s; this.stateT = 0; }
  // The same man, going low.
  low(d) { const { scale, mass, speed, accel, react, hunt, power } = TYPES[d.kind]; return { ...TYPES.diver, scale, mass, speed, accel, react, hunt, power }; }

  // Heads turn to whatever matters: the runner to the nearest trouble, with a glance over his shoulder
  // now and then when he is being hunted; everybody else to the runner.
  eyes(dt) {
    const p = this.player, k = 1 - Math.exp(-9 * dt), to = (a, x, z) => wrapPi(Math.atan2(x - a.x, -(z - a.z)) - a.yaw);
    let want = 0;
    if (!p.body.limp && this.state === 'live' && !p.move) {
      let best = 11, hunted = null; want = clamp((p.swerve || 0) * 0.8, -0.8, 0.8);
      for (const d of this.defenders) { if (d.body.limp || d.judged) continue; const r = Math.hypot(d.x - p.x, d.z - p.z) - (d.st === 'commit' || d.st === 'dive' ? 3 : 0), a = to(p, d.x, d.z); if (Math.abs(a) < 1.7) { if (r < best && d.st !== 'wait') { best = r; want = a; } } else if (d.hunting && r < 6 && (!hunted || r < hunted.r)) hunted = { r, a }; }
      if (hunted && best > 6 && this.t % 1.8 < 0.6) want = Math.sign(hunted.a) * 1.35;
    } else if (!p.body.limp && !this.ball.held && this.state === 'live') want = to(p, this.ball.x[0], this.ball.x[2]);
    p.gaze += (clamp(want, -1.35, 1.35) - p.gaze) * k;
    for (const d of this.defenders) d.gaze += ((d.body.limp || d.st === 'dive' ? 0 : clamp(to(d, p.x, p.z), -1.2, 1.2)) - d.gaze) * k;
  }
  // Whatever part of him is dragged along the ground picks some of it up.
  soil(dt) {
    for (const a of [this.player, ...this.defenders]) {
      const g = a.grime, x = a.body.x, v = a.body.v; if (!a.body.limp && a.move !== 'slide' && a.st !== 'dive' && !a.trip) continue;
      const s = Math.hypot(v[6], v[8]), wet = (this.wet ? 1.8 : 1) * (this.mud.some((m) => ((a.x - m.x) / m.rx) ** 2 + ((a.z - m.z) / m.rz) ** 2 < 1) ? 4 : 1), k = Math.min(1, s / 4) * wet * dt * 0.75; if (k <= 0) continue;
      const add = (i, n) => (g[i] = Math.min(1, g[i] + n));
      if (Math.min(x[4], x[7]) < 0.3) { // which side of him is down? forward is up the spine crossed with the shoulders
        const ux = x[3] - x[6], uz = x[5] - x[8], rx = x[12] - x[9], rz = x[14] - x[11], fy = (uz * rx - ux * rz) / 0.2; add(0, k * clamp(0.5 - fy, 0, 1)); add(1, k * clamp(0.5 + fy, 0, 1));
      }
      if (Math.min(x[J.KNL * 3 + 1], x[J.KNR * 3 + 1]) < 0.24) add(2, k); if (Math.min(x[J.FTL * 3 + 1], x[J.FTR * 3 + 1]) < 0.16) add(3, k); if (x[1] < 0.26) add(4, k); if (Math.min(x[J.HAL * 3 + 1], x[J.HAR * 3 + 1], x[J.ELL * 3 + 1], x[J.ELR * 3 + 1]) < 0.16) add(5, k * 0.8);
    }
  }
  get yards() { return clamp(-this.player.z / YD, 0, 100); }

  points(n) { const v = Math.round(n * this.combo); this.score += v; this.tally.tricks += v; return v; }
  bump() { this.combo = Math.min(8, this.combo + 1); this.comboT = 4; }

  // How far ahead of the runner something is, the way he is going.
  ahead(d) { const p = this.player, a = p.course; return (d.x - p.x) * Math.sin(a) - (d.z - p.z) * Math.cos(a); }

  // input: { steer: which way to head, in radians off the view, right positive, up to half a turn; sprint, showboat;
  //          act: null|'left'|'right'|'spin'|'jump'|'slide'|'stiff'|'truck' }
  step(input, dt = DT) {
    this.t += dt; this.stateT += dt;
    const p = this.player;
    if (this.state === 'ready' && input.go) { this.setState('live'); this.emit('snap'); }
    this.stepPlayer(input, dt);
    huddle(this, dt);
    for (const d of this.defenders) this.stepDefender(d, dt);
    this.eyes(dt);
    this.physics(dt);
    this.wear(); this.landings();
    this.soil(dt);
    this.stepBall(dt);
    this.judge(dt);
    if (this.combo > 1 && this.state === 'live') { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 1; this.emit('comboEnd'); } }
  }

  // ---------------------------------------------------------------- player
  stepPlayer(inp, dt) {
    const p = this.player, b = p.body;
    p.t += dt; p.steer = inp.steer || 0;
    if (b.limp) {
      p.limpT += dt; const over = this.state === 'td' ? 0.35 : this.state === 'down' ? 1.0 : 99, i = J.PELVIS * 3;
      if (this.stateT > over && p.limpT > 0.9 && Math.hypot(b.v[i], b.v[i + 1], b.v[i + 2]) < 0.9 && (!this.stay || (this.sev('legL') === 1 || this.sev('legR') === 1) && lying(b).back)) { this.grips = []; startRise(p, this.stay ? 3.4 : this.state === 'td' ? 0.95 : 2.1); p.sat = this.stay; return; }
      const L = grade(this.injuries.legL), R = grade(this.injuries.legR), hurt = Math.max(L, R) ? (L >= R ? J.KNL : J.KNR) : p.sore;
      const short = p.body.x[J.CHEST * 3 + 2] - PLANE; // a dive for the line
      if (this.reactions) fall(p, dt, { folded: p.limpT < 0.3 && this.grips.some((g) => g.hug && !g.d.T.low), out: clamp((this.hitV - 7) / 5, 0, 0.8), ball: this.ball.held ? p.hand : 0, reach: this.ball.held && short > -0.4 && short < 2.6 && p.vz < -2 && p.limpT < 1.4, nurse: hurt });
      return;
    }
    if (this.overFor(p, dt)) return;
    b.muscle = Math.min(1, b.muscle + dt * 1.5);
    const live = this.state === 'live';
    p.cool -= dt; p.lastT += dt; p.bufT -= dt;
    const held = this.grips.length;
    if (!held) p.balance = Math.min(1, p.balance + dt * 0.4); else if (!p.caught) p.balance = Math.max(p.balance, FOOTING); // however hard he was hit, time to notice and start hammering
    p.caught = held > 0;

    if (inp.act === 'stiff' && live && (held || this.t - p.fight < 0.45)) { if (held) this.shove(); } // the last of the hammering is not a stiff arm
    else if (inp.act) { p.buffer = inp.act; p.bufT = inp.act === 'stiff' ? TAP : MEMORY; }
    const swerve = p.buffer === 'left' || p.buffer === 'right', arm = p.move === 'stiff' && p.moveT > 0.12; // he can drop a stiff arm to juke
    if (live && p.buffer && p.bufT > 0 && (swerve && (arm || (!p.move && p.last === 'stiff')) || (!p.move && p.cool <= 0)) && p.y <= 0.02) this.startMove(p.buffer);
    else if (p.bufT <= 0) p.buffer = null;

    const muddy = this.mud.some((m) => ((p.x - m.x) / m.rx) ** 2 + ((p.z - m.z) / m.rz) ** 2 < 1);
    p.muddy = muddy;
    let want = 0;
    const sprint = live && inp.sprint && p.stamina > 0 && !inp.showboat && !p.gassed;
    p.showing = live && !!inp.showboat && !p.move && p.balance > 0.6 && Math.cos(p.yaw) > 0.2; // nobody cheers a man going the wrong way
    if (live) want = p.showing ? 5.7 : sprint ? 9.4 : 7.4;
    if (this.state === 'td') want = Math.max(0, this.party.slide && this.stateT > this.cheer ? this.party.slide * (1 - (this.stateT - this.cheer) / 1.1) : 5.5 - this.stateT * 4);
    if (this.state === 'oob') want = Math.max(0, 5 - this.stateT * 5);
    p.stamina = clamp(p.stamina + dt * (sprint ? -0.2 * (1 + this.sev('ribs')) : 0.13 * (1 - 0.4 * this.sev('ribs'))), 0, 1);
    if (p.stamina <= 0) p.gassed = true; else if (p.stamina > 0.3) p.gassed = false;
    p.sprinting = sprint;
    const lame = Math.max(this.sev('legL'), this.sev('legR')), both = Math.min(this.sev('legL'), this.sev('legR'));
    want *= 1 - 0.13 * lame - 0.07 * both - 0.03 * this.sev('ribs');
    if (muddy) want *= 0.68;
    want *= Math.max(0.45, 1 - 0.2 * held) * (0.55 + 0.45 * p.balance);
    if (p.move === 'truck') want = Math.max(want, 9.6);
    if (p.trip) want *= 0.7;
    if (!p.move) want *= 1 - 0.15 * Math.min(1, Math.abs(p.viewV) / 2.4 + Math.max(0, Math.abs(p.swerve || 0) - 0.9)); // nobody corners flat out
    if (p.move === 'slide') want = p.slideV * (1 - 0.35 * p.moveT / p.slideT);
    const grip = this.grip * (muddy ? 0.6 : 1);
    p.speed += clamp(want - p.speed, -10 * dt, 9 * dt * (0.5 + 0.5 * grip));

    const air = p.move === 'jump' || p.move === 'slide'; // no steering in either
    const steer = this.state === 'ready' ? 0 : live ? clamp(inp.steer || 0, -Math.PI, Math.PI) : 0;
    const nimble = agility(p.speed);
    const off = p.swerve = this.look(steer, nimble, grip, air, dt), turn = (air ? 0.7 : 7 * nimble) * grip;
    p.yaw += clamp(off * (air ? 1 : 9 * grip * nimble) * dt, -turn * dt, turn * dt);
    p.course += (p.yaw - p.course) * (1 - Math.exp(-4 * dt));

    // moves
    p.lat = 0; p.spinYaw = 0; b.hang = null;
    if (p.move) {
      p.moveT += dt;
      const t = p.moveT;
      if (p.move === 'left' || p.move === 'right') {
        const d = p.move === 'left' ? -1 : 1, T = SIDESTEP;
        p.lat = d * 9.6 * (0.7 + 0.3 * grip) * (0.7 + 0.48 * agility(p.moveV)) // a flat-out cut is a shallow one
           * (1 - 0.35 * this.sev(d < 0 ? 'legR' : 'legL')) // you cut off the far leg
           * dart(Math.min(1, t / T));
        const S = JUKES[p.style], u = Math.min(1, t / S.T); p.spinYaw = -d * S.turn(u); if (t >= T) p.lat = 0;
        if (t >= S.T) { p.spinYaw = 0; this.endMove(SIDESTEP + 0.16 - S.T); }
      } else if (p.move === 'spin') {
        const T = 0.56, u = Math.min(1, t / T), d = p.spinDir;
        p.spinYaw = -d * Math.PI * 2 * (u * u * (3 - 2 * u)); // rolls back over the trailing shoulder: clockwise from above going left
        p.lat = d * 3.6 * Math.sin(Math.PI * u);
        if (t >= T) { p.spinYaw = 0; this.endMove(0.22); }
      } else if (p.move === 'jump') {
        p.vy -= 13.5 * dt; p.y += p.vy * dt;
        if (p.y <= 0 && t > 0.1) { p.y = 0; p.vy = 0; p.thump(9); this.endMove(p.buffer && p.bufT > 0 ? 0 : 0.12); this.emit('land'); }
      } else if (p.move === 'truck' && t > 1.5) this.endMove(0.1);
      else if (p.move === 'slide' && t > p.slideT) { this.endMove(0.28); p.speed = Math.min(p.speed, 5.2); }
      else if (p.move === 'stiff' && t > 0.62) this.endMove(0.35);
    }
    // carried velocity lags the feet when footing is poor
    const fx = Math.sin(p.yaw) * p.speed + Math.cos(p.yaw) * p.lat, fz = -Math.cos(p.yaw) * p.speed + Math.sin(p.yaw) * p.lat;
    const tr = air ? 0.015 : p.lat ? 0.5 : 0.04 + 0.21 * grip * nimble;
    p.vx += (fx - p.vx) * tr; p.vz += (fz - p.vz) * tr;
    p.x += (p.vx + p.px) * dt; p.z += (p.vz + p.pz) * dt;

    const before = p.phase, sp = Math.hypot(p.vx, p.vz);
    const limpBeat = this.sev('legR') - this.sev('legL');
    p.phase += dt * cadence(sp) * (1 + 0.4 * limpBeat * Math.cos(p.phase)); // hurry off the bad leg
    if (sp > 2 && p.y <= 0 && p.move !== 'slide' && landed(before, p.phase)) { if (muddy || this.wet) p.grime[3] = Math.min(1, p.grime[3] + (muddy ? 0.09 : 0.012)); this.emit('step', { x: p.x, z: p.z, hard: p.sprinting, muddy }); }

    let g, kind = p.move || 'run'; const m = p.hand < 0; // poses are drawn ball-in-right-hand
    if (p.trip) { // a hand down, and he is away again
      const T = p.trip, was = T.t; T.t += dt; if (was < 0.17 && T.t >= 0.17) { const h = (m ? J.HAR : J.HAL) * 3; p.grime[5] = Math.min(1, p.grime[5] + 0.12); this.emit('handDown', { x: b.x[h], z: b.x[h + 2] }); }
      if (p.move || !live || T.t > 0.62) { p.trip = null; if (live && T.t > 0.62) this.emit('saved', { pts: this.points(100) }); }
    }
    if (this.demo?.move && this.demo.t > 0) { // trying a juke on in the locker room: there and back
      const S = JUKES[this.demo.move], c = this.demo.t / 1.5, w = c % 1, d = Math.floor(c) % 2 ? 1 : -1, u = Math.min(1, w * 1.5 / S.T); p.x = d * (-0.55 + 1.1 * u * u * (3 - 2 * u)); p.spinYaw = -d * S.turn(u);
      g = w * 1.5 < S.T ? S.pose(d * (m ? -1 : 1), u) : Pose.idle(p.t, true); kind = 'demo';
    }
    const jig = this.demo?.move ? -1 : this.demo ? this.demo.t : this.state === 'td' ? this.stateT - this.cheer : -1; // showing off
    if (jig > 0) {
      const F = this.party; g = F.pose(jig); kind = 'td'; if (F.turn) p.spinYaw = F.turn(jig);
      if (F.hop) { const [h, a] = F.hop(jig); if (a > 0 && a < Math.PI * 2) { b.hang = 0.72 + h; g = [...g]; g[0] -= a; for (const i of [3, 4, 9, 10]) g[i] += a; g[15] = 0; } }
      if (F.drop && jig > F.drop && this.ball.held && !this.demo) { this.ball.held = false; this.ball.v = [Math.sin(p.yaw) * 1.5, -12, -Math.cos(p.yaw) * 1.5]; this.emit('spiked'); }
    }
    else if (g) { /* already posed */ }
    else {
      const ph = m ? p.phase + Math.PI : p.phase;
      if (this.state === 'ready') { g = Pose.idle(p.t, true); kind = 'idle'; }
      else if (p.move === 'left' || p.move === 'right') { const S = JUKES[p.style]; g = S.pose((p.move === 'left') !== m ? -1 : 1, Math.min(1, p.moveT / S.T)); kind = p.style; }
      else if (p.move === 'spin') g = Pose.spin(p.moveT / 0.56);
      else if (p.move === 'jump') g = Pose.hurdle(p.moveT / 0.75);
      else if (p.move === 'slide') g = Pose.slide(p.moveT / p.slideT);
      else if (p.move === 'truck') g = Pose.truck(ph);
      else if (p.move === 'stiff') g = Pose.stiff(ph, m ? -p.stiffSide : p.stiffSide);
      else if (this.t - p.fight < 0.2) { g = Pose.stiff(ph, m ? -p.shoveSide : p.shoveSide); kind = 'shove'; }
      else if (p.trip) { g = Pose.topple(ph, p.trip.t / 0.62); kind = 'topple'; }
      else if (p.balance < 0.7) { g = Pose.stumble(ph, Math.min(1, sp / 9)); kind = 'stumble'; }
      else if (p.showing) { g = Pose.showboat(ph); kind = 'showboat'; }
      else g = p.flair(Pose.run(ph, clamp(sp / 9, 0.1, 1), true), 1);
      if (p.last === 'slide' && !p.move && p.lastT < 0.34) g = Pose.popUp(p.lastT / 0.34, g);
      if (m) { g = Pose.mirror(g); kind += '-'; }
    }
    if (p.move !== 'jump' && p.move !== 'slide' && this.state !== 'ready') for (const [k, sd] of [['legL', -1], ['legR', 1]]) if (this.sev(k)) Pose.limpOn(g, sd, this.sev(k), p.phase);
    if (this.sev('ribs') && !p.move) { g[0] += 0.15 * this.sev('ribs'); }
    g[1] += clamp(off * 0.35, -0.25, 0.25);
    p.rate = p.move ? 22 : kind.startsWith('shove') ? 34 : 18;
    p.aim(g, kind); p.drive(dt);
    if (p.showing) {
      this.showT = (this.showT || 0) + dt;
      // paid out only once you stop posing: get caught mid-strut and it's gone
      if (this.yards > this.best - 0.5) this.showPts += 110 * dt * this.combo; // fresh ground only
      this.power = Math.min(1, this.power + dt * 0.12);
    } else { this.showT = 0; if (this.showPts && !held && p.balance > 0.8) this.bankShow(); } // not while someone is hanging off you
  }

  // Once the play is dead he looks after himself: up off the turf, a walk back, a lap of honour. True if that is what he is doing.
  overFor(p, dt) {
    if (this.state === 'live' || this.state === 'ready' || this.demo) return false; const b = p.body;
    if (p.up) {
      if (p.sat && p.upT > p.up.T * 0.27) { b.muscle = Math.min(1, b.muscle + dt); p.aim(Pose.sitHurt(p.t, this.sev('legR') >= this.sev('legL') ? 1 : -1), 'sat'); p.rate = 4; p.drive(dt); return true; }
      if (rising(p, dt, this.state === 'td' ? 0 : undefined, [[-1, this.sev('legL')], [1, this.sev('legR')]])) this.cheer = this.stateT; return true;
    }
    if (this.state === 'td' ? this.stateT < this.cheer + (this.party.T || 2.4) : this.state === 'oob' && this.stateT < 0.9) return false;
    p.move = null; p.y = 0; p.lat = p.spinYaw = 0; b.hang = null; b.muscle = Math.min(1, b.muscle + dt * 1.5); let [g, kind] = afterHim(this, p, dt, (k) => this.sev(k)); const m = p.hand < 0;
    if (this.ball.held) { g[10] = 0.2; g[12] = 0.13; g[14] = 1.95; g[21] = 0; if (m) g = Pose.mirror(g); } else if (kind === 'lap' || kind === 'salute') { g[10] = g[9]; g[12] = g[11]; g[14] = g[13]; g[21] = g[20]; }
    if (Math.hypot(p.vx, p.vz) > 0.3) for (const [k, sd] of [['legL', -1], ['legR', 1]]) if (this.sev(k)) Pose.limpOn(g, sd, this.sev(k) * 0.7, p.phase);
    p.rate = 6; p.aim(g, 'after-' + kind + m); p.drive(dt); return true;
  }

  // There is no straight and no turning point, only where you are looking. He heads for `steer`
  // off the view, and the view swings round behind him for as long as it is off: a touch of
  // steering is a swerve, holding it is a turn, and it is the same all the way round the clock.
  // Dead ahead and dead behind are the two places the view rests.
  look(steer, nimble, grip, air, dt) {
    const p = this.player, s = Math.sin(steer);
    p.viewV = s ** 3 * SWING * nimble ** 0.75 * (0.4 + 0.6 * grip) * (air ? 0.25 : 1); // wide when quick, tight when slow
    p.view += p.viewV * dt; let off = wrapPi(p.view + steer - p.yaw);
    if (Math.abs(off) > 2.5) { // right about: either way round will do, so stick with one. Off the sideline first, then away from whoever is closest
      if (!p.about) { const r = Math.cos(p.yaw); p.about = Math.abs(p.x) > HALF_W - 2.5 && Math.abs(r) > 0.3 ? -Math.sign(p.x * r) : Math.abs(off) < 3.1 ? Math.sign(off) : -this.sideOf(12); }
      if (Math.sign(off) !== p.about) off += p.about * Math.PI * 2;
    } else p.about = 0;
    return off;
  }
  // Which side of him the closest man standing is on: -1 left, 1 right.
  sideOf(near) { const p = this.player; let side = -1; for (const d of this.defenders) { const x = d.x - p.x, z = d.z - p.z, r = Math.hypot(x, z); if (r < near && !d.body.limp) { near = r; side = x * Math.cos(p.yaw) + z * Math.sin(p.yaw) > 0 ? 1 : -1; } } return side; }
  bankShow() { const n = Math.round(this.showPts); this.showPts = 0; if (n < 20) return; this.score += n; this.tally.showboat += n; this.emit('showboat', { pts: n }); }

  startMove(m) {
    const p = this.player, ask = m === 'left' ? -1 : m === 'right' ? 1 : 0, way = ask * (Math.cos(p.yaw - p.view) < 0 ? -1 : 1); // left on the screen is his right when he runs at you
    if (way) m = way < 0 ? 'left' : 'right';
    if (way && this.grips.length) m = 'spin'; // held: only a spin will do
    else if (way) { const all = this.jukes || Object.keys(JUKES), k = all.filter((s) => s !== p.style); p.style = k.length ? k[Math.floor(Math.random() * k.length)] : all[0]; } // never the same one twice running
    if (p.gassed && COST[m]) { p.buffer = null; this.emit('winded'); return; }
    if (m === 'truck') { if (this.power < 1) { p.buffer = null; return; } this.power = 0; }
    if (m === 'stiff') {
      // toward the nearest man in front, with whichever arm is on that side
      let near = 7, side = -p.hand;
      for (const d of this.defenders) { const r = Math.hypot(d.x - p.x, d.z - p.z); if (r < near && !d.body.limp && this.ahead(d) > -0.8) { near = r; const rel = (d.x - p.x) * Math.cos(p.yaw) + (d.z - p.z) * Math.sin(p.yaw); side = Math.abs(rel) < 0.35 ? -p.hand : Math.sign(rel); } }
      if (!this.canStiff(side)) { p.buffer = null; this.emit('noArm', { side }); return; }
      p.stiffSide = side; p.stiffHit = false;
      if (this.canStiff(-side)) p.hand = -side;     // tuck the ball in the other arm
    }
    if (m !== 'stiff' && m !== 'truck') this.cutFine();
    p.stamina -= COST[m] * (1 + 0.5 * this.sev('ribs')); if (p.stamina <= 0) { p.stamina = 0; p.gassed = true; }
    p.move = m; p.moveT = 0; p.moveV = p.speed; p.buffer = null; p.last = m; p.lastT = 0;
    if (m === 'jump') { p.vy = 5.1 * (1 - 0.1 * Math.max(this.sev('legL'), this.sev('legR'))); p.y = 0.021; }
    if (m === 'left' || m === 'right') p.speed *= 0.93;
    if (m === 'slide') { p.slideV = Math.max(7.6, p.speed * 1.08); p.slideT = 0.56 + 0.3 * (1 - this.grip); } // wet grass carries you further
    if (m === 'spin') {
      p.speed *= 0.9;
      // spin the way you are heading; dead straight, away from the closest man
      p.spinDir = way || (Math.abs(p.steer) > 0.15 ? Math.sign(p.steer) : -this.sideOf(9));
    }
    // violent footwork can tear free of a grab
    const odds = { spin: 1, truck: 1, stiff: 0.6, left: 0.55, right: 0.55, jump: 0.35, slide: 0.45 }[m];
    const n = this.grips.length;
    this.grips = this.grips.filter((g) => Math.random() > odds);
    if (n && !this.grips.length) this.emit('breakFree');
    this.emit('move', { move: m, style: way && m !== 'spin' ? p.style : null });
  }
  // Somebody has hold of you: every shove loosens his grip, and a few quick ones put him on the floor.
  // Fighting back also keeps you on your feet for longer (see pullGrip).
  shove() {
    const p = this.player; if (this.t - p.fight < 0.02) return; // every tap counts, even while the moment is slowed down
    const n = new Map(); for (const g of this.grips) n.set(g.d, (n.get(g.d) || 0) + 1);
    const d = p.foe = n.has(p.foe) ? p.foe : [...n].sort((a, b) => b[1] - a[1])[0][0];
    let side = -p.hand; if (!this.canStiff(side)) side = -side;
    const none = !this.canStiff(side); // no arms left to do it with: he has only his shoulders
    if (!none && this.canStiff(-side)) p.hand = -side;
    const big = d.kind === 'big', x = d.x - p.x, z = d.z - p.z, r = Math.hypot(x, z) || 1, rx = x / r, rz = z / r, push = (f) => { for (let i = 0; i < N; i++) { const top = i < 9 ? 0.4 : 0.14; d.body.knockOn(i, rx * f * top, 0, rz * f * top); } d.px += rx * f; d.pz += rz * f; };
    p.fight = this.t; p.shoveSide = side; p.stamina = Math.max(0, p.stamina - 0.03); p.balance = Math.min(1, p.balance + 0.05);
    d.loose = (d.loose || 0) + (big ? 0.26 : 0.36) * (p.gassed ? 0.65 : 1) * (none ? 0.5 : 1 - 0.4 * this.sev(side < 0 ? 'armL' : 'armR'));
    this.emit('shove', { d, k: Math.min(1, d.loose) }); if (d.loose < 1) { push(big ? 0.4 : 0.8); return; }
    this.grips = this.grips.filter((g) => g.d !== d); p.foe = null; d.loose = 0; d.judged = d.stiffed = true; d.letGo = this.t + 1; push(big ? 2.6 : 4.5);
    this.stats.evades++; this.bump(); this.power = Math.min(1, this.power + 0.15); const h = J.CHEST * 3, b = d.body.x;
    this.emit('shovedOff', { d, x: b[h], y: b[h + 1], z: b[h + 2], pts: this.points(150), free: !this.grips.length }); this.hurt(d, big ? 0.5 : 9, 6, p);
  }
  // How late did he leave it? Marks every man who was about to hit him.
  cutFine() {
    const p = this.player; let first = null;
    for (const d of this.defenders) {
      if (d.body.limp || d.judged || (d.st !== 'commit' && d.st !== 'dive' && d.st !== 'wrap')) continue; const t = this.contact(d); if (t > FINE) continue;
      d.fine = this.t; first ||= d;
    }
    if (first && this.t - this.nickT > 0.9) { this.nickT = this.t; this.emit('nick', { d: first }); }
  }
  // Seconds until this man hits the runner if neither changes course; 9 if he is going to miss.
  contact(d) {
    const p = this.player, x = d.x - p.x, z = d.z - p.z, vx = d.vx - p.vx - p.px, vz = d.vz - p.vz - p.pz, v2 = vx * vx + vz * vz; if (v2 < 1) return 9;
    const t = -(x * vx + z * vz) / v2; if (t < 0 || Math.hypot(x + vx * t, z + vz * t) > 1.15) return 9; return Math.max(0, t - 0.7 / Math.sqrt(v2));
  }
  endMove(cool) { const p = this.player; p.move = null; p.cool = cool; p.lastT = 0; }

  // ------------------------------------------------------------- defenders
  fallOn(d, dt) {
    if (this.reactions) { const has = [false, false]; let hug = null; for (const g of this.grips) if (g.d === d) { if (g.h !== J.CHEST) has[g.h - J.HAL] = true; if (g.hug) hug = d.T.low ? 'legs' : 'body'; } fall(d, dt, { hug, out: d.trucked ? 1 : d.stiffed ? 0.5 : 0, held: has, nurse: d.trucked || d.swept || d.stiffed ? (d.sore >= 0 ? d.sore : d.swept ? J.KNL : J.HEAD) : -1 }); }
  }
  stepDefender(d, dt) {
    const p = this.player, b = d.body, T = d.T;
    d.t += dt;
    const live = this.state === 'live';
    const rx = p.x - d.x, rz = p.z - d.z, dist = Math.hypot(rx, rz);
    if (!live && this.state !== 'ready' && d.st !== 'dive') return after(this, d, dt);

    if (b.limp) {
      d.limpT += dt;
      this.fallOn(d, dt);
      const i = J.PELVIS * 3; d.x = b.x[i]; d.z = b.x[i + 2];
      const calm = Math.hypot(b.v[i], b.v[i + 1], b.v[i + 2]) < 1.6;
      const dazed = d.trucked ? 3 : d.swept || d.stiffed ? 1.7 : 0.6; // a miss barely slows him; a proper hit does
      if (d.limpT > dazed && calm && !this.grips.some((g) => g.d === d)) {
        d.st = 'getup'; d.trucked = d.swept = d.stiffed = false; d.T = TYPES[d.kind]; d.role = null; d.fine = 0; startRise(d, 0.75);
      }
      return;
    }
    if (d.st === 'getup') {
      if (rising(d, dt, Math.atan2(rx, -rz))) { d.st = 'chase'; d.commitT = 0; d.near = 9; d.judged = d.touched = false; }
      return;
    }
    b.muscle = Math.min(1, b.muscle + dt * 1.2);
    d.balance = Math.min(1, d.balance + dt * 0.5); if (d.loose) d.loose = Math.max(0, d.loose - 0.4 * dt); // give him a rest and he gets his grip back

    const vx = p.vx + p.px, vz = p.vz + p.pz, k = 1 - Math.exp(-T.react * (0.6 + 0.4 * this.skill) * dt);
    let goal, want = 0, tx = rx, tz = rz;

    if (d.st === 'wait') {
      goal = Pose.ready(d.t, d.n, d.kind === 'big');
      if (live && -rz * -1 > 0 && dist < d.wake) { d.st = 'chase'; }
      d.yaw += wrapPi(Math.atan2(rx, -rz) - d.yaw) * 3 * dt;
      d.rate = 10; d.aim(goal, 'ready'); d.drive(dt); return;
    }
    if (d.st === 'dive') { // ballistic: no more steering
      const skims = T.low && !d.rear; // a low diver skims the grass, arms out, still dangerous
      d.diveT += dt; d.vy -= 9.81 * dt; d.y += d.vy * dt; if (skims && d.y < 0) d.y = d.vy = 0;
      d.x += (d.vx + d.px) * dt; d.z += (d.vz + d.pz) * dt;
      d.aim(Pose.dive(T.low, !T.low && !d.rear), 'dive'); d.rate = 15; d.drive(dt);
      this.tryGrab(d);
      if (d.y <= 0 && d.diveT > (skims ? 0.45 : 0.18)) { d.goLimp(); d.fell = true; this.emit('thud', { x: d.x, z: d.z, v: 3 }); }
      return;
    }

    d.estX += (vx - d.estX) * (d.st === 'commit' ? k * 0.12 : k);
    d.estZ += (vz - d.estZ) * k;
    const cl = dist > 0.01 ? -((vx - d.vx) * rx + (vz - d.vz) * rz) / dist : 0; // closing speed
    const tta = cl > 0.5 ? (dist - 0.7) / cl : 9;
    const chaseOver = p.body.limp || !live;
    const behind = this.ahead(d) < -0.5; d.hunting = behind && !chaseOver && dist < 26 && (d.st === 'chase' || d.st === 'commit') && d.kind !== 'big';

    if (d.st === 'chase') {
      const lead = clamp(dist / (T.speed + 5), 0, 1.1);
      tx = rx + d.estX * lead; tz = rz + d.estZ * lead;
      want = chaseOver ? 0 : T.speed * (0.85 + 0.15 * this.skill);
      const S = !behind && !chaseOver && station(this, d); if (S) { tx = S.x; tz = S.z; if (S.hold) want *= clamp(Math.hypot(tx, tz) / 1.5, 0, 1.12); }
      if (behind) {
        // Beaten men keep coming. The further back, the harder they run, so the
        // pack settles a few yards behind a steady run and closes on anything slower.
        want = chaseOver || dist > 26 || (d.kind === 'big' && dist > 12) ? 0 : (T.hunt + clamp((dist - 5) * 0.3, 0, 1.9)) * (0.94 + 0.06 * this.skill) + (p.showing ? 0.9 : 0); // nobody likes a show-off
        if (d.lane && dist > 3.4) { tx += Math.cos(p.course) * d.lane; tz += Math.sin(p.course) * d.lane; }
      }
      // from behind he gathers himself for a good half second first, so there is time to answer the arrow
      if (!chaseOver && (behind ? dist < 3 && cl > 0.3 : tta < T.commit && dist < 8 && !S?.hold)) {
        d.st = 'commit'; d.commitT = 0; d.rear = behind; this.emit('commit', { d });
        if (behind) { d.near = 9; d.judged = d.touched = false; }
      }
      const s = clamp(Math.hypot(d.vx, d.vz) / 9, 0.1, 1);
      d.pointT -= dt; goal = want ? d.pointT > 0 && this.play ? Pose.point(d.phase, s, this.play.side * Math.sign(Math.cos(d.yaw))) : d.flair(Pose.run(d.phase, s, false)) : Pose.idle(d.t, false);
    } else if (d.st === 'commit') {
      d.commitT += dt;
      const lead = clamp(tta, 0, 0.7);
      tx = rx + d.estX * lead; tz = rz + d.estZ * lead;
      want = d.rear ? Math.min(T.hunt + 1.6, Math.hypot(vx, vz) + (dist > T.range - 0.4 ? 1.3 : 0)) : T.speed;
      goal = Pose.reach(d.phase, 0.8);
      // Caught gathering himself from behind, he bites: a well-timed move makes him dive at thin air.
      const fooled = d.rear && d.commitT > 0.08 && p.moveT < 0.25 && (p.move === 'left' || p.move === 'right' || p.move === 'spin' || p.move === (T.low ? 'jump' : 'slide'));
      // a linebacker who sees you go to ground early stays up, and pays for it
      if ((d.rear ? fooled || (d.commitT > 0.55 && dist < T.range) : tta < T.launch) && !(p.move === 'slide' && d.kind === 'backer' && !d.rear) && !(d.mate && this.t - d.mate.leapT < 0.4)) { // never on top of his partner
        const l = Math.hypot(tx, tz) || 1, sp = d.rear ? Math.hypot(vx, vz) + T.lunge : Math.hypot(d.vx, d.vz) * 0.75 + T.burst;
        if (T.wrap) { d.st = 'wrap'; d.wrapT = 0; d.speed = sp; d.yaw = Math.atan2(tx, -tz); } else {
          d.st = 'dive'; d.diveT = 0; d.vx = tx / l * sp; d.vz = tz / l * sp; d.vy = T.vy; d.y = 0.02; d.yaw = Math.atan2(tx, -tz);
        }
        d.leapT = this.t; this.emit('launch', { d });
      } else if (d.commitT > (d.rear ? 2 : 1.1) || (d.rear && dist > 3.8)) { d.st = 'chase'; }
    } else if (d.st === 'wrap') { // big men stay on their feet and grab
      d.wrapT += dt; want = T.speed * 0.6; goal = Pose.wrap();
      tx = Math.sin(d.yaw); tz = -Math.cos(d.yaw);
      if (this.grips.some((g) => g.d === d)) { tx = rx; tz = rz; d.wrapT = Math.min(d.wrapT, 0.3); want = dist > 0.8 ? T.speed : 1; }
      this.tryGrab(d);
      if (d.wrapT > 0.8) d.st = 'chase';
    }

    // steer around obstacles and each other
    let ax = 0, az = 0;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    if (d.st === 'chase') {
      for (const o of this.props) {
        if (o.awake || o.kind === 'cone') continue;
        const ox = o.p[0] - d.x, oz = o.p[2] - d.z, od = Math.hypot(ox, oz), R = o.reach + 1.1;
        if (od < R + 1 && ox * tx + oz * tz > 0) { const side = ox * tz - oz * tx > 0 ? 1 : -1, f = (R + 1 - od) * 0.9; ax += -tz * -side * f; az += tx * -side * f; }
      }
      for (const e of this.defenders) if (e !== d && !e.body.limp) { const ex = d.x - e.x, ez = d.z - e.z, ed = Math.hypot(ex, ez); if (ed < 1.6 && ed > 0) { ax += ex / ed * (1.6 - ed); az += ez / ed * (1.6 - ed); } }
    }
    tx += ax; tz += az;
    const l2 = Math.hypot(tx, tz) || 1, acc = T.accel * (0.6 + 0.4 * this.grip) * dt;
    if (d.st === 'wrap') { d.vx += (tx / l2 * want - d.vx) * 0.05; d.vz += (tz / l2 * want - d.vz) * 0.05; } else {
      const dvx = tx / l2 * want - d.vx, dvz = tz / l2 * want - d.vz, dl = Math.hypot(dvx, dvz) || 1, m = Math.min(1, acc / dl);
      d.vx += dvx * m; d.vz += dvz * m;
    }
    d.x += (d.vx + d.px) * dt; d.z += (d.vz + d.pz) * dt;
    const sp = Math.hypot(d.vx, d.vz);
    const face = sp > 1.5 ? Math.atan2(d.vx, -d.vz) : Math.atan2(rx, -rz);
    d.yaw += clamp(wrapPi(face - d.yaw) * 10 * dt, -8 * dt, 8 * dt);
    d.phase += dt * cadence(sp, T.scale);
    d.rate = 14; d.aim(goal, d.st === 'chase' && !want ? 'stop' : d.st); d.drive(dt);
  }

  // Hands close on whatever part of the runner is within reach.
  tryGrab(d) {
    const p = this.player;
    if (p.move === 'spin' || p.move === 'truck' || (p.move === 'slide' && !d.T.low) || (p.move === 'stiff' && d.stiffed) || d.letGo > this.t || this.state !== 'live') return;
    const A = d.body.x, B = p.body.x;
    for (const h of [J.HAL, J.HAR]) {
      if (this.grips.some((g) => g.d === d && g.h === h)) continue;
      const i = h * 3;
      for (const j of [J.PELVIS, J.CHEST, J.HPL, J.HPR, J.KNL, J.KNR, J.SHL, J.SHR, J.FTL, J.FTR]) {
        const q = j * 3, r = Math.hypot(A[i] - B[q], A[i + 1] - B[q + 1], A[i + 2] - B[q + 2]);
        if (r < p.body.rad[j] + 0.17) {
          if (!this.grips.length) this.emit('grab');
          this.grips.push({ d, h, j, len: Math.max(0.12, r), t: 0, hold: d.T.wrap ? 1.5 : 1 });
          d.touched = true; this.stats.clean = false;
          break;
        }
      }
    }
  }

  // --------------------------------------------------------------- physics
  physics(dt) {
    const p = this.player, all = [p, ...this.defenders];
    for (const a of all) a.body.predict(dt, a.vx + a.px, a.vy, a.vz + a.pz);
    for (const o of this.props) o.step(dt);
    for (let it = 0; it < 4; it++) {
      const first = it === 0;
      if (it < 3) {
        for (let i = 0; i < all.length; i++) {
          const A = all[i], ap = A.body.x;
          for (let j = i + 1; j < all.length; j++) {
            const B = all[j], bp = B.body.x;
            if (Math.abs(ap[6] - bp[6]) > 2.6 || Math.abs(ap[8] - bp[8]) > 2.6) continue;
            const h = collide(A.body, B.body, first, this.state !== 'live' && !(A.body.limp && B.body.limp) ? 0.004 : 0.03); // men getting up beside each other ease apart
            if (h && first) this.bodyHit(A, B, h);
          }
          for (const o of this.props) {
            if (A === p && p.move === 'slide' && o.kind === 'hurdle' && !o.awake) continue; // under the bar
            if (Math.abs(ap[6] - o.p[0]) > o.reach + 1.6 || Math.abs(ap[8] - o.p[2]) > o.reach + 1.6) continue;
            const h = collideProp(A.body, o, first);
            if (h && first) this.propHit(A, o, h);
          }
        }
      }
      for (const g of this.grips) this.pullGrip(g, dt, first);
      for (const a of all) a.body.solve();
    }
    for (const a of all) {
      const f = a.felt ??= new Float64Array(N), k = a.body.knock; for (let i = 0; i < N; i++) f[i] = Math.max(f[i] * 0.985, k[i]); if (a !== p) k.fill(0);
      a.body.finish(dt);
      if (!a.body.limp) a.follow(dt);
      for (const [k, c] of a.touching) { c.t -= dt; if (c.t <= 0) a.touching.delete(k); }
    }
    this.grips = this.grips.filter((g) => !g.broken);
  }

  // Only the increase over the hardest contact so far counts, so one collision
  // spread over many steps and joints is one hit.
  peak(a, key, v) {
    let c = a.touching.get(key);
    if (!c) a.touching.set(key, c = { v: 0, t: 0 });
    c.t = 0.35;
    const add = Math.max(0, v - c.v); c.v = Math.max(c.v, v);
    return add;
  }

  bodyHit(A, B, h) {
    if (this.state !== 'live' && this.state !== 'ready' && this.stateT > 0.4) return; // they may lean on each other, but nobody gets hurt
    const p = this.player, live = this.state === 'live';
    const dv = this.peak(A, B, h.vn);
    if (A === p && !p.body.limp) {
      B.touched = true;
      if (live && dv > (p.move === 'slide' ? 1.5 : 0)) this.stats.clean = false;
    }
    if (A === p && p.move === 'stiff' && live && !p.stiffHit && B.T && !B.body.limp) {
      const rel = (B.x - p.x) * Math.cos(p.yaw) + (B.z - p.z) * Math.sin(p.yaw);
      // a diver goes in under the arm; anyone upright on that side eats it
      if (rel * p.stiffSide > -0.3 && !(B.T.low && B.st === 'dive')) {
        p.stiffHit = true; B.stiffed = true; const big = B.kind === 'big', weak = 1 - 0.4 * this.sev(p.stiffSide < 0 ? 'armL' : 'armR');
        const rx = Math.cos(p.yaw) * p.stiffSide, rz = Math.sin(p.yaw) * p.stiffSide, f = (big ? 2.4 : 5) * weak;
        for (let i = 0; i < N; i++) { const top = (i < 9 ? 1 : 0.35) * 0.4; B.body.knockOn(i, rx * f * top, 0, rz * f * top); }
        B.px += rx * f; B.pz += rz * f; if (big) p.speed *= 0.75;
        this.grips = this.grips.filter((g) => g.d !== B);
        const arm = p.stiffSide < 0 ? 'armL' : 'armR', was = grade(this.injuries[arm]); this.injuries[arm] += big ? 0.2 : 0.04;
        if (grade(this.injuries[arm]) > was) { this.emit('injury', { part: arm, grade: grade(this.injuries[arm]) }); this.applyInjuries(); }
        B.judged = true; this.stats.evades++; this.bump(); this.power = Math.min(1, this.power + 0.25);
        this.emit('stiffed', { d: B, x: h.x, y: h.y, z: h.z, pts: this.points(250) });
        this.hurt(B, big ? 0.6 * weak : 9, 6, p);
      }
    }
    // Sliding feet take the legs out from under anyone still standing on them.
    if (A === p && p.move === 'slide' && live && B.T && !B.body.limp && B.st !== 'dive' && p.moveT > 0.08) {
      const u = Math.hypot(p.vx, p.vz) || 1, fx = p.vx / u, fz = p.vz / u, big = B.kind === 'big';
      for (let i = 0; i < N; i++) { const k = i >= 9 ? 5.5 : -2.6; B.body.v[i * 3] += fx * k; B.body.v[i * 3 + 1] += i >= 9 ? 3.4 : 1.6; B.body.v[i * 3 + 2] += fz * k; }
      this.grips = this.grips.filter((g) => g.d !== B); B.judged = B.swept = true;
      if (big) { const leg = p.hand > 0 ? 'legL' : 'legR', was = grade(this.injuries[leg]); this.injuries[leg] += 0.15; if (grade(this.injuries[leg]) > was) { this.emit('injury', { part: leg, grade: grade(this.injuries[leg]) }); this.applyInjuries(); } }
      this.stats.evades++; this.bump(); this.power = Math.min(1, this.power + 0.25);
      this.emit('swept', { d: B, x: h.x, y: h.y, z: h.z, pts: this.points(300) });
      this.hurt(B, 9, 6, p); p.speed *= 0.72; p.slideV *= 0.72; p.balance = Math.min(p.balance, big ? 0.6 : 0.75); // it costs you too
    }
    if (dv < 0.4) return;
    const ma = A.body.mass, mb = B.body.mass, sa = mb / (ma + mb), sb = 1 - sa;
    for (const [a, s, sg, o] of [[A, sa, 1, B], [B, sb, -1, A]]) {
      if (a.body.limp) continue;
      const pw = o.T ? o.T.power : 1;
      let dmg = dv * s * 0.21 * pw;
      if (o.body.limp) dmg *= 0.55;
      if (a === p) {
        if (o.st === 'wrap' && dv < 6) dmg *= 0.25; // a giant holding on is wrestling you, not hitting you
        else if (dv < 5 && this.grips.some((g) => g.d === o && g.t > 0.05)) dmg *= 0.35; // and so is anyone else who already has you
        if (p.move === 'spin') dmg *= o.rear ? 0.15 : 0.4; // slips off his back
        if (p.move === 'truck') dmg *= 0.12;
        if (o.stiffed && p.move === 'stiff') dmg *= 0.15;
        if (p.move === 'slide') dmg *= o.swept ? 0.05 : o.T && o.T.low ? 2.6 : 0.3; // a low diver meets you head on
        if (p.move === 'left' || p.move === 'right') dmg *= 0.8;
        if (!p.move && o.st === 'dive' && !o.rear && o.T.low) dmg *= 1.9; // took his legs away
        if (this.square(o, dv)) dmg = 9; // all of him, in the chest: nobody runs through that
      } else if (o === p) {
        dmg *= p.move === 'truck' ? 4 : 1.1;
        if (p.move === 'truck' && dv > 1.5 && !a.trucked) {
          a.trucked = true; a.judged = true; this.stats.trucks++; this.bump();
          this.emit('truck', { d: a, pts: this.points(400) });
          const u = Math.hypot(p.vx, p.vz) || 1;
          for (let i = 0; i < N; i++) { const top = i < 9 ? 1 : 0.55; a.body.knockOn(i, p.vx / u * 4.2 * top, 2.4, p.vz / u * 4.2 * top); } // off his feet, head first
          dmg = 9;
        }
      }
      const shove = clamp(dv * s * 0.5, 0, 3.2) * (a === p && p.move === 'truck' ? 0.1 : 1);
      a.px += h.nx * sg * shove; a.pz += h.nz * sg * shove;
      this.hurt(a, dmg, dv, o, [h.nx * sg, h.ny * sg, h.nz * sg]);
      if (a.st === 'dive' && dv > 1) a.goLimp();
    }
    if (dv > 1.2) this.emit('hit', { v: dv, x: h.x, y: h.y, z: h.z, player: A === p });
  }

  // Did a man in mid-air hit him flush, with nothing done about it?
  square(o, dv) {
    const p = this.player, A = o.body, B = p.body; if (o.st !== 'dive' || o.rear || o.T.low || dv < 5 || (p.move && p.move !== 'jump') || A.x[4] < 0.65) return false;
    const vx = o.vx - p.vx, vz = o.vz - p.vz, v = Math.hypot(vx, vz) || 1;
    return Math.abs((A.x[3] - B.x[3]) * vz - (A.x[5] - B.x[5]) * vx) / v < 0.3;
  }

  propHit(a, o, h) {
    const dv = this.peak(a, o, h.vn);
    if (dv < 0.5) return;
    if (!o.touched) { o.touched = true; }
    const truck = a === this.player && a.move === 'truck' && o.im;
    if (!a.body.limp) {
      if (!o.im || o.mass > 30) { a.px += h.nx * Math.min(3, dv * 0.4); a.pz += h.nz * Math.min(3, dv * 0.4); }
      this.hurt(a, dv * 0.17 * o.trip * (truck ? 0.15 : 1), dv, o, [h.nx, h.ny, h.nz]);
      if (a.st === 'dive' && !o.im) a.goLimp();
    }
    if (dv > 0.8) this.emit('prop', { v: dv, kind: o.kind, x: h.x, y: h.y, z: h.z, player: a === this.player });
  }

  hurt(a, dmg, v, by, from) {
    if (dmg <= 0.01) return;
    a.balance -= dmg; if (v > 5) a.grime[4] = Math.min(1, a.grime[4] + 0.05);
    if (a === this.player && this.state === 'live' && a.balance > 0 && a.balance < 0.64 && dmg > 0.1 && !a.move && !a.trip && !this.grips.length && a.y <= 0.02 && a.speed > 4) a.trip = { t: 0 };
    if (!a.body.limp) { // it lands somewhere: that part of him goes loose, and all of him a little
      const kn = a.body.knock; let j = J.CHEST; for (let i = 0; i < N; i++) if (kn[i] > kn[j]) j = i;
      const k = Math.min(1, dmg * 3.2), f = from ? WHIP * k : 0; a.body.jolt(j, k, f && from[0] * f, f && Math.max(-0.3, from[1] || 0) * f * 0.5, f && from[2] * f); a.body.muscle = Math.max(0.3, Math.min(a.body.muscle, 1 - dmg * 0.6)); if (from) a.whip(j, k, from);
    }
    a.thump(Math.min(5, dmg * 9));
    if (a.balance <= 0) {
      if (a === this.player) { if (this.state === 'live') this.tackled(v, by); } else { a.goLimp(); if (!(by === this.player)) this.emit('pileup', { d: a }); }
    }
  }

  tug(g) { return (this.grips.some((q) => q !== g && q.d === g.d) ? 0.4 : 0.6) * g.hold; } // a second hand helps him, but not twice over
  pullGrip(g, dt, first) {
    const p = this.player, A = g.d.body, B = p.body, a = g.h * 3, b = g.j * 3;
    const dx = B.x[b] - A.x[a], dy = B.x[b + 1] - A.x[a + 1], dz = B.x[b + 2] - A.x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
    if (first) {
      g.t += dt;
      if (g.hug ? d > 1.1 || g.t > g.hug : d > 0.65 * g.hold || g.t > 3.5) { g.broken = true; if (!p.body.limp && this.grips.every((q) => q.broken)) this.emit('breakFree'); return; }
      if (!p.body.limp && this.state === 'live') {
        p.balance -= dt * this.tug(g) * Math.min(1, DRAG / this.grips.reduce((a, q) => a + this.tug(q), 0)) * (this.t - p.fight < 0.35 ? 0.5 : 1);
        p.body.muscle = Math.min(p.body.muscle, 0.8);
        if (p.balance <= 0) this.tackled(4, g.d);
      }
    }
    if (d <= g.len) return;
    const wa = A.inv[g.h] , wb = B.inv[g.j], f = (d - g.len) / d / (wa + wb) * (g.k || 0.6);
    A.x[a] += dx * f * wa; A.x[a + 1] += dy * f * wa; A.x[a + 2] += dz * f * wa;
    B.x[b] -= dx * f * wb; B.x[b + 1] -= dy * f * wb; B.x[b + 2] -= dz * f * wb;
  }

  // A real tackle: the two of them become one lump. He gets his arms round, and because he
  // hits with his legs still driving, the lump goes his way.
  wrapUp(d, was) {
    const p = this.player, A = d.body, B = p.body, X = A.x, Y = B.x, low = d.T.low, at = (x, i, j) => x[i * 3 + j];
    const reach = Math.hypot(X[3] - Y[3], X[4] - Y[4], X[5] - Y[5]), legs = Math.hypot(X[3] - (Y[33] + Y[36]) / 2, X[4] - (Y[34] + Y[37]) / 2, X[5] - (Y[35] + Y[38]) / 2);
    if (Math.min(reach, legs) > 1.25) return; // only his feet or a hand got there
    const held = this.grips.some((g) => g.d === d);
    let vx = d.vx + d.px, vz = d.vz + d.pz; const own = Math.hypot(vx, vz); let nx = p.x - d.x, nz = p.z - d.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (own > 2) { nx = nx * 0.35 + vx / own * 0.65; nz = nz * 0.35 + vz / own * 0.65; } else if (held) { vx += nx * 3.5; vz += nz * 3.5; } // had him already: now he heaves
    const mp = B.mass, md = A.mass * DRIVE[d.kind], X0 = was[0], Z0 = was[1];
    let cx = (X0 * mp + vx * md) / (mp + md), cz = (Z0 * mp + vz * md) / (mp + md);
    const clash = Math.hypot(vx - X0, vz - Z0), lift = low ? 0.5 : clamp(clash * 0.16, 0.5, 2.3);
    this.clash = clash;
    if (!d.body.limp) { d.y = 0; d.goLimp(); }
    this.grips = this.grips.filter((g) => g.d !== d);
    const tie = (h, j, len, k) => this.grips.push({ d, h, j, len, t: 0, hold: 1, hug: 1.5 + Math.random() * 1.4, k }), gap = (h, j) => Math.hypot(at(X, h, 0) - at(Y, j, 0), at(X, h, 1) - at(Y, j, 1), at(X, h, 2) - at(Y, j, 2));
    if (low) { // takes his legs: they stop, the rest of him does not
      tie(J.HAL, gap(J.HAL, J.KNL) < gap(J.HAL, J.KNR) ? J.KNL : J.KNR, 0.17, 0.5); tie(J.HAR, gap(J.HAR, J.KNL) < gap(J.HAR, J.KNR) ? J.KNL : J.KNR, 0.17, 0.5); tie(J.CHEST, gap(J.CHEST, J.KNL) < gap(J.CHEST, J.KNR) ? J.KNL : J.KNR, 0.36, 0.3);
      for (let i = 0; i < N; i++) { const leg = i > 10 ? 0.8 : i > 8 ? 0.45 : 0; B.push(i, X0 + (cx - X0) * leg, lift + (i < 9 ? 0.5 : 0), Z0 + (cz - Z0) * leg, 0.85); A.push(i, cx, 0, cz, 0.6); }
      return;
    }
    // chest to chest, a hand round each side of him
    tie(J.CHEST, J.CHEST, Math.min(reach, 0.46), 0.5); tie(J.CHEST, J.PELVIS, 0.62, 0.25);
    const swap = gap(J.HAL, J.SHR) + gap(J.HAR, J.SHL) > gap(J.HAL, J.SHL) + gap(J.HAR, J.SHR); tie(J.HAL, swap ? J.HPL : J.HPR, 0.24, 0.3); tie(J.HAR, swap ? J.HPR : J.HPL, 0.24, 0.3);
    // the middle of him goes with the hit; head, arms and legs are late, and that is what folds him up
    const LATE = [0.5, 1, 1, 0.95, 0.95, 0.6, 0.6, 0.45, 0.45, 0.95, 0.95, 0.6, 0.6, 0.35, 0.35];
    // and it tips him: hit above the hips, his head goes back over his heels, with the other man coming over the top
    const cl = Math.hypot(cx, cz) || 1, ux = d.rear ? 0 : cx / cl, uz = d.rear ? 0 : cz / cl, over = clamp(clash * 0.42, 2, 6.5), hip = at(Y, 2, 1), him = at(X, 2, 1);
    for (let i = 0; i < N; i++) { const a = clamp(at(Y, i, 1) - hip, -0.6, 0.6) * over, b = clamp(at(X, i, 1) - him, -0.5, 0.5) * over * 0.6; B.push(i, X0 + (cx - X0) * LATE[i] + ux * a, lift, Z0 + (cz - Z0) * LATE[i] + uz * a, 0.92); A.push(i, cx + ux * b, lift + 0.5, cz + uz * b, 0.8); }
  }
  tackled(v, by) {
    const p = this.player;
    this.hitV = v; p.balance = 0; const was = [p.vx + p.px, p.vz + p.pz, p.y > 0.05]; p.goLimp(); p.move = null;
    this.felled = by.T ? by : null; if (by.T && !by.stiffed && !by.swept) this.wrapUp(by, was);
    if (this.showPts > 20) this.emit('showLost', { pts: Math.round(this.showPts) }); this.showPts = 0;
    this.emit('tackled', { v, clash: this.clash || 0, by: by.kind || 'obstacle', d: by.T ? by : null, x: p.x, z: p.z });
    if (v > 7 || Math.random() < 0.25 || !this.canStiff(p.hand)) this.fumble();
  }
  fumble() {
    const b = this.ball, p = this.player;
    if (!b.held) return;
    b.held = false;
    b.v = [p.vx * 0.6 + (Math.random() - 0.5) * 3, 3.5 + Math.random() * 2, p.vz * 0.6 + (Math.random() - 0.5) * 3];
  }
  placeBall() {
    const L = this.player.hand < 0, x = this.player.body.x, h = (L ? J.HAL : J.HAR) * 3, e = (L ? J.ELL : J.ELR) * 3;
    const s = this.player.showing || this.state === 'td' ? 0.1 : 0.35;
    const b = this.ball, p = this.player, dt = this.t ? DT : 0;
    b.off ??= [0, 0, 0];
    if (b.hand && b.hand !== p.hand) for (let i = 0; i < 3; i++) b.off[i] = b.x[i] - (x[h + i] + (x[e + i] - x[h + i]) * s); // slide across when switching arms
    b.hand = p.hand;
    for (let i = 0; i < 3; i++) { b.off[i] *= Math.exp(-14 * dt); b.x[i] = x[h + i] + (x[e + i] - x[h + i]) * s + b.off[i]; }
    b.x[1] += 0.05;
  }
  stepBall(dt) {
    const b = this.ball;
    if (b.held) { this.placeBall(); return; }
    b.v[1] -= 9.81 * dt;
    for (let i = 0; i < 3; i++) b.x[i] += b.v[i] * dt;
    if (b.x[1] < 0.11) { // a football never bounces true
      b.x[1] = 0.11;
      if (b.v[1] < -0.8) { b.v[1] *= -0.55; b.v[0] = b.v[0] * 0.7 + (Math.random() - 0.5) * 2; b.v[2] = b.v[2] * 0.7 + (Math.random() - 0.5) * 2; } else { b.v[1] = 0; b.v[0] *= 0.97; b.v[2] *= 0.97; }
    }
  }

  // ----------------------------------------------------------------- rules
  judge(dt) {
    if (this.state !== 'live') return;
    const p = this.player, b = p.body.x;
    const y = this.yards;
    if (y > this.best) { this.score += (y - this.best) * 10; this.tally.yards += (y - this.best) * 10; this.best = y; }

    for (const d of this.defenders) {
      if (d.st === 'wait' || d.judged) continue;
      const r = Math.hypot(d.x - p.x, d.z - p.z);
      const threat = d.st === 'dive' || d.st === 'wrap' || d.st === 'commit' || (d.body.limp && !d.touched);
      if (threat) d.near = Math.min(d.near, r);
      // brushing past underneath someone is still a clean escape
      const under = !p.body.limp && !this.grips.length && (p.move === 'slide' || (p.last === 'slide' && p.lastT < 0.5)) && !d.T.low;
      const brushed = d.fine && this.t - d.fine < 1.6 && !p.body.limp && !this.grips.length && p.balance > 0.6; // a sleeve is not a tackle
      if (d.touched && !under && !brushed) { d.judged = true; continue; }
      if (d.rear && !(d.body.limp && r > 1.3)) continue; // from behind, he has to dive and miss
      // beaten once the runner is past, having come close while they were lunging
      if (d.near < 2.7 && this.ahead(d) < -0.5 && r > 0.9 && !p.body.limp) {
        d.judged = true; if ((d.beaten = (d.beaten || 0) + 1) > 3) continue; // the same man only pays three times
        this.stats.evades++;
        const how = p.lastT < 0.9 && p.last !== 'truck' ? p.last : null;
        const fine = !!d.fine && this.t - d.fine < 1.6; if (fine) this.stats.fine = (this.stats.fine || 0) + 1;
        this.bump(); this.power = Math.min(1, this.power + (fine ? 0.5 : 0.25));
        this.emit('evade', { d, how, fine, style: how === 'left' || how === 'right' ? p.style : null, rear: !!d.rear, close: d.near < 1.5, pts: this.points(fine ? 400 : how ? 200 : 100) });
      }
    }
    for (const z of this.zones) if (!z.hit && !p.body.limp && Math.abs(p.x - z.x) < z.w && Math.abs(p.z - z.z) < z.l) { z.hit = true; this.bump(); this.emit('zone', { pts: this.points(z.pts), z }); }

    // The ball in his hands only has to touch the line, and so does his head, chest or hips.
    const px = b[6], py = b[7], pz = b[8], front = Math.min(pz, b[J.HEAD * 3 + 2], b[J.CHEST * 3 + 2], this.ball.held ? this.ball.x[2] - 0.14 : 0);
    if (front <= PLANE) {
      this.best = 100; this.setState('td'); p.move = null; p.y = 0; this.grips = [];
      if (this.showPts) this.bankShow();
      const band = bandAt(px), n = 1000 + band + (this.stats.clean ? 500 : 0); this.score += n; this.tally.touchdowns += n;
      this.emit('td', { clean: this.stats.clean, dive: p.body.limp, band });
      return;
    }
    if (Math.abs(px) > HALF_W || pz > BACK_LINE) { this.setState('oob'); p.move = null; p.y = 0; this.emit('oob'); return; }
    // The red counts from the moment he puts a foot in it: over a corner of it in the air is fair game.
    if (this.route && !p.body.limp && p.y < 0.05 && this.room(px, pz) < -0.15) { this.setState('oob'); p.move = null; this.emit('oob', { red: true }); return; }
    // Down where he lands, unless he is still sliding at a line he could reach.
    const v = p.body.v, sliding = p.limpT < 4 && front - PLANE < 3 && Math.min(v[8], v[J.CHEST * 3 + 2], v[J.HEAD * 3 + 2], v[(p.hand < 0 ? J.HAL : J.HAR) * 3 + 2]) < -0.25;
    if (p.body.limp && !sliding && (py < 0.4 || b[4] < 0.42 || p.limpT > 2.5)) { this.setState('down'); this.emit('down', { yards: y }); }
  }
}
