// The people. Each one has a seat, legs to stand up on and arms to throw in the air, all moved on
// the graphics chip. Blocks close to the camera are drawn properly; the rest use a much simpler body.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { GOAL } from './world.js';
import { matte, rim, cut, canvas } from './materials.js';

const U = (value) => ({ value }), MID = -GOAL / 2, C = new T.Color(), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), AXIS = new T.Vector3(0, 1, 0);
// up: how many are on their feet. down: heads in hands. wave: how far round the ground a Mexican wave has got, below 0 for none.
export const HYPE = U(0.3), WAVE = U(-1), HOME = { uUp: U(0.2), uDown: U(0) }, AWAY = { uUp: U(0.2), uDown: U(0) };

// Everybody is a picture: twelve people and four players, each caught in ten attitudes by tools/crowd.mjs, turned to
// face whoever is looking. The row of the picture says what he is doing; the shirt is left blank and gets its colour here.
const COLS = 16, ROWS = 10, TALL = 2.25, WIDE = 1.5, card = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const picture = (n, rgb) => { const t = new T.TextureLoader().load(new URL(`../art/${n}.jpg`, import.meta.url).href); if (rgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 2; return t; };
let ART; export const portraits = () => (ART ||= { uFolk: { value: picture('crowd', true) }, uMask: { value: picture('crowd-m') } });
// card: which person, two random numbers, and 0 in a seat, 1 always on his feet, 2 one of the squad
const folk = (soft) => ({ key: 'folk2', vs: `attribute vec4 card; uniform float uTime, uHype, uUp, uDown, uWave, uSpark; varying float vSpark; varying vec2 vCell; varying vec3 vShirt, vSide, vFace; float hh(vec2 p, float k) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + k) * 43758.5453); }`, fs: 'varying float vSpark; varying vec2 vCell; varying vec3 vShirt, vSide, vFace; uniform sampler2D uFolk, uMask;',
  v: [['color_vertex', 'vShirt = instanceColor;'],
    ['begin_vertex', `vec3 who = instanceMatrix[3].xyz; float h1 = card.y, h2 = card.z, h3 = fract(h1 * 7.31 + h2 * 3.77), h4 = fract(h1 * 13.7 + h2 * 5.1), big = instanceMatrix[1].y, round_ = fract(atan(who.x, who.z - (${MID.toFixed(2)})) / 6.28319 + .5), gap = abs(fract(round_ - uWave + .5) - .5), wv = uWave < 0. || card.w > .5 ? 0. : smoothstep(.055, .012, gap);
      bool up = card.w > .5 || wv > .4 || h1 < uUp * 1.12 * (1. - uDown), arms = wv > .4 || (up && h3 < uHype * 1.05); float t = uTime * (1.6 + 1.1 * h2) + h4 * 40., beat = fract(t), slow = fract(uTime * (.07 + .06 * h2) + h4), clap = step(.5, fract(uTime * (2.6 + h2) + h4)); bool claps = slow < .25 + uHype * .7;
      float row = arms ? (beat < .5 || wv > .4 ? 6. : 7.) : up ? (claps ? (clap > .5 ? 5. : 9.) : 4.) : uDown > h3 ? 3. : claps && uDown < .3 ? (clap > .5 ? 2. : 8.) : slow > .75 ? 1. : 0.;
      vec3 to = cameraPosition - who; to.y = 0.; to = normalize(to); vSide = vec3(to.z, 0., -to.x); vFace = to; float flip = h2 > .5 && card.w < 1.5 ? -1. : 1., jump = arms ? (.02 + .16 * uHype * (1. - wv)) * abs(sin(t * 3.1416)) : 0.;
      vCell = vec2((card.x + .5 + position.x * flip) / ${COLS}., 1. - (row + 1. - position.y) / ${ROWS}.); vec3 transformed = (vSide * position.x * ${WIDE} + vec3(0., position.y * ${TALL}, 0.)) * big + who - vec3(0., .5, 0.) + to * (card.w > .5 ? 0. : .24) + vec3(0., jump, 0.) + vSide * .03 * sin(uTime * (.8 + h1) + h4 * 9.);
      vSpark = uSpark * step(.9975, fract(sin(floor(uTime * 7. + h3 * 50.) * 1.7 + h3 * 913.) * 4375.85));`],
    ['project_vertex', 'vAir = transformed; vec4 mvPosition = viewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;']],
  f: [['color_fragment', `vec4 m = texture2D(uMask, vCell); ${cut(soft, 'm.r')} diffuseColor.rgb = texture2D(uFolk, vCell).rgb + vShirt * m.g * m.g; vec2 in_ = fract(vCell * vec2(16., 10.)) - .5;`],
    ['normal_fragment_maps', 'normal = normalize((viewMatrix * vec4(vSide * in_.x * 2.6 + vFace * .8 + vec3(0., .55, 0.), 0.)).xyz);'],
    ['emissivemap_fragment', 'totalEmissiveRadiance += vec3(9., 10., 12.) * vSpark * smoothstep(.12, .02, length(in_ - vec2(.06, .12)));']] });

// Flags on sticks, thrown about by whoever brought them.
const FLAG = { key: 'crowdflag', vs: 'uniform float uTime, uHype, uUp;', v: [['begin_vertex', `vec3 transformed = position; { float id = fract(sin(dot(instanceMatrix[3].xz, vec2(39.3, 11.1))) * 9137.7), t = uTime * (2.2 + 2.6 * uHype) + id * 6.28, e = max(0., position.x) / 1.5; transformed.z += e * (.22 * sin(position.x * 4.5 - t * 2.4) + .08 * sin(position.x * 9. - t * 4.)); float a = (.25 + .75 * uHype) * .75 * sin(t); transformed.y -= e * e * .35 * (1. - uHype); float y = transformed.y * (.62 + .38 * uUp), x = transformed.x; transformed.x = x * cos(a) - y * sin(a); transformed.y = x * sin(a) + y * cos(a) + .5 + .4 * uUp; }`]] };

const SIGNS = ['GO 22 GO', 'RUN 22 RUN', 'HI MUM', 'STAY UP!', 'STICK TO HIM', 'CUT IT FINE', 'ALL THE WAY', 'SPIN AGAIN'];

// seats: [{ x, y, z, ry, sec, away }], where y is the hips of someone sitting down.
export function buildCrowd(seats, squad, { home, away, night, q }) {
  const g = new T.Group(), spark = U(night ? 1 : 0), by = new Map();
  const mat = (m, soft) => (soft ? rim : matte)({ roughness: 0.9 }, { ...folk(soft), uniforms: { ...portraits(), uHype: HYPE, uWave: WAVE, uSpark: spark, ...m } }), mats = [mat(HOME), mat(AWAY)], rims = q.samples ? [mat(HOME, true), mat(AWAY, true)] : null;
  for (const s of seats) { const k = s.sec + (s.away ? 'a' : 'h'); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  const mix = [0xffffff, 0xe8e8f0, 0x24263a, 0xffc414, 0x14b8a8, 0x5a6a88, 0xb8472e, 0x3f7f4f, 0x6d3aa0, 0xd8c8a8];
  let n = 0; const seat = (list, shirt) => {
    const geo = new T.InstancedBufferGeometry().copy(card), who = new Float32Array(list.length * 4), m = new T.InstancedMesh(geo, mats[list[0].away ? 1 : 0], list.length), c = new T.Vector3();
    list.forEach((s, i) => { const h = (n * 2654435761 >>> 0) / 4294967296, k = (n * 1597334677 >>> 0) / 4294967296; n++; who.set([s.pro ? 12 + n % 4 : Math.floor(k * 12), h, k * 7 % 1, s.pro ? 2 : s.stand ? 1 : 0], i * 4); m.setMatrixAt(i, M.makeScale(1, s.pro ? 1.04 : 0.93 + h * 0.14, 1).setPosition(s.x, s.y, s.z)); m.setColorAt(i, shirt(s, h)); c.add(P.set(s.x, s.y, s.z)); });
    geo.setAttribute('card', new T.InstancedBufferAttribute(who, 4)); c.divideScalar(list.length); let r = 0; for (const s of list) r = Math.max(r, Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z)); m.boundingSphere = new T.Sphere(c, r + 2); m.matrixAutoUpdate = false; g.add(m);
    if (rims) { const e = new T.InstancedMesh(geo, rims[list[0].away ? 1 : 0], list.length); e.instanceMatrix = m.instanceMatrix; e.instanceColor = m.instanceColor; e.boundingSphere = m.boundingSphere; e.matrixAutoUpdate = false; e.renderOrder = 1; g.add(e); (g.userData.rims ||= []).push(e); }
  };
  for (const list of by.values()) { const team = list[0].away ? away : home; seat(list, (s, h) => C.setHex(h * 10 % 1 < 0.62 ? team[h * 100 % 1 < 0.72 ? 0 : 1] : mix[Math.floor(h * 1000 % 1 * mix.length)]).multiplyScalar(0.8 + 0.2 * (h * 37 % 1))); }
  for (const away_ of [false, true]) { const l = squad.filter((s) => s.away === away_); if (l.length) seat(l, () => C.setHex((away_ ? away : home)[0])); }
  // every so often, somebody with a flag
  const holders = seats.filter((_, i) => i % q.flags === 7), cloth = new T.PlaneGeometry(1.5, 0.95, 6, 2).translate(0.75, 1.35, 0), pole = new T.CylinderGeometry(0.018, 0.022, 1.9, 4, 1, true).translate(0, 0.9, 0), white = (o, v) => { o.setAttribute('color', new T.BufferAttribute(new Float32Array(o.attributes.position.count * 3).fill(v), 3)); return o; };
  for (const side of [0, 1]) { const h = holders.filter((s) => !!s.away === !!side); if (!h.length) continue; const fm = new T.InstancedMesh(mergeGeometries([white(cloth.clone(), 1), white(pole.clone(), 0.12)]), matte({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }, { ...FLAG, uniforms: { uHype: HYPE, ...(side ? AWAY : HOME) } }), h.length); h.forEach((s, i) => { Q.setFromAxisAngle(AXIS, s.ry + (i % 2 ? 0 : Math.PI)); fm.setMatrixAt(i, M.compose(P.set(s.x, s.y + 0.2, s.z), Q, S.setScalar(0.9 + (i % 3) * 0.16))); fm.setColorAt(i, C.setHex((side ? away : home)[i % 3 === 1 ? 1 : 0]).multiplyScalar(0.9)); }); fm.frustumCulled = false; g.add(fm); }
  // bedsheets with something to say, held up along the front
  const front = seats.filter((s) => s.front && !s.away), step = Math.max(1, Math.floor(front.length / 12)), signs = []; for (let i = step >> 1; i < front.length; i += step) signs.push(front[i]);
  if (signs.length) { const map = canvas(1024, 512, (c, w, h) => { SIGNS.forEach((t, i) => { const x = i % 2 * 512, y = (i >> 1) * 128; c.fillStyle = i % 3 ? '#fbf8ee' : '#ffd84a'; c.fillRect(x, y, 512, 128); c.save(); c.translate(x + 256, y + 68); c.rotate((i % 3 - 1) * 0.02); c.fillStyle = ['#d4381a', '#1a1433', '#1c52e0'][i % 3]; c.font = '92px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0, 480); c.restore(); }); }); map.anisotropy = 4;
    const l = signs.map((s, i) => { const p = new T.PlaneGeometry(2.7, 0.68, 6, 1), k = i % SIGNS.length, uv = p.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + k % 2) / 2, 1 - (Math.floor(k / 2) + 1 - uv.getY(j)) / 4); return p.rotateY(Math.PI).rotateY(s.ry).translate(s.x, s.y + 0.42, s.z).translate(-Math.sin(s.ry) * 0.62, 0, -Math.cos(s.ry) * 0.62); });
    const m = new T.Mesh(mergeGeometries(l), matte({ map, roughness: 0.8, side: T.DoubleSide }, { key: 'sheet', vs: 'uniform float uTime, uHype;', uniforms: { uHype: HYPE }, v: [['begin_vertex', 'vec3 transformed = position; transformed.y += .16 * uHype * sin(uTime * 5. + position.z * .4 + position.x * .4) + .02 * sin(uTime * 3. + position.z * 3. + position.x * 3.);']] })); m.frustumCulled = false; g.add(m); }
  g.userData.count = seats.length;
  return g;
}
