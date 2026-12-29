// Colour and light live here: one setting per level, and the team kits.
//  sky:   own - how far the palette overrules real scattering; gain/bright - strength of each; haze; floor - light off the grass;
//         glow/disc - the sun through haze, and itself; cloud: [cover, size, brightness, drift]; air - haze brightness
//  air:   [density, thinning with height, sun glow, patchiness]     grade: the finished picture
const grade = (o) => ({ exp: 0.8, sat: 1.12, con: 1.04, lo: [0, 0, 0], hi: [0, 0, 0], glow: 0.5, vig: 0.3, ...o });
export const LOOKS = {
  day: { top: 0x0f7df0, low: 0xa8e4ff, clouds: 0xffffff, shade: 0x9db8dc, grassA: 0x4b8f2f, grassB: 0x397a28, end: 0xe8401a, apron: 0xb04a2c, seats: 0x2b62c9, sun: 0xfff0d0, sunI: 3.9, dir: [-20, 21, 5], env: 0.85, rim: [0.35, 0.5, 0.7], ground: 0x5fae4a, back: [0x9cc8ff, 0.7],
    sky: { own: 0.45, gain: 1.5, bright: 1.0, haze: 0.7, floor: 0.5, glow: 0.5, disc: 26, cloud: [0.5, 0.05, 1.25], air: 0.85 }, air: [0.0042, 0.03, 0.8, 0], rays: 0.12, lamp: 0.9, grade: grade({ lo: [-0.01, 0, 0.03], hi: [0.03, 0.015, -0.02] }) },
  dusk: { top: 0x4a2fb0, low: 0xff9a56, clouds: 0xffb59a, shade: 0x6d4a9c, grassA: 0x4a9a3e, grassB: 0x3a8238, end: 0xff3d5f, apron: 0x9c3a4e, seats: 0x5a3aa8, sun: 0xffa050, sunI: 5.2, dir: [-15, 8.6, -28], env: 1.0, rim: [1.3, 0.6, 0.3], ground: 0x8a6a4a, back: [0xb0a0ff, 1.1],
    sky: { own: 0.4, gain: 0.55, bright: 1.05, haze: 1.6, floor: 0.4, glow: 1.1, disc: 60, cloud: [0.46, 0.045, 1.05], air: 0.75 }, air: [0.0044, 0.035, 0.55, 0.2], rays: 0.3, lamp: 2.5, weather: 'motes', grade: grade({ exp: 0.82, lo: [0.02, -0.01, 0.06], hi: [0.05, 0.01, -0.05], glow: 0.45, vig: 0.36 }) },
  night: { top: 0x0a0a3c, low: 0x3f2f9e, clouds: 0x3a3590, shade: 0x14123c, grassA: 0x3f8c40, grassB: 0x2f7738, end: 0xff4a1c, apron: 0x2a2478, seats: 0x32249c, sun: 0xe4eeff, sunI: 3.5, dir: [15, 26, 9], env: 0.9, rim: [0.45, 0.6, 1.4], ground: 0x3f5fae, back: [0x8fb0ff, 1.9], night: true,
    sky: { own: 1, gain: 0, bright: 0.5, haze: 1, floor: 0.45, glow: 0.05, disc: 0, cloud: [0.55, 0.05, 0.5], air: 0.8 }, air: [0.0052, 0.05, 0.3, 0.3], rays: 0, lamp: 9, beams: 0.5, mirror: 0.35, weather: 'motes', grade: grade({ exp: 0.86, con: 1.08, lo: [0, 0, 0.055], hi: [0, 0.01, 0.02], glow: 0.75, vig: 0.42 }) },
  rain: { top: 0x3a5c80, low: 0x94b8c8, clouds: 0x7d97aa, shade: 0x3b5068, grassA: 0x3a7a36, grassB: 0x2e6a30, end: 0x1f6fd0, apron: 0x54443c, seats: 0x2f5a78, sun: 0xd6e6f6, sunI: 2.0, dir: [-9, 26, 11], env: 1.0, rim: [0.55, 0.75, 0.95], ground: 0x4a6a58, back: [0xb8d4ff, 1.0],
    sky: { own: 0.92, gain: 0.8, bright: 0.62, haze: 3, floor: 0.35, glow: 0.05, disc: 0, cloud: [0.24, 0.04, 0.62, 3], air: 0.9 }, air: [0.0115, 0.035, 0.2, 0.5], rays: 0, lamp: 7, beams: 0.5, mirror: 0.9, wet: 1, weather: 'rain', storm: true, grade: grade({ exp: 0.98, sat: 1.05, con: 1.07, lo: [-0.01, 0.005, 0.03], hi: [-0.01, 0.01, 0.02], glow: 0.65, vig: 0.4 }) },
  snow: { top: 0x6fb2e4, low: 0xeaf6ff, clouds: 0xffffff, shade: 0xa9c4de, grassA: 0xe4eef8, grassB: 0xd2e2f2, end: 0x2388e0, apron: 0x86b4da, seats: 0x3f78b8, sun: 0xfff4e4, sunI: 2.7, dir: [-20, 15, 2], env: 0.8, rim: [0.4, 0.55, 0.75], ground: 0xc8dcf0, back: [0xb8d8ff, 0.6],
    sky: { own: 0.85, gain: 0.8, bright: 0.86, haze: 2, floor: 0.8, glow: 0.25, disc: 6, cloud: [0.3, 0.045, 0.98, 2], air: 0.95 }, air: [0.0075, 0.03, 0.5, 0.4], rays: 0, lamp: 2.5, weather: 'snow', ink: '#2f6fb0', grade: grade({ exp: 0.72, sat: 1.2, con: 1.08, lo: [-0.02, 0.005, 0.05], hi: [0.01, 0.005, 0], glow: 0.35, vig: 0.34 }) },
  // indoors: no sun, no weather, just lamps
  dome: { top: 0x123a4e, low: 0x1f6f86, clouds: 0x2f7f94, shade: 0x0e2c3c, grassA: 0x3f9448, grassB: 0x2f7c3c, end: 0x00a5b5, apron: 0x15455a, seats: 0x0f6f8c, sun: 0xf4fbff, sunI: 3.4, dir: [9, 28, 10], env: 0.95, rim: [0.5, 0.95, 1.2], ground: 0x3f8f8a, back: [0xa0ecff, 1.7], night: true,
    sky: { own: 1, gain: 0, bright: 0.75, haze: 1, floor: 0.45, glow: 0.05, disc: 0, cloud: [0.6, 0.05, 0.6], air: 0.55 }, air: [0.004, 0.02, 0.25, 0.25], rays: 0, lamp: 8, beams: 0.32, mirror: 0.3, weather: 'motes', grade: grade({ exp: 0.86, con: 1.07, lo: [-0.01, 0.01, 0.04], hi: [0, 0.01, 0.015], glow: 0.62, vig: 0.38 }) },
  final: { top: 0x1c0648, low: 0xd0348a, clouds: 0x8a2a9c, shade: 0x2a0a4c, grassA: 0x3a8a46, grassB: 0x2b743c, end: 0xffb000, apron: 0x54187c, seats: 0x7a1fa8, sun: 0xffeef8, sunI: 3.5, dir: [13, 26, 8], env: 0.95, rim: [1.2, 0.45, 1.1], ground: 0x7a4aae, back: [0xff80d0, 1.9], night: true,
    sky: { own: 1, gain: 0, bright: 0.62, haze: 1, floor: 0.45, glow: 0.1, disc: 0, cloud: [0.5, 0.05, 0.75], air: 0.62 }, air: [0.0062, 0.045, 0.3, 0.3], rays: 0, lamp: 9, beams: 0.8, mirror: 0.45, weather: 'confetti', grade: grade({ exp: 0.86, con: 1.08, lo: [0.03, 0, 0.06], hi: [0.03, 0.005, 0], glow: 0.8, vig: 0.42 }) },
};

// The same grounds at other hours and in worse weather.
LOOKS.dawn = { ...LOOKS.dusk, top: 0x4f86d8, low: 0xffc9b4, clouds: 0xffd9cc, shade: 0x8f90c4, grassA: 0x4f9440, grassB: 0x3e7e38, end: 0xf0552a, apron: 0xb06a5a, seats: 0x4a6ac4, sun: 0xffd2a8, sunI: 4.4, dir: [18, 9.5, -24], env: 0.95, rim: [1.0, 0.65, 0.45], ground: 0x7f9a6a, back: [0xffd0c0, 0.9],
  sky: { ...LOOKS.dusk.sky, own: 0.5, gain: 0.8, haze: 2, glow: 0.8, air: 0.95 }, air: [0.0062, 0.05, 0.42, 0.45], rays: 0.2, lamp: 1.6, grade: grade({ exp: 0.8, sat: 1.1, lo: [0, 0, 0.04], hi: [0.04, 0.01, -0.01], glow: 0.42, vig: 0.3 }) };
LOOKS.storm = { ...LOOKS.rain, top: 0x0c1230, low: 0x2f3f6a, clouds: 0x2c3a5e, shade: 0x0d1428, grassA: 0x2f7440, grassB: 0x245f36, end: 0xd8442a, apron: 0x22284e, seats: 0x233470, sun: 0xd8e8ff, sunI: 3.0, dir: [14, 26, 9], env: 0.9, rim: [0.45, 0.7, 1.4], ground: 0x3a5a8e, back: [0x9cc0ff, 1.8], night: true,
  sky: { ...LOOKS.night.sky, bright: 0.45, cloud: [0.3, 0.04, 0.5, 4], air: 0.75 }, air: [0.0095, 0.04, 0.25, 0.5], lamp: 9, beams: 0.75, mirror: 0.95, grade: grade({ exp: 0.95, sat: 1.1, con: 1.1, lo: [-0.01, 0, 0.05], hi: [-0.01, 0.01, 0.03], glow: 0.78, vig: 0.44 }) };
LOOKS.frost = { ...LOOKS.snow, top: 0x0b1444, low: 0x3c4fa8, clouds: 0x3a4a90, shade: 0x141c48, grassA: 0xa9bde0, grassB: 0x94abd4, end: 0x1a6fd8, apron: 0x3a5296, seats: 0x2b3f9c, sun: 0xe0ecff, sunI: 3.0, dir: [15, 26, 9], env: 0.85, rim: [0.5, 0.7, 1.5], ground: 0x6a86c4, back: [0x9cbcff, 1.7], night: true, ink: '#234c96',
  sky: { ...LOOKS.night.sky, bright: 0.6, cloud: [0.42, 0.045, 0.6, 2], air: 0.8 }, air: [0.007, 0.035, 0.3, 0.4], lamp: 8, beams: 0.55, mirror: 0.25, grade: grade({ exp: 0.8, sat: 1.16, con: 1.08, lo: [-0.01, 0, 0.06], hi: [0, 0.008, 0.015], glow: 0.62, vig: 0.4 }) };
export const HERO = { jersey: 0xff4a14, trim: 0xffffff, helmet: 0xf4f4f8, stripe: 0xff4a14, pants: 0xf2f0f4, sock: 0xff4a14, glove: 0x14c4b4, shoe: 0x14c4b4, edge: 0x101c48 };
export const KITS = {
  violet: { jersey: 0x5424d8, trim: 0xffd83a, helmet: 0x5424d8, stripe: 0xffd83a, pants: 0x34189c, sock: 0xffd83a, glove: 0xffd83a, shoe: 0xffd83a, edge: 0x140a38 },
  teal:   { jersey: 0x0098a8, trim: 0xffffff, helmet: 0x006f86, stripe: 0xffffff, pants: 0xdff2f6, sock: 0x006f86, glove: 0xf4f8fa, shoe: 0x0098a8, edge: 0x04303c, under: 1 },
  blue:   { jersey: 0x1c52e0, trim: 0xffffff, helmet: 0x1438ac, stripe: 0xffffff, pants: 0xcfdcf8, sock: 0x1438ac, glove: 0xf4f8fa, shoe: 0x1c52e0, edge: 0x0a1540 },
  gold:   { jersey: 0x211a36, trim: 0xffb812, helmet: 0xffb812, stripe: 0x211a36, pants: 0xffb812, sock: 0x211a36, glove: 0xffb812, shoe: 0xffb812, edge: 0x0e0a1a },
  silver: { jersey: 0xdfe5ee, trim: 0x23283a, helmet: 0x9aa6b8, stripe: 0x23283a, pants: 0x3a4258, sock: 0xdfe5ee, glove: 0x23283a, shoe: 0x23283a, edge: 0x23283a },
  plum:   { jersey: 0x9c1458, trim: 0xffe3f0, helmet: 0xf6cfe2, stripe: 0x9c1458, pants: 0xf0dce8, sock: 0x7a0e46, glove: 0xffe3f0, shoe: 0x9c1458, edge: 0x2c0418, under: 1 },
  forest: { jersey: 0x0b4a3a, trim: 0xffcf4a, helmet: 0xffcf4a, stripe: 0x0b4a3a, pants: 0xffcf4a, sock: 0x0b4a3a, glove: 0xffcf4a, shoe: 0xffcf4a, edge: 0x04211a },
  slate:  { jersey: 0x2c3446, trim: 0x3fe0d0, helmet: 0x2c3446, stripe: 0x3fe0d0, pants: 0x1e2432, sock: 0x3fe0d0, glove: 0x3fe0d0, shoe: 0x3fe0d0, edge: 0x0c1018 },
};
// Helmet colour tells you what a defender will do.
export const TELLS = { diver: 0x1fe4ff, missile: 0xff1c40, big: 0x20242f };
export const SKINS = [0x8a563a, 0xe8b894, 0x4f3020, 0xbe8058, 0xd89c70, 0x68432c];
export const HAIR = [0x120c0a, 0x4a2f1a, 0x0c0908, 0x1c1210, 0x6a4a28, 0x100b0a];
