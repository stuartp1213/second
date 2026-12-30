// The parts of the picture that can be checked without a screen.
import test from 'node:test'; import assert from 'node:assert/strict'; import { statSync } from 'node:fs';
import { FITS, BONES, BIND, PART, REST } from '../src/rig.js'; import { SUITS, unpack } from '../src/figure.js'; import { PANEL, ME, SKINS, TINTS, EYES, person, stranger, anyone } from '../src/person.js';
import { OUTFITS, dress } from '../src/locker.js'; import { scatter } from '../src/sky.js'; import { noiseData } from '../src/materials.js'; import { LOOKS } from '../src/looks.js'; import { LEVELS } from '../src/levels.js'; import { Body, J, NP } from '../src/body.js';
const unit = (d) => { const l = Math.hypot(...d); return d.map((v) => v / l); };
for (const suit of SUITS) for (const far of [false, true]) test(`the ${suit} player, ${far ? 'far' : 'near'}, is sound`, async () => {
  const d = (await import(`../src/figures/${suit}.js`)).default, g = unpack(far ? d.far : d.near), { position: p, normal: n, info } = g.attributes, bone = g.attributes.bone, weight = g.attributes.weight, parts = new Set(), held = new Set(), hair = new Set(); let top = -9, low = 9;
  for (let i = 0; i < p.count; i++) {
    let w = 0; for (let k = 0; k < weight.itemSize; k++) { w += weight.array[i * weight.itemSize + k]; assert.ok(bone.array[i * bone.itemSize + k] < BONES); } assert.ok(Math.abs(w - 255) <= 2, `weights ${w}`); assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.03);
    const k = info.getX(i); parts.add(k); if (k === PART.GLOVE) held.add(info.getY(i)); if (k === PART.HAIR) hair.add(info.getY(i)); if (k !== PART.HAIR) { top = Math.max(top, p.getY(i)); low = Math.min(low, p.getY(i)); }
  }
  assert.ok(top - low > 1.76 && top - low < 1.98, `stands ${(top - low).toFixed(2)} m`); for (const v of g.index.array) assert.ok(v < p.count); assert.ok(g.index.count / 3 < (far ? 7000 : 34000), `${g.index.count / 3} triangles`);
  for (const k of [PART.BODY, PART.GLOVE, PART.SHOE, PART.FACE, PART.HAIR, ...(suit === 'football' ? [PART.HELMET, PART.MASK, PART.PANTS] : [PART.LEG])]) assert.ok(parts.has(k), `part ${k}`); for (const h of [1, 2, 3]) assert.ok(held.has(h), `hands ${h}`); if (suit === 'soccer') for (let h = 1; h < 8; h++) assert.ok(hair.has(h), `hair ${h}`);
  for (const k of ['n', 'p']) assert.ok(statSync(new URL(`../art/${suit}-${k}.jpg`, import.meta.url)).size > 20000);
});
test('whatever is picked on the looks screen makes a whole person', () => {
  for (const o of PANEL) for (let i = 0; i < (o.swatch || o.list).length; i++) { const q = person({ [o.id]: i }); for (const [k, v] of Object.entries(q)) assert.ok(Array.isArray(v) ? v.every(Number.isFinite) : Number.isFinite(v), `${o.id} ${i}: ${k} ${v}`); }
  assert.deepEqual(person(undefined), person(ME)); assert.deepEqual(person({ skin: 99, hair: 'x', eyes: -1, build: null }), person(ME), 'a damaged save does no harm');
  for (let i = 0; i < 200; i++) { const m = anyone(); for (const o of PANEL) assert.ok((o.swatch || o.list)[m[o.id]] !== undefined, o.id); const s = stranger(i, ['big', 'backer', 'missile', 'diver'][i % 4]); assert.ok(SKINS.includes(s.skin) && TINTS.includes(s.tint) && EYES.includes(s.eyes)); assert.deepEqual(stranger(i, 'backer'), stranger(i, 'backer')); }
});
test('every outfit in the locker room has a body to go with it', () => { for (const o of OUTFITS) { assert.ok(!o.fit || FITS[o.fit] || o.fit === 'classic', o.id); // the first runner is drawn by classic.js
  assert.equal(dress({ outfit: o.id }, 99).fit, o.fit); assert.equal(dress({ outfit: o.id }, o.need - 1).fit, undefined); } assert.equal(new Set(Object.values(FITS).map((f) => f.id)).size, Object.keys(FITS).length); });
test('the joints of the model sit where the physics puts them', () => {
  const b = new Body(); b.pose(new Float64Array(NP), 0, 1, 0, 0); const at = (j) => [0, 1, 2].map((c) => b.target[j * 3 + c]), d = (a, c) => Math.hypot(...a.map((v, i) => v - c[i]));
  for (const [x, y, len] of [[J.SHR, J.ELR, REST.uarm], [J.ELR, J.HAR, REST.farm], [J.HPR, J.KNR, REST.thigh], [J.KNR, J.FTR, REST.shin], [J.CHEST, J.HEAD, BIND[0][1] - BIND[1][1]], [J.SHL, J.SHR, REST.shoulder[0] * 2]]) assert.ok(Math.abs(d(at(x), at(y)) - len) < 0.012, `${x}-${y}`);
});
test('the sky is blue overhead at noon and red round a low sun', () => {
  const noon = unit([-0.4, 0.8, 0.1]), low = unit([-0.3, 0.12, -1]), z = scatter(0, 1, 0, noon), s = scatter(...unit([-0.3, 0.04, -1]), low); assert.ok(z[2] > z[0] * 2, 'blue'); assert.ok(s[0] > s[2] * 2, 'red'); assert.ok([...z, ...s].every((v) => Number.isFinite(v) && v >= 0));
});
test('noise tiles without a seam', () => { const n = 256, o = noiseData(n); let seam = 0, inner = 0; for (let y = 0; y < n; y++) { seam += Math.abs(o[y * n * 4] - o[(y * n + n - 1) * 4]); inner += Math.abs(o[(y * n + 100) * 4] - o[(y * n + 99) * 4]); } assert.ok(seam < inner * 2 + n, `${seam} at the seam, ${inner} inside`); });
test('every level has a complete look', () => { const need = ['top', 'low', 'clouds', 'shade', 'grassA', 'grassB', 'end', 'apron', 'seats', 'sun', 'sunI', 'dir', 'env', 'rim', 'ground', 'back', 'sky', 'air', 'rays', 'lamp', 'grade']; for (const l of LEVELS) for (const k of need) assert.ok(LOOKS[l.look]?.[k] !== undefined, `${l.look}.${k}`); });
