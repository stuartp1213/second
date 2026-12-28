// Dresses and moves the sculpted players. Bones go to the graphics chip as a
// small table, one row per man, so a whole squad is a handful of draw calls.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { J, N } from './body.js';
import { sculptPlayer, BIND, BONES, REST, PART, SLEEVE } from './sculpt.js';
import { lit, weave, sheer, canvas, AIR } from './materials.js';
import { HERO, KITS, TELLS, SKINS, HAIR } from './looks.js';

export const MAX = 32; const NEAREST = 6, FAR = 10.5; // how many get the detailed body, and out to what distance
const KW = 16, BW = BONES * 3, FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
export const NEAR = { value: 0 }; // anyone closer to the camera than this dissolves; 0 is off
const RIM = { value: new T.Vector3() }; export const SNOW = { value: 0 };

const f = (v) => v.toFixed(5), aD = `vec2(${f(REST.arm[0])}, ${f(REST.arm[1])})`, lD = `vec2(${f(REST.leg[0])}, ${f(REST.leg[1])})`;
const SH = `vec2(${f(REST.shoulder[0])}, ${f(REST.shoulder[1])})`;
const VS = `attribute float who; attribute vec4 bone, weight; attribute vec3 info; uniform highp sampler2D uBones, uKit;
varying vec3 vRest; flat varying float vWho, vPart;
vec4 b0, b1, b2;
void pose() { int r = int(who + .5); b0 = b1 = b2 = vec4(0.); for (int k = 0; k < 3; k++) { float w = weight[k]; if (w <= 0.) continue; int b = int(bone[k] + .5) * 3; b0 += w * texelFetch(uBones, ivec2(b, r), 0); b1 += w * texelFetch(uBones, ivec2(b + 1, r), 0); b2 += w * texelFetch(uBones, ivec2(b + 2, r), 0); } }
// Loose cloth lifts off him when he moves: a little across the back and belly, more at the sleeves.
uniform float uTime;
vec3 flap(vec3 p) { float go = texelFetch(uKit, ivec2(14, int(who + .5)), 0).z; if (go < .02 || int(info.x + .5) != ${PART.BODY} || p.y < .05 || p.y > .5) return p; float ax = abs(p.x), ta = dot(vec2(ax, p.y) - ${SH}, ${aD}), sleeve = smoothstep(.05, .12, ta) * (1. - step(${f(SLEEVE)}, ta)), t = uTime * (9. + 9. * go) + who * 2.1;
  float body = smoothstep(.05, .13, p.y) * smoothstep(.36, .26, p.y) * (.55 + .45 * step(0., p.z)); return p + normal * (go * (.0085 * body * (sin(p.y * 34. + p.x * 11. + t) + .6 * sin(p.y * 61. - p.x * 23. + t * 1.7)) + .009 * sleeve * sin(ta * 60. + p.z * 30. + t * 1.3))); }
vec3 posed(vec3 p) { p = flap(p); float ko = texelFetch(uKit, ivec2(11, int(who + .5)), 0).y; int k = int(info.x + .5); if (ko > .5 ? k == ${PART.EYE} || k == ${PART.IRIS} : k == ${PART.CROSS}) return vec3(0., -9., 0.); vec4 q = vec4(p, 1.); return vec3(dot(b0, q), dot(b1, q), dot(b2, q)); }
`;
const BEGIN = 'vec3 transformed = posed(position); vRest = position; vWho = who; vPart = info.x;';

// Kit, skin, paint and damage, all placed by where a point sits on the standing figure.
const FS = `varying vec3 vRest; flat varying float vWho, vPart; uniform highp sampler2D uKit; uniform sampler2D uNums; uniform float uNear, uSnow; uniform vec3 uRim;
float gRough = .7, gMetal = 0., gBump = 0., gWetness = .5; vec3 gGlow = vec3(0.);
vec4 kit(int i) { return texelFetch(uKit, ivec2(i, int(vWho + .5)), 0); }
float band(float a, float b, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v) - smoothstep(b - e, b + e, v); }
float past(float a, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v); }
vec3 number(vec3 c, vec3 ink, vec2 uv) { vec2 e = abs(uv - .5); if (max(e.x, e.y) > .5) return c; vec2 at = vec2(kit(0).a + uv.x, kit(1).a + 1. - uv.y) / vec2(10., 5.); return mix(c, ink, smoothstep(.35, .65, texture2D(uNums, vec2(at.x, 1. - at.y)).r)); }
vec3 flesh() { gRough = .5; gWetness = .35; vec3 s = kit(8).rgb; float m = texture2D(uNoise, vRest.xy * 1.3 + vRest.z).g; return s * (.88 + .24 * m); }
vec3 dressed() {
  vec3 p = vRest; float ax = abs(p.x); int part = int(vPart + .5); vec4 grit = texture2D(uNoise, p.xy * 2.1 + p.z * 1.7);
  vec3 trim = kit(1).rgb, c = vec3(1.); vec4 hurt = kit(10), more = kit(11);
  if (part == ${PART.BODY}) {
    float ta = dot(vec2(ax, p.y) - ${SH}, ${aD}), tl = dot(vec2(ax, p.y) - vec2(.1, -.04), ${lD}), out_ = dot(vec2(ax, p.y) - vec2(.1, -.04), vec2(-${lD}.y, ${lD}.x));
    float ring = length(vec2(p.x, p.z * .95 + .012)); bool isArm = ta > ${f(SLEEVE - 0.0025)} && abs(dot(vec2(ax, p.y) - ${SH}, vec2(-${aD}.y, ${aD}.x))) < .11;
    if (isArm) { c = flesh(); float w = max(band(.255, .285, ta), band(.47, .515, ta)); c = mix(c, trim, w); gRough = mix(gRough, .8, w); gBump = .0012 * grit.r;
      float g = p.x > 0. ? hurt.y : hurt.x; if (g > 0.) { float d = abs(ta - .43) + .07 * abs(p.z) + .09 * (grit.r - .5); c = mix(c, vec3(.27, .05, .3), .8 * smoothstep(.13, .03, d)); c = mix(c, vec3(.55, .1, .22), .5 * smoothstep(.05, .0, abs(d - .1))); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(ta - .47) - .05 - .12 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
    else if (p.y > .53 && ring < .0825) { c = flesh(); }
    else if (p.y > .036) { // jersey over pads
      vec3 j = kit(0).rgb; c = j; gRough = .72; float side = band(.128, 1., ax) * band(-.055, .05, p.z) * (1. - past(.36, p.y)); c = mix(c, j * .45, side);
      float loop = (band(.15, .167, ax) + band(.182, .199, ax)) * past(.4, p.y) * (1. - past(.1, ta)); c = mix(c, trim, clamp(loop, 0., 1.));
      c = mix(c, trim, band(.085, .1, ta) * step(.24, ax)); c = mix(c, trim, past(.126, ta) * step(.24, ax) * step(abs(dot(vec2(ax, p.y) - ${SH}, vec2(-${aD}.y, ${aD}.x))), .078)); c = mix(c, trim, (1. - past(.104, ring)) * past(.515, p.y));
      float holes = clamp(1.4 - fwidth(p.y) * 420., 0., 1.); c *= 1. - .3 * holes * smoothstep(.34, .2, length(fract(p.xy * 130.) - .5));
      if (p.z < -.02) c = number(c, trim, vec2(.5 - p.x / .23, (p.y - .225) / .2)); else if (p.z > .02) c = number(c, trim, vec2(.5 + p.x / .3, (p.y - .135) / .28));
      { float go = kit(14).z, t_ = uTime * (1.2 + 1.6 * go) + vWho; vec2 q = p.xy * vec2(1.3, 1.9) + p.z; // still, it hangs in creases; at speed the wind runs through it
        gBump = .005 * texture2D(uNoise, p.xy * vec2(1.1, 2.2) + p.z).r + .0085 * go * texture2D(uNoise, q + vec2(.12 * sin(t_), -t_ * .32)).r + .004 * go * texture2D(uNoise, q * 2.3 + vec2(0., -t_ * .7)).g; }
      if (more.x > 0.) { float r = smoothstep(.03, -.03, length((p.xy - vec2(.09, .24)) * vec2(1., .8)) - .07 * more.x - .1 * grit.g * grit.g); c = mix(c, vec3(.36, 0., .012), r * .95); gRough = mix(gRough, .22, r); }
    }
    else if (p.y > .012 && tl < .1) { c = trim * .25; gRough = .35; if (ax < .024 && p.z < 0.) { c = vec3(.9, .85, .7); gMetal = 1.; gRough = .25; } }
    else if (tl < .5) { vec3 q = kit(4).rgb; c = q; gRough = .5; float st = past(.03, out_) * step(.04, tl); c = mix(c, kit(3).rgb, st * band(-.026, .02, p.z)); c = mix(c, trim, st * band(-.009, .003, p.z)); c *= .93 + .07 * grit.r; gBump = .003 * texture2D(uNoise, p.xy * vec2(2., .8) + p.z).g; }
    else if (tl < .532) c = flesh();
    else { c = kit(5).rgb; gRough = .85; c = mix(c, trim, band(.56, .578, tl) + band(.594, .612, tl)); gBump = .0002 * sin(ax * 900.); c *= .94 + .06 * sin(p.z * 700.) * clamp(1. - fwidth(p.z) * 300., 0., 1.); }
    if (p.y < -.12) { float g = p.x > 0. ? hurt.w : hurt.z; if (g > 0.) { float d = abs(tl - .6) + .09 * (grit.r - .5); c = mix(c, vec3(.25, .04, .26), .72 * smoothstep(.15, .02, d)); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(tl - .65) - .08 - .16 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
  } else if (part == ${PART.GLOVE}) { c = kit(6).rgb; gRough = .55; vec2 q = vec2(ax, p.y) - ${SH}; float ta = dot(q, ${aD}), o = dot(q, vec2(-${aD}.y, ${aD}.x)); c = mix(c, c * .3, 1. - past(-.006, o)); c = mix(c, trim, 1. - past(.567, ta)); gBump = .001 * grit.b; }
  else if (part == ${PART.SHOE}) { float y = p.y + ${f(REST.hip[1] * -1 + (REST.thigh + REST.shin) * -REST.leg[1] + REST.ankle)}; c = kit(7).rgb; gRough = .38; c = mix(c, trim, band(-.075, -.045, p.z + (y - .05) * .7) * past(.03, y)); c = mix(vec3(.9), c, past(.021, y)); if (y < -.002) { c = vec3(.55); gMetal = .8; gRough = .3; } }
  else if (part == ${PART.FACE}) { c = flesh(); gBump = .0008 * grit.r; float cheek = smoothstep(.03, .008, length(vec2(ax - .05, p.y - .69))); c = mix(c, c * vec3(1.12, .8, .74), .35 * cheek);
    if (more.w > .5) c = mix(c, vec3(.02), .9 * band(.7, .713, p.y - .1 * abs(ax - .042)) * band(.026, .062, ax) * step(p.z, -.05));
    float jaw = smoothstep(.7, .66, p.y) * step(p.z, -.02); c = mix(c, kit(9).rgb, .22 * jaw * (.5 + grit.a)); c = mix(c, c * vec3(.95, .55, .55), .7 * band(.647, .6765, p.y) * step(ax, .026) * step(p.z, -.088)); c *= 1. - .85 * band(.6605, .6645, p.y - .05 * ax) * step(ax, .025) * step(p.z, -.085); if (more.y > .5) c = mix(c, vec3(.35, .06, .3), .55 * smoothstep(.03, .012, length(vec2(ax - .035, p.y - .728)))); }
  else if (part == ${PART.HELMET}) { bool shell = length((p - vec3(0., .738, .016)) / vec3(.113, .122, .138)) > 1.07 || p.y < .64;
    if (!shell) { c = vec3(.035); gRough = .9; } else { c = kit(2).rgb; gRough = .16; gMetal = kit(2).a; vec3 st = kit(3).rgb; float top = step(.74, p.y); c = mix(c, st, top * (1. - past(.019, ax))); c = mix(c, trim, top * band(.0235, .0275, ax)); vec2 w = vec2(-p.z + .035, p.y - .772); float sideOn = step(.07, ax), ink = 0.; int design = int(kit(3).a + .5);
      if (design == 0) ink = sideOn * past(-.075, w.x) * (1. - past(.1, w.x + abs(w.y) * 1.2)) * (1. - past(.012 + .2 * max(0., w.x + .075), abs(w.y - .02 * sin(w.x * 40.))));
      else if (design == 1) { vec2 q = (w + vec2(.004, -.004)) / .062; float z = q.x + .35 * q.y; ink = sideOn * max(band(-.05, 1.05, q.y) * band(-.32 - .1 * q.y, .3 - .28 * q.y, z), band(-1.1, .12, q.y) * band(-.3 - .28 * q.y, .3 + .1 * q.y, z + .22)); } // a bolt
      else if (design == 2) ink = top * (band(.034, .046, ax)) + sideOn * band(-.03, -.018, w.y) * past(-.09, w.x);
      else if (design == 3) { float jaw = (w.y + .035) / (.35 + .65 * smoothstep(-.03, .05, w.x)), saw_ = abs(fract(w.x * 26.) - .5) * 2.; ink = sideOn * past(-.02, w.x) * band(-.034 * saw_, .034 * (1. - saw_) + .004, jaw); ink = max(ink, sideOn * (1. - past(.012, length((w - vec2(.045, .025)) * vec2(1., 1.5))))); c = mix(c, vec3(.75, .02, .04), sideOn * past(-.02, w.x) * band(-.04, .04, jaw) * (1. - ink)); c = mix(c, vec3(.97), ink); ink = 0.; } // jaws
      else { float r = length(w), a = mod(atan(w.x, w.y) + .6283, 1.2566) - .6283; vec2 q = r * vec2(cos(a), abs(sin(a))); ink = sideOn * past(0., -(.945 * q.y + .3286 * (q.x - .05))); ink = max(ink, sideOn * band(.056, .063, r)); }
      c = mix(c, st, clamp(ink, 0., 1.)); } }
  else if (part == ${PART.MASK}) { c = mix(trim, vec3(.6), .25); gRough = .3; gMetal = .35; }
  else if (part == ${PART.EYE}) { c = vec3(.86); gRough = .08; float lid = max(past(.7331 - .1 * abs(ax - .034), p.y), 1. - past(.7212 + .06 * abs(ax - .034), p.y)); c *= .86; if (lid > 0.) { c = mix(c, flesh() * .7, lid); gRough = mix(.08, .5, lid); } }
  else if (part == ${PART.IRIS}) { float r = length(vec2(ax - .0335, p.y - .7275)); c = mix(vec3(.004), vec3(.13, .06, .025) + .1 * grit.a, past(.0048, r)); gRough = .05; }
  else if (part == ${PART.CROSS}) { c = vec3(.012); gRough = .4; }
  else if (part == ${PART.BROW}) { c = kit(9).rgb; gRough = .9; }
  else { c = trim * .9; gRough = .6; }
  { // what the game has rubbed into him so far
    vec4 dA = kit(13), dB = kit(14); float n1 = texture2D(uNoise, p.xy * 1.9 + p.z * 1.3 + vWho * .37).g, n2 = texture2D(uNoise, p.yx * 6.1 + p.z * 4. + vWho * .71).r, amt = 0.;
    if (part == ${PART.BODY}) { vec2 q = vec2(ax, p.y) - ${SH}; float ta = dot(q, ${aD}), tl = dot(vec2(ax, p.y) - vec2(.1, -.04), ${lD}); if (ta > .14 && abs(dot(q, vec2(-${aD}.y, ${aD}.x))) < .11) amt = dB.y; else if (p.y > -.03) amt = mix(dA.x, dA.y, smoothstep(-.05, .05, p.z)) * (.75 + .35 * smoothstep(.1, .3, abs(p.y - .25))); else amt = max(dA.z * (.62 + .5 * smoothstep(.22, .4, tl) * smoothstep(.62, .5, tl)), dA.w * smoothstep(.45, .8, tl)); }
    else if (part == ${PART.GLOVE}) amt = dB.y; else if (part == ${PART.SHOE}) amt = dA.w; else if (part == ${PART.HELMET} || part == ${PART.MASK}) amt = dB.x * .8; else if (part == ${PART.FACE}) amt = dB.x * .5;
    if (amt > .01) { float m = smoothstep(1. - amt * .82, 1.12 - amt * .55, n1 * .72 + n2 * .4), g = smoothstep(.35, .7, texture2D(uNoise, p.xy * .9 + vWho * .13 + 4.).r) * (1. - uSnow); vec3 soil = mix(mix(vec3(.105, .058, .026), vec3(.075, .115, .022), g), vec3(.8, .88, .96), uSnow); if (part == ${PART.HELMET}) { float s_ = smoothstep(.62, .75, texture2D(uNoise, vec2(p.y * 9. + p.z, p.z * 1.2 + ax)).r + .3 * amt); c = mix(c, c * .55 + .1, s_ * amt * .8); gRough = mix(gRough, .55, s_ * amt); } c = mix(c, soil * (.7 + .6 * n2), m * .88); gRough = mix(gRough, .9, m); gMetal *= 1. - m; gBump += .0016 * m * n2; }
  }
  float w = uWet * step(gRough, 1.); if (w > 0.) { if (gRough > .6) c *= 1. - .3 * w; gRough = mix(gRough, gRough * gWetness, w); }
  return c;
}
vec3 bump(vec3 n, vec3 v, float h) { vec3 x = dFdx(v), y = dFdy(v), r1 = cross(y, n), r2 = cross(n, x); float d = dot(x, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
`;
const FRAG = [
  ['clipping_planes_fragment', 'if (uNear < 0. || (vWho > .5 && uNear > 0.)) { float d = 1. / gl_FragCoord.w, nr = abs(uNear); if (d < nr && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .005837)))) > smoothstep(nr * .5, nr, d)) discard; }'],
  ['color_fragment', 'diffuseColor.rgb = dressed();'], ['roughnessmap_fragment', 'float roughnessFactor = clamp(gRough, .04, 1.);'], ['metalnessmap_fragment', 'float metalnessFactor = gMetal;'],
  ['normal_fragment_maps', 'normal = bump(normal, -vViewPosition, gBump);'],
  ['emissivemap_fragment', 'float fr = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.); totalEmissiveRadiance += gGlow + uRim * (.35 + diffuseColor.rgb) * fr * fr * fr * (.5 + .5 * normal.y); vec4 lt = kit(12); totalEmissiveRadiance += lt.rgb * lt.a * (.06 + fr * fr * 1.4);'],
];

// ---- cartoon injuries that stick out, worn by the runner only
const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n; };
const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 14, 10).scale(x, y, z);
const snapped = () => { const shaft = [[0, -0.05], [0.026, -0.03], [0.022, 0.06], [0.024, 0.15], [0.034, 0.185], [0, 0.19]].map(([r, y]) => new T.Vector2(r, y)); return mergeGeometries([tint(new T.LatheGeometry(shaft, 10), 0xfff3da), tint(ball(0.036).translate(-0.024, 0.19, 0), 0xfff8e8), tint(ball(0.036).translate(0.024, 0.19, 0), 0xfff8e8)].map((g) => g.rotateZ(1.05).translate(0.03, 0, 0)).concat(tint(ball(0.052, 1, 0.8, 1), 0xb00016), tint(ball(0.026).translate(0.04, 0.03, 0.02), 0xd8142c))); };
const lump = () => mergeGeometries([tint(ball(0.05, 1, 0.9, 1), 0x7a2a9c), tint(ball(0.03).translate(0.028, 0.012, -0.03), 0xc060e8)]);
const WOUNDS = [['armL', 5, 7, 3], ['armR', 6, 8, 4], ['legL', 11, 13, 9], ['legR', 12, 14, 10]].flatMap(([part, a, b, c]) => [{ part, grade: 1, a, b: c, t: 0.12, bruise: 1 }, { part, grade: 2, a, b, t: 0.45 }]);

const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], M = new T.Matrix4(), P = new T.Vector3();
const TWIST = 1.5; // where a foot points once the shin has gone

export class Players {
  constructor(scene, { fine = 0.018, coarse = 0.03 } = {}) {
    const tex = (w) => { const t = new T.DataTexture(new Float32Array(w * MAX * 4), w, MAX, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
    this.bones = tex(BW); this.kit = tex(KW);
    const atlas = canvas(1000, 600, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 1000, 600); c.font = `100px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; for (let i = 0; i < 50; i++) c.fillText(i + 1, (i % 10) * 100 + 50, Math.floor(i / 10) * 120 + 65, 94); }, false); atlas.anisotropy = 4;
    const uniforms = { uBones: { value: this.bones }, uKit: { value: this.kit }, uNums: { value: atlas }, uNear: NEAR, uRim: RIM, uSnow: SNOW, uTime: AIR.uTime };
    this.mat = lit({}, { key: 'player', end: 'moving', uniforms, vs: VS, fs: FS, v: [['beginnormal_vertex', 'pose(); vec3 objectNormal = normalize(vec3(dot(b0.xyz, normal), dot(b1.xyz, normal), dot(b2.xyz, normal)));'], ['begin_vertex', BEGIN]], f: FRAG });
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', 'pose(); ' + BEGIN); }; depth.customProgramCacheKey = () => 'player-shadow';
    const make = (h) => { const g = new T.InstancedBufferGeometry().copy(sculptPlayer(h)), who = new T.InstancedBufferAttribute(new Float32Array(MAX), 1); who.setUsage(T.DynamicDrawUsage); g.setAttribute('who', who); g.instanceCount = 0; const m = new T.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = -1; scene.add(m); return m; };
    this.fine = make(fine); this.coarse = make(coarse); this.coarse.castShadow = this.fine.receiveShadow = this.coarse.receiveShadow = true; this.coarse.customDepthMaterial = depth; this.coarse.layers.enable(1);
    // the light body does the distance, every shadow and every reflection
    const g = this.coarse.geometry; this.all = 0; this.far = 0; this.coarse.onBeforeRender = (r, s, cam) => { g.instanceCount = cam.isMirror ? this.all : this.far; }; this.coarse.onBeforeShadow = () => { g.instanceCount = this.all; };
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sheer({ color: 0x000000, map: canvas(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.62)'); r.addColorStop(0.5, 'rgba(255,255,255,.24)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }) }, { key: 'blob' }), MAX * 3); this.blobs.frustumCulled = false; this.blobs.renderOrder = 6; scene.add(this.blobs);
    // the football
    const pts = Array.from({ length: 19 }, (_, i) => { const u = i / 18 * 2 - 1; return new T.Vector2(0.086 * Math.pow(1 - Math.abs(u) ** 2.1, 0.72), u * 0.15); }), box = (x, y, z, px, py, pz) => new T.BoxGeometry(x, y, z).translate(px, py, pz), ringAt = (y, a, b) => new T.CylinderGeometry(a, b, 0.017, 20, 1, true).translate(0, y, 0);
    const bg = mergeGeometries([tint(new T.LatheGeometry(pts, 20), 0x7a3415), tint(box(0.008, 0.09, 0.008, 0, 0, 0.0865), 0xffffff), ...[-3, -2, -1, 0, 1, 2, 3].map((k) => tint(box(0.03, 0.006, 0.009, 0, k * 0.012, 0.0862), 0xffffff)), tint(ringAt(0.085, 0.0655, 0.0725), 0xffffff), tint(ringAt(-0.085, 0.0725, 0.0655), 0xffffff)]);
    this.ball = new T.Mesh(bg, lit({ vertexColors: true, roughness: 0.5 }, { key: 'ball', end: 'moving' })); this.ball.castShadow = true; scene.add(this.ball);
    const vm = lit({ vertexColors: true, roughness: 0.18 }, { key: 'ball', end: 'moving' }), sn = snapped(), lp = lump(); this.wounds = WOUNDS.map((w) => { const m = new T.Mesh(w.bruise ? lp : sn, vm); m.castShadow = true; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return { ...w, m }; });
    this.C = new T.Color(); this.glow = new Float32Array(MAX * 4);
  }
  rim(v) { RIM.value.fromArray(v); }

  paint(world, foe, hero = HERO) {
    this.crew = [world.player, ...world.defenders];
    const all = [world.player, ...world.defenders], k = this.kit.image.data, C = this.C; this.scales = all.map((a) => a.body.scale); this.wide = all.map((a) => (a.kind === 'big' ? 1.2 : a.kind === 'backer' ? 1.05 : 1)); this.glow.fill(0);
    all.forEach((a, i) => {
      const kit = i ? KITS[foe] : hero, set = (c, hex, w = 0) => { C.setHex(hex); k.set([C.r, C.g, C.b, w], (i * KW + c) * 4); }, tell = i && TELLS[a.kind], n = i ? { big: 40, backer: 20, diver: 10, missile: 30 }[a.kind] + (i * 3) % 10 : 21, s = i ? (i * 5 + 1) % SKINS.length : 0;
      set(0, kit.jersey, n % 10); set(1, kit.trim, Math.floor(n / 10)); set(2, tell || kit.helmet, kit.metal ?? 0.12); set(3, tell ? kit.jersey : kit.stripe, kit.decal || 0); set(4, kit.pants); set(5, kit.sock); set(6, kit.glove); set(7, kit.shoe); set(8, SKINS[s]); set(9, HAIR[s]); k.fill(0, (i * KW + 10) * 4, (i * KW + 16) * 4); k[(i * KW + 11) * 4 + 3] = i % 3 === 0 ? 1 : 0;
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
  // snap: joints; meta: n, injuries, held, hand
  draw(snap, meta, cam, gore, time) {
    const n = meta.n, inj = meta.injuries || {}, G = (k) => (gore ? inj[k] || 0 : 0), K = this.kit.image.data, [sA, cA] = [REST.arm[0], -REST.arm[1]], [sL, cL] = [REST.leg[0], -REST.leg[1]], o = [0, 0, 0], u = [0, 0, 0], v = [0, 0, 0], h = [0, 0, 0], sh = [0, 0, 0], hp = [0, 0, 0], sp = [0, 0, 0], hd = [0, 0, 0], near = [], far = [], hid = [];
    const fx = -cam.matrixWorld.elements[8], fy = -cam.matrixWorld.elements[9], fz = -cam.matrixWorld.elements[10], cp = cam.position; let blob = 0;
    for (let i = 0; i < n; i++) {
      const b = i * N * 3, s = this.scales[i], w = this.wide[i], at = (j, t) => { t[0] = snap[b + j * 3]; t[1] = snap[b + j * 3 + 1]; t[2] = snap[b + j * 3 + 2]; return t; }, dir = (a, e, t) => { a = b + a * 3; e = b + e * 3; const x = snap[a] - snap[e], y = snap[a + 1] - snap[e + 1], z = snap[a + 2] - snap[e + 2], l = Math.hypot(x, y, z) || 1; t[0] = x / l; t[1] = y / l; t[2] = z / l; return t; };
      dir(J.SHR, J.SHL, sh); dir(J.HPR, J.HPL, hp); dir(J.CHEST, J.PELVIS, sp); dir(J.HEAD, J.CHEST, hd);
      const up = Math.max(0, Math.min(1, (sp[1] - 0.5) / 0.35)) * 0.6; // on his feet he keeps his eyes level
      at(J.HEAD, o); for (let c = 0; c < 3; c++) o[c] += (snap[b + J.CHEST * 3 + c] - o[c]) * 0.17; // chin over the collar
      { const yaw = snap[snap.length - n * 2 + i], c = Math.cos(yaw), q = Math.sin(yaw), ux = hd[0] * (1 - up), uy = hd[1] * (1 - up) + up, uz = hd[2] * (1 - up), l = Math.hypot(ux, uy, uz) || 1, fx_ = (uy * sh[2] - uz * sh[1]) / l, fy_ = (uz * sh[0] - ux * sh[2]) / l, fz_ = (ux * sh[1] - uy * sh[0]) / l; // the way he is looking
        this.bone(i, 0, o, ux, uy, uz, sh[0] * c + fx_ * q, sh[1] * c + fy_ * q, sh[2] * c + fz_ * q, s * 0.92, 1); }
      this.bone(i, 1, at(J.CHEST, o), ...sp, ...sh, s, w); this.bone(i, 2, at(J.PELVIS, o), ...sp, ...hp, s, w);
      for (let k = 0; k < 2; k++) { // k: 0 left, 1 right. Limbs roll so that elbows and knees bend the way they are built to
        const m = k ? 1 : -1; let r = sh; dir(J.SHL + k, J.ELL + k, u); dir(J.ELL + k, J.HAL + k, v); h[0] = u[1] * v[2] - u[2] * v[1] + r[0] * 0.3; h[1] = u[2] * v[0] - u[0] * v[2] + r[1] * 0.3; h[2] = u[0] * v[1] - u[1] * v[0] + r[2] * 0.3;
        this.bone(i, 3 + k, at(J.SHL + k, o), ...u, ...h, s, w, m * sA, cA); this.bone(i, 5 + k, at(J.ELL + k, o), ...v, ...h, s, w, m * sA, cA);
        r = hp; dir(J.HPL + k, J.KNL + k, u); dir(J.KNL + k, J.FTL + k, v); h[0] = -(u[1] * v[2] - u[2] * v[1]) + r[0] * 0.5; h[1] = -(u[2] * v[0] - u[0] * v[2]) + r[1] * 0.5; h[2] = -(u[0] * v[1] - u[1] * v[0]) + r[2] * 0.5;
        this.bone(i, 7 + k, at(J.HPL + k, o), ...u, ...h, s, w, m * sL, cL); this.bone(i, 9 + k, at(J.KNL + k, o), ...v, ...h, s, w, m * sL, cL);
        if (!i && G(k ? 'legR' : 'legL') === 2) { const c = Math.cos(TWIST), q = Math.sin(TWIST) * m, zx = h[1] * v[2] - h[2] * v[1], zy = h[2] * v[0] - h[0] * v[2], zz = h[0] * v[1] - h[1] * v[0]; h[0] = h[0] * c - zx * q; h[1] = h[1] * c - zy * q; h[2] = h[2] * c - zz * q; }
        this.bone(i, 11 + k, at(J.FTL + k, o), v[0], v[1] + 0.6, v[2], ...h, s, Math.sqrt(w));
        const y = o[1]; if (y < 0.55) { M.makeScale(0.34 * s, 1, 0.42 * s).setPosition(o[0], 0.016 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob, M); this.C.setScalar(0); blob++; }
      }
      at(J.PELVIS, o); { const k = (1.15 - 0.45 * Math.min(1, o[1])) * s; M.makeScale(k, 1, k).setPosition(o[0], 0.015 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob++, M); }
      const e = (i * KW + 10) * 4; if (!i) { K[e] = G('armL'); K[e + 1] = G('armR'); K[e + 2] = G('legL'); K[e + 3] = G('legR'); K[e + 4] = G('ribs'); } K[e + 5] = snap[snap.length - n + i]; K.set(this.glow.subarray(i * 4, i * 4 + 4), e + 8);
      { const a = this.crew?.[i], g = a?.grime, W = this.windy ||= new Float32Array(MAX * 3), dt = Math.max(0.004, meta.real || 0.016), v = Math.min(14, Math.hypot(o[0] - W[i * 3], o[2] - W[i * 3 + 1]) / dt); W[i * 3] = o[0]; W[i * 3 + 1] = o[2]; if (v < 13.9) W[i * 3 + 2] += (Math.min(1, v / 9.5) - W[i * 3 + 2]) * Math.min(1, dt * 5); if (g) { K[e + 12] = g[0]; K[e + 13] = g[1]; K[e + 14] = g[2]; K[e + 15] = g[3]; K[e + 16] = g[4]; K[e + 17] = g[5]; } K[e + 18] = W[i * 3 + 2]; }
      const z = (o[0] - cp.x) * fx + (o[1] - cp.y) * fy + (o[2] - cp.z) * fz; if (i && z < -1) hid.push(i); else near.push([z, i]);
    }
    near.sort((a, b) => a[0] - b[0]); while (near.length && (near.length > NEAREST || near[near.length - 1][0] > FAR)) { const q = near.pop(); far.push(q[1]); } // sorted far to near; the runner is always close
    const A = this.fine.geometry, B = this.coarse.geometry; near.forEach((q, i) => (A.attributes.who.array[i] = q[1])); [...far, ...near.map((q) => q[1]), ...hid].forEach((q, i) => (B.attributes.who.array[i] = q)); A.instanceCount = near.length; this.far = far.length; this.all = n;
    A.attributes.who.needsUpdate = B.attributes.who.needsUpdate = this.bones.needsUpdate = this.kit.needsUpdate = true; this.blobs.count = blob; this.blobs.instanceMatrix.needsUpdate = true;
    for (const w of this.wounds) {
      if (!(w.m.visible = G(w.part) >= w.grade && !(w.bruise && G(w.part) === 2))) continue; const g = (j, c) => snap[j * 3 + c], { a, b, t } = w, side = a % 2 ? 1 : -1, leg = a > 8, k = (w.bruise ? 1 + 0.09 * Math.sin(time * 9) : 1) * (leg ? 1.25 : 1);
      const up = new T.Vector3(g(a, 0) - g(b, 0), g(a, 1) - g(b, 1), g(a, 2) - g(b, 2)).normalize(), rt = new T.Vector3(sh0(g, 0), sh0(g, 1), sh0(g, 2)).multiplyScalar(side); rt.addScaledVector(up, -rt.dot(up)).normalize(); const zz = new T.Vector3().crossVectors(rt, up); M.makeBasis(rt.multiplyScalar(k), up.multiplyScalar(k), zz.multiplyScalar(k)).setPosition(g(a, 0) + (g(b, 0) - g(a, 0)) * t, g(a, 1) + (g(b, 1) - g(a, 1)) * t, g(a, 2) + (g(b, 2) - g(a, 2)) * t); w.m.matrix.copy(M); w.m.matrixWorldNeedsUpdate = true;
    }
  }
}
const sh0 = (g, c) => g(J.SHL, c) - g(J.SHR, c);
