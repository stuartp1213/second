import test from 'node:test'; import assert from 'node:assert/strict';
import { LEVELS, levelSetup, medals } from '../src/levels.js'; import { playWave } from '../tools/bot.mjs';
// Every level must punish running straight and be beatable by an ordinary runner. A quarter of them to each test file, so that they can run side by side.
export const drives = (part) => LEVELS.forEach((l, i) => i % 4 === part && test(`level ${i + 1}: ${l.name}`, () => {
  const m = medals(i); assert.ok(m[0] < m[1] && m[1] < m[2]);
  let won = false; for (let t = 0; t < 90 && !won; t++) won = playWave(levelSetup(i)).w.state === 'td'; assert.ok(won, 'never beaten');
  let straight = 0; for (let t = 0; t < 4 && straight + 4 - t > 2; t++) if (playWave(levelSetup(i), { bot: false }).w.state === 'td') straight++; assert.ok(straight < 3, 'can be beaten without steering');
}));
