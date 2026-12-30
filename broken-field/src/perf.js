// Keeps score of how well the game runs, all the time it is open, so there is something concrete to look at afterwards.
// It all stays in memory (and one copy in this app's own storage, in case it closes) until the player exports it from Settings.
export const VERSION = '0.9.0';
const KEY = 'gridblocked-perf', ROWS = 3600, now = () => performance.now(), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
// One row a second. Times are milliseconds; `late` counts frames that missed a 60 a second beat, `long` those over 50 ms.
export const COLS = ['t', 'scene', 'mode', 'fps', 'avg', 'p95', 'max', 'late', 'long', 'work', 'workMax', 'sim', 'gpu', 'calls', 'ktris', 'scale', 'men', 'jsMB', 'bat', 'room', 'status', 'ma', 'mv', 'cpu', 'pss', 'gfx', 'avail', 'hz', 'mhz', 'cpuC', 'gpuC', 'gpuBusy', 'gpuMhz'];
const LATE = 20, LONG = 50;

// A tally of times that can answer "how long did 95 in 100 take?" without keeping them all.
export class Tally {
  constructor() { this.b = new Uint32Array(401); this.n = this.sum = this.max = 0; }
  add(v) { this.b[Math.min(400, Math.max(0, Math.round(v * 4)))]++; this.n++; this.sum += v; if (v > this.max) this.max = v; }
  get mean() { return this.n ? this.sum / this.n : 0; }
  at(q) { let k = Math.ceil(this.n * q); if (!k) return 0; for (let i = 0; i < 401; i++) if ((k -= this.b[i]) <= 0) return i === 400 ? this.max : i / 4; return this.max; }
}
const lane = () => ({ dt: new Tally(), work: new Tally(), sim: new Tally(), gpu: new Tally(), late: 0, long: 0, calls: 0, tris: 0 });

export class Perf {
  // gl: the context, for timing the graphics chip where the phone allows it. phone: the Android app, if that is what we are in.
  constructor({ gl, phone = globalThis.Phone, store = globalThis.localStorage } = {}) {
    this.phone = phone?.vitals ? phone : null; this.store = store; this.t0 = now(); this.rows = []; this.scenes = []; this.marks = []; this.worst = []; this.sec = lane(); this.secAt = this.t0; this.idle = 0; this.about = {}; this.set = {}; this.v = {}; this.line = ''; this.bench = null;
    this.raf = new Tally(); this.lastRaf = 0; this.lastMark = null; this.stalls = 0; this.stallMs = 0; try { this.before = store?.getItem(KEY) || null; } catch { this.before = null; }
    this.gl = gl; this.ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2') || null; this.qs = []; this.nth = 0;
    try { const d = gl?.getExtension('WEBGL_debug_renderer_info'); this.about.gpu = gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER); this.about.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE); } catch { /* not told */ }
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { this.stalls++; this.stallMs += e.duration; if (e.duration > 120) this.mark('stall', Math.round(e.duration)); } }).observe({ type: 'longtask' }); } catch { /* not offered */ }
  }
  time() { return r2((now() - this.t0) / 1000); }
  // Something happened: kept so a slow moment can be matched with its cause.
  mark(what, info) { if (what !== 'stall') this.lastMark = { what, at: now() }; if (this.marks.length < 4000) this.marks.push(info === undefined ? [this.time(), what] : [this.time(), what, info]); }
  // A new stretch to be judged on its own: a level on a graphics setting, or a menu.
  scene(name, more = {}) { if (this.cur?.name === name) return this.cur; this.cur = this.scenes.find((s) => s.name === name); if (!this.cur) this.scenes.push(this.cur = { name, ...more, ...lane(), secs: 0 }); this.fresh = 3; return this.cur; }
  beat(t) { if (this.lastRaf && t - this.lastRaf < 100) this.raf.add(t - this.lastRaf); this.lastRaf = t; }
  skip() { this.fresh = 3; } // the clock was stopped: what comes next says nothing about speed
  // Wrap the drawing in these to time the graphics chip. Every third frame is plenty.
  gpuBegin() { if (!this.ext || this.q || ++this.nth % 3 || this.qs.length > 5) return; try { this.q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); } catch { this.ext = this.q = null; } }
  gpuEnd() {
    if (this.q) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.qs.push([this.q, this.cur]); this.q = null; }
    while (this.qs.length && this.gl.getQueryParameter(this.qs[0][0], this.gl.QUERY_RESULT_AVAILABLE)) { const [q, s] = this.qs.shift(), bad = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT), ms = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6; this.gl.deleteQuery(q); if (!bad && ms > 0 && ms < 500) { this.sec.gpu.add(ms); s?.gpu.add(ms); } }
  }
  // dt: since the last frame drawn. work: script time spent on this one. sim: the part of that spent on physics.
  frame(dt, work, sim, info) {
    if (this.fresh > 0) { this.fresh--; this.secAt = now(); this.sec = lane(); return; } // the first frames of anything are spent loading
    if (dt > 1000) return this.skip(); // we were asleep
    const idle = info.mode === 'menu'; // menus are drawn less often on purpose
    const s = this.cur; for (const l of s ? [this.sec, s] : [this.sec]) { l.dt.add(dt); l.work.add(work); l.sim.add(sim); if (dt > LATE && !idle) l.late++; if (dt > LONG && !idle) l.long++; }
    if (s) { s.calls = Math.max(s.calls, info.calls); s.tris = Math.max(s.tris, info.tris); }
    if (dt > 28 && info.mode !== 'menu') { const W = this.worst; if (W.length < 60 || dt > W[W.length - 1].dt) { W.push({ t: this.time(), dt: r1(dt), work: r1(work), sim: r1(sim), scene: s?.name, after: this.lastMark ? `${this.lastMark.what} ${Math.round(now() - this.lastMark.at)} ms before` : '' }); W.sort((a, b) => b.dt - a.dt); W.length = Math.min(60, W.length); } }
    const gone = now() - this.secAt; if (gone >= 1000) this.second(gone, info);
  }
  second(ms, info) {
    const l = this.sec, s = this.cur; this.sec = lane(); this.secAt = now(); if (s) s.secs += ms / 1000;
    try { const t = this.phone?.vitals(); if (t) this.v = JSON.parse(t); } catch { /* keep the last */ }
    const v = this.v, fps = l.dt.n * 1000 / ms, js = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    if (s && v.room != null) { s.room0 ??= v.room; s.room1 = v.room; s.roomTop = Math.max(s.roomTop || 0, v.room); } if (s && v.bat) { s.bat0 ??= v.bat; s.bat1 = v.bat; } if (s && v.gpuBusy != null) (s.busy ||= new Tally()).add(v.gpuBusy); if (s) s.scale = Math.min(s.scale ?? 9, info.scale); if (s && v.ma && v.mv && !v.plug) { s.watts = (s.watts || 0) + Math.abs(v.ma) * v.mv / 1e6; s.wattN = (s.wattN || 0) + 1; } if (s && v.pss) s.pss = Math.max(s.pss || 0, v.pss);
    this.line = [`${Math.round(fps)} fps`, `${r1(l.work.mean)} ms`, l.gpu.n ? `gpu ${r1(l.gpu.mean)} ms` : '', v.room != null ? `heat ${Math.round(v.room * 100)}%` : '', v.bat ? `${v.bat}°C` : ''].filter(Boolean).join(' · ');
    if (info.mode === 'menu' && ++this.idle % 5) return; // menus hardly matter
    this.rows.push([Math.round((now() - this.t0) / 100) / 10, this.scenes.indexOf(s), info.mode, r1(fps), r1(l.dt.mean), l.dt.at(0.95), r1(l.dt.max), l.late, l.long, r2(l.work.mean), r1(l.work.max), r2(l.sim.mean), l.gpu.n ? r1(l.gpu.mean) : null, info.calls, Math.round(info.tris / 1000), r2(info.scale), info.men, js, v.bat, v.room, v.status, v.ma, v.mv, v.cpu, v.pss, v.gfx, v.avail, v.hz, v.mhz, v.cpuC, v.gpuC, v.gpuBusy, v.gpuMhz].map((x) => x ?? null));
    if (this.rows.length > ROWS) this.rows.splice(0, this.rows.length - ROWS); if (v.status > (this.hot || 0)) this.mark('phone says it is hot', v.status); this.hot = v.status || 0; if (v.save && !this.saving) this.mark('battery saver is on'); this.saving = v.save;
  }
  get empty() { return !this.scenes.some((s) => s.name !== 'Menus' && s.dt.n > 8); }

  // ---- writing it up
  table() {
    const T = this.scenes.filter((s) => s.dt.n > 8).map((s) => ({ scene: s.name, secs: Math.round(s.secs), fps: r1(1000 / s.dt.mean), low1: r1(1000 / Math.max(1, s.dt.at(0.99))), late: r1(100 * s.late / s.dt.n), long: s.long, worst: Math.round(s.dt.max), work: r1(s.work.mean), work95: r1(s.work.at(0.95)), sim: r2(s.sim.mean), gpu: s.gpu.n ? r1(s.gpu.mean) : null, gpu95: s.gpu.n ? r1(s.gpu.at(0.95)) : null, busy: s.busy ? Math.round(s.busy.mean) : null, scale: s.scale ? r2(s.scale) : null, calls: s.calls, ktris: Math.round(s.tris / 1000), heat: s.room0 != null ? `${Math.round(s.room0 * 100)}>${Math.round(s.room1 * 100)}%` : null, bat: s.bat0 ? `${s.bat0}>${s.bat1}` : null, watts: s.wattN ? r1(s.watts / s.wattN) : null, pss: s.pss ?? null }));
    for (const k of Object.keys(T[0] || {})) if (T.every((q) => q[k] == null)) for (const q of T) delete q[k]; return T; // leave out what this phone will not say
  }
  // Milliseconds to draw one picture of level 100, and what leaving each thing out saves.
  costs(n) { const S = this.scenes.filter((s) => s.name.startsWith(`Cost ${n}: `) && s.dt.n > 8), ms = (s) => s.dt.mean / 2, all = S.filter((s) => s.name.includes('nothing')), base = all.reduce((a, s) => a + ms(s), 0) / (all.length || 1); return S.map((s) => ({ without: s.name.replace(/^.*: /, ''), ms: r2(ms(s)), saves: all.includes(s) ? null : r2(base - ms(s)) })); }
  report() {
    let dev = {}; try { dev = JSON.parse(this.phone?.about?.() || '{}'); } catch { /* go without */ }
    const about = { game: VERSION, when: new Date().toISOString(), minutes: r1((now() - this.t0) / 60000), ...dev, ...this.about, agent: globalThis.navigator?.userAgent, screen: globalThis.innerWidth ? [innerWidth, innerHeight, devicePixelRatio] : null, screenBeat: r1(this.raf.at(0.5)), stalls: [this.stalls, Math.round(this.stallMs)], gpuTimer: !!this.ext, settings: this.set }, T = this.table();
    return { about, table: T, bench: this.bench, cost: this.cost ?? null, worst: this.worst, marks: this.marks, cols: COLS, scenes: this.scenes.map((s) => s.name), rows: this.rows };
  }
  text() {
    const r = this.report(), a = r.about, cols = r.table.length ? Object.keys(r.table[0]) : [], cell = (v) => (v == null ? '-' : String(v)), wide = cols.map((c) => Math.max(c.length, ...r.table.map((q) => cell(q[c]).length))), row = (f) => cols.map((c, i) => (i ? f(c).padStart(wide[i]) : f(c).padEnd(wide[i]))).join('  ');
    return ['GridBlocked performance report', `Game ${a.game}, ${a.when}, open for ${a.minutes} minutes`, [a.maker, a.model, a.chip, a.android && 'Android ' + a.android, a.gpu].filter(Boolean).join(', ') || a.agent, `Settings: ${Object.entries(a.settings).map(([k, v]) => `${k} ${v}`).join(', ')}`, '',
      row((c) => c), ...r.table.map((q) => row((c) => cell(q[c]))), '', 'fps: average. low1: the slowest 1 in 100. late: percent of frames that missed a 60 a second beat. work: script ms per frame. busy: percent of the time the graphics chip was working. scale: sharpness it dropped to.', 'heat: 100% is where the phone starts slowing itself down a lot. bat: battery, in Celsius.', '', ...(r.cost ? ['Level 100 flat out: milliseconds a picture, and what leaving things out saves', ...r.cost.map((c) => `  without ${c.without.padEnd(18)}${String(c.ms).padStart(6)}${c.saves == null ? '' : '   saves ' + c.saves}`), ''] : []),
      'Slowest moments', ...r.worst.slice(0, 12).map((w) => `  ${w.t}s  ${w.dt} ms (${w.work} script)  ${w.scene}  ${w.after}`), '', 'No names, accounts or serial numbers are in this file. The rest is for reading by machine.', 'DATA', JSON.stringify(r), ...(this.before ? ['BEFORE', this.before] : [])].join('\n');
  }
  // One copy kept in case the game is closed, or closes itself, before anyone thinks to export.
  stash() { if (this.empty) return; try { const r = this.report(); r.rows = r.rows.slice(-1200); r.marks = r.marks.slice(-600); this.store?.setItem(KEY, JSON.stringify(r)); } catch { /* full, or not allowed */ } }
  get name() { return `GridBlocked report ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '')}.txt`; }
}

// The speed test: the same stretches every time, so two phones or two versions can be compared.
// Then level 100 flat out, each picture drawn twice over so that no screen is fast enough to hide the answer, without one thing at a time.
export const LEGS = [['high', 0], ['high', 49], ['high', 99], ['medium', 99], ['low', 99], ...['nothing', 'reflections', 'smooth edges', 'fine shadows', 'grass blades', 'glow and blur', 'fine resolution', 'nothing, again'].map((w) => ['high', 99, w])].map(([q, li, without]) => ({ q, li, without, secs: without ? 6 : 9 }));
// Somebody to run it: weaves, dodges and never stops.
export function pilot(w) {
  const p = w.player, out = { steer: Math.max(-0.6, Math.min(0.6, -p.x * 0.06 + 0.25 * Math.sin(w.t * 1.7))) - Math.atan2(Math.sin(p.view), Math.cos(p.view)), go: true, act: null }; p.stamina = 1;
  if (w.grips.length) out.act = 'spin'; else if (!p.move && p.cool <= 0) for (const d of w.defenders) if ((d.st === 'commit' || d.st === 'dive') && w.contact(d) < 0.45) out.act = d.T.low ? 'jump' : d.x > p.x ? 'left' : 'right';
  return out;
}
