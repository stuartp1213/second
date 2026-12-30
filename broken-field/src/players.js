// Dresses and moves the sculpted players. Bones go to the graphics chip as a
// small table, one row per man, so a whole squad is a handful of draw calls.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { J, N } from './body.js';
import { FITS, BIND, BONES, REST, PART } from './rig.js';
import { PAINT, numerals } from './paint.js';
import { person, stranger } from './person.js';
import { lit, weave, sheer, canvas, AIR } from './materials.js';
import { makeBalls } from './balls.js';
import { ready, fetchSuit } from './figure.js';
import { Classic } from './classic.js';
import { HERO, KITS, TELLS } from './looks.js';

export const MAX = 32; const NEAREST = 6, FAR = 7; // how many get the detailed body, and out to what distance
const ONE = [1, 1, 1, 1], KW = 20, BW = BONES * 3;
export const NEAR = { value: 0 }; // anyone closer to the camera than this dissolves; 0 is off
const RIM = { value: new T.Vector3() }; export const SNOW = { value: 0 };

const f = (v) => v.toFixed(5), aD = `vec2(${f(REST.arm[0])}, ${f(REST.arm[1])})`, SH = `vec2(${f(REST.shoulder[0])}, ${f(REST.shoulder[1])})`, lD = `vec2(${f(REST.leg[0])}, ${f(REST.leg[1])})`, HP = 'vec2(.1, -.04)';
const VS = `attribute float who; attribute vec4 bone, weight, info, s0, s1, s2, s3, t0, t1; uniform highp sampler2D uBones, uKit; uniform vec4 uFar; uniform float uFace;
varying vec3 vRest, vB0, vB1, vB2; varying vec2 vUv2; varying float vOpen; flat varying float vWho, vPart, vDrawn, vKind; varying vec3 vTurn;
vec4 b0, b1, b2, me; vec4 kit_(int i) { return texelFetch(uKit, ivec2(i, int(who + .5)), 0); }
void pose() { int r = int(who + .5); me = kit_(16); b0 = b1 = b2 = vec4(0.); for (int k = 0; k < 3; k++) { float w = weight[k]; if (w <= 0.) continue; int b = int(bone[k] + .5) * 3; b0 += w * texelFetch(uBones, ivec2(b, r), 0); b1 += w * texelFetch(uBones, ivec2(b + 1, r), 0); b2 += w * texelFetch(uBones, ivec2(b + 2, r), 0); } }
// kit(16): how much of a woman, how heavy, how lean, which hair. kit(17): his face, mixed from two others.
vec3 shaped(vec3 p) { vec2 fc = kit_(17).xy; return p + s0.xyz * (me.x * uFar.x) + s1.xyz * (me.y * uFar.y) + s2.xyz * (me.z * uFar.z) + s3.xyz * (fc.x * uFar.w) + vec3(s0.w, s1.w, s2.w) * (fc.y * uFace); }
// kit(19): how thick his arms and legs are. Each limb swells or shrinks about its own bone and is back to size at the wrist and the ankle.
vec3 limbs(vec3 p) { vec2 g = kit_(19).xy; if (abs(g.x - 1.) + abs(g.y - 1.) < .004) return p; float arm = 0., leg = 0., m = p.x < 0. ? -1. : 1.; for (int k = 0; k < 3; k++) { arm += weight[k] * step(2.5, bone[k]) * step(bone[k], 6.5); leg += weight[k] * step(6.5, bone[k]) * step(bone[k], 10.5); }
  vec2 q = vec2(p.x * m, p.y), a = q - ${SH}, l = q - ${HP}; float ta = dot(a, ${aD}), tl = dot(l, ${lD}); a -= ta * ${aD}; l -= tl * ${lD}; int part_ = int(info.x + .5); if (part_ == ${PART.ARM} || part_ == ${PART.LEG}) g = min(g, 1. + (g - 1.) * .8); float ka = (g.x - 1.) * arm * smoothstep(-.02, .13, ta) * smoothstep(.565, .47, ta), kl = (g.y - 1.) * leg * smoothstep(-.1, .1, tl) * smoothstep(.84, .7, tl); vec2 d = a * ka + l * kl; return p + vec3(d.x * m, d.y, p.z * (ka + kl)); }
vec3 leaning() { return t0.xyz * me.x + t1.xyz * me.y; } // how that turns the surface
// Loose cloth lifts off him when he moves: a little across the back and belly, more at the sleeves.
uniform float uTime;
vec3 flap(vec3 p) { float go = kit_(14).z; if (go < .02 || int(info.x + .5) != ${PART.BODY} || position.y < .05 || position.y > .5) return p; vec3 q = position; float ax = abs(q.x), ta = dot(vec2(ax, q.y) - ${SH}, ${aD}), sleeve = smoothstep(.05, .12, ta) * (1. - step(.21, ta)), t = uTime * (9. + 9. * go) + who * 2.1;
  float body = smoothstep(.05, .13, q.y) * smoothstep(.36, .26, q.y) * (.55 + .45 * step(0., q.z)); return p + normal * (go * (.0085 * body * (sin(q.y * 34. + q.x * 11. + t) + .6 * sin(q.y * 61. - q.x * 23. + t * 1.7)) + .009 * sleeve * sin(ta * 60. + q.z * 30. + t * 1.3))); }
const vec3 GONE = vec3(0., -9., 0.);
vec3 posed(vec3 p) { int k = int(info.x + .5); p = flap(limbs(shaped(p)));
  if (k == ${PART.HAIR} || k == ${PART.STRAP}) { if (info.y > .5 && abs(me.w - info.y) > .5) return GONE; if (k == ${PART.HAIR}) { float go = kit_(14).z, dn = smoothstep(.66, .5, position.y); p += dn * go * vec3(.012 * sin(uTime * 11. + who * 3. + p.x * 20.), .01 + .008 * sin(uTime * 13. + p.x * 31.), .02 + .012 * sin(uTime * 9. + who + p.x * 9.)); } } // one head of hair out of several
  if (k == ${PART.GLOVE} && info.y > .5 && abs(kit_(p.x > 0. ? 7 : 6).a + 1. - info.y) > .5) return GONE; // and one hand out of three
  vec4 q = vec4(p, 1.); return vec3(dot(b0, q), dot(b1, q), dot(b2, q)); }
`;
const BEGIN = 'vec3 transformed = posed(position); vRest = position; vWho = who; vPart = info.x; vKind = info.y; vOpen = info.w / 255.; vDrawn = info.z; vUv2 = uv; { mat3 V_ = mat3(viewMatrix); vB0 = V_ * vec3(b0.x, b1.x, b2.x); vB1 = V_ * vec3(b0.y, b1.y, b2.y); vB2 = V_ * vec3(b0.z, b1.z, b2.z); } vTurn = leaning();';
const FRAG = [
  ['clipping_planes_fragment', 'if (uNear < 0. || (vWho > .5 && uNear > 0.)) { float d = 1. / gl_FragCoord.w, nr = abs(uNear); if (d < nr && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .005837)))) > smoothstep(nr * .5, nr, d)) discard; }'],
  ['color_fragment', 'diffuseColor.rgb = dressed();'], ['roughnessmap_fragment', 'float roughnessFactor = clamp(gRough, .04, 1.);'], ['metalnessmap_fragment', 'float metalnessFactor = gMetal;'],
  // between the fingers the picture was taken edge-on and cannot be trusted; there the plain shape of the hand decides
  ['normal_fragment_maps', 'vec3 form_ = texture2D(uForm, vUv2).xyz * 2. - 1. + vTurn; if (vDrawn > .5) { vec3 told = normalize(vB0 * form_.x + vB1 * form_.y + vB2 * form_.z); normal = int(vPart + .5) == 1 ? normalize(mix(normal, told, smoothstep(.5, .8, dot(normal, told)))) : told; } normal = bump(normal, -vViewPosition, gBump);'],
  ['lights_fragment_maps', '#include <lights_fragment_maps>\n iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(.33, .47, .2))), .55);'], // white kits stay white under a blue sky
  // a cool light over one shoulder and a fainter one over the other pick him out from the background
  ['emissivemap_fragment', 'float fr = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), kick = smoothstep(.05, .95, dot(normal, vec3(.82, .5, 0.))) + .55 * smoothstep(.2, 1., dot(normal, vec3(-.9, .35, 0.))); totalEmissiveRadiance += gGlow + uRim * (.22 * (1. - gMud) + diffuseColor.rgb) * fr * fr * (.18 + 1.5 * kick) * (.4 + .6 * gOpen); vec4 lt = kit(12); totalEmissiveRadiance += lt.rgb * lt.a * (.06 + fr * fr * 1.4);'],
];

// ---- cartoon injuries that stick out, worn by the runner only
const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n; };
const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 14, 10).scale(x, y, z);
const snapped = () => { const shaft = [[0, -0.05], [0.026, -0.03], [0.022, 0.06], [0.024, 0.15], [0.034, 0.185], [0, 0.19]].map(([r, y]) => new T.Vector2(r, y)); return mergeGeometries([tint(new T.LatheGeometry(shaft, 10), 0xfff3da), tint(ball(0.036).translate(-0.024, 0.19, 0), 0xfff8e8), tint(ball(0.036).translate(0.024, 0.19, 0), 0xfff8e8)].map((g) => g.rotateZ(1.05).translate(0.03, 0, 0)).concat(tint(ball(0.052, 1, 0.8, 1), 0xb00016), tint(ball(0.026).translate(0.04, 0.03, 0.02), 0xd8142c))); };
const lump = () => mergeGeometries([tint(ball(0.05, 1, 0.9, 1), 0x7a2a9c), tint(ball(0.03).translate(0.028, 0.012, -0.03), 0xc060e8)]);
const WOUNDS = [['armL', 5, 7, 3], ['armR', 6, 8, 4], ['legL', 11, 13, 9], ['legR', 12, 14, 10]].flatMap(([part, a, b, c]) => [{ part, grade: 1, a, b: c, t: 0.12, bruise: 1 }, { part, grade: 2, a, b, t: 0.45 }]);

const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], M = new T.Matrix4(), P = new T.Vector3();
const OUT = 0.17, TWIST = 1.5; // where a foot points once the shin has gone

// Where each ball sits against the forearm: how far down the arm, how far off it, how much it tips. The hands in tools/figure/parts.py are closed round these.
const TUCK = Object.fromEntries(Object.entries({ '': [0.56, 0.121, 13], rugby: [0.575, 0.121, 6], soccer: [0.64, 0.132, 0], classic: [0.56, 0.175, 10] }).map(([k, [t, o, tip]]) => { const [ax, ay] = REST.arm, [sx, sy] = REST.shoulder, a = tip * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [k, { at: [sx + ax * t + ay * o, sy + ay * t - ax * o, -0.004], long: [ax * c - ay * s, ay * c + ax * s, 0], face: [ay * c + ax * s, -ax * c + ay * s, 0] }]; }));
const QX = new T.Vector3(), QY = new T.Vector3(), QZ = new T.Vector3();

export class Players {
  constructor(scene) {
    const tex = (w) => { const t = new T.DataTexture(new Float32Array(w * MAX * 4), w, MAX, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
    this.bones = tex(BW); this.kit = tex(KW);
    const atlas = canvas(1000, 720, numerals, false); atlas.anisotropy = 4;
    const shared = { uBones: { value: this.bones }, uKit: { value: this.kit }, uNums: { value: atlas }, uNear: NEAR, uRim: RIM, uSnow: SNOW, uTime: AIR.uTime };
    const cloth = (maps) => { const uniforms = { ...shared, ...maps }, mat = lit({}, { key: 'player', end: 'moving', uniforms, vs: VS, fs: PAINT, v: [['beginnormal_vertex', 'pose(); vec3 objectNormal = normalize(vec3(dot(b0.xyz, normal + leaning()), dot(b1.xyz, normal + leaning()), dot(b2.xyz, normal + leaning())));'], ['begin_vertex', BEGIN]], f: FRAG });
      const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', 'pose(); ' + BEGIN); }; depth.customProgramCacheKey = () => 'player-shadow'; return { mat, depth }; };
    // Two meshes for a suit: the near one, and the light one that does the distance, every shadow and every reflection.
    this.make = (name) => {
      const own = ready[name], c = cloth(own.maps), put = (g0) => { const g = new T.InstancedBufferGeometry().copy(g0), who = new T.InstancedBufferAttribute(new Float32Array(MAX), 1); who.setUsage(T.DynamicDrawUsage); g.setAttribute('who', who); g.instanceCount = 0; const m = new T.Mesh(g, c.mat); m.frustumCulled = false; m.renderOrder = -1; m.receiveShadow = true; scene.add(m); return m; };
      const S = { fine: put(own.near), coarse: put(own.far), near: 0, far: 0, all: 0 }, g = S.coarse.geometry; S.coarse.castShadow = true; S.coarse.customDepthMaterial = c.depth; S.coarse.layers.enable(1);
      S.coarse.onBeforeRender = (r, s, cam) => { g.instanceCount = cam.isMirror ? S.all : S.far; }; S.coarse.onBeforeShadow = () => { g.instanceCount = S.all; }; return S;
    };
    this.suits = { football: this.make('football') }; this.worn = 'football';
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sheer({ color: 0x000000, map: canvas(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.62)'); r.addColorStop(0.5, 'rgba(255,255,255,.24)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }) }, { key: 'blob' }), MAX * 3); this.blobs.frustumCulled = false; this.blobs.renderOrder = 6; scene.add(this.blobs);
    // the football
    this.balls = makeBalls(); this.balls.classic = this.balls['']; this.ball = new T.Mesh(this.balls[''].geometry, this.balls[''].material); this.ball.castShadow = true; scene.add(this.ball);
    const vm = lit({ vertexColors: true, roughness: 0.18 }, { key: 'ball', end: 'moving' }), sn = snapped(), lp = lump(); this.wounds = WOUNDS.map((w) => { const m = new T.Mesh(w.bruise ? lp : sn, vm); m.castShadow = true; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return { ...w, m }; });
    this.classic = new Classic(scene, NEAR); this.C = new T.Color(); this.glow = new Float32Array(MAX * 4);
  }
  // The body for a costume is fetched the first time somebody puts it on; until it is here he wears his pads.
  wear(fit) {
    this.fit = fit; Object.assign(this.ball, this.balls[fit || '']); const name = fit || 'football'; this.classic.show(fit === 'classic'); if (this.suits[name] || name === 'classic') { this.worn = name; return; }
    if (ready[name]) { this.suits[name] = this.make(name); this.worn = name; return; } this.worn = 'football'; fetchSuit(name).then(() => { if (this.fit === fit) this.repaint?.(); }).catch(() => {});
  }
  rim(v) { RIM.value.fromArray(v); }

  paint(world, foe, hero = HERO) {
    this.repaint = () => this.paint(world, foe, hero); this.wear(hero.fit); const all = this.crew = [world.player, ...world.defenders], k = this.kit.image.data, C = this.C; this.scales = all.map((a) => a.body.scale); this.wide = all.map((a) => (a.kind === 'big' ? 1.14 : a.kind === 'backer' ? 1.04 : 1)); this.glow.fill(0); this.girth = [];
    all.forEach((a, i) => {
      const kit = i ? KITS[foe] : hero, raw = (c, x, y, z, w) => k.set([x, y, z, w], (i * KW + c) * 4), set = (c, hex, w = 0) => { C.setHex(hex); raw(c, C.r, C.g, C.b, w); }, tell = i && TELLS[a.kind], n = i ? { big: 40, backer: 20, diver: 10, missile: 30 }[a.kind] + (i * 3) % 10 : 21, m = i ? stranger(i * 7 + foe.length * 5 + a.kind.length, a.kind) : person(hero.me), fit = i || this.worn !== (hero.fit || 'football') ? 0 : FITS[this.worn]?.id || 0; if (!i) this.classic.paint(kit, m.skin);
      set(0, kit.jersey, n % 10); set(1, kit.trim, Math.floor(n / 10)); set(2, tell || kit.helmet, kit.metal ?? 0.12); set(3, tell ? kit.jersey : kit.stripe, kit.decal || 0); set(4, kit.pants, fit); set(5, kit.sock); set(6, kit.glove); set(7, kit.shoe); set(8, m.skin); set(9, m.tint, kit.under || 0); k.fill(0, (i * KW + 10) * 4, (i * KW + 15) * 4); set(15, kit.edge ?? 0x15161c);
      raw(16, m.woman, m.heavy, m.lean, m.hair); raw(19, m.girth[2], m.girth[3], 0, 0); this.girth[i] = m.girth; raw(17, m.face[0], m.face[1], m.beard, m.paint); set(18, m.eyes);
    });
  }

  // One bone: from joint o, up axis u, right-ish axis r, scales; rest leans (sa, ca) for limbs.
  bone(i, b, o, ux, uy, uz, rx, ry, rz, s, w, sa = 0, ca = 1) {
    let l = Math.hypot(ux, uy, uz) || 1; Y[0] = ux / l; Y[1] = uy / l; Y[2] = uz / l; let d = rx * Y[0] + ry * Y[1] + rz * Y[2]; X[0] = rx - d * Y[0]; X[1] = ry - d * Y[1]; X[2] = rz - d * Y[2]; l = Math.hypot(X[0], X[1], X[2]);
    if (l < 1e-4) { const a = Math.abs(Y[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]; d = a[0] * Y[0] + a[2] * Y[2]; for (let c = 0; c < 3; c++) X[c] = a[c] - d * Y[c]; l = Math.hypot(X[0], X[1], X[2]); }
    X[0] /= l; X[1] /= l; X[2] /= l; Z[0] = X[1] * Y[2] - X[2] * Y[1]; Z[1] = X[2] * Y[0] - X[0] * Y[2]; Z[2] = X[0] * Y[1] - X[1] * Y[0];
    const D = this.bones.image.data, q = BIND[b], sw = s * w; let e = (i * BW + b * 3) * 4;
    for (let c = 0; c < 3; c++, e += 4) { const m0 = sw * X[c] * ca - s * Y[c] * sa, m1 = sw * X[c] * sa + s * Y[c] * ca, m2 = sw * Z[c]; D[e] = m0; D[e + 1] = m1; D[e + 2] = m2; D[e + 3] = o[c] - m0 * q[0] - m1 * q[1] - m2 * q[2]; }
  }
  // The ball rides on the forearm bone, in the hand that was closed round it, so the two can never pass through each other.
  tuck(k, snap, n) {
    const D = this.bones.image.data, e = (5 + k) * 12, m = k ? 1 : -1, t = TUCK[this.worn === 'football' ? '' : this.worn], turn = (v, o) => o.set(D[e] * v[0] * m + D[e + 1] * v[1] + D[e + 2] * v[2], D[e + 4] * v[0] * m + D[e + 5] * v[1] + D[e + 6] * v[2], D[e + 8] * v[0] * m + D[e + 9] * v[1] + D[e + 10] * v[2]), B = this.ball;
    turn(t.at, B.position); B.position.x += D[e + 3]; B.position.y += D[e + 7]; B.position.z += D[e + 11]; turn(t.long, QY).normalize(); turn(t.face, QZ); QZ.addScaledVector(QY, -QZ.dot(QY)).normalize(); QX.crossVectors(QY, QZ); B.quaternion.setFromRotationMatrix(M.makeBasis(QX, QY, QZ));
    const b = snap.length - n * 2 - 3, h = (J.HAL + k) * 3, l = (J.ELL + k) * 3; let off = 0; const d = [0, 1, 2].map((c) => { const at = snap[h + c] + (snap[l + c] - snap[h + c]) * 0.35 + (c === 1 ? 0.05 : 0), v = snap[b + c] - at; off += v * v; return v; }); // still on its way across from the other arm
    const w = Math.max(0, Math.min(1, (Math.sqrt(off) - 0.12) / 0.15)); B.position.x += d[0] * w; B.position.y += d[1] * w; B.position.z += d[2] * w;
  }
  // snap: joints; meta: n, injuries, held, hand
  draw(snap, meta, cam, gore, time) {
    const n = meta.n, inj = meta.injuries || {}, G = (k) => (gore ? inj[k] || 0 : 0), K = this.kit.image.data, [sA, cA] = [REST.arm[0], -REST.arm[1]], [sL, cL] = [REST.leg[0], -REST.leg[1]], o = [0, 0, 0], u = [0, 0, 0], v = [0, 0, 0], h = [0, 0, 0], sh = [0, 0, 0], hp = [0, 0, 0], sp = [0, 0, 0], hd = [0, 0, 0], near = [], far = [], hid = [];
    const fx = -cam.matrixWorld.elements[8], fy = -cam.matrixWorld.elements[9], fz = -cam.matrixWorld.elements[10], cp = cam.position; let blob = 0;
    for (let i = 0; i < n; i++) {
      const b = i * N * 3, s = this.scales[i], w = this.wide[i], [gc, gh] = this.girth?.[i] || ONE, at = (j, t) => { t[0] = snap[b + j * 3]; t[1] = snap[b + j * 3 + 1]; t[2] = snap[b + j * 3 + 2]; return t; }, dir = (a, e, t) => { a = b + a * 3; e = b + e * 3; const x = snap[a] - snap[e], y = snap[a + 1] - snap[e + 1], z = snap[a + 2] - snap[e + 2], l = Math.hypot(x, y, z) || 1; t[0] = x / l; t[1] = y / l; t[2] = z / l; return t; };
      dir(J.SHR, J.SHL, sh); dir(J.HPR, J.HPL, hp); dir(J.CHEST, J.PELVIS, sp); dir(J.HEAD, J.CHEST, hd);
      const up = Math.max(0, Math.min(1, (sp[1] - 0.5) / 0.35)) * 0.6; // on his feet he keeps his eyes level
      at(J.HEAD, o); for (let c = 0; c < 3; c++) o[c] += (snap[b + J.CHEST * 3 + c] - o[c]) * 0.17; // chin over the collar
      { const yaw = snap[snap.length - n * 2 + i], c = Math.cos(yaw), q = Math.sin(yaw), ux = hd[0] * (1 - up), uy = hd[1] * (1 - up) + up, uz = hd[2] * (1 - up), l = Math.hypot(ux, uy, uz) || 1, fx_ = (uy * sh[2] - uz * sh[1]) / l, fy_ = (uz * sh[0] - ux * sh[2]) / l, fz_ = (ux * sh[1] - uy * sh[0]) / l; // the way he is looking
        this.bone(i, 0, o, ux, uy, uz, sh[0] * c + fx_ * q, sh[1] * c + fy_ * q, sh[2] * c + fz_ * q, s, 1); }
      { // the back is not a plank: the ribs follow the neck a little and the hips follow the thighs, and the hips keep their own tilt
        dir(J.HPL, J.KNL, u); dir(J.HPR, J.KNR, v); const c = [0, 1, 2].map((q) => sp[q] + 0.22 * hd[q]), l = [0, 1, 2].map((q) => sp[q] * 0.8 + 0.11 * (u[q] + v[q])), t = l[0] * hp[0] + l[1] * hp[1] + l[2] * hp[2];
        this.bone(i, 1, at(J.CHEST, o), ...c, ...sh, s, w * gc); this.bone(i, 2, at(J.PELVIS, o), l[0] - t * hp[0], l[1] - t * hp[1], l[2] - t * hp[2], ...hp, s, w * gh); }
      for (let k = 0; k < 2; k++) { // k: 0 left, 1 right. Limbs roll so that elbows and knees bend the way they are built to
        const m = k ? 1 : -1, ia = m * (gc - 1) * REST.shoulder[0] * s, il = m * (gh - 1) * 0.1 * s, inn = (j, t, r, e) => { at(j, t); t[0] += r[0] * e; t[1] += r[1] * e; t[2] += r[2] * e; return t; }; let r = sh; dir(J.SHL + k, J.ELL + k, u); dir(J.ELL + k, J.HAL + k, v); h[0] = u[1] * v[2] - u[2] * v[1] + r[0] * 0.3; h[1] = u[2] * v[0] - u[0] * v[2] + r[1] * 0.3; h[2] = u[0] * v[1] - u[1] * v[0] + r[2] * 0.3;
        this.bone(i, 3 + k, inn(J.SHL + k, o, sh, ia), ...u, ...h, s, w, m * sA, cA); this.bone(i, 5 + k, inn(J.ELL + k, o, sh, ia), ...v, ...h, s, w, m * sA, cA);
        const holds = !i && meta.held && (meta.hand < 0 ? 0 : 1) === k; if (holds) this.tuck(k, snap, n); K[(i * KW + 6 + k) * 4 + 3] = holds ? 1 : u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > 0.72 && -(u[0] * sp[0] + u[1] * sp[1] + u[2] * sp[2]) > -0.35 ? 2 : 0; // fingers: round the ball, spread to shove or grab, or easy
        r = hp; dir(J.HPL + k, J.KNL + k, u); dir(J.KNL + k, J.FTL + k, v); h[0] = -(u[1] * v[2] - u[2] * v[1]) + r[0] * 0.5; h[1] = -(u[2] * v[0] - u[0] * v[2]) + r[1] * 0.5; h[2] = -(u[0] * v[1] - u[1] * v[0]) + r[2] * 0.5;
        { const c = Math.cos(OUT), q = Math.sin(OUT) * m, zx = h[1] * u[2] - h[2] * u[1], zy = h[2] * u[0] - h[0] * u[2], zz = h[0] * u[1] - h[1] * u[0]; h[0] = h[0] * c - zx * q; h[1] = h[1] * c - zy * q; h[2] = h[2] * c - zz * q; } // knees and toes point a little outwards
        this.bone(i, 7 + k, inn(J.HPL + k, o, hp, il), ...u, ...h, s, w, m * sL, cL); this.bone(i, 9 + k, inn(J.KNL + k, o, hp, il), ...v, ...h, s, w, m * sL, cL);
        if (!i && G(k ? 'legR' : 'legL') === 2) { const c = Math.cos(TWIST), q = Math.sin(TWIST) * m, zx = h[1] * v[2] - h[2] * v[1], zy = h[2] * v[0] - h[0] * v[2], zz = h[0] * v[1] - h[1] * v[0]; h[0] = h[0] * c - zx * q; h[1] = h[1] * c - zy * q; h[2] = h[2] * c - zz * q; }
        { // the foot: heel first, flat, then up on the toes with the heel peeling off them; in the air it trails
          inn(J.FTL + k, o, hp, il); let fx_ = h[2], fz_ = -h[0]; const l = Math.hypot(fx_, fz_) || 1; fx_ /= l; fz_ /= l; const high = Math.max(0, o[1] / s - 0.09), lead = v[0] * fx_ + v[2] * fz_, e = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
          const tip = lead > 0 ? Math.asin(Math.min(0.85, high / 0.17)) * Math.min(1, lead * 4) : -0.24 * Math.min(1, -lead * 2.2), g = (1 - e(0.1, 0.32, high)) * e(0.35, 0.7, v[1]), c = Math.cos(tip) * g, q = Math.sin(tip) * g, a = 1 - g;
          this.bone(i, 11 + k, o, (v[0] + 0.35 * fx_) * a + q * fx_, (v[1] + 0.25) * a + c, (v[2] + 0.35 * fz_) * a + q * fz_, ...h, s, Math.sqrt(w)); }
        const y = o[1]; if (y < 0.55) { M.makeScale(0.34 * s, 1, 0.42 * s).setPosition(o[0], 0.016 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob, M); this.C.setScalar(0); blob++; }
      }
      at(J.PELVIS, o); { const k = (1.15 - 0.45 * Math.min(1, o[1])) * s; M.makeScale(k, 1, k).setPosition(o[0], 0.015 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob++, M); }
      const e = (i * KW + 10) * 4; if (!i) { K[e] = G('armL'); K[e + 1] = G('armR'); K[e + 2] = G('legL'); K[e + 3] = G('legR'); K[e + 4] = G('ribs'); } K[e + 5] = snap[snap.length - n + i]; K.set(this.glow.subarray(i * 4, i * 4 + 4), e + 8);
      { const a = this.crew?.[i], g = a?.grime, W = this.windy ||= new Float32Array(MAX * 3), dt = Math.max(0.004, meta.real || 0.016), v = Math.min(14, Math.hypot(o[0] - W[i * 3], o[2] - W[i * 3 + 1]) / dt); W[i * 3] = o[0]; W[i * 3 + 1] = o[2]; if (v < 13.9) W[i * 3 + 2] += (Math.min(1, v / 9.5) - W[i * 3 + 2]) * Math.min(1, dt * 5); if (g) { K[e + 12] = g[0]; K[e + 13] = g[1]; K[e + 14] = g[2]; K[e + 15] = g[3]; K[e + 16] = g[4]; K[e + 17] = g[5]; } K[e + 18] = W[i * 3 + 2]; }
      const z = (o[0] - cp.x) * fx + (o[1] - cp.y) * fy + (o[2] - cp.z) * fz; if (i && z < -1) hid.push(i); else near.push([z, i]);
    }
    if (this.worn === 'classic') { const g = this.crew?.[0]?.grime; this.classic.draw(snap, this.scales[0], this.girth?.[0] || ONE, snap[snap.length - n] > 0.5, snap[snap.length - n * 2], [G('legL') === 2, G('legR') === 2], g ? (g[0] + g[1] + g[2] + g[3]) / 4 : 0, this.glow); }
    near.sort((a, b) => a[0] - b[0]); while (near.length && (near.length > NEAREST || near[near.length - 1][0] > FAR)) { const q = near.pop(); far.push(q[1]); } // sorted far to near; the runner is always close
    for (const name in this.suits) { // he may be dressed differently from everybody else
      const S = this.suits[name], mine = (i) => (i ? name === 'football' : name === this.worn), a = near.map((q) => q[1]).filter(mine), b = far.filter(mine), c = [...b, ...a, ...hid.filter(mine)], A = S.fine.geometry, B = S.coarse.geometry; A.attributes.who.array.set(a); B.attributes.who.array.set(c); A.attributes.who.needsUpdate = B.attributes.who.needsUpdate = true; A.instanceCount = a.length; S.far = b.length; S.all = c.length; S.fine.visible = a.length > 0; S.coarse.visible = c.length > 0;
    }
    this.bones.needsUpdate = this.kit.needsUpdate = true; this.blobs.count = blob; this.blobs.instanceMatrix.needsUpdate = true;
    for (const w of this.wounds) {
      if (!(w.m.visible = G(w.part) >= w.grade && !(w.bruise && G(w.part) === 2))) continue; const g = (j, c) => snap[j * 3 + c], { a, b, t } = w, side = a % 2 ? 1 : -1, leg = a > 8, k = (w.bruise ? 1 + 0.09 * Math.sin(time * 9) : 1) * (leg ? 1.25 : 1) * (this.worn === 'classic' ? 1.45 : 1);
      const up = new T.Vector3(g(a, 0) - g(b, 0), g(a, 1) - g(b, 1), g(a, 2) - g(b, 2)).normalize(), rt = new T.Vector3(sh0(g, 0), sh0(g, 1), sh0(g, 2)).multiplyScalar(side); rt.addScaledVector(up, -rt.dot(up)).normalize(); const zz = new T.Vector3().crossVectors(rt, up); M.makeBasis(rt.multiplyScalar(k), up.multiplyScalar(k), zz.multiplyScalar(k)).setPosition(g(a, 0) + (g(b, 0) - g(a, 0)) * t, g(a, 1) + (g(b, 1) - g(a, 1)) * t, g(a, 2) + (g(b, 2) - g(a, 2)) * t); w.m.matrix.copy(M); w.m.matrixWorldNeedsUpdate = true;
    }
  }
}
const sh0 = (g, c) => g(J.SHL, c) - g(J.SHR, c);
