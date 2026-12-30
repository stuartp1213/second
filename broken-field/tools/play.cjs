// Plays the real game in a phone-sized browser, fast-forwarding between moments,
// and saves screenshots to shots/. Exits non-zero on any page error.
//   npm start            (in another terminal)
//   node tools/play.cjs [base url] [scenes, comma separated]
// Scenes: menu port tall drive fail looks slide. They are independent: run a few
// at a time in separate processes to go faster. Some use the full picture, some the light one.
const { chromium } = require('playwright'); const fs = require('fs');
const base = process.argv[2] || 'http://localhost:8080', only = process.argv[3]?.split(','); fs.mkdirSync('shots', { recursive: true });
let bad = 0;
(async () => {
  const b = await chromium.launch();
  const open = async (name, vp, fn, gfx = 'low') => {
    if (only && !only.includes(name)) return;
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
    p.setDefaultTimeout(40000);
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('requestfailed', (r) => errs.push('failed ' + r.url()));
    await p.addInitScript((g) => { if (!localStorage.getItem('broken-field-1')) localStorage.setItem('broken-field-1', JSON.stringify({ gfx: g })); }, gfx); await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world);
    await p.evaluate(() => {
      game.manual = true;
      // run the game loop until cond() holds, then draw a few frames so cameras settle
      window.ff = async (cond, max = 90) => { game.blind = true; let n = 0; while (!cond() && n < max * 60) { game.tickOnce(1 / 60); if (++n % 30 === 0 || !['play', 'replay', 'title'].includes(game.mode)) await new Promise((r) => setTimeout(r, ['play', 'replay'].includes(game.mode) ? 0 : 20)); } game.blind = false; if (!cond()) throw new Error('never happened: ' + cond); draw(2); };
      window.draw = (k = 1) => { for (let i = 0; i < k; i++) game.tickOnce(1 / 60); };
      window.useBot = async () => { const { botInput } = await import('./tools/bot.mjs'); const m = new WeakMap(); game.bot = (w) => { if (!m.has(w)) m.set(w, {}); return botInput(w, m.get(w)); }; };
    });
    const shot = (n) => p.screenshot({ path: `shots/${name}-${n}.png` });
    try { await fn(p, shot); } catch (e) { errs.push('SCRIPT ' + e.message.slice(0, 400)); await shot('error').catch(() => {}); }
    console.log(name, errs.length ? errs : 'ok'); bad += errs.length; await ctx.close();
  };
  const L = { width: 844, height: 390 }, P = { width: 390, height: 844 }, ev = (p, f, a) => p.evaluate(f, a);
  await Promise.all([
    open('menu', L, async (p, s) => {
      await ev(p, () => { draw(); }); await s('title');
      await ev(p, () => { game.save.open = 6; game.save.best = { 0: 9100, 1: 12500, 2: 7000 }; });
      for (const [id, n] of [['pick', 'levels'], ['help', 'how'], ['opts', 'settings']]) { await p.tap('#' + id); await s(n); await p.tap(`#${n} .back`); }
    }),
    open('port', P, async (p, s) => { await ev(p, () => draw()); await s('title'); await p.tap('#play'); await ev(p, () => ff(() => game.mode === 'play' && game.intro >= 1)); await s('ready'); await p.touchscreen.tap(100, 600); await ev(p, () => ff(() => game.world.state === 'live' && game.world.yards > 8)); await s('run'); }, 'high'),
    open('tall', P, async (p, s) => { // every other screen, held upright
      await ev(p, () => { draw(); game.save.open = 6; game.save.best = { 0: 9100, 1: 12500, 2: 7000 }; });
      for (const [id, n] of [['pick', 'levels'], ['help', 'how'], ['opts', 'settings']]) { await p.tap('#' + id); await s(n); await p.tap(`#${n} .back`); }
      await ev(p, () => useBot()); await ev(p, () => { game.startLevel(39); return ff(() => game.world.combo > 1); }); await p.tap('#pauseBtn'); await s('pause'); await p.tap('#resume');
      await ev(p, () => { game.bot = () => ({ go: true, steer: 0 }); return ff(() => game.mode === 'replay' && game.rep.t > game.rep.hit + 0.02); }); await ev(p, () => draw(70)); await s('replay');
      await ev(p, () => { game.hurt = 99; return ff(() => { if (game.mode === 'replay') game.rep.t = 99; return game.mode === 'result'; }); }); await p.waitForTimeout(500); await s('over');
      await ev(p, async () => { await useBot(); game.startLevel(0); return ff(() => game.mode === 'result', 400); }); await p.waitForTimeout(500); await s('result');
    }),
    open('drive', L, async (p, s) => { // a bot clears level 1 end to end
      await p.tap('#play'); await ev(p, () => ff(() => game.mode === 'play' && game.intro > 0.35)); await s('flyover'); await ev(p, () => ff(() => game.intro >= 1)); await s('ready');
      await ev(p, () => window.useBot()); await ev(p, () => ff(() => game.world.defenders.some((d) => d.st === 'commit' || d.st === 'dive') || game.world.state === 'td')); await s('evade');
      await ev(p, () => ff(() => game.world.state === 'td' && game.world.stateT > 1.4)); await s('td');
      await ev(p, () => ff(() => game.mode === 'result', 400)); await p.waitForTimeout(500); await s('result');
      console.log('  saved:', await ev(p, () => localStorage.getItem('broken-field-1')));
      await p.tap('#next'); await ev(p, () => ff(() => game.mode === 'play' && game.li === 1)); await s('level2');
    }),
    open('fail', L, async (p, s) => {
      await ev(p, () => { game.startLevel(39); return ff(() => game.world.stateT > 0.5); }); await p.touchscreen.tap(100, 200);
      await ev(p, () => ff(() => game.world.player.body.limp && game.world.player.limpT > 0.12)); await s('hit');
      await ev(p, () => ff(() => game.mode === 'replay' && game.rep.t > game.rep.hit + 0.02)); await ev(p, () => draw(70)); await s('replay');
      await p.touchscreen.tap(300, 200); await ev(p, () => ff(() => game.mode === 'play' && game.world.state === 'ready'));
      console.log('  bruising after a tackle:', await ev(p, () => game.hurt), 'injuries', await ev(p, () => JSON.stringify(game.inj)));
      await ev(p, () => { game.inj = { legL: 1, legR: 0, armL: 0, armR: 1, ribs: 0.6 }; game.power = 1; game.kickOff(true); return ff(() => game.world.stateT > 0.5); });
      await p.touchscreen.tap(100, 200); await ev(p, () => ff(() => game.world.yards > 5)); await p.waitForTimeout(600); await s('hurt'); await ev(p, () => { const v = game.view, w = game.world.player; v.frame(game.snap, { n: 1 + game.world.defenders.length, kinds: game.kinds, held: true, hand: w.hand, injuries: { legL: 2, legR: 1, armL: 1, armR: 2, ribs: 1 } }, 0.0001, (v) => { v.camPos.set(w.x + 1.5, 1.3, w.z - 2.6); v.camAt.set(w.x, 0.9, w.z); }); }); await s('wounds');
      await p.tap('#pauseBtn'); await s('pause'); await p.tap('#resume');
      await ev(p, () => { game.hurt = 99; return ff(() => { if (game.mode === 'replay') game.rep.t = 99; return game.mode === 'result'; }); }); await p.waitForTimeout(500); await s('over');
    }),
    open('looks', L, async (p, s) => { await ev(p, () => window.useBot()); for (const l of [19, 49, 59, 69, 99]) { await ev(p, (l) => { game.startLevel(l); return ff(() => game.world.stateT > 0.1); }, l); await ev(p, () => ff(() => game.world.combo > 1 || game.world.player.body.limp)); await s('L' + (l + 1)); } }, 'high'),
    open('slide', L, async (p, s) => { // slide tackle a lineman, then under a hurdle
      await ev(p, () => { let big; const near = (w) => { const l = [...w.defenders].sort((a, b) => b.z - a.z); return l[0]?.kind === 'big' && Math.abs(l[0].x) < 3 && (!l[1] || l[0].z - l[1].z > 7) ? l[0] : null; }; for (let i = 0; i < 100 && !big; i++) { game.startLevel(i); big = near(game.world); } window.big = big; game.intro = 1; game.bot = (w) => { const d = big, r = Math.hypot(d.x - w.player.x, d.z - w.player.z); return { go: true, steer: Math.max(-1, Math.min(1, (d.x - w.player.x) * 1.6)), act: r < 3 && !w.used ? (w.used = true, 'slide') : null }; }; return ff(() => game.world.player.move === 'slide' && game.world.player.moveT > 0.2); }); await s('go');
      await ev(p, () => ff(() => window.big.swept)); await ev(p, () => draw(14)); await s('sweep');
    }, 'medium'),
  ]);
  await b.close(); process.exit(bad ? 1 : 0);
})();
