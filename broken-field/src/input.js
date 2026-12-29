// Touch, tilt and keyboard, reduced to one small intent object.
import { Swipe, GAP } from './gesture.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEYS = { KeyJ: 'left', KeyQ: 'left', KeyL: 'right', KeyE: 'right', Space: 'jump', KeyI: 'jump', KeyK: 'spin', KeyR: 'spin', KeyC: 'slide', KeyX: 'slide', KeyF: 'stiff', KeyU: 'stiff', KeyT: 'truck', KeyO: 'truck' };
const REACH = 74, UNDER = 46; // stick travel sideways; how far below the thumb's resting point the stick is hinged
const TILT = 32;              // degrees of tip that send him square across the way you are looking
const HOLD = 90;                       // ms before a touch counts as holding to sprint

// Everything below comes down to one angle: which way to head, off the way you are looking.
const soft = (v, dead) => Math.sign(v) * Math.max(0, Math.abs(v) - dead) / (1 - dead);
// The stick points where he goes: a little to the side is a little off straight, down is back toward you, and it is one sweep all the way round.
export const pointing = (dx, dy) => Math.atan2(Math.sign(dx) * Math.max(0, Math.abs(dx) - 3), UNDER - Math.max(0, dy));
export const tipping = (deg) => soft(clamp(deg / TILT, -1, 1), 0.04) * Math.PI / 2;

export class Input {
  constructor(ui) {
    this.ui = ui; this.keys = new Set(); this.act = null; this.stick = null; this.show = null; this.touches = new Map();
    this.tilt = { on: false, zero: null, v: 0, seen: false }; this.onGo = () => {}; this.enabled = false; this.live = false; this.lean = 0; // live: the ball has been hiked
    this.held = false; this.mash = 0; this.shoved = this.freed = -1e9; this.onTap = () => {}; // held: somebody has hold of him
    const touched = (e) => { if (e.pointerType === 'touch') document.body.classList.add('touch'); };
    addEventListener('keydown', (e) => { if (e.repeat || !this.enabled) return; if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; this.keys.add(e.code); document.body.classList.remove('touch'); if (this.held) { this.tap(); e.preventDefault(); } else if (KEYS[e.code]) { this.act = KEYS[e.code]; e.preventDefault(); } if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp') this.onGo(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    const zone = ui.view;
    zone.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; touched(e); this.onGo(); this.tap(e.clientX, e.clientY); if (e.pointerType === 'mouse') return;
      try { zone.setPointerCapture(e.pointerId); } catch {}
      const swipe = new Swipe(e.timeStamp, e.clientX, e.clientY, this.tilting || this.sides, this.sides); swipe.dull = this.held; // a tap to break free is not the start of a swipe
      if (this.tilting || this.sides) { this.touches.set(e.pointerId, { swipe, since: performance.now(), side: this.sides ? this.sideAt(e.clientX) : 0 }); this.light(); return; } // either thumb, anywhere
      if (this.stick || (!this.one && e.clientX > innerWidth * 0.6)) return; // the right thumb's side
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t0: e.timeStamp, far: 0, swipe }; this.draw();
    });
    zone.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId), s = this.stick;
      if (t) { this.flick(t.swipe, e); return; }
      if (!s || s.id !== e.pointerId) return; const x = e.clientX, y = e.clientY;
      if (this.one) {
        s.far = Math.max(s.far, Math.hypot(x - s.x, y - s.y));
        if (this.flick(s.swipe, e) || s.swipe.called || e.timeStamp < s.swipe.quiet) { s.x = x; s.y = y; s.dx = s.dy = 0; this.draw(); return; } // start steering afresh from where it ends
        if (s.swipe.armed) return; // a flick in progress steers nothing
      }
      s.dx = x - s.x; s.dy = y - s.y;
      if (Math.abs(s.dx) > REACH) s.x = x - Math.sign(s.dx) * REACH; s.dx = clamp(s.dx, -REACH, REACH); if (Math.abs(s.dy) > 62) s.y = y - Math.sign(s.dy) * 62; s.dy = clamp(s.dy, -62, 62);
      this.draw();
    });
    const end = (e) => {
      const t = this.touches.get(e.pointerId), up = e.type === 'pointerup';
      if (t) { if (up) this.take(t.swipe.end()); this.touches.delete(e.pointerId); this.light(); return; }
      const s = this.stick; if (s?.id !== e.pointerId) return;
      if (this.one && up) { if (s.swipe.busy || e.timeStamp < s.swipe.quiet) this.take(s.swipe.end()); else if (this.live && !this.mashing && s.far < 12 && e.timeStamp - s.t0 < 220) this.take({ act: 'spin' }); }
      this.stick = null; this.draw();
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const b of ui.pad.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.enabled) return; touched(e); if (this.mashing) this.tap(e.clientX, e.clientY); else if (b.dataset.a === 'showboat') { this.show = e.pointerId; b.classList.add('held'); } else this.take({ act: b.dataset.a }); this.onGo(); });
    const drop = (e) => { if (this.show === e.pointerId) { this.show = null; ui.pad.querySelector('.held')?.classList.remove('held'); } };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    addEventListener('deviceorientation', (e) => { if (e.beta != null && e.gamma != null) this.tip(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0); });
  }
  // Which way is up, in device axes, then turned to match the screen.
  tip(beta, gamma, a) {
    const r = Math.PI / 180, ux = -Math.cos(beta * r) * Math.sin(gamma * r), uy = Math.sin(beta * r), T = this.tilt;
    const side = a === 90 ? -uy : a === 270 || a === -90 ? uy : a === 180 ? -ux : ux;
    T.raw = Math.asin(clamp(-side, -1, 1)) / r; T.zero ??= T.raw; T.v = tipping(T.raw - T.zero);
    if (!T.seen) { T.seen = true; this.dress(); }
  }
  // While somebody has hold of him every touch, anywhere on the glass, is a shove, and nothing else means anything. Taps that
  // land just after he is free are the last of the hammering, so for a moment they do nothing.
  grabbed(on) { if (on === this.held) return; this.held = on; this.mash = 0; if (on) this.act = null; else this.freed = performance.now(); }
  get mashing() { return this.held || performance.now() - this.freed < 300; }
  tap(x, y) { if (this.held) { this.mash = Math.min(3, this.mash + 1); this.onTap(x, y); } }
  take(r) { if (!r) return false; if (this.held) this.tap(); else this.act = r.act; return true; }
  flick(swipe, e) { if (swipe.dull && this.mashing) return false; let hit = false; swipe.seen = performance.now(); for (const c of e.getCoalescedEvents?.() || []) hit = this.take(swipe.add(c.timeStamp, c.clientX, c.clientY)) || hit; return this.take(swipe.add(e.timeStamp, e.clientX, e.clientY)) || hit; }
  // Upright phone, one thumb: drag to steer, flick for moves, tap to spin.
  get one() { return innerHeight > innerWidth; }
  // The phone is the steering wheel: hold anywhere to sprint, swipe for moves, no stick.
  get tilting() { return this.tilt.on && this.tilt.seen; }
  set tiltOn(v) { this.tilt.on = v; this.dress(); }
  // Tap or hold a side of the screen to steer that way, hold the middle to sprint, swipe up or down anywhere.
  get sides() { return !!this.sidesOn && !this.tilting; }
  set taps(v) { this.sidesOn = v; this.dress(); }
  // The whole edge counts, above and beside the box that is drawn: thumbs are not looking.
  sideAt(x) { const [l, r] = this.ui.boxes.map((b) => b.getBoundingClientRect()); return x <= l.right + 8 ? -1 : x >= r.left - 8 ? 1 : 0; }
  // With a thumb on each side the newest wins, so changing your mind needs no lifting first.
  get leaning() { let n = null; for (const t of this.touches.values()) if (t.side && !t.swipe.busy && !(t.swipe.dull && performance.now() - t.since < 220) && (!n || t.since >= n.since)) n = t; return n ? n.side : 0; }
  light() { const on = this.sides ? [...this.touches.values()].map((t) => t.side) : []; this.ui.boxes.forEach((b, i) => b.classList.toggle('on', on.includes(i ? 1 : -1))); }
  dress() { document.body.classList.toggle('tilting', this.tilting); document.body.classList.toggle('sides', this.sides); }
  // Hold the phone however is comfortable: that becomes straight ahead.
  recentre() { this.tilt.zero = this.tilt.raw ?? null; this.tilt.v = 0; }
  reset() { this.act = null; this.held = false; this.mash = 0; this.freed = -1e9; this.stick = null; this.show = null; this.touches.clear(); this.ui.pad.querySelector('.held')?.classList.remove('held'); this.keys.clear(); this.dress(); this.light(); this.draw(); }
  draw() { const s = this.stick, el = this.ui.stick; el.style.display = s ? 'block' : 'none'; if (!s) return; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.firstElementChild.style.transform = `translate(${s.dx}px,${clamp(s.dy, -50, 50)}px)`; el.classList.toggle('sp', s.dy < -26); }
  read() {
    const k = (...c) => c.some((x) => this.keys.has(x)), s = this.stick, now = performance.now();
    const side = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) || this.leaning, down = k('KeyS', 'ArrowDown');
    this.lean += clamp(side - this.lean, -1, 1) * Math.min(1, (now - (this.readAt || now)) / 70); this.readAt = now; // a tap of a key, or of a side, is a touch of steering
    let steer = down ? Math.atan2(side, -1) : this.lean * 1.15, hold = false;
    // a flick that ends with the thumb resting on the glass
    for (const w of [this.one && s?.swipe, ...[...this.touches.values()].map((t) => t.swipe)]) if (w && w.armed && !w.called && now - w.seen > GAP) this.take(w.settle());
    if (s) steer = pointing(s.dx, s.dy);
    if (this.tilting) { if (!side && !down) steer = this.tilt.v; }
    for (const t of this.touches.values()) hold ||= !t.side && now - t.since > HOLD;
    const out = { steer, sprint: hold || k('KeyW', 'ArrowUp', 'ShiftLeft', 'ShiftRight') || !!(s && s.dy < -26), showboat: k('KeyV', 'KeyZ') || this.show !== null, act: this.act };
    if (this.held) { out.act = null; if (this.mash && now - this.shoved > 28) { this.mash--; this.shoved = now; out.act = 'stiff'; } }
    this.act = null; return out;
  }
}
