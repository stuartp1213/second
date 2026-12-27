import test from 'node:test'; import assert from 'node:assert/strict';
import { World, HALF_W, noInjuries, treat, bandAt } from '../src/world.js'; import { J } from '../src/body.js'; import { Prop } from '../src/props.js';
const go = { go: true, steer: 0 };
const run = (w, secs, inp = () => ({ steer: 0 })) => { const ev = []; w.step(go); for (let i = 0; i < secs * 120; i++) { w.step(inp(w, i) || { steer: 0 }); ev.push(...w.events); w.events.length = 0; } return ev; };
const finite = (w) => [w.player, ...w.defenders].every((a) => a.body.x.every(Number.isFinite)) && w.props.every((p) => p.p.every(Number.isFinite));

test('an empty field is a touchdown', () => { const w = new World({ items: [] }); run(w, 15); assert.equal(w.state, 'td'); });
test('running at a defender without a move gets you tackled, and bodies settle on the ground', () => {
  const w = new World({ items: [{ k: 'backer', x: 0, y: 20 }] }); const ev = run(w, 8);
  assert.equal(w.state, 'down'); assert.ok(ev.some((e) => e.type === 'tackled')); assert.ok(finite(w));
  const x = w.player.body.x; for (let i = 0; i < 15; i++) assert.ok(x[i * 3 + 1] > 0 && x[i * 3 + 1] < 1.2, 'joint height ' + x[i * 3 + 1]);
  const thigh = Math.hypot(x[27] - x[33], x[28] - x[34], x[29] - x[35]); assert.ok(Math.abs(thigh - 0.44) < 0.04, 'bones keep their length: ' + thigh);
});
test('clipping a hurdle trips you; jumping clears it', () => {
  const items = [{ k: 'hurdle', x: 0, y: 20 }];
  let fell = 0; for (let i = 0; i < 12; i++) { const a = new World({ items }); run(a, 4); assert.ok(a.props[0].touched); if (a.state === 'down') fell++; } assert.ok(fell >= 6, `fell ${fell}/12`); // now and then you stumble through
  const b = new World({ items }); run(b, 6, (w) => ({ steer: 0, act: !w.jumped && w.player.z < w.props[0].p[2] + 2.1 ? (w.jumped = true, 'jump') : null })); assert.equal(b.props[0].touched, false);
});
test('walls stop you', () => { const w = new World({ items: [{ k: 'wall', x: 0, y: 20 }] }); run(w, 6); assert.notEqual(w.state, 'td'); assert.equal(w.props[0].p[0], 0); });
test('out of bounds ends the play', () => { const w = new World({ items: [] }); run(w, 6, () => ({ steer: 1 })); assert.equal(w.state, 'oob'); assert.ok(Math.abs(w.player.x) > HALF_W - 1); });

const stiffRun = (injuries, kind = 'backer') => { const w = new World({ items: [{ k: kind, x: 1.2, y: 20 }], injuries }); const ev = run(w, 3, (w) => ({ steer: 0, act: !w.used && Math.hypot(w.defenders[0].x - w.player.x, w.defenders[0].z - w.player.z) < 3.2 ? (w.used = true, 'stiff') : null })); return { w, ev }; };
test('a timed stiff arm puts an upright defender down', () => { let ok = 0; for (let i = 0; i < 6; i++) { const { w, ev } = stiffRun(); if (ev.some((e) => e.type === 'stiffed') && w.state === 'live') ok++; } assert.ok(ok >= 4, `${ok}/6`); });
test('a broken arm cannot stiff arm, hangs loose, and gives up the ball', () => {
  const { w, ev } = stiffRun({ armR: 1 }); assert.ok(ev.some((e) => e.type === 'noArm')); assert.ok(!ev.some((e) => e.type === 'stiffed'));
  assert.equal(w.player.hand, -1); assert.equal(w.player.body.tone[J.HAR], 0); assert.equal(w.player.body.tone[J.HAL], 1);
});
test('a bad leg slows you down', () => { const t = (injuries) => { const w = new World({ items: [], injuries }); while (w.state !== 'td' && w.t < 40) w.step(go); return w.t; }; const ok = t({}), sore = t({ legL: 0.6 }), broken = t({ legL: 1 }); assert.ok(sore > ok + 0.4 && broken > sore + 0.4, [ok, sore, broken].join()); });
test('hard hits hurt the part they land on', () => { let n = 0; for (let i = 0; i < 40; i++) { const w = new World({ items: [{ k: ['missile', 'big', 'diver', 'backer'][i % 4], x: (i - 20) * 0.05, y: 22 }] }); const ev = run(w, 5); for (const e of ev) if (e.type === 'injury') { n++; assert.ok(w.injuries[e.part] >= 0.5); } } assert.ok(n > 3 && n < 60, `${n} injuries in 40 hits`); });
test('the trainer treats the worst injury one step at a time', () => { const j = { ...noInjuries(), legL: 1.2, armR: 0.6 }; assert.equal(treat(j), 'legL'); assert.equal(j.legL, 0.6); treat(j); treat(j); assert.equal(treat(j), null); });
test('knocked props come to rest', () => { const p = new Prop('cooler', 0, 0); p.impulse(0, 0.3, 0, 90, 20, -120); for (let i = 0; i < 1200; i++) p.step(1 / 120); assert.equal(p.awake, false); assert.ok(p.p[1] > 0.2 && p.p[1] < 0.5, String(p.p[1])); });
test('showboat points are lost if you are tackled while posing', () => {
  const pose = () => ({ steer: 0, showboat: true });
  const a = new World({ items: [{ k: 'backer', x: 0, y: 30 }] }); const ev = run(a, 8, pose); assert.ok(ev.some((e) => e.type === 'showLost')); assert.equal(a.tally.showboat, 0);
  const b = new World({ items: [] }); run(b, 20, pose); assert.equal(b.state, 'td'); assert.ok(b.tally.showboat > 500);
});
test('the middle of the end zone pays most', () => { const w = new World({ items: [] }); const ev = run(w, 15); assert.equal(ev.find((e) => e.type === 'td').band, 500); assert.equal(bandAt(12), 100); assert.equal(Math.round(Object.values(w.tally).reduce((a, b) => a + b)), Math.round(w.score)); });

const slideRun = (kind, dist, dx = 0) => { const w = new World({ items: [{ k: kind, x: dx, y: 20 }] }); const ev = run(w, 4, (w) => { const d = w.defenders[0], r = Math.hypot(d.x - w.player.x, d.z - w.player.z); return { steer: 0, act: !w.used && r < dist ? (w.used = true, 'slide') : null }; }); return { w, ev, has: (t) => ev.some((e) => e.type === t) }; };
test('sliding into a standing lineman takes his legs', () => { let ok = 0; for (let i = 0; i < 8; i++) { const r = slideRun('big', 3.4); if (r.has('swept') && !r.has('tackled')) ok++; } assert.ok(ok >= 6, `${ok}/8`); });
test('sliding goes under a high tackle', () => { let ok = 0; for (let i = 0; i < 10; i++) { const r = slideRun('missile', 5.2); if (!r.has('tackled')) ok++; } assert.ok(ok >= 7, `${ok}/10`); });
test('sliding at a low diver is a mistake', () => { let hurt = 0; for (let i = 0; i < 10; i++) { const r = slideRun('diver', 4.4); if (r.has('tackled') || r.has('grab') || r.has('hit')) hurt++; } assert.ok(hurt >= 7, `${hurt}/10`); });
test('you can slide under a hurdle', () => { const w = new World({ items: [{ k: 'hurdle', x: 0, y: 20 }] }); run(w, 6, (w) => ({ steer: 0, act: !w.used && w.player.z < w.props[0].p[2] + 2.6 ? (w.used = true, 'slide') : null })); assert.equal(w.props[0].touched, false); });
