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
      clock += 0.6; return { acts: seen.map((s) => s.act).filter(Boolean).join(','), dirs: seen.map((s) => (s.act ? s.dir : '')).join(''), stick: await p.evaluate(() => getComputedStyle(document.getElementById('stick')).display), last: seen[path.length - 1] };
    };
    const hold = async (sel) => { const r = await p.evaluate((s) => { const q = document.querySelector(s).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, sel); return r; };
    return { p, stroke, hold };
  };
  const ok = (name, got, want) => { const y = got === want; if (!y) bad++; console.log(y ? 'ok  ' : 'FAIL', name, y ? '' : `got ${got}, wanted ${want}`); };
  // a straight drag of (dx, dy) taking `ms`, in 8 ms samples like a real screen
  const drag = (x, y, dx, dy, ms) => { const n = Math.max(1, Math.round(ms / 8)); return [[0, x, y], ...Array.from({ length: n }, (_, i) => [ms / n, x + dx * (i + 1) / n, y + dy * (i + 1) / n])]; };
  // a flick bent round part of a circle, sweeping left (-1) or right (1)
  const bend = (x, y, r, d, deg, ms) => { const n = Math.round(ms / 8); return Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI + (Math.PI / 180) * deg * i / n; return [i ? ms / n : 0, x + d * (r + r * Math.cos(a)), y + r * Math.sin(a)]; }); };
  // the curve a player drew to show how he wants to spin: along the bottom, then up the far side
  const hook = (x, y, d, ms) => { const h = [[0, 0], [18, 10], [38, 19], [69, 21], [105, 17], [132, 11], [158, 1], [185, -16], [207, -45], [222, -76], [225, -100], [225, -140], [222, -192]], n = Math.round(ms / 12); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 12, k = Math.min(11, Math.floor(u)), f = u - k; return [i ? 12 : 0, x + d * (h[k][0] + (h[k + 1][0] - h[k][0]) * f), y + h[k][1] + (h[k + 1][1] - h[k][1]) * f]; }); };
  const one = await phone({ width: 390, height: 844 });
  for (const [n, dx, dy, want] of [['left', -90, 6, 'left'], ['right', 90, -8, 'right'], ['up', 5, -95, 'jump'], ['down', -4, 95, 'slide']]) ok('one thumb: flick ' + n, (await one.stroke(drag(200, 560, dx, dy, 90))).acts, want);
  ok('one thumb: tap spins', (await one.stroke([[0, 200, 560], [40, 201, 561]])).acts, 'spin');
  { const s = await one.stroke(drag(200, 560, 45, 0, 260)); ok('one thumb: a slow drag steers, no move', s.acts, ''); ok('one thumb: and steers right', s.last.steer > 0.6, true); }
  { const s = await one.stroke(drag(160, 560, 55, 0, 300)); ok('one thumb: hard over is still only steering', s.last.steer > 0.95 && s.last.steer <= 1.1, true); }
  { const s = await one.stroke(drag(160, 560, 120, 0, 500)); ok('one thumb: past that he keeps turning', s.last.steer > 1.2, true); }
  for (const [n, d] of [['left', -1], ['right', 1]]) { const s = await one.stroke(bend(200, 560, 70, d, 130, 110)); ok('one thumb: curved flick spins ' + n, s.acts + s.dirs, 'spin' + d); }
  for (const [n, d, x] of [['left', -1, 320], ['right', 1, 80]]) { const s = await one.stroke(hook(x, 600, d, 330)); ok('one thumb: big hook spins ' + n, s.acts + s.dirs, 'spin' + d); }
  { const s = await one.stroke([...drag(200, 560, 0, 55, 260), [150, 200, 616]]); ok('one thumb: a slow pull down runs him back', String(s.last.back) + s.acts, 'true'); }
  { const s = await one.stroke(drag(200, 560, 0, -45, 260)); ok('one thumb: a slow push up sprints, no hurdle', s.acts + s.last.sprint, 'true'); }
  ok('one thumb: flick and return is one move', (await one.stroke([...drag(200, 560, 90, 0, 90), ...drag(290, 560, -90, 0, 110).slice(1)])).acts, 'right');
  ok('one thumb: two flicks in one touch', (await one.stroke([...drag(200, 560, 80, 0, 80), [330, 280, 560], ...drag(280, 560, 0, -80, 80).slice(1)])).acts, 'right,jump');
  for (const [sel, act] of [['.md', 'stiff']]) { const [x, y] = await one.hold('#pad ' + sel); ok('one thumb: button ' + act, (await one.stroke([[0, x, y]])).acts, act); }
  { const [x, y] = await one.hold('#pad .sb'); const s = await one.stroke([[0, x, y], [300, x + 2, y]]); ok('one thumb: hold showboat', s.last.showboat, true); ok('one thumb: release showboat', await one.p.evaluate(() => game.input.read().showboat), false); }
  const two = await phone({ width: 844, height: 390 });
  ok('two thumbs: a fast drag only steers', (await two.stroke(drag(150, 250, 60, 0, 60))).acts, '');
  { const s = await two.stroke([...drag(150, 200, 0, 55, 120), [200, 150, 257]]); ok('two thumbs: pull down runs him back', String(s.last.back) + s.acts, 'true'); }
  for (const [sel, act] of [['.lf', 'left'], ['.rt', 'right'], ['.up', 'jump'], ['.dn', 'slide'], ['.sp', 'spin'], ['.md', 'stiff']]) { const [x, y] = await two.hold('#pad ' + sel); ok('two thumbs: button ' + act, (await two.stroke([[0, x, y]])).acts, act); }
  // tilt: no stick anywhere, whichever way up the phone is
  for (const [name, vp, x, y] of [['tilt upright', { width: 390, height: 844 }, 200, 520], ['tilt sideways', { width: 844, height: 390 }, 620, 200]]) {
    const t = await phone(vp); await t.p.evaluate(() => { game.input.tiltOn = true; game.input.tip(50, 0, 0); game.input.recentre(); });
    const tip = (g) => t.p.evaluate((g) => { game.input.tip(50, g, 0); return game.input.read().steer; }, g);
    ok(name + ': level goes straight', await tip(0.5), 0); { const l = await tip(-20), r = await tip(20), far = await tip(48); ok(name + ': tips left and right', l < -0.3 && r > 0.3 && r <= 1, true); ok(name + ': tipped right over he keeps turning', far > 1.1, true); } await tip(0);
    for (const [n, dx, dy, want] of [['left', -90, 6, 'left'], ['right', 90, -8, 'right'], ['up', 5, -95, 'jump'], ['down', -4, 95, 'slide']]) ok(`${name}: swipe ${n}`, (await t.stroke(drag(x, y, dx, dy, 90))).acts, want);
    for (const [n, d] of [['left', -1], ['right', 1]]) { const s = await t.stroke(bend(x, y, 70, d, 130, 110)); ok(`${name}: curved swipe spins ${n}`, s.acts + s.dirs, 'spin' + d); }
    for (const ms of [250, 500, 800]) for (const [n, d] of [['left', -1], ['right', 1]]) { const s = await t.stroke(hook((vp.height > 500 ? x : 420) - d * 110, y + (vp.height > 500 ? 80 : 110), d, ms)); ok(`${name}: hook of ${ms} ms spins ${n}`, s.acts + s.dirs, 'spin' + d); }
    { const s = await t.stroke([[0, x, y], [150, x, y], ...drag(x, y, 70, 0, 80).slice(1)], true); await t.p.waitForTimeout(120); ok(name + ': flick and rest is a juke', s.acts || await t.p.evaluate(() => game.input.read().act), 'right'); await t.stroke([]); }
    { const s = await t.stroke([[0, x, y], [60, x, y], [120, x + 1, y], [120, x, y + 1]]); ok(name + ': tap and hold sprints, no stick, no move', [s.last.sprint, s.acts, s.stick].join(), 'true,,none'); }
    { const s = await t.stroke([[0, x, y], [150, x, y + 1], ...drag(x, y, 90, 0, 90).slice(1), [200, x + 90, y]]); ok(name + ': swipe while holding keeps sprinting', s.acts + s.last.sprint, 'righttrue'); }
    ok(name + ': letting go stops the sprint', await t.p.evaluate(() => game.input.read().sprint), false);
    ok(name + ': only the buttons you cannot swipe', await t.p.evaluate(() => [...document.querySelectorAll('#pad button')].filter((b) => b.offsetWidth).map((b) => b.dataset.a).join()), 'stiff,showboat');
    await t.p.screenshot({ path: `shots/${name.replace(' ', '-')}.png` });
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
