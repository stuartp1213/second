// Tells flicks from drags, and straight flicks from curved ones. Feed it a
// thumb's path point by point; it answers once, as soon as it is sure.
//   straight: { act: 'left' | 'right' | 'jump' | 'slide' }     curved: { act: 'spin', dir: -1 | 1 }
const SLOW = 0.2, ARM = { px: 34, speed: 0.42 }; // px per ms: slower than SLOW is a drag; ARM is where a flick begins
const LONG = 78, WAIT = 62;                     // a straight flick is called after this many px, or ms after arming
const CURVE = 0.82, BENT = 0.42, LATE = 150;    // radians of bend: surely a curve; might become one; how long a called juke may still turn into a spin (ms)
export const REST = 260;                        // the thumb coming back is not a second flick

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Swipe {
  constructor(t, x, y) { this.quiet = 0; this.called = null; this.start(t, x, y); }
  start(t, x, y) { this.p = [[t, x, y]]; this.armed = 0; this.len = 0; this.last = [t, x, y]; }

  // How far the path has bent, end to end: ragged samples along the way cancel out.
  bend() {
    const p = this.p; if (p.length < 4) return 0;
    for (let i = 2; i < p.length; i++) { const ax = p[i - 1][1] - p[i - 2][1], ay = p[i - 1][2] - p[i - 2][2], bx = p[i][1] - p[i - 1][1], by = p[i][2] - p[i - 1][2]; if (ax * bx + ay * by < -0.25 * Math.hypot(ax, ay) * Math.hypot(bx, by)) return 0; } // doubling back is not a curve
    const chord = (from, step) => { let i = from; const [, x, y] = p[from]; do i += step; while (i > 0 && i < p.length - 1 && Math.hypot(p[i][1] - x, p[i][2] - y) < 15); return Math.atan2((p[i][2] - y) * step, (p[i][1] - x) * step); };
    let sum = 0, was = chord(0, 1); const end = chord(p.length - 1, -1);
    for (let i = 1; i < p.length - 2; i++) { const a = Math.atan2(p[i + 1][2] - p[i - 1][2], p[i + 1][1] - p[i - 1][1]), d = wrap(a - was); sum += d; was += d; }
    return sum + wrap(end - was);
  }
  curved() { const [, x0] = this.p[0], n = this.p.length, [, x1, y1] = this.p[n - 1], dx = x1 - x0, tail = x1 - this.p[Math.max(0, n - 4)][1]; return { act: 'spin', dir: Math.sign(Math.abs(dx) > 0.3 * this.len ? dx : tail || dx) || 1 }; }
  straight() { const [, x0, y0] = this.p[0], [, x1, y1] = this.p[this.p.length - 1], dx = x1 - x0, dy = y1 - y0; return { act: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide' }; }

  add(t, x, y) {
    const [lt, lx, ly] = this.last, d = Math.hypot(x - lx, y - ly); if (!d && t - lt < 24) return null;
    if (this.called) { // already answered: only watch for a juke that keeps on curving
      if (t - this.called.t > LATE) { this.quiet = this.called.t + REST; this.called = null; this.start(t, x, y); return null; }
      this.push(t, x, y, d);
      if (this.called.side && Math.abs(this.bend()) > CURVE) { const r = this.curved(); this.called.side = false; return r; }
      return null;
    }
    if (t < this.quiet) { this.start(t, x, y); return null; }
    if (d / Math.max(1, t - lt) < SLOW && !this.armed) { this.start(t, x, y); return null; } // creeping: this is where any flick would begin
    this.push(t, x, y, d);
    if (!this.armed) { if (this.len > ARM.px && this.len / Math.max(8, t - this.p[0][0]) > ARM.speed) this.armed = t; else return null; }
    const b = Math.abs(this.bend()); if (b > CURVE && this.len > 42) return this.call(t, this.curved());
    const more = b > BENT ? 1.7 : 1; // bending: give it longer to show its hand
    if (this.len > LONG * more || t - this.armed > WAIT * more) return this.call(t, b > CURVE * 0.8 ? this.curved() : this.straight());
    return null;
  }
  push(t, x, y, d) { this.len += d; this.last = [t, x, y]; const q = this.p[this.p.length - 1]; if (Math.hypot(x - q[1], y - q[2]) >= 5) this.p.push([t, x, y]); }
  call(t, r) { this.called = { t, side: r.act === 'left' || r.act === 'right' }; return r; }
  // Thumb lifted: whatever it was, it is over.
  end() { if (this.called || !this.armed) return null; const r = Math.abs(this.bend()) > CURVE * 0.8 ? this.curved() : this.straight(); this.called = { t: this.last[0] }; return r; }
  get busy() { return !!(this.armed || this.called); }
}
