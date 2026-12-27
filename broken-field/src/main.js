import { World, DT, YD, GOAL, noInjuries, grade, treat, PART_NAMES } from './world.js';
import { LEVELS, WAVES, waveSetup, medals } from './levels.js';
import { LOOKS } from './looks.js';
import { View } from './view.js';
import { Tape, capture, sizeOf } from './snapshot.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { J } from './body.js';

const $ = (id) => document.getElementById(id), css = (h) => '#' + h.toString(16).padStart(6, '0');
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DOWNS = 4;

// ---- saved progress
const KEY = 'broken-field-1';
const save = { open: 1, best: {}, sound: true, tilt: false, replays: true, buzz: true, gore: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const medalFor = (li, s) => medals(li).reduce((m, v, i) => (s >= v ? i + 1 : m), 0);

await Promise.race([document.fonts.load('40px "Lilita One"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
let view; try { view = new View($('view')); } catch (e) { $('nogl').hidden = false; throw e; }
const snd = new Sound(), input = new Input({ view: $('view'), pad: $('pad'), stick: $('stick') });
view.gore = save.gore; snd.on = save.sound; input.tilt.on = save.tilt;
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
const buzz = (p) => { if (save.buzz) try { navigator.vibrate?.(p); } catch {} };

const G = { mode: 'title', li: 0, wi: 0, downs: DOWNS, banked: 0, inj: noInjuries(), world: null, snap: null, tape: null, acc: 0, scale: 1, slow: 0, tick: 0, power: 0 };
window.game = G; // for the test harness

// ---------------------------------------------------------------- set-up
function loadWorld(setup) {
  const w = G.world = new World(setup);
  view.setScene(setup.look, w); view.paint(w, setup.foe);
  G.kinds = w.props.map((p) => p.kind); G.snap = new Float32Array(sizeOf(w)); G.tape = new Tape(w); G.acc = 0; G.scale = 1; G.slow = 0; G.tick = 0; G.pend = null; G.camYaw = 0; G.cut = true;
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
  G.mode = 'play'; input.reset(); input.enabled = true; show(null);
  $('hud').hidden = false; $('hud').className = ''; $('pops').textContent = '';
  $('rWave').textContent = `Level ${G.li + 1}, drive ${G.wi + 1} of ${WAVES}`; $('rTip').textContent = tip(s.tip);
  $('rGo').textContent = document.body.classList.contains('touch') ? 'Tap to hike' : 'Press space to hike'; $('ready').style.display = '';
  $('hud').classList.add('pre'); downs();
}
const touchy = () => document.body.classList.contains('touch');
function tip(id) {
  const hurt = Object.keys(G.inj).filter((k) => grade(G.inj[k]));
  const t = {
    juke: ['Drag left or right on the left side to steer. When a ring lights up under a defender, juke.', 'Steer with A and D. When a ring lights up under a defender, juke with Q or E.'],
    sprint: ['Push the stick up to sprint. It drains, so save some for the end.', 'Hold W to sprint. It drains, so save some for the end.'],
    showboat: ['Pull the stick down to showboat. Get caught doing it and the points are gone.', 'Hold S to showboat. Get caught doing it and the points are gone.'],
    jump: ['Clear hurdles with the hurdle button. Clip one and you will trip.', 'Clear hurdles with space. Clip one and you will trip.'],
    dive: ['Blue rings and blue helmets dive low. Hurdle them.', 'Blue rings and blue helmets dive low. Hurdle them with space.'],
    zone: ['Run over the glowing strips for a bigger multiplier.', 'Run over the glowing strips for a bigger multiplier.'],
    spin: ['Linemen stay on their feet and grab. Spin slips and breaks tackles.', 'Linemen stay on their feet and grab. Spin with R to break tackles.'],
    slide: ['Slide under tacklers who leave their feet, or into the legs of anyone standing. Not at blue helmets.', 'Slide with C, under tacklers who leave their feet or into the legs of anyone standing. Not at blue helmets.'],
    truck: ['Beating defenders fills the truck meter. When it is full, run someone over.', 'Beating defenders fills the truck meter. When it is full, press T and run someone over.'],
    walls: ['Walls do not move. Find the gap, and let defenders find the wall.', 'Walls do not move. Find the gap, and let defenders find the wall.'],
    missile: ['Red helmets come fast but cannot turn. Wait, then juke.', 'Red helmets come fast but cannot turn. Wait, then juke.'],
    mud: ['Mud and rain: cut early, because you will slide.', 'Mud and rain: cut early, because you will slide.'],
  }[id];
  if (t) return t[touchy() ? 0 : 1];
  if (hurt.length) return `Playing hurt: ${hurt.map((k) => PART_NAMES[k] + (grade(G.inj[k]) === 2 ? ' broken' : ' sore')).join(', ')}. Score untouched and the trainer patches one up.`;
  return '';
}
function downs() { $('downs').innerHTML = Array.from({ length: DOWNS }, (_, i) => `<i class="${i < G.downs ? '' : 'off'}"></i>`).join(''); }

input.onGo = () => {
  snd.unlock();
  if (G.mode === 'replay') { endReplay(); return; }
  if (G.mode === 'play' && G.world.state === 'ready' && G.world.stateT > 0.35) { G.go = true; input.recentre(); }
};

// ----------------------------------------------------------- game events
function pop(text, pts, cls = '') { const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; if (pts) { const s = document.createElement('small'); s.textContent = '+' + pts; e.append(s); } const box = $('pops'); if (!cls.includes('huge')) for (const o of [...box.children]) if (!o.classList.contains('bad')) o.remove(); if (cls.includes('bad')) e.style.top = '38%'; box.append(e); setTimeout(() => e.remove(), cls.includes('huge') ? 2200 : 1100); }
// Running list of tricks in the current combo.
function feed(name, pts) { const e = document.createElement('div'); e.innerHTML = `<span>${name}</span><b>${pts}</b>`; const f = $('feed'); f.append(e); while (f.children.length > 5) f.firstChild.remove(); }
const HOW = { left: 'Juked!', right: 'Juked!', spin: 'Spun out!', jump: 'Hurdled!', slide: 'Slid under!' };
function handle(e, w) {
  const p = w.player, dirt = w.level.look === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a];
  switch (e.type) {
    case 'snap': $('ready').style.display = 'none'; $('hud').classList.remove('pre'); snd.whistle(); break;
    case 'step': for (const [k, j] of [['legL', J.KNL], ['legR', J.KNR], ['armL', J.HAL], ['armR', J.HAR]]) if (grade(w.injuries[k]) === 2) { const [x, y, z] = p.at(j); view.blood(x, y, z, 2, 0.8); } // leaves a trail
      e.muddy ? snd.splash() : snd.step(e.hard); if (e.hard || e.muddy) view.burst(e.x, 0.05, e.z, { n: e.muddy ? 6 : 2, v: 1.6, r: 0.05, cols: e.muddy ? [0x6b4127, 0x9d6b42] : dirt, life: 0.4 }); break;
    case 'move': snd.whoosh(); buzz(12); if (e.move !== 'jump') view.burst(p.x, 0.06, p.z, { n: 7, v: 2.4, cols: dirt, r: 0.07 }); if (e.move === 'truck') pop('Truck stick!'); if (e.move === 'slide') snd.slide(); break;
    case 'land': snd.step(true); view.burst(p.x, 0.05, p.z, { n: 6, v: 2, cols: dirt, r: 0.06 }); break;
    case 'evade': snd.ding(w.combo); snd.cheer(); pop(e.how ? HOW[e.how] : e.close ? 'Too close!' : 'Beaten!', e.pts); feed({ left: 'Juke', right: 'Juke', spin: 'Spin', jump: 'Hurdle', slide: 'Slide' }[e.how] || 'Dodge', e.pts); if (e.close) { G.scale = 0.45; G.slow = 0.22; } G.hype = 1; break;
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
    case 'hit': snd.hit(e.v * (e.player ? 1 : 0.5)); if (e.v > 4.5) { view.blood(e.x, e.y, e.z, Math.min(30, e.v * 2.2 | 0), 2 + e.v * 0.35); if (e.v > 7) { view.teeth(e.x, e.y + 0.3, e.z, 5); snd.squelch(); } } if (e.player) { view.shake = Math.max(view.shake, Math.min(0.35, e.v * 0.04)); buzz(Math.min(90, e.v * 9)); if (e.v > 4) view.pow(e.x, e.y, e.z, Math.min(0.9, e.v * 0.085)); } view.burst(e.x, e.y, e.z, { n: Math.min(12, 3 + e.v | 0), v: 1.5 + e.v * 0.35, cols: [...dirt, 0xffffff], r: 0.06 }); break;
    case 'prop': snd.clunk(e.kind); view.burst(e.x, e.y, e.z, { n: 6, v: 2.5, cols: [0xffffff, 0xffd21f], r: 0.05 }); if (e.player && e.kind !== 'cone') { view.shake = Math.max(view.shake, Math.min(0.2, e.v * 0.03)); buzz(25); } break;
    case 'thud': snd.n(0.12, 400, 90, 0.2); view.burst(e.x, 0.05, e.z, { n: 6, v: 2, cols: dirt, r: 0.07 }); break;
    case 'tackled': G.scale = 0.28; G.slow = 0.55; snd.gasp(); break;
    case 'down': snd.whistle(); pop(e.yards < 99.5 ? `Down at the ${Math.round(e.yards)}` : 'Inches short!', 0, 'bad'); G.pend = { t: 0.9, f: () => failed() }; break;
    case 'oob': snd.whistle(); pop('Out of bounds', 0, 'bad'); G.pend = { t: 1.3, f: () => failed(true) }; break;
    case 'td': snd.roar(); snd.fanfare(); pop('Touchdown!', 0, 'huge'); setTimeout(() => G.mode === 'play' && pop(e.band === 500 ? 'Dead centre' : 'End zone', e.band), 500); buzz([40, 40, 40, 40, 120]); if (e.dive) { G.scale = 0.35; G.slow = 0.6; } for (let i = 0; i < 6; i++) view.burst(p.x + (i - 2.5) * 1.5, 2.5, p.z - 2, { n: 14, v: 5, cols: [0xffd21f, 0xff3d8a, 0x1fd1c1, 0xffffff], g: 3, life: 1.8, r: 0.09 }); G.pend = { t: 2.4, f: scored }; break;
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
  ['Steer', 'Drag anywhere on the left. Push up to sprint, pull down to showboat.', 'A D steer, W sprints, S showboats'],
  ['Juke', 'A hard cut to one side. Wait for the ring under a defender, then go.', 'Q or E'],
  ['Spin', 'Slides off tacklers and tears you out of a grab.', 'R'],
  ['Hurdle', 'Over obstacles, and over blue-helmet divers.', 'Space'],
  ['Slide', 'Goes under high tacklers and hurdles, and takes the legs from anyone standing. Blue helmets are already down there waiting.', 'C'],
  ['Stiff arm', 'Shoves off one upright defender. Useless against divers, risky on linemen.', 'F'],
  ['Truck', 'Fills as you beat people. Run straight through anyone for a second and a half.', 'T'],
  ['Injuries', 'Hits land where they land. A bad leg makes you limp and weakens cuts off it. A broken arm flaps about and cannot stiff-arm. Sore ribs cost you wind. Score without being touched and the trainer fixes one up.', ''],
  ['Four downs', 'Three drives to clear a level, four tackles to lose it. Falling across the goal line still counts, and the middle of the end zone pays most.', ''],
].map(([h, t, k]) => `<p><b>${h}</b>${t}${k ? ` <kbd>${k}</kbd>` : ''}</p>`).join('');
const OPTS = [['sound', 'Sound'], ['tilt', 'Tilt to steer'], ['replays', 'Tackle replays'], ['buzz', 'Vibration'], ['gore', 'Cartoon gore']];
function settings() {
  $('setBody').innerHTML = OPTS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${save[k]}">${n}<i>${save[k] ? 'On' : 'Off'}</i></button>`).join('') + '<p>With tilt on, tip the phone like a steering wheel. However you are holding it at the hike counts as straight ahead.</p>';
  for (const b of $('setBody').querySelectorAll('button')) b.onclick = async () => { const k = b.dataset.k; save[k] = !save[k]; if (k === 'sound') { snd.unlock(); snd.mute(!save.sound); } if (k === 'gore') { view.gore = save.gore; view.hose(); } if (k === 'tilt') { input.tilt.on = save.tilt; try { if (save.tilt) await window.DeviceOrientationEvent?.requestPermission?.(); } catch {} } store(); snd.tap(); settings(); };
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
const chase = (v, dt) => {
  const w = G.world, p = w.player, s = G.snap, x = s[J.PELVIS * 3], y = s[J.PELVIS * 3 + 1], z = s[J.PELVIS * 3 + 2], k = G.cut ? 1 : 1 - Math.exp(-9 * dt), td = w.state === 'td', down = p.body.limp;
  G.camYaw = lerp(G.camYaw, p.yaw * 0.6, 1 - Math.exp(-3 * dt));
  const D = (v.portrait ? 7.2 : 5.1) * (down ? 0.8 : 1), H = v.portrait ? 3.6 : 2.5, a = G.camYaw;
  if (w.state === 'ready' && G.intro < 1) { // fly back over the field so you can read the defence
    const u = 1 - (1 - G.intro) ** 2.2, e = u * u * (3 - 2 * u);
    v.camPos.set(0, lerp(11, H, e), lerp(-62, z + D, e)); v.camAt.set(0, lerp(-3, 1.15, e), v.camPos.z - 12); v.fov = v.portrait ? 72 : 60; if (G.cut) v.cam.fov = v.fov - 0.1; G.cut = false; return;
  }
  if (td) { const t = Math.min(1, w.stateT / 1.15), an = Math.PI * 0.86 * t * t * (3 - 2 * t); v.camPos.set(lerp(v.camPos.x, x + Math.sin(an) * 5, k), lerp(v.camPos.y, 2.75 - t * 1.2, k), lerp(v.camPos.z, z + Math.cos(an) * 5, k)); v.camAt.set(x, 1.1, z - 5 * (1 - t)); v.fov = 58; } else {
    v.camPos.x = lerp(v.camPos.x, x * 0.93 - Math.sin(a) * D, k); v.camPos.y = lerp(v.camPos.y, H + (y - 0.95) * 0.2, k); v.camPos.z = lerp(v.camPos.z, z + Math.cos(a) * D, G.cut ? 1 : 1 - Math.exp(-14 * dt));
    v.camAt.set(lerp(v.camAt.x, x + Math.sin(a) * 6, k), 1.15, v.camPos.z - 12); v.fov = (v.portrait ? 72 : 60) + (p.sprinting ? 7 : 0) + (p.move === 'truck' ? 9 : 0);
  }
  G.cut = false;
};
const replayCam = (v, dt) => { const R = G.rep, s = G.snap, x = s[J.CHEST * 3], y = s[J.CHEST * 3 + 1], z = s[J.CHEST * 3 + 2], a = R.side * (0.9 + (R.t - R.hit + 1.1) * 0.42), d = (v.portrait ? 5.6 : 4.1), k = G.cut ? 1 : 1 - Math.exp(-7 * dt); v.camPos.set(lerp(v.camPos.x, x + Math.sin(a) * d, k), lerp(v.camPos.y, 1.25, k), lerp(v.camPos.z, z + Math.cos(a) * d, k)); v.camAt.set(lerp(v.camAt.x, x, k), lerp(v.camAt.y, Math.max(0.55, y * 0.85), k), lerp(v.camAt.z, z, k)); v.fov = 50; G.cut = false; };
const titleCam = (v) => { const t = v.time; if (v.portrait) { v.camPos.set(0.5 + Math.sin(t * 0.3) * 0.4, 1.0, -2.9); v.camAt.set(0, 0.35, 1.5); v.fov = 62; } else { v.camPos.set(-0.75 + Math.sin(t * 0.3) * 0.3, 1.05, -2.35); v.camAt.set(0.95, 1.2, 1.5); v.fov = 48; } };

// ------------------------------------------------------------------- hud
function hud(w) {
  const S = G.shown, set = (k, v, f) => { if (S[k] !== v) { S[k] = v; f(v); } }, p = w.player;
  set('s', Math.round(G.banked + w.score + w.showPts), (v) => ($('score').textContent = v.toLocaleString()));
  set('c', w.combo, (v) => ($('combo').textContent = v > 1 ? `x${v}` : ''));
  const y = Math.round(w.yards * 2) / 2; set('y', y, (v) => { $('prog').style.width = $('runner').style.left = v + '%'; $('where').textContent = v >= 100 ? 'Touchdown' : `${Math.ceil(100 - v)} to go`; });
  set('st', Math.round(p.stamina * 50), (v) => ($('stam').style.width = v * 2 + '%')); set('g', !!p.gassed, (v) => $('stam').parentElement.classList.toggle('gas', v));
  set('pw', Math.round(w.power * 50), (v) => { $('pow').style.width = v * 2 + '%'; }); set('tk', w.power >= 1, (v) => (document.querySelector('.tk').hidden = !v));
  for (const k in w.injuries) set(k, grade(w.injuries[k]), (v) => $('b-' + k).setAttribute('class', 'g' + v));
  set('arm', w.canStiff(-1) || w.canStiff(1), (v) => document.querySelector('.md').classList.toggle('no', !v));
}

// ------------------------------------------------------------------ loop
let last = performance.now(), slowFrames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden || G.manual) return;
  tick(real);
  // drop resolution a notch if the device can't keep up
  if (real > 0.024 && G.mode === 'play') { if (++slowFrames > 70 && view.ratio > 0.8) { view.ratio *= 0.82; view.r.setPixelRatio(view.ratio); view.resize(); slowFrames = 0; } } else slowFrames = Math.max(0, slowFrames - 0.5);
}
function tick(real) {
  const w = G.world; let meta = { n: 1 + w.defenders.length, kinds: G.kinds, held: w.ball.held, hand: w.player.hand, injuries: Object.fromEntries(Object.keys(w.injuries).map((k) => [k, grade(w.injuries[k])])) }, cam = chase, fx = real;
  if (G.mode === 'play' || G.mode === 'title' || G.mode === 'wait' || G.mode === 'result') {
    if (G.slow > 0) G.slow -= real; else G.scale = lerp(G.scale, 1, 1 - Math.exp(-8 * real));
    G.acc += real * G.scale; fx = real * G.scale; let inp = input.enabled && G.mode === 'play' ? (G.bot ? G.bot(w) : input.read()) : { steer: 0 };
    if (G.go) { inp.go = true; G.go = false; }
    if (G.mode === 'play' && w.state === 'ready' && G.intro < 1) G.intro = Math.min(1, G.intro + real / 2.6);
    while (G.acc >= DT) {
      G.acc -= DT; w.step(inp); inp.act = null; inp.go = false;
      if (w.state !== 'ready' && ++G.tick % 2 === 0 && G.mode === 'play') G.tape.push(w);
      if (w.player.move === 'slide' && G.tick % 6 === 0 && G.mode === 'play' && !G.blind) view.burst(w.player.x, 0.06, w.player.z - 0.6, { n: 3, v: 2.6, r: 0.06, cols: w.level.look === 'snow' ? [0xffffff, 0xcfe6fb] : [0x3a9a3d, 0x8a5a36, 0x62d65a], life: 0.5, up: 1.4 });
      for (const e of w.events) { if (e.type === 'tackled') G.hitCount = G.tape.count; if (G.mode === 'play') handle(e, w); } w.events.length = 0;
    }
    capture(w, G.snap, DT - G.acc);
    meta.threats = w.state === 'ready' && G.mode === 'play' && G.intro < 1 ? w.defenders.map((d) => ({ x: d.x, z: d.z, low: d.T.low, u: 0 })) : G.mode === 'play' && w.state === 'live' && !w.player.body.limp ? w.defenders.filter((d) => (d.st === 'commit' || d.st === 'dive' || d.st === 'wrap') && !d.judged).map((d) => ({ x: d.x, z: d.z, low: d.T.low, u: d.commitT })) : [];
    if (G.pend && (G.pend.t -= real) <= 0) { const f = G.pend.f; G.pend = null; f(); }
    if (G.mode === 'play') hud(w);
  } else if (G.mode === 'replay') {
    const R = G.rep, near = R.t > R.hit - 0.25 && R.t < R.hit + 0.6; R.t += fx = real * (near ? 0.2 : 0.5); Object.assign(meta, G.tape.read(R.t, G.snap)); cam = replayCam;
    if (!R.thump && R.t >= R.hit) { R.thump = true; snd.hit(8); view.shake = 0.12; const s = G.snap, i = J.CHEST * 3; view.pow(s[i], s[i + 1], s[i + 2], 0.6); view.blood(s[i], s[i + 1], s[i + 2], 34, 5); view.teeth(s[i], s[i + 1] + 0.35, s[i + 2], 8); snd.squelch(); }
    if (R.t >= R.end) endReplay();
  } else fx = 0;
  if (G.mode === 'title') cam = titleCam;
  G.hype = Math.max(0, (G.hype || 0) - real * 0.5); const base = G.mode === 'title' ? 0.12 : w.state === 'td' ? 1 : 0.15 + 0.35 * w.yards / 100 + 0.35 * G.hype; view.uHype.value = lerp(view.uHype.value, base, Math.min(1, real * 4)); snd.hype(base);
  if (G.blind) { G.cut = true; return; }
  view.frame(G.snap, meta, G.mode === 'paused' ? 0 : Math.max(fx, 0.0001), cam);
}
// Test hooks: `manual` stops the clock, `blind` skips drawing. See tools/play.cjs.
G.view = view; G.tickOnce = tick; G.startLevel = startLevel; G.startWave = startWave; G.save = save;
toTitle(); requestAnimationFrame(frame);
