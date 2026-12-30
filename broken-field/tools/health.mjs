// The whole campaign played by the bot, one body and one purse from level to level: how many goes does each level take, how often is he
// carried off, and what is left in the purse? `node tools/health.mjs [first level] [last level] [campaigns]`
import { levelSetup, medals, LEVELS } from '../src/levels.js'; import { noInjuries, treat } from '../src/world.js'; import { playWave } from './bot.mjs'; import { FULL, LEFT, REST, bruise, health, offers, mend, bill, pays } from '../src/health.js';
const [, , A, B, C] = process.argv, from = (A || 1) - 1, to = Math.min(LEVELS.length, B || LEVELS.length), N = +(C || 3), rows = [];
for (let c = 0; c < N; c++) {
  let hurt = 0, purse = +(process.env.PURSE || 0), power = 0, inj = noInjuries();
  for (let li = from; li < to; li++) {
    const r = (rows[li] ||= { goes: 0, off: 0, purse: 0, spent: 0, start: 0, meds: 0 }); let goes = 0;
    const visit = () => { for (;;) { const o = offers(li, hurt, inj).filter((q) => q.cost <= purse && q.gain > 4)[0]; if (!o || health(hurt, inj) > 80) return; purse -= o.cost; r.spent += o.cost; hurt = mend(o.id, hurt, inj); } };
    visit(); r.start += health(hurt, inj);
    for (;;) {
      const { w, log } = playWave({ ...levelSetup(li), injuries: { ...inj }, power }); inj = { ...w.injuries }; goes++;
      if (w.state === 'td') { const s = Math.round(w.score); power = w.power; if (w.stats.clean) treat(inj); r.meds += medals(li).filter((m) => s + LEFT * Math.max(1, health(hurt, inj)) >= m).length; purse += pays(s); hurt = Math.max(0, hurt - REST); break; }
      power = w.power / 2; hurt += bruise(li, w.state === 'oob' ? null : log.findLast((e) => e.type === 'tackled') || {});
      if (health(hurt, inj) <= 0) { const b = bill(li, hurt, inj, purse); purse -= b; r.spent += b; r.off++; hurt = 0; inj = noInjuries(); power = 0; } else if (health(hurt, inj) <= 35) visit();
      if (goes > 60) break;
    }
    r.goes += goes; r.purse += purse;
  }
}
const mean = (l, k) => l.reduce((a, r) => a + r[k], 0) / l.length / N; let all = 0;
for (let i = from; i < to; i += 10) { const l = rows.slice(i, Math.min(to, i + 10)); all += mean(l, 'goes') * l.length; console.log(`levels ${String(i + 1).padStart(2)}-${Math.min(to, i + 10)}: goes ${mean(l, 'goes').toFixed(1)}  carried off ${mean(l, 'off').toFixed(2)} a level  health to start with ${Math.round(mean(l, 'start'))}  medals ${mean(l, 'meds').toFixed(1)}  spent ${Math.round(mean(l, 'spent'))} a level  purse ${Math.round(mean(l, 'purse'))}`); }
console.log(`${Math.round(all)} runs in all, full health is ${FULL}`);
