// What has been won and what is open. There used to be ten levels; now there are a hundred, and the first ten are still in there.
import { LEVELS, medals } from './levels.js';
import { SHELVES, OLD_NEED } from './locker.js';

export const WERE = [0, 4, 19, 29, 39, 49, 59, 69, 89, 99]; // where each of the first ten went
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
export function update(save) {
  if (save.v >= 2) return save;
  const best = {}; for (const [li, s] of Object.entries(save.best || {})) if (WERE[li] !== undefined) best[WERE[li]] = s;
  save.best = best; save.had = WERE.slice(1, Math.max(1, save.open || 1)); delete save.open; const n = won(save);
  save.kept = Object.entries(SHELVES).flatMap(([shelf, l]) => l.filter((o) => o.need > 0 && OLD_NEED[shelf][o.id] <= n).map((o) => `${shelf}:${o.id}`)); save.seen = n; save.v = 2; return save;
}
