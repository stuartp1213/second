// The ground: pitch, stands, crowd, floodlights, screens and all.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { HALF_W, GOAL, YD, BANDS } from './world.js';
import { HERO, KITS } from './looks.js';
import { AIR, lit, matte, flat, sheer, canvas } from './materials.js';
import { buildCrowd, HYPE, HOME } from './crowd.js';
import { TOWN, buildTown, plant, woods, dice } from './town.js';
import { gear, dress, airship } from './gear.js';
import { paintTurf, TURF, grass, TILE } from './turf.js';

export const css = (h) => '#' + h.toString(16).padStart(6, '0'), FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
export const box = (x, y, z, px = 0, py = 0, pz = 0) => new T.BoxGeometry(x, y, z).translate(px, py, pz);
export const cyl = (a, b, h, y = 0, n = 18) => new T.CylinderGeometry(a, b, h, n).translate(0, y, 0);
export const cap = (r, l, sx = 1, sz = 1) => new T.CapsuleGeometry(r, l, 5, 14).scale(sx, 1, sz);
export const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 18, 12).scale(x, y, z);
export const merge = (l) => mergeGeometries(l.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color', 'lay'].includes(k)) n.deleteAttribute(k); return n; }));
export const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = hex.isColor ? hex : new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); return n; };
export { HYPE };
export { MIRROR, FEET } from './turf.js';
const D = HALF_W + 7, MID = -GOAL / 2, WD = HALF_W * 2 + 3, C = new T.Color(), M = new T.Matrix4(), V = new T.Vector3();

const SLOGANS = [['GRIDBLOCKED', 0xff4a14], ['RUN IT BACK', 0x5424d8], ['KEEP YOUR FEET', 0x0098a8], ['NO WHISTLE', 0xff1c5c], ['STAY LOW', 0x1c52e0], ['100 YARDS', 0xffb000]];
const ledStrip = (list) => canvas(2048, 64, (c, w, h) => { list.forEach(([s, col], i) => { const x = i * w / 6; c.fillStyle = css(col); c.fillRect(x, 0, w / 6 + 1, h); c.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + k * 14, 0); c.lineTo(x + k * 14 + 7, 0); c.lineTo(x + k * 14 + 27, h / 2); c.lineTo(x + k * 14 + 7, h); c.lineTo(x + k * 14, h); c.lineTo(x + k * 14 + 20, h / 2); c.fill(); } c.fillStyle = '#fff'; c.font = `44px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x + w / 12 + 24, h / 2 + 3, w / 6 - 100); }); });

// Four kinds of ground.
//  town   low bleachers, a fence, trees and somebody's house     bowl   one deck with a roof along the back
//  dome   closed all the way round, under a lid                  arena  two decks, closed all the way round
const VENUES = { town: {}, bowl: { deck: true }, dome: { deck: true, closed: true, lid: true }, arena: { deck: true, closed: true, upper: true } };

export function buildStadium(L, q, venue = 'bowl', colours = {}) {
  const W = VENUES[venue] || VENUES.bowl, home = colours.home || [HERO.jersey, HERO.trim], away = colours.away || [KITS.violet.jersey, KITS.violet.trim], town = venue === 'town';
  const g = new T.Group(), out = { g }, night = L.night || L.storm, add = (geo, mat, x = 0, y = 0, z = 0, mirror = false) => { if (geo.isObject3D) { g.add(geo); return geo; } const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (mirror) m.layers.enable(1); g.add(m); return m; };
  // pitch
  const map = paintTurf(L, q.big, venue), turf = add(new T.PlaneGeometry(WD, 124 * YD).rotateX(-Math.PI / 2), lit({ map }, { ...TURF, key: 'turf' + (L.weather === 'snow' ? 's' : '') }), 0, 0, MID); if (L.weather === 'snow') turf.material.defines.SNOWY = ''; turf.renderOrder = 4; /* after everything that stands on it, so that nothing hidden is worked out */ turf.receiveShadow = true; turf.renderOrder = 4;
  if (q.grass) { out.grass = grass(L, map, L.weather === 'snow' ? q.grass * 0.22 | 0 : q.grass); g.add(out.grass); }
  // the surround has a hole where the pitch goes, so it can never show through
  const hw = WD / 2 - 0.05, hl = 62 * YD - 0.05, strip = (x0, x1, z0, z1) => new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const ap = add(merge([strip(-200, -hw, -250, 250), strip(hw, 200, -250, 250), strip(-hw, hw, -250, -hl), strip(-hw, hw, hl, 250)]), lit({ color: L.apron, roughness: 0.9 }, { key: 'apron', fs: 'float gR = .9;', f: [['color_fragment', 'float s = texture2D(uNoise, vAir.xz * 2.7).a, l = texture2D(uNoise, vAir.xz * .06).r; diffuseColor.rgb *= (.75 + .3 * s) * (.8 + .4 * l) * (1. - .35 * uWet); float lane = smoothstep(.06, .03, abs(fract((abs(vAir.x) - 16.4) / 1.22) - .5) * 1.22 - .0) * step(16.6, abs(vAir.x)) * step(abs(vAir.x), 20.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), lane * .6); gR = mix(.9, .28 + .4 * l, uWet);'], ['roughnessmap_fragment', 'float roughnessFactor = gR;']] }), 0, -0.03, MID); ap.receiveShadow = true;

  // stands. Each side is built along x, facing -z, then put in its place. Every piece knows how far along and how high up it is, and what it is made of.
  const seats = new T.Color(L.seats), wall = new T.Color(0x8f9096).lerp(seats, 0.14).multiplyScalar(0.8), solid = [], people = [], lines = [], glass = [], RUN = 1.12, RISE = 0.8, tiers = 11, SPACE = q.space, TOP = tiers * RISE, BAY = 14.6;
  const MADE = { paint: 0, stone: 1, seat: 2, sheet: 3, wall: 4, metal: 5, dark: 6 }, steel = new T.Color(0x9aa4b2), dark = new T.Color(0x07080c);
  const piece = (geo, col, made, place = (o) => o) => { const n = tint(geo, col), p = n.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = MADE[made]; } n.setAttribute('lay', new T.BufferAttribute(a, 3)); solid.push(place(n)); };
  const spot = (place) => { const b = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]), 3)); place(b); const a = b.attributes.position, v = [0, 1, 2].map((i) => new T.Vector3().fromBufferAttribute(a, i)); return { o: v[0], x: v[1].sub(v[0]), z: v[2].sub(v[0]) }; };
  // o: tiers, rise per tier, height and set-back of the first, how much longer each row is than the one in front, how full, how far up the roof
  const bank_ = (id, len, place, { tiers: n = tiers, rise = RISE, run = RUN, y0 = 0, z0 = 0, grow = 0, full = 0.93, roof = 5, bare = false } = {}) => {
    const at = spot(place), ry = Math.atan2(at.z.x, at.z.z), put = (geo, col, made) => piece(geo, col, made, place), gate = (x, t) => { const k = Math.round((x + 400 - BAY) / BAY), c = (k + 1) * BAY - 400; return !bare && k % 2 === 0 && t > 1 && t < 5 && Math.abs(x - c) < 1.55 && Math.abs(c) < len / 2 - 2; };
    const edges = []; for (let k = Math.ceil((400 - len / 2 - grow * n) / BAY); k * BAY - 400 < len / 2 + grow * n; k++) edges.push(k * BAY - 400);
    for (let t = 0; t < n; t++) {
      const l = len + grow * t, y = y0 + 0.9 + t * rise, z = z0 + t * run, cuts = [-l / 2, ...edges.filter((e) => Math.abs(e) < l / 2 - 0.4), l / 2];
      if (bare) { put(box(l, 0.07, 0.62, 0, y - 0.03, z - 0.1), steel, 'metal'); put(box(l, rise, 0.05, 0, y - rise / 2, z - run / 2), wall, 'sheet'); } else put(box(l, rise, run, 0, y - rise / 2, z), wall, 'stone');
      for (let k = 0; k < cuts.length - 1; k++) { // a block of seats from one gangway to the next
        const from = cuts[k] + (k ? 0.6 : 0.05), to = cuts[k + 1] - (k < cuts.length - 2 ? 0.6 : 0.05), g0 = gate(cuts[k] + 0.7, t) ? 1 : 0, g1 = gate(cuts[k + 1] - 0.7, t) ? 1 : 0, a = from + g0, b = to - g1, m = (a + b) / 2, w = b - a; if (w < 0.6) continue;
        if (bare) put(box(w, 0.07, 0.34, m, y + 0.48, z + 0.24), t % 2 ? seats : steel, 'metal'); else { put(box(w, 0.4, 0.07, m, y + 0.7, z + 0.42).rotateX(0), seats, 'seat'); put(box(w, 0.08, 0.4, m, y + 0.47, z + 0.2), seats, 'seat'); }
        if (k && !gate(cuts[k], t)) { const e = cuts[k]; if (!bare || t) { put(box(1.05, rise / 2, run / 2, e, y - rise * 0.75, z - run * 0.75), wall, 'stone'); for (const [q, v] of [[0, 0], [rise / 2, run / 2]]) put(box(1.05, 0.03, 0.07, e, y - rise / 2 + q - 0.0, z - run + 0.035 + v), 0xd8a820, 'paint'); } if (t % 2 && t < n - 1) { put(box(0.045, 0.95, 0.045, e, y + 0.47, z), steel, 'metal'); put(box(0.05, 0.05, run * 1.55, e, 0, 0).rotateX(-Math.atan2(rise, run)).translate(0, y + 1.0, z + 0.35), steel, 'metal'); } }
      }
      const m = Math.floor(l / SPACE); for (let i = 0; i < m; i++) {
        const x = -l / 2 + (i + 0.5) * l / m, h = Math.abs(Math.sin(i * 127.1 + t * 311.7 + len) * 43758.5453) % 1; if (h > full || Math.abs(((x + 400) % BAY) - BAY / 2) > BAY / 2 - 0.75 || gate(x, t)) continue; // gangways and the ways in
        V.copy(at.o).addScaledVector(at.x, x + (h * 7 % 1 - 0.5) * 0.12).addScaledVector(at.z, z + 0.2); people.push({ x: V.x, y: V.y + y + 0.54, z: V.z, ry, sec: id + Math.floor((x + 400) / BAY / 2), away: id === 'R' && x > 8 && x < 36, front: t === 0 });
      }
    }
    // the ways in from behind: a dark mouth with a concrete collar and its number over it
    if (!bare) for (const e of edges) if (gate(e, 3)) { const y = y0 + 0.9 + rise, z = z0 + run * 1.5, h = rise * 3 + 0.55; put(box(2.3, h, run * 4, e, y + h / 2, z + run * 2), dark, 'dark'); for (const s of [-1, 1]) put(box(0.28, h + 0.9, run * 3.1, e + s * 1.28, y + h / 2 + 0.2, z + run * 1.5), wall.clone().multiplyScalar(1.15), 'stone'); put(box(2.84, 0.5, 0.3, e, y + h + 0.1, z + 0.1), seats, 'paint'); put(box(1.5, 0.05, 0.05, e, y + h - 0.2, z - 0.02), new T.Color(5, 4.4, 3.4), 'paint'); }
    // a rail along the front
    if (!bare || y0) { const y = y0 + 0.9, z = z0 - run * 0.5 + 0.06; put(box(len, 0.06, 0.06, 0, y + 0.95, z), steel, 'metal'); put(box(len, 0.035, 0.035, 0, y + 0.5, z), steel, 'metal'); for (let x = -len / 2 + 0.1; x <= len / 2; x += 2.44) put(box(0.05, 0.95, 0.05, x, y + 0.47, z), steel, 'metal'); }
    const deep = z0 + n * run, top = y0 + n * rise, L_ = len + grow * n;
    if (bare) { for (let x = -len / 2; x <= len / 2; x += 4) for (const z of [0.3, 0.6, 1]) put(box(0.08, top * z + 0.4, 0.08, x, (top * z + 0.4) / 2, (n - 1) * run * z), steel, 'metal'); for (let y = 0.5; y < 1.7; y += 0.5) put(box(len, 0.05, 0.05, 0, top + y, deep - 0.6), steel, 'metal'); for (const e of [-1, 1]) { put(box(0.05, 0.05, Math.hypot(deep, top), 0, 0, 0).rotateX(-Math.atan2(rise, run)).translate(e * len / 2, top / 2 + 1.7, deep / 2 - 0.4), steel, 'metal'); for (let t = 0; t < n; t += 2) put(box(0.05, 1.3, 0.05, e * len / 2, 0.9 + t * rise + 0.65, t * run), steel, 'metal'); } return; }
    put(box(L_ + 2, top + roof, 0.5, 0, (top + roof) / 2, deep + 0.2), wall, 'wall'); if (!roof) return;
    const Y = top + roof, front = deep - 7.9; put(box(L_ + 2, 0.16, 8.5, 0, Y + 0.1, deep - 3.6), wall.clone().multiplyScalar(0.75), 'sheet'); put(box(L_ + 2, 1.0, 0.22, 0, Y - 0.12, front), seats, 'paint'); put(box(L_ + 2, 0.12, 0.34, 0, Y - 0.62, front), 0xf0f0f0, 'paint');
    for (let i = -Math.floor(len / 21); i <= len / 21; i++) { const x = i * 10.5; put(box(0.3, roof + 0.2, 0.42, x, top + roof / 2, deep - 0.7), steel, 'metal'); put(box(0.16, 0.34, 8, x, Y - 0.16, deep - 3.8), steel, 'metal'); if (roof > 3) put(box(0.12, 0.16, 6.2, 0, 0, 0).rotateX(0.42).translate(x, Y - 1.5, deep - 3.6), steel, 'metal'); } // columns, beams and the struts that hold the roof up
    for (let z = front + 1.6; z < deep - 1; z += 1.9) put(box(L_, 0.1, 0.1, 0, Y - 0.04, z), steel, 'metal');
    lines.push(place(box(L_, 0.1, 0.16, 0, Y - 0.42, deep - 7.2)));
  };
  const left = (o) => o.rotateY(-Math.PI / 2).translate(-D, 0, MID), right = (o) => o.rotateY(Math.PI / 2).translate(D, 0, MID), endFar = (o) => o.rotateY(Math.PI).translate(0, 0, -GOAL - 24), endNear = (o) => o.translate(0, 0, 24);
  if (town) { const o = { tiers: 8, rise: 0.6, run: 0.92, roof: 0, bare: true, full: 0.9 }; for (const [k, f] of [['L', left], ['R', right]]) { bank_(k + 'a', 38, (b) => f(b.translate(-24, 0, 1.6)), o); bank_(k + 'b', 38, (b) => f(b.translate(24, 0, 1.6)), o); } for (const p of people) p.away = p.sec.startsWith('Rb'); }
  else {
    const c = W.closed, grow = c ? RUN * 2 : 0, sides = c ? 139.4 : 118, ends = c ? 41.4 : 44, o = { grow, roof: W.upper ? 0.4 : W.lid ? 1 : 5, full: W.upper ? 0.98 : 0.93 }; bank_('L', sides, left, o); bank_('R', sides, right, o); bank_('F', ends, endFar, o); bank_('N', ends, endNear, o);
    if (W.upper) { const z0 = tiers * RUN - 3.4, u = { tiers: 8, rise: 1.05, y0: TOP + 3.2, z0, grow, roof: 4.6, full: q.upper }; for (const [k, l, f] of [['UL', sides, left], ['UR', sides, right], ['UF', ends, endFar], ['UN', ends, endNear]]) { bank_(k, l + z0 * 2, f, u); piece(box(l + z0 * 2 - 2, 1.7, 0.4, 0, TOP + 3.2, z0 - 0.95), wall, 'stone', f); } }
  }
  // concrete with stains and joints, plastic seats, ribbed sheet, a back wall with lit doorways, painted steel
  const stand = add(merge(solid), matte({ vertexColors: true, roughness: 0.8 }, { key: 'stand' + (night ? 'n' : ''), vs: 'attribute vec3 lay; varying vec3 vLay;', v: [['begin_vertex', 'vec3 transformed = position; vLay = lay;']], fs: 'varying vec3 vLay; uniform sampler2D uStone; float gR = .8, gM = 0.; vec3 gLit = vec3(0.);', f: [['color_fragment', `#include <color_fragment>
    { int k = int(vLay.z + .5); vec3 fn = abs(normalize(cross(dFdx(vAir), dFdy(vAir)))); vec2 p = fn.y > .6 ? vAir.xz : vec2(vLay.x, vAir.y); vec3 st = texture2D(uStone, p * .23).rgb - .5, big = texture2D(uStone, p * vec2(.061, .037) + .2).rgb - .5; float far = clamp(1.4 - 1. / gl_FragCoord.w / 60., 0., 1.);
      if (k == 1 || k == 4) { float joint = smoothstep(.02, .005, abs(fract(vLay.x / 4.8667) - .5) * 4.8667) * far; diffuseColor.rgb *= 1. + .55 * st.r + .7 * big.g + .16 * st.b * far; diffuseColor.rgb *= 1. - .45 * joint; if (fn.y < .6) diffuseColor.rgb *= .82; }
      if (k == 4) { float bay = abs(fract(vLay.x / 7.3) - .5) * 7.3, door = smoothstep(.02, .0, max(bay - 1.1, abs(vLay.y - ${(TOP + 2.2).toFixed(2)}) - 1.1)), band = step(abs(vLay.y - ${(TOP + 3.9).toFixed(2)}), .16); diffuseColor.rgb = mix(diffuseColor.rgb * .8, vec3(${[seats.r, seats.g, seats.b].map((v) => v.toFixed(3)).join(', ')}), band); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03), door); gLit += door * vec3(1., .72, .42) * ${night ? '1.1' : '.34'} * (.5 + .5 * smoothstep(1.1, -1.1, vLay.y - ${(TOP + 2.2).toFixed(2)})); }
      if (k == 2) { float w = vLay.x / .5, u = abs(fract(w) - .5), id = fract(sin(floor(w) * 91.7 + floor(vLay.y * 3.) * 37.1) * 4375.5); diffuseColor.rgb *= mix(.93, mix(1.08, .22, smoothstep(.4, .47, u)) * (1. - .25 * smoothstep(.12, .0, u)), far) * (.86 + .24 * id) * (1. + .25 * big.g); gR = .42; }
      if (k == 3) { float rib = sin(vLay.x * 18.); diffuseColor.rgb *= mix(1., .86 + .2 * rib, far) * (1. + .5 * big.g); gR = .5; gM = .3; }
      if (k == 5) { diffuseColor.rgb *= 1. + .3 * st.g; gR = .62; gM = .15; } if (k == 0) gR = .5; gR = mix(gR, gR * .55, uWet); if (k == 1 || k == 4) diffuseColor.rgb *= 1. - .25 * uWet; }`], ['roughnessmap_fragment', 'float roughnessFactor = gR;'], ['metalnessmap_fragment', 'float metalnessFactor = gM;'], ['emissivemap_fragment', 'totalEmissiveRadiance += gLit + max(vColor.rgb - 1., 0.);']] }), 0, 0, 0, true); stand.receiveShadow = false;
  if (lines.length) { const lineM = flat({}, { key: 'plain' }); lineM.color.setRGB(1, 0.95, 0.85).multiplyScalar(night ? 5 : 1.2); add(merge(lines), lineM, 0, 0, 0, true); } // strip lights under the roof edge
  if (town) people.push(...TOWN.fence(HALF_W));
  // both squads watching from the touchline
  const squad = []; for (let i = 0; i < 26; i++) for (const sd of [-1, 1]) if (i % 7) squad.push({ x: sd * (HALF_W + 3.7 + (i * 7 % 3) * 0.45), y: 0.5, z: -14 - i * 2.5, away: sd > 0, pro: true });
  out.crowd = buildCrowd(people, squad, { home, away, night: !!L.night, q }); g.add(out.crowd); out.people = people.length;
  const feet = new T.InstancedMesh(new T.PlaneGeometry(1.1, 0.8).rotateX(-Math.PI / 2), sheer({ color: 0, map: canvas(32, 32, (c) => { const r = c.createRadialGradient(16, 16, 1, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); }) }, { key: 'feet' }), squad.length); squad.forEach((s, i) => feet.setMatrixAt(i, M.makeTranslation(s.x, 0.02, s.z))); feet.frustumCulled = false; feet.renderOrder = 6; g.add(feet);

  // illuminated boards round the pitch
  const led = ledStrip(town ? TOWN.signs : SLOGANS); if (!town) out.led = led; led.wrapS = T.RepeatWrapping; led.anisotropy = 4; const boards = [], board = (len, x, z, ry) => { const p = new T.PlaneGeometry(len, 0.92); const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 34); boards.push(p.rotateY(ry).translate(x, 0.5, z)); }; board(120, -D + 1.3, MID, Math.PI / 2); board(120, D - 1.3, MID, -Math.PI / 2); board(43, 0, -GOAL - 21, 0); board(43, 0, 21, Math.PI);
  if (W.upper) { const n = tiers * RUN - 3.4, y = TOP + 3.2, rib = (l, x, z, ry) => { const p = new T.PlaneGeometry(l, 1.25), uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * l / 46); boards.push(p.rotateY(ry).translate(x, y, z)); }; rib(160, -D - n + 1.2, MID, Math.PI / 2); rib(160, D + n - 1.2, MID, -Math.PI / 2); rib(60, 0, -GOAL - 24 - n + 1.2, 0); rib(60, 0, 24 + n - 1.2, Math.PI); } // a ribbon of light between the decks
  const lm = flat({ map: led }, { key: 'led' }); lm.color.setScalar(town ? (night ? 0.5 : 0.85) : night ? 2.3 : L.weather === 'snow' ? 1.1 : 1.25); add(mergeGeometries(boards), lm, 0, 0, 0, true); const kerb = []; for (const s of [-1, 1]) kerb.push(box(0.3, 1.04, 120, s * (D - 1.12), 0.5, MID)); kerb.push(box(43, 1.04, 0.3, 0, 0.5, -GOAL - 21.18), box(43, 1.04, 0.3, 0, 0.5, 21.18)); add(merge(kerb), lit({ color: 0x20222c, roughness: 0.6 }));
  // sideline: marker pads every five yards, feather flags every ten
  const bits = [], set = [], bc = [0xc8182f, 0xe8a010, 0x0d8797, 0xe04a10, 0x3a2a9a];
  for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) { const x = s * (HALF_W + 1.7), z = -i * 5 * YD; set.push(['marker', x, 0.25, z, i]); if (i % 2) bits.push(tint(cyl(0.022, 0.03, 3.3, 1.65, 8).translate(x + s * 0.9, 0, z), 0x9098a8), tint(new T.PlaneGeometry(0.75, 2.2, 3, 3).translate(x + s * 1.3, 2.2, z), bc[(i + (s > 0 ? 1 : 3)) % 5])); }
  const bt = add(merge(bits), lit({ vertexColors: true, roughness: 0.55, side: T.DoubleSide }, { key: 'bits', v: [['begin_vertex', 'vec3 transformed = position; if (position.y > 1. && position.y < 3.3) transformed.z += sin(uTime * 4. + position.x * 5. + position.y * 2.) * .09 * (abs(position.x) - 15.4);']], vs: 'uniform float uTime;' })); bt.castShadow = true;
  // goal posts, pylons
  set.push(['goal', 0, 0, -GOAL - 14]); for (const z of [0, -GOAL]) for (const s of [-1, 1]) set.push(['pylon', s * HALF_W, 0.25, z]); add(dress(set), gear(), 0, 0, 0, true).castShadow = true;

  // floodlights: lattice masts, banks of lamps, and the beams they throw
  const masts = [], lamps = [], beams = [], glows = [], bank = canvas(128, 80, (c) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, 128, 80); for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const r = c.createRadialGradient(12 + x * 21, 11 + y * 19, 1, 12 + x * 21, 11 + y * 19, 9.5); r.addColorStop(0, '#fff'); r.addColorStop(0.65, '#fff'); r.addColorStop(1, '#223'); c.fillStyle = r; c.beginPath(); c.arc(12 + x * 21, 11 + y * 19, 9.5, 0, 7); c.fill(); } });
  for (const s of [-1, 1]) for (const z of town ? [-18, -74] : W.lid ? [6, -22, -50, -78, -104] : W.upper ? [-4, -46, -88] : [-10, -50, -90]) {
    if (town || W.closed) { // on a wooden pole, or slung from the roof
      const x = town ? s * (D + 12) : W.lid ? s * 24 : s * (D + tiers * RUN - 1), y = town ? 15.5 : W.lid ? 23 : 30.5, p = new T.Object3D(); if (town) masts.push(cyl(0.16, 0.24, 17, 8.5, 8).translate(x, 0, z)); p.position.set(x, y, z); p.lookAt(W.lid ? s * 6 : s * 2, 0, z - 4); p.updateMatrix(); const k = town ? 0.62 : 1; lamps.push(new T.PlaneGeometry(6.4 * k, 4 * k).translate(0, 0, 0.32).applyMatrix4(p.matrix)); masts.push(box(6.8 * k, 4.4 * k, 0.5).applyMatrix4(p.matrix)); glows.push(p.position.clone()); beams.push(new T.CylinderGeometry(2.4 * k, 11 * k, 34 * k, 24, 1, true).translate(0, -17 * k, 0).rotateX(-Math.PI / 2).applyMatrix4(p.matrix)); continue;
    }
    const x = s * (D + 16.5); for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) masts.push(cyl(0.09, 0.14, 25, 12.5, 6).translate(x + a, 0, z + b)); for (let k = 0; k < 10; k++) masts.push(box(0.07, 0.07, 2.7).rotateX(0.95 * (k % 2 ? 1 : -1)).translate(x - s * 0.8, 1.6 + k * 2.4, z), box(1.6, 0.07, 0.07, x, 2.6 + k * 2.4, z + 0.8));
    const p = new T.Object3D(); p.position.set(x - s * 1, 25.6, z); p.lookAt(s * 2, 0, z - 4); p.updateMatrix(); lamps.push(new T.PlaneGeometry(6.4, 4).translate(0, 0, 0.32).applyMatrix4(p.matrix)); masts.push(box(6.8, 4.4, 0.5).applyMatrix4(p.matrix)); glows.push(p.position.clone());
    const cone = new T.CylinderGeometry(2.4, 11, 34, 24, 1, true).translate(0, -17, 0).rotateX(-Math.PI / 2); beams.push(cone.applyMatrix4(p.matrix));
  }
  add(merge(masts), lit({ color: 0x59607a, roughness: 0.4, metalness: 0.7 }), 0, 0, 0, true); const bankM = flat({ map: bank }, { key: 'lamp' }); bankM.color.set(L.sun).multiplyScalar(L.lamp); add(mergeGeometries(lamps), bankM, 0, 0, 0, true);
  if (L.beams) {
    const glow = canvas(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 1, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(230,238,255,.45)'); r.addColorStop(0.4, 'rgba(170,190,255,.1)'); r.addColorStop(1, 'rgba(120,140,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }), sm = new T.SpriteMaterial({ map: glow, color: L.sun, depthWrite: false, fog: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    for (const p of glows) { const sp = new T.Sprite(sm); sp.scale.setScalar(24); sp.position.copy(p); sp.position.x *= 0.985; sp.layers.enable(1); sp.renderOrder = 12; g.add(sp); }
    const bm = sheer({ color: L.sun, side: T.DoubleSide, opacity: L.beams * 0.17 }, { key: 'beam', end: 'raw', vs: 'varying vec3 vN; varying float vH;', fs: 'varying vec3 vN; varying float vH;', v: [['begin_vertex', 'vec3 transformed = position; vN = normal; vH = uv.y;']], f: [['opaque_fragment', '#include <opaque_fragment>\nvec3 vw = normalize(vAir - cameraPosition); float e = abs(dot(normalize(vN), vw)), sm = texture2D(uNoise, vec2(vAir.x + vAir.z, vAir.y) * .035 + uTime * vec2(.012, .006)).r; gl_FragColor.a *= pow(max(e, 1e-4), 2.4) * pow(clamp(vH, 1e-4, 1.), 1.7) * (.35 + 1.1 * sm) * (1. + 2. * uFlash) * smoothstep(2., 14., distance(vAir, cameraPosition)); gl_FragColor.rgb *= 2.;']] }, true); const b = add(mergeGeometries(beams), bm); b.renderOrder = 11; b.frustumCulled = false;
  }
  // the big screen
  const scr = out.scr = canvas(512, 192, () => {}); out.screen = (a, b) => { const c = scr.image.getContext('2d'); c.fillStyle = '#0b0820'; c.fillRect(0, 0, 512, 192); const r = c.createLinearGradient(0, 0, 512, 192); r.addColorStop(0, css(L.seats)); r.addColorStop(1, '#0b0820'); c.fillStyle = r; c.fillRect(8, 8, 496, 176); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `${b ? 84 : 104}px ${FONT}`; c.fillText(a, 256, b ? 78 : 102, 470); if (b) { c.fillStyle = '#ffd040'; c.font = `46px ${FONT}`; c.fillText(b, 256, 148, 470); } scr.needsUpdate = true; }; out.screen('GRIDBLOCKED');
  const sm = flat({ map: scr }, { key: 'led' }); sm.color.setScalar(night ? 2.4 : 1.4); const [sz, sy, sk_] = town ? [-GOAL - 23, 7.4, 0.42] : W.lid ? [-GOAL - 6, 19.5, 0.95] : W.upper ? [-GOAL - 24 - tiers * RUN - 9.5, 33, 1.5] : [-GOAL - 24 - tiers * RUN - 1.2, 19.4, 1]; add(new T.PlaneGeometry(20 * sk_, 7.5 * sk_), sm, 0, sy, sz + 0.55, true); add(merge([box(21 * sk_, 8.5 * sk_, 0.9, 0, sy, sz), ...[-7, 7].map((x) => (W.lid ? box(0.12, 14, 0.12, x, sy + 11, sz) : box(0.6 * Math.max(0.6, sk_), sy, 0.6, x * sk_, sy / 2 - 0.6, sz - 0.4)))]), lit({ color: 0x1c1f2c, roughness: 0.5, metalness: 0.4 }));
  if (town) buildTown(add, L, night); else if (!W.closed) plant(add, woods(dice(9), 105, 230), L);
  // the lid: ribs, panels that let a little light through, and a ring of lamps
  if (W.lid) { const a = 50, b = 102, y0 = 14, h = 21, lid = new T.SphereGeometry(1, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(a, h, b).translate(0, y0, 0), skirt = new T.CylinderGeometry(1, 1, y0, 48, 1, true).scale(a, 1, b).translate(0, y0 / 2, 0);
    add(mergeGeometries([lid, skirt]), flat({ side: T.BackSide }, { key: 'lid', f: [['color_fragment', `vec3 q = vec3(vAir.x / ${a}., (vAir.y - ${y0}.) / ${h}., (vAir.z - (${MID.toFixed(2)})) / ${b}.); float an = atan(q.x, q.z) / 6.28319, up = clamp(q.y, 0., 1.), rib = smoothstep(.40, .47, abs(fract(an * 28.) - .5)) * step(.001, up), hoop = smoothstep(.41, .47, abs(fract(up * 6.) - .5)); vec3 panel = mix(vec3(.05, .16, .24), vec3(.16, .42, .5), smoothstep(.0, 1., up)) * (.75 + .5 * texture2D(uNoise, vec2(an * 7., up * 2.)).r); panel = mix(panel, vec3(.55, .85, 1.) * 1.1, smoothstep(.93, .95, up)); diffuseColor.rgb = mix(panel, vec3(.02, .03, .05), max(rib, hoop) * .85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .028, .045) * (1. + vAir.y * .08), step(up, .0005)); diffuseColor.rgb += vec3(1.8, 2.1, 2.4) * smoothstep(.012, .004, abs(up - .035)) * step(.2, abs(fract(an * 56.) - .5));`]] }), 0, 0, MID, true).frustumCulled = false; }
  if (town || W.lid) return out;
  // a blimp, because every big game needs one
  const bl = out.blimp = airship(night); bl.position.set(-40, 44, -170); g.add(bl);
  return out;
}
export const follow = (s, x, z, fx, fz) => { for (const e of s.crowd.userData.rims || []) { const c = e.boundingSphere.center; e.visible = Math.hypot(c.x - x, c.z - z) - e.boundingSphere.radius < 38; } // soft edges only on people big enough to have edges
  if (s.grass) s.grass.userData.at.value.set(x + fx * TILE * 0.42, 0, z + fz * TILE * 0.42); if (s.led) s.led.offset.x = (AIR.uTime.value * 0.018) % 1; };
