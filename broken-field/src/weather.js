// Rain, snow, confetti, drifting motes and lightning. Every drop is moved by
// the graphics chip: the flakes live in a box that travels with the camera.
import * as T from '../vendor/three.module.min.js';
import { AIR, AIR_GLSL } from './materials.js';

const BOX = { rain: [22, 11, 26], snow: [22, 9, 24], confetti: [26, 12, 30], motes: [18, 6, 20] };
const FALL = { rain: [1.6, -15, 2.2], snow: [0.8, -1.5, 0.7], confetti: [0.4, -1.4, 0.2], motes: [0.22, 0.03, 0.12] };
const VS = {
  rain: 'vec3 ax = normalize(uSeen), sd = normalize(cross(ax, w - cameraPosition)); w += ax * position.y * (.34 + .3 * seed.w) + sd * position.x * .0085; vA = (.2 + .22 * seed.w) * smoothstep(.6, 2.5, d);',
  snow: 'w += vec3(sin(uTime * 1.3 + seed.w * 40.), 0., cos(uTime * 1.1 + seed.w * 31.)) * .22; float s = .012 + .026 * seed.w * seed.w; w += (R * position.x + U * position.y) * s * 2.; w -= normalize(uSeen) * position.y * s * min(2.5, .12 * length(uSeen)); vA = .9 * smoothstep(.4, 1.4, d);',
  confetti: 'float a = uTime * (2. + 3. * seed.w) + seed.x * 40., b = uTime * 1.7 + seed.y * 30.; vec3 e = vec3(cos(a), sin(a) * .5, sin(a)), g = normalize(vec3(sin(b), cos(b), .4)); w += (e * position.x * .055 + g * position.y * .09); vL = .35 + .9 * abs(dot(normalize(cross(e, g)), uAirDir)) + 3. * pow(abs(dot(normalize(cross(e, g)), normalize(uAirDir - normalize(w - cameraPosition)))), 24.); vA = smoothstep(.5, 1.6, d);',
  motes: 'w += vec3(sin(uTime * .7 + seed.w * 40.), sin(uTime * .9 + seed.x * 20.) * .6, cos(uTime * .6 + seed.w * 31.)) * .3; float s = .006 + .012 * seed.w; w += (R * position.x + U * position.y) * s * 2.; vA = (.35 + .65 * sin(uTime * 2. + seed.x * 50.)) * smoothstep(.5, 2., d);',
};
const FS = {
  rain: 'float a = vA * (1. - abs(vQ.x) * 1.4) * smoothstep(1., .3, abs(vQ.y * 2.)); vec3 c = (uAirCol * 1.3 + .12) * (1. + 4. * uFlash);',
  snow: 'float a = vA * smoothstep(.5, .12, length(vQ)); vec3 c = uAirCol * .55 + uLight * .42;',
  confetti: 'float a = step(.02, vA) * vA; vec3 c = (vT < .25 ? vec3(1., .55, .02) : vT < .5 ? vec3(1., .06, .28) : vT < .75 ? vec3(.02, .7, .58) : vec3(.95)) * vL;',
  motes: 'float a = vA * smoothstep(.5, .0, length(vQ)); vec3 v = normalize(vW - cameraPosition); vec3 c = uLight * (.18 + 1.2 * pow(max(0., dot(v, uAirDir)), 4.));',
};

export class Weather {
  constructor(L, group, amount = 1, calm = false) {
    this.kind = L.weather; this.L = L; this.storm = L.storm && !calm; this.next = 3; this.drift = new T.Vector3(); this.seen = { value: new T.Vector3(0, -1, 0) }; this.at = { value: new T.Vector3() }; AIR.uFlash.value = 0; this.t = 9; this.dark = 0; if (!this.kind) return;
    const kind = this.kind, n = Math.round({ rain: 2600, snow: 2400, confetti: 520, motes: 260 }[kind] * amount), box = BOX[kind], seeds = Float32Array.from({ length: n * 4 }, () => Math.random()), u = this.u = { ...AIR, uBox: { value: new T.Vector3(...box) }, uDrift: { value: this.drift }, uAt: this.at, uSeen: this.seen, uLight: { value: new T.Vector3().setFromColor(new T.Color(L.sun)).multiplyScalar(L.sunI / 3) } };
    const quad = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const glsl = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: kind === 'motes' ? T.OneFactor : T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
    const g = quad(); g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4)); g.instanceCount = n;
    this.m = new T.Mesh(g, new T.ShaderMaterial({ ...glsl, uniforms: u, vertexShader: `attribute vec4 seed; uniform vec3 uBox, uDrift, uAt, uSeen, uAirDir; uniform float uTime; varying vec2 vQ; varying float vA, vL, vT; varying vec3 vW; void main() { vec3 w = mod(seed.xyz * uBox + uDrift - uAt, uBox) - uBox * .5 + uAt; float d = distance(w, cameraPosition); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vQ = position.xy; vT = seed.z; vL = 1.; ${VS[kind]} vec3 rim = abs(w - uAt) / uBox; vA *= smoothstep(.5, .4, max(rim.x, rim.z)) * step(0., w.y); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, fragmentShader: `varying vec2 vQ; varying float vA, vL, vT; varying vec3 vW; uniform vec3 uLight; ${AIR_GLSL} void main() { ${FS[kind]} if (a < .004) discard; gl_FragColor = vec4(c, a); }` })); this.m.frustumCulled = false; this.m.renderOrder = 20; group.add(this.m);
    if (kind === 'rain') { // rings where the drops land
      const s = quad(), k = Math.round(420 * amount); s.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: k * 4 }, () => Math.random()), 4)); s.instanceCount = k;
      const r = new T.Mesh(s, new T.ShaderMaterial({ ...glsl, uniforms: u, vertexShader: 'attribute vec4 seed; uniform vec3 uAt; uniform float uTime; varying vec2 vQ; varying float vA; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } void main() { float t = uTime * (1.7 + seed.z) + seed.w * 9., k = floor(t), f = fract(t); vec2 b = vec2(15., 17.), p = vec2(h(seed.xy + k * .13), h(seed.yx + k * .17)) * b; p = mod(p - uAt.xz, b) - b * .5 + uAt.xz; vQ = position.xy; vA = f; float s = .05 + .2 * f; gl_Position = projectionMatrix * viewMatrix * vec4(p.x + position.x * s, .022, p.y + position.y * s, 1.); }', fragmentShader: `varying vec2 vQ; varying float vA; ${AIR_GLSL} void main() { float l = length(vQ) * 2., a = smoothstep(.62, .82, l) * smoothstep(1., .86, l) * (1. - vA) * .55; a += smoothstep(.35, 0., l) * step(vA, .2) * .7; if (a < .01) discard; gl_FragColor = vec4(uAirCol * 1.5 + .15, a); }` })); r.frustumCulled = false; r.renderOrder = 7; group.add(r);
    }
    if (this.storm) { this.bolt = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false })); this.bolt.material.color.setRGB(14, 16, 24); this.bolt.frustumCulled = false; this.bolt.visible = false; group.add(this.bolt); }
  }
  // A forked streak somewhere ahead.
  strike(cam, fx, fz) {
    const a = Math.atan2(fx, -fz) + (Math.random() - 0.5) * 1.1, r = 210, pos = [], leg = (x, y, w, down, lean) => { while (y > down) { const nx = x + (Math.random() - 0.5) * 9 + lean, ny = y - 5 - Math.random() * 5; pos.push(x - w, y, 0, x + w, y, 0, nx + w * 0.9, ny, 0, x - w, y, 0, nx + w * 0.9, ny, 0, nx - w * 0.9, ny, 0); if (w > 0.35 && Math.random() < 0.25) leg(nx, ny, w * 0.4, ny - 30, (Math.random() - 0.5) * 8); x = nx; y = ny; w *= 0.96; } }; leg(0, 120, 0.55, 4, 0);
    this.bolt.geometry.dispose(); this.bolt.geometry = new T.BufferGeometry(); this.bolt.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); this.bolt.position.set(cam.x + Math.sin(a) * r, 0, cam.z - Math.cos(a) * r); this.bolt.rotation.y = -a; this.t = 0; this.next = 7 + Math.random() * 9; this.onThunder?.(0.5 + Math.random() * 0.9);
  }
  // cam: position; f: which way it looks; v: how fast it is moving
  step(dt, cam, fx, fz, vx, vz) {
    if (!this.kind) return; const f = FALL[this.kind], b = BOX[this.kind], gust = 1 + 0.7 * Math.sin(AIR.uTime.value * 0.6) * Math.sin(AIR.uTime.value * 0.23); this.drift.x = (this.drift.x + f[0] * gust * dt) % (b[0] * 99); this.drift.y += f[1] * dt; if (this.drift.y < -b[1] * 99) this.drift.y += b[1] * 99; this.drift.z = (this.drift.z + f[2] * gust * dt) % (b[2] * 99);
    this.seen.value.set(f[0] * gust - vx * 0.8, f[1], f[2] * gust - vz * 0.8); this.at.value.set(cam.x + fx * b[2] * 0.36, b[1] / 2 - 0.1, cam.z + fz * b[2] * 0.36);
    if (this.storm && dt > 0.0005) { if ((this.next -= dt) < 0) this.strike(cam, fx, fz); this.t += dt; const t = this.t; AIR.uFlash.value = t > 0.6 ? 0 : (t < 0.09 ? 0.8 : 0.45 * Math.exp(-(t - 0.09) * 7)); this.bolt.visible = t < 0.2; }
  }
}
