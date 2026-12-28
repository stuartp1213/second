// Everything you see. Reads flat snapshots of joint positions (see snapshot.js)
// so live play and slow-motion replays go through the same path.
// players.js, stadium.js, sky.js, weather.js and post.js each do one job; this
// is the camera, the props, the sparks and the order it all happens in.
import * as T from '../vendor/three.module.min.js';
import { J, N } from './body.js';
import { PROPS } from './props.js';
import { HALF_W, YD } from './world.js';
import { edges } from './routes.js';
import { LOOKS, HERO, KITS } from './looks.js';
import { AIR, lit, flat, sheer, canvas, noise } from './materials.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Weather } from './weather.js';
import { Players, NEAR, MAX, SNOW } from './players.js';
import { HYPE, WAVE, HOME, AWAY } from './crowd.js';
import { buildStadium, follow, MIRROR, FEET, merge, tint, box, cyl, cap } from './stadium.js';

// Three grades of picture. ratio: most screen pixels per CSS pixel; mirror: size of the wet-turf reflection.
const DROP = { at: new T.Vector3(), dir: new T.Vector3(), up: new T.Vector3(0, 1, 0), size: new T.Vector3(), q: new T.Quaternion() };
export const QUALITY = {
  high: { ratio: 2, samples: 4, shadow: 2048, mirror: 0.4, grass: 15000, rain: 1, big: true, levels: 5, space: 0.94, upper: 0.97, near: 26, flags: 34 },
  medium: { ratio: 1.5, samples: 4, shadow: 1024, mirror: 0.25, grass: 6000, rain: 0.6, big: false, levels: 5, space: 1.1, upper: 0.7, near: 16, flags: 50 },
  low: { ratio: 1, samples: 0, shadow: 1024, mirror: 0, grass: 0, rain: 0.4, big: false, levels: 4, space: 1.4, upper: 0.45, near: 0, flags: 90 },
};
const pads = (l) => l.map(([g, c]) => tint(g, c)), NAVY = 0x23203c;
const PROP_GEO = {
  cone: () => pads([[cyl(0.03, 0.13, 0.42, 0.02, 22), 0xff5208], [cyl(0.071, 0.099, 0.09, 0.03, 22), 0xf4f4f4], [box(0.32, 0.035, 0.32, 0, -0.222), 0xe04404]]),
  cooler: () => pads([[cyl(0.31, 0.28, 0.6, -0.08, 26), 0xffa000], [cyl(0.33, 0.33, 0.13, 0.28, 26), 0xf4f4f4], [cyl(0.316, 0.31, 0.12, 0, 26), 0x0f9fb4], [box(0.07, 0.08, 0.1, 0, -0.26, 0.3), 0xf4f4f4], [cyl(0.05, 0.05, 0.05, 0.36, 12), 0x202230]]),
  hurdle: () => pads([...[0, 1, 2, 3, 4, 5].map((i) => [box(2.2 / 6, 0.2, 0.05, -1.1 + 2.2 / 12 + i * 2.2 / 6, 0.28), i % 2 ? 0xf6f6f6 : 0xff1f5c]), ...[-1, 1].flatMap((s) => [[cyl(0.032, 0.032, 0.68, -0.04, 10).translate(s * 0.95, 0, 0), 0x3b3f55], [box(0.07, 0.05, 0.5, s * 0.95, -0.35), 0x3b3f55]])]),
  bench: () => pads([[box(2.7, 0.07, 0.48, 0, 0.215), 0x9fb0bd], ...[-1, 1].flatMap((s) => [[box(0.06, 0.42, 0.06, s, -0.04, 0.16), 0x3b3f55], [box(0.06, 0.42, 0.06, s, -0.04, -0.16), 0x3b3f55], [box(0.07, 0.05, 0.44, s, 0.16), 0x3b3f55]]), [box(2.7, 0.012, 0.08, 0, 0.253), 0x18aebf]]),
  dummy: () => pads([[new T.CapsuleGeometry(0.27, 0.85, 8, 24).translate(0, 0.14, 0), 0xffbe08], [cyl(0.276, 0.276, 0.2, 0.32, 24), 0xf2264a], [cyl(0.276, 0.276, 0.09, 0, 24), 0xf2264a], [cyl(0.26, 0.32, 0.18, -0.77, 24), NAVY]]),
  wall: () => pads([...Array.from({ length: 8 }, (_, i) => [new T.CapsuleGeometry(0.2, 0.78, 6, 14).translate(-1.77 + i * 0.505, 0, 0), [0xff2470, 0xf4f4f4][i % 2]]), [box(4, 0.16, 0.3, 0, -0.5), NAVY], [box(4, 0.07, 0.42, 0, 0.1), NAVY]]),
  sled: () => pads([[box(3.2, 0.1, 0.12, 0, -0.68, -0.42), NAVY], [box(3.2, 0.1, 0.12, 0, -0.68, 0.42), NAVY], [cyl(0.05, 0.05, 3.1, 0, 10).rotateZ(Math.PI / 2).translate(0, 0.45, -0.3), 0x4a4e66], ...[-1.1, 0, 1.1].flatMap((x, i) => [[new T.CapsuleGeometry(0.29, 0.6, 7, 18).translate(x, 0, 0.18), [0xff7200, 0x0f9fb4, 0xff7200][i]], [cyl(0.05, 0.05, 1.1, -0.1, 10).translate(x, 0, -0.3), 0x4a4e66], [box(0.1, 0.1, 0.95, x, -0.66), NAVY]])]),
};

const X = new T.Vector3(), Y = new T.Vector3(), M = new T.Matrix4(), V = new T.Vector3(), HIDE = new T.Matrix4().makeScale(0, 0, 0), C = new T.Color();

export class View {
  set seeThroughFrom(m) { NEAR.value = m; } // reset to 0 before each camera runs; below 0 it goes for the runner as well
  constructor(el, quality = 'high') {
    const r = this.r = new T.WebGLRenderer({ canvas: el, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.toneMapping = T.NoToneMapping; noise();
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(60, 1, 0.12, 700); this.eye = new T.PerspectiveCamera(); this.eye.isMirror = true; this.eye.layers.set(1);
    this.camPos = new T.Vector3(0, 3, 8); this.camAt = new T.Vector3(0, 1, -5); this.shake = 0; this.fov = 60; this.dirX = 0; this.dirZ = -1;
    this.sun = new T.DirectionalLight(0xffffff, 2); this.sun.castShadow = true; const s = this.sun.shadow; s.camera.left = -15; s.camera.right = 15; s.camera.top = 20; s.camera.bottom = -14; s.camera.near = 1; s.camera.far = 90; s.bias = -0.0006; s.normalBias = 0.02;
    this.back = new T.DirectionalLight(0xffffff, 1); this.hemi = new T.HemisphereLight(0xffffff, 0x88cc88, 0.4); for (const l of [this.sun, this.back, this.hemi]) l.layers.enable(1); this.scene.add(this.sun, this.sun.target, this.back, this.back.target, this.hemi);
    this.uHype = HYPE; this.focus = 0; this.gore = true; this.calm = false; this.time = 0; this.set = new T.Group(); this.scene.add(this.set); this.wasAt = new T.Vector3(); this.feet = new Float32Array(MAX * 2);
    this.sky = new Sky(r); this.sky.dome.layers.enable(1); this.scene.add(this.sky.dome); this.post = new Post(r); this.players = new Players(this.scene); this.buildProps(); this.buildFx(); this.scene.add(this.post.tail); this.quality = quality;
  }
  // Changing it rebuilds the ground on the next setScene.
  set quality(k) { this.grade = QUALITY[k] ? k : 'high'; const q = this.q = { ...QUALITY[this.grade] }; this.ratio = Math.min(devicePixelRatio || 1, q.ratio); this.post.samples = q.samples; this.post.plain = false; this.post.levels = q.levels; this.post.main?.dispose(); this.post.main = null; const sh = this.sun.shadow; if (sh.mapSize.x !== q.shadow) { sh.mapSize.set(q.shadow, q.shadow); sh.map?.dispose(); sh.map = null; } this.lookName = null; this.resize(); }
  // Struggling to keep up: give a little away, least noticeable first. Returns false when there is nothing left to give.
  ease() { const q = this.q; if (this.ratio > 1.3) this.ratio *= 0.85; else if (q.mirror > 0.26) q.mirror = 0.25; else if (this.ratio > 1) this.ratio = Math.max(1, this.ratio * 0.85); else if (this.stad?.grass?.visible) this.stad.grass.visible = false; else if (q.mirror) q.mirror = 0; else if (this.post.samples) this.post.samples = 0; else if (this.ratio > 0.75) this.ratio *= 0.85; else return false; this.resize(); return true; }
  // For finding out what each thing costs: the picture without it.
  without(what) {
    const q = this.q, sh = this.sun.shadow; if (what === 'reflections') q.mirror = 0; if (what === 'smooth edges') this.post.samples = 0; if (what === 'grass blades' && this.stad?.grass) this.stad.grass.visible = false; if (what === 'glow and blur') this.post.plain = true;
    if (what === 'fine shadows') { sh.mapSize.set(1024, 1024); sh.map?.dispose(); sh.map = null; } if (what === 'fine resolution') this.ratio = Math.min(this.ratio, 1.5); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.post.size(w * this.ratio, h * this.ratio);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.portrait = h > w; this.cut = true;
  }

  // Build a matrix at o with up axis u and approximate right axis r.
  basis(ox, oy, oz, ux, uy, uz, rx, ry, rz, s) {
    Y.set(ux, uy, uz).normalize(); X.set(rx, ry, rz); X.addScaledVector(Y, -X.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(Y, -Y.x);
    X.normalize(); V.crossVectors(X, Y); M.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), V.multiplyScalar(s)); M.setPosition(ox, oy, oz); return M;
  }
  paint(world, foe, hero) { this.players.paint(world, foe, hero); this.feet.fill(1); }

  // ----------------------------------------------------------------- props
  buildProps() {
    this.propM = {}; const mat = lit({ vertexColors: true, roughness: 0.42 }, { key: 'prop', fs: 'float gR = .42;', f: [['color_fragment', '#include <color_fragment>\n{ vec4 d = texture2D(uNoise, vAir.xz * .6 + vAir.y * .8); float mud = smoothstep(.45, .0, vAir.y) * smoothstep(.35, .7, d.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .09, .045), .5 * mud); gR = mix(.36 + .25 * d.g, .16, uWet); }'], ['roughnessmap_fragment', 'float roughnessFactor = gR;']] });
    for (const k of Object.keys(PROPS)) { const m = new T.InstancedMesh(merge(PROP_GEO[k]()), mat, 48); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.layers.enable(1); this.scene.add(m); this.propM[k] = m; }
  }
  drawProps(snap, off, kinds) {
    const n = {}, Q = this._q ||= new T.Quaternion(), S = this._s ||= new T.Vector3(1, 1, 1);
    for (let i = 0; i < kinds.length; i++) { const a = off + i * 7, k = kinds[i], c = n[k] = (n[k] ?? -1) + 1; V.set(snap[a], snap[a + 1], snap[a + 2]); Q.set(snap[a + 3], snap[a + 4], snap[a + 5], snap[a + 6]).normalize(); M.compose(V, Q, S); this.propM[k].setMatrixAt(c, M); }
    for (const k in this.propM) { const m = this.propM[k]; m.count = (n[k] ?? -1) + 1; m.instanceMatrix.needsUpdate = true; }
  }

  // --------------------------------------------------------------- setting
  // colours: what the home and away fans wear.
  setScene(lookName, world, venue = 'bowl', colours = {}) {
    const L = LOOKS[lookName], q = this.q, key = [lookName, venue, colours.home, colours.away].join(); this.look = L;
    if (this.lookName !== key) {
      this.lookName = key; this.crowdUp = 0.2; this.crowdDown = 0; if (this.stad) { this.set.remove(this.stad.g); this.stad.g.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.dispose?.(); }); }
      AIR.uWet.value = L.wet || 0; SNOW.value = L.weather === 'snow' ? 1 : 0; L.weather === 'snow' ? this.uSoil.value.set(0.16, 0.26, 0.2) : this.uSoil.value.set(0.13, 0.075, 0.035); this.scene.environment = this.sky.set(L, L.lamp > 3 ? L.lamp * 1.5 : 0); this.scene.environmentIntensity = L.env;
      this.sun.color.setHex(L.sun); this.sun.intensity = L.sunI; this.hemi.color.setHex(L.top).lerp(C.setHex(0xffffff), 0.5); this.hemi.groundColor.setHex(L.ground); this.hemi.intensity = 0.5; this.back.color.setHex(L.back[0]); this.back.intensity = L.back[1]; this.players.rim(L.rim);
      this.stad = buildStadium(L, q, venue, colours); this.set.add(this.stad.g); this.wx = new Weather(L, this.stad.g, q.rain, this.calm); this.wx.onThunder = (s) => this.onThunder?.(s);
    }
    if (this.extra) { this.set.remove(this.extra); this.extra.traverse((o) => o.geometry?.dispose()); }
    const g = this.extra = new T.Group(); this.set.add(g); this.mudM ||= [[0x2e1c0e, 0.6], [0x3d2614, 0.22], [0x4a3019, 0.1]].map(([color, roughness]) => lit({ color, roughness }, { key: 'mud', f: [['normal_fragment_maps', '{ vec2 q = (texture2D(uNoise, vAir.xz * 1.4).rg - .5) * .8 * roughness; normal = normalize((viewMatrix * vec4(normalize(vec3(q.x, 1., q.y)), 0.)).xyz); }']] }));
    for (const m of world.mud) { const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = 1 + 0.1 * Math.sin(a * 5 + m.x) + 0.07 * Math.sin(a * 3 + m.z) + 0.03 * Math.sin(a * 11 + m.x * 2); pts.push(new T.Vector2(Math.cos(a) * m.rx * r, Math.sin(a) * m.rz * r)); }
      const s = new T.ShapeGeometry(new T.Shape(pts)).rotateX(-Math.PI / 2); [[1.08, 0.012], [1, 0.018], [0.62, 0.022]].forEach(([k, y], i) => { const p = new T.Mesh(s, this.mudM[i]); p.scale.set(k, 1, k); p.position.set(m.x, y, m.z); p.receiveShadow = true; p.renderOrder = 3; g.add(p); }); }
    this.zones = world.zones.map((z) => { const f = new T.Mesh(new T.PlaneGeometry(z.w * 2, z.l * 2).rotateX(-Math.PI / 2), sheer({ map: this.panel(z.pts) }, { key: 'panel' })); f.position.set(z.x, 0.03, z.z); f.renderOrder = 8; f.userData = { z }; g.add(f); return f; });
    this.verges = world.route ? this.redGround(world.route) : null; if (this.verges) g.add(this.verges);
    this.fxClear(); this.cut = true;
  }
  // Ground you may not run on: a hot line where it starts, fading into the grass, and a low curtain of light so it shows from down here.
  redGround(R) {
    const pos = [], col = [], idx = [], OFF = [0, 0.34, 0.5, 1.9, 5, 99], AL = [1, 1, 0.84, 0.62, 0.36, 0.3], strip = (rows) => { const n = rows[0].length, o = pos.length / 3; rows.forEach((r) => r.forEach(([x, y, z, a, hot]) => { pos.push(x, y, z); col.push(hot ? 1.7 : 0.86, hot ? 0.05 : 0.012, hot ? 0.06 : 0.018, a); })); for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = o + i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } };
    for (const e of edges(R)) {
      const P = []; for (let i = 0; i + 1 < e.pts.length; i++) { const [a, b] = [e.pts[i], e.pts[i + 1]], n = Math.max(1, Math.ceil((b[1] - a[1]) / 2)); for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } P.push(e.pts[e.pts.length - 1]);
      const far = ([, y]) => { if (!e.isle) return e.out * HALF_W; const I = e.isle; let i = 1; while (i < I.length - 1 && I[i][0] < y) i++; const t = (y - I[i - 1][0]) / (I[i][0] - I[i - 1][0]); return I[i - 1][1] + (I[i][1] - I[i - 1][1]) * t; };
      const deep = (q) => Math.max(0, (far(q) - q[0]) * e.out); strip(P.map((q) => { const d = deep(q); return OFF.map((o, j) => [q[0] + e.out * Math.min(o, d), 0.026, -q[1] * YD, AL[j], j < 2]); }));
      strip(P.map((q) => { const k = Math.min(1, deep(q) / 1.2); return [[q[0], 0.02, -q[1] * YD, 0.7 * k, true], [q[0], 0.22, -q[1] * YD, 0.26 * k, true], [q[0], 0.62, -q[1] * YD, 0, false]]; }));
    }
    const m = new T.BufferGeometry(); m.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); m.setAttribute('color', new T.Float32BufferAttribute(col, 4)); m.setIndex(idx); const f = new T.Mesh(m, sheer({ vertexColors: true, side: T.DoubleSide }, { key: 'verge' })); f.renderOrder = 7; f.frustumCulled = false; return f;
  }
  // What just happened, as far as the crowd is concerned: 'up' (everyone out of their seats), 'down' (heads in hands), 'wave'.
  react(what, secs = 2.5) { if (what === 'wave') { if (WAVE.value < 0) this.waveT = 0; } else { this.mood = what; this.moodT = secs; } }
  stepCrowd(dt) {
    this.moodT = Math.max(0, (this.moodT || 0) - dt); const h = HYPE.value, on = this.moodT > 0, up = on && this.mood === 'up' ? 1 : on ? 0.12 : 0.1 + 0.75 * h, down = on && this.mood === 'down' ? 1 : 0, k = Math.min(1, dt * 5);
    HOME.uUp.value += (up - HOME.uUp.value) * k; HOME.uDown.value += (down - HOME.uDown.value) * k; AWAY.uUp.value += ((down ? 1 : on ? 0.05 : 0.1 + 0.3 * h) - AWAY.uUp.value) * k; AWAY.uDown.value += ((on && this.mood === 'up' ? 1 : 0) - AWAY.uDown.value) * k; // one end's joy is the other's misery
    if (this.waveT != null) { this.waveT += dt / 9; WAVE.value = this.waveT; if (this.waveT > 1.4) { this.waveT = null; WAVE.value = -1; } else WAVE.value = this.waveT % 1; } else WAVE.value = -1;
  }
  screen(a, b) { this.stad?.screen(a, b); }
  panel(pts) { return (this._pan ||= {})[pts] ||= canvas(512, 368, (c, w, h) => { const [a, b] = pts >= 800 ? ['#ff2f8e', '#ffd3e8'] : pts >= 400 ? ['#ffab00', '#fff2c4'] : ['#0fd3c0', '#d6fff8']; c.globalAlpha = 0.72; c.fillStyle = a; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 40); c.fill(); c.globalAlpha = 1; c.strokeStyle = b; c.lineWidth = 14; c.stroke(); c.lineWidth = 16; c.lineJoin = 'round'; for (const y of [58, 286]) { c.beginPath(); c.moveTo(w / 2 - 74, y + 26); c.lineTo(w / 2, y); c.lineTo(w / 2 + 74, y + 26); c.stroke(); } c.font = '190px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#1a1433'; c.lineWidth = 20; c.strokeText(pts, w / 2, h / 2 + 6); c.fillStyle = '#fff'; c.fillText(pts, w / 2, h / 2 + 6); }); }
  chevrons() { return this._ch ||= canvas(128, 256, (c, w, h) => { c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 22; for (let y = -20; y < h + 60; y += 64) { c.beginPath(); c.moveTo(8, y + 44); c.lineTo(w / 2, y); c.lineTo(w - 8, y + 44); c.stroke(); } c.lineWidth = 8; c.strokeRect(0, 0, w, h); }); }

  // Streaks of air when he is flying.
  stepWind(dt) {
    const c = this.cam.position, fx = this.dirX, fz = this.dirZ, w = this.wind, wrap = (v, mid, len) => mid + (((v - mid) % len) + len * 1.5) % len - len / 2, k = Math.max(0, (this.rush || 0) - 0.35) / 0.65; w.m.visible = k > 0.01; if (!w.m.visible) return;
    w.m.material.opacity = 0.2 * k; w.z += dt * (14 + 12 * k); w.p.forEach((q, i) => { const d = wrap(q[2] - w.z, 11, 26); X.set(-fz, 0, fx); V.set(c.x + X.x * q[0] + fx * d, q[1], c.z + X.z * q[0] + fz * d); Y.set(1, 1, (0.7 + 1.9 * k) * q[3]); M.makeRotationY(Math.atan2(-fx, -fz)).scale(Y).setPosition(V); w.m.setMatrixAt(i, M); }); w.m.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------- fx
  buildFx() {
    const n = this.fxN = 320; this.fx = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), lit({ roughness: 0.3 }, { key: 'fx', end: 'moving' }), n); this.fx.frustumCulled = false; this.fx.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.fx.castShadow = true;
    this.fxP = Array.from({ length: n }, () => ({ l: 0 })); this.fxI = 0; this.scene.add(this.fx);
    const sp = []; for (let k = 0; k < 9; k++) { const a = k * 2.4, r = k ? 0.75 + 0.4 * (k % 3) : 0; sp.push(new T.CircleGeometry(k ? 0.12 + 0.09 * (k % 4) : 0.85, 16).translate(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    this.splN = 220; this.splI = 0; this.spl = new T.InstancedMesh(merge(sp).rotateX(-Math.PI / 2), lit({ color: 0x8a0010, roughness: 0.12, polygonOffset: true, polygonOffsetFactor: -2 }, { key: 'splat' }), this.splN); this.spl.count = 0; this.spl.frustumCulled = false; this.spl.receiveShadow = true; this.scene.add(this.spl);
    // torn turf: soil shows through, ragged at the edges, with a lip of thrown-up grass
    this.mkN = 180; this.mkI = 0; const mg = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); mg.setAttribute('which', new T.InstancedBufferAttribute(new Float32Array(this.mkN * 2), 2)); this.uSoil = { value: new T.Vector3() };
    const mm = lit({ transparent: true, depthWrite: false, roughness: 0.95 }, { key: 'mark', end: 'clear', uniforms: { uSoil: this.uSoil }, vs: 'attribute vec2 which; varying vec4 vMk;', fs: 'uniform vec3 uSoil; varying vec4 vMk; float mkH = 0.;', v: [['begin_vertex', 'vec3 transformed = position; vMk = vec4(position.xz, which);']], f: [['color_fragment', `vec2 q = vMk.xy; float n = texture2D(uNoise, vAir.xz * 1.6 + vMk.w).r, n2 = texture2D(uNoise, vAir.xz * 5.7).g, a; if (vMk.z > .5) { float gouge = max(1. - abs(q.x - .38) / .24, 1. - abs(q.x + .34) / .2); a = gouge * smoothstep(1., .25, abs(q.y)) * (.5 + 1.1 * n) - .28; } else a = 1. - length(q) * (1.05 + .5 * n2) - .35 * (1. - n); mkH = smoothstep(.0, .3, a); float edge = smoothstep(.0, .1, a) * smoothstep(.3, .1, a); diffuseColor.rgb = mix(uSoil * (.55 + .8 * n2), vec3(.1, .17, .03) * (.6 + n), edge * .55 * step(uSoil.g, uSoil.r)); diffuseColor.a = smoothstep(.0, .14, a) * .92;`], ['roughnessmap_fragment', 'float roughnessFactor = mix(.95, .35, uWet);'], ['normal_fragment_maps', '{ vec2 q = (texture2D(uNoise, vAir.xz * 2.6).rg - .5) * 1.5; normal = normalize((viewMatrix * vec4(normalize(vec3(q.x, 1., q.y)), 0.)).xyz); }']] });
    mm.blending = T.CustomBlending; mm.blendSrc = T.SrcAlphaFactor; mm.blendDst = T.OneMinusSrcAlphaFactor; mm.blendSrcAlpha = T.ZeroFactor; mm.blendDstAlpha = T.OneFactor; this.mk = new T.InstancedMesh(mg, mm, this.mkN); this.mk.count = 0; this.mk.frustumCulled = false; this.mk.receiveShadow = true; this.mk.renderOrder = 5; this.scene.add(this.mk);
    const spikes = canvas(256, 256, (c) => { c.translate(128, 128); for (let i = 0; i < 26; i++) { const a = i * 2.4, l = 56 + (i * 37 % 70), w = 3 + (i * 13 % 6); c.save(); c.rotate(a); const r = c.createLinearGradient(24, 0, l, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.35, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.beginPath(); c.moveTo(24, -1); c.lineTo(l * 0.5, -w); c.lineTo(l, 0); c.lineTo(l * 0.5, w); c.lineTo(24, 1); c.fill(); c.restore(); } });
    this.star = new T.Mesh(new T.PlaneGeometry(3, 3), sheer({ map: spikes, depthTest: false }, { key: 'pow', end: 'raw' }, true)); this.star.material.color.setRGB(3.2, 2.3, 0.9); this.star.visible = false; this.star.renderOrder = 30; this.scene.add(this.star); this.starT = 1;
    const ring = canvas(128, 128, (c) => { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 16; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke(); }, false);
    this.rings = new T.InstancedMesh(new T.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), sheer({ map: ring }, { key: 'glow' }, true), MAX); this.rings.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.rings.frustumCulled = false; this.rings.renderOrder = 9; this.scene.add(this.rings);
    const wn = 56, wm = new T.InstancedMesh(box(0.01, 0.01, 1), sheer({ opacity: 0 }, { key: 'wind' }, true), wn); wm.frustumCulled = false; wm.renderOrder = 21; this.scene.add(wm); this.wind = { m: wm, z: 0, p: Array.from({ length: wn }, () => { const a = Math.random() * Math.PI * 2, r = 2.1 + Math.random() * 4.2; return [Math.cos(a) * r, Math.abs(Math.sin(a)) * r * 0.8 + 0.15, Math.random() * 26, 0.6 + Math.random()]; }) };
  }
  // Marks that stay: 'skid' where he cut, 'divot' where somebody landed. size in metres, yaw along the way he was going.
  mark(kind, x, z, size, yaw = Math.random() * 6.3) {
    const i = this.mkI++ % this.mkN, skid = kind === 'skid', s = size * (0.85 + Math.random() * 0.4); M.makeRotationY(-yaw).scale(V.set(skid ? s * 0.55 : s, 1, skid ? s * 1.7 : s)).setPosition(x, 0.0145 + (i % 24) * 0.00035, z); this.mk.setMatrixAt(i, M); this.mk.geometry.attributes.which.setXY(i, skid ? 1 : 0, Math.random()); this.mk.count = Math.min(this.mkN, this.mkI); this.mk.instanceMatrix.needsUpdate = this.mk.geometry.attributes.which.needsUpdate = true;
  }
  splat(x, z, r) { if (!this.gore) return; const i = this.splI++ % this.splN; M.makeRotationY(Math.random() * 6.3).scale(V.set(r, 1, r)); M.setPosition(x, 0.024 + (i % 20) * 0.0004, z); this.spl.setMatrixAt(i, M); this.spl.count = Math.min(this.splN, this.splI); this.spl.instanceMatrix.needsUpdate = true; }
  hose() { this.spl.count = this.mk.count = 0; this.splI = this.mkI = 0; } // wash the pitch between levels
  blood(x, y, z, n, v) { if (this.gore) this.burst(x, y, z, { n: Math.ceil(n * 1.7), v, r: 0.03, cols: [0xa80014, 0xc8102a, 0x80000c], life: 2.5, g: 11, up: 1.3, wet: 1 }); }
  teeth(x, y, z, n) { if (this.gore) this.burst(x, y, z, { n, v: 4.5, r: 0.032, cols: [0xffffff, 0xfff0d0], life: 1.6, g: 10, up: 1.5 }); }
  fxClear() { for (const p of this.fxP) p.l = 0; this.starT = 1; }
  burst(x, y, z, o = {}) { const { n = 8, v = 3, r = 0.09, cols = [0xffffff], life = 0.6, g = 7, up = 1, wet = 0, vx = 0, vz = 0 } = o; for (let i = 0; i < n; i++) { const p = this.fxP[this.fxI = (this.fxI + 1) % this.fxN], a = Math.random() * 6.3; p.x = x; p.y = y; p.z = z; p.vx = vx + Math.cos(a) * v * Math.random(); p.vz = vz + Math.sin(a) * v * Math.random(); p.vy = Math.random() * v * up; p.r = r * (wet ? 0.3 + Math.random() ** 2 : 0.4 + Math.random()); p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = g; p.wet = wet; C.setHex(cols[i % cols.length]); this.fx.setColorAt(this.fxI, C); } this.fx.instanceColor.needsUpdate = true; }
  pow(x, y, z, s) { this.star.position.set(x, y, z); this.starS = s * 0.62; this.starT = 0; this.star.visible = true; }
  stepFx(dt) {
    this.fxP.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt; if (p.wet && p.y <= 0.02) { this.splat(p.x, p.z, p.r * (2.6 + Math.random() * 3.6)); p.l = 0; } const near = Math.hypot(p.x - this.cam.position.x, p.y - this.cam.position.y, p.z - this.cam.position.z), s = p.r * Math.min(1, p.l / p.L * 2) * Math.max(0, Math.min(1, near - 1.4)), v = Math.hypot(p.vx, p.vy, p.vz), k = 1 + Math.min(2.4, v * (p.wet ? 0.38 : 0.15)), w = s / Math.sqrt(k); // drawn out along the way it is flying
      M.compose(DROP.at.set(p.x, p.y, p.z), DROP.q.setFromUnitVectors(DROP.up, DROP.dir.set(p.vx, p.vy, p.vz).multiplyScalar(1 / (v || 1))), DROP.size.set(w, s * k, w)); this.fx.setMatrixAt(i, M); } else this.fx.setMatrixAt(i, HIDE); }); this.fx.instanceMatrix.needsUpdate = true;
    if (this.starT < 1) { this.starT += dt * 4; const s = this.starS * (0.4 + 0.9 * Math.sqrt(Math.min(1, this.starT))); this.star.quaternion.copy(this.cam.quaternion); this.star.rotateZ(this.starS); this.star.scale.setScalar(s); this.star.material.opacity = Math.max(0, 1 - this.starT); } else this.star.visible = false;
  }
  // Every footfall throws up whatever is underfoot.
  kicks(snap, n, dt) {
    if (dt < 0.001) return; const w = this.look.weather, cols = w === 'snow' ? [0xffffff, 0xdcecfa] : w === 'rain' ? [0xb8d4e4, 0xd8ecf6, 0x5a4a34] : [this.look.grassA, this.look.grassB, 0x4a3420];
    for (let i = 0; i < n; i++) { const a = i * N * 3; if (i && Math.hypot(snap[a] - this.cam.position.x, snap[a + 2] - this.cam.position.z) > 14) continue; for (let k = 0; k < 2; k++) { const f = a + (J.FTL + k) * 3, y = snap[f + 1], up = this.feet[i * 2 + k]; if (y > 0.17) this.feet[i * 2 + k] = 1; else if (up && y < 0.115) { this.feet[i * 2 + k] = 0; const m = w === 'rain' ? 9 : w === 'snow' ? 8 : 4; this.burst(snap[f], 0.04, snap[f + 2], { n: i ? m >> 1 : m, v: w ? 2.2 : 1.6, r: w === 'rain' ? 0.014 : w === 'snow' ? 0.024 : 0.012, cols, life: 0.4, g: 9, up: 1.2 }); } } }
  }

  // ---------------------------------------------------------------- frame
  // snap: Float32Array; meta: { n, kinds, threats, power }
  frame(snap, meta, dt, camera) {
    this.time += dt; AIR.uTime.value = this.time % 3600; const n = meta.n, P = this.players, L = this.look, c = this.cam;
    NEAR.value = 0; camera(this, dt); const px = snap[J.PELVIS * 3], pz = snap[J.PELVIS * 3 + 2];
    { const ax = this.camAt.x - this.camPos.x, az = this.camAt.z - this.camPos.z, l = Math.hypot(ax, az) || 1; this.dirX = ax / l; this.dirZ = az / l; } // which way the camera looks
    this.shake *= Math.exp(-6 * dt); c.position.copy(this.camPos); if (this.shake > 0.002) { c.position.x += Math.sin(this.time * 71) * this.shake; c.position.y += Math.sin(this.time * 83) * this.shake; }
    c.lookAt(this.camAt); if (this.roll) c.rotateZ(this.roll); if (Math.abs(c.fov - this.fov) > 0.02) { c.fov += (this.fov - c.fov) * Math.min(1, dt * 5); c.updateProjectionMatrix(); } c.updateMatrixWorld();
    const jump = c.position.distanceTo(this.wasAt), cut = this.cut || jump > 2.5, vx = cut || dt < 0.002 ? 0 : (c.position.x - this.wasAt.x) / dt, vz = cut || dt < 0.002 ? 0 : (c.position.z - this.wasAt.z) / dt; this.wasAt.copy(c.position); this.cut = false;

    // men about to strike light up, as does the runner when he is ready to truck
    P.glow.fill(0); if (meta.power) P.glow.set([1, 0.62, 0.1, meta.power * (0.8 + 0.3 * Math.sin(this.time * 9))], 0); let r = 0;
    for (const t of meta.threats || []) { const s = 1.5 - Math.min(0.75, t.u * 1.2), k = 2.2; t.low ? C.setRGB(0.05 * k, 0.75 * k, k) : C.setRGB(k, 0.04 * k, 0.12 * k); this.rings.setColorAt(r, C); M.makeScale(s, 1, s).setPosition(t.x, 0.05, t.z); this.rings.setMatrixAt(r++, M); if (t.i) P.glow.set([C.r, C.g, C.b, 0.75], t.i * 4); }
    this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
    P.draw(snap, meta, c, this.gore, this.time); this.drawProps(snap, n * N * 3, meta.kinds); FEET.value.set(px, 0, pz);
    const b = n * N * 3 + meta.kinds.length * 7, B = P.ball; B.position.set(snap[b], snap[b + 1], snap[b + 2]); if (meta.held) { const [e, h] = meta.hand < 0 ? [J.ELL * 3, J.HAL * 3] : [J.ELR * 3, J.HAR * 3]; B.quaternion.setFromRotationMatrix(this.basis(0, 0, 0, snap[e] - snap[h], snap[e + 1] - snap[h + 1], snap[e + 2] - snap[h + 2], 1, 0, 0.3, 1)); } else { B.rotation.x += dt * 9; B.rotation.z += dt * 5; }
    if (this.zones) for (const f of this.zones) { const u = f.userData, k = 1.12 + 0.22 * Math.sin(this.time * 5); if (!u.z.hit) u.t = 0; else u.t = Math.min(1, (u.t || 0) + dt * 2.6); f.visible = u.t < 1; f.scale.setScalar(1 + 0.35 * u.t); f.material.opacity = 1 - u.t; f.material.color.setScalar(k + 1.6 * u.t); }
    if (this.verges) { const k = meta.verge ?? 1, b = 1 + 0.07 * Math.sin(this.time * 3) + 0.9 * k * (0.75 + 0.25 * Math.sin(this.time * 22)); this.verges.material.color.setScalar(b); } // brighter as he strays towards it
    if (this.stad.blimp) this.stad.blimp.position.x = -40 + Math.sin(this.time * 0.05) * 30;
    const d = L.dir, l = 44 / Math.hypot(...d), sx = px + this.dirX * 7, sz = pz + this.dirZ * 7; this.sun.position.set(sx + d[0] * l, d[1] * l, sz + d[2] * l); this.sun.target.position.set(sx, 0, sz); this.back.position.set(px - d[0], 14, pz - Math.max(8, Math.abs(d[2]))); this.back.target.position.set(px, 0, pz); this.hemi.intensity = 0.5 + 3 * AIR.uFlash.value;
    this.stepCrowd(dt); this.kicks(snap, n, dt); this.stepWind(dt); this.stepFx(dt); this.wx.step(dt, c.position, this.dirX, this.dirZ, vx, vz); follow(this.stad, c.position.x, c.position.z, this.dirX, this.dirZ);

    if (this.scene.children[this.scene.children.length - 1] !== this.post.tail) this.scene.add(this.post.tail); // it has to be the last thing drawn
    this.r.info.reset(); this.shoot = () => { this.mirror(L); this.r.shadowMap.needsUpdate = true; this.post.render(this.scene, c, shot); };
    this.post.blurOn = !this.calm && this.blur !== false; const shot = { grade: L.grade, sun: L.rays ? this.sky.sunV ||= new T.Vector3() : null, sunCol: AIR.uAirSun.value, rays: L.rays, dt: meta.real ?? dt, cut, rush: this.rush || 0, focus: this.focus || 0, wet: L.wet && !this.calm ? 1 : 0, frost: L.weather === 'snow' ? 0.35 : 0, time: this.time }; this.shoot();
  }
  // The world upside down, for wet turf to reflect.
  mirror(L) {
    const on = !!(L.mirror && this.q.mirror); MIRROR.uGloss.value = on ? L.mirror : 0; if (L.rays) (this.sky.sunV ||= new T.Vector3()).fromArray(this.sky.sun); if (!on) return;
    const w = Math.max(2, Math.round(innerWidth * this.ratio * this.q.mirror)), h = Math.max(2, Math.round(innerHeight * this.ratio * this.q.mirror)); if (!this.pool || this.pool.width !== w || this.pool.height !== h) { this.pool?.dispose(); this.pool = new T.WebGLRenderTarget(w, h, { type: this.post.half ? T.HalfFloatType : T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); MIRROR.uReflect.value = this.pool.texture; }
    const c = this.cam, e = this.eye, q = c.quaternion; e.position.set(c.position.x, -c.position.y, c.position.z); X.set(0, 0, -1).applyQuaternion(q); X.y = -X.y; e.up.set(0, 1, 0).applyQuaternion(q); e.up.y = -e.up.y; e.lookAt(X.add(e.position)); e.updateMatrixWorld(); e.projectionMatrix.copy(c.projectionMatrix); e.projectionMatrixInverse.copy(c.projectionMatrixInverse); MIRROR.uMirror.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse);
    const was = MIRROR.uReflect.value; MIRROR.uReflect.value = null; this.r.setRenderTarget(this.pool); this.r.render(this.scene, e); MIRROR.uReflect.value = was;
  }
}
