// The sky. Sunlight scattering through the atmosphere (blue off air, white off
// haze) is worked out once per level on a small map, leaned towards the
// level's palette, then used for the sky, the haze and every reflection.
import * as T from '../vendor/three.module.min.js';
import { AIR, AIR_GLSL } from './materials.js';

const RG = 6371e3, RT = 6431e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 21e-6, HR = 8000, HM = 1200, { exp, sqrt, max, PI } = Math;
const out = (px, py, dx, dy) => { const b = px * dx + py * dy, c = px * px + py * py - RT * RT; return -b + sqrt(max(0, b * b - c)); };
// Light reaching the ground from direction (x, y, z) with the sun at s. Both unit vectors.
export function scatter(x, y, z, s, haze = 1, steps = 14) {
  // work in the plane of the ray; the sun's own direction is only needed through dot products
  const mu = x * s[0] + y * s[1] + z * s[2], R0 = RG + 2, h = sqrt(max(1e-9, 1 - y * y)), along = max(-1, Math.min(1, (mu - y * s[1]) / h)), len = out(0, R0, h, y), dt = len / steps, o = [0, 0, 0], m = [0, 0, 0]; let oR = 0, oM = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt, px = h * t, py = R0 + y * t, r = Math.hypot(px, py), alt = r - RG, dR = exp(-alt / HR) * dt, dM = exp(-alt / HM) * dt; oR += dR; oM += dM;
    const sunUp = (px * along * sqrt(max(0, 1 - s[1] * s[1])) + py * s[1]) / r, q = sqrt(max(0, 1 - sunUp * sunUp)); // sun height seen from there
    if (sunUp < -0.12) continue; const L = out(0, r, q, sunUp), k = 5, dl = L / k; let lR = 0, lM = 0; for (let j = 0; j < k; j++) { const tt = (j + 0.5) * dl, a = Math.hypot(q * tt, r + sunUp * tt) - RG; lR += exp(-max(0, a) / HR) * dl; lM += exp(-max(0, a) / HM) * dl; }
    for (let c = 0; c < 3; c++) { const a = exp(-(BR[c] * (oR + lR) + BM * haze * 1.1 * (oM + lM))); o[c] += a * dR; m[c] += a * dM; }
  }
  const g = 0.76, pR = 3 / (16 * PI) * (1 + mu * mu), pM = 3 / (8 * PI) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);
  return o.map((v, c) => 22 * (v * BR[c] * pR + m[c] * BM * haze * pM));
}

const W = 96, H = 40, unit = (d) => { const l = Math.hypot(...d); return d.map((v) => v / l); }, lin = (hex) => { const c = new T.Color(hex); return [c.r, c.g, c.b]; }, smooth = (a, b, v) => { const u = max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

export function skyMap(L) {
  const s = unit(L.dir), a = lin(L.top), b = lin(L.low), px = new Float32Array(W * H * 3), k = L.sky, at = (i, j) => px.subarray((j * W + i) * 3, (j * W + i) * 3 + 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = j / (H - 1), y = max(0.004, v * v), an = (i / W - 0.5) * 2 * PI, h = sqrt(1 - y * y), r = k.own < 1 ? scatter(Math.sin(an) * h, y, -Math.cos(an) * h, s, k.haze) : [0, 0, 0], q = smooth(0, 0.5, y), p = at(i, j);
    for (let c = 0; c < 3; c++) p[c] = r[c] * k.gain * (1 - k.own) + (b[c] + (a[c] - b[c]) * q) * k.bright * (0.35 * (1 - k.own) + k.own);
  }
  const mean = [0, 0, 0], sun = [0, 0, 0], si = Math.round((Math.atan2(s[0], -s[2]) / (2 * PI) + 0.5) * W) % W; for (let i = 0; i < W; i++) for (const j of [5, 8]) { const p = at(i, j); for (let c = 0; c < 3; c++) mean[c] += p[c] / W / 2; } for (let c = 0; c < 3; c++) sun[c] = max(0, at(si, 7)[c] - mean[c]);
  const half = new Uint16Array(W * H * 4); for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) half[i * 4 + c] = T.DataUtils.toHalfFloat(Math.min(60, px[i * 3 + c])); half[i * 4 + 3] = 15360; }
  const t = new T.DataTexture(half, W, H, T.RGBAFormat, T.HalfFloatType); t.wrapS = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return { map: t, mean, sun, dir: s };
}

const DOME = {
  vs: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
  fs: `varying vec3 vDir; uniform sampler2D uSky; uniform vec3 uDisc, uCloud, uCloudDark; uniform vec4 uC; uniform sampler2D uDeck; uniform float uStars, uTurn; ${AIR_GLSL}
  void main() {
    vec3 d = normalize(vDir); float y = max(d.y, 0.), m = max(0., dot(d, uAirDir));
    vec3 c = texture2D(uSky, vec2(atan(d.x, -d.z) / 6.2831853 + .5, sqrt(y) * .975 + .0125)).rgb;
    float hide = 0.;
    if (d.y > .004 && uC.y > 0.) { // photographed cloud, in this level's colours
      vec2 q = texture2D(uDeck, vec2(fract(atan(d.x, -d.z) / 6.2831853 * uTurn + uC.x + uTime * uC.w * .00016), min(asin(d.y) / 1.0472, .998))).rg; float warm = pow(m, 6.);
      vec3 lit = mix(uCloudDark, uCloud, smoothstep(.12, .82, q.g)) + uAirSun * warm * q.g * q.g * 2.; hide = q.r * uC.y * smoothstep(.004, .1, d.y) * smoothstep(1., .8, asin(d.y) / 1.0472 * uC.z); c = mix(c, lit * (1. + 5. * uFlash), hide);
    }
    if (uStars > 0. && d.y > .02) { vec2 g = vec2(atan(d.x, d.z) * 60., d.y * 95.), id = floor(g); vec4 r = texture2D(uNoise, (id + .5) / 256.); vec2 o = fract(g) - .5 - (r.ra - .5) * .6; c += uStars * smoothstep(.13, .0, length(o)) * step(.93, fract(r.a * 7.3 + r.g * 3.1)) * (.6 + .4 * sin(uTime * 3. + r.a * 40.)) * smoothstep(.05, .4, d.y) * (1. - hide); }
    c += uDisc * smoothstep(uDisc.x > 40. ? .99955 : .9997, .99985, m) * (1. - hide * .96);
    c += uAirSun * uAirK.z * (.25 * pow(m, 24.) + .7 * pow(m, 400.)) * (1. - .5 * hide);
    gl_FragColor = vec4(min(c, vec3(60.)), 1.);
  }`,
};

// Three photographed skies, cut out by tools/skies.py. The number says where the photo's own sun was, as a share of the way round.
const SUN = { fair: 0.594, evening: 0.605, heavy: 0.467 }, decks = {};
const picture = (n) => { const t = new T.TextureLoader().load(new URL(`../art/sky-${n}.jpg`, import.meta.url).href); t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t; };

export class Sky {
  constructor(renderer) {
    for (const n in SUN) decks[n] ||= picture(n); // all three straight away, so that none is missing when its level comes up
    this.pmrem = new T.PMREMGenerator(renderer);
    this.mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth, vertexShader: DOME.vs, fragmentShader: DOME.fs, uniforms: { ...AIR, uSky: { value: null }, uDeck: { value: null }, uTurn: { value: 1 }, uDisc: { value: new T.Vector3() }, uCloud: { value: new T.Vector3() }, uCloudDark: { value: new T.Vector3() }, uC: { value: new T.Vector4() }, uStars: { value: 0 } } });
    this.dome = new T.Mesh(new T.SphereGeometry(1, 32, 20), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 5; // last of the solids, so only what shows is shaded
    this.dome.onBeforeRender = (r, s, cam) => { this.dome.matrixWorld.makeScale(100, 100, 100).setPosition(cam.position); this.dome.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, this.dome.matrixWorld); };
  }
  // Returns the reflection map for this level.
  set(L, lamps) {
    const s = skyMap(L), u = this.mat.uniforms, k = L.sky; u.uSky.value?.dispose(); u.uSky.value = s.map; this.sun = s.dir;
    AIR.uAirCol.value.fromArray(s.mean).multiplyScalar(k.air ?? 0.9); AIR.uAirSun.value.fromArray(s.sun).lerp(new T.Vector3(...lin(L.sun)).multiplyScalar(k.glow), 0.6); AIR.uAirDir.value.fromArray(s.dir); AIR.uAirK.value.set(...L.air);
    u.uDisc.value.fromArray(lin(L.sun)).multiplyScalar(k.disc); u.uCloud.value.fromArray(lin(L.clouds)).multiplyScalar(k.cloud[2]); u.uCloudDark.value.fromArray(lin(L.shade)).multiplyScalar(k.cloud[2] * (k.cloud[0] === 'heavy' ? 0.6 : 0.8)); const deck = k.cloud[0], turn = u.uTurn.value = deck === 'evening' ? -1 : 1, at = turn * Math.atan2(s.dir[0], -s.dir[2]) / (2 * PI); // turned so that its best side is up the pitch
     u.uDeck.value = decks[deck]; u.uC.value.set(SUN[deck] - at, k.cloud[1], deck === 'heavy' ? 0.5 : 1, k.cloud[3] ?? 1); u.uStars.value = L.night ? 1.6 : 0;
    // what shiny things see: this sky, the grass below, dark stands around and the lamps
    const sc = new T.Scene(), dome = new T.Mesh(this.dome.geometry, this.mat), add = (g, c, x = 0, y = 0, z = 0) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); m.material.color.setRGB(...c); m.position.set(x, y, z); sc.add(m); return m; };
    dome.scale.setScalar(100); dome.frustumCulled = false; sc.add(dome); const disc = u.uDisc.value.clone(); u.uDisc.value.multiplyScalar(0); // the sun itself is a light already
    const grass = lin(L.grassA).map((v) => v * k.floor); add(new T.CircleGeometry(90, 40).rotateX(-PI / 2), grass, 0, -1.6); add(new T.CylinderGeometry(60, 60, 9, 32, 1, true), s.mean.map((v, c) => v * 0.35 + lin(L.apron)[c] * 0.12), 0, 2.4);
    if (lamps) for (const x of [-1, 1]) for (const z of [-46, -4, 40]) add(new T.PlaneGeometry(9, 5), lin(L.sun).map((v) => v * lamps), x * 42, 23, z).lookAt(0, 0, 0);
    this.env?.dispose(); this.env = this.pmrem.fromScene(sc, 0.015, 0.1, 300); u.uDisc.value.copy(disc); sc.traverse((o) => { if (o.isMesh && o !== dome) { o.geometry.dispose(); o.material.dispose(); } });
    return this.env.texture;
  }
}
