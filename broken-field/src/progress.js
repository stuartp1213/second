// What has been won and what is open. There used to be ten levels; now there are a hundred, and the first ten are still in there.
import { LEVELS, medals } from './levels.js';
import { SHELVES, OLD_NEED } from './locker.js';

export const WERE = [0, 4, 19, 29, 39, 49, 59, 69, 89, 99]; // where each of the first ten went
// What a medal used to take, in hundreds, when a level was three drives long.
const THREE = '60/95/130 60/90/130 60/90/130 65/100/145 65/90/130 70/110/155 65/105/145 70/105/155 75/115/165 75/115/165 75/115/165 65/105/150 80/125/175 90/140/205 85/135/195 80/125/180 85/135/190 75/120/175 80/130/185 70/105/150 80/130/185 90/145/205 95/150/215 75/120/175 75/120/175 85/135/195 80/130/190 75/115/170 75/115/170 65/100/145 65/105/150 65/105/155 85/135/200 65/100/150 85/135/195 80/130/190 85/135/200 70/115/170 80/130/195 75/120/185 75/125/185 80/130/190 95/150/225 80/125/190 80/130/195 75/120/180 85/135/205 85/140/210 90/145/220 75/115/175 85/140/215 80/125/190 75/120/180 85/135/205 85/140/210 90/145/225 100/160/245 90/145/220 85/140/215 75/120/185 75/120/185 90/150/230 85/140/215 85/135/210 95/160/245 90/150/235 95/155/240 75/125/195 85/145/225 85/140/215 95/155/240 100/170/265 70/115/175 95/160/250 100/170/265 95/160/250 100/170/265 115/195/305 100/170/270 95/160/250 90/150/240 85/145/230 110/185/295 115/190/305 100/165/265 90/155/250 100/170/270 110/190/305 95/165/265 95/165/265 100/175/280 110/185/300 95/165/270 105/185/300 120/210/340 110/190/310 115/200/325 130/220/365 130/220/360 100/190/310'.split(' ').map((t) => t.split('/').map((v) => v * 100));
export const medalFor = (li, s) => medals(li).reduce((m, v, i) => (s >= v ? i + 1 : m), 0);
export const won = (save) => Object.entries(save.best).reduce((a, [li, s]) => a + (LEVELS[li] ? medalFor(+li, s) : 0), 0);

const beaten = (save, li) => save.best[li] !== undefined;
// A level opens when the one before it is beaten. `had` holds those that were open already when there were ten; `all` is the switch in Settings.
export const isOpen = (save, li) => li >= 0 && li < LEVELS.length && (li === 0 || !!save.all || beaten(save, li) || beaten(save, li - 1) || !!save.had?.includes(li));
// The one to play next: on from the last one he played, or failing that the first he has not beaten.
export function onward(save) {
  const from = LEVELS[save.last] ? save.last : 0, find = (a) => { for (let i = a; i < LEVELS.length; i++) if (!beaten(save, i) && isOpen(save, i)) return i; return -1; };
  if (!beaten(save, from) && isOpen(save, from)) return from; let i = from; while (i < LEVELS.length && beaten(save, i)) i++; if (i < LEVELS.length && isOpen(save, i)) return i;
  i = find(0); return i < 0 ? from : i;
}
// Brings a game saved with ten levels up to date: scores move to where their levels went, what was open stays open, and
// everything earned from the locker room stays earned, whatever it costs now.
export function update(save) { if (!(save.v >= 2)) hundred(save); if (!(save.v >= 3)) single(save); return save; }
// Levels came down from three drives to one, and the scores with them. A medal stays a medal, and as good a one as it was.
function single(save) {
  let n = 0; for (const [li, s] of Object.entries(save.best || {})) {
    const was = THREE[li], is = LEVELS[li] && medals(+li); if (!was || !is) continue; const m = was.reduce((a, v, i) => (s >= v ? i + 1 : a), 0), A = [0, ...was], B = [0, ...is]; n += m;
    save.best[li] = Math.round(m === 3 ? B[3] * Math.min(1.6, s / A[3]) : B[m] + (B[m + 1] - 1 - B[m]) * (s - A[m]) / (A[m + 1] - A[m]));
  }
  save.purse = Math.min(30000, 100 * n); save.v = 3;
}
function hundred(save) {
  const best = {}; for (const [li, s] of Object.entries(save.best || {})) if (WERE[li] !== undefined) best[WERE[li]] = s;
  save.best = best; save.had = WERE.slice(1, Math.max(1, save.open || 1)); delete save.open; const n = Object.entries(best).reduce((a, [li, s]) => a + THREE[li].filter((v) => s >= v).length, 0);
  save.kept = Object.entries(SHELVES).flatMap(([shelf, l]) => l.filter((o) => o.need > 0 && OLD_NEED[shelf][o.id] <= n).map((o) => `${shelf}:${o.id}`)); save.seen = n; save.v = 2;
}
