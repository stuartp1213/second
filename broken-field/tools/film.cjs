// Films the bot playing, one rendered frame at a time, to shots/film-<level>.mp4 (needs Playwright, ffmpeg, npm start).
// Usage: [TALL=1] [DPR=2] [NAME=film-5] node tools/film.cjs [level 1-10] [seconds] [base url] [setup js]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); require('fs').mkdirSync('shots', { recursive: true });
const [, , lv = '5', secs = '15', base = 'http://localhost:8080', setup = ''] = process.argv, FPS = 30, size = process.env.TALL ? { width: 390, height: 844 } : { width: 844, height: 390 }, name = process.env.NAME || 'film-' + lv;
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: size, deviceScaleFactor: +(process.env.DPR || 1), hasTouch: true, isMobile: true })).newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world);
  await p.evaluate(async ([l, s]) => { game.manual = true; const { botInput } = await import('./tools/bot.mjs'), m = new WeakMap(); game.startLevel(l - 1); game.intro = 0.45; game.bot = (w) => { if (!m.has(w)) m.set(w, {}); const i = botInput(w, m.get(w)); i.go = game.intro >= 1; return i; }; if (s) (0, eval)(s); }, [+lv, setup]);
  const f = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-r', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', `shots/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < secs * FPS; i++) { await p.evaluate((d) => { game.tickOnce(d / 2); game.tickOnce(d / 2); }, 1 / FPS); f.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 })); }
  f.stdin.end(); await new Promise((r) => f.on('close', r)); await b.close();
})();
