// Shared surfaces. Everything solid is a physically based material lit by the
// sun, the floodlights and the sky, and everything fades into the same air.
import * as T from '../vendor/three.module.min.js';

const grey = () => { const t = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return { value: t }; }, V3 = () => ({ value: new T.Vector3() });
// Set once per level by sky.js, moved on every frame by view.js.
export const AIR = { uTime: { value: 0 }, uAirCol: V3(), uAirSun: V3(), uAirDir: V3(), uAirK: { value: new T.Vector4(0.004, 0.03, 1, 0) }, uFlash: { value: 0 }, uNoise: { value: null }, uGround: grey(), uStone: grey(), uWet: { value: 0 } };

// Distance and height haze with light scattered towards the eye, blue going
// first: uAirK = density at the ground, how fast it thins with height, how
// strongly the sun glows through it, how patchy it is.
export const AIR_GLSL = `
uniform float uTime, uFlash, uWet; uniform vec3 uAirCol, uAirSun, uAirDir; uniform vec4 uAirK; uniform sampler2D uNoise;
vec3 airGone(vec3 p) { vec3 d = p - cameraPosition; float l = length(d), h = uAirK.y * d.y, od = uAirK.x * exp(-uAirK.y * max(cameraPosition.y, 0.)) * l * (abs(h) > .001 ? (1. - exp(-h)) / h : 1.);
  od *= max(.1, 1. + uAirK.w * sin(p.x * .13 + uTime * .25 + 2. * sin(p.z * .09 - uTime * .17)) * exp(-max(p.y, 0.) * .4)); return exp(-od * vec3(.82, 1., 1.24)); }
vec3 airLight(vec3 d) { float m = max(0., dot(d, uAirDir)); return uAirCol * (1. + 2.5 * uFlash) + uAirSun * (.3 * m * m + pow(m, 10.) + 1.5 * pow(m, 80.)) * uAirK.z; }
vec3 air(vec3 c, vec3 p) { return mix(airLight(normalize(p - cameraPosition)), c, airGone(p)); }
float stillness() { return clamp(.06 + .94 / (gl_FragCoord.w * 400.), 0., 1.); }
`;
// The picture's alpha channel carries distance, for motion blur; 0 marks things the camera keeps up with.
const END = { still: 'gl_FragColor = vec4(air(gl_FragColor.rgb, vAir), stillness());', moving: 'gl_FragColor = vec4(air(gl_FragColor.rgb, vAir), 0.);', clear: 'gl_FragColor.rgb = air(gl_FragColor.rgb, vAir);', held: 'gl_FragColor.a = stillness();', add: 'gl_FragColor.rgb *= airGone(vAir);', raw: '' };

// mod: { key, end, uniforms, vs, fs: declarations, v, f: [[chunk, replacement]] }
export function weave(m, mod = {}) {
  m.fog = false; const end = END[mod.end || 'still'];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, mod.uniforms); const swap = (src, list) => (list || []).reduce((a, [k, b]) => { const c = k.startsWith('#') ? k : `#include <${k}>`; if (!a.includes(c)) throw new Error('no ' + c + ' in ' + m.type); return a.replace(c, b); }, src);
    s.vertexShader = 'varying vec3 vAir;\n' + (mod.vs || '') + '\n' + swap(s.vertexShader, mod.v).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 aw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\naw = instanceMatrix * aw;\n#endif\nvAir = (modelMatrix * aw).xyz;');
    s.fragmentShader = 'varying vec3 vAir;\n' + AIR_GLSL + (mod.fs || '') + '\n' + swap(s.fragmentShader, mod.f).replace('#include <fog_fragment>', end);
  };
  m.customProgramCacheKey = () => 'bf' + (mod.key || '') + (mod.end || ''); return m;
}
export const lit = (o = {}, mod) => weave(new T.MeshStandardMaterial({ roughness: 0.75, metalness: 0, ...o }), mod);
// For cloth, leaves, concrete and grass: they mirror nothing, so the sky is looked up once, not three times.
export const DULL = ['lights_fragment_maps', '#ifdef USE_ENVMAP\n iblIrradiance += getIBLIrradiance(geometryNormal); radiance += iblIrradiance * RECIPROCAL_PI;\n#endif'];
export const matte = (o, mod = {}) => lit(o, { ...mod, f: [...(mod.f || []), DULL] });
export const flat = (o = {}, mod) => weave(new T.MeshBasicMaterial(o), mod);
// See-through things leave the alpha channel alone.
export const sheer = (o = {}, mod = {}, add = false) => { const m = flat({ transparent: true, depthWrite: false, ...o }, { end: add ? 'add' : 'clear', ...mod }); m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = add ? T.OneFactor : T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return m; };

// The soft rim of a picture cut out of the scene: the solid middle is drawn first by lit(), then this lays the fading edge over what is behind it.
export const rim = (o = {}, mod = {}) => { const m = matte({ transparent: true, depthWrite: false, ...o }, { ...mod, end: 'clear' }); m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return m; };
// Cut-out test for both halves; m is how solid the picture is here.
export const cut = (soft, m) => soft ? `if (${m} > .62) discard; diffuseColor.a = smoothstep(.12, .62, ${m}); if (diffuseColor.a < .02) discard;` : `if (${m} < .62) discard;`;

export function canvas(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }

// Tiling noise: r soft clouds, g a different set, b cells (nearest-point distance), a grit.
export function noiseData(n = 256) {
  const o = new Uint8Array(n * n * 4), H = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const oct = (out, cells, s, amp) => { const k = n / cells; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / k, fy = y / k, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), jx = (ix + 1) % cells, jy = (iy + 1) % cells, p = H(ix, iy, s), q = H(jx, iy, s), r = H(ix, jy, s), t = H(jx, jy, s); out[y * n + x] += amp * (p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b); } };
  for (const [c, s, first] of [[0, 1, 4], [1, 50, 8]]) { const f = new Float32Array(n * n); let cells = first; for (let i = 0; i < 5; i++, cells *= 2) oct(f, cells, s + i, 0.5 ** i); let lo = 9, hi = -9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < f.length; i++) o[i * 4 + c] = (f[i] - lo) / (hi - lo) * 255; }
  const G = 16, k = n / G; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = Math.floor(x / k), cy = Math.floor(y / k); let d = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const gx = (cx + i + G) % G, gy = (cy + j + G) % G; d = Math.min(d, Math.hypot(cx + i + H(gx, gy, 90) - x / k, cy + j + H(gx, gy, 91) - y / k)); } const q = (y * n + x) * 4; o[q + 2] = Math.min(255, d * 220); o[q + 3] = H(x, y, 7) * 255; }
  return o;
}
export function noise() { if (AIR.uNoise.value) return; const t = new T.DataTexture(noiseData(), 256, 256); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; AIR.uNoise.value = t; }
// Scanned grass and concrete, packed by tools/ground.py. Fetched once, before the first ground is built.
const scan = (name) => new Promise((yes, no) => new T.TextureLoader().load(new URL(`../art/${name}.jpg`, import.meta.url).href, (t) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; yes(t); }, undefined, () => no(new Error(`no picture ${name}`))));
export const scans = () => Promise.all([scan('ground'), scan('stone')]).then(([g, s]) => { AIR.uGround.value = g; AIR.uStone.value = s; });
