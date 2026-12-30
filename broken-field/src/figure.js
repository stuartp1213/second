// The players' bodies, made by tools/figure: a light mesh near and far for each suit, and two pictures
// that carry the folds, laces and faces the mesh is too light to hold.
import * as T from '../vendor/three.module.min.js';

const HAVE = { football: () => import('./figures/football.js'), rugby: () => import('./figures/rugby.js'), soccer: () => import('./figures/soccer.js') };
export const SUITS = Object.keys(HAVE), ready = {};

export function unpack([n, m, text, reach]) {
  const raw = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, g = new T.BufferGeometry(); let at = 0;
  const take = (name, Type, size, norm, Attr = T.BufferAttribute) => { g.setAttribute(name, new Attr(new Type(raw, at, n * size), size, norm)); at += n * size * Type.BYTES_PER_ELEMENT; };
  take('position', Int16Array, 4, false); { const p = g.attributes.position.array, q = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] = p[i * 4 + k] * (1.1 / 32767); g.setAttribute('position', new T.BufferAttribute(q, 3)); } take('normal', Int8Array, 4, true); take('uv', Uint16Array, 2, true); take('info', Uint8Array, 4, false); take('bone', Uint8Array, 4, false); take('weight', Uint8Array, 4, true);
  { const b = new T.InterleavedBuffer(new Int8Array(raw, at, n * 16), 16); for (let k = 0; k < 4; k++) g.setAttribute('s' + k, new T.InterleavedBufferAttribute(b, 4, k * 4, true)); at += n * 16; } // where each point goes on another body
  g.setIndex(new T.BufferAttribute(new Uint16Array(raw, at, m), 1)); g.userData.reach = reach; lean(g, 0, reach[0]); lean(g, 1, reach[1]); return g;
}
// How a woman's or a heavy man's shape turns the surface: the change in each point's normal, in thirds.
function lean(g, k, far) {
  const p = g.attributes.position.array, s = g.attributes['s' + k], n = p.length / 3, ix = g.index.array, same = new Uint32Array(n), seen = new Map(), q = new Float32Array(p.length), out = new Int8Array(n * 4); // points on a cut in the picture share one place
  for (let i = 0; i < n; i++) { const key = p[i * 3] + ',' + p[i * 3 + 1] + ',' + p[i * 3 + 2]; let j = seen.get(key); if (j === undefined) seen.set(key, j = i); same[i] = j; q[i * 3] = p[i * 3] + s.getX(i) * far; q[i * 3 + 1] = p[i * 3 + 1] + s.getY(i) * far; q[i * 3 + 2] = p[i * 3 + 2] + s.getZ(i) * far; }
  const faces = (P) => { const N = new Float32Array(p.length); for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2], X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u; for (const t of [ix[i], ix[i + 1], ix[i + 2]]) { const j = same[t] * 3; N[j] += X; N[j + 1] += Y; N[j + 2] += Z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }, A = faces(p), C = faces(q);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.max(-127, Math.min(127, (C[same[i] * 3 + c] - A[same[i] * 3 + c]) * 127)); g.setAttribute('t' + k, new T.BufferAttribute(out, 4, true));
}
const picture = (name, sharp) => new Promise((yes, no) => new T.TextureLoader().load(new URL(`../art/${name}.jpg`, import.meta.url).href, (t) => { t.anisotropy = sharp; t.flipY = true; yes(t); }, undefined, () => no(new Error(`no picture ${name}`))));

// Everything a suit needs, fetched once.
export function fetchSuit(name) {
  if (!HAVE[name]) return Promise.resolve(); // the first runner is drawn by code alone
  return (ready[name + '?'] ||= (async () => { const [data, n, p] = await Promise.all([HAVE[name](), picture(name + '-n', 4), picture(name + '-p', 2)]), d = data.default; return (ready[name] = { near: unpack(d.near), far: unpack(d.far), maps: { uForm: { value: n }, uPaint: { value: p }, uFar: { value: new T.Vector4(...d.near[3].slice(0, 4)) }, uFace: { value: d.near[3][4] } } }); })().catch((e) => { delete ready[name + '?']; throw e; }));
}
