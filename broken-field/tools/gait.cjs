// Contact sheet of one stride, side on and from the game camera, plus measurements. Writes shots/gait-<name>.png
// Usage: node tools/gait.cjs [name] [base url] [run|sprint|showboat|limp|chase]
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const fs = require('fs'); fs.mkdirSync('shots', { recursive: true });
const [, , name = 'now', base = 'http://localhost:8080', kind = 'sprint'] = process.argv, F = 8;
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 400 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world);
  await p.addStyleTag({ content: 'body > *:not(canvas) { display: none !important }' });
  await p.evaluate((kind) => {
    game.manual = true; game.startLevel(0); game.intro = 1; const w = game.world, chase = kind === 'chase';
    for (const d of w.defenders) d.z += 300; if (kind === 'limp') { w.injuries.legL = 1; }
    if (chase) { const d = w.defenders[0]; d.z = -30; d.x = 0; d.wake = 99; w.player.z = 1.5; }
    game.bot = () => ({ steer: 0, go: true, sprint: kind === 'sprint', showboat: kind === 'showboat' });
    window.who = () => (chase ? w.defenders[0] : w.player);
    window.side = (v) => { const a = who(); v.camPos.set(a.x + 4.6, 1.05, a.z); v.camAt.set(a.x, 0.95, a.z); v.fov = 30; v.cam.fov = 30.1; };
    for (let i = 0; i < (chase ? 60 : 150); i++) game.tickOnce(1 / 60);
  }, kind);
  const m = await p.evaluate(() => { // one second at full rate, straight from the bodies
    const a = who(), B = a.body, X = B.x, g = 0.09 * B.scale; let air = 0, slip = 0, pl = 0, lo = 9, hi = 0, knee = 0, t0 = game.world.t, z0 = a.z, steps = 0, was = [0, 0]; const last = [null, null], n = 120;
    for (let i = 0; i < n; i++) { game.tickOnce(1 / 120); let down = 0; const py = X[7]; lo = Math.min(lo, py); hi = Math.max(hi, py); knee = Math.max(knee, X[34] - py, X[37] - py);
      for (const k of [0, 1]) { const y = X[40 + k * 3], z = X[41 + k * 3], on = y < g + 0.045; if (on) { down++; if (last[k] !== null) { slip += Math.abs(z - last[k]); pl++; } if (!was[k]) steps++; } last[k] = on ? z : null; was[k] = on; } if (!down) air++; }
    const s = game.world.t - t0; return { speed: +(Math.abs(a.z - z0) / s).toFixed(2), stepsPerSec: +(steps / s).toFixed(1), airborne: Math.round(air / n * 100) + '%', hipBounceCm: +((hi - lo) * 100).toFixed(1), kneeAboveHipCm: +(knee * 100).toFixed(1), plantedFootSlip: +(slip / Math.max(1, pl) * 120).toFixed(2) + ' m/s' };
  }); console.log(name, kind, JSON.stringify(m));
  const files = [];
  for (const view of ['side', 'game']) { await p.evaluate((v) => { game.cam = v === 'side' ? side : null; for (let i = 0; i < (v === 'side' ? 1 : 30); i++) game.tickOnce(1 / 60); }, view);
    for (let i = 0; i < F; i++) { await p.evaluate((f) => { const a = who(), to = a.phase + Math.PI * 2 / f; let k = 0; while (a.phase < to && k++ < 200) game.tickOnce(1 / 240); }, F); const f = `shots/_g-${view}-${i}.png`; await p.screenshot({ path: f }); files.push(f); } }
  await b.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % F) * 400}_${Math.floor(i / F) * 400}`).join('|')}`, `shots/gait-${name}.png`]); files.forEach((f) => fs.unlinkSync(f));
})();
