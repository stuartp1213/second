// One stride of a sprint, worked out once at load and then looked up.
// While a foot is planted its joint angles are solved so that it stays put on
// the turf; in the air it follows keyframes. Phase 0 is that foot touching down.
const THIGH = 0.44, SHIN = 0.42, HIP = 0.04, ANKLE = 0.09;
const PLANT = 0.24, FRONT = 0.34, BACK = -0.5; // share of the stride on the ground; where the foot lands and leaves
export const STRIDE = (FRONT - BACK) / PLANT;   // metres covered by one full cycle at full stretch
const { cos, sin, acos, atan2, hypot, PI, max, min } = Math, smooth = (u) => u * u * (3 - 2 * u);

// Hips sink as each foot takes the weight and float highest between steps.
const hips = (f, mid = 0.9, amp = 0.055) => mid - amp * cos(4 * PI * (f - PLANT / 2));

function plant(f) {
  const u = f / PLANT, x = FRONT + (BACK - FRONT) * u, y = ANKLE + 0.115 * smooth(max(0, (u - 0.45) / 0.55)); // heel peels off
  const dy = hips(f) - HIP - y, d = min(hypot(x, dy), THIGH + SHIN - 0.002);
  return [atan2(x, dy) + acos((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d)), PI - acos((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN))];
}
// [phase, thigh, knee]: trail, heel to backside, knee drive, reach, claw back
const AIR = [[0.32, -0.46, 1.2], [0.44, 0.06, 2.2], [0.56, 0.86, 2.2], [0.68, 1.46, 1.62], [0.8, 1.36, 0.82], [0.91, 0.94, 0.36]];
const KEYS = [...[0, 0.05, 0.1, 0.15, 0.2, PLANT].map((f) => [f, ...plant(f)]), ...AIR];

const N = 96, TABLE = [1, 2].map((c) => Float64Array.from({ length: N }, (_, i) => {
  const f = i / N, n = KEYS.length, at = (k) => { const w = Math.floor(k / n), q = KEYS[k - w * n]; return [q[0] + w, q[c]]; };
  let k = n - 1; while (k > 0 && KEYS[k][0] > f) k--;
  const [a, b, d, e] = [at(k - 1), at(k), at(k + 1), at(k + 2)], h = d[0] - b[0], u = (f - b[0]) / h, m1 = (d[1] - a[1]) / (d[0] - a[0]) * h, m2 = (e[1] - b[1]) / (e[0] - b[0]) * h;
  return b[1] * (2 * u ** 3 - 3 * u * u + 1) + m1 * (u ** 3 - 2 * u * u + u) + d[1] * (3 * u * u - 2 * u ** 3) + m2 * (u ** 3 - u * u);
}));
const MEAN = TABLE.map((t) => t.reduce((a, b) => a + b) / N);
const look = (t, f) => { const x = (f - Math.floor(f)) * N, i = x | 0; return t[i] + (t[(i + 1) % N] - t[i]) * (x - i); };

// How far the legs open at a given effort (0 standing .. 1 flat out).
export const open = (s) => 0.35 + 0.65 * s;
// Angles for a phase angle `ph` (left foot passes under the hips at PI).
// Returns [thighL, thighR, kneeL, kneeR, lift]; lift is the daylight under the lower foot.
export function legs(ph, s) {
  const k = open(s), f = (ph - PI) / (2 * PI) + PLANT / 2, o = [0, 0, 0, 0, 0]; let reach = 0;
  for (let i = 0; i < 2; i++) {
    const g = f + i / 2, t = o[i] = MEAN[0] * k + (look(TABLE[0], g) - MEAN[0]) * k, n = o[2 + i] = 0.12 * (1 - k) + look(TABLE[1], g) * k;
    reach = max(reach, HIP + THIGH * cos(t) + SHIN * cos(t - n));
  }
  o[4] = max(0, hips(f, 0.9 + 0.05 * (1 - k), 0.055 * s) - ANKLE - reach) * min(1, s * 1.6);
  return o;
}
// Radians of phase per second that keep a planted foot still at speed v.
export const cadence = (v, scale = 1) => 1.5 * max(0, 1 - v / 3) + 2 * PI * v / (STRIDE * open(max(0.1, min(1, v / 9))) * scale);
// True on the step where either foot lands.
export const landed = (a, b) => sin(a + PLANT * PI) * sin(b + PLANT * PI) < 0;
