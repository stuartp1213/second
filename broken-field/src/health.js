// How much more the runner can take. He has one body, and it goes from level to level with him: bruises, broken bones and all.
// Touchdowns fill his purse, and the trainer sells health back out of it. When there is nothing left he is carried off, and
// the hospital puts him right again for more than the trainer would have asked, though never for more than half of what he has.
import { noInjuries, grade, PART_NAMES } from './world.js';
import { medals } from './levels.js';

export const FULL = 100, STEP = 10, BATH = 20, LEFT = 8, REST = 10; // a sore limb costs a step, a broken one two; an ice bath takes off this much bruising; each point of health kept is worth this at the end; a night's sleep after a touchdown takes off this much bruising
const late = (li) => Math.max(0, li - 69) / 30; // the last thirty levels get steadily harder on him, and the trainer dearer
export const steps = (inj) => Object.values(inj).reduce((a, v) => a + grade(v), 0);
// What one failed run takes out of him, before counting any injuries. e: the tackle, or nothing if he ran out of bounds.
export const bruise = (li, e) => Math.round(e ? (11 + 17 * Math.min(1, Math.max(0.35, (e.clash || e.v || 0) / 15))) * (1 + 0.15 * late(li)) : 10);
export const health = (bruised, inj) => FULL - bruised - STEP * steps(inj); // may be below nothing: then he is finished
export const shown = (h) => Math.max(1, Math.min(FULL, Math.round(h)));
// Dear enough that a touchdown pays for about one bad tackle.
export function prices(li) { const u = medals(li)[1], r = (v) => Math.round(v / 50) * 50; return { step: r(u * (0.36 + 0.1 * late(li))), bath: r(u * (0.6 + 0.15 * late(li))) }; }
// Everything the trainer could do for him now, worst first.
export function offers(li, bruised, inj) {
  const p = prices(li), out = Object.keys(noInjuries()).filter((k) => grade(inj[k])).sort((a, b) => inj[b] - inj[a]).map((k) => ({ id: k, name: PART_NAMES[k][0].toUpperCase() + PART_NAMES[k].slice(1), state: grade(inj[k]), gain: STEP, cost: p.step }));
  if (bruised > 0) out.push({ id: 'bath', name: 'Bruises', state: 0, gain: Math.min(BATH, bruised), cost: p.bath }); return out;
}
// Do it. Gives back what is left of the bruising; injuries are changed in place.
export function mend(id, bruised, inj) { if (id === 'bath') return Math.max(0, bruised - BATH); inj[id] = grade(inj[id]) === 2 ? 0.6 : 0; return bruised; }
// What the hospital wants: everything put right, a quarter dearer than the trainer, but it leaves him half his purse.
export function bill(li, bruised, inj, purse) { const p = prices(li), all = steps(inj) * p.step + Math.ceil(Math.min(bruised, FULL) / BATH) * p.bath; return Math.min(Math.floor(purse / 2), Math.round(all * 1.25 / 50) * 50); }
// What a level pays into the purse: all of it the first time, or for a better score; otherwise half.
export const pays = (score, best) => (best === undefined || score > best ? score : Math.round(score / 2));
// Worth a stop at the trainer before he plays on? Only if he is hurt enough to matter and can pay for something.
export const needs = (li, bruised, inj, purse) => health(bruised, inj) <= 80 && offers(li, bruised, inj).some((o) => o.cost <= purse);
