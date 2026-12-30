import test from 'node:test'; import assert from 'node:assert/strict';
import { bruise, health, shown, prices, offers, mend, FULL } from '../src/health.js'; import { noInjuries, grade } from '../src/world.js'; import { medals, LEVELS } from '../src/levels.js';

test('harder hits take more, and nobody is finished by one tackle', () => {
  for (let li = 0; li < LEVELS.length; li++) { const soft = bruise(li, { v: 3 }), hard = bruise(li, { v: 6, clash: 14 }); assert.ok(soft < hard); assert.ok(soft >= 15 && hard <= 40, `${soft} ${hard}`); assert.ok(bruise(li) < soft, 'running out of bounds costs least'); assert.ok(health(hard, { ...noInjuries(), legL: 1, armL: 1 }) > 0); }
  assert.ok(bruise(99, { v: 10 }) > bruise(0, { v: 10 }), 'the last levels hit harder'); assert.equal(bruise(0, {}), bruise(0, { v: 0 }));
});
test('injuries come off health, and what is shown is never nothing while he can play', () => { assert.equal(health(0, noInjuries()), FULL); assert.equal(health(20, { ...noInjuries(), legL: 1.2, ribs: 0.6 }), 50); assert.equal(shown(-5), 1); assert.equal(shown(100), 100); });
test('the trainer offers what is wrong, worst first, and mends it a step at a time', () => {
  const inj = { ...noInjuries(), ribs: 0.7, legR: 1.3 }; let b = 34; let o = offers(99, b, inj); assert.deepEqual(o.map((q) => q.id), ['legR', 'ribs', 'bath']); const h = health(b, inj);
  b = mend('legR', b, inj); assert.equal(grade(inj.legR), 1); assert.equal(health(b, inj), h + o[0].gain); b = mend('bath', b, inj); assert.equal(b, 14); assert.equal(offers(99, b, inj).at(-1).gain, 14, 'only pays back what is there'); b = mend('bath', b, inj); assert.equal(b, 0);
  mend('legR', b, inj); mend('ribs', b, inj); assert.equal(health(b, inj), FULL); assert.deepEqual(offers(99, b, inj), []);
});
test('his prices follow what a level pays, and are steepest at the end', () => { const part = (li) => prices(li).bath / medals(li)[1]; for (let li = 0; li < LEVELS.length; li++) { const p = prices(li); assert.ok(p.step > 0 && p.step < p.bath); assert.equal(p.step % 50, 0); } assert.ok(part(99) > part(89) && part(89) > part(59)); console.log(LEVELS.filter((_, i) => i % 10 === 9).map((_, k) => k * 10 + 9).map((i) => Object.values(prices(i)).join('/')).join('  ')); });
