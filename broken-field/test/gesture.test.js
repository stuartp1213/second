// Thumbs are not rulers: every shape is tried at many sizes, speeds, angles and wobbles.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Swipe } from '../src/gesture.js';
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7), jig = (n) => (rnd() - 0.5) * 2 * n;
// path(u) for u 0..1 gives [x, y]; sampled like a screen, with noise. Returns every answer given and when.
const draw = (path, ms, { hz = 120, noise = 0.6, lift = true, free = false } = {}) => { const s = new Swipe(0, ...path(0), free), out = []; const dt = 1000 / hz; let t = 0; for (t = dt; t <= ms + 0.01; t += dt) { const [x, y] = path(t / ms), r = s.add(t, x + jig(noise), y + jig(noise)); if (r) out.push({ ...r, t }); } if (lift) { const r = s.end(); if (r) out.push({ ...r, t }); } return out; };
const line = (a, len, sag = 0) => (u) => { const k = sag * 4 * u * (1 - u); return [200 + Math.cos(a) * len * u - Math.sin(a) * k, 500 + Math.sin(a) * len * u + Math.cos(a) * k]; };
const arc = (r, from, sweep) => (u) => [200 + r * Math.cos(from + sweep * u), 500 + r * Math.sin(from + sweep * u)];
const D = Math.PI / 180, last = (o) => o.map((r) => r.act).join('>');

test('straight flicks give the four moves, once, however sloppy', () => {
  let n = 0, wrong = [], late = 0; for (const [act, a] of [['right', 0], ['slide', 90], ['left', 180], ['jump', -90]]) for (const len of [55, 80, 120, 200]) for (const ms of [60, 90, 130]) for (const hz of [60, 120, 240]) for (let k = 0; k < 6; k++) {
    if (len / ms < 0.5) continue; const o = draw(line((a + jig(24)) * D, len, jig(len * 0.05)), ms, { hz }); n++; if (last(o) !== act) wrong.push(`${act} ${len}px ${ms}ms ${hz}Hz: ${last(o)}`); else late = Math.max(late, o[0].t);
  }
  assert.ok(wrong.length <= n * 0.01, `${wrong.length}/${n} wrong: ${wrong.slice(0, 5).join('; ')}`); assert.ok(late <= 140, `slowest call ${late} ms`);
});
test('a sideways flick that curls up or down at the end is still a juke that way, and only one', () => {
  let n = 0; const wrong = []; for (const r of [60, 80, 105]) for (const [from, cw, act] of [[90, -1, 'right'], [90, 1, 'left'], [-90, 1, 'right'], [-90, -1, 'left']]) for (const sweep of [60, 90, 130]) for (const speed of [0.7, 1.2, 1.8]) for (let k = 0; k < 6; k++) {
    const o = draw(arc(r, (from + jig(8)) * D, sweep * D * cw), r * sweep * D / speed); n++; if (last(o) !== act) wrong.push(`r${r} ${sweep}° at ${speed}: ${last(o)} for ${act}`);
  }
  assert.ok(n > 600); assert.ok(wrong.length <= n * 0.01, `${wrong.length}/${n} wrong: ${wrong.slice(0, 6).join('; ')}`);
});
test('slow drags, resting and trembling thumbs do nothing', () => {
  assert.equal(draw(line(0, 60), 320).length, 0); assert.equal(draw(arc(60, 0, 2), 700).length, 0); assert.equal(draw(() => [200, 500], 900, { noise: 1.2 }).length, 0);
});
test('out and back is one move; two flicks with a pause are two', () => {
  assert.equal(last(draw((u) => [200 + 95 * Math.min(1, 4 * Math.min(u, 1 - u)), 500], 360, { noise: 0.4 })), 'right');
  const seq = (u) => { const t = u * 700; return t < 90 ? [200 + t, 500] : t < 560 ? [290, 500] : [290, 500 - (t - 560)]; }; assert.equal(last(draw(seq, 700, { noise: 0.3 })), 'right>jump');
  const s = new Swipe(0, 200, 560); let got = []; for (const [t, x, y] of [[80, 280, 560], [410, 280, 560]]) { for (let i = 1; i <= 10; i++) got.push(s.add(t - 80 + i * 8, 200 + (x - 200) * (t > 90 ? 1 : i / 10), y)); } for (let i = 1; i <= 10; i++) got.push(s.add(410 + i * 8, 280, 560 - i * 8)); got.push(s.end()); assert.equal(got.filter(Boolean).map((r) => r.act).join('>'), 'right>jump', 'a screen that goes quiet while the thumb rests');
  for (const [a, b] of [[90, 110], [70, 60], [120, 200]]) assert.equal(last(draw((u) => { const t = u * (a + b); return [200 + 90 * (t < a ? t / a : 1 - (t - a) / b), 560 + 2 * u]; }, a + b, { noise: 0.8 })), 'right', `out ${a} ms, back ${b} ms`);
});
// The curve a player drew on a screenshot to show the swipe he wanted: along the bottom, then up the far side.
const HOOK = [[0, 0], [18, 10], [38, 19], [69, 21], [105, 17], [132, 11], [158, 1], [185, -16], [207, -45], [222, -76], [225, -100], [225, -140], [222, -192]];
const hook = (size, flip, ease) => { const seg = HOOK.slice(1).map((p, i) => Math.hypot(p[0] - HOOK[i][0], p[1] - HOOK[i][1])), L = seg.reduce((a, b) => a + b); return (u) => { let d = (ease ? u * u * (3 - 2 * u) : u) * L, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const f = Math.min(1, d / seg[i]), at = (k) => HOOK[i][k] + (HOOK[i + 1][k] - HOOK[i][k]) * f; return [200 + flip * at(0) * size, 560 + at(1) * size]; }; };
test('that hook is a move to the side, once, at any pace a thumb would use', () => {
  for (const [free, paces, sizes] of [[true, [150, 300, 500, 800], [0.5, 0.75, 1, 1.25]], [false, [150, 300, 450], [0.75, 1, 1.25]]]) { let n = 0; const wrong = [];
    for (const ms of paces) for (const size of sizes) for (const flip of [1, -1]) for (const ease of [false, true]) for (const hz of [60, 120, 240]) { const o = draw(hook(size, flip, ease), ms, { hz, free }), e = o[o.length - 1]; n++; if (e?.act !== (flip > 0 ? 'right' : 'left') || o.length > 1) wrong.push(`${ms} ms x${size}: ${last(o) || 'nothing'}`); }
    assert.ok(wrong.length <= n * 0.01, `${wrong.length}/${n} wrong (${free ? 'tilt' : 'stick'}): ${wrong.slice(0, 6).join('; ')}`); }
});
test('where the thumb does nothing else, an unhurried swipe counts too', () => { for (const ms of [150, 250, 350]) for (const [act, a] of [['right', 0], ['slide', 90], ['left', 180], ['jump', -90]]) assert.equal(last(draw(line(a * D, 110), ms, { free: true })), act, `${ms} ms ${act}`); });
test('a flick that ends with the thumb resting still counts', () => { for (const len of [50, 70, 85]) { const s = new Swipe(0, 200, 560, true); let r = null; for (let t = 8; t <= 80; t += 8) r ||= s.add(t, 200 + len * t / 80, 560); r ||= s.settle(); assert.equal(r?.act, 'right', `${len} px`); assert.equal(s.settle(), null); } });

test('at the sides only up and down count, arcs included, and a sideways slide does not spoil the swipe after it', () => {
  const go = (path, ms) => { const w = new Swipe(0, ...path(0), true, true), out = []; for (let t = 8; t <= ms; t += 8) { const r = w.add(t, ...path(t / ms)); if (r) out.push(r.act); } const e = w.end(); if (e) out.push(e.act); return out.join('>'); };
  for (const len of [60, 90, 150]) for (const ms of [70, 110, 180]) for (const lean of [-42, -20, 0, 20, 42]) { const a = lean * D; assert.equal(go((u) => [100 + Math.sin(a) * len * u, 400 - Math.cos(a) * len * u], ms), 'jump'); assert.equal(go((u) => [100 + Math.sin(a) * len * u, 200 + Math.cos(a) * len * u], ms), 'slide'); }
  for (const d of [-1, 1]) assert.equal(go((u) => [300 + d * 140 * u, 300 + 8 * u], 120), '');
  assert.equal(go((u) => (u < 0.5 ? [100 + 160 * u, 400] : [180, 400 - 220 * (u - 0.5)]), 240), 'jump');
});
