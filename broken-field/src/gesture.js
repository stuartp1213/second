// Tells flicks from drags. Feed it a thumb's path point by point; it answers
// { act: 'left' | 'right' | 'jump' | 'slide' } as soon as it is sure, once per
// stroke. However the rest of the stroke curls, the way it set off is what counts.
const LONG = 78, WAIT = 62;                      // called after this many px, or ms after it became a flick
const PLAIN = 0.45;                              // or at once, when it is this close to straight across or straight up
const STILL = 0.05;                              // px per ms: the thumb has stopped
export const GAP = 60;                           // and so it has after this many ms without a sample
export const REST = 300;                         // the thumb coming back is not a second flick
// What makes a flick: how far, how fast (px per ms), below what speed it has not begun, and how long before a new one may start.
// Where the thumb also steers it has to be brisk; where it only swipes, easy does it.
const STEERS = { px: 34, speed: 0.42, creep: 0.2, open: 600 }, SWIPES = { px: 30, speed: 0.2, creep: 0.08, open: 2000 };

export class Swipe {
  // free: this thumb does not steer. upright: only up and down mean anything, and a sideways slide is nothing at all.
  constructor(t, x, y, free = false, upright = false) { this.k = free ? SWIPES : STEERS; this.upright = upright; this.quiet = 0; this.called = 0; this.start(t, x, y); }
  start(t, x, y) { this.from = this.at = [t, x, y]; this.armed = 0; this.len = 0; this.near = [[t, x, y]]; }
  // Speed over the last few samples; one alone is mostly noise.
  pace(t, x, y) { const q = this.near; q.push([t, x, y]); while (q.length > 2 && t - q[1][0] >= 32) q.shift(); return Math.hypot(x - q[0][1], y - q[0][2]) / Math.max(1, t - q[0][0]); }
  push(t, x, y) { const d = Math.hypot(x - this.at[1], y - this.at[2]); if (d >= 5) { this.at = [t, x, y]; this.len += d; } }
  call(t) {
    const dx = this.at[1] - this.from[1], dy = this.at[2] - this.from[2];
    if (this.upright) { if (Math.abs(dx) > 1.3 * Math.abs(dy)) { this.start(...this.at); return null; } this.called = t || 1; return { act: dy < 0 ? 'jump' : 'slide' }; } // thumbs at the edges swing in arcs, so be generous
    this.called = t || 1; return { act: Math.abs(dx) > 0.75 * Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide' };
  }

  add(t, x, y) {
    const [qt, qx, qy] = this.near[this.near.length - 1]; if (qx === x && qy === y && t - qt < 24) return null;
    const gap = t - qt > GAP, v = this.pace(t, x, y), still = gap || v < STILL;
    if (this.called) { if (still || t - this.called > this.k.open) { this.quiet = this.called + REST; this.called = 0; this.start(t, x, y); } return null; }
    if (gap) { const r = this.settle(qt); if (r) { this.quiet = this.called + REST; this.called = 0; } this.start(t, x, y); return r; }
    if (t < this.quiet) { this.start(t, x, y); return null; }
    if (!this.armed && v < this.k.creep) { if (this.len < 12 || still) this.start(t, x, y); return null; } // creeping: this is where any flick would begin
    if (this.armed && still) return this.call(t);
    this.push(t, x, y);
    if (!this.armed) { if (this.len > this.k.px && this.len / Math.max(8, t - this.from[0]) > this.k.speed) this.armed = t; else return null; }
    return this.len > LONG || t - this.armed > WAIT || this.plain ? this.call(t) : null;
  }
  // The thumb has stopped but not lifted, and a still thumb sends nothing: call this when it has been quiet for a while.
  settle(t = this.near[this.near.length - 1][0]) { return this.armed && !this.called ? this.call(t) : null; }
  end() { return this.settle(); }
  get plain() { const a = Math.abs(this.at[1] - this.from[1]), b = Math.abs(this.at[2] - this.from[2]); return (this.upright ? a : Math.min(a, b)) < PLAIN * (this.upright ? b : Math.max(a, b)); }
  get busy() { return !!(this.armed || this.called); }
}
