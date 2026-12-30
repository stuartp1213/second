// What a hit does to the two people in it.
import test from 'node:test'; import assert from 'node:assert/strict';
import { World, grade } from '../src/world.js'; import { Body, N } from '../src/body.js'; import { fall, goDown } from '../src/react.js'; import * as Pose from '../src/poses.js';

const meet = (kind, x, after = 1.6, inp = () => ({ steer: 0 })) => {
  const w = new World({ items: [{ k: kind, x, y: 16 }] }); w.fumble = () => {}; w.step({ go: true, steer: 0 }); let hit = null;
  while (w.t < 9) { w.step(inp(w)); for (const e of w.events) if (e.type === 'tackled' && !hit) hit = { z: w.player.body.x[8], t: w.t }; w.events.length = 0; if (hit && w.t - hit.t > after) break; }
  const X = w.player.body.x, Y = w.defenders[0].body.x; return { w, hit, back: hit ? X[8] - hit.z : 0, apart: Math.hypot(X[3] - Y[3], X[4] - Y[4], X[5] - Y[5]) };
};
test('a man who jumps into you square on always takes you down', () => { for (let i = 0; i < 80; i++) assert.ok(meet('backer', (i % 5 - 2) * 0.1, 0).hit, `try ${i}`); });
for (const [kind, least] of [['backer', 1], ['missile', 1.5], ['big', 0.3]]) test(`${kind}: he holds on and carries you back the way you came`, () => {
  let back = 0, held = 0, n = 24; for (let i = 0; i < n; i++) { const r = meet(kind, (i % 5 - 2) * 0.12); assert.ok(r.hit); back += r.back / n; if (r.apart < 0.8) held++; }
  assert.ok(back > least, `carried ${back.toFixed(2)} m`); assert.ok(held >= n - 3, `still together ${held}/${n}`);
});
test('one tackle hurts one thing, however long he throws you about', () => {
  let broken = 0; for (let i = 0; i < 60; i++) { const { w } = meet('big', (i % 9 - 4) * 0.2, 2.5, (w) => ({ steer: i % 2 ? Math.sin(w.t * 5) : 0 })), g = Object.values(w.injuries).map(grade); assert.ok(g.filter(Boolean).length <= 1, g.join()); broken += g.filter((v) => v === 2).length; }
  assert.ok(broken <= 8, `${broken}/60 broke something`);
});
test('running him over sends him flying', () => {
  let far = 0; for (let i = 0; i < 12; i++) { const w = new World({ items: [{ k: 'backer', x: 0.1, y: 16 }] }); w.step({ go: true, steer: 0 }); w.power = 1; const d = w.defenders[0]; let at = null; while (w.t < 6 && w.state === 'live') { const near = Math.hypot(d.x - w.player.x, d.z - w.player.z) < 3; w.step({ steer: 0, act: near && !w.player.move && !at ? 'truck' : null }); for (const e of w.events) if (e.type === 'truck') at = { z: d.body.x[5], t: w.t }; w.events.length = 0; if (at && w.t - at.t > 0.5) { if (at.z - d.body.x[5] > 0.8) far++; break; } } }
  assert.ok(far >= 9, `${far}/12`);
});
test('a falling man cannot push off thin air', () => {
  for (let k = 0; k < 40; k++) {
    const b = new Body(1, 1), yaw = Math.random() * 6.28; b.pose(Pose.run(Math.random() * 6, 1, true), 0, 50, 0, yaw); b.snap(); for (let i = 0; i < N * 3; i++) b.v[i] = (Math.random() - 0.5) * 8; b.limp = true; goDown(b, yaw);
    const sum = () => { const m = [0, 0, 0]; for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) m[j] += b.v[i * 3 + j] / b.inv[i] / b.mass; return m; }, a = { body: b, limpT: 0.3, t: 0 };
    for (let s = 0; s < 60; s++) { const m0 = sum(); a.limpT += 1 / 120; a.t += 1 / 120; fall(a, 1 / 120, { ball: 1 }); const m1 = sum(); for (let j = 0; j < 3; j++) assert.ok(Math.abs(m1[j] - m0[j]) < 1e-9); b.predict(1 / 120, 0, 0, 0); for (let i = 0; i < 4; i++) b.solve(); b.finish(1 / 120); }
  }
});
