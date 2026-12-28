// From the raw picture to the finished one: motion blur, glow, light shafts,
// water on the lens, then exposure, film curve and the level's colour grade.
import * as T from '../vendor/three.module.min.js';

const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fs, uniforms, o = {}) => new T.ShaderMaterial({ vertexShader: FULL, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, ...o });
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float knee;
  vec3 g(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; if (!(c.r + c.g + c.b >= 0.)) return vec3(0.); c = min(c, vec3(24.)); if (knee > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(knee * .75, knee * 2., l) / (1. + l * .12); } return c; }
  void main() { gl_FragColor = vec4((g(vec2(0.)) * 4. + g(vec2(1.)) + g(vec2(-1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) / 8., 1.); }`;
const UP = `uniform sampler2D t; uniform vec2 px; uniform float k; vec3 g(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
  void main() { gl_FragColor = vec4((g(-2., 0.) + g(2., 0.) + g(0., 2.) + g(0., -2.) + 2. * (g(-1., 1.) + g(1., 1.) + g(1., -1.) + g(-1., -1.))) / 12. * k, 1.); }`;
// Sky that is not hidden, smeared away from the sun.
const SHAFT = `uniform sampler2D t; uniform vec2 at; uniform float aspect;
  void main() { vec2 d = (at - vUv) / 22. * .92, p = vUv + d * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); float s = 0., w = 1.; for (int i = 0; i < 22; i++) { vec2 q = (p - at) * vec2(aspect, 1.); s += w * step(.97, texture2D(t, clamp(p, 0., 1.)).a) * smoothstep(.55, .0, length(q)); p += d; w *= .955; } gl_FragColor = vec4(vec3(s / 14.), 1.); }`;
const FINAL = `uniform sampler2D t, bloom, shaft; uniform mat4 back; uniform vec4 lens; uniform vec3 lo, hi, sunCol; uniform vec4 tone; uniform float smear, glow, rays, time, wet, vig, rush, frost, aspect, focus;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
  vec2 drops(vec2 uv, float n, float s) { // beads that land, cling and slide off
    vec2 g = uv * vec2(aspect, 1.) * n; g.y += time * .05 * s; vec2 id = floor(g), f = fract(g) - .5; float r = h1(id + s), life = fract(time * (.12 + .2 * r) + r * 7.); vec2 c = (vec2(h1(id + 3.1), h1(id + 7.7)) - .5) * .5; c.y -= life * life * .35 * step(.5, r);
    vec2 d = (f - c) * vec2(1.25, 1.); float z = .05 + .13 * r * r, l = length(d); return step(.62, r) * d / z * smoothstep(z, z * .55, l) * smoothstep(0., .04, life) * smoothstep(1., .7, life); }
  vec3 film(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  void main() {
    vec2 uv = vUv; float edge = length((uv - .5) * vec2(1., 1.1));
    if (wet > 0.) uv -= (drops(uv, 6., 1.) * .028 + drops(uv + .37, 11., 2.) * .014) * wet * smoothstep(.12, .5, edge);
    vec4 s = texture2D(t, uv); vec3 c = s.rgb;
    if (smear > 0. && s.a > .03) { // where was this bit of the world a moment ago?
      float z = max(0., (s.a - .06) / .94) * 400.; vec4 p = back * vec4((uv * 2. - 1.) * lens.xy * z, -z, 1.); vec2 v = (uv - (p.xy / p.w * .5 + .5)) * smear; float l = length(v); v *= min(1., .055 / max(l, 1e-5));
      if (l > .0012) { float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5, w = 1.; for (int i = 0; i < 9; i++) { vec4 q = texture2D(t, uv - v * ((float(i) + j) / 8. - .5)); float k = smoothstep(.02, .06, q.a); c += min(q.rgb, vec3(20.)) * k; w += k; } c /= w; }
    }
    c += texture2D(bloom, uv).rgb * glow; if (rays > 0.) c += sunCol * texture2D(shaft, uv).r * rays;
    if (focus > 0.) { vec2 d = (uv - vec2(.5, .47)) * focus * smoothstep(.12, .6, edge) * .05; vec3 e = vec3(0.); float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); for (int i = 0; i < 10; i++) e += min(texture2D(t, uv - d * (float(i) + j) * .32).rgb, vec3(8.)); c = mix(c, e * .1, smoothstep(.15, .5, edge) * focus); }
    c *= tone.x; float y = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(y), c, tone.y));
    vec3 a = film(c); float yf = film(vec3(y)).r; a = mix(a, clamp(c * yf / max(y, 1e-4), 0., 1.), .3);  // mostly film, partly true to hue
    a = pow(a, vec3(.4545)); a = mix(vec3(.5), a, tone.z); y = dot(a, vec3(.3, .6, .1)); a = clamp(a + lo * (1. - y) * (1. - y) + hi * y * y, 0., 1.);
    if (focus > 0.) { float k = focus * smoothstep(.1, .52, edge); a = mix(a, vec3(y) * vec3(.62, .82, 1.12), k * .8); a += vec3(.06, .1, .12) * focus * smoothstep(.3, .0, edge); } // the edges of the world drain away
    if (frost > 0.) { vec2 q = uv * vec2(aspect, 1.) * 17.; float n = vn(q) * .6 + vn(q * 2.7) * .3 + vn(q * 6.1) * .1; a = mix(a, vec3(.92, .97, 1.), frost * smoothstep(.52, .86, edge + .3 * (n - .4))); }
    a *= 1. - vig * smoothstep(.36, .92, edge * (1. + .12 * rush));
    gl_FragColor = vec4(a + (h1(gl_FragCoord.xy + fract(time)) - .5) * .014, 1.);
  }`;

export class Post {
  constructor(r) {
    this.r = r; const gl = this.gl = r.getContext(); this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_half_float_linear');
    const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new T.Mesh(tri); this.quad.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.quad); this.cam = new T.Camera();
    const U = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
    this.down = pass(DOWN, U({ t: null, px: new T.Vector2(), knee: 0 })); this.up = pass(UP, U({ t: null, px: new T.Vector2(), k: 1 }), { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    this.shaft = pass(SHAFT, U({ t: null, at: new T.Vector2(), aspect: 1 }));
    this.final = pass(FINAL, U({ t: null, bloom: null, shaft: null, back: new T.Matrix4(), lens: new T.Vector4(), lo: new T.Vector3(), hi: new T.Vector3(), sunCol: new T.Vector3(), tone: new T.Vector4(1, 1, 1, 0), smear: 0, glow: 0.6, rays: 0, time: 0, wet: 0, vig: 0.3, rush: 0, frost: 0, aspect: 1, focus: 0 }));
    this.was = new T.Matrix4(); this.vp = new T.Matrix4(); this.V = new T.Vector3(); this.levels = 5; this.samples = 4; this.blurOn = true; this.plain = false;
    // Phones draw in small tiles and are short of memory speed above all: anything not needed again must be thrown away before it is written out.
    // This draws nothing, last of all in every pass, just to say that the depth picture is finished with.
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3)); const m = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false });
    this.tail = new T.Mesh(g, m); this.tail.frustumCulled = false; this.tail.castShadow = true; this.tail.renderOrder = 1e6; this.tail.layers.enable(1); this.tail.onAfterRender = this.tail.onAfterShadow = () => this.gl.invalidateFramebuffer(this.gl.FRAMEBUFFER, [this.gl.DEPTH_ATTACHMENT]);
  }
  // The runs of samples behind the smoothed edges are finished with as soon as they have been averaged.
  spent() { const r = this.r, gl = this.gl, f = this.samples && r.properties.get(this.main).__webglMultisampledFramebuffer; if (!f) return; r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
  size(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (this.main && this.w === w && this.h === h && this.main.samples === this.samples) return; this.w = w; this.h = h;
    for (const t of [this.main, this.beam, ...(this.mips || [])]) t?.dispose();
    const o = { type: this.half ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }; this.main = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, resolveDepthBuffer: false, samples: this.samples });
    this.mips = Array.from({ length: this.levels }, (_, i) => new T.WebGLRenderTarget(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), o)); this.beam = new T.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), { ...o, type: T.UnsignedByteType });
  }
  // over: this adds to what is there. Otherwise every pixel is about to be replaced, so do not fetch the old ones.
  draw(mat, to, over = false) { this.quad.material = mat; const r = this.r, a = r.autoClear; r.autoClear = false; r.setRenderTarget(to); if (to && !over) this.gl.invalidateFramebuffer(this.gl.FRAMEBUFFER, [this.gl.COLOR_ATTACHMENT0]); r.render(this.scene, this.cam); r.autoClear = a; }
  // o: { grade, sun: direction or null, sunCol, rays, dt, cut, rush, wet, frost, time }
  render(scene, cam, o) {
    const r = this.r, F = this.final.uniforms, D = this.down.uniforms, B = this.up.uniforms; r.setRenderTarget(this.main); r.render(scene, cam); this.spent();
    let src = this.main; if (!this.plain) this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(0.5 / m.width, 0.5 / m.height); D.knee.value = i ? 0 : 1.7; this.draw(this.down, m); src = m; });
    if (!this.plain) for (let i = this.levels - 1; i > 0; i--) { const s = this.mips[i], to = this.mips[i - 1]; B.t.value = s.texture; B.px.value.set(0.5 / s.width, 0.5 / s.height); B.k.value = 0.85; this.draw(this.up, to, true); }
    F.rays.value = 0; if (o.rays && o.sun && !this.plain) { const p = this.V.copy(cam.position).addScaledVector(o.sun, 100).project(cam), front = o.sun.dot(cam.getWorldDirection(this.f ||= new T.Vector3())); if (front > 0.15 && Math.abs(p.x) < 1.7 && Math.abs(p.y) < 1.7) { const S = this.shaft.uniforms; S.t.value = this.main.texture; S.at.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); S.aspect.value = cam.aspect; this.draw(this.shaft, this.beam); F.rays.value = o.rays * Math.min(1, (front - 0.15) * 3) * Math.max(0, 1 - Math.max(0, Math.abs(p.x) - 1) / 0.7); F.sunCol.value.copy(o.sunCol); } }
    const t = Math.tan(cam.fov * Math.PI / 360); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.back.value.multiplyMatrices(this.was, cam.matrixWorld); F.lens.value.set(t * cam.aspect, t, 0, 0);
    F.smear.value = this.blurOn && !this.plain && !o.cut && o.dt > 0.002 ? Math.min(1.6, 0.0125 / o.dt) : 0; this.was.copy(this.vp);
    const g = o.grade; F.t.value = this.main.texture; F.bloom.value = this.mips[0].texture; F.shaft.value = this.beam.texture; F.tone.value.set(g.exp, g.sat, g.con, 0); F.lo.value.fromArray(g.lo); F.hi.value.fromArray(g.hi); F.glow.value = this.plain ? 0 : g.glow; F.vig.value = g.vig; F.rush.value = o.rush || 0; F.focus.value = o.focus || 0; F.wet.value = o.wet || 0; F.frost.value = o.frost || 0; F.time.value = o.time % 600; F.aspect.value = cam.aspect;
    this.draw(this.final, null);
  }
}
