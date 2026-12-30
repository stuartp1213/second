// How much more the runner can take. A level starts him at 100 and ends when there is nothing left, so how many tries
// he gets depends on how hard he is hit, not on a number. Between drives the trainer sells some of it back for points.
import { noInjuries, grade, PART_NAMES } from './world.js';
import { medals } from './levels.js';

export const FULL = 100, STEP = 10, BATH = 20, LEFT = 20; // a sore limb costs a step, a broken one two; an ice bath takes off this much bruising; each point of health kept is worth this at the end
const late = (li) => Math.max(0, li - 69) / 30; // the last thirty levels get steadily harder on him, and the trainer dearer
export const steps = (inj) => Object.values(inj).reduce((a, v) => a + grade(v), 0);
// What one failed run takes out of him, before counting any injuries. e: the tackle, or nothing if he ran out of bounds.
export const bruise = (li, e) => Math.round(e ? (11 + 17 * Math.min(1, Math.max(0.35, (e.clash || e.v || 0) / 15))) * (1 + 0.15 * late(li)) : 10);
export const health = (bruised, inj) => FULL - bruised - STEP * steps(inj); // may be below nothing: then he is finished
export const shown = (h) => Math.max(1, Math.min(FULL, Math.round(h)));
export function prices(li) { const u = medals(li)[1] / 3, r = (v) => Math.round(v / 50) * 50; return { step: r(u * (0.15 + 0.12 * late(li))), bath: r(u * (0.25 + 0.2 * late(li))) }; }
// Everything the trainer could do for him now, worst first.
export function offers(li, bruised, inj) {
  const p = prices(li), out = Object.keys(noInjuries()).filter((k) => grade(inj[k])).sort((a, b) => inj[b] - inj[a]).map((k) => ({ id: k, name: PART_NAMES[k][0].toUpperCase() + PART_NAMES[k].slice(1), state: grade(inj[k]), gain: STEP, cost: p.step }));
  if (bruised > 0) out.push({ id: 'bath', name: 'Bruises', state: 0, gain: Math.min(BATH, bruised), cost: p.bath }); return out;
}
// Do it. Gives back what is left of the bruising; injuries are changed in place.
export function mend(id, bruised, inj) { if (id === 'bath') return Math.max(0, bruised - BATH); inj[id] = grade(inj[id]) === 2 ? 0.6 : 0; return bruised; }
