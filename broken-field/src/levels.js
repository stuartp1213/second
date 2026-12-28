// A wave is a string of named patterns laid out down the field. Difficulty comes
// from `skill` (defender speed and reactions), footing, and how much is packed in.
import { HALF_W } from './world.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// each pattern: (y, r) => items; r() is a 0..1 random source
const at = (r, spread) => (r() * 2 - 1) * spread;
const row = (y, r, gaps, n = 11) => { // hurdles right across the field, minus some gaps
  const out = [], step = (HALF_W * 2) / n, open = new Set();
  while (open.size < gaps) open.add(Math.floor(r() * n));
  for (let i = 0; i < n; i++) if (!open.has(i)) out.push({ k: 'hurdle', x: -HALF_W + step * (i + 0.5), y });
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
  hurdles: (y, r) => row(y, r, 2),
  fence: (y, r) => row(y, r, 0),
  benches: (y, r) => [-8, 0, 8].map((x) => ({ k: 'bench', x: x + at(r, 1.4), y: y + at(r, 2.5), yaw: at(r, 0.3) })),
  dummies: (y, r) => [-9, -5.4, -1.8, 1.8, 5.4, 9].map((x, i) => ({ k: 'dummy', x: x + at(r, 0.7), y: y + (i % 2) * 5 })),
  walls: (y, r) => { const g = at(r, 7), out = []; for (let x = -HALF_W + 2; x < HALF_W; x += 4.1) if (Math.abs(x - g) > 3.4) out.push({ k: 'wall', x, y }); return out; },
  sleds: (y, r) => { const o = at(r, 2); return [{ k: 'sled', x: o - 6, y }, { k: 'sled', x: o + 6, y: y + 1 }]; },
  coolers: (y, r) => [-10, -6, -2, 2, 6, 10].map((x) => ({ k: 'cooler', x: x + at(r, 1.2), y: y + at(r, 1.5) })),
  cones: (y, r) => { const o = at(r, 5); return Array.from({ length: 8 }, (_, i) => ({ k: 'cone', x: o + (i % 2 ? 1.7 : -1.7), y: y - 5 + Math.floor(i / 2) * 2.6 })); },
  mud: (y, r) => [{ k: 'mud', x: at(r, 7), y, rx: 3.4, rz: 3.6 }, { k: 'mud', x: at(r, 9), y: y + 5, rx: 2.4, rz: 2.6 }],
  zone: (y, r) => [{ k: 'zone', x: (r() < 0.5 ? -1 : 1) * (5 + r() * 5), y }],
  // combinations
  gate: (y, r) => [...PATTERNS.walls(y, r), { k: 'backer', x: at(r, 5), y: y + 9 }],
  leap: (y, r) => [...row(y, r, 1), { k: 'diver', x: at(r, 4), y: y + 9 }],
  bodyguard: (y, r) => [{ k: 'big', x: at(r, 2), y }, { k: 'missile', x: at(r, 6), y: y + 8, wake: 25 }],
};

// Ten levels, three waves each. New ideas arrive one at a time, then combine.
export const LEVELS = [
  { name: 'First steps', blurb: 'Slow defenders and a dry field. Learn to juke.', look: 'day', foe: 'violet', skill: 0.6, team: 0, venue: 'town',
    waves: ['solo solo', 'solo cones solo', 'pair cones solo'], tips: ['juke', 'sprint', 'showboat'] },
  { name: 'Leap day', blurb: 'Hurdles, and defenders who dive at your ankles.', look: 'day', foe: 'teal', skill: 0.66, team: 0, venue: 'town',
    waves: ['hurdles solo diver', 'fence solo diver', 'zone fence diver solo'], tips: ['jump', 'dive', 'zone'] },
  { name: 'Heavyweights', blurb: 'Linemen who are too big to run through. Usually.', look: 'dusk', foe: 'blue', skill: 0.72, team: 0, venue: 'town',
    waves: ['big solo', 'big hurdles bigs', 'solo bigs coolers diver'], tips: ['spin', 'slide', 'truck'] },
  { name: 'Bumper course', blurb: 'Walls, benches and tackle dummies in the way.', look: 'day', foe: 'violet', skill: 0.78, team: 0.3, venue: 'bowl',
    waves: ['walls solo benches diver', 'dummies pair coolers solo', 'gate leap benches big'], tips: ['walls', 'turn', 'wind'] },
  { name: 'Friday lights', blurb: 'Night game. Heat-seeking safeties join in.', look: 'night', foe: 'teal', skill: 0.84, team: 0.45, venue: 'town',
    waves: ['missile pair zone solo', 'pair missile hurdles diver', 'bodyguard dummies missile divers'], tips: ['missile', 'team', null] },
  { name: 'Mud bowl', blurb: 'Driving rain. Every cut slides.', look: 'rain', foe: 'blue', skill: 0.86, team: 0.5, venue: 'bowl', grip: 0.55,
    waves: ['mud solo diver pair', 'mud bigs hurdles missile', 'pair mud leap bodyguard'], tips: ['mud', null, null] },
  { name: 'Demolition', blurb: 'More obstacles than grass.', look: 'dusk', foe: 'violet', skill: 0.88, team: 0.6, venue: 'bowl',
    waves: ['sleds pair fence missile', 'gate dummies divers leap', 'sleds bodyguard fence divers dummies pair'], tips: [] },
  { name: 'Whiteout', blurb: 'Snow, poor footing and fresh legs.', look: 'snow', foe: 'blue', skill: 0.96, team: 0.65, venue: 'bowl', grip: 0.68,
    waves: ['pair missile divers zone bigs', 'line divers coolers bodyguard pair', 'trio hurdles blitz diver'], tips: [] },
  { name: 'Rivalry week', blurb: 'They have watched the film. They know you.', look: 'dome', foe: 'teal', skill: 0.95, team: 0.7, venue: 'dome',
    waves: ['line missile divers sleds trio', 'trio blitz divers bigs', 'gate blitz leap trio'], tips: [] },
  { name: 'The championship', blurb: 'Everything they have, all at once.', look: 'final', foe: 'gold', skill: 1.02, team: 0.78, venue: 'arena',
    waves: ['line divers blitz fence trio', 'pair blitz divers trio bigs', 'blitz trio line leap bodyguard divers'], tips: [] },
];
export const WAVES = 3;

export function layout(names, seed) {
  const r = rng(seed), out = [], n = names.length;
  names.forEach((name, i) => out.push(...PATTERNS[name](18 + (i * 64) / Math.max(1, n - 1) * (n < 4 ? 0.9 : 1), r)));
  return out.filter((o) => o.y < 97).map((o) => ({ ...o, x: Math.max(-HALF_W + 1.2, Math.min(HALF_W - 1.2, o.x)) }));
}

export function waveSetup(li, wi) {
  const s = LEVELS[li];
  return { items: layout(s.waves[wi].split(' '), 1000 * (li + 1) + 37 * wi), skill: s.skill + wi * 0.02, grip: s.grip ?? 1, look: s.look, venue: s.venue, team: s.team, foe: s.foe, tip: s.tips[wi] || null };
}
// Medal score targets scale with how much there is to beat.
export function medals(li) {
  const n = LEVELS[li].waves.reduce((a, _, i) => a + waveSetup(li, i).items.filter((o) => ['backer', 'diver', 'missile', 'big'].includes(o.k)).length, 0);
  return [5500 + n * 150, 6500 + n * 420, 8000 + n * 800].map((v) => Math.round(v / 500) * 500);
}
