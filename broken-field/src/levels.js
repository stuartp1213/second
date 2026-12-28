// A wave is a string of named patterns laid out down the field. Difficulty comes
// from `skill` (defender speed and reactions), footing, and how much is packed in.
import { HALF_W } from './world.js';
import { route, room, spans, fit, panels } from './routes.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// each pattern: (y, r) => items; r() is a 0..1 random source
const at = (r, spread) => (r() * 2 - 1) * spread;
const row = (y, r, gaps, R, n = 11) => { // hurdles right across the field, minus some gaps
  const out = [], step = (HALF_W * 2) / n, open = new Set();
  const X = Array.from({ length: n }, (_, i) => -HALF_W + step * (i + 0.5)).filter((x) => !R || room(R, x, y) > -0.5);
  while (open.size < Math.min(gaps, X.length - 1)) open.add(Math.floor(r() * X.length));
  X.forEach((x, i) => { if (!open.has(i)) out.push({ k: 'hurdle', x, y }); });
  return out;
};
export const PATTERNS = {
  solo: (y, r) => [{ k: 'backer', x: at(r, 4), y }],
  pair: (y, r) => [{ k: 'backer', x: -4.5 + at(r, 1), y }, { k: 'backer', x: 4.5 + at(r, 1), y: y + 2 }],
  trio: (y, r) => [{ k: 'backer', x: -6 + at(r, 1), y }, { k: 'backer', x: at(r, 1), y: y + 5 }, { k: 'backer', x: 6 + at(r, 1), y }],
  diver: (y, r) => [{ k: 'diver', x: at(r, 4), y }],
  divers: (y, r) => [{ k: 'diver', x: -3.5 + at(r, 1), y }, { k: 'diver', x: 3.5 + at(r, 1), y: y + 5 }],
  missile: (y, r) => [{ k: 'missile', x: at(r, 6), y: y + 4, wake: 26 }],
  blitz: (y, r) => [{ k: 'missile', x: -6 + at(r, 1), y: y + 2, wake: 24 }, { k: 'missile', x: 6 + at(r, 1), y: y + 7, wake: 28 }],
  big: (y, r) => [{ k: 'big', x: at(r, 3), y }],
  bigs: (y, r) => { const o = at(r, 2); return [{ k: 'big', x: o - 5, y }, { k: 'big', x: o + 5, y: y + 1 }]; },
  line: (y, r) => { const o = at(r, 1.5); return [-7.5, 0, 7.5].map((x) => ({ k: 'big', x: x + o, y })); },
  hurdles: (y, r, R) => row(y, r, 2, R),
  fence: (y, r, R) => row(y, r, 0, R),
  benches: (y, r) => [-8, 0, 8].map((x) => ({ k: 'bench', x: x + at(r, 1.4), y: y + at(r, 2.5), yaw: at(r, 0.3) })),
  dummies: (y, r) => [-9, -5.4, -1.8, 1.8, 5.4, 9].map((x, i) => ({ k: 'dummy', x: x + at(r, 0.7), y: y + (i % 2) * 5 })),
  walls: (y, r, R) => { // a gap in every way through
    const out = []; for (const [a, b] of spans(R, y)) { const g = R ? (a + b) / 2 + at(r, Math.max(0, (b - a) / 2 - 3.6)) : at(r, 7); for (let x = -HALF_W + 2; x < HALF_W; x += 4.1) if (x > a - 1 && x < b + 1 && Math.abs(x - g) > 3.4) out.push({ k: 'wall', x, y }); } return out;
  },
  sleds: (y, r) => { const o = at(r, 2); return [{ k: 'sled', x: o - 6, y }, { k: 'sled', x: o + 6, y: y + 1 }]; },
  coolers: (y, r) => [-10, -6, -2, 2, 6, 10].map((x) => ({ k: 'cooler', x: x + at(r, 1.2), y: y + at(r, 1.5) })),
  cones: (y, r) => { const o = at(r, 5); return Array.from({ length: 8 }, (_, i) => ({ k: 'cone', x: o + (i % 2 ? 1.7 : -1.7), y: y - 5 + Math.floor(i / 2) * 2.6 })); },
  mud: (y, r) => [{ k: 'mud', x: at(r, 7), y, rx: 3.4, rz: 3.6 }, { k: 'mud', x: at(r, 9), y: y + 5, rx: 2.4, rz: 2.6 }],
  // combinations
  gate: (y, r, R) => [...PATTERNS.walls(y, r, R), { k: 'backer', x: at(r, 5), y: y + 9 }],
  leap: (y, r, R) => [...row(y, r, 1, R), { k: 'diver', x: at(r, 4), y: y + 9 }],
  bodyguard: (y, r) => [{ k: 'big', x: at(r, 2), y }, { k: 'missile', x: at(r, 6), y: y + 8, wake: 25 }],
};

// Ten levels, three waves each. New ideas arrive one at a time, then combine.
export const LEVELS = [
  { name: 'First steps', blurb: 'Slow defenders and a dry field. Learn to juke.', look: 'day', foe: 'violet', skill: 0.6, team: 0, venue: 'town',
    waves: ['solo solo', 'solo cones solo', 'pair cones solo'], tips: ['juke', 'sprint', 'showboat'] },
  { name: 'Leap day', blurb: 'Hurdles, and defenders who dive at your ankles.', look: 'day', foe: 'teal', skill: 0.66, team: 0, venue: 'town',
    waves: ['hurdles solo diver', 'fence solo diver', 'cones fence diver solo'], tips: ['jump', 'dive', 'zone'], panels: [0, 0, 2] },
  { name: 'Heavyweights', blurb: 'Linemen who are too big to run through. Usually.', look: 'dusk', foe: 'blue', skill: 0.72, team: 0, venue: 'town',
    waves: ['big solo', 'big hurdles bigs', 'solo bigs coolers diver'], tips: ['spin', 'red', 'truck'], routes: ['open', 'funnel', 'open'], panels: [1, 1, 2], room: 1.15 },
  { name: 'Bumper course', blurb: 'Walls, benches and tackle dummies in the way.', look: 'day', foe: 'violet', skill: 0.78, team: 0.3, venue: 'bowl',
    waves: ['walls solo benches diver', 'dummies pair coolers solo', 'gate leap benches big'], tips: ['walls', 'slide', 'wind'], routes: ['open', 'squeeze', 'bend'], panels: [2, 1, 2], room: 1.1 },
  { name: 'Friday lights', blurb: 'Night game. Heat-seeking safeties join in.', look: 'night', foe: 'teal', skill: 0.84, team: 0.45, venue: 'town',
    waves: ['missile pair solo', 'pair hurdles missile diver', 'bodyguard dummies missile divers'], tips: ['missile', 'fork', 'team'], routes: ['funnel', 'fork', 'open'], panels: [2, 2, 2], room: 1.12 },
  { name: 'Mud bowl', blurb: 'Driving rain. Every cut slides.', look: 'rain', foe: 'blue', skill: 0.86, team: 0.5, venue: 'bowl', grip: 0.55,
    waves: ['mud solo diver pair', 'mud bigs hurdles missile', 'pair mud leap bodyguard'], tips: ['mud', 'turn', null], routes: ['open', 'squeeze', 'fork'], panels: [2, 2, 2], room: 1.2 },
  { name: 'Demolition', blurb: 'More obstacles than grass.', look: 'dusk', foe: 'violet', skill: 0.88, team: 0.6, venue: 'bowl',
    waves: ['sleds pair hurdles missile', 'gate dummies diver leap', 'sleds bodyguard fence divers dummies pair'], tips: [], routes: ['bend', 'funnel', 'open'], panels: [2, 2, 2], room: 1.3 },
  { name: 'Whiteout', blurb: 'Snow, poor footing and fresh legs.', look: 'snow', foe: 'blue', skill: 0.96, team: 0.65, venue: 'bowl', grip: 0.68,
    waves: ['pair missile divers bigs', 'line divers coolers bodyguard pair', 'trio hurdles blitz diver'], tips: [], routes: ['funnel', 'fork', 'open'], panels: [2, 2, 2], room: 1.2 },
  { name: 'Rivalry week', blurb: 'They have watched the film. They know you.', look: 'dome', foe: 'teal', skill: 0.95, team: 0.7, venue: 'dome',
    waves: ['line missile divers sleds trio', 'trio blitz divers bigs', 'gate blitz leap trio'], tips: [], routes: ['open', 'snake', 'squeeze'], panels: [2, 2, 2], room: 1.1 },
  { name: 'The championship', blurb: 'Everything they have, all at once.', look: 'final', foe: 'gold', skill: 1.02, team: 0.78, venue: 'arena',
    waves: ['line divers blitz fence trio', 'pair blitz divers trio bigs', 'blitz trio line leap bodyguard divers'], tips: [], routes: ['bend', 'braid', 'snake'], panels: [2, 2, 2], room: 1.05 },
];
export const WAVES = 3;

const NEED = { backer: 6, diver: 6, big: 6.6, missile: 9 }, MEN = new Set(['backer', 'diver', 'missile', 'big', 'sled', 'mud']);
export function layout(names, seed, R = null, n = 0) {
  const r = rng(seed), out = [], c = names.length, rows = [];
  names.forEach((name, i) => {
    const y = 18 + (i * 64) / Math.max(1, c - 1) * (c < 4 ? 0.9 : 1), set = PATTERNS[name](y, r, R); rows.push(y); if (!R) return out.push(...set);
    // drawn up for an open field, so bring it onto the ground there is: men one by one, clutter all together
    // and where that is tight, fewer of them: each man needs his share of the width, a safety at full tilt the most
    const ways = spans(R, y).map(([p, q]) => q - p), wide = Math.max(...ways) * (ways.length > 1 ? 1.25 : 1); let used = 0; for (let j = 0; j < set.length; j++) if (NEED[set[j].k]) { used += NEED[set[j].k]; if (used > wide && used > NEED[set[j].k]) set.splice(j--, 1); }
    const mid = set.reduce((a, o) => a + o.x, 0) / set.length, dx = fit(R, mid, y) - mid;
    for (const o of set) if (o.k === 'sled' && Math.min(...ways) < 10) continue; else if (MEN.has(o.k)) out.push({ ...o, x: fit(R, o.x, o.y) }); else if (o.k === 'hurdle' || o.k === 'wall') out.push(o); else if (room(R, o.x + dx, o.y) > 0.4) out.push({ ...o, x: o.x + dx });
  });
  if (n) out.push(...panels(R, rows, n, rng(seed + 9001)));
  return out.filter((o) => o.y < 97).map((o) => ({ ...o, x: Math.max(-HALF_W + 1.2, Math.min(HALF_W - 1.2, o.x)) }));
}
// The red ground for a drive, or nothing on an open field. Slippery days get more room.
export const routeFor = (li, wi) => route(LEVELS[li].routes?.[wi], (li + wi) % 2 ? 1 : -1, LEVELS[li].room ?? 1);

export function waveSetup(li, wi) {
  const s = LEVELS[li];
  const R = routeFor(li, wi);
  return { items: layout(s.waves[wi].split(' '), 1000 * (li + 1) + 37 * wi, R, s.panels?.[wi] || 0), route: R, skill: s.skill + wi * 0.02, grip: s.grip ?? 1, look: s.look, venue: s.venue, team: s.team, foe: s.foe, tip: s.tips[wi] || null };
}
// Scores for bronze, silver and gold. Fixed, and only ever lowered, so that changing a level never takes a medal away from anybody.
const MEDALS = [[6500, 9500, 13500], [6500, 9000, 13000], [7000, 10500, 15000], [6500, 10000, 14500], [7500, 12000, 18500], [7500, 11500, 17500], [7500, 12000, 18500], [9000, 15500, 25500], [9500, 17000, 28000], [10000, 19000, 31000]];
export const medals = (li) => MEDALS[li];
