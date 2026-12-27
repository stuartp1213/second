// Touch, tilt and keyboard, reduced to one small intent object.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEYS = { KeyJ: 'left', KeyQ: 'left', KeyL: 'right', KeyE: 'right', Space: 'jump', KeyI: 'jump', KeyK: 'spin', KeyR: 'spin', KeyC: 'slide', KeyX: 'slide', KeyF: 'stiff', KeyU: 'stiff', KeyT: 'truck', KeyO: 'truck', KeyS: 'turn', ArrowDown: 'turn' };
const PULL = 34; // how far down the stick goes to turn round
const FLICK = { px: 40, ms: 90, rest: 260 }; // one-handed: this far, this fast, then a pause

export class Input {
  constructor(ui) {
    this.ui = ui; this.keys = new Set(); this.act = null; this.stick = null; this.show = null; this.tilt = { on: false, zero: null, v: 0, seen: false }; this.onGo = () => {}; this.enabled = false; this.live = false; // live: the ball has been hiked
    addEventListener('keydown', (e) => { if (e.repeat || !this.enabled) return; if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; this.keys.add(e.code); document.body.classList.remove('touch'); if (KEYS[e.code]) { this.act = KEYS[e.code]; e.preventDefault(); } if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp') this.onGo(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    const zone = ui.view;
    zone.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; if (e.pointerType === 'touch') document.body.classList.add('touch');
      this.onGo(); if (this.stick || e.pointerType === 'mouse') return;
      if (!this.one && e.clientX > innerWidth * 0.6) return; // the right thumb's side
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t0: e.timeStamp, far: 0, hist: [[e.timeStamp, e.clientX, e.clientY]], rest: 0 };
      try { zone.setPointerCapture(e.pointerId); } catch {} this.draw();
    });
    zone.addEventListener('pointermove', (e) => {
      const s = this.stick; if (!s || s.id !== e.pointerId) return; const x = e.clientX, y = e.clientY;
      if (this.one) {
        for (const c of e.getCoalescedEvents?.() || [e]) s.hist.push([c.timeStamp, c.clientX, c.clientY]);
        while (s.hist.length > 2 && s.hist[0][0] < e.timeStamp - FLICK.ms) s.hist.shift();
        const [, hx, hy] = s.hist[0], fx = x - hx, fy = y - hy, ax = Math.abs(fx), ay = Math.abs(fy);
        s.far = Math.max(s.far, Math.hypot(x - s.x, y - s.y));
        if (e.timeStamp < s.rest) { s.x = x; s.y = y; s.dx = s.dy = 0; s.hist = [[e.timeStamp, x, y]]; this.draw(); return; } // the thumb coming back is not a second flick
        if (Math.max(ax, ay) > FLICK.px && Math.max(ax, ay) > 1.5 * Math.min(ax, ay)) {
          this.act = ax > ay ? (fx < 0 ? 'left' : 'right') : fy < 0 ? 'jump' : 'slide';
          s.rest = e.timeStamp + FLICK.rest; s.x = x; s.y = y; s.dx = s.dy = 0; this.draw(); return;
        }
      }
      s.dx = x - s.x; s.dy = y - s.y;
      if (Math.abs(s.dx) > 62) s.x = x - Math.sign(s.dx) * 62; s.dx = clamp(s.dx, -62, 62); if (Math.abs(s.dy) > 62) s.y = y - Math.sign(s.dy) * 62; s.dy = clamp(s.dy, -62, 62);
      if (!this.one) { if (s.dy > PULL && !s.pulled) { s.pulled = true; this.act = 'turn'; } else if (s.dy < 12) s.pulled = false; } // one turn per pull
      this.draw();
    });
    const end = (e) => { const s = this.stick; if (s?.id !== e.pointerId) return; if (this.one && e.type === 'pointerup' && this.live && !s.rest && s.far < 12 && e.timeStamp - s.t0 < 220) this.act = 'spin'; this.stick = null; this.draw(); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const b of ui.pad.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.enabled) return; if (e.pointerType === 'touch') document.body.classList.add('touch'); if (b.dataset.a === 'showboat') { this.show = e.pointerId; b.classList.add('held'); } else this.act = b.dataset.a; this.onGo(); });
    const drop = (e) => { if (this.show === e.pointerId) { this.show = null; ui.pad.querySelector('.held')?.classList.remove('held'); } };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    addEventListener('deviceorientation', (e) => {
      if (e.beta == null || e.gamma == null) return; this.tilt.seen = true;
      const a = screen.orientation?.angle ?? window.orientation ?? 0;
      // which way is up, in device axes, then turned to match the screen
      const r = Math.PI / 180, ux = -Math.cos(e.beta * r) * Math.sin(e.gamma * r), uy = Math.sin(e.beta * r);
      const side = a === 90 ? -uy : a === 270 || a === -90 ? uy : a === 180 ? -ux : ux;
      const raw = Math.asin(clamp(-side, -1, 1)) / r;
      this.tilt.raw = raw; this.tilt.zero ??= raw; this.tilt.v = clamp((raw - this.tilt.zero) / 20, -1, 1);
    });
  }
  // Upright phone, one thumb: drag to steer, flick for moves, tap to spin.
  get one() { return innerHeight > innerWidth; }
  // Hold the phone however is comfortable: that becomes straight ahead.
  recentre() { this.tilt.zero = this.tilt.raw ?? null; }
  reset() { this.act = null; this.stick = null; this.show = null; this.ui.pad.querySelector('.held')?.classList.remove('held'); this.keys.clear(); this.draw(); }
  draw() { const s = this.stick, el = this.ui.stick; el.style.display = s ? 'block' : 'none'; if (!s) return; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.firstElementChild.style.transform = `translate(${s.dx}px,${clamp(s.dy, -50, 50)}px)`; el.classList.toggle('sp', s.dy < -26); el.classList.toggle('tn', !this.one && s.dy > PULL); }
  read() {
    const k = (...c) => c.some((x) => this.keys.has(x)), s = this.stick;
    let steer = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    if (s) { const u = s.dx / 54; steer = Math.sign(u) * Math.min(1, Math.max(0, Math.abs(u) - 0.08) * 1.08); }
    if (this.tilt.on && this.tilt.seen && !(s && Math.abs(s.dx) > 14)) steer = this.tilt.v;
    const out = { steer: clamp(steer, -1, 1), sprint: k('KeyW', 'ArrowUp', 'ShiftLeft', 'ShiftRight') || (s && s.dy < -26), showboat: k('KeyV', 'KeyZ') || this.show !== null, act: this.act };
    this.act = null; return out;
  }
}
