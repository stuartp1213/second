// The ground: pitch, stands, crowd, floodlights, screens and all.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { HALF_W, GOAL, YD, BANDS } from './world.js';
import { HERO } from './looks.js';
import { AIR, lit, flat, sheer, canvas } from './materials.js';

export const css = (h) => '#' + h.toString(16).padStart(6, '0'), FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
export const box = (x, y, z, px = 0, py = 0, pz = 0) => new T.BoxGeometry(x, y, z).translate(px, py, pz);
export const cyl = (a, b, h, y = 0, n = 18) => new T.CylinderGeometry(a, b, h, n).translate(0, y, 0);
export const cap = (r, l, sx = 1, sz = 1) => new T.CapsuleGeometry(r, l, 5, 14).scale(sx, 1, sz);
export const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 18, 12).scale(x, y, z);
export const merge = (l) => mergeGeometries(l.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); return n; }));
export const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = hex.isColor ? hex : new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); return n; };
export const MIRROR = { uReflect: { value: null }, uMirror: { value: new T.Matrix4() }, uGloss: { value: 0 } };
export const HYPE = { value: 0.3 }, FEET = { value: new T.Vector3() };
const D = HALF_W + 7, MID = -GOAL / 2, WD = HALF_W * 2 + 3, TILE = 15, C = new T.Color(), M = new T.Matrix4(), V = new T.Vector3();

function paintTurf(L, big) {
  const t = canvas(big ? 2048 : 1024, 4096, (c, w, h) => {
    const X_ = (m) => (m + WD / 2) / WD * w, Y_ = (yd) => h - (yd + 12) / 124 * h, yd = h / 124, m1 = w / WD, k = w / 1024, ink = L.ink || '#f6f8f4';
    for (let i = -12; i < 112; i += 5) { c.fillStyle = css(((i + 60) / 5 | 0) % 2 ? L.grassA : L.grassB); c.fillRect(0, Y_(i + 5), w, yd * 5 + 1); }
    for (const [y, far] of [[100, 1], [-10, 0]]) {
      c.fillStyle = css(L.end); c.fillRect(X_(-HALF_W), Y_(y + 10), HALF_W * 2 * m1, yd * 10); c.textAlign = 'center'; c.textBaseline = 'middle';
      if (far) { const cols = [0xffc414, 0x12b8a8, null]; [...BANDS].reverse().forEach(([bw], i) => { const q = 2 - i, W = Math.min(bw, HALF_W); if (cols[q]) { c.fillStyle = css(cols[q]); c.fillRect(X_(-W), Y_(110), W * 2 * m1, yd * 10); } }); c.fillStyle = '#fff'; for (const b of [2.6, 7.4]) for (const s of [-1, 1]) c.fillRect(X_(s * b) - 6 * k, Y_(110), 12 * k, yd * 10); let from = 0; for (const [bw, pts] of BANDS) { const W = Math.min(bw, HALF_W), mid = (from + W) / 2; for (const s of from ? [-1, 1] : [0]) { c.save(); c.translate(X_(s * mid), Y_(105) + 6); c.scale(k, 1); c.font = `${from ? 96 : 130}px ${FONT}`; c.fillStyle = from ? '#fff' : '#1a1433'; c.fillText(pts, 0, 0); c.restore(); } from = W; } }
      else { c.save(); c.translate(w / 2, Y_(y + 5) + 8); c.scale(k, 1); c.fillStyle = '#fff'; c.font = `170px ${FONT}`; c.fillText('GO GO GO', 0, 0, 860); c.restore(); }
    }
    c.fillStyle = ink; for (let y = 0; y <= 100; y += 5) c.fillRect(X_(-HALF_W), Y_(y) - 4, HALF_W * 2 * m1, y % 100 ? 7 : 16);
    for (let y = 1; y < 100; y++) for (const x of [-HALF_W + 0.5, -4, 4, HALF_W - 0.5]) c.fillRect(X_(x) - 12 * k, Y_(y) - 2, 24 * k, 5);
    c.fillRect(X_(-HALF_W) - 34 * k, 0, 34 * k, h); c.fillRect(X_(HALF_W), 0, 34 * k, h); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let y = 10; y < 100; y += 10) for (const s of [-1, 1]) { c.save(); c.translate(X_(s * 8.7), Y_(y) + 6); c.scale(k, 1); c.font = `150px ${FONT}`; c.fillText(y <= 50 ? y : 100 - y, 0, 0); c.restore(); }
  });
  t.anisotropy = 8; return t;
}

const PUDDLE = 'float puddle(vec2 g) { return smoothstep(.54, .66, texture2D(uNoise, g * .031 + .13).g + .1 * texture2D(uNoise, g * .21).r); }';
const TURF = { key: 'turf', uniforms: MIRROR, fs: `uniform sampler2D uReflect; uniform mat4 uMirror; uniform float uGloss; float gR = .95, gPud = 0., gPaint = 0.; ${PUDDLE}`, f: [
  ['map_fragment', `#include <map_fragment>
    vec2 g = vAir.xz; float n1 = texture2D(uNoise, g * .9).r, n2 = texture2D(uNoise, g.yx * 3.7).g, n3 = texture2D(uNoise, g * .023).r, n4 = texture2D(uNoise, g * 9.).a, wear = texture2D(uNoise, g * .057 + .4).g;
    vec3 k = diffuseColor.rgb; gPaint = smoothstep(.12, .5, min(k.r, min(k.g, k.b))); float close = 1. / (1. + .004 / (gl_FragCoord.w * gl_FragCoord.w)), blades = mix(1., .5 + .5 * n2 + .55 * n4, close);
    #ifdef SNOWY
    diffuseColor.rgb = k * (.9 + .16 * n1) * mix(1., .94 + .1 * n2, close); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .3, .13), .5 * smoothstep(.62, .85, wear) * (1. - gPaint)); gR = .8;
    #else
    diffuseColor.rgb = k * (.74 + .5 * n1) * mix(blades, 1., .55 * gPaint) * (.8 + .42 * n3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .11, .055) * (.7 + .7 * n2), .55 * smoothstep(.66, .88, wear + .12 * n2 - .06) * (1. - .6 * gPaint));
    #endif
    gPud = puddle(g) * uWet; diffuseColor.rgb *= 1. - .3 * uWet - .28 * gPud; gR = mix(gR, .55, uWet); gR = mix(gR, .09, gPud);`],
  ['roughnessmap_fragment', 'float roughnessFactor = gR;'],
  ['normal_fragment_maps', `{ vec2 g = vAir.xz; float c = 1. - gPud * .93, near = 1. / (1. + .01 / (gl_FragCoord.w * gl_FragCoord.w)); vec2 q = (texture2D(uNoise, g * 2.3).rg - .5) * 1.1 * c * near + (texture2D(uNoise, g * .8 + uTime * vec2(.21, .13)).rg - .5) * .07 * gPud; normal = normalize((viewMatrix * vec4(normalize(vec3(q.x, 1., q.y)), 0.)).xyz); }`],
  ['opaque_fragment', `if (uGloss > 0.) { vec3 v = normalize(cameraPosition - vAir); vec2 wob = (texture2D(uNoise, vAir.xz * 1.7 + uTime * vec2(.11, .17)).rg - .5); vec4 q = uMirror * vec4(vAir, 1.); vec2 uv = q.xy / q.w * .5 + .5 + wob * mix(vec2(.03, .11), vec2(.006, .012), gPud); float lod = mix(3., .6, gPud), F = .04 + .96 * pow(1. - clamp(v.y, 0., 1.), 4.); vec3 r = textureLod(uReflect, uv, lod).rgb * .5 + .25 * textureLod(uReflect, uv + vec2(0., .02), lod + .8).rgb + .25 * textureLod(uReflect, uv - vec2(0., .02), lod + .8).rgb; outgoingLight = mix(outgoingLight, r, clamp(F * uGloss * mix(.42, 1.3, gPud), 0., .9)); }
    #ifdef SNOWY
    { vec3 s = texture2D(uNoise, vAir.xz * 5.3).rga; float gl = step(.965, fract(s.z + dot(normalize(cameraPosition - vAir), vec3(3.1, 1.7, 2.3)))) * step(.55, s.x); outgoingLight += gl * .9 * directLight.color * step(.03, gl_FragCoord.w); }
    #endif
    #include <opaque_fragment>`],
] };

// Real blades near the camera, coloured from the pitch beneath them.
function grass(L, map, n) {
  const g = new T.InstancedBufferGeometry(), p = [], nr = [], blade = (x, z, h, lx, lz, a) => { const w = 0.0085, c = Math.cos(a) * w, s = Math.sin(a) * w; p.push(x - c, 0, z - s, x + c, 0, z + s, x + lx, h, z + lz); for (let i = 0; i < 3; i++) nr.push(0, 1, 0); };
  for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.012 + 0.016 * i; blade(Math.cos(a) * r, Math.sin(a) * r, 0.045 + 0.014 * (i % 3), Math.cos(a) * 0.03, Math.sin(a) * 0.03, a * 1.7); }
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nr), 3)); g.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4)); g.instanceCount = n;
  const at = { value: new T.Vector3() }, m = new T.Mesh(g, lit({ side: T.DoubleSide, roughness: 0.7 }, { key: 'grass', uniforms: { uTurf: { value: map }, uAt: at, uFeet: FEET }, vs: `attribute vec4 seed; uniform sampler2D uTurf; uniform vec3 uAt, uFeet; uniform float uTime; varying vec4 vG;`, fs: 'varying vec4 vG;',
    v: [['begin_vertex', `vec2 at = mod(seed.xy * ${TILE.toFixed(1)} - uAt.xz, ${TILE.toFixed(1)}) - ${(TILE / 2).toFixed(1)} + uAt.xz; float far = distance(at, cameraPosition.xz), tall = (.55 + .75 * seed.w) * smoothstep(${(TILE * 0.95).toFixed(1)}, ${(TILE * 0.45).toFixed(1)}, far) * step(abs(at.x), ${(WD / 2 - 0.05).toFixed(2)}); float q = seed.z * 6.283, cq = cos(q), sq = sin(q); vec3 transformed = vec3(cq * position.x - sq * position.z, position.y, sq * position.x + cq * position.z) * tall; transformed.y *= tall;
      float tip = step(.01, position.y); vec2 sway = vec2(sin(uTime * 2.1 + at.x * .8 + at.y * .3), cos(uTime * 1.7 + at.y * .7)) * .010, off = at - uFeet.xz; sway += normalize(off + 1e-4) * .05 * smoothstep(.55, .1, length(off)); transformed.xz += sway * tip * tall + at; vec3 col = texture2D(uTurf, vec2((at.x + ${(WD / 2).toFixed(3)}) / ${WD.toFixed(3)}, (${(12 * YD).toFixed(3)} - at.y) / ${(124 * YD).toFixed(3)})).rgb; vG = vec4(col * (.8 + .5 * seed.w), tip);`]],
    f: [['color_fragment', 'float wh = min(vG.r, min(vG.g, vG.b)); diffuseColor.rgb = vG.rgb * mix(.45, 1.5, vG.w) * mix(vec3(1.), vec3(1.1, 1.05, .8), vG.w * (1. - smoothstep(.1, .4, wh))) * (1. - .3 * uWet);'], ['normal_fragment_maps', 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);'], ['emissivemap_fragment', 'totalEmissiveRadiance += vG.rgb * uAirSun * pow(max(0., dot(normalize(vAir - cameraPosition), uAirDir)), 3.) * vG.w * .9;']] }));
  m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 3; m.userData.at = at; return m;
}

// People: shirts take the seat's colour, skin and hair vary, arms go up when it gets loud.
const FOLK = { key: 'folk', uniforms: { uHype: HYPE }, vs: 'uniform float uTime, uHype; uniform float uSpark; varying float vSpark;', fs: 'varying float vSpark;',
  v: [['color_vertex', 'float id = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); vColor = color.b > .98 ? instanceColor : color.r > .5 ? mix(vec3(.72, .42, .28), vec3(.16, .075, .045), fract(id * 7.3)) * (.8 + .4 * fract(id * 3.1)) : vec3(.02, .015, .012) + step(.7, fract(id * 5.7)) * vec3(.3, .16, .05);'],
    ['begin_vertex', 'vec3 transformed = position; float b0 = fract(sin(dot(instanceMatrix[3].xz, vec2(39.3, 11.1))) * 9137.7), beat = uTime * (3. + 5. * uHype) + b0 * 6.28; transformed.y += abs(sin(beat)) * (.03 + .32 * uHype); transformed.x += sin(beat * .5) * .05; if (position.y > .62 && abs(position.x) > .17) { transformed.y *= mix(.35, 1., smoothstep(b0 - .1, b0 + .15, uHype * 1.15)); transformed.x += .1 * sin(beat) * uHype; } vSpark = uSpark * step(.9975, fract(sin(floor(uTime * 7. + b0 * 50.) * 1.7 + b0 * 913.) * 4375.85)) * step(.45, position.y);']],
  f: [['emissivemap_fragment', 'totalEmissiveRadiance += vec3(9., 10., 12.) * vSpark;']] };

const SLOGANS = [['BROKEN FIELD', 0xff4a14], ['RUN IT BACK', 0x5424d8], ['KEEP YOUR FEET', 0x0098a8], ['NO WHISTLE', 0xff1c5c], ['STAY LOW', 0x1c52e0], ['100 YARDS', 0xffb000]];
const ledStrip = () => canvas(2048, 64, (c, w, h) => { SLOGANS.forEach(([s, col], i) => { const x = i * w / 6; c.fillStyle = css(col); c.fillRect(x, 0, w / 6 + 1, h); c.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + k * 14, 0); c.lineTo(x + k * 14 + 7, 0); c.lineTo(x + k * 14 + 27, h / 2); c.lineTo(x + k * 14 + 7, h); c.lineTo(x + k * 14, h); c.lineTo(x + k * 14 + 20, h / 2); c.fill(); } c.fillStyle = '#fff'; c.font = `44px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x + w / 12 + 24, h / 2 + 3, w / 6 - 100); }); });

export function buildStadium(L, q) {
  const g = new T.Group(), out = { g }, night = L.night || L.storm, add = (geo, mat, x = 0, y = 0, z = 0, mirror = false) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (mirror) m.layers.enable(1); g.add(m); return m; };
  // pitch
  const map = paintTurf(L, q.big), turf = add(new T.PlaneGeometry(WD, 124 * YD).rotateX(-Math.PI / 2), lit({ map }, { ...TURF, key: 'turf' + (L.weather === 'snow' ? 's' : '') }), 0, 0, MID); if (L.weather === 'snow') turf.material.defines.SNOWY = ''; turf.receiveShadow = true; turf.renderOrder = 4;
  if (q.grass) { out.grass = grass(L, map, L.weather === 'snow' ? q.grass * 0.22 | 0 : q.grass); g.add(out.grass); }
  // the surround has a hole where the pitch goes, so it can never show through
  const hw = WD / 2 - 0.05, hl = 62 * YD - 0.05, strip = (x0, x1, z0, z1) => new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const ap = add(merge([strip(-200, -hw, -250, 250), strip(hw, 200, -250, 250), strip(-hw, hw, -250, -hl), strip(-hw, hw, hl, 250)]), lit({ color: L.apron, roughness: 0.9 }, { key: 'apron', fs: 'float gR = .9;', f: [['color_fragment', 'float s = texture2D(uNoise, vAir.xz * 2.7).a, l = texture2D(uNoise, vAir.xz * .06).r; diffuseColor.rgb *= (.75 + .3 * s) * (.8 + .4 * l) * (1. - .35 * uWet); float lane = smoothstep(.06, .03, abs(fract((abs(vAir.x) - 16.4) / 1.22) - .5) * 1.22 - .0) * step(16.6, abs(vAir.x)) * step(abs(vAir.x), 20.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), lane * .6); gR = mix(.9, .28 + .4 * l, uWet);'], ['roughnessmap_fragment', 'float roughnessFactor = gR;']] }), 0, -0.03, MID); ap.receiveShadow = true;

  // stands
  const seats = new T.Color(L.seats), wall = new T.Color(L.seats).lerp(new T.Color(0x8890a0), 0.75).multiplyScalar(0.55), crowd = [], solid = [], tiers = 9, cc = [0xff4a14, 0xffffff, 0x14b8a8, 0xffc414, 0xff2f74, 0x5424d8, 0x1c52e0, 0xe8e8f0, 0x24263a, 0xff7a00], RISE = 1.0, RUN = 1.45;
  const side = (len, place) => { for (let t = 0; t < tiers; t++) { solid.push(tint(place(box(len, RISE, RUN, 0, 0.9 + t * RISE - 0.5, t * RUN)), wall), tint(place(box(len, 0.42, 0.1, 0, 1.6 + t * RISE, t * RUN + 0.42)), seats), tint(place(box(len, 0.09, 0.42, 0, 1.44 + t * RISE, t * RUN + 0.2)), seats)); const n = Math.floor(len / 0.98); for (let i = 0; i < n; i++) if ((i * 31 + t * 17) % 9 > 1 + q.empty && i % 24 > 1) crowd.push([place, -len / 2 + (i + 0.5) * 0.98 + ((i * 13 + t * 7) % 5) * 0.06, 1.4 + t * RISE, t * RUN]); }
    const back = tiers * RUN, top = tiers * RISE; solid.push(tint(place(box(len + 2, top + 5, 0.5, 0, (top + 5) / 2, back + 0.2)), wall), tint(place(box(len + 2, 0.35, 8.5, 0, top + 5, back - 3.6)), wall.clone().multiplyScalar(0.6)), tint(place(box(len + 2, 0.9, 0.3, 0, top + 4.9, back - 7.9)), seats)); for (let i = -Math.floor(len / 22); i <= len / 22; i++) solid.push(tint(place(box(0.28, 5.2, 0.28, i * 10.5, top + 2.5, back - 0.6)), wall)); };
  const endFar = (o) => o.rotateY(Math.PI).translate(0, 0, -GOAL - 24), endNear = (o) => o.translate(0, 0, 24);
  const lens = [[118, (o) => { o.rotateY(-Math.PI / 2); return o.translate(-D, 0, MID); }, -1], [118, (o) => { o.rotateY(Math.PI / 2); return o.translate(D, 0, MID); }, 1], [44, endFar, 0], [44, endNear, 2]]; for (const [len, place] of lens) side(len, place);
  const stand = add(merge(solid), lit({ vertexColors: true, roughness: 0.8 }, { key: 'conc', f: [['color_fragment', '#include <color_fragment>\ndiffuseColor.rgb *= .7 + .5 * texture2D(uNoise, vec2(vAir.x + vAir.z, vAir.y * 1.3) * .11).r;']] }), 0, 0, 0, true); stand.receiveShadow = false;
  // strip lights under the roof edge
  const lines = []; for (const [len, place] of lens) lines.push(place(box(len, 0.16, 0.16, 0, tiers * RISE + 4.66, tiers * RUN - 7.2))); const lineM = flat({}, { key: 'plain' }); lineM.color.setRGB(1, 0.95, 0.85).multiplyScalar(night ? 5 : 1.2); add(merge(lines), lineM, 0, 0, 0, true);
  const person = () => { const w = 0xffffff, skin = 0xb00000, hair = 0x000000, sh = [[0.13, 0], [0.19, 0.12], [0.215, 0.42], [0.13, 0.53], [0.05, 0.56]].map(([r, y]) => new T.Vector2(r, y)); return merge([tint(new T.LatheGeometry(sh, 6).scale(1, 1, 0.68), w), tint(new T.SphereGeometry(0.105, 6, 4).scale(0.92, 1.15, 1).translate(0, 0.67, 0), skin), tint(new T.SphereGeometry(0.114, 6, 2, 0, 6.283, 0, 1.45).translate(0, 0.7, 0.015), hair), ...[-1, 1].flatMap((k) => [tint(new T.CylinderGeometry(0.036, 0.05, 0.3, 3, 1, true).rotateZ(-k * 0.35).translate(k * 0.25, 0.6, -0.03), w), tint(new T.CylinderGeometry(0.03, 0.036, 0.26, 3, 1, true).rotateZ(-k * 0.12).translate(k * 0.315, 0.86, -0.03), skin)])]); };
  const spark = { value: L.night ? 1 : 0 }, folk = lit({ vertexColors: true, roughness: 0.85 }, { ...FOLK, uniforms: { ...FOLK.uniforms, uSpark: spark } }), cm = new T.InstancedMesh(person(), folk, crowd.length), probe = new T.Object3D(); const spot = new Map(lens.map(([, place]) => { const pts = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]), 3)); place(pts); const a = pts.attributes.position, o = new T.Vector3().fromBufferAttribute(a, 0); return [place, [o, new T.Vector3().fromBufferAttribute(a, 1).sub(o), new T.Vector3().fromBufferAttribute(a, 2).sub(o)]]; }));
  crowd.forEach(([place, x, y, z], i) => { const [o, ax, az] = spot.get(place); V.copy(o).addScaledVector(ax, x).addScaledVector(az, z); V.y += y; probe.position.copy(V); probe.rotation.y = place === endFar ? Math.PI : place === endNear ? 0 : V.x < 0 ? -Math.PI / 2 : Math.PI / 2; probe.scale.setScalar(0.95 + (i * 7 % 5) * 0.045); probe.updateMatrix(); cm.setMatrixAt(i, probe.matrix); cm.setColorAt(i, C.setHex(cc[(i * 7 + (i >> 3)) % cc.length]).multiplyScalar(0.75)); }); cm.frustumCulled = false; g.add(cm);
  // both squads watching from the touchline
  const bench = []; for (let i = 0; i < 26; i++) for (const sd of [-1, 1]) if (i % 7) bench.push([sd * (HALF_W + 3.7 + (i * 7 % 3) * 0.45), -14 - i * 2.5, sd, sd < 0 ? HERO.jersey : 0x5424d8]);
  const sg = merge([tint(cap(0.17, 0.32, 1.1, 0.75).translate(0, 1.2, 0), 0xffffff), tint(cap(0.1, 0.34).rotateZ(Math.PI / 2).translate(0, 1.42, 0), 0xffffff), tint(ball(0.115, 0.95, 1.15, 1).translate(0, 1.72, 0), 0xb00000), tint(new T.SphereGeometry(0.125, 10, 5, 0, 6.283, 0, 1.5).translate(0, 1.75, 0), 0x000000), ...[-0.1, 0.1].map((x) => tint(cap(0.075, 0.72).translate(x, 0.46, 0), 0x000000)), ...[-1, 1].map((x) => tint(cap(0.05, 0.44).rotateZ(x * 0.16).translate(x * 0.29, 1.14, 0), 0xb00000))]);
  const bm = new T.InstancedMesh(sg, lit({ vertexColors: true, roughness: 0.8 }, { ...FOLK, key: 'squad', uniforms: { uHype: HYPE, uSpark: { value: 0 } }, v: [FOLK.v[0], ['begin_vertex', 'vec3 transformed = position; transformed.y += abs(sin(uTime * 4. + instanceMatrix[3].z)) * .16 * uHype * uHype; vSpark = 0.;']] }), bench.length); bench.forEach(([x, z, sd, c], i) => { M.makeRotationY(sd * Math.PI / 2).setPosition(x, 0, z); bm.setMatrixAt(i, M); bm.setColorAt(i, C.setHex(c)); }); bm.castShadow = true; bm.frustumCulled = false; g.add(bm);

  // illuminated boards round the pitch
  const led = out.led = ledStrip(); led.wrapS = T.RepeatWrapping; led.anisotropy = 4; const boards = [], board = (len, x, z, ry) => { const p = new T.PlaneGeometry(len, 0.92); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 34); boards.push(p.rotateY(ry).translate(x, 0.5, z)); }; board(120, -D + 1.3, MID, Math.PI / 2); board(120, D - 1.3, MID, -Math.PI / 2); board(43, 0, -GOAL - 21, 0); board(43, 0, 21, Math.PI);
  const lm = flat({ map: led }, { key: 'led' }); lm.color.setScalar(night ? 2.3 : L.weather === 'snow' ? 1.1 : 1.25); add(mergeGeometries(boards), lm, 0, 0, 0, true); const kerb = []; for (const s of [-1, 1]) kerb.push(box(0.3, 1.04, 120, s * (D - 1.12), 0.5, MID)); kerb.push(box(43, 1.04, 0.3, 0, 0.5, -GOAL - 21.18), box(43, 1.04, 0.3, 0, 0.5, 21.18)); add(merge(kerb), lit({ color: 0x20222c, roughness: 0.6 }));
  // sideline: marker pads every five yards, feather flags every ten
  const bits = [], bc = [0xff2f74, 0xffc414, 0x12a8b8, 0xff4a14, 0x5424d8];
  for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) { const x = s * (HALF_W + 1.7), z = -i * 5 * YD; bits.push(tint(box(0.32, 0.5, 0.32, x, 0.25, z), i % 2 ? 0xf2f2f2 : 0xff5a10)); if (i % 2) bits.push(tint(cyl(0.022, 0.03, 3.3, 1.65, 8).translate(x + s * 0.9, 0, z), 0x9098a8), tint(new T.PlaneGeometry(0.75, 2.2, 3, 3).translate(x + s * 1.3, 2.2, z), bc[(i + (s > 0 ? 1 : 3)) % 5])); }
  const bt = add(merge(bits), lit({ vertexColors: true, roughness: 0.55, side: T.DoubleSide }, { key: 'bits', v: [['begin_vertex', 'vec3 transformed = position; if (position.y > 1. && position.y < 3.3) transformed.z += sin(uTime * 4. + position.x * 5. + position.y * 2.) * .09 * (abs(position.x) - 15.4);']], vs: 'uniform float uTime;' })); bt.castShadow = true;
  // goal posts, pylons
  const post = [cyl(0.15, 0.15, 3, 1.5).translate(0, 0, 1.2), cyl(0.1, 0.1, 6.2).rotateZ(Math.PI / 2).translate(0, 3.05, 0), ...[-3, 3].map((x) => cyl(0.075, 0.075, 7, 6.5).translate(x, 0, 0)), cyl(0.11, 0.11, 1.3).rotateX(Math.PI / 2).translate(0, 3, 0.6)], pz = -GOAL - 14;
  const pp = add(merge(post), lit({ color: 0xffbe00, roughness: 0.28, metalness: 0.15, emissive: 0xffbe00, emissiveIntensity: night ? 0.25 : 0.05 }), 0, 0, pz, true); pp.castShadow = true; add(cap(0.36, 1.35), lit({ color: 0xff2f48, roughness: 0.45 }), 0, 0.98, pz + 1.2);
  const py = []; for (const z of [0, -GOAL]) for (const s of [-1, 1]) py.push(box(0.18, 0.5, 0.18, s * HALF_W, 0.25, z)); add(merge(py), lit({ color: 0xff5a10, emissive: 0xff5a10, emissiveIntensity: 0.4, roughness: 0.5 })).castShadow = true;

  // floodlights: lattice masts, banks of lamps, and the beams they throw
  const steel = [], lamps = [], beams = [], glows = [], bank = canvas(128, 80, (c) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, 128, 80); for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const r = c.createRadialGradient(12 + x * 21, 11 + y * 19, 1, 12 + x * 21, 11 + y * 19, 9.5); r.addColorStop(0, '#fff'); r.addColorStop(0.65, '#fff'); r.addColorStop(1, '#223'); c.fillStyle = r; c.beginPath(); c.arc(12 + x * 21, 11 + y * 19, 9.5, 0, 7); c.fill(); } });
  for (const s of [-1, 1]) for (const z of [-10, -50, -90]) {
    const x = s * (D + 16.5); for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) steel.push(cyl(0.09, 0.14, 25, 12.5, 6).translate(x + a, 0, z + b)); for (let k = 0; k < 10; k++) steel.push(box(0.07, 0.07, 2.7).rotateX(0.95 * (k % 2 ? 1 : -1)).translate(x - s * 0.8, 1.6 + k * 2.4, z), box(1.6, 0.07, 0.07, x, 2.6 + k * 2.4, z + 0.8));
    const p = new T.Object3D(); p.position.set(x - s * 1, 25.6, z); p.lookAt(s * 2, 0, z - 4); p.updateMatrix(); lamps.push(new T.PlaneGeometry(6.4, 4).translate(0, 0, 0.32).applyMatrix4(p.matrix)); steel.push(box(6.8, 4.4, 0.5).applyMatrix4(p.matrix)); glows.push(p.position.clone());
    const cone = new T.CylinderGeometry(2.4, 11, 34, 24, 1, true).translate(0, -17, 0).rotateX(-Math.PI / 2); beams.push(cone.applyMatrix4(p.matrix));
  }
  add(merge(steel), lit({ color: 0x59607a, roughness: 0.4, metalness: 0.7 }), 0, 0, 0, true); const bankM = flat({ map: bank }, { key: 'lamp' }); bankM.color.set(L.sun).multiplyScalar(L.lamp); add(mergeGeometries(lamps), bankM, 0, 0, 0, true);
  if (L.beams) {
    const glow = canvas(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 1, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(230,238,255,.45)'); r.addColorStop(0.4, 'rgba(170,190,255,.1)'); r.addColorStop(1, 'rgba(120,140,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }), sm = new T.SpriteMaterial({ map: glow, color: L.sun, depthWrite: false, fog: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    for (const p of glows) { const sp = new T.Sprite(sm); sp.scale.setScalar(24); sp.position.copy(p); sp.position.x *= 0.985; sp.layers.enable(1); sp.renderOrder = 12; g.add(sp); }
    const bm = sheer({ color: L.sun, side: T.DoubleSide, opacity: L.beams * 0.17 }, { key: 'beam', end: 'raw', vs: 'varying vec3 vN; varying float vH;', fs: 'varying vec3 vN; varying float vH;', v: [['begin_vertex', 'vec3 transformed = position; vN = normal; vH = uv.y;']], f: [['opaque_fragment', '#include <opaque_fragment>\nvec3 vw = normalize(vAir - cameraPosition); float e = abs(dot(normalize(vN), vw)), sm = texture2D(uNoise, vec2(vAir.x + vAir.z, vAir.y) * .035 + uTime * vec2(.012, .006)).r; gl_FragColor.a *= pow(max(e, 1e-4), 2.4) * pow(clamp(vH, 1e-4, 1.), 1.7) * (.35 + 1.1 * sm) * (1. + 2. * uFlash) * smoothstep(2., 14., distance(vAir, cameraPosition)); gl_FragColor.rgb *= 2.;']] }, true); const b = add(mergeGeometries(beams), bm); b.renderOrder = 11; b.frustumCulled = false;
  }
  // the big screen
  const scr = out.scr = canvas(512, 192, () => {}); out.screen = (a, b) => { const c = scr.image.getContext('2d'); c.fillStyle = '#0b0820'; c.fillRect(0, 0, 512, 192); const r = c.createLinearGradient(0, 0, 512, 192); r.addColorStop(0, css(L.seats)); r.addColorStop(1, '#0b0820'); c.fillStyle = r; c.fillRect(8, 8, 496, 176); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `${b ? 84 : 104}px ${FONT}`; c.fillText(a, 256, b ? 78 : 102, 470); if (b) { c.fillStyle = '#ffd040'; c.font = `46px ${FONT}`; c.fillText(b, 256, 148, 470); } scr.needsUpdate = true; }; out.screen('BROKEN FIELD');
  const sm = flat({ map: scr }, { key: 'led' }); sm.color.setScalar(night ? 2.4 : 1.4); const sz = -GOAL - 24 - tiers * RUN - 1.2; add(new T.PlaneGeometry(20, 7.5), sm, 0, 19.4, sz + 0.55, true); add(merge([box(21, 8.5, 0.9, 0, 19.4, sz), box(0.6, 16, 0.6, -7, 8, sz - 0.4), box(0.6, 16, 0.6, 7, 8, sz - 0.4)]), lit({ color: 0x1c1f2c, roughness: 0.5, metalness: 0.4 }));
  // a blimp, because every big game needs one
  const bl = out.blimp = new T.Group(), sk = (c, e = 0) => lit({ color: c, roughness: 0.35, emissive: c, emissiveIntensity: e }); bl.add(new T.Mesh(ball(6, 2.1, 1, 1), sk(0xff2f74, night ? 0.35 : 0.05)), new T.Mesh(ball(6.05, 2.1, 0.2, 1), sk(0xffffff, night ? 0.5 : 0.05)), new T.Mesh(box(4, 1.2, 1.4, 0, -6.3), sk(0x20222c)), new T.Mesh(box(3.6, 6.4, 0.3, 11, 0), sk(0xffc414, night ? 0.4 : 0)), new T.Mesh(box(3.6, 0.3, 6.4, 11, 0), sk(0xffc414, night ? 0.4 : 0))); bl.position.set(-40, 44, -170); g.add(bl);
  return out;
}
export const follow = (s, x, z, fx, fz) => { if (s.grass) s.grass.userData.at.value.set(x + fx * TILE * 0.42, 0, z + fz * TILE * 0.42); if (s.led) s.led.offset.x = (AIR.uTime.value * 0.018) % 1; };
