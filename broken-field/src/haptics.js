// What the phone does in your hand. A feel is a list of [milliseconds, strength 0 to 1], played in order.
// The Android app drives the motor itself, strength and all. A browser can only switch it on and off, so there strength becomes length.
const thud = (k) => [[16 + 30 * k, 0.4 + 0.6 * k], [18 + 30 * k, 0.3 * k + 0.08]]; // a knock and the body of it dying away
export const FEELS = {
  tap: () => [[8, 0.3]], move: () => [[12, 0.4]], call: () => [[16, 0.45]], winded: () => [[24, 0.35]], hand: () => thud(0.25), prop: () => thud(0.35), spike: () => thud(0.55),
  behind: () => [[14, 0.7], [50, 0], [14, 0.7]],
  nick: () => [[20, 0.9], [50, 0], [18, 0.5]], fine: () => [[34, 0.85], [30, 0.25]],
  hit: thud, land: (k) => thud(0.45 + 0.4 * k), stiff: () => thud(0.7), swept: () => thud(0.75), flat: () => [[55, 1], [24, 0.25], [60, 0.75], [50, 0.3]],
  slam: (k) => [[50 + 40 * k, 1], [30 + 30 * k, 0.3]], // the hit; the ground comes later, as a landing of its own
  grab: () => [[26, 0.8], [28, 0.1], [26, 0.55]], strain: (k) => [[34, 0.22 + 0.36 * k]], shove: (k) => thud(0.3 + 0.35 * k), free: () => [[36, 1], [40, 0.3]],
  hurt: () => [[40, 0.7]], snap: () => [[10, 1], [50, 0], [12, 1], [60, 0], [90, 0.9], [60, 0.3]],
  score: () => [[40, 0.8], [50, 0], [40, 0.8], [50, 0], [130, 1], [80, 0.35]],
};
const weight = (f) => f.reduce((a, [ms, s]) => Math.max(a, s * Math.min(1, ms / 24)), 0), long = (f) => f.reduce((a, [ms]) => a + ms, 0);

export class Haptics {
  // out: something with buzz(list); left out, the phone or the browser is found when it is first needed.
  constructor(out) { this.on = true; this.out = out; this.end = 0; this.w = 0; }
  feel(name, k = 1, now = performance.now()) {
    if (!this.on) return false; const f = FEELS[name](Math.max(0, Math.min(1, k))), w = weight(f);
    // Asking for a new one stops the last, and a tackle sends dozens of little scrapes after the big hit: they must not cut it short.
    if (now < this.end && w <= this.w * Math.max(0.35, (this.end - now) / this.span)) return false;
    this.w = w; this.span = long(f); this.end = now + this.span; (this.out ??= motor()).buzz(f); return true;
  }
  stop() { this.end = 0; this.out?.buzz([]); }
}
function motor() {
  const P = globalThis.Phone; if (P?.buzz) return { buzz: (f) => { if (!f.length) return P.buzz('', ''); const g = [...f, [10, 0]]; P.buzz(g.map(([ms]) => Math.round(ms)).join(), g.map(([, s]) => Math.round(s * 255)).join()); } };
  return { buzz: (f) => { try { navigator.vibrate?.(plain(f)); } catch { /* no motor */ } } };
}
// On, off, on, off: weak parts become short ones, and the faintest are left out.
export function plain(f) { const o = []; let on = true; const add = (ms, want) => { if (want !== on) { if (!o.length) o.push(0); o.push(0); on = want; } if (!o.length) o.push(0); o[o.length - 1] += ms; }; for (const [ms, s] of f) { const live = s < 0.2 ? 0 : Math.max(10, Math.round(ms * Math.min(1, 0.35 + 0.65 * s))); /* a motor needs that long to get going */ if (live) add(live, true); if (ms - live > 0) add(Math.round(ms - live), false); } if (!on) o.pop(); return o; }
