// Thumbs are not rulers: every shape is tried at many sizes, speeds, angles and wobbles.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Swipe } from '../src/gesture.js';
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7), jig = (n) => (rnd() - 0.5) * 2 * n;
// path(u) for u 0..1 gives [x, y]; sampled like a screen, with noise. Returns every answer given and when.
const draw = (path, ms, { hz = 120, noise = 0.6, lift = true } = {}) => { const s = new Swipe(0, ...path(0)), out = []; const dt = 1000 / hz; let t = 0; for (t = dt; t <= ms + 0.01; t += dt) { const [x, y] = path(t / ms), r = s.add(t, x + jig(noise), y + jig(noise)); if (r) out.push({ ...r, t }); } if (lift) { const r = s.end(); if (r) out.push({ ...r, t }); } return out; };
const line = (a, len, sag = 0) => (u) => { const k = sag * 4 * u * (1 - u); return [200 + Math.cos(a) * len * u - Math.sin(a) * k, 500 + Math.sin(a) * len * u + Math.cos(a) * k]; };
const arc = (r, from, sweep) => (u) => [200 + r * Math.cos(from + sweep * u), 500 + r * Math.sin(from + sweep * u)];
const D = Math.PI / 180, last = (o) => o.map((r) => r.act).join('>');

test('straight flicks give the four moves, once, however sloppy', () => {
  let n = 0, wrong = [], late = 0; for (const [act, a] of [['right', 0], ['slide', 90], ['left', 180], ['jump', -90]]) for (const len of [55, 80, 120, 200]) for (const ms of [60, 90, 130]) for (const hz of [60, 120, 240]) for (let k = 0; k < 6; k++) {
    if (len / ms < 0.5) continue; const o = draw(line((a + jig(24)) * D, len, jig(len * 0.05)), ms, { hz }); n++; if (last(o) !== act) wrong.push(`${act} ${len}px ${ms}ms ${hz}Hz: ${last(o)}`); else late = Math.max(late, o[0].t);
  }
  assert.ok(wrong.length <= n * 0.01, `${wrong.length}/${n} wrong: ${wrong.slice(0, 5).join('; ')}`); assert.ok(late <= 140, `slowest call ${late} ms`);
});
test('curved flicks spin the way they sweep, never anything else at the end', () => {
  let n = 0; const wrong = []; for (const r of [45, 60, 80, 105]) for (const sweep of [85, 120, 160]) for (const [from, dir, cw] of [[180, 1, 1], [0, -1, -1], [135, 1, -1], [45, -1, 1], [200, 1, 1], [-20, -1, -1]]) for (const speed of [0.7, 1.2, 1.8]) for (let k = 0; k < 4; k++) {
    const len = r * sweep * D, a = (from + jig(8)) * D, s = sweep * D * cw, dx = r * (Math.cos(a + s) - Math.cos(a)); if (Math.sign(dx) !== dir || Math.abs(dx) < r * 0.5) continue;
    const o = draw(arc(r, a, s), len / speed); n++; const e = o[o.length - 1]; if (e?.act !== 'spin' || e.dir !== dir || o.length > 2 || (o.length === 2 && !['left', 'right'].includes(o[0].act))) wrong.push(`r${r} ${sweep}° from ${from} at ${speed}: ${o.map((q) => q.act + (q.dir || '')).join('>')}`);
  }
  assert.ok(n > 200, String(n)); assert.ok(wrong.length <= n * 0.03, `${wrong.length}/${n} wrong: ${wrong.slice(0, 6).join('; ')}`);
});
test('slow drags, resting and trembling thumbs do nothing', () => {
  assert.equal(draw(line(0, 60), 320).length, 0); assert.equal(draw(arc(60, 0, 2), 700).length, 0); assert.equal(draw(() => [200, 500], 900, { noise: 1.2 }).length, 0);
});
test('out and back is one move; two flicks with a pause are two', () => {
  assert.equal(last(draw((u) => [200 + 95 * Math.min(1, 4 * Math.min(u, 1 - u)), 500], 360, { noise: 0.4 })), 'right');
  const seq = (u) => { const t = u * 700; return t < 90 ? [200 + t, 500] : t < 560 ? [290, 500] : [290, 500 - (t - 560)]; }; assert.equal(last(draw(seq, 700, { noise: 0.3 })), 'right>jump');
  const s = new Swipe(0, 200, 560); let got = []; for (const [t, x, y] of [[80, 280, 560], [410, 280, 560]]) { for (let i = 1; i <= 10; i++) got.push(s.add(t - 80 + i * 8, 200 + (x - 200) * (t > 90 ? 1 : i / 10), y)); } for (let i = 1; i <= 10; i++) got.push(s.add(410 + i * 8, 280, 560 - i * 8)); assert.equal(got.filter(Boolean).map((r) => r.act).join('>'), 'right>jump', 'a screen that goes quiet while the thumb rests');
  for (const [a, b] of [[90, 110], [70, 60], [120, 200]]) assert.equal(last(draw((u) => { const t = u * (a + b); return [200 + 90 * (t < a ? t / a : 1 - (t - a) / b), 560 + 2 * u]; }, a + b, { noise: 0.8 })), 'right', `out ${a} ms, back ${b} ms`);
});
