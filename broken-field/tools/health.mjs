// Whole levels played by the bot: how often does it clear them with health, and how often with four tries as it used to be?
// `node tools/health.mjs <level index> [seconds]`
import { waveSetup, medals } from '../src/levels.js'; import { noInjuries, treat } from '../src/world.js'; import { playWave } from './bot.mjs'; import { bruise, health, offers, mend } from '../src/health.js';
const li = +(process.argv[2] ?? 99), secs = +(process.argv[3] || 20);
function level(how, reaction) {
  let hurt = 0, tries = 0, pts = 0, power = 0; const inj = noInjuries();
  for (let wi = 0; wi < 3;) {
    const { w, log } = playWave({ ...waveSetup(li, wi), injuries: { ...inj }, power }, { reaction }); Object.assign(inj, w.injuries);
    if (w.state === 'td') { pts += w.score; power = w.power; if (w.stats.clean) treat(inj); wi++; if (how !== 'spend' || wi === 3) continue;
      for (;;) { const o = offers(li, hurt, inj).filter((q) => q.cost <= pts && q.gain > 4)[0]; if (!o) break; pts -= o.cost; hurt = mend(o.id, hurt, inj); }
    } else { tries++; power = w.power * 0.5; hurt += bruise(li, w.state === 'oob' ? null : log.findLast((e) => e.type === 'tackled') || {}); if (how === 'four' ? tries >= 4 : health(hurt, inj) <= 0) return { ok: 0, tries }; }
  }
  return { ok: 1, tries, pts: pts + (how === 'four' ? 500 * (4 - tries) : 20 * Math.max(1, health(hurt, inj))) };
}
const R = { four: [], keep: [], spend: [] }, t0 = Date.now(); while (Date.now() - t0 < secs * 1000) for (const h in R) R[h].push(level(h));
const M = medals(li), pc = (n, d) => Math.round(100 * n / Math.max(1, d)) + '%';
for (const h in R) { const a = R[h], ok = a.filter((r) => r.ok), lost = a.filter((r) => !r.ok); console.log(`L${li + 1} ${h.padEnd(6)} levels ${a.length} cleared ${pc(ok.length, a.length)} | tackles it took to lose ${(lost.reduce((s, r) => s + r.tries, 0) / (lost.length || 1)).toFixed(1)} | score ${Math.round(ok.reduce((s, r) => s + r.pts, 0) / (ok.length || 1))} medals b/s/g ${M.map((m) => pc(ok.filter((r) => r.pts >= m).length, ok.length)).join(' ')}`); }
