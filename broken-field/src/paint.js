// What colour everything on a player is. His folds, seams, laces and face come with the body; this paints kit,
// skin, damage and dirt over them, placed by where a point sits on the standing figure.
import { FITS, PART, REST, VEE, FOOTX, SOLEY } from './rig.js';
const FONT = '"Lilita One", "Arial Black", Impact, sans-serif', f = (v) => v.toFixed(5), aD = `vec2(${f(REST.arm[0])}, ${f(REST.arm[1])})`, lD = `vec2(${f(REST.leg[0])}, ${f(REST.leg[1])})`, SH = `vec2(${f(REST.shoulder[0])}, ${f(REST.shoulder[1])})`, of = (k) => `(rug ? ${f(FITS.rugby[k])} : ${f(FITS.soccer[k])})`;

export const PAINT = `varying vec3 vRest, vB0, vB1, vB2; varying vec2 vUv2; varying float vOpen; varying vec3 vTurn; flat varying float vWho, vPart, vDrawn, vKind; uniform highp sampler2D uKit; uniform sampler2D uNums, uForm, uPaint; uniform float uNear, uSnow; uniform vec3 uRim;
float gOpen = 1.; vec3 gMask = vec3(0.); float gRough = .7, gMetal = 0., gBump = 0., gWetness = .5; float gMud = 0.; vec3 gGlow = vec3(0.), gShade = vec3(.4, .36, .46);
vec4 kit(int i) { return texelFetch(uKit, ivec2(i, int(vWho + .5)), 0); }
float band(float a, float b, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v) - smoothstep(b - e, b + e, v); }
float past(float a, float v) { float e = fwidth(v) * .8 + 1e-5; return smoothstep(a - e, a + e, v); }
// A thin line where d is 0, fading out once it is finer than the picture can show.
float seam(float d, float w) { float e = fwidth(d) + 1e-5; return (1. - smoothstep(w, w + e, abs(d))) * min(1., 2.5 * w / e); }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 number(vec3 c, vec3 ink, vec3 edge, vec2 uv) { vec2 e = abs(uv - .5); if (max(e.x, e.y) > .5) return c; vec2 at = vec2(kit(0).a + uv.x, kit(1).a + 1. - uv.y) / vec2(10., 6.); vec2 t = texture2D(uNums, vec2(at.x, 1. - at.y)).rg; return mix(mix(c, edge, smoothstep(.35, .65, t.g)), ink, smoothstep(.35, .65, t.r)); }
vec3 flesh() { gRough = .44; gWetness = .35; gShade = vec3(.5, .27, .22); vec3 s = kit(8).rgb; float m = texture2D(uNoise, vRest.xy * 1.3 + vRest.z).g; return s * (.94 + .12 * m); }
// A badge of nowhere in particular.
vec3 crest(vec3 c, vec2 q, vec3 a, vec3 b) { float d = max(abs(q.x) - .85 + .5 * max(0., -q.y), abs(q.y) - 1.); c = mix(c, a, 1. - past(0., d)); c = mix(c, b, band(-.24, -.12, d)); return mix(c, b, (1. - past(-.34, d)) * step(0., sin(q.x * 5. + q.y * 5.))); }
// Blood and bruises on an arm or a leg: how far down it, and how bad it is.
vec3 harm(vec3 c, float at, float g, float z, vec4 grit) { if (g <= 0.) return c; float d = abs(at) + .07 * abs(z) + .09 * (grit.r - .5); c = mix(c, vec3(.27, .05, .3), .8 * smoothstep(.13, .03, d)); c = mix(c, vec3(.55, .1, .22), .5 * smoothstep(.05, .0, abs(d - .1))); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(at - .04) - .05 - .12 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } return c; }
vec3 bloodied(vec3 c, vec3 p, vec4 grit) { float k = kit(11).x; if (k <= 0.) return c; float r = smoothstep(.03, -.03, length((p.xy - vec2(.12, .2)) * vec2(1., .8)) - .022 * k - .08 * grit.g * grit.g); gRough = mix(gRough, .22, r); return mix(c, vec3(.36, 0., .012), r * .95); }
void wind(vec3 p) { float go = kit(14).z, t_ = uTime * (1.2 + 1.6 * go) + vWho; vec2 q = p.xy * vec2(1.3, 1.9) + p.z; gBump += .0075 * go * texture2D(uNoise, q + vec2(.12 * sin(t_), -t_ * .32)).r + .0035 * go * texture2D(uNoise, q * 2.3 + vec2(0., -t_ * .7)).g; } // it runs through loose cloth

// ---- football
vec3 jersey(vec3 p, float ax, vec4 grit, vec3 trim, vec3 edge) { vec3 c = kit(0).rgb;
    vec2 S_ = vec2(ax, p.y) - ${SH}; float ta = dot(S_, ${aD}), up_ = dot(S_, vec2(-${aD}.y, ${aD}.x)), vee = (${f(VEE[0])} + ${f(VEE[1])} * ax - p.y) * .66, ring = length(vec2(p.x, p.z * .95 + .012)); vec3 j = c; gRough = .72;
    float side = band(.128, 1., ax) * band(-.05, .055, p.z) * (1. - past(.34, p.y)); c = mix(c, j * .6, side); float holes = clamp(1.4 - fwidth(p.y) * 420., 0., 1.); c *= 1. - .3 * holes * mix(.35, 1., side) * smoothstep(.34, .2, length(fract(p.xy * 130.) - .5));
    c = mix(c, trim, step(.2, ax) * past(.4, p.y + .3 * max(0., ta)) * (band(.0, .027, ta) + band(.045, .072, ta)) * past(.034, up_) * (1. - past(.092, abs(p.z)))); c = mix(c, trim, past(.131, ta) * step(.2, ax));
    float neck_ = p.z < .02 ? 1. - past(.019, vee) : (1. - past(.101, ring)) * past(.515, p.y); c = mix(c, trim, neck_ * step(ax, .13));
    float lines = p.z < .02 ? seam(vee - .023, .0009) * step(ax, .13) : 0.; lines = max(lines, seam(ta - .126, .0008) * step(.2, ax)); c *= 1. - .35 * lines;
    if (p.z < -.02) { c = number(c, trim, edge, vec2(.5 - p.x / .205, (p.y - .186) / .207)); vec2 w = vec2(.5 - p.x / .15, (p.y - .399) / .018); if (max(abs(w.x - .5), abs(w.y - .5)) < .5) c = mix(c, trim, clamp(1.8 - fwidth(p.x) * 420., 0., 1.) * smoothstep(.35, .65, texture2D(uNums, vec2(w.x, w.y / 6.)).r)); }
    else if (p.z > .02) c = number(c, trim, edge, vec2(.5 + p.x / .262, (p.y - .2) / .272));
    wind(p); return bloodied(c, p, grit); }
vec3 trousers(vec3 p, float ax, vec4 grit, vec3 edge) { vec3 c; vec4 hurt = kit(10);
    vec2 H_ = vec2(ax, p.y) - vec2(.1, -.04); float tl = dot(H_, ${lD}), out_ = dot(H_, vec2(-${lD}.y, ${lD}.x)), half_ = mix(.036, .015, smoothstep(.02, .45, tl)), st = past(.035, out_) * (1. - past(half_, abs(p.z + .004))); c = kit(4).rgb; gRough = .55; c = mix(c, kit(3).rgb, st); c = mix(c, edge, st * past(half_ - .0085, abs(p.z + .004)));
    if (p.z < 0. && p.y > -.035 && p.y < .042) { float k_ = abs(fract((p.y + .035) / .026) * 2. - 1.); c = mix(c, vec3(.82), seam((ax - .013 * k_) * .7, .0014)); }
    if (p.y < -.12) { float g = p.x > 0. ? hurt.w : hurt.z; if (g > 0.) { float d = abs(tl - .6) + .09 * (grit.r - .5); c = mix(c, vec3(.25, .04, .26), .6 * smoothstep(.15, .02, d)); if (g > 1.5) { float r = smoothstep(.02, -.02, abs(tl - .65) - .08 - .16 * grit.g * grit.g); c = mix(c, vec3(.42, 0., .015), r); gRough = mix(gRough, .15, r); } } }
  return c; }
vec3 lid(vec3 p, float ax, vec3 trim) { vec3 c = vec3(1.); { bool shell = length((p - vec3(0., .738, .016)) / vec3(.1135, .1225, .1385)) > 1.04 || p.y < .64;
    if (!shell) { c = vec3(.03); gRough = .9; } else { c = kit(2).rgb; gRough = .16; gMetal = kit(2).a; vec3 st = kit(3).rgb; float top = max(step(.74, p.y), step(.06, p.z) * step(.676, p.y)); c = mix(c, st, top * (1. - past(.02, ax))); c = mix(c, trim, top * band(.0235, .029, ax)); vec2 w = vec2(-p.z + .035, p.y - .772); float sideOn = step(.07, ax), ink = 0.; int design = int(kit(3).a + .5);
      if (design == 0) ink = sideOn * past(-.075, w.x) * (1. - past(.1, w.x + abs(w.y) * 1.2)) * (1. - past(.012 + .2 * max(0., w.x + .075), abs(w.y - .02 * sin(w.x * 40.))));
      else if (design == 1) { vec2 q = (w + vec2(.004, -.004)) / .062; float z = q.x + .35 * q.y; ink = sideOn * max(band(-.05, 1.05, q.y) * band(-.32 - .1 * q.y, .3 - .28 * q.y, z), band(-1.1, .12, q.y) * band(-.3 - .28 * q.y, .3 + .1 * q.y, z + .22)); } // a bolt
      else if (design == 2) ink = top * (band(.034, .046, ax)) + sideOn * band(-.03, -.018, w.y) * past(-.09, w.x);
      else if (design == 3) { float jaw = (w.y + .035) / (.35 + .65 * smoothstep(-.03, .05, w.x)), saw_ = abs(fract(w.x * 26.) - .5) * 2.; ink = sideOn * past(-.02, w.x) * band(-.034 * saw_, .034 * (1. - saw_) + .004, jaw); ink = max(ink, sideOn * (1. - past(.012, length((w - vec2(.045, .025)) * vec2(1., 1.5))))); c = mix(c, vec3(.75, .02, .04), sideOn * past(-.02, w.x) * band(-.04, .04, jaw) * (1. - ink)); c = mix(c, vec3(.97), ink); ink = 0.; } // jaws
      else { float r = length(w), a = mod(atan(w.x, w.y) + .6283, 1.2566) - .6283; vec2 q = r * vec2(cos(a), abs(sin(a))); ink = sideOn * past(0., -(.945 * q.y + .3286 * (q.x - .05))); ink = max(ink, sideOn * band(.056, .063, r)); }
      c = mix(c, st, clamp(ink, 0., 1.)); vec2 o = vec2(ax - .079, abs(p.y - .688) - .088); float lip = step(p.z, -.045) * (1. - past(.0055, max(o.x, o.y))); c = mix(c, vec3(.02), lip); gRough = mix(gRough, .6, lip); gMetal *= 1. - lip;
      float bumper = step(p.z, -.118) * band(.781, .817, p.y) * (1. - past(.048, ax)); c = mix(c, trim, bumper); gMetal *= 1. - bumper; gRough = mix(gRough, .4, bumper); } } return c; }
// ---- rugby (1) and soccer (2)
vec3 shirt(bool rug, vec3 p, float ax, vec4 grit, vec3 trim, vec3 edge) {
  vec3 j = kit(0).rgb, c = j; vec2 S_ = vec2(ax, p.y) - ${SH}; float rise = 0., ta = dot(S_, ${aD}), off_ = abs(dot(S_, vec2(-${aD}.y, ${aD}.x))), slv = ${of('sleeve')}, hem = ${of('hem')} + .35 * ax * ax; gRough = .72;
  float nl = p.z < .02 ? (${f(VEE[0])} + ${f(VEE[1])} * ax - p.y) * .66 : length(vec2(p.x, p.z * .95 + .012)) + 2.2 * max(0., .54 - p.y) - .079, up_ = step(.4, p.y); nl = length(vec2(p.x, (p.z + .022) * .95)) - ${of('neck')} + max(0., .548 - p.y) * (p.z < -.02 ? 1. : 1.9) * ${of('dip')};
  bool onArm = ax > .185 && ta > .02 && off_ < .11; float lines = 0., end_ = slv - ta, low = p.y - hem, rag = (ax - .098 - .55 * (.545 - p.y)) * .88, raglan = step(.385, p.y) * step(p.y, .56) * step(.03, nl), stitch = .72 + .28 * step(.45, fract((p.y + ax) * 190.)); // sleeves set in from the neck
  if (rug) { float wht = raglan * seam(rag, .0017) * stitch, side = ax - (p.z > .02 ? .136 : .112) - .1 * max(0., .16 - p.y); wht = max(wht, step(p.y, .385) * (onArm ? 0. : 1.) * seam(side, .0017) * stitch); wht = max(wht, step(.0, side) * (onArm ? 0. : 1.) * seam(p.y - .17 - .12 * (ax - .11), .0016) * stitch); c = mix(c, trim, wht); rise += .0012 * wht; // white stitching shows where it is put together
    if (onArm) c = mix(c, trim, max(band(.004, .012, end_), band(.018, .023, end_))); c = mix(c, trim, up_ * (1. - past(.014, nl)));
    if (p.x < 0. && onArm && dot(S_, vec2(-${aD}.y, ${aD}.x)) > 0.) { vec2 q = vec2(p.z / .021, (ta - .132) / .0135); if (max(abs(q.x), abs(q.y)) < 1.) c = mix(vec3(.02, .16, .62), vec3(.92), 1. - past(.17, abs(abs(q.x) - abs(q.y)))); } } // a small saltire on the sleeve
  else { float knit = clamp(1.4 - fwidth(p.y) * 260., 0., 1.); c *= 1. - .16 * knit * smoothstep(.1, .9, sin((onArm ? ta : p.y) * 720. + 5. * texture2D(uNoise, vec2(p.x * 3., p.y * .7)).r)); lines = .8 * raglan * seam(rag, .0011);
    if (onArm) c = mix(c, trim, 1. - past(.011, end_)); c = mix(c, trim, 1. - past(.011, low)); float neck_ = up_ * (1. - past(.02, nl)), bars = band(.006, .009, nl) + band(.0125, .0155, nl); c = mix(c, mix(trim, j, bars), neck_); rise += .0012 * neck_; }
  lines = max(lines, seam(low - .015, .0007)); lines = max(lines, seam(end_ - .026, .0007) * (onArm ? 1. : 0.));
  if (p.z < -.02) { vec2 w = vec2(.5 - p.x / .24, (p.y - (rug ? .315 : .318)) / .04); if (max(abs(w.x - .5), abs(w.y - .5)) < .5) c = mix(c, trim, clamp(1.8 - fwidth(p.x) * 300., 0., 1.) * smoothstep(.35, .65, texture2D(uNums, vec2(w.x, w.y / 6.)).r)); if (p.x < 0.) c = crest(c, vec2(ax - .078, p.y - .408) / .021, trim, j); }
  if (p.z > .02) c = number(c, trim, edge, vec2(.5 + p.x / .24, (p.y - .17) / .25));
  c *= 1. - .4 * lines; rise -= .001 * lines; gBump = rise; wind(p); return bloodied(c, p, grit); }
vec3 shorts(bool rug, vec3 p, float ax, vec4 grit, vec3 trim) {
  vec2 H_ = vec2(ax, p.y) - vec2(.1, -.04); float tl = dot(H_, ${lD}), out_ = dot(H_, vec2(-${lD}.y, ${lD}.x)), end_ = ${of('shorts')} + .12 * (ax - .1) - tl, lines = seam(ax, .001) * step(p.y, -.02), stitch = .72 + .28 * step(.45, fract(tl * 190.)); vec3 c = kit(4).rgb; gRough = .66;
  if (rug) { float side = out_ - .06, wht = seam(side, .0017) * stitch; if (p.z < 0.) wht = max(wht, seam(out_ + .062 - .1 * tl, .0015) * step(.1, tl) * stitch); c = mix(c, trim, wht); c = mix(c, trim, step(0., side) * max(band(.006, .014, end_), band(.02, .025, end_))); gBump = .0012 * wht; } else { c = mix(c, kit(3).rgb, 1. - past(.014, end_)); lines = max(lines, seam(end_ - .02, .0008)); float st = past(.082, out_) * (1. - past(.012, abs(p.z + .004))); c = mix(c, kit(3).rgb, st); }
  if (p.z < -.02) c = crest(c, vec2(p.x > 0. ? out_ - .012 : 9., .16 - tl + (rug ? 0. : .07)) / .02, rug ? trim : kit(3).rgb, kit(4).rgb); wind(p); return c * (1. - .34 * lines); }
vec3 forearm(bool rug, vec3 p, float ta, vec3 trim, vec3 edge) { vec3 c = flesh(); float w = rug ? band(.455, .53, ta) : p.x < 0. ? 0. : band(.47, .515, ta), ln = abs(fract((ta + p.z * .3 + .1 * p.x) * 58.) - .5);
  if (rug) c = mix(c, vec3(.86, .85, .82) * (.9 + .1 * smoothstep(0., .2, ln)), w); else { c = mix(c, trim, w); c = mix(c, edge, band(.489, .496, ta)); } gRough = mix(gRough, .9, w); return c; }
vec3 cap(vec3 p, float ax, vec4 grit) { float over = p.y - .75, lon = atan(ax, over + .05), lat = atan(p.z - .01, max(.02, over + .06)), g_ = max(max(seam(lon - .33, .02), seam(lon - .98, .02)), max(seam(lat, .02), seam(abs(lat) - .72, .02)) * step(.03, over)); vec3 c = kit(2).rgb; c = mix(c, kit(3).rgb, 1. - past(.33, lon)); c = mix(c, kit(3).rgb, past(.98, lon)); gRough = .62; gBump = .0008 * texture2D(uNoise, p.zy * 9.).r; float v_ = 1.; if (p.z > -.03 && p.z < .05 && p.y < .75) { vec2 q = vec2(p.z - .01, p.y - .712); v_ = min(min(length(q - vec2(0., .013)), length(q - vec2(-.013, -.008))), length(q - vec2(.013, -.008))); } c *= mix(.12, 1., past(.0052, v_)); return c * (1. - .3 * g_); }

// ---- his head. kit(17): two shapes of face, beard, face paint. kit(18): eyes.
float hairline(vec3 p, float ax) { float z = p.z, e = z < -.03 ? .792 - .02 * smoothstep(.02, .06, ax) - .5 * max(0., ax - .055) : z < -.005 ? mix(.772, .728, (z + .03) / .025) : z < .012 ? mix(.728, .715, (z + .005) / .017) : z < .03 ? mix(.715, .672, (z - .012) / .018) : mix(.672, .652, min(1., (z - .03) / .07)); return e - p.y; } // how far outside it he is
vec3 face(vec3 p, float ax, vec4 grit) { vec3 c = flesh(), hair = kit(9).rgb; vec4 more = kit(11), me = kit(17); gBump = .0004 * grit.r; float front = step(p.z, -.05);
  c = mix(c, c * vec3(1.14, .78, .72), .4 * max(smoothstep(.032, .008, length(vec2(ax - .045, p.y - .692))), smoothstep(.02, .006, length(vec2(p.x, p.y - .69))))); c = mix(c, c * vec3(1.06, .6, .58), .75 * gMask.b); gRough = mix(gRough, .3, gMask.b); c = mix(c, hair * .8, gMask.g);
  // beard: 1 stubble, 2 moustache, 3 goatee, 4 full
  int b = int(me.z + .5); if (b > 0) { float n = texture2D(uNoise, p.xy * 9. + p.z * 5.).r - .5, fz = .003 + .003 * abs(n), lip = smoothstep(1.25, .85, length(vec2(ax / .029, (p.y - .652) / .0115))), mo = smoothstep(-fz, fz, .0072 - abs(p.y - .668 + .35 * max(0., ax - .012)) + .004 * n) * smoothstep(.036, .03, ax) * step(p.z, -.08);
    float jaw = smoothstep(-fz, fz, .654 + 1.5 * max(0., ax - .036) + .012 * n - p.y) * step(p.y, .725) * smoothstep(.035, .015, p.z), chin = smoothstep(-fz, fz, .023 + .006 * n - length(vec2(ax, (p.y - .631) * 1.05))) * step(p.z, -.05), side_ = smoothstep(-fz, fz, .0075 - abs(ax - .0305) + .003 * n) * step(p.y, .67) * step(.63, p.y) * step(p.z, -.07);
    float a = b == 1 ? .34 * max(jaw, mo) * (.6 + .8 * grit.a) : b == 2 ? mo : b == 3 ? max(max(mo, chin), side_) : max(jaw, max(mo, side_)); a *= 1. - lip; c = mix(c, hair * (.7 + .7 * grit.a), .92 * a); if (b > 1) { gRough = mix(gRough, .85, a); gBump += a * .0014 * texture2D(uNoise, vec2(p.x * 26., p.y * 9.) + p.z * 8.).g; } }
  { float l = hairline(p, ax), n = texture2D(uNoise, p.xy * 13. + p.z * 7.).g, st = kit(16).w; float a = st < .5 ? .42 * smoothstep(.004, -.012, l + .012 * n) : .85 * smoothstep(.007, -.004, l + .011 * n); c = mix(c, hair * (.6 + .8 * grit.a), a * step(.6, p.y)); } // it thins out into the skin
  // paint: 1 black under the eyes, 2 stripes, 3 a band across, 4 half and half
  int w = int(me.w + .5); if (w > 0) { float a = 0.; vec3 ink = vec3(.018); if (w == 1) { vec2 q = vec2(ax - .0375, p.y - .7062 - .16 * (ax - .0375) - 2.2 * (ax - .0375) * (ax - .0375)); float d = length(vec2(max(abs(q.x) - .0095, 0.), q.y)) + .0035 * (texture2D(uNoise, vec2(p.x * 60., p.y * 14.)).g - .5); a = smoothstep(.0066, .0042, d) * front; a = max(a, .5 * front * smoothstep(.004, .0, abs(q.x)) * smoothstep(-.02, -.004, q.y) * step(q.y, 0.) * smoothstep(.5, .62, grit.g)); } if (w == 2) { ink = kit(0).rgb; a = max(band(.7, .708, p.y - .35 * ax), band(.684, .692, p.y - .35 * ax)) * band(.026, .07, ax) * step(p.z, -.03); } if (w == 3) { ink = kit(0).rgb; a = band(.704, .75, p.y) * step(p.z, .0); } if (w == 4) { ink = p.x > 0. ? kit(0).rgb : kit(1).rgb; a = step(p.z, .02) * step(p.y, .8); } c = mix(c, ink, .88 * a * (.86 + .2 * grit.r) * (1. - .7 * gMask.b)); }
  if (more.y > .5) c = mix(c, vec3(.35, .06, .3), .55 * smoothstep(.03, .012, length(vec2(ax - .033, p.y - .72)))); return c; }
vec3 eye(vec3 p, float ax) { vec2 q = vec2(ax - .0318, p.y - .7262); if (kit(11).y > .5) { vec3 c = flesh() * .85; gRough = .5; return mix(c, vec3(.012), max(seam(q.x - q.y * 1.6, .0016), seam(q.x + q.y * 1.6, .0016))); } // out cold: lids shut, and a cross where the eye was
  float r = length(q); vec3 iris = kit(18).rgb, c = mix(vec3(.78, .76, .74), mix(iris, iris * .2, smoothstep(.0045, .0068, r)), 1. - past(.0068, r)); c = mix(vec3(.003), c, past(.003, r)); c *= .72 + .28 * smoothstep(.004, -.002, q.y - .0015); gRough = .08; return mix(c, vec3(1.), .9 * (1. - past(.0013, length(vec2(p.x - .0022, p.y) - vec2(sign(p.x) * .0318, .7284))))); }
// 1 cropped, 2 afro, 3 top knot, 4 mohawk, 5 locks, 6 long, 7 tied back
vec3 locks(vec3 p, int kind) { vec3 c = kit(9).rgb; gRough = .55; gShade = vec3(.3); float see = clamp(1.3 - fwidth(p.y) * 60., 0., 1.), a = atan(p.x, p.z - .01), w;
  if (vDrawn > .5 && kind != 2 && p.z < (kind == 6 ? -.03 : .05) && p.y > .66) { vec2 q = p.z < -.03 ? vec2(p.x * 11., p.y * 1.1) : vec2(p.y * 11., p.z * 1.1); float n = .5 * texture2D(uNoise, q).g + .5 * texture2D(uNoise, q * 2.7).r; if (hairline(p, abs(p.x)) > -.016 * n + .001) discard; } // no edge to it: it starts strand by strand
  if (kind == 5 && vDrawn < .5) { w = sin(p.y * 520. + 9. * a * 6.); c *= 1.1 + .9 * smoothstep(.55, .5, p.y); gBump = see * .0009 * w; return c * (1. + .22 * see * w); }
  if (kind == 1 || kind == 2 || kind == 4) { vec4 n = texture2D(uNoise, p.xy * (kind == 2 ? 7. : 11.) + p.z * 6.); gBump = see * (kind == 2 ? .004 : .0016) * n.g; gRough = .8; return c * (.75 + .5 * n.r); }
  vec2 st = kind == 6 ? vec2(a * 2.4, p.y * .5) : p.y < .7 && p.z > .06 ? vec2(p.x * 7., p.y * .5) : vec2(atan(p.x, p.y - .7) * 2.2, p.z * .9); w = .6 * texture2D(uNoise, st).g + .4 * texture2D(uNoise, st * vec2(3.1, 1.3)).r; gRough = .4 + .2 * w; gBump = see * .003 * w; return c * (.45 + 1.1 * w); }

vec3 dressed() {
  int fit = int(kit(4).a + .5), part = int(vPart + .5); bool foot = fit == 0, rug = fit == 1; vec3 p = vRest; float ax = abs(p.x); vec4 grit = texture2D(uNoise, p.xy * 2.1 + p.z * 1.7), look_ = texture2D(uPaint, vUv2); gOpen = vOpen; if (vDrawn > .5) { gOpen = look_.r; gMask = look_.rgb; }
  vec3 trim = kit(1).rgb, edge = kit(15).rgb, c = vec3(1.); vec4 hurt = kit(10); vec2 A_ = vec2(ax, p.y) - ${SH}, L_ = vec2(ax, p.y) - vec2(.1, -.04); float ta = dot(A_, ${aD}), tl = dot(L_, ${lD}), armHurt = p.x > 0. ? hurt.y : hurt.x, legHurt = p.x > 0. ? hurt.w : hurt.z;
  if (part == ${PART.BODY}) c = foot ? jersey(p, ax, grit, trim, edge) : shirt(rug, p, ax, grit, trim, edge);
  else if (part == ${PART.PANTS}) c = foot ? trousers(p, ax, grit, edge) : shorts(rug, p, ax, grit, trim);
  else if (part == ${PART.BELT}) { c = edge; gRough = .4; c = mix(c, kit(4).rgb, max(band(.036, .05, ax), band(.112, .127, ax))); if (p.z < 0.) { float r_ = band(-.0075, .0, rbox(vec2(p.x + .078, p.y - .0745), vec2(.0205, .02), .006)); c = mix(c, vec3(.75), r_); gMetal = r_; gRough = mix(gRough, .25, r_); } }
  else if (part == ${PART.ARM}) { if (!foot) c = forearm(rug, p, ta, trim, edge); else {
    float ta = dot(vec2(ax, p.y) - ${SH}, ${aD});
    if (ta < ${f(FITS.football.under)}) { c = mix(vec3(.018, .019, .024), trim, kit(9).a); gRough = .45; }
    else { c = flesh(); if (p.x < 0.) { float w = band(.44, .522, ta), ln = abs(fract((ta + p.z * .3 + .1 * p.x) * 58.) - .5); c = mix(c, vec3(.86, .85, .82) * (.9 + .1 * smoothstep(0., .2, ln)), w); gRough = mix(gRough, .9, w); } else { float w = band(.462, .514, ta); c = mix(c, trim, w); c = mix(c, edge, band(.484, .492, ta)); gRough = mix(gRough, .85, w); } gBump = .0004 * grit.r; }
    } c = harm(c, ta - .43, armHurt, p.z, grit); }
  else if (part == ${PART.LEG}) { c = flesh(); float out_ = dot(L_, vec2(-${lD}.y, ${lD}.x)), knee = smoothstep(.05, .015, length(vec2(out_, tl - .445))) * step(p.z, 0.); c *= 1. - .14 * knee; gBump = .0004 * grit.r; c = harm(c, tl - .47, legHurt, p.z, grit); }
  else if (part == ${PART.SOCK}) { if (foot) {
    float tl = dot(vec2(ax, p.y) - vec2(.1, -.04), ${lD}); if (tl < ${f(FITS.football.sock)}) { c = kit(5).rgb; gRough = .74; c = mix(c, trim, band(.566, .584, tl) + band(.6, .618, tl)); } else { c = mix(trim, vec3(.9), .5); gRough = .88; }
    } else { c = kit(5).rgb; gRough = .82; float v = tl - ${of('sock')}; c = mix(c, trim, rug ? band(.01, .018, v) + band(.026, .034, v) : band(.006, .044, v)); } c = harm(c, tl - .6, legHurt, p.z, grit); }
  else if (part == ${PART.GLOVE}) { if (foot) { if (vDrawn < .5) { vec2 r = vec2(ax, p.y) - ${SH}; float t = dot(r, ${aD}), o = dot(r, vec2(-${aD}.y, ${aD}.x)), l = p.z + .55 * (t - .625); gMask = vec3(0., smoothstep(-.0135, -.0115, l) * smoothstep(.0125, .0105, l) * step(.594, t) * smoothstep(-.007, -.001, o), smoothstep(-.0054, -.0086, o) * step(.594, t)); } /* the light body has no picture of its own: the grip is drawn */ c = kit(6).rgb; gRough = .5; c = mix(c, trim, gMask.g); c = mix(c, edge, gMask.b); gRough = mix(gRough, .32, gMask.b); } else { c = flesh(); gBump = .0004 * grit.r; c = mix(c, c * vec3(1.12, .86, .8), .35 * smoothstep(.62, .7, ta)); } }
  else if (part == ${PART.SHOE}) { if (fit == 2) { trim = mix(kit(7).rgb, vec3(.12), .5); } { float y = p.y - ${f(SOLEY)}, dx = ax - ${f(FOOTX)}; vec3 dark = vec3(.022, .022, .027); c = kit(7).rgb; gRough = .34;
    float top_ = past(.045, y) * (1. - past(.0235, abs(dx - .002))) * band(-.135, .0, p.z); c = mix(c, trim, top_); float k_ = (p.z + .128) / .104; if (top_ > .0) c = mix(c, vec3(.93), top_ * step(0., k_) * step(k_, 1.) * (1. - past(.25, abs(fract(k_ * 5.) - .5))));
    float bar_ = p.z - .012 - .5 * (y - .05); c = mix(c, trim, .9 * max(band(-.004, .006, bar_), band(.016, .026, bar_)) * band(.024, .075, y)); c = mix(dark, c, past(.0215, y)); if (p.z > .045 && y > .1) c = trim; if (y < .021) gRough = .6; } }
  else if (part == ${PART.HELMET}) c = foot ? lid(p, ax, trim) : cap(p, ax, grit);
  else if (part == ${PART.FACE} || part == ${PART.NECK}) c = face(p, ax, grit);
  else if (part == ${PART.EYE}) c = eye(p, ax);
  else if (part == ${PART.MASK}) { c = mix(edge, vec3(.1), .3); gRough = .32; gMetal = .25; }
  else if (part == ${PART.CLIP}) { c = vec3(.3, .31, .34); gRough = .4; gMetal = .15; }
  else if (part == ${PART.HAIR}) c = locks(p, int(vKind + .5));
  else if (foot) { c = mix(trim, vec3(.85), .5); gRough = .6; }
  else { c = trim; gRough = .85; c = mix(c, edge, band(-.003, .003, abs(p.y - .786 + .13 * p.z) - .008)); } // the headband
  c *= mix(gShade, vec3(1.), smoothstep(.0, .92, gOpen)); // creases, armpits, under the helmet
  { // what the game has rubbed into him so far
    vec4 dA = kit(13), dB = kit(14); float n1 = texture2D(uNoise, p.xy * 1.9 + p.z * 1.3 + vWho * .37).g, n2 = texture2D(uNoise, p.yx * 6.1 + p.z * 4. + vWho * .71).r, amt = 0.;
    if (part == ${PART.BODY} || part == ${PART.ARM} || part == ${PART.LEG} || part == ${PART.PANTS} || part == ${PART.SOCK}) { vec2 q = vec2(ax, p.y) - ${SH}; float ta = dot(q, ${aD}), tl = dot(vec2(ax, p.y) - vec2(.1, -.04), ${lD}); if (ta > .14 && abs(dot(q, vec2(-${aD}.y, ${aD}.x))) < .11) amt = dB.y; else amt = mix(max(dA.z * (.62 + .5 * smoothstep(.22, .4, tl) * smoothstep(.62, .5, tl)), dA.w * smoothstep(.45, .8, tl)), mix(dA.x, dA.y, smoothstep(-.05, .05, p.z)) * (.75 + .35 * smoothstep(.1, .3, abs(p.y - .25))), smoothstep(-.16, .02, p.y)); }
    else if (part == ${PART.GLOVE}) amt = dB.y; else if (part == ${PART.SHOE}) amt = dA.w; else if (part == ${PART.HELMET} || part == ${PART.MASK}) amt = dB.x * .8; else if (part == ${PART.FACE}) amt = dB.x * .5;
    if (amt > .01) { float m = smoothstep(1. - amt * .82, 1.12 - amt * .55, n1 * .72 + n2 * .4), g = smoothstep(.35, .7, texture2D(uNoise, p.xy * .9 + vWho * .13 + 4.).r) * (1. - uSnow); vec3 soil = mix(mix(vec3(.15, .07, .024), vec3(.075, .14, .018), g), vec3(.8, .88, .96), uSnow); if (part == ${PART.HELMET}) { float s_ = smoothstep(.62, .75, texture2D(uNoise, vec2(p.y * 9. + p.z, p.z * 1.2 + ax)).r + .3 * amt); c = mix(c, c * .55 + .1, s_ * amt * .8); gRough = mix(gRough, .55, s_ * amt); } c = mix(c, soil * (.7 + .6 * n2), m * .88); gRough = mix(gRough, .9, m); gMetal *= 1. - m; gBump += .0016 * m * n2; gMud = m; }
  }
  float w = uWet * step(gRough, 1.); if (w > 0.) { if (gRough > .6) c *= 1. - .3 * w; gRough = mix(gRough, gRough * gWetness, w); }
  return c;
}
vec3 bump(vec3 n, vec3 v, float h) { vec3 x = dFdx(v), y = dFdy(v), r1 = cross(y, n), r2 = cross(n, x); float d = dot(x, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
`;

// Shirt numbers 1 to 50, ten to a row: red is the numeral, green the numeral and its outline. The bottom row is the name of the game.
const DIGITS = { 0: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0]], 1: [[0.12, 0.2, 0.55, 0, 0.55, 1], [0.1, 1, 1, 1]], 2: [[0, 0.27, 0, 0, 1, 0, 1, 0.44, 0, 0.8, 0, 1, 1.05, 1]], 3: [[0, 0.24, 0, 0, 1, 0, 1, 0.48, 0.35, 0.48], [1, 0.48, 1, 1, 0, 1, 0, 0.76]], 4: [[0.76, 1, 0.76, 0, 0, 0.7, 1.15, 0.7]], 5: [[1, 0, 0, 0, 0, 0.43, 1, 0.43, 1, 1, 0, 1, 0, 0.77]], 6: [[1, 0.24, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0.47, 0, 0.47]], 7: [[0, 0.22, 0, 0, 1, 0, 0.36, 1]], 8: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0], [0, 0.47, 1, 0.47]], 9: [[0, 0.76, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0.53, 1, 0.53]] };
export function numerals(c) {
  c.fillStyle = '#000'; c.fillRect(0, 0, 1000, 720); c.lineJoin = 'bevel'; c.lineCap = 'butt';
  for (let i = 0; i < 50; i++) for (const [w, ink] of [[27, '#0f0'], [16, '#ff0']]) [...String(i + 1)].forEach((d, k, all) => {
    const x = (i % 10) * 100 + 50 + (all.length > 1 ? (k ? 23 : -23) : 0) - 12, y = Math.floor(i / 10) * 120 + 26; c.lineWidth = w; c.strokeStyle = ink; c.lineCap = w > 20 ? 'square' : 'butt';
    for (const l of DIGITS[d]) { c.beginPath(); for (let q = 0; q < l.length; q += 2) c.lineTo(x + l[q] * 24, y + l[q + 1] * 68); c.stroke(); }
  });
  c.font = `96px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f00'; c.fillText('GRIDBLOCKED', 500, 664, 960);
}

