// Fills the plan in: tries line-ups in the simulator until every level is about as hard as tools/plan.mjs says, then writes src/campaign.js.
//   node tools/campaign.mjs blank                 a stand-in campaign, so that the game loads
//   node tools/campaign.mjs sample <file> <secs>  play random drives, to learn what makes one hard   (run a few at once)
//   node tools/campaign.mjs build <chapters 0-9, with commas> <file,file,…> <out>   choose the drives of some chapters
//   node tools/campaign.mjs join <out,out,…> [checked,checked,…]      write src/campaign.js, with medals from what was scored in the check
//   node tools/campaign.mjs check <every 4th from> <tries> <checked> [levels from 0]  play what is in src/campaign.js: how hard is each level really, and what does it pay?
//   node tools/campaign.mjs redo <all,all,…> <checked,checked,…> <file,file,…> <part 0-3> <out>   choose again where the check was well off
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { PLAN, FINAL, prize, men, shaped, target, skill, team, GRIP, roomy, paid } from './plan.mjs';
const [, , job, ...A] = process.argv, OUT = fileURLToPath(new URL('../src/campaign.js', import.meta.url)), q = (s) => (s === null ? 'null' : typeof s === 'number' ? String(s) : Array.isArray(s) ? '[' + s.map(q).join(', ') + ']' : "'" + s.replace(/'/g, "\\'") + "'");
const flat = PLAN.flatMap((c, ci) => c.levels.map((l, k) => ({ ...l, ci, li: ci * 10 + k }))), GOLD = 'bend';
const level = (l, d = {}) => ({ name: l.name, blurb: l.blurb, look: l.look, venue: l.venue, foe: l.foe, skill: skill(l.li), team: team(l.li), ...(GRIP[l.look] ? { grip: +(GRIP[l.look] + 0.2 * (1 - l.li / 99)).toFixed(2) } : {}), drive: d.drive || FINAL[l.li] || 'solo solo', route: d.route || 'open', panels: paid(l.li), room: roomy(l.li, l.look), ...(l.tip ? { tip: l.tip } : {}), medals: d.medals || [2000, 3000, 4500] });
function write(L) {
  writeFileSync(OUT, `// Written by tools/campaign.mjs from the plan in tools/plan.mjs. Change those and run it again rather than editing this.\n// Ten chapters of ten levels, one drive each. drive: patterns from levels.js, down the field. route: a shape from routes.js.\nexport const CHAPTERS = [\n${PLAN.map((c) => `  { name: ${q(c.name)}, blurb: ${q(c.blurb)} },`).join('\n')}\n];\nexport const LEVELS = [\n${L.map((l, i) => `${i % 10 ? '' : `  // ${PLAN[i / 10].name}\n`}  { ${Object.entries(l).map(([k, v]) => `${k}: ${q(v)}`).join(', ')} },`).join('\n')}\n];\n`);
}
if (job === 'blank') { write(flat.map((l) => level(l))); process.exit(); }
const all = (list) => Object.assign({}, ...list.split(',').map((f) => JSON.parse(readFileSync(f)))), r250 = (v) => Math.round(v / 250) * 250;
if (job === 'join') { const D = all(A[0]), C = A[1] ? all(A[1]) : {}; for (const [li, c] of Object.entries(C)) D[li].medals = prize(+li, c.pts).map(r250); write(flat.map((l) => level(l, D[l.li]))); process.exit(); }

const { LEVELS, levelSetup } = await import('../src/levels.js'), { playWave } = await import('./bot.mjs'), { spans } = await import('../src/routes.js');
const pick = (o) => { const E = Object.entries(o); let t = Math.random() * E.reduce((a, e) => a + e[1], 0); for (const [k, w] of E) if ((t -= w) <= 0) return k; return E[0][0]; };
// What the simulator is likely to make of a drive, from how many of what stand where.
function traits(s, li) {
  const n = (...k) => s.items.filter((o) => k.includes(o.k)).length, tight = []; for (let y = 15; y < 95; y += 4) { const S = spans(s.route, y).map(([a, b]) => b - a); tight.push(Math.max(...S) / 27.4); }
  const men = n('backer') + n('diver') + n('missile') + n('big'), wide = tight.reduce((a, b) => a + b, 0) / tight.length;
  return [1, s.skill - 0.8, (s.skill - 0.8) * men / 6, 1 - s.grip, (1 - s.grip) * men / 6, (s.team || 0), n('backer') / 6, n('diver') / 6, n('missile') / 6, n('big') / 6, n('hurdle') / 20, n('wall') / 5, n('dummy') / 6, n('sled') / 2, n('mud') / 3, n('bench', 'cooler') / 6, 1 - wide, 1 - Math.min(...tight), (1 - wide) * men / 6, men * men / 60];
}
const tally = {}, stale = (ci, names) => { const mix = PLAN[ci].mix, sum = Object.values(mix).reduce((a, b) => a + b, 0), P = names.split(' '); return 0.06 * P.reduce((a, p) => a + Math.max(0, (tally[p] || 0) - 1 - (tally.all || 0) * mix[p] / sum), 0) / P.length * 2; }; // nothing used much more than the plan says
const sure = (z) => 1 / (1 + Math.exp(-z)), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
function learn(rows) { const k = rows[0].x.length, w = new Array(k).fill(0); let step = 0.6; for (let it = 0; it < 4000; it++) { const g = new Array(k).fill(0); let N = 0; for (const r of rows) { const e = r.w - r.n * sure(dot(r.x, w)); N += r.n; for (let i = 0; i < k; i++) g[i] += e * r.x[i]; } for (let i = 0; i < k; i++) w[i] += step * (g[i] / N - 0.0004 * w[i]); if (it === 2500) step = 0.3; } return w; }
function draw(l) { // one way this level could go
  const c = PLAN[l.ci], n = Math.max(2, Math.min(7, Math.round(2.3 + l.li / 99 * 4 + (Math.random() - 0.5) * 2.2))), names = [], shape = l.must.find((m) => m[0] === '@')?.slice(1), sign = l.must.find((m) => m[0] !== '@');
  while (names.length < n) { const p = pick(c.mix); if (p !== names.at(-1)) names.push(p); } if (sign && !names.includes(sign)) names[Math.floor(Math.random() * n)] = sign;
  const red = shaped(l.li), some = { ...c.shapes }; delete some.open; const r = shape || (red === null ? pick(c.shapes) : red && Object.keys(some).length ? pick(some) : 'open'); return { drive: names.join(' '), route: r };
}
const set = (li, d) => { LEVELS[li].drive = d.drive; LEVELS[li].route = d.route; return levelSetup(li); };
const play = (s, n) => { let w = 0, pts = 0; for (let i = 0; i < n; i++) { const r = playWave(s); if (r.w.state === 'td') { w++; pts += r.w.score; } } return { n, w, pts }; };
if (job === 'sample') { const t0 = Date.now(); while (Date.now() - t0 < A[1] * 1000) { const l = flat[Math.floor(Math.random() * 100)], s = set(l.li, draw(l)), r = play(s, 5); appendFileSync(A[0], JSON.stringify({ x: traits(s, l.li), n: r.n, w: r.w }) + '\n'); } process.exit(); }
if (job === 'fit') { const rows = A[0].split(',').flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((r) => JSON.parse(r))), w = learn(rows); console.log(rows.length, 'drives', w.map((v) => v.toFixed(2)).join(' ')); const bins = {}; for (const r of rows) { const b = Math.min(9, Math.floor(sure(dot(r.x, w)) * 10)); (bins[b] ||= [0, 0]); bins[b][0] += r.w; bins[b][1] += r.n; } console.log(Object.entries(bins).map(([b, [a, n]]) => `${b}0%: ${Math.round(100 * a / n)}% of ${n}`).join('  ')); process.exit(); }
if (job === 'check') { const D = {}; const some = A[3]?.split(',').map(Number); for (let li = +A[0]; li < 100; li += 4) { if (some && !some.includes(li)) continue; const r = play(levelSetup(li), +A[1]); D[li] = { rate: +(r.w / r.n).toFixed(2), pts: Math.round(r.pts / Math.max(1, r.w)) }; writeFileSync(A[2], JSON.stringify(D)); } process.exit(); }
if (job === 'build' || job === 'redo') {
  const redo = job === 'redo', old = redo ? all(A[0]) : {}, seen = redo ? all(A[1]) : {}, files = A[redo ? 2 : 1].split(','), dest = A[redo ? 4 : 2], w = learn(files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((r) => JSON.parse(r)))), D = {}, used = new Set(Object.values(old).map((d) => d.drive));
  const wrong = (li) => !FINAL[li] && (target(li) - seen[li].rate > 0.09 || seen[li].rate - target(li) > (li < 20 ? 0.16 : 0.11)); // a nasty surprise matters more than an easy ride
  let before = null; for (const l of flat.filter((v) => (redo ? v.li % 4 === +A[3] && wrong(v.li) : A[0].split(',').includes(String(v.ci))))) {
    const want = target(l.li), fixed = FINAL[l.li], C = []; let best = null; if (l.li % 10 === 0) before = null;
    for (let i = 0; i < 700 && C.length < 260 && !fixed; i++) { const d = draw(l); if (used.has(d.drive) || (before && i < 400 && (before.drive.split(' ')[0] === d.drive.split(' ')[0] || (d.route !== 'open' && before.route === d.route)))) continue; const s = set(l.li, d); if (s.items.filter((o) => ['backer', 'diver', 'missile', 'big'].includes(o.k)).length < men(l.li, d.route !== 'open')) continue; const x = traits(s, l.li); C.push({ ...d, s, z: Math.abs(sure(dot(x, w)) - want) + Math.random() * 0.04 + stale(l.ci, d.drive) }); }
    if (fixed) { const d = { drive: fixed, route: l.li ? GOLD : 'open' }; C.push({ ...d, s: set(l.li, d), z: 0 }); }
    C.sort((a, b) => a.z - b.z);
    for (const c of C.slice(0, 10)) {
      const r = play(c.s, 12); for (const [more, near] of [[18, 0.27], [50, 0.14]]) if (Math.abs(r.w / r.n - want) < near || fixed) { const m = play(c.s, more); r.n += more; r.w += m.w; r.pts += m.pts; } // give up early on the ones that are nowhere near
      const off = Math.abs(r.w / r.n - want) + (r.n < 80 ? 0.1 : 0); if (!r.w || off >= (best?.off ?? 9)) continue; if (l.li > 1 && [0, 1, 2].some(() => playWave(c.s, { bot: false }).w.state === 'td')) continue; // no good if he can run straight through it
      best = { ...c, ...r, off }; if (off < 0.06) break;
    }
    best ||= { ...C[0], ...play(C[0].s, 40), off: 9 }; used.add(best.drive); before = best; for (const p of best.drive.split(' ')) { tally[p] = (tally[p] || 0) + 1; tally.all = (tally.all || 0) + 1; }
    const P = best.pts / Math.max(1, best.w); D[l.li] = { drive: best.drive, route: best.route, rate: +(best.w / best.n).toFixed(2), pts: Math.round(P), medals: prize(l.li, P).map(r250) }; writeFileSync(dest, JSON.stringify(D)); console.log(`L${l.li + 1} ${l.name}: ${Math.round(100 * best.w / best.n)}/${Math.round(want * 100)}  ${best.drive}  [${best.route}] ${Math.round(P)}`);
  }
}
