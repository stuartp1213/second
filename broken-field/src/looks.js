// Colour lives here: one bold palette per setting, and the team kits.
export const LOOKS = {
  day:   { top: 0x1e9bff, low: 0xb8f0ff, grassA: 0x4ccf4a, grassB: 0x3dbb42, apron: 0xff8a5c, sun: 0xfff3d0, sunI: 2.6, hemi: 1.5, ground: 0x7fd66b, fog: 0xb8f0ff, end: 0xff5a2c, dir: [-14, 26, 10], clouds: 0xffffff },
  dusk:  { top: 0x6a3fd0, low: 0xffb36b, grassA: 0x55c25a, grassB: 0x43ae56, apron: 0xe0567a, sun: 0xffb066, sunI: 2.9, hemi: 1.25, ground: 0xb77fd0, fog: 0xffb98a, end: 0xff4f6d, dir: [-24, 14, -8], clouds: 0xffd0d8 },
  night: { top: 0x1b1464, low: 0x5b3fc4, grassA: 0x35c46a, grassB: 0x27ab62, apron: 0x3a2a9c, sun: 0xe8f0ff, sunI: 2.7, hemi: 1.1, ground: 0x4a5fe0, fog: 0x4a36ad, end: 0xff5a2c, dir: [10, 28, 8], night: true, clouds: 0x4b3bb0 },
  rain:  { top: 0x3f6f9c, low: 0x9cc7d4, grassA: 0x57a84c, grassB: 0x4a9647, apron: 0x7a5a48, sun: 0xdcecff, sunI: 1.9, hemi: 1.5, ground: 0x7aa58a, fog: 0x93bccb, end: 0x2f7fd8, dir: [-8, 26, 12], weather: 'rain', clouds: 0x6d93ad },
  snow:  { top: 0x86c8f2, low: 0xf4fbff, grassA: 0xf2f9ff, grassB: 0xdfeefb, apron: 0x9ec9ea, sun: 0xffffff, sunI: 2.0, hemi: 1.7, ground: 0xbfe0ff, fog: 0xe6f4ff, end: 0x2f9be8, dir: [-12, 22, 8], weather: 'snow', clouds: 0xffffff, ink: '#2f6fb0' },
  final: { top: 0x3b0a6e, low: 0xff4f9a, grassA: 0x2fd07a, grassB: 0x1fb86e, apron: 0x7a1fa8, sun: 0xfff0ff, sunI: 2.8, hemi: 1.2, ground: 0x9a50e0, fog: 0xc23f9c, end: 0xffc21a, dir: [12, 28, 6], night: true, weather: 'confetti', clouds: 0x7a2a9c },
};

export const HERO = { jersey: 0xff5a2c, trim: 0xffffff, helmet: 0xffffff, stripe: 0xff5a2c, pants: 0xffffff, sock: 0xff5a2c, glove: 0x1fd1c1, shoe: 0x1fd1c1 };
export const KITS = {
  violet: { jersey: 0x6a35f2, trim: 0xffe14d, helmet: 0x6a35f2, stripe: 0xffe14d, pants: 0x3c1aa8, sock: 0xffe14d, glove: 0xffe14d, shoe: 0x24106b },
  teal:   { jersey: 0x00a9b8, trim: 0xffffff, helmet: 0x007c93, stripe: 0xffffff, pants: 0xe9fbff, sock: 0x007c93, glove: 0xffffff, shoe: 0x053f52 },
  blue:   { jersey: 0x2362f5, trim: 0xffffff, helmet: 0x173fb8, stripe: 0xffffff, pants: 0xd7e3ff, sock: 0x173fb8, glove: 0xffffff, shoe: 0x101f57 },
  gold:   { jersey: 0x27203d, trim: 0xffc21a, helmet: 0xffc21a, stripe: 0x27203d, pants: 0xffc21a, sock: 0x27203d, glove: 0xffc21a, shoe: 0x14101f },
};
// Helmet colour tells you what a defender will do.
export const TELLS = { diver: 0x2ff0ff, missile: 0xff2d55, big: 0x2b2f45 };
export const SKINS = [0x8d5a3a, 0xf0c09a, 0x5e3a26, 0xc98a5e, 0xe2a878, 0x71472e];
