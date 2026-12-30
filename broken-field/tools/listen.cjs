// Plays a short made-up match through the game's own sound code and saves it, so it can be listened to
// and measured without a phone. Usage: node tools/listen.cjs out.wav [base url]
const { chromium } = require('playwright'); const fs = require('fs'); const [, , out = 'shots/sound.wav', base = 'http://localhost:8080'] = process.argv;
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(base + '/style.css');
  const r = await p.evaluate(async () => {
    const T = 26, SR = 44100, oc = new OfflineAudioContext(2, T * SR, SR); window.AudioContext = function () { return oc; }; window.webkitAudioContext = window.AudioContext;
    const { Sound } = await import('/src/audio.js'), s = new Sound(), t0 = performance.now(); s.unlock(); while (!s.ready) await new Promise((f) => setTimeout(f, 5)); const ready = performance.now() - t0;
    // when, what: a quiet start, a run with two good moves, a huge hit, then a second run all the way
    const cues = [[5, 'cheer'], [7, 'cheer'], [9, 'slam', 1], [9, 'gasp', 1], [10.4, 'whistle'], [10.4, 'groan'], [16.2, 'cheer'], [19, 'roar'], [19, 'horn'], [3.4, 'hut'], [5, 'whoosh', 'left'], [7, 'whoosh', 'spin'], [6, 'ding', 1], [7.2, 'ding', 3], [16.2, 'whoosh', 'jump'], [9.6, 'crack'], [12, 'hurt', 0.5], [16, 'hit', 6]];
    const mood = (t) => t < 3.5 ? 0.15 : t < 9 ? 0.15 + 0.09 * (t - 3.5) : t < 14 ? Math.max(0.15, 0.6 - 0.2 * (t - 9)) : t < 19 ? 0.2 + 0.12 * (t - 14) : t < 23 ? 1 : 1 - 0.25 * (t - 23), running = (t) => (t > 3.5 && t < 9) || (t > 14 && t < 19);
    let foot = 0; const step = 1 / 30;
    for (let k = 1; k * step < T - 0.1; k++) { const t = k * step; oc.suspend(t).then(() => { s.hype(mood(t)); s.wind(running(t) ? 0.8 : 0); s.breathe(running(t) ? 0.7 : t > 9 && t < 13 ? 0.8 : 0); if (running(t) && (foot += step) > 0.17) { foot = 0; s.step(false); } for (const c of cues) if (!c.done && c[0] <= t) { c.done = true; s[c[1]](c[2]); } oc.resume(); }); }
    const buf = await oc.startRendering(), a = new Int16Array(buf.length * 2); let peak = 0, over = 0; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); if (Math.abs(d[i]) > 1) over++; a[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767; } }
    let bin = ''; const u = new Uint8Array(a.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return { ready, peak, over, SR, pcm: btoa(bin) };
  });
  const d = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.SR, 24); h.writeUInt32LE(r.SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); fs.writeFileSync(out, Buffer.concat([h, d]));
  console.log(`crowd ready in ${r.ready.toFixed(0)} ms, loudest ${r.peak.toFixed(2)}, samples over the top ${r.over}`); await b.close();
})();
