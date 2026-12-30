// The obstacles, padded and bolted together from the things you find on a training ground. Sizes follow the solid
// boxes in props.js, because those are what a runner hits. Every piece carries `lay`: where on it we are, in metres
// (x across or round, y up), what it is made of, and how tall it is; the shader paints seams, stitches, grain and wear from that.
import * as T from '../vendor/three.module.min.js';
import { lit, canvas } from './materials.js';
import { merge, tint, FONT } from './stadium.js';

export const MADE = { paint: 0, vinyl: 1, badge: 2, steel: 3, alloy: 4, rubber: 5, plastic: 6 };
const RED = 0xc8182f, WHITE = 0xeeeee8, NAVY = 0x1b2140, GOLD = 0xf0a400, STEEL = 0x8d95a3, DARK = 0x24262d, TEAL = 0x0d8797;

// A box with rounded edges: a finely cut cube whose corners are pulled onto a ball.
export function soft(w, h, d, r = 0.02, k = 2) {
  const n = k * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(), p = g.attributes.position, m = g.attributes.normal, half = 0.5 / n, v = new T.Vector3(), s = new T.Vector3(), b = new T.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); s.set(Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)); v.addScaledVector(s, -half).normalize(); p.setXYZ(i, b.x * s.x + v.x * r, b.y * s.y + v.y * r, b.z * s.z + v.z * r); m.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
const turn = (pts, n = 24) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
// Tube through points, for bent steel.
const pipe = (pts, r = 0.02, n = 8, smooth = 0) => { const v = pts.map((p) => new T.Vector3(...p)), c = new T.CurvePath(); if (smooth) return new T.TubeGeometry(new T.CatmullRomCurve3(v, false, 'catmullrom', smooth), pts.length * 6, r, n); for (let i = 1; i < v.length; i++) c.add(new T.LineCurve3(v[i - 1], v[i])); return new T.TubeGeometry(c, (pts.length - 1) * 2, r, n); };
const rod = (r, l, x, y, z, axis = 'y', n = 10) => { const g = new T.CylinderGeometry(r, r, l, n); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
const bolt = (x, y, z, r = 0.018) => new T.CylinderGeometry(r, r, 0.014, 6).rotateX(Math.PI / 2).translate(x, y, z);

const kit = () => { const l = []; const put = (g, col, made = 'paint', at = [0, 0, 0], round = 0) => {
  const n = tint(g, col), p = n.attributes.position; n.computeBoundingBox(); const h = n.boundingBox.max.y - n.boundingBox.min.y, my = (n.boundingBox.max.y + n.boundingBox.min.y) / 2, a = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { a[i * 4] = round ? Math.atan2(p.getX(i), p.getZ(i)) * round : p.getX(i); a[i * 4 + 1] = p.getY(i) - my; a[i * 4 + 2] = MADE[made]; a[i * 4 + 3] = h / 2; }
  if (round) for (let i = 0; i < p.count; i += 3) { const w = Math.PI * 2 * round, m = Math.max(a[i * 4], a[i * 4 + 4], a[i * 4 + 8]); for (let j = 0; j < 3; j++) if (m - a[(i + j) * 4] > w / 2) a[(i + j) * 4] += w; } // the triangle that closes the ring
  n.setAttribute('lay', new T.BufferAttribute(a, 4)); n.translate(...at); l.push(n); }; return [l, put]; };

// An upright bag: straight sides that bulge a little, a flat stitched top.
const bag = (r, h, n = 26) => { const e = 0.07, pts = [[0.001, -h / 2], [r * 0.9, -h / 2], [r * 0.985, -h / 2 + 0.025], [r, -h / 2 + e]]; for (let i = 1; i < 6; i++) pts.push([r * (1 + 0.035 * Math.sin(i / 6 * Math.PI)), -h / 2 + e + (h - 2 * e) * i / 6]); pts.push([r, h / 2 - e], [r * 0.97, h / 2 - 0.03], [r * 0.88, h / 2 - 0.006], [r * 0.6, h / 2], [0.001, h / 2]); return turn(pts, n); };

export const GEAR = {
  cone() { const [l, put] = kit(); put(turn([[0.125, -0.205], [0.121, -0.19], [0.1, -0.09]]), 0xf04a08, 'rubber'); put(turn([[0.1, -0.09], [0.099, -0.085], [0.072, 0.045], [0.071, 0.05]]), WHITE, 'rubber'); put(turn([[0.071, 0.05], [0.036, 0.222], [0.031, 0.232], [0.024, 0.235], [0.017, 0.228], [0.02, 0.15]]), 0xf04a08, 'rubber'); put(soft(0.32, 0.034, 0.32, 0.016), 0xd23c04, 'rubber', [0, -0.222, 0]); return l; },
  cooler() { const [l, put] = kit(), ribs = [[0.001, -0.3]]; for (const [y, r] of [[-0.3, 0.262], [-0.285, 0.276], [-0.16, 0.285], [-0.15, 0.292], [-0.12, 0.292], [-0.11, 0.286], [0.08, 0.298], [0.09, 0.305], [0.12, 0.305], [0.13, 0.299], [0.22, 0.303]]) ribs.push([r, y]);
    put(turn(ribs, 28), 0xf07800, 'plastic', [0, -0.08, 0], 0.3); put(turn([[0.303, 0], [0.323, 0.004], [0.326, 0.02], [0.326, 0.07], [0.31, 0.095], [0.27, 0.108], [0.262, 0.1], [0.12, 0.112], [0.001, 0.112]], 28), WHITE, 'plastic', [0, 0.14, 0]);
    put(pipe([[-0.11, 0.25, 0], [-0.1, 0.3, 0], [0, 0.325, 0], [0.1, 0.3, 0], [0.11, 0.25, 0]], 0.014, 8, 0.5), DARK, 'rubber'); for (const s of [-1, 1]) put(soft(0.05, 0.07, 0.16, 0.016), 0xd86800, 'plastic', [s * 0.305, 0.1, 0]);
    put(soft(0.075, 0.075, 0.05, 0.016), WHITE, 'plastic', [0, -0.28, 0.285]); put(rod(0.017, 0.055, 0, 0, 0, 'y'), RED, 'plastic', [0, -0.255, 0.325]); return l; },
  hurdle() { const [l, put] = kit(); for (let i = 0; i < 6; i++) put(soft(2.2 / 6 - 0.0005, 0.19, 0.042, i ? 0.008 : 0.008), i % 2 ? WHITE : RED, 'plastic', [-1.1 + 2.2 / 12 + i * 2.2 / 6, 0.283, 0]);
    for (const s of [-1, 1]) { put(pipe([[s * 0.95, 0.34, -0.034], [s * 0.95, -0.3, -0.034], [s * 0.95, -0.345, -0.02], [s * 0.95, -0.357, 0.03], [s * 0.95, -0.357, 0.26]], 0.021, 8), STEEL, 'steel'); put(pipe([[s * 0.95, -0.355, -0.04], [s * 0.95, -0.357, -0.22]], 0.021, 8), STEEL, 'steel'); for (const z of [-0.23, 0.27]) put(soft(0.055, 0.05, 0.05, 0.012), DARK, 'rubber', [s * 0.95, -0.355, z]); put(soft(0.075, 0.045, 0.11, 0.01), DARK, 'paint', [s * 0.95, -0.335, 0.16]); for (const y of [0.24, 0.325]) put(bolt(s * 0.95, y, 0.027), STEEL, 'steel'); }
    put(rod(0.016, 1.9, 0, -0.12, -0.034, 'x', 8), STEEL, 'steel'); return l; },
  bench() { const [l, put] = kit(); for (const z of [-0.158, 0, 0.158]) put(soft(2.66, 0.042, 0.148, 0.012), 0xb9bec6, 'alloy', [0, 0.226, z]); for (const s of [-1, 1]) { put(soft(0.045, 0.05, 0.48, 0.01), DARK, 'plastic', [s * 1.335, 0.225, 0]); for (const z of [-1, 1]) { put(pipe([[s * 1.0, 0.19, z * 0.12], [s * 1.0, -0.22, z * 0.2]], 0.024, 8), STEEL, 'steel'); put(soft(0.075, 0.03, 0.075, 0.01), DARK, 'rubber', [s * 1.0, -0.235, z * 0.2]); } put(soft(0.05, 0.03, 0.42, 0.008), STEEL, 'steel', [s * 1.0, 0.19, 0]); put(rod(0.016, 0.33, s * 1.0, -0.06, 0, 'z', 8), STEEL, 'steel'); }
    put(rod(0.018, 2, 0, -0.06, 0, 'x', 8), STEEL, 'steel'); return l; },
  dummy() { const [l, put] = kit(), r = 0.272; put(bag(r, 1.52), GOLD, 'badge', [0, 0.1, 0], r); for (const y of [0.52, -0.28]) put(turn([[r + 0.012, -0.035], [r + 0.021, -0.03], [r + 0.021, 0.03], [r + 0.012, 0.035]], 26), NAVY, 'rubber', [0, y, 0], r); for (const s of [-1, 1]) put(pipe([[s * r, 0.28, 0], [s * (r + 0.03), 0.26, 0], [s * (r + 0.036), 0.12, 0], [s * (r + 0.03), -0.02, 0], [s * r, -0.04, 0]], 0.016, 7, 0.5), NAVY, 'rubber');
    put(turn([[0.001, -0.085], [0.318, -0.08], [0.318, -0.02], [0.3, 0.03], [0.26, 0.13], [0.001, 0.13]], 26), DARK, 'rubber', [0, -0.775, 0]); return l; },
  wall() { const [l, put] = kit(); for (let i = 0; i < 6; i++) put(soft(0.652, 1.05, 0.27, 0.075, 3), i % 2 ? WHITE : RED, i % 2 ? 'vinyl' : 'badge', [-1.665 + i * 0.666, 0.07, 0]); for (const y of [-0.12, 0.34]) for (const s of [-1, 1]) put(soft(3.98, 0.055, 0.014, 0.005, 1), NAVY, 'rubber', [0, y, s * 0.139]); for (const y of [-0.12, 0.34]) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(soft(0.07, 0.075, 0.016, 0.006, 1), STEEL, 'steel', [-1.36 + i * 0.544, y, s * 0.15]);
    put(soft(4, 0.13, 0.4, 0.03), DARK, 'rubber', [0, -0.535, 0]); return l; },
  sled() { const [l, put] = kit(); for (const x of [-1.3, 0, 1.3]) { put(pipe([[x, -0.42, -0.56], [x, -0.62, -0.5], [x, -0.715, -0.36], [x, -0.72, 0], [x, -0.715, 0.36], [x, -0.62, 0.5], [x, -0.5, 0.54]], 0.034, 8, 0.4), STEEL, 'steel'); put(pipe([[x, -0.7, -0.4], [x, 0.18, -0.24]], 0.035, 8), NAVY, 'paint'); put(pipe([[x, -0.7, 0.28], [x, -0.05, -0.2]], 0.028, 8), NAVY, 'paint'); }
    for (const [y, z, r] of [[0.2, -0.26, 0.042], [-0.32, -0.3, 0.036], [-0.7, -0.4, 0.032], [-0.7, 0.34, 0.032]]) put(rod(r, 3.2, 0, y, z, 'x'), NAVY, 'paint');
    [-1.1, 0, 1.1].forEach((x, i) => { const col = i === 1 ? WHITE : RED; put(soft(0.62, 1.16, 0.27, 0.09, 3), col, i === 1 ? 'vinyl' : 'badge', [x, 0.13, 0.22]); for (const s of [-1, 1]) put(soft(0.2, 0.4, 0.2, 0.07, 3), col, 'vinyl', [x + s * 0.37, 0.34, 0.2]); put(soft(0.5, 0.9, 0.05, 0.01), DARK, 'paint', [x, 0.12, 0.06]); for (const y of [-0.12, 0.28]) { put(rod(0.045, 0.24, x, y, -0.09, 'z'), STEEL, 'steel'); put(rod(0.06, 0.05, x, y, 0.02, 'z'), DARK, 'paint'); } }); return l; },
};
export const shape = (kind) => merge(GEAR[kind]());

// Things that belong to the ground rather than to a play: marker pads, end zone pylons, the goal and its padding.
const field = { marker: (put, i) => { put(soft(0.32, 0.5, 0.32, 0.03, 1), i % 2 ? WHITE : 0xe64a08, 'rubber'); put(soft(0.326, 0.05, 0.326, 0.01, 1), DARK, 'rubber', [0, -0.225, 0]); }, pylon: (put) => { put(soft(0.17, 0.46, 0.17, 0.025), 0xff5a10, 'rubber', [0, 0.02, 0]); put(soft(0.174, 0.04, 0.174, 0.015), WHITE, 'rubber', [0, 0.12, 0]); },
  goal: (put) => { put(pipe([[0, 0, 1.75], [0, 1.9, 1.75], [0, 2.55, 1.62], [0, 2.95, 1.2], [0, 3.05, 0.6], [0, 3.05, 0]], 0.13, 14, 0.5), GOLD, 'paint'); put(rod(0.085, 6.2, 0, 3.05, 0, 'x', 14), GOLD, 'paint'); for (const s of [-1, 1]) { put(rod(0.06, 7.2, s * 3.04, 6.62, 0, 'y', 12), GOLD, 'paint'); put(rod(0.09, 0.3, s * 3.04, 3.1, 0, 'y', 12), GOLD, 'paint'); put(soft(0.05, 0.6, 0.012, 0.004, 1), RED, 'rubber', [s * 3.04, 10.4, 0.07]); } put(bag(0.3, 1.95, 22), RED, 'badge', [0, 0.98, 1.75], 0.3); for (const y of [0.45, 1.5]) put(turn([[0.31, -0.03], [0.324, -0.025], [0.324, 0.025], [0.31, 0.03]], 22), NAVY, 'rubber', [0, y, 1.75], 0.3); } };
// places: [what, x, y, z, number]
export const dress = (places) => { const all = []; for (const [what, x, y, z, i = 0] of places) { const [l, put] = kit(); field[what](put, i); for (const g of l) all.push(g.translate(x, y, z)); } return merge(all); };
// The airship: a real hull with panels and ribs, four fins, a cabin with windows, and its name down the side.
export function airship(night) {
  const g = new T.Group(), pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pts.push([Math.max(0.001, 5.3 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.62)), -15 + 30 * t]); } const hull = turn(pts, 36).rotateZ(Math.PI / 2);
  const skin = canvas(1024, 256, (c) => { c.fillStyle = '#e9e6e0'; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#c8182f'; c.fillRect(0, 0, 150, 256); c.fillRect(0, 196, 1024, 26); c.fillStyle = '#1b2140'; c.fillRect(0, 226, 1024, 30); c.font = `112px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GRIDBLOCKED', 560, 118, 640); }); skin.anisotropy = 4;
  const m = lit({ map: skin, roughness: 0.42, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: night ? 0.35 : 0.04 }, { key: 'hull', vs: 'varying vec3 vP;', fs: 'varying vec3 vP;', v: [['begin_vertex', 'vec3 transformed = position; vP = position;']], f: [['map_fragment', 'vec2 hv = vec2(vP.z > 0. ? .5 + vP.x / 30. : .5 - vP.x / 30., clamp(.5 + vP.y / 8.4, 0., 1.)); hv.x = vP.z > 0. ? hv.x : hv.x; diffuseColor.rgb *= pow(texture2D(map, hv).rgb, vec3(1.)); float an = atan(vP.y, vP.z) / 6.28319 * 16., gore = smoothstep(.03, .0, abs(fract(an) - .5)), hoop = smoothstep(.06, .0, abs(fract(vP.x / 3.) - .5) * 3.); diffuseColor.rgb *= 1. - .28 * max(gore, hoop * .7); diffuseColor.rgb *= .9 + .2 * texture2D(uNoise, vP.xy * .12).r;'], ['emissivemap_fragment', 'totalEmissiveRadiance *= diffuseColor.rgb;']] });
  g.add(new T.Mesh(hull, m)); const [l, put] = kit(), fin = (a) => { const f = new T.ExtrudeGeometry(new T.Shape([[9.4, 2.6], [14.6, 1.2], [15.4, 5.6], [12.8, 6]].map(([x, y]) => new T.Vector2(x, y))), { depth: 0.24, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }).translate(0, 0, -0.12).rotateX(a); put(f, RED, 'paint'); };
  for (const a of [0.78, 2.35, 3.93, 5.5]) fin(a); put(soft(5.4, 1.5, 1.7, 0.4, 3), WHITE, 'plastic', [-2, -5.9, 0]); put(soft(4.6, 0.55, 1.74, 0.1, 2), 0x10141e, 'plastic', [-2.2, -5.75, 0]); for (const s of [-1, 1]) { put(rod(0.45, 1.6, 0.6, -5.7, s * 1.6, 'x', 14), DARK, 'paint'); put(rod(0.08, 1, 0.6, -5.7, s * 1.1, 'z'), STEEL, 'steel'); }
  g.add(new T.Mesh(merge(l), gear())); return g;
}

const badge = () => { const t = canvas(256, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { c.beginPath(); const y = 34 + i * 26; c.moveTo(78, y + 26); c.lineTo(128, y); c.lineTo(178, y + 26); c.lineTo(178, y + 40); c.lineTo(128, y + 14); c.lineTo(78, y + 40); c.fill(); } c.font = `62px ${FONT}`; c.fillText('GRID', 128, 160); c.fillText('BLOCKED', 128, 214, 220); }, false); t.anisotropy = 4; return t; };
export const gear = () => lit({ vertexColors: true }, { key: 'gear', uniforms: { uBadge: { value: badge() } }, vs: 'attribute vec4 lay; varying vec4 vLay; varying vec3 vOwn;', v: [['begin_vertex', 'vec3 transformed = position; vLay = lay; vOwn = normal;']], fs: 'varying vec4 vLay; varying vec3 vOwn; uniform sampler2D uBadge, uStone; float gR = .5, gM = 0., gH = 0.;', f: [['color_fragment', `#include <color_fragment>
  { int k = int(vLay.z + .5); vec2 p = vLay.xy; vec4 n1 = texture2D(uNoise, p * 1.3 + vColor.rg), n2 = texture2D(uNoise, p * vec2(5., 4.) + .3); vec3 scuff = texture2D(uStone, p * .8 + .4).rgb - .5; float near = clamp(1.3 - 1. / gl_FragCoord.w / 14., 0., 1.), side = smoothstep(.75, .55, abs(vOwn.y));
    if (k == 1 || k == 2) { // stitched vinyl over foam: seams, stitches, creases that run away from the seams, scuffs
      float top = vLay.w - abs(p.y), s1 = abs(top - .11); float seam = s1, line = smoothstep(.007, .002, seam) * side; float st = smoothstep(.0035, .001, abs(s1 - .016)) * step(.45, fract(p.x * 55.)) * side * near;
      float crease = (n1.r - .5) * .009 + (texture2D(uNoise, p * vec2(2.6, .9) + .7).r - .5) * .007 * smoothstep(.4, .03, top); gH = crease - line * .006 + smoothstep(.03, .0, s1) * .003;
      if (k == 2) { vec2 q = vec2(p.x, p.y - vLay.w * .1) / .42 + .5; if (abs(vOwn.z) > .5 && vOwn.z < 0.) q.x = 1. - q.x; float in_ = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.); float b = in_ * smoothstep(.35, .6, texture2D(uBadge, q).r) * side * smoothstep(-.22, -.1, scuff.r + (n2.r - .5) * .12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .86, .82), b); }
      diffuseColor.rgb *= (1. - .7 * line) * (.94 + .12 * n1.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), st * .6); gR = .36 + .22 * n2.g; }
    if (k == 3) { diffuseColor.rgb *= .85 + .5 * scuff.r + .2 * n1.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .09, .04), .55 * smoothstep(.62, .78, n1.r)); gR = .3 + .4 * smoothstep(.6, .75, n1.r); gM = .85 - .7 * smoothstep(.62, .78, n1.r); }
    if (k == 4) { float brush = texture2D(uNoise, vec2(p.x * .7, vOwn.y + p.y * 9.)).a; diffuseColor.rgb *= .82 + .22 * brush + .4 * scuff.r; gR = .3 + .18 * brush; gM = .8; }
    if (k == 5) { diffuseColor.rgb *= .8 + .35 * n1.g + .5 * scuff.r; gR = .62; gH = (n2.a - .5) * .0006; }
    if (k == 6) { diffuseColor.rgb *= .92 + .14 * n1.g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42), .3 * smoothstep(.3, .42, scuff.g + scuff.r) * near); gR = .3 + .5 * max(0., scuff.r); gH = (n1.r - .5) * .002; }
    if (k == 0) { float chip = smoothstep(.76, .82, n1.r + scuff.r * .3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .33, .32), chip); gR = .36 + .3 * chip; gM = .6 * chip; }
    vec4 d = texture2D(uNoise, vAir.xz * .6 + vAir.y * .8); float low = smoothstep(.34, .0, vAir.y), mud = low * smoothstep(.35, .7, d.r + .25 * low); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .09, .045), .62 * mud); gR = mix(mix(gR, .85, mud), gR * .45, uWet); gM *= 1. - mud; diffuseColor.rgb *= 1. - .2 * uWet; }`],
  ['normal_fragment_maps', `{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), far = clamp(1.4 - 1. / gl_FragCoord.w / 22., 0., 1.); normal = normalize(abs(det) * normal - sign(det) * far * (dFdx(gH) * r1 + dFdy(gH) * r2) * 2.2); }`],
  ['roughnessmap_fragment', 'float roughnessFactor = gR;'], ['metalnessmap_fragment', 'float metalnessFactor = gM;']] });
