// The very first runner this game had: capsules and balls, flat colours, an ink line round him and two big white eyes.
// He is worn like any other outfit. One mesh for him and one for the line, each piece carried by its own matrix.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { J } from './body.js';
import { lit, flat, canvas } from './materials.js';

const cap = (r, l, sx = 1, sz = 1) => new T.CapsuleGeometry(r, l, 9, 26).scale(sx, 1, sz), ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 32, 22).scale(x, y, z);
const box = (x, y, z, px = 0, py = 0, pz = 0) => new T.BoxGeometry(x, y, z).translate(px, py, pz), cyl = (a, b, h, y = 0, n = 26) => new T.CylinderGeometry(a, b, h, n).translate(0, y, 0);
const HEAD = 0, EYES = 1, OUT = 2, PADS = 3, TORSO = 4, HIPS = 5, UARM = 6, FARM = 8, THIGH = 10, SHIN = 12, FOOT = 14, SLOTS = 16; // which matrix carries a piece; limbs have a left and a right
const KEYS = ['helmet', 'stripe', 'skin', 'trim', 'jersey', 'pants', 'sock', 'glove', 'shoe', 'white', 'black', 'number'], K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const PI = Math.PI, both = (s) => [s, s + 1];
// [slots, colour, inked, shape]. The front of every piece is -z. Arms and back are a touch longer than they were, for the taller man he is now.
const PIECES = [
  [[HEAD], K.helmet, 1, () => ball(0.245, 0.96, 1, 1.08).translate(0, 0.03, 0.01)],
  [[HEAD], K.stripe, 0, () => new T.TorusGeometry(0.25, 0.032, 10, 40, PI * 1.15).rotateY(PI / 2).scale(1, 1, 1.07).rotateX(-0.25).translate(0, 0.032, 0.01)],
  [[HEAD], K.skin, 0, () => new T.SphereGeometry(0.25, 30, 14, PI * 1.18, PI * 0.64, PI * 0.36, PI * 0.27).scale(0.98, 1, 1.09).translate(0, 0.03, 0.005)],
  [[HEAD], K.trim, 0, () => mergeGeometries([-0.075, -0.15].map((y, i) => new T.TorusGeometry(0.235 - i * 0.03, 0.02, 8, 24, PI * 0.8).rotateX(PI / 2).rotateY(PI * 0.1).scale(1, 1, -1.32).translate(0, y, -0.005)).concat(box(0.03, 0.13, 0.03, 0, -0.1, -0.3)))],
  [[EYES], K.white, 0, () => mergeGeometries([-1, 1].map((k) => ball(0.068, 0.82, 1.15, 0.4).translate(k * 0.062, 0.035, -0.262)))],
  [[EYES], K.black, 0, () => mergeGeometries([-1, 1].map((k) => ball(0.032, 0.9, 1.2, 0.5).translate(k * 0.048, 0.025, -0.288)))],
  [[OUT], K.black, 0, () => mergeGeometries([-1, 1].flatMap((k) => [-1, 1].map((d) => box(0.028, 0.15, 0.03).rotateZ(d * 0.78).translate(k * 0.075, 0.03, -0.28))))], // crosses for eyes once he is out of it
  [[PADS], K.jersey, 1, () => cap(0.165, 0.31, 1, 1.05).rotateZ(PI / 2).scale(1, 0.92, 1).translate(0, -0.01, 0)],
  [[TORSO], K.jersey, 1, () => cap(0.185, 0.25, 1.06, 0.86)],
  [[TORSO], K.number, 0, () => mergeGeometries([0, 1].map((k) => new T.PlaneGeometry(0.3, 0.33).rotateY(k * PI).translate(0, 0.07, k ? -0.187 : 0.187)))],
  [[HIPS], K.pants, 1, () => ball(0.19, 1.05, 0.85, 0.95).translate(0, -0.01, 0)],
  [[HIPS], K.trim, 0, () => new T.CylinderGeometry(0.19, 0.195, 0.05, 30).scale(1.04, 1, 0.9).translate(0, 0.1, 0)],
  [both(UARM), K.skin, 1, () => cap(0.075, 0.23)], [both(UARM), K.jersey, 1, () => cyl(0.1, 0.105, 0.17, 0.065, 26)],
  [both(FARM), K.skin, 1, () => cap(0.07, 0.19)], [both(FARM), K.glove, 1, () => ball(0.1, 1, 1.05, 0.9).translate(0, -0.165, 0)],
  [both(THIGH), K.pants, 1, () => cap(0.118, 0.27)], [both(SHIN), K.sock, 1, () => cap(0.09, 0.24)],
  [both(FOOT), K.shoe, 1, () => cap(0.075, 0.15).rotateX(PI / 2).scale(1.1, 0.95, 1).translate(0, -0.015, -0.07)],
];
function build(inkOnly) {
  return mergeGeometries(PIECES.filter((p) => !inkOnly || p[2]).flatMap(([slots, key, , make]) => slots.map((slot) => { const g0 = make(), g = g0, n = g.attributes.position.count, tag = new Float32Array(n * 2); for (let i = 0; i < n; i++) { tag[i * 2] = slot; tag[i * 2 + 1] = key; } g.setAttribute('tag', new T.BufferAttribute(tag, 2)); return g; })));
}
const VS = `attribute vec2 tag; uniform mat4 uSlot[${SLOTS}]; varying vec2 vUv3; flat varying float vKey; varying vec3 vHere;\n`;
const PLACE = `mat4 sl = uSlot[int(tag.x + .5)]; vec3 transformed = (sl * vec4(position, 1.)).xyz; vUv3 = uv; vKey = tag.y; vHere = transformed;`;
const FS = `uniform vec3 uCol[${KEYS.length}]; uniform sampler2D uNumber; uniform vec4 uGlow; uniform float uDirt, uNear; varying vec2 vUv3; flat varying float vKey; varying vec3 vHere;\n`;
const FADE = ['clipping_planes_fragment', 'if (uNear < 0.) { float d = 1. / gl_FragCoord.w, nr = -uNear; if (d < nr && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .005837)))) > smoothstep(nr * .5, nr, d)) discard; }'];
const M = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), C = new T.Color(), TURN = [-1, 1].map((k) => new T.Matrix4().makeRotationY(1.5 * k));

export class Classic {
  constructor(scene, NEAR) {
    this.slots = Array.from({ length: SLOTS }, () => new T.Matrix4()); this.cols = KEYS.map(() => new T.Color());
    const number = canvas(256, 256, (c) => { c.font = '210px "Lilita One", "Arial Black", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('22', 128, 138); }, false);
    const uniforms = this.u = { uSlot: { value: this.slots }, uCol: { value: this.cols }, uNumber: { value: number }, uGlow: { value: new T.Vector4() }, uDirt: { value: 0 }, uNear: NEAR };
    // Three flat steps of sunlight instead of a smooth fall-off, as he was drawn the first time round.
    const mat = lit({ roughness: 0.62 }, { key: 'classic', end: 'moving', uniforms, vs: VS, fs: FS, v: [['beginnormal_vertex', 'vec3 objectNormal = normalize(mat3(uSlot[int(tag.x + .5)]) * normal);'], ['begin_vertex', PLACE]], f: [FADE,
      ['color_fragment', 'int key = int(vKey + .5); diffuseColor.rgb = uCol[key]; if (key == ' + K.number + ' && texture2D(uNumber, vUv3).a < .5) discard; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .1, .05), uDirt * smoothstep(.45, .75, texture2D(uNoise, vHere.xy * 1.7 + vHere.z).r) * .8);'],
      ['lights_fragment_end', '#include <lights_fragment_end>\n { vec3 full = max(vec3(1e-4), diffuseColor.rgb * directionalLights[0].color * RECIPROCAL_PI); float t = dot(reflectedLight.directDiffuse, vec3(1.)) / dot(full, vec3(1.)), w = fwidth(t) + .01; t = .1 + .52 * smoothstep(.06 - w, .06 + w, t) + .38 * smoothstep(.46 - w, .46 + w, t); reflectedLight.directDiffuse = full * t; reflectedLight.directSpecular *= .35; }'],
      ['emissivemap_fragment', 'totalEmissiveRadiance += uGlow.rgb * uGlow.a * .25;']] });
    const ink = flat({ color: 0x1a1433, side: T.BackSide }, { key: 'classicInk', end: 'moving', uniforms, vs: VS, v: [['begin_vertex', PLACE + ' transformed += normalize(mat3(sl) * normal) * .015;']], fs: FS, f: [FADE] });
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', PLACE); }; depth.customProgramCacheKey = () => 'classic-shadow';
    const add = (g, m) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = -1; scene.add(o); return o; };
    this.man = add(build(false), mat); this.man.castShadow = this.man.receiveShadow = true; this.man.customDepthMaterial = depth; this.man.layers.enable(1); this.line = add(build(true), ink);
  }
  paint(kit, skin) { KEYS.forEach((k, i) => this.cols[i].setHex({ skin, white: 0xffffff, black: 0x14101f, number: kit.trim }[k] ?? kit[k])); }
  show(on) { this.man.visible = this.line.visible = on; }
  put(slot, ox, oy, oz, u, r, s, w = 1) {
    Y.set(...u).normalize(); X.set(...r); X.addScaledVector(Y, -X.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(Y, -Y.x); X.normalize(); Z.crossVectors(X, Y);
    this.slots[slot].makeBasis(X.multiplyScalar(s * w), Y.multiplyScalar(s), Z.multiplyScalar(s * w)).setPosition(ox, oy, oz);
  }
  // snap: his joints first; s: his size; out: knocked silly; look: how far his head is turned; broken: [left, right] shins
  draw(snap, s, girth, out, look, broken, dirt, glow) {
    const q = (j, c) => snap[j * 3 + c], d = (a, b) => [q(a, 0) - q(b, 0), q(a, 1) - q(b, 1), q(a, 2) - q(b, 2)], mix = (a, b, t) => [0, 1, 2].map((c) => q(a, c) * (1 - t) + q(b, c) * t), sh = d(J.SHR, J.SHL), hp = d(J.HPR, J.HPL), sp = d(J.CHEST, J.PELVIS), hd = d(J.HEAD, J.CHEST), [gc, gh] = girth;
    { const l = Math.hypot(...sp) || 1, up = Math.max(0, Math.min(1, (sp[1] / l - 0.5) / 0.35)) * 0.5, n = Math.hypot(...hd) || 1, u = [hd[0] / n * (1 - up), hd[1] / n * (1 - up) + up, hd[2] / n * (1 - up)], m = Math.hypot(...sh) || 1, r = sh.map((v) => v / m), ul = Math.hypot(...u) || 1, f = [(u[1] * r[2] - u[2] * r[1]) / ul, (u[2] * r[0] - u[0] * r[2]) / ul, (u[0] * r[1] - u[1] * r[0]) / ul], c = Math.cos(look), k = Math.sin(look), side = r.map((v, i) => v * c + f[i] * k), h = [0, 1, 2].map((i) => q(J.HEAD, i) + u[i] / ul * 0.055 * s);
      this.put(HEAD, ...h, u, side, s * 1.04); this.slots[EYES].copy(this.slots[HEAD]); this.slots[OUT].copy(this.slots[HEAD]); this.slots[out ? EYES : OUT].makeScale(0, 0, 0); }
    this.put(PADS, ...mix(J.CHEST, J.PELVIS, 0), sp, sh, s, gc); this.put(TORSO, ...mix(J.CHEST, J.PELVIS, 0.45), sp, sh, s, gc); this.put(HIPS, ...mix(J.PELVIS, J.PELVIS, 0), sp, hp, s, gh);
    for (let k = 0; k < 2; k++) {
      for (const [slot, a, b, r] of [[UARM, J.SHL, J.ELL, sh], [FARM, J.ELL, J.HAL, sh], [THIGH, J.HPL, J.KNL, hp], [SHIN, J.KNL, J.FTL, hp]]) this.put(slot + k, ...mix(a + k, b + k, 0.5), d(a + k, b + k), r, s);
      const f = J.FTL + k, u = d(J.KNL + k, f), l = Math.hypot(...u) || 1; this.put(FOOT + k, q(f, 0), q(f, 1), q(f, 2), [u[0] / l, u[1] / l + 0.5, u[2] / l], hp, s); if (broken[k]) this.slots[FOOT + k].multiply(TURN[k]);
    }
    this.u.uDirt.value = dirt; this.u.uGlow.value.fromArray(glow);
  }
}
