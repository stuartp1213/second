import test from 'node:test'; import assert from 'node:assert/strict';
import { CHAPTERS, LEVELS, PATTERNS, medals } from '../src/levels.js'; import { SHAPES } from '../src/routes.js'; import { LOOKS, KITS } from '../src/looks.js'; import { WERE, medalFor, won, isOpen, onward, update } from '../src/progress.js'; import { SHELVES, OLD_NEED, has, dress } from '../src/locker.js';

const TEN = ['First steps', 'Leap day', 'Heavyweights', 'Bumper course', 'Friday lights', 'Mud bowl', 'Demolition', 'Whiteout', 'Rivalry week', 'The championship'];
test('a hundred levels in ten chapters, every one complete and with its own name', () => {
  assert.equal(LEVELS.length, 100); assert.equal(CHAPTERS.length, 10); assert.equal(new Set(LEVELS.map((l) => l.name)).size, 100);
  LEVELS.forEach((l, i) => { const at = `level ${i + 1}`; assert.ok(l.blurb && LOOKS[l.look] && KITS[l.foe], at); for (const p of l.drive.split(' ')) assert.ok(PATTERNS[p], `${at}: ${p}`); assert.ok(l.route === 'open' || SHAPES[l.route], `${at}: ${l.route}`); });
  for (let i = 1; i < 100; i++) assert.ok(LEVELS[i].skill >= LEVELS[i - 1].skill && LEVELS[i].team >= LEVELS[i - 1].team, `level ${i + 1} has duller men than the one before`);
  assert.equal(new Set(LEVELS.map((l) => l.drive)).size, 100, 'no drive is used twice'); assert.deepEqual(TEN.map((n) => LEVELS.findIndex((l) => l.name === n)), [0, 4, 19, 29, 39, 49, 59, 69, 89, 99]);
});
test('a new game opens one level at a time', () => {
  const s = update({ best: {} }); assert.equal(s.v, 3); assert.deepEqual(LEVELS.map((_, i) => i).filter((i) => isOpen(s, i)), [0]); assert.equal(onward(s), 0);
  s.best[0] = 7000; s.last = 0; assert.ok(isOpen(s, 1) && !isOpen(s, 2)); assert.equal(onward(s), 1); s.best[1] = 7000; s.last = 0; assert.equal(onward(s), 2, 'going back for a better medal does not lose his place');
  s.all = true; assert.ok(isOpen(s, 99) && !isOpen(s, 100) && !isOpen(s, -1)); s.last = 89; assert.equal(onward(s), 89); s.all = false; assert.equal(onward(s), 2, 'and the switch can be turned off again'); for (let i = 0; i < 100; i++) s.best[i] = 1; s.last = 99; assert.equal(onward(s), 99);
});
test('a game saved with ten levels keeps its scores, its levels and its locker', () => {
  const old = { open: 10, best: { 0: 14000, 1: 9500, 4: 12500, 5: 11600, 8: 17500 }, kit: 'retro', outfit: 'football', seen: 12 }, s = update(structuredClone(old));
  assert.deepEqual(Object.keys(s.best), ['0', '4', '39', '49', '89']); for (const i of WERE) assert.ok(isOpen(s, i), `level ${i + 1} was open`); assert.ok(isOpen(s, 1) && isOpen(s, 90) && !isOpen(s, 60)); assert.equal(onward(s), 1);
  const n = won(s); assert.ok(n >= 11); for (const [shelf, l] of Object.entries(SHELVES)) for (const o of l) if ((OLD_NEED[shelf][o.id] ?? (o.need ? 999 : 0)) <= n) assert.ok(has(s, shelf, o, n), `${o.id} was his`); assert.equal(dress(s, n).jersey, SHELVES.kit.find((k) => k.id === 'retro').kit.jersey); assert.ok(!has(s, 'helmet', SHELVES.helmet.at(-1), n));
  const again = structuredClone(s); update(again); assert.deepEqual(again, s); assert.equal(medalFor(0, medals(0)[2]), 3);
});
test('scores from when a level was three drives become scores for one, and every medal is kept', () => {
  const old = { v: 2, best: { 0: 6000, 1: 13500, 9: 11499, 10: 3000, 98: 40000 }, seen: 7, kept: [] }, s = update(structuredClone(old)), m = (li) => medalFor(li, s.best[li]);
  assert.deepEqual([m(0), m(1), m(9), m(10), m(98)], [1, 3, 1, 0, 3]); assert.equal(won(s), 8); assert.ok(s.best[9] > medals(9)[0] && s.best[9] < medals(9)[1]); assert.ok(s.best[98] <= medals(98)[2] * 1.6 + 1, 'no score out of reach'); assert.equal(s.purse, 800); assert.equal(s.v, 3);
  const again = structuredClone(s); update(again); assert.deepEqual(again, s); assert.equal(update({ best: {} }).purse, 0);
});
