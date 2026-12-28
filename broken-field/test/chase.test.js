// The run itself, the pack behind, stamina, and turning round.
import test from 'node:test'; import assert from 'node:assert/strict';
import { World, COST, JUKES, STARTERS, YD } from '../src/world.js'; import { J } from '../src/body.js'; import { botInput } from '../tools/bot.mjs';
const over = (w) => ['down', 'oob', 'td'].includes(w.state);
const play = (w, secs, inp) => { const ev = []; w.step({ go: true, steer: 0 }); for (let i = 0; i < secs * 120 && !over(w); i++) { w.step(inp(w) || { steer: 0 }); ev.push(...w.events.map((e) => ({ ...e, t: w.t }))); w.events.length = 0; } return ev; };
const once = (when, act, rest = {}) => (w) => ({ steer: 0, ...rest, act: !w.did && when(w) ? (w.did = true, act) : null });

for (const [name, inp] of [['running', {}], ['sprinting', { sprint: true }]]) test(`${name} has real flight between steps, and planted feet do not skate`, () => {
  const w = new World({ items: [] }); play(w, 2, () => ({ steer: 0, ...inp }));
  const X = w.player.body.x, last = [null, null]; let air = 0, slip = 0, n = 0, steps = 0;
  for (let i = 0; i < 120; i++) { w.step({ steer: 0, ...inp }); let down = 0; for (const k of [0, 1]) { const y = X[40 + k * 3], z = X[41 + k * 3], on = y < 0.13; if (on) { down++; if (last[k] !== null) { slip += Math.abs(z - last[k]) * 120; n++; } else steps++; } last[k] = on ? z : null; } if (!down) air++; }
  assert.ok(air > 40 && air < 90, `airborne ${air}/120`); assert.ok(slip / n < 0.6, `slip ${(slip / n).toFixed(2)} m/s`); assert.ok(steps >= 4 && steps <= 6, `${steps} steps a second`);
});
test('spins clockwise going left and counter-clockwise going right', () => {
  for (const s of [-1, 1]) { const w = new World({ items: [] }); let sum = 0; play(w, 1.6, (w) => { sum += w.player.spinYaw; return { steer: s * 0.4, act: !w.did && w.t > 0.8 ? (w.did = true, 'spin') : null }; }); assert.equal(Math.sign(sum), -s, 'yaw grows clockwise seen from above'); }
});
test('steering is heavier the faster you go', () => {
  const swing = (inp) => { const w = new World({ items: [] }); play(w, 1.6, () => ({ steer: 0, ...inp })); for (let i = 0; i < 36; i++) w.step({ steer: 1, ...inp }); return w.player.yaw; };
  const strut = swing({ showboat: true }), run = swing({}), sprint = swing({ sprint: true }); assert.ok(strut > run * 1.08 && run > sprint * 1.35, [strut, run, sprint].map((v) => v.toFixed(2)).join(' '));
});
// Beat one man with the bot, then carry on in a fixed way.
const after = (kind, rest) => { for (let k = 0; k < 30; k++) { const w = new World({ items: [{ k: kind, x: 0.8, y: 16 }] }), mem = {}; let beat = 0, chased = false; while (w.t < 30 && !over(w)) { const d = w.defenders[0]; if (!beat && w.t > 1 && w.ahead(d) < -1.5 && !w.player.body.limp && !w.grips.length) beat = w.t; w.step(beat ? { steer: -w.player.x * 0.1, ...rest } : { ...botInput(w, mem), sprint: false }); w.events.length = 0; if (beat && d.hunting) chased = true; } if (beat) return { w, chased }; } throw new Error('never got past him'); };
test('beaten defenders get up and chase; a steady run holds them off, showboating does not', () => {
  for (const kind of ['backer', 'missile', 'diver']) {
    let safe = 0, caught = 0; for (let i = 0; i < 10; i++) { const a = after(kind, {}); assert.ok(a.chased, kind + ' gave up'); if (a.w.state === 'td') safe++; if (i < 4 && after(kind, { showboat: true }).w.state === 'down') caught++; }
    assert.ok(safe >= 7, `${kind}: safe ${safe}/10`); assert.ok(caught >= 3, `${kind}: caught ${caught}/4`);
  }
});
// Showboat until the man behind gathers himself, wait as long as a person would, then answer him.
const answer = (kind, inp) => {
  let ok = 0; for (let k = 0; k < 10; k++) {
    const w = new World({ items: [{ k: kind, x: 9, y: 95 }] }), d = w.defenders[0], p = w.player; w.step({ go: true, steer: 0 }); for (let i = 0; i < 90; i++) w.step({ steer: 0 });
    d.x = p.x + (k % 5 - 2) * 0.5; d.z = p.z + 6; d.st = 'chase'; d.vz = -6; d.settle(d.cur);
    let seen = 0, did = false; while (w.t < 14 && !over(w) && !(seen && w.t - seen > 3)) { if (!seen && d.st === 'commit') seen = w.t; const go = seen && w.t - seen > 0.22 + k * 0.012, { act, ...rest } = inp; w.step(go ? { steer: 0, ...rest, act: act && !did ? (did = true, act) : null } : { steer: 0, showboat: true }); }
    if (w.state === 'live' && !p.body.limp) ok++;
  } return ok;
};
test('there is time to answer the arrow: right move, you get away; wrong one, or none, you do not', () => {
  for (const kind of ['backer', 'missile', 'diver']) {
    const low = kind === 'diver'; for (const inp of [{ act: 'left' }, { act: 'right' }, { act: 'spin' }, { sprint: true }, { act: low ? 'jump' : 'slide' }]) { const n = answer(kind, inp); assert.ok(n >= 9, `${kind} ${JSON.stringify(inp)}: ${n}/10 got away`); }
    for (const inp of [{ showboat: true }, { act: low ? 'slide' : 'jump' }]) { const n = answer(kind, inp); assert.ok(n <= 6, `${kind} ${JSON.stringify(inp)}: ${n}/10 got away`); }
  }
});
test('a defender stays who he is, whatever he is doing, and big men do not hunt', () => {
  const kinds = ['big', 'backer', 'diver', 'missile'], w = new World({ items: kinds.map((k, i) => ({ k, x: 4 * i - 6, y: 12 + i })) }); w.step({ go: true, steer: 0 });
  for (let i = 0; i < 900; i++) { w.step({ steer: 0, sprint: true }); assert.deepEqual(w.defenders.map((d) => d.kind), kinds); assert.ok(!w.defenders[0].hunting); }
});
test('a man gets up where he fell', () => {
  const w = new World({ items: [{ k: 'backer', x: 9, y: 60 }] }), d = w.defenders[0], X = d.body.x; w.step({ go: true, steer: 0 }); d.goLimp(); let far = 0, up = 0;
  for (let i = 0; i < 60; i++) { for (let k = 0; k < 45; k += 3) X[k] -= 0.08; w.step({ steer: 0 }); } // thrown five metres while down
  for (let i = 0; i < 600 && up < 80; i++) { w.step({ steer: 0 }); if (d.st === 'getup' && !d.body.limp) { up++; far = Math.max(far, Math.hypot(X[6] - d.x, X[8] - d.z)); } }
  assert.ok(up >= 80, 'got up'); assert.ok(far < 0.35, `body ${far.toFixed(2)} m from where he stands`);
});
test('moves cost stamina, and a winded runner cannot make them', () => {
  const w = new World({ items: [] }); play(w, 1, () => ({ steer: 0 })); const a = w.player.stamina; w.step({ steer: 0, act: 'spin' }); assert.ok(Math.abs(a - w.player.stamina - COST.spin) < 0.01);
  const v = new World({ items: [] }); let n = 0; const ev = play(v, 9, (w) => ({ steer: 0, sprint: true, act: ++n % 60 ? null : 'spin' })); assert.ok(ev.some((e) => e.type === 'winded')); const i = ev.findIndex((e) => e.type === 'winded'); assert.ok(ev.slice(0, i).filter((e) => e.type === 'move').length <= 6);
});
// ---- steering: one rule, all the way round
const TURN = Math.PI * 2, wrap = (a) => a - TURN * Math.round(a / TURN), open = (view = 0, z = -50 * YD) => { const w = new World({ items: [] }), p = w.player; w.step({ go: true, steer: 0 }); p.z = z; p.yaw = p.view = p.course = view; p.settle(p.cur); w.best = 100; return w; };
// Hold `steer` for `t` seconds from a straight run along `from`; how far round has he come once he has straightened out?
const turned = (steer, t, { from = 0, rest = {}, settle = 0.7 } = {}) => { const w = open(from), p = w.player; for (let i = 0; i < 60; i++) w.step({ steer: 0, ...rest }); for (let i = 0; i < (t + settle) * 120; i++) { p.x = 0; p.z = -50 * YD; w.step({ steer: i < t * 120 ? steer : 0, ...rest }); } return p.yaw - from; };
test('he runs straight on along any heading on the clock, and nothing pulls him off it', () => {
  for (let k = 0; k < 24; k++) { const h = wrap(k * TURN / 24 + 0.05), w = open(), p = w.player; for (let i = 0; i < 360; i++) { p.x = 0; p.z = -50 * YD; w.step({ steer: Math.max(-1.3, Math.min(1.3, 9 * wrap(h - p.view))) }); } for (let i = 0; i < 360; i++) { p.x = 0; p.z = -50 * YD; w.step({ steer: 0 }); } const off = Math.abs(wrap(p.yaw - h)); assert.ok(off < 0.05, `asked for ${(h * 57.3).toFixed(0)}°, off by ${(off * 57.3).toFixed(1)}°`); const go = Math.atan2(p.vx, -p.vz); assert.ok(Math.abs(wrap(go - h)) < 0.06 && Math.hypot(p.vx, p.vz) > 7); }
});
test('no switch: a little more steering, or a little longer, is always just a little more turn', () => {
  const smooth = (name, f, n) => { const v = Array.from({ length: n + 1 }, (_, i) => f(i / n)), d = v.slice(1).map((x, i) => x - v[i]); assert.ok(Math.min(...d) > -0.01, `${name} goes back: ${v.map((x) => x.toFixed(2))}`); assert.ok(Math.max(...d) < 3.2 * v[n] / n, `${name} jumps: ${v.map((x) => x.toFixed(2))}`); return v; };
  smooth('how far over', (u) => turned(1.5 * u, 1), 30); const v = smooth('how long', (u) => turned(1.2, 3 * u), 30); assert.ok(v[30] > TURN * 0.9, `three seconds hard over brings him ${(v[30] * 57.3).toFixed(0)}°`);
  smooth('how long, sprinting', (u) => turned(1.2, 3 * u, { rest: { sprint: true } }), 20);
});
test('steering is the same whichever way he is already going', () => { for (const [s, t] of [[0.6, 0.5], [-1.2, 1], [1.5, 0.3]]) { const base = turned(s, t); for (const from of [0.7, 1.57, 2.4, 3.14, -1.2, -2.9]) assert.ok(Math.abs(turned(s, t, { from }) - base) < 0.02, `from ${from}`); } });
test('a quick lean is a swerve: he comes out of it running nearly the way he went in', () => { for (const s of [0.4, 0.8]) assert.ok(turned(s, 0.25) < 0.18 * s / 0.4, turned(s, 0.25).toFixed(2)); });
test('flat out, the same turn is much wider', () => {
  const wide = (rest) => { const w = open(), p = w.player; p.x = -12; p.settle(p.cur); for (let i = 0; i < 120; i++) { p.z = -50 * YD; w.step({ steer: 0, ...rest }); } const x0 = p.x; let far = 0; for (let i = 0; i < 480 && Math.abs(p.yaw) < 2.8; i++) { w.step({ steer: 1.3, ...rest }); far = Math.max(far, p.x - x0); } assert.ok(Math.abs(p.yaw) >= 2.8); return far; };
  const run = wide({}), sprint = wide({ sprint: true }); assert.ok(sprint > run * 1.25, `${run.toFixed(1)} m running, ${sprint.toFixed(1)} m sprinting`);
});
test('stick straight down: he runs back while it is held, off the sideline side, and upfield again when it is let go', () => {
  const w = open(), p = w.player; for (let i = 0; i < 180; i++) w.step({ steer: Math.PI * (i % 2 ? 1 : -1) }); assert.ok(p.vz > 6.5, `going back at ${p.vz.toFixed(1)}`); assert.ok(Math.abs(p.view) < 0.05); for (let i = 0; i < 180; i++) w.step({ steer: 0 }); assert.ok(p.vz < -6.5);
  for (const x of [-12, 12]) { const s = open(), q = s.player; q.x = x; q.settle(q.cur); for (let i = 0; i < 240; i++) s.step({ steer: Math.PI }); assert.notEqual(s.state, 'oob', `from ${x}`); }
  const v = open(0, -9 * YD); for (let i = 0; i < 600; i++) v.step({ steer: Math.PI }); assert.equal(v.state, 'oob'); assert.ok(v.player.z > 9 * YD, 'and all the way back is out');
});
// ---- jukes
const juked = (style, dir, rest = {}) => { const w = open(), p = w.player; w.jukes = [style]; for (let i = 0; i < 90; i++) w.step({ steer: 0, ...rest }); const x0 = p.x, z0 = p.z; w.step({ steer: 0, act: dir, ...rest }); assert.equal(p.style, style); for (let i = 0; i < 71; i++) w.step({ steer: 0, ...rest }); assert.equal(p.move, null, style + ' is over'); assert.ok(Math.abs(p.spinYaw) < 1e-9, style + ' leaves him facing forward'); return [p.x - x0, p.z - z0, p.stamina]; };
test('every juke is as good as every other: same ground covered, same cost', () => {
  for (const rest of [{}, { sprint: true }]) for (const dir of ['left', 'right']) { const all = Object.keys(JUKES).map((s) => juked(s, dir, rest)), side = all[0][0]; assert.ok(Math.abs(side) > 0.6 && Math.sign(side) === (dir === 'left' ? -1 : 1), `moved ${side.toFixed(2)}`); for (const a of all) a.forEach((v, i) => assert.ok(Math.abs(v - all[0][i]) < 0.03, `${dir} ${Object.keys(JUKES)[all.indexOf(a)]}: ${a.map((q) => q.toFixed(2))} against ${all[0].map((q) => q.toFixed(2))}`)); }
});
test('jukes come up at random, all of them, the spin too, never the same one twice running', () => {
  const w = open(), p = w.player, n = {}; let last = null; for (let i = 0; i < 400; i++) { p.move = null; p.cool = 0; p.stamina = 1; p.gassed = false; w.startMove(i % 2 ? 'left' : 'right'); assert.notEqual(p.style, last); last = p.style; n[last] = (n[last] || 0) + 1; }
  assert.deepEqual(Object.keys(n).sort(), [...STARTERS].sort()); assert.ok(n.spin > 40); for (const k in n) assert.ok(n[k] > 40, k + ' ' + n[k]);
});
test('with a man hanging on, a juke either way is always the spin that tears free', () => {
  for (const dir of ['left', 'right']) for (let i = 0; i < 20; i++) { const w = new World({ items: [{ k: 'big', x: 9, y: 90 }] }), p = w.player; w.step({ go: true, steer: 0 }); w.grips.push({ d: w.defenders[0], h: J.HAL, j: J.CHEST, len: 99, t: 0, hold: 1 }); p.cool = 0; w.startMove(dir); assert.equal(p.move, 'spin'); assert.equal(p.spinDir, dir === 'left' ? -1 : 1); assert.equal(w.grips.length, 0); }
});
test('swipe left goes left on the screen, even when he is running at you', () => { const w = open(), p = w.player; for (let i = 0; i < 120; i++) w.step({ steer: Math.PI }); const x = p.x; w.step({ steer: Math.PI, act: 'left' }); for (let i = 0; i < 40; i++) w.step({ steer: Math.PI }); assert.ok(p.x < x - 0.4, (p.x - x).toFixed(2)); });
test('showboating the wrong way earns nothing', () => { const w = new World({ items: [] }); play(w, 2.5, (w) => ({ showboat: Math.cos(w.player.yaw) < 0, steer: w.t > 1.2 ? Math.PI : 0 })); assert.equal(w.showPts, 0); assert.equal(w.tally.showboat, 0); });
