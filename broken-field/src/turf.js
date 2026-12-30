// The pitch: what is painted on it, how the light falls on it, and the blades close to the camera.
import * as T from '../vendor/three.module.min.js';
import { HALF_W, GOAL, YD, BANDS } from './world.js';
import { flat, canvas } from './materials.js';

const css = (h) => '#' + h.toString(16).padStart(6, '0'), FONT = '"Lilita One", "Arial Black", Impact, sans-serif', WD = HALF_W * 2 + 3, rand = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
export const TILE = 12, MIRROR = { uReflect: { value: null }, uMirror: { value: new T.Matrix4() }, uGloss: { value: 0 } }, FEET = { value: new T.Vector3() };

export function paintTurf(L, big, venue) {
  const t = canvas(big ? 2048 : 1024, 4096, (c, w, h) => {
    const X_ = (m) => (m + WD / 2) / WD * w, Y_ = (yd) => h - (yd + 12) / 124 * h, yd = h / 124, m1 = w / WD, k = w / 1024, k_ = k, ink = L.ink || '#f6f8f4';
    // mown bands: straight across at home, squares in the bowl, slanted in the big grounds. The edge between two is never quite straight.
    const cut = { town: 0, bowl: 1, dome: 0, arena: 2 }[venue] || 0, A = css(L.grassA), B = css(L.grassB), r = rand(5); c.fillStyle = B; c.fillRect(0, 0, w, h);
    c.fillStyle = A; const col = 4; for (let x = 0; x < w; x += col) { const lean = cut === 2 ? (x / w - 0.5) * WD / YD * 0.8 : 0; for (let i = -40; i < 140; i += 10) { const u = (r() - 0.5) * 0.09, v = (r() - 0.5) * 0.09; c.fillRect(x, Y_(i + 5 + lean + u), col, yd * (5 + u - v)); } }
    if (cut === 1) { c.globalAlpha = 0.5; const b = w / 6; for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? A : B; for (let y = 0; y < h; y += 5) { const u = (r() - 0.5) * 3 * k_, v = (r() - 0.5) * 3 * k_; c.fillRect(k * b + u, y, b + v - u, 5); } } c.globalAlpha = 1; }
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


// Bare earth, dry patches and deep green ones. The ground and the blades both ask, so they always agree.
const LAWN = `vec3 lawn(vec3 k, vec2 g, float paint) { vec4 a = textureLod(uNoise, g * .037, 0.), b = textureLod(uNoise, g * .21 + .3, 0.);
  #ifdef SNOWY
  return k * (.93 + .12 * b.r);
  #else
  float dry = smoothstep(.35, .8, a.r * .7 + b.g * .3); vec3 c = k * mix(mix(vec3(.82, .92, .9), vec3(1.2, 1.08, .84), dry), vec3(1.), .8 * paint); float worn = smoothstep(.7, .86, a.g + .16 * b.r - .08);
  return mix(c, vec3(.2, .135, .06) * (.8 + .5 * b.g), .5 * worn * (1. - .7 * paint));
  #endif
}
float white(vec3 k) { return smoothstep(.16, .5, min(k.r, min(k.g, k.b))); }`;
const PUDDLE = 'float puddle(vec2 g) { return smoothstep(.54, .66, texture2D(uNoise, g * .031 + .13).g + .1 * texture2D(uNoise, g * .21).r); }';
export const TURF = { key: 'turf2', uniforms: MIRROR, fs: `uniform sampler2D uReflect, uGround; uniform mat4 uMirror; uniform float uGloss; float gR = .95, gPud = 0., gPaint = 0.; vec2 gLean = vec2(0.); ${PUDDLE}\n${LAWN}`, f: [
  ['map_fragment', `vec2 g = vAir.xz; float depth = 1. / gl_FragCoord.w, close = smoothstep(26., 3., depth); vec3 a = texture2D(uGround, g * .74).rgb - .5, b = texture2D(uGround, vec2(g.y, -g.x) * .21 + .3).rgb - .5; // two sizes of the same scan, so that the repeat never shows
    vec3 k = texture2D(map, vMapUv + a.gb * vec2(.0024, .0007) * close).rgb; gPaint = white(k); float lie = a.r * mix(.5, 1.5, close) + b.r * .8; // paint sits on the blades: it breaks up where they part
    #ifdef SNOWY
    diffuseColor.rgb = lawn(k, g, gPaint) * (1. + .14 * lie); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .3, .12), .45 * smoothstep(.62, .85, texture2D(uNoise, g * .057 + .4).g - .2 * a.r) * (1. - gPaint)); gR = .8; gLean = a.gb * .35 * close + b.gb * .3;
    #else
    diffuseColor.rgb = lawn(k, g, gPaint) * clamp(1. + lie * mix(1.05, .5, gPaint), .25, 1.9); diffuseColor.rgb *= 1. + .16 * lie * vec3(1.4, .2, -1.); gLean = a.gb * 1.1 * close + b.gb * .8;
    #endif
    if (uWet > 0.) { gPud = puddle(g) * uWet; diffuseColor.rgb *= 1. - .3 * uWet - .28 * gPud; gR = mix(gR, .55, uWet); gR = mix(gR, .09, gPud); }`],
  ['roughnessmap_fragment', 'float roughnessFactor = gR;'],
  ['lights_fragment_maps', 'iblIrradiance += getIBLIrradiance(geometryNormal); if (uWet > .01) radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness); else radiance += iblIrradiance * RECIPROCAL_PI;\n iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(.33, .47, .2))), .6);'], // white paint stays white in the shade
    ['normal_fragment_maps', `{ vec2 g = vAir.xz; float c = 1. - gPud * .93; vec2 q = gLean * c; if (uWet > 0.) q += (texture2D(uNoise, g * .8 + uTime * vec2(.21, .13)).rg - .5) * .07 * gPud; normal = normalize((viewMatrix * vec4(normalize(vec3(q.x, 1., -q.y)), 0.)).xyz); }`],
  ['opaque_fragment', `{ vec3 v = normalize(cameraPosition - vAir); float low = 1. - clamp(v.y, 0., 1.); outgoingLight *= 1. + .3 * low * low * (1. - gPaint) * (1. - uWet); // seen from low down you see lit tips and no gaps
    if (uGloss > 0.) { vec2 wob = (texture2D(uNoise, vAir.xz * 1.7 + uTime * vec2(.11, .17)).rg - .5); vec4 q = uMirror * vec4(vAir, 1.); vec2 uv = q.xy / q.w * .5 + .5 + wob * mix(vec2(.03, .11), vec2(.006, .012), gPud); float lod = mix(3., .6, gPud), F = .04 + .96 * pow(low, 4.); vec3 r = textureLod(uReflect, uv, lod).rgb * .5 + .25 * textureLod(uReflect, uv + vec2(0., .02), lod + .8).rgb + .25 * textureLod(uReflect, uv - vec2(0., .02), lod + .8).rgb; outgoingLight = mix(outgoingLight, r, clamp(F * uGloss * mix(.42, 1.3, gPud), 0., .9)); } }
    #ifdef SNOWY
    { vec3 s = texture2D(uNoise, vAir.xz * 5.3).rga; float gl = step(.965, fract(s.z + dot(normalize(cameraPosition - vAir), vec3(3.1, 1.7, 2.3)))) * step(.55, s.x); outgoingLight += gl * .9 * directLight.color * step(.03, gl_FragCoord.w); }
    #endif
    #include <opaque_fragment>`],
] };

// Real blades near the camera, coloured from the pitch beneath them. A tuft is a few long blades that bend over and some short ones between.
export function grass(L, map, n) {
  const g = new T.InstancedBufferGeometry(), p = [], ix = [], up = [], blade = (x, z, h, bend, w, a, long) => { const c = Math.cos(a), s = Math.sin(a), at = p.length / 3, put = (side, t) => { const d = bend * t * t, k = side * w * (1 - t * 0.35); p.push(x - s * k + c * d, h * t * (1 - 0.18 * t), z + c * k + s * d); up.push(t); }; put(-1, 0); put(1, 0); if (long) { put(-1, 0.55); put(1, 0.55); } p.push(x + c * bend, h * 0.82, z + s * bend); up.push(1); if (long) ix.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4); else ix.push(at, at + 1, at + 2); };
  for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.008 + 0.0085 * i; blade(Math.cos(a) * r, Math.sin(a) * r, 0.034 + 0.011 * (i * 5 % 4), 0.016 + 0.009 * (i % 3), 0.0052 + 0.0012 * (i % 3), a * 1.7, i % 3 === 0); }
  g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('up', new T.BufferAttribute(new Float32Array(up), 1)); g.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4)); g.instanceCount = n;
  // Every tuft is lit once, where it stands, and its pixels only carry the colour: the same sums as the ground beneath it, for a fraction of the work.
  const at = { value: new T.Vector3() }, U = { uTurf: { value: map }, uAt: at, uFeet: FEET, uShade: { value: null }, uShadeM: { value: null }, uShadeN: { value: 0 }, uSkyL: { value: null }, uSkyK: { value: 0 }, uSun: { value: new T.Vector3() }, uSunC: { value: new T.Color() }, uBack: { value: new T.Vector3() }, uBackC: { value: new T.Color() }, uHemi: { value: new T.Color() }, uHemiG: { value: new T.Color() } };
  const m = new T.Mesh(g, flat({ side: T.DoubleSide }, { key: 'grass3' + (L.weather === 'snow' ? 's' : ''), end: 'held', uniforms: U, vs: `${L.weather === 'snow' ? '#define SNOWY' : ''}
#include <packing>
attribute vec4 seed; attribute float up; uniform sampler2D uTurf, uNoise, uShade, uSkyL; uniform mat4 uShadeM; uniform vec3 uAt, uFeet, uSun, uSunC, uBack, uBackC, uHemi, uHemiG, uAirSun, uAirDir; uniform float uTime, uWet, uSkyK, uShadeN; varying vec3 vBlade; ${LAWN}
float shade(vec3 p) { if (uShadeN < 1.) return 1.; vec3 q = (uShadeM * vec4(p, 1.)).xyz; if (min(q.x, q.y) < 0. || max(q.x, max(q.y, q.z)) > 1.) return 1.; float s = 0., e = 1.1 / uShadeN; for (int i = 0; i < 4; i++) s += step(q.z - .0006, unpackRGBAToDepth(textureLod(uShade, q.xy + e * vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.), 0.))); return s * .25; }
vec3 sky(vec3 n) { vec2 z = vec2(textureSize(uSkyL, 0)), q = (1. - n.xz / n.y) * 7. + 1.; return textureLod(uSkyL, vec2(q.x + 304., q.y + z.y - 64.) / z, 0.).rgb * uSkyK; } // the blurriest picture of the sky, looking up`, fs: 'varying vec3 vBlade;',
    v: [['begin_vertex', `vec2 at = mod(seed.xy * ${TILE.toFixed(1)} - uAt.xz, ${TILE.toFixed(1)}) - ${(TILE / 2).toFixed(1)} + uAt.xz; float far = distance(at, uAt.xz), lives = (.6 + .6 * seed.w) * smoothstep(${(TILE * 0.5).toFixed(1)}, ${(TILE * 0.3).toFixed(1)}, far) * step(abs(at.x), ${(WD / 2 - 0.05).toFixed(2)});
      vec4 seen = projectionMatrix * viewMatrix * vec4(at.x, .05, at.y, 1.); vec3 transformed = vec3(at.x, -1., at.y); vBlade = vec3(0.);
      if (lives > .02 && abs(seen.x) < seen.w * 1.04 + .1 && abs(seen.y) < seen.w * 1.04 + .3) { // most of them are out of sight: those cost nothing
      vec3 k = texture2D(uTurf, vec2((at.x + ${(WD / 2).toFixed(3)}) / ${WD.toFixed(3)}, (${(12 * YD).toFixed(3)} - at.y) / ${(124 * YD).toFixed(3)})).rgb; float paint = white(k), tall = lives * (1. - .45 * paint);
      float q = seed.z * 6.283, cq = cos(q), sq = sin(q); transformed = vec3(cq * position.x - sq * position.z, position.y, sq * position.x + cq * position.z) * tall; vec2 off = at - uFeet.xz, sway = vec2(sin(uTime * 2.1 + at.x * .8 + at.y * .3), cos(uTime * 1.7 + at.y * .7)) * .007 + normalize(off + 1e-4) * .045 * smoothstep(.5, .1, length(off)); transformed.xz += sway * up * up * tall + at; transformed.y *= 1. - .5 * smoothstep(.4, .1, length(off));
      vec3 c = clamp(lawn(k, at, paint) * (.86 + .3 * seed.w), 0., 1.); float wh = white(c); c *= mix(mix(.62, 1.42, up), mix(.75, 1.02, up), wh) * mix(vec3(1.), vec3(1.08, 1.04, .82), up * (1. - wh)) * (1. - .3 * uWet);
      vec3 n = normalize(vec3(cq * (.55 - paint * .3), 1., sq * (.55 - paint * .3))), foot = vec3(at.x, .03, at.y), S_ = sky(n); float sun = shade(foot);
      vBlade = c * ((uSunC * max(0., dot(n, uSun)) * sun + uBackC * max(0., dot(n, uBack)) + mix(uHemiG, uHemi, .5 + .5 * n.y)) * RECIPROCAL_PI + S_) + .03 * S_ + c * uAirSun * pow(max(0., dot(normalize(foot - cameraPosition), uAirDir)), 3.) * up * .8; }`]],
    f: [['color_fragment', 'diffuseColor.rgb = vBlade;']] }));
  m.onBeforeRender = (r, scene) => { const [sun, back, hemi] = ['sun', 'back', 'hemi'].map((k) => scene.userData[k]), S = sun.shadow, C = (u, l, c = l.color) => u.value.copy(c).multiplyScalar(l.intensity), D = (u, l) => u.value.copy(l.position).sub(l.target.position).normalize();
    U.uShade.value = S.map?.texture || null; U.uShadeN.value = S.map ? S.mapSize.x : 0; U.uShadeM.value = S.matrix; U.uSkyL.value = scene.environment; U.uSkyK.value = scene.environmentIntensity; C(U.uSunC, sun); C(U.uBackC, back); C(U.uHemi, hemi); C(U.uHemiG, hemi, hemi.groundColor); D(U.uSun, sun); D(U.uBack, back); };
  m.frustumCulled = false; m.renderOrder = 3; m.userData.at = at; return m;
}
