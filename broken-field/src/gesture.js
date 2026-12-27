// Tells flicks from drags, and straight flicks from curved ones. Feed it a
// thumb's path point by point; it answers as soon as it is sure.
//   straight: { act: 'left' | 'right' | 'jump' | 'slide' }     curved: { act: 'spin', dir: -1 | 1 }
// A long curve starts out looking like a juke. So anything already bending gets
// time to finish, and a juke that was called may still turn into a spin for as
// long as the thumb keeps moving.
const FLICK = { px: 34, speed: 0.42 };           // px per ms: a flick is at least this long and this quick
const LONG = 90, WAIT = 85;                      // a straight flick is called after this many px, or ms after it became a flick
const BENT = 0.22;                               // radians: already bending, so let it show its hand
const BOWL = 0.7, ARCH = 0.95;                   // surely a curve. Thumbs swing in arches by accident, but never in bowls
const STILL = 0.05;                              // px per ms: the thumb has stopped
export const GAP = 60;                           // and so it has after this many ms without a sample
export const REST = 260;                         // the thumb coming back is not a second flick
// Where a thumb also steers, a curve must be big and quick; where it only swipes, any curve will do.
const STEERS = { creep: 0.2, arc: 150, pace: 0.34, open: 600 }, SWIPES = { creep: 0.07, arc: 80, pace: 0.12, open: 2000 };

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Swipe {
  constructor(t, x, y, free = false) { this.k = free ? SWIPES : STEERS; this.quiet = 0; this.called = null; this.start(t, x, y); }
  start(t, x, y) { this.p = [[t, x, y]]; this.armed = 0; this.len = 0; this.near = [[t, x, y]]; }

  // Speed over the last few samples; one alone is mostly noise.
  pace(t, x, y) { const q = this.near; q.push([t, x, y]); while (q.length > 2 && t - q[1][0] >= 32) q.shift(); return Math.hypot(x - q[0][1], y - q[0][2]) / Math.max(1, t - q[0][0]); }

  // How far the path has bent, end to end: ragged samples along the way cancel out.
  bend() {
    const p = this.p; if (p.length < 4) return 0;
    for (let i = 2; i < p.length; i++) { const ax = p[i - 1][1] - p[i - 2][1], ay = p[i - 1][2] - p[i - 2][2], bx = p[i][1] - p[i - 1][1], by = p[i][2] - p[i - 1][2]; if (ax * bx + ay * by < -0.25 * Math.hypot(ax, ay) * Math.hypot(bx, by)) return 0; } // doubling back is not a curve
    const chord = (from, step) => { let i = from; const [, x, y] = p[from]; do i += step; while (i > 0 && i < p.length - 1 && Math.hypot(p[i][1] - x, p[i][2] - y) < 15); return Math.atan2((p[i][2] - y) * step, (p[i][1] - x) * step); };
    let sum = 0, was = chord(0, 1); const end = chord(p.length - 1, -1);
    for (let i = 1; i < p.length - 2; i++) { const a = Math.atan2(p[i + 1][2] - p[i - 1][2], p[i + 1][1] - p[i - 1][1]), d = wrap(a - was); sum += d; was += d; }
    return sum + wrap(end - was);
  }
  // Left or right: whichever way it travelled, or for a tall narrow curve, the way it set off.
  side() { const p = this.p, n = p.length, dx = p[n - 1][1] - p[0][1], tail = p[n - 1][1] - p[Math.max(0, n - 4)][1], head = p[Math.min(n - 1, 4)][1] - p[0][1]; return Math.sign(Math.abs(dx) > 0.12 * this.len ? dx : Math.abs(head) > Math.abs(tail) ? head : tail || dx) || 1; }
  // 1 or more: a curve. A bowl runs along the bottom and up the far side; an arch goes over the top.
  curve() { const b = this.bend(); return Math.abs(b) / (Math.sign(b) === -this.side() ? BOWL : ARCH); }
  curved() { return { act: 'spin', dir: this.side() }; }
  straight() { const [, x0, y0] = this.p[0], [, x1, y1] = this.p[this.p.length - 1], dx = x1 - x0, dy = y1 - y0; return { act: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide' }; }
  // Too slow for a flick, but big and round enough that it can only be a curve.
  arc() { const p = this.p, t = p[p.length - 1][0] - p[0][0]; return this.len > this.k.arc && this.len / Math.max(8, t) > this.k.pace && this.curve() > 1.1; }

  add(t, x, y) {
    const q = this.near[this.near.length - 1]; if (q[1] === x && q[2] === y && t - q[0] < 24) return null;
    const gap = t - q[0] > GAP, v = this.pace(t, x, y), still = gap || v < STILL;
    if (this.called) { // already answered: only watch for a juke that keeps on curving
      if (still || t - this.called.t > this.k.open) { this.quiet = this.called.t + REST; this.called = null; this.start(t, x, y); return null; }
      this.push(t, x, y);
      if (this.called.side && this.curve() > 1) { this.called.side = false; return this.curved(); }
      return null;
    }
    if (gap) { const r = this.settle(q[0]); if (r) { this.quiet = this.called.t + REST; this.called = null; } this.start(t, x, y); return r; }
    if (t < this.quiet) { this.start(t, x, y); return null; }
    if (!this.armed && v < this.k.creep) { if (this.len < 12 || still) this.start(t, x, y); return null; } // creeping: this is where any swipe would begin
    if (this.armed && still) return this.call(t, this.verdict());
    this.push(t, x, y);
    if (!this.armed) { if (this.len > FLICK.px && this.len / Math.max(8, t - this.p[0][0]) > FLICK.speed) this.armed = t; else return this.arc() ? this.call(t, this.curved()) : null; }
    if (this.len > 42 && this.curve() > 1) return this.call(t, this.curved());
    const more = Math.abs(this.bend()) > BENT ? 3 : 1;
    if (this.len > LONG * more || t - this.armed > WAIT * more) return this.call(t, this.straight());
    return null;
  }
  // The thumb has stopped but not lifted, and a still thumb sends nothing: call this when it has been quiet for a while.
  settle(t = this.near[this.near.length - 1][0]) { return this.armed && !this.called ? this.call(t, this.verdict()) : null; }
  push(t, x, y) { const q = this.p[this.p.length - 1], d = Math.hypot(x - q[1], y - q[2]); if (d >= 5) { this.p.push([t, x, y]); this.len += d; } }
  verdict() { return this.curve() > 0.8 ? this.curved() : this.straight(); }
  call(t, r) { this.called = { t, side: r.act === 'left' || r.act === 'right' }; return r; }
  // Thumb lifted: whatever it was, it is over.
  end() { if (this.called) { const late = this.called.side && this.curve() > 0.8; this.called.side = false; return late ? this.curved() : null; } if (!this.armed) return this.arc() ? this.call(0, this.curved()) : null; return this.call(0, this.verdict()); }
  get busy() { return !!(this.armed || this.called); }
}
