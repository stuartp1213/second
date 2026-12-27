import test from 'node:test'; import assert from 'node:assert/strict';
import { LEVELS, WAVES, waveSetup, medals } from '../src/levels.js'; import { playWave } from '../tools/bot.mjs';
// Every wave must punish running straight and be beatable by an ordinary runner.
LEVELS.slice(5, 10).forEach((l, k) => test(`level: ${l.name}`, () => {
  const i = k + [5, 10][0]; assert.equal(l.waves.length, WAVES); const m = medals(i); assert.ok(m[0] < m[1] && m[1] < m[2]);
  for (let w = 0; w < WAVES; w++) {
    let won = false; for (let t = 0; t < 12 && !won; t++) won = playWave(waveSetup(i, w)).w.state === 'td';
    assert.ok(won, `drive ${w + 1} never beaten`);
    let straight = 0; for (let t = 0; t < 4; t++) if (playWave(waveSetup(i, w), { bot: false }).w.state === 'td') straight++;
    assert.ok(straight < 3, `drive ${w + 1} can be beaten without steering`);
  }
}));
