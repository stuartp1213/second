// The people. Each one has a seat, legs to stand up on and arms to throw in the air, all moved on
// the graphics chip. Blocks close to the camera are drawn properly; the rest use a much simpler body.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { GOAL } from './world.js';
import { lit, canvas } from './materials.js';

const U = (value) => ({ value }), MID = -GOAL / 2, C = new T.Color(), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), AXIS = new T.Vector3(0, 1, 0);
// up: how many are on their feet. down: heads in hands. wave: how far round the ground a Mexican wave has got, below 0 for none.
export const HYPE = U(0.3), WAVE = U(-1), HOME = { uUp: U(0.2), uDown: U(0) }, AWAY = { uUp: U(0.2), uDown: U(0) };

// The number painted on each part says what it is: 0 shirt, 1 skin, 2 hair or hat, 3 legs.
const part = (g, k) => { const n = g.index ? g.toNonIndexed() : g, a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a[i] = k / 10; n.setAttribute('color', new T.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n; };
const tube = (rings, n, x) => { const g = new T.CylinderGeometry(1, 1, 1, n, rings.length - 1, true), p = g.attributes.position, w = n + 1; rings.forEach(([y, r], k) => { for (let i = 0; i < w; i++) { const j = k * w + i, a = i / n * Math.PI * 2 + 0.4; p.setXYZ(j, x + Math.cos(a) * r, y, Math.sin(a) * r); } }); g.computeVertexNormals(); return g; };
function person(near) {
  const l = [], legs = [[-0.9, 0.055], [-0.45, 0.07], [0.02, 0.095]], shape = near ? [[0.15, 0], [0.19, 0.12], [0.215, 0.42], [0.13, 0.53], [0.05, 0.56]] : [[0.16, 0], [0.21, 0.42], [0.05, 0.56]];
  l.push(part(new T.LatheGeometry(shape.map(([r, y]) => new T.Vector2(r, y)), near ? 7 : 4).scale(1, 1, 0.68), 0));
  l.push(part(new T.SphereGeometry(0.105, near ? 7 : 4, near ? 5 : 2).scale(0.92, 1.15, 1).translate(0, 0.67, 0), 1), part(new T.SphereGeometry(0.114, near ? 7 : 4, near ? 2 : 1, 0, 6.283, 0, near ? 1.55 : 1.45).rotateX(near ? 0.62 : 0.3).translate(0, 0.69, 0.012), 2));
  for (const k of [-1, 1]) { l.push(part(tube(near ? [[0.8, 0.036], [0.48, 0.055]] : [[1.02, 0.03], [0.48, 0.055]], near ? 4 : 3, k * 0.22), near ? 0 : 1)); if (near) l.push(part(tube([[1.08, 0.036], [0.8, 0.032]], 4, k * 0.22), 1)); l.push(part(tube(legs, near ? 4 : 3, k * 0.085), 3)); }
  return mergeGeometries(l);
}
const MOVE = `uniform float uTime, uHype, uUp, uDown, uWave, uSpark; varying float vSpark;
  float hh(vec2 p, float k) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + k) * 43758.5453); }`;
const FOLK = { key: 'folk', vs: MOVE, fs: 'varying float vSpark;',
  v: [['color_vertex', `vec3 who = instanceMatrix[3].xyz; vec2 seat = floor(who.xz * 10. + .5) + who.y; float h1 = hh(seat, 0.), h2 = hh(seat, 1.7), h3 = hh(seat, 4.1), h4 = hh(seat, 7.7); int bit = int(color.r * 10. + .5);
      vColor = bit == 0 ? instanceColor : bit == 1 ? mix(vec3(.72, .42, .28), vec3(.13, .062, .038), h2) * (.85 + .3 * h4) : bit == 2 ? (h3 > .74 ? instanceColor * .9 : h3 > .5 ? vec3(.3, .16, .05) * (.4 + h4) : vec3(.022, .016, .013)) : mix(vec3(.035, .05, .1), vec3(.16, .13, .1), step(.72, h4));`],
    ['begin_vertex', `vec3 transformed = position; float round_ = fract(atan(who.x, who.z - (${MID.toFixed(2)})) / 6.28319 + .5), gap = abs(fract(round_ - uWave + .5) - .5), wv = uWave < 0. ? 0. : smoothstep(.055, .012, gap);
      float up = max(smoothstep(h1 - .06, h1 + .06, uUp * 1.12 - .06) * (1. - uDown), wv), arms = max(wv, up * smoothstep(h3 - .12, h3 + .12, uHype * 1.05)), t_ = uTime * (4.6 + 1.8 * h2) + h2 * 6.283, bob = abs(sin(t_));
      if (bit == 3) { if (position.y < -.01) { bool knee = position.y > -.6; transformed = mix(vec3(position.x * 1.5, knee ? .03 : -.52, position.z - .37), position, up); } }
      else {
        if (abs(position.x) > .15 && position.y > .47) { vec3 r = position - vec3(sign(position.x) * .2, .48, 0.); float a = mix(mix(1.95 + .25 * h4, .12 + .3 * h4, arms), .5, uDown * (1. - up)); a += arms * .28 * sin(t_ * 1.0 + h4 * 6.) + (1. - arms) * up * .5 * (sin(t_ * 2.4) * .5 + .5) * -1.; r.x += sign(position.x) * r.y * mix(-.12, .28 * h1, arms); { float sad = uDown * (1. - up); r.x -= sign(position.x) * .13 * sad * smoothstep(.1, .5, r.y); r.y *= mix(1., .5, sad); } transformed = vec3(sign(position.x) * .2 + r.x, .48 + r.y * cos(a) - r.z * sin(a), -r.y * sin(a) + r.z * cos(a)); }
        float lean = mix(.1 + .22 * uHype * h4 + .62 * uDown, .04, up) + .02 * sin(uTime * .7 + h2 * 9.); transformed.yz = vec2(transformed.y * cos(lean) + transformed.z * sin(lean), transformed.z * cos(lean) - transformed.y * sin(lean));
        transformed.x += .035 * sin(uTime * (.8 + h1) + h4 * 9.);
      }
      transformed.y += up * (.34 + .15 * bob * uHype * (1. - wv)) + wv * .08;
      vSpark = uSpark * step(.9975, fract(sin(floor(uTime * 7. + h3 * 50.) * 1.7 + h3 * 913.) * 4375.85)) * step(.45, position.y);`]],
  f: [['emissivemap_fragment', 'totalEmissiveRadiance += vec3(9., 10., 12.) * vSpark;']] };

// Flags on sticks, thrown about by whoever brought them.
const FLAG = { key: 'crowdflag', vs: 'uniform float uTime, uHype, uUp;', v: [['begin_vertex', `vec3 transformed = position; { float id = fract(sin(dot(instanceMatrix[3].xz, vec2(39.3, 11.1))) * 9137.7), t = uTime * (2.2 + 2.6 * uHype) + id * 6.28, e = max(0., position.x) / 1.5; transformed.z += e * (.22 * sin(position.x * 4.5 - t * 2.4) + .08 * sin(position.x * 9. - t * 4.)); float a = (.25 + .75 * uHype) * .75 * sin(t); transformed.y -= e * e * .35 * (1. - uHype); float y = transformed.y * (.62 + .38 * uUp), x = transformed.x; transformed.x = x * cos(a) - y * sin(a); transformed.y = x * sin(a) + y * cos(a) + .5 + .4 * uUp; }`]] };

const SIGNS = ['GO 22 GO', 'RUN 22 RUN', 'HI MUM', 'STAY UP!', 'STICK TO HIM', 'CUT IT FINE', 'ALL THE WAY', 'SPIN AGAIN'];

// seats: [{ x, y, z, ry, sec, away }], where y is the hips of someone sitting down.
export function buildCrowd(seats, { home, away, night, q }) {
  const g = new T.Group(), near = person(true), far = person(false), spark = U(night ? 1 : 0), blocks = [], by = new Map();
  const mat = (m) => lit({ vertexColors: true, roughness: 0.85 }, { ...FOLK, uniforms: { uHype: HYPE, uWave: WAVE, uSpark: spark, ...m } }), mats = [mat(HOME), mat(AWAY)];
  for (const s of seats) { const k = s.sec + (s.away ? 'a' : 'h'); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  const mix = [0xffffff, 0xe8e8f0, 0x24263a, 0xffc414, 0x14b8a8, 0x5a6a88, 0xb8472e, 0x3f7f4f, 0x6d3aa0, 0xd8c8a8];
  let n = 0; for (const list of by.values()) {
    const a = new T.InstancedMesh(near, mats[list[0].away ? 1 : 0], list.length), b = new T.InstancedMesh(far, mats[list[0].away ? 1 : 0], list.length); b.instanceMatrix = a.instanceMatrix; const team = list[0].away ? away : home, c = new T.Vector3();
    list.forEach((s, i) => { const h = (n * 2654435761 >>> 0) / 4294967296; n++; Q.setFromAxisAngle(AXIS, s.ry + (h - 0.5) * 0.3); a.setMatrixAt(i, M.compose(P.set(s.x, s.y, s.z), Q, S.setScalar(0.94 + h * 0.18))); a.setColorAt(i, C.setHex(h * 10 % 1 < 0.6 ? team[h * 100 % 1 < 0.7 ? 0 : 1] : mix[Math.floor(h * 1000 % 1 * mix.length)]).multiplyScalar(0.62 + 0.25 * (h * 37 % 1))); c.add(P); });
    b.instanceColor = a.instanceColor; c.divideScalar(list.length); let r = 0; for (const s of list) r = Math.max(r, Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z)); for (const m of [a, b]) { m.boundingSphere = new T.Sphere(c.clone(), r + 1.6); m.matrixAutoUpdate = false; g.add(m); } blocks.push({ a, b, c, r });
  }
  // every so often, somebody with a flag
  const holders = seats.filter((_, i) => i % q.flags === 7), cloth = new T.PlaneGeometry(1.5, 0.95, 6, 2).translate(0.75, 1.35, 0), pole = new T.CylinderGeometry(0.018, 0.022, 1.9, 4, 1, true).translate(0, 0.9, 0), white = (o, v) => { o.setAttribute('color', new T.BufferAttribute(new Float32Array(o.attributes.position.count * 3).fill(v), 3)); return o; };
  for (const side of [0, 1]) { const h = holders.filter((s) => !!s.away === !!side); if (!h.length) continue; const fm = new T.InstancedMesh(mergeGeometries([white(cloth.clone(), 1), white(pole.clone(), 0.12)]), lit({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }, { ...FLAG, uniforms: { uHype: HYPE, ...(side ? AWAY : HOME) } }), h.length); h.forEach((s, i) => { Q.setFromAxisAngle(AXIS, s.ry + (i % 2 ? 0 : Math.PI)); fm.setMatrixAt(i, M.compose(P.set(s.x, s.y + 0.2, s.z), Q, S.setScalar(0.9 + (i % 3) * 0.16))); fm.setColorAt(i, C.setHex((side ? away : home)[i % 3 === 1 ? 1 : 0]).multiplyScalar(0.9)); }); fm.frustumCulled = false; g.add(fm); }
  // bedsheets with something to say, held up along the front
  const front = seats.filter((s) => s.front && !s.away), step = Math.max(1, Math.floor(front.length / 12)), signs = []; for (let i = step >> 1; i < front.length; i += step) signs.push(front[i]);
  if (signs.length) { const map = canvas(1024, 512, (c, w, h) => { SIGNS.forEach((t, i) => { const x = i % 2 * 512, y = (i >> 1) * 128; c.fillStyle = i % 3 ? '#fbf8ee' : '#ffd84a'; c.fillRect(x, y, 512, 128); c.save(); c.translate(x + 256, y + 68); c.rotate((i % 3 - 1) * 0.02); c.fillStyle = ['#d4381a', '#1a1433', '#1c52e0'][i % 3]; c.font = '92px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0, 480); c.restore(); }); }); map.anisotropy = 4;
    const l = signs.map((s, i) => { const p = new T.PlaneGeometry(2.7, 0.68, 6, 1), k = i % SIGNS.length, uv = p.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + k % 2) / 2, 1 - (Math.floor(k / 2) + 1 - uv.getY(j)) / 4); return p.rotateY(Math.PI).rotateY(s.ry).translate(s.x, s.y + 0.42, s.z).translate(-Math.sin(s.ry) * 0.62, 0, -Math.cos(s.ry) * 0.62); });
    const m = new T.Mesh(mergeGeometries(l), lit({ map, roughness: 0.8, side: T.DoubleSide }, { key: 'sheet', vs: 'uniform float uTime, uHype;', uniforms: { uHype: HYPE }, v: [['begin_vertex', 'vec3 transformed = position; transformed.y += .16 * uHype * sin(uTime * 5. + position.z * .4 + position.x * .4) + .02 * sin(uTime * 3. + position.z * 3. + position.x * 3.);']] })); m.frustumCulled = false; g.add(m); }
  // Near blocks get the good bodies.
  const reach = q.near; let last = 1e9; g.userData.lod = (x, y, z) => { if (Math.abs(x + z * 3 - last) < 0.7) return; last = x + z * 3; for (const b of blocks) { const d = Math.hypot(b.c.x - x, b.c.y - y, b.c.z - z) - b.r < reach; b.a.visible = d; b.b.visible = !d; } }; g.userData.count = seats.length;
  return g;
}
