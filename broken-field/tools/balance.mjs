// Prints bot win rates per wave: `npm run balance [tries] [from level] [to level]`; one process per level
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { LEVELS, waveSetup, medals } from '../src/levels.js';
import { playWave } from './bot.mjs';
const T = +(process.argv[2] || 20);
const rate = (lvl, o) => { let td = 0, sc = 0, why = {}; for (let i = 0; i < T; i++) { const { w, log } = playWave(lvl, o); if (w.state === 'td') { td++; sc += w.score; } else { const k = w.state === 'oob' ? 'oob' : log.findLast((e) => e.type === 'tackled')?.by || w.state; why[k] = (why[k] || 0) + 1; } } return { td: td / T, sc: td ? sc / td : 0, why }; };
const row = (s, i) => {
  const r = s.waves.map((_, j) => rate(waveSetup(i, j))), st = playWave(waveSetup(i, 0), { bot: false }).w.state;
  return [String(i + 1).padStart(2), s.name.padEnd(17), r.map((x) => (Math.round(x.td * 100) + '%').padStart(5)).join(''), ' mean', Math.round(r.reduce((a, x) => a + x.td, 0) / r.length * 100) + '%', ' score', Math.round(r.reduce((a, x) => a + x.sc, 0)), medals(i).join('/'), ' straight:', st, JSON.stringify(r.map((x) => x.why))].join(' ');
};
const [, , , A, B] = process.argv, from = A ? +A - 1 : 0, to = B ? +B : A ? +A : LEVELS.length;
if (to - from === 1) console.log(row(LEVELS[from], from));
else {
  const out = []; let next = from;
  const work = async () => { while (next < to) { const i = next++; out[i - from] = await new Promise((ok) => { let b = ''; const c = spawn(process.execPath, [fileURLToPath(import.meta.url), T, i + 1]); c.stdout.on('data', (d) => (b += d)); c.stderr.pipe(process.stderr); c.on('close', () => ok(b.trim())); }); } };
  await Promise.all(Array.from({ length: Math.min(4, (await import('node:os')).cpus().length) }, work)); console.log(out.join('\n'));
}
