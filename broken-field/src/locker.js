// Everything medals can buy. `need` is how many medals you must have won in all; thirty is every one.
// Nothing here makes you faster or harder to tackle.
import { HERO } from './looks.js';

export const KITS = [
  { id: 'blaze', name: 'Blaze', need: 0, kit: {} },
  { id: 'lime', name: 'Limelight', need: 1, kit: { jersey: 0x86d911, trim: 0x10241a, stripe: 0x10241a, helmet: 0x10241a, pants: 0x14281e, sock: 0x86d911, glove: 0xf4f8f0, shoe: 0xf4f8f0, edge: 0xf4f8f0 } },
  { id: 'candy', name: 'Bubblegum', need: 5, kit: { jersey: 0xff4fa3, trim: 0xffffff, stripe: 0xff4fa3, helmet: 0xffffff, pants: 0xfff0f7, sock: 0x35d0f0, glove: 0x35d0f0, shoe: 0x35d0f0, edge: 0x2c1458, under: 1 } },
  { id: 'retro', name: 'Leatherhead', need: 11, kit: { jersey: 0x8c1f22, trim: 0xf0ddb0, stripe: 0x5c3014, helmet: 0x8a5228, pants: 0xcdb27a, sock: 0x8c1f22, glove: 0x6b3d1c, shoe: 0x1c1412, edge: 0x3a1a0c } },
  { id: 'ice', name: 'Icebox', need: 17, kit: { jersey: 0xf2f7fc, trim: 0x2aa8f2, stripe: 0x2aa8f2, helmet: 0xf2f7fc, pants: 0xf2f7fc, sock: 0xf2f7fc, glove: 0x2aa8f2, shoe: 0x2aa8f2, edge: 0x0d4f86 } },
  { id: 'black', name: 'Blackout', need: 24, kit: { jersey: 0x101116, trim: 0xff5a14, stripe: 0xff5a14, helmet: 0x0c0d12, pants: 0x101116, sock: 0x101116, glove: 0xff5a14, shoe: 0xff5a14, edge: 0x858b98 } },
  { id: 'gold', name: 'Solid gold', need: 30, kit: { jersey: 0xf2a81c, trim: 0xfff2c8, stripe: 0xfff2c8, helmet: 0xffb320, pants: 0xe09a14, sock: 0xf2a81c, glove: 0xfff2c8, shoe: 0xfff2c8, metal: 0.9, edge: 0x5a3206 } },
];
// decal: the painted design, drawn in players.js. 0 wing, 1 bolt, 2 racing stripes, 3 teeth, 4 star
export const HELMETS = [
  { id: 'wing', name: 'Winged', need: 0, decal: 0 },
  { id: 'chrome', name: 'Chrome', need: 3, decal: 2, helmet: 0xdfe6ee, metal: 1 },
  { id: 'bolt', name: 'Lightning', need: 8, decal: 1 },
  { id: 'racer', name: 'Racer', need: 14, decal: 2 },
  { id: 'teeth', name: 'Shark', need: 20, decal: 3 },
  { id: 'star', name: 'All-star', need: 28, decal: 4, metal: 0.7 },
];
// What he turns up dressed as, in its own colours (save.tint 'own') or those of any kit he has. The helmet stays behind.
export const OUTFITS = [
  { id: 'football', name: 'Football', need: 0 },
  { id: 'soccer', name: 'Soccer player', need: 7, fit: 'soccer', kit: { jersey: 0x161d42, trim: 0xffffff, pants: 0xf4f4f8, sock: 0x161d42, stripe: 0x161d42, shoe: 0x17181c, edge: 0x0a0d20 } },
  { id: 'rugby', name: 'Rugby player', need: 13, fit: 'rugby', kit: { jersey: 0x15245e, trim: 0xf6f8ff, pants: 0x15245e, sock: 0x15245e, stripe: 0xf6f8ff, helmet: 0x15245e, shoe: 0xf2f4f8, edge: 0x0a1130 } },
];
export const PARTIES = [
  { id: 'arms', need: 0 }, { id: 'spike', need: 2 }, { id: 'dance', need: 6 }, { id: 'knees', need: 10 }, { id: 'statue', need: 15 }, { id: 'bow', need: 18 }, { id: 'flip', need: 22 },
];
export const MOVES = [
  { id: 'cut', name: 'Cut', need: 0 }, { id: 'hop', name: 'Jump cut', need: 0 }, { id: 'fake', name: 'Shoulder fake', need: 0 }, { id: 'cross', name: 'Crossover', need: 0 }, { id: 'spin', name: 'Spin', need: 0 },
  { id: 'stutter', name: 'Stutter step', need: 4 }, { id: 'swim', name: 'Swim move', need: 12 }, { id: 'whirl', name: 'Flying spin', need: 26 },
];
export const SHELVES = { outfit: OUTFITS, kit: KITS, helmet: HELMETS, party: PARTIES, moves: MOVES };
export const WHAT = { outfit: 'Outfit', kit: 'Kit', helmet: 'Helmet', party: 'Celebration', moves: 'Juke' };

const pick = (list, id, n) => list.find((o) => o.id === id && o.need <= n) || list[0];
// The runner's colours, given what is chosen and how many medals have been won.
export function dress(save, n) {
  const o = pick(OUTFITS, save.outfit, n), k = !o.fit ? pick(KITS, save.kit, n) : save.tint && save.tint !== 'own' ? pick(KITS, save.tint, n) : o, h = pick(HELMETS, save.helmet, n); return { ...HERO, fit: o.fit, metal: 0.12, ...k.kit, decal: h.decal, ...(h.helmet !== undefined && !o.fit ? { helmet: h.helmet } : {}), ...(h.metal !== undefined ? { metal: h.metal } : {}) };
}
// The jukes he may use: earned, and not switched off. Never fewer than two, or he would have to repeat himself.
export function moveset(save, n) { const own = MOVES.filter((m) => m.need <= n).map((m) => m.id), on = own.filter((m) => !(save.off || []).includes(m)); return on.length >= 2 ? on : own.slice(0, 5); }
// 'mix' plays any celebration he has.
export function partyFor(save, n, r = Math.random()) { const own = PARTIES.filter((p) => p.need <= n); return save.party && save.party !== 'mix' ? pick(PARTIES, save.party, n).id : own[Math.floor(r * own.length)].id; }
// What going from `a` medals to `b` has just earned.
export const earned = (a, b) => Object.entries(SHELVES).flatMap(([shelf, l]) => l.filter((o) => o.need > a && o.need <= b).map((o) => ({ shelf, ...o }))).sort((p, q) => p.need - q.need);
export const nextUp = (n) => Object.entries(SHELVES).flatMap(([shelf, l]) => l.filter((o) => o.need > n).map((o) => ({ shelf, ...o }))).sort((p, q) => p.need - q.need)[0];
