// The parts of the picture that can be checked without a screen.
import test from 'node:test'; import assert from 'node:assert/strict';
import { sculptPlayer, FITS, BONES, BIND, PART, REST } from '../src/sculpt.js'; import { OUTFITS, dress } from '../src/locker.js'; import { scatter } from '../src/sky.js'; import { noiseData } from '../src/materials.js'; import { LOOKS, SKINS, HAIR } from '../src/looks.js'; import { LEVELS } from '../src/levels.js'; import { Body, NP, J } from '../src/body.js';
const plain = sculptPlayer(0.05).attributes.position.count, unit = (d) => { const l = Math.hypot(...d); return d.map((v) => v / l); };
for (const [name, h] of [['near', 0.018], ['far', 0.03]]) test(`the ${name} player is one sound piece`, () => {
  const g = sculptPlayer(h), { position: p, normal: n, bone, weight, info } = g.attributes, parts = new Set(); let top = -9, low = 9;
  for (let i = 0; i < p.count; i++) {
    const w = [0, 1, 2, 3].map((k) => weight.array[i * 4 + k]); assert.equal(w.reduce((a, b) => a + b), 255); for (let k = 0; k < 4; k++) assert.ok(bone.array[i * 4 + k] < BONES); assert.equal(w[3], 0, 'the shader reads three');
    assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.02); parts.add(info.getX(i)); top = Math.max(top, p.getY(i)); low = Math.min(low, p.getY(i));
  }
  assert.ok(top - low > 1.8 && top - low < 1.98, `stands ${(top - low).toFixed(2)} m`); for (const k of [PART.BODY, PART.GLOVE, PART.SHOE, PART.HELMET, PART.FACE]) assert.ok(parts.has(k)); for (const v of g.index.array) assert.ok(v < p.count);
});
for (const fit of Object.keys(FITS)) for (const [name, h] of [['near', 0.018], ['far', 0.03]]) test(`the ${fit} player, ${name}, is one sound piece`, () => {
  const g = sculptPlayer(h, fit), { position: p, normal: n, weight, info } = g.attributes, parts = new Set(); let top = -9, low = 9;
  for (let i = 0; i < p.count; i++) { assert.equal(weight.array[i * 4] + weight.array[i * 4 + 1] + weight.array[i * 4 + 2], 255); assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.02); parts.add(info.getX(i)); top = Math.max(top, p.getY(i)); low = Math.min(low, p.getY(i)); }
  assert.ok(top - low > 1.76 && top - low < 1.98, `stands ${(top - low).toFixed(2)} m`); assert.ok(g.index.count / 3 < (h < 0.02 ? 64000 : 13500), `${g.index.count / 3} triangles`); for (const k of [PART.BODY, PART.GLOVE, PART.SHOE, PART.FACE, PART.HAIR]) assert.ok(parts.has(k)); assert.equal(parts.has(PART.HELMET), FITS[fit].head === 'cap'); assert.ok(!parts.has(PART.MASK));
  assert.equal(sculptPlayer(0.05).attributes.position.count, plain, 'cutting a costume leaves the football kit alone');
});
test('every outfit in the locker room has a body to go with it', () => { for (const o of OUTFITS) { assert.ok(!o.fit || FITS[o.fit], o.id); assert.equal(dress({ outfit: o.id }, 99).fit, o.fit); assert.equal(dress({ outfit: o.id }, o.need - 1).fit, undefined); } assert.equal(new Set(Object.values(FITS).map((f) => f.id)).size, Object.keys(FITS).length); });
test('sculpted joints sit where the physics puts them', () => {
  const b = new Body(); b.pose(new Float64Array(NP), 0, 1, 0, 0); const at = (j) => [0, 1, 2].map((c) => b.target[j * 3 + c]), d = (a, c) => Math.hypot(...a.map((v, i) => v - c[i]));
  for (const [x, y, len] of [[J.SHR, J.ELR, REST.uarm], [J.ELR, J.HAR, REST.farm], [J.HPR, J.KNR, REST.thigh], [J.KNR, J.FTR, REST.shin], [J.CHEST, J.HEAD, BIND[0][1] - BIND[1][1]], [J.SHL, J.SHR, REST.shoulder[0] * 2]]) assert.ok(Math.abs(d(at(x), at(y)) - len) < 0.012, `${x}-${y}`);
});
test('the sky is blue overhead at noon and red round a low sun', () => {
  const noon = unit([-0.4, 0.8, 0.1]), low = unit([-0.3, 0.12, -1]), z = scatter(0, 1, 0, noon), s = scatter(...unit([-0.3, 0.04, -1]), low); assert.ok(z[2] > z[0] * 2, 'blue'); assert.ok(s[0] > s[2] * 2, 'red'); assert.ok([...z, ...s].every((v) => Number.isFinite(v) && v >= 0));
});
test('noise tiles without a seam', () => { const n = 256, o = noiseData(n); let seam = 0, inner = 0; for (let y = 0; y < n; y++) { seam += Math.abs(o[y * n * 4] - o[(y * n + n - 1) * 4]); inner += Math.abs(o[(y * n + 100) * 4] - o[(y * n + 99) * 4]); } assert.ok(seam < inner * 2 + n, `${seam} at the seam, ${inner} inside`); });
test('every level has a complete look', () => { const need = ['top', 'low', 'clouds', 'shade', 'grassA', 'grassB', 'end', 'apron', 'seats', 'sun', 'sunI', 'dir', 'env', 'rim', 'ground', 'back', 'sky', 'air', 'rays', 'lamp', 'grade']; for (const l of LEVELS) for (const k of need) assert.ok(LOOKS[l.look]?.[k] !== undefined, `${l.look}.${k}`); assert.equal(SKINS.length, HAIR.length); });
