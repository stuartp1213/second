// Checks both touch schemes with simulated thumbs. Usage: node tools/touch.cjs [base url]. Exits non-zero on failure.
const { chromium } = require('playwright'); const base = process.argv[2] || 'http://localhost:8080';
let bad = 0;
(async () => {
  const b = await chromium.launch();
  const phone = async (vp) => {
    const p = await (await b.newContext({ viewport: vp, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); });
    await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world); const c = await p.context().newCDPSession(p);
    await p.evaluate(() => { game.manual = true; game.startLevel(0); game.intro = 1; game.input.live = true; window.acts = []; });
    let clock = Date.now() / 1000;
    // path: [ms since last, x, y]; the first is the press. Reads the intent after every point.
    const stroke = async (path, hold = false) => {
      const seen = []; let n = 0;
      for (const [ms, x, y] of path) { clock += ms / 1000; await c.send('Input.dispatchTouchEvent', { type: n++ ? 'touchMove' : 'touchStart', touchPoints: [{ x, y, id: 1 }], timestamp: clock }); await p.evaluate(() => new Promise((r) => requestAnimationFrame(r))); const i = await p.evaluate(() => game.input.read()); seen.push(i); }
      if (!hold) { clock += 0.03; await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock }); await p.evaluate(() => new Promise((r) => requestAnimationFrame(r))); seen.push(await p.evaluate(() => game.input.read())); }
      clock += 0.6; return { acts: seen.map((s) => s.act).filter(Boolean).join(','), last: seen[path.length - 1] };
    };
    const hold = async (sel) => { const r = await p.evaluate((s) => { const q = document.querySelector(s).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, sel); return r; };
    return { p, stroke, hold };
  };
  const ok = (name, got, want) => { const y = got === want; if (!y) bad++; console.log(y ? 'ok  ' : 'FAIL', name, y ? '' : `got ${got}, wanted ${want}`); };
  // a straight drag of (dx, dy) taking `ms`, in 8 ms samples like a real screen
  const drag = (x, y, dx, dy, ms) => { const n = Math.max(1, Math.round(ms / 8)); return [[0, x, y], ...Array.from({ length: n }, (_, i) => [ms / n, x + dx * (i + 1) / n, y + dy * (i + 1) / n])]; };
  const one = await phone({ width: 390, height: 844 });
  for (const [n, dx, dy, want] of [['left', -90, 6, 'left'], ['right', 90, -8, 'right'], ['up', 5, -95, 'jump'], ['down', -4, 95, 'slide']]) ok('one thumb: flick ' + n, (await one.stroke(drag(200, 560, dx, dy, 90))).acts, want);
  ok('one thumb: tap spins', (await one.stroke([[0, 200, 560], [40, 201, 561]])).acts, 'spin');
  { const s = await one.stroke(drag(200, 560, 45, 0, 260)); ok('one thumb: a slow drag steers, no move', s.acts, ''); ok('one thumb: and steers right', s.last.steer > 0.6, true); }
  { const s = await one.stroke(drag(200, 560, 0, -45, 260)); ok('one thumb: a slow push up sprints, no hurdle', s.acts + s.last.sprint, 'true'); }
  ok('one thumb: flick and return is one move', (await one.stroke([...drag(200, 560, 90, 0, 90), ...drag(290, 560, -90, 0, 110).slice(1)])).acts, 'right');
  ok('one thumb: two flicks in one touch', (await one.stroke([...drag(200, 560, 80, 0, 80), [330, 280, 560], ...drag(280, 560, 0, -80, 80).slice(1)])).acts, 'right,jump');
  for (const [sel, act] of [['.md', 'stiff'], ['.tb', 'turn']]) { const [x, y] = await one.hold('#pad ' + sel); ok('one thumb: button ' + act, (await one.stroke([[0, x, y]])).acts, act); }
  { const [x, y] = await one.hold('#pad .sb'); const s = await one.stroke([[0, x, y], [300, x + 2, y]]); ok('one thumb: hold showboat', s.last.showboat, true); ok('one thumb: release showboat', await one.p.evaluate(() => game.input.read().showboat), false); }
  const two = await phone({ width: 844, height: 390 });
  ok('two thumbs: a fast drag only steers', (await two.stroke(drag(150, 250, 60, 0, 60))).acts, '');
  ok('two thumbs: pull down turns once', (await two.stroke([...drag(150, 200, 0, 55, 120), [200, 150, 257]])).acts, 'turn');
  ok('two thumbs: pull, release up, pull again turns twice', (await two.stroke([...drag(150, 200, 0, 50, 100), ...drag(150, 250, 0, -50, 100).slice(1), ...drag(150, 200, 0, 50, 100).slice(1)])).acts, 'turn,turn');
  for (const [sel, act] of [['.lf', 'left'], ['.rt', 'right'], ['.up', 'jump'], ['.dn', 'slide'], ['.sp', 'spin'], ['.md', 'stiff']]) { const [x, y] = await two.hold('#pad ' + sel); ok('two thumbs: button ' + act, (await two.stroke([[0, x, y]])).acts, act); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
