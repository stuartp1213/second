// Everything you see. Reads flat snapshots of joint positions (see snapshot.js)
// so live play and slow-motion replays go through the same path.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { J, N } from './body.js';
import { PROPS } from './props.js';
import { HALF_W, GOAL, YD, BANDS } from './world.js';
import { LOOKS, HERO, KITS, TELLS, SKINS } from './looks.js';

const MAX = 32, OUT = 0x1a1433;
const ramp = (() => { const t = new T.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (o = {}) => new T.MeshToonMaterial({ gradientMap: ramp, ...o });
const inkMat = (w) => { const m = new T.MeshBasicMaterial({ color: OUT, side: T.BackSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${w.toFixed(4)};`); }; m.customProgramCacheKey = () => 'ink' + w; return m; };

// Anyone who gets between the camera and the runner dissolves, in a halftone.
const NEAR = { value: 0 }; // metres at which it starts; 0 is off
const seeThrough = (m, ink) => {
  const was = m.onBeforeCompile, test = ink ? 'true' : 'length(mod(gl_FragCoord.xy, 6.) - 3.) > 4.4 * smoothstep(uNear * .62, uNear, d)'; // outlines go first
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uNear = NEAR; s.fragmentShader = 'uniform float uNear;\n' + s.fragmentShader.replace('void main() {', `void main() { float d = 1. / gl_FragCoord.w; if (d < uNear && ${test}) discard;`); };
  m.customProgramCacheKey = () => 'near' + !!ink; return m;
};

// ---- geometry helpers
const cap = (r, l, sx = 1, sz = 1) => new T.CapsuleGeometry(r, l, 4, 11).scale(sx, 1, sz);
const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 16, 12).scale(x, y, z);
const box = (x, y, z, px = 0, py = 0, pz = 0) => new T.BoxGeometry(x, y, z).translate(px, py, pz);
const cyl = (a, b, h, y = 0, n = 18) => new T.CylinderGeometry(a, b, h, n).translate(0, y, 0);
const merge = (l) => mergeGeometries(l.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); return n; }));
const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); return n; };

// ---- the football player, as instanced chunks. Front of every chunk is -z.
// frame: which joints position it; key: which kit colour tints it
const PARTS = [
  { f: 'head', key: 'helmet', ink: 1, g: () => ball(0.245, 0.96, 1, 1.08).translate(0, 0.03, 0.01) },
  { f: 'head', key: 'stripe', g: () => new T.TorusGeometry(0.25, 0.032, 6, 28, Math.PI * 1.15).rotateY(Math.PI / 2).scale(1, 1, 1.07).rotateX(-0.25).translate(0, 0.032, 0.01) },
  { f: 'head', key: 'skin', g: () => new T.SphereGeometry(0.25, 20, 10, Math.PI * 1.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.27).scale(0.98, 1, 1.09).translate(0, 0.03, 0.005) },
  { f: 'head', fixed: 0xffffff, when: 0, g: () => merge([-1, 1].map((k) => ball(0.068, 0.82, 1.15, 0.4).translate(k * 0.062, 0.035, -0.262))) },
  { f: 'head', fixed: 0x14101f, when: 0, g: () => merge([-1, 1].map((k) => ball(0.032, 0.9, 1.2, 0.5).translate(k * 0.048, 0.025, -0.288))) },
  { f: 'head', fixed: 0x14101f, when: 1, g: () => merge([-1, 1].flatMap((k) => [-1, 1].map((d) => box(0.028, 0.15, 0.03).rotateZ(d * 0.78).translate(k * 0.075, 0.03, -0.28)))) },
  { f: 'head', key: 'trim', g: () => merge([-0.075, -0.15].map((y, i) => new T.TorusGeometry(0.235 - i * 0.03, 0.02, 6, 16, Math.PI * 0.8).rotateX(Math.PI / 2).rotateY(Math.PI * 0.1).scale(1, 1, -1.32).translate(0, y, -0.005)).concat(box(0.03, 0.13, 0.03, 0, -0.1, -0.3))) },
  { f: 'pads', key: 'jersey', ink: 1, g: () => cap(0.165, 0.3, 1, 1.05).rotateZ(Math.PI / 2).scale(1, 0.92, 1).translate(0, -0.01, 0) },
  { f: 'torso', key: 'jersey', ink: 1, g: () => cap(0.185, 0.2, 1.06, 0.86) },
  { f: 'hips', key: 'pants', ink: 1, g: () => ball(0.19, 1.05, 0.85, 0.95).translate(0, -0.01, 0) },
  { f: 'hips', key: 'trim', g: () => new T.CylinderGeometry(0.19, 0.195, 0.05, 18).scale(1.04, 1, 0.9).translate(0, 0.1, 0) },
  { limb: [[3, 5], [4, 6]], key: 'skin', ink: 1, g: () => cap(0.075, 0.2) },
  { limb: [[3, 5], [4, 6]], key: 'jersey', ink: 1, g: () => cyl(0.1, 0.105, 0.15, 0.06, 14) },
  { limb: [[5, 7], [6, 8]], key: 'skin', ink: 1, g: () => cap(0.07, 0.18) },
  { limb: [[5, 7], [6, 8]], key: 'glove', ink: 1, g: () => ball(0.1, 1, 1.05, 0.9).translate(0, -0.16, 0) },
  { limb: [[9, 11], [10, 12]], key: 'pants', ink: 1, g: () => cap(0.118, 0.27) },
  { limb: [[11, 13], [12, 14]], key: 'sock', ink: 1, g: () => cap(0.09, 0.24) },
  { foot: 1, key: 'shoe', ink: 1, g: () => cap(0.075, 0.15).rotateX(Math.PI / 2).scale(1.1, 0.95, 1).translate(0, -0.015, -0.07) },
];

// Cartoon injuries, worn by the runner only. at: joints whose midpoint carries it.
const bone = () => { const g = [cyl(0.042, 0.042, 0.3, 0.13, 9)]; for (const k of [-1, 1]) g.push(ball(0.062).translate(k * 0.046, 0.29, 0)); return merge(g); };
const shards = () => merge([bone().rotateZ(1.0).translate(0.05, 0, 0), ball(0.108, 1, 0.75, 1)].map((g, i) => tint(g, i ? 0xc4001d : 0xfff6df)));
const WOUNDS = [
  ...[['armL', 5, 7, 3], ['armR', 6, 8, 4], ['legL', 11, 13, 9], ['legR', 12, 14, 10]].flatMap(([part, a, b, c]) => [{ part, grade: 1, a, b: c, t: 0.12, bruise: 1 }, { part, grade: 2, a, b, t: 0.45, bone: 1 }]),
  { part: 'ribs', grade: 1, ribs: 1 },
];

const PROP_GEO = {
  cone: () => [tint(cyl(0.035, 0.13, 0.42, 0.02), 0xff6a1f), tint(cyl(0.075, 0.1, 0.09, 0.03), 0xffffff), tint(box(0.32, 0.05, 0.32, 0, -0.215), 0xff6a1f)],
  cooler: () => [tint(cyl(0.31, 0.28, 0.6, -0.08), 0xffb400), tint(cyl(0.33, 0.33, 0.13, 0.28), 0xffffff), tint(cyl(0.315, 0.31, 0.12, 0), 0x18b7c9), tint(box(0.08, 0.08, 0.1, 0, -0.26, 0.3), 0xffffff)],
  hurdle: () => [...[0, 1, 2, 3, 4, 5].map((i) => tint(box(2.2 / 6, 0.2, 0.09, -1.1 + 2.2 / 12 + i * 2.2 / 6, 0.28), i % 2 ? 0xffffff : 0xff2d6f)), tint(box(0.09, 0.68, 0.09, -0.95, -0.04), 0x3f35c9), tint(box(0.09, 0.68, 0.09, 0.95, -0.04), 0x3f35c9), tint(box(0.1, 0.07, 0.5, -0.95, -0.345), 0x3f35c9), tint(box(0.1, 0.07, 0.5, 0.95, -0.345), 0x3f35c9)],
  bench: () => [tint(box(2.7, 0.1, 0.48, 0, 0.2), 0x23c4d6), ...[-1, 1].map((s) => tint(box(0.14, 0.4, 0.42, s, -0.05), 0xffffff)), tint(box(2.7, 0.03, 0.06, 0, 0.26), 0xffffff)],
  dummy: () => [tint(new T.CapsuleGeometry(0.27, 0.85, 5, 16).translate(0, 0.14, 0), 0xffd21f), tint(cyl(0.283, 0.283, 0.2, 0.32), 0xff3d5a), tint(cyl(0.283, 0.283, 0.09, 0.0), 0xff3d5a), tint(cyl(0.26, 0.32, 0.18, -0.77), 0x3a2f63)],
  wall: () => { const g = []; for (let i = 0; i < 8; i++) g.push(tint(new T.CapsuleGeometry(0.19, 0.78, 4, 10).translate(-1.77 + i * 0.505, 0, 0).scale(1, 1, 1), [0xff3d8a, 0xffffff][i % 2])); g.push(tint(box(4, 0.16, 0.3, 0, -0.5), 0x3a2f63)); return g; },
  sled: () => [tint(box(3.2, 0.14, 1.05, 0, -0.66), 0x3a2f63), tint(box(3.1, 0.14, 0.12, 0, 0.45, -0.3), 0x3a2f63), ...[-1.1, 0, 1.1].flatMap((x, i) => [tint(new T.CapsuleGeometry(0.3, 0.6, 5, 14).translate(x, 0, 0.18), [0xff8a00, 0x18b7c9, 0xff8a00][i]), tint(box(0.1, 1.1, 0.1, x, -0.1, -0.3), 0x3a2f63)])],
};

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
const css = (h) => '#' + h.toString(16).padStart(6, '0');
const TILE = 46; // metres of turf detail kept around the camera
const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';

const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), M = new T.Matrix4(), V = new T.Vector3(), HIDE = new T.Matrix4().makeScale(0, 0, 0);
const C = new T.Color(), lerp = (a, b, t) => a + (b - a) * t;
const TWIST = [1, -1].map((k) => new T.Matrix4().makeRotationY(k * 1.5)); // where a foot points once the shin has gone

export class View {
  set seeThroughFrom(m) { NEAR.value = m; } // reset to 0 before each camera runs
  constructor(el) {
    const r = this.r = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.ratio = Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.ratio);
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(60, 1, 0.1, 560);
    this.camPos = new T.Vector3(0, 3, 8); this.camAt = new T.Vector3(0, 1, -5); this.shake = 0; this.fov = 60;
    this.sun = new T.DirectionalLight(0xffffff, 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); const s = this.sun.shadow.camera; s.left = -16; s.right = 16; s.top = 22; s.bottom = -16; s.near = 1; s.far = 90; this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.03;
    this.hemi = new T.HemisphereLight(0xffffff, 0x88cc88, 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.uTime = { value: 0 }; this.uHype = { value: 0.3 };
    this.gore = true; this.time = 0; this.set = new T.Group(); this.scene.add(this.set);
    this.buildPlayers(); this.buildProps(); this.buildFx();
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.portrait = h > w;
  }

  // --------------------------------------------------------------- players
  buildPlayers() {
    const ink = seeThrough(inkMat(0.017), true), near = seeThrough(toon());
    this.parts = PARTS.map((p) => {
      const g = p.g(), n = p.limb || p.foot ? MAX * 2 : MAX;
      const m = new T.InstancedMesh(g, near, n); m.castShadow = true; m.frustumCulled = false;
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      this.scene.add(m);
      let o = null; if (p.ink) { o = new T.InstancedMesh(g, ink, n); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; this.scene.add(o); }
      return { ...p, m, o, n };
    });
    // jersey numbers: a 10x5 atlas of 1..50, white, tinted per player
    const atlas = canvas(1000, 600, (c) => { c.font = `92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; for (let i = 0; i < 50; i++) c.fillText(i + 1, (i % 10) * 100 + 50, Math.floor(i / 10) * 120 + 64); });
    const g = new T.PlaneGeometry(0.3, 0.33); this.numUv = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 2); g.setAttribute('cell', this.numUv);
    const mat = new T.MeshBasicMaterial({ map: atlas, alphaTest: 0.5 });
    mat.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec2 cell;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((cell.x + uv.x) / 10., 1. - (cell.y + 1. - uv.y) / 5.);'); };
    this.nums = new T.InstancedMesh(g, mat, MAX * 2); this.nums.frustumCulled = false; this.nums.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 6), 3); this.scene.add(this.nums);
    // the football
    const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; pts.push(new T.Vector2(0.095 * Math.pow(1 - Math.abs(u) ** 2.1, 0.75), u * 0.165)); }
    const bg = merge([tint(new T.LatheGeometry(pts, 14), 0x9c4a1c), tint(box(0.02, 0.13, 0.02, 0, 0, 0.09), 0xffffff), tint(cyl(0.077, 0.082, 0.02, 0.09, 14), 0xffffff), tint(cyl(0.082, 0.077, 0.02, -0.09, 14), 0xffffff)]);
    this.ball = new T.Mesh(bg, toon({ vertexColors: true })); this.ball.castShadow = true; this.ball.add(new T.Mesh(bg, inkMat(0.012))); this.scene.add(this.ball);
    // wounds
    const lump = merge([tint(ball(0.125, 1, 0.9, 1), 0x8a2be2), tint(ball(0.07, 1, 1, 1).translate(0.07, 0.03, -0.07), 0xc264ff)]), sh = shards();
    const splot = merge([[0, 0, 0.1], [0.09, 0.05, 0.05], [-0.08, 0.07, 0.055], [0.05, -0.1, 0.06], [-0.07, -0.08, 0.04]].map(([x, y, r]) => tint(ball(r, 1, 1, 0.35).translate(x, y, -0.165), 0xc4001d)));
    const vm = toon({ vertexColors: true });
    this.wounds = WOUNDS.map((w) => { const m = new T.Mesh(w.ribs ? splot : w.bone ? sh : lump, vm); m.castShadow = true; m.visible = false; m.matrixAutoUpdate = false; if (!w.ribs) { const o = new T.Mesh(m.geometry, inkMat(0.012)); m.add(o); } this.scene.add(m); return { ...w, m }; });
    // telegraph rings
    this.rings = new T.InstancedMesh(new T.RingGeometry(0.72, 0.95, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), MAX);
    this.rings.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.rings.frustumCulled = false; this.scene.add(this.rings);
  }

  paint(world, foe) {
    const all = [world.player, ...world.defenders];
    this.scales = all.map((a) => a.body.scale); this.wide = all.map((a) => (a.kind === 'big' ? 1.18 : 1));
    this.kinds = all.map((a) => a.kind || 'hero');
    all.forEach((a, i) => {
      const kit = i ? { ...KITS[foe] } : HERO; if (i && TELLS[a.kind]) kit.helmet = TELLS[a.kind];
      const skin = SKINS[i ? (i * 5 + 1) % SKINS.length : 0];
      for (const p of this.parts) { C.setHex(p.fixed ?? (p.key === 'skin' ? skin : kit[p.key])); const two = p.limb || p.foot; if (two) { p.m.setColorAt(i * 2, C); p.m.setColorAt(i * 2 + 1, C); } else p.m.setColorAt(i, C); }
      const n = i ? { big: 40, backer: 20, diver: 10, missile: 30 }[a.kind] + (i * 3) % 10 : 21;
      for (let k = 0; k < 2; k++) { this.numUv.setXY(i * 2 + k, n % 10, Math.floor(n / 10)); C.setHex(kit.trim); this.nums.setColorAt(i * 2 + k, C); }
    });
    for (const p of this.parts) p.m.instanceColor.needsUpdate = true;
    this.numUv.needsUpdate = true; this.nums.instanceColor.needsUpdate = true;
  }

  // Build a matrix at o with up axis u and approximate right axis r.
  basis(ox, oy, oz, ux, uy, uz, rx, ry, rz, s, w = 1) {
    Y.set(ux, uy, uz).normalize(); X.set(rx, ry, rz); X.addScaledVector(Y, -X.dot(Y));
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(Y, -Y.x);
    X.normalize(); Z.crossVectors(X, Y);
    M.makeBasis(X.multiplyScalar(s * w), Y.multiplyScalar(s), Z.multiplyScalar(s * w)); M.setPosition(ox, oy, oz); return M;
  }

  drawPlayers(snap, n, meta) {
    const inj = meta.injuries || {}, G = (k) => (this.gore ? inj[k] || 0 : 0);
    for (let i = 0; i < n; i++) {
      const out = snap[snap.length - n + i] > 0.5 ? 1 : 0;
      const b = i * N * 3, q = (j, c) => snap[b + j * 3 + c], s = this.scales[i], w = this.wide[i];
      const d = (a, e) => [q(a, 0) - q(e, 0), q(a, 1) - q(e, 1), q(a, 2) - q(e, 2)];
      const sh = d(4, 3), hp = d(10, 9), sp = d(1, 2), hd = d(0, 1);
      for (const p of this.parts) {
        if (p.limb) p.limb.forEach(([a, e], k) => { const u = d(a, e); this.basis((q(a, 0) + q(e, 0)) / 2, (q(a, 1) + q(e, 1)) / 2, (q(a, 2) + q(e, 2)) / 2, ...u, ...(a < 9 ? sh : hp), s, w); p.m.setMatrixAt(i * 2 + k, M); });
        else if (p.foot) for (let k = 0; k < 2; k++) { const f = 13 + k, u = d(11 + k, f), l = Math.hypot(...u) || 1; this.basis(q(f, 0), q(f, 1), q(f, 2), u[0] / l, u[1] / l + 0.5, u[2] / l, ...hp, s, w); if (!i && G(k ? 'legR' : 'legL') === 2) M.multiply(TWIST[k]); p.m.setMatrixAt(i * 2 + k, M); }
        else {
          if (p.f === 'head') this.basis(q(0, 0), q(0, 1), q(0, 2), ...hd, ...sh, s * 1.08);
          else if (p.f === 'pads') this.basis(q(1, 0), q(1, 1), q(1, 2), ...sp, ...sh, s, w);
          else if (p.f === 'torso') this.basis(q(1, 0) * 0.55 + q(2, 0) * 0.45, q(1, 1) * 0.55 + q(2, 1) * 0.45, q(1, 2) * 0.55 + q(2, 2) * 0.45, ...sp, ...sh, s, w);
          else this.basis(q(2, 0), q(2, 1), q(2, 2), ...sp, ...hp, s, w);
          p.m.setMatrixAt(i, p.when !== undefined && p.when !== out ? HIDE : M);
        }
      }
      for (let k = 0; k < 2; k++) {
        this.basis(q(1, 0) * 0.72 + q(2, 0) * 0.28, q(1, 1) * 0.72 + q(2, 1) * 0.28, q(1, 2) * 0.72 + q(2, 2) * 0.28, ...sp, ...(k ? sh : [-sh[0], -sh[1], -sh[2]]), s);
        Z.setFromMatrixColumn(M, 2).multiplyScalar(0.186 * w + (k ? 0.004 : 0.004)); M.elements[12] += Z.x; M.elements[13] += Z.y; M.elements[14] += Z.z; this.nums.setMatrixAt(i * 2 + k, M);
      }
    }
    for (const w of this.wounds) { // only the runner's are drawn
      const on = w.m.visible = G(w.part) >= w.grade && !(w.bruise && G(w.part) === 2); if (!on) continue;
      const g = (j, c) => snap[j * 3 + c], sh = [g(4, 0) - g(3, 0), g(4, 1) - g(3, 1), g(4, 2) - g(3, 2)];
      if (w.ribs) this.basis(g(1, 0) * 0.45 + g(2, 0) * 0.55, g(1, 1) * 0.45 + g(2, 1) * 0.55, g(1, 2) * 0.45 + g(2, 2) * 0.55, g(1, 0) - g(2, 0), g(1, 1) - g(2, 1), g(1, 2) - g(2, 2), ...sh, 1 + 0.3 * (G('ribs') - 1));
      else { const { a, b, t } = w, side = a % 2 ? -1 : 1, pulse = w.bruise ? 1 + 0.09 * Math.sin(this.time * 9) : 1; this.basis(lerp(g(a, 0), g(b, 0), t), lerp(g(a, 1), g(b, 1), t), lerp(g(a, 2), g(b, 2), t), g(a, 0) - g(b, 0), g(a, 1) - g(b, 1), g(a, 2) - g(b, 2), -sh[0] * side, -sh[1] * side, -sh[2] * side, pulse * (a > 8 ? 1.2 : 1)); }
      w.m.matrix.copy(M); w.m.matrixWorldNeedsUpdate = true;
    }
    for (const p of this.parts) { p.m.count = p.limb || p.foot ? n * 2 : n; if (p.o) p.o.count = p.m.count; p.m.instanceMatrix.needsUpdate = true; }
    this.nums.count = n * 2; this.nums.instanceMatrix.needsUpdate = true;
  }

  // ----------------------------------------------------------------- props
  buildProps() {
    this.propM = {}; const mat = toon({ vertexColors: true }), ink = inkMat(0.022);
    for (const k of Object.keys(PROPS)) {
      const g = merge(PROP_GEO[k]()), m = new T.InstancedMesh(g, mat, 48); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
      const o = new T.InstancedMesh(g, ink, 48); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; o.count = 0; this.scene.add(m, o); this.propM[k] = { m, o };
    }
  }
  drawProps(snap, off, kinds) {
    const n = {}; const Q = this._q || (this._q = new T.Quaternion()), S = this._s || (this._s = new T.Vector3(1, 1, 1));
    for (let i = 0; i < kinds.length; i++) { const a = off + i * 7, k = kinds[i], c = n[k] = (n[k] ?? -1) + 1; V.set(snap[a], snap[a + 1], snap[a + 2]); Q.set(snap[a + 3], snap[a + 4], snap[a + 5], snap[a + 6]).normalize(); M.compose(V, Q, S); this.propM[k].m.setMatrixAt(c, M); }
    for (const k in this.propM) { const p = this.propM[k]; p.m.count = p.o.count = (n[k] ?? -1) + 1; p.m.instanceMatrix.needsUpdate = true; }
  }

  // --------------------------------------------------------------- stadium
  setScene(lookName, world) {
    const L = LOOKS[lookName]; this.look = L;
    if (this.lookName !== lookName) { this.lookName = lookName; this.buildStadium(L); }
    if (this.extra) { this.set.remove(this.extra); this.extra.traverse((o) => o.geometry?.dispose()); }
    const g = this.extra = new T.Group(); this.set.add(g);
    for (const m of world.mud) { const pts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = 1 + 0.1 * Math.sin(a * 5 + m.x) + 0.07 * Math.sin(a * 3 + m.z); pts.push(new T.Vector2(Math.cos(a) * m.rx * r, Math.sin(a) * m.rz * r)); }
      const s = new T.ShapeGeometry(new T.Shape(pts)).rotateX(-Math.PI / 2); for (const [k, c, y] of [[1.08, 0x6b4127, 0.012], [1, 0x8a5a36, 0.018], [0.6, 0x9d6b42, 0.022]]) { const p = new T.Mesh(s, new T.MeshToonMaterial({ color: c, gradientMap: ramp })); p.scale.set(k, 1, k); p.position.set(m.x, y, m.z); p.receiveShadow = true; g.add(p); } }
    this.zones = world.zones.map((z) => { const p = new T.Group(); p.position.set(z.x, 0, z.z);
      const f = new T.Mesh(new T.PlaneGeometry(z.w * 2, z.l * 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.75, map: this.chevrons(), depthWrite: false })); f.position.y = 0.03; p.add(f); p.userData = { z, f }; g.add(p); return p; });
    this.fxClear();
  }
  chevrons() { return this._ch ||= canvas(128, 256, (c, w, h) => { c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 26; for (let y = -20; y < h + 60; y += 64) { c.beginPath(); c.moveTo(8, y + 44); c.lineTo(w / 2, y); c.lineTo(w - 8, y + 44); c.stroke(); } }); }

  buildStadium(L) {
    if (this.stad) { this.set.remove(this.stad); this.stad.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
    const g = this.stad = new T.Group(); this.set.add(g);
    this.scene.fog = new T.Fog(L.fog, 55, 190); this.sun.color.setHex(L.sun); this.sun.intensity = L.sunI; this.hemi.intensity = L.hemi; this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(L.ground);
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    // sky
    add(new T.SphereGeometry(380, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(L.top) }, b: { value: new T.Color(L.low) } }, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.5,h)),1.);\n#include <colorspace_fragment>\n}' }), 0, 0, -45);
    const cl = new T.MeshBasicMaterial({ color: L.clouds, fog: false });
    for (let i = 0; i < 18; i++) { const c = new T.Group(); const a = -1.35 + i * 0.349, r = 260; c.position.set(Math.sin(a) * r, 62 + (i * 37 % 40), -45 - Math.cos(a) * r); for (let k = 0; k < 5; k++) { const p = new T.Mesh(new T.SphereGeometry(9 + (k * i) % 5 * 1.6, 12, 8), cl); p.position.set((k - 2) * 10, (k % 2) * 5, 0); p.scale.y = 0.62; c.add(p); } g.add(c); }
    // turf
    const mid = -GOAL / 2, Wd = HALF_W * 2 + 3, Ln = GOAL + 24 * YD;
    const turf = canvas(1024, 4096, (c, w, h) => {
      const X_ = (m) => (m + Wd / 2) / Wd * w, Y_ = (yd) => h - (yd + 12) / 124 * h, yd = h / 124, m1 = w / Wd, ink = L.ink || '#ffffff';
      for (let i = -12; i < 112; i += 5) { c.fillStyle = css(((i + 60) / 5 | 0) % 2 ? L.grassA : L.grassB); c.fillRect(0, Y_(i + 5), w, yd * 5 + 1); }
      c.globalAlpha = 0.09; for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? '#fff' : '#003'; c.fillRect((i * 7919 % 10007) / 10007 * w, (i * 104729 % 99991) / 99991 * h, 2, 5); } c.globalAlpha = 1;
      const e = [[100, 1], [-10, 0]]; for (const [y, far] of e) { c.fillStyle = css(L.end); c.fillRect(X_(-HALF_W), Y_(y + 10), HALF_W * 2 * m1, yd * 10); c.save(); c.beginPath(); c.rect(X_(-HALF_W), Y_(y + 10), HALF_W * 2 * m1, yd * 10); c.clip(); c.globalAlpha = 0.16; c.fillStyle = '#fff'; for (let k = -10; k < 30; k += 2) { c.beginPath(); c.moveTo(k * 60, Y_(y)); c.lineTo(k * 60 + 60, Y_(y)); c.lineTo(k * 60 + 460, Y_(y + 10)); c.lineTo(k * 60 + 400, Y_(y + 10)); c.fill(); } c.restore(); c.textAlign = 'center'; c.textBaseline = 'middle';
        if (far) { const cols = [0xffd21f, 0x1fd1c1, null]; [...BANDS].reverse().forEach(([bw, pts], i) => { const k = 2 - i, W = Math.min(bw, HALF_W); if (cols[k]) { c.fillStyle = css(cols[k]); c.fillRect(X_(-W), Y_(110), W * 2 * m1, yd * 10); } }); c.fillStyle = '#fff'; for (const b of [2.6, 7.4]) for (const s of [-1, 1]) c.fillRect(X_(s * b) - 6, Y_(110), 12, yd * 10); let from = 0; for (const [bw, pts] of BANDS) { const W = Math.min(bw, HALF_W), mid = (from + W) / 2; c.font = `${from ? 96 : 130}px ${FONT}`; for (const s of from ? [-1, 1] : [0]) { c.fillStyle = from ? '#fff' : '#1a1433'; c.fillText(pts, X_(s * mid), Y_(105) + 6); } from = W; } }
        else { c.fillStyle = '#fff'; c.font = `170px ${FONT}`; c.fillText('GO GO GO', w / 2, Y_(y + 5) + 8, w * 0.84); } }
      c.fillStyle = ink; for (let y = 0; y <= 100; y += 5) c.fillRect(X_(-HALF_W), Y_(y) - 5, HALF_W * 2 * m1, y % 100 ? 9 : 18);
      for (let y = 1; y < 100; y++) for (const x of [-HALF_W + 0.5, -4, 4, HALF_W - 0.5]) c.fillRect(X_(x) - 12, Y_(y) - 3, 24, 6);
      c.fillRect(X_(-HALF_W) - 34, 0, 34, h); c.fillRect(X_(HALF_W), 0, 34, h);
      c.font = `150px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let y = 10; y < 100; y += 10) for (const s of [-1, 1]) c.fillText(y <= 50 ? y : 100 - y, X_(s * 8.7), Y_(y) + 6);
    });
    turf.anisotropy = 8;
    const tm = add(new T.PlaneGeometry(Wd, 124 * YD).rotateX(-Math.PI / 2), toon({ map: turf }), 0, 0, mid); tm.receiveShadow = true;
    // the surround has a hole where the pitch goes, so it can never show through
    const hw = Wd / 2 - 0.05, hl = 62 * YD - 0.05, strip = (x0, x1, z0, z1) => new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const ap = add(merge([strip(-200, -hw, -250, 250), strip(hw, 200, -250, 250), strip(-hw, hw, -250, -hl), strip(-hw, hw, hl, 250)]), toon({ color: L.apron }), 0, -0.03, mid); ap.receiveShadow = true;
    // stands: stepped blocks with a bouncing crowd
    const crowd = [], cc = [0xff5a2c, 0xffffff, 0x1fd1c1, 0xffd21f, 0xff3d8a, 0x6a35f2, 0x2362f5, 0xff8a00], step = [], tiers = 7;
    const side = (len, fn, ends) => { for (let t = 0; t < tiers; t++) { step.push(fn(new T.BoxGeometry(len, 1.05, 1.7), 0, 1 + t * 1.05 - 0.5, t * 1.7)); const n = Math.floor(len / 1.15); for (let i = 0; i < n; i++) if ((i * 31 + t * 17) % 7) crowd.push([fn, -len / 2 + (i + 0.5) * 1.15 + ((i * 13 + t * 7) % 5) * 0.09, 1.9 + t * 1.05, t * 1.7]); } };
    const D = HALF_W + 7;
    side(118, (o, x, y, z) => (o.isBufferGeometry ? o.rotateY(Math.PI / 2).translate(-D - z, y, mid + x) : o.set(-D - z, y, mid + x)));
    side(118, (o, x, y, z) => (o.isBufferGeometry ? o.rotateY(Math.PI / 2).translate(D + z, y, mid + x) : o.set(D + z, y, mid + x)));
    side(50, (o, x, y, z) => (o.isBufferGeometry ? o.translate(x, y, -GOAL - 24 - z) : o.set(x, y, -GOAL - 24 - z)));
    side(50, (o, x, y, z) => (o.isBufferGeometry ? o.translate(x, y, 24 + z) : o.set(x, y, 24 + z)));
    const standC = new T.Color(L.apron).lerp(new T.Color(L.top), 0.55);
    add(merge(step), toon({ color: standC }));
    const pg = merge([tint(new T.LatheGeometry([[0.24, -0.45], [0.3, 0.12], [0.1, 0.4]].map(([r, y]) => new T.Vector2(r, y)), 6), 0xffffff), tint(new T.SphereGeometry(0.2, 5, 4).translate(0, 0.55, 0), 0xffd9b8)]);
    const pm = toon({ vertexColors: true }); pm.onBeforeCompile = (s) => { s.uniforms.uT = this.uTime; s.uniforms.uH = this.uHype; s.vertexShader = 'uniform float uT,uH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7; transformed.y += abs(sin(uT * (3. + 5. * uH) + ph)) * (.06 + .5 * uH);'); };
    const cm = new T.InstancedMesh(pg, pm, crowd.length); crowd.forEach(([fn, x, y, z], i) => { fn(V, x, y, z); M.makeTranslation(V); cm.setMatrixAt(i, M); C.setHex(cc[(i * 7 + (i >> 3)) % cc.length]); cm.setColorAt(i, C); }); cm.frustumCulled = false; g.add(cm);
    // both squads watching from the touchline
    const bench = []; for (let i = 0; i < 26; i++) for (const sd of [-1, 1]) if (i % 7) bench.push([sd * (HALF_W + 3.9 + (i * 7 % 3) * 0.45), -14 - i * 2.5, sd, sd < 0 ? HERO.jersey : 0x6a35f2]);
    const sg = merge([tint(cap(0.2, 0.42).translate(0, 1.18, 0), 0xffffff), tint(ball(0.21, 1, 1, 1).translate(0, 1.72, 0), 0xffffff), ...[-0.1, 0.1].flatMap((x) => [tint(cap(0.085, 0.62).translate(x, 0.45, 0), 0xf4f0ff)]), ...[-1, 1].map((x) => tint(cap(0.07, 0.42).rotateZ(x * 0.35).translate(x * 0.3, 1.15, 0), 0xe0b090))]);
    const bm = new T.InstancedMesh(sg, pm, bench.length); bench.forEach(([x, z, sd, c], i) => { M.makeRotationY(sd * Math.PI / 2).setPosition(x, 0, z); bm.setMatrixAt(i, M); bm.setColorAt(i, C.setHex(c)); }); bm.castShadow = true; bm.frustumCulled = false; g.add(bm);
    // padded boards round the pitch
    const bc = [0xff3d8a, 0xffd21f, 0x18b7c9, 0xff5a2c, 0x6a35f2], bg = [];
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) bg.push(tint(box(0.3, 0.95, 4.7, s * (D - 1.3), 0.47, 6 - i * 4.9), bc[(i + (s > 0 ? 2 : 0)) % 5]));
    for (let i = 0; i < 9; i++) bg.push(tint(box(4.6, 0.95, 0.3, -19 + i * 4.8, 0.47, -GOAL - 21), bc[i % 5]), tint(box(4.6, 0.95, 0.3, -19 + i * 4.8, 0.47, 21), bc[(i + 2) % 5]));
    // sideline: marker pads every five yards, feather flags every ten
    const fl = [];
    for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) { const x = s * (HALF_W + 1.7), z = -i * 5 * YD; bg.push(tint(box(0.34, 0.5, 0.34, x, 0.25, z), i % 2 ? 0xffffff : 0xff6a1f)); if (i % 2) fl.push(tint(cyl(0.035, 0.045, 3.3, 1.65).translate(x + s * 0.9, 0, z), 0x3a2f63), tint(box(0.8, 2.1, 0.07, x + s * 1.32, 2.2, z), bc[(i + (s > 0 ? 1 : 3)) % 5])); }
    bg.push(...fl)
    add(merge(bg), toon({ vertexColors: true }));
    // goal posts
    const post = [cyl(0.16, 0.16, 3, 1.5).translate(0, 0, 1.2), box(6.2, 0.22, 0.22, 0, 3.05), ...[-3, 3].map((x) => cyl(0.1, 0.1, 7, 6.5).translate(x, 0, 0)), box(0.22, 0.22, 1.3, 0, 3, 0.6)];
    const pz = -GOAL - 14; const pp = add(merge(post), toon({ color: 0xffd21f }), 0, 0, pz); pp.castShadow = true; add(merge(post), inkMat(0.04), 0, 0, pz);
    add(cap(0.42, 1.3), toon({ color: 0xff3d5a }), 0, 0.95, pz + 1.2);
    // corner pylons
    const py = []; for (const z of [0, -GOAL]) for (const s of [-1, 1]) py.push(box(0.2, 0.5, 0.2, s * HALF_W, 0.25, z)); add(merge(py), toon({ color: 0xff6a1f }));
    // light towers
    for (const s of [-1, 1]) for (const z of [-12, -52, -92]) { add(cyl(0.3, 0.45, 24, 12), toon({ color: 0x5a4a9c }), s * (D + 14), 0, z); add(box(5, 3.2, 0.5), new T.MeshBasicMaterial({ color: L.night ? 0xffffff : 0xe6ecff, fog: false }), s * (D + 13.6), 24.5, z).lookAt(0, 0, z); if (L.night || L.weather === 'rain') { const sp = new T.Sprite(new T.SpriteMaterial({ map: this.glow(), color: 0xcfe0ff, blending: T.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.setScalar(26); sp.position.set(s * (D + 13), 24.5, z); g.add(sp); } }
    // a blimp, because every big game needs one
    const bl = this.blimp = new T.Group(); bl.add(new T.Mesh(ball(6, 2.1, 1, 1), toon({ color: 0xff3d8a, fog: false })), new T.Mesh(ball(6.05, 2.1, 0.22, 1), toon({ color: 0xffffff, fog: false })), new T.Mesh(box(4, 1.4, 1.6, 0, -6.4), toon({ color: 0x3a2f63, fog: false })), new T.Mesh(box(4, 7, 0.5, 11, 0), toon({ color: 0xffd21f, fog: false }))); bl.position.set(-40, 44, -170); g.add(bl);
    this.weather(L, g);
  }
  glow() { return canvas(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.2, 'rgba(200,215,255,.35)'); r.addColorStop(1, 'rgba(120,140,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }); }

  weather(L, g) {
    this.ground(L, g);
    this.wx = null; if (!L.weather) return;
    const n = { rain: 700, snow: 900, confetti: 320 }[L.weather], geo = { rain: box(0.018, 0.7, 0.018), snow: new T.IcosahedronGeometry(0.045, 0), confetti: new T.PlaneGeometry(0.12, 0.2) }[L.weather];
    const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: L.weather === 'rain' ? 0xd8f2ff : 0xffffff, side: T.DoubleSide, transparent: true, opacity: L.weather === 'rain' ? 0.6 : 1 }), n); m.frustumCulled = false; g.add(m);
    const p = Array.from({ length: n }, () => [Math.random() * 36 - 18, Math.random() * 14, Math.random() * 40 - 32, Math.random() * 6]);
    if (L.weather === 'confetti') for (let i = 0; i < n; i++) { C.setHex([0xffc21a, 0xff3d8a, 0x1fd1c1, 0xffffff][i % 4]); m.setColorAt(i, C); }
    this.wx = { m, p, kind: L.weather };
  }

  // Things to run past. Tufts of grass and streaks of wind are recycled around
  // the camera, so a few hundred cover the whole field.
  ground(L, g) {
    const n = 520, blade = (x, z, h, r) => new T.ConeGeometry(0.022, h, 3, 1, true).translate(0, h / 2, 0).rotateZ(r).translate(x, 0, z), snowy = L.weather === 'snow';
    const geo = merge([blade(0, 0, 0.13, 0), blade(0.03, 0.01, 0.1, -0.4), blade(-0.03, -0.01, 0.1, 0.42), blade(0.01, 0.03, 0.085, -0.15)]);
    const m = new T.InstancedMesh(geo, toon({ side: T.DoubleSide }), n), A = new T.Color(L.grassA), B = new T.Color(L.grassB), W = new T.Color(snowy ? 0x7fae8a : 0xffffff), K = new T.Color(snowy ? 0x4f8f63 : 0x06351c); m.frustumCulled = false; m.receiveShadow = true;
    const p = Array.from({ length: n }, (_, i) => { C.copy(i % 2 ? A : B).lerp(i % 3 ? K : W, i % 3 ? 0.3 : 0.24); m.setColorAt(i, C); return [(Math.random() * 2 - 1) * (HALF_W + 5), Math.random() * TILE, Math.random() * 3.1, 0.7 + Math.random() * 0.9]; });
    g.add(m); this.tufts = { m, p };
    const wn = 64, wm = new T.InstancedMesh(box(0.014, 0.014, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }), wn); wm.frustumCulled = false; g.add(wm);
    this.wind = { m: wm, z: 0, p: Array.from({ length: wn }, () => { const a = Math.random() * Math.PI * 2, r = 2.1 + Math.random() * 4.2; return [Math.cos(a) * r, Math.abs(Math.sin(a)) * r * 0.8 + 0.15, Math.random() * 26, 0.6 + Math.random()]; }) };
  }
  stepGround(dt) {
    const c = this.cam.position, fx = this.dirX, fz = this.dirZ, wrap = (v, mid, len) => mid + (((v - mid) % len) + len * 1.5) % len - len / 2;
    if (this.tufts) { const { m, p } = this.tufts, zc = c.z + fz * TILE * 0.42; p.forEach((q, i) => { M.makeRotationY(q[2]).scale(V.setScalar(q[3])); M.setPosition(q[0], 0, wrap(q[1], zc, TILE)); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; }
    const w = this.wind; if (!w) return; const k = Math.max(0, (this.rush || 0) - 0.35) / 0.65; w.m.visible = k > 0.01; if (!w.m.visible) return;
    w.m.material.opacity = Math.min(0.5, 0.42 * k); w.z += dt * (14 + 12 * k); // they come at you faster than the ground does
    M.makeRotationY(Math.atan2(-fx, -fz)); w.p.forEach((q, i) => { const d = wrap(q[2] - w.z, 11, 26); X.set(-fz, 0, fx); V.set(c.x + X.x * q[0] + fx * d, q[1], c.z + X.z * q[0] + fz * d); Y.set(1, 1, (0.7 + 1.9 * k) * q[3]); M.makeRotationY(Math.atan2(-fx, -fz)).scale(Y).setPosition(V); w.m.setMatrixAt(i, M); }); w.m.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------- fx
  buildFx() {
    const n = this.fxN = 260; this.fx = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), toon(), n); this.fx.frustumCulled = false; this.fx.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.fxP = Array.from({ length: n }, () => ({ l: 0 })); this.fxI = 0; this.scene.add(this.fx);
    const sp = []; for (let k = 0; k < 7; k++) { const a = k * 2.4, r = k ? 0.75 + 0.35 * (k % 3) : 0; sp.push(new T.CircleGeometry(k ? 0.2 + 0.09 * (k % 4) : 0.85, 12).translate(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    this.splN = 220; this.splI = 0; this.spl = new T.InstancedMesh(merge(sp).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xc4001d, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), this.splN); this.spl.count = 0; this.spl.frustumCulled = false; this.scene.add(this.spl);
    this.star = new T.Mesh(new T.ShapeGeometry(new T.Shape(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2, r = i % 2 ? 0.55 : 1; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }))), new T.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, depthTest: false })); this.star.visible = false; this.scene.add(this.star); this.starT = 1;
  }
  splat(x, z, r) { if (!this.gore) return; const i = this.splI++ % this.splN; M.makeRotationY(Math.random() * 6.3).scale(V.set(r, 1, r)); M.setPosition(x, 0.024 + (i % 20) * 0.0004, z); this.spl.setMatrixAt(i, M); this.spl.count = Math.min(this.splN, this.splI); this.spl.instanceMatrix.needsUpdate = true; }
  hose() { this.spl.count = 0; this.splI = 0; } // wash the pitch between levels
  blood(x, y, z, n, v) { if (this.gore) this.burst(x, y, z, { n, v, r: 0.085, cols: [0xd60020, 0xff2b45, 0xb3001a], life: 2.5, g: 11, up: 1.3, wet: 1 }); }
  teeth(x, y, z, n) { if (this.gore) this.burst(x, y, z, { n, v: 4.5, r: 0.055, cols: [0xffffff, 0xfff3d6], life: 1.6, g: 10, up: 1.5 }); }
  fxClear() { for (const p of this.fxP) p.l = 0; this.starT = 1; }
  burst(x, y, z, o = {}) { const { n = 8, v = 3, r = 0.09, cols = [0xffffff], life = 0.6, g = 7, up = 1, wet = 0 } = o; for (let i = 0; i < n; i++) { const p = this.fxP[this.fxI = (this.fxI + 1) % this.fxN], a = Math.random() * 6.3; p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * v * Math.random(); p.vz = Math.sin(a) * v * Math.random(); p.vy = Math.random() * v * up; p.r = r * (0.5 + Math.random()); p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = g; p.wet = wet; C.setHex(cols[i % cols.length]); this.fx.setColorAt(this.fxI, C); } this.fx.instanceColor.needsUpdate = true; }
  pow(x, y, z, s) { this.star.position.set(x, y, z); this.starS = s; this.starT = 0; this.star.visible = true; this.star.rotation.z = Math.random() * 6; }
  stepFx(dt) {
    this.fxP.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; if (p.wet && p.y <= 0.03) { this.splat(p.x, p.z, p.r * (1.2 + Math.random() * 1.8)); p.l = 0; } const near = Math.hypot(p.x - this.cam.position.x, p.y - this.cam.position.y, p.z - this.cam.position.z) < 1.8, s = near ? 0 : p.r * Math.min(1, p.l / p.L * 2); M.makeScale(s, s, s).setPosition(p.x, p.y, p.z); this.fx.setMatrixAt(i, M); } else this.fx.setMatrixAt(i, HIDE); }); this.fx.instanceMatrix.needsUpdate = true;
    if (this.starT < 1) { this.starT += dt * 3.2; const s = this.starS * (0.4 + 0.9 * Math.sqrt(Math.min(1, this.starT))); const rz = this.star.rotation.z; this.star.quaternion.copy(this.cam.quaternion); this.star.rotateZ(rz * 0 + this.starS); this.star.scale.setScalar(s); this.star.material.opacity = 1 - this.starT; } else this.star.visible = false;
    if (this.wx) { const { m, p, kind } = this.wx, c = this.cam.position; p.forEach((q, i) => { q[1] -= dt * (kind === 'rain' ? 19 : 1.7); if (q[1] < 0) q[1] += 14; const zz = ((q[2] - c.z) % 40 + 40) % 40 - 20 + this.dirZ * 17, xx = q[0] + (kind === 'rain' ? 0 : Math.sin(this.time + q[3]) * 0.6); if (kind === 'confetti') M.makeRotationFromEuler(new T.Euler(this.time * 2 + q[3], q[3], this.time * 3)); else M.identity(); M.setPosition(xx + c.x * 0.5, q[1], zz + c.z); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- frame
  // snap: Float32Array; meta: { n, kinds, threats }
  frame(snap, meta, dt, camera) {
    this.time += dt; this.uTime.value = this.time;
    const n = meta.n; this.drawPlayers(snap, n, meta); this.drawProps(snap, n * N * 3, meta.kinds);
    const b = n * N * 3 + meta.kinds.length * 7; this.ball.position.set(snap[b], snap[b + 1], snap[b + 2]);
    if (meta.held) { const e = [snap[J.ELR * 3] - snap[J.HAR * 3], snap[J.ELR * 3 + 1] - snap[J.HAR * 3 + 1], snap[J.ELR * 3 + 2] - snap[J.HAR * 3 + 2]]; if (meta.hand < 0) for (let c = 0; c < 3; c++) e[c] = snap[J.ELL * 3 + c] - snap[J.HAL * 3 + c]; this.basis(this.ball.position.x, this.ball.position.y, this.ball.position.z, ...e, 1, 0, 0.3, 1); this.ball.quaternion.setFromRotationMatrix(M); } else { this.ball.rotation.x += dt * 9; this.ball.rotation.z += dt * 5; }
    let r = 0; for (const t of meta.threats || []) { const s = 1.5 - Math.min(0.75, t.u * 1.2); C.setHex(t.low ? 0x2ff0ff : 0xff2d55); this.rings.setColorAt(r, C); M.makeScale(s, 1, s).setPosition(t.x, 0.05, t.z); this.rings.setMatrixAt(r++, M); }
    this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
    if (this.zones) for (const z of this.zones) { z.visible = !z.userData.z.hit; z.userData.f.material.opacity = 0.6 + 0.3 * Math.sin(this.time * 6); }
    if (this.blimp) this.blimp.position.x = -40 + Math.sin(this.time * 0.05) * 30;
    NEAR.value = 0; camera(this, dt);
    const px = snap[J.PELVIS * 3], pz = snap[J.PELVIS * 3 + 2], d = this.look.dir, ax = this.camAt.x - this.camPos.x, az = this.camAt.z - this.camPos.z, al = Math.hypot(ax, az) || 1; this.dirX = ax / al; this.dirZ = az / al; // which way the camera looks
    const sx = px + this.dirX * 7, sz = pz + this.dirZ * 7; this.sun.position.set(sx + d[0] * 1.5, d[1] * 1.5, sz + d[2] * 1.5); this.sun.target.position.set(sx, 0, sz);
    this.shake *= Math.exp(-6 * dt);
    this.cam.position.copy(this.camPos); if (this.shake > 0.002) { this.cam.position.x += Math.sin(this.time * 71) * this.shake; this.cam.position.y += Math.sin(this.time * 83) * this.shake; }
    this.cam.lookAt(this.camAt); if (this.roll) this.cam.rotateZ(this.roll);
    if (Math.abs(this.cam.fov - this.fov) > 0.02) { this.cam.fov += (this.fov - this.cam.fov) * Math.min(1, dt * 5); this.cam.updateProjectionMatrix(); }
    this.stepGround(dt); this.stepFx(dt); this.r.render(this.scene, this.cam);
  }
}
