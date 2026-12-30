// Who he, or she, is: the choices on the looks screen, and what they mean to the body and the paint.
// None of it changes how anybody runs or tackles.
export const SKINS = [0xf3cdb0, 0xe3b08a, 0xd0966a, 0xb97b52, 0x99623f, 0x7c4c31, 0x5c3724, 0x40261a];
export const TINTS = [0x120c0a, 0x2a1810, 0x553319, 0x8a5a2c, 0xc99a4e, 0xe8d8b0, 0x9c3a14, 0x8b8b90, 0xeeeeee, 0x1f7ae0, 0xe0409a, 0x23b26a]; // black to blond, red, grey, white, then out of a bottle
export const EYES = [0x2a1408, 0x4a2a10, 0x6a5a1e, 0x2f6a34, 0x2f6fae, 0x7a8a98];
export const HAIRS = ['Shaved', 'Short', 'Afro', 'Top knot', 'Mohawk', 'Locs', 'Long', 'Ponytail'], BEARDS = ['Clean', 'Stubble', 'Moustache', 'Goatee', 'Full beard'], PAINTS = ['None', 'Eye black', 'Stripes', 'Mask', 'Half and half'];
// heavy and lean: how far towards those two sculpted bodies. girth: chest, hips, arms and legs against the usual width
export const BUILDS = [{ name: 'Lean', lean: 1.5, girth: [0.89, 0.9, 0.78, 0.82] }, { name: 'Athletic' }, { name: 'Strong', heavy: 0.3, girth: [1.09, 1.02, 1.22, 1.1] }, { name: 'Heavy', heavy: 1.35, girth: [1.08, 1.12, 1.14, 1.18] }, { name: 'Giant', heavy: 1.6, girth: [1.22, 1.22, 1.3, 1.24] }];
const HER = [0.85, 0.97, 0.72, 0.9], shape = (woman, g = [1, 1, 1, 1]) => g.map((v, i) => (woman ? (1 + (v - 1) * 0.8) * HER[i] : v));
export const FACES = [[0, 0], [0.8, -0.2], [-0.35, 0.8], [0.6, 0.6], [-0.7, -0.3], [1.1, -0.6]]; // shares of two other faces
export const ME = { body: 0, build: 1, skin: 4, face: 0, hair: 5, tint: 0, beard: 1, eyes: 0, paint: 1 };
// What can be set, in the order it is shown. `tab`: which picture of him helps while choosing.
export const PANEL = [
  { id: 'body', name: 'Body', list: ['Man', 'Woman'] }, { id: 'build', name: 'Weight', list: BUILDS.map((b) => b.name) }, { id: 'skin', name: 'Skin', swatch: SKINS, near: true }, { id: 'face', name: 'Face', list: FACES.map((_, i) => String(i + 1)), near: true },
  { id: 'hair', name: 'Hair', list: HAIRS, near: true }, { id: 'tint', name: 'Hair colour', swatch: TINTS, near: true }, { id: 'beard', name: 'Beard', list: BEARDS, near: true }, { id: 'eyes', name: 'Eyes', swatch: EYES, near: true }, { id: 'paint', name: 'Face paint', list: PAINTS, near: true },
];
const at = (list, i, or) => list[Number.isInteger(i) && i >= 0 && i < list.length ? i : or];
export function person(me) {
  const m = { ...ME, ...me }, b = at(BUILDS, m.build, 1), woman = m.body === 1 ? 1 : 0; return { woman, girth: shape(woman, b.girth), heavy: b.heavy || 0, lean: b.lean || 0, face: at(FACES, m.face, 0).map((v) => v * (woman ? 0.7 : 1)), skin: at(SKINS, m.skin, 4), tint: at(TINTS, m.tint, 0), eyes: at(EYES, m.eyes, 0), hair: at(HAIRS, m.hair, -1) ? m.hair : ME.hair, beard: at(BEARDS, m.beard, -1) ? m.beard : 1, paint: at(PAINTS, m.paint, -1) ? m.paint : 1 };
}
// Roll the dice: anybody at all, but somebody who could exist.
export function anyone(r = Math.random) {
  const n = (l) => Math.floor(r() * l.length), body = r() < 0.5 ? 1 : 0, skin = n(SKINS), wild = r() < 0.15; return { body, build: n(BUILDS), skin, face: n(FACES), hair: n(HAIRS), tint: wild ? n(TINTS) : skin > 3 ? Math.floor(r() * 2) : Math.floor(r() * 7), beard: body ? 0 : n(BEARDS), eyes: skin > 4 ? Math.floor(r() * 2) : n(EYES), paint: r() < 0.5 ? 1 : n(PAINTS) };
}
// Somebody on the other side. The same number always gives the same person.
export function stranger(seed, kind) {
  let s = (seed * 2654435761) >>> 0; const r = () => { s = (s ^ (s << 13)) >>> 0; s = (s ^ (s >>> 17)) >>> 0; s = (s ^ (s << 5)) >>> 0; return s / 4294967296; }, one = (l) => l[Math.floor(r() * l.length)]; r(); r();
  const woman = kind !== 'big' && r() < 0.3 ? 1 : 0, k = Math.floor(r() * SKINS.length), size = { big: [0.95, 1.3], backer: [0.1, 0.6], missile: [-0.7, 0.2], diver: [-1, 0] }[kind] || [0, 0.3], w = size[0] + r() * (size[1] - size[0]);
  return { woman, girth: shape(woman, [1 + 0.1 * w, 1 + 0.12 * w, 1 + 0.2 * w, 1 + 0.16 * w]), heavy: Math.max(0, w * 1.15), lean: Math.max(0, -w * 1.4), face: [k < 4 ? r() * 1.1 : r() * 0.6 - 0.7, r() < 0.3 ? r() * 0.9 : r() * 0.5 - 0.4], skin: SKINS[k], tint: k > 3 ? one(TINTS.slice(0, 2)) : one(TINTS.slice(0, 7)), eyes: k > 4 ? EYES[0] : one(EYES), hair: woman ? one([5, 6, 7, 7]) : one([0, 1, 1, 5, 6]), beard: woman ? 0 : one([0, 1, 2, 3, 4, 4]), paint: one([0, 0, 1, 1, 2]) };
}
