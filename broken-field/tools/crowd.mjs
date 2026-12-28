// Makes the crowd. Every voice in it is a throat (a buzz with a pitch that wanders) and a
// mouth (resonances that move from one vowel to the next), and there are a few hundred of
// them, near and far, plus hands and whistles, in a big hard-sided bowl.
// Writes src/crowd-data.js. Usage: node tools/crowd.mjs [folder to keep the wavs in]
import { writeFileSync, mkdirSync, readFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const SR = 32000, { sin, cos, PI, exp, min, max, pow, tanh, floor, sqrt, abs } = Math;
let seed = 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, rr = (a, b) => a + (b - a) * rnd(), pick = (a) => a[floor(rnd() * a.length)], bell = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;

// mouth shapes: first three resonances of a man's voice, Hz
const V = { ah: [740, 1120, 2500], ae: [680, 1700, 2450], eh: [540, 1800, 2500], ee: [290, 2250, 2950], ih: [400, 1950, 2550], oh: [560, 880, 2450], oo: [330, 850, 2250], uh: [620, 1200, 2450], aw: [640, 950, 2450] };
// One utterance. pitch and gain are functions of 0..1; path is a list of vowels it moves through.
function voice(out, t0, dur, { pitch, loud, path, size = 1, near = 1, pan = 0, press = 0.5, breath = 0.05, loop = true }) {
  const L = out[0], R = out[1], n = floor(dur * SR), i0 = floor(t0 * SR), gl = near * cos((pan + 1) * PI / 4), gr = near * sin((pan + 1) * PI / 4), late = floor(abs(pan) * 14);
  let ph = rnd(), wob = 0, wobT = 0, lp = 0, dc = 0, last = 0; const y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0], a1 = [0, 0, 0, 0], a2 = [0, 0, 0, 0], b = [0, 0, 0, 0], vib = rr(4.6, 6.4), vd = rr(0.003, 0.016), vp = rnd() * 6, amp = [1, 1.25, 1.0, 0.5], far = 1 - exp(-2 * PI * (2200 + 7000 * min(1, near)) / SR); let air = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n; if (i % 48 === 0) {
      if (i % 960 === 0) wobT = (rnd() - 0.5) * 0.05; wob += (wobT - wob) * 0.12;
      const q = u * (path.length - 1), k = min(path.length - 2, floor(q)), f = path.length > 1 ? q - k : 0, A = V[path[max(0, k)]], B = V[path[min(path.length - 1, k + 1)]], s = f * f * (3 - 2 * f), f0 = pitch(u);
      for (let c = 0; c < 4; c++) { let F = (c < 3 ? A[c] + (B[c] - A[c]) * s : 3500) * size; if (c === 0) F = max(F, f0 * 1.02); const bw = [90, 120, 170, 260][c] * (1 + press * 0.5), r = exp(-PI * bw / SR); a1[c] = 2 * r * cos(2 * PI * min(F, SR * 0.45) / SR); a2[c] = -r * r; b[c] = (1 - r) * sqrt(1 - 2 * r * cos(4 * PI * min(F, SR * 0.45) / SR) + r * r); }
    }
    const f0 = pitch(u) * (1 + wob + vd * sin(vp + 2 * PI * vib * i / SR)), d = f0 / SR; ph += d; if (ph >= 1) ph -= 1;
    let saw = 1 - 2 * ph; if (ph < d) { const x = ph / d; saw -= -(x - 1) * (x - 1) + 0; } else if (ph > 1 - d) { const x = (ph - 1) / d; saw -= (x + 1) * (x + 1); }
    const tilt = 1 - exp(-2 * PI * (420 + 2600 * press) / SR); lp += (saw - lp) * tilt; const src = lp + (rnd() - 0.5) * breath * (0.6 + 0.8 * (1 - ph));
    let o = 0; for (let c = 0; c < 4; c++) { const y = b[c] * (src - last * 0.2) + a1[c] * y1[c] + a2[c] * y2[c]; y2[c] = y1[c]; y1[c] = y; o += (c % 2 ? -y : y) * amp[c]; } last = src;
    air += (o - air) * far; const g = loud(u), v = air * g; let j = i0 + i; const jl = pan > 0 ? j + late : j, jr = pan > 0 ? j : j + late;
    if (loop) { L[jl % L.length] += v * gl; R[jr % R.length] += v * gr; } else { if (jl < L.length) L[jl] += v * gl; if (jr < R.length) R[jr] += v * gr; }
  }
}
function clap(out, t0, near, pan, loop = true) { const L = out[0], R = out[1], f = rr(900, 2100), r = exp(-PI * rr(260, 620) / SR), a1 = 2 * r * cos(2 * PI * f / SR), a2 = -r * r; let y1 = 0, y2 = 0; const n = floor(0.05 * SR), i0 = floor(t0 * SR), gl = near * cos((pan + 1) * PI / 4), gr = near * sin((pan + 1) * PI / 4); for (let i = 0; i < n; i++) { const e = exp(-i / (0.0045 * SR)) + 0.5 * exp(-abs(i - 0.006 * SR) / (0.002 * SR)), y = (rnd() - 0.5) * e * (1 - r) * 6 + a1 * y1 + a2 * y2; y2 = y1; y1 = y; const j = i0 + i; if (loop || j < L.length) { L[j % L.length] += y * gl; R[j % R.length] += y * gr; } } }
// an s, t, k or sh between the vowels
function hiss(out, t0, near, pan) { const L = out[0], R = out[1], f = rr(2300, 5600), r = exp(-PI * rr(700, 1800) / SR), a1 = 2 * r * cos(2 * PI * f / SR), a2 = -r * r, n = floor(rr(0.02, 0.09) * SR), i0 = floor(t0 * SR), gl = near * cos((pan + 1) * PI / 4), gr = near * sin((pan + 1) * PI / 4); let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const y = (rnd() - 0.5) * (1 - r) * 1.6 * sin(PI * pow(i / n, 0.6)) + a1 * y1 + a2 * y2; y2 = y1; y1 = y; const j = (i0 + i) % L.length; L[j] += y * gl; R[j] += y * gr; } }
function whistle(out, t0, near, pan) { const L = out[0], R = out[1], dur = rr(0.35, 0.8), n = floor(dur * SR), i0 = floor(t0 * SR), f = rr(1700, 2700), g = pick([1.25, 1.4, 0.8]); let ph = 0; for (let i = 0; i < n; i++) { const u = i / n; ph += f * (1 + (g - 1) * sin(PI * min(1, u * 1.2))) / SR; const v = (sin(2 * PI * ph) + 0.06 * (rnd() - 0.5)) * min(1, u * 14) * min(1, (1 - u) * 9) * near; const j = (i0 + i) % L.length; L[j] += v * cos((pan + 1) * PI / 4); R[j] += v * sin((pan + 1) * PI / 4); } }

// The bowl: a cloud of early reflections, then a long tail that loses its top end. Loops are run round twice so the tail joins up.
function bowl(out, wet, tail, loop) {
  const N = out[0].length, turns = loop ? 2 : 1, D = [1553, 1933, 2311, 2767, 3251, 3719, 4337, 4931].map((d) => floor(d * 1.35)), B = D.map((d) => new Float32Array(d)), at = D.map(() => 0), lp = D.map(() => 0), g = D.map((d) => pow(10, -3 * d / SR / tail)), early = Array.from({ length: 14 }, () => [floor(rr(0.012, 0.16) * SR), rr(0.12, 0.42) * (rnd() < 0.5 ? -1 : 1), rnd()]), res = [new Float32Array(N), new Float32Array(N)], o = new Float32Array(8);
  for (let k = 0; k < N * turns; k++) {
    const i = k % N; let el = 0, er = 0; for (const [d, a, s] of early) { const j = i - d; if (j < 0 && !loop) continue; const q = (j + N) % N, v = (out[0][q] * (1 - s) + out[1][q] * s) * a; el += v * (1 - s * 0.7); er += v * (0.3 + s * 0.7); }
    let sum = 0; for (let c = 0; c < 8; c++) { o[c] = B[c][at[c]]; sum += o[c]; } sum *= 0.25;
    for (let c = 0; c < 8; c++) { lp[c] += (o[c] - sum - lp[c]) * 0.42; B[c][at[c]] = (c % 2 ? er : el) * 0.5 + (c < 4 ? out[0][i] : out[1][i]) * 0.25 + lp[c] * g[c]; if (++at[c] === D[c]) at[c] = 0; }
    if (k >= N * (turns - 1)) { res[0][i] = out[0][i] * (1 - wet * 0.5) + wet * (el * 0.6 + (o[0] + o[2] + o[4] + o[6]) * 0.5); res[1][i] = out[1][i] * (1 - wet * 0.5) + wet * (er * 0.6 + (o[1] + o[3] + o[5] + o[7]) * 0.5); }
  } return res;
}
const level = (out, rms, top = 0.9) => { let s = 0; for (const c of out) { let a = 0, b = 0; const k = 1 - exp(-2 * PI * 170 / SR); for (let turn = 0; turn < 2; turn++) for (let i = 0; i < c.length; i++) { a += (c[i] - a) * k; if (turn) c[i] -= a; } } for (const c of out) for (const v of c) s += v * v; const k = rms / sqrt(s / out.length / out[0].length); for (const c of out) for (let i = 0; i < c.length; i++) c[i] = top * tanh(c[i] * k / top); return out; };
const body = () => { const r = rnd(); return r < 0.55 ? { size: rr(0.95, 1.06), base: rr(105, 165) } : r < 0.9 ? { size: rr(1.12, 1.22), base: rr(185, 260) } : { size: rr(1.28, 1.42), base: rr(260, 360) }; }; // men, women, children
const place = () => ({ near: 0.06 + 1.6 * pow(rnd(), 5), pan: bell() * 1.0 });
const buf = (s) => [new Float32Array(floor(s * SR)), new Float32Array(floor(s * SR))];
const swell = (a, r) => (u) => min(1, u / a) * min(1, (1 - u) / r);

const PARTS = {
  // people talking among themselves: phrases, syllable by syllable
  murmur() { const T = 12, out = buf(T); for (let k = 0; k < 64; k++) { const w = body(), p = place(); let t = rr(0, T), left = T * rr(0.35, 0.7); while (left > 0) { const n = 2 + floor(rnd() * 7), top = w.base * rr(1, 1.35); for (let s = 0; s < n; s++) { const d = rr(0.11, 0.26), f = top * (1 - 0.28 * s / n) * rr(0.94, 1.08), e = rr(0.9, 1.12), g = rr(0.5, 1); voice(out, t, d, { pitch: (u) => f * (1 + (e - 1) * u), loud: (u) => g * sin(PI * pow(u, 0.7)), path: [pick(Object.keys(V)), pick(Object.keys(V))], ...w, ...p, press: 0.55, breath: 0.12 }); if (rnd() < 0.55) hiss(out, t + d * 0.9, p.near * g, p.pan); t += d * rr(0.9, 1.15); left -= d; } const rest = rr(0.15, 1.3); t += rest; left -= rest * 0.5; } } for (let i = 0; i < 40; i++) clap(out, rr(0, T), rr(0.05, 0.3), bell()); return level(bowl(out, 0.42, 1.5, true), 0.13); },
  // a stand on its feet: yeahs, woos and come-ons on top of each other, hands, the odd whistle
  cheer() { const T = 12, out = buf(T); for (let k = 0; k < 230; k++) { let t = rr(0, T); if (rnd() < 0.45) t = pick([0.8, 2.9, 4.4, 6.9, 9.1, 10.6]) + pow(rnd(), 1.6) * 0.7; shout(out, t, place()); } for (let k = 0; k < 26; k++) { let t = rr(0, T); const gap = rr(0.19, 0.27), p = place(), n = 8 + floor(rnd() * 22); for (let i = 0; i < n; i++) { clap(out, t + rr(-0.012, 0.012), p.near * 1.5, p.pan); t += gap; } } for (let i = 0; i < 7; i++) whistle(out, rr(0, T), rr(0.02, 0.07), bell()); return level(bowl(out, 0.42, 1.9, true), 0.15); },
  // touchdown
  roar() { const T = 5.2, out = buf(T); for (let k = 0; k < 170; k++) { const w = body(), p = place(), f = w.base * rr(1.7, 2.7), d = rr(1.3, 3.1), t = pow(rnd(), 1.7) * 0.55, h = rr(1.05, 1.3); voice(out, t, d, { pitch: (u) => f * (0.78 + (h - 0.78) * sin(PI * min(0.62, u * 1.5 + 0.12))) * (1 - 0.22 * u * u), loud: swell(0.06, 0.6), path: pick([['ee', 'ae', 'ah'], ['eh', 'ae', 'ae', 'ah'], ['oo', 'oo', 'ah'], ['ah', 'ae'], ['oo', 'oh', 'oo']]), ...w, ...p, press: 0.95, breath: 0.1, loop: false }); } for (let k = 0; k < 90; k++) shout(out, rr(0.7, 3), place(), false); for (let k = 0; k < 460; k++) clap(out, 0.3 + rr(0, 4) * rr(0.5, 1), rr(0.1, 0.8), bell(), false); return fade(level(bowl(out, 0.55, 2.0, false), 0.2), 0.9); },
  // a big hit
  ooh() { const T = 2.6, out = buf(T); for (let k = 0; k < 85; k++) { const w = body(), p = place(), f = w.base * rr(1.15, 1.75), d = rr(0.75, 1.5); voice(out, 0.02 + pow(rnd(), 1.5) * 0.24, d, { pitch: (u) => f * (1.08 + 0.12 * sin(PI * min(1, u * 3)) - 0.36 * u), loud: swell(0.1, 0.65), path: pick([['oh', 'oh', 'oo'], ['oo', 'oh', 'oo'], ['aw', 'oh', 'oo']]), ...w, ...p, press: 0.55, breath: 0.09, loop: false }); } return fade(level(bowl(out, 0.55, 1.6, false), 0.17), 0.6); },
  // and he is down
  aww() { const T = 3, out = buf(T); for (let k = 0; k < 80; k++) { const w = body(), p = place(), f = w.base * rr(1.3, 1.9), d = rr(0.95, 1.8); voice(out, 0.02 + pow(rnd(), 1.4) * 0.35, d, { pitch: (u) => f * (1.05 - 0.45 * pow(u, 0.8)), loud: swell(0.12, 0.7), path: pick([['ae', 'uh', 'oh'], ['ah', 'oh', 'oo'], ['uh', 'oh', 'oh'], ['ah', 'aw', 'oo']]), ...w, ...p, press: 0.5, breath: 0.12, loop: false }); } return fade(level(bowl(out, 0.55, 1.6, false), 0.15), 0.7); },
  // nice move
  hey() { const T = 2, out = buf(T); for (let k = 0; k < 70; k++) { const w = body(), p = place(), f = w.base * rr(1.6, 2.4), d = rr(0.35, 0.95); voice(out, pow(rnd(), 1.4) * 0.28, d, { pitch: (u) => f * (0.9 + 0.28 * sin(PI * min(1, u * 1.7)) - 0.2 * u), loud: swell(0.08, 0.5), path: pick([['eh', 'ee'], ['ee', 'eh', 'ae'], ['oo', 'oo'], ['ah', 'ae'], ['oh', 'oh']]), ...w, ...p, press: 0.85, breath: 0.08, loop: false }); } for (let k = 0; k < 70; k++) clap(out, 0.15 + rr(0, 1.1), rr(0.1, 0.7), bell(), false); return fade(level(bowl(out, 0.5, 1.5, false), 0.15), 0.5); },
};
function shout(out, t, p, loop = true) { const w = body(), kind = rnd(), f = w.base * rr(1.6, 2.5), g = rr(0.4, 1); if (kind < 0.42) voice(out, t, rr(0.5, 1.5), { pitch: (u) => f * (0.86 + 0.26 * sin(PI * min(1, u * 1.35)) - 0.14 * u), loud: (u) => g * swell(0.09, 0.45)(u), path: pick([['ee', 'eh', 'ae'], ['ee', 'ae', 'ah'], ['eh', 'ae', 'ae']]), ...w, ...p, press: 0.9, breath: 0.08, loop }); else if (kind < 0.7) voice(out, t, rr(0.6, 1.7), { pitch: (u) => f * 1.25 * (0.75 + 0.5 * sin(PI * pow(u, 0.8))), loud: (u) => g * swell(0.12, 0.4)(u), path: ['oo', 'oo', 'oh', 'oo'], ...w, ...p, press: 0.6, breath: 0.07, loop }); else { const n = 2 + floor(rnd() * 3); let q = t; for (let i = 0; i < n; i++) { const d = rr(0.16, 0.42), h = rr(0.85, 1.15); voice(out, q, d, { pitch: (u) => f * h * (1.05 - 0.2 * u), loud: (u) => g * sin(PI * pow(u, 0.6)), path: [pick(['oh', 'uh', 'ah', 'eh', 'ih']), pick(['oh', 'ah', 'aw', 'eh'])], ...w, ...p, press: 0.85, breath: 0.08, loop }); q += d * rr(0.95, 1.3); } } }
const fade = (out, t) => { const n = floor(t * SR); for (const c of out) for (let i = 0; i < n; i++) c[c.length - 1 - i] *= sin(PI / 2 * i / n) ** 2; return out; };

if (!isMainThread) { seed = workerData.seed; const o = PARTS[workerData.name](); parentPort.postMessage(o, o.map((c) => c.buffer)); } else {
  const keep = process.argv[2] || mkdtempSync(join(tmpdir(), 'crowd-')); mkdirSync(keep, { recursive: true });
  const names = Object.keys(PARTS), done = {}; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < names.length) { const i = next++, name = names[i]; done[name] = await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { name, seed: 1000 + i * 77 } }); w.on('message', ok); w.on('error', no); }); } }));
  const LOOP = { murmur: 1, cheer: 1 }, PAD = 0.25, text = [];
  for (const name of names) {
    let ch = done[name]; if (LOOP[name]) { const n = floor(PAD * SR), N = ch[0].length; ch = ch.map((c) => { const o = new Float32Array(N + 2 * n); for (let i = 0; i < o.length; i++) o[i] = c[(i - n + N) % N]; return o; }); } // the encoder smears the ends, so loop from inside
    const N = ch[0].length, b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40); for (let i = 0; i < N; i++) for (const c of [0, 1]) b.writeInt16LE(max(-32768, min(32767, ch[c][i] * 32767 | 0)), 44 + i * 4 + c * 2);
    const wav = join(keep, name + '.wav'), mp3 = join(keep, name + '.mp3'); writeFileSync(wav, b); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', LOOP[name] ? '64k' : '56k', '-map_metadata', '-1', '-write_xing', '0', mp3]);
    const d = readFileSync(mp3); text.push(`  ${name}: '${d.toString('base64')}',`); console.log(name.padEnd(7), (N / SR).toFixed(1) + ' s', (d.length / 1024).toFixed(0) + ' KB');
  }
  writeFileSync(new URL('../src/crowd-data.js', import.meta.url), `// Made by tools/crowd.mjs. The loops repeat every ${12} s, starting anywhere.\nexport const LOOP = 12;\nexport const CROWD = {\n${text.join('\n')}\n};\n`);
}
