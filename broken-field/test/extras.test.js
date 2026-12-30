// Cutting it fine, defenders who work together, the locker room, celebrations, dirt and replays.
import test from 'node:test'; import assert from 'node:assert/strict';
import { World, JUKES } from '../src/world.js'; import { J } from '../src/body.js'; import { botInput } from '../tools/bot.mjs'; import { PARTY } from '../src/poses.js'; import { Tape } from '../src/snapshot.js';
import { Replay, SHOTS } from '../src/replay.js'; import { KITS, HELMETS, PARTIES, MOVES, SHELVES, dress, moveset, partyFor, earned, nextUp } from '../src/locker.js'; import { LEVELS } from '../src/levels.js';
const over = (w) => ['down', 'oob', 'td'].includes(w.state);

// Run straight at one man and answer him `T` seconds before he arrives.
const late = (kind, act, T) => {
  const w = new World({ items: [{ k: kind, x: 0.1, y: 16 }] }), d = w.defenders[0], ev = []; w.step({ go: true, steer: 0 }); let did = 0;
  while (w.t < 6 && w.state === 'live' && !(did && w.t - did > 1.4)) { const c = d.st === 'commit' || d.st === 'dive' ? w.contact(d) : 9, go = !did && c < T; w.step({ steer: 0, act: go ? act : null }); if (go) did = w.t; ev.push(...w.events); w.events.length = 0; }
  return { w, ev, safe: w.state === 'live' && !w.player.body.limp };
};
test('leaving it to the last moment pays more than moving early', () => {
  let fine = 0, early = 0; for (let i = 0; i < 12; i++) {
    const a = late('backer', 'left', 0.24); assert.ok(a.safe, 'a quarter of a second is still enough'); if (a.ev.some((e) => e.type === 'nick') && a.ev.some((e) => e.type === 'evade' && e.fine)) fine++;
    const b = late('backer', 'left', 0.4); if (b.ev.some((e) => e.type === 'nick')) early++;
  }
  assert.ok(fine >= 11, `counted ${fine}/12`); assert.ok(early <= 1, `${early}/12 early moves counted as late`);
});
test('defenders agree a play, and the second man always comes late enough to answer', () => {
  const seen = { trap: 0, highlow: 0 }; let through = 0, n = 0;
  for (let k = 0; k < 60; k++) {
    const w = new World({ team: 1, skill: 1, items: [{ k: 'backer', x: k % 5 - 2, y: 20 }, { k: k % 2 ? 'diver' : 'backer', x: k % 7 - 3, y: 26 }] }), mem = {}; let P = null, ta = 0, tb = 0;
    while (w.t < 9 && !over(w)) { w.step(botInput(w, mem)); for (const e of w.events) { if (e.type === 'call') { P = w.play; seen[e.play]++; } if (P && e.type === 'launch' && !e.d.rear) { if (e.d === P.a) ta ||= w.t; if (e.d === P.b) tb ||= w.t; } } w.events.length = 0; }
    if (!P) continue; n++; if (w.state !== 'down') through++; if (P.kind === 'highlow' && ta && tb) assert.ok(tb - ta > 0.3, `both at once: ${(tb - ta).toFixed(2)} s apart`);
  }
  assert.ok(seen.trap > 5 && seen.highlow > 20, JSON.stringify(seen)); assert.ok(through / n > 0.75, `the bot got through ${through}/${n}`);
});
test('men on their own never call a play, and early levels have none', () => {
  const w = new World({ team: 1, items: [{ k: 'backer', x: 0, y: 20 }] }); while (w.t < 5 && !over(w)) { w.step({ go: true, steer: 0 }); assert.ok(!w.events.some((e) => e.type === 'call')); w.events.length = 0; }
  assert.deepEqual(LEVELS.slice(0, 3).map((l) => l.team || 0), [0, 0, 0]); assert.equal(LEVELS[24].team || 0, 0); assert.ok(LEVELS[99].team > LEVELS[89].team && LEVELS[89].team > LEVELS[39].team);
});
test('every medal shelf fills up in order and nothing locked can be worn', () => {
  for (const l of Object.values(SHELVES)) { assert.equal(l[0].need, 0); for (let i = 1; i < l.length; i++) assert.ok(l[i].need >= l[i - 1].need); assert.ok(l.at(-1).need <= LEVELS.length * 3); assert.equal(new Set(l.map((o) => o.id)).size, l.length); }
  for (const m of MOVES) if (m.id !== 'spin') assert.ok(JUKES[m.id] || JUKES.includes?.(m.id), `no such juke: ${m.id}`); for (const p of PARTIES) assert.ok(PARTY[p.id], `no such celebration: ${p.id}`);
  assert.equal(dress({ kit: 'gold' }, 209).jersey, dress({}, 0).jersey); assert.equal(dress({ kit: 'gold' }, 210).jersey, KITS.at(-1).kit.jersey); assert.equal(dress({ helmet: 'star' }, 0).decal, HELMETS[0].decal);
  assert.equal(moveset({}, 0).length, 5); assert.equal(moveset({}, 300).length, MOVES.length); assert.ok(!moveset({ off: ['spin'] }, 0).includes('spin')); assert.ok(moveset({ off: MOVES.map((m) => m.id) }, 300).length >= 2);
  assert.equal(partyFor({ party: 'flip' }, 0), 'arms'); assert.equal(partyFor({ party: 'flip' }, 132), 'flip'); for (let r = 0; r < 1; r += 0.09) assert.ok(PARTIES.find((p) => p.id === partyFor({}, 20, r)).need <= 20);
  const all = Object.values(SHELVES).flat().filter((o) => o.need).length; let got = 0; for (let n = 0; n < 300; n++) got += earned(n, n + 1).length; assert.equal(got, all); assert.equal(nextUp(300), undefined); assert.equal(nextUp(0).need, 2);
});
test('every celebration keeps him in one piece and ends with him on his feet', () => {
  for (const id of Object.keys(PARTY)) {
    const w = new World({ party: id, items: [] }); w.step({ go: true, steer: 0 }); w.player.z = -89; let low = 9, high = 0; const X = w.player.body.x;
    while (w.t < 12 && !(w.state === 'td' && w.stateT > 3.3)) { w.step({ steer: 0 }); w.events.length = 0; if (w.state === 'td') { const y = X[J.PELVIS * 3 + 1]; low = Math.min(low, y); high = Math.max(high, y); } }
    assert.equal(w.state, 'td', id); assert.ok(!w.player.body.limp, `${id}: fell over`); assert.ok(X.every(Number.isFinite)); assert.ok(low > 0.3 && high < 2.4, `${id}: hips between ${low.toFixed(2)} and ${high.toFixed(2)} m`); if (id === 'flip') assert.ok(high > 1.25, `flip only reached ${high.toFixed(2)} m`);
  }
});
test('dirt comes from the ground, sticks to the part that touched it, and is worse in the wet', () => {
  const slide = (look) => { const w = new World({ look, items: [] }); w.step({ go: true, steer: 0 }); while (w.t < 3) w.step({ steer: 0, act: w.t > 1 && !w.did ? (w.did = true, 'slide') : null }); return [...w.player.grime]; };
  const dry = slide('day'), wet = slide('rain'), none = (() => { const w = new World({ items: [] }); w.step({ go: true, steer: 0 }); while (w.t < 3) w.step({ steer: 0 }); return [...w.player.grime]; })();
  assert.ok(dry[2] + dry[3] > 0.05, `legs ${dry.map((v) => v.toFixed(2))}`); assert.ok(dry[4] === 0, 'nothing on the helmet from a slide'); assert.ok(wet[2] + wet[3] > dry[2] + dry[3], 'wetter is dirtier'); assert.equal(none[0] + none[1] + none[2] + none[4], 0);
  const w = new World({ grime: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], items: [] }); assert.deepEqual([...w.player.grime].map((v) => +v.toFixed(1)), [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]);
});
test('a stumble with a hand down is saved, and he is still running', () => {
  const w = new World({ items: [] }), ev = []; w.step({ go: true, steer: 0 }); while (w.t < 3) { w.step({ steer: 0 }); if (w.t > 1 && !w.did) { w.did = true; w.player.trip = { t: 0 }; } ev.push(...w.events.map((e) => e.type)); w.events.length = 0; }
  assert.ok(ev.includes('handDown') && ev.includes('saved')); assert.equal(w.state, 'live'); assert.ok(w.player.speed > 6);
});
test('replays cover the hit from several cameras, end, and never lose sight or go underground', () => {
  for (const kind of ['tackle', 'td']) {
    const w = new World({ items: kind === 'td' ? [] : [{ k: 'missile', x: 0, y: 14 }] }), T = new Tape(w, 9); w.step({ go: true, steer: 0 }); if (kind === 'td') w.player.z = -70; let hit = 0; for (let i = 0; i < 1500 && !(hit && w.t > hit + 2.8); i++) { w.step({ steer: 0 }); w.events.length = 0; if (over(w)) hit ||= w.t; if (i % 2) T.push(w); }
    assert.ok(hit, kind); const seen = new Set();
    for (let go = 0; go < 14; go++) {
      const R = new Replay(T, 1 + w.defenders.length, T.length - 2.8, { by: kind === 'td' ? 0 : 1, td: kind === 'td' }); assert.ok(R.length > 3 && R.length < 14, `${R.length.toFixed(1)} s long`); R.frame = new Float32Array(T.size); let s = 0;
      const vec = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }), v = { camPos: vec(), camAt: vec(), cam: { fov: 50 }, portrait: true, roll: 0 };
      do { T.read(R.t, R.frame); R.camera(v, 1 / 60); seen.add(R.shot); for (const q of [v.camPos, v.camAt]) for (const c of 'xyz') assert.ok(Number.isFinite(q[c]), R.shot); assert.ok(v.camPos.y > 0.1, `${R.shot} at ${v.camPos.y.toFixed(2)} m`); s += 1 / 60; } while (R.step(1 / 60) !== null && s < 20); assert.ok(s < 15, 'it never ended'); assert.ok(R.i >= R.passes.length, 'every angle was shown');
    }
    assert.ok(seen.size >= 4, [...seen].join()); for (const k of seen) assert.ok(SHOTS[k]);
  }
});
