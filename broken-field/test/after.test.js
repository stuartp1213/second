// What everybody does once the whistle has gone.
import test from 'node:test'; import assert from 'node:assert/strict';
import { World, HALF_W } from '../src/world.js'; import { J, Body, hand, seat } from '../src/body.js'; import * as Pose from '../src/poses.js';
const head = (a) => a.body.x[1] / a.body.scale, sound = (w) => [w.player, ...w.defenders].every((a) => a.body.x.every(Number.isFinite));
const tackled = (more = [], pre = () => {}) => { const w = new World({ items: [{ k: 'backer', x: 0, y: 16 }, ...more] }); w.step({ go: true, steer: 0 }); while (w.state === 'live' && w.t < 12) w.step({ steer: 0 }); pre(w); return w; };
const wait = (w, s, each = () => {}) => { for (let i = 0; i < s * 120; i++) { w.step({ steer: 0 }); each(w); w.events.length = 0; } };

test('after a tackle everybody gets back on his feet, smoothly', () => {
  for (let n = 0; n < 12; n++) {
    const w = tackled([{ k: 'big', x: 4, y: 24 }, { k: 'missile', x: -5, y: 26 }, { k: 'diver', x: 2, y: 30 }]); if (w.state !== 'down') continue; let last = null, jump = 0;
    wait(w, 7, () => { const x = [...w.player.body.x]; if (last && !w.player.body.limp) for (let i = 0; i < 45; i++) jump = Math.max(jump, Math.abs(x[i] - last[i])); last = x; });
    assert.ok(sound(w)); for (const a of [w.player, ...w.defenders]) assert.ok(!a.body.limp && head(a) > 0.95, `${a.kind || 'runner'} ${head(a)}`); assert.ok(jump < 0.09, 'nobody jerks: ' + jump); assert.equal(w.state, 'down');
  }
});
test('he stays down when told to', () => { const w = tackled([], (w) => { w.stay = true; }); wait(w, 6); assert.ok(head(w.player) < 0.9); });
test('with a broken leg he sits up at most', () => { for (let i = 0; i < 6; i++) { const w = tackled([], (w) => { w.stay = true; w.injuries.legL = 1.2; }); wait(w, 6); assert.ok(sound(w) && head(w.player) < 1.1, String(head(w.player))); } });
test('after a score he celebrates, then goes for a walk, and stays on the grass', () => {
  for (const party of Object.keys(Pose.PARTY)) { const w = new World({ party, items: [{ k: 'backer', x: 9, y: 90, wake: 0 }] }); w.step({ go: true, steer: 0 }); while (w.state === 'live') w.step({ steer: 0 }); assert.equal(w.state, 'td'); const from = [w.player.x, w.player.z]; let far = 0; wait(w, 8, () => { far = Math.max(far, Math.hypot(w.player.x - from[0], w.player.z - from[1])); assert.ok(Math.abs(w.player.x) < HALF_W); }); assert.ok(far > 1.5, `${party} ${far}`); assert.ok(head(w.player) > 1.2); assert.ok(sound(w)); }
});
test('a dive for the line is followed by getting up and celebrating', () => { const w = new World({ items: [] }); w.step({ go: true, steer: 0 }); while (w.yards < 98) w.step({ steer: 0 }); w.player.goLimp(); while (w.state === 'live') w.step({ steer: 0 }); if (w.state !== 'td') return; wait(w, 4); assert.ok(!w.player.body.limp && head(w.player) > 1.2); });
test('nobody is hurt once the play is dead', () => { const w = tackled([{ k: 'big', x: 1, y: 20 }]); const was = { ...w.injuries }; wait(w, 6); assert.deepEqual({ ...w.injuries }, was); });
test('a hand goes exactly where it is put, and the ground is where the pose says it is', () => {
  for (let n = 0; n < 400; n++) { const q = new Array(22).fill(0); q[0] = Math.random() - 0.3; q[2] = Math.random() - 0.5; q[3] = Math.random(); q[4] = -Math.random() / 2; q[5] = q[6] = 1; q[17] = 0.2; q[19] = 0.03; const k = n % 2, t = [(k ? 1 : -1) * (0.1 + Math.random() * 0.3), 0.1 + Math.random() * 0.4, 0.1 + Math.random() * 0.25]; hand(q, k, t); const b = new Body(); b.pose(q, 0, 0, 0, 0); const X = b.target, h = (J.HAL + k) * 3; const s = (J.SHL + k) * 3; const far = Math.hypot(X[s] - t[0], X[s + 1] - X[7] - t[1], -X[s + 2] - t[2]); if (far < 0.58 && far > 0.13) assert.ok(Math.hypot(X[h] - t[0], X[h + 1] - X[7] - t[1], -X[h + 2] - t[2]) < 0.02); assert.ok(Math.abs(seat(q) - X[7]) < 1e-6); }
});
