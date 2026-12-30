// Contact sheets of every move, from the game camera and side on. Writes shots/moves-<view>.png
// Usage: node tools/moves.cjs [base url] [move,move,...]
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const fs = require('fs'); fs.mkdirSync('shots', { recursive: true });
const base = process.argv[2] || 'http://localhost:8080', F = 8, JUKES = ['cut', 'hop', 'fake', 'cross', 'spin'], MOVES = { cut: 0.48, hop: 0.48, fake: 0.48, cross: 0.48, spin: 0.5, jump: 0.8, slide: 0.7, stiff: 0.62, truck: 0.6, showboat: 0.45 }; const LIST = process.argv[3] ? process.argv[3].split(',') : Object.keys(MOVES);
(async () => {
  const film = async (view) => {
    const b = await chromium.launch(); // one each, so they draw side by side
    const p = await (await b.newContext({ viewport: { width: 260, height: 260 } })).newPage(), files = []; p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world); await p.addStyleTag({ content: 'body > *:not(canvas) { display: none !important }' });
    for (const m of LIST) { const T = MOVES[m];
      await p.evaluate(([m, view, JUKES]) => { game.manual = true; game.startLevel(0); game.intro = 1; const w = game.world; for (const d of w.defenders) d.z += 300; w.power = 1; let sent = false; window.fire = false;
        game.bot = () => { const o = { steer: 0, go: true, showboat: window.fire && m === 'showboat' }; if (window.fire && !sent && m !== 'showboat') { sent = true; if (JUKES.includes(m)) w.jukes = [m]; o.act = JUKES.includes(m) ? 'left' : m; } return o; };
        game.cam = view === 'side' ? (v) => { const q = w.player; v.camPos.set(q.x + 4.4, 1.05, q.z); v.camAt.set(q.x, 0.9, q.z); v.fov = 34; v.cam.fov = 34.1; } : null;
        game.blind = true; for (let i = 0; i < 110; i++) game.tickOnce(1 / 60); game.blind = false; for (let i = 0; i < 2; i++) game.tickOnce(1 / 60); window.fire = true; }, [m, view, JUKES]);
      for (let i = 0; i < F; i++) { await p.evaluate((dt) => { game.blind = true; for (let k = 0; k < 3; k++) game.tickOnce(dt / 4); game.blind = false; game.tickOnce(dt / 4); }, T / F); const f = `shots/_m-${view}-${m}-${i}.png`; await p.screenshot({ path: f }); files.push(f); }
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % F) * 260}_${Math.floor(i / F) * 260}`).join('|')}`, `shots/moves-${view}.png`]); files.forEach((f) => fs.unlinkSync(f)); await b.close();
  };
  await Promise.all([film('side'), film('game')]);
})();
