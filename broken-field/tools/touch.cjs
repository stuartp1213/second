// Checks every touch scheme with simulated thumbs. Usage: node tools/touch.cjs [base url] [thumbs, tilt or sides, to run just that part]. Exits non-zero on failure.
const { chromium } = require('playwright'); const base = process.argv[2] || 'http://localhost:8080', part = process.argv[3], doing = (n) => !part || part === n;
let bad = 0;
(async () => {
  const b = await chromium.launch();
  const phone = async (vp, sides = false) => {
    const p = await (await b.newContext({ viewport: vp, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); });
    await p.goto(base + '/index.html'); await p.waitForFunction(() => window.game?.world); const c = await p.context().newCDPSession(p);
    await p.evaluate(() => { game.manual = true; game.startLevel(0); game.intro = 1; game.input.live = true; window.acts = []; }); await p.evaluate((v) => { game.input.taps = v; }, sides);
    let clock = Date.now() / 1000;
    // path: [ms since last, x, y]; the first is the press. Reads the intent after every point.
    const stroke = async (path, hold = false) => {
      const seen = []; let n = 0;
      for (const [ms, x, y] of path) { clock += ms / 1000; await c.send('Input.dispatchTouchEvent', { type: n++ ? 'touchMove' : 'touchStart', touchPoints: [{ x, y, id: 1 }], timestamp: clock }); await p.evaluate(() => new Promise((r) => requestAnimationFrame(r))); const i = await p.evaluate(() => game.input.read()); seen.push(i); }
      if (!hold) { clock += 0.03; await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock }); await p.evaluate(() => new Promise((r) => requestAnimationFrame(r))); seen.push(await p.evaluate(() => game.input.read())); }
      clock += 0.6; return { acts: seen.map((s) => s.act).filter(Boolean).join(','), stick: await p.evaluate(() => getComputedStyle(document.getElementById('stick')).display), last: seen[path.length - 1] };
    };
    const hold = async (sel) => { const r = await p.evaluate((s) => { const q = document.querySelector(s).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, sel); return r; };
    return { p, stroke, hold };
  };
  const ok = (name, got, want) => { const y = got === want; if (!y) bad++; console.log(y ? 'ok  ' : 'FAIL', name, y ? '' : `got ${got}, wanted ${want}`); };
  // a straight drag of (dx, dy) taking `ms`, in 8 ms samples like a real screen
  const drag = (x, y, dx, dy, ms) => { const n = Math.max(1, Math.round(ms / 8)); return [[0, x, y], ...Array.from({ length: n }, (_, i) => [ms / n, x + dx * (i + 1) / n, y + dy * (i + 1) / n])]; };
  // the curve a player drew to show the swipe he wanted: along the bottom, then up the far side
  const hook = (x, y, d, ms) => { const h = [[0, 0], [18, 10], [38, 19], [69, 21], [105, 17], [132, 11], [158, 1], [185, -16], [207, -45], [222, -76], [225, -100], [225, -140], [222, -192]], n = Math.round(ms / 12); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 12, k = Math.min(11, Math.floor(u)), f = u - k; return [i ? 12 : 0, x + d * (h[k][0] + (h[k + 1][0] - h[k][0]) * f), y + h[k][1] + (h[k + 1][1] - h[k][1]) * f]; }); };
  // held by a defender: a tap anywhere at all is one shove, a swipe is no more than a tap, and nothing odd happens the moment he is free
  const grabbed = async (name, t) => {
    const v = await t.p.evaluate(() => { game.input.reset(); game.input.grabbed(true); document.getElementById('hud').classList.add('held'); document.getElementById('grab').hidden = false; const r = document.querySelector('#grab b').getBoundingClientRect(); return [innerWidth, innerHeight, r.left > 0 && r.right < innerWidth && r.bottom < innerHeight, [...document.querySelectorAll('#pad button')].filter((b) => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden').length]; }), [W, H] = v;
    ok(name + ': held, the prompt fits and the buttons make way', v.slice(2).join(), 'true,0'); const hits = []; for (const [x, y] of [[0.06, 0.95], [0.5, 0.5], [0.94, 0.95], [0.3, 0.95], [0.7, 0.93], [0.08, 0.5], [0.9, 0.6]]) hits.push((await t.stroke([[0, W * x, H * y]])).acts);
    ok(name + ': a tap anywhere is a shove', hits.join(), Array(7).fill('stiff').join()); ok(name + ': a swipe is one shove, not a juke', (await t.stroke(drag(W / 2 - 40, H * 0.6, 90, 4, 90))).acts, 'stiff');
    await t.p.evaluate(() => { game.input.grabbed(false); document.getElementById('hud').classList.remove('held'); document.getElementById('grab').hidden = true; }); ok(name + ': the last of the hammering does nothing', (await t.stroke([[0, W * 0.5, H * 0.5]])).acts, ''); await t.p.waitForTimeout(320);
  };
  if (doing('thumbs')) {
  const one = await phone({ width: 390, height: 844 });
  for (const [n, dx, dy, want] of [['left', -90, 6, 'left'], ['right', 90, -8, 'right'], ['up', 5, -95, 'jump'], ['down', -4, 95, 'slide']]) ok('one thumb: flick ' + n, (await one.stroke(drag(200, 560, dx, dy, 90))).acts, want);
  ok('one thumb: tap spins', (await one.stroke([[0, 200, 560], [40, 201, 561]])).acts, 'spin');
  { const s = await one.stroke(drag(200, 560, 45, 0, 260)); ok('one thumb: a slow drag steers, no move', s.acts, ''); ok('one thumb: and steers right', s.last.steer > 0.6, true); }
  { const s = await one.stroke(drag(160, 560, 55, 0, 300)); ok('one thumb: further over, further round', s.last.steer > 0.8 && s.last.steer < 1, true); }
  { const s = await one.stroke(drag(160, 560, 120, 0, 500)); ok('one thumb: and further still', s.last.steer > 0.95 && s.last.steer < 1.2, true); }
  { const at = []; for (const deg of [0, 45, 90, 135, 180, -135, -90, -45]) { const a = deg * Math.PI / 180, x = Math.sin(a) * 58, y = 46 - Math.cos(a) * 46 + (Math.abs(deg) > 90 ? 12 : 0); at.push(await one.stroke(drag(195, 540, x, y, 420))); } const v = at.map((s) => s.last.steer); ok('one thumb: the stick points any way round the clock', v[1] > 0.5 && v[2] > v[1] && v[3] > v[2] && Math.abs(v[4]) > 3 && v[5] < v[6] && v[6] < v[7] && v[7] < -0.5 && at.every((s) => !s.acts), true); }
  for (const [n, d, x] of [['left', -1, 320], ['right', 1, 80]]) { const s = await one.stroke(hook(x, 600, d, 330)); ok('one thumb: big hook jukes ' + n, s.acts, n); }
  { const s = await one.stroke([...drag(200, 560, 0, 55, 260), [150, 200, 616]]); ok('one thumb: a slow pull down runs him back', (Math.abs(s.last.steer) > 2.8) + s.acts, 'true'); }
  { const s = await one.stroke(drag(200, 560, 0, -45, 260)); ok('one thumb: a slow push up sprints, no hurdle', s.acts + s.last.sprint, 'true'); }
  ok('one thumb: flick and return is one move', (await one.stroke([...drag(200, 560, 90, 0, 90), ...drag(290, 560, -90, 0, 110).slice(1)])).acts, 'right');
  ok('one thumb: two flicks in one touch', (await one.stroke([...drag(200, 560, 80, 0, 80), [330, 280, 560], ...drag(280, 560, 0, -80, 80).slice(1)])).acts, 'right,jump');
  for (const [sel, act] of [['.md', 'stiff']]) { const [x, y] = await one.hold('#pad ' + sel); ok('one thumb: button ' + act, (await one.stroke([[0, x, y]])).acts, act); }
  { const [x, y] = await one.hold('#pad .sb'); const s = await one.stroke([[0, x, y], [300, x + 2, y]]); ok('one thumb: hold showboat', s.last.showboat, true); ok('one thumb: release showboat', await one.p.evaluate(() => game.input.read().showboat), false); }
  const two = await phone({ width: 844, height: 390 });
  await grabbed('one thumb', one); await grabbed('two thumbs', two);
  { const k = await two.p.evaluate(() => { game.input.grabbed(true); const press = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); return game.input.read().act; }, was = press('KeyG'); game.input.reset(); return [was, press('KeyG'), press('KeyQ')].join(); }); ok('keys: any key shoves when held, and only then', k, 'stiff,,left'); await two.p.evaluate(() => document.body.classList.add('touch')); }
  ok('two thumbs: a fast drag only steers', (await two.stroke(drag(150, 250, 60, 0, 60))).acts, '');
  { const s = await two.stroke([...drag(150, 200, 0, 55, 120), [200, 150, 257]]); ok('two thumbs: pull down runs him back', (Math.abs(s.last.steer) > 2.8) + s.acts, 'true'); }
  for (const [sel, act] of [['.lf', 'left'], ['.rt', 'right'], ['.up', 'jump'], ['.dn', 'slide'], ['.sp', 'spin'], ['.md', 'stiff']]) { const [x, y] = await two.hold('#pad ' + sel); ok('two thumbs: button ' + act, (await two.stroke([[0, x, y]])).acts, act); }
  }
  // tilt: no stick anywhere, whichever way up the phone is
  if (doing('tilt')) for (const [name, vp, x, y] of [['tilt upright', { width: 390, height: 844 }, 200, 520], ['tilt sideways', { width: 844, height: 390 }, 620, 200]]) {
    const t = await phone(vp); await t.p.evaluate(() => { game.input.tiltOn = true; game.input.tip(50, 0, 0); game.input.recentre(); });
    const tip = (g) => t.p.evaluate((g) => { game.input.tip(50, g, 0); return game.input.read().steer; }, g);
    ok(name + ': level goes straight', await tip(0.5), 0); { const l = await tip(-20), r = await tip(20), few = await tip(4), far = await tip(60); ok(name + ': tips left and right', Math.abs(l + r) < 0.01 && r > 0.4 && r <= 1.2, true); ok(name + ': a little tip is a little steering, a lot is a lot', few > 0 && few < r / 3 && far > r && far <= Math.PI / 2, true); } await tip(0);
    for (const [n, dx, dy, want] of [['left', -90, 6, 'left'], ['right', 90, -8, 'right'], ['up', 5, -95, 'jump'], ['down', -4, 95, 'slide']]) ok(`${name}: swipe ${n}`, (await t.stroke(drag(x, y, dx, dy, 90))).acts, want);
    for (const ms of [250, 500, 800]) for (const [n, d] of [['left', -1], ['right', 1]]) { const s = await t.stroke(hook((vp.height > 500 ? x : 420) - d * 110, y + (vp.height > 500 ? 80 : 110), d, ms)); ok(`${name}: hook of ${ms} ms jukes ${n}`, s.acts, n); }
    { const s = await t.stroke([[0, x, y], [150, x, y], ...drag(x, y, 70, 0, 80).slice(1)], true); await t.p.waitForTimeout(120); ok(name + ': flick and rest is a juke', s.acts || await t.p.evaluate(() => game.input.read().act), 'right'); await t.stroke([]); }
    { const s = await t.stroke([[0, x, y], [60, x, y], [120, x + 1, y], [120, x, y + 1]]); ok(name + ': tap and hold sprints, no stick, no move', [s.last.sprint, s.acts, s.stick].join(), 'true,,none'); }
    { const s = await t.stroke([[0, x, y], [150, x, y + 1], ...drag(x, y, 90, 0, 90).slice(1), [200, x + 90, y]]); ok(name + ': swipe while holding keeps sprinting', s.acts + s.last.sprint, 'righttrue'); }
    ok(name + ': letting go stops the sprint', await t.p.evaluate(() => game.input.read().sprint), false);
    await grabbed(name, t);
    ok(name + ': only the buttons you cannot swipe', await t.p.evaluate(() => [...document.querySelectorAll('#pad button')].filter((b) => b.offsetWidth).map((b) => b.dataset.a).join()), 'stiff,showboat');
    await t.p.screenshot({ path: `shots/${name.replace(' ', '-')}.png` });
  }
  // tapping the sides: what the player drew. Boxes down both edges, jukes in the corners, stiff arm and showboat beside them
  if (doing('sides')) for (const [name, vp] of [['sides, sideways', { width: 844, height: 390 }], ['sides, upright', { width: 390, height: 844 }]]) {
    const t = await phone(vp, true), W = vp.width, H = vp.height, y = H * 0.55, L = W * 0.08, R = W * 0.92, c = await t.p.context().newCDPSession(t.p), read = () => t.p.evaluate(() => game.input.read());
    // fingers: [x, y, id] all on the glass at once
    const put = async (type, ...f) => { await c.send('Input.dispatchTouchEvent', { type, touchPoints: f.map(([x, y, id]) => ({ x, y, id })) }); await t.p.waitForTimeout(140); await read(); await t.p.waitForTimeout(60); return read(); };
    const at = await t.p.evaluate(() => { const o = {}; for (const [k, s] of Object.entries({ lbox: '.box.l', rbox: '.box.r', juL: '.lf', arm: '.md', boat: '.sb', juR: '.rt' })) { const r = document.querySelector(s).getBoundingClientRect(); o[k] = [r.left, r.top, r.right, r.bottom]; } o.shown = [...document.querySelectorAll('#pad button')].filter((b) => b.offsetWidth).map((b) => b.dataset.a).sort().join(); return o; });
    ok(name + ': only the four buttons', at.shown, 'left,right,showboat,stiff'); ok(name + ': laid out as drawn', at.juL[0] < W * 0.06 && at.juL[2] < at.arm[0] && at.arm[2] < at.boat[0] && at.boat[2] < at.juR[0] && at.juR[2] > W * 0.94 && at.lbox[3] < at.juL[1] && at.rbox[3] < at.juR[1] && at.juL[3] <= H && at.lbox[2] < W * 0.33 && at.rbox[0] > W * 0.67, true);
    { let s = await put('touchStart', [L, y, 1]); ok(name + ': hold left steers left, no sprint', s.steer < -1 && !s.sprint && !s.act, true); s = await put('touchEnd'); ok(name + ': letting go goes straight', Math.abs(s.steer) < 0.05, true); s = await put('touchStart', [R, y, 1]); ok(name + ': hold right steers right', s.steer > 1 && !s.sprint, true); s = await put('touchStart', [R, y, 1], [W / 2, y, 2]); ok(name + ': steer and sprint together', s.steer > 1 && s.sprint, true); await put('touchEnd'); }
    { await put('touchStart', [L, y, 1]); let s = await put('touchStart', [L, y, 1], [R, y, 2]); ok(name + ': the newest thumb wins', s.steer > 1, true); s = await put('touchEnd', [R, y, 2]); ok(name + ': and lifting it goes back to the other', s.steer < -1, true); await put('touchEnd'); }
    { let s = await put('touchStart', [W / 2, y, 1]); ok(name + ': hold the middle to sprint, straight on', s.sprint && Math.abs(s.steer) < 0.05, true); ok(name + ': no stick', await t.p.evaluate(() => getComputedStyle(document.getElementById('stick')).display), 'none'); s = await put('touchEnd'); ok(name + ': letting go stops the sprint', s.sprint, false); }
    for (const [where, x] of [['left box', L], ['middle', W / 2], ['right box', R]]) for (const [n, dx, dy, want] of [['up', 14, -95, 'jump'], ['down', -12, 95, 'slide'], ['up in an arc', x > W / 2 ? -60 : 60, -80, 'jump'], ['sideways', x > W / 2 ? -90 : 90, 6, '']]) ok(`${name}: swipe ${n} from the ${where}`, (await t.stroke(drag(x, y - dy / 2, dx, dy, 90))).acts, want);
    { const x = W / 2, s = await t.stroke([[0, x, y], [150, x, y + 1], ...drag(x, y, 0, -90, 90).slice(1), [200, x, y - 90]]); ok(name + ': a hurdle while sprinting keeps sprinting', s.acts + s.last.sprint, 'jumptrue'); }
    for (const [sel, act] of [['.lf', 'left'], ['.rt', 'right'], ['.md', 'stiff']]) { const [x, yy] = await t.hold('#pad ' + sel); ok(`${name}: button ${act}`, (await t.stroke([[0, x, yy]])).acts, act); }
    { const [x, yy] = await t.hold('#pad .sb'), s = await t.stroke([[0, x, yy], [300, x + 2, yy]]); ok(name + ': hold showboat', s.last.showboat, true); }
    await grabbed(name, t);
    { const g = await t.p.evaluate(() => { const b = document.querySelector('.tk'); b.hidden = false; const r = b.getBoundingClientRect(), hit = [...document.querySelectorAll('#pad button:not(.tk),.box')].some((o) => { const q = o.getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }); b.hidden = true; return `${r.width > 90} ${hit}`; }); ok(name + ': the truck button has room to itself', g, 'true false'); }
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
