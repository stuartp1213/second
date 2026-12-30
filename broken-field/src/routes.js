// The shape of the field: red ground that is out of bounds, and the painted panels that pay.
// Everything is in yards up the field and metres across it (minus is left), like the levels.
const W = 15 * 0.9144, IN = 1.2; // half the field; how far inside the red things are put
const lerp = (a, b, t) => a + (b - a) * t;

// A lane is a list of [yard, middle, half width]. An island is red ground in the middle with a way round each side: [yard, middle, half width].
// s: which way it goes, 1 or -1. k: how generous it is.
export const SHAPES = {
  funnel:  (s, k) => ({ lane: [[10, 0, W], [58, 1.6 * s, 5.4 * k], [100, 1.6 * s, 5.4 * k]] }),
  squeeze: (s, k) => ({ lane: [[14, 0, W], [42, 2.4 * s, 4.7 * k], [56, 2.4 * s, 4.7 * k], [84, 0, W]] }),
  bend:    (s, k) => ({ lane: [[6, 0, W], [27, 5.6 * s, 6.6 * k], [44, 5.6 * s, 6.6 * k], [68, -5.6 * s, 6.6 * k], [100, -5.6 * s, 6.6 * k]] }),
  snake:   (s, k) => ({ lane: [[5, 0, W], [21, 5.8 * s, 6.4 * k], [32, 5.8 * s, 6.4 * k], [49, -5.8 * s, 6.4 * k], [60, -5.8 * s, 6.4 * k], [79, 3.4 * s, 6.2 * k], [100, 3.4 * s, 6.2 * k]] }),
  fork:    (s, k) => ({ isles: [[[20, 1.8 * s, 0], [39, 1.8 * s, 5.4 / k], [60, 1.8 * s, 5.4 / k], [79, 1.8 * s, 0]]] }),
  alley:   (s, k) => ({ lane: [[14, 0, W], [30, 1.5 * s, 5.6 * k], [76, -1.5 * s, 5.6 * k], [92, 0, W]] }),
  hourglass: (s, k) => ({ lane: [[8, 0, W], [27, -3.4 * s, 5.4 * k], [36, -3.4 * s, 5.4 * k], [52, 0, 11], [68, 3.4 * s, 5.4 * k], [77, 3.4 * s, 5.4 * k], [96, 0, W]] }),
  chicane: (s, k) => ({ lane: [[22, 0, W], [37, 5.6 * s, 6.5 * k], [45, 5.6 * s, 6.5 * k], [61, -5.6 * s, 6.5 * k], [69, -5.6 * s, 6.5 * k], [86, 0, W]] }),
  latefork: (s, k) => ({ isles: [[[46, -1.8 * s, 0], [62, -1.8 * s, 5.2 / k], [78, -1.8 * s, 5.2 / k], [95, -1.8 * s, 0]]] }),
  delta:   (s, k) => ({ isles: [-5, 5].map((x) => [[26, x, 0], [40, x, 1.8 / k], [64, x, 1.8 / k], [78, x, 0]]) }), // three ways through
  braid:   (s, k) => ({ isles: [[[12, -2 * s, 0], [27, -2 * s, 4.6 / k], [33, -2 * s, 4.6 / k], [46, -2 * s, 0]], [[52, 2.4 * s, 0], [67, 2.4 * s, 4.8 / k], [73, 2.4 * s, 4.8 / k], [88, 2.4 * s, 0]]] }),
};
const at = (list, y) => { // [middle, half width] at a yard line, or nothing beyond the ends
  if (y < list[0][0] || y > list[list.length - 1][0]) return null; let i = 1; while (list[i][0] < y) i++;
  const [a, b] = [list[i - 1], list[i]], t = (y - a[0]) / (b[0] - a[0] || 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
};
export function route(name, side = 1, k = 1) { return name && name !== 'open' ? { name, ...SHAPES[name](side, k) } : null; }

// The stretches of good ground across the field at a yard line, left to right: [[from, to], …]
export function spans(R, y) {
  let l = -W, r = W; const L = R?.lane && at(R.lane, y); if (L) { l = Math.max(-W, L[0] - L[1]); r = Math.min(W, L[0] + L[1]); }
  let out = [[l, r]]; for (const isle of R?.isles || []) { const I = at(isle, y); if (I && I[1] > 0) out = out.flatMap(([a, b]) => [[a, Math.min(b, I[0] - I[1])], [Math.max(a, I[0] + I[1]), b]].filter(([p, q]) => q - p > 0.5)); }
  return out;
}
// How far inside good ground a spot is; less than nothing is in the red. The sidelines count.
export function room(R, x, y) { let m = -99; for (const [a, b] of spans(R, y)) m = Math.max(m, Math.min(x - a, b - x)); return m; }
// Takes a place meant for an open field and finds the same place on the ground there is: far left stays far left, and so on.
export function fit(R, x, y, pad = IN) {
  if (!R) return x; const S = spans(R, y).map(([a, b]) => (b - a > pad * 2.2 ? [a + pad, b - pad] : [(a + b) / 2 - 0.01, (a + b) / 2 + 0.01])), all = S.reduce((n, [a, b]) => n + b - a, 0);
  let t = Math.min(1, Math.max(0, (x + W) / (2 * W))) * all; for (const [a, b] of S) { if (t <= b - a + 1e-9) return a + t; t -= b - a; } return S[S.length - 1][1];
}
// The edges of the red as lines to draw: { pts: [[x, y], …], out: which side of the line is red, 1 right or -1 left }.
export function edges(R) {
  const out = []; if (!R) return out;
  if (R.lane) for (const s of [-1, 1]) out.push({ out: s, pts: R.lane.map(([y, c, h]) => [Math.max(-W, Math.min(W, c + s * h)), y]) });
  for (const isle of R.isles || []) for (const s of [-1, 1]) out.push({ out: -s, isle, pts: isle.map(([y, c, h]) => [c + s * h, y]) });
  return out;
}

// Painted panels. The further out of the way they are, the more they pay. n of them, between the rows of defenders.
export function panels(R, rows, n, r) {
  const gaps = []; for (let i = 0; i < rows.length; i++) gaps.push(i + 1 < rows.length ? (rows[i] + rows[i + 1]) / 2 + (r() - 0.5) * 4 : Math.min(92, rows[i] + 10)); gaps.push(Math.max(9, rows[0] - 8));
  gaps.sort(() => r() - 0.5); const out = [];
  for (let i = 0; i < n && i < gaps.length; i++) {
    const y = gaps[i], S = spans(R, y).filter(([a, b]) => b - a > 5.4); if (!S.length) continue;
    const put = (a, b, pts) => { const side = r() < 0.5 ? -1 : 1, hug = pts >= 800 ? 2.5 : pts >= 400 ? 3.4 + r() * 1.5 : (b - a) / 2 - r() * 1.5; out.push({ k: 'zone', y, pts, x: side < 0 ? Math.min((a + b) / 2, a + hug) : Math.max((a + b) / 2, b - hug) }); };
    if (S.length > 1) { const [p, q] = [...S].sort((u, v) => (u[1] - u[0]) - (v[1] - v[0])); const more = out.some((o) => o.pts === 800); put(...p, more ? 400 : 800); if (!more) put(...q, 200); } // the tighter way round pays
    else put(...S[0], i % 3 === 0 ? 400 : i % 3 === 1 ? 200 : 800);
  }
  return out;
}
