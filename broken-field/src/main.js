import { World, DT, YD, GOAL, noInjuries, grade, treat, PART_NAMES } from './world.js';
import { LEVELS, WAVES, waveSetup, medals } from './levels.js';
import { LOOKS } from './looks.js';
import { View } from './view.js';
import { Tape, capture, sizeOf } from './snapshot.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { J } from './body.js';
import { landed } from './gait.js';

const $ = (id) => document.getElementById(id), css = (h) => '#' + h.toString(16).padStart(6, '0');
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DOWNS = 4;

// ---- saved progress
const KEY = 'broken-field-1';
const save = { open: 1, best: {}, sound: true, tilt: false, replays: true, buzz: true, gore: true, gfx: 'high', blur: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const medalFor = (li, s) => medals(li).reduce((m, v, i) => (s >= v ? i + 1 : m), 0);

await Promise.race([document.fonts.load('40px "Lilita One"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
let view; try { view = new View($('view'), save.gfx); } catch (e) { $('nogl').hidden = false; throw e; }
const snd = new Sound(), input = new Input({ view: $('view'), pad: $('pad'), stick: $('stick') });
view.gore = save.gore; view.blur = save.blur; snd.on = save.sound; input.tiltOn = save.tilt; view.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; view.onThunder = (at) => G.mode !== 'title' && snd.thunder(at);
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
const buzz = (p) => { if (save.buzz) try { navigator.vibrate?.(p); } catch {} };

const G = { mode: 'title', li: 0, wi: 0, downs: DOWNS, banked: 0, inj: noInjuries(), world: null, snap: null, tape: null, acc: 0, scale: 1, slow: 0, tick: 0, power: 0 };
window.game = G; // for the test harness

// ---------------------------------------------------------------- set-up
function loadWorld(setup) {
  const w = G.world = new World(setup);
  view.setScene(setup.look, w); view.paint(w, setup.foe);
  G.kinds = w.props.map((p) => p.kind); G.snap = new Float32Array(sizeOf(w)); G.tape = new Tape(w); G.acc = 0; G.scale = 1; G.slow = 0; G.tick = 0; G.pend = null; G.camYaw = 0; G.sx = 0; G.sz = 1.5; G.rush = 0; G.heard = null; G.cut = true;
  G.shown = {}; // cached HUD values
}
function titleScene() {
  G.mode = 'title'; input.enabled = false;
  loadWorld({ look: 'day', foe: 'violet', items: [{ k: 'big', x: -1.6, y: -5.5 }, { k: 'missile', x: 1.6, y: -5 }, { k: 'backer', x: 3.6, y: -7 }, { k: 'diver', x: -4, y: -7.5 }, { k: 'dummy', x: 5.6, y: -4 }, { k: 'cone', x: 2.4, y: 1.6 }, { k: 'cone', x: -2.2, y: 2 }] });
  for (const d of G.world.defenders) { d.yaw = 0; d.settle(d.cur); }
}
function startLevel(li) { G.li = li; G.wi = 0; G.downs = DOWNS; G.banked = 0; G.tally = { yards: 0, tricks: 0, showboat: 0, touchdowns: 0 }; G.inj = noInjuries(); G.power = 0; view.hose(); startWave(); }
function startWave(again) {
  const s = waveSetup(G.li, G.wi);
  loadWorld({ ...s, injuries: G.inj, power: G.power });
  G.intro = again === true ? 1 : 0; $('feed').textContent = '';
  G.mode = 'play'; input.reset(); input.live = false; input.enabled = true; show(null);
  $('hud').hidden = false; $('hud').className = ''; $('pops').textContent = '';
  $('rWave').textContent = `Level ${G.li + 1}, drive ${G.wi + 1} of ${WAVES}`; $('rTip').textContent = tip(s.tip);
  $('rGo').textContent = document.body.classList.contains('touch') ? 'Tap to hike' : 'Press space to hike'; $('ready').style.display = '';
  $('hud').classList.add('pre'); downs(); view.screen(LEVELS[G.li].name.toUpperCase(), `DRIVE ${G.wi + 1} OF ${WAVES}`);
}
const touchy = () => document.body.classList.contains('touch');
function tip(id) {
  const hurt = Object.keys(G.inj).filter((k) => grade(G.inj[k]));
  const t = {
    // two thumbs, keyboard, one thumb
    juke: ['Drag left or right on the left side to steer. When a ring lights up under a defender, juke.', 'Steer with A and D. When a ring lights up under a defender, juke with Q or E.', 'Drag your thumb anywhere to steer. When a ring lights up under a defender, flick left or right to juke.', 'Tip the phone to steer. When a ring lights up under a defender, swipe left or right to juke.'],
    sprint: ['Beaten defenders get up and chase. Arrows show how close they are. Push the stick up to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Hold W to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Push your thumb up and hold to sprint clear.', 'Beaten defenders get up and chase. Arrows show how close they are. Hold a thumb anywhere to sprint clear.'],
    showboat: ['Hold the star to showboat for points. Milk it and the pack will run you down, and the points are gone.', 'Hold V to showboat for points. Milk it and the pack will run you down, and the points are gone.'],
    turn: ['Boxed in? Keep the stick over and he keeps turning, as far round as you like. Let go and he runs straight on from there.', 'Boxed in? Keep A or D held and he keeps turning, as far round as you like. Let go and he runs straight on from there. S runs him back toward you.', 'Boxed in? Keep your thumb over and he keeps turning, as far round as you like. Let go and he runs straight on from there.', 'Boxed in? Keep the phone tipped and he keeps turning, as far round as you like. Level it and he runs straight on from there.'],
    wind: ['Every move costs stamina, and so does sprinting. Run out and all you can do is run.'],
    jump: ['Clear hurdles with the hurdle button. Clip one and you will trip.', 'Clear hurdles with space. Clip one and you will trip.', 'Flick up to clear hurdles. Clip one and you will trip.', 'Swipe up to clear hurdles. Clip one and you will trip.'],
    dive: ['Blue rings and blue helmets dive low. Hurdle them.', 'Blue rings and blue helmets dive low. Hurdle them with space.', 'Blue rings and blue helmets dive low. Flick up to hurdle them.', 'Blue rings and blue helmets dive low. Swipe up to hurdle them.'],
    zone: ['Run over the glowing strips for a bigger multiplier.'],
    spin: ['Linemen stay on their feet and grab. Juke while you are held and you spin free.', 'Linemen stay on their feet and grab. Juke while you are held and you spin free.', 'Linemen stay on their feet and grab. If one gets hold of you, flick left or right to spin free.', 'Linemen stay on their feet and grab. If one gets hold of you, swipe left or right to spin free.'],
    slide: ['Slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Slide with C, under tacklers who leave their feet or into the legs of anyone standing. Not at blue helmets.', 'Flick down to slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Swipe down to slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.'],
    truck: ['Beating defenders fills the truck meter. When it is full, run someone over.', 'Beating defenders fills the truck meter. When it is full, press T and run someone over.'],
    walls: ['Walls do not move. Find the gap, and let defenders find the wall.'],
    missile: ['Red helmets come fast but cannot turn. Wait, then juke.'],
    mud: ['Mud and rain: cut early, because you will slide.'],
  }[id];
  if (t) return t[touchy() ? (input.tilting ? 3 : input.one ? 2 : 0) : 1] || t[input.one ? 2 : 0] || t[0];
  if (hurt.length) return `Playing hurt: ${hurt.map((k) => PART_NAMES[k] + (grade(G.inj[k]) === 2 ? ' broken' : ' sore')).join(', ')}. Score untouched and the trainer patches one up.`;
  return '';
}
function downs() { $('downs').innerHTML = Array.from({ length: DOWNS }, (_, i) => `<i class="${i < G.downs ? '' : 'off'}"></i>`).join(''); }

input.onGo = () => {
  snd.unlock();
  if (G.mode === 'replay') { endReplay(); return; }
  if (G.mode === 'play' && G.world.state === 'ready' && G.world.stateT > 0.35) { G.go = true; input.recentre(); setTimeout(() => (input.live = true), 250); }
};

// ----------------------------------------------------------- game events
function pop(text, pts, cls = '') { view.screen(text.replace(/!$/, '').toUpperCase(), pts ? '+' + pts : ''); const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (pts) { const s = document.createElement('small'); s.textContent = '+' + pts; e.append(s); } const box = $('pops'); if (!cls.includes('huge')) for (const o of [...box.children]) if (!o.classList.contains('bad')) o.remove(); if (cls.includes('bad')) e.style.top = '38%'; box.append(e); setTimeout(() => e.remove(), cls.includes('huge') ? 2200 : 1100); }
// Running list of tricks in the current combo.
function feed(name, pts) { const e = document.createElement('div'); e.innerHTML = `<span>${name}</span><b>${pts}</b>`; const f = $('feed'); f.append(e); while (f.children.length > 5) f.firstChild.remove(); }
const HOW = { cut: 'Juked!', hop: 'Jump cut!', fake: 'Sold the fake!', cross: 'Crossed over!', spin: 'Spun out!', jump: 'Hurdled!', slide: 'Slid under!' };
function handle(e, w) {
  const p = w.player, dirt = w.level.look === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a];
  switch (e.type) {
    case 'snap': $('ready').style.display = 'none'; $('hud').classList.remove('pre'); snd.whistle(); break;
    case 'step': for (const [k, j] of [['legL', J.KNL], ['legR', J.KNR], ['armL', J.HAL], ['armR', J.HAR]]) if (grade(w.injuries[k]) === 2) { const [x, y, z] = p.at(j); view.blood(x, y, z, 2, 0.8); } // leaves a trail
      e.muddy ? snd.splash() : snd.step(e.hard); if (e.muddy || e.hard) view.burst(e.x, 0.05, e.z, { n: e.muddy ? 14 : 5, v: 2.6, r: e.muddy ? 0.026 : 0.014, cols: e.muddy ? [0x2e1c0e, 0x4a3019] : dirt, life: 0.45, up: 1.3 }); break;
    case 'move': snd.whoosh(); buzz(12); if (e.move !== 'jump') view.burst(p.x, 0.06, p.z, { n: 16, v: 2.4, cols: dirt, r: 0.018 }); if (e.move === 'truck') pop('Truck stick!'); if (e.move === 'slide') snd.slide(); break;
    case 'winded': snd.puff(); pop('Out of breath', 0, 'bad'); buzz(20); break;
    case 'commit': if (e.d.rear) buzz([10, 30, 10]); break;
    case 'land': snd.step(true); view.burst(p.x, 0.05, p.z, { n: 14, v: 2, cols: dirt, r: 0.018 }); break;
    case 'evade': snd.ding(w.combo); snd.cheer(); pop(e.rear ? 'Shaken off!' : HOW[e.style || e.how] || (e.close ? 'Too close!' : 'Beaten!'), e.pts); feed({ cut: 'Juke', hop: 'Jump cut', fake: 'Fake', cross: 'Crossover', spin: 'Spin', jump: 'Hurdle', slide: 'Slide' }[e.style || e.how] || 'Dodge', e.pts); if (e.close) { G.scale = 0.45; G.slow = 0.22; } G.hype = 1; break;
    case 'stiffed': snd.hit(6); snd.ding(w.combo); view.pow(e.x, e.y, e.z, 0.7); view.shake = 0.12; buzz(40); pop('Stiff arm!', e.pts); { const [x, y, z] = e.d.at(J.HEAD); view.blood(x, y, z, 7, 3.5); view.teeth(x, y, z, 5); } feed('Stiff arm', e.pts); G.scale = 0.35; G.slow = 0.25; G.hype = 1; break;
    case 'swept': { const [x, y, z] = e.d.at(J.KNL); snd.hit(7); snd.ding(w.combo); view.pow(x, y + 0.2, z, 0.7); view.shake = 0.16; buzz(45); pop('Swept!', e.pts); feed('Slide tackle', e.pts); view.blood(x, y, z, 12, 4); view.teeth(e.d.x, 1.4, e.d.z, 4); G.scale = 0.3; G.slow = 0.35; G.hype = 1; break; }
    case 'truck': snd.hit(10); view.pow(e.d.x, 1.1, e.d.z, 1.3); view.shake = 0.3; buzz([30, 20, 50]); pop('Flattened!', e.pts); { const [x, y, z] = e.d.at(J.HEAD); view.blood(x, y, z, 30, 6); view.teeth(x, y, z, 9); snd.squelch(); } feed('Truck', e.pts); G.scale = 0.25; G.slow = 0.35; G.hype = 1; view.burst(e.d.x, 1, e.d.z, { n: 14, v: 5, cols: [0xffd21f, 0xffffff, 0xff5a2c] }); break;
    case 'showboat': pop('Showboat', e.pts); feed('Showboat', e.pts); break;
    case 'showLost': pop(`${e.pts} showboat lost`, 0, 'bad'); break;
    case 'comboEnd': $('feed').textContent = ''; break;
    case 'zone': snd.ding(w.combo + 2); pop('Hot route!', e.pts); feed('Hot route', e.pts); view.burst(p.x, 0.4, p.z, { n: 18, v: 4, cols: [0xffe14d, 0xffffff], r: 0.08 }); break;
    case 'grab': snd.n(0.1, 900, 300, 0.25); buzz(25); pop('Grabbed!', 0, 'bad'); break;
    case 'breakFree': pop('Broke free!'); snd.cheer(); break;
    case 'noArm': pop(`${e.side < 0 ? 'Left' : 'Right'} arm is broken`, 0, 'bad'); buzz(30); break;
    case 'injury': { const j = { legL: J.KNL, legR: J.KNR, armL: J.ELL, armR: J.ELR, ribs: J.CHEST }[e.part], [x, y, z] = p.at(j); view.blood(x, y, z, e.grade === 2 ? 34 : 10, e.grade === 2 ? 5.5 : 3); if (e.grade === 2) { snd.squelch(); G.scale = 0.2; G.slow = 0.4; } } snd[e.grade === 2 ? 'crack' : 'gasp'](); pop(cap(PART_NAMES[e.part]) + (e.part === 'ribs' ? ' ' : ' ') + (e.grade === 2 ? (e.part === 'ribs' ? 'cracked!' : 'broken!') : 'hurt'), 0, 'bad'); buzz(e.grade === 2 ? [60, 40, 90] : 40); break;
    case 'hit': snd.hit(e.v * (e.player ? 1 : 0.5)); if (e.v > 4.5) { view.blood(e.x, e.y, e.z, Math.min(30, e.v * 2.2 | 0), 2 + e.v * 0.35); if (e.v > 7) { view.teeth(e.x, e.y + 0.3, e.z, 5); snd.squelch(); } } if (e.player) { view.shake = Math.max(view.shake, Math.min(0.35, e.v * 0.04)); buzz(Math.min(90, e.v * 9)); if (e.v > 4) view.pow(e.x, e.y, e.z, Math.min(0.9, e.v * 0.085)); } view.burst(e.x, e.y, e.z, { n: Math.min(12, 3 + e.v | 0), v: 1.5 + e.v * 0.35, cols: dirt, r: 0.02 }); break;
    case 'prop': snd.clunk(e.kind); view.burst(e.x, e.y, e.z, { n: 6, v: 2.5, cols: [0xffffff, 0xffd21f], r: 0.05 }); if (e.player && e.kind !== 'cone') { view.shake = Math.max(view.shake, Math.min(0.2, e.v * 0.03)); buzz(25); } break;
    case 'thud': snd.n(0.12, 400, 90, 0.2); view.burst(e.x, 0.05, e.z, { n: 16, v: 2, cols: dirt, r: 0.02 }); break;
    case 'tackled': { const k = clamp((e.clash || e.v) / 15, 0.35, 1); G.stop = 0.05 + 0.06 * k; G.scale = 0.28; G.slow = 0.55; snd.slam(k); snd.gasp(k); view.shake = Math.max(view.shake, 0.16 + 0.3 * k); buzz([40 + 40 * k | 0, 30, 60 * k | 0]); break; } // everything stops for a blink as it lands
    case 'down': snd.whistle(); snd.groan(); pop(e.yards < 99.5 ? `Down at the ${Math.round(e.yards)}` : 'Inches short!', 0, 'bad'); G.pend = { t: 0.9, f: () => failed() }; break;
    case 'oob': snd.whistle(); pop('Out of bounds', 0, 'bad'); G.pend = { t: 1.3, f: () => failed(true) }; break;
    case 'td': snd.roar(); snd.fanfare(); pop('Touchdown!', 0, 'huge'); setTimeout(() => G.mode === 'play' && pop(e.band === 500 ? 'Dead centre' : 'End zone', e.band), 500); buzz([40, 40, 40, 40, 120]); if (e.dive) { G.scale = 0.35; G.slow = 0.6; } for (let i = 0; i < 6; i++) view.burst(p.x + (i - 2.5) * 1.5, 2.5, p.z - 2, { n: 26, v: 5, cols: [0xffc414, 0xff2f74, 0x14c4b4, 0xffffff], g: 3, life: 1.8, r: 0.04 }); G.pend = { t: 2.4, f: scored }; break;
  }
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function scored() {
  const w = G.world; G.banked += Math.round(w.score); for (const k in w.tally) G.tally[k] += Math.round(w.tally[k]); G.inj = { ...w.injuries }; G.power = w.power;
  const fixed = w.stats.clean ? treat(G.inj) : null; G.wi++;
  if (G.wi >= WAVES) return levelDone();
  wipe(() => { startWave(); if (fixed) pop(`Trainer patched your ${PART_NAMES[fixed]}`); });
}
function failed(noReplay) {
  const w = G.world; G.inj = { ...w.injuries }; G.power = w.power * 0.5; G.downs--;
  if (save.replays && !noReplay && G.tape.length > 1) startReplay(); else afterFail();
}
function afterFail() { if (G.downs > 0) wipe(() => startWave(true)); else gameOver(); }

// --------------------------------------------------------------- replays
function startReplay() {
  G.mode = 'replay'; const T = G.tape;
  const rolled = T.count / 60 - T.length, at = G.hitCount / 60 - rolled; G.rep = { t: Math.max(0, at - 1.1), hit: at, end: T.length, side: Math.random() < 0.5 ? -1 : 1, thump: false };
  view.fxClear(); $('hud').className = 'rep'; $('pops').textContent = ''; G.cut = true;
}
function endReplay() { if (G.mode !== 'replay') return; G.mode = 'wait'; $('hud').className = ''; afterFail(); }

// --------------------------------------------------------------- results
function levelDone() {
  const s = G.banked + G.downs * 500, li = G.li, old = save.best[li] || 0, m = medalFor(li, s), T = medals(li);
  save.best[li] = Math.max(old, s); save.open = Math.max(save.open, Math.min(LEVELS.length, li + 2)); store();
  const last = li === LEVELS.length - 1;
  $('result').innerHTML = `<h2>${last ? 'Champion!' : 'Level cleared'}</h2><div class="big">${s.toLocaleString()}${s > old && old ? '<small> New best</small>' : ''}</div><div class="board">${[['Yards', G.tally.yards], ['Tricks', G.tally.tricks], ['Showboat', G.tally.showboat], ['Touchdowns', G.tally.touchdowns], ['Unused downs', G.downs * 500]].map(([n, v]) => `<div><b>${v.toLocaleString()}</b>${n}</div>`).join('')}</div><div class="meds">${['Bronze', 'Silver', 'Gold'].map((n, i) => `<div class="${m > i ? 'on' : ''}"><span class="med m${i + 1}"></span>${n}<br>${T[i].toLocaleString()}</div>`).join('')}</div><div class="row">${last ? '' : '<button class="go" id="next">Next level</button>'}<button id="again">Play again</button><button id="menuBtn">Menu</button></div>`;
  finish(); if ($('next')) $('next').onclick = () => tapGo(() => startLevel(li + 1));
}
function gameOver() {
  $('result').innerHTML = `<h2>Turnover on downs</h2><p>You reached drive ${G.wi + 1} of ${WAVES} on level ${G.li + 1}, ${LEVELS[G.li].name}.</p><div class="big">${(G.banked + Math.round(G.world.score)).toLocaleString()}</div><div class="row"><button class="go" id="again">Try again</button><button id="menuBtn">Menu</button></div>`; finish();
}
function finish() { G.mode = 'result'; input.enabled = false; $('hud').hidden = true; show('result'); $('again').onclick = () => tapGo(() => startLevel(G.li)); $('menuBtn').onclick = () => tapGo(toTitle); }

// ----------------------------------------------------------------- menus
const SECTIONS = ['title', 'levels', 'how', 'settings', 'result', 'paused'];
function show(id) { for (const s of SECTIONS) $(s).hidden = s !== id; G.screen = id; }
function wipe(f) { const w = $('wipe'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); G.mode = G.mode === 'play' ? 'wait' : G.mode; setTimeout(f, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 330); }
function tapGo(f) { if (G.busy) return; G.busy = true; snd.unlock(); snd.tap(); wipe(() => { G.busy = false; f(); }); }
function toTitle() { $('hud').hidden = true; titleScene(); show('title'); $('play').textContent = Object.keys(save.best).length ? `Play level ${Math.min(save.open, LEVELS.length)}` : 'Play'; }
function levelGrid() {
  $('grid').innerHTML = LEVELS.map((l, i) => { const open = i < save.open, b = save.best[i], m = b ? medalFor(i, b) : 0, L = LOOKS[l.look]; return `<button data-l="${i}" ${open ? '' : 'disabled'} style="--c:${css({ day: 0x1a8fe6, dusk: 0xd9486e, night: 0x33209c, rain: 0x3f6f9c, snow: 0x3a8fc9, final: 0xc2358c }[l.look] ?? L.top)}"><b>${i + 1}</b>${l.name}<small>${!open ? 'Locked' : b ? `<span class="med m${m}"></span>${b.toLocaleString()}` : l.blurb}</small></button>`; }).join('');
  for (const b of $('grid').children) b.onclick = () => tapGo(() => startLevel(+b.dataset.l));
}
$('howBody').innerHTML = [
  ['One thumb', 'Hold the phone upright. Drag anywhere to steer and push up to sprint. Flick left or right to juke, up to hurdle, down to slide. A tap spins. The rest are buttons along the bottom.', ''],
  ['Tilt', 'Turn it on in Settings. Tip the phone to steer and hold a thumb anywhere to sprint. Swipe left or right to juke, up to hurdle, down to slide.', ''],
  ['Two thumbs', 'Hold the phone sideways. Steer and sprint with the left, and use the buttons on the right.', 'A D steer, W sprints'],
  ['Sprint', 'The faster you go, the harder it is to change direction. Ease off before you cut.', ''],
  ['Stamina', 'Sprinting and every move but the truck use it up. Empty it and you must get your breath back before you can do either.', ''],
  ['The chase', 'Beaten defenders get up and come after you. A steady run just holds them off. Arrows point at them and grow as they close in. When one flashes, he is about to dive: juke, spin or sprint.', ''],
  ['Steering', 'A quick lean is a swerve. Hold it and he keeps turning, as far round as you like. Let go and he runs straight on, whichever way that is. The pointer at the top shows the end zone when you are facing away from it. Pull the stick down to run back toward you.', 'A D, S'],
  ['Juke', 'Gets him to one side in a hurry. He picks the move himself: a cut, a jump cut, a shoulder fake, a crossover or a spin. They all work equally well. Wait for the ring under a defender, then go.', 'Q or E'],
  ['Spin', 'Tears you out of a grab. Juke while someone has hold of you and this is always what you get.', 'R'],
  ['Hurdle', 'Over obstacles, and over blue-helmet divers.', 'Space'],
  ['Slide', 'Goes under high tacklers and hurdles, and takes the legs from anyone standing. Blue helmets are already down there waiting.', 'C'],
  ['Stiff arm', 'Shoves off one upright defender. Useless against divers, risky on linemen.', 'F'],
  ['Truck', 'Fills as you beat people. Run straight through anyone for a second and a half.', 'T'],
  ['Showboat', 'Hold it for points. It slows you down and winds them up. Get caught and the points are gone.', 'V'],
  ['Injuries', 'Hits land where they land. A bad leg makes you limp and weakens cuts off it. A broken arm flaps about and cannot stiff-arm. Sore ribs cost you wind. Score without being touched and the trainer fixes one up.', ''],
  ['Four downs', 'Three drives to clear a level, four tackles to lose it. Falling or sliding over the goal line counts, even if it is only the ball in his hands, and the middle of the end zone pays most.', ''],
].map(([h, t, k]) => `<p><b>${h}</b>${t}${k ? ` <kbd>${k}</kbd>` : ''}</p>`).join('');
const OPTS = [['sound', 'Sound'], ['tilt', 'Tilt to steer'], ['replays', 'Tackle replays'], ['buzz', 'Vibration'], ['gore', 'Cartoon gore'], ['blur', 'Motion blur']], GFX = { high: 'High', medium: 'Medium', low: 'Low' };
function settings() {
  $('setBody').innerHTML = OPTS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${save[k]}">${n}<i>${save[k] ? 'On' : 'Off'}</i></button>`).join('') + `<button data-k="gfx">Graphics<i>${GFX[save.gfx]}</i></button>` + '<p>With tilt on, tip the phone like a steering wheel and swipe for moves. However you are holding it at the hike counts as straight ahead.</p>';
  for (const b of $('setBody').querySelectorAll('button')) b.onclick = async () => { const k = b.dataset.k; if (k === 'gfx') { const q = Object.keys(GFX); view.quality = save.gfx = q[(q.indexOf(save.gfx) + 1) % q.length]; titleScene(); } else save[k] = !save[k]; if (k === 'blur') view.blur = save.blur; if (k === 'sound') { snd.unlock(); snd.mute(!save.sound); } if (k === 'gore') { view.gore = save.gore; view.hose(); } if (k === 'tilt') { input.tiltOn = save.tilt; try { if (save.tilt) await window.DeviceOrientationEvent?.requestPermission?.(); } catch {} } store(); snd.tap(); settings(); };
}
$('play').onclick = () => tapGo(() => startLevel(Math.min(save.open, LEVELS.length) - 1));
$('pick').onclick = () => { snd.unlock(); snd.tap(); levelGrid(); show('levels'); };
$('help').onclick = () => { snd.unlock(); snd.tap(); show('how'); };
$('opts').onclick = () => { snd.unlock(); snd.tap(); settings(); show('settings'); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => { snd.tap(); show('title'); };
function pause() { if (G.mode !== 'play' && G.mode !== 'replay') return; G.from = G.mode; G.mode = 'paused'; input.enabled = false; input.reset(); show('paused'); snd.suspend(true); }
function resume() { if (G.mode !== 'paused') return; G.mode = G.from; input.enabled = true; show(null); snd.suspend(false); last = performance.now(); }
$('pauseBtn').onclick = pause; $('resume').onclick = resume; $('restart').onclick = () => { snd.suspend(false); tapGo(() => startLevel(G.li)); }; $('quit').onclick = () => { snd.suspend(false); tapGo(toTitle); };
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') G.mode === 'paused' ? resume() : pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.suspend(true); } else if (G.mode !== 'paused') snd.suspend(false); });
// Android back button: returns true when the game used it.
window.onAndroidBack = () => { if (G.mode === 'play' || G.mode === 'replay') { pause(); return true; } if (G.mode === 'paused') { resume(); return true; } if (G.screen && G.screen !== 'title') { G.screen === 'result' ? tapGo(toTitle) : show('title'); return true; } return false; };
addEventListener('resize', () => { view.resize(); G.cut = true; });

// --------------------------------------------------------------- cameras
// Low and close behind the runner. The faster he goes the lower, closer and wider it gets.
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const chase = (v, dt) => {
  const w = G.world, p = w.player, s = G.snap, x = s[J.PELVIS * 3], y = s[J.PELVIS * 3 + 1], z = s[J.PELVIS * 3 + 2], ease = (r) => (G.cut ? 1 : 1 - Math.exp(-r * dt)), down = p.body.limp, still = calm.matches, P = v.portrait;
  const sp = Math.hypot(p.vx, p.vz); G.rush = lerp(G.rush || 0, down || w.state !== 'live' ? 0 : p.move === 'truck' ? 1.15 : clamp((sp - 5.4) / 4, 0, 1), ease(3.5));
  const swing = Math.sin(p.yaw - p.view), want = p.view + 0.55 * swing; G.camYaw = G.cut ? want : lerp(G.camYaw, want, ease(5)); // looks into a turn
  const R = G.rush, a = G.camYaw, D = P ? lerp(5.6, 4.7, R) : lerp(3.9, 2.9, R), H = P ? lerp(2.9, 2.3, R) : down ? 1.9 : lerp(2.1, 1.62, R), aim = P ? -0.5 : 1.3, fov = P ? lerp(70, 82, R) : lerp(60, still ? 66 : 80, R);
  if (w.state === 'ready' && G.intro < 1) { // fly back over the field so you can read the defence
    const u = 1 - (1 - G.intro) ** 2.2, e = u * u * (3 - 2 * u); G.sx = x; G.sz = z;
    v.camPos.set(0, lerp(11, H, e), lerp(-62, z + D, e)); v.camAt.set(0, lerp(-3, aim, e), v.camPos.z - 10 - D); v.fov = fov; if (G.cut) v.cam.fov = v.fov - 0.1; G.cut = false; return;
  }
  G.sx = lerp(G.sx, x, ease(10)); G.sz = lerp(G.sz, z, ease(15));
  if (w.state === 'td') { const k = ease(9), t = Math.min(1, w.stateT / 1.15), an = Math.PI * 0.86 * t * t * (3 - 2 * t); v.camPos.set(lerp(v.camPos.x, x + Math.sin(an) * 5, k), lerp(v.camPos.y, 2.75 - t * 1.2, k), lerp(v.camPos.z, z + Math.cos(an) * 5, k)); v.camAt.set(x, 1.1, z - 5 * (1 - t)); v.fov = 58; } else {
    const beat = still || p.y > 0.02 || p.move === 'slide' || down ? 0 : Math.cos(2 * p.phase) * (0.012 + 0.03 * R); // the camera takes each footfall too
    v.camPos.set(G.sx * 0.95 - Math.sin(a) * D, lerp(v.camPos.y, H + (y - 0.95) * 0.25 - beat, ease(14)), G.sz + Math.cos(a) * D);
    v.camAt.set(G.sx + Math.sin(a) * 10, aim, G.sz - Math.cos(a) * 10); v.fov = fov;
    v.roll = still ? 0 : lerp(v.roll || 0, -0.075 * swing - 0.015 * p.viewV - 0.006 * p.lat + 0.006 * R * Math.sin(p.phase), ease(7));
  }
  v.rush = still || down ? 0 : R; v.seeThroughFrom = D * 0.72;
  G.cut = false;
};
const replayCam = (v, dt) => { const R = G.rep, s = G.snap, x = s[J.CHEST * 3], y = s[J.CHEST * 3 + 1], z = s[J.CHEST * 3 + 2], a = R.side * (0.9 + (R.t - R.hit + 1.1) * 0.42), d = (v.portrait ? 5.6 : 4.1), k = G.cut ? 1 : 1 - Math.exp(-7 * dt); v.camPos.set(lerp(v.camPos.x, x + Math.sin(a) * d, k), lerp(v.camPos.y, 1.25, k), lerp(v.camPos.z, z + Math.cos(a) * d, k)); v.camAt.set(lerp(v.camAt.x, x, k), lerp(v.camAt.y, Math.max(0.55, y * 0.85), k), lerp(v.camAt.z, z, k)); v.fov = 50; G.cut = false; };
const titleCam = (v) => { const t = v.time; if (v.portrait) { v.camPos.set(0.5 + Math.sin(t * 0.3) * 0.4, 1.0, -2.9); v.camAt.set(0, 0.35, 1.5); v.fov = 62; } else { v.camPos.set(-0.75 + Math.sin(t * 0.3) * 0.3, 1.05, -2.35); v.camAt.set(0.95, 1.2, 1.5); v.fov = 48; } };

// ------------------------------------------------------------------- hud
// Arrows for men closing in from behind: they sit on the side he is coming from,
// point at him, and grow as he gets nearer.
const ARROWS = Array.from({ length: 4 }, () => { const b = document.createElement('b'); b.hidden = true; b.innerHTML = '<svg viewBox="0 0 88 88"><path d="M44 84L8 44h20V8q0-4 4-4h24q4 0 4 4v36h20z"/></svg>'; $('arrows').append(b); return b; });
function arrows(w) {
  const p = w.player, a = G.camYaw, on = [];
  if (w.state === 'live' && !p.body.limp) for (const d of w.defenders) {
    if (d.body.limp || !(d.hunting || (w.ahead(d) < -0.5 && (d.st === 'dive' || d.st === 'wrap' || d.st === 'commit')))) continue;
    const dx = d.x - p.x, dz = d.z - p.z, r = Math.hypot(dx, dz); if (r > 17) continue;
    on.push({ d, r, th: Math.atan2(dx * Math.cos(a) + dz * Math.sin(a), -(dx * Math.sin(a) - dz * Math.cos(a))) });
  }
  on.sort((m, n) => m.r - n.r);
  const show = []; for (const o of on) if (show.length < ARROWS.length && !show.some((q) => Math.abs(q.th - o.th) < 0.3)) show.push(o); // one arrow per direction
  const W = innerWidth, H = innerHeight, P = H > W; // upright, keep clear of the buttons
  ARROWS.forEach((e, i) => {
    const o = show[i]; if (e.hidden !== !o) e.hidden = !o; if (!o) return;
    const c = clamp(1 - (o.r - 1.8) / 13, 0, 1), k = (0.3 + 0.95 * c ** 1.6) * Math.min(1, H / 420 + 0.1), x = W / 2 + Math.sin(o.th) * Math.min(W * 0.3, 330), y = P ? H * 0.5 + Math.cos(o.th) * H * 0.245 : H * 0.5 + Math.cos(o.th) * (H * 0.47 - 44 * k);
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(-o.th).toFixed(3)}rad) scale(${k.toFixed(3)})`; e.style.opacity = (0.55 + 0.45 * c).toFixed(2); e.style.zIndex = 9 - i;
    e.className = (o.d.T.low ? 'low' : '') + (o.d.st === 'chase' ? '' : ' now');
  });
  const n = show[0]; // and you can hear the nearest one
  if (n) { const c = clamp(1 - (n.r - 1.5) / 11, 0, 1); if (G.heard === n.d && landed(G.heardAt, n.d.phase)) snd.chaser(c, clamp(Math.sin(n.th), -1, 1)); G.heard = n.d; G.heardAt = n.d.phase; }
}
function hud(w) {
  const S = G.shown, set = (k, v, f) => { if (S[k] !== v) { S[k] = v; f(v); } }, p = w.player;
  set('s', Math.round(G.banked + w.score + w.showPts), (v) => ($('score').textContent = v.toLocaleString()));
  set('c', w.combo, (v) => ($('combo').textContent = v > 1 ? `x${v}` : ''));
  const y = w.state === 'td' ? 100 : Math.round(w.yards * 2) / 2; set('y', y, (v) => { $('prog').style.width = $('runner').style.left = v + '%'; $('where').textContent = v >= 100 ? 'Touchdown' : `${Math.ceil(100 - v)} to go`; });
  set('st', Math.round(p.stamina * 50), (v) => ($('stam').style.width = v * 2 + '%')); set('g', !!p.gassed, (v) => { $('stam').parentElement.classList.toggle('gas', v); $('pad').classList.toggle('tired', v); });
  set('pw', Math.round(w.power * 50), (v) => { $('pow').style.width = v * 2 + '%'; }); set('tk', w.power >= 1, (v) => (document.querySelector('.tk').hidden = !v));
  // facing away from the end zone, a pointer to it
  const lost = w.state === 'live' && !p.body.limp && Math.cos(G.camYaw) < (S.bk ? 0.72 : 0.6); set('bk', lost, (v) => ($('back').hidden = !v)); if (lost) set('bt', Math.round(-G.camYaw * 180 / Math.PI), (v) => ($('back').firstElementChild.style.transform = `rotate(${v}deg)`));
  arrows(w);
  for (const k in w.injuries) set(k, grade(w.injuries[k]), (v) => $('b-' + k).setAttribute('class', 'g' + v));
  set('arm', w.canStiff(-1) || w.canStiff(1), (v) => document.querySelector('.md').classList.toggle('no', !v));
}

// ------------------------------------------------------------------ loop
let last = performance.now(), slowFrames = 0, seen = last, gap = 16, odd = 0;
function frame(now) {
  requestAnimationFrame(frame);
  gap += (Math.min(50, now - seen) - gap) * 0.05; seen = now; if (gap < 10.5 && (odd ^= 1)) return; // on a fast screen a steady 60 looks better than an uneven 100
  const real = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden || G.manual) return;
  tick(real);
  // drop resolution a notch if the device can't keep up
  if (real > 0.0195 && G.mode === 'play') { if (++slowFrames > 70) { view.ease(); slowFrames = 0; } } else slowFrames = Math.max(0, slowFrames - 0.5);
}
function tick(real) {
  const w = G.world; let meta = { real, n: 1 + w.defenders.length, kinds: G.kinds, held: w.ball.held, hand: w.player.hand, power: w.player.move === 'truck' ? 1 : w.power >= 1 ? 0.45 : 0, injuries: Object.fromEntries(Object.keys(w.injuries).map((k) => [k, grade(w.injuries[k])])) }, cam = chase, fx = real;
  if (G.mode === 'play' || G.mode === 'title' || G.mode === 'wait' || G.mode === 'result') {
    if (G.stop > 0) { G.stop -= real; G.hold = true; } else G.hold = false;
    if (G.hold) { /* frozen */ } else if (G.slow > 0) G.slow -= real; else G.scale = lerp(G.scale, 1, 1 - Math.exp(-8 * real));
    const pace = G.hold ? 0 : G.scale; G.acc += real * pace; fx = real * pace; let inp = input.enabled && G.mode === 'play' ? (G.bot ? G.bot(w) : input.read()) : { steer: 0 };
    if (G.go) { inp.go = true; G.go = false; }
    if (G.mode === 'play' && w.state === 'ready' && G.intro < 1) G.intro = Math.min(1, G.intro + real / 2.6);
    while (G.acc >= DT) {
      G.acc -= DT; w.step(inp); inp.act = null; inp.go = false;
      if (w.state !== 'ready' && ++G.tick % 2 === 0 && G.mode === 'play') G.tape.push(w);
      if (w.player.move === 'slide' && G.tick % 6 === 0 && G.mode === 'play' && !G.blind) view.burst(w.player.x, 0.06, w.player.z - 0.6, { n: 7, v: 2.6, r: 0.02, cols: w.level.look === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a], life: 0.5, up: 1.4 });
      for (const e of w.events) { if (e.type === 'tackled') G.hitCount = G.tape.count; if (G.mode === 'play') handle(e, w); } w.events.length = 0;
    }
    capture(w, G.snap, DT - G.acc);
    meta.threats = w.state === 'ready' && G.mode === 'play' && G.intro < 1 ? w.defenders.map((d, i) => ({ i: i + 1, x: d.x, z: d.z, low: d.T.low, u: 0 })) : G.mode === 'play' && w.state === 'live' && !w.player.body.limp ? w.defenders.flatMap((d, i) => ((d.st === 'commit' || d.st === 'dive' || d.st === 'wrap') && !d.judged ? [{ i: i + 1, x: d.x, z: d.z, low: d.T.low, u: d.commitT }] : [])) : [];
    if (G.pend && (G.pend.t -= real) <= 0) { const f = G.pend.f; G.pend = null; f(); }
    if (G.mode === 'play') hud(w);
  } else if (G.mode === 'replay') {
    const R = G.rep, near = R.t > R.hit - 0.25 && R.t < R.hit + 0.6; R.t += fx = real * (near ? 0.2 : 0.5); Object.assign(meta, G.tape.read(R.t, G.snap)); cam = replayCam;
    if (!R.thump && R.t >= R.hit) { R.thump = true; snd.hit(8); view.shake = 0.12; const s = G.snap, i = J.CHEST * 3; view.pow(s[i], s[i + 1], s[i + 2], 0.6); view.blood(s[i], s[i + 1], s[i + 2], 34, 5); view.teeth(s[i], s[i + 1] + 0.35, s[i + 2], 8); snd.squelch(); }
    if (R.t >= R.end) endReplay();
  } else fx = 0;
  if (G.mode === 'title') cam = titleCam;
  if (G.cam) cam = G.cam;
  if (cam !== chase) { view.roll = 0; view.rush = 0; }
  G.hype = Math.max(0, (G.hype || 0) - real * 0.5); const base = G.mode === 'title' ? 0.12 : w.state === 'td' ? 1 : 0.15 + 0.35 * w.yards / 100 + 0.35 * G.hype; view.uHype.value = lerp(view.uHype.value, base, Math.min(1, real * 4)); snd.hype(base); snd.rain(view.look?.weather === 'rain' && G.mode !== 'paused' ? 1 : 0); snd.wind(G.mode === 'play' && w.state === 'live' && !w.player.body.limp ? clamp((Math.hypot(w.player.vx, w.player.vz) - 4) / 6, 0, 1) : 0);
  if (G.blind) { G.cut = true; return; }
  view.frame(G.snap, meta, G.mode === 'paused' ? 0 : Math.max(fx, 0.0001), cam);
}
// Test hooks: `manual` stops the clock, `blind` skips drawing, `cam` replaces the camera. See tools/play.cjs.
G.view = view; G.input = input; G.tickOnce = tick; G.startLevel = startLevel; G.startWave = startWave; G.save = save;
// The phone took the graphics chip back and has now returned it: rebuild what lived there.
$('view').addEventListener('webglcontextrestored', () => { view.quality = save.gfx; view.setScene(G.world.level.look, G.world); });
toTitle(); requestAnimationFrame(frame);
