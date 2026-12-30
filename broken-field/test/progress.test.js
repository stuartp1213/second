import test from 'node:test'; import assert from 'node:assert/strict';
import { CHAPTERS, LEVELS, PATTERNS, medals } from '../src/levels.js'; import { SHAPES } from '../src/routes.js'; import { LOOKS, KITS } from '../src/looks.js'; import { WERE, medalFor, won, isOpen, onward, update } from '../src/progress.js'; import { SHELVES, OLD_NEED, has, dress } from '../src/locker.js';

const TEN = ['First steps', 'Leap day', 'Heavyweights', 'Bumper course', 'Friday lights', 'Mud bowl', 'Demolition', 'Whiteout', 'Rivalry week', 'The championship'];
test('a hundred levels in ten chapters, every one complete and with its own name', () => {
  assert.equal(LEVELS.length, 100); assert.equal(CHAPTERS.length, 10); assert.equal(new Set(LEVELS.map((l) => l.name)).size, 100);
  LEVELS.forEach((l, i) => { const at = `level ${i + 1}`; assert.ok(l.blurb && LOOKS[l.look] && KITS[l.foe], at); assert.equal(l.waves.length, 3, at); for (const w of l.waves) for (const p of w.split(' ')) assert.ok(PATTERNS[p], `${at}: ${p}`); for (const r of l.routes) assert.ok(r === 'open' || SHAPES[r], `${at}: ${r}`); });
  for (let i = 1; i < 100; i++) assert.ok(LEVELS[i].skill >= LEVELS[i - 1].skill && LEVELS[i].team >= LEVELS[i - 1].team, `level ${i + 1} has duller men than the one before`);
  for (let c = 0; c < 10; c++) assert.equal(new Set(LEVELS.slice(c * 10, c * 10 + 10).flatMap((l) => l.waves)).size, 30, `chapter ${c + 1} uses a drive twice`); assert.deepEqual(TEN.map((n) => LEVELS.findIndex((l) => l.name === n)), [0, 4, 19, 29, 39, 49, 59, 69, 89, 99]);
});
test('a new game opens one level at a time', () => {
  const s = update({ best: {} }); assert.equal(s.v, 2); assert.deepEqual(LEVELS.map((_, i) => i).filter((i) => isOpen(s, i)), [0]); assert.equal(onward(s), 0);
  s.best[0] = 7000; s.last = 0; assert.ok(isOpen(s, 1) && !isOpen(s, 2)); assert.equal(onward(s), 1); s.best[1] = 7000; s.last = 0; assert.equal(onward(s), 2, 'going back for a better medal does not lose his place');
  s.all = true; assert.ok(isOpen(s, 99) && !isOpen(s, 100) && !isOpen(s, -1)); s.last = 89; assert.equal(onward(s), 89); s.all = false; assert.equal(onward(s), 2, 'and the switch can be turned off again'); for (let i = 0; i < 100; i++) s.best[i] = 1; s.last = 99; assert.equal(onward(s), 99);
});
test('a game saved with ten levels keeps its scores, its levels and its locker', () => {
  const old = { open: 10, best: { 0: 14000, 1: 9500, 4: 12500, 5: 11600, 8: 17500 }, kit: 'retro', outfit: 'football', seen: 12 }, s = update(structuredClone(old));
  assert.deepEqual(s.best, { 0: 14000, 4: 9500, 39: 12500, 49: 11600, 89: 17500 }); for (const i of WERE) assert.ok(isOpen(s, i), `level ${i + 1} was open`); assert.ok(isOpen(s, 1) && isOpen(s, 90) && !isOpen(s, 60)); assert.equal(onward(s), 1);
  const n = won(s); assert.ok(n >= 11); for (const [shelf, l] of Object.entries(SHELVES)) for (const o of l) if ((OLD_NEED[shelf][o.id] || 0) <= n) assert.ok(has(s, shelf, o, n), `${o.id} was his`); assert.equal(dress(s, n).jersey, SHELVES.kit.find((k) => k.id === 'retro').kit.jersey); assert.ok(!has(s, 'helmet', SHELVES.helmet.at(-1), n));
  const again = structuredClone(s); update(again); assert.deepEqual(again, s); assert.equal(medalFor(0, medals(0)[2]), 3);
});
