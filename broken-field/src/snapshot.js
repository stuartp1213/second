// Flat copies of everything that moves, and a ring buffer of them for replays.
import { N } from './body.js';

export const sizeOf = (w) => (1 + w.defenders.length) * N * 3 + w.props.length * 7 + 3 + 2 * (1 + w.defenders.length);

// Write world state into out, `back` seconds before the latest step (for smooth slow motion).
export function capture(w, out, back = 0) {
  let o = 0;
  for (const a of [w.player, ...w.defenders]) { const { x, v } = a.body; for (let i = 0; i < N * 3; i++) out[o++] = x[i] - v[i] * back; }
  for (const p of w.props) { for (let i = 0; i < 3; i++) out[o++] = p.p[i]; for (let i = 0; i < 4; i++) out[o++] = p.q[i]; }
  for (let i = 0; i < 3; i++) out[o++] = w.ball.x[i];
  for (const a of [w.player, ...w.defenders]) out[o++] = a.gaze;
  for (const a of [w.player, ...w.defenders]) out[o++] = a.body.limp && a.limpT < 2.2 ? 1 : 0; // knocked out?
  return out;
}

export class Tape {
  constructor(world, seconds = 4.5) { this.n = Math.floor(seconds * 60); this.size = sizeOf(world); this.f = Array.from({ length: this.n }, () => new Float32Array(this.size)); this.held = new Uint8Array(this.n); this.hand = new Int8Array(this.n); this.count = 0; }
  push(w) { const i = this.count % this.n; capture(w, this.f[i]); this.held[i] = w.ball.held ? 1 : 0; this.hand[i] = w.player.hand; this.count++; }
  get length() { return Math.min(this.count, this.n) / 60; }
  // read at t seconds from the start of the tape
  read(t, out) {
    const start = Math.max(0, this.count - this.n), last = this.count - 1, u = Math.min(last - start, Math.max(0, t * 60)), k = Math.floor(u), a = this.f[(start + k) % this.n], b = this.f[(start + Math.min(k + 1, last - start)) % this.n], m = u - k;
    for (let i = 0; i < this.size; i++) out[i] = a[i] + (b[i] - a[i]) * m;
    return { held: !!this.held[(start + k) % this.n], hand: this.hand[(start + k) % this.n] };
  }
}
