// Dresses and moves the sculpted players. Bones go to the graphics chip as a
// small table, one row per man, so a whole squad is a handful of draw calls.
import * as T from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { J, N } from './body.js';
import { sculptPlayer, FITS, BIND, BONES, REST, PART, SLEEVE, UNDER, KNEE, SOCK, HEM, BELT, VEE, FOOTX, SOLEY } from './sculpt.js';
import { lit, weave, sheer, canvas, AIR } from './materials.js';
import { HERO, KITS, TELLS, SKINS, HAIR } from './looks.js';

export const MAX = 32; const NEAREST = 6, FAR = 10.5; // how many get the detailed body, and out to what distance
const KW = 16, BW = BONES * 3, FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
export const NEAR = { value: 0 }; // anyone closer to the camera than this dissolves; 0 is off
const RIM = { value: new T.Vector3() }; export const SNOW = { value: 0 };

const f = (v) => v.toFixed(5), aD = `vec2(${f(REST.arm[0])}, ${f(REST.arm[1])})`, lD = `vec2(${f(REST.leg[0])}, ${f(REST.leg[1])})`;
const SH = `vec2(${f(REST.shoulder[0])}, ${f(REST.shoulder[1])})`;
const VS = `attribute float who; attribute vec4 bone, weight; attribute vec4 info; uniform highp sampler2D uBones, uKit;
varying vec3 vRest; varying float vOpen; flat varying float vWho, vPart;
vec4 b0, b1, b2;
void pose() { int r = int(who + .5); b0 = b1 = b2 = vec4(0.); for (int k = 0; k < 3; k++) { float w = weight[k]; if (w <= 0.) continue; int b = int(bone[k] + .5) * 3; b0 += w * texelFetch(uBones, ivec2(b, r), 0); b1 += w * texelFetch(uBones, ivec2(b + 1, r), 0); b2 += w * texelFetch(uBones, ivec2(b + 2, r), 0); } }
// Loose cloth lifts off him when he moves: a little across the back and belly, more at the sleeves.
uniform float uTime;
vec3 flap(vec3 p) { float go = texelFetch(uKit, ivec2(14, int(who + .5)), 0).z; if (go < .02 || int(info.x + .5) != ${PART.BODY} || p.y < .05 || p.y > .5) return p; float ax = abs(p.x), ta = dot(vec2(ax, p.y) - ${SH}, ${aD}), sleeve = smoothstep(.05, .12, ta) * (1. - step(${f(SLEEVE)}, ta)), t = uTime * (9. + 9. * go) + who * 2.1;
  float body = smoothstep(.05, .13, p.y) * smoothstep(.36, .26, p.y) * (.55 + .45 * step(0., p.z)); return p + normal * (go * (.0085 * body * (sin(p.y * 34. + p.x * 11. + t) + .6 * sin(p.y * 61. - p.x * 23. + t * 1.7)) + .009 * sleeve * sin(ta * 60. + p.z * 30. + t * 1.3))); }
vec3 posed(vec3 p) { p = flap(p); float ko = texelFetch(uKit, ivec2(11, int(who + .5)), 0).y; int k = int(info.x + .5); if (k == ${PART.HAIR}) { if (texelFetch(uKit, ivec2(15, int(who + .5)), 0).a < .5) return vec3(0., -9., 0.); float go = texelFetch(uKit, ivec2(14, int(who + .5)), 0).z, dn = smoothstep(.66, .5, p.y); p += dn * go * vec3(.012 * sin(uTime * 11. + who * 3. + p.x * 20.), .01 + .008 * sin(uTime * 13. + p.x * 31.), .02 + .012 * sin(uTime * 9. + who + p.x * 9.)); } if (ko > .5 ? k == ${PART.EYE} || k == ${PART.IRIS} : k == ${PART.CROSS}) return vec3(0., -9., 0.); vec4 q = vec4(p, 1.); return vec3(dot(b0, q), dot(b1, q), dot(b2, q)); }
`;
const BEGIN = 'vec3 transformed = posed(position); vRest = position; vWho = who; vPart = info.x; vOpen = info.w;';

// Kit, skin, paint and damage, all placed by where a point sits on the standing figure.
const FS = `varying vec3 vRest; varying float vOpen; flat varying float vWho, vPart; uniform highp sampler2D uKit; uniform sampler2D uNums; uniform float uNear, uSnow; uniform vec3 uRim;
float gRough = .7, gMetal = 0., gBump = 0., gWetness = .5; float gMud = 0.; vec3 gGlow = vec3(0.), gShade = vec3(.4, .36, .46);
vec4 kit(int i) { return texelFetch(uKit, ivec2(i, int(vWho + .5)), 0); }
float band(float a, float b, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v) - smoothstep(b - e, b + e, v); }
float past(float a, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v); }
// A thin line where d is 0, fading out once it is finer than the picture can show.
float seam(float d, float w) { float e = fwidth(d) + 1e-5; return (1. - smoothstep(w, w + e, abs(d))) * min(1., 2.5 * w / e); }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 number(vec3 c, vec3 ink, vec3 edge, vec2 uv) { vec2 e = abs(uv - .5); if (max(e.x, e.y) > .5) return c; vec2 at = vec2(kit(0).a + uv.x, kit(1).a + 1. - uv.y) / vec2(10., 6.); vec2 t = texture2D(uNums, vec2(at.x, 1. - at.y)).rg; return mix(mix(c, edge, smoothstep(.35, .65, t.g)), ink, smoothstep(.35, .65, t.r)); }
vec3 flesh() { gRough = .46; gWetness = .35; gShade = vec3(.5, .27, .22); vec3 s = kit(8).rgb; float m = texture2D(uNoise, vRest.xy * 1.3 + vRest.z).g; return s * (.94 + .12 * m); }
// A badge of nowhere in particular.
vec3 crest(vec3 c, vec2 q, vec3 a, vec3 b) { float d = max(abs(q.x) - .85 + .5 * max(0., -q.y), abs(q.y) - 1.); c = mix(c, a, 1. - past(0., d)); c = mix(c, b, band(-.24, -.12, d)); return mix(c, b, (1. - past(-.34, d)) * step(0., sin(q.x * 5. + q.y * 5.))); }
// Rugby (1) and soccer (2): shirt, shorts, bare arms and knees, long socks.
vec3 sport(int fit, bool legs, vec3 p, float ax, vec4 grit) {
  bool rug = fit == 1; vec3 j = kit(0).rgb, trim = kit(1).rgb, edge = kit(15).rgb, c = j; vec4 hurt = kit(10), more = kit(11); vec2 S_ = vec2(ax, p.y) - ${SH}, H_ = vec2(ax, p.y) - vec2(.1, -.04); float rise = 0.;
  float ta = dot(S_, ${aD}), tl = dot(H_, ${lD}), out_ = dot(H_, vec2(-${lD}.y, ${lD}.x)), off_ = abs(dot(S_, vec2(-${aD}.y, ${aD}.x))), slv = rug ? ${f(FITS.rugby.sleeve)} : ${f(FITS.soccer.sleeve)}, sho = (rug ? ${f(FITS.rugby.shorts)} : ${f(FITS.soccer.shorts)}) + .12 * (ax - .1), sck = rug ? ${f(FITS.rugby.sock)} : ${f(FITS.soccer.sock)}, hem = (rug ? ${f(FITS.rugby.hem)} : ${f(FITS.soccer.hem)}) + .35 * ax * ax;
  if (!legs && ta > slv - .0025 && off_ < .11) { c = flesh(); float w = rug ? band(.455, .53, ta) : p.x < 0. ? 0. : band(.47, .515, ta), turn = (ta + p.z * .3 + .1 * p.x) * 58., ln = abs(fract(turn) - .5);
    if (rug) c = mix(c, vec3(.86, .85, .82) * (.9 + .1 * smoothstep(0., .2, ln)), w); else { c = mix(c, trim, w); c = mix(c, edge, band(.489, .496, ta)); } gRough = mix(gRough, .9, w); gBump = w * .0014 * smoothstep(0., .14, ln) + .0009 * grit.r;
    float g = p.x > 0. ? hurt.y : hurt.x; if (g > 0.) { float d = abs(ta - .43) + .07 * abs(p.z) + .09 * (grit.r - .5); c = mix(c, vec3(.27, .05, .3), .8 * smoothstep(.13, .03, d)); c = mix(c, vec3(.55, .1, .22), .5 * smoothstep(.05, .0, abs(d - .1))); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(ta - .47) - .05 - .12 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
  else if (!legs) { gRough = .7; float nl = p.z < .02 ? (${f(VEE[0])} + ${f(VEE[1])} * ax - p.y) * .66 : length(vec2(p.x, p.z * .95 + .012)) + 2.2 * max(0., .54 - p.y) - .079, up_ = step(.4, p.y); bool onArm = ax > .185 && ta > .02 && off_ < .11; float lines = 0., end_ = slv - ta, low = p.y - hem;
    float rag = (ax - .098 - .55 * (.545 - p.y)) * .88 , raglan = step(.385, p.y) * step(p.y, .56) * step(.03, nl), stitch = .72 + .28 * step(.45, fract((p.y + ax) * 190.)); // sleeves set in from the neck
    if (rug) { float wht = raglan * seam(rag, .0017) * stitch, side = ax - (p.z > .02 ? .136 : .112) - .1 * max(0., .16 - p.y); wht = max(wht, step(p.y, .385) * (onArm ? 0. : 1.) * seam(side, .0017) * stitch); wht = max(wht, step(.0, side) * (onArm ? 0. : 1.) * seam(p.y - .17 - .12 * (ax - .11), .0016) * stitch); c = mix(c, trim, wht); rise += .0012 * wht; // white stitching shows where it is put together
      if (onArm) c = mix(c, trim, max(band(.004, .012, end_), band(.018, .023, end_))); c = mix(c, trim, up_ * max(1. - past(.008, nl), band(.019, .025, nl) * step(.03, ax)));
      if (p.x < 0. && onArm && dot(S_, vec2(-${aD}.y, ${aD}.x)) > 0.) { vec2 q = vec2(p.z / .021, (ta - .132) / .0135); if (max(abs(q.x), abs(q.y)) < 1.) c = mix(vec3(.02, .16, .62), vec3(.92), 1. - past(.17, abs(abs(q.x) - abs(q.y)))); } } // a small saltire on the sleeve
    else { float knit = clamp(1.4 - fwidth(p.y) * 260., 0., 1.); c *= 1. - .16 * knit * smoothstep(.1, .9, sin((onArm ? ta : p.y) * 720. + 5. * texture2D(uNoise, vec2(p.x * 3., p.y * .7)).r)); lines = .8 * raglan * seam(rag, .0011);
      if (onArm) c = mix(c, trim, 1. - past(.011, end_)); c = mix(c, trim, 1. - past(.011, low)); float neck_ = up_ * (1. - past(.026, nl)), bars = step(.05, ax) * (band(.007, .0105, nl) + band(.0145, .018, nl)); c = mix(c, mix(trim, j, bars), neck_); rise += .0014 * neck_; }
    lines = max(lines, seam(low - .015, .0007)); lines = max(lines, seam(end_ - .026, .0007) * (onArm ? 1. : 0.));
    if (p.z < -.02) { vec2 w = vec2(.5 - p.x / .24, (p.y - (rug ? .315 : .318)) / .04); if (max(abs(w.x - .5), abs(w.y - .5)) < .5) c = mix(c, trim, clamp(1.8 - fwidth(p.x) * 300., 0., 1.) * smoothstep(.35, .65, texture2D(uNums, vec2(w.x, w.y / 6.)).r)); if (p.x < 0.) c = crest(c, vec2(ax - .078, p.y - .408) / .021, trim, j); }
    if (p.z > .02) c = number(c, trim, edge, vec2(.5 + p.x / .24, (p.y - .17) / .25));
    c *= 1. - .4 * lines; rise -= .001 * lines; float go = kit(14).z, t_ = uTime * (1.2 + 1.6 * go) + vWho; vec2 q = p.xy * vec2(1.3, 1.9) + p.z;
    gBump = rise + .0055 * texture2D(uNoise, p.xy * vec2(1.1, 2.2) + p.z).r + .006 * smoothstep(.3, .0, p.y) * texture2D(uNoise, vec2(p.x * .7 + p.z * .8, p.y * 2.6)).g + .009 * go * texture2D(uNoise, q + vec2(.12 * sin(t_), -t_ * .32)).r;
    if (more.x > 0.) { float r = smoothstep(.03, -.03, length((p.xy - vec2(.12, .2)) * vec2(1., .8)) - .022 * more.x - .08 * grit.g * grit.g); c = mix(c, vec3(.36, 0., .012), r * .95); gRough = mix(gRough, .22, r); } }
  else if (tl < sho + .003) { c = kit(4).rgb; gRough = .66; float end_ = sho - tl, lines = seam(ax, .001) * step(p.y, -.02), stitch = .72 + .28 * step(.45, fract(tl * 190.));
    if (rug) { float side = out_ - .042, wht = seam(side, .0017) * stitch; if (p.z < 0.) wht = max(wht, seam(out_ + .062 - .1 * tl, .0015) * step(.1, tl) * stitch); c = mix(c, trim, wht); c = mix(c, trim, step(0., side) * max(band(.006, .014, end_), band(.02, .025, end_))); rise = .0012 * wht; } else { c = mix(c, kit(3).rgb, 1. - past(.014, end_)); lines = max(lines, seam(end_ - .02, .0008)); }
    if (p.z < -.02) c = crest(c, vec2(p.x > 0. ? out_ - .012 : 9., .16 - tl + (rug ? 0. : .07)) / .02, rug ? trim : kit(3).rgb, kit(4).rgb);
    c *= 1. - .34 * lines; gBump = rise + .006 * texture2D(uNoise, p.xy * vec2(2., .8) + p.z).g + .005 * texture2D(uNoise, vec2(p.x + p.z, p.y * 3.)).r; }
  else if (tl < sck - .002) { c = flesh(); float knee = smoothstep(.05, .015, length(vec2(out_, tl - .445))) * step(p.z, 0.); c *= 1. - .16 * knee; gBump = .0009 * grit.r + .001 * knee * grit.g; }
  else { c = kit(5).rgb; gRough = .82; float v = tl - sck; c = mix(c, trim, rug ? band(.01, .018, v) + band(.026, .034, v) : band(.006, .05, v)); float rib = clamp(1. - fwidth(p.x) * 260., 0., 1.); gBump = .0005 * rib * sin(atan(p.z - .006, ax - ${f(FOOTX)}) * 46.); c *= 1. - .3 * seam(v - .048, .0012); }
  if (p.y < -.12) { float g = p.x > 0. ? hurt.w : hurt.z; if (g > 0.) { float d = abs(tl - .52) + .09 * (grit.r - .5); c = mix(c, vec3(.27, .05, .3), .78 * smoothstep(.15, .02, d)); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(tl - .62) - .08 - .16 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
  return c;
}
vec3 dressed() {
  int fit = int(kit(4).a + .5);
  vec3 p = vRest; float ax = abs(p.x); int part = int(vPart + .5); vec4 grit = texture2D(uNoise, p.xy * 2.1 + p.z * 1.7);
  vec3 trim = kit(1).rgb, edge = kit(15).rgb, c = vec3(1.); vec4 hurt = kit(10), more = kit(11);
  if (fit == 2 && part == ${PART.SHOE}) { trim = mix(kit(7).rgb, vec3(.12), .5); edge = vec3(.012); }
  if (fit > 0 && (part == ${PART.BODY} || part == ${PART.SHORTS})) c = sport(fit, part == ${PART.SHORTS}, p, ax, grit);
  else if (fit > 0 && part == ${PART.GLOVE}) { c = flesh(); gBump = .0009 * grit.r; }
  else if (fit > 0 && part == ${PART.STRAP}) { c = fit == 1 ? vec3(.05) : trim; gRough = .85; if (fit == 2) { float y_ = p.y - .796 + .13 * p.z; c = mix(c, edge, band(-.003, .003, abs(y_) - .0105)); gBump = .0004 * sin(y_ * 1400.) * clamp(1. - fwidth(p.y) * 500., 0., 1.); } }
  else if (fit > 0 && part == ${PART.HELMET}) { // a scrum cap: cushions with stitching between
    float over = p.y - .755, lon = atan(ax, over + .05), lat = atan(p.z - .01, max(.02, over + .06)), g_ = max(max(seam(lon - .33, .02), seam(lon - .98, .02)), max(seam(lat, .02), seam(abs(lat) - .72, .02)) * step(.03, over)); c = kit(2).rgb; c = mix(c, kit(3).rgb, 1. - past(.33, lon)); c = mix(c, kit(3).rgb, past(.98, lon)); c *= 1. - .5 * g_; gRough = .62; gBump = .0012 * grit.g + .0008 * texture2D(uNoise, p.zy * 9.).r; }
  else if (part == ${PART.BODY}) {
    vec2 S_ = vec2(ax, p.y) - ${SH}, H_ = vec2(ax, p.y) - vec2(.1, -.04); float ta = dot(S_, ${aD}), tl = dot(H_, ${lD}), out_ = dot(H_, vec2(-${lD}.y, ${lD}.x)), off_ = abs(dot(S_, vec2(-${aD}.y, ${aD}.x)));
    float ring = length(vec2(p.x, p.z * .95 + .012)), vee = (${f(VEE[0])} + ${f(VEE[1])} * ax - p.y) * .66, hem = ${f(HEM - 0.003)} + .25 * ax * ax, rise = 0.;
    if (ta > ${f(SLEEVE - 0.0025)} && off_ < .11) {
      if (ta < ${f(UNDER)}) { c = mix(vec3(.018, .019, .024), trim, kit(9).a); gRough = .4; gBump = .0011 * sin(ta * 210. + p.z * 34. + 5. * grit.r) * smoothstep(${f(UNDER - 0.07)}, ${f(UNDER)}, ta) + .0015 * grit.g; c *= 1. - .35 * seam(ta - ${f(UNDER - 0.009)}, .001); }
      else { c = flesh();
        if (p.x < 0.) { float w = band(.44, .522, ta), turn = (ta + p.z * .3 + .1 * p.x) * 58., ln = abs(fract(turn) - .5); c = mix(c, vec3(.86, .85, .82) * (.9 + .1 * smoothstep(0., .2, ln)), w); gRough = mix(gRough, .9, w); rise += w * .0014 * smoothstep(0., .14, ln); } // tape on one wrist
        else { float w = band(.462, .512, ta); c = mix(c, trim, w); c = mix(c, edge, band(.483, .491, ta)); gRough = mix(gRough, .85, w); rise += w * (.0012 + .0004 * sin(ta * 1500.) * clamp(1. - fwidth(ta) * 500., 0., 1.)); } // a sweatband on the other
        gBump = rise + .0009 * grit.r;
      }
      float g = p.x > 0. ? hurt.y : hurt.x; if (g > 0.) { float d = abs(ta - .43) + .07 * abs(p.z) + .09 * (grit.r - .5); c = mix(c, vec3(.27, .05, .3), .8 * smoothstep(.13, .03, d)); c = mix(c, vec3(.55, .1, .22), .5 * smoothstep(.05, .0, abs(d - .1))); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(ta - .47) - .05 - .12 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } }
    }
    else if (p.y > hem) { // jersey over pads
      vec3 j = kit(0).rgb; c = j; gRough = .62; float side = band(.128, 1., ax) * band(-.05, .055, p.z) * (1. - past(.34, p.y)); c = mix(c, j * .6, side);
      float cap = step(.2, ax) * past(.4, p.y + .3 * max(0., ta)); c = mix(c, trim, cap * (band(.0, .027, ta) + band(.045, .072, ta)) * past(.034, dot(S_, vec2(-${aD}.y, ${aD}.x))) * (1. - past(.092, abs(p.z)))); // two bars on each shoulder
      c = mix(c, trim, past(.131, ta) * step(.2, ax) * step(off_, .09));
      float neck_ = p.z < .02 ? 1. - past(.019, vee) : (1. - past(.101, ring)) * past(.515, p.y); c = mix(c, trim, neck_ * step(ax, .13)); rise += .0014 * neck_; if (p.z < .02 && vee < -.012 && ax < .1) c *= .3;
      float holes = clamp(1.4 - fwidth(p.y) * 420., 0., 1.); c *= 1. - .28 * holes * side * smoothstep(.34, .2, length(fract(p.xy * 130.) - .5));
      float lines = p.z < .02 ? seam(vee - .034, .0009) * step(ax, .13) : 0.; lines = max(lines, seam(p.y - hem - .017, .0008)); lines = max(lines, seam(ta - .124, .0008) * step(.2, ax)); // stitching
      if (p.z > .0) { float sd = rbox(vec2(ax, p.y - .368), vec2(.128 - .22 * max(0., .36 - p.y), .148), .05); rise += .003 * smoothstep(.004, -.014, sd); lines = max(lines, seam(sd - .003, .0011) * step(.03, p.z)); } // the back plate shows through
      else { float sd = rbox(vec2(ax - .083, p.y - .4), vec2(.076, .075), .045); rise += .003 * smoothstep(.006, -.02, sd); lines = max(lines, .8 * seam(ax - .148 - .25 * max(0., p.y - .38), .0009) * step(.2, p.y) * step(p.y, .46)); }
      c *= 1. - .42 * lines; rise -= .001 * lines;
      if (p.z < -.02) { c = number(c, trim, edge, vec2(.5 - p.x / .205, (p.y - .186) / .207)); vec2 w = vec2(.5 - p.x / .15, (p.y - .399) / .018); if (max(abs(w.x - .5), abs(w.y - .5)) < .5) c = mix(c, trim, clamp(1.8 - fwidth(p.x) * 420., 0., 1.) * smoothstep(.35, .65, texture2D(uNums, vec2(w.x, w.y / 6.)).r)); }
      else if (p.z > .02) c = number(c, trim, edge, vec2(.5 + p.x / .262, (p.y - .2) / .272));
      { float go = kit(14).z, t_ = uTime * (1.2 + 1.6 * go) + vWho; vec2 q = p.xy * vec2(1.3, 1.9) + p.z; // still, it hangs in creases; at speed the wind runs through it
        float low = smoothstep(.26, .1, p.y); gBump = rise + .0045 * texture2D(uNoise, p.xy * vec2(1.1, 2.2) + p.z).r + .005 * low * texture2D(uNoise, vec2(p.x * .7 + p.z * .8, p.y * 2.6)).g + .0085 * go * texture2D(uNoise, q + vec2(.12 * sin(t_), -t_ * .32)).r + .004 * go * texture2D(uNoise, q * 2.3 + vec2(0., -t_ * .7)).g; }
      if (more.x > 0.) { float r = smoothstep(.03, -.03, length((p.xy - vec2(.12, .2)) * vec2(1., .8)) - .022 * more.x - .08 * grit.g * grit.g); c = mix(c, vec3(.36, 0., .012), r * .95); gRough = mix(gRough, .22, r); }
    }
    else if (p.y > ${f(BELT)} && ax < .2) { c = edge; gRough = .4; float lp = max(band(.036, .05, ax), band(.112, .127, ax)); c = mix(c, kit(4).rgb, lp); rise += .0016 * lp; // belt and its loops
      if (p.z < 0.) { float sd = rbox(vec2(p.x + .078, p.y - ${f((HEM + BELT) / 2)}), vec2(.019, .0185), .006), r_ = band(-.0065, .0, sd); c = mix(c, vec3(.75), r_); gMetal = r_; gRough = mix(gRough, .25, r_); rise += .002 * r_; } gBump = rise; }
    else if (tl < ${f(KNEE)}) { vec3 q = kit(4).rgb; c = q; gRough = .46; float lines = 0., half_ = mix(.036, .015, smoothstep(.02, .45, tl)), st = past(.035, out_) * (1. - past(half_, abs(p.z + .004))); c = mix(c, kit(3).rgb, st); c = mix(c, edge, st * past(half_ - .0085, abs(p.z + .004)));
      if (p.z < 0.) {
        float a = rbox(vec2(out_ - .008, tl - .205), vec2(.053, .1), .042), b = rbox(vec2(out_, tl - .45), vec2(.043, .052), .034); rise += .0036 * (smoothstep(.003, -.007, a) + smoothstep(.003, -.007, b)); lines = max(seam(a - .001, .0011), seam(b - .001, .0011)); // thigh and knee pads
        float u = out_ - .008, see = clamp(1.8 - fwidth(tl) * 300., 0., 1.); for (int i = 0; i < 3; i++) { float d = rbox(vec2(u, tl - .165 - .04 * float(i) + .12 * u), vec2(.03, .0035), .0035); rise += see * .0022 * smoothstep(.003, -.003, d); lines = max(lines, .5 * seam(d - .002, .0009)); } // moulded ribs
        float fly = ax - .004 - .026 * smoothstep(-.1, .04, p.y); if (p.y > -.1) lines = max(lines, seam(fly, .0009));
        if (p.y > -.035 && p.y < .042) { float k_ = abs(fract((p.y + .035) / .026) * 2. - 1.), x_ = seam((ax - .013 * k_) * .7, .0014); c = mix(c, vec3(.82), x_); rise += .001 * x_; } // laced up
      } else { if (tl < .3) lines = seam(ax, .001); lines = max(lines, .8 * seam(p.y - .012 - .16 * ax, .0009) * step(p.y, .05) * step(ax, .16)); }
      lines = max(lines, seam(tl - ${f(KNEE - 0.01)}, .0009)); c *= 1. - .34 * lines * (1. - st); gBump = rise + .004 * texture2D(uNoise, p.xy * vec2(2., .8) + p.z).g + .0035 * smoothstep(.07, .0, abs(tl - .43)) * step(0., p.z) * texture2D(uNoise, vec2(p.x + p.z, p.y * 4.)).r; }
    else if (tl < ${f(SOCK - 0.002)}) { c = kit(5).rgb; gRough = .74; c = mix(c, trim, band(.566, .584, tl) + band(.6, .618, tl)); gBump = .0002 * sin(ax * 900.); }
    else { c = mix(trim, vec3(.9), .5); gRough = .88; float rib = clamp(1. - fwidth(p.x) * 260., 0., 1.); gBump = .0005 * rib * sin(atan(p.z - .006, ax - ${f(FOOTX)}) * 46.); c *= 1. - .3 * seam(tl - ${f(SOCK + 0.047)}, .0012); }
    if (p.y < -.12) { float g = p.x > 0. ? hurt.w : hurt.z; if (g > 0.) { float d = abs(tl - .6) + .09 * (grit.r - .5); c = mix(c, vec3(.25, .04, .26), .72 * smoothstep(.15, .02, d)); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(tl - .65) - .08 - .16 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
  } else if (part == ${PART.GLOVE}) { vec2 q = vec2(ax, p.y) - ${SH}; float ta = dot(q, ${aD}), o = dot(q, vec2(-${aD}.y, ${aD}.x)), palm = 1. - past(-.02, o); c = kit(6).rgb; gRough = .42;
    float slash = band(-.012, .012, p.z + .55 * (ta - .625)); c = mix(c, trim, slash * past(.592, ta)); c = mix(c, edge, past(.694, ta)); c = mix(c, edge * .6 + .008, palm * past(.592, ta)); c = mix(c, edge, band(.56, .592, ta)); c *= 1. - .4 * max(seam(ta - .5935, .001), seam(p.z + .55 * (ta - .625) - .014, .0008)); gBump = .0014 * band(.56, .592, ta) + .001 * slash + .0008 * grit.b; }
  else if (part == ${PART.SHOE}) { float y = p.y - ${f(SOLEY)}, dx = ax - ${f(FOOTX)}; c = kit(7).rgb; gRough = .3; vec3 dark = vec3(.022, .022, .027);
    float top_ = past(.052 - .25 * (p.z + .06) * step(-.06, p.z), y) * (1. - past(.03, abs(dx - .002))) * band(-.15, .0, p.z); c = mix(c, trim, top_); float rim_ = top_ * past(.0235, abs(dx - .002)); c = mix(c, edge, rim_); // the laced panel
    float k_ = (p.z + .125) / .1; if (k_ > 0. && k_ < 1. && top_ > .5) { float l = abs(fract(k_ * 5.) - .5), lc = smoothstep(.16, .26, l) * (1. - past(.021, abs(dx - .002))); c = mix(edge, c, 1. - lc); gBump += .0016 * lc; }
    c = mix(c, trim, .9 * band(-.004, .006, dx * 0. + p.z - .012 - .5 * (y - .05)) * band(.024, .075, y)); c = mix(c, trim, .9 * band(.016, .026, p.z - .012 - .5 * (y - .05)) * band(.024, .075, y)); // two slim bars at the heel
    c = mix(c, dark, (1. - past(-.17, p.z + .3 * (y - .03))) * (1. - past(.055, y))); c = mix(dark, c, past(.0215, y)); if (p.z > .045 && y > .1) c = trim; if (y < .021) gRough = .6; }
  else if (part == ${PART.FACE}) { c = flesh(); gBump = .0008 * grit.r; float cheek = smoothstep(.03, .008, length(vec2(ax - .05, p.y - .69))); c = mix(c, c * vec3(1.12, .8, .74), .35 * cheek);
    if (more.w > .5) c = mix(c, vec3(.02), .9 * band(.7, .713, p.y - .1 * abs(ax - .042)) * band(.026, .062, ax) * step(p.z, -.05));
    float jaw = smoothstep(.7, .66, p.y) * step(p.z, -.02); c = mix(c, kit(9).rgb, .22 * jaw * (.5 + grit.a)); c = mix(c, c * vec3(.95, .55, .55), .7 * band(.647, .6765, p.y) * step(ax, .026) * step(p.z, -.088)); c *= 1. - .85 * band(.6605, .6645, p.y - .05 * ax) * step(ax, .025) * step(p.z, -.085); if (more.y > .5) c = mix(c, vec3(.35, .06, .3), .55 * smoothstep(.03, .012, length(vec2(ax - .035, p.y - .728)))); }
  else if (part == ${PART.HELMET}) { float rise_ = 0.; bool shell = length((p - vec3(0., .738, .016)) / vec3(.113, .122, .138)) > 1.07 || p.y < .64;
    if (!shell) { c = vec3(.03); gRough = .9; } else { c = kit(2).rgb; gRough = .13; gMetal = kit(2).a; vec3 st = kit(3).rgb; float top = max(step(.74, p.y), step(.06, p.z) * step(.676, p.y)); c = mix(c, st, top * (1. - past(.02, ax))); c = mix(c, trim, top * band(.0235, .029, ax)); vec2 w = vec2(-p.z + .035, p.y - .772); float sideOn = step(.07, ax), ink = 0.; int design = int(kit(3).a + .5);
      if (design == 0) ink = sideOn * past(-.075, w.x) * (1. - past(.1, w.x + abs(w.y) * 1.2)) * (1. - past(.012 + .2 * max(0., w.x + .075), abs(w.y - .02 * sin(w.x * 40.))));
      else if (design == 1) { vec2 q = (w + vec2(.004, -.004)) / .062; float z = q.x + .35 * q.y; ink = sideOn * max(band(-.05, 1.05, q.y) * band(-.32 - .1 * q.y, .3 - .28 * q.y, z), band(-1.1, .12, q.y) * band(-.3 - .28 * q.y, .3 + .1 * q.y, z + .22)); } // a bolt
      else if (design == 2) ink = top * (band(.034, .046, ax)) + sideOn * band(-.03, -.018, w.y) * past(-.09, w.x);
      else if (design == 3) { float jaw = (w.y + .035) / (.35 + .65 * smoothstep(-.03, .05, w.x)), saw_ = abs(fract(w.x * 26.) - .5) * 2.; ink = sideOn * past(-.02, w.x) * band(-.034 * saw_, .034 * (1. - saw_) + .004, jaw); ink = max(ink, sideOn * (1. - past(.012, length((w - vec2(.045, .025)) * vec2(1., 1.5))))); c = mix(c, vec3(.75, .02, .04), sideOn * past(-.02, w.x) * band(-.04, .04, jaw) * (1. - ink)); c = mix(c, vec3(.97), ink); ink = 0.; } // jaws
      else { float r = length(w), a = mod(atan(w.x, w.y) + .6283, 1.2566) - .6283; vec2 q = r * vec2(cos(a), abs(sin(a))); ink = sideOn * past(0., -(.945 * q.y + .3286 * (q.x - .05))); ink = max(ink, sideOn * band(.056, .063, r)); }
      c = mix(c, st, clamp(ink, 0., 1.));
      float cut_ = 0., zc = p.z - .002; if (p.y > .84) { float hx = max(abs(zc) - .066, (ax + abs(zc) * .32 - .062) * .95); cut_ = seam(hx, .0014); rise_ += .0016 * smoothstep(.002, -.004, hx); } // the panel on top
      cut_ = max(cut_, sideOn * seam(length(vec2(p.z - .012, p.y - .69)) - .058, .0011) * step(p.y, .748)); // round the ear
      cut_ = max(cut_, .8 * step(.03, p.z) * seam(p.y - .667 - .1 * max(0., ax - .05), .0011));
      float ear = sideOn * (1. - past(.0155, length(vec2(p.z - .012, p.y - .708)))); cut_ = max(cut_, ear); float vent = step(.055, ax) * step(p.y, .872) * (1. - past(0., min(rbox(vec2(p.z + .035 + .4 * (p.y - .84), p.y - .842), vec2(.02, .0055), .005), rbox(vec2(p.z - .075 - .4 * (p.y - .835), p.y - .838), vec2(.02, .0055), .005)))); cut_ = max(cut_, vent);
      c *= 1. - .82 * cut_; gRough = mix(gRough, .7, cut_); gMetal *= 1. - cut_;
      float bumper = step(p.z, -.118) * band(.779, .815, p.y) * (1. - past(.05, ax)); c = mix(c, trim, bumper); gMetal *= 1. - bumper; gRough = mix(gRough, .4, bumper);
      vec2 o = vec2(ax - .079, abs(p.y - .688) - .088); float lip = step(p.z, -.045) * (1. - past(.0055, max(o.x, o.y))); c = mix(c, vec3(.02), lip); gRough = mix(gRough, .7, lip); gMetal *= 1. - lip; gBump = rise_; } }
  else if (part == ${PART.MASK}) { c = mix(edge, vec3(.1), .3); gRough = .32; gMetal = .25; }
  else if (part == ${PART.CLIP}) { c = vec3(.3, .31, .34); gRough = .4; gMetal = .15; }
  else if (part == ${PART.HAIR}) { c = kit(9).rgb * (1.1 + .9 * smoothstep(.55, .5, p.y)); gRough = .5; gShade = vec3(.3); float a_ = atan(p.x, p.z + .02), k_ = clamp(1.3 - fwidth(a_) * 30., 0., 1.); gBump = k_ * .0016 * sin(a_ * 92. + 1.6 * sin(p.y * 46. + p.x * 30.)); c *= 1. + .35 * k_ * sin(a_ * 92. + 1.6 * sin(p.y * 46. + p.x * 30.)); }
  else if (part == ${PART.NECK}) { c = flesh(); gBump = .0008 * grit.r; }
  else if (part == ${PART.EYE} || part == ${PART.IRIS}) { // the same lids close over the white and the iris
    float ex = (ax - .0345) / .0172, ey = p.y - .7275, up_ = .0058 - .0052 * ex * ex + .0018 * ex, lo_ = -.0072 + .0046 * ex * ex + .0008 * ex, lid = max(past(up_, ey), 1. - past(lo_, ey));
    if (part == ${PART.EYE}) { c = vec3(.8, .79, .77); c *= .78 + .22 * smoothstep(.006, -.004, ey - up_ + .006); } else { float r = length(vec2(ax - .0335, ey + .001)); c = mix(vec3(.004), mix(vec3(.2, .095, .035), vec3(.05, .02, .01), smoothstep(.0055, .0105, r)), past(.0046, r)); }
    gRough = .06; float lash = band(up_ - .0016, up_ + .0012, ey); c = mix(c, flesh() * .72, lid); gRough = mix(.06, .5, lid); c = mix(c, vec3(.012), lash); }
  else if (part == ${PART.CROSS}) { c = vec3(.012); gRough = .4; }
  else if (part == ${PART.BROW}) { c = kit(9).rgb; gRough = .9; }
  else { c = mix(trim, vec3(.85), .5); gRough = .6; }
  c *= mix(gShade, vec3(1.), smoothstep(.0, .92, vOpen)); // creases, armpits, under the helmet
  { // what the game has rubbed into him so far
    vec4 dA = kit(13), dB = kit(14); float n1 = texture2D(uNoise, p.xy * 1.9 + p.z * 1.3 + vWho * .37).g, n2 = texture2D(uNoise, p.yx * 6.1 + p.z * 4. + vWho * .71).r, amt = 0.;
    if (part == ${PART.BODY} || part == ${PART.SHORTS}) { vec2 q = vec2(ax, p.y) - ${SH}; float ta = dot(q, ${aD}), tl = dot(vec2(ax, p.y) - vec2(.1, -.04), ${lD}); if (ta > .14 && abs(dot(q, vec2(-${aD}.y, ${aD}.x))) < .11) amt = dB.y; else amt = mix(max(dA.z * (.62 + .5 * smoothstep(.22, .4, tl) * smoothstep(.62, .5, tl)), dA.w * smoothstep(.45, .8, tl)), mix(dA.x, dA.y, smoothstep(-.05, .05, p.z)) * (.75 + .35 * smoothstep(.1, .3, abs(p.y - .25))), smoothstep(-.16, .02, p.y)); }
    else if (part == ${PART.GLOVE}) amt = dB.y; else if (part == ${PART.SHOE}) amt = dA.w; else if (part == ${PART.HELMET} || part == ${PART.MASK}) amt = dB.x * .8; else if (part == ${PART.FACE}) amt = dB.x * .5;
    if (amt > .01) { float m = smoothstep(1. - amt * .82, 1.12 - amt * .55, n1 * .72 + n2 * .4), g = smoothstep(.35, .7, texture2D(uNoise, p.xy * .9 + vWho * .13 + 4.).r) * (1. - uSnow); vec3 soil = mix(mix(vec3(.15, .07, .024), vec3(.075, .14, .018), g), vec3(.8, .88, .96), uSnow); if (part == ${PART.HELMET}) { float s_ = smoothstep(.62, .75, texture2D(uNoise, vec2(p.y * 9. + p.z, p.z * 1.2 + ax)).r + .3 * amt); c = mix(c, c * .55 + .1, s_ * amt * .8); gRough = mix(gRough, .55, s_ * amt); } c = mix(c, soil * (.7 + .6 * n2), m * .88); gRough = mix(gRough, .9, m); gMetal *= 1. - m; gBump += .0016 * m * n2; gMud = m; }
  }
  float w = uWet * step(gRough, 1.); if (w > 0.) { if (gRough > .6) c *= 1. - .3 * w; gRough = mix(gRough, gRough * gWetness, w); }
  return c;
}
vec3 bump(vec3 n, vec3 v, float h) { vec3 x = dFdx(v), y = dFdy(v), r1 = cross(y, n), r2 = cross(n, x); float d = dot(x, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
`;
const FRAG = [
  ['clipping_planes_fragment', 'if (uNear < 0. || (vWho > .5 && uNear > 0.)) { float d = 1. / gl_FragCoord.w, nr = abs(uNear); if (d < nr && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .005837)))) > smoothstep(nr * .5, nr, d)) discard; }'],
  ['color_fragment', 'diffuseColor.rgb = dressed();'], ['roughnessmap_fragment', 'float roughnessFactor = clamp(gRough, .04, 1.);'], ['metalnessmap_fragment', 'float metalnessFactor = gMetal;'],
  ['normal_fragment_maps', 'normal = bump(normal, -vViewPosition, gBump);'],
  ['lights_fragment_maps', '#include <lights_fragment_maps>\n iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(.33, .47, .2))), .55);'], // white kits stay white under a blue sky
  // a cool light over one shoulder and a fainter one over the other pick him out from the background
  ['emissivemap_fragment', 'float fr = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), kick = smoothstep(.05, .95, dot(normal, vec3(.82, .5, 0.))) + .55 * smoothstep(.2, 1., dot(normal, vec3(-.9, .35, 0.))); totalEmissiveRadiance += gGlow + uRim * (.22 * (1. - gMud) + diffuseColor.rgb) * fr * fr * (.18 + 1.5 * kick) * (.4 + .6 * vOpen); vec4 lt = kit(12); totalEmissiveRadiance += lt.rgb * lt.a * (.06 + fr * fr * 1.4);'],
];

// Shirt numbers 1 to 50, ten to a row: red is the numeral, green the numeral and its outline. The bottom row is the name of the game.
const DIGITS = { 0: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0]], 1: [[0.12, 0.2, 0.55, 0, 0.55, 1], [0.1, 1, 1, 1]], 2: [[0, 0.27, 0, 0, 1, 0, 1, 0.44, 0, 0.8, 0, 1, 1.05, 1]], 3: [[0, 0.24, 0, 0, 1, 0, 1, 0.48, 0.35, 0.48], [1, 0.48, 1, 1, 0, 1, 0, 0.76]], 4: [[0.76, 1, 0.76, 0, 0, 0.7, 1.15, 0.7]], 5: [[1, 0, 0, 0, 0, 0.43, 1, 0.43, 1, 1, 0, 1, 0, 0.77]], 6: [[1, 0.24, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0.47, 0, 0.47]], 7: [[0, 0.22, 0, 0, 1, 0, 0.36, 1]], 8: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0], [0, 0.47, 1, 0.47]], 9: [[0, 0.76, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0.53, 1, 0.53]] };
function numerals(c) {
  c.fillStyle = '#000'; c.fillRect(0, 0, 1000, 720); c.lineJoin = 'bevel'; c.lineCap = 'butt';
  for (let i = 0; i < 50; i++) for (const [w, ink] of [[27, '#0f0'], [16, '#ff0']]) [...String(i + 1)].forEach((d, k, all) => {
    const x = (i % 10) * 100 + 50 + (all.length > 1 ? (k ? 23 : -23) : 0) - 12, y = Math.floor(i / 10) * 120 + 26; c.lineWidth = w; c.strokeStyle = ink; c.lineCap = w > 20 ? 'square' : 'butt';
    for (const l of DIGITS[d]) { c.beginPath(); for (let q = 0; q < l.length; q += 2) c.lineTo(x + l[q] * 24, y + l[q + 1] * 68); c.stroke(); }
  });
  c.font = `96px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f00'; c.fillText('GRIDBLOCKED', 500, 664, 960);
}

// ---- cartoon injuries that stick out, worn by the runner only
const tint = (g, hex) => { const n = g.index ? g.toNonIndexed() : g, c = new T.Color(hex), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new T.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n; };
const ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 14, 10).scale(x, y, z);
const snapped = () => { const shaft = [[0, -0.05], [0.026, -0.03], [0.022, 0.06], [0.024, 0.15], [0.034, 0.185], [0, 0.19]].map(([r, y]) => new T.Vector2(r, y)); return mergeGeometries([tint(new T.LatheGeometry(shaft, 10), 0xfff3da), tint(ball(0.036).translate(-0.024, 0.19, 0), 0xfff8e8), tint(ball(0.036).translate(0.024, 0.19, 0), 0xfff8e8)].map((g) => g.rotateZ(1.05).translate(0.03, 0, 0)).concat(tint(ball(0.052, 1, 0.8, 1), 0xb00016), tint(ball(0.026).translate(0.04, 0.03, 0.02), 0xd8142c))); };
const lump = () => mergeGeometries([tint(ball(0.05, 1, 0.9, 1), 0x7a2a9c), tint(ball(0.03).translate(0.028, 0.012, -0.03), 0xc060e8)]);
const WOUNDS = [['armL', 5, 7, 3], ['armR', 6, 8, 4], ['legL', 11, 13, 9], ['legR', 12, 14, 10]].flatMap(([part, a, b, c]) => [{ part, grade: 1, a, b: c, t: 0.12, bruise: 1 }, { part, grade: 2, a, b, t: 0.45 }]);

const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], M = new T.Matrix4(), P = new T.Vector3();
const TWIST = 1.5; // where a foot points once the shin has gone

export class Players {
  constructor(scene, { fine = 0.018, coarse = 0.03 } = {}) {
    const tex = (w) => { const t = new T.DataTexture(new Float32Array(w * MAX * 4), w, MAX, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
    this.bones = tex(BW); this.kit = tex(KW);
    const atlas = canvas(1000, 720, numerals, false); atlas.anisotropy = 4;
    const uniforms = { uBones: { value: this.bones }, uKit: { value: this.kit }, uNums: { value: atlas }, uNear: NEAR, uRim: RIM, uSnow: SNOW, uTime: AIR.uTime };
    this.mat = lit({}, { key: 'player', end: 'moving', uniforms, vs: VS, fs: FS, v: [['beginnormal_vertex', 'pose(); vec3 objectNormal = normalize(vec3(dot(b0.xyz, normal), dot(b1.xyz, normal), dot(b2.xyz, normal)));'], ['begin_vertex', BEGIN]], f: FRAG });
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', 'pose(); ' + BEGIN); }; depth.customProgramCacheKey = () => 'player-shadow';
    this.detail = [fine, coarse]; const make = (h, fit) => { const g = new T.InstancedBufferGeometry().copy(sculptPlayer(h, fit)), who = new T.InstancedBufferAttribute(new Float32Array(MAX), 1); who.setUsage(T.DynamicDrawUsage); g.setAttribute('who', who); g.instanceCount = 0; const m = new T.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = -1; scene.add(m); return m; };
    this.fine = make(fine); this.coarse = make(coarse); this.coarse.castShadow = this.fine.receiveShadow = this.coarse.receiveShadow = true; this.coarse.customDepthMaterial = depth; this.coarse.layers.enable(1);
    this.make = make; this.suits = {}; this.suit = null;
    // the light body does the distance, every shadow and every reflection
    const g = this.coarse.geometry; this.all = 0; this.far = 0; this.coarse.onBeforeRender = (r, s, cam) => { g.instanceCount = cam.isMirror ? this.all : this.far; }; this.coarse.onBeforeShadow = () => { g.instanceCount = this.all; };
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sheer({ color: 0x000000, map: canvas(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.62)'); r.addColorStop(0.5, 'rgba(255,255,255,.24)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }) }, { key: 'blob' }), MAX * 3); this.blobs.frustumCulled = false; this.blobs.renderOrder = 6; scene.add(this.blobs);
    // the football
    const pts = Array.from({ length: 19 }, (_, i) => { const u = i / 18 * 2 - 1; return new T.Vector2(0.086 * Math.pow(1 - Math.abs(u) ** 2.1, 0.72), u * 0.15); }), box = (x, y, z, px, py, pz) => new T.BoxGeometry(x, y, z).translate(px, py, pz), ringAt = (y, a, b) => new T.CylinderGeometry(a, b, 0.017, 20, 1, true).translate(0, y, 0);
    const bg = mergeGeometries([tint(new T.LatheGeometry(pts, 20), 0x7a3415), tint(box(0.008, 0.09, 0.008, 0, 0, 0.0865), 0xffffff), ...[-3, -2, -1, 0, 1, 2, 3].map((k) => tint(box(0.03, 0.006, 0.009, 0, k * 0.012, 0.0862), 0xffffff)), tint(ringAt(0.085, 0.0655, 0.0725), 0xffffff), tint(ringAt(-0.085, 0.0725, 0.0655), 0xffffff)]);
    this.ball = new T.Mesh(bg, lit({ vertexColors: true, roughness: 0.5 }, { key: 'ball', end: 'moving' })); this.ball.castShadow = true; scene.add(this.ball);
    const vm = lit({ vertexColors: true, roughness: 0.18 }, { key: 'ball', end: 'moving' }), sn = snapped(), lp = lump(); this.wounds = WOUNDS.map((w) => { const m = new T.Mesh(w.bruise ? lp : sn, vm); m.castShadow = true; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return { ...w, m }; });
    // what he carries when he is not dressed for football
    const ends = (u) => (Math.abs(u) > 0.72 ? 0x18a4d8 : Math.abs(u) > 0.6 ? 0x14264e : 0xf4f4f0), egg = new T.LatheGeometry(Array.from({ length: 25 }, (_, i) => { const u = i / 24 * 2 - 1; return new T.Vector2(0.098 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.2)), u * 0.148); }), 24).toNonIndexed(), paint = (g, pick) => { const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new T.Color(); for (let i = 0; i < p.count; i += 3) { c.setHex(pick((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)), Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2)))); for (let k = 0; k < 9; k += 3) a.set([c.r, c.g, c.b], i * 3 + k); } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    const q = (1 + Math.sqrt(5)) / 2, fives = [[0, 1, q], [0, -1, q], [0, 1, -q], [0, -1, -q], [1, q, 0], [-1, q, 0], [1, -q, 0], [-1, -q, 0], [q, 0, 1], [-q, 0, 1], [q, 0, -1], [-q, 0, -1]].map((v) => new T.Vector3(...v).normalize()), V_ = new T.Vector3();
    this.balls = { rugby: paint(egg, (x, y, z, a, b) => ends((a + b) / 2 / 0.148)), soccer: paint(new T.IcosahedronGeometry(0.104, 7), (x, y, z) => { V_.set(x, y, z).normalize(); return Math.max(...fives.map((v) => v.dot(V_))) > 0.945 ? 0x16161c : 0xf6f6f4; }) }; this.balls[''] = bg;
    this.C = new T.Color(); this.glow = new Float32Array(MAX * 4);
  }
  // The body for a costume is cut the first time somebody puts it on.
  wear(fit) {
    const S = this.suits; if (this.suit) this.suit.fine.visible = this.suit.coarse.visible = false; this.suit = null; this.ball.geometry = this.balls[fit || '']; if (!fit) return;
    if (!S[fit]) { const scene = this.ball.parent, fine = this.make(this.detail[0], fit), coarse = this.make(this.detail[1], fit), g = coarse.geometry; fine.receiveShadow = coarse.receiveShadow = coarse.castShadow = true; coarse.customDepthMaterial = this.coarse.customDepthMaterial; coarse.layers.enable(1); fine.geometry.instanceCount = 1; S[fit] = { fine, coarse, far: 0 }; coarse.onBeforeRender = (r, s, cam) => { g.instanceCount = cam.isMirror ? 1 : S[fit].far; }; coarse.onBeforeShadow = () => { g.instanceCount = 1; }; }
    this.suit = S[fit]; this.suit.fine.visible = this.suit.coarse.visible = true;
  }
  rim(v) { RIM.value.fromArray(v); }

  paint(world, foe, hero = HERO) {
    this.wear(hero.fit); this.crew = [world.player, ...world.defenders];
    const all = [world.player, ...world.defenders], k = this.kit.image.data, C = this.C; this.scales = all.map((a) => a.body.scale); this.wide = all.map((a) => (a.kind === 'big' ? 1.2 : a.kind === 'backer' ? 1.05 : 1)); this.glow.fill(0);
    all.forEach((a, i) => {
      const kit = i ? KITS[foe] : hero, set = (c, hex, w = 0) => { C.setHex(hex); k.set([C.r, C.g, C.b, w], (i * KW + c) * 4); }, tell = i && TELLS[a.kind], n = i ? { big: 40, backer: 20, diver: 10, missile: 30 }[a.kind] + (i * 3) % 10 : 21, s = i ? (i * 5 + 1) % SKINS.length : 0;
      set(0, kit.jersey, n % 10); set(1, kit.trim, Math.floor(n / 10)); set(2, tell || kit.helmet, kit.metal ?? 0.12); set(3, tell ? kit.jersey : kit.stripe, kit.decal || 0); set(4, kit.pants, i ? 0 : FITS[hero.fit]?.id || 0); set(5, kit.sock); set(6, kit.glove); set(7, kit.shoe); set(8, SKINS[s]); set(9, HAIR[s], kit.under || 0); k.fill(0, (i * KW + 10) * 4, (i * KW + 15) * 4); set(15, kit.edge ?? 0x15161c, i ? (i * 7 + 2) % 3 === 0 ? 1 : 0 : 1); k[(i * KW + 11) * 4 + 3] = i % 3 === 0 ? 1 : 0;
    });
  }

  // One bone: from joint o, up axis u, right-ish axis r, scales; rest leans (sa, ca) for limbs.
  bone(i, b, o, ux, uy, uz, rx, ry, rz, s, w, sa = 0, ca = 1) {
    let l = Math.hypot(ux, uy, uz) || 1; Y[0] = ux / l; Y[1] = uy / l; Y[2] = uz / l; let d = rx * Y[0] + ry * Y[1] + rz * Y[2]; X[0] = rx - d * Y[0]; X[1] = ry - d * Y[1]; X[2] = rz - d * Y[2]; l = Math.hypot(X[0], X[1], X[2]);
    if (l < 1e-4) { const a = Math.abs(Y[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]; d = a[0] * Y[0] + a[2] * Y[2]; for (let c = 0; c < 3; c++) X[c] = a[c] - d * Y[c]; l = Math.hypot(X[0], X[1], X[2]); }
    X[0] /= l; X[1] /= l; X[2] /= l; Z[0] = X[1] * Y[2] - X[2] * Y[1]; Z[1] = X[2] * Y[0] - X[0] * Y[2]; Z[2] = X[0] * Y[1] - X[1] * Y[0];
    const D = this.bones.image.data, q = BIND[b], sw = s * w; let e = (i * BW + b * 3) * 4;
    for (let c = 0; c < 3; c++, e += 4) { const m0 = sw * X[c] * ca - s * Y[c] * sa, m1 = sw * X[c] * sa + s * Y[c] * ca, m2 = sw * Z[c]; D[e] = m0; D[e + 1] = m1; D[e + 2] = m2; D[e + 3] = o[c] - m0 * q[0] - m1 * q[1] - m2 * q[2]; }
  }
  // snap: joints; meta: n, injuries, held, hand
  draw(snap, meta, cam, gore, time) {
    const n = meta.n, inj = meta.injuries || {}, G = (k) => (gore ? inj[k] || 0 : 0), K = this.kit.image.data, [sA, cA] = [REST.arm[0], -REST.arm[1]], [sL, cL] = [REST.leg[0], -REST.leg[1]], o = [0, 0, 0], u = [0, 0, 0], v = [0, 0, 0], h = [0, 0, 0], sh = [0, 0, 0], hp = [0, 0, 0], sp = [0, 0, 0], hd = [0, 0, 0], near = [], far = [], hid = [];
    const fx = -cam.matrixWorld.elements[8], fy = -cam.matrixWorld.elements[9], fz = -cam.matrixWorld.elements[10], cp = cam.position; let blob = 0;
    for (let i = 0; i < n; i++) {
      const b = i * N * 3, s = this.scales[i], w = this.wide[i], at = (j, t) => { t[0] = snap[b + j * 3]; t[1] = snap[b + j * 3 + 1]; t[2] = snap[b + j * 3 + 2]; return t; }, dir = (a, e, t) => { a = b + a * 3; e = b + e * 3; const x = snap[a] - snap[e], y = snap[a + 1] - snap[e + 1], z = snap[a + 2] - snap[e + 2], l = Math.hypot(x, y, z) || 1; t[0] = x / l; t[1] = y / l; t[2] = z / l; return t; };
      dir(J.SHR, J.SHL, sh); dir(J.HPR, J.HPL, hp); dir(J.CHEST, J.PELVIS, sp); dir(J.HEAD, J.CHEST, hd);
      const up = Math.max(0, Math.min(1, (sp[1] - 0.5) / 0.35)) * 0.6; // on his feet he keeps his eyes level
      at(J.HEAD, o); for (let c = 0; c < 3; c++) o[c] += (snap[b + J.CHEST * 3 + c] - o[c]) * 0.17; // chin over the collar
      { const yaw = snap[snap.length - n * 2 + i], c = Math.cos(yaw), q = Math.sin(yaw), ux = hd[0] * (1 - up), uy = hd[1] * (1 - up) + up, uz = hd[2] * (1 - up), l = Math.hypot(ux, uy, uz) || 1, fx_ = (uy * sh[2] - uz * sh[1]) / l, fy_ = (uz * sh[0] - ux * sh[2]) / l, fz_ = (ux * sh[1] - uy * sh[0]) / l; // the way he is looking
        this.bone(i, 0, o, ux, uy, uz, sh[0] * c + fx_ * q, sh[1] * c + fy_ * q, sh[2] * c + fz_ * q, s, 1); }
      this.bone(i, 1, at(J.CHEST, o), ...sp, ...sh, s, w); this.bone(i, 2, at(J.PELVIS, o), ...sp, ...hp, s, w);
      for (let k = 0; k < 2; k++) { // k: 0 left, 1 right. Limbs roll so that elbows and knees bend the way they are built to
        const m = k ? 1 : -1; let r = sh; dir(J.SHL + k, J.ELL + k, u); dir(J.ELL + k, J.HAL + k, v); h[0] = u[1] * v[2] - u[2] * v[1] + r[0] * 0.3; h[1] = u[2] * v[0] - u[0] * v[2] + r[1] * 0.3; h[2] = u[0] * v[1] - u[1] * v[0] + r[2] * 0.3;
        this.bone(i, 3 + k, at(J.SHL + k, o), ...u, ...h, s, w, m * sA, cA); this.bone(i, 5 + k, at(J.ELL + k, o), ...v, ...h, s, w, m * sA, cA);
        r = hp; dir(J.HPL + k, J.KNL + k, u); dir(J.KNL + k, J.FTL + k, v); h[0] = -(u[1] * v[2] - u[2] * v[1]) + r[0] * 0.5; h[1] = -(u[2] * v[0] - u[0] * v[2]) + r[1] * 0.5; h[2] = -(u[0] * v[1] - u[1] * v[0]) + r[2] * 0.5;
        this.bone(i, 7 + k, at(J.HPL + k, o), ...u, ...h, s, w, m * sL, cL); this.bone(i, 9 + k, at(J.KNL + k, o), ...v, ...h, s, w, m * sL, cL);
        if (!i && G(k ? 'legR' : 'legL') === 2) { const c = Math.cos(TWIST), q = Math.sin(TWIST) * m, zx = h[1] * v[2] - h[2] * v[1], zy = h[2] * v[0] - h[0] * v[2], zz = h[0] * v[1] - h[1] * v[0]; h[0] = h[0] * c - zx * q; h[1] = h[1] * c - zy * q; h[2] = h[2] * c - zz * q; }
        this.bone(i, 11 + k, at(J.FTL + k, o), v[0], v[1] + 0.6, v[2], ...h, s, Math.sqrt(w));
        const y = o[1]; if (y < 0.55) { M.makeScale(0.34 * s, 1, 0.42 * s).setPosition(o[0], 0.016 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob, M); this.C.setScalar(0); blob++; }
      }
      at(J.PELVIS, o); { const k = (1.15 - 0.45 * Math.min(1, o[1])) * s; M.makeScale(k, 1, k).setPosition(o[0], 0.015 + blob * 0.00004, o[2]); this.blobs.setMatrixAt(blob++, M); }
      const e = (i * KW + 10) * 4; if (!i) { K[e] = G('armL'); K[e + 1] = G('armR'); K[e + 2] = G('legL'); K[e + 3] = G('legR'); K[e + 4] = G('ribs'); } K[e + 5] = snap[snap.length - n + i]; K.set(this.glow.subarray(i * 4, i * 4 + 4), e + 8);
      { const a = this.crew?.[i], g = a?.grime, W = this.windy ||= new Float32Array(MAX * 3), dt = Math.max(0.004, meta.real || 0.016), v = Math.min(14, Math.hypot(o[0] - W[i * 3], o[2] - W[i * 3 + 1]) / dt); W[i * 3] = o[0]; W[i * 3 + 1] = o[2]; if (v < 13.9) W[i * 3 + 2] += (Math.min(1, v / 9.5) - W[i * 3 + 2]) * Math.min(1, dt * 5); if (g) { K[e + 12] = g[0]; K[e + 13] = g[1]; K[e + 14] = g[2]; K[e + 15] = g[3]; K[e + 16] = g[4]; K[e + 17] = g[5]; } K[e + 18] = W[i * 3 + 2]; }
      const z = (o[0] - cp.x) * fx + (o[1] - cp.y) * fy + (o[2] - cp.z) * fz; if (i && z < -1) hid.push(i); else near.push([z, i]);
    }
    near.sort((a, b) => a[0] - b[0]); while (near.length && (near.length > NEAREST || near[near.length - 1][0] > FAR)) { const q = near.pop(); far.push(q[1]); } // sorted far to near; the runner is always close
    if (this.suit) { const k = near.findIndex((q) => q[1] === 0), D = this.suit; D.fine.visible = k >= 0; D.far = k < 0 ? 1 : 0; if (k >= 0) near.splice(k, 1); else far.splice(far.indexOf(0), 1); }
    const A = this.fine.geometry, B = this.coarse.geometry; near.forEach((q, i) => (A.attributes.who.array[i] = q[1])); [...far, ...near.map((q) => q[1]), ...hid].forEach((q, i) => (B.attributes.who.array[i] = q)); A.instanceCount = near.length; this.far = far.length; this.all = n - (this.suit ? 1 : 0);
    A.attributes.who.needsUpdate = B.attributes.who.needsUpdate = this.bones.needsUpdate = this.kit.needsUpdate = true; this.blobs.count = blob; this.blobs.instanceMatrix.needsUpdate = true;
    for (const w of this.wounds) {
      if (!(w.m.visible = G(w.part) >= w.grade && !(w.bruise && G(w.part) === 2))) continue; const g = (j, c) => snap[j * 3 + c], { a, b, t } = w, side = a % 2 ? 1 : -1, leg = a > 8, k = (w.bruise ? 1 + 0.09 * Math.sin(time * 9) : 1) * (leg ? 1.25 : 1);
      const up = new T.Vector3(g(a, 0) - g(b, 0), g(a, 1) - g(b, 1), g(a, 2) - g(b, 2)).normalize(), rt = new T.Vector3(sh0(g, 0), sh0(g, 1), sh0(g, 2)).multiplyScalar(side); rt.addScaledVector(up, -rt.dot(up)).normalize(); const zz = new T.Vector3().crossVectors(rt, up); M.makeBasis(rt.multiplyScalar(k), up.multiplyScalar(k), zz.multiplyScalar(k)).setPosition(g(a, 0) + (g(b, 0) - g(a, 0)) * t, g(a, 1) + (g(b, 1) - g(a, 1)) * t, g(a, 2) + (g(b, 2) - g(a, 2)) * t); w.m.matrix.copy(M); w.m.matrixWorldNeedsUpdate = true;
    }
  }
}
const sh0 = (g, c) => g(J.SHL, c) - g(J.SHR, c);
