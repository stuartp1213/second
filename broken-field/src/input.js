// Touch, tilt and keyboard, reduced to one small intent object.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEYS = { KeyJ: 'left', KeyQ: 'left', KeyL: 'right', KeyE: 'right', Space: 'jump', KeyI: 'jump', KeyK: 'spin', KeyR: 'spin', KeyC: 'slide', KeyX: 'slide', KeyF: 'stiff', KeyU: 'stiff', KeyT: 'truck', KeyO: 'truck' };

export class Input {
  constructor(ui) {
    this.ui = ui; this.keys = new Set(); this.act = null; this.stick = null; this.tilt = { on: false, zero: null, v: 0, seen: false }; this.onGo = () => {}; this.enabled = false;
    addEventListener('keydown', (e) => { if (e.repeat || !this.enabled) return; if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; this.keys.add(e.code); document.body.classList.remove('touch'); if (KEYS[e.code]) { this.act = KEYS[e.code]; e.preventDefault(); } if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp') this.onGo(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    const zone = ui.view;
    zone.addEventListener('pointerdown', (e) => { if (!this.enabled) return; if (e.pointerType === 'touch') document.body.classList.add('touch'); this.onGo(); if (this.stick || e.pointerType === 'mouse') return; if (e.clientX > innerWidth * 0.6) return; this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; try { zone.setPointerCapture(e.pointerId); } catch {} this.draw(); });
    zone.addEventListener('pointermove', (e) => { const s = this.stick; if (!s || s.id !== e.pointerId) return; s.dx = e.clientX - s.x; s.dy = e.clientY - s.y; if (Math.abs(s.dx) > 62) s.x = e.clientX - Math.sign(s.dx) * 62; s.dx = clamp(s.dx, -62, 62); this.draw(); });
    const end = (e) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.draw(); } };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const b of ui.pad.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.enabled) return; if (e.pointerType === 'touch') document.body.classList.add('touch'); this.act = b.dataset.a; this.onGo(); });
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
  // Hold the phone however is comfortable: that becomes straight ahead.
  recentre() { this.tilt.zero = this.tilt.raw ?? null; }
  reset() { this.act = null; this.stick = null; this.keys.clear(); this.draw(); }
  draw() { const s = this.stick, el = this.ui.stick; el.style.display = s ? 'block' : 'none'; if (!s) return; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.firstElementChild.style.transform = `translate(${s.dx}px,${clamp(s.dy, -50, 50)}px)`; el.classList.toggle('sp', s.dy < -26); el.classList.toggle('sh', s.dy > 32); }
  read() {
    const k = (...c) => c.some((x) => this.keys.has(x)), s = this.stick;
    let steer = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    if (s) { const u = s.dx / 54; steer = Math.sign(u) * Math.min(1, Math.max(0, Math.abs(u) - 0.08) * 1.08); }
    if (this.tilt.on && this.tilt.seen && !(s && Math.abs(s.dx) > 14)) steer = this.tilt.v;
    const out = { steer: clamp(steer, -1, 1), sprint: k('KeyW', 'ArrowUp', 'ShiftLeft', 'ShiftRight') || (s && s.dy < -26), showboat: k('KeyS', 'ArrowDown') || (s && s.dy > 32), act: this.act };
    this.act = null; return out;
  }
}
