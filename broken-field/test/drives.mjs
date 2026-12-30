import test from 'node:test'; import assert from 'node:assert/strict';
import { LEVELS, WAVES, waveSetup, medals } from '../src/levels.js'; import { playWave } from '../tools/bot.mjs';
// Every drive must punish running straight and be beatable by an ordinary runner. A quarter of the levels to each test file, so that they can run side by side.
export const drives = (part) => LEVELS.forEach((l, i) => i % 4 === part && test(`level ${i + 1}: ${l.name}`, () => {
  assert.equal(l.waves.length, WAVES); const m = medals(i); assert.ok(m[0] < m[1] && m[1] < m[2]);
  for (let w = 0; w < WAVES; w++) {
    let won = false; for (let t = 0; t < 90 && !won; t++) won = playWave(waveSetup(i, w)).w.state === 'td';
    assert.ok(won, `drive ${w + 1} never beaten`);
    let straight = 0; for (let t = 0; t < 4 && straight + 4 - t > 2; t++) if (playWave(waveSetup(i, w), { bot: false }).w.state === 'td') straight++;
    assert.ok(straight < 3, `drive ${w + 1} can be beaten without steering`);
  }
}));
