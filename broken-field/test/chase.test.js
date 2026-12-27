// The run itself, the pack behind, stamina, and turning round.
import test from 'node:test'; import assert from 'node:assert/strict';
import { World, COST, YD } from '../src/world.js'; import { botInput } from '../tools/bot.mjs';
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
  const strut = swing({ showboat: true }), run = swing({}), sprint = swing({ sprint: true }); assert.ok(strut > run * 1.1 && run > sprint * 1.5, [strut, run, sprint].map((v) => v.toFixed(2)).join(' '));
});
// Beat one man with the bot, then carry on in a fixed way.
const after = (kind, rest) => { for (let k = 0; k < 30; k++) { const w = new World({ items: [{ k: kind, x: 0.8, y: 16 }] }), mem = {}; let beat = 0, chased = false; while (w.t < 30 && !over(w)) { const d = w.defenders[0]; if (!beat && w.t > 1 && w.ahead(d) < -1.5 && !w.player.body.limp && !w.grips.length) beat = w.t; w.step(beat ? { steer: -w.player.x * 0.1, ...rest } : { ...botInput(w, mem), sprint: false }); w.events.length = 0; if (beat && d.hunting) chased = true; } if (beat) return { w, chased }; } throw new Error('never got past him'); };
test('beaten defenders get up and chase; a steady run holds them off, showboating does not', () => {
  for (const kind of ['backer', 'missile', 'diver']) {
    let safe = 0, caught = 0; for (let i = 0; i < 4; i++) { const a = after(kind, {}); assert.ok(a.chased, kind + ' gave up'); if (a.w.state === 'td') safe++; if (after(kind, { showboat: true }).w.state === 'down') caught++; }
    assert.ok(safe >= 3, `${kind}: safe ${safe}/4`); assert.ok(caught >= 3, `${kind}: caught ${caught}/4`);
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
// Hold the steering at `v` from t0 until `until(w)`, otherwise run straight.
const lean = (v, t0, until, rest = {}) => (w) => { if (w.t > t0 && !w.done) { if (until(w)) w.done = w.t; else return { steer: v, ...rest }; } return { steer: 0, ...rest }; };
test('held hard over he turns right round; let go and he runs back; again, and he scores', () => {
  for (const v of [-1.3, 1.3]) {
    let back = 0, t = 0; const w = new World({ items: [] }); play(w, 40, (w) => { back = Math.max(back, w.player.vz); if (w.t > 4 && !w.a) { if (Math.abs(w.player.yaw) > 2.4) { w.a = w.t; t = w.t - 4; } else return { steer: v }; } if (w.a && w.t > w.a + 2 && !w.b) { if (Math.abs(w.player.yaw) < 0.7 || Math.abs(w.player.yaw) > 5.5) w.b = 1; else return { steer: v }; } return { steer: 0 }; });
    assert.ok(t > 0.4 && t < 1.3, `about turn took ${t.toFixed(2)} s`); assert.ok(back > 6.5, `top speed going back ${back.toFixed(1)}`); assert.equal(w.state, 'td');
  }
  const v = new World({ items: [] }); play(v, 14, lean(1.3, 2, (w) => w.player.face < 0)); assert.equal(v.state, 'oob'); assert.ok(v.player.z > 9 * YD, 'and all the way back is out');
});
test('ordinary steering never turns him round, and letting go early straightens him up', () => {
  const w = new World({ items: [] }); let most = 0; play(w, 3, (w) => { most = Math.max(most, Math.abs(w.player.yaw)); return { steer: Math.sin(w.t * 2) > 0 ? 1 : -1 }; }); assert.ok(most < 1.1, most.toFixed(2)); assert.equal(w.player.face, 1);
  const u = new World({ items: [] }); play(u, 4, lean(1.3, 1, (w) => w.player.yaw > 1.3)); assert.ok(Math.abs(u.player.yaw) < 0.1, u.player.yaw.toFixed(2)); assert.equal(u.player.face, 1);
});
test('flat out, the same turn is much wider', () => {
  const wide = (rest) => { const w = new World({ items: [] }); let x0; play(w, 5, (w) => { if (w.t < 2) return { steer: 0, ...rest }; x0 ??= w.player.x; w.far = Math.max(w.far || 0, w.player.x - x0); return Math.abs(w.player.yaw) < 2.6 ? { steer: 1.3, ...rest } : { steer: 0, ...rest }; }); return w.far; };
  const run = wide({}), sprint = wide({ sprint: true }); assert.ok(sprint > run * 1.25, `${run.toFixed(1)} m running, ${sprint.toFixed(1)} m sprinting`);
});
test('pulling back turns him once per pull, away from the near sideline', () => {
  const w = new World({ items: [] }); play(w, 5, (w) => ({ steer: 0, back: w.t > 2 })); assert.equal(w.player.face, -1); assert.ok(Math.abs(Math.abs(w.player.yaw) - Math.PI) < 0.1);
  const s = new World({ items: [] }); s.player.x = 12; s.player.settle(s.player.cur); play(s, 2.2, (w) => ({ steer: 0, back: w.t > 1 })); assert.notEqual(s.state, 'oob');
});
test('a curved swipe picks the way he spins, and can overrule a juke that has only just begun', () => {
  for (const dir of [-1, 1]) { const w = new World({ items: [] }); play(w, 1.4, once((w) => w.t > 1, 'spin', { dir })); assert.equal(w.player.spinDir, dir); }
  const w = new World({ items: [] }); const ev = play(w, 1.6, (w) => ({ steer: 0, act: !w.a && w.t > 1 ? (w.a = w.t, 'right') : w.a && !w.b && w.t > w.a + 0.05 ? (w.b = 1, 'spin') : null, dir: 1 })); assert.deepEqual(ev.filter((e) => e.type === 'move').map((e) => e.move), ['right', 'spin']);
});
test('showboating the wrong way earns nothing', () => { const w = new World({ items: [] }); play(w, 2.5, (w) => ({ steer: 0, showboat: w.player.face < 0, back: w.t > 1.2 })); assert.equal(w.showPts, 0); assert.equal(w.tally.showboat, 0); });
