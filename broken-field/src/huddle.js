// Defenders who talk to each other. Now and then two men ahead of the runner agree a plan:
//   trap      one takes the inside and herds him at the touchline, where the other is waiting
//   high-low  one goes at his chest and the other at his ankles, half a second apart
// The plan is called out loud, and the second man always arrives late enough to be answered.
// Behind the runner they spread out instead of queueing up.
const GAP = 6.8; // metres between the two in a high-low: about half a second at the speed they meet

const up = (w, d) => !d.body.limp && !d.judged && w.ahead(d) > 0.5;
export function huddle(w, dt) {
  const p = w.player, P = w.play; w.huddleT -= dt;
  if (P) {
    P.t += dt; const { a, b } = P;
    if (P.kind === 'trap' ? !up(w, a) || a.st === 'dive' || w.ahead(b) < 8.5 : !up(w, a) || a.st === 'dive' || a.st === 'wrap') P.sprung = true; // his turn
    if (P.t > 7 || w.state !== 'live' || !up(w, b) || (P.sprung && b.st !== 'chase')) { a.role = b.role = null; w.play = null; w.huddleT = 1.2; }
  }
  if (w.huddleT > 0 || w.state !== 'live' || p.body.limp) return;
  w.huddleT = 0.25;
  let k = 0; for (const d of w.defenders.filter((d) => d.hunting).sort((m, n) => w.ahead(n) - w.ahead(m))) d.lane = [0, 1.7, -1.7][k++ % 3];
  if (w.play || !w.team) return;
  const free = w.defenders.filter((d) => (d.st === 'wait' || d.st === 'chase') && (d.kind === 'backer' || d.kind === 'diver') && !d.body.limp && !d.asked && w.ahead(d) > 7 && w.ahead(d) < 34).sort((m, n) => w.ahead(m) - w.ahead(n));
  const [a, b] = free; if (!b || w.ahead(a) > 21 || w.ahead(b) - w.ahead(a) > 15) return;
  a.asked = b.asked = true; if (Math.random() > w.team) return; // some pairs never look at each other
  const side = Math.abs(p.x) > 2.5 ? Math.sign(p.x) : Math.sign(b.x - a.x) || 1, low = b.kind === 'diver' || a.kind === 'diver' || Math.random() < 0.45;
  w.play = { kind: low ? 'highlow' : 'trap', a, b, side, t: 0, sprung: false, z: Math.min(a.z, b.z) - 3 };
  a.role = 'first'; b.role = 'second'; a.mate = b; b.mate = a; a.pointT = 0.9; for (const d of [a, b]) if (d.st === 'wait') d.st = 'chase';
  if (low && a.kind !== 'diver') b.T = w.low(b); w.emit('call', { play: w.play.kind, side, d: a }); // one of each: if the first dives low, the second stays high
}

// Where a man with a job to do should be heading, relative to himself; null when he should just get his man.
export function station(w, d) {
  const P = w.play, p = w.player; if (!P || !d.role) return null;
  if (d === P.a) return P.kind === 'trap' ? { x: p.x + p.vx * 0.5 - P.side * 1.7 - d.x, z: p.z + p.vz * 0.5 - d.z } : null;
  if (P.sprung) return null;
  const x = P.kind === 'trap' ? P.side * Math.min(P.side * w.verge(P.side, P.z) - 2.6, (w.route ? P.side * p.x : Math.abs(p.x)) + 4.5) : p.x + p.vx * 0.6, z = P.kind === 'trap' ? Math.min(P.z, p.z - 10) : Math.min(P.a.z, p.z) - GAP;
  return { x: x - d.x, z: z - d.z, hold: true };
}
